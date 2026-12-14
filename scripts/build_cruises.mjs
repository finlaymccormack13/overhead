/* Builds the cruise data for the site (site/data/cruises.js):
   1. Sea routes: shortest paths through the hand-made waypoint network in sea_network.mjs.
      Every link is checked against the 1:50m land outline. A link that crosses land is repaired
      automatically by searching for a detour point near its middle so that both halves stay at
      sea (up to two levels deep). Waypoints that fall on land are moved to the nearest sea point.
   2. Sample cruise ships for the live map (made-up, like the sample flights), each on a real
      cruise leg between two ports in the same region.
   3. Sea distances between the ports used by the cruise puzzles.
   Usage: node scripts/build_cruises.mjs */
import { readFileSync, writeFileSync } from 'node:fs';
import * as d3 from 'd3';
import * as topojson from 'topojson-client';
import { PORTS, WAYPOINTS, LINKS, PORT_LINKS } from './sea_network.mjs';

const topo = JSON.parse(readFileSync(new URL('../site/vendor/countries-50m.json', import.meta.url)));
const land = topojson.feature(topo, topo.objects.land);
// Speed up the land test: check only polygons whose bounding box contains the point
const polys = land.features.flatMap(f => f.geometry.type === 'MultiPolygon'
  ? f.geometry.coordinates.map(c => ({ type: 'Polygon', coordinates: c })) : [f.geometry])
  .map(g => ({ g, b: d3.geoBounds(g) }));
const inBox = ([x, y], [[x0, y0], [x1, y1]]) => y >= y0 - 0.01 && y <= y1 + 0.01 && (x0 <= x1 ? x >= x0 - 0.01 && x <= x1 + 0.01 : x >= x0 || x <= x1);
const onLand = p => polys.some(({ g, b }) => inBox(p, b) && d3.geoContains(g, p));
const R = 6371, km = (a, b) => d3.geoDistance(a, b) * R;

const portAt = Object.fromEntries(PORTS.map(p => [p.id, p.at]));
const NEAR_PORT_KM = 12;   // ports sit in harbours and river mouths, so ignore land this close
function clear(a, b, near = []) {
  const n = Math.max(2, Math.ceil(km(a, b) / 3)), f = d3.geoInterpolate(a, b);
  for (let i = 0; i <= n; i++) {
    const p = f(i / n);
    if (near.some(q => km(p, q) < NEAR_PORT_KM)) continue;
    if (onLand(p)) return false;
  }
  return true;
}
function nearestSea(p) {
  for (let r = 3; r <= 60; r += 3) for (let a = 0; a < 360; a += 15) {
    const q = d3.geoDestination ? null : null;
    const lat = p[1] + (r / 111) * Math.cos(a * Math.PI / 180);
    const lon = p[0] + (r / (111 * Math.cos(p[1] * Math.PI / 180))) * Math.sin(a * Math.PI / 180);
    if (!onLand([lon, lat])) return [+lon.toFixed(3), +lat.toFixed(3)];
  }
  return null;
}
// Find a detour point m so that a-m and m-b are both clear (searching rings around the midpoint)
function detour(a, b, near) {
  const mid = d3.geoInterpolate(a, b)(0.5), L = km(a, b);
  let best = null;
  for (let r = 5; r <= Math.max(60, L * 0.6); r += 5) {
    for (let ang = 0; ang < 360; ang += 10) {
      const lat = mid[1] + (r / 111) * Math.cos(ang * Math.PI / 180);
      const lon = mid[0] + (r / (111 * Math.cos(mid[1] * Math.PI / 180))) * Math.sin(ang * Math.PI / 180);
      const m = [lon, lat];
      if (onLand(m)) continue;
      if (clear(a, m, near) && clear(m, b, near)) {
        const extra = km(a, m) + km(m, b) - L;
        if (!best || extra < best.extra) best = { m: [+lon.toFixed(3), +lat.toFixed(3)], extra };
      }
    }
    if (best) return best.m;
  }
  return null;
}
// Two-level repair: a-b becomes a-m-b, or a-m1-m-m2-b
function repair(a, b, near) {
  if (clear(a, b, near)) return [];
  const m = detour(a, b, near);
  if (m) return [m];
  // try splitting at the land-free point nearest the middle and repairing each half
  const mid = nearestSea(d3.geoInterpolate(a, b)(0.5));
  if (!mid) return null;
  const left = repair(a, mid, near), right = repair(mid, b, near);
  if (left === null || right === null) return null;
  return [...left, mid, ...right];
}

// Graph: nodes are waypoints and ports
const node = {};
for (const [k, p] of Object.entries(WAYPOINTS)) {
  node[k] = onLand(p) ? nearestSea(p) : p;
  if (node[k] !== p) console.log(`moved waypoint ${k} off land to ${node[k]}`);
}
for (const p of PORTS) node['P:' + p.id] = p.at;
const adj = {}, add = (a, b, path) => { (adj[a] ||= []).push({ to: b, path }); (adj[b] ||= []).push({ to: a, path: [...path].reverse() }); };
let problems = 0, added = 0;
const linkAll = [...LINKS.map(([a, b]) => [a, b, []]),
  ...Object.entries(PORT_LINKS).flatMap(([p, ws]) => ws.map(w => ['P:' + p, w, [portAt[p]]]))];
for (const [a, b, near] of linkAll) {
  const via = repair(node[a], node[b], near);
  if (via === null) { console.log(`could not route ${a}-${b}`); problems++; continue; }
  added += via.length;
  add(a, b, [node[a], ...via, node[b]]);
}
console.log(`links: ${linkAll.length}, detour points added: ${added}, unroutable: ${problems}`);

