// WhatsApp QR Bot Service via Baileys (Pure WebSockets — lightweight for Docker/EasyPanel)
const fs = require('node:fs');
const path = require('node:path');
const QRCode = require('qrcode');
const pino = require('pino');

const AUTH_DIR = path.join(__dirname, '..', 'data', 'wa-auth');
const logger = pino({ level: 'silent' });

const state = {
  status: 'disconnected', // disconnected | connecting | qr_ready | connected
  qrDataUrl: '',
  connectedPhone: '',
  connectedName: '',
  lastError: '',
  logs: []
};

let sock = null;
let manualDisconnect = false;
let reconnectTimer = null;
let reconnectAttempts = 0;

function pushLog(entry) {
  state.logs.unshift({
    at: new Date().toISOString(),
    ...entry
  });
  if (state.logs.length > 25) state.logs.length = 25;
}

function getStatus() {
  return {
    status: state.status,
    qrDataUrl: state.status === 'qr_ready' ? state.qrDataUrl : '',
    connectedPhone: state.connectedPhone,
    connectedName: state.connectedName,
    lastError: state.lastError,
    logs: state.logs
  };
}

function cleanPhoneDigits(raw) {
  return String(raw || '').replace(/[^\d]/g, '');
}

async function resolveJid(rawPhone) {
  const digits = cleanPhoneDigits(rawPhone);
  if (digits.length < 10) return null;

  // Build candidate numbers (Mexico 10 digits -> 521... and 52...)
  const candidates = [];
  if (digits.length === 10) {
    candidates.push(`521${digits}`, `52${digits}`);
  } else if (digits.length === 12 && digits.startsWith('52')) {
    candidates.push(`521${digits.slice(2)}`, digits);
  } else if (digits.length === 13 && digits.startsWith('521')) {
    candidates.push(digits, `52${digits.slice(3)}`);
  } else {
    candidates.push(digits);
  }

  if (sock && typeof sock.onWhatsApp === 'function') {
    for (const num of candidates) {
      try {
        const res = await sock.onWhatsApp(`${num}@s.whatsapp.net`);
        if (Array.isArray(res) && res[0] && res[0].exists && res[0].jid) {
          return res[0].jid;
        }
      } catch {}
    }
  }
  return `${candidates[0]}@s.whatsapp.net`;
}

async function connect() {
  if (state.status === 'connecting' || state.status === 'connected' || state.status === 'qr_ready') {
    return getStatus();
  }

  manualDisconnect = false;
  state.status = 'connecting';
  state.lastError = '';
  state.qrDataUrl = '';
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }

  try {
    if (!fs.existsSync(AUTH_DIR)) fs.mkdirSync(AUTH_DIR, { recursive: true });

    const baileys = await import('@whiskeysockets/baileys');
    const makeWASocket = baileys.makeWASocket || baileys.default;
    const { useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = baileys;

    const { state: authState, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    let version;
    try {
      const vInfo = await fetchLatestBaileysVersion();
      version = vInfo.version;
    } catch {}

    sock = makeWASocket({
      ...(version ? { version } : {}),
      auth: authState,
      logger,
      browser: ['Vazsquez Producciones', 'Chrome', '1.0.0'],
      printQRInTerminal: false,
      syncFullHistory: false,
      markOnlineOnConnect: false
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          state.qrDataUrl = await QRCode.toDataURL(qr, { width: 300, margin: 2 });
          state.status = 'qr_ready';
          state.lastError = '';
        } catch (err) {
          state.lastError = 'No se pudo renderizar el código QR.';
        }
      }

      if (connection === 'open') {
        reconnectAttempts = 0;
        state.status = 'connected';
        state.qrDataUrl = '';
        state.lastError = '';
        const rawId = sock?.user?.id || '';
        state.connectedPhone = rawId.split(':')[0].split('@')[0] || '';
        state.connectedName = sock?.user?.name || 'WhatsApp VP';
        pushLog({ type: 'system', status: 'ok', message: `WhatsApp conectado (${state.connectedPhone})` });
      }

      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;

        sock = null;
        state.qrDataUrl = '';

        if (manualDisconnect || loggedOut) {
          state.status = 'disconnected';
          state.connectedPhone = '';
          state.connectedName = '';
          if (loggedOut) {
            try { fs.rmSync(AUTH_DIR, { recursive: true, force: true }); } catch {}
            state.lastError = 'Sesión cerrada desde el celular. Vuelve a vincular con QR.';
            pushLog({ type: 'system', status: 'warn', message: 'Sesión cerrada desde el dispositivo.' });
          }
          return;
        }

        // Auto-reconnect on transient network drop (up to 5 attempts)
        if (reconnectAttempts < 5) {
          reconnectAttempts++;
          state.status = 'disconnected';
          state.lastError = `Reconectando WhatsApp (intento ${reconnectAttempts}/5)...`;
          reconnectTimer = setTimeout(() => {
            connect().catch(() => {});
          }, 3000 * reconnectAttempts);
        } else {
          state.status = 'disconnected';
          state.lastError = 'Conexión perdida. Haz clic en Conectar WhatsApp para generar un nuevo QR.';
        }
      }
    });

    return getStatus();
  } catch (err) {
    sock = null;
    state.status = 'disconnected';
    state.lastError = err.message || 'Error al iniciar WhatsApp';
    return getStatus();
  }
}

