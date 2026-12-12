// eCartPay Payment Gateway Client (Sandbox & Production)
// Docs: https://docs.ecartpay.com

const crypto = require('node:crypto');

let cachedToken = null;
let cachedTokenKey = null;
let cachedTokenExp = 0;

function getBaseUrl(mode) {
  return mode === 'production' ? 'https://ecartpay.com' : 'https://sandbox.ecartpay.com';
}

function getConfig() {
  const publicKey = (process.env.ECARTPAY_PUBLIC_KEY || '').trim();
  const privateKey = (process.env.ECARTPAY_PRIVATE_KEY || '').trim();
  const mode = (process.env.ECARTPAY_MODE || 'sandbox').trim().toLowerCase() === 'production' ? 'production' : 'sandbox';
  const webhookSecret = (process.env.ECARTPAY_WEBHOOK_SECRET || '').trim();
  const explicitlyDisabled = String(process.env.ECARTPAY_ENABLED || '').toLowerCase() === 'false';
  const configured = Boolean(publicKey && privateKey);
  const enabled = configured && !explicitlyDisabled;
  const appBaseUrl = (process.env.APP_BASE_URL || '').trim().replace(/\/+$/, '');

  return {
    publicKey,
    privateKey,
    mode,
    webhookSecret,
    enabled,
    configured,
    appBaseUrl,
    baseUrl: getBaseUrl(mode)
  };
}

async function getAuthToken(cfg, forceRefresh = false) {
  if (!cfg.publicKey || !cfg.privateKey) {
    throw new Error('Faltan las llaves ECARTPAY_PUBLIC_KEY y ECARTPAY_PRIVATE_KEY.');
  }
  const cacheKey = `${cfg.mode}:${cfg.publicKey}`;
  if (!forceRefresh && cachedToken && cachedTokenKey === cacheKey && Date.now() < cachedTokenExp) {
    return cachedToken;
  }

  const basic = Buffer.from(`${cfg.publicKey}:${cfg.privateKey}`).toString('base64');
  const res = await fetch(`${cfg.baseUrl}/api/authorizations/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/json'
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.token) {
    throw new Error(data.message || data.error || `Error de autenticación eCartPay (HTTP ${res.status})`);
  }

  cachedToken = data.token;
  cachedTokenKey = cacheKey;
  cachedTokenExp = Date.now() + 50 * 60 * 1000;
  return cachedToken;
}

async function createCheckoutOrder(cfg, payload) {
  const token = await getAuthToken(cfg);
  const body = {
    currency: 'MXN',
    reference: payload.orderCode,
    notify_url: payload.notifyUrl,
    redirect_url: payload.redirectUrl,
    items: payload.items.map(it => ({
      name: it.name,
      quantity: it.quantity,
      price: Number(it.price)
    })),
    customer: {
      name: payload.customer.name,
      email: payload.customer.email,
      phone: payload.customer.phone || undefined
    }
  };

  const res = await fetch(`${cfg.baseUrl}/api/orders`, {
    method: 'POST',
    headers: {
      Authorization: token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Error creando orden en eCartPay (HTTP ${res.status})`);
  }

  return {
    ecartpayOrderId: data.id || data._id || data.order_id || '',
    payLink: data.pay_link || data.checkout_url || data.url || '',
    status: data.status || 'pending',
    raw: data
  };
}

async function getOrderStatus(cfg, ecartpayOrderId) {
  const token = await getAuthToken(cfg);
  const res = await fetch(`${cfg.baseUrl}/api/orders/${encodeURIComponent(ecartpayOrderId)}`, {
    method: 'GET',
    headers: {
      Authorization: token,
      'Content-Type': 'application/json'
    }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Error consultando orden eCartPay (HTTP ${res.status})`);
  }
  return data;
}

function verifyWebhookSignature(rawBody, signatureHeader, secret) {
  if (!secret) return true; // If no webhook secret set, allow (still verified via API status check)
  if (!signatureHeader) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const provided = String(signatureHeader).replace(/^sha256=/i, '').trim();
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
}

module.exports = {
  getConfig,
  getAuthToken,
  createCheckoutOrder,
  getOrderStatus,
  verifyWebhookSignature
};
