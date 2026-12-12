(function () {
  const { VENUE_CATALOG, api, formatMXN, formatDateES, initTheme, escHtml } = window.VP;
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
    renderEventsTable(adminEvents);
    renderOrdersTable(ordData.orders || []);
    renderUsersTable(usrData.users || []);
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
          <td><span class="ticket-code" style="font-size:11px">${escHtml(o.code)}</span></td>
          <td>
            <strong>${escHtml(o.eventTitle)}</strong>
            <div style="font-size:11px;color:var(--text-muted)">${escHtml(o.venueName)}</div>
          </td>
          <td>
            <div>${escHtml(o.buyerName)}</div>
            <div style="font-size:11px;color:var(--text-muted)">${escHtml(o.buyerEmail)}</div>
          </td>
          <td style="font-size:11.5px">${escHtml(seatsStr)} (${o.ticketCount})</td>
          <td><strong>${formatMXN(o.totalAmount)}</strong></td>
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
      document.getElementById('tabFinances').style.display = target === 'finances' ? '' : 'none';
      document.getElementById('tabOrders').style.display = target === 'orders' ? '' : 'none';
      document.getElementById('tabUsers').style.display = target === 'users' ? '' : 'none';
      document.getElementById('tabWhatsapp').style.display = target === 'whatsapp' ? '' : 'none';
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
