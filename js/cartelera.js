(function () {
  const { api, formatMXN, formatDateES, initTheme, escHtml, renderQrSvg } = window.VP;
  initTheme();

  // 1. Red Velvet Curtain Intro (Telón) — plays once per session (~2s), clickable/skippable
  (function initTelon() {
    const telon = document.getElementById('telon');
    if (!telon) return;
    const yaVisto = (() => { try { return sessionStorage.getItem('vp_telon_v2'); } catch { return '1'; } })();
    const reducir = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let terminado = false;
    const abrir = () => {
      if (terminado) return;
      terminado = true;
      telon.classList.add('abierto');
      setTimeout(() => telon.classList.add('salida'), 900);
      setTimeout(() => {
        telon.classList.add('oculto');
        document.body.classList.remove('bloqueado');
      }, 1750);
      try { sessionStorage.setItem('vp_telon_v2', '1'); } catch {}
    };
    if (yaVisto || reducir) {
      telon.classList.add('oculto');
      document.body.classList.remove('bloqueado');
      return;
    }
    document.body.classList.add('bloqueado');
    const skipBtn = document.getElementById('saltarTelon');
    if (skipBtn) skipBtn.onclick = abrir;
    telon.addEventListener('click', (e) => { if (e.target.id !== 'saltarTelon') abrir(); });
    requestAnimationFrame(() => telon.classList.add('encendido'));
    setTimeout(abrir, 850);
  })();

  let allEvents = [];
  let currentUser = null;
  let activeCategory = '';

  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const PIN_SVG = '<svg class="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>';

  const grid = document.getElementById('eventsGrid');
  const marqTrack = document.getElementById('marquesinaTrack');
  const showtimesList = document.getElementById('showtimesList');
  const searchInput = document.getElementById('searchInput');
  const cityFilter = document.getElementById('cityFilter');
  const catPills = document.getElementById('catPills');

  const navAuthBtn = document.getElementById('navAuthBtn');
  const navLogoutBtn = document.getElementById('navLogoutBtn');
  const navTicketsBtn = document.getElementById('navTicketsBtn');
  const navAdminBtn = document.getElementById('navAdminBtn');
  const navCheckerBtn = document.getElementById('navCheckerBtn');

  const authModal = document.getElementById('authModal');
  const ticketsModal = document.getElementById('ticketsModal');
  const authErr = document.getElementById('authErr');
  const loginForm = document.getElementById('loginForm');
  const registerForm = document.getElementById('registerForm');

  function parseDateParts(isoDate) {
    const [y, m, d] = String(isoDate || '').split('-').map(Number);
    const dt = new Date(y || 2026, (m || 1) - 1, d || 1);
    return {
      dayNum: dt.getDate(),
      monthShort: MESES[dt.getMonth()] || '',
      weekdayShort: DIAS[dt.getDay()] || ''
    };
  }

  function updateNav() {
    if (currentUser) {
      navAuthBtn.style.display = 'none';
      navLogoutBtn.style.display = '';
      navTicketsBtn.style.display = '';
      navTicketsBtn.textContent = `Mis Boletos (${currentUser.name.split(' ')[0]})`;
      navAdminBtn.style.display = currentUser.role === 'admin' ? '' : 'none';
      navCheckerBtn.style.display = ['admin', 'checker'].includes(currentUser.role) ? '' : 'none';
    } else {
      navAuthBtn.style.display = '';
      navLogoutBtn.style.display = 'none';
      navTicketsBtn.style.display = 'none';
      navAdminBtn.style.display = 'none';
      navCheckerBtn.style.display = 'none';
    }
  }

  function populateCities() {
    const cities = Array.from(new Set(allEvents.map(e => e.city).filter(Boolean))).sort();
    cityFilter.innerHTML = '<option value="">Todas las ciudades</option>';
    cities.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = c;
      cityFilter.appendChild(opt);
    });
  }

  function getFilteredEvents() {
    const q = searchInput.value.trim().toLowerCase();
    const city = cityFilter.value;
    return allEvents.filter(ev => {
      if (activeCategory && ev.category !== activeCategory) return false;
      if (city && ev.city !== city) return false;
      if (q) {
        const hay = `${ev.title} ${ev.subtitle} ${ev.venueName} ${ev.city} ${ev.category} ${ev.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderMarquee() {
    if (!marqTrack) return;
    const active = allEvents.filter(ev => ev.status !== 'draft');
    if (!active.length) {
      marqTrack.innerHTML = '';
      return;
    }
    const renderStub = (ev, copy) => {
      const { dayNum, monthShort, weekdayShort } = parseDateParts(ev.eventDate);
      const cityShort = String(ev.city || '').split(',')[0];
      const tag = ev.status === 'sold_out' ? 'Agotado' : 'Boletos';
      const href = ev.status === 'sold_out' ? '#cartelera' : `evento.html?id=${ev.id}`;
      return `
        <a class="boleto-mini" href="${href}"${copy ? ' tabindex="-1" aria-hidden="true"' : ''}>
          <span class="bm-fecha">
            <small>${escHtml(weekdayShort)}</small>
            <b>${dayNum}</b>
            <small>${escHtml(monthShort)}</small>
          </span>
          <span class="bm-info">
            <b>${escHtml(ev.title)}</b>
            <span><em>${escHtml(cityShort)}</em> · ${escHtml(ev.venueName)}</span>
            <span>${escHtml(ev.eventTime)} hrs</span>
          </span>
          <span class="bm-talon">${tag}</span>
        </a>
      `;
    };
    const repeated = active.length < 4 ? [...active, ...active] : active;
    marqTrack.innerHTML =
      repeated.map(ev => renderStub(ev, false)).join('') +
      repeated.map(ev => renderStub(ev, true)).join('');
  }

  function renderShowtimes(list) {
    if (!showtimesList) return;
    const upcoming = list
      .filter(ev => ev.status !== 'draft')
      .slice()
      .sort((a, b) => String(a.city).localeCompare(String(b.city)) || String(a.eventDate).localeCompare(String(b.eventDate)));

    if (!upcoming.length) {
      showtimesList.innerHTML = '<div style="padding:28px;border:1px dashed var(--linea);border-radius:var(--radius);text-align:center;color:var(--hueso-3)">No hay funciones disponibles con el filtro actual.</div>';
      return;
    }

    let currentVenueGroup = '';
    showtimesList.innerHTML = upcoming.map(ev => {
      const { dayNum, monthShort, weekdayShort } = parseDateParts(ev.eventDate);
      const groupKey = `${ev.city}::${ev.venueName}`;
      const sedeHtml = groupKey === currentVenueGroup ? '' : (
        currentVenueGroup = groupKey,
        `<div class="sede">
          <span class="sede-ciudad">${PIN_SVG}${escHtml(String(ev.city || '').split(',')[0])}</span>
          <span class="sede-lugar"><b>${escHtml(ev.venueName)}</b><br>${escHtml(ev.city)}</span>
        </div>`
      );

      const isSoldOut = ev.status === 'sold_out';
      const disp = isSoldOut
        ? { cls: 'baja', text: 'Agotado' }
        : (ev.soldTickets > 350
          ? { cls: 'baja', text: 'Últimas butacas' }
          : (ev.soldTickets > 160
            ? { cls: 'media', text: 'Se está llenando' }
            : { cls: 'alta', text: 'Buena disponibilidad' }));

      const thumb = ev.posterUrl
        ? `<img src="${escHtml(ev.posterUrl)}" alt="" loading="lazy">`
        : `<img src="assets/og-logo.jpg" alt="" loading="lazy">`;

      return sedeHtml + `
        <div class="horario">
          <div class="h-fecha">
            <small>${escHtml(monthShort)}</small>
            <b>${dayNum}</b>
          </div>
          ${thumb}
          <div class="h-info">
            <b>${escHtml(ev.title)}</b>
            <span>${escHtml(weekdayShort)} ${dayNum} ${escHtml(monthShort)}, ${escHtml(ev.eventTime)} hrs · ${escHtml(ev.venueName)}</span>
          </div>
          <span class="disp ${disp.cls}">${disp.text}</span>
          ${isSoldOut
            ? '<button type="button" class="btn btn-ghost btn-sm" disabled>Agotado</button>'
            : `<a href="evento.html?id=${ev.id}" class="btn btn-primary btn-sm">Elegir butacas</a>`}
        </div>
      `;
    }).join('');
  }

  function renderEvents() {
    const list = getFilteredEvents();
    renderShowtimes(list);

    if (!list.length) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:48px;color:var(--hueso-3)">No hay funciones que coincidan con tu búsqueda.</div>';
      return;
    }

    grid.innerHTML = list.map(ev => {
      const priceVals = Object.values(ev.prices || {}).map(Number).filter(n => n > 0);
      const minPrice = priceVals.length ? Math.min(...priceVals) : 0;
      const isSoldOut = ev.status === 'sold_out';
      const { dayNum, monthShort, weekdayShort } = parseDateParts(ev.eventDate);
      const cityShort = String(ev.city || '').split(',')[0];

      const selloHtml = isSoldOut
        ? '<span class="sello gris">Agotado</span>'
        : (ev.promoLabel
          ? `<span class="sello oro">${escHtml(ev.promoLabel)}</span>`
          : (ev.featured ? '<span class="sello">Destacado</span>' : `<span class="sello">${escHtml(ev.category)}</span>`));

      const mediaHtml = ev.posterUrl
        ? `<img src="${escHtml(ev.posterUrl)}" alt="Cartel de ${escHtml(ev.title)}" loading="lazy">`
        : `<div class="vitrina-fallback">
             <span class="eyebrow" style="margin-bottom:6px">${escHtml(ev.category)}</span>
             <strong style="font-family:var(--font-serif);font-size:1.8rem;line-height:1.05">${escHtml(ev.title)}</strong>
           </div>`;

      return `
        <article class="obra">
          <div class="vitrina">
            ${selloHtml}
            <div class="vitrina-img">
              ${mediaHtml}
              <div class="vitrina-hover">
                ${isSoldOut
                  ? '<span class="btn btn-ghost">Agotado</span>'
                  : `<a href="evento.html?id=${ev.id}" class="btn btn-primary">Elegir butacas</a>`}
              </div>
            </div>
          </div>

          <div class="obra-info">
            <h3>${escHtml(ev.title)}</h3>
            <p class="sub">${escHtml(ev.subtitle || ev.category)}</p>
            <p class="obra-proxima">
              <span class="obra-ciudad">${escHtml(cityShort)}</span>
              ${escHtml(weekdayShort)} ${dayNum} ${escHtml(monthShort)} · ${escHtml(ev.eventTime)} hrs
            </p>
            <div class="obra-venue">${escHtml(ev.venueName)}</div>

            ${ev.description ? `
              <div class="event-desc-wrap" role="button" tabindex="0" aria-expanded="false" title="Toca para leer la descripción completa">
                <p class="event-desc">${escHtml(ev.description)}</p>
                <span class="event-desc-toggle">Leer más ▾</span>
              </div>
            ` : ''}

            <div class="obra-cta">
              ${isSoldOut
                ? '<button type="button" class="btn btn-ghost" disabled>Agotado</button>'
                : `<a href="evento.html?id=${ev.id}" class="btn btn-primary">Boletos desde ${formatMXN(minPrice)}</a>`}
            </div>
          </div>
        </article>
      `;
    }).join('');
  }

  async function loadMyTickets() {
    const box = document.getElementById('ticketsList');
    box.innerHTML = '<p style="color:var(--text-muted);padding:20px 0">Cargando tus boletos...</p>';
    ticketsModal.classList.add('is-open');
    try {
      const { orders } = await api('/api/orders/mine');
      if (!orders.length) {
        box.innerHTML = '<p style="color:var(--text-muted);padding:24px 0;text-align:center">Aún no tienes boletos comprados con este correo.</p>';
        return;
      }
      box.innerHTML = orders.map(o => {
        const seatStr = [
          ...o.seats.map(s => `Fila ${s.row} · Asiento ${s.number}`),
          ...o.general.map(g => `${g.label} (×${g.qty})`)
        ].join(' | ');
        const qrHtml = (o.tickets || []).map(t => `
          <div style="display:flex;align-items:center;gap:12px;padding:10px;border-radius:10px;background:var(--bg);border:1px solid var(--border);margin-top:8px">
            <div style="flex-shrink:0">${renderQrSvg(t.qrToken, 88)}</div>
            <div style="font-size:11.5px">
              <div style="font-weight:700;font-size:13px">${escHtml(t.seatLabel)}</div>
              <div style="color:var(--text-muted)">Zona ${escHtml(String(t.zone || '').toUpperCase())} · ${t.status === 'checked_in' ? 'Usado' : (t.status === 'cancelled' ? 'Cancelado' : 'Válido')}</div>
              <div style="font-family:monospace;font-size:11px;margin-top:3px">${escHtml(t.ticketCode)}</div>
            </div>
          </div>
        `).join('');
        return `
          <div class="ticket-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
              <span class="ticket-code">${escHtml(o.code)}</span>
              <span class="badge" style="background:var(--surface-2);color:var(--text)">${o.status === 'confirmed' ? 'Confirmado' : 'Cancelado'}</span>
            </div>
            <h3 style="font-family:var(--font-serif);font-size:22px;margin-bottom:4px">${escHtml(o.eventTitle)}</h3>
            <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px">
              ${escHtml(formatDateES(o.eventDate))} · ${escHtml(o.eventTime)} hrs — ${escHtml(o.venueName)} (${escHtml(o.city)})
            </div>
            <div style="font-size:12px;margin-bottom:8px"><strong>Lugares (${o.ticketCount}):</strong> ${escHtml(seatStr)}</div>
            <div style="font-size:14px;font-weight:700;margin-bottom:6px">Total: ${formatMXN(o.totalAmount)}</div>
            ${qrHtml}
          </div>
        `;
      }).join('');
    } catch (err) {
      box.innerHTML = `<div class="alert-err" style="display:block">${escHtml(err.message)}</div>`;
    }
  }

  // Modal controls
  document.querySelectorAll('[data-close-modal]').forEach(btn => {
    btn.addEventListener('click', () => document.getElementById(btn.dataset.closeModal).classList.remove('is-open'));
  });
  [authModal, ticketsModal].forEach(m => {
    m.addEventListener('click', (e) => { if (e.target === m) m.classList.remove('is-open'); });
  });

  document.querySelectorAll('[data-auth-tab]').forEach(tab => {
    tab.addEventListener('click', () => {
      const mode = tab.dataset.authTab;
      document.querySelectorAll('[data-auth-tab]').forEach(t => t.classList.toggle('is-active', t === tab));
      loginForm.style.display = mode === 'login' ? '' : 'none';
      registerForm.style.display = mode === 'register' ? '' : 'none';
      authErr.style.display = 'none';
    });
  });

  navAuthBtn.addEventListener('click', () => {
    authErr.style.display = 'none';
    authModal.classList.add('is-open');
  });

  navTicketsBtn.addEventListener('click', loadMyTickets);

  navLogoutBtn.addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' });
    currentUser = null;
    updateNav();
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    authErr.style.display = 'none';
    try {
      const { user } = await api('/api/auth/login', {
        method: 'POST',
        body: {
          email: document.getElementById('loginEmail').value,
          password: document.getElementById('loginPass').value
        }
      });
      currentUser = user;
      updateNav();
      authModal.classList.remove('is-open');
    } catch (err) {
      authErr.textContent = err.message;
      authErr.style.display = 'block';
    }
  });

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    authErr.style.display = 'none';
    try {
      const { user } = await api('/api/auth/register', {
        method: 'POST',
        body: {
          name: document.getElementById('regName').value,
          email: document.getElementById('regEmail').value,
          phone: document.getElementById('regPhone').value,
          password: document.getElementById('regPass').value
        }
      });
      currentUser = user;
      updateNav();
      authModal.classList.remove('is-open');
    } catch (err) {
      authErr.textContent = err.message;
      authErr.style.display = 'block';
    }
  });

  // Expand/collapse event description on click/tap (keeps "Boletos desde..." button right below)
  function toggleCardDesc(wrap) {
    const expanded = wrap.classList.toggle('is-expanded');
    wrap.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    const lbl = wrap.querySelector('.event-desc-toggle');
    if (lbl) lbl.textContent = expanded ? 'Ver menos ▴' : 'Leer más ▾';
  }

  grid.addEventListener('click', (e) => {
    if (e.target.closest('a, button')) return;
    const wrap = e.target.closest('.event-desc-wrap') || e.target.closest('.obra')?.querySelector('.event-desc-wrap');
    if (wrap) toggleCardDesc(wrap);
  });

  grid.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      const wrap = e.target.closest('.event-desc-wrap');
      if (wrap) {
        e.preventDefault();
        toggleCardDesc(wrap);
      }
    }
  });

  // Filters
  searchInput.addEventListener('input', renderEvents);
  cityFilter.addEventListener('change', renderEvents);
  catPills.addEventListener('click', (e) => {
    const btn = e.target.closest('.filtro');
    if (!btn) return;
    activeCategory = btn.dataset.cat;
    catPills.querySelectorAll('.filtro').forEach(p => p.classList.toggle('activo', p === btn));
    renderEvents();
  });

  // Initial load
  Promise.all([
    api('/api/auth/me').then(d => { currentUser = d.user; updateNav(); }).catch(() => {}),
    api('/api/payments/config').then(d => {
      const banner = document.getElementById('demoBanner');
      if (banner && d && !d.enabled) banner.style.display = 'block';
    }).catch(() => {}),
    api('/api/events').then(d => {
      allEvents = d.events || [];
      populateCities();
      renderMarquee();
      renderEvents();
    })
  ]);
})();
