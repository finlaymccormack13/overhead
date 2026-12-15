/* Daily cruise job: real cruise ships on their published itineraries.

   For each ship in scripts/cruise_ships.json it reads the ship's published cruises for this
   month and next from cruisetimetables.com (a handful of pages a day, two seconds apart,
   identified as this project), works out every port call (arrival and departure), matches the
   ports to the site's port list, and builds a sea route between consecutive calls using the
   same waypoint network and land check as the sample cruises. The site then places each ship
   along its route by the clock: positions are estimated from the schedule, not tracked.

   Checks, because booking sites can keep itineraries that were later cancelled:
   - overlapping cruises on one ship (the same voyage sold from different ports, or a short
     cruise inside a long one) are merged into one timeline of port calls;
   - if a ship would be in two different ports at the same time, the ship is left out;
   - a leg that would need an impossible speed is left out.
   If nothing usable comes back at all, the previous file is kept (the job exits with an error).

   Usage:
     node scripts/update_cruises.mjs                   fetch and rebuild site/data/voyages.json
     node scripts/update_cruises.mjs --raw FILE        use saved itinerary text instead of fetching
*/
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as d3 from 'd3';
import * as topojson from 'topojson-client';
import { WAYPOINTS, LINKS, PORT_LINKS } from './sea_network.mjs';

const require = createRequire(import.meta.url);
const ROOT = new URL('..', import.meta.url);
const OUT = new URL('site/data/voyages.json', ROOT);
const UA = 'Overhead climate outreach site (University of Edinburgh student project; contactus@whatsoverhead.co.uk)';
const WINDOW_BEFORE = 2, WINDOW_AFTER = 45;   // days of schedule kept around today
const MAX_KMH = 48;                            // about 26 knots: faster than any cruise ship sails

/* ---------- Ports ---------- */
const CRUISES = require('../site/data/cruises.js');
const EXTRA = require('../site/data/extra_ports.js');
const PORTS = [...CRUISES.ports.map(p => ({ id: p.id, city: p.city, iso: p.iso, at: p.at })), ...EXTRA];
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
// Names used on itinerary sites -> a city in the port list
const ALIAS = {
  'gran canaria': 'las palmas gran canaria', 'las palmas': 'las palmas gran canaria', 'tenerife': 'santa cruz de tenerife',
  'madeira': 'funchal', 'funchal madeira': 'funchal', 'lanzarote': 'arrecife lanzarote', 'arrecife': 'arrecife lanzarote',
  'fuerteventura': 'puerto del rosario fuerteventura', 'puerto del rosario': 'puerto del rosario fuerteventura', 'la palma': 'la palma',
  'santa cruz de la palma': 'la palma', 'st maarten': 'philipsburg', 'sint maarten': 'philipsburg', 'st lucia': 'castries',
  'st johns': 'st john s', 'antigua': 'st john s', 'st georges': 'st george s', 'grenada': 'st george s',
  'barbados': 'bridgetown', 'st kitts': 'basseterre', 'dominica': 'roseau', 'martinique': 'fort de france',
  'fort de france martinique': 'fort de france', 'pointe a pitre': 'pointe a pitre', 'guadeloupe': 'pointe a pitre',
  'st vincent': 'kingstown', 'port everglades': 'fort lauderdale', 'ft lauderdale': 'fort lauderdale',
  'la coruna': 'a coruna', 'coruna': 'a coruna', 'gdansk': 'gdynia', 'rome': 'civitavecchia rome', 'civitavecchia': 'civitavecchia rome',
  'athens': 'piraeus athens', 'piraeus': 'piraeus athens', 'florence': 'livorno', 'pisa': 'livorno', 'paris': 'le havre',
  'london': 'southampton', 'bruges': 'zeebrugge', 'brugge': 'zeebrugge', 'seville': 'seville', 'cadiz seville': 'cadiz',
  'oslo norway': 'oslo', 'new york city': 'new york', 'manhattan': 'new york', 'brooklyn': 'new york', 'bayonne': 'cape liberty bayonne',
  'camboriu': 'balneario camboriu', 'la gomera': 'san sebastian de la gomera', 'nevis': 'charlestown nevis', 'charlestown': 'charlestown nevis', 'santos sao paulo': 'santos',
  'rio de janeiro': 'rio de janeiro', 'valletta': 'valletta', 'malta': 'valletta', 'mallorca': 'palma', 'palma de mallorca': 'palma'
};
const byCity = new Map();
for (const p of PORTS) {
  const n = norm(p.city), keys = [n, n.replace(/\(.*?\)/g, '').trim(), ...(p.city.match(/\(([^)]+)\)/) || []).slice(1).map(norm)];
  for (const k of keys) if (k && !byCity.has(k)) byCity.set(k, p);
}
function findPort(name) {
  const parts = name.split(',').map(norm).filter(Boolean);
  for (const cand of [parts.join(' '), parts[0], ...parts.slice(1)]) {
    if (!cand) continue;
    const a = ALIAS[cand];
    if (a && byCity.has(a)) return byCity.get(a);
    if (byCity.has(cand)) return byCity.get(cand);
  }
  // Last try: a port whose name contains the first part, or the other way round
  const first = parts[0] || '';
  if (first.length >= 4) for (const [k, p] of byCity) if (k.startsWith(first) || first.startsWith(k)) return p;
  return null;
}

