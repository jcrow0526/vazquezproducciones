// Teatro IMSS Tepic
window.VENUES = window.VENUES || {};

window.VENUES.tepic = (function () {
  const ZONES = {
    vip:   { id: 'vip',   name: 'Zona VIP',   rows: 'Filas A – G', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    oro:   { id: 'oro',   name: 'Zona Oro',   rows: 'Filas H – P', color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' },
    plata: { id: 'plata', name: 'Zona Plata', rows: 'Filas Q – R', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
  };

  function getZone(row) {
    if (['Q', 'R'].includes(row)) return 'plata';
    if (row >= 'A' && row <= 'G') return 'vip';
    return 'oro';
  }

  const seats = [];
  const rowLabels = [];
  const dividers = [];
  const boxes = [];

  const CX = 580;
  const P = 27;
  const R = 36;
  const S = 22;

  function addDescCenter(row, high, low, y) {
    const count = high - low + 1;
    const rightEdge = CX + ((count - 1) * P) / 2;
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const num = low + i;
      seats.push({
        id: `TEP-C-${row}-${num}`,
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

  function addAngledSide(row, high, low, anchorX, y, angleDeg, isRight, section) {
    const count = high - low + 1;
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const num = high - i;
      const dist = isRight ? i * P : -(count - 1 - i) * P;
      seats.push({
        id: `TEP-${isRight ? 'R' : 'L'}-${row}-${num}`,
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

  // Upper block R down to L
  const upY0 = 56;
  const upperRows = [
    { row: 'R', left: [22, 12], center: null,    right: [11, 1] },
    { row: 'Q', left: [24, 13], center: null,    right: [12, 1] },
    { row: 'P', left: [18, 10], center: null,    right: [9, 1] },
    { row: 'O', left: [25, 18], center: [17, 9], right: [8, 1] },
    { row: 'N', left: [25, 18], center: [17, 9], right: [8, 1] },
    { row: 'M', left: [25, 18], center: [17, 9], right: [8, 1] },
    { row: 'L', left: [18, 13], center: [12, 7], right: [6, 1] }
  ];

  upperRows.forEach((def, idx) => {
    const y = upY0 + idx * R;
    if (def.left) addAngledSide(def.row, def.left[0], def.left[1], 392, y + 6, -13, false, 'Izquierda');
    if (def.center) addDescCenter(def.row, def.center[0], def.center[1], y);
    if (def.right) addAngledSide(def.row, def.right[0], def.right[1], 768, y + 6, 13, true, 'Derecha');
    rowLabels.push({ text: def.row, x: 424, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 736, y, angle: 0 });
  });

  // Side stairs & divider
  const midY = upY0 + upperRows.length * R + 16;
  dividers.push({ x1: 120, y1: midY, x2: 1040, y2: midY });
  boxes.push({ x: 34, y: midY - 120, w: 66, h: 120, label: 'ESC.', size: 10 });
  boxes.push({ x: 1060, y: midY - 120, w: 66, h: 120, label: 'ESC.', size: 10 });

  // Lower block K down to A
  const lowY0 = midY + 46;
  const lowerRows = [
    { row: 'K', left: [32, 23], center: [22, 11], right: [10, 1] },
    { row: 'J', left: [32, 23], center: [22, 11], right: [10, 1] },
    { row: 'I', left: [30, 22], center: [21, 10], right: [9, 1] },
    { row: 'H', left: [30, 22], center: [21, 10], right: [9, 1] },
    { row: 'G', left: [30, 22], center: [21, 10], right: [9, 1] },
    { row: 'F', left: [28, 21], center: [20, 9],  right: [8, 1] },
    { row: 'E', left: [26, 20], center: [19, 8],  right: [7, 1] },
    { row: 'D', left: [26, 20], center: [19, 8],  right: [7, 1] },
    { row: 'C', left: [26, 20], center: [19, 8],  right: null },
    { row: 'B', left: [24, 19], center: [18, 7],  right: [6, 1] },
    { row: 'A', left: [22, 18], center: [17, 6],  right: [5, 1] }
  ];

  lowerRows.forEach((def, idx) => {
    const y = lowY0 + idx * R;
    if (def.left) addAngledSide(def.row, def.left[0], def.left[1], 372, y + 6, -13, false, 'Izquierda');
    if (def.center) addDescCenter(def.row, def.center[0], def.center[1], y);
    if (def.right) addAngledSide(def.row, def.right[0], def.right[1], 788, y + 6, 13, true, 'Derecha');
    rowLabels.push({ text: def.row, x: 400, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 760, y, angle: 0 });
  });

  const stageY = lowY0 + lowerRows.length * R + 32;

  return {
    id: 'tepic',
    name: 'Teatro IMSS Tepic',
    shortName: 'IMSS Tepic',
    city: 'Tepic, Nay.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.34 PM (1).jpeg',
    viewBox: { width: 1160, height: stageY + 95 },
    stage: { x: 260, y: stageY, width: 640, height: 58, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers,
    obstacles: [],
    boxes,
    labels: []
  };
})();
