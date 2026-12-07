// Teatro Carmelita (Ciudad del Carmen, Campeche)
window.VENUES = window.VENUES || {};

window.VENUES.carmelita = (function () {
  const ZONES = {
    vip:   { id: 'vip',   name: 'Zona VIP',   rows: 'Filas A – H',  color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    oro:   { id: 'oro',   name: 'Zona Oro',   rows: 'Filas I – X',  color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' },
    plata: { id: 'plata', name: 'Zona Plata', rows: 'Filas Y – AA', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
  };

  function getZone(row) {
    if (['Y', 'Z', 'AA'].includes(row)) return 'plata';
    if (row.length === 1 && row >= 'A' && row <= 'H') return 'vip';
    return 'oro';
  }

  const seats = [];
  const rowLabels = [];
  const boxes = [];
  const dividers = [];

  const P = 25;
  const R = 28;
  const S = 21;
  const CX = 640;

  function addAscRow(row, startNum, endNum, startX, y, section, prefix, angleDeg = 0) {
    const count = endNum - startNum + 1;
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const num = startNum + i;
      const dist = i * P;
      seats.push({
        id: `CAR-${prefix}-${row}-${num}`,
        row,
        number: String(num),
        zone,
        section,
        x: +(startX + dist * cos).toFixed(1),
        y: +(y + dist * sin).toFixed(1),
        w: S,
        h: S,
        angle: angleDeg
      });
    }
  }

  function addLeftAngled(row, startNum, endNum, anchorRightX, anchorY, angleDeg, section) {
    const count = endNum - startNum + 1;
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const num = startNum + i;
      const dist = -(count - 1 - i) * P;
      seats.push({
        id: `CAR-L-${row}-${num}`,
        row,
        number: String(num),
        zone,
        section,
        x: +(anchorRightX + dist * cos).toFixed(1),
        y: +(anchorY + dist * sin).toFixed(1),
        w: S,
        h: S,
        angle: angleDeg
      });
    }
    const lblDist = -((count - 1) * P + 22);
    rowLabels.push({
      text: row,
      x: +(anchorRightX + lblDist * cos).toFixed(1),
      y: +(anchorY + lblDist * sin).toFixed(1),
      angle: 0
    });
  }

  // === UPPER SECTION (AA down to T) ===
  const upY0 = 54;
  // Cabina sits in rows AA..Y between seats 20/24 and 21/25
  boxes.push({ x: 645, y: upY0 - 12, w: 220, h: 80, label: 'CABINA', size: 15 });

  // AA: 1-24 (left of cabina) | 25-29 (right of cabina)
  addAscRow('AA', 1, 24, 52, upY0, 'Balcón', 'U1');
  addAscRow('AA', 25, 29, 890, upY0, 'Balcón', 'U2');
  rowLabels.push({ text: 'AA', x: 26, y: upY0, angle: 0 });
  rowLabels.push({ text: 'AA', x: 1020, y: upY0, angle: 0 });

  // Z & Y: 1-3 | 4-20 | [CABINA] | 21-26
  ['Z', 'Y'].forEach((r, idx) => {
    const y = upY0 + (idx + 1) * R;
    addAscRow(r, 1, 3, 52, y, 'Balcón', 'U1');
    addAscRow(r, 4, 20, 175, y, 'Balcón', 'U2');
    addAscRow(r, 21, 26, 890, y, 'Balcón', 'U3');
    rowLabels.push({ text: r, x: 26, y, angle: 0 });
    rowLabels.push({ text: r, x: 1046, y, angle: 0 });
  });

  // X, W, V, U: left 1-17 | right 18-36/39/40/41
  const xwvu = [
    ['X', 17, 36], ['W', 17, 39], ['V', 17, 40], ['U', 17, 41]
  ];
  xwvu.forEach(([r, mid, end], idx) => {
    const y = upY0 + (3 + idx) * R;
    addAscRow(r, 1, mid, 175, y, 'Balcón', 'U1');
    addAscRow(r, mid + 1, end, 640, y, 'Balcón', 'U2');
    rowLabels.push({ text: r, x: 150, y, angle: 0 });
    rowLabels.push({ text: r, x: 640 + (end - mid) * P + 12, y, angle: 0 });
  });

  // Row T (continuous 1-35)
  const tY = upY0 + 7 * R + 22;
  addAscRow('T', 1, 35, CX - 17 * P, tY, 'Balcón', 'T');
  rowLabels.push({ text: 'T', x: CX - 17 * P - 22, y: tY, angle: 0 });
  rowLabels.push({ text: 'T', x: CX + 17 * P + 22, y: tY, angle: 0 });

  // === MAIN SECTION (S down to A) ===
  const mainY0 = tY + 56;
  dividers.push({ x1: 60, y1: mainY0 - 28, x2: 1220, y2: mainY0 - 28 });

  const mainRows = [
    { row: 'S', left: [1, 6],  center: null,     right: null },
    { row: 'R', left: [1, 8],  center: [9, 25],  right: [26, 34] },
    { row: 'Q', left: [1, 11], center: [12, 32], right: [33, 42] },
    { row: 'P', left: [1, 12], center: [13, 33], right: [34, 42] },
    { row: 'O', left: [1, 11], center: [12, 32], right: [33, 41] },
    { row: 'N', left: [1, 9],  center: [10, 30], right: [31, 38] },
    { row: 'M', left: [1, 9],  center: [10, 30], right: [31, 38] },
    { row: 'L', left: [1, 10], center: [11, 31], right: [32, 40] },
    { row: 'K', left: [1, 10], center: [11, 27], right: [28, 36] },
    { row: 'J', left: [1, 11], center: [12, 28], right: [29, 37] },
    { row: 'I', left: [1, 11], center: [12, 32], right: [33, 42] },
    { row: 'H', left: [1, 11], center: [12, 32], right: [33, 42] },
    { row: 'G', left: [1, 9],  center: [10, 30], right: [31, 40] },
    { row: 'F', left: [1, 8],  center: [9, 29],  right: [30, 38] },
    { row: 'E', left: [1, 7],  center: [8, 28],  right: [29, 36] },
    { row: 'D', left: [1, 6],  center: [7, 27],  right: [28, 34] },
    { row: 'C', left: [1, 5],  center: [6, 26],  right: [27, 32] },
    { row: 'B', left: [1, 4],  center: [5, 25],  right: [26, 30] },
    { row: 'A', left: null,    center: [1, 21],  right: null }
  ];

  mainRows.forEach((def, idx) => {
    const y = mainY0 + idx * R;
    if (def.left) {
      addLeftAngled(def.row, def.left[0], def.left[1], 335, y + 6, -15, 'Izquierda');
    }
    if (def.center) {
      const count = def.center[1] - def.center[0] + 1;
      const startX = CX - ((count - 1) * P) / 2;
      addAscRow(def.row, def.center[0], def.center[1], startX, y, 'Centro', 'C');
      rowLabels.push({ text: def.row, x: startX - 20, y, angle: 0 });
      rowLabels.push({ text: def.row, x: startX + (count - 1) * P + 20, y, angle: 0 });
    }
    if (def.right) {
      addAscRow(def.row, def.right[0], def.right[1], 945, y + 6, 'Derecha', 'R', 15);
      const count = def.right[1] - def.right[0] + 1;
      const rad = (15 * Math.PI) / 180;
      const dist = (count - 1) * P + 22;
      rowLabels.push({
        text: def.row,
        x: +(945 + dist * Math.cos(rad)).toFixed(1),
        y: +(y + 6 + dist * Math.sin(rad)).toFixed(1),
        angle: 0
      });
    }
  });

  const stageY = mainY0 + mainRows.length * R + 28;

  return {
    id: 'carmelita',
    name: 'Teatro Carmelita',
    shortName: 'Teatro Carmelita',
    city: 'Cd. del Carmen, Camp.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.30 PM.jpeg',
    viewBox: { width: 1280, height: stageY + 90 },
    stage: { x: 380, y: stageY, width: 520, height: 54, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers,
    obstacles: [],
    boxes,
    labels: []
  };
})();