/* ---------- Reading the schedule pages ---------- */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const mon = m => MONTHS.indexOf(m.slice(0, 3).toLowerCase());
const text = html => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
  .replace(/\s+/g, ' ');
const DATE = String.raw`(?:\w{3},?\s+)?(?:(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?,?\s+(\d{4})|([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4}))`;
const ymd = m => m[1] ? [+m[3], mon(m[2]), +m[1]] : [+m[6], mon(m[4]), +m[5]];
// "1530" or "3:30pm" -> [hours, minutes]
function clock(t) {
  if (!t) return null;
  let m = t.match(/^(\d{1,2}):?(\d{2})\s*(am|pm)?$/i);
  if (!m) m = t.match(/^(\d{1,2})\s*(am|pm)$/i) && [null, t.match(/^(\d{1,2})/)[1], '00', t.match(/(am|pm)/i)[1]];
  if (!m) return null;
  let h = +m[1]; const min = +m[2], ap = (m[3] || '').toLowerCase();
  if (ap === 'pm' && h < 12) h += 12; if (ap === 'am' && h === 12) h = 0;
  return h < 24 && min < 60 ? [h, min] : null;
}
/* cruisetimetables.com gives most call times in words ("12 Dec afternoon(+1)early evening",
   "21 Dec early morning-afternoon"). Each phrase becomes a typical clock time for it. */
const WORD_TIMES = { 'early morning': '0600', 'morning': '0800', 'late morning': '1100', 'midday': '1200', 'noon': '1200',
  'early afternoon': '1300', 'afternoon': '1400', 'late afternoon': '1600', 'early evening': '1800', 'evening': '1900',
  'late evening': '2100', 'night': '2200', 'late night': '2300', 'overnight': '2300' };
const wordTimes = s => s.replace(/\b(?:(?:early|late)\s+)?(?:morning|afternoon|evening|night)\b|\bmidday\b|\bnoon\b|\bovernight\b/gi,
  w => WORD_TIMES[w.toLowerCase().replace(/\s+/g, ' ')] || w);
/* One port call, e.g. "Castries, St Lucia (08 Dec 0900-1800)", "(14 Dec d1530)", "(17 Dec a0430)",
   "(Dec 8 9:00am-6:00pm)", "(Dec 14 dep 3:30pm)", "(Dec 23 1700(+1)1800)". */
