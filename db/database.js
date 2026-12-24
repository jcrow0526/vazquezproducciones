const { DatabaseSync } = require('node:sqlite');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const DATA_DIR = path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'vazquez.db');
const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT DEFAULT '',
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'checker', 'admin')),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    subtitle TEXT DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Teatro',
    venue_key TEXT NOT NULL,
    venue_name TEXT NOT NULL,
    city TEXT NOT NULL,
    event_date TEXT NOT NULL,
    event_time TEXT NOT NULL,
    description TEXT DEFAULT '',
    promo_label TEXT DEFAULT '',
    poster_style TEXT DEFAULT 'noir',
    poster_url TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'published' CHECK(status IN ('published', 'draft', 'sold_out')),
    featured INTEGER NOT NULL DEFAULT 0,
    prices_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    user_id INTEGER,
    event_id INTEGER NOT NULL,
    buyer_name TEXT NOT NULL,
    buyer_email TEXT NOT NULL,
    buyer_phone TEXT DEFAULT '',
    seats_json TEXT NOT NULL DEFAULT '[]',
    general_json TEXT NOT NULL DEFAULT '[]',
    ticket_count INTEGER NOT NULL DEFAULT 0,
    total_amount REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('confirmed', 'cancelled')),
    payment_provider TEXT NOT NULL DEFAULT 'demo',
    payment_status TEXT NOT NULL DEFAULT 'paid',
    ecartpay_order_id TEXT DEFAULT '',
    ecartpay_pay_link TEXT DEFAULT '',
    expires_at TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS reserved_seats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    seat_id TEXT NOT NULL,
    order_id INTEGER NOT NULL,
    UNIQUE(event_id, seat_id),
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_code TEXT NOT NULL UNIQUE,
    qr_token TEXT NOT NULL UNIQUE,
    order_id INTEGER NOT NULL,
    event_id INTEGER NOT NULL,
    seat_id TEXT DEFAULT '',
    seat_label TEXT NOT NULL,
    zone TEXT NOT NULL,
    section TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'valid' CHECK(status IN ('valid', 'checked_in', 'cancelled')),
    checked_in_at TEXT DEFAULT '',
    checked_in_by INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (checked_in_by) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS event_expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    category TEXT NOT NULL DEFAULT 'Publicidad',
    concept TEXT NOT NULL,
    amount REAL NOT NULL CHECK(amount >= 0),
    expense_date TEXT NOT NULL DEFAULT '',
    notes TEXT DEFAULT '',
    created_by INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
  );
