// Teatro IMSS San Luis Potosí
window.VENUES = window.VENUES || {};

window.VENUES.slp = (function () {
  const ZONES = {
    vip:   { id: 'vip',   name: 'Zona VIP',   rows: 'Filas A – E', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    oro:   { id: 'oro',   name: 'Zona Oro',   rows: 'Filas F – K', color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' },
    plata: { id: 'plata', name: 'Zona Plata', rows: 'Fila L',      color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
  };

  function getZone(row) {
    if (row === 'L') return 'plata';
    if (['A','B','C','D','E'].includes(row)) return 'vip';
    return 'oro';
  }

  const seats = [];
  const rowLabels = [];
  const obstacles = [];
  const boxes = [];
  const labels = [];

  const CX = 540;
  const P = 30;
  const R = 42;
  const S = 25;

  boxes.push({ x: CX - 135, y: 36, w: 270, h: 112, label: 'CABINA', size: 15 });
  labels.push({ text: 'ACCESO ↓', x: 110, y: 66, size: 13, muted: true });
  labels.push({ text: 'ACCESO ↓', x: 970, y: 66, size: 13, muted: true });

  function addDescCenter(row, high, low, y, centerOffset = 0, prefix = 'C') {
    const count = high - low + 1;
    const rightEdge = CX + centerOffset + ((count - 1) * P) / 2;
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const num = low + i;
      seats.push({
        id: `SLP-${prefix}-${row}-${num}`,
        row,
        number: String(num),
        zone,
        section: 'Centro',
        x: +(rightEdge - i * P).toFixed(1),
        y,
        w: S,
        h: S,
        angle: 0
      });
    }
  }

  function addSide(row, high, low, anchorX, y, angleDeg, isRight, section) {
    const count = high - low + 1;
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      // descending left-to-right: leftmost = high, rightmost = low
      const num = high - i;
      const dist = isRight ? i * P : -(count - 1 - i) * P;
      seats.push({
        id: `SLP-${isRight ? 'R' : 'L'}-${row}-${num}`,
        row,
        number: String(num),
        zone,
        section,
        x: +(anchorX + dist * cos).toFixed(1),
        y: +(y + dist * sin).toFixed(1),
        w: S,
        h: S,
        angle: angleDeg
      });
    }
  }

  const y0 = 112;
  const rows = [
    { row: 'L', left: [14, 11], cLeft: [10, 8], cRight: [7, 5], right: [4, 1] },
    { row: 'K', left: [16, 13], cLeft: [12, 9], cRight: [8, 5], right: [4, 1] },
    { row: 'J', left: [25, 22], center: [21, 5], right: [4, 1] },
    { row: 'I', left: [25, 22], center: [21, 5], right: [4, 1] },
    { row: 'H', left: [24, 21], center: [20, 5], right: [4, 1] },
    { row: 'G', left: [24, 21], center: [20, 5], right: [4, 1] },
    { row: 'F', left: [24, 21], center: [20, 5], right: [4, 1] },
    { row: 'E', left: [23, 20], center: [19, 5], right: [4, 1] },
    { row: 'D', left: [23, 20], center: [19, 5], right: [4, 1] },
    { row: 'C', left: [18, 15], center: [14, 1], right: null, wcRight: 2, extraGap: 26 },
    { row: 'B', left: [22, 19], center: [18, 5], right: [4, 1] },
    { row: 'A', left: null,     center: [13, 1], right: null }
  ];

  let curY = y0;
  rows.forEach((def) => {
    if (def.extraGap) curY += def.extraGap;
    const y = curY;

    if (def.left) {
      addSide(def.row, def.left[0], def.left[1], 185, y + 6, -16, false, 'Izquierda');
    }
    if (def.center) {
      addDescCenter(def.row, def.center[0], def.center[1], y, 0, 'C');
    }
    if (def.cLeft) {
      addDescCenter(def.row, def.cLeft[0], def.cLeft[1], y, -210, 'CL');
    }
    if (def.cRight) {
      addDescCenter(def.row, def.cRight[0], def.cRight[1], y, 210, 'CR');
    }
    if (def.right) {
      addSide(def.row, def.right[0], def.right[1], 895, y + 6, 16, true, 'Derecha');
    }
    if (def.wcRight) {
      obstacles.push({ type: 'wheelchair', x: 895, y });
      obstacles.push({ type: 'wheelchair', x: 932, y: y + 10 });
    }

    rowLabels.push({ text: def.row, x: 220, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 860, y, angle: 0 });
    curY += R;
  });

  const stageY = curY + 24;

  return {
    id: 'slp',
    name: 'Teatro IMSS San Luis Potosí',
    shortName: 'IMSS San Luis Potosí',
    city: 'San Luis Potosí, S.L.P.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.32 PM (1).jpeg',
    viewBox: { width: 1080, height: stageY + 95 },
    stage: { x: 240, y: stageY, width: 600, height: 60, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers: [],
    obstacles,
    boxes,
    labels
  };
})();