function parseCall(name, inside, startYear, startMonth) {
  const dm = inside.match(/(\d{1,2})\s+([A-Za-z]{3})|([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})/);
  if (!dm || mon(dm[2] || dm[3]) < 0) return null;
  const day = +(dm[1] || dm[4]), month = mon(dm[2] || dm[3]);
  const year = startYear + (month < startMonth ? 1 : 0);
  const rest = inside.slice(dm.index + dm[0].length).trim();
  const plus = +((rest.match(/\(\+(\d)\)/) || [])[1] || 0);
  const tok = wordTimes(rest).replace(/\(\+\d\)/, '-').replace(/\s+/g, ' ').replace(/\s*-\s*/g, '-');
  let arr = null, dep = null, m;
  if ((m = tok.match(/^(?:a|arr\.?|arrive)\s*([\d:]+\s*(?:am|pm)?)/i))) arr = clock(m[1]);
  else if ((m = tok.match(/^(?:d|dep\.?|depart)\s*([\d:]+\s*(?:am|pm)?)/i))) dep = clock(m[1]);
  else if ((m = tok.match(/^([\d:]+\s*(?:am|pm)?)\s*-+\s*([\d:]+\s*(?:am|pm)?)/i))) { arr = clock(m[1]); dep = clock(m[2]); }
  return { name: name.trim().replace(/^[;,\s]+/, ''), year, month, day, arr, dep, depDays: plus };
}
function parsePage(html, shipName) {
  const t = text(html), out = [];
  const re = new RegExp(String.raw`From\s+${DATE}\s*\(\s*To\s+${DATE}\s*\)`, 'g');
  const heads = [...t.matchAll(re)];
  heads.forEach((h, i) => {
    const block = t.slice(h.index, i + 1 < heads.length ? heads[i + 1].index : t.length);
    const s = ymd(h.slice(0, 7)), e = ymd(h.slice(6, 13));   // ymd reads groups 1-6 of each date
    const shipM = block.match(/Ship\s+(.+?)\s+(?:More details|Cruise Prices|Cruise Itinerary)/);
    if (shipM && norm(shipM[1]) !== norm(shipName) && !norm(shipM[1]).includes(norm(shipName))) return;
    const title = (block.slice(h[0].length).match(/^\s*(.+?)\s+Ship\s/) || [])[1] || '';
    // Notes in brackets with no date in them ("Gdynia (tours to Gdansk)") are not port calls
    const itin = ((block.match(/Cruise Itinerary\s*:\s*(.+?)(?:>>|port loads|$)/) || [])[1] || '').replace(/\((?![^()]*\d)[^()]*\)/g, ' ');
    const calls = [];
    for (const m of itin.matchAll(/([^;()]+?)\s*\(([^()]*?(?:\(\+\d+\)[^()]*)*)\)/g)) {
      const c = parseCall(m[1], m[2], s[0], s[1]); if (c) calls.push(c);
    }
    if (calls.length >= 2) out.push({ title: title.trim(), start: s, end: e, calls });
  });
  return out;
}

/* ---------- Times: port local time -> UTC, from the port's longitude (an estimate) ---------- */
function utc(c, port, which) {
  const t = c[which] || (which === 'arr' ? [8, 0] : [17, 0]);   // no time given: a typical day in port
  const off = Math.round(port.at[0] / 15);
  return Date.UTC(c.year, c.month, c.day + (which === 'dep' ? c.depDays : 0), t[0] - off, t[1]);
}

