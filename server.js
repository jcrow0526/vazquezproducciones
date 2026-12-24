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
  deleteSession,
  purgeExpiredSessions,
  releaseExpiredPendingOrders,
  verifyQrToken,
  createTicketsForOrder,
  getTicketsByOrderId
} = require('./db/database');
const ecartpay = require('./services/ecartpay');
const { getVenue } = require('./services/venue-registry');
const whatsapp = require('./services/whatsapp');

const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = __dirname;
const PENDING_HOLD_MINUTES = 15;

// Release expired pending eCartPay holds & purge expired sessions/rate buckets every 60s
setInterval(() => {
  releaseExpiredPendingOrders();
  purgeExpiredSessions();
  const now = Date.now();
  for (const [k, list] of rateBuckets.entries()) {
    const fresh = list.filter(ts => now - ts < 15 * 60 * 1000);
    if (fresh.length === 0) rateBuckets.delete(k);
    else rateBuckets.set(k, fresh);
  }
}, 60 * 1000).unref();
whatsapp.initIfSaved();

// Sliding-window in-memory rate limiter
const rateBuckets = new Map();
function checkRateLimit(bucketKey, maxHits, windowMs) {
  const now = Date.now();
  const list = (rateBuckets.get(bucketKey) || []).filter(ts => now - ts < windowMs);
  if (list.length >= maxHits) {
    rateBuckets.set(bucketKey, list);
    return false;
  }
  list.push(now);
  rateBuckets.set(bucketKey, list);
  return true;
}

function getClientIp(req) {
  const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xff || req.socket?.remoteAddress || 'unknown';
}

function isSecureRequest(req) {
  return String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase() === 'https';
}

function buildSessionCookie(req, token, maxAgeSec) {
  const secure = isSecureRequest(req) ? '; Secure' : '';
  return `vp_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}

function isSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser clients or same-origin requests without Origin header
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

function csvEscapeCell(v) {
  let str = String(v ?? '');
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

function todayMexicoIso() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());
}

function isValidPosterUrl(url) {
  if (!url) return true;
  if (url.startsWith('/assets/')) return !url.includes('..');
  return /^https?:\/\/[^\s"'<>]+$/i.test(url);
}

function hasValidImageMagicBytes(buf, ext) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return false;
  if (ext === 'png') return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47;
  if (ext === 'jpg') return buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF;
  if (ext === 'webp') return buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP';
  return false;
}

function maskEmail(email) {
  const [user, dom] = String(email || '').split('@');
  if (!user || !dom) return '***';
  return `${user.slice(0, 2)}***@${dom}`;
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; object-src 'none'"
};

function getResponseSecurityHeaders(req) {
  if (req && isSecureRequest(req)) {
    return { ...SECURITY_HEADERS, 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' };
  }
  return SECURITY_HEADERS;
}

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
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

function readRawBody(req, maxBytes = 1e6) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > maxBytes) {
        req.destroy();
        const err = new Error('Archivo o datos demasiado grandes (máx. 6 MB).');
        err.statusCode = 413;
        reject(err);
      }
    });
    req.on('end', () => resolve(raw));
    req.on('error', reject);
  });
}

async function readBody(req, maxBytes = 1e6) {
  const raw = await readRawBody(req, maxBytes);
  if (!raw) return {};
  try { return JSON.parse(raw); }
  catch {
    const err = new Error('JSON inválido');
    err.statusCode = 400;
    throw err;
  }
}

function getRequestOrigin(req, cfgBaseUrl) {
  if (cfgBaseUrl) return cfgBaseUrl;
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`).split(',')[0].trim();
  return `${proto}://${host}`;
}

function escAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildOgMetaBlock(req, urlObj, cleanPath) {
  const origin = getRequestOrigin(req, process.env.APP_BASE_URL ? String(process.env.APP_BASE_URL).replace(/\/$/, '') : '');
  const pageUrl = `${origin}${urlObj.pathname}${urlObj.search || ''}`;
  const ogImageUrl = `${origin}/assets/og-logo.jpg?v=3`;

  let title = 'Vazsquez Producciones — Cartelera y Boletos';
  let description = 'Creadores de Emociones. Elige tu función, selecciona tus asientos exactos en el mapa interactivo y recibe tus boletos QR al instante.';

  if (cleanPath === '/evento.html') {
    const evId = Number(urlObj.searchParams.get('id') || 0);
    const ev = evId ? db.prepare('SELECT title, subtitle, venue_name, city, event_date, event_time FROM events WHERE id = ?').get(evId) : null;
    if (ev) {
      title = `${ev.title} — Vazsquez Producciones`;
      description = `${ev.event_date} · ${ev.event_time} hrs · ${ev.venue_name} (${ev.city}). Selecciona tus asientos en el mapa interactivo y recibe tus boletos QR.`;
    } else {
      title = 'Seleccionar Asientos — Vazsquez Producciones';
      description = 'Selecciona tus asientos exactos en el mapa interactivo del teatro y recibe tus boletos QR de Vazsquez Producciones.';
    }
  } else if (cleanPath === '/admin.html') {
    title = 'Panel de Administración — Vazsquez Producciones';
    description = 'Vazsquez Producciones — Creadores de Emociones.';
  } else if (cleanPath === '/checador.html') {
    title = 'Checador QR — Vazsquez Producciones';
    description = 'Control de acceso y verificación de boletos QR — Vazsquez Producciones.';
  }

  return [
    '<!-- OG_META_START -->',
    `  <meta name="description" content="${escAttr(description)}">`,
    '  <meta property="og:type" content="website">',
    '  <meta property="og:locale" content="es_MX">',
    '  <meta property="og:site_name" content="Vazsquez Producciones">',
    `  <meta property="og:url" content="${escAttr(pageUrl)}">`,
    `  <meta property="og:title" content="${escAttr(title)}">`,
    `  <meta property="og:description" content="${escAttr(description)}">`,
    `  <meta property="og:image" content="${escAttr(ogImageUrl)}">`,
    `  <meta property="og:image:secure_url" content="${escAttr(ogImageUrl)}">`,
    '  <meta property="og:image:type" content="image/jpeg">',
    '  <meta property="og:image:width" content="1200">',
    '  <meta property="og:image:height" content="630">',
    '  <meta property="og:image:alt" content="Vazsquez Producciones — Creadores de Emociones">',
    `  <link rel="image_src" href="${escAttr(ogImageUrl)}">`,
    '  <meta name="twitter:card" content="summary_large_image">',
    `  <meta name="twitter:title" content="${escAttr(title)}">`,
    `  <meta name="twitter:description" content="${escAttr(description)}">`,
    `  <meta name="twitter:image" content="${escAttr(ogImageUrl)}">`,
    '  <!-- OG_META_END -->'
  ].join('\n');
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

const PUBLIC_HTML_ALLOWLIST = new Set(['index.html', 'evento.html', 'admin.html', 'checador.html', 'mapas.html']);
const PUBLIC_DIR_ALLOWLIST = new Set(['css', 'js', 'assets']);

function serveStatic(req, res, pathname, urlObj) {
  const secHeaders = getResponseSecurityHeaders(req);
  let cleanPath = pathname === '/' ? '/index.html' : pathname;
  try { cleanPath = decodeURIComponent(cleanPath); } catch {
    res.writeHead(400, secHeaders); return res.end('Bad Request');
  }
  if (cleanPath.includes('\0')) {
    res.writeHead(400, secHeaders); return res.end('Bad Request');
  }

  // Restrict full 19-venue catalog (mapas.html) strictly to admins!
  if (cleanPath === '/mapas.html') {
    const cookies = parseCookies(req);
    const user = getSessionUser(cookies.vp_session);
    if (!user || user.role !== 'admin') {
      res.writeHead(302, { ...secHeaders, Location: '/' });
      return res.end();
    }
  }
  const absPath = path.resolve(ROOT_DIR, '.' + cleanPath);
  if (!absPath.startsWith(ROOT_DIR + path.sep) && absPath !== ROOT_DIR) {
    res.writeHead(403, secHeaders); return res.end('Forbidden');
  }
  // Strict allowlist: ONLY explicit public HTML files and css/, js/, assets/ (no dotfiles, no .env, no package.json, no Dockerfile, no server.js, no db/, services/, data/, tests/)
  const rel = path.relative(ROOT_DIR, absPath);
  const segments = rel.split(path.sep);
  const hasDotSegment = segments.some(seg => seg.startsWith('.') || seg === '..');
  const isAllowedRootHtml = segments.length === 1 && PUBLIC_HTML_ALLOWLIST.has(segments[0]);
  const isAllowedPublicAsset = segments.length >= 2 && PUBLIC_DIR_ALLOWLIST.has(segments[0]);
  const ext = path.extname(absPath).toLowerCase();
  const isAllowedExt = Boolean(MIME_TYPES[ext]);

  if (hasDotSegment || !isAllowedExt || (!isAllowedRootHtml && !isAllowedPublicAsset)) {
    res.writeHead(403, secHeaders); return res.end('Forbidden');
  }

  fs.stat(absPath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { ...secHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Archivo no encontrado');
    }
    if (ext === '.html' && urlObj) {
      fs.readFile(absPath, 'utf8', (readErr, html) => {
        if (readErr) {
          res.writeHead(500, secHeaders); return res.end('Error leyendo página');
        }
        const rendered = html.includes('<!-- OG_META_START -->')
          ? html.replace(/<!-- OG_META_START -->[\s\S]*?<!-- OG_META_END -->/, buildOgMetaBlock(req, urlObj, cleanPath))
          : html;
        const buf = Buffer.from(rendered, 'utf8');
        res.writeHead(200, {
          ...secHeaders,
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': buf.length,
          'Cache-Control': 'no-cache'
        });
        if (req.method === 'HEAD') return res.end();
        return res.end(buf);
      });
      return;
    }
    res.writeHead(200, {
      ...secHeaders,
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600'
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(absPath).pipe(res);
  });
}

async function handleApi(req, res, urlObj) {
  const method = req.method;
  const pathname = urlObj.pathname;
  const cookies = parseCookies(req);
  const currentUser = getSessionUser(cookies.vp_session);

  // CSRF Defense-in-Depth: block cross-origin state-changing requests on cookie-authenticated sessions
  if (currentUser && ['POST', 'PUT', 'DELETE', 'PATCH'].includes(method) && pathname !== '/api/webhooks/ecartpay') {
    if (!isSameOrigin(req)) {
      return sendJson(res, 403, { error: 'Solicitud de origen cruzado bloqueada (CSRF).' });
    }
  }

  // === AUTH ===
  if (pathname === '/api/auth/me' && method === 'GET') {
    return sendJson(res, 200, { user: currentUser });
  }

  if (pathname === '/api/auth/register' && method === 'POST') {
    if (!checkRateLimit(`auth:${getClientIp(req)}`, 15, 15 * 60 * 1000)) {
      return sendJson(res, 429, { error: 'Demasiados intentos. Espera unos minutos e intenta de nuevo.' });
    }
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const phone = String(body.phone || '').trim();
    const password = String(body.password || '');

    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
      return sendJson(res, 400, { error: 'Completa tu nombre, un correo válido y una contraseña de al menos 6 caracteres.' });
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
      'Set-Cookie': buildSessionCookie(req, session.token, 7 * 86400)
    });
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    if (!checkRateLimit(`auth:${getClientIp(req)}`, 15, 15 * 60 * 1000)) {
      return sendJson(res, 429, { error: 'Demasiados intentos de inicio de sesión. Espera unos minutos.' });
    }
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
      'Set-Cookie': buildSessionCookie(req, session.token, 7 * 86400)
    });
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    deleteSession(cookies.vp_session);
    return sendJson(res, 200, { ok: true }, {
      'Set-Cookie': buildSessionCookie(req, '', 0)
    });
  }

  // === PUBLIC EVENTS ===
  if (pathname === '/api/events' && method === 'GET') {
    const includeAll = urlObj.searchParams.get('all') === '1' && currentUser && currentUser.role === 'admin';
    const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());
    const sql = `
      SELECT e.*,
        COALESCE((SELECT SUM(o.ticket_count) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed'), 0) AS sold_tickets
      FROM events e
      ${includeAll ? '' : "WHERE e.status IN ('published', 'sold_out') AND e.event_date >= ?"}
      ORDER BY e.featured DESC, e.event_date ASC, e.event_time ASC
    `;
    const rows = includeAll ? db.prepare(sql).all() : db.prepare(sql).all(todayIso);
    return sendJson(res, 200, { events: rows.map(formatEventRow) });
  }

  const eventMatch = pathname.match(/^\/api\/events\/(\d+)$/);
  if (eventMatch && method === 'GET') {
    releaseExpiredPendingOrders();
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

  // === ECARTPAY PUBLIC CONFIG & WEBHOOK ===
  if (pathname === '/api/payments/config' && method === 'GET') {
    const cfg = ecartpay.getConfig(db);
    return sendJson(res, 200, {
      provider: 'ecartpay',
      enabled: cfg.enabled,
      mode: cfg.mode,
      currency: 'MXN'
    });
  }

  if (pathname === '/api/webhooks/ecartpay' && method === 'POST') {
    if (!checkRateLimit(`webhook:${getClientIp(req)}`, 120, 60 * 1000)) {
      return sendJson(res, 429, { error: 'Demasiadas notificaciones de webhook.' });
    }
    const cfg = ecartpay.getConfig(db);
    if (!cfg.enabled) {
      return sendJson(res, 400, { error: 'eCartPay no está activo.' });
    }
    const rawBody = await readRawBody(req, 1e6);
    const sig = req.headers['x-pay-signature'] || req.headers['x-ecartpay-signature'] || req.headers['x-webhook-signature'] || '';
    if (!ecartpay.verifyWebhookSignature(rawBody, sig, cfg.webhookSecret)) {
      return sendJson(res, 401, { error: 'Firma de webhook inválida' });
    }
    let payload = {};
    try { payload = JSON.parse(rawBody || '{}'); } catch {}

    const refCode = payload.reference_id || payload.data?.reference_id || payload.reference || payload.data?.reference || '';
    const epId = payload.id || payload.order_id || payload.data?.id || '';
    const hashParam = urlObj.searchParams.get('hash') || '';
    if (hashParam && epId && !ecartpay.verifyOrderHash(epId, hashParam, cfg.privateKey)) {
      return sendJson(res, 401, { error: 'Hash de notificación inválido' });
    }
    let orderRow = refCode
      ? db.prepare('SELECT * FROM orders WHERE code = ?').get(refCode)
      : (epId ? db.prepare('SELECT * FROM orders WHERE ecartpay_order_id = ?').get(epId) : null);

    if (!orderRow || orderRow.payment_provider !== 'ecartpay') {
      return sendJson(res, 200, { received: true, matched: false });
    }

    // Never trust webhook payload alone: always verify live status with eCartPay API
    const remoteOrderId = orderRow.ecartpay_order_id || epId;
    if (!remoteOrderId) {
      return sendJson(res, 400, { error: 'Orden sin identificador de eCartPay.' });
    }
    let remoteStatus = '';
    try {
      const verified = await ecartpay.getOrderStatus(cfg, remoteOrderId);
      remoteStatus = String(verified?.status || '').toLowerCase();
    } catch (e) {
      console.error('[eCartPay webhook verify]', e.message);
      return sendJson(res, 502, { error: 'No se pudo verificar el estado del pago con eCartPay.' });
    }

    if (['paid', 'completed', 'approved', 'succeeded'].includes(remoteStatus)) {
      const wasPending = orderRow.payment_status !== 'paid';
      db.prepare("UPDATE orders SET payment_status = 'paid', status = 'confirmed', expires_at = '' WHERE id = ?").run(orderRow.id);
      if (wasPending && orderRow.buyer_phone) {
        const evInfo = db.prepare('SELECT title, venue_name, event_date, event_time FROM events WHERE id = ?').get(orderRow.event_id);
        if (evInfo) {
          whatsapp.sendOrderTickets({
            code: orderRow.code,
            buyerName: orderRow.buyer_name,
            buyerPhone: orderRow.buyer_phone,
            eventTitle: evInfo.title,
            venueName: evInfo.venue_name,
            eventDate: evInfo.event_date,
            eventTime: evInfo.event_time,
            ticketCount: orderRow.ticket_count,
            totalAmount: orderRow.total_amount
          }, getTicketsByOrderId(orderRow.id)).catch(() => {});
        }
      }
    } else if (['cancelled', 'canceled', 'failed', 'expired', 'refunded'].includes(remoteStatus)) {
      db.exec('BEGIN IMMEDIATE');
      db.prepare("UPDATE orders SET payment_status = 'failed', status = 'cancelled' WHERE id = ?").run(orderRow.id);
      db.prepare("UPDATE tickets SET status = 'cancelled' WHERE order_id = ?").run(orderRow.id);
      db.prepare('DELETE FROM reserved_seats WHERE order_id = ?').run(orderRow.id);
      db.exec('COMMIT');
    }

    return sendJson(res, 200, { received: true, matched: true, status: remoteStatus });
  }

  // === ORDERS (HARDENED AGAINST DOUBLE-BOOKING, OVERSELLING & PRICE SPOOFING) ===
  if (pathname === '/api/orders' && method === 'POST') {
    if (!checkRateLimit(`orders:${getClientIp(req)}`, 25, 10 * 60 * 1000)) {
      return sendJson(res, 429, { error: 'Demasiadas solicitudes de compra. Espera un momento e intenta de nuevo.' });
    }

    const body = await readBody(req);
    const eventId = Number(body.eventId);
    const rawSeats = Array.isArray(body.seats) ? body.seats : [];
    const rawGeneral = Array.isArray(body.general) ? body.general : [];
    const buyerName = String(body.buyerName || (currentUser ? currentUser.name : '')).trim();
    const buyerEmail = String(body.buyerEmail || (currentUser ? currentUser.email : '')).trim().toLowerCase();
    const buyerPhone = String(body.buyerPhone || (currentUser ? currentUser.phone : '')).trim();

    if (!eventId || (rawSeats.length === 0 && rawGeneral.length === 0)) {
      return sendJson(res, 400, { error: 'Selecciona al menos un asiento o boleto.' });
    }
    if (!buyerName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyerEmail)) {
      return sendJson(res, 400, { error: 'Ingresa un nombre y correo electrónico válido para emitir tus boletos.' });
    }

    const eventRow = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
    if (!eventRow || eventRow.status !== 'published') {
      return sendJson(res, 400, { error: 'Este evento no está disponible para compra.' });
    }
    if (String(eventRow.event_date || '') < todayMexicoIso()) {
      return sendJson(res, 400, { error: 'Esta función ya concluyó y no acepta nuevas compras.' });
    }

    const venueDef = getVenue(eventRow.venue_key);
    if (!venueDef) {
      return sendJson(res, 500, { error: 'Configuración de recinto no encontrada en el servidor.' });
    }

    const prices = JSON.parse(eventRow.prices_json || '{}');

    // 1. Authoritatively validate every numbered seat (ignore client-supplied zone/row/number/price!)
    const seenSeatIds = new Set();
    const verifiedSeats = [];
    const lineItems = [];
    let totalAmount = 0;
    let ticketCount = 0;

    for (const s of rawSeats) {
      const seatId = String(s?.id || '').trim();
      if (!seatId || seenSeatIds.has(seatId)) {
        return sendJson(res, 400, { error: 'Selección de asientos inválida o duplicada.' });
      }
      const realSeat = venueDef.seatMap.get(seatId);
      if (!realSeat) {
        return sendJson(res, 400, { error: `El asiento "${seatId}" no existe en este recinto.` });
      }
      const unitPrice = Number(prices[realSeat.zone]);
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        return sendJson(res, 400, { error: `La zona "${realSeat.zone}" no tiene un precio válido configurado.` });
      }
      seenSeatIds.add(seatId);
      verifiedSeats.push(realSeat);
      totalAmount += unitPrice;
      ticketCount += 1;
      lineItems.push({
        name: `${eventRow.title} — ${realSeat.zone.toUpperCase()} (Fila ${realSeat.row} Asiento ${realSeat.number})`,
        quantity: 1,
        price: unitPrice
      });
    }

    // 2. Authoritatively validate every General Admission area (aggregate duplicates & check integer qty)
    const generalByArea = new Map();
    for (const g of rawGeneral) {
      const areaId = String(g?.areaId || '').trim();
      const qty = Number(g?.qty);
      if (!areaId || !Number.isInteger(qty) || qty <= 0) {
        return sendJson(res, 400, { error: 'Cantidad inválida para zona sin numeración.' });
      }
      const realArea = venueDef.generalMap.get(areaId);
      if (!realArea) {
        return sendJson(res, 400, { error: `La zona general "${areaId}" no existe en este recinto.` });
      }
      generalByArea.set(areaId, (generalByArea.get(areaId) || 0) + qty);
    }

    const verifiedGeneral = [];
    for (const [areaId, qty] of generalByArea.entries()) {
      const realArea = venueDef.generalMap.get(areaId);
      const unitPrice = Number(prices[realArea.zone]);
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        return sendJson(res, 400, { error: `La zona "${realArea.zone}" no tiene un precio válido configurado.` });
      }
      verifiedGeneral.push({
        areaId: realArea.id,
        label: realArea.label,
        zone: realArea.zone,
        qty
      });
      totalAmount += unitPrice * qty;
      ticketCount += qty;
      lineItems.push({
        name: `${eventRow.title} — ${realArea.label}`,
        quantity: qty,
        price: unitPrice
      });
    }

    if (ticketCount === 0 || ticketCount > 12) {
      return sendJson(res, 400, { error: 'Cantidad de boletos inválida (mínimo 1, máximo 12 por orden).' });
    }

    // Release any expired pending holds before atomic reservation
    releaseExpiredPendingOrders();

    const cfg = ecartpay.getConfig(db);
    const useEcartpay = cfg.enabled;
    const code = 'VP-' + new Date().getFullYear() + '-' + crypto.randomBytes(6).toString('hex').toUpperCase();
    const expiresAt = useEcartpay ? new Date(Date.now() + PENDING_HOLD_MINUTES * 60 * 1000).toISOString() : '';

    let orderId;
    try {
      db.exec('BEGIN IMMEDIATE');

      // Atomic General Admission capacity check (prevents overselling under concurrency!)
      if (verifiedGeneral.length > 0) {
        const activeGenOrders = db.prepare("SELECT general_json FROM orders WHERE event_id = ? AND status = 'confirmed'").all(eventId);
        const soldByArea = {};
        for (const row of activeGenOrders) {
          try {
            const arr = JSON.parse(row.general_json || '[]');
            for (const item of arr) {
              soldByArea[item.areaId] = (soldByArea[item.areaId] || 0) + Number(item.qty || 0);
            }
          } catch {}
        }
        for (const g of verifiedGeneral) {
          const realArea = venueDef.generalMap.get(g.areaId);
          const alreadySold = soldByArea[g.areaId] || 0;
          if (alreadySold + g.qty > realArea.capacity) {
            const remaining = Math.max(0, realArea.capacity - alreadySold);
            db.exec('ROLLBACK');
            return sendJson(res, 409, {
              error: `Cupo insuficiente en ${realArea.label}. Solo quedan ${remaining} lugares disponibles.`
            });
          }
        }
      }

      const orderInfo = db.prepare(`
        INSERT INTO orders (code, user_id, event_id, buyer_name, buyer_email, buyer_phone, seats_json, general_json, ticket_count, total_amount, status, payment_provider, payment_status, expires_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?)
      `).run(
        code,
        currentUser ? currentUser.id : null,
        eventId,
        buyerName,
        buyerEmail,
        buyerPhone,
        JSON.stringify(verifiedSeats),
        JSON.stringify(verifiedGeneral),
        ticketCount,
        totalAmount,
        useEcartpay ? 'ecartpay' : 'demo',
        useEcartpay ? 'pending' : 'paid',
        expiresAt
      );
      orderId = Number(orderInfo.lastInsertRowid);
      const insSeat = db.prepare('INSERT INTO reserved_seats (event_id, seat_id, order_id) VALUES (?, ?, ?)');
      for (const s of verifiedSeats) {
        insSeat.run(eventId, s.id, orderId);
      }
      var createdTickets = createTicketsForOrder(orderId, eventId, verifiedSeats, verifiedGeneral);
      db.exec('COMMIT');
    } catch (err) {
      try { db.exec('ROLLBACK'); } catch {}
      if (String(err.message).includes('UNIQUE')) {
        return sendJson(res, 409, { error: 'Uno o más asientos seleccionados ya fueron comprados. Actualiza el mapa e intenta de nuevo.' });
      }
      throw err;
    }

    let payment = { provider: 'demo', status: 'paid', payLink: '' };
    if (useEcartpay) {
      try {
        const origin = getRequestOrigin(req, cfg.appBaseUrl);
        const ep = await ecartpay.createCheckoutOrder(cfg, {
          orderCode: code,
          notifyUrl: `${origin}/api/webhooks/ecartpay`,
          redirectUrl: `${origin}/evento.html?id=${eventId}&order=${encodeURIComponent(code)}&payment=return`,
          items: lineItems,
          customer: { name: buyerName, email: buyerEmail, phone: buyerPhone }
        });
        db.prepare('UPDATE orders SET ecartpay_order_id = ?, ecartpay_pay_link = ? WHERE id = ?')
          .run(ep.ecartpayOrderId, ep.payLink, orderId);
        payment = { provider: 'ecartpay', status: 'pending', payLink: ep.payLink, ecartpayOrderId: ep.ecartpayOrderId };
      } catch (err) {
        db.exec('BEGIN IMMEDIATE');
        db.prepare("UPDATE orders SET status = 'cancelled', payment_status = 'failed' WHERE id = ?").run(orderId);
        db.prepare("UPDATE tickets SET status = 'cancelled' WHERE order_id = ?").run(orderId);
        db.prepare('DELETE FROM reserved_seats WHERE order_id = ?').run(orderId);
        db.exec('COMMIT');
        return sendJson(res, 502, { error: `No se pudo iniciar el pago en eCartPay: ${err.message}` });
      }
    }

    const createdOrderObj = {
      id: orderId,
      code,
      eventId,
      eventTitle: eventRow.title,
      venueName: eventRow.venue_name,
      eventDate: eventRow.event_date,
      eventTime: eventRow.event_time,
      buyerName,
      buyerEmail,
      buyerPhone,
      seats: verifiedSeats,
      general: verifiedGeneral,
      tickets: payment.status === 'paid' ? createdTickets : [],
      ticketCount,
      totalAmount,
      paymentProvider: payment.provider,
      paymentStatus: payment.status
    };

    // Automatically deliver QR tickets via WhatsApp when paid immediately (Demo mode)
    if (payment.status === 'paid' && buyerPhone) {
      whatsapp.sendOrderTickets(createdOrderObj, createdTickets).catch(() => {});
    }

    return sendJson(res, 201, {
      order: createdOrderObj,
      payment
    });
  }

  const orderByCodeMatch = pathname.match(/^\/api\/orders\/by-code\/([A-Za-z0-9-]+)$/);
  if (orderByCodeMatch && method === 'GET') {
    if (!checkRateLimit(`orderLookup:${getClientIp(req)}`, 40, 5 * 60 * 1000)) {
      return sendJson(res, 429, { error: 'Demasiadas consultas de orden. Intenta de nuevo en unos minutos.' });
    }
    const code = orderByCodeMatch[1];
    const row = db.prepare(`
      SELECT o.*, e.title AS event_title, e.venue_name, e.city, e.event_date, e.event_time
      FROM orders o
      JOIN events e ON e.id = o.event_id
      WHERE o.code = ?
    `).get(code);
    if (!row) return sendJson(res, 404, { error: 'Orden no encontrada' });

    let paymentStatus = row.payment_status || 'paid';
    const cfg = ecartpay.getConfig(db);
    if (cfg.enabled && row.payment_provider === 'ecartpay' && paymentStatus === 'pending' && row.ecartpay_order_id) {
      try {
        const verified = await ecartpay.getOrderStatus(cfg, row.ecartpay_order_id);
        const st = String(verified?.status || '').toLowerCase();
        if (['paid', 'completed', 'approved', 'succeeded'].includes(st)) {
          paymentStatus = 'paid';
          const upd = db.prepare("UPDATE orders SET payment_status = 'paid', status = 'confirmed', expires_at = '' WHERE id = ? AND payment_status != 'paid'").run(row.id);
          if (upd.changes === 1 && row.buyer_phone) {
            whatsapp.sendOrderTickets({
              code: row.code,
              buyerName: row.buyer_name,
              buyerPhone: row.buyer_phone,
              eventTitle: row.event_title,
              venueName: row.venue_name,
              eventDate: row.event_date,
              eventTime: row.event_time,
              ticketCount: row.ticket_count,
              totalAmount: row.total_amount
            }, getTicketsByOrderId(row.id)).catch(() => {});
          }
        } else if (['cancelled', 'canceled', 'failed', 'expired'].includes(st)) {
          paymentStatus = 'failed';
          db.exec('BEGIN IMMEDIATE');
          db.prepare("UPDATE orders SET payment_status = 'failed', status = 'cancelled' WHERE id = ?").run(row.id);
          db.prepare("UPDATE tickets SET status = 'cancelled' WHERE order_id = ?").run(row.id);
          db.prepare('DELETE FROM reserved_seats WHERE order_id = ?').run(row.id);
          db.exec('COMMIT');
        }
      } catch (e) {
        console.error('[eCartPay status check]', e.message);
      }
    }

    const isOwnerOrAdmin = currentUser && (
      currentUser.role === 'admin' ||
      currentUser.id === row.user_id ||
      String(currentUser.email).toLowerCase() === String(row.buyer_email).toLowerCase()
    );

    return sendJson(res, 200, {
      order: {
        id: row.id,
        code: row.code,
        eventId: row.event_id,
        eventTitle: row.event_title,
        venueName: row.venue_name,
        city: row.city,
        eventDate: row.event_date,
        eventTime: row.event_time,
        buyerName: row.buyer_name,
        buyerEmail: isOwnerOrAdmin ? row.buyer_email : maskEmail(row.buyer_email),
        seats: JSON.parse(row.seats_json || '[]'),
        general: JSON.parse(row.general_json || '[]'),
        tickets: paymentStatus === 'paid' && row.status === 'confirmed' ? getTicketsByOrderId(row.id) : [],
        ticketCount: row.ticket_count,
        totalAmount: row.total_amount,
        status: row.status,
        paymentProvider: row.payment_provider || 'demo',
        paymentStatus,
        payLink: row.ecartpay_pay_link || ''
      }
    });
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
      tickets: (r.payment_status || 'paid') === 'paid' && r.status === 'confirmed' ? getTicketsByOrderId(r.id) : [],
      ticketCount: r.ticket_count,
      totalAmount: r.total_amount,
      status: r.status,
      createdAt: r.created_at
    }));
    return sendJson(res, 200, { orders });
  }

  // === CHECKER ROUTES (CHECKER & ADMIN ONLY) ===
  if (pathname.startsWith('/api/checker/')) {
    if (!currentUser || !['checker', 'admin'].includes(currentUser.role)) {
      return sendJson(res, 403, { error: 'Acceso restringido a personal de acceso (Checador o Administrador).' });
    }

    if (pathname === '/api/checker/events' && method === 'GET') {
      releaseExpiredPendingOrders();
      const rows = db.prepare(`
        SELECT e.id, e.title, e.venue_name, e.city, e.event_date, e.event_time, e.status,
          COALESCE((SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status IN ('valid','checked_in')), 0) AS total_tickets,
          COALESCE((SELECT COUNT(*) FROM tickets t WHERE t.event_id = e.id AND t.status = 'checked_in'), 0) AS checked_in_tickets
        FROM events e
        ORDER BY e.event_date ASC, e.event_time ASC
      `).all();
      return sendJson(res, 200, { events: rows });
    }

    if (pathname === '/api/checker/recent' && method === 'GET') {
      const eventId = Number(urlObj.searchParams.get('eventId') || 0);
      const rows = db.prepare(`
        SELECT t.ticket_code, t.seat_label, t.zone, t.checked_in_at,
               o.code AS order_code, o.buyer_name,
               e.title AS event_title,
               u.name AS checker_name
        FROM tickets t
        JOIN orders o ON o.id = t.order_id
        JOIN events e ON e.id = t.event_id
        LEFT JOIN users u ON u.id = t.checked_in_by
        WHERE t.status = 'checked_in' ${eventId ? 'AND t.event_id = ?' : ''}
        ORDER BY t.checked_in_at DESC
        LIMIT 30
      `).all(...(eventId ? [eventId] : []));
      return sendJson(res, 200, { recent: rows });
    }

    if ((pathname === '/api/checker/verify' || pathname === '/api/checker/checkin') && method === 'POST') {
      if (!checkRateLimit(`checker:${currentUser.id}`, 180, 60 * 1000)) {
        return sendJson(res, 429, { error: 'Demasiados escaneos por minuto.' });
      }
      releaseExpiredPendingOrders();
      const b = await readBody(req);
      const rawCode = String(b.code || b.qrToken || '').trim();
      const expectedEventId = Number(b.eventId || 0);
      const doCheckin = pathname === '/api/checker/checkin';

      if (!rawCode) {
        return sendJson(res, 400, { valid: false, reason: 'EMPTY', error: 'Ingresa o escanea un código QR.' });
      }

      let ticketCode = '';
      if (rawCode.startsWith('VP1.')) {
        const verified = verifyQrToken(rawCode);
        if (!verified.validFormat) {
          return sendJson(res, 400, {
            valid: false,
            reason: 'FORGED_QR',
            error: 'Código QR inválido o alterado (firma criptográfica incorrecta).'
          });
        }
        ticketCode = verified.ticketCode;
      } else if (/^TKT-[A-F0-9]{10}$/i.test(rawCode)) {
        ticketCode = rawCode.toUpperCase();
      } else {
        return sendJson(res, 400, {
          valid: false,
          reason: 'INVALID_FORMAT',
          error: 'Formato de boleto no reconocido.'
        });
      }

      const fetchTicket = () => db.prepare(`
        SELECT t.*, o.code AS order_code, o.buyer_name, o.status AS order_status, o.payment_status,
               e.title AS event_title, e.venue_name, e.event_date, e.event_time,
               u.name AS checked_in_by_name
        FROM tickets t
        JOIN orders o ON o.id = t.order_id
        JOIN events e ON e.id = t.event_id
        LEFT JOIN users u ON u.id = t.checked_in_by
        WHERE t.ticket_code = ?
      `).get(ticketCode);

      if (!doCheckin) {
        const t = fetchTicket();
        if (!t) return sendJson(res, 404, { valid: false, reason: 'NOT_FOUND', error: 'Boleto no encontrado en el sistema.' });
        if (expectedEventId && t.event_id !== expectedEventId) {
          return sendJson(res, 400, { valid: false, reason: 'WRONG_EVENT', error: `Este boleto pertenece a otro evento: ${t.event_title}`, ticket: t });
        }
        if (t.order_status !== 'confirmed' || t.status === 'cancelled') {
          return sendJson(res, 400, { valid: false, reason: 'CANCELLED', error: 'Boleto CANCELADO.', ticket: t });
        }
        if (t.payment_status !== 'paid') {
          return sendJson(res, 400, { valid: false, reason: 'UNPAID', error: 'El pago de este boleto aún no está confirmado.', ticket: t });
        }
        if (t.status === 'checked_in') {
          return sendJson(res, 409, {
            valid: false,
            reason: 'ALREADY_USED',
            error: `BOLETO YA USADO (${t.checked_in_at}${t.checked_in_by_name ? ' por ' + t.checked_in_by_name : ''}).`,
            ticket: t
          });
        }
        return sendJson(res, 200, { valid: true, reason: 'VALID', ticket: t });
      }

      // Atomic check-in inside BEGIN IMMEDIATE (prevents concurrent screenshot double-entry!)
      try {
        db.exec('BEGIN IMMEDIATE');
        const t = fetchTicket();
        if (!t) {
          db.exec('ROLLBACK');
          return sendJson(res, 404, { valid: false, reason: 'NOT_FOUND', error: 'Boleto no encontrado en el sistema.' });
        }
        if (expectedEventId && t.event_id !== expectedEventId) {
          db.exec('ROLLBACK');
          return sendJson(res, 400, { valid: false, reason: 'WRONG_EVENT', error: `Boleto de otro evento: ${t.event_title}`, ticket: t });
        }
        if (t.order_status !== 'confirmed' || t.status === 'cancelled') {
          db.exec('ROLLBACK');
          return sendJson(res, 400, { valid: false, reason: 'CANCELLED', error: 'Boleto CANCELADO. Acceso denegado.', ticket: t });
        }
        if (t.payment_status !== 'paid') {
          db.exec('ROLLBACK');
          return sendJson(res, 400, { valid: false, reason: 'UNPAID', error: 'Pago pendiente o no confirmado. Acceso denegado.', ticket: t });
        }
        if (t.status === 'checked_in') {
          db.exec('ROLLBACK');
          return sendJson(res, 409, {
            valid: false,
            reason: 'ALREADY_USED',
            error: `BOLETO YA USADO el ${t.checked_in_at}${t.checked_in_by_name ? ' (' + t.checked_in_by_name + ')' : ''}.`,
            ticket: t
          });
        }

        const nowIso = new Date().toISOString();
        const upd = db.prepare(`
          UPDATE tickets
          SET status = 'checked_in', checked_in_at = ?, checked_in_by = ?
          WHERE id = ? AND status = 'valid'
        `).run(nowIso, currentUser.id, t.id);

        if (upd.changes !== 1) {
          db.exec('ROLLBACK');
          return sendJson(res, 409, { valid: false, reason: 'ALREADY_USED', error: 'BOLETO YA USADO.' });
        }
        db.exec('COMMIT');

        const updated = fetchTicket();
        return sendJson(res, 200, {
          valid: true,
          checkedIn: true,
          reason: 'ADMITTED',
          message: 'ACCESO PERMITIDO',
          ticket: updated
        });
      } catch (err) {
        try { db.exec('ROLLBACK'); } catch {}
        throw err;
      }
    }

    return sendJson(res, 404, { error: 'Ruta de checador no encontrada' });
  }

  // === ADMIN ROUTES (STRICT ROLE CHECK) ===
  if (pathname.startsWith('/api/admin/')) {
    if (!currentUser || currentUser.role !== 'admin') {
      return sendJson(res, 403, { error: 'Acceso restringido a administradores.' });
    }

    // === ADMIN WHATSAPP QR BOT ===
    if (pathname === '/api/admin/whatsapp/status' && method === 'GET') {
      return sendJson(res, 200, whatsapp.getStatus());
    }

    if (pathname === '/api/admin/whatsapp/connect' && method === 'POST') {
      const st = await whatsapp.connect();
      return sendJson(res, 200, st);
    }

    if (pathname === '/api/admin/whatsapp/disconnect' && method === 'POST') {
      const st = await whatsapp.disconnect();
      return sendJson(res, 200, st);
    }

    if (pathname === '/api/admin/whatsapp/test' && method === 'POST') {
      const b = await readBody(req);
      try {
        const result = await whatsapp.sendTestMessage(b.phone);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    const resendWaMatch = pathname.match(/^\/api\/admin\/orders\/(\d+)\/resend-whatsapp$/);
    if (resendWaMatch && method === 'POST') {
      const orderId = Number(resendWaMatch[1]);
      const row = db.prepare(`
        SELECT o.*, e.title AS event_title, e.venue_name, e.event_date, e.event_time
        FROM orders o JOIN events e ON e.id = o.event_id
        WHERE o.id = ?
      `).get(orderId);
      if (!row) return sendJson(res, 404, { error: 'Orden no encontrada' });
      if (row.status !== 'confirmed') return sendJson(res, 400, { error: 'La orden está cancelada.' });
      const b = await readBody(req);
      const phone = String(b.phone || row.buyer_phone || '').trim();
      if (!phone) return sendJson(res, 400, { error: 'Esta orden no tiene teléfono de WhatsApp registrado.' });

      const result = await whatsapp.sendOrderTickets({
        code: row.code,
        buyerName: row.buyer_name,
        buyerPhone: phone,
        eventTitle: row.event_title,
        venueName: row.venue_name,
        eventDate: row.event_date,
        eventTime: row.event_time,
        ticketCount: row.ticket_count,
        totalAmount: row.total_amount
      }, getTicketsByOrderId(row.id));

      if (!result.sent) {
        return sendJson(res, 400, { error: result.error || `No se pudo enviar (${result.reason})` });
      }
      return sendJson(res, 200, result);
    }

    // === ADMIN DAILY SALES REPORT ===
    if ((pathname === '/api/admin/sales/daily' || pathname === '/api/admin/sales/daily/export.csv') && method === 'GET') {
      releaseExpiredPendingOrders();
      const eventId = Number(urlObj.searchParams.get('eventId') || 0);
      const daysParam = String(urlObj.searchParams.get('days') || '30');
      const daysNum = daysParam === 'all' ? 0 : Math.min(365, Math.max(1, Number(daysParam) || 30));

      const todayStr = new Date().toISOString().slice(0, 10);
      const startStr = daysNum > 0
        ? new Date(Date.now() - (daysNum - 1) * 86400000).toISOString().slice(0, 10)
        : '';

      const where = ["o.status = 'confirmed'", "o.payment_status = 'paid'"];
      const params = [];
      if (eventId > 0) {
        where.push('o.event_id = ?');
        params.push(eventId);
      }
      if (startStr) {
        where.push('substr(o.created_at, 1, 10) >= ?');
        params.push(startStr);
      }

      const rawRows = db.prepare(`
        SELECT
          substr(o.created_at, 1, 10) AS day,
          COUNT(*) AS orders_count,
          SUM(CASE WHEN COALESCE(o.is_courtesy, 0) = 0 THEN 1 ELSE 0 END) AS paid_orders,
          SUM(CASE WHEN COALESCE(o.is_courtesy, 0) = 1 THEN 1 ELSE 0 END) AS courtesy_orders,
          COALESCE(SUM(CASE WHEN COALESCE(o.is_courtesy, 0) = 0 THEN o.ticket_count ELSE 0 END), 0) AS paid_tickets,
          COALESCE(SUM(CASE WHEN COALESCE(o.is_courtesy, 0) = 1 THEN o.ticket_count ELSE 0 END), 0) AS courtesy_tickets,
          COALESCE(SUM(o.ticket_count), 0) AS total_tickets,
          COALESCE(SUM(o.total_amount), 0) AS revenue
        FROM orders o
        WHERE ${where.join(' AND ')}
        GROUP BY substr(o.created_at, 1, 10)
        ORDER BY day ASC
      `).all(...params);

      const byDay = new Map();
      for (const r of rawRows) {
        byDay.set(r.day, {
          day: r.day,
          ordersCount: Number(r.orders_count || 0),
          paidOrders: Number(r.paid_orders || 0),
          courtesyOrders: Number(r.courtesy_orders || 0),
          paidTickets: Number(r.paid_tickets || 0),
          courtesyTickets: Number(r.courtesy_tickets || 0),
          totalTickets: Number(r.total_tickets || 0),
          revenue: Number(r.revenue || 0)
        });
      }

      let daysSeries = [];
      if (daysNum > 0) {
        for (let i = daysNum - 1; i >= 0; i--) {
          const dStr = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
          daysSeries.push(byDay.get(dStr) || {
            day: dStr,
            ordersCount: 0,
            paidOrders: 0,
            courtesyOrders: 0,
            paidTickets: 0,
            courtesyTickets: 0,
            totalTickets: 0,
            revenue: 0
          });
        }
      } else {
        daysSeries = Array.from(byDay.values());
      }

      const totals = daysSeries.reduce((acc, d) => {
        acc.totalOrders += d.ordersCount;
        acc.paidTickets += d.paidTickets;
        acc.courtesyTickets += d.courtesyTickets;
        acc.totalTickets += d.totalTickets;
        acc.totalRevenue += d.revenue;
        if (d.totalTickets > 0) acc.activeDays += 1;
        if (!acc.bestDay || d.totalTickets > acc.bestDay.totalTickets) {
          acc.bestDay = { day: d.day, totalTickets: d.totalTickets, revenue: d.revenue };
        }
        return acc;
      }, { totalOrders: 0, paidTickets: 0, courtesyTickets: 0, totalTickets: 0, totalRevenue: 0, activeDays: 0, bestDay: null });

      totals.avgTicketsPerActiveDay = totals.activeDays > 0 ? +(totals.totalTickets / totals.activeDays).toFixed(1) : 0;

      if (pathname === '/api/admin/sales/daily/export.csv') {
        const header = ['Fecha', 'Órdenes', 'Boletos Pagados', 'Cortesías', 'Total Boletos', 'Ingresos (MXN)'];
        const lines = [header.map(csvEscapeCell).join(',')];
        [...daysSeries].reverse().forEach(d => {
          lines.push([d.day, d.ordersCount, d.paidTickets, d.courtesyTickets, d.totalTickets, d.revenue].map(csvEscapeCell).join(','));
        });
        res.writeHead(200, {
          ...getResponseSecurityHeaders(req),
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="ventas-diarias-vp-${todayStr}.csv"`
        });
        return res.end('\uFEFF' + lines.join('\n'));
      }

      return sendJson(res, 200, {
        eventId: eventId || null,
        daysRange: daysParam,
        today: todayStr,
        totals,
        days: daysSeries
      });
    }

    // === ADMIN COURTESY TICKETS (LIST + ISSUE WITH ATOMIC SEAT LOCK & AUDIT) ===
    if (pathname === '/api/admin/courtesies' && method === 'GET') {
      releaseExpiredPendingOrders();
      const eventId = Number(urlObj.searchParams.get('eventId') || 0);
      const rows = db.prepare(`
        SELECT o.*,
               e.title AS event_title, e.venue_name, e.city, e.event_date, e.event_time,
               u.name AS issued_by_name, u.email AS issued_by_email
        FROM orders o
        JOIN events e ON e.id = o.event_id
        LEFT JOIN users u ON u.id = o.issued_by
        WHERE COALESCE(o.is_courtesy, 0) = 1 ${eventId > 0 ? 'AND o.event_id = ?' : ''}
        ORDER BY o.created_at DESC, o.id DESC
        LIMIT 300
      `).all(...(eventId > 0 ? [eventId] : []));

      let totalTickets = 0;
      let activeTickets = 0;
      let checkedInTickets = 0;
      let cancelledTickets = 0;

      const courtesies = rows.map(r => {
        const tickets = getTicketsByOrderId(r.id);
        for (const t of tickets) {
          totalTickets += 1;
          if (t.status === 'checked_in') checkedInTickets += 1;
          else if (t.status === 'cancelled' || r.status === 'cancelled') cancelledTickets += 1;
          else activeTickets += 1;
        }
        return {
          id: r.id,
          code: r.code,
          eventId: r.event_id,
          eventTitle: r.event_title,
          venueName: r.venue_name,
          city: r.city,
          eventDate: r.event_date,
          eventTime: r.event_time,
          recipientName: r.buyer_name,
          recipientEmail: r.buyer_email,
          recipientPhone: r.buyer_phone,
          reason: r.courtesy_reason || 'Cortesía',
          issuedBy: r.issued_by || null,
          issuedByName: r.issued_by_name || 'Administrador',
          seats: JSON.parse(r.seats_json || '[]'),
          general: JSON.parse(r.general_json || '[]'),
          tickets,
          ticketCount: r.ticket_count,
          status: r.status,
          createdAt: r.created_at
        };
      });

      return sendJson(res, 200, {
        summary: {
          totalOrders: courtesies.length,
          totalTickets,
          activeTickets,
          checkedInTickets,
          cancelledTickets
        },
        courtesies
      });
    }

    if (pathname === '/api/admin/courtesies' && method === 'POST') {
      const b = await readBody(req);
      const eventId = Number(b.eventId);
      const rawSeats = Array.isArray(b.seats) ? b.seats : [];
      const rawGeneral = Array.isArray(b.general) ? b.general : [];
      const recipientName = String(b.recipientName || '').trim();
      const rawEmail = String(b.recipientEmail || '').trim().toLowerCase();
      const recipientEmail = rawEmail || 'cortesia@vazsquezproducciones.com';
      const recipientPhone = String(b.recipientPhone || '').trim();
      const reasonBase = String(b.reason || 'Invitado VIP').trim();
      const notes = String(b.notes || '').trim();
      const courtesyReason = notes ? `${reasonBase} — ${notes}` : reasonBase;

      if (!eventId || (rawSeats.length === 0 && rawGeneral.length === 0)) {
        return sendJson(res, 400, { error: 'Selecciona un evento y al menos un asiento o lugar para emitir la cortesía.' });
      }
      if (!recipientName) {
        return sendJson(res, 400, { error: 'Ingresa el nombre del invitado o beneficiario de la cortesía.' });
      }
      if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        return sendJson(res, 400, { error: 'El correo electrónico del invitado no es válido.' });
      }

      const eventRow = db.prepare('SELECT * FROM events WHERE id = ?').get(eventId);
      if (!eventRow) {
        return sendJson(res, 404, { error: 'Evento no encontrado.' });
      }

      const venueDef = getVenue(eventRow.venue_key);
      if (!venueDef) {
        return sendJson(res, 500, { error: 'Configuración de recinto no encontrada en el servidor.' });
      }

      // 1. Validate numbered seats authoritatively
      const seenSeatIds = new Set();
      const verifiedSeats = [];
      let ticketCount = 0;
      for (const s of rawSeats) {
        const seatId = String(typeof s === 'string' ? s : (s?.id || '')).trim();
        if (!seatId || seenSeatIds.has(seatId)) {
          return sendJson(res, 400, { error: 'Selección de asientos inválida o duplicada.' });
        }
        const realSeat = venueDef.seatMap.get(seatId);
        if (!realSeat) {
          return sendJson(res, 400, { error: `El asiento "${seatId}" no existe en este recinto.` });
        }
        seenSeatIds.add(seatId);
        verifiedSeats.push(realSeat);
        ticketCount += 1;
      }

      // 2. Validate General Admission areas authoritatively
      const generalByArea = new Map();
      for (const g of rawGeneral) {
        const areaId = String(g?.areaId || '').trim();
        const qty = Number(g?.qty);
        if (!areaId || !Number.isInteger(qty) || qty <= 0) {
          return sendJson(res, 400, { error: 'Cantidad inválida para zona sin numeración.' });
        }
        const realArea = venueDef.generalMap.get(areaId);
        if (!realArea) {
          return sendJson(res, 400, { error: `La zona general "${areaId}" no existe en este recinto.` });
        }
        generalByArea.set(areaId, (generalByArea.get(areaId) || 0) + qty);
      }

      const verifiedGeneral = [];
      for (const [areaId, qty] of generalByArea.entries()) {
        const realArea = venueDef.generalMap.get(areaId);
        verifiedGeneral.push({
          areaId: realArea.id,
          label: realArea.label,
          zone: realArea.zone,
          qty
        });
        ticketCount += qty;
      }

      if (ticketCount === 0 || ticketCount > 30) {
        return sendJson(res, 400, { error: 'Cantidad inválida (mínimo 1, máximo 30 boletos por cortesía).' });
      }

      releaseExpiredPendingOrders();
      const code = 'VP-CORT-' + crypto.randomBytes(4).toString('hex').toUpperCase();

      let orderId;
      let createdTickets;
      try {
        db.exec('BEGIN IMMEDIATE');

        if (verifiedGeneral.length > 0) {
          const activeGenOrders = db.prepare("SELECT general_json FROM orders WHERE event_id = ? AND status = 'confirmed'").all(eventId);
          const soldByArea = {};
          for (const row of activeGenOrders) {
            try {
              const arr = JSON.parse(row.general_json || '[]');
              for (const item of arr) {
                soldByArea[item.areaId] = (soldByArea[item.areaId] || 0) + Number(item.qty || 0);
              }
            } catch {}
          }
          for (const g of verifiedGeneral) {
            const realArea = venueDef.generalMap.get(g.areaId);
            const alreadySold = soldByArea[g.areaId] || 0;
            if (alreadySold + g.qty > realArea.capacity) {
              const remaining = Math.max(0, realArea.capacity - alreadySold);
              db.exec('ROLLBACK');
              return sendJson(res, 409, {
                error: `Cupo insuficiente en ${realArea.label}. Solo quedan ${remaining} lugares disponibles.`
              });
            }
          }
        }

        const orderInfo = db.prepare(`
          INSERT INTO orders (code, user_id, event_id, buyer_name, buyer_email, buyer_phone, seats_json, general_json, ticket_count, total_amount, status, payment_provider, payment_status, expires_at, is_courtesy, courtesy_reason, issued_by)
          VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, 0, 'confirmed', 'courtesy', 'paid', '', 1, ?, ?)
        `).run(
          code,
          eventId,
          recipientName,
          recipientEmail,
          recipientPhone,
          JSON.stringify(verifiedSeats),
          JSON.stringify(verifiedGeneral),
          ticketCount,
          courtesyReason,
          currentUser.id
        );
        orderId = Number(orderInfo.lastInsertRowid);
        const insSeat = db.prepare('INSERT INTO reserved_seats (event_id, seat_id, order_id) VALUES (?, ?, ?)');
        for (const s of verifiedSeats) {
          insSeat.run(eventId, s.id, orderId);
        }
        createdTickets = createTicketsForOrder(orderId, eventId, verifiedSeats, verifiedGeneral);
        db.exec('COMMIT');
      } catch (err) {
        try { db.exec('ROLLBACK'); } catch {}
        if (String(err.message).includes('UNIQUE')) {
          return sendJson(res, 409, { error: 'Uno o más asientos seleccionados ya están ocupados. Actualiza el mapa e intenta de nuevo.' });
        }
        throw err;
      }

      const createdOrderObj = {
        id: orderId,
        code,
        eventId,
        eventTitle: eventRow.title,
        venueName: eventRow.venue_name,
        eventDate: eventRow.event_date,
        eventTime: eventRow.event_time,
        buyerName: recipientName,
        buyerEmail: recipientEmail,
        buyerPhone: recipientPhone,
        recipientName,
        recipientEmail,
        recipientPhone,
        isCourtesy: true,
        reason: courtesyReason,
        issuedBy: currentUser.id,
        issuedByName: currentUser.name,
        seats: verifiedSeats,
        general: verifiedGeneral,
        tickets: createdTickets,
        ticketCount,
        totalAmount: 0,
        status: 'confirmed',
        paymentProvider: 'courtesy',
        paymentStatus: 'paid'
      };

      if (recipientPhone) {
        whatsapp.sendOrderTickets(createdOrderObj, createdTickets).catch(() => {});
      }

      return sendJson(res, 201, { order: createdOrderObj });
    }

    // === ADMIN FINANCES (P&L BY EVENT, PAST vs CURRENT, EXPENSES & CSV EXPORT) ===
    if ((pathname === '/api/admin/finances/summary' || pathname === '/api/admin/finances/export.csv') && method === 'GET') {
      releaseExpiredPendingOrders();
      const period = urlObj.searchParams.get('period') || 'all'; // all | current | past
      const todayIso = new Date().toISOString().slice(0, 10);

      const eventsRows = db.prepare(`
        SELECT e.id, e.title, e.venue_name, e.city, e.event_date, e.event_time, e.status,
          COALESCE((SELECT SUM(o.total_amount) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed' AND o.payment_status = 'paid'), 0) AS gross_revenue,
          COALESCE((SELECT SUM(o.ticket_count) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed' AND o.payment_status = 'paid'), 0) AS tickets_sold,
          COALESCE((SELECT COUNT(*) FROM orders o WHERE o.event_id = e.id AND o.status = 'confirmed' AND o.payment_status = 'paid'), 0) AS orders_count
        FROM events e
        ORDER BY e.event_date DESC, e.event_time DESC
      `).all();

      const allExpenses = db.prepare('SELECT event_id, category, amount FROM event_expenses').all();
      const expByEvent = new Map();
      for (const ex of allExpenses) {
        if (!expByEvent.has(ex.event_id)) expByEvent.set(ex.event_id, { total: 0, byCategory: {} });
        const entry = expByEvent.get(ex.event_id);
        const amt = Number(ex.amount || 0);
        entry.total += amt;
        entry.byCategory[ex.category] = (entry.byCategory[ex.category] || 0) + amt;
      }

      const items = eventsRows
        .map(ev => {
          const isPast = String(ev.event_date || '') < todayIso;
          const exp = expByEvent.get(ev.id) || { total: 0, byCategory: {} };
          const grossRevenue = Number(ev.gross_revenue || 0);
          const totalExpenses = Number(exp.total || 0);
          const adSpend = Number(exp.byCategory['Publicidad'] || 0);
          const netProfit = grossRevenue - totalExpenses;
          const marginPct = grossRevenue > 0 ? +((netProfit / grossRevenue) * 100).toFixed(1) : (totalExpenses > 0 ? -100 : 0);
          return {
            id: ev.id,
            title: ev.title,
            venueName: ev.venue_name,
            city: ev.city,
            eventDate: ev.event_date,
            eventTime: ev.event_time,
            status: ev.status,
            isPast,
            ticketsSold: Number(ev.tickets_sold || 0),
            ordersCount: Number(ev.orders_count || 0),
            grossRevenue,
            adSpend,
            totalExpenses,
            expensesByCategory: exp.byCategory,
            netProfit,
            marginPct
          };
        })
        .filter(ev => {
          if (period === 'past') return ev.isPast;
          if (period === 'current') return !ev.isPast;
          return true;
        });

      const totals = items.reduce((acc, it) => {
        acc.grossRevenue += it.grossRevenue;
        acc.adSpend += it.adSpend;
        acc.totalExpenses += it.totalExpenses;
        acc.ticketsSold += it.ticketsSold;
        return acc;
      }, { grossRevenue: 0, adSpend: 0, totalExpenses: 0, ticketsSold: 0 });
      totals.netProfit = totals.grossRevenue - totals.totalExpenses;
      totals.marginPct = totals.grossRevenue > 0 ? +((totals.netProfit / totals.grossRevenue) * 100).toFixed(1) : 0;

      if (pathname === '/api/admin/finances/export.csv') {
        const header = ['Evento', 'Fecha', 'Estado Tiempo', 'Recinto', 'Ciudad', 'Boletos Vendidos', 'Ingresos Brutos (MXN)', 'Publicidad (MXN)', 'Total Gastos (MXN)', 'Utilidad Neta (MXN)', 'Margen %'];
        const lines = [header.map(csvEscapeCell).join(',')];
        items.forEach(it => {
          lines.push([
            it.title, it.eventDate, it.isPast ? 'Pasado' : 'Actual', it.venueName, it.city,
            it.ticketsSold, it.grossRevenue, it.adSpend, it.totalExpenses, it.netProfit, `${it.marginPct}%`
          ].map(csvEscapeCell).join(','));
        });
        const csv = '\uFEFF' + lines.join('\n');
        res.writeHead(200, {
          ...getResponseSecurityHeaders(req),
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="finanzas-vp-${period}-${todayIso}.csv"`
        });
        return res.end(csv);
      }

      return sendJson(res, 200, { period, today: todayIso, totals, events: items });
    }

    const finExpListMatch = pathname.match(/^\/api\/admin\/finances\/events\/(\d+)\/expenses$/);
    if (finExpListMatch && method === 'GET') {
      const eventId = Number(finExpListMatch[1]);
      const expenses = db.prepare(`
        SELECT id, event_id AS eventId, category, concept, amount, expense_date AS expenseDate, notes, created_at AS createdAt
        FROM event_expenses
        WHERE event_id = ?
        ORDER BY expense_date DESC, id DESC
      `).all(eventId);
      return sendJson(res, 200, { expenses });
    }

    if (finExpListMatch && method === 'POST') {
      const eventId = Number(finExpListMatch[1]);
      const ev = db.prepare('SELECT id, event_date FROM events WHERE id = ?').get(eventId);
      if (!ev) return sendJson(res, 404, { error: 'Evento no encontrado' });

      const b = await readBody(req);
      const category = String(b.category || 'Publicidad').trim();
      const concept = String(b.concept || '').trim();
      const amount = Number(b.amount);
      const expenseDate = String(b.expenseDate || ev.event_date || new Date().toISOString().slice(0, 10)).trim();
      const notes = String(b.notes || '').trim();

      if (!concept || !Number.isFinite(amount) || amount <= 0) {
        return sendJson(res, 400, { error: 'Ingresa un concepto y un monto mayor a 0.' });
      }

      const info = db.prepare(`
        INSERT INTO event_expenses (event_id, category, concept, amount, expense_date, notes, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(eventId, category, concept, amount, expenseDate, notes, currentUser.id);

      const created = db.prepare(`
        SELECT id, event_id AS eventId, category, concept, amount, expense_date AS expenseDate, notes, created_at AS createdAt
        FROM event_expenses WHERE id = ?
      `).get(Number(info.lastInsertRowid));
      return sendJson(res, 201, { expense: created });
    }

    const finExpDelMatch = pathname.match(/^\/api\/admin\/finances\/expenses\/(\d+)$/);
    if (finExpDelMatch && method === 'DELETE') {
      const expId = Number(finExpDelMatch[1]);
      db.prepare('DELETE FROM event_expenses WHERE id = ?').run(expId);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/admin/stats' && method === 'GET') {
      const activeEvents = db.prepare("SELECT COUNT(*) AS c FROM events WHERE status = 'published'").get().c;
      const totalEvents = db.prepare('SELECT COUNT(*) AS c FROM events').get().c;
      const orderStats = db.prepare(`
        SELECT
          COALESCE(SUM(ticket_count),0) AS tickets,
          COALESCE(SUM(CASE WHEN COALESCE(is_courtesy,0) = 1 THEN ticket_count ELSE 0 END), 0) AS courtesy_tickets,
          COALESCE(SUM(total_amount),0) AS revenue,
          COUNT(*) AS count
        FROM orders WHERE status = 'confirmed'
      `).get();
      const usersCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
      return sendJson(res, 200, {
        activeEvents,
        totalEvents,
        ticketsSold: orderStats.tickets,
        courtesyTickets: orderStats.courtesy_tickets,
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
      if (!hasValidImageMagicBytes(buf, ext)) {
        return sendJson(res, 400, { error: 'El archivo no corresponde a una imagen válida (JPG, PNG o WebP).' });
      }
      const uploadsDir = path.join(ROOT_DIR, 'assets', 'uploads');
      if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
      const filename = `portada-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      fs.writeFileSync(path.join(uploadsDir, filename), buf);
      return sendJson(res, 201, { url: `/assets/uploads/${filename}` });
    }

    if (pathname === '/api/admin/events' && method === 'POST') {
      const b = await readBody(req);
      if (b.posterUrl && !isValidPosterUrl(String(b.posterUrl).trim())) {
        return sendJson(res, 400, { error: 'URL de portada no permitida.' });
      }
      if (!b.title || !b.venueKey || !b.eventDate || !b.eventTime) {
        return sendJson(res, 400, { error: 'Título, teatro, fecha y hora son obligatorios.' });
      }
      if (b.posterUrl && !isValidPosterUrl(String(b.posterUrl).trim())) {
        return sendJson(res, 400, { error: 'URL de portada no permitida.' });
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
      if (b.posterUrl && !isValidPosterUrl(String(b.posterUrl).trim())) {
        return sendJson(res, 400, { error: 'URL de portada no permitida.' });
      }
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
        isCourtesy: Boolean(r.is_courtesy),
        courtesyReason: r.courtesy_reason || '',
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
      db.prepare("UPDATE tickets SET status = 'cancelled' WHERE order_id = ?").run(orderId);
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
      if (b.posterUrl && !isValidPosterUrl(String(b.posterUrl).trim())) {
        return sendJson(res, 400, { error: 'URL de portada no permitida.' });
      }
      const name = String(b.name || '').trim();
      const email = String(b.email || '').trim().toLowerCase();
      const phone = String(b.phone || '').trim();
      const password = String(b.password || '');
      const role = ['admin', 'checker', 'customer'].includes(b.role) ? b.role : 'customer';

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
      if (b.posterUrl && !isValidPosterUrl(String(b.posterUrl).trim())) {
        return sendJson(res, 400, { error: 'URL de portada no permitida.' });
      }
      const role = ['admin', 'checker', 'customer'].includes(b.role) ? b.role : 'customer';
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
      serveStatic(req, res, urlObj.pathname, urlObj);
    }
  } catch (err) {
    console.error('[Server Error]', err);
    const status = err && Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode < 500 ? err.statusCode : 500;
    const msg = status < 500 ? (err.message || 'Solicitud inválida') : 'Error interno del servidor.';
    sendJson(res, status, { error: msg });
  }
});

server.listen(PORT, () => {
  console.log(`Vazsquez Producciones server running at http://localhost:${PORT}`);
});
