// Teatro Fernando Calderón (Zacatecas)
window.VENUES = window.VENUES || {};

window.VENUES.calderon = (function () {
  const ZONES = {
    vip:   { id: 'vip',   name: 'Zona VIP',   rows: 'Filas B – J',   color: '#a855f7', bg: 'rgba(168, 85, 247, 0.16)' },
    oro:   { id: 'oro',   name: 'Zona Oro',   rows: 'Filas K – V',   color: '#d4af37', bg: 'rgba(212, 175, 55, 0.16)' },
    plata: { id: 'plata', name: 'Zona Plata', rows: 'Filas I – IV',  color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.16)' }
  };

  function getZone(row) {
    if (['I', 'II', 'III', 'IV'].includes(row)) return 'plata';
    if (row >= 'A' && row <= 'J') return 'vip';
    return 'oro';
  }

  const seats = [];
  const rowLabels = [];
  const obstacles = [];
  const labels = [];
  const dividers = [];

  const CX = 540;
  const P = 34;
  const R = 38;
  const S = 28;

  // === GENERAL (Zona Plata, curved arch at top, rows IV down to I) ===
  labels.push({ text: 'GENERAL', x: CX, y: 40, size: 15, pill: true });

  const generalRows = [
    { row: 'IV',  count: 24, y: 105, arc: 44 },
    { row: 'III', count: 23, y: 147, arc: 40 },
    { row: 'II',  count: 21, y: 189, arc: 36 },
    { row: 'I',   count: 21, y: 231, arc: 32 }
  ];

  generalRows.forEach(({ row, count, y, arc }) => {
    const span = (count - 1) * 38;
    const startX = CX - span / 2;
    for (let i = 0; i < count; i++) {
      const t = count > 1 ? (i / (count - 1)) * 2 - 1 : 0; // -1 to 1
      const x = startX + i * 38;
      const yy = y + arc * t * t;
      seats.push({
        id: `GEN-${row}-${i + 1}`,
        row,
        number: String(i + 1),
        zone: 'plata',
        section: 'General',
        x: +x.toFixed(1),
        y: +yy.toFixed(1),
        w: 28,
        h: 32,
        shape: 'oval',
        angle: 0
      });
    }
    rowLabels.push({ text: row, x: +(startX - 32).toFixed(1), y: +(y + arc + 4).toFixed(1), angle: 0 });
    rowLabels.push({ text: row, x: +(startX + span + 32).toFixed(1), y: +(y + arc + 4).toFixed(1), angle: 0 });
  });

  // === LUNETA (Zona Oro, rows V down to N) ===
  labels.push({ text: 'LUNETA', x: CX, y: 318, size: 15, pill: true });

  const lunetaY0 = 372;
  const lunetaRows = [
    { row: 'V', left: null, center: [1, 10], right: null },
    { row: 'U', left: [1, 3, 'wc', 'wc'], center: [4, 14], right: ['wc', 'wc', 15, 17] },
    { row: 'T', left: [1, 6], center: [7, 16], right: [17, 22] },
    { row: 'S', left: [1, 6], center: [7, 15], right: [16, 21] },
    { row: 'R', left: [1, 7], center: [8, 16], right: [17, 23] },
    { row: 'Q', left: [1, 6], center: [7, 14], right: [15, 20] },
    { row: 'P', left: [1, 7], center: [8, 14], right: [15, 21] },
    { row: 'O', left: [1, 8], center: [9, 13], right: [14, 21] },
    { row: 'N', left: [1, 8], center: [9, 14], right: [15, 22] }
  ];

  function expandSpec(spec) {
    if (!spec) return [];
    const out = [];
    let i = 0;
    while (i < spec.length) {
      if (typeof spec[i] === 'number' && typeof spec[i + 1] === 'number') {
        for (let n = spec[i]; n <= spec[i + 1]; n++) out.push(n);
        i += 2;
      } else {
        out.push(spec[i]);
        i += 1;
      }
    }
    return out;
  }

  lunetaRows.forEach((def, idx) => {
    const y = lunetaY0 + idx * R;
    const zone = getZone(def.row);

    // Center block
    const cItems = expandSpec(def.center);
    const cW = (cItems.length - 1) * P;
    const cStart = CX - cW / 2;
    cItems.forEach((num, i) => {
      seats.push({
        id: `LUN-${def.row}-${num}`,
        row: def.row,
        number: String(num),
        zone,
        section: 'Luneta Centro',
        x: +(cStart + i * P).toFixed(1),
        y: +y.toFixed(1),
        w: S,
        h: 30,
        shape: 'oval',
        angle: 0
      });
    });
    rowLabels.push({ text: def.row, x: +(cStart - 24).toFixed(1), y: +y.toFixed(1), angle: 0 });
    rowLabels.push({ text: def.row, x: +(cStart + cW + 24).toFixed(1), y: +y.toFixed(1), angle: 0 });

    // Left block (anchored near x=315, tilted slightly)
    if (def.left) {
      const lItems = expandSpec(def.left);
      const anchorX = 300;
      const angle = -7;
      const rad = (angle * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      lItems.forEach((item, i) => {
        const dist = -(lItems.length - 1 - i) * P;
        const x = anchorX + dist * cos;
        const yy = y + dist * sin;
        if (item === 'wc') {
          obstacles.push({ type: 'wheelchair', x: +x.toFixed(1), y: +yy.toFixed(1), size: 24 });
        } else {
          seats.push({
            id: `LUN-${def.row}-${item}`,
            row: def.row,
            number: String(item),
            zone,
            section: 'Luneta Izquierda',
            x: +x.toFixed(1),
            y: +yy.toFixed(1),
            w: S,
            h: 30,
            shape: 'oval',
            angle: 0
          });
        }
      });
      const leftEnd = -((lItems.length - 1) * P + 26);
      rowLabels.push({ text: def.row, x: +(anchorX + leftEnd * cos).toFixed(1), y: +(y + leftEnd * sin).toFixed(1), angle: 0 });
    }

    // Right block (anchored near x=780, tilted slightly)
    if (def.right) {
      const rItems = expandSpec(def.right);
      const anchorX = 780;
      const angle = 7;
      const rad = (angle * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      rItems.forEach((item, i) => {
        const dist = i * P;
        const x = anchorX + dist * cos;
        const yy = y + dist * sin;
        if (item === 'wc') {
          obstacles.push({ type: 'wheelchair', x: +x.toFixed(1), y: +yy.toFixed(1), size: 24 });
        } else {
          seats.push({
            id: `LUN-${def.row}-${item}`,
            row: def.row,
            number: String(item),
            zone,
            section: 'Luneta Derecha',
            x: +x.toFixed(1),
            y: +yy.toFixed(1),
            w: S,
            h: 30,
            shape: 'oval',
            angle: 0
          });
        }
      });
      const rightEnd = (rItems.length - 1) * P + 26;
      rowLabels.push({ text: def.row, x: +(anchorX + rightEnd * cos).toFixed(1), y: +(y + rightEnd * sin).toFixed(1), angle: 0 });
    }
  });

  // === PLANTA BAJA / ORQUESTA (Rows M down to B, split Left & Right of center aisle) ===
  const orqY0 = lunetaY0 + lunetaRows.length * R + 68;
  dividers.push({ x1: 120, y1: orqY0 - 44, x2: 960, y2: orqY0 - 44 });

  const orqRows = [
    { row: 'M', left: [2, 12], right: [13, 24] },
    { row: 'L', left: [1, 12], right: [13, 24] },
    { row: 'K', left: [1, 4, 'pillar', 5, 10], right: [11, 16, 'pillar', 17, 20] },
    { row: 'J', left: [1, 5, 'pillar', 6, 11], right: [12, 17, 'pillar', 18, 22] },
    { row: 'I', left: [1, 12], right: [13, 24] },
    { row: 'H', left: [1, 12], right: [13, 24] },
    { row: 'G', left: [1, 3, 'pillar', 4, 9], right: [10, 15, 'pillar', 16, 18] },
    { row: 'F', left: [1, 10], right: [11, 20] },
    { row: 'E', left: [1, 8], right: [9, 16] },
    { row: 'D', left: [1, 6], right: [7, 12] },
    { row: 'C', left: [1, 6], right: [7, 12] },
    { row: 'B', left: [1, 6], right: [7, 12] }
  ];

  const aisleHalf = 46;
  orqRows.forEach((def, idx) => {
    const y = orqY0 + idx * R;
    const zone = getZone(def.row);

    // Left side (anchored at CX - aisleHalf, extending leftward)
    const lItems = expandSpec(def.left);
    lItems.forEach((item, i) => {
      const dist = -(lItems.length - 1 - i) * P;
      const x = (CX - aisleHalf) + dist;
      const curveY = y + Math.abs(dist) * 0.045;
      if (item === 'pillar') {
        obstacles.push({ type: 'pillar', x: +x.toFixed(1), y: +curveY.toFixed(1), w: 22, h: 30, label: 'Columna' });
      } else {
        seats.push({
          id: `ORQ-${def.row}-${item}`,
          row: def.row,
          number: String(item),
          zone,
          section: 'Planta Baja Izq.',
          x: +x.toFixed(1),
          y: +curveY.toFixed(1),
          w: S,
          h: 30,
          shape: 'oval',
          angle: 0
        });
      }
    });
    const lLeftX = (CX - aisleHalf) - (lItems.length - 1) * P - 28;
    rowLabels.push({ text: def.row, x: +lLeftX.toFixed(1), y: +(y + ((lItems.length - 1) * P) * 0.045).toFixed(1), angle: 0 });
    rowLabels.push({ text: def.row, x: +(CX - aisleHalf + 22).toFixed(1), y: +y.toFixed(1), angle: 0 });

    // Right side (anchored at CX + aisleHalf, extending rightward)
    const rItems = expandSpec(def.right);
    rItems.forEach((item, i) => {
      const dist = i * P;
      const x = (CX + aisleHalf) + dist;
      const curveY = y + Math.abs(dist) * 0.045;
      if (item === 'pillar') {
        obstacles.push({ type: 'pillar', x: +x.toFixed(1), y: +curveY.toFixed(1), w: 22, h: 30, label: 'Columna' });
      } else {
        seats.push({
          id: `ORQ-${def.row}-${item}`,
          row: def.row,
          number: String(item),
          zone,
          section: 'Planta Baja Der.',
          x: +x.toFixed(1),
          y: +curveY.toFixed(1),
          w: S,
          h: 30,
          shape: 'oval',
          angle: 0
        });
      }
    });
    const rRightX = (CX + aisleHalf) + (rItems.length - 1) * P + 28;
    rowLabels.push({ text: def.row, x: +(CX + aisleHalf - 22).toFixed(1), y: +y.toFixed(1), angle: 0 });
    rowLabels.push({ text: def.row, x: +rRightX.toFixed(1), y: +(y + ((rItems.length - 1) * P) * 0.045).toFixed(1), angle: 0 });
  });

  const stageY = orqY0 + orqRows.length * R + 34;

  return {
    id: 'calderon',
    name: 'Teatro Fernando Calderón',
    shortName: 'Teatro F. Calderón',
    city: 'Zacatecas, Zac.',
    sourceImage: 'assets/WhatsApp Image 2026-12-05 at 6.26.28 PM.jpeg',
    viewBox: { width: 1080, height: stageY + 95 },
    stage: { x: 340, y: stageY, width: 400, height: 54, label: 'ESCENARIO' },
    zones: ZONES,
    seats,
    rowLabels,
    dividers,
    obstacles,
    labels
  };
})();