/* ---------- Sea routes ---------- */
const topo = JSON.parse(readFileSync(new URL('site/vendor/countries-50m.json', ROOT)));
const land = topojson.feature(topo, topo.objects.land);
const polys = land.features.flatMap(f => f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates.map(c => ({ type: 'Polygon', coordinates: c })) : [f.geometry]).map(g => ({ g, b: d3.geoBounds(g) }));
const inBox = ([x, y], [[x0, y0], [x1, y1]]) => y >= y0 - 0.01 && y <= y1 + 0.01 && (x0 <= x1 ? x >= x0 - 0.01 && x <= x1 + 0.01 : x >= x0 || x <= x1);
const onLand = p => polys.some(({ g, b }) => inBox(p, b) && d3.geoContains(g, p));
const R = 6371, km = (a, b) => d3.geoDistance(a, b) * R;
const NEAR_PORT_KM = 15;
function clear(a, b, near = []) {
  const n = Math.max(2, Math.ceil(km(a, b) / 4)), f = d3.geoInterpolate(a, b);
  for (let i = 0; i <= n; i++) {
    const p = f(i / n);
    if (near.some(q => km(p, q) < NEAR_PORT_KM)) continue;
    if (onLand(p)) return false;
  }
  return true;
}
// Extra open-sea waypoints for regions the original network did not need
const MORE_WAYPOINTS = {
  CANARY_NE: [-13.0, 29.6], CANARY_S: [-15.6, 27.3], CANARY_W: [-18.6, 28.2], CAPEVERDE_N: [-23.5, 17.6],
  MOROCCO_W: [-10.5, 32.0], CARIB_E: [-60.2, 14.8], CARIB_SE: [-60.0, 12.4], CARIB_S: [-62.3, 12.3], CARIB_C: [-64.5, 15.5],
  CARIB_W: [-75.0, 16.0], WINDWARD: [-73.8, 19.8], CAYMAN_S: [-81.0, 18.6], ABC_N: [-69.0, 12.9], MONA: [-67.9, 18.2],
  ATL_N: [-35.0, 45.0], ATL_C: [-45.0, 38.0], ATL_SW: [-55.0, 28.0], NY_OFF: [-73.2, 40.1], BERMUDA: [-64.5, 31.5],
  BRAZIL_NE: [-34.4, -7.5], BRAZIL_E: [-37.5, -13.2], ABROLHOS: [-37.8, -18.5], RIO_OFF: [-42.8, -23.4], SANTOS_OFF: [-46.0, -24.5],
  SC_OFF: [-47.8, -27.4], RS_OFF: [-50.0, -31.0], PLATA_N: [-53.0, -34.8], PLATA: [-56.0, -35.4], PATAG_N: [-62.0, -40.5],
  AZORES_E: [-24.5, 37.5], BAY_N: [-6.5, 47.0], IRISH_S: [-6.0, 51.6], CELTIC: [-8.5, 50.5], NSEA_E: [7.5, 54.3],
  ELBE_OFF: [8.3, 54.05], BALTIC_SE: [18.8, 55.0], GDANSK_B: [18.9, 54.65], AEGEAN_N: [24.5, 39.5], LEVANT: [33.5, 34.0]
};
const WP = { ...WAYPOINTS, ...MORE_WAYPOINTS };
const CACHE_DIR = new URL('.cruise-cache/', ROOT);   // kept between runs by the workflow
const graphKey = JSON.stringify([Object.entries(WP), LINKS]);
let GRAPH = null;
function graph() {
  if (GRAPH) return GRAPH;
  const file = new URL('sea_graph.json', CACHE_DIR);
  if (existsSync(file)) { const g = JSON.parse(readFileSync(file)); if (g.key === graphKey) return (GRAPH = g); }
  // Waypoints on land are moved to the nearest sea; then every pair within 1,600 km whose straight
  // line stays at sea is linked (plus the hand-made links of the original network)
  const pts = {};
  for (const [k, p] of Object.entries(WP)) pts[k] = onLand(p) ? nearSea(p) || p : p;
  const edges = new Set(LINKS.map(([a, b]) => a < b ? `${a}|${b}` : `${b}|${a}`));
  const names = Object.keys(pts);
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) {
    const a = pts[names[i]], b = pts[names[j]];
    if (km(a, b) < 1600 && clear(a, b)) edges.add(`${names[i]}|${names[j]}`);
  }
  GRAPH = { key: graphKey, pts, edges: [...edges] };
  mkdirSync(CACHE_DIR, { recursive: true }); writeFileSync(file, JSON.stringify(GRAPH));
  return GRAPH;
}
function nearSea(p) {
  for (let r = 3; r <= 90; r += 3) for (let a = 0; a < 360; a += 15) {
    const lat = p[1] + (r / 111) * Math.cos(a * Math.PI / 180), lon = p[0] + (r / (111 * Math.cos(p[1] * Math.PI / 180))) * Math.sin(a * Math.PI / 180);
    if (!onLand([lon, lat])) return [+lon.toFixed(3), +lat.toFixed(3)];
  }
  return null;
}
const routeCache = new Map();
function seaRoute(pa, pb) {
  const key = pa.id + '>' + pb.id;
  if (routeCache.has(key)) return routeCache.get(key);
  const a = pa.at, b = pb.at, near = [a, b];
  let line = null;
  if (clear(a, b, near)) line = [a, b];
  else {
    const g = graph(), adj = new Map();
    const link = (x, y, w) => { if (!adj.has(x)) adj.set(x, []); adj.get(x).push([y, w]); };
    for (const e of g.edges) { const [x, y] = e.split('|'); const w = km(g.pts[x], g.pts[y]); link(x, y, w); link(y, x, w); }
    // Each port joins at its hand-made waypoints, or at the nearest waypoints it can reach by sea
    for (const [pid, p] of [['A', pa], ['B', pb]]) {
      const fixed = (PORT_LINKS[p.id] || []).filter(w => g.pts[w]);
      const nearest = Object.keys(g.pts).sort((x, y) => km(p.at, g.pts[x]) - km(p.at, g.pts[y]));
      let cands = fixed.length ? fixed : nearest.slice(0, 8).filter(w => km(p.at, g.pts[w]) < 1500 && clear(p.at, g.pts[w], [p.at]));
      // River ports (Hamburg, Seville, Bordeaux...) sit inland of the coastline the land check uses:
      // they join the nearest waypoint directly
      if (!cands.length) cands = nearest.slice(0, 2).filter(w => km(p.at, g.pts[w]) < 200);
      for (const w of cands.slice(0, 4)) { const d = km(p.at, g.pts[w]); link(pid, w, d); link(w, pid, d); }
    }
    // Shortest path (Dijkstra)
    const dist = new Map([['A', 0]]), prev = new Map(), todo = new Set(['A']);
    while (todo.size) {
      let u = null; for (const x of todo) if (u === null || dist.get(x) < dist.get(u)) u = x;
      todo.delete(u); if (u === 'B') break;
      for (const [v, w] of adj.get(u) || []) {
        const nd = dist.get(u) + w;
        if (nd < (dist.has(v) ? dist.get(v) : Infinity)) { dist.set(v, nd); prev.set(v, u); todo.add(v); }
      }
    }
    if (dist.has('B')) {
      const path = ['B']; while (path[0] !== 'A') path.unshift(prev.get(path[0]));
      line = path.map(x => x === 'A' ? a : x === 'B' ? b : g.pts[x]);
    }
  }
  const res = line ? { line: line.map(p => [+p[0].toFixed(3), +p[1].toFixed(3)]), km: Math.round(d3.sum(line.slice(1), (p, i) => km(line[i], p))) } : null;
  routeCache.set(key, res);
  return res;
}

