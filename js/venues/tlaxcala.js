// Teatro IMSS Tlaxcala
window.VENUES = window.VENUES || {};

window.VENUES.tlaxcala = (function () {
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
  const boxes = [];
  const dividers = [];

  const CX = 560;
  const P = 28;
  const R = 38;
  const S = 24;

  function addDesc(row, high, low, rightEdgeX, y, section, prefix) {
    const count = high - low + 1;
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const num = low + i;
      seats.push({
        id: `TLX-${prefix}-${row}-${num}`,
        row,
        number: String(num),
        zone,
        section,
        x: +(rightEdgeX - i * P).toFixed(1),
        y,
        w: S,
        h: S,
        angle: 0
      });
    }
  }

  // Upper rows L down to I around center booth
  const upY0 = 56;
  boxes.push({ x: CX - 135, y: upY0 - 14, w: 270, h: 142, label: 'ACCESO / CABINA ↓', size: 13 });

  const upperRows = [
    { row: 'L', left: [20, 11], right: [10, 1] },
    { row: 'K', left: [20, 11], right: [10, 1] },
    { row: 'J', left: [20, 11], right: [10, 1] },
    { row: 'I', left: [18, 10], right: [9, 1] }
  ];

  upperRows.forEach((def, idx) => {
    const y = upY0 + idx * R;
    addDesc(def.row, def.left[0], def.left[1], 325, y, 'Balcón Izq.', 'L');
    const rCount = def.right[0] - def.right[1] + 1;
    addDesc(def.row, def.right[0], def.right[1], 795 + (rCount - 1) * P, y, 'Balcón Der.', 'R');
    rowLabels.push({ text: def.row, x: 382, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 738, y, angle: 0 });
  });

  const lowY0 = upY0 + upperRows.length * R + 54;
  dividers.push({ x1: 60, y1: lowY0 - 28, x2: 1060, y2: lowY0 - 28 });

  const lowerRows = [
    { row: 'H', left: [26, 26], center: [25, 2], right: [1, 1] },
    { row: 'G', left: [24, 24], center: [23, 2], right: [1, 1] },
    { row: 'F', left: [24, 24], center: [23, 2], right: [1, 1] },
    { row: 'E', left: [25, 24], center: [23, 3], right: [2, 1] },
    { row: 'D', left: [24, 23], center: [22, 3], right: [2, 1] },
    { row: 'C', left: [22, 21], center: [20, 3], right: [2, 1] },
    { row: 'B', left: [23, 21], center: [20, 4], right: [3, 1] },
    { row: 'A', left: [22, 20], center: [19, 4], right: [3, 1] }
  ];

  lowerRows.forEach((def, idx) => {
    const y = lowY0 + idx * R;
    // Left box (anchored at left x = 60)
    const lCount = def.left[0] - def.left[1] + 1;
    addDesc(def.row, def.left[0], def.left[1], 60 + (lCount - 1) * P, y, 'Lateral Izq.', 'L');

    // Center block
    const cCount = def.center[0] - def.center[1] + 1;
    const cRight = CX + ((cCount - 1) * P) / 2;
    addDesc(def.row, def.center[0], def.center[1], cRight, y, 'Centro', 'C');

    // Right box (anchored at right x = 1060)
    addDesc(def.row, def.right[0], def.right[1], 1060, y, 'Lateral Der.', 'R');

    rowLabels.push({ text: def.row, x: 185, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 935, y, angle: 0 });
  });

  const stageY = lowY0 + lowerRows.length * R + 28;

  return {
    id: 'tlaxcala',
    name: 'Teatro IMSS Tlaxcala',
    shortName: 'IMSS Tlaxcala',
    city: 'Tlaxcala, Tlax.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.38 PM.jpeg',
    viewBox: { width: 1120, height: stageY + 90 },
    stage: { x: 280, y: stageY, width: 560, height: 56, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers,
    obstacles: [],
    boxes,
    labels: []
  };
})();
