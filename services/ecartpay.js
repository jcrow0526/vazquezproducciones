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
  const fullName = String(payload.customer?.name || 'Cliente').trim();
  const parts = fullName.split(/\s+/);
  const firstName = parts[0] || 'Cliente';
  const lastName = parts.slice(1).join(' ') || undefined;
  const cleanPhone = String(payload.customer?.phone || '').replace(/\D+/g, '');

  const body = {
    currency: 'MXN',
    first_name: firstName,
    ...(lastName ? { last_name: lastName } : {}),
    email: payload.customer?.email || undefined,
    ...(cleanPhone.length >= 10 ? { phone: cleanPhone } : {}),
    reference_id: payload.orderCode,
    reference: `Boletos Vazsquez Producciones · ${payload.orderCode}`,
    notify_url: payload.notifyUrl,
    redirect_url: payload.redirectUrl,
    send_email: true,
    items: payload.items.map(it => ({
      name: String(it.name || 'Boleto').slice(0, 120),
      quantity: Number(it.quantity) || 1,
      price: Number(it.price),
      is_service: true
    }))
  };

  let res = await fetch(`${cfg.baseUrl}/api/orders`, {
    method: 'POST',
    headers: {
      Authorization: token,
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify(body)
  });

  if (res.status === 401) {
    const freshToken = await getAuthToken(cfg, true);
    res = await fetch(`${cfg.baseUrl}/api/orders`, {
      method: 'POST',
      headers: {
        Authorization: freshToken,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify(body)
    });
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Error creando orden en eCartPay (HTTP ${res.status})`);
  }

  return {
    ecartpayOrderId: data.id || data._id || data.order_id || '',
    payLink: data.pay_link || data.checkout_url || data.url || '',
    status: data.status || 'created',
    raw: data
  };
}

async function getOrderStatus(cfg, ecartpayOrderId) {
  let token = await getAuthToken(cfg);
  let res = await fetch(`${cfg.baseUrl}/api/orders/${encodeURIComponent(ecartpayOrderId)}`, {
    method: 'GET',
    headers: {
      Authorization: token,
      Accept: 'application/json'
    }
  });
  if (res.status === 401) {
    token = await getAuthToken(cfg, true);
    res = await fetch(`${cfg.baseUrl}/api/orders/${encodeURIComponent(ecartpayOrderId)}`, {
      method: 'GET',
      headers: {
        Authorization: token,
        Accept: 'application/json'
      }
    });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `Error consultando orden eCartPay (HTTP ${res.status})`);
  }
  return data;
}

function verifyOrderHash(orderId, hashParam, privateKey) {
  if (!hashParam || !privateKey || !orderId) return true;
  const expected = crypto.createHmac('sha256', privateKey).update(String(orderId)).digest('hex');
  const provided = String(hashParam).trim();
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(provided));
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
  verifyOrderHash,
  verifyWebhookSignature
};