/* ---------- One ship: merge its cruises into one timeline of port calls ---------- */
function buildShip(ship, cruises, now, log) {
  const from = now - WINDOW_BEFORE * 864e5, to = now + WINDOW_AFTER * 864e5;
  const keep = cruises.filter(c => Date.UTC(...c.end) >= from - 864e5 && Date.UTC(...c.start) <= to);
  let calls = [];
  for (const c of keep) for (const k of c.calls) {
    const port = findPort(k.name);
    if (!port) { log.unmatched.add(k.name); continue; }
    calls.push({ port, arr: utc(k, port, 'arr'), dep: utc(k, port, 'dep'), hasArr: !!k.arr, hasDep: !!k.dep });
  }
  // A call with only a departure (the first port) or only an arrival (the last) gets a sensible stay
  for (const c of calls) {
    if (c.hasDep && !c.hasArr) c.arr = c.dep - 6 * 36e5;
    if (c.hasArr && !c.hasDep) c.dep = c.arr + 4 * 36e5;
  }
  calls.sort((x, y) => x.arr - y.arr);
  // The same port within a day (the same voyage listed twice): one call
  const merged = [];
  for (const c of calls) {
    const last = merged[merged.length - 1];
    if (last && last.port.id === c.port.id && c.arr - last.dep < 30 * 36e5) { last.arr = Math.min(last.arr, c.arr); last.dep = Math.max(last.dep, c.dep); }
    else merged.push({ ...c });
  }
  // Two different ports at once: the published schedules contradict each other
  for (let i = 1; i < merged.length; i++) if (merged[i].arr < merged[i - 1].dep - 36e5) {
    log.dropped.push(`${ship.name}: in ${merged[i - 1].port.city} and ${merged[i].port.city} at the same time`);
    return null;
  }
  const legs = [];
  for (let i = 1; i < merged.length; i++) {
    const a = merged[i - 1], b = merged[i];
    if (a.port.id === b.port.id) continue;
    const r = seaRoute(a.port, b.port);
    if (!r) { log.noRoute.add(`${a.port.city} > ${b.port.city}`); continue; }
    // Where no time was published, the estimated arrival (or departure) moves so the leg can be
    // sailed at a normal cruising speed of about 35 km/h (19 knots)
    const need = r.km / 35 * 36e5;
    if (b.arr - a.dep < need) {
      if (!b.hasArr && a.dep + need < b.dep - 36e5) b.arr = a.dep + need;
      else if (!a.hasDep && b.arr - need > a.arr + 36e5) a.dep = b.arr - need;
    }
    const hours = (b.arr - a.dep) / 36e5;
    if (hours <= 0 || r.km / hours > MAX_KMH) { log.dropped.push(`${ship.name}: ${a.port.city} > ${b.port.city} would need ${Math.round(r.km / hours)} km/h`); continue; }
    legs.push({ from: a.port.id, to: b.port.id, dep: new Date(a.dep).toISOString(), arr: new Date(b.arr).toISOString(), km: r.km, line: r.line });
  }
  if (!legs.length) return null;
  const ports = [...new Set(merged.map(c => c.port.id))];
  return {
    name: ship.name, line: ship.line, pax: ship.pax, paxSource: ship.paxSource,
    cruises: keep.map(c => ({ title: c.title, start: new Date(Date.UTC(...c.start)).toISOString().slice(0, 10), end: new Date(Date.UTC(...c.end)).toISOString().slice(0, 10) })),
    calls: merged.map(c => ({ port: c.port.id, arr: new Date(c.arr).toISOString(), dep: new Date(c.dep).toISOString() })),
    legs, ports
  };
}

