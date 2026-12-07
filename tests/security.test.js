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

function cleanupTestData() {
  db.prepare("DELETE FROM orders WHERE buyer_email LIKE '%@sectest.local'").run();
  db.prepare("DELETE FROM users WHERE email LIKE '%@sectest.local'").run();
}

async function runTests() {
  cleanupTestData();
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
