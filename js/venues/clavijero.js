// Teatro Francisco Clavijero (Puerto de Veracruz)
window.VENUES = window.VENUES || {};

window.VENUES.clavijero = (function () {
  const ZONES = {
    vip:     { id: 'vip',     name: 'Zona VIP',     rows: 'Filas A – L · 2x$599',        color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    platea:  { id: 'platea',  name: 'Zona Platea',  rows: 'Plateas A – H · 2x$499',      color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' },
    palco:   { id: 'palco',   name: 'Zona Palco',   rows: 'Palcos A – R · 2x$499',       color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.16)' },
    galeria: { id: 'galeria', name: 'Zona Galería', rows: '184 butacas s/n · 2x$399',    color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
  };

  const seats = [];
  const rowLabels = [];
  const boxes = [];
  const labels = [];
  const dividers = [];

  const CX = 690;
  const CY_ARC = 670; // center for horseshoe arcs

  // Cabina & Palco Presidencial
  boxes.push({ x: CX - 165, y: 20, w: 330, h: 40, label: 'CABINA', size: 14 });
  boxes.push({ x: CX - 105, y: 120, w: 210, h: 48, label: 'PALCO PRESIDENCIAL', size: 11 });

  // === ZONA VIP (LUNETA A-L, numbered right-to-left) ===
  const P = 24;
  const R = 30;
  const S = 20;
  const vipY0 = 235; // Row L at top, Row A at bottom

  const vipRows = [
    { row: 'L', left: null,     center: [15, 1], right: null },
    { row: 'K', left: null,     center: [14, 1], right: null },
    { row: 'J', left: null,     center: [15, 1], right: null },
    { row: 'I', left: null,     center: [14, 1], right: null },
    { row: 'H', left: [21, 19], center: [18, 4], right: [3, 1] },
    { row: 'G', left: [22, 19], center: [18, 5], right: [4, 1] },
    { row: 'F', left: [25, 21], center: [20, 6], right: [5, 1] },
    { row: 'E', left: [26, 21], center: [20, 7], right: [6, 1] },
    { row: 'D', left: [27, 22], center: [21, 7], right: [6, 1] },
    { row: 'C', left: [26, 21], center: [20, 7], right: [6, 1] },
    { row: 'B', left: [27, 22], center: [21, 7], right: [6, 1] },
    { row: 'A', left: [24, 20], center: [19, 6], right: [5, 1] }
  ];

  function addDescVip(row, high, low, rightEdgeX, y, section, prefix) {
    const count = high - low + 1;
    for (let i = 0; i < count; i++) {
      const num = low + i;
      const x = rightEdgeX - i * P;
      seats.push({
        id: `CLV-VIP-${prefix}-${row}-${num}`,
        row,
        number: String(num),
        zone: 'vip',
        section,
        x: +x.toFixed(1),
        y: +y.toFixed(1),
        w: S,
        h: S,
        angle: 0
      });
    }
  }

  vipRows.forEach((def, idx) => {
    const y = vipY0 + idx * R;
    if (def.center) {
      const count = def.center[0] - def.center[1] + 1;
      const rightEdge = CX + ((count - 1) * P) / 2;
      addDescVip(def.row, def.center[0], def.center[1], rightEdge, y, 'Luneta Centro', 'C');
    }
    if (def.left) {
      addDescVip(def.row, def.left[0], def.left[1], CX - 220, y, 'Luneta Izq.', 'L');
    }
    if (def.right) {
      const count = def.right[0] - def.right[1] + 1;
      addDescVip(def.row, def.right[0], def.right[1], CX + 220 + (count - 1) * P, y, 'Luneta Der.', 'R');
    }
    rowLabels.push({ text: def.row, x: CX - 196, y, angle: 0 });
    rowLabels.push({ text: def.row, x: CX + 196, y, angle: 0 });
  });

  // === ZONA PLATEA (A-D left horseshoe, E-H right horseshoe, 9 seats each) ===
  function placeArcBox(letter, zone, section, startDeg, endDeg, rInner, rOuter, outerCount, innerCount) {
    // outer row (1..outerCount), inner row (outerCount+1..total)
    const placeArcRow = (count, radius, numOffset) => {
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        const deg = startDeg + (endDeg - startDeg) * t;
        const rad = (deg * Math.PI) / 180;
        const x = CX + radius * Math.cos(rad);
        const y = CY_ARC + radius * Math.sin(rad);
        const num = numOffset + i + 1;
        seats.push({
          id: `CLV-${zone.toUpperCase()}-${letter}-${num}`,
          row: `${section} ${letter}`,
          number: String(num),
          zone,
          section: `${section} ${letter}`,
          x: +x.toFixed(1),
          y: +y.toFixed(1),
          w: 19,
          h: 19,
          angle: +(deg + 90).toFixed(1)
        });
      }
    };
    placeArcRow(outerCount, rOuter, 0);
    placeArcRow(innerCount, rInner, outerCount);

    const midRad = (((startDeg + endDeg) / 2) * Math.PI) / 180;
    rowLabels.push({
      text: letter,
      x: +(CX + (rOuter + 20) * Math.cos(midRad)).toFixed(1),
      y: +(CY_ARC + (rOuter + 20) * Math.sin(midRad)).toFixed(1),
      angle: 0
    });
  }

  // Left Plateas A-D
  placeArcBox('A', 'platea', 'Platea', 164, 180, 442, 468, 5, 4);
  placeArcBox('B', 'platea', 'Platea', 184, 200, 442, 468, 4, 5);
  placeArcBox('C', 'platea', 'Platea', 204, 220, 442, 468, 4, 5);
  placeArcBox('D', 'platea', 'Platea', 224, 240, 442, 468, 4, 5);

  // Right Plateas E-H
  placeArcBox('E', 'platea', 'Platea', 300, 316, 442, 468, 4, 5);
  placeArcBox('F', 'platea', 'Platea', 320, 336, 442, 468, 4, 5);
  placeArcBox('G', 'platea', 'Platea', 340, 356, 442, 468, 4, 5);
  placeArcBox('H', 'platea', 'Platea', 360, 376, 442, 468, 5, 4);

  // === ZONA PALCO (A-I left outer ring, J-R right outer ring) ===
  placeArcBox('A', 'palco', 'Palco', 174, 190, 514, 540, 4, 5);
  placeArcBox('B', 'palco', 'Palco', 193, 203, 514, 540, 2, 3);
  const leftUpperPalcos = ['C', 'D', 'E', 'F', 'G', 'H', 'I'];
  leftUpperPalcos.forEach((ltr, idx) => {
    const a0 = 212 + idx * 6.4;
    placeArcBox(ltr, 'palco', 'Palco', a0, a0 + 4.8, 514, 540, 2, 3);
  });

  const rightUpperPalcos = ['J', 'K', 'L', 'M', 'N', 'O', 'P'];
  rightUpperPalcos.forEach((ltr, idx) => {
    const a0 = 285 + idx * 6.4;
    placeArcBox(ltr, 'palco', 'Palco', a0, a0 + 4.8, 514, 540, 2, 3);
  });
  placeArcBox('Q', 'palco', 'Palco', 337, 347, 514, 540, 2, 3);
  placeArcBox('R', 'palco', 'Palco', 350, 366, 514, 540, 4, 5);

  // === ZONA GALERÍA (General admission, 184 seats, sin numeración) ===
  const generalAreas = [
    {
      id: 'clv-galeria-izq',
      zone: 'galeria',
      label: 'GALERÍA IZQ.',
      sublabel: 'Sin numeración · +1',
      capacity: 92,
      x: 20, y: 270, w: 94, h: 360,
      lx: 67, ly: 450
    },
    {
      id: 'clv-galeria-der',
      zone: 'galeria',
      label: 'GALERÍA DER.',
      sublabel: 'Sin numeración · +1',
      capacity: 92,
      x: 1266, y: 270, w: 94, h: 360,
      lx: 1313, ly: 450
    }
  ];

  labels.push({ text: 'GALERÍA: 184 BUTACAS SIN NUMERACIÓN (POR ORDEN DE LLEGADA)', x: CX, y: 84, size: 11, muted: true });

  const stageY = 670;

  return {
    id: 'clavijero',
    name: 'Teatro Francisco Clavijero',
    shortName: 'Teatro Fco. Clavijero',
    city: 'Puerto de Veracruz, Ver.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.29 PM (1).jpeg',
    viewBox: { width: 1380, height: stageY + 135 },
    stage: { x: CX - 240, y: stageY, width: 480, height: 56, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    generalAreas,
    rowLabels,
    dividers,
    obstacles: [],
    boxes,
    labels
  };
})();
