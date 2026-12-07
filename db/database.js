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
    role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'admin')),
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
`);

// Safe migration for existing databases without poster_url
try {
  const cols = db.prepare('PRAGMA table_info(events)').all();
  if (!cols.some(c => c.name === 'poster_url')) {
    db.exec("ALTER TABLE events ADD COLUMN poster_url TEXT DEFAULT ''");
  }
} catch (_) {}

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

// Seed initial admin, demo customer, and sample events if DB is empty
function seedIfEmpty() {
  const userCount = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (userCount === 0) {
    const insertUser = db.prepare('INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)');
    insertUser.run('Administrador VP', 'admin@vazsquezproducciones.com', '55 1234 5678', hashPassword('AdminVP2026!'), 'admin');
    insertUser.run('Sofía Morales', 'cliente@ejemplo.com', '55 8765 4321', hashPassword('Cliente2026!'), 'customer');
  }

  const eventCount = db.prepare('SELECT COUNT(*) AS c FROM events').get().c;
  if (eventCount === 0) {
    const ins = db.prepare(`
      INSERT INTO events (title, subtitle, category, venue_key, venue_name, city, event_date, event_time, description, promo_label, poster_style, status, featured, prices_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      'published',
      0,
      JSON.stringify({ vip: 420, oro: 320, plata: 220 })
    );
  }
}

seedIfEmpty();

module.exports = {
  db,
  hashPassword,
  verifyPassword,
  createSession,
  getSessionUser,
  deleteSession
};
