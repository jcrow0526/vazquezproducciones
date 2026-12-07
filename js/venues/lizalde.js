// Teatro Enrique Lizalde
window.VENUES = window.VENUES || {};

window.VENUES.lizalde = (function () {
  const ZONES = {
    vip:   { id: 'vip',   name: 'Zona VIP',   rows: 'Filas A – E', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    oro:   { id: 'oro',   name: 'Zona Oro',   rows: 'Filas F – N', color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' },
    plata: { id: 'plata', name: 'Zona Plata', rows: 'Filas O – Q', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
  };

  function getZone(row) {
    if (['O', 'P', 'Q'].includes(row)) return 'plata';
    if (['A', 'B', 'C', 'D', 'E'].includes(row)) return 'vip';
    return 'oro';
  }

  const seats = [];
  const rowLabels = [];
  const obstacles = [];
  const dividers = [];

  const CX = 440;
  const P = 58;
  const R = 48;
  const S = 36;

  // Helper: 10 column slots (idx 0 = leftmost, idx 9 = rightmost)
  const slotX = (idx) => CX - 4.5 * P + idx * P;

  function placeSlots(row, pairs, y, section) {
    const zone = getZone(row);
    pairs.forEach(([num, slot]) => {
      seats.push({
        id: `LIZ-${row}-${num}`,
        row,
        number: String(num),
        zone,
        section,
        x: +slotX(slot).toFixed(1),
        y,
        w: S,
        h: S,
        angle: 0
      });
    });
    rowLabels.push({ text: row, x: slotX(0) - 44, y, angle: 0 });
    rowLabels.push({ text: row, x: slotX(9) + 44, y, angle: 0 });
  }

  // === UPPER BALCONY (Q, P, O) ===
  const upY0 = 60;
  // Q: 9,8,7 [COL] 6,5,4 [COL] 3,2,1
  placeSlots('Q', [[9,0],[8,1],[7,2],[6,4],[5,5],[4,6],[3,8],[2,9],[1,10]], upY0, 'Balcón');
  placeSlots('P', [[9,0],[8,1],[7,2],[6,4],[5,5],[4,6],[3,8],[2,9],[1,10]], upY0 + R, 'Balcón');
  // O: 11..1 continuous across 11 slots
  placeSlots('O', [[11,0],[10,1],[9,2],[8,3],[7,4],[6,5],[5,6],[4,7],[3,8],[2,9],[1,10]], upY0 + 2 * R, 'Balcón');

  // Top Greek columns
  obstacles.push({ type: 'column', x: slotX(3), y: upY0 + 24, w: 32, h: 86 });
  obstacles.push({ type: 'column', x: slotX(7), y: upY0 + 24, w: 32, h: 86 });

  // Divider below O
  const divY = upY0 + 2 * R + 42;
  dividers.push({ x1: 60, y1: divY, x2: 880, y2: divY });

  // === MAIN FLOOR (N down to A) ===
  const mainY0 = divY + 58;
  placeSlots('N', [[6,0],[5,1],[4,4],[3,5],[2,6],[1,9]], mainY0, 'Planta Baja');
  placeSlots('M', [[7,0],[6,1],[5,4],[4,5],[3,6],[2,8],[1,9]], mainY0 + R, 'Planta Baja');
  placeSlots('L', [[7,0],[6,1],[5,4],[4,5],[3,6],[2,8],[1,9]], mainY0 + 2 * R, 'Planta Baja');

  // Lower Greek columns (spanning N..L)
  obstacles.push({ type: 'column', x: slotX(2.6), y: mainY0 + R, w: 34, h: 126 });
  obstacles.push({ type: 'column', x: slotX(7.1), y: mainY0 + R, w: 34, h: 126 });

  // Rows K down to A (10..1)
  const fullRows = ['K', 'J', 'I', 'H', 'G', 'F', 'E', 'D', 'C', 'B', 'A'];
  fullRows.forEach((row, idx) => {
    const y = mainY0 + (3 + idx) * R;
    const pairs = [];
    for (let s = 0; s < 10; s++) pairs.push([10 - s, s]);
    placeSlots(row, pairs, y, 'Planta Baja');
  });

  const stageY = mainY0 + (3 + fullRows.length) * R + 24;

  return {
    id: 'lizalde',
    name: 'Teatro Enrique Lizalde',
    shortName: 'Teatro Enrique Lizalde',
    city: 'CDMX',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.41 PM.jpeg',
    viewBox: { width: 920, height: stageY + 95 },
    stage: { x: 160, y: stageY, width: 600, height: 60, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers,
    obstacles,
    boxes: [],
    labels: []
  };
})();
