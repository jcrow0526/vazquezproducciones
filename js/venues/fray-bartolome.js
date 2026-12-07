// Teatro Fray Bartolomé de las Casas (Cuautitlán Izcalli, Edo. Méx.)
window.VENUES = window.VENUES || {};

window.VENUES.frayBartolome = (function () {
  const ZONES = {
    vip:   { id: 'vip',   name: 'Zona VIP',   rows: 'Asientos 1 – 160',   color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    oro:   { id: 'oro',   name: 'Zona Oro',   rows: 'Asientos 161 – 356', color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' },
    plata: { id: 'plata', name: 'Zona Plata', rows: 'Asientos 357 – 395', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
  };

  function getZone(num) {
    if (num <= 160) return 'vip';
    if (num <= 356) return 'oro';
    return 'plata';
  }

  const seats = [];
  const rowLabels = [];
  const dividers = [];
  const labels = [];

  const CX = 540;
  const P = 34; // seat pitch
  const R = 36; // row pitch
  const S = 29; // seat size

  // Helper for split row (leftCount + center aisle + rightCount)
  function addSplitRow(startNum, leftCount, rightCount, y, aisleGap, section, rowLabel) {
    const halfAisle = aisleGap / 2;
    for (let i = 0; i < leftCount; i++) {
      const num = startNum + i;
      const x = (CX - halfAisle) - (leftCount - 1 - i) * P - P / 2;
      seats.push({
        id: `FB-${num}`,
        row: rowLabel,
        number: String(num),
        zone: getZone(num),
        section,
        x: +x.toFixed(1),
        y: +y.toFixed(1),
        w: S,
        h: S,
        angle: 0
      });
    }
    for (let i = 0; i < rightCount; i++) {
      const num = startNum + leftCount + i;
      const x = (CX + halfAisle) + i * P + P / 2;
      seats.push({
        id: `FB-${num}`,
        row: rowLabel,
        number: String(num),
        zone: getZone(num),
        section,
        x: +x.toFixed(1),
        y: +y.toFixed(1),
        w: S,
        h: S,
        angle: 0
      });
    }
  }

  // === PLANTA BAJA (1 - 200): 10 rows of 10 + 10 ===
  let y = 132;
  for (let r = 0; r < 10; r++) {
    addSplitRow(r * 20 + 1, 10, 10, y, 130, 'Planta Baja', `F${r + 1}`);
    y += R;
  }

  // === ENTRADA SECTION (201 - 260): 3 rows of 10 + 10 ===
  y += 38;
  const entradaStartY = y;
  for (let r = 0; r < 3; r++) {
    addSplitRow(201 + r * 20, 10, 10, y, 130, 'Planta Baja (Entrada)', `F${11 + r}`);
    y += R;
  }
  labels.push({ text: 'ENTRADA', x: CX, y: entradaStartY + R, size: 15, vertical: true, muted: true });

  // === BALCÓN (261 - 356): 4 rows of 12 + 12 ===
  y += 28;
  dividers.push({ x1: 80, y1: y - 14, x2: 1000, y2: y - 14 });
  labels.push({ text: 'BALCÓN', x: CX, y: y + 12, size: 16, pill: true });
  y += 50;
  for (let r = 0; r < 4; r++) {
    addSplitRow(261 + r * 24, 12, 12, y, 64, 'Balcón', `B${r + 1}`);
    y += R;
  }

  // === ZONA PLATA (357 - 395) ===
  y += 32;
  dividers.push({ x1: 80, y1: y - 22, x2: 1000, y2: y - 22 });
  // Row 357-383 (27 seats continuous)
  const pCount = 27;
  const pSpan = (pCount - 1) * P;
  const pStartX = CX - pSpan / 2;
  for (let i = 0; i < pCount; i++) {
    const num = 357 + i;
    seats.push({
      id: `FB-${num}`,
      row: 'P1',
      number: String(num),
      zone: 'plata',
      section: 'Balcón Posterior',
      x: +(pStartX + i * P).toFixed(1),
      y: +y.toFixed(1),
      w: S,
      h: S,
      angle: 0
    });
  }

  // Row 384-389 (6 left) & 390-395 (6 right)
  y += R + 6;
  for (let i = 0; i < 6; i++) {
    const num = 384 + i;
    seats.push({
      id: `FB-${num}`,
      row: 'P2',
      number: String(num),
      zone: 'plata',
      section: 'Balcón Posterior',
      x: +(pStartX + i * P).toFixed(1),
      y: +y.toFixed(1),
      w: S,
      h: S,
      angle: 0
    });
  }
  for (let i = 0; i < 6; i++) {
    const num = 390 + i;
    seats.push({
      id: `FB-${num}`,
      row: 'P2',
      number: String(num),
      zone: 'plata',
      section: 'Balcón Posterior',
      x: +(pStartX + (pCount - 6 + i) * P).toFixed(1),
      y: +y.toFixed(1),
      w: S,
      h: S,
      angle: 0
    });
  }

  return {
    id: 'fray-bartolome',
    name: 'Teatro Fray Bartolomé de las Casas',
    shortName: 'Fray Bartolomé',
    city: 'Cuautitlán Izcalli, Edo. Méx.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.29 PM.jpeg',
    viewBox: { width: 1080, height: y + 70 },
    stage: { x: 240, y: 24, width: 600, height: 60, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers,
    obstacles: [],
    labels
  };
})();