async function disconnect() {
  manualDisconnect = true;
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  try {
    if (sock) {
      await sock.logout().catch(() => {});
      sock.end?.();
    }
  } catch {}
  sock = null;
  try { fs.rmSync(AUTH_DIR, { recursive: true, force: true }); } catch {}
  state.status = 'disconnected';
  state.qrDataUrl = '';
  state.connectedPhone = '';
  state.connectedName = '';
  state.lastError = '';
  pushLog({ type: 'system', status: 'ok', message: 'WhatsApp desconectado por administrador.' });
  return getStatus();
}

async function sendTestMessage(rawPhone) {
  if (state.status !== 'connected' || !sock) {
    throw new Error('WhatsApp no está conectado. Escanea el código QR primero.');
  }
  const jid = await resolveJid(rawPhone);
  if (!jid) throw new Error('Número de teléfono inválido (usa 10 dígitos o con lada).');

  await sock.sendMessage(jid, {
    text: '✅ *VAZSQUEZ PRODUCCIONES*\nConexión de WhatsApp verificada correctamente.\n\nLos boletos con código QR se enviarán automáticamente a este formato al confirmar cada compra.'
  });
  pushLog({ type: 'test', phone: rawPhone, status: 'sent', message: 'Mensaje de prueba enviado' });
  return { ok: true, jid };
}

async function sendOrderTickets(order, tickets = []) {
  const phone = String(order.buyerPhone || '').trim();
  if (!phone || cleanPhoneDigits(phone).length < 10) {
    return { sent: false, reason: 'NO_PHONE' };
  }
  if (state.status !== 'connected' || !sock) {
    pushLog({ type: 'ticket', orderCode: order.code, phone, status: 'skipped', message: 'WhatsApp desconectado' });
    return { sent: false, reason: 'NOT_CONNECTED' };
  }

  try {
    const jid = await resolveJid(phone);
    if (!jid) {
      pushLog({ type: 'ticket', orderCode: order.code, phone, status: 'failed', message: 'Número inválido' });
      return { sent: false, reason: 'INVALID_PHONE' };
    }

    const totalFormatted = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(Number(order.totalAmount || 0));
    const headerMsg = [
      '🎭 *VAZSQUEZ PRODUCCIONES — CREADORES DE EMOCIONES*',
      '',
      `¡Hola *${order.buyerName}*! Tus boletos están confirmados:`,
      '',
      `📌 *Evento:* ${order.eventTitle}`,
      `📅 *Fecha:* ${order.eventDate} · ${order.eventTime} hrs`,
      `🏛️ *Recinto:* ${order.venueName}`,
      `🧾 *Orden:* ${order.code}`,
      `🎟️ *Boletos:* ${order.ticketCount} · *Total:* ${totalFormatted}`,
      '',
      'A continuación recibirás cada boleto con su *código QR único* para presentar en puerta.'
    ].join('\n');

    await sock.sendMessage(jid, { text: headerMsg });

    for (let i = 0; i < tickets.length; i++) {
      const t = tickets[i];
      const qrPng = await QRCode.toBuffer(String(t.qrToken || t.ticketCode), {
        width: 512,
        margin: 3,
        color: { dark: '#000000', light: '#FFFFFF' }
      });
      const caption = [
        `🎟️ *Boleto ${i + 1} de ${tickets.length} — Vazsquez Producciones*`,
        `*${order.eventTitle}*`,
        `📍 *Lugar:* ${t.seatLabel} · Zona ${String(t.zone || '').toUpperCase()}`,
        `📅 ${order.eventDate} · ${order.eventTime} hrs`,
        `🔑 *Código:* ${t.ticketCode}`,
        '',
        'Presenta este código QR en el acceso. Boleto único e intransferible tras ser escaneado.'
      ].join('\n');

      await sock.sendMessage(jid, {
        image: qrPng,
        mimetype: 'image/png',
        caption
      });
    }

    pushLog({
      type: 'ticket',
      orderCode: order.code,
      phone,
      status: 'sent',
      message: `${tickets.length} boleto(s) QR enviados`
    });
    return { sent: true, count: tickets.length };
  } catch (err) {
    pushLog({
      type: 'ticket',
      orderCode: order.code,
      phone,
      status: 'failed',
      message: err.message || 'Error al enviar WhatsApp'
    });
    return { sent: false, reason: 'SEND_ERROR', error: err.message };
  }
}

// Auto-resume saved session on boot if already paired previously
function initIfSaved() {
  if (process.env.DISABLE_WHATSAPP_AUTOCONNECT === '1') return;
  if (fs.existsSync(path.join(AUTH_DIR, 'creds.json'))) {
    connect().catch(() => {});
  }
}

module.exports = {
  getStatus,
  connect,
  disconnect,
  sendTestMessage,
  sendOrderTickets,
  cleanPhoneDigits,
  initIfSaved
};
