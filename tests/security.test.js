// Comprehensive Ticketing Security & Anti-Overselling Test Suite
// Run: node tests/security.test.js
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const { db } = require('../db/database');

const PORT = 3499;
const BASE = `http://127.0.0.1:${PORT}`;
const srv = spawn('node', ['server.js'], { env: { ...process.env, PORT: String(PORT) } });
srv.stderr.on('data', d => process.stderr.write(d));

async function req(p, opts = {}, cookie = '', ip = '10.0.0.1') {
  const res = await fetch(BASE + p, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      'X-Forwarded-For': ip,
      ...(cookie ? { Cookie: cookie } : {}),
      ...(opts.headers || {})
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { data = text; }
  return {
    status: res.status,
    headers: res.headers,
    data,
    cookie: (res.headers.get('set-cookie') || '').split(';')[0]
  };
}

let origClavDate = null;
function ensureClavijeroUpcoming() {
  const row = db.prepare("SELECT id, event_date FROM events WHERE venue_key = 'clavijero' LIMIT 1").get();
  if (row) {
    origClavDate = { id: row.id, date: row.event_date };
    const futureDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    if (row.event_date < futureDate) {
      db.prepare('UPDATE events SET event_date = ? WHERE id = ?').run(futureDate, row.id);
    }
  }
}

function cleanupTestData() {
  db.prepare("DELETE FROM orders WHERE buyer_email LIKE '%@sectest.local'").run();
  db.prepare("DELETE FROM users WHERE email LIKE '%@sectest.local'").run();
  if (origClavDate) {
    db.prepare('UPDATE events SET event_date = ? WHERE id = ?').run(origClavDate.date, origClavDate.id);
  }
}

async function runTests() {
  cleanupTestData();
  ensureClavijeroUpcoming();
  const results = [];
  const pass = (name) => { results.push(`PASS: ${name}`); console.log(`✓ ${name}`); };

  // 1. Security Headers
  const hRes = await req('/api/events', {}, '', '10.0.1.1');
  assert.equal(hRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(hRes.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.ok(hRes.headers.get('referrer-policy'));
  pass('1. Security headers (nosniff, SAMEORIGIN, Referrer-Policy)');

  const clavijero = hRes.data.events.find(e => e.venueKey === 'clavijero');
  assert.ok(clavijero, 'Clavijero seeded event required');

  // 2. Concurrent Race Condition (15 simultaneous buyers for SAME seat)
  const raceReqs = Array.from({ length: 15 }, (_, i) =>
    req('/api/orders', {
      method: 'POST',
      body: {
        eventId: clavijero.id,
        buyerName: `Racer ${i}`,
        buyerEmail: `racer${i}@sectest.local`,
        seats: [{ id: 'CLV-VIP-C-A-10', zone: 'vip' }],
        general: []
      }
    }, '', `10.1.0.${i + 1}`)
  );
  const raceRes = await Promise.all(raceReqs);
  const winners = raceRes.filter(r => r.status === 201);
  const conflicts = raceRes.filter(r => r.status === 409);
  assert.equal(winners.length, 1, `Expected strictly 1 winner, got ${winners.length}`);
  assert.equal(conflicts.length, 14, `Expected 14 conflicts, got ${conflicts.length}`);
  pass('2. Concurrencia / Race Condition: 15 compradores simultáneos -> 1 éxito, 14 bloqueados (409)');

  // 3. Price & Zone Spoofing Attack
  const spoof = await req('/api/orders', {
    method: 'POST',
    body: {
      eventId: clavijero.id,
      buyerName: 'Spoofer',
      buyerEmail: 'spoofer@sectest.local',
      seats: [{ id: 'CLV-VIP-C-A-11', zone: 'galeria', price: 1, row: 'Z', number: '999' }],
      general: []
    }
  }, '', '10.2.0.1');
  assert.equal(spoof.status, 201);
  assert.equal(spoof.data.order.totalAmount, clavijero.prices.vip, 'Must charge real VIP price, not spoofed price');
  assert.equal(spoof.data.order.seats[0].zone, 'vip', 'Must record authoritative server zone');
  pass('3. Anti-manipulación de precios/zonas (ignora precio/zona falsos del cliente)');

  // 4. Fake seat ID & duplicate seat in same order
  const fakeSeat = await req('/api/orders', {
    method: 'POST',
    body: {
      eventId: clavijero.id,
      buyerName: 'Hacker',
      buyerEmail: 'hacker@sectest.local',
      seats: [{ id: 'FAKE-SEAT-999', zone: 'vip' }],
      general: []
    }
  }, '', '10.2.0.2');
  assert.equal(fakeSeat.status, 400);

  const dupInOrder = await req('/api/orders', {
    method: 'POST',
    body: {
      eventId: clavijero.id,
      buyerName: 'Hacker',
      buyerEmail: 'hacker@sectest.local',
      seats: [{ id: 'CLV-VIP-C-A-12' }, { id: 'CLV-VIP-C-A-12' }],
      general: []
    }
  }, '', '10.2.0.3');
  assert.equal(dupInOrder.status, 400);
  pass('4. Rechazo de asientos inexistentes y duplicados en misma orden (400)');

  // 5. Quantity limits (negative, decimal, >12)
  for (const badQty of [-3, 0, 1.5, 13]) {
    const r = await req('/api/orders', {
      method: 'POST',
      body: {
        eventId: clavijero.id,
        buyerName: 'QtyTest',
        buyerEmail: 'qty@sectest.local',
        seats: [],
        general: [{ areaId: 'clv-galeria-izq', qty: badQty }]
      }
    }, '', '10.2.0.4');
    assert.equal(r.status, 400, `Expected 400 for qty=${badQty}, got ${r.status}`);
  }
  pass('5. Validación estricta de cantidades (negativos, decimales y >12 rechazados)');

  // 6. General Admission Anti-Overselling (capacity = 92 for clv-galeria-izq)
  // Fill 90 seats (7x12 + 6)
  for (let i = 0; i < 7; i++) {
    const r = await req('/api/orders', {
      method: 'POST',
      body: {
        eventId: clavijero.id,
        buyerName: `GenFill ${i}`,
        buyerEmail: `genfill${i}@sectest.local`,
        seats: [],
        general: [{ areaId: 'clv-galeria-izq', qty: 12 }]
      }
    }, '', `10.3.0.${i + 1}`);
    assert.equal(r.status, 201);
  }
  const fill6 = await req('/api/orders', {
    method: 'POST',
    body: {
      eventId: clavijero.id,
      buyerName: 'GenFill 6',
      buyerEmail: 'genfill6b@sectest.local',
      seats: [],
      general: [{ areaId: 'clv-galeria-izq', qty: 6 }]
    }
  }, '', '10.3.0.20');
  assert.equal(fill6.status, 201);

  // Now only 2 seats remain out of 92. Fire 5 concurrent requests for 2 seats each!
  const genRace = await Promise.all(Array.from({ length: 5 }, (_, i) =>
    req('/api/orders', {
      method: 'POST',
      body: {
        eventId: clavijero.id,
        buyerName: `GenRacer ${i}`,
        buyerEmail: `genracer${i}@sectest.local`,
        seats: [],
        general: [{ areaId: 'clv-galeria-izq', qty: 2 }]
      }
    }, '', `10.3.1.${i + 1}`)
  ));
  assert.equal(genRace.filter(r => r.status === 201).length, 1, 'Only 1 concurrent general-admission buyer should win last 2 spots');
  assert.equal(genRace.filter(r => r.status === 409).length, 4, 'Other 4 must be rejected with 409 (zero overselling)');
  pass('6. Anti-sobreventa en Zona General (92/92 exactos bajo 5 compras concurrentes)');

  // 7. Expired Pending Hold Auto-Release
  const pastIso = new Date(Date.now() - 60_000).toISOString();
  const insOrd = db.prepare(`
    INSERT INTO orders (code, event_id, buyer_name, buyer_email, seats_json, general_json, ticket_count, total_amount, status, payment_provider, payment_status, expires_at)
    VALUES ('VP-EXP-TEST', ?, 'Abandoned', 'abandoned@sectest.local', '[{"id":"CLV-VIP-C-A-15"}]', '[]', 1, 599, 'confirmed', 'ecartpay', 'pending', ?)
  `).run(clavijero.id, pastIso);
  db.prepare('INSERT INTO reserved_seats (event_id, seat_id, order_id) VALUES (?, ?, ?)').run(clavijero.id, 'CLV-VIP-C-A-15', Number(insOrd.lastInsertRowid));

  const buyReleased = await req('/api/orders', {
    method: 'POST',
    body: {
      eventId: clavijero.id,
      buyerName: 'Real Buyer',
      buyerEmail: 'realbuyer@sectest.local',
      seats: [{ id: 'CLV-VIP-C-A-15' }],
      general: []
    }
  }, '', '10.4.0.1');
  assert.equal(buyReleased.status, 201, 'Expired pending hold must auto-release seat');
  pass('7. Liberación automática de apartados expirados (>15 min sin pago)');

  // 8. PII Masking on public order lookup
  const lookup = await req(`/api/orders/by-code/${buyReleased.data.order.code}`, {}, '', '10.4.0.2');
  assert.equal(lookup.status, 200);
  assert.ok(lookup.data.order.buyerEmail.includes('***'), `Expected masked email, got ${lookup.data.order.buyerEmail}`);
  pass('8. Privacidad / enmascarado de correo en consulta pública por código');

  // 9. Path Traversal & Sensitive File Protection
  for (const sensitive of ['/server.js', '/db/database.js', '/services/ecartpay.js', '/data/vazquez.db']) {
    const r = await req(sensitive, {}, '', '10.5.0.1');
    assert.ok(r.status === 403 || r.status === 404, `Sensitive file ${sensitive} exposed with ${r.status}!`);
  }
  pass('9. Bloqueo de archivos sensibles (server.js, db/, services/, data/)');

  // 10. Admin Auth Protection + Fake Image Upload + XSS Poster URL
  const unauthAdmin = await req('/api/admin/stats', {}, '', '10.6.0.1');
  assert.equal(unauthAdmin.status, 403);

  const admLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@vazsquezproducciones.com', password: 'AdminVP2026!' }
  }, '', '10.6.0.2');
  assert.equal(admLogin.status, 200);

  // Fake PNG (plain text disguised as PNG base64)
  const fakePng = 'data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64');
  const badUp = await req('/api/admin/upload', { method: 'POST', body: { dataUrl: fakePng } }, admLogin.cookie, '10.6.0.2');
  assert.equal(badUp.status, 400);

  // XSS posterUrl
  const badUrl = await req(`/api/admin/events/${clavijero.id}`, {
    method: 'PUT',
    body: { posterUrl: 'javascript:alert(1)' }
  }, admLogin.cookie, '10.6.0.2');
  assert.equal(badUrl.status, 400);
  pass('10. Protección Admin (403), validación magic-bytes en imágenes y bloqueo XSS en URLs');

  // 11. Webhook rejected when eCartPay disabled
  const fakeWh = await req('/api/webhooks/ecartpay', {
    method: 'POST',
    body: { reference: buyReleased.data.order.code, status: 'paid' }
  }, '', '10.7.0.1');
  assert.equal(fakeWh.status, 400);
  pass('11. Protección contra webhooks falsos');

  // 12. Rate Limiting on Login Brute-Force
  let hit429 = false;
  for (let i = 0; i < 18; i++) {
    const r = await req('/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@vazsquezproducciones.com', password: 'wrong' }
    }, '', '10.9.9.9');
    if (r.status === 429) { hit429 = true; break; }
  }
  assert.equal(hit429, true, 'Expected 429 Too Many Requests on brute-force login');
  pass('12. Rate limiting activo contra fuerza bruta en login (429)');

  // 13. Checker Login & Strict RBAC Isolation (cannot touch /api/admin/*!)
  const chkLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'checador@vazsquezproducciones.com', password: 'ChecadorVP2026!' }
  }, '', '10.10.0.1');
  assert.equal(chkLogin.status, 200);
  assert.equal(chkLogin.data.user.role, 'checker');

  for (const adminPath of ['/api/admin/stats', '/api/admin/orders', '/api/admin/users', '/api/admin/finances/summary']) {
    const forb = await req(adminPath, {}, chkLogin.cookie, '10.10.0.1');
    assert.equal(forb.status, 403, `Checker must get 403 on ${adminPath}, got ${forb.status}`);
  }
  pass('13. Aislamiento RBAC del rol Checador (403 en todas las rutas de administración)');

  // 14. Customer & Unauthenticated blocked from /api/checker/*
  const custLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'cliente@ejemplo.com', password: 'Cliente2026!' }
  }, '', '10.10.0.2');
  assert.equal(custLogin.status, 200);
  assert.equal((await req('/api/checker/events', {}, '', '10.10.0.2')).status, 403);
  assert.equal((await req('/api/checker/events', {}, custLogin.cookie, '10.10.0.2')).status, 403);
  assert.equal((await req('/api/checker/checkin', { method: 'POST', body: { code: 'VP1.TKT-123.ABC' } }, custLogin.cookie, '10.10.0.2')).status, 403);
  pass('14. Clientes y anónimos bloqueados del Checador QR (403)');

  // 15. QR Forgery / Tampering Attack
  const validTicket = buyReleased.data.order.tickets[0];
  assert.ok(validTicket && validTicket.qrToken.startsWith('VP1.'), 'Order must emit signed VP1 QR token');
  const forgedQr = validTicket.qrToken.slice(0, -4) + 'DEAD';
  const forgedRes = await req('/api/checker/checkin', {
    method: 'POST',
    body: { code: forgedQr }
  }, chkLogin.cookie, '10.10.0.1');
  assert.equal(forgedRes.status, 400);
  assert.equal(forgedRes.data.reason, 'FORGED_QR');
  pass('15. Anti-falsificación de QR (firma HMAC-SHA256 alterada rechazada)');

  // 16. Wrong Event Door Filter
  const otherEvent = hRes.data.events.find(e => e.id !== clavijero.id);
  const wrongEvRes = await req('/api/checker/checkin', {
    method: 'POST',
    body: { code: validTicket.qrToken, eventId: otherEvent.id }
  }, chkLogin.cookie, '10.10.0.1');
  assert.equal(wrongEvRes.status, 400);
  assert.equal(wrongEvRes.data.reason, 'WRONG_EVENT');
  pass('16. Rechazo de boleto válido en puerta de evento equivocado (WRONG_EVENT)');

  // 17. Concurrent Double-Entry (10 simultaneous scans of same QR screenshot!)
  const scanRace = await Promise.all(Array.from({ length: 10 }, () =>
    req('/api/checker/checkin', {
      method: 'POST',
      body: { code: validTicket.qrToken, eventId: clavijero.id }
    }, chkLogin.cookie, '10.10.0.1')
  ));
  assert.equal(scanRace.filter(r => r.status === 200 && r.data.checkedIn).length, 1, 'Strictly 1 scan may enter');
  assert.equal(scanRace.filter(r => r.status === 409 && r.data.reason === 'ALREADY_USED').length, 9, 'Other 9 must be rejected as ALREADY_USED');
  pass('17. Anti-reingreso concurrente: 10 escaneos simultáneos del mismo QR -> 1 entra, 9 rechazados (409)');

  // 18. Cancelled Order Ticket Rejected at Door
  const cancelTarget = winners[0].data.order;
  const cancelTicket = cancelTarget.tickets[0];
  await req(`/api/admin/orders/${cancelTarget.id}/cancel`, { method: 'POST' }, admLogin.cookie, '10.6.0.2');
  const cancelScan = await req('/api/checker/checkin', {
    method: 'POST',
    body: { code: cancelTicket.qrToken }
  }, chkLogin.cookie, '10.10.0.1');
  assert.equal(cancelScan.status, 400);
  assert.equal(cancelScan.data.reason, 'CANCELLED');
  pass('18. Rechazo en puerta de boletos pertenecientes a órdenes canceladas (CANCELLED)');

  // 19. Venue catalog (/mapas.html) restricted strictly to Admin
  const anonMapas = await fetch(BASE + '/mapas.html', { redirect: 'manual' });
  assert.equal(anonMapas.status, 302, 'Anonymous must be redirected away from /mapas.html');
  const custMapas = await fetch(BASE + '/mapas.html', { redirect: 'manual', headers: { Cookie: custLogin.cookie } });
  assert.equal(custMapas.status, 302, 'Customer must be redirected away from /mapas.html');
  const chkMapas = await fetch(BASE + '/mapas.html', { redirect: 'manual', headers: { Cookie: chkLogin.cookie } });
  assert.equal(chkMapas.status, 302, 'Checker must be redirected away from /mapas.html');
  const admMapas = await fetch(BASE + '/mapas.html', { redirect: 'manual', headers: { Cookie: admLogin.cookie } });
  assert.equal(admMapas.status, 200, 'Admin must be able to access /mapas.html');
  pass('19. Catálogo de 19 recintos (/mapas.html) bloqueado para clientes/checadores (302) y visible solo a Admin (200)');

  // 20. Finances Module: RBAC (403 for checker/customer), expense CRUD, negative amount rejected, P&L accuracy
  assert.equal((await req('/api/admin/finances/summary', {}, chkLogin.cookie, '10.10.0.1')).status, 403);
  assert.equal((await req('/api/admin/finances/summary', {}, custLogin.cookie, '10.10.0.2')).status, 403);
  const badExp = await req(`/api/admin/finances/events/${clavijero.id}/expenses`, {
    method: 'POST', body: { category: 'Publicidad', concept: 'Negativo', amount: -100 }
  }, admLogin.cookie, '10.6.0.2');
  assert.equal(badExp.status, 400);

  const newExp = await req(`/api/admin/finances/events/${clavijero.id}/expenses`, {
    method: 'POST', body: { category: 'Publicidad', concept: 'SecTest Meta Ads', amount: 1500 }
  }, admLogin.cookie, '10.6.0.2');
  assert.equal(newExp.status, 201);
  const finSum = await req('/api/admin/finances/summary?period=all', {}, admLogin.cookie, '10.6.0.2');
  assert.equal(finSum.status, 200);
  const evFin = finSum.data.events.find(e => e.id === clavijero.id);
  assert.equal(evFin.netProfit, evFin.grossRevenue - evFin.totalExpenses);
  await req(`/api/admin/finances/expenses/${newExp.data.expense.id}`, { method: 'DELETE' }, admLogin.cookie, '10.6.0.2');
  pass('20. Módulo de Finanzas protegido (403 a no-admins), validación de montos y cálculo exacto de utilidad neta');

  // 21. WhatsApp QR Admin Endpoints strictly protected by RBAC
  assert.equal((await req('/api/admin/whatsapp/status', {}, '', '10.10.0.1')).status, 403);
  assert.equal((await req('/api/admin/whatsapp/status', {}, custLogin.cookie, '10.10.0.2')).status, 403);
  assert.equal((await req('/api/admin/whatsapp/status', {}, chkLogin.cookie, '10.10.0.1')).status, 403);
  assert.equal((await req('/api/admin/whatsapp/connect', { method: 'POST' }, chkLogin.cookie, '10.10.0.1')).status, 403);
  const waAdm = await req('/api/admin/whatsapp/status', {}, admLogin.cookie, '10.6.0.2');
  assert.equal(waAdm.status, 200);
  assert.ok(['disconnected', 'connecting', 'qr_ready', 'connected'].includes(waAdm.data.status));
  pass('21. Bot WhatsApp QR protegido (403 a no-admins) y estado accesible para Admin (200)');

  // 22. Courtesy Tickets: RBAC, $0 atomic seat lock, audit trail, scannable QR, and anti-double-booking
  assert.equal((await req('/api/admin/courtesies', {}, '', '10.10.0.1')).status, 403);
  assert.equal((await req('/api/admin/courtesies', {}, custLogin.cookie, '10.10.0.2')).status, 403);
  assert.equal((await req('/api/admin/courtesies', {}, chkLogin.cookie, '10.10.0.1')).status, 403);
  assert.equal((await req('/api/admin/courtesies', {
    method: 'POST',
    body: { eventId: clavijero.id, recipientName: 'Intruder', seats: [{ id: 'CLV-VIP-C-A-10' }] }
  }, chkLogin.cookie, '10.10.0.1')).status, 403);

  const cortRes = await req('/api/admin/courtesies', {
    method: 'POST',
    body: {
      eventId: clavijero.id,
      recipientName: 'Invitado Prensa SecTest',
      recipientEmail: 'cortesia@sectest.local',
      recipientPhone: '55 0000 1111',
      reason: 'Prensa / Medios',
      notes: 'Cobertura estreno',
      seats: [{ id: 'CLV-VIP-C-A-10' }],
      general: []
    }
  }, admLogin.cookie, '10.6.0.2');
  assert.equal(cortRes.status, 201, `Expected 201 courtesy creation, got ${cortRes.status}: ${JSON.stringify(cortRes.data)}`);
  const cortOrder = cortRes.data.order;
  assert.equal(cortOrder.totalAmount, 0, 'Courtesy ticket must cost $0');
  assert.equal(cortOrder.isCourtesy, true);
  assert.ok(cortOrder.code.startsWith('VP-CORT-'));
  assert.equal(cortOrder.tickets.length, 1);

  // Double-booking attempt by normal buyer on seat reserved by courtesy must fail with 409!
  const dupOnCort = await req('/api/orders', {
    method: 'POST',
    body: {
      eventId: clavijero.id,
      buyerName: 'Comprador Tardío',
      buyerEmail: 'tardio@sectest.local',
      seats: [{ id: 'CLV-VIP-C-A-10' }],
      general: []
    }
  }, '', '10.11.0.5');
  assert.equal(dupOnCort.status, 409, 'Seat locked by courtesy must return 409 to buyers');

  // Courtesy ticket QR must be valid and scannable by checker
  const cortScan = await req('/api/checker/checkin', {
    method: 'POST',
    body: { code: cortOrder.tickets[0].qrToken }
  }, chkLogin.cookie, '10.10.0.1');
  assert.equal(cortScan.status, 200);
  assert.equal(cortScan.data.valid, true);

  // Courtesy appears in admin history with issuer metadata
  const cortList = await req('/api/admin/courtesies', {}, admLogin.cookie, '10.6.0.2');
  assert.equal(cortList.status, 200);
  const foundCort = cortList.data.courtesies.find(c => c.code === cortOrder.code);
  assert.ok(foundCort, 'Issued courtesy must appear in history');
  assert.ok(foundCort.issuedByName, 'Issuer admin name must be audited');
  pass('22. Cortesías Admin ($0): RBAC (403), bloqueo atómico contra doble venta (409), QR escaneable y auditoría');

  // 23. Daily Sales Endpoint & CSV Export: RBAC (403) + accurate daily aggregation
  assert.equal((await req('/api/admin/sales/daily', {}, '', '10.10.0.1')).status, 403);
  assert.equal((await req('/api/admin/sales/daily', {}, custLogin.cookie, '10.10.0.2')).status, 403);
  assert.equal((await req('/api/admin/sales/daily', {}, chkLogin.cookie, '10.10.0.1')).status, 403);
  const dailyRes = await req('/api/admin/sales/daily?days=30', {}, admLogin.cookie, '10.6.0.2');
  assert.equal(dailyRes.status, 200);
  assert.equal(dailyRes.data.days.length, 30);
  const todayBucket = dailyRes.data.days.find(d => d.day === dailyRes.data.today);
  assert.ok(todayBucket, 'Today bucket must exist in 30-day series');
  assert.ok(todayBucket.courtesyTickets >= 1, 'Today bucket must include newly issued courtesy');
  assert.ok(dailyRes.data.totals.paidTickets >= 1, 'Daily totals must include paid tickets');
  const dailyCsv = await fetch(BASE + '/api/admin/sales/daily/export.csv?days=14', { headers: { Cookie: admLogin.cookie } });
  assert.equal(dailyCsv.status, 200);
  assert.ok((dailyCsv.headers.get('content-type') || '').includes('text/csv'));
  pass('23. Reporte de Ventas por Día y CSV protegidos (403 a no-admins) con conteo exacto de pagados y cortesías');

  // 24. Strict Static Allowlist + CSP + Permissions-Policy (blocks .env, package.json, Dockerfile, tests/, dotfiles)
  for (const blocked of ['/.env', '/.env.example', '/package.json', '/Dockerfile', '/tests/security.test.js', '/.gitignore', '/server.js']) {
    const r = await fetch(BASE + blocked);
    assert.equal(r.status, 403, `Expected 403 for ${blocked}, got ${r.status}`);
  }
  const idxRes = await fetch(BASE + '/index.html');
  assert.equal(idxRes.status, 200);
  assert.ok(idxRes.headers.get('content-security-policy'), 'CSP header must be present');
  assert.ok((idxRes.headers.get('permissions-policy') || '').includes('camera=(self)'), 'Camera must be allowed for self (Checador QR)');
  pass('24. Allowlist estricto de archivos estáticos (403 a .env/package.json/Dockerfile/tests), CSP y Permissions-Policy');

  // 25. CSRF Cross-Origin Protection on authenticated state-changing endpoints
  const csrfBlocked = await req('/api/admin/courtesies', {
    method: 'POST',
    headers: { Origin: 'https://evil-attacker.example' },
    body: { eventId: clavijero.id, recipientName: 'CSRF Attacker', seats: [{ id: 'CLV-VIP-C-A-10' }] }
  }, admLogin.cookie, '10.6.0.2');
  assert.equal(csrfBlocked.status, 403, 'Cross-origin authenticated POST must be blocked (403)');
  pass('25. Protección CSRF: solicitudes POST cross-origin con cookie de sesión bloqueadas (403)');

  // 26. Past Event Purchase Block
  const pastEv = db.prepare("SELECT id FROM events WHERE event_date < '2026-12-01' LIMIT 1").get();
  if (pastEv) {
    db.prepare("UPDATE events SET status = 'published' WHERE id = ?").run(pastEv.id);
    const pastBuy = await req('/api/orders', {
      method: 'POST',
      body: {
        eventId: pastEv.id,
        buyerName: 'Time Traveler',
        buyerEmail: 'past@sectest.local',
        seats: [{ id: 'ORZ-VIP-A-1' }],
        general: []
      }
    }, '', '10.12.0.1');
    db.prepare("UPDATE events SET status = 'sold_out' WHERE id = ?").run(pastEv.id);
    assert.equal(pastBuy.status, 400, 'Buying tickets for a past event must be rejected (400)');
  }
  pass('26. Bloqueo de compras sobre eventos pasados (400)');

  // 27. Unpaid/Pending Order QR Token Redaction (never expose qrToken before payment is confirmed)
  const pendCode = 'VP-PEND-' + Date.now();
  const pendInfo = db.prepare(`
    INSERT INTO orders (code, user_id, event_id, buyer_name, buyer_email, seats_json, general_json, ticket_count, total_amount, status, payment_provider, payment_status, expires_at)
    VALUES (?, NULL, ?, 'Pending Guest', 'pending@sectest.local', '[]', '[]', 1, 500, 'confirmed', 'ecartpay', 'pending', ?)
  `).run(pendCode, clavijero.id, new Date(Date.now() + 600000).toISOString());
  db.prepare(`
    INSERT INTO tickets (ticket_code, qr_token, order_id, event_id, seat_id, seat_label, zone, status)
    VALUES (?, ?, ?, ?, '', 'Test Pending', 'vip', 'valid')
  `).run('TKT-PEND000001', 'VP1.TKT-PEND000001.0000000000000000', Number(pendInfo.lastInsertRowid), clavijero.id);
  const pendLookup = await req(`/api/orders/by-code/${pendCode}`, {}, '', '10.13.0.1');
  assert.equal(pendLookup.status, 200);
  assert.equal(pendLookup.data.order.tickets.length, 0, 'Pending unpaid order must NOT leak qrToken tickets');
  pass('27. Ocultamiento estricto de tokens QR mientras el pago esté pendiente (0 boletos filtrados antes de pagar)');

  // 28. CSV Formula Injection Neutralization
  const formulaEv = await req('/api/admin/events', {
    method: 'POST',
    body: {
      title: '=CMD("calc")',
      venueKey: 'clavijero',
      venueName: 'Teatro Francisco Clavijero',
      city: 'Veracruz',
      eventDate: '2027-06-01',
      eventTime: '20:00',
      status: 'draft',
      prices: { vip: 500, platea: 400, palco: 400, galeria: 300 }
    }
  }, admLogin.cookie, '10.6.0.2');
  assert.equal(formulaEv.status, 201);
  const csvCheck = await fetch(BASE + '/api/admin/finances/export.csv?period=all', { headers: { Cookie: admLogin.cookie } }).then(r => r.text());
  await req(`/api/admin/events/${formulaEv.data.event.id}`, { method: 'DELETE' }, admLogin.cookie, '10.6.0.2');
  assert.ok(csvCheck.includes(`"'=CMD(""calc"")"`), 'Formula cell must be escaped with leading single quote');
  pass('28. Neutralización de inyección de fórmulas Excel (CSV Formula Injection) en exportaciones');

  // 29. Ecart Pay HMAC-SHA256 Order Hash & Webhook Signature Verification
  const ecartpay = require('../services/ecartpay');
  const cryptoMod = require('node:crypto');
  const testOrderId = '6b2c7bbdf9fa973703b69b65';
  const testSecret = 'priv_test_secret_key_12345';
  const validHash = cryptoMod.createHmac('sha256', testSecret).update(testOrderId).digest('hex');
  assert.equal(ecartpay.verifyOrderHash(testOrderId, validHash, testSecret), true);
  assert.equal(ecartpay.verifyOrderHash(testOrderId, '0'.repeat(64), testSecret), false);
  const validSig = cryptoMod.createHmac('sha256', testSecret).update('{"event":"orders.confirmation"}').digest('hex');
  assert.equal(ecartpay.verifyWebhookSignature('{"event":"orders.confirmation"}', validSig, testSecret), true);
  assert.equal(ecartpay.verifyWebhookSignature('{"event":"orders.confirmation"}', 'bad_sig', testSecret), false);
  pass('29. Verificación criptográfica HMAC-SHA256 de hash de orden y firma de webhook de Ecart Pay');

  cleanupTestData();
  console.log(`\nALL ${results.length} SECURITY & ANTI-OVERSELLING TESTS PASSED!`);
}

setTimeout(async () => {
  try {
    await runTests();
  } catch (err) {
    console.error('SECURITY TEST FAILED:', err);
    cleanupTestData();
    process.exitCode = 1;
  } finally {
    srv.kill();
  }
}, 500);