// Shortest sea path between two ports (Dijkstra over the network)
function seaRoute(from, to) {
  const start = 'P:' + from, goal = 'P:' + to, dist = { [start]: 0 }, prev = {}, done = new Set();
  while (true) {
    let u = null;
    for (const k in dist) if (!done.has(k) && (u === null || dist[k] < dist[u])) u = k;
    if (u === null) return null;
    if (u === goal) break;
    done.add(u);
    for (const { to: v, path } of adj[u] || []) {
      if (v.startsWith('P:') && v !== goal) continue;   // do not sail through other ports
      let len = 0; for (let i = 1; i < path.length; i++) len += km(path[i - 1], path[i]);
      if (dist[u] + len < (dist[v] ?? Infinity)) { dist[v] = dist[u] + len; prev[v] = { u, path }; }
    }
  }
  const pts = []; let v = goal;
  while (v !== start) { const { u, path } = prev[v]; pts.unshift(...path.slice(1)); v = u; }
  pts.unshift(node[start]);
  // Densify long straight runs so they curve correctly on the map (great-circle steps of <= 150 km)
  const dense = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const n = Math.ceil(km(pts[i - 1], pts[i]) / 150), f = d3.geoInterpolate(pts[i - 1], pts[i]);
    for (let j = 1; j <= n; j++) dense.push(f(j / n).map(x => +x.toFixed(3)));
  }
  return { km: Math.round(dist[goal]), line: dense };
}

// Real cruise legs (port to next port) used for the sample ships on the map
const LEGS = [
  ['SOU', 'LIS'], ['SOU', 'BGO'], ['BGO', 'RKV'], ['DVR', 'CPH'], ['KEL', 'OSL'], ['CPH', 'TLL'], ['HEL', 'TLL'], ['KEL', 'CPH'],
  ['SOU', 'FNC'], ['LIS', 'TCI'], ['FNC', 'TCI'], ['SVG', 'BGO'], ['DVR', 'SVG'],
  ['BCN', 'PMI'], ['BCN', 'MRS'], ['MRS', 'GOA'], ['GOA', 'CVV'], ['CVV', 'NAP'], ['NAP', 'MLA'], ['MLA', 'PIR'], ['PIR', 'JTR'],
  ['PIR', 'KUS'], ['TRS', 'DBV'], ['DBV', 'PIR'], ['MLG', 'BCN'], ['PMI', 'CVV'], ['BCN', 'NAP'], ['NAP', 'DBV'],
  ['MIA', 'NAS'], ['FLL', 'CZM'], ['PCV', 'NAS'], ['GLS', 'CZM'], ['MIA', 'SJU'], ['SJU', 'STT'], ['STT', 'SXM'], ['SXM', 'BGI'],
  ['FLL', 'SXM'], ['MIA', 'CZM'], ['PCV', 'SJU'],
  ['SEA', 'KTN'], ['YVR', 'KTN'], ['KTN', 'SIT'], ['SEA', 'SIT'],
  ['SIN', 'PKL'], ['PKL', 'PEN'], ['PEN', 'HKT'], ['SIN', 'HKT']
];
// Cruise ship sizes for the sample fleet, weighted towards the common mid-size and large ships
const SIZE_MIX = ['small', 'medium', 'medium', 'large', 'large', 'large', 'xl', 'xl', 'huge'];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const routes = {}, ships = [];
for (const [a, b] of LEGS) {
  const r = seaRoute(a, b);
  if (!r) { console.log('no route', a, b); problems++; continue; }
  routes[`${a}-${b}`] = r;
}
let n = 1;
for (const key of Object.keys(routes)) for (let i = 0; i < 2; i++) {
  const [a, b] = key.split('-'), flip = rnd() < 0.5;
  ships.push({ id: 'S' + String(n).padStart(3, '0'), from: flip ? b : a, to: flip ? a : b, route: key, reverse: flip,
    size: SIZE_MIX[Math.floor(rnd() * SIZE_MIX.length)], progress: +rnd().toFixed(3) });
  n++;
}

// Sea distances for the cruise puzzles (from puzzles.json, mode "cruise")
const puzzles = JSON.parse(readFileSync(new URL('../site/data/puzzles.json', import.meta.url))).puzzles;
for (const p of puzzles.filter(p => p.mode === 'cruise')) {
  const key = `${p.from}-${p.to}`;
  if (!routes[key]) { const r = seaRoute(p.from, p.to); if (r) routes[key] = r; else { console.log('no puzzle route', key); problems++; } }
}

// Final check: every stored route clear of land (away from its two ports)
// Any route that still clips land is dropped, with its ships, rather than drawn over land
for (const [key, r] of Object.entries(routes)) {
  const [a, b] = key.split('-'), near = [portAt[a], portAt[b]];
  for (let i = 1; i < r.line.length; i++) if (!clear(r.line[i - 1], r.line[i], near)) {
    console.log('route crosses land, dropped:', key); delete routes[key];
    for (let j = ships.length - 1; j >= 0; j--) if (ships[j].route === key) ships.splice(j, 1);
    break;
  }
}

const out = { ports: PORTS, routes, ships };
writeFileSync(new URL('../site/data/cruises.js', import.meta.url),
  '/* Generated by scripts/build_cruises.mjs. Do not edit by hand. Sample cruise ships (made up)\n' +
  '   on real cruise legs; sea routes follow a waypoint network checked against the coastline. */\n' +
  `(function (root) { const D = ${JSON.stringify(out)};\n  if (typeof module !== 'undefined') module.exports = D; else root.CRUISE_DATA = D;\n})(this);\n`);
console.log(`${Object.keys(routes).length} routes, ${ships.length} sample ships, ${problems} problems`);
