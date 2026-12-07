// Teatro de la Ciudad San Nicolás de los Garza (Nuevo León)
window.VENUES = window.VENUES || {};

window.VENUES.sanNicolas = (function () {
  const ZONES = {
    vip:   { id: 'vip',   name: 'Zona VIP',   rows: 'Filas A – G', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    oro:   { id: 'oro',   name: 'Zona Oro',   rows: 'Filas H – P', color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' },
    plata: { id: 'plata', name: 'Zona Plata', rows: 'Filas Q – R', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
  };

  function getZone(row) {
    if (['Q', 'R'].includes(row)) return 'plata';
    if (row >= 'A' && row <= 'G') return 'vip';
    return 'oro';
  }

  const seats = [];
  const rowLabels = [];
  const labels = [];

  const rowsSpec = [
    ['A', 25], ['B', 27], ['C', 29], ['D', 32], ['E', 34], ['F', 37],
    ['G', 39], ['H', 42], ['I', 42], ['J', 47], ['K', 50], ['L', 53],
    ['M', 55], ['N', 57], ['O', 57], ['P', 63], ['Q', 66], ['R', 59]
  ];

  // Fan geometry: center below stage
  const CX = 820;
  const CY = 1240;
  const baseRadius = 560;
  const rowStep = 33;

  rowsSpec.forEach(([row, count], idx) => {
    const r = baseRadius + idx * rowStep;
    const zone = getZone(row);
    // Angular span widens slightly from inner to outer rows
    const halfSpanDeg = 27 + idx * 0.45;
    const startDeg = -90 - halfSpanDeg;
    const endDeg = -90 + halfSpanDeg;
    const seatDiam = count >= 60 ? 19 : 21;

    for (let i = 0; i < count; i++) {
      const t = count > 1 ? i / (count - 1) : 0.5;
      const deg = startDeg + (endDeg - startDeg) * t;
      const rad = (deg * Math.PI) / 180;
      const x = CX + r * Math.cos(rad);
      const y = CY + r * Math.sin(rad);
      seats.push({
        id: `SN-${row}-${i + 1}`,
        row,
        number: String(i + 1),
        zone,
        section: 'Anfiteatro',
        x: +x.toFixed(1),
        y: +y.toFixed(1),
        w: seatDiam,
        h: seatDiam,
        shape: 'circle',
        angle: 0
      });
    }

    // Left and right row labels
    const lRad = ((startDeg - 2.3) * Math.PI) / 180;
    const rRad = ((endDeg + 2.3) * Math.PI) / 180;
    rowLabels.push({ text: row, x: +(CX + r * Math.cos(lRad)).toFixed(1), y: +(CY + r * Math.sin(lRad)).toFixed(1), angle: 0 });
    rowLabels.push({ text: row, x: +(CX + r * Math.cos(rRad)).toFixed(1), y: +(CY + r * Math.sin(rRad)).toFixed(1), angle: 0 });
  });

  labels.push({ text: 'ACCESO', x: 110, y: 150, size: 14, muted: true, angle: -30 });
  labels.push({ text: 'ACCESO', x: 1530, y: 150, size: 14, muted: true, angle: 30 });

  const stageY = 740;

  return {
    id: 'san-nicolas',
    name: 'Teatro de la Ciudad San Nicolás de los Garza',
    shortName: 'San Nicolás (NL)',
    city: 'San Nicolás de los Garza, N.L.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.31 PM.jpeg',
    viewBox: { width: 1640, height: stageY + 100 },
    stage: { x: 520, y: stageY, width: 600, height: 60, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers: [],
    obstacles: [],
    boxes: [],
    labels
  };
})();
