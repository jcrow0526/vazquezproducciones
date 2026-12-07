// Teatro Stella Inda (IMSS Morelia)
window.VENUES = window.VENUES || {};

window.VENUES.stellaInda = (function () {
  const ZONES = {
    vip:   { id: 'vip',   name: 'Zona VIP',   rows: 'Filas A – H', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    oro:   { id: 'oro',   name: 'Zona Oro',   rows: 'Filas I – O', color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' },
    plata: { id: 'plata', name: 'Zona Plata', rows: 'Fila P',      color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
  };

  function getZone(row) {
    if (row === 'P') return 'plata';
    if (['A','B','C','D','E','F','G','H'].includes(row)) return 'vip';
    return 'oro';
  }

  const seats = [];
  const rowLabels = [];
  const boxes = [];
  const dividers = [];

  const CX = 640;
  const P = 25;
  const R = 32;
  const S = 21;

  function addDesc(row, high, low, rightEdgeX, y, section, prefix) {
    const count = high - low + 1;
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const num = low + i;
      seats.push({
        id: `STI-${prefix}-${row}-${num}`,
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

  // Upper section P down to I
  const upY0 = 56;
  boxes.push({ x: CX - 180, y: upY0 - 12, w: 360, h: 86, label: 'CABINA DE CONTROL', size: 14 });

  const upperRows = [
    { row: 'P', left: [21, 11], center: null,     right: [10, 1] },
    { row: 'O', left: [23, 13], center: null,     right: [12, 1] },
    { row: 'Ñ', left: [24, 13], center: null,     right: [12, 1] },
    { row: 'N', left: [40, 28], center: [27, 14], right: [13, 1] },
    { row: 'M', left: [40, 28], center: [27, 14], right: [13, 1] },
    { row: 'L', left: [39, 27], center: [26, 13], right: [12, 1] },
    { row: 'K', left: [28, 22], center: [21, 8],  right: [7, 1] },
    { row: 'J', left: [28, 22], center: [21, 8],  right: [7, 1] },
    { row: 'I', left: [28, 22], center: [21, 8],  right: [7, 1] }
  ];

  upperRows.forEach((def, idx) => {
    const y = upY0 + idx * R;
    if (def.left) {
      const rightEdge = ['I','J','K'].includes(def.row) ? 280 : 395;
      addDesc(def.row, def.left[0], def.left[1], rightEdge, y, 'Izquierda', 'L');
    }
    if (def.center) {
      const count = def.center[0] - def.center[1] + 1;
      const rightEdge = CX + ((count - 1) * P) / 2;
      addDesc(def.row, def.center[0], def.center[1], rightEdge, y, 'Centro', 'C');
    }
    if (def.right) {
      const count = def.right[0] - def.right[1] + 1;
      const leftEdge = ['I','J','K'].includes(def.row) ? 995 : 885;
      addDesc(def.row, def.right[0], def.right[1], leftEdge + (count - 1) * P, y, 'Derecha', 'R');
    }
    rowLabels.push({ text: def.row, x: 42, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 432, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 848, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 1238, y, angle: 0 });
  });

  const lowY0 = upY0 + upperRows.length * R + 54;
  dividers.push({ x1: 60, y1: lowY0 - 28, x2: 1220, y2: lowY0 - 28 });

  const lowerRows = [
    { row: 'H', left: [32, 24], center: [23, 10], right: [9, 1] },
    { row: 'G', left: [30, 23], center: [22, 9],  right: [8, 1] },
    { row: 'F', left: [29, 23], center: [22, 9],  right: [8, 1] },
    { row: 'E', left: [28, 22], center: [21, 8],  right: [7, 1] },
    { row: 'D', left: [26, 21], center: [20, 7],  right: [6, 1] },
    { row: 'C', left: [24, 20], center: [19, 6],  right: [5, 1] },
    { row: 'B', left: [24, 20], center: [19, 6],  right: [5, 1] },
    { row: 'A', left: [22, 19], center: [18, 5],  right: [4, 1] }
  ];

  lowerRows.forEach((def, idx) => {
    const y = lowY0 + idx * R;
    if (def.left) addDesc(def.row, def.left[0], def.left[1], 395, y, 'Izquierda', 'L');
    if (def.center) {
      const count = def.center[0] - def.center[1] + 1;
      const rightEdge = CX + ((count - 1) * P) / 2;
      addDesc(def.row, def.center[0], def.center[1], rightEdge, y, 'Centro', 'C');
    }
    if (def.right) {
      const count = def.right[0] - def.right[1] + 1;
      addDesc(def.row, def.right[0], def.right[1], 885 + (count - 1) * P, y, 'Derecha', 'R');
    }
    rowLabels.push({ text: def.row, x: 432, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 848, y, angle: 0 });
  });

  const stageY = lowY0 + lowerRows.length * R + 32;

  return {
    id: 'stella-inda',
    name: 'Teatro Stella Inda (IMSS Morelia)',
    shortName: 'Teatro Stella Inda',
    city: 'Morelia, Mich.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.35 PM.jpeg',
    viewBox: { width: 1280, height: stageY + 95 },
    stage: { x: 260, y: stageY, width: 760, height: 58, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers,
    obstacles: [],
    boxes,
    labels: []
  };
})();
