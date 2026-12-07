const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { URL } = require('node:url');
const {
  db,
  hashPassword,
  verifyPassword,
  createSession,
  getSessionUser,
  deleteSession
} = require('./db/database');

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp'
};

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  raw.split(';').forEach(part => {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  });
  return out;
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

function readBody(req, maxBytes = 1e6) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > maxBytes) {
        req.destroy();
        reject(new Error('Archivo o datos demasiado grandes (máx. 6 MB).'));
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); }
      catch { reject(new Error('JSON inválido')); }
    });
    req.on('error', reject);
  });
}

function formatEventRow(row) {
  if (!row) return null;
  let prices = {};
  try { prices = JSON.parse(row.prices_json || '{}'); } catch {}
  return {
    id: row.id,
    title: row.title,
    subtitle: row.subtitle,
    category: row.category,
    venueKey: row.venue_key,
    venueName: row.venue_name,
    city: row.city,
    eventDate: row.event_date,
    eventTime: row.event_time,
    description: row.description,
    promoLabel: row.promo_label,
    posterStyle: row.poster_style,
    posterUrl: row.poster_url || '',
    status: row.status,
    featured: Boolean(row.featured),
    prices,
    soldTickets: row.sold_tickets || 0,
    createdAt: row.created_at
  };
}

function serveStatic(req, res, pathname) {
  let cleanPath = pathname === '/' ? '/index.html' : pathname;
  try { cleanPath = decodeURIComponent(cleanPath); } catch {
    res.writeHead(400); return res.end('Bad Request');
  }
  const absPath = path.resolve(ROOT_DIR, '.' + cleanPath);
  if (!absPath.startsWith(ROOT_DIR)) {
    res.writeHead(403); return res.end('Forbidden');
  }
  // Never serve server.js, db/, or data/
  const rel = path.relative(ROOT_DIR, absPath);
  if (rel === 'server.js' || rel.startsWith('db' + path.sep) || rel.startsWith('data' + path.sep) || rel.startsWith('.git')) {
    res.writeHead(403); return res.end('Forbidden');
  }

  fs.stat(absPath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Archivo no encontrado');
    }
    const ext = path.extname(absPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300'
    });
    fs.createReadStream(absPath).pipe(res);
  });
}

