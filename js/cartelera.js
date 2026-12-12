(function () {
  const { api, formatMXN, formatDateES, initTheme, escHtml, renderQrSvg } = window.VP;
  initTheme();

  let allEvents = [];
  let currentUser = null;
  let activeCategory = '';

  const grid = document.getElementById('eventsGrid');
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

  function renderEvents() {
    const q = searchInput.value.trim().toLowerCase();
    const city = cityFilter.value;

    const list = allEvents.filter(ev => {
      if (activeCategory && ev.category !== activeCategory) return false;
      if (city && ev.city !== city) return false;
      if (q) {
        const hay = `${ev.title} ${ev.subtitle} ${ev.venueName} ${ev.city} ${ev.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!list.length) {
      grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:48px;color:var(--text-muted)">No hay eventos que coincidan con tu búsqueda.</div>';
      return;
    }

    grid.innerHTML = list.map(ev => {
      const priceVals = Object.values(ev.prices || {}).map(Number).filter(n => n > 0);
      const minPrice = priceVals.length ? Math.min(...priceVals) : 0;
      const isSoldOut = ev.status === 'sold_out';

      const hasPhoto = Boolean(ev.posterUrl);
      const posterStyleAttr = hasPhoto
        ? `style="background-image:url('${escHtml(ev.posterUrl)}')"`
        : '';

      return `
        <article class="event-card">
          <div class="event-poster style-${escHtml(ev.posterStyle || 'noir')}${hasPhoto ? ' has-photo' : ''}" ${posterStyleAttr}>
            <div class="poster-top">
              <span class="badge">${escHtml(ev.category)}</span>
              ${isSoldOut
                ? '<span class="badge badge-soldout">Agotado</span>'
                : (ev.promoLabel ? `<span class="badge badge-promo">${escHtml(ev.promoLabel)}</span>` : '')}
            </div>
            <div>
              <h2 class="poster-title">${escHtml(ev.title)}</h2>
              ${ev.subtitle ? `<div class="poster-sub">${escHtml(ev.subtitle)}</div>` : ''}
            </div>
          </div>
          <div class="event-body">
            <div class="event-meta">
              <div><strong>${escHtml(formatDateES(ev.eventDate))}</strong> · ${escHtml(ev.eventTime)} hrs</div>
              <div>${escHtml(ev.venueName)}</div>
              <div>${escHtml(ev.city)}</div>
            </div>
            ${ev.description ? `
              <div class="event-desc-wrap" role="button" tabindex="0" aria-expanded="false" title="Toca para leer la descripción completa">
                <p class="event-desc">${escHtml(ev.description)}</p>
                <span class="event-desc-toggle">Leer más ▾</span>
              </div>
            ` : ''}
            <div class="event-footer">
              <div class="price-from">
                <span>Desde</span>
                <strong>${formatMXN(minPrice)}</strong>
              </div>
              ${isSoldOut
                ? '<button class="btn btn-ghost" disabled>Agotado</button>'
                : `<a href="evento.html?id=${ev.id}" class="btn btn-primary">Comprar Boletos</a>`}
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

  // Expand/collapse event description on click/tap (keeps "Comprar Boletos" button right below)
  function toggleCardDesc(wrap) {
    const expanded = wrap.classList.toggle('is-expanded');
    wrap.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    const lbl = wrap.querySelector('.event-desc-toggle');
    if (lbl) lbl.textContent = expanded ? 'Ver menos ▴' : 'Leer más ▾';
  }

  grid.addEventListener('click', (e) => {
    if (e.target.closest('a, button')) return;
    const wrap = e.target.closest('.event-desc-wrap') || e.target.closest('.event-card')?.querySelector('.event-desc-wrap');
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
    const btn = e.target.closest('.cat-pill');
    if (!btn) return;
    activeCategory = btn.dataset.cat;
    catPills.querySelectorAll('.cat-pill').forEach(p => p.classList.toggle('is-active', p === btn));
    renderEvents();
  });

  // Initial load
  Promise.all([
    api('/api/auth/me').then(d => { currentUser = d.user; updateNav(); }).catch(() => {}),
    api('/api/payments/config').then(d => {
      const banner = document.getElementById('demoBanner');
      if (banner && d && !d.enabled) banner.style.display = 'block';
    }).catch(() => {}),
    api('/api/events').then(d => { allEvents = d.events || []; populateCities(); renderEvents(); })
  ]);
})();
