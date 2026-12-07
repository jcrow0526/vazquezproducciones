// Teatro Ignacio de la Llave (Orizaba, Veracruz)
window.VENUES = window.VENUES || {};

window.VENUES.orizaba = (function () {
  const ZONES = {
    vip:   { id: 'vip',   name: 'Zona VIP',   rows: 'Filas A – K (Planta Baja)', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    oro:   { id: 'oro',   name: 'Zona Oro',   rows: 'Filas L – S y Palcos',      color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' },
    plata: { id: 'plata', name: 'Zona Plata', rows: 'Fila T (3er Piso)',         color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
  };

  function getZone(row) {
    if (row === 'T') return 'plata';
    if (['A','B','C','D','E','F','G','H','I','J','K'].includes(row)) return 'vip';
    return 'oro';
  }

  const seats = [];
  const rowLabels = [];
  const labels = [];

  const CX = 600;
  const P = 25;
  const R = 33;
  const S = 21;

  // === PLANTA BAJA (L down to A) ===
  const pbY0 = 365;
  const pbRows = [
    ['L', 2, 4], ['K', 7, 14], ['J', 7, 15], ['I', 9, 19],
    ['H', 11, 22], ['G', 11, 23], ['F', 11, 23], ['E', 11, 23],
    ['D', 10, 21], ['C', 9, 19], ['B', 8, 17], ['A', 7, 15]
  ];

  const aisleHalf = 22;
  pbRows.forEach(([row, leftEnd, rightEnd], idx) => {
    const y = pbY0 + idx * R;
    const zone = getZone(row);
    for (let i = 0; i < leftEnd; i++) {
      const num = i + 1;
      const x = (CX - aisleHalf) - (leftEnd - 1 - i) * P - P / 2;
      seats.push({ id: `ORZ-PB-${row}-${num}`, row, number: String(num), zone, section: 'Planta Baja', x: +x.toFixed(1), y, w: S, h: S, angle: 0 });
    }
    const rCount = rightEnd - leftEnd;
    for (let i = 0; i < rCount; i++) {
      const num = leftEnd + 1 + i;
      const x = (CX + aisleHalf) + i * P + P / 2;
      seats.push({ id: `ORZ-PB-${row}-${num}`, row, number: String(num), zone, section: 'Planta Baja', x: +x.toFixed(1), y, w: S, h: S, angle: 0 });
    }
    rowLabels.push({ text: row, x: (CX - aisleHalf) - leftEnd * P - 14, y, angle: 0 });
    rowLabels.push({ text: row, x: (CX + aisleHalf) + rCount * P + 14, y, angle: 0 });
  });

  // === PALCOS INFERIORES (PB, 1er Piso M, 2do Piso O, 3er Piso Q) ===
  function addPalcoSeats(row, section, coords) {
    coords.forEach(([num, x, y]) => {
      seats.push({ id: `ORZ-${row}-${num}`, row, number: String(num), zone: 'oro', section, x, y, w: 20, h: 20, angle: 0 });
    });
  }
  // Palco PB (left 1-3, right 4-6)
  addPalcoSeats('PB', 'Palco PB Izq.', [[1, 305, 765], [2, 305, 738], [3, 278, 765]]);
  addPalcoSeats('PB', 'Palco PB Der.', [[4, 895, 765], [5, 895, 738], [6, 922, 765]]);
  // Palco 1er piso M (left 1-4, right 5-8)
  addPalcoSeats('M', 'Palco 1er Piso Izq.', [[1, 222, 765], [2, 222, 738], [3, 196, 765], [4, 196, 738]]);
  addPalcoSeats('M', 'Palco 1er Piso Der.', [[5, 978, 765], [6, 978, 738], [7, 1004, 765], [8, 1004, 738]]);
  // Palco 2do piso O (left 1-2, right 3-4)
  addPalcoSeats('O', 'Palco 2do Piso Izq.', [[1, 134, 765], [2, 134, 738]]);
  addPalcoSeats('O', 'Palco 2do Piso Der.', [[3, 1066, 738], [4, 1066, 765]]);
  // Palco 3er piso Q (left 1-2)
  addPalcoSeats('Q', 'Palco 3er Piso Izq.', [[1, 64, 765], [2, 64, 738]]);

  // === HORSESHOE TIERS (1er Piso N, 2do Piso P, 3er Piso R, S, T) ===
  const CY = 580;

  function placeArc(row, nums, radius, startDeg, endDeg, section) {
    const zone = getZone(row);
    nums.forEach((num, i) => {
      const t = nums.length > 1 ? i / (nums.length - 1) : 0.5;
      const deg = startDeg + (endDeg - startDeg) * t;
      const rad = (deg * Math.PI) / 180;
      seats.push({
        id: `ORZ-${row}-${num}`,
        row,
        number: String(num),
        zone,
        section,
        x: +(CX + radius * Math.cos(rad)).toFixed(1),
        y: +(CY + radius * Math.sin(rad)).toFixed(1),
        w: 20,
        h: 20,
        angle: +(deg + 90).toFixed(1)
      });
    });
  }

  function range(a, b) {
    const out = [];
    for (let n = a; n <= b; n++) out.push(n);
    return out;
  }

  // 1er Piso — Fila N (1-47)
  // Left wall (1-8)
  [[1, 212, 665], [2, 212, 636], [3, 236, 636], [4, 236, 608], [5, 212, 580], [6, 236, 580], [7, 236, 552], [8, 236, 524]]
    .forEach(([num, x, y]) => seats.push({ id: `ORZ-N-${num}`, row: 'N', number: String(num), zone: 'oro', section: '1er Piso', x, y, w: 20, h: 20, angle: 0 }));
  // Upper-left arc (9-19)
  placeArc('N', range(9, 19), 348, 206, 248, '1er Piso');
  // Center top (20-25 front, 26-28 back)
  range(20, 25).forEach((num, i) => seats.push({ id: `ORZ-N-${num}`, row: 'N', number: String(num), zone: 'oro', section: '1er Piso', x: CX - 62 + i * 25, y: 248, w: 20, h: 20, angle: 0 }));
  range(26, 28).forEach((num, i) => seats.push({ id: `ORZ-N-${num}`, row: 'N', number: String(num), zone: 'oro', section: '1er Piso', x: CX - 25 + i * 25, y: 222, w: 20, h: 20, angle: 0 }));
  // Upper-right arc (29-40)
  placeArc('N', range(29, 40), 348, 290, 336, '1er Piso');
  // Right wall (41-47)
  [[41, 964, 524], [42, 964, 558], [43, 988, 558], [44, 964, 592], [45, 964, 626], [46, 988, 626], [47, 964, 660]]
    .forEach(([num, x, y]) => seats.push({ id: `ORZ-N-${num}`, row: 'N', number: String(num), zone: 'oro', section: '1er Piso', x, y, w: 20, h: 20, angle: 0 }));
  labels.push({ text: '1er PISO (N)', x: CX, y: 274, size: 11, muted: true });

  // 2do Piso — Fila P (1-38)
  // Left wall (1-9)
  [[1, 148, 636], [2, 124, 610], [3, 148, 610], [4, 148, 582], [5, 148, 554], [6, 148, 526], [7, 148, 498], [8, 148, 470], [9, 124, 470]]
    .forEach(([num, x, y]) => seats.push({ id: `ORZ-P-${num}`, row: 'P', number: String(num), zone: 'oro', section: '2do Piso', x, y, w: 20, h: 20, angle: 0 }));
  placeArc('P', range(10, 19), 420, 206, 250, '2do Piso');
  placeArc('P', range(20, 29), 420, 290, 334, '2do Piso');
  // Right wall (30-38)
  [[30, 1052, 470], [31, 1076, 470], [32, 1052, 498], [33, 1052, 526], [34, 1052, 554], [35, 1052, 582], [36, 1052, 610], [37, 1076, 610], [38, 1052, 636]]
    .forEach(([num, x, y]) => seats.push({ id: `ORZ-P-${num}`, row: 'P', number: String(num), zone: 'oro', section: '2do Piso', x, y, w: 20, h: 20, angle: 0 }));

  // 3er Piso — Fila R (1-44)
  // Left wall (1-11)
  range(1, 11).forEach((num, i) => seats.push({ id: `ORZ-R-${num}`, row: 'R', number: String(num), zone: 'oro', section: '3er Piso', x: 64, y: 650 - i * 24, w: 20, h: 20, angle: 0 }));
  placeArc('R', range(12, 22), 495, 204, 244, '3er Piso');
  placeArc('R', range(23, 33), 495, 296, 336, '3er Piso');
  // Right wall (34-44)
  range(34, 44).forEach((num, i) => seats.push({ id: `ORZ-R-${num}`, row: 'R', number: String(num), zone: 'oro', section: '3er Piso', x: 1136, y: 410 + i * 24, w: 20, h: 20, angle: 0 }));

  // 3er Piso — Fila S (1-19) & Fila T (1-23, Zona Plata)
  placeArc('S', range(1, 19), 478, 245, 295, '3er Piso');
  placeArc('T', range(1, 23), 514, 240, 300, '3er Piso (Plata)');

  rowLabels.push({ text: 'S', x: 382, y: 152, angle: 0 });
  rowLabels.push({ text: 'S', x: 818, y: 152, angle: 0 });
  rowLabels.push({ text: 'T', x: 325, y: 122, angle: 0 });
  rowLabels.push({ text: 'T', x: 875, y: 122, angle: 0 });

  const stageY = 768;

  return {
    id: 'orizaba',
    name: 'Teatro Ignacio de la Llave',
    shortName: 'Ignacio de la Llave (Orizaba)',
    city: 'Orizaba, Ver.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.39 PM.jpeg',
    viewBox: { width: 1200, height: stageY + 90 },
    stage: { x: 375, y: stageY, width: 450, height: 56, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers: [],
    obstacles: [],
    boxes: [],
    labels
  };
})();