async function handleApi(req, res, urlObj) {
  const method = req.method;
  const pathname = urlObj.pathname;
  const cookies = parseCookies(req);
  const currentUser = getSessionUser(cookies.vp_session);

  // === AUTH ===
  if (pathname === '/api/auth/me' && method === 'GET') {
    return sendJson(res, 200, { user: currentUser });
  }

  if (pathname === '/api/auth/register' && method === 'POST') {
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim();
    const password = String(body.password || '');

    if (!name || !email || password.length < 6) {
      return sendJson(res, 400, { error: 'Completa tu nombre, correo y una contraseña de al menos 6 caracteres.' });
    }
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) {
      return sendJson(res, 409, { error: 'Ya existe una cuenta registrada con ese correo.' });
    }

    const info = db.prepare(
      'INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)'
    ).run(name, email, phone, hashPassword(password), 'customer');

    const userId = Number(info.lastInsertRowid);
    // Automatically link any guest orders previously purchased with this email
    db.prepare('UPDATE orders SET user_id = ? WHERE LOWER(buyer_email) = LOWER(?) AND user_id IS NULL').run(userId, email);

    const session = createSession(userId);
    const user = { id: userId, name, email, phone, role: 'customer' };
    return sendJson(res, 201, { user }, {
      'Set-Cookie': `vp_session=${session.token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${7 * 86400}`
    });
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const body = await readBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!row || !verifyPassword(password, row.password_hash)) {
      return sendJson(res, 401, { error: 'Correo o contraseña incorrectos.' });
    }
    const session = createSession(row.id);
    const user = { id: row.id, name: row.name, email: row.email, phone: row.phone, role: row.role };
    return sendJson(res, 200, { user }, {
      'Set-Cookie': `vp_session=${session.token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${7 * 86400}`
    });
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    deleteSession(cookies.vp_session);
    return sendJson(res, 200, { ok: true }, {
      'Set-Cookie': 'vp_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0'
    });
  }

  // === PUBLIC EVENTS ===
  if (pathname === '/api/events' && method === 'GET') {
    const includeAll = urlObj.searchParams.get('all') === '1' && currentUser && currentUser.role === 'admin';
    const sql = `
      SELECT e.*,
        COALESCE((SELECT SUM(o.ticket_count) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed'), 0) AS sold_tickets
      FROM events e
      ${includeAll ? '' : "WHERE e.status IN ('published', 'sold_out')"}
      ORDER BY e.featured DESC, e.event_date ASC, e.event_time ASC
    `;
    const rows = db.prepare(sql).all();
    return sendJson(res, 200, { events: rows.map(formatEventRow) });
  }

  const eventMatch = pathname.match(/^\/api\/events\/(\d+)$/);
  if (eventMatch && method === 'GET') {
    const eventId = Number(eventMatch[1]);
    const row = db.prepare(`
      SELECT e.*,
        COALESCE((SELECT SUM(o.ticket_count) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed'), 0) AS sold_tickets
      FROM events e WHERE e.id = ?
    `).get(eventId);
    if (!row) return sendJson(res, 404, { error: 'Evento no encontrado' });

    const occupiedRows = db.prepare('SELECT seat_id FROM reserved_seats WHERE event_id = ?').all(eventId);
    const occupiedSeats = occupiedRows.map(r => r.seat_id);

    // Count sold general admission per areaId
    const genOrders = db.prepare("SELECT general_json FROM orders WHERE event_id = ? AND status = 'confirmed'").all(eventId);
    const generalSold = {};
    genOrders.forEach(o => {
      try {
        const arr = JSON.parse(o.general_json || '[]');
        arr.forEach(g => {
          generalSold[g.areaId] = (generalSold[g.areaId] || 0) + Number(g.qty || 0);
        });
      } catch {}
    });

    return sendJson(res, 200, {
      event: formatEventRow(row),
      occupiedSeats,
      generalSold
    });
  }

  // === ORDERS ===
  if (pathname === '/api/orders' && method === 'POST') {
    const body = await readBody(req);
    const eventId = Number(body.eventId);
    const seats = Array.isArray(body.seats) ? body.seats : [];
    const general = Array.isArray(body.general) ? body.general : [];
    const buyerName = String(body.buyerName || (currentUser ? currentUser.name : '')).trim();
    const buyerEmail = String(body.buyerEmail || (currentUser ? currentUser.email : '')).trim().toLowerCase();
    const buyerPhone = String(body.buyerPhone || (currentUser ? currentUser.phone : '')).trim();

    if (!eventId || (seats.length === 0 && general.length === 0)) {
      return sendJson(res, 400, { error: 'Selecciona al menos un asiento o boleto.' });
    }
    if (!buyerName || !buyerEmail) {
      return sendJson(res, 400, { error: 'Ingresa nombre y correo para emitir tus boletos.' });
    }

    const eventRow = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
    if (!eventRow || eventRow.status !== 'published') {
      return sendJson(res, 400, { error: 'Este evento no está disponible para compra.' });
    }

    const prices = JSON.parse(eventRow.prices_json || '{}');
    let totalAmount = 0;
    let ticketCount = 0;

    for (const s of seats) {
      const p = Number(prices[s.zone] ?? 0);
      totalAmount += p;
      ticketCount += 1;
    }
    for (const g of general) {
      const qty = Math.max(0, Math.floor(Number(g.qty || 0)));
      const p = Number(prices[g.zone] ?? 0);
      totalAmount += p * qty;
      ticketCount += qty;
    }

    if (ticketCount === 0 || ticketCount > 12) {
      return sendJson(res, 400, { error: 'Cantidad de boletos inválida (máximo 12 por orden).' });
    }

    const code = 'VP-' + new Date().getFullYear() + '-' + crypto.randomBytes(3).toString('hex').toUpperCase();

    try {
      db.exec('BEGIN IMMEDIATE');
      const orderInfo = db.prepare(`
        INSERT INTO orders (code, user_id, event_id, buyer_name, buyer_email, buyer_phone, seats_json, general_json, ticket_count, total_amount, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed')
      `).run(
        code,
        currentUser ? currentUser.id : null,
        eventId,
        buyerName,
        buyerEmail,
        buyerPhone,
        JSON.stringify(seats),
        JSON.stringify(general),
        ticketCount,
        totalAmount
      );
      const orderId = Number(orderInfo.lastInsertRowid);
      const insSeat = db.prepare('INSERT INTO reserved_seats (event_id, seat_id, order_id) VALUES (?, ?, ?)');
      for (const s of seats) {
        insSeat.run(eventId, String(s.id), orderId);
      }
      db.exec('COMMIT');

      return sendJson(res, 201, {
        order: {
          id: orderId,
          code,
          eventId,
          eventTitle: eventRow.title,
          venueName: eventRow.venue_name,
          eventDate: eventRow.event_date,
          eventTime: eventRow.event_time,
          buyerName,
          buyerEmail,
          seats,
          general,
          ticketCount,
          totalAmount
        }
      });
    } catch (err) {
      try { db.exec('ROLLBACK'); } catch {}
      if (String(err.message).includes('UNIQUE')) {
        return sendJson(res, 409, { error: 'Uno o más asientos seleccionados ya fueron comprados. Actualiza el mapa e intenta de nuevo.' });
      }
      throw err;
    }
  }

  if (pathname === '/api/orders/mine' && method === 'GET') {
    if (!currentUser) return sendJson(res, 401, { error: 'Inicia sesión para ver tus boletos.' });
    const rows = db.prepare(`
      SELECT o.*, e.title AS event_title, e.venue_name, e.city, e.event_date, e.event_time
      FROM orders o
      JOIN events e ON e.id = o.event_id
      WHERE o.user_id = ? OR LOWER(o.buyer_email) = LOWER(?)
      ORDER BY o.created_at DESC
    `).all(currentUser.id, currentUser.email);

    const orders = rows.map(r => ({
      id: r.id,
      code: r.code,
      eventId: r.event_id,
      eventTitle: r.event_title,
      venueName: r.venue_name,
      city: r.city,
      eventDate: r.event_date,
      eventTime: r.event_time,
      seats: JSON.parse(r.seats_json || '[]'),
      general: JSON.parse(r.general_json || '[]'),
      ticketCount: r.ticket_count,
      totalAmount: r.total_amount,
      status: r.status,
      createdAt: r.created_at
    }));
    return sendJson(res, 200, { orders });
  }

  // === ADMIN ROUTES (STRICT ROLE CHECK) ===
  if (pathname.startsWith('/api/admin/')) {
    if (!currentUser || currentUser.role !== 'admin') {
      return sendJson(res, 403, { error: 'Acceso restringido a administradores.' });
    }

    if (pathname === '/api/admin/stats' && method === 'GET') {
      const activeEvents = db.prepare("SELECT COUNT(*) AS c FROM events WHERE status = 'published'").get().c;
      const totalEvents = db.prepare('SELECT COUNT(*) AS c FROM events').get().c;
      const orderStats = db.prepare("SELECT COALESCE(SUM(ticket_count),0) AS tickets, COALESCE(SUM(total_amount),0) AS revenue, COUNT(*) AS count FROM orders WHERE status = 'confirmed'").get();
      const usersCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
      return sendJson(res, 200, {
        activeEvents,
        totalEvents,
        ticketsSold: orderStats.tickets,
        revenue: orderStats.revenue,
        ordersCount: orderStats.count,
        usersCount
      });
    }

    if (pathname === '/api/admin/upload' && method === 'POST') {
      const b = await readBody(req, 9e6);
      const dataUrl = String(b.dataUrl || '');
      const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        return sendJson(res, 400, { error: 'Formato no válido. Usa JPG, PNG o WebP.' });
      }
      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const buf = Buffer.from(match[2], 'base64');
      if (buf.length > 6 * 1024 * 1024) {
        return sendJson(res, 400, { error: 'La imagen supera el límite de 6 MB.' });
      }
      const uploadsDir = path.join(ROOT_DIR, 'assets', 'uploads');
      if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
      const filename = `portada-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      fs.writeFileSync(path.join(uploadsDir, filename), buf);
      return sendJson(res, 201, { url: `/assets/uploads/${filename}` });
    }

    if (pathname === '/api/admin/events' && method === 'POST') {
      const b = await readBody(req);
      if (!b.title || !b.venueKey || !b.eventDate || !b.eventTime) {
        return sendJson(res, 400, { error: 'Título, teatro, fecha y hora son obligatorios.' });
      }
      const info = db.prepare(`
        INSERT INTO events (title, subtitle, category, venue_key, venue_name, city, event_date, event_time, description, promo_label, poster_style, poster_url, status, featured, prices_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        String(b.title).trim(),
        String(b.subtitle || '').trim(),
        String(b.category || 'Teatro').trim(),
        String(b.venueKey).trim(),
        String(b.venueName || b.venueKey).trim(),
        String(b.city || '').trim(),
        String(b.eventDate).trim(),
        String(b.eventTime).trim(),
        String(b.description || '').trim(),
        String(b.promoLabel || '').trim(),
        String(b.posterStyle || 'noir').trim(),
        String(b.posterUrl || '').trim(),
        ['published', 'draft', 'sold_out'].includes(b.status) ? b.status : 'published',
        b.featured ? 1 : 0,
        JSON.stringify(b.prices || {})
      );
      const created = db.prepare('SELECT * FROM events WHERE id = ?').get(Number(info.lastInsertRowid));
      return sendJson(res, 201, { event: formatEventRow(created) });
    }

    const adminEventMatch = pathname.match(/^\/api\/admin\/events\/(\d+)$/);
    if (adminEventMatch && method === 'PUT') {
      const id = Number(adminEventMatch[1]);
      const existing = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
      if (!existing) return sendJson(res, 404, { error: 'Evento no encontrado' });

      const b = await readBody(req);
      db.prepare(`
        UPDATE events
        SET title = ?, subtitle = ?, category = ?, venue_key = ?, venue_name = ?, city = ?,
            event_date = ?, event_time = ?, description = ?, promo_label = ?, poster_style = ?,
            poster_url = ?, status = ?, featured = ?, prices_json = ?
        WHERE id = ?
      `).run(
        String(b.title ?? existing.title).trim(),
        String(b.subtitle ?? existing.subtitle).trim(),
        String(b.category ?? existing.category).trim(),
        String(b.venueKey ?? existing.venue_key).trim(),
        String(b.venueName ?? existing.venue_name).trim(),
        String(b.city ?? existing.city).trim(),
        String(b.eventDate ?? existing.event_date).trim(),
        String(b.eventTime ?? existing.event_time).trim(),
        String(b.description ?? existing.description).trim(),
        String(b.promoLabel ?? existing.promo_label).trim(),
        String(b.posterStyle ?? existing.poster_style).trim(),
        String(b.posterUrl !== undefined ? b.posterUrl : (existing.poster_url || '')).trim(),
        ['published', 'draft', 'sold_out'].includes(b.status) ? b.status : existing.status,
        b.featured !== undefined ? (b.featured ? 1 : 0) : existing.featured,
        b.prices ? JSON.stringify(b.prices) : existing.prices_json,
        id
      );
      const updated = db.prepare('SELECT * FROM events WHERE id = ?').get(id);
      return sendJson(res, 200, { event: formatEventRow(updated) });
    }

    if (adminEventMatch && method === 'DELETE') {
      const id = Number(adminEventMatch[1]);
      db.prepare('DELETE FROM events WHERE id = ?').run(id);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/admin/orders' && method === 'GET') {
      const rows = db.prepare(`
        SELECT o.*, e.title AS event_title, e.venue_name, e.event_date
        FROM orders o
        JOIN events e ON e.id = o.event_id
        ORDER BY o.created_at DESC
        LIMIT 200
      `).all();
      const orders = rows.map(r => ({
        id: r.id,
        code: r.code,
        eventTitle: r.event_title,
        venueName: r.venue_name,
        eventDate: r.event_date,
        buyerName: r.buyer_name,
        buyerEmail: r.buyer_email,
        buyerPhone: r.buyer_phone,
        seats: JSON.parse(r.seats_json || '[]'),
        general: JSON.parse(r.general_json || '[]'),
        ticketCount: r.ticket_count,
        totalAmount: r.total_amount,
        status: r.status,
        createdAt: r.created_at
      }));
      return sendJson(res, 200, { orders });
    }

    const cancelOrderMatch = pathname.match(/^\/api\/admin\/orders\/(\d+)\/cancel$/);
    if (cancelOrderMatch && method === 'POST') {
      const orderId = Number(cancelOrderMatch[1]);
      db.exec('BEGIN IMMEDIATE');
      db.prepare("UPDATE orders SET status = 'cancelled' WHERE id = ?").run(orderId);
      db.prepare('DELETE FROM reserved_seats WHERE order_id = ?').run(orderId);
      db.exec('COMMIT');
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/admin/users' && method === 'GET') {
      const users = db.prepare('SELECT id, name, email, phone, role, created_at FROM users ORDER BY created_at DESC').all();
      return sendJson(res, 200, { users });
    }

    if (pathname === '/api/admin/users' && method === 'POST') {
      const b = await readBody(req);
      const name = String(b.name || '').trim();
      const email = String(b.email || '').trim().toLowerCase();
      const phone = String(b.phone || '').trim();
      const password = String(b.password || '');
      const role = b.role === 'admin' ? 'admin' : 'customer';

      if (!name || !email || password.length < 6) {
        return sendJson(res, 400, { error: 'Nombre, correo y contraseña (mín. 6 caracteres) requeridos.' });
      }
      if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
        return sendJson(res, 409, { error: 'Ese correo ya está registrado.' });
      }
      const info = db.prepare('INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)').run(
        name, email, phone, hashPassword(password), role
      );
      return sendJson(res, 201, { user: { id: Number(info.lastInsertRowid), name, email, phone, role } });
    }

    const roleMatch = pathname.match(/^\/api\/admin\/users\/(\d+)\/role$/);
    if (roleMatch && method === 'PUT') {
      const targetId = Number(roleMatch[1]);
      const b = await readBody(req);
      const role = b.role === 'admin' ? 'admin' : 'customer';
      if (targetId === currentUser.id && role !== 'admin') {
        return sendJson(res, 400, { error: 'No puedes quitarte el rol de administrador a ti mismo.' });
      }
      db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, targetId);
      return sendJson(res, 200, { ok: true, role });
    }
  }

  return sendJson(res, 404, { error: 'Ruta API no encontrada' });
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (urlObj.pathname.startsWith('/api/')) {
      await handleApi(req, res, urlObj);
    } else {
      serveStatic(req, res, urlObj.pathname);
    }
  } catch (err) {
    console.error('[Server Error]', err);
    sendJson(res, 500, { error: err.message || 'Error interno del servidor' });
  }
});

server.listen(PORT, () => {
  console.log(`Vazsquez Producciones server running at http://localhost:${PORT}`);
});
