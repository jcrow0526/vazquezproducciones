// Shared API Client, Theme Manager & 19-Venue Catalog — Vazsquez Producciones
(function (global) {
  const VENUE_CATALOG = [
    { key: 'tejolote',      name: 'Auditorio In Xochitl In Cuicatl (Teatro del Tejolote)', shortName: 'Teatro del Tejolote',     city: 'Ixtapaluca, Edo. Méx.',       zones: [{ id: 'vip', name: 'Zona VIP (A–J)', def: 650 }, { id: 'oro', name: 'Zona Oro (K–Z)', def: 480 }, { id: 'plata', name: 'Zona Plata (AA–CC)', def: 320 }] },
    { key: 'calderon',      name: 'Teatro Fernando Calderón',                              shortName: 'Teatro F. Calderón',      city: 'Zacatecas, Zac.',             zones: [{ id: 'vip', name: 'Zona VIP (B–J)', def: 550 }, { id: 'oro', name: 'Zona Oro (K–V)', def: 420 }, { id: 'plata', name: 'Zona Plata (I–IV)', def: 290 }] },
    { key: 'frayBartolome', name: 'Teatro Fray Bartolomé de las Casas',                    shortName: 'Fray Bartolomé',          city: 'Cuautitlán Izcalli, Edo. Méx.', zones: [{ id: 'vip', name: 'Zona VIP (1–160)', def: 450 }, { id: 'oro', name: 'Zona Oro (161–356)', def: 340 }, { id: 'plata', name: 'Zona Plata (357–395)', def: 230 }] },
    { key: 'aguascalientes',name: 'Teatro IMSS Aguascalientes',                            shortName: 'IMSS Aguascalientes',     city: 'Aguascalientes, Ags.',        zones: [{ id: 'vip', name: 'Zona VIP (A–I)', def: 520 }, { id: 'oro', name: 'Zona Oro (J–P)', def: 390 }, { id: 'plata', name: 'Zona Plata (Q)', def: 260 }] },
    { key: 'morelosImss',   name: 'Teatro Morelos IMSS (Aragón)',                          shortName: 'Teatro Morelos IMSS',     city: 'CDMX (Aragón)',               zones: [{ id: 'vip', name: 'Zona VIP (A–E)', def: 550 }, { id: 'oro', name: 'Zona Oro (F–K)', def: 420 }, { id: 'plata', name: 'Zona Plata (L)', def: 290 }] },
    { key: 'clavijero',     name: 'Teatro Francisco Clavijero',                            shortName: 'Teatro Fco. Clavijero',   city: 'Puerto de Veracruz, Ver.',    zones: [{ id: 'vip', name: 'Zona VIP (A–L)', def: 599 }, { id: 'platea', name: 'Zona Platea (A–H)', def: 499 }, { id: 'palco', name: 'Zona Palco (A–R)', def: 499 }, { id: 'galeria', name: 'Zona Galería (s/n)', def: 399 }] },
    { key: 'carmelita',     name: 'Teatro Carmelita',                                      shortName: 'Teatro Carmelita',        city: 'Cd. del Carmen, Camp.',       zones: [{ id: 'vip', name: 'Zona VIP (A–H)', def: 550 }, { id: 'oro', name: 'Zona Oro (I–X)', def: 420 }, { id: 'plata', name: 'Zona Plata (Y–AA)', def: 290 }] },
    { key: 'sanNicolas',    name: 'Teatro de la Ciudad San Nicolás de los Garza',          shortName: 'San Nicolás (NL)',        city: 'San Nicolás de los Garza, N.L.', zones: [{ id: 'vip', name: 'Zona VIP (A–G)', def: 590 }, { id: 'oro', name: 'Zona Oro (H–P)', def: 450 }, { id: 'plata', name: 'Zona Plata (Q–R)', def: 300 }] },
    { key: 'chaplin',       name: 'Teatro Charles Chaplin',                                shortName: 'Teatro Charles Chaplin',  city: 'Guadalajara, Jal.',           zones: [{ id: 'vip', name: 'Zona VIP (A–H)', def: 520 }, { id: 'oro', name: 'Zona Oro (I–V)', def: 390 }, { id: 'plata', name: 'Zona Plata (W–X)', def: 260 }] },
    { key: 'slp',           name: 'Teatro IMSS San Luis Potosí',                           shortName: 'IMSS San Luis Potosí',    city: 'San Luis Potosí, S.L.P.',     zones: [{ id: 'vip', name: 'Zona VIP (A–E)', def: 500 }, { id: 'oro', name: 'Zona Oro (F–K)', def: 380 }, { id: 'plata', name: 'Zona Plata (L)', def: 250 }] },
    { key: 'mexicali',      name: 'Teatro IMSS Mexicali',                                  shortName: 'IMSS Mexicali',           city: 'Mexicali, B.C.',              zones: [{ id: 'vip', name: 'Zona VIP (A–F)', def: 520 }, { id: 'oro', name: 'Zona Oro (G–M)', def: 390 }, { id: 'plata', name: 'Zona Plata (N)', def: 260 }] },
    { key: 'tijuana',       name: 'Teatro IMSS Tijuana',                                   shortName: 'IMSS Tijuana',            city: 'Tijuana, B.C.',               zones: [{ id: 'vip', name: 'Zona VIP (A–E)', def: 550 }, { id: 'oro', name: 'Zona Oro (F–J)', def: 420 }, { id: 'plata', name: 'Zona Plata (K)', def: 290 }] },
    { key: 'tepic',         name: 'Teatro IMSS Tepic',                                     shortName: 'IMSS Tepic',              city: 'Tepic, Nay.',                 zones: [{ id: 'vip', name: 'Zona VIP (A–G)', def: 490 }, { id: 'oro', name: 'Zona Oro (H–P)', def: 370 }, { id: 'plata', name: 'Zona Plata (Q–R)', def: 240 }] },
    { key: 'stellaInda',    name: 'Teatro Stella Inda (IMSS Morelia)',                     shortName: 'Teatro Stella Inda',      city: 'Morelia, Mich.',              zones: [{ id: 'vip', name: 'Zona VIP (A–H)', def: 520 }, { id: 'oro', name: 'Zona Oro (I–O)', def: 390 }, { id: 'plata', name: 'Zona Plata (P)', def: 260 }] },
    { key: 'saltillo',      name: 'Teatro IMSS Saltillo',                                  shortName: 'IMSS Saltillo',           city: 'Saltillo, Coah.',             zones: [{ id: 'vip', name: 'Zona VIP (A–E)', def: 500 }, { id: 'oro', name: 'Zona Oro (F–K)', def: 380 }, { id: 'plata', name: 'Zona Plata (L)', def: 250 }] },
    { key: 'tlaxcala',      name: 'Teatro IMSS Tlaxcala',                                  shortName: 'IMSS Tlaxcala',           city: 'Tlaxcala, Tlax.',             zones: [{ id: 'vip', name: 'Zona VIP (A–E)', def: 480 }, { id: 'oro', name: 'Zona Oro (F–K)', def: 360 }, { id: 'plata', name: 'Zona Plata (L)', def: 240 }] },
    { key: 'orizaba',       name: 'Teatro Ignacio de la Llave',                            shortName: 'Ignacio de la Llave',     city: 'Orizaba, Ver.',               zones: [{ id: 'vip', name: 'Zona VIP (A–K)', def: 550 }, { id: 'oro', name: 'Zona Oro (L–S)', def: 420 }, { id: 'plata', name: 'Zona Plata (T)', def: 280 }] },
    { key: 'melpomene',     name: 'Teatro Melpómene',                                      shortName: 'Teatro Melpómene',        city: 'Puebla, Pue.',                zones: [{ id: 'vip', name: 'Zona VIP (A–D)', def: 450 }, { id: 'oro', name: 'Zona Oro (E–J)', def: 340 }] },
    { key: 'lizalde',       name: 'Teatro Enrique Lizalde',                                shortName: 'Teatro Enrique Lizalde',  city: 'CDMX',                        zones: [{ id: 'vip', name: 'Zona VIP (A–E)', def: 520 }, { id: 'oro', name: 'Zona Oro (F–N)', def: 390 }, { id: 'plata', name: 'Zona Plata (O–Q)', def: 260 }] }
  ];

  async function api(path, options = {}) {
    const res = await fetch(path, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
      body: options.body && typeof options.body !== 'string' ? JSON.stringify(options.body) : options.body
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Error HTTP ${res.status}`);
    return data;
  }

  function formatMXN(n) {
    return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(Number(n || 0));
  }

  function formatDateES(isoDate) {
    if (!isoDate) return '';
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }

  function initTheme() {
    const MOON_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
    const SUN_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';

    let fab = document.getElementById('vpThemeFab');
    if (!fab && document.body) {
      fab = document.createElement('button');
      fab.id = 'vpThemeFab';
      fab.type = 'button';
      fab.className = 'theme-fab';
      fab.setAttribute('aria-label', 'Cambiar tema visual');
      fab.title = 'Cambiar tema (Blanco y Negro / Oscuro)';
      document.body.appendChild(fab);
    }

    const apply = (theme) => {
      const t = theme === 'mono' ? 'mono' : 'dark';
      document.documentElement.setAttribute('data-theme', t);
      try { localStorage.setItem('vp_theme_v2', t); } catch {}
      if (fab) {
        fab.innerHTML = t === 'mono' ? MOON_SVG : SUN_SVG;
        fab.title = t === 'mono' ? 'Cambiar a estilo teatro oscuro' : 'Cambiar a modo claro';
      }
      document.querySelectorAll('[data-theme-set]').forEach(btn => {
        btn.classList.toggle('is-active', btn.dataset.themeSet === t);
      });
    };

    if (fab) {
      fab.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme');
        apply(cur === 'mono' ? 'dark' : 'mono');
      });
    }
    document.querySelectorAll('[data-theme-set]').forEach(btn => {
      btn.addEventListener('click', () => apply(btn.dataset.themeSet));
    });

    const urlTheme = new URLSearchParams(window.location.search).get('theme');
    const saved = (() => { try { return localStorage.getItem('vp_theme_v2'); } catch { return null; } })();
    apply(urlTheme || saved || 'dark');
  }

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderQrSvg(text, size = 140) {
    if (typeof global.qrcode !== 'function' || !text) return '';
    try {
      const qr = global.qrcode(0, 'M');
      qr.addData(String(text));
      qr.make();
      const raw = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
      return raw.replace('<svg ', `<svg style="width:${size}px;height:${size}px;display:block;background:#fff;border-radius:8px;padding:4px" `);
    } catch {
      return '';
    }
  }

  global.VP = { VENUE_CATALOG, api, formatMXN, formatDateES, initTheme, escHtml, renderQrSvg };
})(window);
