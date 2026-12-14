/* Checks every link of the sea network (and every port connection) against the 1:50m land
   outline: samples each link every 3 km and reports any sample on land. Points within 6 km of a
   port are allowed, because ports sit on the coast. Usage: node scripts/check_sea_network.mjs */
import { readFileSync } from 'node:fs';
import * as d3 from 'd3';
import * as topojson from 'topojson-client';
import { PORTS, WAYPOINTS, LINKS, PORT_LINKS } from './sea_network.mjs';

const topo = JSON.parse(readFileSync(new URL('../site/vendor/countries-50m.json', import.meta.url)));
const land = topojson.feature(topo, topo.objects.land);
const portAt = Object.fromEntries(PORTS.map(p => [p.id, p.at]));

export function landHits(a, b, near = []) {
  const km = d3.geoDistance(a, b) * 6371, n = Math.max(2, Math.ceil(km / 3)), interp = d3.geoInterpolate(a, b), hits = [];
  for (let i = 0; i <= n; i++) {
    const p = interp(i / n);
    if (near.some(q => d3.geoDistance(p, q) * 6371 < 6)) continue;
    if (d3.geoContains(land, p)) hits.push(p.map(v => +v.toFixed(2)));
  }
  return hits;
}

let bad = 0;
for (const [k, p] of Object.entries(WAYPOINTS)) if (d3.geoContains(land, p)) { console.log('waypoint on land:', k, p); bad++; }
for (const [a, b] of LINKS) {
  const h = landHits(WAYPOINTS[a], WAYPOINTS[b]);
  if (h.length) { console.log(`link ${a}-${b}: ${h.length} land points, first ${JSON.stringify(h[0])}`); bad++; }
}
for (const [port, wps] of Object.entries(PORT_LINKS)) for (const w of wps) {
  const h = landHits(portAt[port], WAYPOINTS[w], [portAt[port]]);
  if (h.length) { console.log(`port ${port}-${w}: ${h.length} land points, first ${JSON.stringify(h[0])}`); bad++; }
}
console.log(bad ? `${bad} problems` : 'all links clear of land');
