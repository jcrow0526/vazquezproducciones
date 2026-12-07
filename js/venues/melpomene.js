// Teatro Melpómene (Puebla)
window.VENUES = window.VENUES || {};

window.VENUES.melpomene = (function () {
  const ZONES = {
    vip: { id: 'vip', name: 'Zona VIP', rows: 'Filas A – D', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    oro: { id: 'oro', name: 'Zona Oro', rows: 'Filas E – J', color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' }
  };

  function getZone(row) {
    return ['A', 'B', 'C', 'D'].includes(row) ? 'vip' : 'oro';
  }

  const seats = [];
  const rowLabels = [];

  const rows = ['J', 'I', 'H', 'G', 'F', 'E', 'D', 'C', 'B', 'A'];
  const CX = 400;
  const P = 52;
  const R = 52;
  const S = 38;
  const y0 = 64;

  rows.forEach((row, idx) => {
    const y = y0 + idx * R;
    const zone = getZone(row);
    const startX = CX - 5 * P;
    for (let i = 0; i < 11; i++) {
      const num = i + 1;
      seats.push({
        id: `MEL-${row}-${num}`,
        row,
        number: String(num),
        zone,
        section: 'Sala Principal',
        x: startX + i * P,
        y,
        w: S,
        h: S,
        angle: 0
      });
    }
    rowLabels.push({ text: row, x: startX - 42, y, angle: 0 });
    rowLabels.push({ text: row, x: startX + 10 * P + 42, y, angle: 0 });
  });

  const stageY = y0 + rows.length * R + 32;

  return {
    id: 'melpomene',
    name: 'Teatro Melpómene',
    shortName: 'Teatro Melpómene',
    city: 'Puebla, Pue.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.40 PM.jpeg',
    viewBox: { width: 800, height: stageY + 95 },
    stage: { x: 140, y: stageY, width: 520, height: 60, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers: [],
    obstacles: [],
    boxes: [],
    labels: []
  };
})();
