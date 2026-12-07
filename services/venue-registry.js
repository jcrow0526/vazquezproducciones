// Authoritative Server-Side Venue Registry (loads all 19 SVG venue definitions)
// Used to validate seat IDs, prevent zone/price spoofing, and enforce General Admission capacity.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const VENUES_DIR = path.join(__dirname, '..', 'js', 'venues');

function loadVenues() {
  const sandbox = { window: { VENUES: {} } };
  vm.createContext(sandbox);

  const files = fs.readdirSync(VENUES_DIR).filter(f => f.endsWith('.js')).sort();
  for (const file of files) {
    const code = fs.readFileSync(path.join(VENUES_DIR, file), 'utf8');
    vm.runInContext(code, sandbox, { filename: file });
  }

  const registry = new Map();
  for (const [key, venue] of Object.entries(sandbox.window.VENUES)) {
    const seatMap = new Map();
    for (const s of (venue.seats || [])) {
      seatMap.set(String(s.id), {
        id: String(s.id),
        row: String(s.row),
        number: String(s.number),
        zone: String(s.zone),
        section: String(s.section || '')
      });
    }
    const generalMap = new Map();
    for (const g of (venue.generalAreas || [])) {
      generalMap.set(String(g.id), {
        id: String(g.id),
        label: String(g.label),
        zone: String(g.zone),
        capacity: Number(g.capacity || 0)
      });
    }
    registry.set(key, {
      key,
      id: venue.id,
      name: venue.name,
      city: venue.city,
      zones: venue.zones || {},
      seatMap,
      generalMap,
      totalNumbered: seatMap.size,
      totalGeneral: Array.from(generalMap.values()).reduce((a, g) => a + g.capacity, 0)
    });
  }
  return registry;
}

const REGISTRY = loadVenues();

function getVenue(venueKey) {
  return REGISTRY.get(venueKey) || null;
}

module.exports = { getVenue, REGISTRY };
