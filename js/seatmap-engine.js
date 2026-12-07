// Interactive SVG SeatMap Engine — Vazsquez Producciones
// Supports Mobile Pinch-to-Zoom, Pan, Desktop Wheel Zoom, Numbered Seats & General Admission
(function (global) {
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs = {}, parent = null) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    if (parent) parent.appendChild(node);
    return node;
  }

  class SeatMapEngine {
    constructor(container, options = {}) {
      this.container = container;
      this.onSelectionChange = options.onSelectionChange || (() => {});
      this.onSeatHover = options.onSeatHover || (() => {});
      this.maxSelection = options.maxSelection || 12;

      this.venue = null;
      this.selected = new Map();
      this.generalCounts = new Map(); // areaId -> count
      this.occupied = new Set();
      this.activeZoneFilter = null;

      this.scale = 1;
      this.minScale = 0.4;
      this.maxScale = 5;
      this.tx = 0;
      this.ty = 0;

      this.pointers = new Map();
      this.isDragging = false;
      this.dragMoved = false;
      this.dragStart = { x: 0, y: 0, tx: 0, ty: 0 };
      this.pinchStartDist = 0;
      this.pinchStartScale = 1;
      this.pinchCenter = { x: 0, y: 0 };

      this._initDOM();
      this._bindEvents();
    }

    _initDOM() {
      this.container.innerHTML = '';
      this.svg = el('svg', {
        class: 'seatmap-svg',
        width: '100%',
        height: '100%',
        'aria-label': 'Mapa interactivo de asientos'
      }, this.container);

      this.defs = el('defs', {}, this.svg);
      const stageGrad = el('linearGradient', { id: 'stageGrad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, this.defs);
      el('stop', { offset: '0%', 'stop-color': '#27272a' }, stageGrad);
      el('stop', { offset: '100%', 'stop-color': '#18181b' }, stageGrad);

      this.viewport = el('g', { class: 'seatmap-viewport' }, this.svg);
    }

    loadVenue(venue, occupiedIds = []) {
      this.venue = venue;
      this.selected.clear();
      this.generalCounts.clear();
      this.occupied = new Set(occupiedIds);
      this.activeZoneFilter = null;
      this.seatElements = new Map();
      this.generalElements = new Map();

      this.viewport.innerHTML = '';

      const { width, height } = venue.viewBox;
      el('rect', {
        x: 0, y: 0, width, height, rx: 18,
        class: 'venue-canvas-bg'
      }, this.viewport);

      // Dividers
      const divGroup = el('g', { class: 'venue-dividers' }, this.viewport);
      (venue.dividers || []).forEach(d => {
        if (d.path) {
          el('path', { d: d.path, fill: 'none', class: 'venue-divider' }, divGroup);
        } else {
          el('line', { x1: d.x1, y1: d.y1, x2: d.x2, y2: d.y2, class: 'venue-divider' }, divGroup);
        }
      });

      // Architectural boxes (Cabina, Palco Presidencial, Audio, Accesos)
      const boxGroup = el('g', { class: 'venue-boxes' }, this.viewport);
      (venue.boxes || []).forEach(b => {
        const g = el('g', b.angle ? { transform: `rotate(${b.angle} ${b.x + b.w / 2} ${b.y + b.h / 2})` } : {}, boxGroup);
        el('rect', {
          x: b.x, y: b.y, width: b.w, height: b.h, rx: b.rx || 8,
          class: 'venue-box-rect'
        }, g);
        if (b.label) {
          const t = el('text', {
            x: b.x + b.w / 2, y: b.y + b.h / 2 + 1,
            class: 'venue-box-text',
            'font-size': b.size || 12,
            'text-anchor': 'middle',
            'dominant-baseline': 'central'
          }, g);
          t.textContent = b.label;
        }
      });

      // Stage
      if (venue.stage) {
        const st = venue.stage;
        const stG = el('g', { class: 'venue-stage' }, this.viewport);
        el('rect', {
          x: st.x, y: st.y, width: st.width, height: st.height, rx: 14,
          fill: 'url(#stageGrad)', stroke: '#d4af37', 'stroke-opacity': 0.55, 'stroke-width': 1.8
        }, stG);
        const stText = el('text', {
          x: st.x + st.width / 2,
          y: st.y + st.height / 2 + 1,
          class: 'stage-label',
          'text-anchor': 'middle',
          'dominant-baseline': 'central'
        }, stG);
        stText.textContent = st.label || 'ESCENARIO';
      }

      // General admission clickable areas (e.g. Galería sin numeración)
      const genGroup = el('g', { class: 'venue-general-areas' }, this.viewport);
      (venue.generalAreas || []).forEach(area => {
        const zone = venue.zones[area.zone];
        const g = el('g', {
          class: 'general-area-node',
          'data-area-id': area.id,
          'data-zone': area.zone,
          role: 'button',
          tabindex: '0',
          'aria-label': `${area.label} (${area.capacity} lugares sin numeración)`
        }, genGroup);

        if (area.path) {
          el('path', {
            d: area.path,
            class: 'general-area-shape',
            style: `--zone-color: ${zone.color}`
          }, g);
        } else {
          el('rect', {
            x: area.x, y: area.y, width: area.w, height: area.h, rx: 12,
            class: 'general-area-shape',
            style: `--zone-color: ${zone.color}`
          }, g);
        }

        const t1 = el('text', {
          x: area.lx, y: area.ly - 7,
          class: 'general-area-title',
          'text-anchor': 'middle',
          'dominant-baseline': 'central'
        }, g);
        t1.textContent = area.label;

        const t2 = el('text', {
          x: area.lx, y: area.ly + 11,
          class: 'general-area-sub',
          'text-anchor': 'middle',
          'dominant-baseline': 'central'
        }, g);
        t2.textContent = area.sublabel || 'Sin numeración · +1 boleto';

        this.generalElements.set(area.id, g);
      });

      // Section labels
      const lblGroup = el('g', { class: 'venue-labels' }, this.viewport);
      (venue.labels || []).forEach(lb => {
        if (lb.pill) {
          const pillW = lb.text.length * 10 + 34;
          el('rect', {
            x: lb.x - pillW / 2, y: lb.y - 14, width: pillW, height: 28, rx: 14,
            class: 'section-pill-bg'
          }, lblGroup);
        }
        const attrs = {
          x: lb.x, y: lb.y,
          class: lb.pill ? 'section-pill-text' : (lb.muted ? 'section-muted-text' : 'section-text'),
          'font-size': lb.size || 13,
          'text-anchor': 'middle',
          'dominant-baseline': 'central'
        };
        if (lb.vertical) attrs.transform = `rotate(-90 ${lb.x} ${lb.y})`;
        else if (lb.angle) attrs.transform = `rotate(${lb.angle} ${lb.x} ${lb.y})`;
        const t = el('text', attrs, lblGroup);
        t.textContent = lb.text;
      });

      // Row labels
      const rowLblGroup = el('g', { class: 'venue-row-labels' }, this.viewport);
      (venue.rowLabels || []).forEach(rl => {
        const attrs = {
          x: rl.x, y: rl.y,
          class: 'row-label',
          'text-anchor': 'middle',
          'dominant-baseline': 'central'
        };
        if (rl.angle) attrs.transform = `rotate(${rl.angle} ${rl.x} ${rl.y})`;
        const t = el('text', attrs, rowLblGroup);
        t.textContent = rl.text;
      });

      // Obstacles (pillars, columns, wheelchair)
      const obsGroup = el('g', { class: 'venue-obstacles' }, this.viewport);
      (venue.obstacles || []).forEach(ob => {
        if (ob.type === 'pillar') {
          el('ellipse', {
            cx: ob.x, cy: ob.y, rx: (ob.w || 22) / 2, ry: (ob.h || 28) / 2,
            class: 'obstacle-pillar'
          }, obsGroup);
        } else if (ob.type === 'column') {
          const g = el('g', { transform: `translate(${ob.x}, ${ob.y})` }, obsGroup);
          const w = ob.w || 34;
          const h = ob.h || 90;
          el('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: 6, class: 'obstacle-column' }, g);
          el('rect', { x: -w / 2 - 4, y: -h / 2, width: w + 8, height: 8, rx: 2, class: 'obstacle-column-cap' }, g);
          el('rect', { x: -w / 2 - 4, y: h / 2 - 8, width: w + 8, height: 8, rx: 2, class: 'obstacle-column-cap' }, g);
          const t = el('text', { x: 0, y: 0, class: 'section-muted-text', 'font-size': 9, 'text-anchor': 'middle', 'dominant-baseline': 'central', transform: 'rotate(-90)' }, g);
          t.textContent = 'COLUMNA';
        } else if (ob.type === 'wheelchair') {
          const g = el('g', { transform: `translate(${ob.x}, ${ob.y})`, class: 'obstacle-wheelchair' }, obsGroup);
          el('rect', { x: -13, y: -13, width: 26, height: 26, rx: 6, fill: 'rgba(56, 189, 248, 0.16)', stroke: '#38bdf8', 'stroke-width': 1.5 }, g);
          const t = el('text', { x: 0, y: 1, 'text-anchor': 'middle', 'dominant-baseline': 'central', 'font-size': 15, fill: '#38bdf8' }, g);
          t.textContent = '♿';
        }
      });

      // Seats
      const seatsGroup = el('g', { class: 'venue-seats' }, this.viewport);
      venue.seats.forEach(seat => {
        const zone = venue.zones[seat.zone];
        const isOccupied = this.occupied.has(seat.id);
        const g = el('g', {
          class: `seat-node${isOccupied ? ' is-occupied' : ''}`,
          'data-id': seat.id,
          'data-zone': seat.zone,
          transform: seat.angle
            ? `translate(${seat.x}, ${seat.y}) rotate(${seat.angle})`
            : `translate(${seat.x}, ${seat.y})`,
          role: 'button',
          tabindex: isOccupied ? '-1' : '0',
          'aria-label': `${zone.name}, Fila ${seat.row}, Asiento ${seat.number}`
        }, seatsGroup);

        const w = seat.w || 22;
        const h = seat.h || 22;
        const fillColor = isOccupied ? '#3f3f46' : zone.color;

        if (seat.shape === 'oval' || seat.shape === 'circle') {
          el('ellipse', {
            cx: 0, cy: 0, rx: w / 2, ry: h / 2,
            class: 'seat-shape',
            style: `--zone-color: ${fillColor}`
          }, g);
        } else {
          el('rect', {
            x: -w / 2, y: -h / 2, width: w, height: h, rx: 5,
            class: 'seat-shape',
            style: `--zone-color: ${fillColor}`
          }, g);
          el('rect', {
            x: -w / 2 + 2.5, y: h / 2 - 3.5, width: w - 5, height: 2.5, rx: 1.2,
            class: 'seat-arm'
          }, g);
        }

        const fontSize = seat.number.length >= 3
          ? Math.max(7.5, w * 0.34)
          : (seat.number.length === 2 ? Math.max(8, w * 0.40) : Math.max(9, w * 0.44));
        const txt = el('text', {
          x: 0, y: (seat.shape === 'oval' || seat.shape === 'circle') ? 0.5 : -0.5,
          class: 'seat-number',
          'font-size': fontSize.toFixed(1),
          'text-anchor': 'middle',
          'dominant-baseline': 'central'
        }, g);
        txt.textContent = seat.number;

        this.seatElements.set(seat.id, g);
      });

      this.fitToContainer();
      this._emitSelection();
    }

    fitToContainer() {
      if (!this.venue) return;
      const rect = this.container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const { width, height } = this.venue.viewBox;
      const pad = 18;
      const scaleX = (rect.width - pad * 2) / width;
      const scaleY = (rect.height - pad * 2) / height;
      this.scale = Math.min(scaleX, scaleY);
      this.minScale = Math.min(this.scale * 0.72, 0.3);
      this.maxScale = Math.max(this.scale * 6.5, 3.5);
      this.tx = (rect.width - width * this.scale) / 2;
      this.ty = (rect.height - height * this.scale) / 2;
      this._applyTransform();
    }

    _applyTransform() {
      this.viewport.setAttribute('transform', `translate(${this.tx.toFixed(2)}, ${this.ty.toFixed(2)}) scale(${this.scale.toFixed(4)})`);
    }

    zoomBy(factor, cx, cy) {
      const rect = this.container.getBoundingClientRect();
      const px = cx !== undefined ? cx : rect.width / 2;
      const py = cy !== undefined ? cy : rect.height / 2;
      const newScale = Math.max(this.minScale, Math.min(this.maxScale, this.scale * factor));
      const ratio = newScale / this.scale;
      this.tx = px - (px - this.tx) * ratio;
      this.ty = py - (py - this.ty) * ratio;
      this.scale = newScale;
      this._applyTransform();
    }

    setZoneFilter(zoneId) {
      this.activeZoneFilter = this.activeZoneFilter === zoneId ? null : zoneId;
      this.seatElements.forEach((node) => {
        const z = node.getAttribute('data-zone');
        node.classList.toggle('is-dimmed', Boolean(this.activeZoneFilter && z !== this.activeZoneFilter));
      });
      this.generalElements.forEach((node) => {
        const z = node.getAttribute('data-zone');
        node.classList.toggle('is-dimmed', Boolean(this.activeZoneFilter && z !== this.activeZoneFilter));
      });
      return this.activeZoneFilter;
    }

    getTotalSelectedCount() {
      let total = this.selected.size;
      this.generalCounts.forEach(c => { total += c; });
      return total;
    }

    toggleSeat(seatId) {
      if (!this.venue || this.occupied.has(seatId)) return;
      const node = this.seatElements.get(seatId);
      if (!node) return;
      if (this.selected.has(seatId)) {
        this.selected.delete(seatId);
        node.classList.remove('is-selected');
      } else {
        if (this.getTotalSelectedCount() >= this.maxSelection) {
          this.onSelectionChange(this.getSelectionState(), { limitReached: true, max: this.maxSelection });
          return;
        }
        const seat = this.venue.seats.find(s => s.id === seatId);
        if (seat) {
          this.selected.set(seatId, seat);
          node.classList.add('is-selected');
        }
      }
      this._emitSelection();
    }

    adjustGeneralArea(areaId, delta) {
      if (!this.venue) return;
      const area = (this.venue.generalAreas || []).find(a => a.id === areaId);
      if (!area) return;
      const cur = this.generalCounts.get(areaId) || 0;
      const next = cur + delta;
      if (next < 0) return;
      if (delta > 0 && this.getTotalSelectedCount() + delta > this.maxSelection) {
        this.onSelectionChange(this.getSelectionState(), { limitReached: true, max: this.maxSelection });
        return;
      }
      if (next === 0) this.generalCounts.delete(areaId);
      else this.generalCounts.set(areaId, Math.min(next, area.capacity || 999));

      const node = this.generalElements.get(areaId);
      if (node) node.classList.toggle('is-selected', (this.generalCounts.get(areaId) || 0) > 0);
      this._emitSelection();
    }

    clearSelection() {
      this.selected.forEach((_, id) => {
        const node = this.seatElements.get(id);
        if (node) node.classList.remove('is-selected');
      });
      this.selected.clear();
      this.generalCounts.forEach((_, id) => {
        const node = this.generalElements.get(id);
        if (node) node.classList.remove('is-selected');
      });
      this.generalCounts.clear();
      this._emitSelection();
    }

    getSelectionState() {
      const general = [];
      this.generalCounts.forEach((qty, areaId) => {
        const area = (this.venue.generalAreas || []).find(a => a.id === areaId);
        if (area && qty > 0) general.push({ area, qty });
      });
      return {
        seats: Array.from(this.selected.values()),
        general,
        totalCount: this.getTotalSelectedCount()
      };
    }

    _emitSelection() {
      this.onSelectionChange(this.getSelectionState(), {});
    }

    _bindEvents() {
      const svg = this.svg;

      svg.addEventListener('wheel', (e) => {
        e.preventDefault();
        const rect = this.container.getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        this.zoomBy(e.deltaY < 0 ? 1.15 : 0.87, cx, cy);
      }, { passive: false });

      svg.addEventListener('pointerdown', (e) => {
        svg.setPointerCapture(e.pointerId);
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (this.pointers.size === 1) {
          this.isDragging = true;
          this.dragMoved = false;
          this.dragStart = { x: e.clientX, y: e.clientY, tx: this.tx, ty: this.ty };
        } else if (this.pointers.size === 2) {
          this.isDragging = false;
          this.dragMoved = true;
          const pts = Array.from(this.pointers.values());
          this.pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          this.pinchStartScale = this.scale;
          const rect = this.container.getBoundingClientRect();
          this.pinchCenter = {
            x: (pts[0].x + pts[1].x) / 2 - rect.left,
            y: (pts[0].y + pts[1].y) / 2 - rect.top
          };
          this.pinchStartTx = this.tx;
          this.pinchStartTy = this.ty;
        }
      });

      svg.addEventListener('pointermove', (e) => {
        if (!this.pointers.has(e.pointerId)) {
          const seatNode = e.target.closest && e.target.closest('.seat-node');
          if (seatNode && this.venue) {
            const seat = this.venue.seats.find(s => s.id === seatNode.getAttribute('data-id'));
            this.onSeatHover(seat, e);
          } else {
            this.onSeatHover(null, e);
          }
          return;
        }

        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (this.pointers.size === 1 && this.isDragging) {
          const dx = e.clientX - this.dragStart.x;
          const dy = e.clientY - this.dragStart.y;
          if (Math.hypot(dx, dy) > 5) this.dragMoved = true;
          this.tx = this.dragStart.tx + dx;
          this.ty = this.dragStart.ty + dy;
          this._applyTransform();
        } else if (this.pointers.size === 2 && this.pinchStartDist > 0) {
          const pts = Array.from(this.pointers.values());
          const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          const newScale = Math.max(this.minScale, Math.min(this.maxScale, this.pinchStartScale * (dist / this.pinchStartDist)));
          const ratio = newScale / this.pinchStartScale;
          this.tx = this.pinchCenter.x - (this.pinchCenter.x - this.pinchStartTx) * ratio;
          this.ty = this.pinchCenter.y - (this.pinchCenter.y - this.pinchStartTy) * ratio;
          this.scale = newScale;
          this._applyTransform();
        }
      });

      const endPointer = (e) => {
        const wasSingleTap = this.pointers.size === 1 && !this.dragMoved;
        this.pointers.delete(e.pointerId);
        if (this.pointers.size === 0) this.isDragging = false;
        if (wasSingleTap) {
          const seatNode = e.target.closest && e.target.closest('.seat-node');
          if (seatNode) {
            this.toggleSeat(seatNode.getAttribute('data-id'));
            return;
          }
          const genNode = e.target.closest && e.target.closest('.general-area-node');
          if (genNode) {
            this.adjustGeneralArea(genNode.getAttribute('data-area-id'), 1);
          }
        }
      };

      svg.addEventListener('pointerup', endPointer);
      svg.addEventListener('pointercancel', endPointer);
      svg.addEventListener('pointerleave', () => this.onSeatHover(null));

      svg.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          const seatNode = e.target.closest && e.target.closest('.seat-node');
          if (seatNode) { e.preventDefault(); this.toggleSeat(seatNode.getAttribute('data-id')); return; }
          const genNode = e.target.closest && e.target.closest('.general-area-node');
          if (genNode) { e.preventDefault(); this.adjustGeneralArea(genNode.getAttribute('data-area-id'), 1); }
        }
      });

      window.addEventListener('resize', () => {
        clearTimeout(this._resizeTimer);
        this._resizeTimer = setTimeout(() => this.fitToContainer(), 120);
      });
    }
  }

  global.SeatMapEngine = SeatMapEngine;
})(window);
