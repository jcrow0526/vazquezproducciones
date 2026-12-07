// Teatro Charles Chaplin (Guadalajara, Jalisco)
window.VENUES = window.VENUES || {};

window.VENUES.chaplin = (function () {
  const ZONES = {
    vip:   { id: 'vip',   name: 'Zona VIP',   rows: 'Filas A – H', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    oro:   { id: 'oro',   name: 'Zona Oro',   rows: 'Filas I – V', color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' },
    plata: { id: 'plata', name: 'Zona Plata', rows: 'Filas W – X', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
  };

  function getZone(row) {
    if (['W', 'X'].includes(row)) return 'plata';
    if (row >= 'A' && row <= 'H') return 'vip';
    return 'oro';
  }

  const seats = [];
  const rowLabels = [];

  const CX = 540;
  const P = 30;
  const R = 33;
  const S = 25;
  const aisleHalf = 42;
  const y0 = 128;

  const rowsSpec = [
    ['A', 10, 20], ['B', 10, 20], ['C', 10, 20], ['D', 10, 20], ['E', 10, 20], ['F', 10, 20],
    ['G', 11, 22], ['H', 11, 22], ['I', 11, 22], ['J', 11, 22], ['K', 11, 23],
    ['L', 12, 24], ['M', 12, 24], ['N', 12, 24], ['O', 12, 24], ['P', 12, 25],
    ['Q', 13, 26], ['R', 13, 26], ['S', 13, 26], ['T', 13, 26], ['U', 13, 26], ['V', 13, 26], ['W', 13, 26],
    ['X', 14, 28]
  ];

  rowsSpec.forEach(([row, leftEnd, rightEnd], idx) => {
    const y = y0 + idx * R;
    const zone = getZone(row);

    // Left side: 1..leftEnd (anchored to aisle)
    for (let i = 0; i < leftEnd; i++) {
      const num = i + 1;
      const x = (CX - aisleHalf) - (leftEnd - 1 - i) * P - P / 2;
      seats.push({
        id: `CHP-${row}-${num}`,
        row,
        number: String(num),
        zone,
        section: 'Izquierda',
        x: +x.toFixed(1),
        y,
        w: S,
        h: S,
        angle: 0
      });
    }

    // Right side: (leftEnd+1)..rightEnd
    const rightCount = rightEnd - leftEnd;
    for (let i = 0; i < rightCount; i++) {
      const num = leftEnd + 1 + i;
      const x = (CX + aisleHalf) + i * P + P / 2;
      seats.push({
        id: `CHP-${row}-${num}`,
        row,
        number: String(num),
        zone,
        section: 'Derecha',
        x: +x.toFixed(1),
        y,
        w: S,
        h: S,
        angle: 0
      });
    }

    const leftLblX = (CX - aisleHalf) - leftEnd * P - 14;
    const rightLblX = (CX + aisleHalf) + rightCount * P + 14;
    rowLabels.push({ text: row, x: +leftLblX.toFixed(1), y, angle: 0 });
    rowLabels.push({ text: row, x: +rightLblX.toFixed(1), y, angle: 0 });
  });

  const totalH = y0 + rowsSpec.length * R + 40;

  return {
    id: 'chaplin',
    name: 'Teatro Charles Chaplin',
    shortName: 'Teatro Charles Chaplin',
    city: 'Guadalajara, Jal.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.32 PM.jpeg',
    viewBox: { width: 1080, height: totalH },
    stage: { x: 180, y: 24, width: 720, height: 62, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers: [],
    obstacles: [],
    boxes: [],
    labels: []
  };
})();
