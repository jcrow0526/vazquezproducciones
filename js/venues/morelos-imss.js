// Teatro Morelos IMSS (CDMX, Aragón)
window.VENUES = window.VENUES || {};

window.VENUES.morelosImss = (function () {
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

  const P = 25;
  const R = 30;
  const S = 21;
  const CX = 640;

  function addDescRow(row, high, low, rightEdgeX, y, section, prefix) {
    const count = high - low + 1;
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const num = low + i;
      const x = rightEdgeX - i * P;
      seats.push({
        id: `MOR-${prefix}-${row}-${num}`,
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

  // Top entrances & cabina
  boxes.push({ x: 520, y: 24, w: 240, h: 36, label: 'CABINA', size: 13 });
  labels.push({ text: 'ENTRADA', x: 165, y: 80, size: 11, muted: true });
  labels.push({ text: 'ENTRADA', x: 475, y: 80, size: 11, muted: true });
  labels.push({ text: 'ENTRADA', x: 805, y: 80, size: 11, muted: true });
  labels.push({ text: 'ENTRADA', x: 1115, y: 80, size: 11, muted: true });

  const y0 = 118;
  const rows = [
    { row: 'L', left: [32, 19], center: [[18, 18, -112], [17, 15, 75]], right: [14, 1] },
    { row: 'K', left: [34, 24], center: [23, 12], right: [11, 1] },
    { row: 'J', left: [43, 30], center: [29, 15], right: [14, 1] },
    { row: 'I', left: [42, 29], center: [28, 15], right: [14, 1] },
    { row: 'H', left: [40, 28], center: [27, 14], right: [13, 1] },
    { row: 'G', left: [37, 26], center: [25, 13], right: [12, 1] },
    { row: 'F', left: [37, 26], center: [25, 13], right: [12, 1] },
    { row: 'E', left: [34, 24], center: [23, 12], right: [11, 1] },
    { row: 'D', left: [32, 23], center: [22, 11], right: [10, 1] },
    { row: 'C', left: [31, 22], center: [21, 11], right: [10, 1] },
    { row: 'B', left: [29, 21], center: [20, 10], right: [9, 1] },
    { row: 'A', left: [21, 14], center: [13, 4],  right: [3, 1], wcRight: 5 }
  ];

  rows.forEach((def, idx) => {
    const y = y0 + idx * R;

    // Left block anchored on right edge x = 398
    if (def.left) {
      addDescRow(def.row, def.left[0], def.left[1], 398, y, 'Izquierda', 'L');
    }

    // Center block
    if (def.row === 'L') {
      // Seat 18 on left of cabina gap, 17-15 on right
      addDescRow('L', 18, 18, CX - 80, y, 'Centro', 'C1');
      addDescRow('L', 17, 15, CX + 130, y, 'Centro', 'C2');
    } else if (def.center) {
      const count = def.center[0] - def.center[1] + 1;
      const rightEdge = CX + ((count - 1) * P) / 2;
      addDescRow(def.row, def.center[0], def.center[1], rightEdge, y, 'Centro', 'C');
    }

    // Right block anchored on left edge x = 882
    if (def.right) {
      const count = def.right[0] - def.right[1] + 1;
      const rightEdge = 882 + (count - 1) * P;
      addDescRow(def.row, def.right[0], def.right[1], rightEdge, y, 'Derecha', 'R');
      if (def.wcRight) {
        for (let i = 0; i < def.wcRight; i++) {
          obstacles.push({ type: 'wheelchair', x: rightEdge + 30 + i * 28, y });
        }
      }
    }

    rowLabels.push({ text: def.row, x: 42, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 432, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 848, y, angle: 0 });
    rowLabels.push({ text: def.row, x: 1244, y, angle: 0 });
  });

  const stageY = y0 + rows.length * R + 42;
  labels.push({ text: 'SALIDA DE EMERGENCIA', x: 145, y: stageY - 14, size: 10, muted: true });
  labels.push({ text: 'SALIDA DE EMERGENCIA', x: 1135, y: stageY - 14, size: 10, muted: true });

  return {
    id: 'morelos-imss',
    name: 'Teatro Morelos IMSS (Aragón)',
    shortName: 'Teatro Morelos IMSS',
    city: 'CDMX (Aragón)',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.37 PM (1).jpeg',
    viewBox: { width: 1280, height: stageY + 90 },
    stage: { x: 340, y: stageY, width: 600, height: 56, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers: [],
    obstacles,
    boxes,
    labels
  };
})();
