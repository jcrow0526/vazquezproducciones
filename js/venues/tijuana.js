// Teatro IMSS Tijuana
window.VENUES = window.VENUES || {};

window.VENUES.tijuana = (function () {
  const ZONES = {
    vip:   { id: 'vip',   name: 'Zona VIP',   rows: 'Filas A – E', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    oro:   { id: 'oro',   name: 'Zona Oro',   rows: 'Filas F – J', color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' },
    plata: { id: 'plata', name: 'Zona Plata', rows: 'Fila K',      color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
  };

  function getZone(row) {
    if (row === 'K') return 'plata';
    if (['A','B','C','D','E'].includes(row)) return 'vip';
    return 'oro';
  }

  const seats = [];
  const rowLabels = [];

  const CX = 580;
  const CY = 1120;

  // Continuous curved rows A-E
  const contRows = [
    { row: 'A', count: 22, r: 520, span: 27 },
    { row: 'B', count: 23, r: 562, span: 28 },
    { row: 'C', count: 25, r: 604, span: 29 },
    { row: 'D', count: 27, r: 646, span: 30 },
    { row: 'E', count: 29, r: 688, span: 31 }
  ];

  contRows.forEach(({ row, count, r, span }) => {
    const startDeg = -90 - span;
    const endDeg = -90 + span;
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const deg = startDeg + (endDeg - startDeg) * (i / (count - 1));
      const rad = (deg * Math.PI) / 180;
      seats.push({
        id: `TIJ-${row}-${i + 1}`,
        row,
        number: String(i + 1),
        zone,
        section: 'Planta Baja',
        x: +(CX + r * Math.cos(rad)).toFixed(1),
        y: +(CY + r * Math.sin(rad)).toFixed(1),
        w: 22,
        h: 22,
        angle: +(deg + 90).toFixed(1)
      });
    }
    const lRad = ((startDeg - 3) * Math.PI) / 180;
    const rRad = ((endDeg + 3) * Math.PI) / 180;
    rowLabels.push({ text: row, x: +(CX + r * Math.cos(lRad)).toFixed(1), y: +(CY + r * Math.sin(lRad)).toFixed(1), angle: 0 });
    rowLabels.push({ text: row, x: +(CX + r * Math.cos(rRad)).toFixed(1), y: +(CY + r * Math.sin(rRad)).toFixed(1), angle: 0 });
  });

  // 3-block curved rows F-K
  const splitRows = [
    { row: 'F', r: 745, left: [1, 7],  center: [8, 18],  right: [19, 25] },
    { row: 'G', r: 790, left: [1, 8],  center: [9, 21],  right: [22, 29] },
    { row: 'H', r: 835, left: [1, 8],  center: [9, 21],  right: [22, 29] },
    { row: 'I', r: 880, left: [1, 9],  center: [10, 23], right: [24, 32] },
    { row: 'J', r: 925, left: [1, 9],  center: [10, 23], right: [24, 32] },
    { row: 'K', r: 970, left: [1, 8],  center: [9, 21],  right: [22, 29] }
  ];

  function placeArcSegment(row, a, b, r, startDeg, endDeg, section) {
    const count = b - a + 1;
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const deg = count > 1 ? startDeg + (endDeg - startDeg) * (i / (count - 1)) : (startDeg + endDeg) / 2;
      const rad = (deg * Math.PI) / 180;
      const num = a + i;
      seats.push({
        id: `TIJ-${row}-${num}`,
        row,
        number: String(num),
        zone,
        section,
        x: +(CX + r * Math.cos(rad)).toFixed(1),
        y: +(CY + r * Math.sin(rad)).toFixed(1),
        w: 22,
        h: 22,
        angle: +(deg + 90).toFixed(1)
      });
    }
  }

  splitRows.forEach(({ row, r, left, center, right }) => {
    const cCount = center[1] - center[0] + 1;
    const lCount = left[1] - left[0] + 1;
    const rCount = right[1] - right[0] + 1;
    const degPerSeat = 1.9;
    const gapDeg = 3.2;

    const cHalf = ((cCount - 1) * degPerSeat) / 2;
    const cStart = -90 - cHalf;
    const cEnd = -90 + cHalf;

    const lEnd = cStart - gapDeg;
    const lStart = lEnd - (lCount - 1) * degPerSeat;

    const rStart = cEnd + gapDeg;
    const rEnd = rStart + (rCount - 1) * degPerSeat;

    placeArcSegment(row, left[0], left[1], r, lStart, lEnd, 'Izquierda');
    placeArcSegment(row, center[0], center[1], r, cStart, cEnd, 'Centro');
    placeArcSegment(row, right[0], right[1], r, rStart, rEnd, 'Derecha');

    const lRad = ((lStart - 2.8) * Math.PI) / 180;
    const rRad = ((rEnd + 2.8) * Math.PI) / 180;
    rowLabels.push({ text: row, x: +(CX + r * Math.cos(lRad)).toFixed(1), y: +(CY + r * Math.sin(lRad)).toFixed(1), angle: 0 });
    rowLabels.push({ text: row, x: +(CX + r * Math.cos(rRad)).toFixed(1), y: +(CY + r * Math.sin(rRad)).toFixed(1), angle: 0 });
  });

  const stageY = 665;

  return {
    id: 'tijuana',
    name: 'Teatro IMSS Tijuana',
    shortName: 'IMSS Tijuana',
    city: 'Tijuana, B.C.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.34 PM.jpeg',
    viewBox: { width: 1160, height: stageY + 95 },
    stage: { x: 320, y: stageY, width: 520, height: 56, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers: [],
    obstacles: [],
    boxes: [],
    labels: []
  };
})();
