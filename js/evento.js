(function () {
  const { api, formatMXN, formatDateES, initTheme, escHtml, renderQrSvg } = window.VP;
  initTheme();

  const params = new URLSearchParams(window.location.search);
  const eventId = Number(params.get('id'));
  const returnOrderCode = params.get('order') || '';
  let currentEvent = null;
  let currentVenue = null;
  let currentUser = null;
  let lastOrder = null;
  let paymentConfig = { provider: 'ecartpay', enabled: false, mode: 'sandbox' };

  const mapContainer = document.getElementById('mapContainer');
  const eventDateBadge = document.getElementById('eventDateBadge');
  const venueTitle = document.getElementById('venueTitle');
  const venueCity = document.getElementById('venueCity');
  const legendBar = document.getElementById('legendBar');
  const selectedList = document.getElementById('selectedList');
  const countBadge = document.getElementById('countBadge');
  const totalAmountText = document.getElementById('totalAmountText');
  const clearBtn = document.getElementById('clearBtn');
  const continueBtn = document.getElementById('continueBtn');
  const tooltip = document.getElementById('seatTooltip');
  const sidebar = document.getElementById('sidebar');
  const mobileBarCount = document.getElementById('mobileBarCount');
  const mobileBarSub = document.getElementById('mobileBarSub');
  const mobileDrawerBtn = document.getElementById('mobileDrawerBtn');
  const closeDrawerBtn = document.getElementById('closeDrawerBtn');

  const checkoutModal = document.getElementById('checkoutModal');
  const checkoutStep1 = document.getElementById('checkoutStep1');
  const checkoutStep2 = document.getElementById('checkoutStep2');
  const checkoutSummary = document.getElementById('checkoutSummary');
  const checkoutErr = document.getElementById('checkoutErr');
  const checkoutForm = document.getElementById('checkoutForm');
  const postPurchaseSignup = document.getElementById('postPurchaseSignup');
  const postSignupForm = document.getElementById('postSignupForm');
  const postSignupErr = document.getElementById('postSignupErr');
  const postSignupDone = document.getElementById('postSignupDone');

  function zonePrice(zoneId) {
    return Number((currentEvent && currentEvent.prices && currentEvent.prices[zoneId]) || 0);
  }

  function calcTotal(state) {
    let total = 0;
    state.seats.forEach(s => { total += zonePrice(s.zone); });
    state.general.forEach(g => { total += zonePrice(g.area.zone) * g.qty; });
    return total;
  }

  const engine = new window.SeatMapEngine(mapContainer, {
    maxSelection: 12,
    onSelectionChange: (state, meta) => {
      if (meta && meta.limitReached) {
        alert(`Máximo ${meta.max} boletos por compra.`);
        return;
      }
      renderSelection(state);
    },
    onSeatHover: (seat, evt) => {
      if (!seat || !currentVenue || window.innerWidth < 960) {
        tooltip.classList.remove('is-visible');
        return;
      }
      const zone = currentVenue.zones[seat.zone];
      const rowText = currentVenue.id === 'fray-bartolome'
        ? `Asiento ${seat.number}`
        : `Fila ${seat.row} · Asiento ${seat.number}`;
      tooltip.innerHTML = `
        <strong style="color:${zone.color}">${escHtml(zone.name)} · ${formatMXN(zonePrice(seat.zone))}</strong>
        <div>${escHtml(rowText)}</div>
        <div style="color:#a1a1aa;font-size:10.5px">${escHtml(seat.section || '')}</div>
      `;
      tooltip.style.left = `${evt.clientX}px`;
      tooltip.style.top = `${evt.clientY - 12}px`;
      tooltip.classList.add('is-visible');
    }
  });

  function renderLegend(venue) {
    legendBar.innerHTML = '';
    Object.values(venue.zones).forEach(z => {
      const price = zonePrice(z.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'zone-pill';
      btn.dataset.zone = z.id;
      btn.innerHTML = `
        <span class="zone-dot" style="background:${z.color}"></span>
        <span>${escHtml(z.name)}</span>
        <span class="zone-sub">${formatMXN(price)}</span>
      `;
      btn.addEventListener('click', () => {
        const active = engine.setZoneFilter(z.id);
        legendBar.querySelectorAll('.zone-pill').forEach(p => {
          p.classList.toggle('is-active', p.dataset.zone === active);
        });
      });
      legendBar.appendChild(btn);
    });

    const status = document.createElement('div');
    status.className = 'status-pills';
    status.innerHTML = `
      <span class="status-item"><span class="status-swatch" style="background:#22c55e"></span>Seleccionado</span>
      <span class="status-item"><span class="status-swatch" style="background:#52525b"></span>Ocupado</span>
    `;
    legendBar.appendChild(status);
  }

  function renderSelection(state) {
    const { seats, general, totalCount } = state;
    const total = calcTotal(state);

    countBadge.textContent = `${totalCount} ${totalCount === 1 ? 'boleto' : 'boletos'}`;
    totalAmountText.textContent = formatMXN(total);
    mobileBarCount.textContent = totalCount === 0
      ? 'Sin boletos · $0'
      : `${totalCount} ${totalCount === 1 ? 'boleto' : 'boletos'} · ${formatMXN(total)}`;

    const summaryTokens = [
      ...seats.map(s => currentVenue.id === 'fray-bartolome' ? `#${s.number}` : `${s.row}-${s.number}`),
      ...general.map(g => `${g.area.label} ×${g.qty}`)
    ];
    mobileBarSub.textContent = totalCount === 0
      ? 'Toca los asientos en el mapa'
      : summaryTokens.slice(0, 4).join(', ') + (summaryTokens.length > 4 ? ` +${summaryTokens.length - 4}` : '');

    clearBtn.disabled = totalCount === 0;
    continueBtn.disabled = totalCount === 0;

    if (totalCount === 0) {
      selectedList.innerHTML = `
        <div class="empty-state">
          Toca o haz clic en los asientos disponibles del mapa para elegir tus lugares.<br><br>
          <strong>Compra rápida sin registro obligatorio.</strong>
        </div>
      `;
      return;
    }

    selectedList.innerHTML = '';

    general.forEach(({ area, qty }) => {
      const zone = currentVenue.zones[area.zone];
      const sub = zonePrice(area.zone) * qty;
      const chip = document.createElement('div');
      chip.className = 'seat-chip';
      chip.innerHTML = `
        <div class="seat-chip-info">
          <span class="zone-dot" data-zone="${area.zone}" style="background:${zone.color}"></span>
          <div>
            <div class="seat-chip-title">${escHtml(area.label)} (×${qty}) · ${formatMXN(sub)}</div>
            <div class="seat-chip-sub">${escHtml(zone.name)} · Sin numeración</div>
          </div>
        </div>
        <div class="qty-stepper">
          <button class="qty-btn" data-d="-1" type="button">−</button>
          <button class="qty-btn" data-d="1" type="button">+</button>
        </div>
      `;
      chip.querySelectorAll('.qty-btn').forEach(b => {
        b.addEventListener('click', () => engine.adjustGeneralArea(area.id, Number(b.dataset.d)));
      });
      selectedList.appendChild(chip);
    });

    seats.forEach(seat => {
      const zone = currentVenue.zones[seat.zone];
      const price = zonePrice(seat.zone);
      const title = currentVenue.id === 'fray-bartolome'
        ? `Asiento #${seat.number}`
        : `Fila ${seat.row} · Asiento ${seat.number}`;
      const chip = document.createElement('div');
      chip.className = 'seat-chip';
      chip.innerHTML = `
        <div class="seat-chip-info">
          <span class="zone-dot" data-zone="${seat.zone}" style="background:${zone.color}"></span>
          <div>
            <div class="seat-chip-title">${escHtml(title)} · ${formatMXN(price)}</div>
            <div class="seat-chip-sub">${escHtml(zone.name)} · ${escHtml(seat.section || '')}</div>
          </div>
        </div>
        <button class="remove-btn" type="button" title="Quitar asiento" aria-label="Quitar">&times;</button>
      `;
      chip.querySelector('.remove-btn').addEventListener('click', () => engine.toggleSeat(seat.id));
      selectedList.appendChild(chip);
    });
  }

  function openCheckout() {
    const st = engine.getSelectionState();
    if (!st.totalCount) return;
    const total = calcTotal(st);

    const lines = [
      ...st.seats.map(s => `<div>• ${escHtml(currentVenue.zones[s.zone].name)}: Fila ${escHtml(s.row)} Asiento ${escHtml(s.number)} — <strong>${formatMXN(zonePrice(s.zone))}</strong></div>`),
      ...st.general.map(g => `<div>• ${escHtml(currentVenue.zones[g.area.zone].name)}: ${escHtml(g.area.label)} (×${g.qty}) — <strong>${formatMXN(zonePrice(g.area.zone) * g.qty)}</strong></div>`)
    ].join('');

    checkoutSummary.innerHTML = `
      <div style="font-weight:700;margin-bottom:6px">${escHtml(currentEvent.title)}</div>
      <div style="color:var(--text-muted);margin-bottom:8px">${escHtml(formatDateES(currentEvent.eventDate))} · ${escHtml(currentEvent.eventTime)} hrs · ${escHtml(currentEvent.venueName)}</div>
      ${lines}
      <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border);font-size:15px;font-weight:700;display:flex;justify-content:space-between">
        <span>Total (${st.totalCount} boletos)</span>
        <span>${formatMXN(total)}</span>
      </div>
    `;

    if (currentUser) {
      document.getElementById('buyerName').value = currentUser.name || '';
      document.getElementById('buyerEmail').value = currentUser.email || '';
      document.getElementById('buyerPhone').value = currentUser.phone || '';
    }

    checkoutErr.style.display = 'none';
    const confirmBtn = document.getElementById('confirmOrderBtn');
    const demoNote = document.getElementById('checkoutDemoBadge');
    if (demoNote) demoNote.style.display = paymentConfig.enabled ? 'none' : 'block';
    confirmBtn.textContent = paymentConfig.enabled
      ? `Pagar con eCartPay (${formatMXN(total)})`
      : `Confirmar compra DEMO (${formatMXN(total)})`;
    checkoutStep1.style.display = '';
    checkoutStep2.style.display = 'none';
    checkoutModal.classList.add('is-open');
  }

  function showConfirmedTicket(order) {
    lastOrder = order;
    const seatLines = [
      ...order.seats.map(s => `Fila ${s.row} · Asiento ${s.number}`),
      ...order.general.map(g => `${g.label} (×${g.qty})`)
    ].join(' | ');

    const statusBadge = order.paymentStatus === 'pending'
      ? '<span style="font-size:11px;padding:3px 8px;border-radius:6px;background:rgba(245,158,11,0.18);color:#d97706;font-weight:700;margin-left:8px">Pago en verificación</span>'
      : '<span style="font-size:11px;padding:3px 8px;border-radius:6px;background:rgba(34,197,94,0.18);color:#16a34a;font-weight:700;margin-left:8px">Pagado</span>';

    const isPaid = order.paymentStatus === 'paid';
    const qrCardsHtml = isPaid ? (order.tickets || []).map(t => `
      <div style="display:flex;align-items:center;gap:12px;padding:10px;border-radius:10px;background:var(--bg);border:1px solid var(--border);margin-top:8px">
        <div style="flex-shrink:0">${renderQrSvg(t.qrToken, 92)}</div>
        <div style="min-width:0;font-size:11.5px">
          <div style="font-weight:700;font-size:13px">${escHtml(t.seatLabel)}</div>
          <div style="color:var(--text-muted)">Zona ${escHtml(String(t.zone || '').toUpperCase())}</div>
          <div style="font-family:monospace;font-size:11px;margin-top:4px;word-break:break-all">${escHtml(t.ticketCode)}</div>
        </div>
      </div>
    `).join('') : '';

    document.getElementById('digitalTicketBox').innerHTML = `
      <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px">
        <div class="ticket-code-pill" style="margin:0">${escHtml(order.code)}</div>
        ${statusBadge}
      </div>
      <div style="font-family:var(--font-serif);font-size:22px;font-weight:600;margin-bottom:4px">${escHtml(order.eventTitle)}</div>
      <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px">${escHtml(formatDateES(order.eventDate))} · ${escHtml(order.eventTime)} hrs — ${escHtml(order.venueName)}</div>
      <div style="font-size:12px;margin-bottom:6px"><strong>A nombre de:</strong> ${escHtml(order.buyerName)} (${escHtml(order.buyerEmail)})</div>
      <div style="font-size:12px;margin-bottom:8px"><strong>Lugares (${order.ticketCount}):</strong> ${escHtml(seatLines)}</div>
      <div style="font-size:15px;font-weight:700;margin-bottom:8px">Total: ${formatMXN(order.totalAmount)}</div>
      ${qrCardsHtml ? `<div style="margin-top:8px"><div style="font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.1em;color:var(--text-muted)">Boletos con Código QR (presenta en puerta)</div>${qrCardsHtml}</div>` : (order.paymentStatus === 'pending' ? `<div style="margin-top:8px;padding:10px 12px;border-radius:10px;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.35);font-size:12px;color:#f59e0b">Tus asientos están apartados por 15 minutos. Completa el pago en eCartPay para liberar tus boletos QR.</div>` : '')}
      ${order.paymentStatus === 'pending' && order.payLink ? `<div style="margin-top:10px"><a href="${escHtml(order.payLink)}" class="btn btn-primary" style="display:block;text-align:center;text-decoration:none">Completar pago en eCartPay</a></div>` : ''}
    `;

    if (!currentUser) {
      document.getElementById('signupEmailPreview').textContent = order.buyerEmail;
      postPurchaseSignup.style.display = '';
      postSignupForm.style.display = '';
      postSignupDone.style.display = 'none';
      postSignupErr.style.display = 'none';
    } else {
      postPurchaseSignup.style.display = 'none';
    }

    checkoutStep1.style.display = 'none';
    checkoutStep2.style.display = '';
    checkoutModal.classList.add('is-open');
  }

  checkoutForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    checkoutErr.style.display = 'none';
    const btn = document.getElementById('confirmOrderBtn');
    btn.disabled = true;
    btn.textContent = paymentConfig.enabled ? 'Conectando con eCartPay...' : 'Procesando...';

    const st = engine.getSelectionState();
    try {
      const { order, payment } = await api('/api/orders', {
        method: 'POST',
        body: {
          eventId: currentEvent.id,
          buyerName: document.getElementById('buyerName').value,
          buyerEmail: document.getElementById('buyerEmail').value,
          buyerPhone: document.getElementById('buyerPhone').value,
          seats: st.seats.map(s => ({ id: s.id, row: s.row, number: s.number, zone: s.zone, section: s.section })),
          general: st.general.map(g => ({ areaId: g.area.id, label: g.area.label, zone: g.area.zone, qty: g.qty }))
        }
      });

      if (payment && payment.provider === 'ecartpay' && payment.payLink) {
        window.location.href = payment.payLink;
        return;
      }

      showConfirmedTicket(order);
      loadEvent();
    } catch (err) {
      checkoutErr.textContent = err.message;
      checkoutErr.style.display = 'block';
    } finally {
      btn.disabled = false;
      btn.textContent = paymentConfig.enabled ? 'Pagar con eCartPay' : 'Confirmar y emitir boletos';
    }
  });

  postSignupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    postSignupErr.style.display = 'none';
    if (!lastOrder) return;
    try {
      const { user } = await api('/api/auth/register', {
        method: 'POST',
        body: {
          name: lastOrder.buyerName,
          email: lastOrder.buyerEmail,
          phone: document.getElementById('buyerPhone').value || '',
          password: document.getElementById('postSignupPass').value
        }
      });
      currentUser = user;
      postSignupForm.style.display = 'none';
      postSignupDone.style.display = 'block';
      postSignupDone.innerHTML = `¡Listo, <strong>${escHtml(user.name)}</strong>! Tu cuenta fue creada y todas las compras de <strong>${escHtml(user.email)}</strong> ya aparecen en "Mis Boletos".`;
    } catch (err) {
      postSignupErr.textContent = err.message;
      postSignupErr.style.display = 'block';
    }
  });

  document.getElementById('closeCheckoutBtn').addEventListener('click', () => checkoutModal.classList.remove('is-open'));
  document.getElementById('closeSuccessBtn').addEventListener('click', () => checkoutModal.classList.remove('is-open'));
  document.getElementById('zoomInBtn').addEventListener('click', () => engine.zoomBy(1.3));
  document.getElementById('zoomOutBtn').addEventListener('click', () => engine.zoomBy(0.77));
  document.getElementById('resetBtn').addEventListener('click', () => engine.fitToContainer());
  clearBtn.addEventListener('click', () => engine.clearSelection());
  continueBtn.addEventListener('click', openCheckout);
  mobileDrawerBtn.addEventListener('click', () => sidebar.classList.toggle('is-open'));
  closeDrawerBtn.addEventListener('click', () => sidebar.classList.remove('is-open'));

  async function loadEvent() {
    if (!eventId) {
      venueTitle.textContent = 'Evento no especificado';
      return;
    }
    try {
      const data = await api(`/api/events/${eventId}`);
      currentEvent = data.event;
      currentVenue = window.VENUES[currentEvent.venueKey];
      if (!currentVenue) {
        venueTitle.textContent = 'Mapa de recinto no encontrado';
        return;
      }
      eventDateBadge.textContent = `${formatDateES(currentEvent.eventDate)} · ${currentEvent.eventTime} hrs`;
      venueTitle.textContent = currentEvent.title;
      venueCity.textContent = `${currentEvent.venueName} — ${currentEvent.city}`;
      renderLegend(currentVenue);
      engine.loadVenue(currentVenue, data.occupiedSeats || []);
    } catch (err) {
      venueTitle.textContent = 'Error al cargar evento';
      venueCity.textContent = err.message;
    }
  }

  Promise.all([
    api('/api/auth/me').then(d => { currentUser = d.user; }).catch(() => {}),
    api('/api/payments/config').then(d => { paymentConfig = d; }).catch(() => {})
  ]).finally(() => {
    loadEvent();
    if (returnOrderCode) {
      api(`/api/orders/by-code/${encodeURIComponent(returnOrderCode)}`)
        .then(d => { if (d.order) showConfirmedTicket(d.order); })
        .catch(() => {});
    }
  });
})();
