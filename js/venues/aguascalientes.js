// Teatro IMSS Aguascalientes
window.VENUES = window.VENUES || {};

window.VENUES.aguascalientes = (function () {
  const ZONES = {
    vip:   { id: 'vip',   name: 'Zona VIP',   rows: 'Filas A – I', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    oro:   { id: 'oro',   name: 'Zona Oro',   rows: 'Filas J – P', color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' },
    plata: { id: 'plata', name: 'Zona Plata', rows: 'Fila Q',      color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
  };

  function getZone(row) {
    if (row === 'Q') return 'plata';
    if (['A','B','C','D','E','F','G','H','I'].includes(row)) return 'vip';
    return 'oro';
  }

  const seats = [];
  const rowLabels = [];
  const obstacles = [];
  const boxes = [];
  const dividers = [];
  const labels = [];

  const P = 28;
  const R = 32;
  const S = 23;
  const CX = 580;

  // Helper: places numbered seats descending left-to-right (high -> low)
  function addDescRow(row, high, low, rightEdgeX, y, section, prefix) {
    const count = high - low + 1;
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const num = low + i; // right-most is low
      const x = rightEdgeX - i * P;
      seats.push({
        id: `AGS-${prefix}-${row}-${num}`,
        row,
        number: String(num),
        zone,
        section,
        x: +x.toFixed(1),
        y: +y.toFixed(1),
        w: S,
        h: S,
        angle: 0
      });
    }
  }

  // Upper section (Q down to J)
  const upperY0 = 86;
  const upperRows = [
    { row: 'Q', left: [28, 15], center: null,     right: [14, 1] },
    { row: 'P', left: [26, 14], center: null,     right: [13, 1] },
    { row: 'O', left: [26, 14], center: null,     right: [13, 1] },
    { row: 'Ñ', left: [26, 14], center: null,     right: [13, 1] },
    { row: 'N', left: [24, 13], center: null,     right: [12, 1] },
    { row: 'M', left: [35, 24], center: [23, 13], right: [12, 1] },
    { row: 'L', left: [24, 18], center: [17, 8],  right: [7, 1] },
    { row: 'K', left: [24, 18], center: [17, 8],  right: [7, 1] },
    { row: 'J', left: [24, 18], center: [17, 8],  right: [7, 1] }
  ];

  // Cabina sits in center rows Q..N
  boxes.push({ x: CX - 135, y: upperY0 - 12, w: 270, h: 148, label: 'CABINA', size: 15 });
  boxes.push({ x: 90, y: upperY0 + 6 * R - 8, w: 72, h: 86, label: 'ACCESO', size: 10 });
  boxes.push({ x: 998, y: upperY0 + 6 * R - 8, w: 72, h: 86, label: 'ACCESO', size: 10 });

  upperRows.forEach((def, idx) => {
    const y = upperY0 + idx * R;
    // Left block anchored on its right edge at x = 398 (or 340 for J-L)
    if (def.left) {
      const rightEdge = ['J','K','L'].includes(def.row) ? 355 : 410;
      addDescRow(def.row, def.left[0], def.left[1], rightEdge, y, 'Izquierda', 'L');
    }
    if (def.center) {
      const count = def.center[0] - def.center[1] + 1;
      const rightEdge = CX + ((count - 1) * P) / 2;
      addDescRow(def.row, def.center[0], def.center[1], rightEdge, y, 'Centro', 'C');
    }
    if (def.right) {
      const count = def.right[0] - def.right[1] + 1;
      const leftEdge = 755;
      const rightEdge = leftEdge + (count - 1) * P;
      addDescRow(def.row, def.right[0], def.right[1], rightEdge, y, 'Derecha', 'R');
    }
    rowLabels.push({ text: def.row, x: 432, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 730, y, angle: 0 });
  });

  // Divider
  const lowerY0 = upperY0 + upperRows.length * R + 54;
  dividers.push({ x1: 60, y1: lowerY0 - 30, x2: 1100, y2: lowerY0 - 30 });

  // Lower section (I down to A)
  const lowerRows = [
    { row: 'I', left: [28, 22], center: [21, 8], right: [7, 1] },
    { row: 'H', left: [27, 21], center: [20, 8], right: [7, 1] },
    { row: 'G', left: [27, 21], center: [20, 8], right: [7, 1] },
    { row: 'F', left: [26, 20], center: [19, 8], right: [7, 1] },
    { row: 'E', left: [24, 19], center: [18, 7], right: [6, 1] },
    { row: 'D', left: [24, 19], center: [18, 7], right: [6, 1] },
    { row: 'C', left: [23, 18], center: [17, 7], right: [6, 1] },
    { row: 'B', left: null,     center: [17, 7], right: [6, 1], wcLeft: 3 },
    { row: 'A', left: null,     center: [15, 6], right: [5, 1] }
  ];

  lowerRows.forEach((def, idx) => {
    const y = lowerY0 + idx * R;
    if (def.left) {
      addDescRow(def.row, def.left[0], def.left[1], 355, y, 'Izquierda', 'L');
    }
    if (def.wcLeft) {
      for (let i = 0; i < def.wcLeft; i++) {
        obstacles.push({ type: 'wheelchair', x: 245 + i * 44, y });
      }
    }
    if (def.center) {
      const count = def.center[0] - def.center[1] + 1;
      const rightEdge = CX + ((count - 1) * P) / 2;
      addDescRow(def.row, def.center[0], def.center[1], rightEdge, y, 'Centro', 'C');
    }
    if (def.right) {
      const count = def.right[0] - def.right[1] + 1;
      const rightEdge = 755 + (count - 1) * P;
      addDescRow(def.row, def.right[0], def.right[1], rightEdge, y, 'Derecha', 'R');
    }
    rowLabels.push({ text: def.row, x: 382, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 730, y, angle: 0 });
  });

  const stageY = lowerY0 + lowerRows.length * R + 28;
  labels.push({ text: 'SALIDA DE EMERGENCIA', x: 145, y: stageY - 12, size: 10, muted: true });
  labels.push({ text: 'SALIDA DE EMERGENCIA', x: 1015, y: stageY - 12, size: 10, muted: true });

  return {
    id: 'aguascalientes',
    name: 'Teatro IMSS Aguascalientes',
    shortName: 'IMSS Aguascalientes',
    city: 'Aguascalientes, Ags.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.36 PM.jpeg',
    viewBox: { width: 1160, height: stageY + 90 },
    stage: { x: 260, y: stageY, width: 640, height: 56, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers,
    obstacles,
    boxes,
    labels
  };
})();
