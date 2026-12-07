// Auditorio In Xochitl In Cuicatl / Teatro del Tejolote (Ixtapaluca, Edo. Méx.)
window.VENUES = window.VENUES || {};

window.VENUES.tejolote = (function () {
  const ZONES = {
    vip:   { id: 'vip',   name: 'Zona VIP',   rows: 'Filas A – J',   color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    oro:   { id: 'oro',   name: 'Zona Oro',   rows: 'Filas K – Z',   color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' },
    plata: { id: 'plata', name: 'Zona Plata', rows: 'Filas AA – CC', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
  };

  function getZone(row) {
    if (['AA', 'BB', 'CC'].includes(row)) return 'plata';
    if (row.length === 1 && row >= 'A' && row <= 'J') return 'vip';
    return 'oro';
  }

  const seats = [];
  const rowLabels = [];
  const dividers = [];

  const P = 25; // seat pitch (x)
  const R = 30; // row pitch (y)
  const S = 21; // seat size
  const CX = 810; // horizontal center of canvas

  // Helper to place a flat centered row
  function addCenterRow(row, startNum, endNum, y, section) {
    const count = endNum - startNum + 1;
    const totalW = count * P;
    const startX = CX - totalW / 2 + P / 2;
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const num = startNum + i;
      seats.push({
        id: `C-${row}-${num}`,
        row,
        number: String(num),
        zone,
        section,
        x: +(startX + i * P).toFixed(1),
        y: +y.toFixed(1),
        w: S,
        h: S,
        angle: 0
      });
    }
    rowLabels.push({ text: row, x: +(startX - 24).toFixed(1), y: +y.toFixed(1), angle: 0 });
    rowLabels.push({ text: row, x: +(startX + (count - 1) * P + 24).toFixed(1), y: +y.toFixed(1), angle: 0 });
  }

  // Helper to place a left-angled row (aligned on its RIGHT edge near the aisle)
  function addLeftRow(row, startNum, endNum, anchorX, anchorY, angleDeg, section) {
    const count = endNum - startNum + 1;
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const num = startNum + i;
      // index from right: -(count - 1 - i)
      const dist = -(count - 1 - i) * P;
      const x = anchorX + dist * cos;
      const y = anchorY + dist * sin;
      seats.push({
        id: `L-${row}-${num}`,
        row,
        number: String(num),
        zone,
        section,
        x: +x.toFixed(1),
        y: +y.toFixed(1),
        w: S,
        h: S,
        angle: angleDeg
      });
    }
    const leftDist = -((count - 1) * P + 24);
    const rightDist = 24;
    rowLabels.push({
      text: row,
      x: +(anchorX + leftDist * cos).toFixed(1),
      y: +(anchorY + leftDist * sin).toFixed(1),
      angle: angleDeg
    });
    rowLabels.push({
      text: row,
      x: +(anchorX + rightDist * cos).toFixed(1),
      y: +(anchorY + rightDist * sin).toFixed(1),
      angle: angleDeg
    });
  }

  // Helper to place a right-angled row (aligned on its LEFT edge near the aisle)
  function addRightRow(row, startNum, endNum, anchorX, anchorY, angleDeg, section) {
    const count = endNum - startNum + 1;
    const rad = (angleDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const zone = getZone(row);
    for (let i = 0; i < count; i++) {
      const num = startNum + i;
      const dist = i * P;
      const x = anchorX + dist * cos;
      const y = anchorY + dist * sin;
      seats.push({
        id: `R-${row}-${num}`,
        row,
        number: String(num),
        zone,
        section,
        x: +x.toFixed(1),
        y: +y.toFixed(1),
        w: S,
        h: S,
        angle: angleDeg
      });
    }
    const leftDist = -24;
    const rightDist = (count - 1) * P + 24;
    rowLabels.push({
      text: row,
      x: +(anchorX + leftDist * cos).toFixed(1),
      y: +(anchorY + leftDist * sin).toFixed(1),
      angle: angleDeg
    });
    rowLabels.push({
      text: row,
      x: +(anchorX + rightDist * cos).toFixed(1),
      y: +(anchorY + rightDist * sin).toFixed(1),
      angle: angleDeg
    });
  }

  // === TOP BLOCK (VIP: A-H sides, A-J center) ===
  const topY0 = 135;
  const leftAnchorX = 485;
  const rightAnchorX = 1135;
  const sideAngle = 6.2;

  const topLeftRows = [
    ['A', 1, 11], ['B', 1, 12], ['C', 1, 13], ['D', 1, 14],
    ['E', 1, 16], ['F', 1, 17], ['G', 1, 18], ['H', 1, 19]
  ];
  topLeftRows.forEach(([r, a, b], idx) => {
    addLeftRow(r, a, b, leftAnchorX, topY0 + idx * R + 22, sideAngle, 'Lateral Izquierda');
  });

  const topCenterRows = [
    ['A', 12, 33], ['B', 13, 34], ['C', 14, 35], ['D', 15, 36],
    ['E', 17, 38], ['F', 18, 39], ['G', 19, 40], ['H', 20, 41],
    ['I', 12, 33], ['J', 13, 34]
  ];
  topCenterRows.forEach(([r, a, b], idx) => {
    addCenterRow(r, a, b, topY0 + idx * R, 'Centro');
  });

  const topRightRows = [
    ['A', 34, 44], ['B', 35, 46], ['C', 36, 48], ['D', 37, 50],
    ['E', 39, 54], ['F', 40, 56], ['G', 41, 58], ['H', 42, 60]
  ];
  topRightRows.forEach(([r, a, b], idx) => {
    addRightRow(r, a, b, rightAnchorX, topY0 + idx * R + 22, -sideAngle, 'Lateral Derecha');
  });

  // Divider below VIP / Top block
  dividers.push({ x1: 535, y1: topY0 + 10 * R + 6, x2: 1085, y2: topY0 + 10 * R + 6 });

  // === MIDDLE BLOCK (I-R sides, K-V center) ===
  const midY0 = topY0 + 10 * R + 56;
  const midLeftRows = [
    ['I', 1, 11], ['J', 1, 12], ['K', 1, 13], ['L', 1, 14], ['M', 1, 15],
    ['N', 1, 16], ['O', 1, 16], ['P', 1, 16], ['Q', 1, 16], ['R', 1, 16]
  ];
  midLeftRows.forEach(([r, a, b], idx) => {
    addLeftRow(r, a, b, leftAnchorX, midY0 + idx * R + 10, sideAngle, 'Lateral Izquierda');
  });

  const midCenterRows = [
    ['K', 14, 35], ['L', 15, 36], ['M', 16, 37], ['N', 17, 38],
    ['O', 17, 38], ['P', 17, 38], ['Q', 17, 38], ['R', 17, 38],
    ['S', 14, 35], ['T', 14, 35], ['U', 14, 35], ['V', 14, 35]
  ];
  midCenterRows.forEach(([r, a, b], idx) => {
    addCenterRow(r, a, b, midY0 + idx * R, 'Centro');
  });

  const midRightRows = [
    ['I', 34, 44], ['J', 35, 46], ['K', 36, 48], ['L', 37, 50], ['M', 38, 52],
    ['N', 39, 54], ['O', 39, 54], ['P', 39, 54], ['Q', 39, 54], ['R', 39, 54]
  ];
  midRightRows.forEach(([r, a, b], idx) => {
    addRightRow(r, a, b, rightAnchorX, midY0 + idx * R + 10, -sideAngle, 'Lateral Derecha');
  });

  // Divider below middle block
  const botDividerY = midY0 + 12 * R + 22;
  dividers.push({ x1: 110, y1: botDividerY - 12, x2: 510, y2: botDividerY + 12 });
  dividers.push({ x1: 510, y1: botDividerY + 12, x2: 1110, y2: botDividerY + 12 });
  dividers.push({ x1: 1110, y1: botDividerY + 12, x2: 1510, y2: botDividerY - 12 });

  // === BOTTOM BLOCK (S-W left, W-CC center, S-X right) ===
  const botY0 = botDividerY + 48;
  const botLeftRows = [
    ['S', 1, 13], ['T', 1, 13], ['U', 1, 13], ['V', 1, 13], ['W', 1, 13]
  ];
  botLeftRows.forEach(([r, a, b], idx) => {
    addLeftRow(r, a, b, leftAnchorX - 25, botY0 + idx * R + 18, sideAngle, 'Lateral Izquierda');
  });

  const botCenterRows = [
    ['W', 14, 34], ['X', 1, 21], ['Y', 1, 21], ['Z', 1, 21],
    ['AA', 1, 21], ['BB', 1, 21], ['CC', 1, 25]
  ];
  botCenterRows.forEach(([r, a, b], idx) => {
    addCenterRow(r, a, b, botY0 + idx * R, 'Centro');
  });

  const botRightRows = [
    ['S', 36, 48], ['T', 36, 48], ['U', 36, 48], ['V', 36, 48], ['W', 35, 47]
  ];
  botRightRows.forEach(([r, a, b], idx) => {
    addRightRow(r, a, b, rightAnchorX + 25, botY0 + idx * R + 18, -sideAngle, 'Lateral Derecha');
  });
  // Row X on bottom right (seats 20-38 per original map, slightly lower)
  addRightRow('X', 20, 38, rightAnchorX + 38, botY0 + 5 * R + 34, -sideAngle, 'Lateral Derecha');

  return {
    id: 'tejolote',
    name: 'Auditorio In Xochitl In Cuicatl (Teatro del Tejolote)',
    shortName: 'Teatro del Tejolote',
    city: 'Ixtapaluca, Edo. Méx.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.27 PM.jpeg',
    viewBox: { width: 1680, height: 1180 },
    stage: { x: 470, y: 24, width: 680, height: 58, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers,
    obstacles: [],
    labels: [
      { text: 'PASILLO CENTRAL', x: CX, y: topY0 + 10 * R + 30, size: 11, muted: true }
    ]
  };
})();
