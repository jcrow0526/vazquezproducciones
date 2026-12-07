// Teatro IMSS Saltillo
window.VENUES = window.VENUES || {};

window.VENUES.saltillo = (function () {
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
  const dividers = [];
  const labels = [];

  const CX = 580;
  const P = 28;
  const R = 40;
  const S = 23;

  function addDescCenter(row, high, low, y, centerOffset = 0, prefix = 'C') {
    const count = high - low + 1;
    const rightEdge = CX + centerOffset + ((count - 1) * P) / 2;
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const num = low + i;
      seats.push({
        id: `SAL-${prefix}-${row}-${num}`,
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

  function addSide(row, high, low, anchorX, y, angleDeg, isRight, section, prefix) {
    const count = high - low + 1;
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const num = high - i;
      const dist = isRight ? i * P : -(count - 1 - i) * P;
      seats.push({
        id: `SAL-${prefix}-${row}-${num}`,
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

  labels.push({ text: 'IZQUIERDA', x: 250, y: 108, size: 12, muted: true });
  labels.push({ text: 'CENTRO', x: CX, y: 108, size: 13, muted: true });
  labels.push({ text: 'DERECHA', x: 910, y: 108, size: 12, muted: true });
  obstacles.push({ type: 'wheelchair', x: 1060, y: 165 });

  // Upper block A-G (near FORO at top)
  const y0 = 148;
  const upperRows = [
    { row: 'A', left: [22, 18], center: [17, 6],  right: [5, 1] },
    { row: 'B', left: [24, 19], center: [18, 7],  right: [6, 1] },
    { row: 'C', left: [24, 19], center: [18, 7],  right: [6, 1] },
    { row: 'D', left: [24, 19], center: [18, 7],  right: [6, 1] },
    { row: 'E', left: [26, 20], center: [19, 8],  right: [7, 1] },
    { row: 'F', left: [26, 20], center: [19, 8],  right: [7, 1] },
    { row: 'G', left: [34, 28], center: [23, 12], right: [7, 1] }
  ];

  upperRows.forEach((def, idx) => {
    const y = y0 + idx * R;
    addSide(def.row, def.left[0], def.left[1], 360, y - 6, 32, false, 'Izquierda', 'L');
    addDescCenter(def.row, def.center[0], def.center[1], y, 0, 'C');
    addSide(def.row, def.right[0], def.right[1], 800, y - 6, -32, true, 'Derecha', 'R');
    rowLabels.push({ text: def.row, x: 394, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 766, y, angle: 0 });
  });

  // Divider below G
  const divY = y0 + upperRows.length * R + 22;
  dividers.push({ x1: 80, y1: divY, x2: 1080, y2: divY });

  // Extra G boxes below pasillo (27-24 left, 11-8 right)
  addSide('G', 27, 24, 345, divY + 38, 22, false, 'Izquierda Post.', 'LP');
  addSide('G', 11, 8, 815, divY + 38, -22, true, 'Derecha Post.', 'RP');

  labels.push({ text: 'ENTRADA', x: CX, y: divY + 46, size: 12, muted: true });

  // Lower block H-L
  const lowY0 = divY + 86;
  const lowerRows = [
    { row: 'H', left: [26, 19], cLeft: [18, 14], cRight: [13, 9],  right: [8, 1] },
    { row: 'I', left: [28, 20], cLeft: [19, 15], cRight: [14, 10], right: [9, 1] },
    { row: 'J', left: [28, 20], cLeft: [19, 15], cRight: [14, 10], right: [9, 1] },
    { row: 'K', left: [20, 11], cLeft: null,     cRight: null,     right: [10, 1] },
    { row: 'L', left: [21, 11], cLeft: null,     cRight: null,     right: [10, 1] }
  ];

  lowerRows.forEach((def, idx) => {
    const y = lowY0 + idx * R;
    addSide(def.row, def.left[0], def.left[1], 365, y + 6, 22, false, 'Izquierda', 'L');
    if (def.cLeft) addDescCenter(def.row, def.cLeft[0], def.cLeft[1], y, -110, 'CL');
    if (def.cRight) addDescCenter(def.row, def.cRight[0], def.cRight[1], y, 110, 'CR');
    addSide(def.row, def.right[0], def.right[1], 795, y + 6, -22, true, 'Derecha', 'R');
    rowLabels.push({ text: def.row, x: 394, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 766, y, angle: 0 });
  });

  // AUDIO booth at bottom center
  boxes.push({ x: CX - 170, y: lowY0 + 3 * R - 6, w: 340, h: 78, label: 'AUDIO', size: 16 });

  const totalH = lowY0 + lowerRows.length * R + 45;

  return {
    id: 'saltillo',
    name: 'Teatro IMSS Saltillo',
    shortName: 'IMSS Saltillo',
    city: 'Saltillo, Coah.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.37 PM.jpeg',
    viewBox: { width: 1160, height: totalH },
    stage: { x: 280, y: 24, width: 600, height: 58, label: 'FORO / ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers,
    obstacles,
    boxes,
    labels
  };
})();
