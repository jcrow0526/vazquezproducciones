(function () {
  const { api, formatDateES, initTheme, escHtml } = window.VP;
  initTheme();

  let currentUser = null;
  let eventsList = [];
  let stream = null;
  let scanning = false;
  let lastScannedCode = '';
  let lastScannedAt = 0;

  const loginGate = document.getElementById('checkerLoginGate');
  const checkerApp = document.getElementById('checkerApp');
  const chkLogoutBtn = document.getElementById('chkLogoutBtn');
  const backAdminBtn = document.getElementById('backAdminBtn');
  const eventFilter = document.getElementById('eventFilter');
  const counterBadge = document.getElementById('chkCounterBadge');
  const resultBanner = document.getElementById('resultBanner');
  const resultHeadline = document.getElementById('resultHeadline');
  const resultDetails = document.getElementById('resultDetails');
  const recentList = document.getElementById('recentList');

  const video = document.getElementById('qrVideo');
  const canvas = document.getElementById('qrCanvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const scanFrame = document.getElementById('scanFrame');
  const camPlaceholder = document.getElementById('cameraPlaceholder');
  const startCamBtn = document.getElementById('startCamBtn');
  const stopCamBtn = document.getElementById('stopCamBtn');
  const manualCode = document.getElementById('manualCode');

  function showBanner(kind, headline, htmlDetails) {
    resultBanner.className = `result-banner is-${kind}`;
    resultHeadline.textContent = headline;
    resultDetails.innerHTML = htmlDetails;
  }

  function updateCounter() {
    const selId = Number(eventFilter.value || 0);
    if (selId) {
      const ev = eventsList.find(e => e.id === selId);
      if (ev) counterBadge.textContent = `${ev.checked_in_tickets} / ${ev.total_tickets} ingresados`;
    } else {
      const tot = eventsList.reduce((a, e) => a + Number(e.total_tickets || 0), 0);
      const chk = eventsList.reduce((a, e) => a + Number(e.checked_in_tickets || 0), 0);
      counterBadge.textContent = `${chk} / ${tot} ingresados`;
    }
  }

  async function refreshData() {
    const selId = Number(eventFilter.value || 0);
    const [evRes, recRes] = await Promise.all([
      api('/api/checker/events'),
      api(`/api/checker/recent${selId ? `?eventId=${selId}` : ''}`)
    ]);
    eventsList = evRes.events || [];
    const prev = eventFilter.value;
    eventFilter.innerHTML = '<option value="">Cualquier evento</option>' + eventsList.map(ev =>
      `<option value="${ev.id}">${escHtml(ev.title)} — ${escHtml(formatDateES(ev.event_date))} (${ev.checked_in_tickets}/${ev.total_tickets})</option>`
    ).join('');
    eventFilter.value = prev;
    updateCounter();

    const rec = recRes.recent || [];
    if (!rec.length) {
      recentList.innerHTML = '<div style="padding:18px;text-align:center;color:var(--text-muted);font-size:12px">Aún no hay boletos escaneados.</div>';
    } else {
      recentList.innerHTML = rec.map(r => `
        <div class="recent-item">
          <div>
            <strong>${escHtml(r.seat_label)}</strong> · ${escHtml(r.zone.toUpperCase())}
            <div style="color:var(--text-muted);font-size:11px">${escHtml(r.event_title)} — ${escHtml(r.buyer_name)}</div>
          </div>
          <div style="text-align:right;font-size:11px;color:var(--text-muted)">
            <div style="font-family:monospace;font-weight:700;color:var(--text)">${escHtml(r.ticket_code)}</div>
            <div>${escHtml((r.checked_in_at || '').replace('T', ' ').slice(0, 19))}</div>
          </div>
        </div>
      `).join('');
    }
  }

  async function processCode(rawCode) {
    const code = String(rawCode || '').trim();
    if (!code) return;
    const now = Date.now();
    if (code === lastScannedCode && now - lastScannedAt < 3500) return;
    lastScannedCode = code;
    lastScannedAt = now;

    try {
      const res = await fetch('/api/checker/checkin', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, eventId: Number(eventFilter.value || 0) || undefined })
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.valid) {
        const t = data.ticket;
        showBanner('ok', 'ACCESO PERMITIDO', `
          <div><strong>${escHtml(t.event_title)}</strong> (${escHtml(t.venue_name)})</div>
          <div style="font-size:16px;font-weight:700;margin:4px 0">${escHtml(t.seat_label)} · Zona ${escHtml(t.zone.toUpperCase())}</div>
          <div>Titular: <strong>${escHtml(t.buyer_name)}</strong> · Código: <code>${escHtml(t.ticket_code)}</code></div>
        `);
        refreshData();
      } else if (data.reason === 'ALREADY_USED') {
        const t = data.ticket;
        showBanner('warn', 'BOLETO YA USADO', `
          <div><strong>${escHtml(data.error)}</strong></div>
          ${t ? `<div style="margin-top:4px">${escHtml(t.event_title)} · ${escHtml(t.seat_label)} · ${escHtml(t.buyer_name)}</div>` : ''}
        `);
      } else {
        showBanner('err', 'ACCESO DENEGADO', `<div><strong>${escHtml(data.error || 'Boleto inválido')}</strong></div>`);
      }
    } catch (err) {
      showBanner('err', 'ERROR DE CONEXIÓN', `<div>${escHtml(err.message)}</div>`);
    }
  }

  function scanLoop() {
    if (!scanning) return;
    if (video.readyState === video.HAVE_ENOUGH_DATA && window.jsQR) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const qr = window.jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'dontInvert' });
      if (qr && qr.data) {
        processCode(qr.data);
      }
    }
    requestAnimationFrame(scanLoop);
  }

  async function startCamera() {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      video.srcObject = stream;
      await video.play();
      scanning = true;
      video.classList.add('is-live');
      scanFrame.classList.add('is-live');
      camPlaceholder.style.display = 'none';
      startCamBtn.style.display = 'none';
      stopCamBtn.style.display = '';
      requestAnimationFrame(scanLoop);
    } catch (err) {
      showBanner('err', 'CÁMARA NO DISPONIBLE', `<div>Permite acceso a la cámara o usa el campo manual / escáner USB. (${escHtml(err.message)})</div>`);
    }
  }

  function stopCamera() {
    scanning = false;
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      stream = null;
    }
    video.classList.remove('is-live');
    scanFrame.classList.remove('is-live');
    camPlaceholder.style.display = '';
    startCamBtn.style.display = '';
    stopCamBtn.style.display = 'none';
  }

  startCamBtn.addEventListener('click', startCamera);
  stopCamBtn.addEventListener('click', stopCamera);
  eventFilter.addEventListener('change', refreshData);

  document.getElementById('manualForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const val = manualCode.value.trim();
    if (!val) return;
    lastScannedCode = ''; // allow immediate manual re-check
    processCode(val);
    manualCode.value = '';
    manualCode.focus();
  });

  document.getElementById('chkLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('chkLoginErr');
    errBox.style.display = 'none';
    try {
      const { user } = await api('/api/auth/login', {
        method: 'POST',
        body: {
          email: document.getElementById('chkEmail').value,
          password: document.getElementById('chkPass').value
        }
      });
      if (!['checker', 'admin'].includes(user.role)) {
        throw new Error('Tu cuenta no tiene permisos de Checador o Administrador.');
      }
      currentUser = user;
      showApp();
    } catch (err) {
      errBox.textContent = err.message;
      errBox.style.display = 'block';
    }
  });

  chkLogoutBtn.addEventListener('click', async () => {
    stopCamera();
    await api('/api/auth/logout', { method: 'POST' });
    currentUser = null;
    checkerApp.style.display = 'none';
    chkLogoutBtn.style.display = 'none';
    backAdminBtn.style.display = 'none';
    loginGate.style.display = '';
  });

  function showApp() {
    loginGate.style.display = 'none';
    checkerApp.style.display = '';
    chkLogoutBtn.style.display = '';
    backAdminBtn.style.display = currentUser.role === 'admin' ? '' : 'none';
    document.getElementById('chkUserLabel').textContent = `${currentUser.role === 'admin' ? 'Administrador' : 'Checador'} · ${currentUser.name}`;
    refreshData();
  }

  api('/api/auth/me')
    .then(({ user }) => {
      if (user && ['checker', 'admin'].includes(user.role)) {
        currentUser = user;
        showApp();
      } else {
        loginGate.style.display = '';
      }
    })
    .catch(() => { loginGate.style.display = ''; });
})();
