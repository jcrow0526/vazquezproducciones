// Teatro IMSS Mexicali
window.VENUES = window.VENUES || {};

window.VENUES.mexicali = (function () {
  const ZONES = {
    vip:   { id: 'vip',   name: 'Zona VIP',   rows: 'Filas A – F', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    oro:   { id: 'oro',   name: 'Zona Oro',   rows: 'Filas G – M', color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' },
    plata: { id: 'plata', name: 'Zona Plata', rows: 'Fila N',      color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
  };

  function getZone(row) {
    if (row === 'N') return 'plata';
    if (['A','B','C','D','E','F'].includes(row)) return 'vip';
    return 'oro';
  }

  const seats = [];
  const rowLabels = [];
  const obstacles = [];

  const CX = 560;
  const P = 30;
  const R = 36;
  const S = 25;
  const y0 = 60;

  function addAsc(row, items, startX, y, section, prefix) {
    const zone = getZone(row);
    items.forEach((item, i) => {
      const x = startX + i * P;
      if (item === 'wc') {
        obstacles.push({ type: 'wheelchair', x: +x.toFixed(1), y });
      } else {
        seats.push({
          id: `MXL-${prefix}-${row}-${item}`,
          row,
          number: String(item),
          zone,
          section,
          x: +x.toFixed(1),
          y,
          w: S,
          h: S,
          angle: 0
        });
      }
    });
  }

  function range(a, b) {
    const out = [];
    for (let n = a; n <= b; n++) out.push(n);
    return out;
  }

  const rows = [
    { row: 'N', left: null,                 center: range(1, 14),  right: null },
    { row: 'M', left: [1, 2, 'wc', 3],      center: range(1, 14),  right: [4, 5, 'wc'] },
    { row: 'L', left: range(1, 6),          center: range(7, 19),  right: range(20, 25) },
    { row: 'K', left: range(1, 6),          center: range(7, 19),  right: range(20, 25) },
    { row: 'J', left: range(1, 7),          center: range(8, 19),  right: range(20, 26) },
    { row: 'I', left: range(1, 7),          center: range(8, 19),  right: range(20, 26) },
    { row: 'H', left: range(1, 7),          center: range(8, 18),  right: range(19, 25) },
    { row: 'G', left: range(1, 6),          center: range(7, 17),  right: range(18, 24) },
    { row: 'F', left: range(1, 7),          center: range(8, 17),  right: range(18, 24) },
    { row: 'E', left: range(1, 7),          center: range(8, 17),  right: range(18, 24) },
    { row: 'D', left: range(1, 7),          center: range(8, 17),  right: range(18, 24) },
    { row: 'C', left: range(1, 6),          center: range(7, 15),  right: range(16, 21) },
    { row: 'B', left: range(1, 6),          center: range(7, 15),  right: range(16, 21) },
    { row: 'A', left: range(1, 5),          center: range(6, 13),  right: range(14, 18) }
  ];

  rows.forEach((def, idx) => {
    const y = y0 + idx * R;

    if (def.center) {
      const startX = CX - ((def.center.length - 1) * P) / 2;
      addAsc(def.row, def.center, startX, y, 'Centro', 'C');
      if (!def.left) {
        rowLabels.push({ text: def.row, x: startX - 24, y, angle: 0 });
        rowLabels.push({ text: def.row, x: startX + (def.center.length - 1) * P + 24, y, angle: 0 });
      }
    }
    if (def.left) {
      const startX = 290 - (def.left.length - 1) * P;
      addAsc(def.row, def.left, startX, y, 'Izquierda', 'L');
      rowLabels.push({ text: def.row, x: startX - 26, y, angle: 0 });
    }
    if (def.right) {
      const startX = 830;
      addAsc(def.row, def.right, startX, y, 'Derecha', 'R');
      rowLabels.push({ text: def.row, x: startX + (def.right.length - 1) * P + 26, y, angle: 0 });
    }
  });

  const stageY = y0 + rows.length * R + 24;

  return {
    id: 'mexicali',
    name: 'Teatro IMSS Mexicali',
    shortName: 'IMSS Mexicali',
    city: 'Mexicali, B.C.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.33 PM.jpeg',
    viewBox: { width: 1120, height: stageY + 90 },
    stage: { x: 300, y: stageY, width: 520, height: 56, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers: [],
    obstacles,
    boxes: [],
    labels: []
  };
})();