`);

// Safe migrations for existing databases
try {
  // Migrate users table CHECK constraint if it doesn't include 'checker'
  const userTbl = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get();
  if (userTbl && userTbl.sql && !userTbl.sql.includes("'checker'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec(`
      BEGIN IMMEDIATE;
      CREATE TABLE users_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        phone TEXT DEFAULT '',
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'checker', 'admin')),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO users_new (id, name, email, phone, password_hash, role, created_at)
        SELECT id, name, email, phone, password_hash, role, created_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
      COMMIT;
    `);
    db.exec('PRAGMA foreign_keys = ON;');
  }

  const evCols = db.prepare('PRAGMA table_info(events)').all();
  if (!evCols.some(c => c.name === 'poster_url')) {
    db.exec("ALTER TABLE events ADD COLUMN poster_url TEXT DEFAULT ''");
  }
  const ordCols = db.prepare('PRAGMA table_info(orders)').all();
  if (!ordCols.some(c => c.name === 'payment_provider')) {
    db.exec("ALTER TABLE orders ADD COLUMN payment_provider TEXT NOT NULL DEFAULT 'demo'");
  }
  if (!ordCols.some(c => c.name === 'payment_status')) {
    db.exec("ALTER TABLE orders ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'paid'");
  }
  if (!ordCols.some(c => c.name === 'ecartpay_order_id')) {
    db.exec("ALTER TABLE orders ADD COLUMN ecartpay_order_id TEXT DEFAULT ''");
  }
  if (!ordCols.some(c => c.name === 'ecartpay_pay_link')) {
    db.exec("ALTER TABLE orders ADD COLUMN ecartpay_pay_link TEXT DEFAULT ''");
  }
  if (!ordCols.some(c => c.name === 'expires_at')) {
    db.exec("ALTER TABLE orders ADD COLUMN expires_at TEXT DEFAULT ''");
  }
  if (!ordCols.some(c => c.name === 'is_courtesy')) {
    db.exec('ALTER TABLE orders ADD COLUMN is_courtesy INTEGER NOT NULL DEFAULT 0');
  }
  if (!ordCols.some(c => c.name === 'courtesy_reason')) {
    db.exec("ALTER TABLE orders ADD COLUMN courtesy_reason TEXT DEFAULT ''");
  }
  if (!ordCols.some(c => c.name === 'issued_by')) {
    db.exec('ALTER TABLE orders ADD COLUMN issued_by INTEGER');
  }
} catch (err) {
  console.error('[DB migration warning]', err.message);
}

// Persistent HMAC secret for unforgeable QR ticket tokens
function getQrSecret() {
  if (process.env.TICKET_QR_SECRET) return process.env.TICKET_QR_SECRET;
  const row = db.prepare("SELECT value FROM settings WHERE key = 'ticket_qr_secret'").get();
  if (row && row.value) return row.value;
  const secret = crypto.randomBytes(32).toString('hex');
  db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('ticket_qr_secret', ?)").run(secret);
  return secret;
}

const QR_SECRET = getQrSecret();

function signTicketCode(ticketCode) {
  const sig = crypto.createHmac('sha256', QR_SECRET).update(ticketCode).digest('hex').slice(0, 16).toUpperCase();
  return `VP1.${ticketCode}.${sig}`;
}

function verifyQrToken(rawToken) {
  const clean = String(rawToken || '').trim();
  const parts = clean.split('.');
  if (parts.length !== 3 || parts[0] !== 'VP1') {
    return { validFormat: false, ticketCode: null };
  }
  const [, ticketCode, sig] = parts;
  const expected = crypto.createHmac('sha256', QR_SECRET).update(ticketCode).digest('hex').slice(0, 16).toUpperCase();
  if (sig.length !== expected.length) return { validFormat: false, ticketCode: null };
  const ok = crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  return { validFormat: ok, ticketCode: ok ? ticketCode : null };
}

function createTicketsForOrder(orderId, eventId, verifiedSeats, verifiedGeneral) {
  const ins = db.prepare(`
    INSERT INTO tickets (ticket_code, qr_token, order_id, event_id, seat_id, seat_label, zone, section, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'valid')
  `);
  const created = [];

  for (const s of verifiedSeats) {
    const ticketCode = 'TKT-' + crypto.randomBytes(5).toString('hex').toUpperCase();
    const qrToken = signTicketCode(ticketCode);
    const seatLabel = s.row && s.row !== 'F1' && !String(s.id).startsWith('FB-')
      ? `Fila ${s.row} · Asiento ${s.number}`
      : `Asiento #${s.number}`;
    ins.run(ticketCode, qrToken, orderId, eventId, s.id, seatLabel, s.zone, s.section || '');
    created.push({ ticketCode, qrToken, seatId: s.id, seatLabel, zone: s.zone, section: s.section || '', status: 'valid' });
  }

  for (const g of verifiedGeneral) {
    for (let i = 1; i <= g.qty; i++) {
      const ticketCode = 'TKT-' + crypto.randomBytes(5).toString('hex').toUpperCase();
      const qrToken = signTicketCode(ticketCode);
      const seatLabel = `${g.label} (Acceso #${i})`;
      ins.run(ticketCode, qrToken, orderId, eventId, '', seatLabel, g.zone, 'Sin numeración');
      created.push({ ticketCode, qrToken, seatId: '', seatLabel, zone: g.zone, section: 'Sin numeración', status: 'valid' });
    }
  }

  return created;
}

function getTicketsByOrderId(orderId) {
  return db.prepare(`
    SELECT ticket_code AS ticketCode, qr_token AS qrToken, seat_id AS seatId,
           seat_label AS seatLabel, zone, section, status, checked_in_at AS checkedInAt
    FROM tickets
    WHERE order_id = ?
    ORDER BY id ASC
  `).all(orderId);
}

function releaseExpiredPendingOrders() {
  const nowIso = new Date().toISOString();
  const expired = db.prepare(`
    SELECT id FROM orders
    WHERE payment_status = 'pending'
      AND status = 'confirmed'
      AND expires_at != ''
      AND expires_at < ?
  `).all(nowIso);
  if (!expired.length) return 0;
  try {
    db.exec('BEGIN IMMEDIATE');
    const updOrd = db.prepare("UPDATE orders SET status = 'cancelled', payment_status = 'expired' WHERE id = ?");
    const updTkt = db.prepare("UPDATE tickets SET status = 'cancelled' WHERE order_id = ?");
    const delSeat = db.prepare('DELETE FROM reserved_seats WHERE order_id = ?');
    for (const row of expired) {
      updOrd.run(row.id);
      updTkt.run(row.id);
      delSeat.run(row.id);
    }
    db.exec('COMMIT');
    return expired.length;
  } catch {
    try { db.exec('ROLLBACK'); } catch {}
    return 0;
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, key] = String(stored).split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(key, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expires);
  return { token, expires };
}