/* ---------- Main ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function main() {
  const { ships } = JSON.parse(readFileSync(new URL('scripts/cruise_ships.json', ROOT)));
  const args = process.argv.slice(2), rawFile = args[args.indexOf('--raw') + 1];
  const now = Date.now(), log = { unmatched: new Set(), noRoute: new Set(), dropped: [], pages: 0, failed: [] };
  let raw = {};
  if (args.includes('--raw')) raw = JSON.parse(readFileSync(rawFile));
  else {
    const d = new Date(now), months = [[d.getUTCFullYear(), d.getUTCMonth()], [d.getUTCFullYear() + (d.getUTCMonth() === 11 ? 1 : 0), (d.getUTCMonth() + 1) % 12]];
    for (const s of ships) {
      raw[s.name] = [];
      for (const [y, m] of months) {
        const url = `https://www.cruisetimetables.com/cruiseson${s.slug}-${MONTHS[m]}${y}.html`;
        try {
          const r = await fetch(url, { headers: { 'User-Agent': UA } });
          log.pages++;
          if (r.ok) raw[s.name].push(await r.text()); else log.failed.push(`${s.name} ${MONTHS[m]} ${y}: HTTP ${r.status}`);
        } catch (e) { log.failed.push(`${s.name} ${MONTHS[m]} ${y}: ${e.message}`); }
        await sleep(2000);   // polite: one page every two seconds
      }
    }
  }
  const outShips = [];
  for (const s of ships) {
    const cruises = (raw[s.name] || []).flatMap(h => parsePage(h, s.name));
    const built = cruises.length ? buildShip(s, cruises, now, log) : null;
    if (built) outShips.push(built);
    console.log(`${s.name}: ${cruises.length} cruises read, ${built ? built.legs.length + ' legs' : 'not shown'}`);
  }
  if (log.failed.length) console.log('Pages not read:\n  ' + log.failed.join('\n  '));
  if (log.unmatched.size) console.log('Ports not in the port list (skipped):\n  ' + [...log.unmatched].join('\n  '));
  if (log.noRoute.size) console.log('No sea route found:\n  ' + [...log.noRoute].join('\n  '));
  if (log.dropped.length) console.log('Left out:\n  ' + log.dropped.join('\n  '));
  if (!outShips.length) { console.error('No usable cruises: keeping the previous voyages.json'); process.exit(1); }
  writeFileSync(OUT, JSON.stringify({
    generated: new Date(now).toISOString(),
    source: 'Published cruise itineraries (cruisetimetables.com); positions estimated from the schedule',
    ships: outShips
  }));
  console.log(`Wrote ${outShips.length} ships to site/data/voyages.json`);
}
main();
