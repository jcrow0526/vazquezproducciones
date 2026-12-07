(function () {
  const venueOrder = [
    'tejolote',
    'calderon',
    'frayBartolome',
    'aguascalientes',
    'morelosImss',
    'clavijero',
    'carmelita',
    'sanNicolas',
    'chaplin',
    'slp',
    'mexicali',
    'tijuana',
    'tepic',
    'stellaInda',
    'saltillo',
    'tlaxcala',
    'orizaba',
    'melpomene',
    'lizalde'
  ];

  let currentVenue = null;

  const mapContainer = document.getElementById('mapContainer');
  const venueSelect = document.getElementById('venueSelect');
  const venueTitle = document.getElementById('venueTitle');
  const venueCity = document.getElementById('venueCity');
  const legendBar = document.getElementById('legendBar');
  const selectedList = document.getElementById('selectedList');
  const countBadge = document.getElementById('countBadge');
  const totalSeatsStat = document.getElementById('totalSeatsStat');
  const clearBtn = document.getElementById('clearBtn');
  const continueBtn = document.getElementById('continueBtn');
  const tooltip = document.getElementById('seatTooltip');
  const sidebar = document.getElementById('sidebar');
  const mobileBarCount = document.getElementById('mobileBarCount');
  const mobileBarSub = document.getElementById('mobileBarSub');
  const mobileDrawerBtn = document.getElementById('mobileDrawerBtn');
  const closeDrawerBtn = document.getElementById('closeDrawerBtn');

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
        <strong style="color:${zone.color}">${zone.name}</strong>
        <div>${rowText}</div>
        <div style="color:#a1a1aa;font-size:10.5px">${seat.section || ''}</div>
      `;
      tooltip.style.left = `${evt.clientX}px`;
      tooltip.style.top = `${evt.clientY - 12}px`;
      tooltip.classList.add('is-visible');
    }
  });

  function populateSelector() {
    venueSelect.innerHTML = '';
    venueOrder.forEach((key, i) => {
      const v = window.VENUES[key];
      if (!v) return;
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = `${i + 1}. ${v.shortName} — ${v.city}`;
      venueSelect.appendChild(opt);
    });
  }

  function renderLegend(venue) {
    legendBar.innerHTML = '';
    Object.values(venue.zones).forEach(z => {
      const seatCount = venue.seats.filter(s => s.zone === z.id).length;
      const genCap = (venue.generalAreas || [])
        .filter(g => g.zone === z.id)
        .reduce((acc, g) => acc + (g.capacity || 0), 0);
      const count = seatCount + genCap;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'zone-pill';
      btn.dataset.zone = z.id;
      btn.innerHTML = `
        <span class="zone-dot" style="background:${z.color}"></span>
        <span>${z.name}</span>
        <span class="zone-sub">${z.rows} (${count})</span>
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
    countBadge.textContent = `${totalCount} ${totalCount === 1 ? 'boleto' : 'boletos'}`;
    mobileBarCount.textContent = totalCount === 0 ? 'Sin boletos' : `${totalCount} ${totalCount === 1 ? 'boleto' : 'boletos'}`;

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
          Usa dos dedos, la rueda del mouse o los botones <strong>+ / −</strong> para acercar.
        </div>
      `;
      return;
    }

    selectedList.innerHTML = '';

    general.forEach(({ area, qty }) => {
      const zone = currentVenue.zones[area.zone];
      const chip = document.createElement('div');
      chip.className = 'seat-chip';
      chip.innerHTML = `
        <div class="seat-chip-info">
          <span class="zone-dot" style="background:${zone.color}"></span>
          <div>
            <div class="seat-chip-title">${area.label} (×${qty})</div>
            <div class="seat-chip-sub">${zone.name} · Sin numeración</div>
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
      const title = currentVenue.id === 'fray-bartolome'
        ? `Asiento #${seat.number}`
        : `Fila ${seat.row} · Asiento ${seat.number}`;
      const chip = document.createElement('div');
      chip.className = 'seat-chip';
      chip.dataset.zone = seat.zone;
      chip.innerHTML = `
        <div class="seat-chip-info">
          <span class="zone-dot" data-zone="${seat.zone}" style="background:${zone.color}"></span>
          <div>
            <div class="seat-chip-title">${title}</div>
            <div class="seat-chip-sub">${zone.name} · ${seat.section || ''}</div>
          </div>
        </div>
        <button class="remove-btn" type="button" title="Quitar asiento" aria-label="Quitar">&times;</button>
      `;
      chip.querySelector('.remove-btn').addEventListener('click', () => engine.toggleSeat(seat.id));
      selectedList.appendChild(chip);
    });
  }

  function loadVenueByKey(key) {
    const venue = window.VENUES[key];
    if (!venue) return;
    currentVenue = venue;
    venueTitle.textContent = venue.name;
    venueCity.textContent = venue.city;
    const genCap = (venue.generalAreas || []).reduce((acc, g) => acc + (g.capacity || 0), 0);
    totalSeatsStat.textContent = genCap
      ? `${venue.seats.length} numerados + ${genCap} general`
      : `${venue.seats.length} asientos totales`;
    renderLegend(venue);
    engine.loadVenue(venue, []);
  }

  venueSelect.addEventListener('change', (e) => loadVenueByKey(e.target.value));
  document.getElementById('zoomInBtn').addEventListener('click', () => engine.zoomBy(1.3));
  document.getElementById('zoomOutBtn').addEventListener('click', () => engine.zoomBy(0.77));
  document.getElementById('resetBtn').addEventListener('click', () => engine.fitToContainer());
  clearBtn.addEventListener('click', () => engine.clearSelection());

  continueBtn.addEventListener('click', () => {
    const st = engine.getSelectionState();
    const payload = {
      venueId: currentVenue.id,
      venueName: currentVenue.name,
      seats: st.seats.map(s => ({ id: s.id, row: s.row, number: s.number, zone: s.zone, section: s.section })),
      general: st.general.map(g => ({ areaId: g.area.id, label: g.area.label, zone: g.area.zone, qty: g.qty }))
    };
    console.log('Selección lista para checkout:', payload);
    const lines = [
      ...payload.seats.map(s => `• ${currentVenue.zones[s.zone].name}: Fila ${s.row} Asiento ${s.number}`),
      ...payload.general.map(g => `• ${currentVenue.zones[g.zone].name}: ${g.label} (×${g.qty})`)
    ];
    alert(`VAZSQUEZ PRODUCCIONES\n${currentVenue.name}\n\nBoletos seleccionados (${st.totalCount}):\n${lines.join('\n')}`);
  });

  mobileDrawerBtn.addEventListener('click', () => sidebar.classList.toggle('is-open'));
  closeDrawerBtn.addEventListener('click', () => sidebar.classList.remove('is-open'));

  // Theme switcher (Oscuro vs Blanco y Negro editorial)
  function applyTheme(theme) {
    const t = theme === 'mono' ? 'mono' : 'dark';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('vp_theme', t); } catch (_) {}
    document.querySelectorAll('.theme-btn').forEach(b => {
      b.classList.toggle('is-active', b.dataset.themeSet === t);
    });
  }

  document.querySelectorAll('.theme-btn').forEach(btn => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.themeSet));
  });

  const urlTheme = new URLSearchParams(window.location.search).get('theme');
  const savedTheme = (() => { try { return localStorage.getItem('vp_theme'); } catch (_) { return null; } })();
  applyTheme(urlTheme || savedTheme || 'dark');

  populateSelector();
  loadVenueByKey(venueOrder[0]);
})();