function getSessionUser(token) {
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.id, u.name, u.email, u.phone, u.role, u.created_at, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);
  if (!row) return null;
  if (new Date(row.expires_at) < new Date()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  const { expires_at, ...user } = row;
  return user;
}

function deleteSession(token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

function purgeExpiredSessions() {
  try {
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(new Date().toISOString());
  } catch {}
}

// Seed initial admin, checker, demo customer, and sample events
function seedIfEmpty() {
  const insertUser = db.prepare('INSERT OR IGNORE INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)');
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    insertUser.run('Administrador VP', 'admin@vazsquezproducciones.com', '55 1234 5678', hashPassword('AdminVP2026!'), 'admin');
    insertUser.run('Checador Puerta VP', 'checador@vazsquezproducciones.com', '55 2222 3333', hashPassword('ChecadorVP2026!'), 'checker');
    insertUser.run('Sofía Morales', 'cliente@ejemplo.com', '55 8765 4321', hashPassword('Cliente2026!'), 'customer');
  } else {
    // Ensure default checker exists on upgraded DBs
    const hasChecker = db.prepare("SELECT id FROM users WHERE role = 'checker'").get();
    if (!hasChecker) {
      insertUser.run('Checador Puerta VP', 'checador@vazsquezproducciones.com', '55 2222 3333', hashPassword('ChecadorVP2026!'), 'checker');
    }
  }

  const eventCount = db.prepare('SELECT COUNT(*) AS c FROM events').get().c;
  if (eventCount === 0) {
    const ins = db.prepare(`
      INSERT INTO events (title, subtitle, category, venue_key, venue_name, city, event_date, event_time, description, promo_label, poster_style, poster_url, status, featured, prices_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    ins.run(
      'Noche de Gala Sinfónica',
      'Orquesta Filarmónica Invitada · Temporada 2026',
      'Concierto',
      'clavijero',
      'Teatro Francisco Clavijero',
      'Puerto de Veracruz, Ver.',
      '2026-12-19',
      '20:30',
      'Una velada inolvidable en el histórico Teatro Francisco Clavijero con repertorio clásico y contemporáneo bajo la producción de Vazsquez Producciones.',
      '2x$599 VIP · Galería sin numeración',
      'gold',
      '/assets/posters/gala-sinfonica.jpg',
      'published',
      1,
      JSON.stringify({ vip: 599, platea: 499, palco: 499, galeria: 399 })
    );

    ins.run(
      'El Fantasma del Escenario',
      'Obra de Teatro Musical · Gran Estreno',
      'Teatro',
      'tejolote',
      'Auditorio In Xochitl In Cuicatl (Teatro del Tejolote)',
      'Ixtapaluca, Edo. Méx.',
      '2026-12-22',
      '19:00',
      'Producción de gran formato con más de 25 artistas en escena, música en vivo e iluminación teatral inmersiva.',
      'Preventa Especial',
      'noir',
      '/assets/posters/fantasma-escenario.jpg',
      'published',
      1,
      JSON.stringify({ vip: 650, oro: 480, plata: 320 })
    );

    ins.run(
      'Monólogos de Medianoche',
      'Gira Nacional de Comedia',
      'Comedia',
      'calderon',
      'Teatro Fernando Calderón',
      'Zacatecas, Zac.',
      '2027-01-09',
      '20:00',
      'Una noche de humor inteligente y sátira contemporánea en el emblemático recinto zacatecano.',
      'Últimos Boletos VIP',
      'crimson',
      '/assets/posters/monologos-medianoche.jpg',
      'published',
      0,
      JSON.stringify({ vip: 550, oro: 420, plata: 290 })
    );

    ins.run(
      'Tributo Acústico Íntimo',
      'Cuarteto de Cuerdas y Piano',
      'Concierto',
      'aguascalientes',
      'Teatro IMSS Aguascalientes',
      'Aguascalientes, Ags.',
      '2027-01-16',
      '21:00',
      'Arreglos acústicos exclusivos a la luz de las velas en una atmósfera elegante y cercana.',
      'Nueva Fecha',
      'silver',
      '/assets/posters/tributo-acustico.jpg',
      'published',
      0,
      JSON.stringify({ vip: 520, oro: 390, plata: 260 })
    );

    ins.run(
      'Risas sin Filtro',
      'Stand-Up Comedy en Vivo',
      'Stand-Up',
      'chaplin',
      'Teatro Charles Chaplin',
      'Guadalajara, Jal.',
      '2027-01-23',
      '21:30',
      'El espectáculo de comedia más aclamado llega a Guadalajara con dos horas de diversión garantizada.',
      '',
      'noir',
      '/assets/posters/risas-sin-filtro.jpg',
      'published',
      0,
      JSON.stringify({ vip: 490, oro: 380, plata: 250 })
    );

    ins.run(
      'Cuentos Mágicos en Escena',
      'Espectáculo Familiar',
      'Infantil',
      'frayBartolome',
      'Teatro Fray Bartolomé de las Casas',
      'Cuautitlán Izcalli, Edo. Méx.',
      '2027-01-30',
      '17:00',
      'Una aventura teatral llena de música, color y fantasía para disfrutar en familia.',
      'Familiar',
      'gold',
      '/assets/posters/cuentos-magicos.jpg',
      'published',
      0,
      JSON.stringify({ vip: 420, oro: 320, plata: 220 })
    );
  }

  const demoPosters = [
    ['Noche de Gala Sinfónica', '/assets/posters/gala-sinfonica.jpg'],
    ['El Fantasma del Escenario', '/assets/posters/fantasma-escenario.jpg'],
    ['Monólogos de Medianoche', '/assets/posters/monologos-medianoche.jpg'],
    ['Tributo Acústico Íntimo', '/assets/posters/tributo-acustico.jpg'],
    ['Risas sin Filtro', '/assets/posters/risas-sin-filtro.jpg'],
    ['Cuentos Mágicos en Escena', '/assets/posters/cuentos-magicos.jpg']
  ];
  const updPoster = db.prepare("UPDATE events SET poster_url = ? WHERE title = ? AND (poster_url IS NULL OR poster_url = '')");
  demoPosters.forEach(([title, url]) => updPoster.run(url, title));

  // Seed high-occupancy realistic tour data (past 90-95% full, upcoming 75-85% full)
  const demoSeeded = db.prepare("SELECT value FROM settings WHERE key = 'demo_data_seeded_v3'").get();
  if (!demoSeeded) {
    // 1. Add 3 Past Events (Oct–Nov 2026) so Admin → Finanzas → Pasados has rich history
    const hasPast = db.prepare("SELECT COUNT(*) AS c FROM events WHERE event_date < '2026-12-01'").get().c;
    if (hasPast === 0) {
      const insEv = db.prepare(`
        INSERT INTO events (title, subtitle, category, venue_key, venue_name, city, event_date, event_time, description, promo_label, poster_style, poster_url, status, featured, prices_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insEv.run(
        'Gala de Ópera Mexicana',
        'Temporada Otoño 2026 · Función Especial',
        'Concierto',
        'orizaba',
        'Teatro Ignacio de la Llave',
        'Orizaba, Ver.',
        '2026-10-18',
        '20:00',
        'Concierto de gala con sopranos y orquesta de cámara en el histórico Teatro Ignacio de la Llave.',
        'Agotado',
        'gold',
        '/assets/posters/gala-sinfonica.jpg',
        'sold_out',
        0,
        JSON.stringify({ vip: 580, oro: 440, plata: 290 })
      );
      insEv.run(
        'Noche de Stand-Up Monterrey',
        'Gira Norte 2026',
        'Stand-Up',
        'sanNicolas',
        'Teatro de la Ciudad San Nicolás de los Garza',
        'San Nicolás de los Garza, N.L.',
        '2026-11-07',
        '21:00',
        'Dos horas de comedia en vivo con invitados especiales en el Teatro de la Ciudad.',
        'Función Realizada',
        'noir',
        '/assets/posters/risas-sin-filtro.jpg',
        'sold_out',
        0,
        JSON.stringify({ vip: 590, oro: 450, plata: 300 })
      );
      insEv.run(
        'Velada Bohemia Morelia',
        'Trío Acústico y Piano',
        'Concierto',
        'stellaInda',
        'Teatro Stella Inda (IMSS Morelia)',
        'Morelia, Mich.',
        '2026-11-21',
        '19:30',
        'Noche íntima de boleros y música acústica en el Teatro Stella Inda.',
        'Función Realizada',
        'silver',
        '/assets/posters/tributo-acustico.jpg',
        'sold_out',
        0,
        JSON.stringify({ vip: 520, oro: 390, plata: 260 })
      );
    }

    // 2. Add realistic demo customer accounts
    const demoUsers = [
      ['Alejandro Hernández', 'alejandro.hdz@demo.mx', '55 4120 8891'],
      ['Mariana Castellanos', 'mariana.cast@demo.mx', '33 1904 5521'],
      ['Diego Ramírez', 'diego.ramirez@demo.mx', '81 2340 1190'],
      ['Valeria Mendoza', 'valeria.mendoza@demo.mx', '229 881 4402'],
      ['Andrea Villalobos', 'andrea.v@demo.mx', '442 390 1122'],
      ['Carlos Esquivel', 'carlos.esq@demo.mx', '222 819 4050']
    ];
    for (const [name, email, phone] of demoUsers) {
      insertUser.run(name, email, phone, hashPassword('DemoVP2026!'), 'customer');
    }

    // 3. Upgrade old v2 light demo orders -> v3 high-occupancy tour data (atomic & fast!)
    const wasV2 = db.prepare("SELECT value FROM settings WHERE key = 'demo_data_seeded_v2'").get();
    const existingOrders = db.prepare('SELECT COUNT(*) AS c FROM orders').get().c;
    if (existingOrders === 0 || wasV2) {
      const { getVenue } = require('../services/venue-registry');
      const allEvents = db.prepare('SELECT * FROM events ORDER BY event_date ASC').all();
      const checkerRow = db.prepare("SELECT id FROM users WHERE role = 'checker' LIMIT 1").get();
      const clienteRow = db.prepare("SELECT id, name, email, phone FROM users WHERE email = 'cliente@ejemplo.com'").get();
      const buyersPool = [
        clienteRow ? { userId: clienteRow.id, name: clienteRow.name, email: clienteRow.email, phone: clienteRow.phone } : { userId: null, name: 'Sofía Morales', email: 'cliente@ejemplo.com', phone: '55 8765 4321' },
        { userId: null, name: 'Alejandro Hernández', email: 'alejandro.hdz@demo.mx', phone: '55 4120 8891' },
        { userId: null, name: 'Mariana Castellanos', email: 'mariana.cast@demo.mx', phone: '33 1904 5521' },
        { userId: null, name: 'Diego Ramírez', email: 'diego.ramirez@demo.mx', phone: '81 2340 1190' },
        { userId: null, name: 'Valeria Mendoza', email: 'valeria.mendoza@demo.mx', phone: '229 881 4402' },
        { userId: null, name: 'Roberto Navarro', email: 'roberto.navarro@correo.mx', phone: '449 320 1188' },
        { userId: null, name: 'Fernanda Ríos', email: 'fer.rios@correo.mx', phone: '492 114 7760' },
        { userId: null, name: 'Luis Ángel Ortega', email: 'luis.ortega@correo.mx', phone: '55 6019 3340' },
        { userId: null, name: 'Camila Delgado', email: 'camila.delgado@correo.mx', phone: '272 104 9921' },
        { userId: null, name: 'Andrea Villalobos', email: 'andrea.v@demo.mx', phone: '442 390 1122' },
        { userId: null, name: 'Carlos Esquivel', email: 'carlos.esq@demo.mx', phone: '222 819 4050' },
        { userId: null, name: 'Paola Domínguez', email: 'paola.dom@correo.mx', phone: '55 7710 2931' },
        { userId: null, name: 'Jorge Salgado', email: 'jorge.salgado@correo.mx', phone: '33 4401 8820' }
      ];

      // Seats reserved for automated security tests — never seed these!
      const testReservedSeats = new Set(['CLV-VIP-C-A-10', 'CLV-VIP-C-A-11', 'CLV-VIP-C-A-12', 'CLV-VIP-C-A-15']);

      const fillRatios = {
        orizaba: 0.94,
        sanNicolas: 0.91,
        stellaInda: 0.92,
        clavijero: 0.83,
        tejolote: 0.84,
        calderon: 0.85,
        aguascalientes: 0.80,
        chaplin: 0.78,
        frayBartolome: 0.79
      };

      const insOrd = db.prepare(`
        INSERT INTO orders (code, user_id, event_id, buyer_name, buyer_email, buyer_phone, seats_json, general_json, ticket_count, total_amount, status, payment_provider, payment_status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', 'demo', 'paid', ?)
      `);
      const insSeat = db.prepare('INSERT INTO reserved_seats (event_id, seat_id, order_id) VALUES (?, ?, ?)');
      const markUsed = db.prepare("UPDATE tickets SET status = 'checked_in', checked_in_at = ?, checked_in_by = ? WHERE order_id = ?");

      db.exec('BEGIN IMMEDIATE');
      try {
        if (wasV2) {
          db.exec('DELETE FROM tickets; DELETE FROM reserved_seats; DELETE FROM orders;');
        }

        let buyerIdx = 0;
        let rng = 20261211;
        const nextRand = () => { rng = (rng * 1664525 + 1013904223) >>> 0; return rng / 4294967296; };

        for (const ev of allEvents) {
          const venue = getVenue(ev.venue_key);
          if (!venue) continue;
          const prices = JSON.parse(ev.prices_json || '{}');
          const isPast = ev.event_date < '2026-12-01';
          const ratio = fillRatios[ev.venue_key] || (isPast ? 0.92 : 0.80);

          // Select seats organically across all zones while leaving ~15-22% natural pockets open
          const candidates = Array.from(venue.seatMap.values()).filter(s => !testReservedSeats.has(s.id));
          const targetCount = Math.floor(candidates.length * ratio);

          // Group candidates into chunks of 2..6 seats and pick organically until targetCount
          const chosen = [];
          let idx = 0;
          while (idx < candidates.length && chosen.length < targetCount) {
            const grp = 2 + Math.floor(nextRand() * 5); // 2 to 6 seats
            if (nextRand() < ratio + 0.08) {
              const slice = candidates.slice(idx, idx + grp);
              chosen.push(...slice);
              idx += grp;
            } else {
              idx += Math.min(grp, 3); // leave a natural available pocket of 2-3 seats
            }
          }
          // Top-up if slightly below target
          if (chosen.length < targetCount) {
            const chosenSet = new Set(chosen.map(s => s.id));
            for (const s of candidates) {
              if (chosen.length >= targetCount) break;
              if (!chosenSet.has(s.id)) { chosen.push(s); chosenSet.add(s.id); }
            }
          }

          // Split chosen seats into realistic orders of 4 to 10 tickets
          let pos = 0;
          let ordNum = 0;
          while (pos < chosen.length) {
            const batchSize = Math.min(4 + Math.floor(nextRand() * 7), chosen.length - pos);
            const picked = chosen.slice(pos, pos + batchSize);
            pos += batchSize;
            ordNum++;

            // Give cliente@ejemplo.com exactly 2 orders (1 upcoming + 1 past) so "Mis Boletos" is clean & scannable
            const buyer = (ordNum === 1 && (ev.venue_key === 'clavijero' || ev.venue_key === 'orizaba'))
              ? buyersPool[0]
              : buyersPool[1 + (buyerIdx++ % (buyersPool.length - 1))];

            let total = 0;
            for (const s of picked) total += Number(prices[s.zone] || 0);

            // For Clavijero upcoming, sell 80 of 92 Galería Der. spots across early orders (keep Galería Izq. untouched for security tests)
            const genArr = [];
            if (ev.venue_key === 'clavijero' && ordNum <= 10 && venue.generalMap.has('clv-galeria-der')) {
              const gArea = venue.generalMap.get('clv-galeria-der');
              genArr.push({ areaId: gArea.id, label: gArea.label, zone: gArea.zone, qty: 8 });
              total += Number(prices[gArea.zone] || 0) * 8;
            }

            const tktCount = picked.length + genArr.reduce((a, g) => a + g.qty, 0);
            const code = 'VP-2026-' + crypto.randomBytes(5).toString('hex').toUpperCase();
            // Spread order dates realistically across ~18 days so "Ventas por Día" shows a natural curve
            let createdAt;
            if (isPast) {
              const evMs = new Date(`${ev.event_date}T18:00:00Z`).getTime();
              const daysBefore = Math.floor(nextRand() * 18);
              createdAt = new Date(evMs - daysBefore * 86400000).toISOString().replace('T', ' ').slice(0, 19);
            } else {
              const nowMs = Date.now();
              const daysAgo = Math.floor(nextRand() * 20);
              createdAt = new Date(nowMs - daysAgo * 86400000).toISOString().replace('T', ' ').slice(0, 19);
            }

            const ordInfo = insOrd.run(
              code, buyer.userId, ev.id, buyer.name, buyer.email, buyer.phone,
              JSON.stringify(picked), JSON.stringify(genArr), tktCount, total, createdAt
            );
            const orderId = Number(ordInfo.lastInsertRowid);
            for (const s of picked) insSeat.run(ev.id, s.id, orderId);
            createTicketsForOrder(orderId, ev.id, picked, genArr);

            if (isPast && ordNum % 15 !== 0) {
              markUsed.run(`${ev.event_date}T19:45:00.000Z`, checkerRow ? checkerRow.id : null, orderId);
            }
          }
        }

        // 4. Realistic scaled tour expenses matching near-sold-out revenue
        db.exec('DELETE FROM event_expenses');
        const insExp = db.prepare('INSERT INTO event_expenses (event_id, category, concept, amount, expense_date, notes) VALUES (?, ?, ?, ?, ?, ?)');
        const eventsAll = db.prepare('SELECT id, title, event_date FROM events').all();
        const expPresets = {
          'Gala de Ópera Mexicana': [
            ['Publicidad', 'Meta Ads + Espectaculares Orizaba', 22500, 'Campaña completa 4 semanas'],
            ['Renta de Teatro', 'Renta Teatro Ignacio de la Llave', 38000, 'Liquidado'],
            ['Producción / Audio', 'Sonorización orquestal e iluminación', 24000, 'Proveedor local'],
            ['Talento / Elenco', 'Honorarios sopranos y orquesta', 45000, 'Contrato cerrado']
          ],
          'Noche de Stand-Up Monterrey': [
            ['Publicidad', 'Instagram Reels + TikTok + Radio NL', 36000, 'Segmentación Monterrey'],
            ['Renta de Teatro', 'Renta Teatro San Nicolás (814 pax)', 52000, 'Contrato #204'],
            ['Talento / Elenco', 'Caché comediantes invitados', 78000, 'Liquidado'],
            ['Viáticos / Transporte', 'Vuelos, hotel y traslados', 19500, 'Equipo de gira']
          ],
          'Velada Bohemia Morelia': [
            ['Publicidad', 'Facebook & Instagram Ads Michoacán', 21000, 'Campaña conversión'],
            ['Renta de Teatro', 'Renta Teatro Stella Inda', 34000, 'Sala principal'],
            ['Talento / Elenco', 'Honorarios trío y pianista', 42000, 'Liquidado'],
            ['Producción / Audio', 'Audio acústico y velas LED', 16500, 'Montaje completo']
          ],
          'Noche de Gala Sinfónica': [
            ['Publicidad', 'Campaña Meta Ads Veracruz + Prensa', 28000, 'Pauta activa'],
            ['Renta de Teatro', 'Teatro Fco. Clavijero', 42000, 'Anticipo + sala'],
            ['Talento / Elenco', 'Orquesta Filarmónica Invitada', 62000, 'Anticipo 60%']
          ],
          'El Fantasma del Escenario': [
            ['Publicidad', 'Meta Ads Edo. Méx. + Pantallas', 48000, 'Campaña masiva'],
            ['Renta de Teatro', 'Auditorio Tejolote (1,314 pax)', 75000, 'Apartado recinto'],
            ['Producción / Audio', 'Escenografía musical, luces y audio', 85000, 'Gran formato'],
            ['Talento / Elenco', 'Compañía teatral (25 artistas)', 115000, 'Nómina gira']
          ],
          'Monólogos de Medianoche': [
            ['Publicidad', 'Pauta digital Zacatecas', 19500, 'Campaña activa'],
            ['Renta de Teatro', 'Teatro Fernando Calderón', 36000, 'Liquidado'],
            ['Viáticos / Transporte', 'Traslados y hospedaje elenco', 18000, 'Gira centro']
          ],
          'Tributo Acústico Íntimo': [
            ['Publicidad', 'Instagram & Google Ads Aguascalientes', 18500, 'Pauta activa'],
            ['Renta de Teatro', 'Teatro IMSS Aguascalientes', 29000, 'Confirmado'],
            ['Producción / Audio', 'Piano de cola e iluminación cálida', 22000, 'Renta equipo']
          ],
          'Risas sin Filtro': [
            ['Publicidad', 'Campaña GDL Comedia (Meta + TikTok)', 26000, 'Pauta activa'],
            ['Renta de Teatro', 'Teatro Charles Chaplin', 38000, 'Confirmado'],
            ['Talento / Elenco', 'Anticipo talento principal', 44000, 'Contrato firmado']
          ],
          'Cuentos Mágicos en Escena': [
            ['Publicidad', 'Pauta familiar Edo. Méx.', 14500, 'Facebook Ads'],
            ['Renta de Teatro', 'Teatro Fray Bartolomé', 24000, 'Confirmado'],
            ['Producción / Audio', 'Vestuario y utilería infantil', 19000, 'Producción']
          ]
        };
        for (const ev of eventsAll) {
          const list = expPresets[ev.title] || [];
          for (const [cat, concept, amount, notes] of list) {
            insExp.run(ev.id, cat, concept, amount, ev.event_date, notes);
          }
        }

        db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('demo_data_seeded_v3', '1')").run();
        db.exec('COMMIT');
      } catch (err) {
        try { db.exec('ROLLBACK'); } catch {}
        console.error('[Demo seed v3 error]', err);
      }
    }
  }

  // Spread dates & seed a few realistic courtesy tickets for demo presentation (v4)
  const demoV4 = db.prepare("SELECT value FROM settings WHERE key = 'demo_data_seeded_v4'").get();
  if (!demoV4) {
    try {
      db.exec('BEGIN IMMEDIATE');
      // Spread existing upcoming orders over last 18 days so daily sales chart looks rich immediately
      const upOrders = db.prepare(`
        SELECT o.id FROM orders o
        JOIN events e ON e.id = o.event_id
        WHERE e.event_date >= '2026-12-01' AND o.is_courtesy = 0
        ORDER BY o.id ASC
      `).all();
      const updDate = db.prepare('UPDATE orders SET created_at = ? WHERE id = ?');
      const nowMs = Date.now();
      upOrders.forEach((o, i) => {
        // Weighted slightly toward more recent days
        const daysAgo = Math.floor(((i * 7 + (i % 5) * 3) % 18));
        const hr = String(9 + (i % 13)).padStart(2, '0');
        const dt = new Date(nowMs - daysAgo * 86400000).toISOString().slice(0, 10) + ` ${hr}:25:00`;
        updDate.run(dt, o.id);
      });

      // Seed 4 realistic courtesy orders if none exist
      const hasCourtesies = db.prepare('SELECT COUNT(*) AS c FROM orders WHERE is_courtesy = 1').get().c;
      if (hasCourtesies === 0) {
        const { getVenue } = require('../services/venue-registry');
        const adminRow = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
        const upcomingEvs = db.prepare("SELECT * FROM events WHERE event_date >= '2026-12-01' ORDER BY event_date ASC LIMIT 4").all();
        const courtesySamples = [
          ['Laura Saldívar (Prensa)', 'prensa@diariocultural.mx', '229 410 2201', 'Prensa / Medios', 2],
          ['Patrocinador Casa Noble', 'eventos@casanoble.mx', '55 3910 8820', 'Patrocinador', 4],
          ['Invitado Especial Dirección', 'direccion@invitados.mx', '492 800 1122', 'Invitado VIP', 2],
          ['Ganador Dinámica Instagram', 'ganador.ig@correo.mx', '449 512 9087', 'Promoción / Rifa', 2]
        ];
        const testReserved = new Set(['CLV-VIP-C-A-10', 'CLV-VIP-C-A-11', 'CLV-VIP-C-A-12', 'CLV-VIP-C-A-15']);
        const insOrd = db.prepare(`
          INSERT INTO orders (code, user_id, event_id, buyer_name, buyer_email, buyer_phone, seats_json, general_json, ticket_count, total_amount, status, payment_provider, payment_status, is_courtesy, courtesy_reason, issued_by, created_at)
          VALUES (?, NULL, ?, ?, ?, ?, ?, '[]', ?, 0, 'confirmed', 'courtesy', 'paid', 1, ?, ?, ?)
        `);
        const insSeat = db.prepare('INSERT INTO reserved_seats (event_id, seat_id, order_id) VALUES (?, ?, ?)');

        upcomingEvs.forEach((ev, idx) => {
          const venue = getVenue(ev.venue_key);
          if (!venue) return;
          const taken = new Set(db.prepare('SELECT seat_id FROM reserved_seats WHERE event_id = ?').all(ev.id).map(r => r.seat_id));
          const [name, email, phone, reason, qty] = courtesySamples[idx % courtesySamples.length];
          const avail = Array.from(venue.seatMap.values()).filter(s => !taken.has(s.id) && !testReserved.has(s.id));
          const picked = avail.slice(0, qty);
          if (!picked.length) return;
          const code = 'VP-CORT-' + crypto.randomBytes(4).toString('hex').toUpperCase();
          const dt = new Date(nowMs - (idx + 1) * 86400000).toISOString().replace('T', ' ').slice(0, 19);
          const info = insOrd.run(code, ev.id, name, email, phone, JSON.stringify(picked), picked.length, reason, adminRow ? adminRow.id : null, dt);
          const orderId = Number(info.lastInsertRowid);
          for (const s of picked) insSeat.run(ev.id, s.id, orderId);
          createTicketsForOrder(orderId, ev.id, picked, []);
        });
      }

      db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('demo_data_seeded_v4', '1')").run();
      db.exec('COMMIT');
    } catch (err) {
      try { db.exec('ROLLBACK'); } catch {}
      console.error('[Demo seed v4 error]', err);
    }
  }
}

seedIfEmpty();

module.exports = {
  db,
  hashPassword,
  verifyPassword,
  createSession,
  getSessionUser,
  deleteSession,
  purgeExpiredSessions,
  releaseExpiredPendingOrders,
  signTicketCode,
  verifyQrToken,
  createTicketsForOrder,
  getTicketsByOrderId
};
