(function () {
  const { VENUE_CATALOG, api, formatMXN, formatDateES, initTheme, escHtml, renderQrSvg } = window.VP;
  initTheme();

  let currentUser = null;
  let adminEvents = [];

  const loginGate = document.getElementById('adminLoginGate');
  const adminApp = document.getElementById('adminApp');
  const adminLogoutBtn = document.getElementById('adminLogoutBtn');
  const adminLoginForm = document.getElementById('adminLoginForm');
  const adminLoginErr = document.getElementById('adminLoginErr');

  const eventModal = document.getElementById('eventModal');
  const userModal = document.getElementById('userModal');
  const evVenue = document.getElementById('evVenue');
  const zonePricesBox = document.getElementById('zonePricesBox');
  const eventForm = document.getElementById('eventForm');
  const eventFormErr = document.getElementById('eventFormErr');
  const evPosterUrl = document.getElementById('evPosterUrl');
  const evPosterFile = document.getElementById('evPosterFile');
  const evPosterPreview = document.getElementById('evPosterPreview');
  const evPosterClearBtn = document.getElementById('evPosterClearBtn');
  const evPosterStatus = document.getElementById('evPosterStatus');

  function updatePosterPreview(url) {
    const clean = String(url || '').trim();
    if (clean) {
      evPosterPreview.style.backgroundImage = `url("${clean.replace(/"/g, '\\"')}")`;
      evPosterPreview.textContent = '';
      evPosterClearBtn.style.display = '';
    } else {
      evPosterPreview.style.backgroundImage = '';
      evPosterPreview.textContent = 'Sin foto';
      evPosterClearBtn.style.display = 'none';
    }
  }

  evPosterUrl.addEventListener('input', () => updatePosterPreview(evPosterUrl.value));

  evPosterClearBtn.addEventListener('click', () => {
    evPosterUrl.value = '';
    evPosterFile.value = '';
    evPosterStatus.textContent = 'JPG, PNG o WebP (máx. 6 MB)';
    updatePosterPreview('');
  });

  evPosterFile.addEventListener('change', () => {
    const file = evPosterFile.files && evPosterFile.files[0];
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      evPosterStatus.textContent = 'Error: la imagen supera 6 MB.';
      return;
    }
    evPosterStatus.textContent = 'Subiendo portada...';
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const { url } = await api('/api/admin/upload', {
          method: 'POST',
          body: { dataUrl: reader.result }
        });
        evPosterUrl.value = url;
        updatePosterPreview(url);
        evPosterStatus.textContent = 'Portada lista';
      } catch (err) {
        evPosterStatus.textContent = err.message;
      }
    };
    reader.readAsDataURL(file);
  });

  // Populate 19 theaters dropdown
  evVenue.innerHTML = VENUE_CATALOG.map(v =>
    `<option value="${v.key}">${escHtml(v.shortName)} — ${escHtml(v.city)}</option>`
  ).join('');

  function renderZonePriceInputs(venueKey, existingPrices = {}) {
    const venue = VENUE_CATALOG.find(v => v.key === venueKey) || VENUE_CATALOG[0];
    zonePricesBox.innerHTML = venue.zones.map(z => {
      const val = existingPrices[z.id] !== undefined ? existingPrices[z.id] : z.def;
      return `
        <div class="field">
          <label>${escHtml(z.name)}</label>
          <input type="number" min="0" step="1" class="input zone-price-input" data-zone-id="${z.id}" value="${val}" required>
        </div>
      `;
    }).join('');
  }

  evVenue.addEventListener('change', () => renderZonePriceInputs(evVenue.value, {}));

  async function loadDashboard() {
    const [stats, evData, ordData, usrData] = await Promise.all([
      api('/api/admin/stats'),
      api('/api/events?all=1'),
      api('/api/admin/orders'),
      api('/api/admin/users')
    ]);

    document.getElementById('kpiEvents').textContent = stats.activeEvents;
    document.getElementById('kpiTickets').textContent = stats.ticketsSold;
    document.getElementById('kpiRevenue').textContent = formatMXN(stats.revenue);
    document.getElementById('kpiUsers').textContent = stats.usersCount;

    adminEvents = evData.events || [];
    populateAdminEventSelects(adminEvents);
    renderEventsTable(adminEvents);
    renderOrdersTable(ordData.orders || []);
    renderUsersTable(usrData.users || []);
  }

  function populateAdminEventSelects(events) {
    const dailySel = document.getElementById('dailyEventFilter');
    const cortFilterSel = document.getElementById('courtesyFilterEvent');
    const cortModalSel = document.getElementById('cortEventSelect');

    const prevDaily = dailySel ? dailySel.value : '0';
    const prevCortFilter = cortFilterSel ? cortFilterSel.value : '0';
    const prevCortModal = cortModalSel ? cortModalSel.value : '';

    const optsAll = '<option value="0">Todos los eventos</option>' + events.map(ev =>
      `<option value="${ev.id}">${escHtml(ev.title)} — ${escHtml(ev.eventDate)}</option>`
    ).join('');

    if (dailySel) {
      dailySel.innerHTML = optsAll;
      if ([...dailySel.options].some(o => o.value === prevDaily)) dailySel.value = prevDaily;
    }
    if (cortFilterSel) {
      cortFilterSel.innerHTML = optsAll;
      if ([...cortFilterSel.options].some(o => o.value === prevCortFilter)) cortFilterSel.value = prevCortFilter;
    }
    if (cortModalSel) {
      cortModalSel.innerHTML = events.map(ev =>
        `<option value="${ev.id}">${escHtml(ev.title)} (${escHtml(ev.venueName)} · ${escHtml(ev.eventDate)})</option>`
      ).join('');
      if (prevCortModal && [...cortModalSel.options].some(o => o.value === prevCortModal)) {
        cortModalSel.value = prevCortModal;
      }
    }
  }

  function renderEventsTable(events) {
    const tbody = document.getElementById('eventsTbody');
    if (!events.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:24px">Sin eventos creados aún.</td></tr>';
      return;
    }
    tbody.innerHTML = events.map(ev => {
      const priceSummary = Object.entries(ev.prices || {})
        .map(([k, v]) => `${k.toUpperCase()}: ${formatMXN(v)}`)
        .join(' · ');
      const statusLabel = ev.status === 'published' ? 'Publicado' : (ev.status === 'draft' ? 'Borrador' : 'Agotado');
      return `
        <tr>
          <td>
            <div style="display:flex;align-items:center;gap:10px">
              ${ev.posterUrl ? `<img src="${escHtml(ev.posterUrl)}" alt="" class="table-thumb">` : ''}
              <div>
                <strong>${escHtml(ev.title)}</strong>
                <div style="font-size:11px;color:var(--text-muted)">${escHtml(ev.category)}${ev.featured ? ' · ★ Destacado' : ''}</div>
              </div>
            </div>
          </td>
          <td>
            <div>${escHtml(ev.venueName)}</div>
            <div style="font-size:11px;color:var(--text-muted)">${escHtml(ev.city)}</div>
          </td>
          <td>
            <strong>${escHtml(formatDateES(ev.eventDate))}</strong>
            <div style="font-size:11px;color:var(--text-muted)">${escHtml(ev.eventTime)} hrs</div>
          </td>
          <td style="font-size:11.5px">${escHtml(priceSummary)}</td>
          <td><strong>${ev.soldTickets}</strong></td>
          <td><span class="badge" style="background:var(--surface-2);color:var(--text)">${statusLabel}</span></td>
          <td>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="btn btn-outline btn-sm" data-edit-ev="${ev.id}">Editar</button>
              <a href="evento.html?id=${ev.id}" class="btn btn-ghost btn-sm" target="_blank">Mapa</a>
              <button type="button" class="btn btn-danger btn-sm" data-del-ev="${ev.id}">Eliminar</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  function renderOrdersTable(orders) {
    const tbody = document.getElementById('ordersTbody');
    if (!orders.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:24px">Aún no hay ventas registradas.</td></tr>';
      return;
    }
    tbody.innerHTML = orders.map(o => {
      const seatsStr = [
        ...o.seats.map(s => `${s.row}-${s.number}`),
        ...o.general.map(g => `${g.label} ×${g.qty}`)
      ].join(', ');
      return `
        <tr>
          <td>
            <span class="ticket-code" style="font-size:11px">${escHtml(o.code)}</span>
            ${o.isCourtesy ? '<div style="margin-top:4px"><span class="badge badge-courtesy" style="font-size:9px;padding:2px 7px">Cortesía</span></div>' : ''}
            <div style="font-size:10.5px;color:var(--text-muted);margin-top:2px">${escHtml((o.createdAt || '').slice(0, 16))}</div>
          </td>
          <td>
            <strong>${escHtml(o.eventTitle)}</strong>
            <div style="font-size:11px;color:var(--text-muted)">${escHtml(o.venueName)}</div>
          </td>
          <td>
            <div>${escHtml(o.buyerName)}</div>
            <div style="font-size:11px;color:var(--text-muted)">${escHtml(o.buyerEmail)}</div>
            ${o.isCourtesy && o.courtesyReason ? `<div style="font-size:10.5px;color:var(--text-muted)">Motivo: ${escHtml(o.courtesyReason)}</div>` : ''}
          </td>
          <td style="font-size:11.5px">${escHtml(seatsStr)} (${o.ticketCount})</td>
          <td><strong>${o.isCourtesy ? '$0 (Cortesía)' : formatMXN(o.totalAmount)}</strong></td>
          <td>${o.status === 'confirmed' ? 'Confirmada' : 'Cancelada'}</td>
          <td>
            ${o.status === 'confirmed'
              ? `<div style="display:flex;gap:6px;flex-wrap:wrap">
                  ${o.buyerPhone ? `<button type="button" class="btn btn-outline btn-sm" data-resend-wa="${o.id}" title="Reenviar boletos QR por WhatsApp">WhatsApp</button>` : ''}
                  <button type="button" class="btn btn-danger btn-sm" data-cancel-order="${o.id}">Cancelar</button>
                </div>`
              : '<span style="color:var(--text-muted);font-size:11px">—</span>'}
          </td>
        </tr>
      `;
    }).join('');
  }

  function renderUsersTable(users) {
    const tbody = document.getElementById('usersTbody');
    const roleNames = { admin: 'Admin', checker: 'Checador', customer: 'Cliente' };
    tbody.innerHTML = users.map(u => {
      const isMe = currentUser && u.id === currentUser.id;
      return `
        <tr>
          <td><strong>${escHtml(u.name)}</strong>${isMe ? ' (Tú)' : ''}</td>
          <td>${escHtml(u.email)}</td>
          <td>${escHtml(u.phone || '—')}</td>
          <td><span class="badge" style="background:${u.role !== 'customer' ? 'var(--text)' : 'var(--surface-2)'};color:${u.role !== 'customer' ? 'var(--bg)' : 'var(--text)'}">${roleNames[u.role] || u.role}</span></td>
          <td style="font-size:11px;color:var(--text-muted)">${escHtml((u.created_at || '').slice(0, 10))}</td>
          <td>
            ${isMe
              ? '<span style="font-size:11px;color:var(--text-muted)">Cuenta actual</span>'
              : `<select class="select" style="padding:5px 8px;font-size:11.5px;width:auto" data-role-select="${u.id}">
                  <option value="customer"${u.role === 'customer' ? ' selected' : ''}>Cliente</option>
                  <option value="checker"${u.role === 'checker' ? ' selected' : ''}>Checador</option>
                  <option value="admin"${u.role === 'admin' ? ' selected' : ''}>Admin</option>
                 </select>`}
          </td>
        </tr>
      `;
    }).join('');
  }

  function openEventModal(ev = null) {
    eventFormErr.style.display = 'none';
    document.getElementById('eventModalTitle').textContent = ev ? 'Editar Evento y Precios' : 'Nuevo Evento';
    document.getElementById('evId').value = ev ? ev.id : '';
    document.getElementById('evTitle').value = ev ? ev.title : '';
    document.getElementById('evSubtitle').value = ev ? ev.subtitle : '';
    document.getElementById('evCategory').value = ev ? ev.category : 'Teatro';
    document.getElementById('evVenue').value = ev ? ev.venueKey : VENUE_CATALOG[0].key;
    document.getElementById('evDate').value = ev ? ev.eventDate : new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    document.getElementById('evTime').value = ev ? ev.eventTime : '20:00';
    document.getElementById('evPromo').value = ev ? ev.promoLabel : '';
    document.getElementById('evStatus').value = ev ? ev.status : 'published';
    document.getElementById('evStyle').value = ev ? ev.posterStyle : 'noir';
    evPosterUrl.value = ev ? (ev.posterUrl || '') : '';
    evPosterFile.value = '';
    evPosterStatus.textContent = 'JPG, PNG o WebP (máx. 6 MB)';
    updatePosterPreview(evPosterUrl.value);
    document.getElementById('evFeatured').checked = ev ? Boolean(ev.featured) : false;
    document.getElementById('evDesc').value = ev ? ev.description : '';
    renderZonePriceInputs(ev ? ev.venueKey : VENUE_CATALOG[0].key, ev ? ev.prices : {});
    eventModal.classList.add('is-open');
  }

  document.getElementById('newEventBtn').addEventListener('click', () => openEventModal(null));
  document.getElementById('newUserBtn').addEventListener('click', () => {
    document.getElementById('userForm').reset();
    document.getElementById('userFormErr').style.display = 'none';
    userModal.classList.add('is-open');
  });

  // Table action delegates
  document.getElementById('eventsTbody').addEventListener('click', async (e) => {
    const editBtn = e.target.closest('[data-edit-ev]');
    if (editBtn) {
      const ev = adminEvents.find(x => x.id === Number(editBtn.dataset.editEv));
      if (ev) openEventModal(ev);
      return;
    }
    const delBtn = e.target.closest('[data-del-ev]');
    if (delBtn && confirm('¿Eliminar este evento y sus asientos reservados?')) {
      await api(`/api/admin/events/${delBtn.dataset.delEv}`, { method: 'DELETE' });
      loadDashboard();
    }
  });

  document.getElementById('ordersTbody').addEventListener('click', async (e) => {
    const waBtn = e.target.closest('[data-resend-wa]');
    if (waBtn) {
      waBtn.disabled = true;
      waBtn.textContent = 'Enviando...';
      try {
        const res = await api(`/api/admin/orders/${waBtn.dataset.resendWa}/resend-whatsapp`, { method: 'POST', body: {} });
        alert(`Boletos QR enviados por WhatsApp (${res.count} boleto(s)).`);
      } catch (err) {
        alert(err.message);
      } finally {
        waBtn.disabled = false;
        waBtn.textContent = 'WhatsApp';
      }
      return;
    }
    const btn = e.target.closest('[data-cancel-order]');
    if (btn && confirm('¿Cancelar esta orden y liberar sus asientos en el mapa?')) {
      await api(`/api/admin/orders/${btn.dataset.cancelOrder}/cancel`, { method: 'POST' });
      loadDashboard();
    }
  });

  document.getElementById('usersTbody').addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-role-select]');
    if (sel) {
      await api(`/api/admin/users/${sel.dataset.roleSelect}/role`, {
        method: 'PUT',
        body: { role: sel.value }
      });
      loadDashboard();
    }
  });

  // Save event
  eventForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    eventFormErr.style.display = 'none';
    const id = document.getElementById('evId').value;
    const venue = VENUE_CATALOG.find(v => v.key === evVenue.value) || VENUE_CATALOG[0];
    const prices = {};
    zonePricesBox.querySelectorAll('.zone-price-input').forEach(inp => {
      prices[inp.dataset.zoneId] = Number(inp.value || 0);
    });

    const payload = {
      title: document.getElementById('evTitle').value,
      subtitle: document.getElementById('evSubtitle').value,
      category: document.getElementById('evCategory').value,
      venueKey: venue.key,
      venueName: venue.name,
      city: venue.city,
      eventDate: document.getElementById('evDate').value,
      eventTime: document.getElementById('evTime').value,
      promoLabel: document.getElementById('evPromo').value,
      status: document.getElementById('evStatus').value,
      posterStyle: document.getElementById('evStyle').value,
      posterUrl: evPosterUrl.value.trim(),
      featured: document.getElementById('evFeatured').checked,
      description: document.getElementById('evDesc').value,
      prices
    };

    try {
      if (id) {
        await api(`/api/admin/events/${id}`, { method: 'PUT', body: payload });
      } else {
        await api('/api/admin/events', { method: 'POST', body: payload });
      }
      eventModal.classList.remove('is-open');
      loadDashboard();
    } catch (err) {
      eventFormErr.textContent = err.message;
      eventFormErr.style.display = 'block';
    }
  });

  // Create user
  document.getElementById('userForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('userFormErr');
    errBox.style.display = 'none';
    try {
      await api('/api/admin/users', {
        method: 'POST',
        body: {
          name: document.getElementById('uName').value,
          email: document.getElementById('uEmail').value,
          phone: document.getElementById('uPhone').value,
          password: document.getElementById('uPass').value,
          role: document.getElementById('uRole').value
        }
      });
      userModal.classList.remove('is-open');
      loadDashboard();
    } catch (err) {
      errBox.textContent = err.message;
      errBox.style.display = 'block';
    }
  });

  // Admin tabs
  document.querySelectorAll('[data-adm-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.admTab;
      document.querySelectorAll('[data-adm-tab]').forEach(b => {
        b.classList.toggle('btn-primary', b === btn);
        b.classList.toggle('btn-ghost', b !== btn);
      });
      document.getElementById('tabEvents').style.display = target === 'events' ? '' : 'none';
      document.getElementById('tabDaily').style.display = target === 'daily' ? '' : 'none';
      document.getElementById('tabCourtesies').style.display = target === 'courtesies' ? '' : 'none';
      document.getElementById('tabFinances').style.display = target === 'finances' ? '' : 'none';
      document.getElementById('tabOrders').style.display = target === 'orders' ? '' : 'none';
      document.getElementById('tabUsers').style.display = target === 'users' ? '' : 'none';
      document.getElementById('tabWhatsapp').style.display = target === 'whatsapp' ? '' : 'none';
      if (target === 'daily') loadDailySales();
      if (target === 'courtesies') loadCourtesies();
      if (target === 'finances') loadFinances();
      if (target === 'whatsapp') startWhatsappPolling();
      else stopWhatsappPolling();
    });
  });

  // === WHATSAPP QR MODULE ===
  let waPollTimer = null;

  function renderWhatsappState(st) {
    const badge = document.getElementById('waStatusBadge');
    const qrBox = document.getElementById('waQrContainer');
    const qrImg = document.getElementById('waQrImg');
    const errBox = document.getElementById('waErrorBox');
    const okBox = document.getElementById('waConnectedBox');
    const connBtn = document.getElementById('waConnectBtn');
    const discBtn = document.getElementById('waDisconnectBtn');
    const logsBox = document.getElementById('waLogsList');

    const labels = {
      disconnected: 'Desconectado',
      connecting: 'Generando QR...',
      qr_ready: 'Escanea el QR',
      connected: 'Conectado'
    };
    badge.textContent = labels[st.status] || st.status;
    badge.style.background = st.status === 'connected' ? '#16a34a' : 'var(--surface-2)';
    badge.style.color = st.status === 'connected' ? '#ffffff' : 'var(--text)';

    if (st.lastError) {
      errBox.textContent = st.lastError;
      errBox.style.display = 'block';
    } else {
      errBox.style.display = 'none';
    }

    if (st.status === 'connected') {
      okBox.innerHTML = `Conectado como <strong>${escHtml(st.connectedName || 'WhatsApp')}</strong> (+${escHtml(st.connectedPhone)}). Cada compra con número de WhatsApp enviará sus boletos QR automáticamente.`;
      okBox.style.display = 'block';
      qrBox.style.display = 'none';
      connBtn.style.display = 'none';
      discBtn.style.display = '';
    } else {
      okBox.style.display = 'none';
      discBtn.style.display = st.status === 'disconnected' ? 'none' : '';
      connBtn.style.display = st.status === 'disconnected' ? '' : 'none';
      if (st.status === 'qr_ready' && st.qrDataUrl) {
        qrImg.src = st.qrDataUrl;
        qrBox.style.display = 'block';
      } else {
        qrBox.style.display = 'none';
      }
    }

    const logs = st.logs || [];
    if (!logs.length) {
      logsBox.innerHTML = '<div style="padding:14px 0;color:var(--text-muted)">Sin envíos registrados todavía.</div>';
    } else {
      logsBox.innerHTML = logs.map(l => `
        <div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:8px">
          <div>
            <strong>${escHtml(l.orderCode || l.type || '')}</strong> ${l.phone ? `· ${escHtml(l.phone)}` : ''}
            <div style="color:var(--text-muted)">${escHtml(l.message || '')}</div>
          </div>
          <div style="text-align:right;font-size:10.5px;color:var(--text-muted);white-space:nowrap">
            <div>${escHtml(l.status || '')}</div>
            <div>${escHtml((l.at || '').replace('T', ' ').slice(11, 19))}</div>
          </div>
        </div>
      `).join('');
    }
  }

  async function refreshWhatsappStatus() {
    try {
      const st = await api('/api/admin/whatsapp/status');
      renderWhatsappState(st);
    } catch (_) {}
  }

  function startWhatsappPolling() {
    refreshWhatsappStatus();
    if (waPollTimer) clearInterval(waPollTimer);
    waPollTimer = setInterval(refreshWhatsappStatus, 2500);
  }

  function stopWhatsappPolling() {
    if (waPollTimer) { clearInterval(waPollTimer); waPollTimer = null; }
  }

  document.getElementById('waConnectBtn').addEventListener('click', async () => {
    const btn = document.getElementById('waConnectBtn');
    btn.disabled = true;
    btn.textContent = 'Generando QR...';
    try {
      const st = await api('/api/admin/whatsapp/connect', { method: 'POST' });
      renderWhatsappState(st);
      startWhatsappPolling();
    } finally {
      btn.disabled = false;
      btn.textContent = 'Conectar WhatsApp (Generar QR)';
    }
  });

  document.getElementById('waDisconnectBtn').addEventListener('click', async () => {
    if (!confirm('¿Desconectar la sesión de WhatsApp?')) return;
    const st = await api('/api/admin/whatsapp/disconnect', { method: 'POST' });
    renderWhatsappState(st);
  });

  document.getElementById('waTestForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const ok = document.getElementById('waTestOk');
    const err = document.getElementById('waErrorBox');
    ok.style.display = 'none'; err.style.display = 'none';
    const btn = document.getElementById('waTestBtn');
    btn.disabled = true;
    try {
      await api('/api/admin/whatsapp/test', {
        method: 'POST',
        body: { phone: document.getElementById('waTestPhone').value }
      });
      ok.textContent = 'Mensaje de prueba enviado correctamente.';
      ok.style.display = 'block';
      refreshWhatsappStatus();
    } catch (ex) {
      err.textContent = ex.message;
      err.style.display = 'block';
    } finally {
      btn.disabled = false;
    }
  });

  // === DAILY SALES MODULE ===
  let activeDailyRange = '30';

  function renderDailyChart(days) {
    const box = document.getElementById('dailyChartBox');
    if (!days || !days.length) {
      box.innerHTML = '<div style="padding:32px;text-align:center;color:var(--text-muted);font-size:12.5px">Sin ventas registradas en este periodo.</div>';
      return;
    }

    const maxVal = Math.max(1, ...days.map(d => d.totalTickets));
    const barW = days.length > 45 ? 14 : (days.length > 20 ? 22 : 34);
    const gap = days.length > 45 ? 5 : 8;
    const padLeft = 42;
    const padRight = 16;
    const padTop = 26;
    const padBottom = 38;
    const plotH = 180;
    const plotW = Math.max(540, days.length * (barW + gap));
    const totalW = padLeft + plotW + padRight;
    const totalH = padTop + plotH + padBottom;

    // 4 horizontal grid ticks
    const gridSteps = [0, 0.25, 0.5, 0.75, 1];
    const gridLines = gridSteps.map(frac => {
      const y = padTop + plotH - frac * plotH;
      const val = Math.round(maxVal * frac);
      return `
        <line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${totalW - padRight}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="${frac === 0 ? 'none' : '3 4'}" />
        <text x="${padLeft - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--text-muted)" font-size="10">${val}</text>
      `;
    }).join('');

    const labelEvery = days.length > 40 ? Math.ceil(days.length / 12) : (days.length > 18 ? 2 : 1);
    const stepW = plotW / days.length;
    const actualBarW = Math.min(barW, Math.max(6, stepW - gap));

    const bars = days.map((d, i) => {
      const x = padLeft + i * stepW + (stepW - actualBarW) / 2;
      const totalHBar = (d.totalTickets / maxVal) * plotH;
      const paidH = (d.paidTickets / maxVal) * plotH;
      const cortH = (d.courtesyTickets / maxVal) * plotH;

      const yPaid = padTop + plotH - paidH;
      const yCort = yPaid - cortH;
      const shortDate = d.day.slice(5).split('-').reverse().join('/');
      const tooltip = `${d.day} · Total: ${d.totalTickets} boletos (${d.paidTickets} pagados, ${d.courtesyTickets} cortesías) · ${formatMXN(d.revenue)}`;

      return `
        <g>
          <title>${escHtml(tooltip)}</title>
          ${paidH > 0 ? `<rect x="${x.toFixed(1)}" y="${yPaid.toFixed(1)}" width="${actualBarW.toFixed(1)}" height="${paidH.toFixed(1)}" rx="${cortH > 0 ? 0 : 4}" fill="var(--text)" opacity="0.92"></rect>` : ''}
          ${cortH > 0 ? `<rect x="${x.toFixed(1)}" y="${yCort.toFixed(1)}" width="${actualBarW.toFixed(1)}" height="${cortH.toFixed(1)}" rx="3" fill="#16a34a"></rect>` : ''}
          ${d.totalTickets > 0 && actualBarW >= 14 ? `<text x="${(x + actualBarW / 2).toFixed(1)}" y="${(padTop + plotH - totalHBar - 6).toFixed(1)}" text-anchor="middle" fill="var(--text)" font-size="10" font-weight="700">${d.totalTickets}</text>` : ''}
          ${i % labelEvery === 0 || i === days.length - 1 ? `<text x="${(x + actualBarW / 2).toFixed(1)}" y="${(padTop + plotH + 18).toFixed(1)}" text-anchor="middle" fill="var(--text-muted)" font-size="10">${escHtml(shortDate)}</text>` : ''}
        </g>
      `;
    }).join('');

    box.innerHTML = `
      <svg viewBox="0 0 ${totalW} ${totalH}" style="width:100%;min-width:${Math.min(totalW, 640)}px;height:244px;display:block;font-family:var(--font-sans)">
        ${gridLines}
        ${bars}
      </svg>
    `;
  }

  async function loadDailySales() {
    try {
      const eventId = document.getElementById('dailyEventFilter')?.value || '0';
      const qs = `eventId=${encodeURIComponent(eventId)}&days=${encodeURIComponent(activeDailyRange)}`;
      document.getElementById('dailyExportCsvBtn').href = `/api/admin/sales/daily/export.csv?${qs}`;

      const data = await api(`/api/admin/sales/daily?${qs}`);
      const t = data.totals || {};
      const days = data.days || [];

      document.getElementById('dailyKpiPaid').textContent = (t.paidTickets || 0).toLocaleString('es-MX');
      document.getElementById('dailyKpiCort').textContent = (t.courtesyTickets || 0).toLocaleString('es-MX');
      document.getElementById('dailyKpiRev').textContent = formatMXN(t.totalRevenue || 0);
      document.getElementById('dailyKpiAvg').textContent = `${t.avgTicketsPerActiveDay || 0} / día`;

      const bestEl = document.getElementById('dailyBestDayText');
      if (t.bestDay && t.bestDay.totalTickets > 0) {
        bestEl.textContent = `Mejor día: ${formatDateES(t.bestDay.day)} con ${t.bestDay.totalTickets} boletos (${formatMXN(t.bestDay.revenue)}) · ${t.activeDays} días con movimiento`;
      } else {
        bestEl.textContent = 'Sin movimiento de boletos en este periodo.';
      }

      renderDailyChart(days);

      const activeDaysDesc = [...days].filter(d => d.totalTickets > 0).reverse();
      const tbody = document.getElementById('dailyTbody');
      if (!activeDaysDesc.length) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:24px">No hay ventas ni cortesías registradas en este rango.</td></tr>';
        return;
      }
      tbody.innerHTML = activeDaysDesc.map(d => `
        <tr>
          <td><strong>${escHtml(formatDateES(d.day))}</strong> <span style="font-size:11px;color:var(--text-muted)">(${escHtml(d.day)})</span></td>
          <td>${d.ordersCount}</td>
          <td><strong>${d.paidTickets}</strong></td>
          <td>${d.courtesyTickets > 0 ? `<span class="badge badge-courtesy">${d.courtesyTickets}</span>` : '<span style="color:var(--text-muted)">0</span>'}</td>
          <td><strong>${d.totalTickets}</strong></td>
          <td><strong>${formatMXN(d.revenue)}</strong></td>
        </tr>
      `).join('');
    } catch (_) {}
  }

  document.getElementById('dailyRangePills').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-daily-range]');
    if (!btn) return;
    activeDailyRange = btn.dataset.dailyRange;
    document.querySelectorAll('[data-daily-range]').forEach(b => {
      b.classList.toggle('btn-primary', b === btn);
      b.classList.toggle('btn-ghost', b !== btn);
    });
    loadDailySales();
  });

  document.getElementById('dailyEventFilter').addEventListener('change', loadDailySales);

  // === COURTESY TICKETS MODULE ===
  let courtesiesCache = [];
  let cortMapEngine = null;
  let cortCurrentSelection = { seats: [], general: [], totalCount: 0 };
  const courtesyModal = document.getElementById('courtesyModal');
  const courtesyQrModal = document.getElementById('courtesyQrModal');

  function updateCourtesySelectionUI(selState) {
    cortCurrentSelection = selState || { seats: [], general: [], totalCount: 0 };
    const countEl = document.getElementById('cortSelCount');
    const chipsBox = document.getElementById('cortSelectedChips');
    const submitBtn = document.getElementById('cortSubmitBtn');

    countEl.textContent = cortCurrentSelection.totalCount;
    submitBtn.disabled = cortCurrentSelection.totalCount === 0;

    if (cortCurrentSelection.totalCount === 0) {
      chipsBox.innerHTML = '<span style="font-size:11.5px;color:var(--text-muted)">Toca asientos en el mapa de la izquierda...</span>';
      return;
    }

    const seatChips = cortCurrentSelection.seats.map(s => `
      <span class="courtesy-chip">
        ${escHtml(s.row)}-${escHtml(s.number)} (${escHtml(s.zone.toUpperCase())})
        <button type="button" data-cort-rm-seat="${escHtml(s.id)}" aria-label="Quitar">&times;</button>
      </span>
    `).join('');

    const genChips = cortCurrentSelection.general.map(g => `
      <span class="courtesy-chip">
        ${escHtml(g.area.label)} ×${g.qty}
        <button type="button" data-cort-rm-gen="${escHtml(g.area.id)}" aria-label="Quitar">&minus;</button>
      </span>
    `).join('');

    chipsBox.innerHTML = seatChips + genChips;
  }

  async function loadCourtesyEventMap(eventId) {
    const hint = document.getElementById('cortMapHint');
    const errBox = document.getElementById('courtesyFormErr');
    errBox.style.display = 'none';
    if (!eventId) return;

    hint.textContent = 'Cargando plano y disponibilidad en tiempo real...';
    try {
      const data = await api(`/api/events/${eventId}`);
      const ev = data.event;
      const venueObj = window.VENUES && window.VENUES[ev.venueKey];
      if (!venueObj) {
        hint.textContent = 'Mapa no encontrado para este recinto.';
        return;
      }

      if (!cortMapEngine) {
        cortMapEngine = new window.SeatMapEngine(document.getElementById('courtesyMapContainer'), {
          maxSelection: 30,
          onSelectionChange: (state, meta) => {
            if (meta && meta.limitReached) {
              hint.textContent = 'Máximo 30 lugares por emisión de cortesía.';
            }
            updateCourtesySelectionUI(state);
          }
        });
      }

      cortMapEngine.loadVenue(venueObj, data.occupiedSeats || []);
      updateCourtesySelectionUI(cortMapEngine.getSelectionState());
      requestAnimationFrame(() => cortMapEngine.fitToContainer());
      const freeApprox = Math.max(0, (venueObj.seats || []).length - (data.occupiedSeats || []).length);
      hint.textContent = `${ev.venueName} · ${freeApprox} asientos numerados disponibles (clic para elegir)`;
    } catch (err) {
      errBox.textContent = err.message;
      errBox.style.display = 'block';
    }
  }

  async function loadCourtesies() {
    try {
      const eventId = document.getElementById('courtesyFilterEvent')?.value || '0';
      const data = await api(`/api/admin/courtesies?eventId=${encodeURIComponent(eventId)}`);
      courtesiesCache = data.courtesies || [];
      const s = data.summary || {};

      document.getElementById('cortKpiOrders').textContent = s.totalOrders || 0;
      document.getElementById('cortKpiTotal').textContent = s.totalTickets || 0;
      document.getElementById('cortKpiActive').textContent = s.activeTickets || 0;
      document.getElementById('cortKpiChecked').textContent = s.checkedInTickets || 0;

      const tbody = document.getElementById('courtesiesTbody');
      if (!courtesiesCache.length) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:24px">No hay boletos de cortesía emitidos todavía.</td></tr>';
        return;
      }

      tbody.innerHTML = courtesiesCache.map(c => {
        const seatsStr = [
          ...(c.seats || []).map(x => `${x.row}-${x.number}`),
          ...(c.general || []).map(g => `${g.label} ×${g.qty}`)
        ].join(', ');
        const checkedIn = (c.tickets || []).filter(t => t.status === 'checked_in').length;
        let statusHtml = '<span class="badge badge-courtesy">Activa</span>';
        if (c.status === 'cancelled') {
          statusHtml = '<span class="badge" style="background:rgba(239,68,68,0.14);color:#ef4444">Cancelada</span>';
        } else if (checkedIn > 0) {
          statusHtml = `<span class="badge" style="background:var(--text);color:var(--bg)">Ingresados ${checkedIn}/${c.ticketCount}</span>`;
        }

        return `
          <tr>
            <td>
              <span class="ticket-code" style="font-size:11px">${escHtml(c.code)}</span>
              <div style="font-size:10.5px;color:var(--text-muted);margin-top:2px">${escHtml((c.createdAt || '').slice(0, 16))}</div>
            </td>
            <td>
              <strong>${escHtml(c.eventTitle)}</strong>
              <div style="font-size:11px;color:var(--text-muted)">${escHtml(formatDateES(c.eventDate))} · ${escHtml(c.venueName)}</div>
            </td>
            <td>
              <strong>${escHtml(c.recipientName)}</strong>
              <div style="font-size:11px;color:var(--text-muted)">${escHtml(c.recipientEmail)}${c.recipientPhone ? ` · ${escHtml(c.recipientPhone)}` : ''}</div>
            </td>
            <td style="font-size:11.5px">${escHtml(seatsStr)} <strong>(${c.ticketCount})</strong></td>
            <td style="font-size:11.5px">${escHtml(c.reason)}</td>
            <td>
              <div style="font-size:12px;font-weight:600">${escHtml(c.issuedByName)}</div>
            </td>
            <td>${statusHtml}</td>
            <td>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="btn btn-outline btn-sm" data-cort-qr="${c.id}">Ver QR</button>
                ${c.status === 'confirmed' && c.recipientPhone ? `<button type="button" class="btn btn-ghost btn-sm" data-cort-wa="${c.id}">WhatsApp</button>` : ''}
                ${c.status === 'confirmed' ? `<button type="button" class="btn btn-danger btn-sm" data-cort-cancel="${c.id}">Cancelar</button>` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('');
    } catch (_) {}
  }

  let activeQrCourtesy = null;

  function openCourtesyQrModal(orderObj) {
    activeQrCourtesy = orderObj;
    document.getElementById('cortQrTitle').textContent = `Cortesía ${orderObj.code}`;
    document.getElementById('cortQrSub').textContent = `${orderObj.eventTitle} · ${formatDateES(orderObj.eventDate)} ${orderObj.eventTime || ''} hrs · ${orderObj.venueName}`;
    document.getElementById('cortQrMeta').innerHTML = `
      <div><strong>Invitado:</strong> ${escHtml(orderObj.recipientName || orderObj.buyerName)} ${orderObj.recipientPhone ? `(${escHtml(orderObj.recipientPhone)})` : ''}</div>
      <div><strong>Motivo:</strong> ${escHtml(orderObj.reason || 'Cortesía')} · <strong>Emitido por:</strong> ${escHtml(orderObj.issuedByName || (currentUser ? currentUser.name : 'Admin'))} · <strong>Costo:</strong> $0 MXN (Cortesía)</div>
    `;

    const tickets = orderObj.tickets || [];
    const grid = document.getElementById('cortQrGrid');
    if (!tickets.length) {
      grid.innerHTML = '<p style="color:var(--text-muted);font-size:12px">No hay boletos individuales generados.</p>';
    } else {
      grid.innerHTML = tickets.map(t => {
        const stBadge = t.status === 'checked_in'
          ? '<span class="badge" style="background:var(--text);color:var(--bg)">Ya escaneado</span>'
          : (t.status === 'cancelled'
            ? '<span class="badge" style="background:#ef4444;color:#fff">Cancelado</span>'
            : '<span class="badge badge-courtesy">Válido · Cortesía</span>');
        return `
          <div class="qr-ticket-card">
            ${renderQrSvg(t.qrToken || t.ticketCode, 144)}
            <strong style="font-size:13px">${escHtml(t.seatLabel)}</strong>
            <div style="font-size:11px;color:var(--text-muted)">Zona ${escHtml((t.zone || '').toUpperCase())} · <span class="ticket-code" style="font-size:10px">${escHtml(t.ticketCode)}</span></div>
            ${stBadge}
          </div>
        `;
      }).join('');
    }
    courtesyQrModal.classList.add('is-open');
  }

  document.getElementById('openCourtesyModalBtn').addEventListener('click', () => {
    document.getElementById('courtesyForm').reset();
    document.getElementById('courtesyFormErr').style.display = 'none';
    courtesyModal.classList.add('is-open');
    const sel = document.getElementById('cortEventSelect');
    if (sel && sel.value) {
      setTimeout(() => loadCourtesyEventMap(Number(sel.value)), 60);
    }
  });

  document.getElementById('cortEventSelect').addEventListener('change', (e) => {
    loadCourtesyEventMap(Number(e.target.value));
  });

  document.getElementById('courtesyFilterEvent').addEventListener('change', loadCourtesies);

  document.getElementById('cortZoomIn').addEventListener('click', () => cortMapEngine && cortMapEngine.zoomBy(1.25));
  document.getElementById('cortZoomOut').addEventListener('click', () => cortMapEngine && cortMapEngine.zoomBy(0.8));
  document.getElementById('cortZoomReset').addEventListener('click', () => cortMapEngine && cortMapEngine.fitToContainer());
  document.getElementById('cortClearSeatsBtn').addEventListener('click', () => cortMapEngine && cortMapEngine.clearSelection());

  document.getElementById('cortSelectedChips').addEventListener('click', (e) => {
    const rmSeat = e.target.closest('[data-cort-rm-seat]');
    if (rmSeat && cortMapEngine) {
      cortMapEngine.toggleSeat(rmSeat.dataset.cortRmSeat);
      return;
    }
    const rmGen = e.target.closest('[data-cort-rm-gen]');
    if (rmGen && cortMapEngine) {
      cortMapEngine.adjustGeneralArea(rmGen.dataset.cortRmGen, -1);
    }
  });

  document.getElementById('courtesyForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('courtesyFormErr');
    errBox.style.display = 'none';
    const eventId = Number(document.getElementById('cortEventSelect').value);
    const submitBtn = document.getElementById('cortSubmitBtn');

    if (!eventId || cortCurrentSelection.totalCount === 0) {
      errBox.textContent = 'Selecciona al menos un asiento en el mapa antes de emitir la cortesía.';
      errBox.style.display = 'block';
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Emitiendo cortesía...';
    try {
      const { order } = await api('/api/admin/courtesies', {
        method: 'POST',
        body: {
          eventId,
          recipientName: document.getElementById('cortRecipientName').value,
          recipientEmail: document.getElementById('cortRecipientEmail').value,
          recipientPhone: document.getElementById('cortRecipientPhone').value,
          reason: document.getElementById('cortReason').value,
          notes: document.getElementById('cortNotes').value,
          seats: cortCurrentSelection.seats.map(s => ({ id: s.id })),
          general: cortCurrentSelection.general.map(g => ({ areaId: g.area.id, qty: g.qty }))
        }
      });
      courtesyModal.classList.remove('is-open');
      openCourtesyQrModal(order);
      loadDashboard();
      loadCourtesies();
    } catch (ex) {
      errBox.textContent = ex.message;
      errBox.style.display = 'block';
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Emitir Cortesía y Generar QR';
    }
  });

  document.getElementById('courtesiesTbody').addEventListener('click', async (e) => {
    const qrBtn = e.target.closest('[data-cort-qr]');
    if (qrBtn) {
      const found = courtesiesCache.find(x => x.id === Number(qrBtn.dataset.cortQr));
      if (found) openCourtesyQrModal(found);
      return;
    }
    const waBtn = e.target.closest('[data-cort-wa]');
    if (waBtn) {
      waBtn.disabled = true;
      waBtn.textContent = 'Enviando...';
      try {
        const res = await api(`/api/admin/orders/${waBtn.dataset.cortWa}/resend-whatsapp`, { method: 'POST', body: {} });
        alert(`Cortesía QR enviada por WhatsApp (${res.count} boleto(s)).`);
      } catch (err) {
        alert(err.message);
      } finally {
        waBtn.disabled = false;
        waBtn.textContent = 'WhatsApp';
      }
      return;
    }
    const cancelBtn = e.target.closest('[data-cort-cancel]');
    if (cancelBtn && confirm('¿Cancelar esta cortesía y liberar los asientos en el mapa?')) {
      await api(`/api/admin/orders/${cancelBtn.dataset.cortCancel}/cancel`, { method: 'POST' });
      loadDashboard();
      loadCourtesies();
    }
  });

  document.getElementById('cortQrPrintBtn').addEventListener('click', () => {
    if (!activeQrCourtesy) return;
    const o = activeQrCourtesy;
    const w = window.open('', '_blank', 'width=820,height=720');
    if (!w) { window.print(); return; }
    const cards = (o.tickets || []).map(t => `
      <div style="border:1px solid #d4d4d8;border-radius:12px;padding:16px;text-align:center;break-inside:avoid">
        <div style="display:flex;justify-content:center;margin-bottom:8px">${renderQrSvg(t.qrToken || t.ticketCode, 160)}</div>
        <div style="font-size:15px;font-weight:700">${escHtml(t.seatLabel)}</div>
        <div style="font-size:12px;color:#52525b;margin-top:2px">Zona ${escHtml((t.zone || '').toUpperCase())} · ${escHtml(t.ticketCode)}</div>
        <div style="margin-top:6px;display:inline-block;padding:2px 8px;border-radius:999px;background:#15803d;color:#fff;font-size:10px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase">Boleto de Cortesía</div>
      </div>
    `).join('');
    w.document.write(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Cortesía ${escHtml(o.code)}</title>
      <style>body{font-family:system-ui,sans-serif;padding:28px;color:#09090b}h1{margin:0 0 4px;font-size:22px}.meta{font-size:13px;color:#52525b;margin-bottom:18px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}</style>
      </head><body>
      <h1>Vazsquez Producciones — Cortesía ${escHtml(o.code)}</h1>
      <div class="meta"><strong>${escHtml(o.eventTitle)}</strong> · ${escHtml(formatDateES(o.eventDate))} ${escHtml(o.eventTime || '')} hrs · ${escHtml(o.venueName)}<br>
      Invitado: <strong>${escHtml(o.recipientName || o.buyerName)}</strong> · Motivo: ${escHtml(o.reason || 'Cortesía')}</div>
      <div class="grid">${cards}</div>
      <script>window.onload=function(){window.print();}</script>
      </body></html>`);
    w.document.close();
  });

  // === FINANCES MODULE ===
  let activeFinPeriod = 'all';
  let finEventsCache = [];
  const expensesModal = document.getElementById('expensesModal');

  async function loadFinances() {
    try {
      const data = await api(`/api/admin/finances/summary?period=${activeFinPeriod}`);
      finEventsCache = data.events || [];
      const t = data.totals || {};

      document.getElementById('finExportCsvBtn').href = `/api/admin/finances/export.csv?period=${activeFinPeriod}`;
      document.getElementById('finKpiRev').textContent = formatMXN(t.grossRevenue || 0);
      document.getElementById('finKpiAds').textContent = formatMXN(t.adSpend || 0);
      document.getElementById('finKpiExp').textContent = formatMXN(t.totalExpenses || 0);
      const netEl = document.getElementById('finKpiNet');
      netEl.textContent = formatMXN(t.netProfit || 0);
      netEl.style.color = (t.netProfit || 0) >= 0 ? '#16a34a' : '#ef4444';

      const tbody = document.getElementById('financesTbody');
      if (!finEventsCache.length) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:24px">No hay eventos en este periodo.</td></tr>';
        return;
      }

      tbody.innerHTML = finEventsCache.map(ev => {
        const netColor = ev.netProfit >= 0 ? '#16a34a' : '#ef4444';
        const periodBadge = ev.isPast
          ? '<span class="badge" style="background:var(--surface-2);color:var(--text-muted)">Pasado</span>'
          : '<span class="badge" style="background:var(--text);color:var(--bg)">Actual</span>';
        return `
          <tr>
            <td>
              <strong>${escHtml(ev.title)}</strong>
              <div style="font-size:11px;color:var(--text-muted)">${escHtml(formatDateES(ev.eventDate))} · ${escHtml(ev.venueName)}</div>
            </td>
            <td>${periodBadge}</td>
            <td><strong>${ev.ticketsSold}</strong></td>
            <td><strong>${formatMXN(ev.grossRevenue)}</strong></td>
            <td>${formatMXN(ev.adSpend)}</td>
            <td>${formatMXN(ev.totalExpenses)}</td>
            <td>
              <strong style="color:${netColor}">${formatMXN(ev.netProfit)}</strong>
              <div style="font-size:10.5px;color:var(--text-muted)">${ev.marginPct}% margen</div>
            </td>
            <td>
              <button type="button" class="btn btn-outline btn-sm" data-open-expenses="${ev.id}">Gastos / Costos</button>
            </td>
          </tr>
        `;
      }).join('');
    } catch (_) {}
  }

  document.getElementById('finPeriodPills').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fin-period]');
    if (!btn) return;
    activeFinPeriod = btn.dataset.finPeriod;
    document.querySelectorAll('[data-fin-period]').forEach(b => {
      b.classList.toggle('btn-primary', b === btn);
      b.classList.toggle('btn-ghost', b !== btn);
    });
    loadFinances();
  });

  async function openEventExpensesModal(eventId) {
    const ev = finEventsCache.find(x => x.id === Number(eventId));
    if (!ev) return;
    document.getElementById('expEventId').value = ev.id;
    document.getElementById('expModalTitle').textContent = `Costos: ${ev.title}`;
    document.getElementById('expModalSub').textContent = `${formatDateES(ev.eventDate)} · ${ev.venueName} (${ev.isPast ? 'Evento pasado' : 'Evento actual'})`;
    document.getElementById('expDate').value = new Date().toISOString().slice(0, 10);
    document.getElementById('expFormErr').style.display = 'none';

    const netColor = ev.netProfit >= 0 ? '#16a34a' : '#ef4444';
    document.getElementById('expSummaryStrip').innerHTML = `
      <div class="kpi-card" style="padding:12px"><div class="kpi-label">Ingresos</div><div style="font-size:20px;font-weight:700;margin-top:3px">${formatMXN(ev.grossRevenue)}</div></div>
      <div class="kpi-card" style="padding:12px"><div class="kpi-label">Gastos</div><div style="font-size:20px;font-weight:700;margin-top:3px">${formatMXN(ev.totalExpenses)}</div></div>
      <div class="kpi-card" style="padding:12px"><div class="kpi-label">Utilidad Neta</div><div style="font-size:20px;font-weight:700;margin-top:3px;color:${netColor}">${formatMXN(ev.netProfit)}</div></div>
    `;

    const { expenses } = await api(`/api/admin/finances/events/${ev.id}/expenses`);
    const tbody = document.getElementById('expListTbody');
    if (!expenses.length) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:18px">Sin gastos registrados para este evento.</td></tr>';
    } else {
      tbody.innerHTML = expenses.map(ex => `
        <tr>
          <td><span class="badge" style="background:var(--surface-2);color:var(--text)">${escHtml(ex.category)}</span></td>
          <td>
            <strong>${escHtml(ex.concept)}</strong>
            ${ex.notes ? `<div style="font-size:11px;color:var(--text-muted)">${escHtml(ex.notes)}</div>` : ''}
          </td>
          <td style="font-size:11.5px;color:var(--text-muted)">${escHtml(ex.expenseDate)}</td>
          <td><strong>${formatMXN(ex.amount)}</strong></td>
          <td><button type="button" class="btn btn-danger btn-sm" data-del-expense="${ex.id}">&times;</button></td>
        </tr>
      `).join('');
    }
    expensesModal.classList.add('is-open');
  }

  document.getElementById('financesTbody').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-expenses]');
    if (btn) openEventExpensesModal(btn.dataset.openExpenses);
  });

  document.getElementById('expForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('expFormErr');
    errBox.style.display = 'none';
    const eventId = Number(document.getElementById('expEventId').value);
    try {
      await api(`/api/admin/finances/events/${eventId}/expenses`, {
        method: 'POST',
        body: {
          category: document.getElementById('expCategory').value,
          concept: document.getElementById('expConcept').value,
          amount: Number(document.getElementById('expAmount').value),
          expenseDate: document.getElementById('expDate').value,
          notes: document.getElementById('expNotes').value
        }
      });
      document.getElementById('expConcept').value = '';
      document.getElementById('expAmount').value = '';
      document.getElementById('expNotes').value = '';
      await loadFinances();
      await openEventExpensesModal(eventId);
    } catch (ex) {
      errBox.textContent = ex.message;
      errBox.style.display = 'block';
    }
  });

  document.getElementById('expListTbody').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-del-expense]');
    if (!btn) return;
    const eventId = Number(document.getElementById('expEventId').value);
    await api(`/api/admin/finances/expenses/${btn.dataset.delExpense}`, { method: 'DELETE' });
    await loadFinances();
    await openEventExpensesModal(eventId);
  });

  // Modals close
  document.querySelectorAll('[data-close-modal]').forEach(btn => {
    btn.addEventListener('click', () => document.getElementById(btn.dataset.closeModal).classList.remove('is-open'));
  });

  // Admin login/logout
  adminLoginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    adminLoginErr.style.display = 'none';
    try {
      const { user } = await api('/api/auth/login', {
        method: 'POST',
        body: {
          email: document.getElementById('admEmail').value,
          password: document.getElementById('admPass').value
        }
      });
      if (user.role !== 'admin') {
        throw new Error('Esta cuenta no tiene permisos de administrador.');
      }
      currentUser = user;
      showApp();
    } catch (err) {
      adminLoginErr.textContent = err.message;
      adminLoginErr.style.display = 'block';
    }
  });

  adminLogoutBtn.addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' });
    currentUser = null;
    adminApp.style.display = 'none';
    adminLogoutBtn.style.display = 'none';
    loginGate.style.display = '';
  });

  function showApp() {
    loginGate.style.display = 'none';
    adminApp.style.display = '';
    adminLogoutBtn.style.display = '';
    document.getElementById('adminWelcome').textContent = `Sesión activa: ${currentUser.name} (${currentUser.email})`;
    loadDashboard();
  }

  // Boot check
  api('/api/auth/me')
    .then(({ user }) => {
      if (user && user.role === 'admin') {
        currentUser = user;
        showApp();
      } else {
        loginGate.style.display = '';
      }
    })
    .catch(() => { loginGate.style.display = ''; });
})();
