{
const M = window.MODEL;
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 1) => n.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d });
// A figure described as "at least" is rounded down, never up
const atLeastFmt = (n, d = 1) => fmt(Math.floor(n * 10 ** d + 1e-9) / 10 ** d, d);
const timesFmt = n => atLeastFmt(n, n < 10 ? 1 : 0);
const CAT_COLOUR = { airline: '#dcfce4', cargo: '#8fd3ff', private: '#ff5c72', cruise: '#ffd166', ships: '#5fd3c4', trains: '#c4a7ff', road: '#ffb27a', home: '#7fe0a0', rail: '#b8e986', other: '#8aa894' };
const CAT_NAME = { airline: 'Passenger plane', cargo: 'Cargo plane', private: 'Private plane', cruise: 'Cruise ship', other: 'Unidentified aircraft' };
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/* ---------- Routing ---------- */
const VIEWS = ['map', 'start', 'play', 'act', 'climate', 'about', 'contact', 'privacy'];
const ALIAS = { why: 'about', sources: 'about', cars: 'climate' };   // #why is the About page's old address
// Hashes that open a page partway down it, at a heading of their own
const ANCHORS = { sources: '#sources', cars: '#cars-h' };
// ?embed=cruise: just the live map, cruise ships only (shown in a frame on the Start page)
const EMBED = new URLSearchParams(location.search).get('embed');
let onShowMap = null;   // set once the map exists; redraws labels that could not be measured while hidden
let lastView = null;
function route(e) {
  const hash = location.hash.slice(1), to = ALIAS[hash] || hash, at = ANCHORS[hash] ? hash : to;
  const from = lastView; lastView = to;
  const v = EMBED ? 'map' : VIEWS.includes(to) ? to : 'map';   // the map is what the site opens on
  document.querySelectorAll('[data-view]').forEach(s => { s.hidden = s.dataset.view !== v; });
  document.querySelectorAll('nav a').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + (VIEWS.includes(to) ? at : v) ? 'page' : 'false'));
  if (v === 'map' && onShowMap) onShowMap();
  if (!EMBED) track('/' + (hash === 'sources' ? hash : v), true);
  // Each tab opens at its top, and Sources at its heading
  /* About and Sources are one page, so moving between them is a scroll rather than a tab change.
     Sliding there, and lighting the heading up for a moment, shows that it moved rather than jumped. */
  if (e) {
    const soft = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const anchor = ANCHORS[hash] && $(ANCHORS[hash]);
    if (anchor) {
      // A frame late, so the tab that was just unhidden has been laid out: scrolling to a heading
      // in a section the browser has not measured yet goes nowhere
      requestAnimationFrame(() => {
        anchor.scrollIntoView({ behavior: soft ? 'smooth' : 'auto', block: 'start' });
        if (soft) { anchor.classList.remove('landed'); anchor.offsetWidth; anchor.classList.add('landed'); }
      });
    } else scrollTo({ top: 0, behavior: from === 'about' && soft ? 'smooth' : 'auto' });
  }
}

/* ---------- Infometrics ----------
   Anonymous counts with GoatCounter (no cookies, no personal data), if a site code is set in
   js/config.js. Each tab counts as a page; actions (game played, letter copied, a tool used, how
   someone heard about the site) count as events. Nothing typed into the site is ever sent. */
const CFG = window.SITE_CONFIG || {};
// People can opt out on the Privacy page (or with their browser's Global Privacy Control signal)
const countingOff = () => { try { return localStorage.getItem('overhead-no-count') === '1' || navigator.globalPrivacyControl === true; } catch { return false; } };
function track(path, page) {
  const cfg = window.SITE_CONFIG || {};
  if (!cfg.GOATCOUNTER || EMBED || countingOff()) return;
  const send = () => window.goatcounter.count({ path, title: path, event: !page });
  if (window.goatcounter && window.goatcounter.count) send(); else (window.__gcq = window.__gcq || []).push(send);
}
if (CFG.GOATCOUNTER && !EMBED && !countingOff()) {
  window.goatcounter = { no_onload: true };   // the site counts its own tabs
  const sc = document.createElement('script');
  sc.async = true; sc.src = 'https://gc.zgo.at/count.js';
  sc.dataset.goatcounter = `https://${CFG.GOATCOUNTER}.goatcounter.com/count`;
  sc.onload = () => { (window.__gcq || []).forEach(f => f()); window.__gcq = []; };
  document.head.appendChild(sc);
}
window.addEventListener('hashchange', route);
/* Changing tab: two green blocks slide in from the left and from the right, one passing over the
   other, until they cover the page below the tab bar. The new tab is shown under them, then they
   slide away again in reverse, uncovering it. Off for reduced motion, and in the embedded frames. */
function tabWipe(go) {
  if (EMBED || matchMedia('(prefers-reduced-motion: reduce)').matches || !document.body.animate) return go();
  const bar = document.querySelector('header');
  const wipe = document.createElement('div');
  wipe.className = 'tabwipe'; wipe.setAttribute('aria-hidden', 'true');
  wipe.style.top = (bar ? bar.getBoundingClientRect().bottom : 60) + 'px';
  wipe.innerHTML = '<i class="tw-a"></i><i class="tw-b"></i>';
  document.body.append(wipe);
  const a = wipe.querySelector('.tw-a'), b = wipe.querySelector('.tw-b');
  const ease = 'cubic-bezier(.6,0,.3,1)', IN = 460, GAP = 200, OUT = 460, LAG = 150;
  const move = (el, from, to, delay, dur) => el.animate([{ transform: `translateX(${from})` }, { transform: `translateX(${to})` }],
    { duration: dur, delay, easing: ease, fill: 'both' });   // 'both': off-screen during any delay, held in place after it
  move(a, '-100%', '0%', 0, IN);
  move(b, '100%', '0%', GAP, IN).finished.then(() => {
    go();                                              // the new tab, hidden under the blocks
    // The new tab is drawn while the blocks still cover the screen; the blocks then open over it straight away,
    // so there is no pause on a blank colour and the new tab's own boxes animate in as the blocks leave
    requestAnimationFrame(() => requestAnimationFrame(() => {
      move(b, '0%', '100%', 0, OUT);                  // the right-hand block goes first
      move(a, '0%', '-100%', LAG, OUT).finished.then(() => wipe.remove());
    }));
  });
}
// Any link that changes tab, from the tab bar, the brand or the page itself (the banner, buttons), goes through the wipe
document.addEventListener('click', e => {
  const link = e.target.closest && e.target.closest('a[href^="#"]');
  if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || EMBED) return;
  const href = link.getAttribute('href'), target = ALIAS[href.slice(1)] || href.slice(1);
  const current = ALIAS[location.hash.slice(1)] || location.hash.slice(1);
  if (href === location.hash || !VIEWS.includes(target) || target === current) return;   // same tab: just a jump on the page
  e.preventDefault();
  tabWipe(() => { location.hash = href; });
});
// Arriving at the site (typing the address, a link from elsewhere, a bookmark) always opens the
// live map, whatever tab the address points to; reloading or moving between tabs does not.
// Worked out from how the page was opened, so nothing needs storing on the device.
try {
  const nav = performance.getEntriesByType('navigation')[0];
  const fromHere = document.referrer && new URL(document.referrer).origin === location.origin;
  if (!EMBED && (!nav || nav.type === 'navigate') && !fromHere && location.hash && location.hash !== '#map')
    history.replaceState(null, '', location.pathname + location.search + '#map');
} catch (e) {}
route();

/* ---------- Map ---------- */
/* Map frame in viewBox units. Phones and tablets get a narrower, much taller frame: the map
   fills most of the screen height, and planes and labels come out larger relative to it. */
const MOBILE = matchMedia('(max-width: 820px), (pointer: coarse)').matches;
// Both change with the size of the map's window (see fitFrame)
let W = MOBILE ? 600 : 960;
let H = MOBILE ? Math.round(W * Math.max(1, Math.min(1.7, innerHeight * 0.72 / Math.max(280, Math.min(innerWidth, 820) - 40)))) : 500;
const PLANE_SIZE = MOBILE ? 2.6 : 2;
const svg = d3.select('#map').attr('viewBox', `0 0 ${W} ${H}`);
const root = svg.append('g');
const defs = svg.append('defs');
defs.html(`<filter id="glow-sel" x="-1" y="-1" width="3" height="3"><feMorphology in="SourceAlpha" operator="dilate" radius="0.4" result="d"/><feGaussianBlur in="d" stdDeviation="1.1" result="b"/><feFlood flood-color="#4ade80"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter><filter id="glow" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter><radialGradient id="globe-shade" cx="38%" cy="32%" r="70%"><stop offset="0" stop-color="#2c5a3a"/><stop offset="1" stop-color="#132a1b"/></radialGradient>`);
const gSphere = root.append('path').attr('class', 'sphere');
const gLand = root.append('path').attr('class', 'land');
const gBorders = root.append('path').attr('class', 'borders');
const gAllDots = root.append('path').attr('class', 'alldots').attr('aria-hidden', 'true');
const gAirportDots = root.append('g');
// Layers, bottom to top: the map (canvas), airports and their names, the selected route,
// emissions, ships, then planes. Names sit under the traffic so ships and planes are never hidden.
const gAirports = root.append('g').attr('class', 'airports');
const gRoute = root.append('g');
const gEmit = root.append('g').attr('class', 'emit').attr('aria-hidden', 'true');   // CO2 puffs from the selected plane
const gPlanes = root.append('g');
let projection, path, world, flights = [], selected = null, hovered = null, k = 1;
// The map opens with private jets and cargo planes only; everything else is ticked on.
// The grey "other aircraft" (unidentified, or with no emissions estimate) start switched off
const shown = EMBED === 'cruise' ? { airline: false, cargo: false, private: false, cruise: true, other: false, tones: true, water: true } : EMBED === 'shipping' ? { cargo: true, road: false, home: false, tones: true, water: true } : { airline: false, cargo: true, private: true, cruise: false, other: false, ships: false, trains: false, road: true, contours: true, tones: true, water: true };

const MAX_ZOOM = 1500;   // close enough to read a single street on a flat map
let mode = 'ee', globeBase = 240, spinning = false, minK = 1, mapBox = [0, 0, 960, 500];
// The starting view: the whole map, or on a tall phone frame, zoomed to fill it and centred on Europe
function homeView() {
  if (mode === 'globe' || minK === 1) return d3.zoomIdentity;
  projection.rotate([0, 0]);   // the flat maps wrap east-west, so measure from the unturned map
  const c = projection([10, 48]), [, y0, , y1] = mapBox;
  // Centre on Europe, then slide up or down so no edge of the frame shows past the top or bottom
  const tx = W / 2 - minK * c[0];
  let ty = H / 2 - minK * c[1];
  ty = Math.min(-minK * y0, Math.max(H - minK * y1, ty));
  return d3.zoomIdentity.translate(tx, ty).scale(minK);
}
/* East-west wrapping on the flat maps, as in the daily game. Dragging sideways doesn't slide the
   picture: it turns the projection about the poles, so the world scrolls round without end and
   there is never an edge on the left or right. The zoom keeps its usual transform t (so zooming
   towards the cursor works as before); its horizontal part is turned into that rotation, and the
   map itself is drawn with flatT, which keeps the horizontal translation that leaves the centre
   of the frame fixed. For a point on the equator the two give exactly the same picture. */
let flatT = d3.zoomIdentity, flatPPR = 1;   // flatPPR: map units per radian of longitude, at the equator
const flatHomeX = kk => W / 2 * (1 - kk);
function flatRotation(t) {   // degrees, in [-180, 180)
  const deg = (t.x - flatHomeX(t.k)) / (t.k * flatPPR) * 180 / Math.PI;
  return ((deg + 180) % 360 + 360) % 360 - 180;
}
// The same view, with its horizontal part brought back within one turn of the world
function wrapT(t) {
  const turn = 2 * Math.PI * t.k * flatPPR, n = Math.round((t.x - flatHomeX(t.k)) / turn);
  return n ? d3.zoomIdentity.translate(t.x - n * turn, t.y).scale(t.k) : t;
}
// What the drawing code applies: the zoom on the globe is in the projection itself
function viewT() { return mode === 'globe' ? d3.zoomIdentity : flatT; }
function applyFlat(t) {
  const rot = flatRotation(t);
  if (projection.rotate()[0] !== rot) projection.rotate([rot, 0]);
  flatT = d3.zoomIdentity.translate(flatHomeX(t.k), t.y).scale(t.k);
  k = t.k; root.attr('transform', flatT);
}
const GLOBE_START = [10, -35];  // rotation that centres the globe on Europe and the Atlantic
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
function setProjection(name) {
  mode = name;
  if (name === 'globe') {
    projection = d3.geoOrthographic().fitExtent([[10, 10], [W - 10, H - 10]], { type: 'Sphere' }).rotate(GLOBE_START)
      .clipExtent([[-4, -4], [W + 4, H + 4]]);   // shapes are cut at the window edge, so nothing off screen is drawn
    globeBase = projection.scale();
  } else if (name === 'merc') {
    projection = d3.geoMercator().scale(W / (2 * Math.PI)).translate([W / 2, H > W * 0.6 ? H / 2 + W * 0.07 : H * 0.6]).clipExtent([[0, 0], [W, H]]);
  } else {
    projection = d3.geoEqualEarth().fitExtent([[8, 8], [W - 8, H - 8]], { type: 'Sphere' });
  }
  path = d3.geoPath(projection);
  [['#p-ee', 'ee'], ['#p-merc', 'merc'], ['#p-globe', 'globe']].forEach(([id, n]) => $(id).setAttribute('aria-pressed', name === n));
  gSphere.attr('fill', name === 'globe' ? 'url(#globe-shade)' : null);
  // Globe: dragging rotates and scrolling zooms the globe itself; flat maps pan and zoom the picture
  // Flat maps: you can pan only as far as the edge of the world, and never zoom out past the
  // point where the map fills the frame (on a tall phone frame that starts zoomed in, on Europe)
  if (name === 'globe') { zoom.translateExtent([[-Infinity, -Infinity], [Infinity, Infinity]]).scaleExtent([1, MAX_ZOOM]); minK = 1; }
  else {
    const b = path.bounds({ type: 'Sphere' });
    let x0 = Math.max(0, b[0][0]), y0 = Math.max(0, b[0][1]), x1 = Math.min(W, b[1][0]), y1 = Math.min(H, b[1][1]);
    // Mercator stretches without limit towards the poles: stop at 84°N and 75°S
    if (name === 'merc') { y0 = Math.max(y0, projection([0, 84])[1]); y1 = Math.min(y1, projection([0, -75])[1]); }
    mapBox = [x0, y0, x1, y1];
    // Zooming out always shows the whole world, even on a tall phone frame (the map is framed with room to spare)
    minK = 1;
    // No limit east or west: the map wraps round (see flatRotation)
    zoom.translateExtent(minK === 1 ? [[-Infinity, 0], [Infinity, H]] : [[-Infinity, y0], [Infinity, y1]]).scaleExtent([minK, MAX_ZOOM * minK]);
    flatPPR = projection([180 / Math.PI, 0])[0] - projection([0, 0])[0];
  }
  prevT = d3.zoomIdentity; k = minK; flatT = d3.zoomIdentity; root.attr('transform', null); svg.call(zoom.transform, homeView());
  spinning = name === 'globe' && !reduceMotion; if (spinning) requestAnimationFrame(spin);
  $('#mercnote').hidden = name !== 'merc';
  puffs = []; gEmit.selectAll('*').remove();
  drawBase(); drawPlanes(); drawRoute();
}

/* Coastlines: the 1:110m outline is small and fine for the whole world. Zoomed in past 3x
   it looks blocky, so the 1:50m outline (and country borders) is fetched the first time
   that happens and used from then on. */
let detail = null, detailLoading = false, drawnDetail = false;
// Zoom from which the detailed coastline replaces the light one. Lower is more detail when zoomed out.
const DETAIL_ZOOM = 8;
const CONTOUR_FADE = [25, 70];   // contour lines fade out between these zooms (see drawContours)
// Fetch the detailed coastline once, the first time either map is zoomed in, then redraw
function loadDetail(then) {
  if (detail || detailLoading) return;
  detailLoading = true;
  fetch('vendor/countries-50m.json').then(r => r.json()).then(topo => {
    detail = { land: topojson.feature(topo, topo.objects.land), borders: topojson.mesh(topo, topo.objects.countries, (a, b) => a !== b) };
    // Each island or landmass, and each stretch of border, gets a bounding circle (centre and
    // angular radius) so pieces wholly outside the window can be skipped before projecting
    const circle = (pts) => { const c = d3.geoCentroid({ type: 'MultiPoint', coordinates: pts }); let r = 0; for (const q of pts) r = Math.max(r, d3.geoDistance(c, q)); return { c, r }; };
    const land = detail.land.type === 'FeatureCollection' ? detail.land.features.map(f => f.geometry) : [detail.land.geometry || detail.land];
    detail.landParts = land.flatMap(g => g.type === 'MultiPolygon' ? g.coordinates : g.type === 'Polygon' ? [g.coordinates] : []).map(poly => ({ coords: poly, ...circle(poly[0]) }));
    detail.borderParts = (detail.borders.type === 'MultiLineString' ? detail.borders.coordinates : [detail.borders.coordinates]).map(line => ({ coords: line, ...circle(line) }));
    detail.countries = splitCountries(topo, circle);
    const lines = coastLines(topo); detail.coast = { type: 'MultiLineString', coordinates: lines }; detail.coastParts = lines.map(l => ({ coords: l, ...circle(l) }));
    then(); if (gameMapArgs) drawGameMap(...gameMapArgs);
  });
}
/* The part of the globe inside the window, as a circle on the globe: its centre (the point under
   the middle of the window) and angular radius. Anything outside it is not drawn at all. */
function viewCircle() {
  if (mode !== 'globe') return null;
  const s = projection.scale(), half = Math.hypot(W, H) / 2, c = projection.invert([W / 2, H / 2]);
  return { c, r: half >= s ? Math.PI / 2 : Math.asin(half / s), s };
}
// pad is in screen units, for things drawn beside a point (labels)
/* Fast version for the thousands of airports checked every frame: each place gets a 3D unit
   vector once, and "is it in the window?" becomes one dot product against the view centre,
   instead of a great-circle distance (several sines and cosines) per airport per frame. */
const unitVec = (lon, lat) => { const l = lon * Math.PI / 180, p = lat * Math.PI / 180, c = Math.cos(p); return [c * Math.cos(l), c * Math.sin(l), Math.sin(p)]; };
function viewTest(vc, pad = 0) {
  if (!vc) return () => true;
  const [x, y, z] = unitVec(vc.c[0], vc.c[1]), lim = Math.cos(Math.min(Math.PI / 2 - 0.01, vc.r + pad / vc.s));
  return o => { const v = o._v || (o._v = unitVec(o.lon, o.lat)); return v[0] * x + v[1] * y + v[2] * z > lim; };
}
function inView(ll, vc, pad = 0) {
  if (!vc) return true;
  return d3.geoDistance(ll, vc.c) < Math.min(Math.PI / 2 - 0.01, vc.r + pad / vc.s);
}
function zoomLevel() { return mode === 'globe' ? projection.scale() / globeBase : k; }
let gesturing = false;   // a drag or zoom is under way
// The picture is drawn at one pixel per CSS pixel while it is moving, and at full sharpness when it settles
// Pixel art: every map canvas is drawn at half a CSS pixel per map pixel, so each map pixel is a 2 px square
const renderDpr = () => 0.5;
const labelDpr = () => Math.min(2, devicePixelRatio || 1);   // place names are drawn at full resolution
// Whether the map is on screen at all: nothing is spun or redrawn while it is hidden
let mapShown = true;
new IntersectionObserver(es => { mapShown = es[0].isIntersecting; if (mapShown && spinning) requestAnimationFrame(spin); }).observe($('#view-map'));
function drawBase(skipLabels) {
  const zl = zoomLevel();
  if (zl > DETAIL_ZOOM) loadDetail(drawBase);
  const useDetail = !!(detail && zl > DETAIL_ZOOM);
  const vc = viewCircle();
  if (vc) {
    // Clip on the globe itself to a circle just bigger than the window, before projecting: d3
    // then never projects or resamples coastline that is off screen. While a drag or zoom is
    // under way, curves are resampled more coarsely (2 px instead of 0.5 px); the exact shape is
    // drawn once the map settles.
    projection.clipAngle(Math.min(90, (vc.r + 0.06) * 180 / Math.PI)).precision(gesturing ? 2 : 0.5);
  }
  const near = parts => parts.filter(p => !vc || d3.geoDistance(p.c, vc.c) < vc.r + p.r + 0.01).map(p => p.coords);
  // What the canvas draws (on the globe, only the pieces near the window)
  baseGeo = {
    land: world ? (useDetail ? (vc ? { type: 'MultiPolygon', coordinates: near(detail.landParts) } : detail.land) : world) : null,
    borders: useDetail ? (vc ? { type: 'MultiLineString', coordinates: near(detail.borderParts) } : detail.borders) : null,
    detail: useDetail
  };
  drawnDetail = useDetail;
  drawCanvas();
  if (!skipLabels) drawAirports();
}

/* ---------- The base map is painted on a canvas ----------
   Land, borders, the sea, the grid and the faint airport dots are drawn on one <canvas> behind
   the SVG. A canvas is a single picture the browser repaints in one go, where the same shapes in
   SVG are thousands of separate elements it has to track and repaint on every frame of a drag.
   Planes, labels and routes stay in the SVG on top, so they can still be clicked, tabbed to and
   read by screen readers. The canvas is drawn in the same animation frame as the SVG, so the
   two never drift apart. */
let baseGeo = null;
const baseCanvas = document.createElement('canvas');
baseCanvas.className = 'mapbase'; baseCanvas.setAttribute('aria-hidden', 'true');
{ const node = svg.node(), wrap = document.createElement('div'); wrap.className = 'mapwrap'; node.before(wrap); wrap.append(baseCanvas, node); }
const bctx = baseCanvas.getContext('2d');
/* The map is painted in layers, from the bottom: the sea, the sea's steepness, the land (with its shore glow),
   the land's steepness, then the lines, names and dots on top (baseCanvas). The steepness is drawn by WebGL on
   a canvas of its own, which the browser stacks on the rest, so it is never copied back from the GPU. */
const mapLayer = () => { const cv = document.createElement('canvas'); cv.className = 'mapbase'; cv.setAttribute('aria-hidden', 'true'); return cv; };
const seaCv = mapLayer(), seaSteepCv = mapLayer(), landCv = mapLayer(), landSteepCv = mapLayer();
landSteepCv.style.transition = 'opacity .18s ease-out';   // the land's shading fades back in when a drag or spin stops
const under = [seaCv, seaSteepCv, landCv, landSteepCv];   // bottom to top, below the lines
baseCanvas.before(...under);
const sctx = seaCv.getContext('2d'), lctx = landCv.getContext('2d');
const BASE = { bg: '#2b302d', sea: '#0a1a33', land: '#3f6b4b', coast: '#5f8f6b', dot: 'rgba(220,252,228,.38)' };
// Flat maps: each shape is turned into a Path2D once per projection, then just redrawn at the
// current zoom; the airport dots are projected once and only culled to the window each frame
let flatCache = null;
function flatShapes() {
  const key = projection, rot = projection.rotate()[0];
  // Mid-drag, the map turns every frame and every shape has to be rebuilt: the detailed outline
  // (used past 3x zoom) is swapped for the light one until the drag ends
  const coarse = gesturing && baseGeo && baseGeo.detail && !(flatCache && flatCache.rot === rot && flatCache.det);
  const det = !coarse && baseGeo && baseGeo.detail;
  if (flatCache && flatCache.key === key && flatCache.rot === rot && flatCache.det === det) return flatCache;
  const P = g => g ? new Path2D(path(g) || '') : null;
  flatCache = { key, rot, det, sphere: P({ type: 'Sphere' }), land: P(coarse ? world : baseGeo && baseGeo.land), borders: P(coarse ? null : baseGeo && baseGeo.borders),
    coast: P(det ? detail.coast : worldCoast),
    countries: ((det ? detail.countries : worldCountries) || []).map(q => [countryTone(q.name), P(q.geo)]),
    dots: M.AIRPORTS.map(a => projection([a.lon, a.lat])).filter(Boolean) };
  return flatCache;
}
const showDots = () => !EMBED && !mobileMap.matches;
/* ---------- Cargo shipping: where the world's cargo ships have been ----------
   Live positions for every ship in the world are not freely available, so the map shows a complete
   picture a few days behind instead: data/lanes.json (rebuilt daily by scripts/fetch_lanes.py)
   holds the hours cargo ships spent in each half-degree cell over a recent week, from Global
   Fishing Watch's AIS vessel presence, which includes satellite reception and so covers the open
   ocean. It is drawn as a teal haze, brighter where ships spent more time.
   On top is one marker for every cargo ship: as many as the data's average number present (at sea
   or in port, transponders on) at any moment, about 36,000. The data gives hours per cell, not the
   position, name or heading of each vessel, so each is placed at random, weighted by where ships
   spent their time, and pointed along the lane around it (see laneAxis), one way or the other.
   Their panel and the note under the map say the positions are estimated. They move at a real
   ship's speed, too slow to notice except zoomed right in; those in ports and anchorages stay
   still. They are drawn and picked with the planes and cruise ships (see drawPlanes). */
let LANES = null, lanesCache = null;
const CARGO_SHIP_KMH = 24;   // about 13 knots
const LANE_ALPHA = [0.10, 0.18, 0.30, 0.48], LANE_COLOUR = '#5fd3c4';
/* A quick "is this on land?" test: the land painted once onto a small flat map (an eighth of a
   degree per pixel) and looked up there, as testing the coastline itself is far too slow to do
   for tens of thousands of ships. */
function landMask() {
  if (!world) return () => false;
  const w = 2880, h = 1440, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d', { willReadFrequently: true });
  c.beginPath(); d3.geoPath(d3.geoEquirectangular().scale(w / (2 * Math.PI)).translate([w / 2, h / 2]), c)(world); c.fill();
  const px = c.getImageData(0, 0, w, h).data;
  return (lon, lat) => px[(Math.min(h - 1, Math.floor((90 - lat) * 8)) * w + Math.min(w - 1, Math.floor((lon + 180) * 8))) * 4 + 3] > 127;
}
/* Which to draw when zoomed out, where tens of thousands of markers would hide the map: gap is the
   spacing (in radians) at which each gets a patch of the globe to itself, from coarse to fine, so a
   view needing that much room between them draws those and the rest appear as you zoom in. Returns
   them sorted, widest first. */
function spaceOut(markers) {
  let left = markers;
  const done = [];
  for (let r = 0.5; left.length && r > 0.0005; r /= Math.SQRT2) {
    const taken = new Set(), patch = q => { const v = q._v || (q._v = unitVec(q.lon, q.lat)); return ((v[0] + 2) / r | 0) * 67108864 + ((v[1] + 2) / r | 0) * 8192 + ((v[2] + 2) / r | 0); };
    for (const q of done) taken.add(patch(q));
    left = left.filter(q => { const key = patch(q); if (taken.has(key)) return true; taken.add(key); q.gap = r; done.push(q); return false; });
  }
  for (const q of left) { q.gap = 0.0005; done.push(q); }
  return done;
}
async function setLanes(d) {
  if (!d || !Array.isArray(d.cells) || !d.cells.length) return;
  const cell = d.cell || 0.5, max = d3.max(d.cells, c => c[2]), lmax = Math.log1p(max);
  const cells = d.cells.map(([i, j, h]) => {
    const w = Math.log1p(h) / lmax;
    return { lat: -90 + (i + 0.5) * cell, lon: -180 + (j + 0.5) * cell, h, b: Math.min(3, Math.floor(w * 4)) };
  }).filter(c => c.b > 0 || c.h > 2);
  // Ships: a fixed scatter (the same on every visit for the same data), weighted by hours
  let seed = 20261215;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const cum = []; let acc = 0; for (const c of d.cells) { acc += c[2]; cum.push(acc); }
  const n = Math.round(d.avgAtSea || 0), markers = [], onLand = landMask(), axes = new Map();
  const cols = Math.round(360 / cell), hours = new Map(d.cells.map(([i, j, h]) => [i * cols + j, h]));
  const hoursAt = (i, j) => hours.get(i * cols + (j + cols) % cols) || 0;
  const sailable = ([lon, lat]) => hoursAt(Math.floor((lat + 90) / cell), Math.floor((lon + 180) / cell)) > 0;
  for (let m = 0; m < n; m++) {
    if (m % 3000 === 2999) await new Promise(r => setTimeout(r));   // let the page breathe
    const x = rnd() * acc; let lo = 0, hi = cum.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; cum[mid] < x ? lo = mid + 1 : hi = mid; }
    const [i, j, h] = d.cells[lo];
    let lane = axes.get(lo); if (!lane) axes.set(lo, lane = laneAxis(hoursAt, i, j, h, cell));
    // Half-degree cells on the coast hold some land: try a few spots for one at sea
    let lon, lat, tries = 0;
    do { lat = -90 + (i + rnd()) * cell; lon = -180 + (j + rnd()) * cell; } while (++tries < 12 && onLand(lon, lat));
    // Along the lane, give or take a few degrees (more for ships at anchor)
    const deg = (lane.deg + (rnd() < 0.5 ? 180 : 0) + (rnd() - 0.5) * (lane.port ? 70 : 12) + 360) % 360, start = [lon, lat];
    // How far it can sail straight on without leaving the cells ships use; it stays put if nowhere
    let km = 0;
    if (!lane.port) while (km < 200 && sailable(headingPoint(start, deg, km + 25))) km += 25;
    const moored = km < 50, reach = moored ? 50 : km;
    markers.push({ id: 'C' + m, cat: 'ships', open: true, moored, lon, lat, km: reach, kmh: moored ? 0 : CARGO_SHIP_KMH,
      progress: 0, gap: 0, interp: t => headingPoint(start, deg, t * reach) });
  }
  LANES = { ...d, cell, cells, markers: spaceOut(markers) };
  lanesCache = null;
}
/* Which way the lane runs through a cell: the line along which the ship hours around it (within
   three cells) are stretched out most, as a compass bearing. A cell far busier than all but one of
   its neighbours is a port or anchorage, where ships wait, rather than a lane they pass along. */
function laneAxis(hoursAt, i, j, h, cell) {
  const squash = Math.cos((-90 + (i + 0.5) * cell) * Math.PI / 180), near = [];
  let w = 0, mx = 0, my = 0, xx = 0, yy = 0, xy = 0;
  for (let di = -3; di <= 3; di++) for (let dj = -3; dj <= 3; dj++) {
    const r2 = di * di + dj * dj; if (r2 > 10) continue;
    const v = hoursAt(i + di, j + dj); if (!v) continue;
    if (r2 && r2 <= 2) near.push(v);
    const x = dj * squash, y = di, q = Math.sqrt(Math.min(v, h * 2)) * Math.exp(-r2 / 8);   // square root, so one busy port doesn't decide it
    w += q; mx += q * x; my += q * y; xx += q * x * x; yy += q * y * y; xy += q * x * y;
  }
  mx /= w; my /= w; xx = xx / w - mx * mx; yy = yy / w - my * my; xy = xy / w - mx * my;
  near.sort((a, b) => b - a);
  return { deg: 90 - 0.5 * Math.atan2(2 * xy, xx - yy) * 180 / Math.PI, port: h > 2.5 * (near[1] || 0) };
}
/* ---------- Rails ----------
   The railway the trains run on. Where trains come from timetables it is worked out from the
   timetables themselves (data/trains/rails.json, see scripts/fetch_trains.py); elsewhere it is
   Natural Earth's railway lines. Trains move along exactly these lines. The Start page's shipping map
   uses the same drawing for its lorry routes. Painted on the base map, so it only costs anything when
   the map moves; places are projected by hand (see viewer) because d3 would take too long over 60,000 points. */
let NET = [];
const NET_LOOK = '#a99bd6';
function netLine(pts) {
  const n = pts.length, v = new Float32Array(n * 3), ll = new Float32Array(n * 2);
  let x = 0, y = 0, z = 0;
  pts.forEach((p, i) => { const u = unitVec(p[0], p[1]); v.set(u, i * 3); ll.set(p, i * 2); x += u[0]; y += u[1]; z += u[2]; });
  const h = Math.hypot(x, y, z) || 1, c = [x / h, y / h, z / h];
  let cos = 1; for (let i = 0; i < n; i++) cos = Math.min(cos, v[i * 3] * c[0] + v[i * 3 + 1] * c[1] + v[i * 3 + 2] * c[2]);
  return { v, ll, c, r: Math.acos(Math.max(-1, cos)), n };
}
/* Turns longitude and latitude into map units quickly. On the flat maps how far a place is across
   depends only on its latitude and its longitude from the middle, so that is looked up in a table
   made once for each projection. v is the place's unit vector. Null if it can't be seen. */
let flatTable = null;
function viewer() {
  const rot = projection.rotate(), R = projection.scale(), [tx, ty] = projection.translate();
  if (mode === 'globe') {
    const l0 = -rot[0] * Math.PI / 180, f0 = -rot[1] * Math.PI / 180, C = unitVec(-rot[0], -rot[1]);
    const e0 = -Math.sin(l0), e1 = Math.cos(l0), n0 = -Math.sin(f0) * Math.cos(l0), n1 = -Math.sin(f0) * Math.sin(l0), n2 = Math.cos(f0);
    return (lon, lat, v, i = 0) => {
      const a = v[i], b = v[i + 1], e = v[i + 2];
      return a * C[0] + b * C[1] + e * C[2] > 0.01 ? [tx + R * (a * e0 + b * e1), ty - R * (a * n0 + b * n1 + e * n2)] : null;
    };
  }
  if (!flatTable || flatTable.key !== projection) {
    projection.rotate([0, 0]);
    flatTable = { key: projection, x: projection([0, 0])[0], y: new Float32Array(1801), per: new Float32Array(1801) };
    for (let i = 0; i <= 1800; i++) { const la = Math.max(-89.9, Math.min(89.9, i / 10 - 90)), a = projection([0, la]), b = projection([90, la]); flatTable.y[i] = a[1]; flatTable.per[i] = (b[0] - a[0]) / 90; }
    projection.rotate(rot);
  }
  const { x, y, per } = flatTable, r0 = rot[0];
  return (lon, lat) => {
    let d = lon + r0; d = d > 180 ? d - 360 : d < -180 ? d + 360 : d;
    const q = (lat + 90) * 10, i = Math.min(1799, Math.max(0, q | 0)), u = q - i;
    return [x + d * (per[i] + (per[i + 1] - per[i]) * u), y[i] + (y[i + 1] - y[i]) * u];
  };
}
// Adds lines to a path, leaving out those out of view and points closer than near to the last one
function tracer(t, near) {
  const see = viewer(), globe = mode === 'globe', vc = globe ? viewCircle() : null, rot = projection.rotate(), C = unitVec(-rot[0], -rot[1]), lim = vc ? vc.r : Math.PI / 2;
  const x0 = -t.x / t.k - 5 / t.k, x1 = x0 + (W + 10) / t.k, y0 = -t.y / t.k - 5 / t.k, y1 = y0 + (H + 10) / t.k;
  return (l, out) => {
    if (globe && Math.acos(Math.max(-1, Math.min(1, l.c[0] * C[0] + l.c[1] * C[1] + l.c[2] * C[2]))) > lim + l.r) return;
    if (!globe) {
      // The box the line is in, from its middle and radius, against the window
      const lat = Math.asin(l.c[2]) * 180 / Math.PI, lon = Math.atan2(l.c[1], l.c[0]) * 180 / Math.PI, r = l.r * 180 / Math.PI;
      const top = see(0, Math.min(90, lat + r))[1], bottom = see(0, Math.max(-90, lat - r))[1]; if (bottom < y0 || top > y1) return;
      const m = see(lon, lat), wide = r * 1.2 / Math.max(0.15, Math.cos(lat * Math.PI / 180)) * Math.abs(see(1 - rot[0], lat)[0] - see(-rot[0], lat)[0]) ;
      if (Math.abs(m[0] - flatTable.x) + wide < 150 * flatTable.per[900] && (m[0] + wide < x0 || m[0] - wide > x1)) return;
    }
    let on = false, lx = 0, ly = 0, wl = 0;
    for (let i = 0; i < l.n; i++) {
      const p = see(l.ll[i * 2], l.ll[i * 2 + 1], l.v, i * 3);
      if (!p) { on = false; continue; }
      const x = p[0], y = p[1];
      if (!globe && on && Math.abs(x - wl) > W / 2) on = false;   // a line crossing the edge of the map is cut there
      wl = x;
      if (!on) { out.moveTo(x, y); on = true; lx = x; ly = y; continue; }
      if (i < l.n - 1 && Math.abs(x - lx) < near && Math.abs(y - ly) < near) continue;
      out.lineTo(x, y); lx = x; ly = y;
    }
  };
}
function drawNet(c, t, px) {
  if (!NET.length || !(shown.trains || shown.road || shown.home || shown.rail)) return;
  const zl = zoomLevel(), out = new Path2D(), trace = tracer(t, 1.5 * px);
  for (const l of NET) trace(l, out);
  c.lineJoin = c.lineCap = 'round';
  c.strokeStyle = NET_LOOK; c.lineWidth = (zl < 2 ? 0.6 : zl < 6 ? 0.9 : zl < 30 ? 1.3 : 2) * px; c.globalAlpha = zl < 2 ? 0.5 : zl < 6 ? 0.7 : 1; c.stroke(out);
  c.lineCap = 'butt';
  c.globalAlpha = 1;
}
function drawLanes(c, t, px) {
  if (!LANES || !shown.ships) return;
  const cellRad = LANES.cell * Math.PI / 180;
  if (mode === 'globe') {
    const onScreen = viewTest(viewCircle(), 20), side = Math.max(projection.scale() * cellRad, 1.3 * px);
    const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    for (const q of LANES.cells) if (onScreen(q)) { const p = projection([q.lon, q.lat]); if (p) paths[q.b].rect(p[0] - side / 2, p[1] - side / 2, side, side); }
    c.fillStyle = LANE_COLOUR;
    paths.forEach((p, b) => { c.globalAlpha = LANE_ALPHA[b]; c.fill(p); });
  } else {
    // Flat maps: built once per projection and turn (see flatRotation), then only redrawn
    const key = projection, rot = projection.rotate()[0];
    if (!lanesCache || lanesCache.key !== key || lanesCache.rot !== rot) {
      const side = flatPPR * cellRad, paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      for (const q of LANES.cells) { const p = projection([q.lon, q.lat]); if (p) paths[q.b].rect(p[0] - side / 2, p[1] - side / 2, side, side); }
      lanesCache = { key, rot, paths };
    }
    c.fillStyle = LANE_COLOUR;
    lanesCache.paths.forEach((p, b) => { c.globalAlpha = LANE_ALPHA[b]; c.fill(p); });
  }
  c.globalAlpha = 1;
}
fetch('data/lanes.json?v=' + window.SITE_V).then(r => r.ok ? r.json() : null).catch(() => null)
  .then(async d => { await worldP.catch(() => {}); await setLanes(d); renderLanesNote(); if (LANES) { const ch = $('#ships-chip'); if (ch) ch.hidden = false; drawCanvas(); drawPlaces(); drawPlanes(); } });
function renderLanesNote() {
  const el = $('#lanesnote'); if (!el) return;
  if (!LANES) { el.hidden = true; return; }
  const day = s => new Date(s + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
  el.hidden = !shown.ships;
  el.innerHTML = `<b style="color:${LANE_COLOUR}">Cargo shipping</b>: the teal haze is where cargo ships spent time from ${day(LANES.from)} to ${day(LANES.to)}, from <a href="https://globalfishingwatch.org" target="_blank" rel="noopener" style="color:inherit">Global Fishing Watch</a> (its data runs a few days behind). The map has one marker for each of the ${LANES.avgAtSea.toLocaleString('en-GB')} or so cargo ships at sea or in port at any moment that week; more of them appear as you zoom in. The data gives where ships were, not each vessel's exact position, so positions are estimated and each ship points along its lane. They move at a real ship's speed, about ${CARGO_SHIP_KMH} km/h, which you will only notice zoomed right in.`;
}

// A pale edge where the sea meets the land, fading outwards. Painted behind the land, narrowest first
function shoreGlow(c, px, land) {
  const zl = zoomLevel(), w = Math.min(1.6, 0.6 + 0.25 * Math.log2(Math.max(1, zl)));
  c.lineJoin = 'round';
  // Each width adds a little, so together they fade smoothly; fewer while the map is moving
  const n = gesturing ? 4 : 10;
  for (let i = 0; i < n; i++) {
    const u = (i + 1) / n, wide = 1.6 + 22 * u * u, a = (i ? 0.42 * (1 - u * 0.75) : 1.6) / n; c.strokeStyle = `rgba(110,205,218,${a.toFixed(3)})`; c.lineWidth = wide * w * px; land ? c.stroke(land) : c.stroke(); }
}
/* Lakes and rivers (data/water.json): the great ones from afar, smaller ones as you zoom in */
let WATER = null;
function drawWater(c, t, px) {
  if (!WATER || !shown.water) return;
  const zl = zoomLevel(), most = zl < 1.6 ? 1 : zl < 3 ? 3 : zl < 6 ? 5 : 9, trace = tracer(t, (gesturing ? 2.5 : 1) * px);
  const lakes = new Path2D(), rivers = [new Path2D(), new Path2D(), new Path2D()];
  for (const l of WATER.rivers) { if (l.rank > most) break; trace(l, rivers[l.rank < 3 ? 0 : l.rank < 5 ? 1 : 2]); }
  c.lineJoin = c.lineCap = 'round'; c.strokeStyle = '#4b93c4'; c.globalAlpha = zl < 3 ? 0.75 : 0.9;
  const thick = zl < 3 ? 0.7 : zl < 12 ? 1 : zl < 40 ? 1.5 : 2.2;
  rivers.forEach((p, i) => { c.lineWidth = thick * [1.5, 1.05, 0.7][i] * px; c.stroke(p); });
  for (const l of WATER.lakes) { if (l.rank > most) break; if (l.rings.every(r => inFront(r))) for (const r of l.rings) { trace(r, lakes); lakes.closePath(); } }
  c.globalAlpha = 1; c.lineCap = 'butt'; c.fillStyle = '#123a66'; c.fill(lakes, 'evenodd'); c.strokeStyle = '#5fa9cf'; c.lineWidth = 0.6 * px; c.stroke(lakes);
}
// Whether a small shape is wholly on this side of the globe, or on one side of a flat map's edge: one that isn't can't be filled
function inFront(l) {
  const r = projection.rotate();
  if (mode === 'globe') return d3.geoDistance([Math.atan2(l.c[1], l.c[0]) * 180 / Math.PI, Math.asin(l.c[2]) * 180 / Math.PI], [-r[0], -r[1]]) + l.r < Math.PI / 2 - 0.02;
  const lat = Math.asin(l.c[2]), d = ((Math.atan2(l.c[1], l.c[0]) * 180 / Math.PI + r[0] + 540) % 360 + 360) % 360 - 180;
  return Math.abs(d) + l.r * 180 / Math.PI / Math.cos(lat) < 179;
}
setTimeout(() => fetch('data/water.json?v=' + window.SITE_V).then(r => r.ok ? r.json() : null).then(d => {
  if (!d) return;
  const line = q => { const pts = []; let x = 0, y = 0; for (let i = 0; i < q.length; i += 2) { x += q[i]; y += q[i + 1]; pts.push([x / 1000, y / 1000]); } return netLine(pts); };
  WATER = { lakes: d.lakes.map(([rank, ...rings]) => ({ rank, rings: rings.map(line) })), rivers: d.rivers.map(([rank, ...q]) => Object.assign(line(q), { rank })) };
  drawCanvas();
}).catch(() => {}), 500);
// The grey behind the map (and the globe): a fine mesh, fixed to the frame so it does not move with the map
const meshCache = new Map();
function meshPattern(dpr) {
  if (!meshCache.has(dpr)) {
    const G = Math.round(24 * dpr), off = document.createElement('canvas'); off.width = off.height = G;
    const m = off.getContext('2d');
    m.fillStyle = BASE.bg; m.fillRect(0, 0, G, G);
    m.strokeStyle = 'rgba(220,252,228,0.075)'; m.lineWidth = Math.max(1, dpr);
    m.beginPath(); m.moveTo(0, 0.5); m.lineTo(G, 0.5); m.moveTo(0.5, 0); m.lineTo(0.5, G); m.stroke();
    m.fillStyle = 'rgba(220,252,228,0.16)'; m.beginPath(); m.arc(0.5, 0.5, 1.4 * dpr, 0, 2 * Math.PI); m.fill();
    meshCache.set(dpr, sctx.createPattern(off, 'repeat'));
  }
  return meshCache.get(dpr);
}
// The frame's own colour behind everything painted so far
function fillBehind(c, cw, ch) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = BASE.bg; c.fillRect(0, 0, cw, ch); c.restore(); c.globalCompositeOperation = 'source-over'; }
function drawCanvas() {
  const node = svg.node(), w = node.clientWidth, h = node.clientHeight;
  if (!w || !h || !projection) return;   // the map is hidden: drawn when it is shown
  const dpr = renderDpr(), cw = Math.round(w * dpr), ch = Math.round(h * dpr);
  for (const cv of [...under, baseCanvas]) if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  const s = cw / W, t = viewT();
  const unit = s * t.k, px = dpr / unit;   // one screen pixel, in map units
  const c = bctx;   // the lines, names and dots, on top
  for (const cv of under) cv.style.visibility = '';
  const sea = sctx, land = lctx;
  for (const x of [sea, land, c]) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cw, ch); x.setTransform(unit, 0, 0, unit, s * t.x, s * t.y); x.lineJoin = 'round'; }
  let dots;
  // The faint dots for every airport fade in as you zoom in, and aren't drawn at all when zoomed
  // right out, where thousands of them would only blur together and cost time on every frame
  const dotAlpha = Math.max(0, Math.min(1, (zoomLevel() - 1.6) / 1.4));
  const wantDots = false;   // the faint unnamed dot for every airport is no longer drawn (see drawAirports)
  if (mode === 'globe') {
    const gpSea = d3.geoPath(projection, sea), gpLand = d3.geoPath(projection, land), gp = d3.geoPath(projection, c), [tx, ty] = projection.translate(), R = projection.scale();
    // The globe's shading, as the old SVG gradient: centred 38% across and 32% down, 70% wide
    const grad = sea.createRadialGradient(tx - R + 0.76 * R, ty - R + 0.64 * R, 0, tx - R + 0.76 * R, ty - R + 0.64 * R, 1.4 * R);
    grad.addColorStop(0, '#12305c'); grad.addColorStop(1, '#050d1d');
    // Land first, so the steepness can be painted on to it alone; then the sea is put in behind
    const haveLand = !!(baseGeo && baseGeo.land);
    if (haveLand) { land.beginPath(); gpLand(baseGeo.land); land.fillStyle = BASE.land; land.fill(); }
    const vc = viewCircle();
    if (shown.tones) for (const q of (baseGeo && baseGeo.detail ? detail.countries : worldCountries) || []) {
      const near = q.parts.filter(p => d3.geoDistance(p.c, vc.c) < vc.r + p.r + 0.01); if (!near.length) continue;
      land.beginPath(); gpLand({ type: 'MultiPolygon', coordinates: near.map(p => p.coords) }); land.fillStyle = land.strokeStyle = countryTone(q.name); land.fill(); land.lineWidth = 0.6 * px; land.stroke();
    }
    steepness(false, cw, ch, unit, s * t.x, s * t.y, haveLand);
    land.globalCompositeOperation = 'destination-over';
    const coast = baseGeo && baseGeo.detail ? { type: 'MultiLineString', coordinates: detail.coastParts.filter(p => d3.geoDistance(p.c, vc.c) < vc.r + p.r + 0.01).map(p => p.coords) } : worldCoast;
    land.beginPath(); if (coast) gpLand(coast); if (shown.water) shoreGlow(land, px);
    land.globalCompositeOperation = 'source-over';
    const seaOn = steepness(true, cw, ch, unit, s * t.x, s * t.y);
    // The sea, behind everything: its background, then the globe's shading if there is no steepness for it
    sea.save(); sea.setTransform(1, 0, 0, 1, 0, 0); sea.fillStyle = meshPattern(dpr); sea.fillRect(0, 0, cw, ch); sea.restore();
    if (!seaOn) { sea.beginPath(); gpSea({ type: 'Sphere' }); sea.fillStyle = grad; sea.fill(); }
    if (coast) { c.beginPath(); gp(coast); c.strokeStyle = BASE.coast; c.lineWidth = 0.5 * px; c.stroke(); }
    drawContours(c, t, px); drawWater(c, t, px); drawLanes(c, t, px); drawNet(c, t, px);
    if (wantDots) {
      const onScreen = viewTest(viewCircle()); dots = [];
      for (const a of M.AIRPORTS) if (onScreen(a)) { const p = projection([a.lon, a.lat]); if (p) dots.push(p); }
    }
  } else {
    const f = flatShapes();
    if (f.land) { land.fillStyle = BASE.land; land.fill(f.land); }
    land.lineWidth = 0.6 * px; if (shown.tones) for (const [tone, p] of f.countries) if (p) { land.fillStyle = land.strokeStyle = tone; land.fill(p); land.stroke(p); }
    steepness(false, cw, ch, unit, s * t.x, s * t.y, !!f.land);
    land.globalCompositeOperation = 'destination-over'; if (shown.water && f.coast) shoreGlow(land, px, f.coast);
    land.globalCompositeOperation = 'source-over';
    const seaOn = steepness(true, cw, ch, unit, s * t.x, s * t.y);
    sea.save(); sea.setTransform(1, 0, 0, 1, 0, 0); sea.fillStyle = meshPattern(dpr); sea.fillRect(0, 0, cw, ch); sea.restore();
    if (!seaOn) { sea.fillStyle = BASE.sea; sea.fill(f.sphere); }
    if (f.coast) { c.strokeStyle = BASE.coast; c.lineWidth = 0.5 * px; c.stroke(f.coast); }
    drawContours(c, t, px); drawWater(c, t, px); drawLanes(c, t, px); drawNet(c, t, px);
    if (wantDots) {
      // Only the dots inside the window
      const x0 = -t.x / t.k - 5 * px, y0 = -t.y / t.k - 5 * px, x1 = x0 + W / t.k + 10 * px, y1 = y0 + H / t.k + 10 * px;
      dots = f.dots.filter(p => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1);
    }
  }
  if (dots && dots.length) {
    const r = 1.1 * px; c.beginPath();
    for (const p of dots) { c.moveTo(p[0] + r, p[1]); c.arc(p[0], p[1], r, 0, 2 * Math.PI); }
    c.globalAlpha = dotAlpha; c.fillStyle = BASE.dot; c.fill(); c.globalAlpha = 1;
  }
}
new ResizeObserver(() => { if (!fitFrame()) { drawCanvas(); drawPlanes(); } }).observe(svg.node());
/* Fits the drawing to the shape of the map's window, so it fills it whatever the screen, keeping the place
   and zoom being looked at. On phones the window's shape follows the drawing instead, except full screen.
   True if anything changed. */
const frame0 = [W, H];
function fitFrame() {
  if (EMBED) return false;
  const full = $('#mapstage').classList.contains('full'), node = svg.node(), w = node.clientWidth, h = node.clientHeight;
  if (!w || !h) return false;
  const [w1, h1] = MOBILE && !full ? frame0 : (n => [n, Math.round(n * h / w)])(MOBILE ? 600 : Math.max(960, Math.round(w / 1.2)));
  if (Math.abs(w1 - W) < 3 && Math.abs(h1 - H) < 3) return false;
  const had = projection && flights.length, zl = had && zoomLevel() / minK, rot = had && projection.rotate(), turning = spinning;
  const mid = had && mode !== 'globe' && projection.invert(flatT.invert([W / 2, H / 2]));
  W = w1; H = h1; svg.attr('viewBox', `0 0 ${W} ${H}`); portPlan = null;
  if (!had) return true;
  zoomAnchor = null; setProjection(mode);
  if (mode === 'globe') { projection.rotate(rot); spinning = turning; svg.call(zoom.transform, d3.zoomIdentity.scale(zl)); }
  else if (zl > 1.05 && mid) {
    const k1 = zl * minK, r = projection.rotate(); projection.rotate([0, 0]); const p = projection(mid); projection.rotate(r);
    svg.call(zoom.transform, d3.zoomIdentity.translate(flatHomeX(k1) - mid[0] * Math.PI / 180 * k1 * flatPPR, H / 2 - k1 * p[1]).scale(k1));
  }
  return true;
}

/* ---------- Stations and ports ----------
   Each kind of traffic shows the places it runs between: planes their airports (drawAirports), trains
   their stations, ships their ports. Stations come with the timetables (data/trains/stations.json,
   busiest first); where trains are estimated, the towns on the line stand in for them. Ports are those
   the cruise ships on the map call at, and for cargo ships the larger ports of the daily game. They are
   painted on a canvas of their own under the traffic, as there can be thousands; names go to the most
   important first, wherever they fit without covering another name, an airport's included. */
let STATIONS = [], airBoxes = [];
/* There are tens of thousands of stations once the timetables have loaded, far too many to put
   through the projection on every frame. They are filed once into one-degree cells, and a frame
   walks only the cells the window covers. Everything else is never looked at. */
let stationCells = null;
const cellKey = (lon, lat) => (Math.floor(lon) + 180) * 181 + (Math.floor(lat) + 90);
/* The timetables name every halt, so a city's main station and a village platform arrive as
   equals. Nothing in the data ranks them, but their names do: a Hauptbahnhof, a Centraal or a
   Termini is the one worth naming first, and an entry that is just a place plus the word for
   "station" is the one to drop when the map is busy. The labeller takes them in this order and
   keeps the first that fits, so the big ones win the space. */
const MAIN_STATION = /hauptbahnhof|\bhbf\b|centraal|\bcentrale?\b|termini|\bhlavní\b|\bgł[oó]wny\b|grand central|penn station|\bst[ -]pancras|\bhauptbf\b/i;
const MINOR_STATION = /(,\s*)?(bahnhof|bahnhof\s*\/\s*zob|\bbf\b|\bbft\b|haltepunkt|\bhp\b|\bzob\b|halt|stop)\s*$/i;
function stationRank(name) {
  if (MAIN_STATION.test(name)) return 3;
  if (MINOR_STATION.test(name)) return 0;
  return name.includes(',') || name.includes('(') ? 1 : 2;
}
function indexStations() {
  stationCells = new Map();
  for (const o of STATIONS) if (o._r === undefined) o._r = stationRank(o.name);
  const ranked = STATIONS.slice().sort((a, b) => b._r - a._r);
  for (const o of ranked) {
    const k = cellKey(o.lon, o.lat);
    const a = stationCells.get(k); a ? a.push(o) : stationCells.set(k, [o]);
  }
}
/* The window as a box of longitude and latitude, a degree wider all round. Null means "too much
   of the world to be worth narrowing down", and the caller falls back to the whole list. */
function viewLonLat(cw, ch, s, t) {
  if (mode === 'globe') {
    const vc = viewCircle(); if (!vc) return null;
    const [clon, clat] = vc.c, rd = vc.r * 180 / Math.PI + 1;
    if (rd > 25) return null;
    const lat0 = clat - rd, lat1 = clat + rd;
    const cos = Math.cos(Math.min(89, Math.max(Math.abs(lat0), Math.abs(lat1))) * Math.PI / 180);
    const w = rd / Math.max(0.05, cos);
    return w > 40 ? null : { lon0: clon - w, lon1: clon + w, lat0, lat1 };
  }
  if (!projection.invert) return null;
  const un = (sx, sy) => projection.invert([(sx / s - t.x) / t.k, (sy / s - t.y) / t.k]);
  const pts = [];
  for (const [x, y] of [[0, 0], [cw, 0], [0, ch], [cw, ch], [cw / 2, 0], [cw / 2, ch], [0, ch / 2], [cw, ch / 2]]) {
    const q = un(x, y); if (q && isFinite(q[0]) && isFinite(q[1])) pts.push(q);
  }
  if (pts.length < 4) return null;
  let lon0 = 180, lon1 = -180, lat0 = 90, lat1 = -90;
  for (const [lo, la] of pts) { if (lo < lon0) lon0 = lo; if (lo > lon1) lon1 = lo; if (la < lat0) lat0 = la; if (la > lat1) lat1 = la; }
  if (lon1 - lon0 > 40 || lat1 - lat0 > 40) return null;
  return { lon0: lon0 - 1, lon1: lon1 + 1, lat0: lat0 - 1, lat1: lat1 + 1 };
}
function stationsNear(cw, ch, s, t) {
  const box = viewLonLat(cw, ch, s, t);
  if (!box || !stationCells) return STATIONS;
  const out = [];
  for (let lo = Math.floor(box.lon0); lo <= Math.floor(box.lon1); lo++)
    for (let la = Math.floor(box.lat0); la <= Math.floor(box.lat1); la++) {
      const a = stationCells.get(cellKey(((lo + 180) % 360 + 360) % 360 - 180, Math.max(-90, Math.min(89, la))));
      if (a) out.push(...a);
    }
  return out;
}
const placesCanvas = document.createElement('canvas');
/* Names stay sharp: the map itself is pixel art at half resolution, but text drawn that way is
   unreadable, so this layer is full resolution and is not run through the pixel filter. */
placesCanvas.className = 'mapbase mapvehicles'; placesCanvas.setAttribute('aria-hidden', 'true');
baseCanvas.after(placesCanvas);
const PLACE_LOOK = { port: { dot: '#5fd3c4', text: '#b9f2ea' }, station: { dot: '#d9cdfa', text: '#e4dbff' } };
const planesOn = () => !!(shown.airline || shown.cargo || shown.private);
let portList = null;
function portsShown() {
  const cargo = shown.ships && LANES, key = `${+!!shown.cruise}${+!!cargo}${PORT_SET.length}`;
  if (!portList || portList.key !== key) {
    const all = new Map();
    for (const p of [...(shown.cruise ? PORT_SET : []), ...(cargo ? M.GUESS_PORTS : [])]) if (!all.has(p.iata)) all.set(p.iata, { lon: p.lon, lat: p.lat, name: p.city });
    portList = [...all.values()]; portList.key = key;
  }
  return portList;
}
/* The names and dots are worked out by layoutPlaces (js/place.js). It runs in a Web Worker
   (js/place-worker.js) when that is ready, so a large number of stations does not hold up the page; until then,
   and in the embeds, it runs on the page. Only the latest request is drawn. */
const placeNames = [], placeNameId = new Map();   // every name drawn, by id
const placeMeasureCtx = document.createElement('canvas').getContext('2d');
let placeFam = '', placeSeq = 0, placeWorker = null, placeReady = false, placeInFlight = null, placeNext = null, workerSent = 0, mainSent = 0;
const placeMain = makePlaceState((text, size) => { placeMeasureCtx.font = `600 ${size}px ${placeFam}`; return placeMeasureCtx.measureText(text).width; });
// The names from id 'from' on, as [id, text] pairs, for the layout to remember
const namesSince = from => placeNames.slice(from).map((text, k) => [from + k, text]);
function placeIdOf(name) {
  let id = placeNameId.get(name);
  if (id === undefined) { id = placeNames.length; placeNames.push(name); placeNameId.set(name, id); }
  return id;
}
function drawPlaces() {
  const node = svg.node(), w = node.clientWidth, h = node.clientHeight;
  if (EMBED || !w || !h || !projection) return;
  const dpr = labelDpr(), cw = Math.round(w * dpr), ch = Math.round(h * dpr);
  if (placesCanvas.width !== cw || placesCanvas.height !== ch) { placesCanvas.width = cw; placesCanvas.height = ch; }
  const zl = zoomLevel(), s = cw / W, t = viewT();
  const size = Math.min(13, 10 + Math.log2(Math.max(1, zl)) * 0.5) * dpr, see = viewer();
  placeFam = getComputedStyle(document.body).getPropertyValue('--mono');
  const at = o => { const p = see(o.lon, o.lat, o._v || (o._v = unitVec(o.lon, o.lat))); return p && [(p[0] * t.k + t.x) * s, (p[1] * t.k + t.y) * s]; };
  // The airport labels already placed, which the names must not cover
  const boxes = [];
  if (planesOn()) for (const o of airBoxes) { const p = at(o); if (p) boxes.push(p[0] + o.box[0] * s, p[1] + o.box[1] * s, p[0] + o.box[2] * s, p[1] + o.box[3] * s); }
  const layers = [], looks = [];
  const layer = (list, look, dotsFrom, namesFrom, gapPx, allFrom) => {
    if (zl < dotsFrom) return;
    const pts = [];
    for (const o of list) {
      const p = at(o); if (!p || p[0] < -5 || p[1] < -5 || p[0] > cw + 5 || p[1] > ch + 5) continue;
      pts.push(p[0], p[1], placeIdOf(o.name));
    }
    layers.push({ cell: (zl >= allFrom ? 3 : gapPx) * dpr, namesOk: zl >= namesFrom, pts }); looks.push(look);
  };
  if (shown.cruise || shown.ships && LANES) layer(portsShown(), PLACE_LOOK.port, 1.5, 2.2, 14, 12);
  /* Stations are a close-up thing: dots from 25x, names from 40x, every last one from 60x. They
     are drawn while the map is moving as well as still, so they stay stuck to the ground. Only
     the ones the window covers are even considered (see stationsNear). */
  if (shown.trains) { if (zl >= 25) layer(stationsNear(cw, ch, s, t), PLACE_LOOK.station, 25, 60, 44, 300); if (zl > 12) loadStations(); }
  submitPlaces({ req: { dpr, cw, ch, size, fam: placeFam, zl, boxes, layers }, cw, ch, size, zl, dpr, looks, r: (zl < 6 ? 1.7 : zl < 20 ? 2.3 : 3) * dpr });
}
function submitPlaces(job) {
  job.req.seq = ++placeSeq;
  if (placeReady) { placeNext = job; pumpPlaces(); return; }
  // No worker: the layout is worked out here, straight away
  job.req.names = namesSince(mainSent); mainSent = placeNames.length;
  applyPlaces(job, layoutPlaces(job.req, placeMain));
}
// Sends the next request to the worker, once the previous one has been answered
function pumpPlaces() {
  if (placeInFlight || !placeNext) return;
  const job = placeInFlight = placeNext; placeNext = null;
  job.req.names = namesSince(workerSent); workerSent = placeNames.length;   // the names it has not been given yet
  placeWorker.postMessage(job.req);
}
// Draws a layout result, as the first version of drawPlaces did
function applyPlaces(job, res) {
  if (placesCanvas.width !== job.cw || placesCanvas.height !== job.ch) return;   // the map was resized since: a new request is on its way
  const c = placesCanvas.getContext('2d');
  c.clearRect(0, 0, job.cw, job.ch);
  c.font = `600 ${job.size}px ${placeFam}`; c.lineJoin = 'round'; c.textBaseline = 'middle';
  const { r, dpr } = job;
  res.layers.forEach((L, i) => {
    const look = job.looks[i], { dots, names } = L;
    c.beginPath();
    for (let j = 0; j < dots.length; j += 2) {
      const x = dots[j], y = dots[j + 1];
      if (look === PLACE_LOOK.port) { c.moveTo(x + r * 1.25, y); c.arc(x, y, r * 1.25, 0, 7); } else c.rect(x - r, y - r, 2 * r, 2 * r);
    }
    c.fillStyle = '#0d1a2b'; c.strokeStyle = look.dot; c.lineWidth = 1.3 * dpr; c.fill(); c.stroke();
    c.strokeStyle = '#0d1a2b'; c.lineWidth = 3 * dpr; c.fillStyle = look.text;
    for (let j = 0; j < names.length; j += 3) { const text = placeNames[names[j]]; c.strokeText(text, names[j + 1], names[j + 2]); c.fillText(text, names[j + 1], names[j + 2]); }
  });
}
// Starts the worker. If it fails, or cannot load its fonts, the layout goes back to the page.
function startPlaceWorker() {
  try { placeWorker = new Worker('js/place-worker.js?v=' + window.SITE_V); } catch (err) { placeWorker = null; return; }
  placeWorker.onmessage = e => {
    if (e.data.ready !== undefined) { placeReady = !!e.data.ready; if (!placeReady) stopPlaceWorker(); return; }
    const job = placeInFlight; placeInFlight = null;
    if (job && e.data.seq === job.req.seq && job.req.seq === placeSeq) applyPlaces(job, e.data);
    pumpPlaces();
  };
  placeWorker.onerror = () => stopPlaceWorker();
}
function stopPlaceWorker() {
  // Whatever was asked for last is worked out on the page instead; the page then needs every name again
  const latest = placeNext || (placeInFlight && placeInFlight.req.seq === placeSeq ? placeInFlight : null);
  if (placeWorker) placeWorker.terminate();
  placeWorker = null; placeReady = false; placeInFlight = null; placeNext = null; mainSent = 0;
  if (latest) submitPlaces(latest);
}
if (!EMBED) startPlaceWorker();
// The stations of the timetables are a large file, so they wait until the map is first zoomed in
let stationsAsked = false;
async function loadStations() {
  if (stationsAsked || !TRAIN_IDX) return; stationsAsked = true;
  const d = await fetch('data/trains/stations.json?v=' + encodeURIComponent(TRAIN_IDX.generated)).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!d) return;
  STATIONS = d.stations.map(([x, y, name]) => ({ lon: x / 1000, lat: y / 1000, name: tidyStation(name) })).concat(STATIONS.filter(o => !TRAIN_IDX.countries[o.iso]));
  indexStations();
  drawPlaces();
}

/* ---------- Contours ----------
   Contour lines for every country (data/contours.json, scripts/build_contours.py), each country with a
   spacing that suits its own land, coloured from green lowlands to pale peaks. */
let CONTOURS = null;
// Height bands, lowest first: each contour line takes the colour of its band. The ramp runs yellow, orange,
// brown and then white for snow, so it stands out from the greens of the land and reads as height.
const CONTOUR_COLOURS = [[0, '#e9ef7c'], [300, '#f5c451'], [800, '#ec8a3b'], [1500, '#c95d2f'], [2500, '#8f3f2c'], [4000, '#f4f1ea']];
// The key under the map: built from the same list, so it always matches the lines
const heightKey = () => `<b>Height</b> ` + CONTOUR_COLOURS.map(([m, c], i) => {
  const hi = CONTOUR_COLOURS[i + 1] ? CONTOUR_COLOURS[i + 1][0].toLocaleString('en-GB') + ' m' : null;
  const label = i === 0 ? `sea level to ${hi}` : hi ? `${m.toLocaleString('en-GB')} to ${hi}` : `${m.toLocaleString('en-GB')} m and up`;
  return `<span class="hk"><i style="background:${c}"></i>${label}</span>`;
}).join('') + `<span class="hk-note">Darker green shading is steepness, not height.</span>`;
function drawContours(c, t, px) {
  if (!CONTOURS || !shown.contours) return;
  const zl = zoomLevel(), paths = CONTOUR_COLOURS.map(() => new Path2D());
  /* The heights behind these lines are sampled about every 7 km, with about eight lines to a
     country, so past roughly a 30x zoom only a line or two crosses the window and they stop
     saying anything about the shape of the ground. Rather than let them vanish one by one as
     each leaves the window, they fade out together, and the steepness shading carries on. */
  const fade = 1 - Math.max(0, Math.min(1, (zl - CONTOUR_FADE[0]) / (CONTOUR_FADE[1] - CONTOUR_FADE[0])));
  if (fade <= 0) return;
  // Longest first, so further out only the main shapes of the land are drawn
  // Zoomed out the contours are drawn coarser: fewer of them, and each traced more loosely
  const n = zl < 1.6 ? 350 : zl < 3 ? 1500 : CONTOURS.lines.length, trace = tracer(t, (gesturing ? 6 : zl < 1.6 ? 6 : zl < 3 ? 4 : 1.5) * px);
  for (let i = 0; i < n && i < CONTOURS.lines.length; i++) trace(CONTOURS.lines[i], paths[CONTOURS.lines[i].band]);
  c.lineJoin = 'round'; c.lineWidth = (zl < 3 ? 0.7 : zl < 12 ? 0.9 : 1.2) * px; c.globalAlpha = (zl < 1.6 ? 0.45 : zl < 4 ? 0.6 : 0.8) * fade;
  paths.forEach((p, i) => { c.strokeStyle = CONTOUR_COLOURS[i][1]; c.stroke(p); });
  c.globalAlpha = 1;
}
// Which country the middle of the map is in, and its spacing
let contourTimer = null;
function renderContourNote() {
  clearTimeout(contourTimer);
  contourTimer = setTimeout(() => {
    const el = $('#contournote'); if (!el) return;
    const bits = [];
    if (CONTOURS && shown.contours) {
      const mid = mode === 'globe' ? projection.invert([W / 2, H / 2]) : projection.invert(viewT().invert([W / 2, H / 2]));
      const f = mid && zoomLevel() > 2 && CONTOURS.shapes.find(g => d3.geoContains(g, mid)), k = f && CONTOURS.byName[f.properties.name];
      bits.push(`the steeper the ground, the darker the green, and contour lines join places of equal height, spaced to suit each country${k ? ` (in <b>${esc(k[0].replace(/^People's Republic of /, ''))}</b>, one every ${k[1]} m, up to ${k[2].toLocaleString('en-GB')} m)` : ''}.`);
    }
    if (shown.tones) bits.push('Each country has a green of its own, picked at random.');
    if (shown.water) bits.push('The sea is lighter where it is warmer (its average temperature from 1991 to 2020), and paler in the shallows.');
    el.hidden = !bits.length; const text = bits.join(' ');
    const hk = $('#heightkey'); if (hk) { hk.hidden = !(CONTOURS && shown.contours); if (!hk.innerHTML) hk.innerHTML = heightKey(); }
    el.innerHTML = `<b style="color:#c9be74">Map detail</b>: ${text.charAt(0).toLowerCase() + text.slice(1)}`;
  }, 250);
}
if (!EMBED) setTimeout(() => Promise.all([fetch('data/contours.json?v=' + window.SITE_V).then(r => r.ok ? r.json() : null), fetch('vendor/countries-110m.json').then(r => r.json())]).then(([d, topo]) => {
  if (!d) return;
  const all = Object.values(d.countries), byName = {}; for (const k of all) { byName[k[0]] = k; if (k[3]) byName[k[3]] = k; }
  const lines = d.lines.map(q => {
    const pts = []; let x = 0, y = 0; for (let i = 2; i < q.length; i += 2) { x += q[i]; y += q[i + 1]; pts.push([x / 100, y / 100]); }
    const l = netLine(pts); l.band = d3.bisectRight(CONTOUR_COLOURS.map(b => b[0]), q[1]) - 1; return l;
  });
  CONTOURS = { lines, byName, shapes: topojson.feature(topo, topo.objects.countries).features };
  drawCanvas(); renderContourNote();
}).catch(() => {}), 600);
/* ---------- The land: steepness and countries ----------
   Every country is a green of its own, the base green shifted by an amount drawn at random from its
   name (so it is the same every time), which makes the borders show like the edges of a jigsaw. On top
   the ground is darkened by how steep it is, from data/terrain.webp (scripts/build_contours.py): flat
   land stays light, mountains go dark. The picture covers the whole world, so a small WebGL program
   bends it to whichever map is showing; without WebGL there are just the country greens and a plain sea. */
const toneOf = new Map();
// Subtle nudges on each country's green, by what its land is like: deserts a touch yellower, the cold north a touch whiter
const DESERT = ['Algeria', 'Libya', 'Egypt', 'Sudan', 'Chad', 'Niger', 'Mali', 'Mauritania', 'Western Sahara', 'Morocco', 'Saudi Arabia', 'Oman', 'United Arab Emirates', 'Yemen', 'Iraq', 'Iran', 'Namibia', 'Botswana', 'Turkmenistan', 'Kazakhstan', 'Uzbekistan'];
const COLD = ['Russia', 'Canada', 'Norway', 'Sweden', 'Finland', 'Iceland', 'Greenland', 'Mongolia'];
const TONE_NUDGE = Object.fromEntries([...DESERT.map(n => [n, { h: 50, hw: 0.5, s: 4, l: 6 }]), ...COLD.map(n => [n, { s: -12, l: 9 }])]);
function countryTone(name) {
  let c = toneOf.get(name);
  if (!c) {
    let x = 2166136261 ^ 7467;   // of 40,000 starting numbers, the one that gives neighbours the most different greens
    for (const ch of name) { x ^= ch.codePointAt(0); x = Math.imul(x, 16777619) >>> 0; }
    x ^= x >>> 15; x = Math.imul(x, 2246822519) >>> 0; x ^= x >>> 13;
    const r = (x >>> 0) / 4294967296, q = r * 7 % 1;
    let h = 112 + 34 * q, sat = 24 + 8 * q, l = 29 + 17 * r;
    const nudge = TONE_NUDGE[name];   // a little yellower for deserts, a little whiter for the cold north
    if (nudge) { h += ((nudge.h ?? h) - h) * (nudge.hw || 0); sat += nudge.s || 0; l += nudge.l || 0; }
    toneOf.set(name, c = `hsl(${Math.round(h)} ${Math.round(sat)}% ${l.toFixed(1)}%)`);
  }
  return c;
}
let worldCountries = null;   // [{ name, geo, parts }] at the light resolution; detail.countries is the detailed set
const splitCountries = (topo, circle) => topojson.feature(topo, topo.objects.countries).features.map(f => ({ name: f.properties.name, geo: f.geometry,
  parts: (f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates]).map(poly => ({ coords: poly, ...circle(poly[0]) })) }));
const boundCircle = pts => { const c = d3.geoCentroid({ type: 'MultiPoint', coordinates: pts }); let r = 0; for (const q of pts) r = Math.max(r, d3.geoDistance(c, q)); return { c, r }; };
// The coast as lines, not shapes, so that where a map cuts the land off there is no line along the cut.
// Antarctica's lower edge is dropped: it is only where the shape is closed off at the pole
let worldCoast = null;   // the detailed one is detail.coast, in parts with bounding circles
function coastLines(topo) {
  const out = [];
  for (const line of topojson.mesh(topo, topo.objects.land).coordinates) {
    let run = [];
    for (const q of line) { if (q[1] < -84.5 || Math.abs(q[0]) > 179.99) { if (run.length > 1) out.push(run); run = []; } else run.push(q); }
    if (run.length > 1) out.push(run);
  }
  return out;
}
const terrain = { L: null, S: null, tex: [], seaTex: null, on: false };   // L and S: the WebGL contexts for the land and the sea
/* The sea is coloured by the same program from data/ocean.webp (scripts/build_water.py): very deep blue
   where the water is cold, lighter where it is warm (the average of 1991 to 2020), and greener and
   paler over shallow water near the shore. */
const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src + '?v=' + window.SITE_V; });
function startTerrain() {
  Promise.all([picture('data/terrain.webp'), picture('data/ocean.webp').catch(() => null)]).then(([img, sea]) => {
    // One WebGL context for each picture, so that the land and the sea can each be drawn on a canvas of their own
    const context = cv => {
      const gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true }); if (!gl) return null;
      const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
      const prog = gl.createProgram();
      gl.attachShader(prog, make(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
      gl.attachShader(prog, make(gl.FRAGMENT_SHADER, `precision highp float;
      uniform sampler2D map, mask; uniform float what; uniform vec2 size, off, mid; uniform float unit, scale, rot, kind; uniform vec3 E, N, C;
      void main() {
        vec2 m = (vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) - off) / unit;      // map units
        float x = (m.x - mid.x) / scale, y = (mid.y - m.y) / scale, lon, lat;
        if (kind < .5) { float q = x * x + y * y; if (q > 1.) discard; vec3 P = x * E + y * N + sqrt(1. - q) * C; lat = asin(clamp(P.z, -1., 1.)); lon = atan(P.y, P.x); }
        else if (kind < 1.5) { lon = x - rot; lat = 2. * atan(exp(y)) - 1.5707963; }
        else {
          float l = y, l2, l6, d;                                                    // Equal Earth, inverted by Newton's method
          for (int i = 0; i < 7; i++) { l2 = l * l; l6 = l2 * l2 * l2; d = 1.340264 - .243318 * l2 + l6 * (.006251 + .034164 * l2); l -= (l * (1.340264 - .081106 * l2 + l6 * (.000893 + .003796 * l2)) - y) / d; }
          l2 = l * l; l6 = l2 * l2 * l2; d = 1.340264 - .243318 * l2 + l6 * (.006251 + .034164 * l2);
          lon = .8660254 * x * d / cos(l); if (abs(lon) > 3.1416 || abs(sin(l)) > .8660254) discard; lon -= rot; lat = asin(clamp(sin(l) / .8660254, -1., 1.));
        }
        vec2 at = vec2(lon / 6.2831853 + .5, .5 - lat / 3.1415927);
        if (what > .5) {
          float row = clamp(at.y, .001, .999) * .5, warm = texture2D(map, vec2(at.x, row)).r, shore = texture2D(map, vec2(at.x, row + .5)).r;
          vec3 c = mix(vec3(.016, .045, .12), vec3(.035, .13, .29), smoothstep(.05, .62, warm)); c = mix(c, vec3(.075, .27, .45), smoothstep(.58, 1., warm));
          c = mix(c, c * 1.12 + vec3(.02, .13, .13), shore * shore * .85);
          if (kind < .5) c *= .62 + .5 * smoothstep(1.35, .1, distance(vec2(x, y), vec2(-.25, .35)));      // the globe's shading
          gl_FragColor = vec4(c, 1.); return;
        }
        float v = texture2D(map, at).r;
        float a = .78 * smoothstep(.08, .95, v) * texture2D(mask, vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size).a;
        gl_FragColor = vec4(vec3(.035, .13, .085) * a, a);
      }`));
      gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      const loc = {}; for (const n of ['what', 'mask', 'size', 'off', 'mid', 'unit', 'scale', 'rot', 'kind', 'E', 'N', 'C']) loc[n] = gl.getUniformLocation(prog, n);
      cv.addEventListener('webglcontextlost', () => { terrain.on = false; });
      return { gl, loc };
    };
    const L = context(landSteepCv); if (!L) return;
    const gl = L.gl;
    // Full size for close up, and a quarter size for the world view, where the full one would sparkle
    const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    for (const w of [Math.min(4096, max), 1024]) {
      let src = img;
      if (w !== img.width) { src = document.createElement('canvas'); src.width = w; src.height = w / 2; const x = src.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, w / 2); }
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      terrain.tex.push(t);
    }
    // The land's own mask: the land layer is copied into this texture each time the land is drawn (see steepness)
    terrain.maskTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, terrain.maskTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(L.loc.mask, 1); gl.activeTexture(gl.TEXTURE0);
    terrain.L = L;
    const S = sea && context(seaSteepCv);
    if (S) {
      const t = terrain.seaTex = S.gl.createTexture(); S.gl.bindTexture(S.gl.TEXTURE_2D, t); S.gl.texImage2D(S.gl.TEXTURE_2D, 0, S.gl.LUMINANCE, S.gl.LUMINANCE, S.gl.UNSIGNED_BYTE, sea);
      S.gl.texParameteri(S.gl.TEXTURE_2D, S.gl.TEXTURE_MIN_FILTER, S.gl.LINEAR); S.gl.texParameteri(S.gl.TEXTURE_2D, S.gl.TEXTURE_WRAP_S, S.gl.REPEAT); S.gl.texParameteri(S.gl.TEXTURE_2D, S.gl.TEXTURE_WRAP_T, S.gl.CLAMP_TO_EDGE);
      terrain.S = S;
    }
    terrain.on = true; drawCanvas();
  }).catch(() => {});
}
setTimeout(startTerrain, 400);
// Paints the steepness of the land (or of the sea, with sea) on its own canvas, straight from WebGL. False, with
// the canvas left clear, when it is not wanted: while the map is moving, or when that layer is switched off
function steepness(sea, cw, ch, unit, ox, oy, wanted = true) {
  const G = sea ? terrain.S : terrain.L, cv = sea ? seaSteepCv : landSteepCv;
  /* The land's shading costs a full texture upload every frame, so it is dropped while the map
     is moving and faded back in when it stops. The sea's is one draw call with no upload, so it
     keeps running: without it the ocean would change colour the moment a drag began. */
  const busy = gesturing || spinning;
  const on = wanted && !((busy && !sea) || !terrain.on || !G || (sea ? !terrain.seaTex || !shown.water : !shown.contours));
  if (!sea) landSteepCv.style.opacity = on ? '1' : '0';
  if (!on) { if (G) { G.gl.clearColor(0, 0, 0, 0); G.gl.clear(G.gl.COLOR_BUFFER_BIT); } return false; }
  const { gl, loc } = G, rot = projection.rotate(), l0 = -rot[0] * Math.PI / 180, f0 = -rot[1] * Math.PI / 180, [tx, ty] = projection.translate();
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  gl.viewport(0, 0, cw, ch); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  if (!sea) {   // the land as it is now, before the glow goes behind it: the steepness is only shown on the land itself
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, terrain.maskTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, landCv); gl.activeTexture(gl.TEXTURE0);
  }
  gl.bindTexture(gl.TEXTURE_2D, sea ? terrain.seaTex : terrain.tex[zoomLevel() < 2.2 ? 1 : 0]); gl.uniform1f(loc.what, sea ? 1 : 0);
  gl.uniform2f(loc.size, cw, ch); gl.uniform2f(loc.off, ox, oy); gl.uniform2f(loc.mid, tx, ty); gl.uniform1f(loc.unit, unit); gl.uniform1f(loc.scale, projection.scale());
  gl.uniform1f(loc.rot, rot[0] * Math.PI / 180); gl.uniform1f(loc.kind, mode === 'globe' ? 0 : mode === 'merc' ? 1 : 2);
  gl.uniform3f(loc.E, -Math.sin(l0), Math.cos(l0), 0); gl.uniform3f(loc.N, -Math.sin(f0) * Math.cos(l0), -Math.sin(f0) * Math.sin(l0), Math.cos(f0)); gl.uniform3f(loc.C, ...unitVec(-rot[0], -rot[1]));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  return true;
}

const traffic = new Map();
let AIRPORT_LIST = [], PLAN_ORDER = [];
const TOP_PER_COUNTRY = new Set();
/* Measures label text at its base size (width, and the top and height of its box relative to the
   text baseline), so placement uses the real box rather than a guess. The cache is cleared when
   fonts finish loading, because sizes change once the real font arrives. */
// Places to try for a label around its dot, in standard cartographic order: right, upper right,
// lower right, left, upper left, lower left, above, below. GAP is the space between dot and label.
const GAP = 5;
const LABEL_SPOTS = [
  { h: 'right', v: 'mid' }, { h: 'right', v: 'above' }, { h: 'right', v: 'below' },
  { h: 'left', v: 'mid' }, { h: 'left', v: 'above' }, { h: 'left', v: 'below' },
  { h: 'centre', v: 'above' }, { h: 'centre', v: 'below' }
];
// Box (relative to the dot) and text position for a label of size m at a spot
function spotLayout(spot, m) {
  const side = spot.v === 'mid' ? GAP : GAP - 2;
  const x0 = spot.h === 'right' ? side : spot.h === 'left' ? -side - m.w : -m.w / 2;
  const y0 = spot.v === 'mid' ? -m.h / 2 : spot.v === 'above' ? -(GAP - 1) - m.h : GAP - 1;
  return { box: [x0, y0, x0 + m.w, y0 + m.h], x: x0, y: y0 - m.top };
}
/* Airport labels: eight possible spots around each dot (see the placement notes in drawAirports). */
/* A faint dot for every one of the 9,663 airports, at every zoom, so places with airports never
   look empty. Drawn as one path of zero-length strokes with round ends and a stroke width that
   does not scale with zoom, so on the flat maps it is built once per projection and zooming
   costs nothing. On the globe it is rebuilt as the globe turns, to hide the far side. */
let allDotsFor = null;
// Phones and tablets skip the 9,663 faint dots: on a small screen they crowd the map and
// redrawing them on the globe makes dragging stutter. Re-checked if the window size changes.
const mobileMap = matchMedia('(max-width: 820px), (pointer: coarse)');
mobileMap.addEventListener('change', () => drawCanvas());
function drawAllDots() {}   // the faint dots are now painted on the canvas (see drawCanvas)
/* Each airport gets its own fixed random number (from its code, so it is the same every visit).
   It shifts the zoom at which that airport's label switches on, and staggers its fade, so labels
   come and go a few at a time instead of all at once. */
function labelRand(code) {
  let h = 2166136261;
  for (let i = 0; i < code.length; i++) { h ^= code.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10007) / 10007;
}
// Labels switch on at about 3x zoom, each somewhere between 2.3x and 3.9x
const labelFadeStart = code => 3 * Math.pow(2, (labelRand(code) - 0.5) * 0.75);
/* ---------- The label plan ----------
   Which airport names show is worked out once, in advance, not while you zoom. Every airport gets
   a fixed zoom at which its short label (flag and code) appears, a fixed zoom at which it becomes
   the full name, and a fixed side of its dot. While zooming the map only asks "is the zoom past
   this airport's level?", so zooming in makes labels appear once and zooming out makes them go
   once, in the same order every time, wherever the mouse is. Nothing reappears or flickers.

   How the levels are chosen: airports are taken in priority order (each country's two
   best-connected airports first, then the rest by number of scheduled routes). Each has its own
   starting zoom: about 3x for a country's top two, 4x for airports with 100+ routes, 5x for 30+,
   6x for 10+, 7x for the rest with scheduled routes and 10x for airfields with none, each
   shifted by a small fixed random amount (so an airport with nothing near it is named early). It is then given the lowest zoom from there at which one
   of its eight sides is clear of every higher-priority label already showing at that zoom. Labels
   keep their size on screen as the map grows, so a clash that exists at one zoom goes away
   further in: less important airports simply wait until you are close enough. A label may
   overlap another by up to a tenth before it counts as a clash. Full names follow the same rule,
   from 8x zoom for a country's top two and airports with 50 or more routes, 12x for other
   airports with routes and 16x for airfields. An airport that never finds a clear side is still
   named at the deepest zoom, on its least crowded side, so every dot has a name fully zoomed in. */
const LABEL_FONT_PX = 10.5;
const labelScale = z => Math.min(1.8, 1 + 0.24 * Math.log2(Math.max(1, z)));   // labels grow a little as you zoom
const PLAN_LEVELS = (() => { const l = []; for (let z = 2; z <= 90; z *= Math.pow(2, 1 / 4)) l.push(z); return l; })();
let labelPlan = null, labelPlanFor = '';
const measureLabel = (() => {
  const ctx = document.createElement('canvas').getContext('2d'), cache = new Map();
  return text => {
    if (cache.has(text)) return cache.get(text);
    ctx.font = `600 ${LABEL_FONT_PX}px ${getComputedStyle(document.documentElement).getPropertyValue('--mono')}`;
    const m = ctx.measureText(text), asc = m.fontBoundingBoxAscent || LABEL_FONT_PX * 0.8, desc = m.fontBoundingBoxDescent || LABEL_FONT_PX * 0.25;
    const r = { w: m.width, top: -asc, h: asc + desc };
    cache.set(text, r); return r;
  };
})();
document.fonts && document.fonts.ready.then(() => { if (labelPlan) { labelPlan = null; if (!$('#view-map').hidden) drawAirports(); } });
function buildLabelPlan() {
  // Plans are made for the frame size in use; the globe uses an Equal Earth map of the same size
  const proj = mode === 'globe' ? d3.geoEqualEarth().fitExtent([[8, 8], [W - 8, H - 8]], { type: 'Sphere' }) : projection;
  const forKey = `${mode} ${W} ${H}`;
  if (planJob && planJob.key === forKey) return;   // already being built
  const items = [];
  for (const a of PLAN_ORDER) {
    const top = TOP_PER_COUNTRY.has(a.iata);
    const p = proj([a.lon, a.lat]); if (!p) continue;
    // Starting zoom by importance; the random offset (0.77x to 1.3x) staggers airports of the same rank
    const jitter = labelFadeStart(a.iata) / 3;
    // Only the top two per country are named from afar (3x); every other airport waits until zoomed well in: the busiest from 14x, the smallest from 48x
    const base = jitter * (top ? 3 : a.routes >= 100 ? 14 : a.routes >= 30 ? 20 : a.routes >= 10 ? 28 : a.routes >= 1 ? 36 : 48);
    const short = `${a.flag} ${a.iata}`, long = `${a.flag} ${a.label}`;
    const ms = measureLabel(short), ml = measureLabel(long);
    // The label's box at each side of the dot, relative to the dot, at base size (with 1 unit of margin)
    const sides = LABEL_SPOTS.map(sp => { const b = spotLayout(sp, ms).box; return [b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1]; });
    const sidesL = LABEL_SPOTS.map(sp => { const b = spotLayout(sp, ml).box; return [b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1]; });
    items.push({ a, p, base, short, long, ms, ml, sides, sidesL, reach: Math.max(ml.w, 40) + 2 * GAP,
      fullFrom: a.routes >= 50 || top ? 8 : a.routes >= 1 ? 12 : 16, zShort: Infinity, zFull: Infinity, side: 0 });
  }
  const CELL = 70, grid = new Map(), key = (x, y) => x + ',' + y;
  const near = it => {
    const cx = Math.floor(it.p[0] / CELL), cy = Math.floor(it.p[1] / CELL), out = [];
    for (let dx = -3; dx <= 3; dx++) for (let dy = -1; dy <= 1; dy++) { const g = grid.get(key(cx + dx, cy + dy)); if (g) for (const o of g) out.push(o); }
    return out;
  };
  // Box in map units at zoom z: the label keeps its size on screen, so on the map it shrinks
  const at = (p, b, f, out) => { out[0] = p[0] + b[0] * f; out[1] = p[1] + b[1] * f; out[2] = p[0] + b[2] * f; out[3] = p[1] + b[3] * f; return out; };
  const A = [0, 0, 0, 0], B = [0, 0, 0, 0];
  const clash = (b, o) => {
    const w = Math.min(b[2], o[2]) - Math.max(b[0], o[0]); if (w <= 0) return false;
    const h = Math.min(b[3], o[3]) - Math.max(b[1], o[1]); if (h <= 0) return false;
    return w * h > 0.1 * Math.min((b[2] - b[0]) * (b[3] - b[1]), (o[2] - o[0]) * (o[3] - o[1]));
  };
  const free = (it, b, others, z, f) => {
    for (const o of others) {
      if (z < o.zShort) continue;
      // Too far apart to touch at this zoom
      if (Math.abs(o.p[0] - it.p[0]) > (o.reach + it.reach) * f || Math.abs(o.p[1] - it.p[1]) > 40 * f) continue;
      if (clash(b, at(o.p, (z >= o.zFull ? o.sidesL : o.sides)[o.side], f, B))) return false;
    }
    return true;
  };
  const placeOne = it => {
    const others = near(it);
    found: for (const z of PLAN_LEVELS) {
      if (z < it.base) continue;
      const f = labelScale(z) / z;
      for (let side = 0; side < 8; side++)
        if (free(it, at(it.p, it.sides[side], f, A), others, z, f)) { it.zShort = z; it.side = side; break found; }
    }
    if (it.zShort === Infinity) {
      // Crowded spots (several airfields close together) may never find a clear side. Fully zoomed
      // in, every dot still gets its name: on the side that overlaps the fewest labels
      const z = PLAN_LEVELS[PLAN_LEVELS.length - 1], f = labelScale(z) / z;
      let best = 0, fewest = Infinity;
      for (let side = 0; side < 8; side++) {
        const b = at(it.p, it.sides[side], f, A);
        let n = 0;
        for (const o of others) if (z >= o.zShort && clash(b, at(o.p, (z >= o.zFull ? o.sidesL : o.sides)[o.side], f, B))) n++;
        if (n < fewest) { fewest = n; best = side; }
      }
      it.zShort = z; it.side = best;
    }
    for (const z of PLAN_LEVELS) {
      if (z < Math.max(it.zShort, it.fullFrom)) continue;
      const f = labelScale(z) / z;
      if (free(it, at(it.p, it.sidesL[it.side], f, A), others, z, f)) { it.zFull = z; break; }
    }
    const g = key(Math.floor(it.p[0] / CELL), Math.floor(it.p[1] / CELL));
    if (!grid.has(g)) grid.set(g, []);
    grid.get(g).push(it);
  };
  // Built in slices of about 8 ms between frames, so the page never freezes; labels fade in when done
  const t0 = performance.now();
  planJob = { key: forKey };
  // Airports with scheduled routes come first in the order and take a fraction of a second; the
  // plan is put to use as soon as they are done. The thousands of airfields with none (named only
  // from about 10x zoom) are then worked out in the background and added when finished.
  const firstPart = items.findIndex(it => it.a.routes < 1 && !TOP_PER_COUNTRY.has(it.a.iata));
  let i = 0, published = false;
  const publish = () => {
    labelPlan = new Map(items.slice(0, i).filter(it => it.zShort < Infinity).map(it => [it.a.iata, it]));
    labelPlanFor = forKey;
    drawAirports();
  };
  const slice = () => {
    if (!planJob || planJob.key !== forKey) return;
    const until = performance.now() + 8;
    while (i < items.length && performance.now() < until) placeOne(items[i++]);
    if (!published && firstPart >= 0 && i >= firstPart) { published = true; window.__planFirstMs = Math.round(performance.now() - t0); publish(); }
    if (i < items.length) return setTimeout(slice, 0);
    planJob = null;
    window.__planMs = Math.round(performance.now() - t0);
    publish();
  };
  slice();
}
let planJob = null;

// The cruise-only map (on the Start page) shows the ports cruise ships sail between, not airports.
// Port names follow the same rule as airport names: each port has a fixed zoom and side, worked
// out once (busiest ports first), so names appear and go cleanly as you zoom.
let portPlan = null;
function buildPortPlan() {
  const proj = d3.geoEqualEarth().fitExtent([[8, 8], [W - 8, H - 8]], { type: 'Sphere' });
  const use = new Map();
  for (const f of flights) if (f.cat === 'cruise') { use.set(f.from, (use.get(f.from) || 0) + 1); use.set(f.to, (use.get(f.to) || 0) + 1); }
  const items = PORT_SET.slice().sort((x, y) => (use.get(y.iata) || 0) - (use.get(x.iata) || 0)).map(pt => {
    const text = `${pt.flag} ${pt.city}`, m = measureLabel(text);
    return { pt, p: proj([pt.lon, pt.lat]), text, sides: LABEL_SPOTS.map(sp => { const b = spotLayout(sp, m).box; return [b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1]; }), z: Infinity, side: 0 };
  });
  const box = (it, side, f) => { const b = it.sides[side]; return [it.p[0] + b[0] * f, it.p[1] + b[1] * f, it.p[0] + b[2] * f, it.p[1] + b[3] * f]; };
  const hit = (b, o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1];
  const placed = [];
  for (const it of items) {
    found: for (const z of PLAN_LEVELS.concat([1.2, 1.4, 1.7]).sort((x, y) => x - y)) {
      const f = labelScale(z) / z;
      for (let side = 0; side < 8; side++) {
        const b = box(it, side, f);
        if (placed.every(o => z < o.z || !hit(b, box(o, o.side, f)))) { it.z = z; it.side = side; break found; }
      }
    }
    placed.push(it);
  }
  portPlan = new Map(items.map(it => [it.pt.iata, it]));
}
function drawPorts() {
  if (!portPlan) buildPortPlan();
  const zl = zoomLevel(), ls = labelScale(zl);
  const vc = viewCircle();
  const onScreen = viewTest(vc, 80);
  const ports = PORT_SET.filter(onScreen).map(pt => ({ a: pt, p: projection([pt.lon, pt.lat]), plan: portPlan.get(pt.iata) })).filter(d => d.p);
  gAirportDots.selectAll('circle.apdot').data(ports, d => d.a.iata).join('circle').attr('class', 'apdot port')
    .attr('transform', d => `translate(${d.p[0]},${d.p[1]}) scale(${1 / k})`).attr('r', 2.4);
  const named = ports.filter(d => zl >= d.plan.z);
  gAirports.selectAll('text.aplabel:not([visibility])').data(named, d => d.a.iata).join(
      enter => enter.append('text').attr('class', 'aplabel quiet').style('opacity', 0).call(t => requestAnimationFrame(() => t.style('opacity', 1))),
      update => update, exit => exit.remove())
    .attr('transform', d => `translate(${d.p[0]},${d.p[1]}) scale(${ls / k})`)
    .each(function (d) { const L = spotLayout(LABEL_SPOTS[d.plan.side], measureLabel(d.plan.text)); this.setAttribute('x', L.x); this.setAttribute('y', L.y); })
    .text(d => d.plan.text);
}
function drawAirports() { if (!EMBED && !planesOn()) { airBoxes = []; gAirports.selectAll('*').remove(); gAirportDots.selectAll('*').remove(); } else placeAirports(); drawPlaces(); renderContourNote(); }
function placeAirports() {
  if (EMBED === 'cruise' || EMBED === 'shipping' && freightWay !== 'air') { if (flights.length) drawPorts(); return; }
  // Nothing to do while the map is hidden (on the Start page or the game); onShowMap draws it
  if (!flights.length || $('#view-map').hidden) return;
  drawAllDots();
  if (!labelPlan || labelPlanFor !== `${mode} ${W} ${H}`) { buildLabelPlan(); if (!labelPlan || labelPlanFor !== `${mode} ${W} ${H}`) return; }
  const zl = zoomLevel();
  const t = viewT();
  const ls = labelScale(zl);
  /* Dots: which airports get a dot. Every airport whose label is showing, plus the best-connected
     airport in each cell of a grid about 64 units across on screen. The cells are fixed to the map
     and only change size at each doubling of zoom, so panning does not shuffle them. Airports
     with no scheduled routes only get a dot from 12x zoom. */
  const CELL = 64;
  const zq = Math.pow(2, Math.floor(Math.log2(Math.max(1, zl))));
  const minRoutes = zl < 1.5 ? Infinity : zl < 12 ? 1 : 0;
  const cells = new Set(), out = [], vc = viewCircle(), onScreen = viewTest(vc, 80);
  // Fully zoomed out there are no airport dots or names at all: they would only crowd the world
  // view, and skipping them saves work on every frame
  for (const a of zl < 1.5 ? [] : AIRPORT_LIST) {
    const plan = labelPlan.get(a.iata), labelled = plan && zl >= plan.zShort;
    // From 3x zoom, where names begin, a dot is only drawn with its name: no nameless dots
    if (zl >= 3 && !labelled) continue;
    const isBusy = traffic.has(a.iata), isTop = TOP_PER_COUNTRY.has(a.iata);
    if (!labelled && !isBusy && !isTop && a.routes < minRoutes) continue;
    if (!onScreen(a)) continue;
    const p = projection([a.lon, a.lat]); if (!p) continue;
    const [sx, sy] = t.apply(p);
    if (sx < -60 || sx > W + 60 || sy < -30 || sy > H + 30) continue;
    const cell = mode === 'globe' ? `${Math.floor(sx / CELL)},${Math.floor(sy / CELL)}`
      : `${Math.floor(p[0] * zq / CELL)},${Math.floor(p[1] * zq / CELL)}`;
    if (!labelled && !isBusy && !isTop && cells.has(cell)) continue;
    cells.add(cell);
    let text = null, spot = null;
    if (labelled) {
      const full = zl >= plan.zFull;
      text = full ? plan.long : plan.short;
      spot = spotLayout(LABEL_SPOTS[plan.side], full ? plan.ml : plan.ms);
    }
    out.push({ a, p, busy: isBusy, text, spot });
  }
  airBoxes = out.filter(d => d.text).map(d => ({ lon: d.a.lon, lat: d.a.lat, _v: unitVec(d.a.lon, d.a.lat), box: d.spot.box.map(v => v * ls) }));
  const at = d => `translate(${d.p[0]},${d.p[1]}) scale(${1 / k})`;
  gAirportDots.selectAll('circle.apdot').data(out, d => d.a.iata).join('circle')
    .attr('class', d => d.busy ? 'apdot' : 'apdot quiet').attr('display', null)
    .attr('transform', at).attr('r', d => (traffic.get(d.a.iata) || 0) > 15 ? 2.6 : d.busy ? 2 : 1.6);
  /* Labels fade in and out (CSS), keyed by airport and wording, so switching to the full name
     crossfades. Leaving labels fade out and are then removed. */
  let entering = false;
  gAirports.selectAll('text.aplabel:not([visibility]):not(.gone)')
    .data(out.filter(d => d.text), d => `${d.a.iata}|${d.text}`)
    .join(
      enter => { entering = true; return enter.append('text').attr('class', 'aplabel').style('opacity', 0)
        .style('transition-delay', d => `${Math.round(labelRand(d.a.iata) * 250)}ms`); },
      update => update,
      exit => exit.classed('gone', true).style('opacity', 0)
        .each(function () { setTimeout(() => this.remove(), 260); })
    )
    .classed('quiet', d => !TOP_PER_COUNTRY.has(d.a.iata) && d.a.routes < 50)
    .attr('transform', d => `translate(${d.p[0]},${d.p[1]}) scale(${ls / k})`)
    .attr('x', d => d.spot.x).attr('y', d => d.spot.y).text(d => d.text);
  // Labels that are fading out keep following their airport as the map zooms or the globe turns
  gAirports.selectAll('text.aplabel.gone').each(function (d) {
    const ll = [d.a.lon, d.a.lat], p = visible(ll) && inView(ll, vc, 80) && projection(ll);
    if (!p) { this.remove(); return; }
    this.setAttribute('transform', `translate(${p[0]},${p[1]}) scale(${ls / k})`);
  });
  // New labels need their starting opacity of 0 applied before the target, or there is nothing to fade from
  const apply = () => gAirports.selectAll('text.aplabel:not([visibility]):not(.gone)').style('opacity', 1);
  if (entering) requestAnimationFrame(apply); else apply();
}

// Mid-gesture on phones: move the airport dots already drawn to where the map now puts them
// (hiding any that have turned to the far side of the globe), without choosing dots or names again
function moveDots() {
  gAirportDots.selectAll('circle.apdot').each(function (d) {
    const ll = [d.a.lon, d.a.lat], p = visible(ll) && projection(ll);
    if (!p) { this.setAttribute('display', 'none'); return; }
    this.removeAttribute('display');
    this.setAttribute('transform', `translate(${p[0]},${p[1]}) scale(${1 / k})`);
  });
}
// On the globe, a point is hidden when it is on the far side
function visible(ll) {
  if (mode !== 'globe') return true;
  const r = projection.rotate();
  return d3.geoDistance(ll, [-r[0], -r[1]]) < Math.PI / 2 - 0.01;
}
// Where a plane is on the globe only changes when it moves (once a second), so that is
// remembered; zooming and dragging then only re-project it
function placeOf(f) {
  if (f._prog !== f.progress) {
    const p = Math.min(f.progress, 0.999);
    f._ll = f.interp(p);
    // Near the end of a route there is no road left to look ahead along, so the heading is taken from behind
    f._back = p > 0.985;
    f._ahead = f._back ? f.interp(Math.max(0, p - 0.01)) : f.interp(Math.min(p + 0.01, 1)); f._prog = f.progress;
  }
  return f._ll;
}
function position(f) {
  const ll = placeOf(f), ahead = f._ahead;
  if (!visible(ll)) return null;
  const a = projection(ll), b = projection(ahead);
  if (!a || !b) return null;
  return { x: a[0], y: a[1], deg: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI + 90 + (f._back ? 180 : 0) };
}

/* Planes and ships are painted on a canvas above the map: with every aircraft in the air on
   the map (about ten thousand) they would be far too many SVG elements to move every second.
   Each colour is filled as one batch, ships first so planes sit above them, then the hovered
   and selected one on top with a glow. Clicking and hovering work as before, by finding the
   nearest plane to the pointer (see pick). */
const planeCanvas = document.createElement('canvas');
planeCanvas.className = 'mapplanes mapvehicles'; planeCanvas.setAttribute('aria-hidden', 'true');
svg.node().after(planeCanvas);
const pctx = planeCanvas.getContext('2d');
const SHAPE = { plane: [[0, -5], [3.5, 4], [0, 2], [-3.5, 4]], ship: [[0, -5.5], [2.6, -1.5], [2.6, 4.5], [-2.6, 4.5], [-2.6, -1.5]] };
// Cruise ships and cargo ships are drawn as ships
const isShip = f => f.cat === 'cruise' || f.cat === 'ships';
let shipsDrawn = [], trainsDrawn = [];   // the cargo ships and trains on screen at the last draw, for picking
const TRAIN_DIM = '#9484c4', TRAIN_ROOM = 0.8;
/* A train is a row of cars joined up: one from afar, three closer in and five once zoomed right in. Each car sits on the track
   behind the one in front, so the train bends where the line does. Lorries on the Start page's shipping
   map are a cab and a trailer, drawn the same way. Lengths are in the marker's own units. */
const CAR_L = 5.6, CAR_GAP = 1.1, CAR_W = 1.9, FULL_TRAIN_ZOOM = 25;   // from there every train is drawn, however close together
const carsOf = f => f.cat === 'rail' ? (zoomLevel() >= 30 ? 6 : 3) : f.cat !== 'trains' ? 2 : zoomLevel() >= 110 ? 5 : zoomLevel() >= 30 ? 3 : 1;
// The line behind a train on screen: from its nose back along the track for at least that many pixels
function trackBehind(f, need) {
  const a = f._deg * Math.PI / 180, back = [-Math.sin(a), Math.cos(a)], out = [[f._sx, f._sy]];
  let got = 0;
  if (zoomLevel() > 5) {
    const t = viewT(), s = planeCanvas.width / W, w = trainWhere(f, Date.now());
    for (let i = w.back; got < need && i >= 0 && i < w.pts.length; i += w.step) {
      const p = visible(w.pts[i]) && projection(w.pts[i]); if (!p) break;
      const q = [(p[0] * t.k + t.x) * s, (p[1] * t.k + t.y) * s], l = out[out.length - 1], d = Math.hypot(q[0] - l[0], q[1] - l[1]);
      if (d < 0.5) continue;
      got += d; out.push(q);
    }
  }
  if (got < need) {   // the rest (or all of it, zoomed out) straight on
    const n = out.length, l = out[n - 1], u = n > 1 ? [l[0] - out[n - 2][0], l[1] - out[n - 2][1]] : back, h = Math.hypot(u[0], u[1]) || 1;
    out.push([l[0] + u[0] / h * (need - got + 1), l[1] + u[1] / h * (need - got + 1)]);
  }
  return out;
}
function addTrain(c, f, size) {
  const n = carsOf(f), lens = f.cat === 'trains' ? Array(n).fill(CAR_L) : f.cat === 'rail' ? [3.4].concat(Array(n - 1).fill(4.6)) : [2.8, 6.6];
  const line = trackBehind(f, (d3.sum(lens) + (n - 1) * CAR_GAP) * size);
  let i = 0, done = 0;   // walks back along the line, always forwards through these
  const at = d => {
    for (;;) {
      const a = line[i], b = line[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d <= done + l || i === line.length - 2) { const u = l ? (d - done) / l : 0; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; }
      done += l; i++;
    }
  };
  let d = 0;
  for (let j = 0; j < n; j++) {
    const a = at(d), b = at(d += lens[j] * size); d += CAR_GAP * size;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, w = CAR_W * size, nose = j ? 0 : 1.7 * size;
    const pts = j ? [[0, w], [0, -w]] : [[nose, w], [0, w * 0.45], [0, -w * 0.45], [nose, -w]];
    pts.push([l, -w], [l, w]);
    pts.forEach(([x, y], q) => { const X = a[0] + ux * x - uy * y, Y = a[1] + uy * x + ux * y; q ? c.lineTo(X, Y) : c.moveTo(X, Y); });
    c.closePath();
    if (j < n - 1) {   // the coupling
      const g = CAR_GAP * size, v = 0.6 * size;
      c.moveTo(b[0] - uy * v, b[1] + ux * v); c.lineTo(b[0] + ux * g - uy * v, b[1] + uy * g + ux * v); c.lineTo(b[0] + ux * g + uy * v, b[1] + uy * g - ux * v); c.lineTo(b[0] + uy * v, b[1] - ux * v); c.closePath();
    }
  }
}
const onTrack = f => f.cat === 'trains' || f.cat === 'road' || f.cat === 'home' || f.cat === 'rail';
const DRAW_ORDER = ['ships', 'trains', 'rail', 'road', 'home', 'cruise', 'other', 'airline', 'cargo', 'private'];
const scratch = { lon: 0, lat: 0, _v: null };
function addShape(c, f, size) {
  if (onTrack(f)) return addTrain(c, f, size);
  const pts = SHAPE[isShip(f) ? 'ship' : 'plane'], a = f._deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i], X = f._sx + (x * ca - y * sa) * size, Y = f._sy + (x * sa + y * ca) * size;
    i ? c.lineTo(X, Y) : c.moveTo(X, Y);
  }
  c.closePath();
}
// On the flat maps a cargo ship's place is remembered until it moves or the map is turned, so
// panning and zooming don't project thousands of them again every frame
const SHIP_ROOM_PX = 9;
function shipPosition(f) {
  if (mode === 'globe') return position(f);
  const rot = projection.rotate()[0];
  if (f._at !== f.progress || f._proj !== projection || f._rot !== rot) { f._flat = position(f); f._at = f.progress; f._proj = projection; f._rot = rot; }
  return f._flat;
}
function drawPlanes() {
  const node = svg.node(), w = node.clientWidth, h = node.clientHeight;
  if (!w || !h || !projection) return;
  const dpr = Math.min(2, devicePixelRatio || 1), cw = Math.round(w * dpr), ch = Math.round(h * dpr);   // vehicles stay smooth: full resolution
  if (planeCanvas.width !== cw || planeCanvas.height !== ch) { planeCanvas.width = cw; planeCanvas.height = ch; }
  const s = cw / W, t = viewT();
  const onScreen = viewTest(viewCircle(), 10);
  const groups = Object.fromEntries(DRAW_ORDER.map(c => [c, []])), estList = [];
  const consider = f => {
    f._p = null;
    if (!shown[f.cat]) return;
    // Cheap test first (one dot product on the globe), then the projection
    if (f.cat === 'ships' || onTrack(f)) { if (!onScreen(f)) return; }
    else {
      const ll = placeOf(f);
      scratch.lon = ll[0]; scratch.lat = ll[1]; scratch._v = null;
      if (!onScreen(scratch)) return;
    }
    const p = f.cat === 'ships' ? shipPosition(f) : onTrack(f) ? trainPosition(f) : position(f); if (!p) return;
    const sx = (p.x * t.k + t.x) * s, sy = (p.y * t.k + t.y) * s;
    if (sx < -20 || sx > cw + 20 || sy < -20 || sy > ch + 20) return;
    f._p = p; f._sx = sx; f._sy = sy; f._deg = p.deg;   // remembered for picking with the cursor
    if (f !== selected && f !== hovered) (f.est != null ? estList : groups[f.cat]).push(f);
  };
  for (const f of shipsDrawn) f._p = null;
  for (const f of trainsDrawn) f._p = null;
  shipsDrawn = []; trainsDrawn = [];
  // Only ships and trains with enough room around them at this zoom (they are sorted, widest
  // first); zoomed right in, all of them
  const room = zoomLevel() > FULL_TRAIN_ZOOM ? 0 : SHIP_ROOM_PX * (W / w) / ((mode === 'globe' ? projection.scale() : flatPPR) * t.k);
  if (shown.trains) {
    for (const f of trainsNow) { if (f.gap < room * (zoomLevel() < 12 ? 1.15 : TRAIN_ROOM)) break; consider(f); if (f._p) trainsDrawn.push(f); }
    if (selected && selected.cat === 'trains' && !selected._p) { consider(selected); if (selected._p) trainsDrawn.push(selected); }
  }
  if (LANES && shown.ships) {
    for (const f of LANES.markers) { if (f.gap < room) break; consider(f); if (f._p) shipsDrawn.push(f); }
    if (selected && selected.cat === 'ships' && !selected._p) { consider(selected); if (selected._p) shipsDrawn.push(selected); }
  }
  for (const f of flights) consider(f);
  // With every aircraft in the air on the map, the world view gets crowded: arrows are a little
  // smaller until you zoom in
  const zl = zoomLevel(), c = pctx, unit = PLANE_SIZE * s * (zl < 1.5 ? 0.7 : zl < 3 ? 0.85 : 1);
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cw, ch);
  c.lineJoin = 'round'; c.strokeStyle = '#0b1626';
  for (const cat of DRAW_ORDER) {
    const list = groups[cat]; if (!list.length) continue;
    const size = unit * (cat === 'cruise' || cat === 'ships' ? 0.8 : cat === 'trains' ? (zl < 4 ? 0.55 : zl < 12 ? 0.62 : 0.74) : cat === 'road' || cat === 'home' ? 0.65 : 1);
    // Estimated trains are a dimmer violet than those placed by a timetable, and go underneath
    for (const [part, colour] of cat === 'trains' ? [[list.filter(f => f.guess), TRAIN_DIM], [list.filter(f => !f.guess), CAT_COLOUR.trains]] : [[list, CAT_COLOUR[cat]]]) {
      c.beginPath(); for (const f of part) addShape(c, f, size);
      c.fillStyle = colour; c.lineWidth = (cat === 'trains' && zl < 12 ? 0.35 : 0.6) * size;
      if (cat === 'trains') { c.stroke(); c.fill(); } else { c.fill(); c.stroke(); }
    }
  }
  // Planes whose signal has been lost, at an estimated position: hollow, in their category's colour
  for (const f of estList) {
    c.beginPath(); addShape(c, f, unit); c.fillStyle = 'rgba(11,22,38,.75)'; c.fill();
    c.lineWidth = 0.45 * unit; c.strokeStyle = CAT_COLOUR[f.cat]; c.stroke();
  }
  // The hovered and the selected plane last, larger and glowing
  for (const [f, glow, line, grow] of [[hovered !== selected && hovered, '#ffffff', '#ffffff', 1.35], [selected, '#4ade80', '#4ade80', 1.4]]) {
    if (!f || !f._p) continue;
    const size = unit * (isShip(f) ? 0.8 : onTrack(f) ? 0.72 : 1) * grow;
    c.save(); c.shadowColor = glow; c.shadowBlur = 8 * dpr;
    c.beginPath(); addShape(c, f, size); c.fillStyle = f.est != null ? '#132a1b' : CAT_COLOUR[f.cat]; c.fill();
    c.lineWidth = 1.1 * size * 0.6; c.strokeStyle = line; c.stroke(); c.restore();
  }
}

function drawRoute() {
  gRoute.selectAll('*').remove();
  if (!selected || !shown[selected.cat]) return;
  const f = selected;
  // A flight with no published route gets no line: where it is going isn't known
  if (f.open) return;
  // Sizes are set as styles, not attributes: the stylesheet would override attributes, and these
  // must shrink as you zoom in so they stay the same size on screen
  gRoute.append('path').attr('class', 'route').style('stroke-width', 0.8 / k).style('stroke-dasharray', `${3 / k} ${2.5 / k}`)
    .attr('d', path({ type: 'LineString', coordinates: f.line || d3.range(0, 1.0001, 0.02).map(f.interp) }));
  [f.a, f.b].filter(Boolean).forEach(ap => {
    const p = projection([ap.lon, ap.lat]); if (!p || !visible([ap.lon, ap.lat])) return;
    gRoute.append('circle').attr('class', 'end').attr('cx', p[0]).attr('cy', p[1]).attr('r', 3 / k);
    gRoute.append('text').attr('class', 'endlabel').attr('x', p[0] + 6 / k).attr('y', p[1] - 6 / k)
      .style('font-size', `${11 / k}px`).style('stroke-width', 3 / k).text(ap.port ? ap.city : ap.iata);
  });
}

function select(f) {
  selected = f; drawRoute(); drawPlanes(); renderPanel();
  zoomToPlane(f); startEmissions();
}

/* Selecting a plane or ship flies the camera to it: centred, and zoomed in to at least 6x
   (flat maps) or 4x (globe); for a train to 60x, where its track shows. near: that zoom exactly. Already zoomed in further? The zoom is kept and it just recentres. */
function zoomToPlane(f, near) {
  const ll = f.interp(Math.min(f.progress, 0.999));
  spinning = false; zoomAnchor = null;
  const dur = reduceMotion ? 0 : 900;
  if (mode === 'globe') {
    const r0 = projection.rotate(), r1 = [-ll[0], Math.max(-85, Math.min(85, -ll[1]))];
    if (r1[0] - r0[0] > 180) r1[0] -= 360; if (r1[0] - r0[0] < -180) r1[0] += 360;   // turn the short way round
    const k0 = d3.zoomTransform(svg.node()).k, k1 = near || Math.max(k0, f && f.cat === 'trains' ? 60 : 4);
    const ir = d3.interpolate(r0, r1), ik = d3.interpolate(k0, k1);
    const timer = d3.timer(el => {
      const t = dur ? d3.easeCubicInOut(Math.min(1, el / dur)) : 1;
      projection.rotate(ir(t));
      svg.call(zoom.transform, d3.zoomIdentity.scale(ik(t)));   // sets the globe's size, then redraws
      if (t >= 1) timer.stop();
    });
  } else {
    const rot = projection.rotate(); projection.rotate([0, 0]);
    const p = projection(ll); projection.rotate(rot); if (!p) return;
    const node = svg.node(), cur = wrapT(node.__zoom); node.__zoom = cur;
    const k1 = near || Math.max(cur.k, f.cat === 'trains' ? 60 : 6);
    // Across, the place is centred by turning the map to its longitude (see flatRotation), as how wide a
    // degree is depends on the latitude
    let target = d3.zoomIdentity.translate(flatHomeX(k1) - ll[0] * Math.PI / 180 * k1 * flatPPR, H / 2 - k1 * p[1]).scale(k1);
    // Go the short way round the world
    const d = flatRotation(target) - flatRotation(cur), turns = d > 180 ? -1 : d < -180 ? 1 : 0;
    if (turns) target = d3.zoomIdentity.translate(target.x - turns * 2 * Math.PI * k1 * flatPPR, target.y).scale(k1);
    svg.interrupt().transition().duration(dur).ease(d3.easeCubicInOut).call(zoom.transform, target);
  }
}

/* Emissions from the selected plane only: soft puffs that leave its tail, drift apart, swell
   and fade. More puffs per second for craft that emit more per km (log scale), so a cruise
   ship or jumbo jet visibly pours out more than a small private jet. Each puff stays where it
   was released on the map; its drift is in screen pixels, so it looks the same at any zoom. */
// When the map is moved or zoomed the trail fades away, and starts again once the map is still: the
// puffs drift in screen pixels, so a moving map would pull the trail away from its plane
let camMoved = 0;
let puffs = [], emitRunning = false, lastEmit = 0;
function startEmissions() {
  if (reduceMotion || emitRunning) return;
  emitRunning = true; lastEmit = performance.now(); requestAnimationFrame(stepEmissions);
}
function stepEmissions(now) {
  const dt = Math.min(0.1, (now - lastEmit) / 1000); lastEmit = now;
  const moving = now - camMoved < 180;
  if (moving) for (const q of puffs) q.gone = q.gone || 0.001;
  // On the Start page's cruise map every ship at sea smokes, not only the one tapped
  const smoking = moving || $('#view-map').hidden ? [] : EMBED === 'cruise' ? flights.filter(f => f.cat === 'cruise' && !f.inPort && f._p) : EMBED === 'shipping' ? flights.filter(f => (f.cat === 'cargo' || f.cat === 'road' || f.cat === 'home') && f._p) : selected ? [selected] : [];   // the Start page's windows: every ship at sea, or every cargo plane in the air
  for (const f of smoking) if (shown[f.cat] && !f.moored && f.cat !== 'trains') {
    const small = f !== selected;   // thinner smoke from the ships that aren't selected
    // Aircraft with no emissions estimate (the grey "other" ones) still leave a modest trail
    const kgPerKm = f.co2 ? f.co2.total * 1000 / (f.open ? f.kmh : f.km) : 4;
    // Puffs per second; jet trails need more, smaller puffs to read as continuous lines
    // With many ships or planes smoking at once (the cruise and cargo maps), each one puffs less so the map does not fill up
    const crowd = Math.min(1, 25 / Math.max(1, smoking.length));
    const rate = Math.max(4, Math.min(40, 6 + 9 * Math.log10(Math.max(1, kgPerKm)))) * (isShip(f) ? 1 : 2.5) * (small ? 0.22 : 1) * crowd;
    let emitCarry = (f._carry || 0) + rate * dt;
    const step = f.kmh * SPEEDUP / 3600 / f.km;   // how far along the route it moves each second
    while (emitCarry >= 1) {
      emitCarry -= 1;
      // Spread new puffs along the stretch it covered in the last second, as it only moves once a second
      const pr = Math.max(0, Math.min(f.progress, 0.999) - Math.random() * step);
      // Start the puff where the craft is drawn right now (its smooth position), not where the route says it was a second ago
      const drawn = f._p && projection.invert ? projection.invert([f._p.x, f._p.y]) : null;
      const ll = drawn && isFinite(drawn[0]) ? drawn : f.interp(pr), ahead = f.interp(Math.min(pr + 0.01, 1));
      const a = projection(ll), b = projection(ahead);
      if (!a || !b || !visible(ll)) continue;
      /* Which way it is pointing. A lorry's route is walked by the clock rather than by a fraction
         along it, so looking ahead gives the same point back; its heading comes from the way it is
         drawn instead. */
      const ang = onTrack(f) ? (f._deg - 90) * Math.PI / 180 : Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (f.cat === 'road' || f.cat === 'home' || f.cat === 'rail') {
        // Lorries: a small dark puff from the exhaust stack, rising and falling behind
        const back = ang + Math.PI + (Math.random() - 0.5) * 0.7;
        puffs.push({ ll, ox: -Math.cos(ang) * 2, oy: -Math.sin(ang) * 2 - 1, vx: Math.cos(back) * 9, vy: Math.sin(back) * 9 - 5,
          age: 0, life: 1.1 + Math.random() * 0.7, r0: 0.5 + Math.random() * 0.4, grow: 1.4 });
      } else if (isShip(f)) {
        // Ships: a loose puff of smoke drifting back and spreading
        const back = ang + Math.PI + (Math.random() - 0.5) * 0.5, sp = 22 + Math.random() * 16;
        puffs.push({ ll, ox: -Math.cos(ang) * 5, oy: -Math.sin(ang) * 5, vx: Math.cos(back) * sp, vy: Math.sin(back) * sp,
          age: 0, life: 2 + Math.random() * 1.4, r0: (small ? 0.9 : 2) + Math.random() * (small ? 0.7 : 1.5), grow: small ? 1.9 : 4 });
        if (small) { const q = puffs[puffs.length - 1]; q.vx *= 0.5; q.vy *= 0.5; }
      } else {
        // Planes: a jet trail, two parallel streams from either side of the plane that drift back,
        // slow down and spread out sideways, so the two lines soften and merge into a haze the
        // way contrails diffuse, before fading
        const px = -Math.sin(ang), py = Math.cos(ang), gap = 3.0, sp = 24 + Math.random() * 4;
        for (const side of [-1, 1]) {
          const spread = side * (0.8 + Math.random() * 1.6);
          puffs.push({ ll, ox: -Math.cos(ang) * 3.5 + px * gap * side, oy: -Math.sin(ang) * 3.5 + py * gap * side,
            vx: -Math.cos(ang) * sp + px * spread, vy: -Math.sin(ang) * sp + py * spread,
            age: 0, life: 6 + Math.random() * 2, r0: 0.9 + Math.random() * 0.3, grow: 1.1, jet: true });
        }
      }
    }
    f._carry = emitCarry;
  }
  // Ship smoke slows and spreads; jet trails keep streaming straight back
  for (const q of puffs) {
    q.age += dt; if (q.gone) q.gone += dt; q.ox += q.vx * dt; q.oy += q.vy * dt;
    const k = q.jet ? Math.pow(0.85, dt) : Math.pow(0.4, dt);   // trails slow gently; ship smoke stalls sooner
    q.vx *= k; q.vy *= k;
  }
  puffs = puffs.filter(q => q.age < q.life && !(q.gone > 0.35));
  drawEmissions();
  if (puffs.length || selected || EMBED === 'cruise' || EMBED === 'shipping') requestAnimationFrame(stepEmissions);
  else emitRunning = false;
}
// Smoke and jet trails are painted on their own canvas, above the planes, every frame
const fxCanvas = document.createElement('canvas');
fxCanvas.className = 'mapplanes'; fxCanvas.setAttribute('aria-hidden', 'true');
planeCanvas.after(fxCanvas);
const fx = fxCanvas.getContext('2d');
const PIXEL_MAP = 2;   // the size of one smoke pixel on the map, in canvas pixels (2 screen px each)
function drawEmissions() {
  const node = svg.node(), cw = planeCanvas.width, ch = planeCanvas.height;
  if (fxCanvas.width !== cw || fxCanvas.height !== ch) { fxCanvas.width = cw; fxCanvas.height = ch; }
  fx.setTransform(1, 0, 0, 1, 0, 0); fx.clearRect(0, 0, cw, ch);
  if (!puffs.length || !cw) return;
  const s = cw / W, t = viewT();
  for (const q of puffs) {
    const p = visible(q.ll) && projection(q.ll); if (!p) continue;
    const x = (p[0] * t.k + t.x) * s + q.ox * s, y = (p[1] * t.k + t.y) * s + q.oy * s;
    // As a trail particle spreads it thins: fainter the bigger it gets, so the haze stays soft
    const fade = (1 - q.age / q.life) * (q.gone ? Math.max(0, 1 - q.gone / 0.35) : 1);
    // Pixel art: the puff is a disc of square cells on a grid, its opacity in steps
    const a = q.jet ? 0.42 * Math.min(1, q.age * 6) * fade * fade : 0.5 * Math.min(1, q.age * 6) * fade;
    if (a < 0.05) continue;
    const rr = (q.r0 + q.age * q.grow) * s * 0.6, n = Math.max(1, Math.round(rr / PIXEL_MAP));
    fx.globalAlpha = Math.round(a * 4) / 4; fx.fillStyle = q.jet ? '#eef7f0' : '#c9d6cc';
    const gx = Math.round(x / PIXEL_MAP), gy = Math.round(y / PIXEL_MAP);
    for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) if (dx * dx + dy * dy <= n * n) fx.fillRect((gx + dx) * PIXEL_MAP, (gy + dy) * PIXEL_MAP, PIXEL_MAP, PIXEL_MAP);
  }
  fx.globalAlpha = 1;
}

const carTime = y => y >= 1 ? `${fmt(y, 1)} years` : y * 12 >= 2 ? `${fmt(y * 12, 0)} months` : (y * 365 < 1.5 ? "about 1 day" : `${fmt(y * 365, 0)} days`);
// The panel has an X: with a plane or ship open it closes that; otherwise it hides the panel
// until the next tap (on the Start page's small map the panel sits over the map)
$('#panel').addEventListener('click', e => {
  if (!e.target.closest('.panel-x')) return;
  if (selected) { selected = null; puffs = []; drawRoute(); drawPlanes(); renderPanel(); }
  else $('#panel').classList.add('closed');
});
function renderPanel() {
  renderPanelInner();
  const f = selected;
  if (f && f.cat === 'private' && isFinite(window.PJ_RATIO)) {
    const pj = document.createElement('p');
    pj.className = 'small';
    pj.textContent = `Private-jet passengers in the air now emit at least ${atLeastFmt(window.PJ_RATIO, 0)} times as much per km as airline passengers.`;
    $('#panel').append(pj);
  }
  if (f && f.est != null && f._lost) {
    const mins = Math.round(f.est + (Date.now() - f._lost) / 6e4);
    const note = document.createElement('p');
    note.className = 'small estnote';
    note.textContent = `Estimated position. This plane flew out of range of the volunteer receivers ${mins < 90 ? mins + ' minutes' : 'about ' + Math.round(mins / 60) + ' hours'} ago, so it is shown moving along its route to ${f.b.city || f.to} at its last speed. Large parts of the world, including most of Africa and the oceans, have no receivers.`;
    const h = $('#panel h3'); h ? h.after(note) : $('#panel').prepend(note);
  }
}
function renderPanelInner() {
  const el = $('#panel');
  el.classList.remove('closed');
  setTimeout(addPanelX);
  if (!selected) {
    el.classList.add('closed'); return;   // nothing over the map until something is tapped
  }
  const f = selected, c = f.co2;
  if (EMBED === 'shipping' || f.road) return renderFreightPanel(el, f);
  if (f.cat === 'other') {
    el.innerHTML = `<div class="small" style="color:#a9cbbf">Other aircraft · ${esc(f.callsign)}</div>
      <h3>${esc(f.model ? `${f.maker ? f.maker + ' ' : ''}${f.model}` : 'Type not identified yet')}</h3>
      <dl class="kv"><dt>Speed</dt><dd>${fmt(f.kmh, 0)} km/h</dd>${f.regCountry ? `<dt>Registered in</dt><dd>${esc(f.regCountry)}</dd>` : ''}</dl>
      <p class="small" style="color:#a9cbbf">${f.model ? 'A type the site has no emissions estimate for (such as light aircraft, helicopters and military aircraft).' : 'Its aircraft type has not been looked up yet; the map identifies a few hundred more aircraft every ten minutes.'}</p>`;
    return;
  }
  if (f.cat === 'trains') return renderTrainPanel(el, f);
  if (f.cat === 'ships') return renderCargoShipPanel(el, f);
  if (f.cat === 'cruise') return renderShipPanel(el, f, c);
  const t = M.typeByCode[f.type];
  if (f.open) return renderOpenPanel(el, f, c, t);
  const airline = M.journeyCO2('A20N', f.km, f.a, f.b);
  // For a private jet the headline is what each person on board is responsible for, compared
  // with an airline seat on the same route: that is the point about private jets
  const pj = f.cat === 'private';
  const head = pj
    ? `<div class="big" style="color:var(--coral)">${c.atLeast ? '<span style="font-size:.45em">at least </span>' : ''}${timesFmt(c.share / airline.share)}×</div><div>the CO₂ per passenger of an airline seat on the same route</div>`
    : `<div class="big">${c.atLeast ? '<span style="font-size:.45em">at least </span>' : ''}${fmt(c.total)}<span style="font-size:.45em"> tonnes of CO₂</span></div><div>emitted on this journey</div>`;
  el.innerHTML = `
    <div class="small" style="color:#a9cbbf">${esc(CAT_NAME[f.cat])} · ${esc(f.callsign)}</div>
    <h3>${esc(f.a.city)} → ${esc(f.b.city)}</h3>
    ${head}
    <dl class="kv">${pj ? `<dt>Whole journey</dt><dd>${tonnes(c.total, undefined, c.atLeast)}</dd><dt>Airline seat, same route</dt><dd>${tonnes(airline.share, 2)}</dd>` : ''}
      <dt>Aircraft</dt><dd>${esc(f.model ? `${f.maker ? f.maker + ' ' : ''}${f.model}` : t.name)}</dd>${f.reg ? `<dt>Registration</dt><dd>${esc(f.reg)}${f.regCountry ? ` (${esc(f.regCountry)})` : ''}</dd>` : ''}
      <dt>Distance</dt><dd>${fmt(f.km, 0)} km</dd>
      ${pj ? `<dt>Fuel burn</dt><dd>${fmt(M.specOf(f.type, f.icao).burn / M.FUEL_KG_PER_LITRE, 1)} L/km</dd>` : ''}
      <dt>Per ${esc(c.unit)}, whole journey</dt><dd>${tonnes(c.share, 2, c.atLeast)}</dd>
      <dt>Per ${esc(c.unit)}, per hour</dt><dd>${tonnes(c.share / f.km * (pj ? M.specOf(f.type, f.icao).cruiseKmh : t.kmh), 2, c.atLeast)}</dd>
    </dl>${pj ? likeForLike(c.share / airline.share) : ''}${treesBlock(c.total, c.atLeast)}
    <details class="howworked"><summary>How this was worked out</summary><p class="small" style="color:#a9cbbf">${esc(c.basis)}. ${TREE_NOTE}</p></details>
    <button id="deselect" style="background:transparent;color:var(--lime);border-color:#2f6b5e">Close</button>`;
  $('#deselect').onclick = () => { selected = null; drawRoute(); drawPlanes(); renderPanel(); };
}

// Panel for a cruise ship: its size, sea distance, CO2 (a conservative estimate) and how that
// compares with flying the same trip, per passenger, using the government's flight figures
// Live aircraft with no published route (mostly private jets): what is known about the aircraft,
// and its CO2 per hour of flying rather than per journey
/* The airline figure counts contrail warming and the private one doesn't (there is no official figure
   for private jets), which flatters the private jet: this gives the comparison with both counting it */
const likeForLike = x => `<p class="small">The airline figure counts the extra warming from contrails; the private one leaves it out, to stay a safe minimum. Counting it for both, at the government's rate for airliners, makes it about ${fmt(x * M.GOV.rf, 1)}×.</p>`;
function renderOpenPanel(el, f, c, t) {
  const air = M.hourlyCO2('A20N', M.typeByCode.A20N.kmh);   // an airliner's seat for an hour at its own cruising speed
  el.innerHTML = `
    <div class="small" style="color:#a9cbbf">${esc(CAT_NAME[f.cat])} · ${esc(f.callsign)}</div>
    <h3>Route not published</h3>
    ${f.cat === 'private'
      ? `<div class="big" style="color:var(--coral)">${c.atLeast ? '<span style="font-size:.45em">at least </span>' : ''}${timesFmt(c.share / air.share)}×</div><div>the CO₂ per passenger of an airline seat flying for the same hour</div>`
      : `<div class="big">${c.atLeast ? '<span style="font-size:.45em">at least </span>' : ''}${fmt(c.total, 2)}<span style="font-size:.45em"> tonnes of CO₂</span></div><div>for every hour it flies</div>`}
    <dl class="kv">${f.cat === 'private' ? `<dt>Per hour of flying</dt><dd>${tonnes(c.total, 2, c.atLeast)}</dd><dt>Airline seat, same hour</dt><dd>${tonnes(air.share, 2)}</dd>` : ''}
      <dt>Aircraft</dt><dd>${esc(f.model ? `${f.maker ? f.maker + ' ' : ''}${f.model}` : t.name)}</dd>
      ${f.reg ? `<dt>Registration</dt><dd>${esc(f.reg)}</dd>` : ''}${f.regCountry ? `<dt>Registered in</dt><dd>${esc(f.regCountry)}</dd>` : ''}
      <dt>Speed</dt><dd>${fmt(f.kmh, 0)} km/h</dd>
      <dt>Per ${esc(c.unit)}, per hour</dt><dd>${tonnes(c.share, 2, c.atLeast)}</dd>
    </dl>${f.cat === 'private' ? likeForLike(c.share / air.share) : ''}${treesBlock(c.total, c.atLeast).replace('would take a year to absorb this', 'would take a year to absorb one hour of its flying')}
    <details class="howworked"><summary>How this was worked out</summary><p class="small" style="color:#a9cbbf">${esc(c.basis)}.</p></details>`;
}
// A CO2 amount whose number and unit never break apart ("0.08 tonnes" stays together)
const tonnes = (v, d, atLeast) => `${atLeast ? 'at least ' : ''}<span style="white-space:nowrap">${(atLeast ? atLeastFmt : fmt)(v, d)} tonnes of CO₂</span>`;
/* Trees needed to absorb a mass of CO2 in a year, as oak silhouettes. A typical mature tree takes
   up around 22 kg of CO2 a year (CPRE, the countryside charity); real trees range widely with
   species and age. Every icon stands for the same 100 trees on every plane and ship, so panels can
   be compared by eye; the last icon is cut to show a part, and very large totals (whole cruises)
   show the first 150 icons and say how many more there are. */
const TREES_PER_ICON = 100, MAX_TREE_ICONS = 150;
const TREE_KG_PER_YEAR = 22;
// What one average person on Earth emits in a year, for scale: 2024 figure, Global Carbon Budget 2025
const WORLD_PER_PERSON_T = 4.7;
const TREE_NOTE = 'Trees: a typical mature tree absorbs around 22 kg of CO₂ a year, according to the CPRE.';
const OAK = '<svg viewBox="0 0 13 12" aria-hidden="true" shape-rendering="crispEdges"><path d="M4 0h5v1h-5zM2 1h9v1h-9zM1 2h11v1h-11zM0 3h13v1h-13zM0 4h13v1h-13zM1 5h11v1h-11zM2 6h9v1h-9zM4 7h5v1h-5zM5 8h1v1h-1zM6 9h1v1h-1zM6 10h1v1h-1zM6 11h1v1h-1z"/></svg>';
function treesBlock(tonnes, atLeast) {
  const n = tonnes * 1000 / TREE_KG_PER_YEAR;
  if (!(n > 0)) return '';
  const unit = TREES_PER_ICON, all = n / unit;
  const capped = all > MAX_TREE_ICONS, whole = capped ? MAX_TREE_ICONS : Math.floor(all), part = capped ? 0 : all - whole;
  const icons = OAK.repeat(whole) + (part > 0.03 ? `<span style="display:inline-block;width:${Math.max(2, Math.round(18 * part))}px;overflow:hidden">${OAK}</span>` : '')
    + (capped ? `<span class="small" style="display:block;color:#a9cbbf">…and ${Math.round(all - MAX_TREE_ICONS).toLocaleString('en-GB')} more icons</span>` : '');
  const shown = n >= 100 ? (atLeast ? Math.floor : Math.round)(n / 10 ** (String(Math.round(n)).length - 2)) * 10 ** (String(Math.round(n)).length - 2) : Math.round(n);
  return `<p class="treeline">${atLeast ? 'At least ' : ''}<b>${shown.toLocaleString('en-GB')}</b> mature trees would take a year to absorb this.</p>
    <div class="trees" role="img" aria-label="${shown.toLocaleString('en-GB')} trees">${icons}</div>
    <p class="small" style="color:#a9cbbf;margin:0">Each tree icon stands for 100 trees, on every plane and ship, so you can compare them.</p>`;
}
function addPanelX() {
  const el = $('#panel');
  if (!el.querySelector('.panel-x')) el.insertAdjacentHTML('afterbegin', '<button class="panel-x" aria-label="Close">×</button>');
}
/* ---------- Trains ----------
   Two kinds, never mixed within a country:
   - By timetable, where the timetable is openly published: data/trains/ (built daily by
     scripts/fetch_trains.py) lists every train in three-hour files, as stops and minutes. A train's
     place is worked out from the clock, along the track between stops. Not tracked positions.
   - Estimated, everywhere else: data/trainlines.json (scripts/build_trainlines.py) has each country's
     real railway lines and roughly how many passenger trains run on them at once. That many are
     spread along the lines, weighted by length, and run up and down them at a typical speed, fewer at
     night. Everyone sees the same ones, as their places come from the clock too.
   trainsNow holds those running at the moment; it is made again every half minute. */
let trainsNow = [], trainsDue = 0, TRAIN_EST = null, TRAIN_IDX = null;
const trainBlocks = new Map(), EST_TRAINS = [];
EST_TRAINS.tracks = [];   // every railway line there is an estimate for
const TRAIN_KG = { gb: M.GOV.rail, world: 0.019 };   // kg CO2e per passenger-km: UK government 2026; IEA world average
const trainKgPerKm = iso => iso === 'GBR' ? TRAIN_KG.gb : TRAIN_KG.world;
// Where a value d falls in a rising list: which step it is in, and how far through it
function stepAt(cum, d) {
  let lo = 0, hi = cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= d) lo = m; else hi = m; }
  return [lo, cum[hi] > cum[lo] ? Math.max(0, Math.min(1, (d - cum[lo]) / (cum[hi] - cum[lo]))) : 0];
}
// Where a train is at a moment: the track, its place, and the point of the track just behind it
// (then keep adding step to go further back)
function trainWhere(f, ms) {
  let pts = f.line, lo, u, on = true;
  if (f.road) [lo, u] = stepAt(f.track.cum, (f.s0 + f.kmh * ms / 36e5) % f.track.km);   // an example lorry, over and over
  else if (f.guess) {
    // Up and down the line: the distance run so far, folded at each end
    const L = f.track.km, d = (f.s0 + f.kmh * ms / 36e5) % (2 * L);
    pts = f.track.pts; on = d < L; [lo, u] = stepAt(f.track.cum, on ? d : 2 * L - d);
  } else [lo, u] = stepAt(f.mins, ms / 6e4 - f.dep);
  const a = pts[lo], b = pts[lo + 1];
  return { pts, ll: [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], back: on ? lo : lo + 1, step: on ? -1 : 1 };
}
const trainAt = (f, ms) => trainWhere(f, ms).ll;
// For drawing: the place now, and which way it faces (kept while it stands at a station)
let trainTick = 0;
function trainPosition(f) {
  const rot = projection.rotate(), key = `${trainTick}|${rot[0]}|${rot[1]}|${projection.scale()}|${mode}`;
  if (f._key === key) return f._flat;
  f._key = key;
  const now = Date.now(), ll = trainAt(f, now); let to = trainAt(f, now + 3e4);
  if (Math.abs(to[0] - ll[0]) + Math.abs(to[1] - ll[1]) > 1e-5) f._dir = [to[0] - ll[0], to[1] - ll[1]];
  const dir = f._dir || [0, 1], n = Math.hypot(dir[0], dir[1]) || 1;
  const a = visible(ll) && projection(ll), b = a && projection([ll[0] + dir[0] / n * 0.05, ll[1] + dir[1] / n * 0.05]);
  return f._flat = a && b ? { x: a[0], y: a[1], deg: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI + 90 } : null;
}
function buildEstimates(d) {
  let seed = 20261216;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const peak = Math.max(...d.hours);
  for (const [iso, c] of Object.entries(d.countries)) {
    const tracks = c.l.map(q => {
      const pts = []; let x = 0, y = 0;
      for (let i = 0; i < q.length; i += 2) { x += q[i]; y += q[i + 1]; pts.push([x / 1000, y / 1000]); }
      const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + M.distanceKm({ lon: pts[i - 1][0], lat: pts[i - 1][1] }, { lon: pts[i][0], lat: pts[i][1] }));
      return { pts, cum, km: cum[cum.length - 1] };
    });
    for (const t of tracks) EST_TRAINS.tracks.push({ iso, t });
    const ends = []; let sum = 0; for (const t of tracks) ends.push(sum += t.km < 15 ? 0 : t.km);   // none run on the short pieces
    const n = Math.ceil(c.n * peak);   // enough for the busiest hour
    for (let i = 0; i < n; i++) {
      const x = rnd() * sum; let lo = 0, hi = ends.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; ends[m] < x ? lo = m + 1 : hi = m; }
      // rank: the share of the average number that must be running for this one to be among them
      const f = { id: `E${iso}${i}`, cat: 'trains', guess: true, open: true, iso, track: tracks[lo], s0: rnd() * 2 * tracks[lo].km, kmh: c.v * (0.8 + 0.4 * rnd()), rank: (i + 0.5) / c.n, progress: 0, km: 100, gap: 0 };
      f.interp = () => trainAt(f, Date.now()); EST_TRAINS.push(f);
    }
  }
}
// One three-hour file: its trains become objects only as they start to run
function trainBlock(b) {
  if (!TRAIN_IDX || b < TRAIN_IDX.first || b > TRAIN_IDX.last) return null;
  if (!trainBlocks.has(b)) {
    trainBlocks.set(b, null);
    fetch(`data/trains/${b}.json?v=${encodeURIComponent(TRAIN_IDX.generated)}`).then(r => r.ok ? r.json() : null).catch(() => null)
      .then(d => { if (d) { trainBlocks.set(b, d); trainsDue = 0; for (const k of trainBlocks.keys()) if (k < b - 1) trainBlocks.delete(k); } });
  }
  return trainBlocks.get(b);
}
// The stops a train passes between two of its own, both included
function viaOf(B, a, b) {
  if (!B.ways) { B.ways = new Map(); for (const w of B.via || []) { B.ways.set(`${w[0]},${w[w.length - 1]}`, w); } }
  const w = B.ways.get(`${a},${b}`); if (w) return w;
  const v = B.ways.get(`${b},${a}`); return v ? v.slice().reverse() : [a, b];
}
const trainObjects = new Map();   // by what identifies a train, so one stays the same object from one file to the next
function trainFrom(B, r) {
  const last = r[r.length - 1], dep = B.t0 + r[3], key = `${r[0] in B.op ? B.op[r[0]].join() : ''}|${r[1]}|${dep}|${B.st[r[5]].slice(0, 2)}|${B.st[last].slice(0, 2)}`;
  let f = trainObjects.get(key);
  if (!f) {
    // Between two of its stops it goes by the track (see via in fetch_trains.py) at an even speed
    const at = i => [B.st[i][1] / 1000, B.st[i][0] / 1000], line = [at(r[5])], mins = [0];
    for (let i = 6; i < r.length; i += 2) {
      const way = viaOf(B, r[i - 1], r[i + 1]).map(at), t0 = r[i - 2], t1 = r[i];
      const cum = [0]; for (let j = 1; j < way.length; j++) cum.push(cum[j - 1] + Math.hypot((way[j][0] - way[j - 1][0]) * Math.cos(way[j][1] * Math.PI / 180), way[j][1] - way[j - 1][1]));
      const all = cum[cum.length - 1] || 1;
      for (let j = 1; j < way.length; j++) { line.push(way[j]); mins.push(t0 + (t1 - t0) * (j === way.length - 1 ? 1 : cum[j] / all)); }
    }
    const end = i => ({ lat: B.st[i][0] / 1000, lon: B.st[i][1] / 1000, city: tidyStation(B.st[i][2] || ''), port: true });
    f = { id: 'T' + key, key, cat: 'trains', op: B.op[r[0]][0], iso: B.op[r[0]][1], label: r[1], km: Math.max(1, r[2]), dep, line, mins, a: end(r[5]), b: end(last), progress: 0, gap: 0 };
    f.kmh = f.km / (mins[mins.length - 1] / 60); f.interp = () => trainAt(f, Date.now()); trainObjects.set(key, f);
  }
  return f;
}
// Some timetables shout: MILANO CENTRALE
const tidyStation = n => n.length > 3 && n === n.toUpperCase() && /[A-Z]/.test(n) ? n.toLowerCase().replace(/(^|[\s.\-/('])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()) : n;
function refreshTrains() {
  trainTick++;
  if (!TRAIN_EST || !shown.trains || Date.now() < trainsDue) return;
  const now = Date.now(), min = now / 6e4, list = [], live = new Set();
  const block = TRAIN_IDX ? Math.floor(now / 36e5 / TRAIN_IDX.blockHours) : 0, B = trainBlock(block);
  if (TRAIN_IDX && min % (60 * TRAIN_IDX.blockHours) > 60 * TRAIN_IDX.blockHours - 10) trainBlock(block + 1);   // the next file, shortly before it is needed
  if (B) for (const r of B.tr) { const t = min - B.t0 - r[3]; if (t >= 0 && t <= r[r.length - 2]) { const f = trainFrom(B, r); list.push(f); live.add(f.key); } }
  for (const k of trainObjects.keys()) if (!live.has(k)) trainObjects.delete(k);
  // While a country's timetable is still loading its estimates are held back, so trains don't jump
  const covered = TRAIN_IDX && block <= TRAIN_IDX.last ? TRAIN_IDX.countries : {}, hour = now / 36e5 % 24;
  for (const f of EST_TRAINS) {
    if (covered[f.iso]) continue;
    const h = Math.floor((hour + f.track.pts[0][0] / 15 + 24) % 24);   // local time, by the sun
    if (f.rank < TRAIN_EST.hours[h]) list.push(f);
  }
  for (const f of list) { const p = trainAt(f, now); f.lon = p[0]; f.lat = p[1]; f._v = null; f.gap = 0; }
  trainsNow = spaceOut(list); trainsDue = now + 3e4;
  renderTrainsNote();
}
function renderTrainsNote() {
  const el = $('#trainsnote'); if (!el) return;
  if (!TRAIN_EST && shown.trains) return;   // still loading
  el.hidden = !shown.trains || !trainsNow.length; if (el.hidden) return;
  const by = trainsNow.filter(f => !f.guess).length, names = TRAIN_IDX && by ? Object.keys(TRAIN_IDX.countries).map(i => (TRAIN_EST.countries[i] || {}).name || (TRAIN_IDX.names || {})[i]).filter(Boolean).sort() : [];
  const round = n => (n >= 1000 ? Math.round(n / 100) * 100 : Math.round(n / 10) * 10).toLocaleString('en-GB');
  el.innerHTML = `<b style="color:${CAT_COLOUR.trains}">Trains</b>: about ${round(trainsNow.length)} passenger trains are running now; more of them appear as you zoom in. ` +
    (names.length ? `In ${names.length} ${names.length === 1 ? 'country' : 'countries'} (${esc(names.join(', '))}) each is placed by its published timetable, not tracked. Elsewhere there is no open timetable to use, so ` : 'For now, ') +
    `the number is estimated from how far people travel by train in each country, and the trains are spread along its real railway lines, with the towns on the line shown as its stations.`;
}
/* Panel for a train: what one passenger's share of it emits, against flying or driving as far */
function renderTrainPanel(el, f) {
  const muted = 'class="small" style="color:#a9cbbf"', rate = trainKgPerKm(f.iso), gb = f.iso === 'GBR', kg = (v, d) => `<span style="white-space:nowrap">${fmt(v, d ?? (v < 10 ? 1 : 0))} kg of CO₂</span>`;
  const place = { country: gb ? 'United Kingdom' : '' }, flyRate = M.journeyCO2('A20N', 1000, place, place).share;   // tonnes per 1,000 km is kg per km
  const country = (TRAIN_EST.countries[f.iso] || {}).name || (TRAIN_IDX && TRAIN_IDX.names || {})[f.iso] || '';
  const how = `${rate} kg of CO₂ per passenger for each km: ${gb ? 'the UK government\'s 2026 figure for national rail' : 'the world average for rail, from the International Energy Agency. Electric trains on clean power emit less, and diesel trains more'}. The flight figure is the UK government's average and counts the extra warming from contrails.${f.guess ? '' : ' Driving alone can emit more than one seat on a full plane, because one person has the whole car\'s fuel to themselves. Share the car and it emits less, and flights within the UK are worse than driving either way.'}`;
  let head;
  if (f.guess) {
    head = `<div ${muted}>Estimated train</div><h3>Passenger train${country ? ' in ' + esc(country.replace(/^People's Republic of /, '')) : ''}</h3>
      <div class="big" style="color:${CAT_COLOUR.trains}">${fmt(flyRate / rate, 1)}×</div><div>less CO₂ than flying, for each passenger</div>
      <dl class="kv"><dt>500 km by train</dt><dd>${kg(rate * 500)}</dd><dt>500 km by car, two people</dt><dd>${kg(M.GOV.car * 250)}</dd><dt>500 km by plane</dt><dd>${kg(flyRate * 500)}</dd><dt>500 km by car, alone</dt><dd>${kg(M.GOV.car * 500)}</dd></dl>
      <p>About ${TRAIN_EST.countries[f.iso].n.toLocaleString('en-GB')} passenger trains run here at an average moment. This country has no openly published timetable we can use, so this marker shows a typical train on a real railway line, not a particular service.</p>`;
  } else {
    const min = Date.now() / 6e4 - f.dep, left = f.mins[f.mins.length - 1] - min, span = m => m >= 60 ? `${Math.floor(m / 60)} h ${Math.round(m % 60)} min` : `${Math.max(0, Math.round(m))} min`;
    const gc = M.distanceKm(f.a, f.b), fly = gc * flyRate;
    head = `<div ${muted}>Passenger train · ${esc(f.op)}${f.label ? ' · ' + esc(f.label) : ''}</div><h3>${esc(f.a.city)} → ${esc(f.b.city)}</h3>
      <p style="margin:.2em 0 .6em">Left ${span(min)} ago, ${left > 0 ? `due in ${span(left)}` : 'due now'}, by the timetable.</p>
      <div class="big" style="color:${CAT_COLOUR.trains}">${fmt(f.km * rate, f.km * rate < 10 ? 1 : 0)}<span style="font-size:.45em"> kg of CO₂</span></div><div>for each passenger going the whole way</div>
      <dl class="kv"><dt>Distance</dt><dd>about ${fmt(f.km, 0)} km</dd>${gc >= 150 ? `<dt>Flying the same trip</dt><dd>${kg(fly)}</dd>` : ''}<dt>Driving, two people</dt><dd>${kg(f.km * M.GOV.car / 2)}</dd><dt>Driving alone</dt><dd>${kg(f.km * M.GOV.car)}</dd></dl>
      <p>${gc >= 150 ? `Flying would emit about <b style="color:${CAT_COLOUR.trains}">${fmt(fly / (f.km * rate), 1)}×</b> as much.` : `Driving alone would emit about <b style="color:${CAT_COLOUR.trains}">${fmt(M.GOV.car / rate, 0)}×</b> as much.`}</p>`;
  }
  el.innerHTML = `${head}<p ${muted}>${how}${f.guess ? '' : ' Position worked out from the timetable, along the line between its stations.'}</p>
    <button id="deselect" style="background:transparent;color:var(--lime);border-color:#2f6b5e">Close</button>`;
  $('#deselect').onclick = () => { selected = null; drawRoute(); drawPlanes(); renderPanel(); };
}
// The rails: worked out from the timetables for the countries that have one, Natural Earth's for the rest
async function loadRails() {
  const found = TRAIN_IDX ? await fetch('data/trains/rails.json?v=' + encodeURIComponent(TRAIN_IDX.generated)).then(r => r.ok ? r.json() : null).catch(() => null) : null;
  const net = [], seen = new Set();
  if (found) for (const q of found.lines) {
    const pts = []; let x = 0, y = 0; for (let i = 0; i < q.length; i += 2) { x += q[i]; y += q[i + 1]; pts.push([x / 1000, y / 1000]); }
    net.push(netLine(pts));
  }
  for (const f of EST_TRAINS.tracks) if (!(found && TRAIN_IDX.countries[f.iso]) && !seen.has(f.t)) { seen.add(f.t); net.push(netLine(f.t.pts)); }
  // Where an estimated country's line ends at the border of one with a timetable, carry it on to the
  // nearest station over there, if there is one within 25 km
  if (found) {
    const cells = new Map(), key = (x, y) => Math.floor(x * 4) * 10000 + Math.floor(y * 4);
    for (const l of net.slice(0, found.lines.length)) for (let i = 0; i < l.n; i++) { const x = l.ll[i * 2], y = l.ll[i * 2 + 1], k = key(x, y); cells.has(k) ? cells.get(k).push([x, y]) : cells.set(k, [[x, y]]); }
    const ends = new Map(), drawn = net.slice(found.lines.length);
    for (const l of drawn) for (let i = 0; i < l.n; i++) { const k = `${l.ll[i * 2].toFixed(3)},${l.ll[i * 2 + 1].toFixed(3)}`; ends.set(k, (ends.get(k) || 0) + 1); }
    for (const l of drawn) for (const i of [0, l.n - 1]) {
      const x = l.ll[i * 2], y = l.ll[i * 2 + 1]; if (ends.get(`${x.toFixed(3)},${y.toFixed(3)}`) > 1) continue;
      let best = null, bd = 25;
      for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) for (const q of cells.get(key(x + a / 4, y + b / 4)) || []) { const d = M.distanceKm({ lon: x, lat: y }, { lon: q[0], lat: q[1] }); if (d < bd) { bd = d; best = q; } }
      if (best && bd > 0.05) net.push(netLine([[x, y], best]));
    }
  }
  NET = net;
  STATIONS = Object.entries(TRAIN_EST.countries).flatMap(([iso, v]) => (v.s || []).map(([x, y, name]) => ({ lon: x / 100, lat: y / 100, name, iso })));
  indexStations();
  drawCanvas(); drawPlaces();
}
// Fetched the first time trains are ticked on
let trainsAsked = false;
function loadTrains() {
  if (trainsAsked) return; trainsAsked = true;
  const note = $('#trainsnote'); note.hidden = false; note.textContent = 'Loading trains…';
  const get = u => fetch(u).then(r => r.ok ? r.json() : null).catch(() => null);
  Promise.all([get('data/trainlines.json?v=' + window.SITE_V), get('data/trains/index.json?t=' + Math.floor(Date.now() / 36e5)), worldP]).then(([est, idx]) => {
    if (!est) { trainsAsked = false; note.textContent = 'The trains could not be loaded. Untick and tick them to try again.'; return; }
    TRAIN_EST = est; TRAIN_IDX = idx && Date.now() / 36e5 / idx.blockHours < idx.last + 1 ? idx : null;
    buildEstimates(est); loadRails();
    if (TRAIN_IDX) $('#src-trains').textContent = [...new Set(Object.values(TRAIN_IDX.countries).flat())].join('; '); refreshTrains(); drawPlanes();
  }).catch(() => {});
}
/* ---------- The Start page's shipping map (?embed=shipping) ----------
   The same parcel brought by air, by lorry across Europe, or sent domestically. The planes are the
   live cargo planes of the main map. Nobody publishes where lorries are, so those are examples on
   main roads between real cities, and the page says so. Each panel gives one kilogram's share. */
let freightWay = 'air';
let lorryFlights = [], lorriesOn = false;   // example lorries: on the main map and in the Start page's freight window
const FREIGHT = { air: M.GOV.cargo, road: 0.10356, rail: 0.02583, sea: M.GOV.sea };   // kg CO2e per tonne-km, UK government 2026: average laden HGV; freight train; container ship
const LORRY_KMH = 70, HOME_KM = 300;
{
  const C = { London: [-0.12, 51.5], Dover: [1.31, 51.13], Calais: [1.86, 50.95], Brussels: [4.35, 50.85], Cologne: [6.96, 50.94], Birmingham: [-1.9, 52.48], Daventry: [-1.16, 52.26], Preston: [-2.7, 53.76], Carlisle: [-2.93, 54.9], Budapest: [19.04, 47.5], Doncaster: [-1.13, 53.52],
    Istanbul: [28.98, 41.01], Bucharest: [26.1, 44.43], Milan: [9.19, 45.46], Warsaw: [21.01, 52.23], Madrid: [-3.7, 40.42], Rotterdam: [4.48, 51.92], Manchester: [-2.24, 53.48], Leeds: [-1.55, 53.8], Edinburgh: [-3.19, 55.95], Glasgow: [-4.25, 55.86], Cardiff: [-3.18, 51.48], Plymouth: [-4.14, 50.37], Newcastle: [-1.61, 54.98], Norwich: [1.3, 52.63], Southampton: [-1.4, 50.9], Aberdeen: [-2.1, 57.15] };
  const toCalais = [[17.1, 48.15], [16.37, 48.21], [13.46, 48.57], [11.08, 49.45], [8.68, 50.11], 'Cologne', 'Brussels', 'Calais', 'Dover', 'London'];
  const ROAD = [
    ['Istanbul', [26.56, 41.68], [24.75, 42.14], [23.32, 42.7], [21.9, 43.32], [20.46, 44.81], 'Budapest', ...toCalais],
    ['Bucharest', [23.8, 44.32], [21.23, 45.75], 'Budapest', ...toCalais],
    ['Milan', [8.95, 46], [8.6, 46.6], [7.59, 47.56], [7.75, 48.58], [6.13, 49.61], 'Brussels', 'Calais', 'Dover', 'London', 'Birmingham'],
    ['Warsaw', [16.93, 52.41], [13.4, 52.52], [9.73, 52.37], 'Cologne', 'Brussels', 'Calais', 'Dover', 'London', 'Birmingham', 'Manchester'],
    ['Madrid', [-2.93, 43.26], [-1.47, 43.49], [-0.58, 44.84], [0.34, 46.58], [1.91, 47.9], [2.35, 48.86], 'Calais', 'Dover', 'London'],
    ['Rotterdam', [4.4, 51.22], [3.22, 51.2], 'Calais', 'Dover', 'London', [0.12, 52.2], [-0.24, 52.57], 'Doncaster', 'Leeds']];
  const HOME = [
    ['Daventry', [-0.42, 51.88], 'London'], ['Daventry', 'Birmingham', 'Preston', 'Carlisle', 'Edinburgh'], ['Daventry', 'Birmingham', 'Preston', 'Carlisle', 'Glasgow'],
    ['Daventry', [-2.24, 51.86], 'Cardiff'], ['Daventry', [-2.24, 51.86], [-2.59, 51.45], [-3.53, 50.72], 'Plymouth'], ['Daventry', [-1.13, 52.63], 'Doncaster', 'Leeds'],
    ['Daventry', [-1.13, 52.63], 'Doncaster', [-1.4, 54.5], 'Newcastle'], ['Daventry', [0.12, 52.2], 'Norwich'], ['Daventry', [-1.26, 51.75], 'Southampton'],
    ['Edinburgh', [-3.43, 56.4], 'Aberdeen'], ['Manchester', [-2.99, 53.4], 'Preston']];
  const make = (list, cat, every, least = 2) => list.forEach((way, n) => {
      const pts = way.map(p => typeof p === 'string' ? C[p] : p), cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + 1.1 * M.distanceKm({ lon: pts[i - 1][0], lat: pts[i - 1][1] }, { lon: pts[i][0], lat: pts[i][1] }));   // roads wind: about a tenth longer
      const km = cum[cum.length - 1], track = { pts, cum, km }, count = Math.max(least, Math.round(km / every)), end = x => ({ lon: C[x][0], lat: C[x][1], city: x, port: true });
      for (let i = 0; i < count; i++) {
        const f = { id: `${cat}${n}-${i}`, cat, road: true, callsign: 'Lorry', track, line: pts, km, kmh: LORRY_KMH, s0: (i + 0.3 * (n % 3)) / count * km, progress: 0, a: end(way[0]), b: end(way[way.length - 1]) };
        f.interp = () => trainAt(f, Date.now()); flights.push(f); lorryFlights.push(f);
      }
    });
  window.addLorries = () => {
    if (lorriesOn) return; lorriesOn = true;
    make(ROAD, 'road', 170); make(HOME, 'home', 60);   // one lorry every 170 km of road, 60 km at home
    make(ROAD, 'rail', 420);                            // and an example goods train on the same corridors
    NET = ROAD.map(l => netLine(l.map(p => typeof p === 'string' ? C[p] : p)));
    freightTick();
    // The rest of the world: example lorries on the road between towns in each country (scripts/build_lorries.py)
    fetch('data/lorries.json?v=' + window.SITE_V).then(r => r.ok ? r.json() : null).catch(() => null).then(d => {
      if (!d || !d.routes) return;
      const world = d.routes.map(r => { C[r.a] = r.pts[0]; C[r.b] = r.pts[2]; return [r.a, r.pts[1], r.b]; });
      make(world, 'road', 600, 1);
      NET = NET.concat(world.map(l => netLine(l.map(p => typeof p === 'string' ? C[p] : p))));
      freightTick(); drawCanvas(); drawPlanes();
    });
  };
  if (EMBED === 'shipping') window.freightLoad = () => {
    window.addLorries();
    const flag = x => ({ Istanbul: '🇹🇷', Bucharest: '🇷🇴', Milan: '🇮🇹', Warsaw: '🇵🇱', Madrid: '🇪🇸', Rotterdam: '🇳🇱', Calais: '🇫🇷', Brussels: '🇧🇪', Cologne: '🇩🇪', Budapest: '🇭🇺' }[x] || '🇬🇧');
    const places = list => [...new Set(list.flatMap(l => [l[0], l[l.length - 1]]))]   // named: where each road starts and ends
     .map(x => ({ iata: x, city: x, flag: flag(x), lon: C[x][0], lat: C[x][1] }));
    const set = way => {
      freightWay = way; selected = hovered = null; renderPanel();
      shown.cargo = way === 'air'; shown.road = way === 'road'; shown.home = way === 'home'; shown.rail = way === 'rail';
      NET = way === 'air' ? [] : (way === 'home' ? HOME : ROAD).map(l => netLine(l.map(p => typeof p === 'string' ? C[p] : p)));
      PORT_SET = way === 'air' ? [] : places(way === 'home' ? HOME : ROAD).filter(p => way === 'home' || p.city !== 'Leeds'); portPlan = null;
      gAirports.selectAll('*').remove(); gAirportDots.selectAll('*').remove();
      document.querySelectorAll('#freight-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.way === way)));
      $('#freight-note').textContent = { air: 'Cargo planes in the air now. Tap one.', road: 'Example lorries on main roads to the UK. Tap one.', rail: 'Example goods trains on the same corridors. Tap one.', home: 'Example lorries from UK warehouses. Tap one.' }[way];
      if (way === 'air') setProjection('globe'); else { drawBase(); zoomToPlane({ interp: () => way === 'home' ? [-2.2, 53.6] : [13, 48] }, way === 'home' ? 8 : 2.9); }
    };
    $('#freight-seg').hidden = false; $('#freight-note').hidden = false;
    document.querySelectorAll('#freight-seg button').forEach(b => b.onclick = () => set(b.dataset.way));
    set('air');
  };
}
function freightTick() { trainTick++; const now = Date.now(); for (const f of flights) if (f.road) { const p = trainAt(f, now); f.lon = p[0]; f.lat = p[1]; f._v = null; } }
const parcelCO2 = kg => `<span style="white-space:nowrap">${kg < 1 ? Math.max(1, Math.round(kg * 1000)) + ' g' : fmt(kg, 1) + ' kg'} of CO₂</span>`;
function renderFreightPanel(el, f) {
  const muted = 'class="small" style="color:#b4c4ba"', home = HOME_KM * FREIGHT.road / 1000;
  let name, title, kg, rows, note;
  if (f.cat === 'cargo') {
    const d = f.open ? 1000 : f.km, rate = f.open ? FREIGHT.air.intl : FREIGHT.air[M.haul(f.a, f.b, f.km)];
    kg = d * rate / 1000; name = `Cargo plane · ${esc(f.callsign)}`; title = f.open ? 'Route not published' : `${esc(f.a.city)} → ${esc(f.b.city)}`;
    rows = [['This plane', kg], d < 1500 ? ['Lorry', d * 1.2 * FREIGHT.road / 1000] : ['Container ship', d * 2 * FREIGHT.sea / 1000], ['Sent domestically', home]];
    note = `${f.open ? 'Worked out for each 1,000 km, as its route isn\'t known' : `${fmt(d, 0)} km in a straight line`}, at ${rate} kg of CO₂ per tonne for each km by air, counting the extra warming from contrails. ${d < 1500 ? 'The lorry is taken to go a fifth further.' : 'The ship is taken to go twice as far.'}`;
  } else if (f.cat === 'rail') {
    const gc = M.distanceKm(f.a, f.b), air = gc * FREIGHT.air.short / 1000;
    kg = f.km * FREIGHT.rail / 1000; name = 'Example goods train · across Europe'; title = `${esc(f.a.city)} → ${esc(f.b.city)}`;
    rows = [['This train', kg], ['Lorry, same trip', f.km * FREIGHT.road / 1000], ['Plane, same trip', air], ['Sent domestically', home]];
    note = `About ${fmt(f.km, 0)} km by rail, at ${FREIGHT.rail} kg of CO₂ per tonne for each km in an average goods train — about a quarter of a lorry's, for the same freight on the same corridor.`;
  } else {
    const gc = M.distanceKm(f.a, f.b), uk = f.cat === 'home', air = gc * (uk ? FREIGHT.air.domestic : FREIGHT.air.short) / 1000;
    kg = f.km * FREIGHT.road / 1000; name = uk ? 'Example lorry · domestic' : 'Example lorry · across Europe'; title = `${esc(f.a.city)} → ${esc(f.b.city)}`;
    rows = [['This lorry', kg], ['Plane, same trip', air], ['Goods train', f.km * FREIGHT.rail / 1000], uk ? ['Flown from Shenzhen', 9600 * FREIGHT.air.long / 1000] : ['Sent domestically', home]];
    note = `About ${fmt(f.km, 0)} km by road, at ${FREIGHT.road} kg of CO₂ per tonne for each km in an average lorry.`;
  }
  const max = Math.max(...rows.map(r => r[1]));
  el.innerHTML = `<div ${muted}>${name}</div><h3>${title}</h3>
    <div class="big" style="color:${CAT_COLOUR[f.cat]}">${kg < 1 ? Math.max(1, Math.round(kg * 1000)) : fmt(kg, 1)}<span style="font-size:.45em"> ${kg < 1 ? 'g' : 'kg'} of CO₂</span></div><div>to bring a 1 kg parcel this way${f.open ? ', every 1,000 km' : ''}</div>
    <div class="fbars">${rows.map(([n, v]) => `<div><span>${n}</span><i style="width:${Math.max(0.6, 100 * v / max)}%${v === max ? ';background:var(--coral)' : ''}"></i><b>${parcelCO2(v)}</b></div>`).join('')}</div>
    <p ${muted}>${note} "Sent domestically" is ${HOME_KM} km by lorry, using UK government 2026 figures. The van to your door is left out, as it is much the same for all of them.</p>
    <button id="deselect" style="background:transparent;color:var(--lime);border-color:#5d6b61">Close</button>`;
  $('#deselect').onclick = () => { selected = null; drawRoute(); drawPlanes(); renderPanel(); };
}
/* Panel for a cargo ship. The data doesn't say which vessel it is, so there is no name, route or
   tonnage: it gives what moving goods by sea emits against by air, and shipping's total. */
function renderCargoShipPanel(el, f) {
  const air = M.GOV.cargo.intl, sea = SEA_KG_PER_TKM, muted = 'class="small" style="color:#a9cbbf"';
  el.innerHTML = `
    <div ${muted}>Estimated position</div>
    <h3>Cargo ship</h3>
    <p>${f.moored ? 'Many ships spend time waiting in or near port here.' : 'Cargo ships pass through here along a shipping lane.'} It is one of about ${LANES.avgAtSea.toLocaleString('en-GB')} at sea or in port at any moment, each with its own marker on this map.</p>
    <div class="big" style="color:#5fd3c4">${fmt(air / sea, 0)}×</div><div>less CO₂ than air freight, for each tonne of goods carried the same distance by container ship</div>
    <dl class="kv"><dt>One tonne, 10,000 km by sea</dt><dd>${tonnes(sea * 10, 2)}</dd><dt>One tonne, 10,000 km by air</dt><dd>${tonnes(air * 10, 1)}</dd></dl>
    <p>Cleaner per tonne, but vast in total: shipping of all kinds emitted 1,056 million tonnes of CO₂ in 2018, about 2.9% of the world's total.</p>
    <p ${muted}>UK government freight conversion factors: ${sea} kg of CO₂ per tonne-km for an average container ship, ${air} for air freight, which counts the extra warming from contrails. Other types of cargo ship differ. Shipping total: International Maritime Organization, Fourth Greenhouse Gas Study (2020). Position: estimated from where cargo ships spent their time, according to Global Fishing Watch, which does not give the place or name of each vessel; its direction follows the lane, and its speed under way is taken as ${CARGO_SHIP_KMH} km/h.</p>
    <button id="deselect" style="background:transparent;color:var(--lime);border-color:#2f6b5e">Close</button>`;
  $('#deselect').onclick = () => { selected = null; drawRoute(); drawPlanes(); renderPanel(); };
}
function renderShipPanel(el, f, c) {
  if (f.real) return renderRealShipPanel(el, f, c);
  const z = M.cruiseSizeById[f.size], flyKm = M.distanceKm(f.a, f.b);
  const fly = M.journeyCO2('A20N', flyKm, f.a, f.b);
  el.innerHTML = `
    <div class="small" style="color:#a9cbbf">Cruise ship · ${esc(z.name.toLowerCase())}, about ${z.berths.toLocaleString('en-GB')} passengers</div>
    <h3>${esc(f.a.city)} → ${esc(f.b.city)}</h3>
    <div class="big"><span style="font-size:.45em">at least </span>${atLeastFmt(c.total)}<span style="font-size:.45em"> tonnes of CO₂</span></div><div>emitted on this voyage</div>
    <dl class="kv">
      <dt>Distance by sea</dt><dd>${fmt(f.km, 0)} km</dd>
      <dt>Per passenger</dt><dd>${tonnes(c.share, 2, true)}</dd>
      <dt>Flying the same trip</dt><dd>${tonnes(fly.share, 2)}</dd>

    </dl>${treesBlock(c.total, true)}
    <p>Per passenger, that is at least <b style="color:var(--gold)">${atLeastFmt(c.share / fly.share, 1)}×</b> the emissions of flying the same trip, and that is a generous comparison: the flight figure includes the extra warming planes cause high up (from the vapour trails they leave, called contrails, and other gases), which adds about 70% to their impact. Count only CO₂ for both and the cruise is about ${fmt(M.GOV.rf * c.share / fly.share, 1)}×.</p>
    <details class="howworked"><summary>How this was worked out</summary><p class="small" style="color:#a9cbbf">${esc(c.basis)}.</p></details>
    <button id="deselect" style="background:transparent;color:var(--lime);border-color:#2f6b5e">Close</button>`;
  $('#deselect').onclick = () => { selected = null; drawRoute(); drawPlanes(); renderPanel(); };
}

function renderRealShipPanel(el, f, c) {
  const v = f.voyage, cr = currentCruise(f), when = t => new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const flyKm = M.distanceKm(f.a, f.b), fly = M.journeyCO2('A20N', flyKm, f.a, f.b);
  const crCO2 = cr ? M.cruiseCO2ForPax(f.pax, cr.km) : null;
  const now = f.inPort ? `In port at ${esc(M.portById[f.inPort].city)}, sailing for ${esc(f.b.city)} ${when(f.leg.depT)}`
    : `Sailing ${esc(f.a.city)} → ${esc(f.b.city)}, due ${when(f.leg.arrT)}`;
  el.innerHTML = `
    <div class="small" style="color:#a9cbbf">Cruise ship · ${esc(v.line)} · ${f.pax.toLocaleString('en-GB')} passengers</div>
    <h3>${esc(v.name)}</h3>
    <p style="margin:.2em 0 .6em">${now}</p>
    ${crCO2 ? `<div class="big"><span style="font-size:.45em">at least </span>${atLeastFmt(crCO2.total, 0)}<span style="font-size:.45em"> tonnes of CO₂</span></div>
      <div>for this cruise${cr.title ? `: ${esc(cr.title)}` : ''} (${esc(cr.start.slice(8))}/${esc(cr.start.slice(5, 7))} to ${esc(cr.end.slice(8))}/${esc(cr.end.slice(5, 7))})</div>` : ''}
    <dl class="kv">
      ${cr ? `<dt>Cruise distance by sea</dt><dd>${fmt(cr.km, 0)} km</dd><dt>Per passenger, whole cruise</dt><dd>${tonnes(crCO2.share, 2, true)}</dd>` : ''}
      <dt>This leg</dt><dd>${esc(f.a.city)} → ${esc(f.b.city)}, ${fmt(f.km, 0)} km</dd>
      <dt>This leg, per passenger</dt><dd>${tonnes(c.share, 2, true)}</dd>
      <dt>Flying the same leg</dt><dd>${tonnes(fly.share, 2)}</dd>
    </dl>${treesBlock(crCO2 ? crCO2.total : c.total, true)}
    <p>On this leg, each passenger emits at least <b style="color:var(--gold)">${atLeastFmt(c.share / fly.share, 1)}×</b> as much as flying it, even though the flight figure includes the extra warming from planes' vapour trails (contrails), which ships don't make.</p>
    <details class="howworked"><summary>How this was worked out</summary><p class="small" style="color:#a9cbbf">${esc(c.basis)}. Position estimated from the ship's published itinerary (cruisetimetables.com), not tracked live; times are converted from local port time approximately. <a href="${esc(v.paxSource)}" target="_blank" rel="noopener" style="color:inherit">Passenger capacity source</a>.</p></details>
    <button id="deselect" style="background:transparent;color:var(--lime);border-color:#2f6b5e">Close</button>`;
  $('#deselect').onclick = () => { selected = null; drawRoute(); drawPlanes(); renderPanel(); };
}

function renderSummary() {
  const aircraft = flights.filter(f => f.cat !== 'cruise' && !f.road);   // the example lorries are not aircraft
  const all = aircraft.filter(f => f.cat !== 'other');   // identified aircraft, which have emissions estimates
  // Per-km comparisons and totals only use flights with a known route
  const vis = all.filter(f => !f.open);
  const priv = vis.filter(f => f.cat === 'private'), air = vis.filter(f => f.cat === 'airline');
  const perPkm = arr => d3.sum(arr, f => f.co2.share) / d3.sum(arr, f => f.km);
  let ratio = perPkm(priv) / perPkm(air);
  // Live data: most private jets have no published route, so compare them per hour of flying
  if (!(priv.length >= 3 && isFinite(ratio))) {
    const op = all.filter(f => f.cat === 'private');
    ratio = op.length ? d3.mean(op, f => f.open ? f.co2.share / M.specOf(f.type, f.icao).cruiseKmh : f.co2.share / f.km) / (M.GOV.pax.intl / 1000) : NaN;
  }
  const total = d3.sum(vis, f => f.co2.total);
  window.PJ_RATIO = ratio;   // shown in the info for a private plane, not in the headline
  $('#finding').textContent = 'Flights overhead right now, and what they emit.';
  const figs = [
    ['Aircraft in the air now', aircraft.length.toLocaleString('en-GB')],
    ['of identified flights are private jets', `${fmt(all.filter(f => f.cat === 'private').length / all.length * 100, 0)}%`, true],
    [LIVE ? 'emitted on the journeys with known routes' : 'emitted by these flights', `${fmt(total, 0)} tonnes of CO₂`],
    ['Cargo flights', all.filter(f => f.cat === 'cargo').length]
  ];
  $('#figs').innerHTML = figs.map(([l, v, hot]) => `<div class="${hot ? 'hot' : ''}"><b>${esc(v)}</b>${esc(l)}</div>`).join('');
}

/* Picking, as in strategy games: the plane nearest the cursor within a generous radius is
   highlighted, and a click selects whatever is highlighted. The current highlight is "sticky":
   another plane only takes over when it is clearly closer, so the glow does not flicker
   between neighbours. Touch gets a larger radius than a mouse. */
const PICK_PX = { mouse: 22, pen: 22, touch: 34 };
const STICKY = 1.3;
const hoverLabel = d3.select(svg.node().parentNode).append('div').attr('class', 'hoverlabel').attr('aria-hidden', 'true').style('display', 'none');
function pick(event, pointerType) {
  const [mx, my] = d3.pointer(event, svg.node());                 // pointer in map units (viewBox)
  const unitsPerPx = W / svg.node().getBoundingClientRect().width;
  const radius = (PICK_PX[pointerType] || 22) * unitsPerPx;
  const t = viewT();
  let best = null, bestD = Infinity, curD = Infinity;
  for (const list of [shipsDrawn, trainsDrawn, flights]) for (const f of list) {
    if (!shown[f.cat] || !f._p) continue;
    const [x, y] = t.apply([f._p.x, f._p.y]);
    const d = Math.hypot(x - mx, y - my);
    if (f === hovered) curD = d;
    if (d < bestD) { bestD = d; best = f; }
  }
  if (hovered && curD <= radius && curD <= bestD * STICKY) return hovered;
  return bestD <= radius ? best : null;
}
function setHover(f) {
  if (f === hovered) return;
  hovered = f;
  svg.style('cursor', f ? 'pointer' : null);
  drawPlanes(); drawHoverLabel();
}
function drawHoverLabel() {
  const f = hovered;
  if (!f || !f._p) { hoverLabel.style('display', 'none'); return; }
  const dpr = planeCanvas.width / Math.max(1, svg.node().clientWidth);
  hoverLabel.style('display', null).style('left', `${f._sx / dpr + 12}px`).style('top', `${f._sy / dpr - 10}px`)
    .text(f.road ? `${f.a.city} → ${f.b.city}` : f.cat === 'ships' ? 'Cargo ship' : f.cat === 'trains' ? (f.guess ? 'Passenger train (estimated)' : `${f.label ? f.label + ' · ' : ''}${f.a.city} → ${f.b.city}`) : f.real ? `${f.callsign} · ${f.inPort ? 'in ' + M.portById[f.inPort].city : f.a.city + ' → ' + f.b.city}` : f.cat === 'other' ? (f.model || f.callsign) : f.b ? `${f.a.city} → ${f.b.city}` : `${f.reg || f.callsign}${f.model ? ' · ' + f.model : ''}`);
}
svg.on('pointermove', e => { if (!e.buttons) setHover(pick(e, e.pointerType)); })
  .on('pointerleave', () => setHover(null))
  .on('click', e => { const f = pick(e, e.pointerType || 'mouse'); if (f) select(f); else if (selected) { selected = null; drawRoute(); drawPlanes(); renderPanel(); } });

let prevT = d3.zoomIdentity, zoomAnchor = null;
// Remember where the pointer is, so zooming (wheel, pinch, double-click) can centre on it
svg.on('dblclick.anchor', e => { zoomAnchor = d3.pointer(e, svg.node()); }, true)
  .on('touchmove.anchor', e => { if (e.touches.length === 2) { const p = d3.pointers(e, svg.node()); zoomAnchor = [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2]; } }, { passive: true, capture: true });
const zoom = d3.zoom().scaleExtent([1, MAX_ZOOM]).translateExtent([[0, 0], [W, H]])
  .on('start', e => { if (e.sourceEvent) spinning = false; })
  .on('zoom', e => {
    const t = e.transform;
    camMoved = performance.now();
    if (mode === 'globe') {
      // Drag turns the globe (slower when zoomed in); scroll or pinch changes its size
      const src = e.sourceEvent, zooming = t.k !== prevT.k;
      if (src && !zooming) {
        const r = projection.rotate(), sens = 0.3 / t.k;
        projection.rotate([r[0] + (t.x - prevT.x) * sens, Math.max(-85, Math.min(85, r[1] - (t.y - prevT.y) * sens))]);
      }
      // Zoom towards the cursor: note the place under the pointer, change the scale, then turn
      // the globe until that place is back under the pointer (a few small corrections converge).
      const anchor = zooming && zoomAnchor ? projection.invert(zoomAnchor) : null;
      projection.scale(globeBase * t.k);
      if (anchor && visible(anchor)) {
        for (let i = 0; i < 12; i++) {
          const now = projection.invert(zoomAnchor); if (!now) break;
          const r = projection.rotate();
          projection.rotate([r[0] + (now[0] - anchor[0]), Math.max(-85, Math.min(85, r[1] + (now[1] - anchor[1])))]);
        }
      }
      prevT = t; needBase = true;
    } else {
      // Zooming keeps the place under the pointer there. The sums d3 does are right for the equator only,
      // so away from it the map is turned by the difference
      const was = zoomAnchor && t.k !== k ? projection.invert(flatT.invert(zoomAnchor)) : null;
      applyFlat(t);
      const is = was && projection.invert(flatT.invert(zoomAnchor));
      if (is && Math.abs(is[0] - was[0]) < 90) {
        const fixed = d3.zoomIdentity.translate(t.x + (is[0] - was[0]) * Math.PI / 180 * t.k * flatPPR, t.y).scale(t.k);
        svg.node().__zoom = fixed; applyFlat(fixed);
      }
      // Flat maps only redraw the coastline when crossing the detail threshold
      if ((k > DETAIL_ZOOM) !== drawnDetail && (k <= DETAIL_ZOOM || detail) || (k > DETAIL_ZOOM && !detail)) needBase = true;
    }
    gesturing = !!e.sourceEvent;
    scheduleRedraw();
  })
  .on('end', () => {
    gesturing = false;
    if (mode === 'globe') needBase = true;
    else { const n = svg.node(), w = wrapT(n.__zoom); if (w !== n.__zoom) n.__zoom = w; }   // same view, numbers kept small
    scheduleRedraw();
  });   // redraw at full precision once settled

/* Zoom and drag events can arrive several times per screen frame; the map is redrawn at most
   once per frame. On phones the airport labels (the costliest part to lay out) are left as
   they are while a finger is moving, and placed again as soon as it lifts. */
let needBase = false, redrawQueued = false;
function scheduleRedraw() {
  if (redrawQueued) return;
  redrawQueued = true;
  requestAnimationFrame(() => {
    redrawQueued = false;
    // (The cruise embed only has a few dozen ports, so they always follow the globe as it turns)
    // While the map is being dragged or zoomed the airport and station names are left off: they are placed again as soon as it settles
    const labelsNow = !gesturing || !!EMBED;
    // On phones the names are hidden mid-gesture (placing them every frame is the slow part), but
    // the dots keep following the map, or they would sit still and then jump when the finger lifts
    gAirports.attr('display', !labelsNow ? 'none' : null); placesCanvas.style.display = labelsNow ? '' : 'none';
    if (needBase) { needBase = false; drawBase(!labelsNow); }
    else { if (mode !== 'globe') drawCanvas(); if (labelsNow) drawAirports(); }
    if (!labelsNow) moveDots();
    drawPlanes(); drawRoute(); drawHoverLabel();
  });
}
svg.call(zoom);

/* Smooth wheel zoom, as in map and strategy games. Each wheel step moves a target zoom level;
   every frame the map eases a quarter of the way towards it, always keeping the point under the
   cursor fixed. Fast scrolling just pushes the target further, so it never stutters. */
zoom.filter(e => (!e.ctrlKey || e.type === 'wheel') && !e.button && e.type !== 'wheel');
let wheelTarget = null, wheelPoint = null, wheelTimer = null;
svg.on('wheel.smooth', e => {
  e.preventDefault(); spinning = false;
  const [lo, hi] = zoom.scaleExtent();
  if (wheelTarget === null) wheelTarget = d3.zoomTransform(svg.node()).k;
  const step = -e.deltaY * (e.deltaMode === 1 ? 0.05 : e.deltaMode ? 1 : 0.002) * (e.ctrlKey ? 10 : 1);
  wheelTarget = Math.max(lo, Math.min(hi, wheelTarget * Math.pow(2, step)));
  wheelPoint = zoomAnchor = d3.pointer(e, svg.node());
  if (wheelTimer) return;
  wheelTimer = d3.timer(() => {
    const k0 = d3.zoomTransform(svg.node()).k;
    const done = Math.abs(Math.log(wheelTarget / k0)) < 0.003;
    svg.call(zoom.scaleTo, done ? wheelTarget : k0 * Math.pow(wheelTarget / k0, 0.25), wheelPoint);
    if (done) { wheelTimer.stop(); wheelTimer = null; wheelTarget = null; }
  });
}, { passive: false });
// Zoom bar: 0 to 100% across the zoom range of the current map (log scale, so each step feels the same)
const zoomRange = $('#zoom-range'), zoomPct = $('#zoom-pct');
const zoomBarPct = k => { const [lo, hi] = zoom.scaleExtent(); return Math.max(0, Math.min(100, 100 * Math.log(k / lo) / Math.log(hi / lo))); };
function syncZoomBar() {
  if (!zoomRange || document.activeElement === zoomRange) return;   // do not fight the user while they drag it
  const v = zoomBarPct(d3.zoomTransform(svg.node()).k);
  zoomRange.value = v.toFixed(1); zoomPct.textContent = Math.round(v) + '%';
}
if (zoomRange) {
  zoomRange.addEventListener('input', () => {
    const [lo, hi] = zoom.scaleExtent(), k = lo * Math.pow(hi / lo, zoomRange.value / 100);
    spinning = false; svg.call(zoom.scaleTo, k);
    zoomPct.textContent = Math.round(+zoomRange.value) + '%';
  });
  zoom.on('zoom.bar', syncZoomBar);
  syncZoomBar();
}
// Slow spin on the globe until the user drags or zooms it
let lastSpin = 0;
function spin(now) {
  if (!spinning || mode !== 'globe' || !mapShown) return;
  if (zoomLevel() > 1.05) { spinning = false; return; }   // only spins while showing the whole globe
  if (now - lastSpin > 33) {
    const r = projection.rotate(); projection.rotate([r[0] + 0.12, r[1]]);
    drawBase(); drawPlanes(); drawRoute(); drawHoverLabel(); lastSpin = now;
  }
  requestAnimationFrame(spin);
}

/* Full screen: the browser's own where it has it (iPhones don't), and in any case the map fills the window */
{
  const stage = $('#mapstage'), btn = $('#map-full'), layers = $('#map-layers');
  const set = on => {
    stage.classList.toggle('full', on); document.documentElement.classList.toggle('mapfull', on);
    stage.classList.toggle('nolayers', on && innerWidth < 900); layers.setAttribute('aria-expanded', String(!stage.classList.contains('nolayers')));
    btn.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen'); btn.title = btn.getAttribute('aria-label');
    if (on && stage.requestFullscreen) stage.requestFullscreen().catch(() => {}); else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (on) track('map/fullscreen');
  };
  btn.onclick = () => set(!stage.classList.contains('full'));
  layers.onclick = () => { const off = stage.classList.toggle('nolayers'); layers.setAttribute('aria-expanded', String(!off)); };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && stage.classList.contains('full')) set(false); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && stage.classList.contains('full') && !document.fullscreenElement) set(false); });
  addEventListener('hashchange', () => { if (stage.classList.contains('full')) set(false); });
}
$('#p-globe').onclick = () => setProjection('globe');
$('#p-ee').onclick = () => setProjection('ee');
$('#p-merc').onclick = () => setProjection('merc');
document.querySelectorAll('.chip[data-cat]').forEach(b => b.onclick = () => {
  shown[b.dataset.cat] = !shown[b.dataset.cat];
  b.setAttribute('aria-pressed', shown[b.dataset.cat]);
  if (b.dataset.cat === 'trains') { if (shown.trains) loadTrains(); trainsDue = 0; renderTrainsNote(); drawCanvas(); }
  if (b.dataset.cat === 'road' || b.dataset.cat === 'rail') { if (shown.road || shown.rail) window.addLorries(); drawCanvas(); }
  if (b.dataset.cat === 'ships') { drawCanvas(); const n = $('#lanesnote'); if (n && LANES) n.hidden = !shown.ships; }
  if (['contours', 'tones', 'water'].includes(b.dataset.cat)) drawCanvas();
  if (!EMBED) drawAirports();
  drawPlanes(); drawRoute();
});

// Animate: sample flights advance at 20x real speed; a finished flight starts again.
let SPEEDUP = 20, LIVE = false; const SHIP_SPEEDUP = 400;   // ships are slow: at 20x they would look parked
let last = performance.now(), shipsMoved = last;
let planesDrawn = -Infinity;
function tick(now) {
  const dtHours = (now - last) / 3.6e6 * SPEEDUP; last = now;
  const nowT = Date.now();
  for (const f of flights) {
    if (f.real) { const st = voyageState(f.voyage, nowT); if (st) setVoyageLeg(f, st); continue; }   // real ships follow the clock
    f.progress += f.kmh * dtHours * (f.cat === 'cruise' ? SHIP_SPEEDUP / SPEEDUP : 1) / f.km;
    if (f.progress >= 1) f.progress = 0;
  }
  // Cargo ships sail at real speed, never sped up (moved every ten seconds: they cover 70 m in that
  // time), and stop at the end of their stretch of lane
  if (LANES && now - shipsMoved > 1e4) {
    const h = (now - shipsMoved) / 3.6e6; shipsMoved = now;
    for (const f of LANES.markers) if (!f.moored) f.progress = Math.min(0.99, f.progress + f.kmh * h / f.km);
  }
  // The planes are redrawn every five seconds: at their real speed they move a fraction of a pixel in that time
  if (mapShown && !$('#view-map').hidden) {
    if (EMBED === 'shipping') freightTick(); else { refreshTrains(); if (lorriesOn) freightTick(); }
    if (now - planesDrawn >= 5000) { planesDrawn = now; drawPlanes(); }
    drawHoverLabel();
  }
  setTimeout(() => requestAnimationFrame(tick), 1000);
}

// The point d km from start along a compass heading (degrees clockwise from north), on a sphere
function headingPoint([lon, lat], heading, d) {
  const R = 6371, δ = d / R, θ = heading * Math.PI / 180, φ1 = lat * Math.PI / 180, λ1 = lon * Math.PI / 180;
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return [((λ2 * 180 / Math.PI + 540) % 360) - 180, φ2 * 180 / Math.PI];
}
// The strip under the header says whether the planes are live or sample data
function renderDataNote(data) {
  const el = $('#datanote'); if (!el) return;
  if (data.sample === false) {
    const t = new Date(data.generated);
    el.innerHTML = `Live aircraft positions from the <a href="https://opensky-network.org/" target="_blank" rel="noopener" style="color:inherit">OpenSky Network</a>, updated about every ten minutes (last update ${t.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}). Aircraft types and routes from <a href="https://www.adsbdb.com/" target="_blank" rel="noopener" style="color:inherit">adsbdb.com</a>. Hollow planes have flown out of receiver range (most of Africa and the oceans have none), so their positions are estimated along their route for up to four hours. ${CRUISE_SOURCE === 'real' ? 'Cruise ships are real ships placed on their published itineraries (estimated positions, not tracked).' : 'Cruise ships are examples on real routes.'}`;
  }
}
// Position at fraction t of the way along a route made of points (each step a short great circle)
function alongLine(line) {
  const cum = [0];
  for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + d3.geoDistance(line[i - 1], line[i]));
  const total = cum[cum.length - 1];
  return t => {
    const d = Math.max(0, Math.min(1, t)) * total;
    let i = d3.bisectLeft(cum, d); if (i < 1) i = 1; if (i >= cum.length) i = cum.length - 1;
    const seg = cum[i] - cum[i - 1] || 1;
    return d3.geoInterpolate(line[i - 1], line[i])((d - cum[i - 1]) / seg);
  };
}
/* ---------- Real cruise ships ----------
   data/voyages.json (rebuilt daily from published itineraries) lists each ship's port calls and
   the sea route of each leg between them, with times. A ship's position is worked out from the
   clock: sailing a leg, it is the share of the leg's time that has passed; in port, it is at the
   port. It is an estimate from the schedule, not a tracked position. */
let CRUISE_SOURCE = 'sample', PORT_SET = M.PORTS;
function voyageState(v, t) {
  if (!v._legs) v._legs = v.legs.map(l => ({ ...l, depT: Date.parse(l.dep), arrT: Date.parse(l.arr) }));
  const L = v._legs;
  if (!L.length || t < L[0].depT - 12 * 36e5 || t > L[L.length - 1].arrT + 12 * 36e5) return null;
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    if (t >= l.depT && t <= l.arrT) return { leg: l, progress: (t - l.depT) / Math.max(1, l.arrT - l.depT), inPort: null };
    if (t < l.depT) return { leg: l, progress: 0, inPort: l.from };                       // in port before this leg
  }
  return { leg: L[L.length - 1], progress: 0.999, inPort: L[L.length - 1].to };            // in the last port
}
function setVoyageLeg(f, st) {
  const l = st.leg;
  if (f.leg !== l) {
    f.leg = l; f.a = M.portById[l.from]; f.b = M.portById[l.to]; f.from = l.from; f.to = l.to;
    f.km = l.km; f.line = l.line; f.interp = alongLine(l.line);
    f.kmh = l.km / Math.max(1, (l.arrT - l.depT) / 36e5);
    f.co2 = M.cruiseCO2ForPax(f.pax, l.km);
  }
  f.progress = Math.min(0.999, st.progress); f.inPort = st.inPort;
}
function makeVoyageShip(v, i) {
  const st = voyageState(v, Date.now());
  if (!st || !M.portById[st.leg.from] || !M.portById[st.leg.to]) return null;
  const f = { id: 'V' + i, cat: 'cruise', real: true, callsign: v.name, voyage: v, pax: v.pax };
  setVoyageLeg(f, st);
  return f;
}
// Which of a ship's published cruises it is on now, and that cruise's legs
function currentCruise(f) {
  const today = new Date().toISOString().slice(0, 10), v = f.voyage;
  const c = v.cruises.filter(c => c.start <= today && c.end >= today).sort((x, y) => (x.end > y.end) - (x.end < y.end))[0];
  if (!c) return null;
  const legs = v._legs.filter(l => l.dep.slice(0, 10) >= c.start && l.arr.slice(0, 10) <= c.end);
  return { ...c, legs, km: d3.sum(legs, l => l.km) };
}

const worldP = fetch('vendor/countries-110m.json').then(r => r.json()).then(topo => { worldCountries = splitCountries(topo, boundCircle); worldCoast = { type: 'MultiLineString', coordinates: coastLines(topo) }; return topojson.feature(topo, topo.objects.land); });
Promise.all([worldP, fetch('data/flights.json?v=' + window.SITE_V).then(r => r.json()),
  fetch('data/voyages.json?v=' + window.SITE_V).then(r => r.ok ? r.json() : null).catch(() => null)])
  .then(([land, data, voyages]) => {
    world = land;
    LIVE = data.sample === false;
    SPEEDUP = LIVE ? 1 : 20;   // live planes move at their real speed; sample ones faster so the map looks alive
    const ageH = LIVE ? Math.max(0, (Date.now() - Date.parse(data.generated)) / 3.6e6) : 0;
    flights = data.flights.map(f => {
      // Aircraft not yet identified, or of a type the site has no emissions model for (light
      // aircraft, helicopters, military), are not shown: every plane on the map has an estimate
      if (f.cat === 'other') return null;
      if (!M.typeByCode[f.type]) return null;
      const a = M.airportByCode[f.from], b = M.airportByCode[f.to];
      if (a && b) {
        // A route: along the great circle; live planes start where they were last seen on it
        const km = M.distanceKm(a, b), kmh = f.kmh || M.typeByCode[f.type].kmh;
        let progress = f.progress;
        if (f.lat != null) { const done = M.distanceKm(a, { lat: f.lat, lon: f.lon }); progress = done / Math.max(1, done + M.distanceKm({ lat: f.lat, lon: f.lon }, b)); }
        return { ...f, a, b, km, kmh, progress: Math.min(0.999, progress + kmh * ageH / km), co2: M.journeyCO2(f.type, km, a, b, f.icao),
          interp: d3.geoInterpolate([a.lon, a.lat], [b.lon, b.lat]) };
      }
      if (f.lat == null) return null;
      // No published route (most private jets): carry on along its heading from where it was seen
      const span = 3000, start = [f.lon, f.lat], kmh = f.kmh || M.typeByCode[f.type].kmh;
      const interp = t => headingPoint(start, f.heading || 0, t * span);
      return { ...f, a: null, b: null, km: span, kmh, progress: Math.min(0.999, kmh * ageH / span), open: true,
        co2: M.hourlyCO2(f.type, kmh, f.icao), interp };
    }).filter(Boolean);
    const loaded = Date.parse(data.generated) || Date.now();
    flights.forEach(f => { if (f.est != null) f._lost = loaded; });
    flights.forEach(f => { if (f.from && f.b) { traffic.set(f.from, (traffic.get(f.from) || 0) + 1); traffic.set(f.to, (traffic.get(f.to) || 0) + 1); } });
    // Real cruise ships on their published itineraries (see voyageState); the example ships are
    // only used if that file is missing or has no ship at sea or in port right now
    const real = (voyages && voyages.ships || []).map((v, i) => makeVoyageShip(v, i)).filter(Boolean);
    flights.push(...real);
    flights.push(...lorryFlights);   // the example lorries are kept across each refresh of the live flights
    CRUISE_SOURCE = real.length ? 'real' : 'sample';
    // The ports shown on the cruise maps: those the real ships call at (or the example ports)
    if (real.length) PORT_SET = [...new Set(real.flatMap(f => f.voyage.calls.map(c => c.port)))].map(id => M.portById[id]).filter(Boolean);
    renderDataNote(data);
    // Sample cruise ships, sailing along their sea routes (they share the plane list for drawing)
    if (!real.length) for (const sh of (M.CRUISE_DATA ? M.CRUISE_DATA.ships : [])) {
      const a = M.portById[sh.from], b = M.portById[sh.to], r = M.seaRoute(sh.from, sh.to);
      if (!a || !b || !r) continue;
      flights.push({ id: sh.id, cat: 'cruise', callsign: 'Ship ' + sh.id.slice(1), from: sh.from, to: sh.to, size: sh.size,
        progress: sh.progress, a, b, km: r.km, kmh: 33, line: r.line, co2: M.cruiseCO2(sh.size, r.km), interp: alongLine(r.line) });
    }
    // Airports with flights on the map first (busiest first), then every other airport by size
    const busy = M.AIRPORTS.filter(a => traffic.has(a.iata)).sort((x, y) => traffic.get(y.iata) - traffic.get(x.iata));
    const rest = M.AIRPORTS.filter(a => !traffic.has(a.iata)).sort((x, y) => y.routes - x.routes || y.rank - x.rank);
    // Every country's two best-connected airports always show, even on the world view
    const perCountry = {};
    for (const a of busy.concat(rest)) {
      const n = perCountry[a.iso] = (perCountry[a.iso] || 0) + 1;
      if (n <= 2) TOP_PER_COUNTRY.add(a.iata);
    }
    const top = rest.filter(a => TOP_PER_COUNTRY.has(a.iata)), others = rest.filter(a => !TOP_PER_COUNTRY.has(a.iata));
    AIRPORT_LIST = busy.concat(top, others);
    // Label priority does not depend on live traffic, so the plan never changes as flights move
    const byRoutes = M.AIRPORTS.slice().sort((x, y) => y.routes - x.routes || y.rank - x.rank);
    PLAN_ORDER = byRoutes.filter(a => TOP_PER_COUNTRY.has(a.iata)).concat(byRoutes.filter(a => !TOP_PER_COUNTRY.has(a.iata)));
    fitFrame(); setProjection('globe');   // the live map opens on the globe; Equal Earth and Mercator are one tap away
    if (!EMBED) $('#view-map .seg[aria-label="Map projection"]').hidden = false;   // the Start page's cruise window stays globe-only
    if (EMBED === 'shipping') freightLoad();
    else if (shown.road || shown.rail) window.addLorries();
    if (EMBED === 'cruise' || EMBED === 'shipping') startEmissions();
    renderSummary(); renderPanel();
    requestAnimationFrame(tick);
  })
  .catch(err => { $('#finding').textContent = 'The map data could not load. Run the site through a local server, not by opening the file directly.'; console.error(err); });

/* ---------- Daily game ---------- */
const MAX_GUESSES = 6;
const label = a => `${a.flag} ${a.label}`;

// Airport search: case- and accent-insensitive, matches code, city, airport name or country.
const norm = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const INDEX = M.AIRPORTS.map(a => ({ a, words: norm(a.search).split(/\s+/), all: norm(a.search) }));
const PORT_INDEX = M.GUESS_PORTS.map(a => ({ a, words: norm(a.search).split(/\s+/), all: norm(a.search) }));
function searchAirports(q) {
  q = norm(q); if (!q) return [];
  const terms = q.split(/\s+/);
  return (isTrain() ? TRAIN_SEARCH : isCruise() ? PORT_INDEX : INDEX).map(({ a, words, all }) => {
    if (!terms.every(t => all.includes(t))) return null;          // every typed word must appear
    let score = 0;
    if (norm(a.iata) === q) score += 100;                          // exact code first
    if (norm(a.city).startsWith(q)) score += 50;
    terms.forEach(t => { if (words.some(w => w.startsWith(t))) score += 10; });
    score += (a.rank || 0) * 6;                                   // busier airports first
    return { a, score };
  }).filter(Boolean).sort((x, y) => y.score - x.score || x.a.city.localeCompare(y.a.city)).slice(0, 8).map(r => r.a);
}
function highlight(text, q) {
  const n = norm(text), terms = norm(q).split(/\s+/).filter(Boolean);
  const marks = new Array(text.length).fill(false);
  terms.forEach(t => { let i = n.indexOf(t); while (i >= 0) { for (let j = i; j < i + t.length; j++) marks[j] = true; i = n.indexOf(t, i + 1); } });
  return [...text].map((c, i) => marks[i] ? `<mark>${esc(c)}</mark>` : esc(c)).join('').replace(/<\/mark><mark>/g, '');
}
const destIn = $('#g-dest'), destList = $('#dest-opts');
let destMatches = [], destActive = -1, destChosen = null;
function renderOpts() {
  const open = destMatches.length > 0;
  destList.hidden = !open; destIn.setAttribute('aria-expanded', open);
  destList.innerHTML = destMatches.map((a, i) => `<li role="option" id="opt-${a.iata}" aria-selected="${i === destActive}" data-i="${i}">
    <div>${esc(a.flag)} ${highlight(a.label, destIn.value)}</div><span>${highlight(a.country, destIn.value)}</span></li>`).join('');
  if (destActive >= 0 && destMatches[destActive]) { destIn.setAttribute('aria-activedescendant', 'opt-' + destMatches[destActive].iata); destList.children[destActive].scrollIntoView({ block: 'nearest' }); }
  else destIn.removeAttribute('aria-activedescendant');
}
function chooseDest(a) { destChosen = a; destIn.value = label(a); destMatches = []; destActive = -1; renderOpts(); }
destIn.addEventListener('input', () => { destChosen = null; destMatches = searchAirports(destIn.value); destActive = destMatches.length ? 0 : -1; renderOpts(); });
destIn.addEventListener('keydown', e => {
  if (!destMatches.length) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); destActive = (destActive + 1) % destMatches.length; renderOpts(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); destActive = (destActive - 1 + destMatches.length) % destMatches.length; renderOpts(); }
  else if (e.key === 'Enter' || e.key === 'Tab') { if (destActive >= 0) { if (e.key === 'Enter') e.preventDefault(); chooseDest(destMatches[destActive]); } }
  else if (e.key === 'Escape') { destMatches = []; destActive = -1; renderOpts(); }
});
destList.addEventListener('mousedown', e => { const li = e.target.closest('li'); if (li) { e.preventDefault(); chooseDest(destMatches[+li.dataset.i]); } });
destIn.addEventListener('blur', () => { destMatches = []; destActive = -1; renderOpts(); });
// Aircraft guesses are by size class only; the exact model is shown when the game ends.
$('#g-type').innerHTML = '<option value="">Choose a size</option>' +
  M.SIZES.map(z => `<option value="${z.id}">${esc(z.name)} · ${esc(z.desc)}</option>`).join('');
const COMPASS_ABBR = ['N', 'N.E.', 'E', 'S.E.', 'S', 'S.W.', 'W', 'N.W.'];
/* How far out a guess is, as a colour: red beyond about 4,000 km, amber around 1,500, green as it
   closes on the answer. The same ramp the board uses, so the map and the list agree. */
const GUESS_RAMP = [[0, [95, 211, 196]], [400, [120, 210, 120]], [1000, [214, 211, 106]], [2500, [240, 160, 90]], [5000, [255, 92, 114]]];
function guessColour(km) {
  const r = GUESS_RAMP;
  let i = 0; while (i < r.length - 1 && km > r[i + 1][0]) i++;
  if (i === r.length - 1) return `rgb(${r[i][1].join(',')})`;
  const t = Math.max(0, Math.min(1, (km - r[i][0]) / (r[i + 1][0] - r[i][0])));
  const mix = r[i][1].map((v, k) => Math.round(v + (r[i + 1][1][k] - v) * t));
  return `rgb(${mix.join(',')})`;
}
// A slow back-and-forth turn across a compass sector, 22.5° each side of the arrow's direction
// (nothing for visitors who ask for reduced motion). Each arrow starts at a slightly different
// point so a map full of them doesn't swing in step.
const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sweep = (i = 0) => STILL ? '' : `<animateTransform attributeName="transform" type="rotate" values="-22.5;22.5;-22.5" dur="5s" begin="${-(i * 0.7) % 5}s" repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines="0.45 0 0.55 1;0.45 0 0.55 1"/>`;
const DIR_WORDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
let game;   // the round on screen: its puzzle, the two places, the CO2, and its guesses

/* The daily game is three rounds, one of each kind: a flight (plane), a cruise (boat) and a train.
   Each round's puzzle is picked by the date from its own list. Practice is three random rounds, not
   counted. day holds the rounds and each one's guesses; game is the round on screen. */
const KINDS = ['plane', 'boat', 'train'];
const KIND_NAME = { plane: 'Plane', boat: 'Boat', train: 'Train' };
let PUZZLES = { plane: [], boat: [], train: [] }, TRAIN_PLACE = new Map(), TRAIN_GUESS = [], TRAIN_SEARCH = [];
let day = null, dayStart = null;
const DAY_KEY = () => 'overhead-game3-' + todayStr();
/* Hard mode hides the names on the guess map. It is remembered between visits, and it is off to
   begin with so a first-time player is not asked to know the world's airports by heart. */
const hardMode = () => !!store.get('overhead-hard', false);
function setHard(on) {
  store.set('overhead-hard', !!on);
  const b = $('#hard-toggle');
  if (b) { b.setAttribute('aria-pressed', String(!!on)); b.textContent = on ? 'Hard mode' : 'Easy mode'; }
  if (game) renderGuesses();
  track('game/' + (on ? 'hard' : 'easy'));
}
// Round n of a day, and a day's round outcomes
const roundWon = (r, guesses) => guesses.some(([d]) => d === r.p.to) && guesses.some(([, z]) => z === answerIdOf(r));
const answerIdOf = r => r.kind === 'plane' ? M.typeByCode[r.p.type].size : r.p.size;
const roundOver = (r, guesses) => roundWon(r, guesses) || guesses.length >= MAX_GUESSES;
const dayOver = () => day.rounds.every((r, i) => roundOver(r, day.guesses[i]));
const dayWon = () => day.rounds.every((r, i) => roundWon(r, day.guesses[i]));
const modN = (n, m) => ((n % m) + m) % m;
// Starts a day: the three rounds for today (daily), or three random ones (practice)
/* Which puzzle a day gets. Walking the list in order meant neighbouring days drew neighbouring
   puzzles, so the list is instead stepped through by a stride that shares no factor with its
   length: every puzzle still comes up exactly once before any repeats, but in a scattered order.
   It is worked out from the day's number, so everyone playing on the same day gets the same one. */
function dayPick(dayNum, n, salt) {
  if (n < 3) return modN(dayNum, n);
  let stride = Math.floor(n * 0.618) + salt;              // near the golden ratio: a wide step
  while (stride > 1 && gcd(stride, n) !== 1) stride--;    // ...nudged until it covers the whole list
  return modN(dayNum * Math.max(1, stride) + salt * 7, n);
}
const gcd = (a, b) => b ? gcd(b, a % b) : a;
function startDay(daily) {
  const dayNum = daily ? Math.floor((new Date(todayStr()) - new Date(dayStart)) / 864e5) : 0;
  const rounds = KINDS.map((kind, k) => {
    const n = PUZZLES[kind].length;
    const idx = daily ? dayPick(dayNum, n, k + 1) : Math.floor(Math.random() * n);
    return { kind, idx, p: PUZZLES[kind][idx] };
  });
  const guesses = daily ? (store.get(DAY_KEY(), null) || [[], [], []]) : [[], [], []];
  // Today's game opens at the first round not yet finished; a practice game at its first round
  const first = daily ? Math.max(0, rounds.findIndex((r, i) => !roundOver(r, guesses[i]))) : 0;
  day = { daily, num: daily ? dayNum + 1 : 0, rounds, guesses, cur: first };
  startRound(first);
  if (!daily) $('#view-play').scrollIntoView({ behavior: 'smooth' });
}
// One round, with everything the page needs to show it
function makeRound(kind, p) {
  const cruise = kind === 'boat', train = kind === 'train';
  const a = placeFor(kind, p.from), b = placeFor(kind, p.to);
  const route = cruise ? M.seaRoute(p.from, p.to) : null;
  const km = route ? route.km : train ? M.distanceKm(a, b) * M.RAIL_DETOUR : M.distanceKm(a, b);
  const co2 = train ? M.trainCO2(p.size, km) : cruise ? M.cruiseCO2(p.size, km) : M.journeyCO2(p.type, km, a, b);
  return { kind, p, a, b, km, line: route ? route.line : null, co2 };
}
function startRound(i) {
  day.cur = i;
  const round = day.rounds[i], kind = round.kind;
  game = Object.assign(makeRound(kind, round.p), { idx: round.idx, daily: day.daily, num: day.num, guesses: day.guesses[i], key: day.daily ? DAY_KEY() : null, round: i });
  // Words and size choices for this kind of round
  $('#game-title').textContent = { plane: 'Where did this flight go, and what flew it?', boat: 'Where did this cruise go, and how big was the ship?', train: 'Where did this train go, and what kind of train was it?' }[kind];
  $('#clue-verb').textContent = { plane: 'Took off from', boat: 'Sailed from', train: 'Left from' }[kind];
  $('#dest-word').textContent = { plane: 'Destination airport', boat: 'Destination port', train: 'Destination town' }[kind];
  $('#size-word').textContent = { plane: 'Aircraft size', boat: 'Ship size', train: 'Train size' }[kind];
  $('#size-head').textContent = { plane: 'Aircraft', boat: 'Ship', train: 'Train' }[kind];
  destIn.placeholder = { plane: 'City, airport, country or code', boat: 'City, port or country', train: 'Town, city or country' }[kind];
  $('#g-type').innerHTML = '<option value="">Choose a size</option>' +
    sizeList(kind).map(z => `<option value="${z.id}">${esc(z.name)} · ${esc(z.desc)}</option>`).join('');
  $('#puzzle-meta').textContent = (day.daily ? `Daily game · round ${i + 1} of 3` : 'Practice game · not counted in your stats') + ` · ${KIND_NAME[kind]}`;
  $('#clue-from').textContent = label(game.a);
  $('#clue-co2').textContent = fmt(game.co2.total, kind === 'boat' ? 0 : 1);
  resetGameZoom();
  $('#reveal').hidden = true; $('#g-msg').textContent = ''; $('#g-dest').value = ''; $('#g-type').value = ''; destChosen = null;
  renderRounds(); renderGuesses();
}
// The three rounds, with how each has gone, to move between them
function renderRounds() {
  const el = $('#rounds'); if (!el) return;
  el.innerHTML = day.rounds.map((r, i) => {
    const g = day.guesses[i], won = roundWon(r, g), over = roundOver(r, g);
    const state = won ? 'got it' : over ? 'not this time' : g.length ? `${g.length} of ${MAX_GUESSES}` : 'to play';
    return `<button type="button" data-r="${i}" aria-pressed="${i === day.cur}" class="${won ? 'won' : over ? 'out' : ''}"><b>${KIND_NAME[r.kind]}</b><span>${state}</span></button>`;
  }).join('');
}
function saveGuesses() { if (day && day.daily) store.set(DAY_KEY(), day.guesses); }
// Counted once the day is complete: played, and won if every round was
function recordDay() {
  if (!day || !day.daily || !dayOver()) return;
  const stats = store.get('overhead-stats', { played: 0, won: 0, streak: 0, last: null });
  if (stats.last === todayStr()) return;
  stats.played++; if (dayWon()) { stats.won++; stats.streak++; } else stats.streak = 0;
  stats.last = todayStr(); store.set('overhead-stats', stats);
}
function practice() { startDay(false); }
$('#new-puzzle').onclick = practice;
$('#hard-toggle').onclick = () => setHard(!hardMode());
setHard(hardMode());   // show the button in the state it was left in
$('#daily-puzzle').onclick = () => startDay(true);
$('#rounds').onclick = e => { const b = e.target.closest('button[data-r]'); if (b) startRound(+b.dataset.r); };
// The lists: flights and cruises from puzzles.json, trains from train_puzzles.json and places.json
Promise.all([
  fetch('data/puzzles.json?v=' + window.SITE_V).then(r => r.json()),
  fetch('data/train_puzzles.json?v=' + window.SITE_V).then(r => r.json()).catch(() => ({ puzzles: [] })),
  fetch('data/places.json?v=' + window.SITE_V).then(r => r.json())
]).then(([pz, tz, pl]) => {
  dayStart = pz.start;
  PUZZLES.plane = pz.puzzles.filter(p => p.mode !== 'cruise');
  PUZZLES.boat = pz.puzzles.filter(p => p.mode === 'cruise');
  // Train places are the towns and cities of countries with trains. Ids are their places.json positions.
  pl.places.forEach((p, i) => {
    const [cc, country, rail] = pl.countries[p[1]];
    if (!rail) return;
    const flag = cc.length === 2 ? String.fromCodePoint(...[...cc].map(ch => 127397 + ch.charCodeAt(0))) : '';
    TRAIN_PLACE.set('T' + i, { iata: 'T' + i, city: p[0], label: p[0], name: '', lat: p[2] / 100, lon: p[3] / 100, country, iso: cc, flag, port: true, rank: 0, search: [p[0], country, cc].join(' ') });
  });
  PUZZLES.train = tz.puzzles.filter(p => TRAIN_PLACE.has(p.from) && TRAIN_PLACE.has(p.to));
  TRAIN_GUESS = [...TRAIN_PLACE.values()];
  TRAIN_SEARCH = TRAIN_GUESS.map(a => ({ a, words: norm(a.search).split(/\s+/), all: norm(a.search) }));
  startDay(true);
});

/* Three kinds of round share one game: flights (airports, aircraft sizes), cruises (ports, ship sizes)
   and trains (towns and cities, train sizes). These helpers pick the right list for the round on screen. */
const kindOf = () => game ? game.kind : 'plane';
const isCruise = () => kindOf() === 'boat';
const isTrain = () => kindOf() === 'train';
const placeFor = (kind, code) => kind === 'train' ? TRAIN_PLACE.get(code) : kind === 'boat' ? M.portById[code] : M.airportByCode[code];
const place = code => placeFor(kindOf(), code);
const guessList = kind => kind === 'train' ? TRAIN_GUESS : kind === 'boat' ? M.GUESS_PORTS : M.AIRPORTS;
const sizeList = kind => kind === 'train' ? M.TRAIN_SIZES : kind === 'boat' ? M.CRUISE_SIZES : M.SIZES;
const sizeOf = id => kindOf() === 'train' ? M.trainSizeById[id] : isCruise() ? M.cruiseSizeById[id] : M.sizeById[id];
const answerSize = () => kindOf() === 'train' ? M.trainSizeById[game.p.size] : isCruise() ? M.cruiseSizeById[game.p.size] : M.sizeById[M.typeByCode[game.p.type].size];
function judge(destCode, sizeId) {
  const g = place(destCode), z = sizeOf(sizeId), ans = answerSize();
  const dist = M.distanceKm(g, game.b);
  const destCls = destCode === game.p.to ? 'ok' : dist < 1000 ? 'mid' : 'bad';
  const gap = ans.rank - z.rank;
  const typeCls = gap === 0 ? 'ok' : Math.abs(gap) === 1 ? 'mid' : 'bad';
  const dir = Math.round(M.mapBearing(g, game.b) / 45) % 8;   // plain map direction
  const size = gap === 0 ? 'Correct' : gap > 0 ? 'answer is bigger ↑' : 'answer is smaller ↓';
  // A small arrow (no compass letters) pointing the plain map direction from the guess to the answer
  const arrow = `<svg class="dirarrow" viewBox="-10 -10 20 20" role="img" aria-label="towards the ${DIR_WORDS[dir]}"><g transform="rotate(${dir * 45})"><g>${sweep(game.guesses.length)}<path d="M0,7V-4" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M0,-9L-5,-2H5Z" fill="currentColor"/></g></g></svg>`;
  // Country clue, shown on the flag: green for the right country, yellow for one that shares a land border with it
  const sameCountry = g.iso === game.b.iso;
  const nextDoor = !sameCountry && ((window.NEIGHBOURS || {})[game.b.iso] || []).includes(g.iso);
  const flagCls = sameCountry ? 'ok' : nextDoor ? 'mid' : 'none';
  const destNote = destCls === 'ok' ? 'Correct' : `${arrow}${fmt(dist, 0)} km away`;
  const flagNote = sameCountry ? 'right country' : nextDoor ? 'neighbouring country' : 'wrong country';
  return { g, z, dist, destCls, typeCls, dir, size, destNote, flagCls, flagNote };
}
// Once a part is guessed right it is locked in, so the player only changes what is still wrong.
const destSolved = () => game.guesses.some(([d]) => d === game.p.to);
const sizeSolved = () => game.guesses.some(([, z]) => z === answerSize().id);

/* Reveal animation for a new guess: each tile jumps, flips over to show its colour, and gives off
   a burst of particles in that colour. The second tile follows the first. Skipped for people who
   ask their system for reduced motion. */
const FLIP_MS = 700, FLIP_STAGGER = 280;
const reduceMotionGame = matchMedia('(prefers-reduced-motion: reduce)').matches;
const burstCanvas = document.createElement('canvas');
burstCanvas.className = 'burst'; burstCanvas.setAttribute('aria-hidden', 'true');
document.body.appendChild(burstCanvas);
let particles = [], burstRunning = false;
// The colour a tile ends up (green, yellow or coral), read from a hidden sample tile, because
// mid-flip the tile itself is still transparent
const tileColour = (() => {
  const cache = {};
  return cls => {
    if (!cache[cls]) {
      const probe = document.createElement('div'); probe.className = 'cell ' + cls; probe.hidden = true;
      document.body.appendChild(probe); cache[cls] = getComputedStyle(probe).backgroundColor; probe.remove();
    }
    return cache[cls];
  };
})();
// box: the tile's resting position on the page (measured before it starts moving), so the
// particles come from the whole tile even though it is edge-on at the moment they fire
function burst(el, box) {
  const cls = ['ok', 'mid', 'bad'].find(c => el.classList.contains(c));
  const colour = tileColour(cls);
  const r = { left: box.left - scrollX, top: box.top - scrollY, width: box.width, height: box.height };
  r.right = r.left + r.width; r.bottom = r.top + r.height;
  const n = 26 + Math.round(r.width / 12);
  for (let i = 0; i < n; i++) {
    // start along the tile's edge, fly outwards with a little upward kick, fall with gravity
    const edge = Math.random() * 2 * (r.width + r.height);
    let x, y;
    if (edge < r.width) { x = r.left + edge; y = r.top; }
    else if (edge < r.width + r.height) { x = r.right; y = r.top + edge - r.width; }
    else if (edge < 2 * r.width + r.height) { x = r.right - (edge - r.width - r.height); y = r.bottom; }
    else { x = r.left; y = r.bottom - (edge - 2 * r.width - r.height); }
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const ang = Math.atan2(y - cy, x - cx) + (Math.random() - 0.5) * 0.6, sp = 1.5 + Math.random() * 3.5;
    particles.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 1.5, life: 1, decay: 0.012 + Math.random() * 0.018,
      size: 2 + Math.random() * 3.5, colour });
  }
  if (!burstRunning) { burstRunning = true; requestAnimationFrame(stepBurst); }
}
function stepBurst() {
  const dpr = devicePixelRatio || 1, W2 = innerWidth, H2 = innerHeight;
  if (burstCanvas.width !== W2 * dpr || burstCanvas.height !== H2 * dpr) { burstCanvas.width = W2 * dpr; burstCanvas.height = H2 * dpr; }
  const ctx = burstCanvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W2, H2);
  particles = particles.filter(p => p.life > 0);
  for (const p of particles) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.vx *= 0.985; p.life -= p.decay;
    ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + p.life / 2), 0, Math.PI * 2); ctx.fill();
  }
  if (particles.length) requestAnimationFrame(stepBurst);
  else { ctx.clearRect(0, 0, W2, H2); burstRunning = false; }
}

/* ---------- Approach animation ----------
   After each guess a plane flies in and circles the destination. The circle's radius stands for
   how far the guess was from the answer (on a log scale, from a few km to 20,000 km). If the
   destination is right, the plane circles the dot once, flies one circuit round the airstrip as the
   view tilts into perspective, and lands (a cruise ship turns in and docks on the dot instead). Then the tiles are revealed. Tap or any key skips it; people
   who ask their system for reduced motion don't see it. */
/* hit: destination and size both right, so it lands (a plane), docks (a boat) or pulls into the
   station (a train). destOnly: right destination but the wrong size, so it circles close in and
   waits instead. kind: 'plane', 'boat' or 'train'. rank: the size the player guessed (0 smallest),
   which sets how big the craft is drawn and how much smoke it gives off. */
function playApproach(km, hit, kind, destOnly, rank) {
  if (reduceMotionGame) return Promise.resolve();
  const box = $('#approach'), stage = box.querySelector('.ap-stage'), cv = stage.querySelector('canvas'), cap = box.querySelector('.ap-cap');
  const css = getComputedStyle(document.documentElement);
  const C = { lime: '#dcfce4', coral: css.getPropertyValue('--coral').trim() || '#ff5c72', gold: '#ffd166', land: '#3d6b48', sea: '#1f3a27', ok: '#33c276', rail: '#8a7a5a' };
  box.hidden = false; box.classList.remove('fade'); stage.classList.remove('tilt'); cap.textContent = '';
  const dpr = Math.min(2, devicePixelRatio || 1), S = 400;
  cv.width = S * dpr; cv.height = S * dpr;
  // Pixel art: everything is drawn onto a small canvas (one pixel per 4 units) and scaled up with no smoothing
  const PIX = 4, off = document.createElement('canvas'); off.width = off.height = S / PIX;
  const ctx = off.getContext('2d'); ctx.setTransform(1 / PIX, 0, 0, 1 / PIX, 0, 0);
  const out = cv.getContext('2d'); out.imageSmoothingEnabled = false;
  const ship = kind === 'boat', train = kind === 'train', plane = !ship && !train;
  const sz = Math.max(0, Math.min(4, rank || 0)), scale = [0.78, 0.92, 1.06, 1.2, 1.36][sz];   // bigger craft, bigger drawing
  const smokeRate = [0.05, 0.08, 0.12, 0.17, 0.23][sz];     // puffs per frame, and more from bigger craft
  const r = hit ? 34 : 26 + 150 * Math.min(1, Math.log(1 + km / 40) / Math.log(1 + 20000 / 40));
  const cx = S / 2, cy = S / 2;
  /* Timings (ms). Routed craft (a landing plane, a docking boat, a train pulling in) follow one
     line, with set times and speeds at its marks. A plane that misses circles as before. */
  let T_IN, T_ORBIT, T_LAP = 0, T_ROLL = 0, T_EXIT = 0;
  if (plane) { T_IN = 400; T_ORBIT = hit ? 550 : 800; T_LAP = hit ? 1150 : 0; T_ROLL = hit ? 800 : 0; T_EXIT = hit ? 1100 : 0; }
  else if (ship) { T_IN = hit ? 900 : 400; T_ORBIT = hit ? 0 : 800; }
  else { T_IN = 900; T_ORBIT = hit ? 0 : 600; T_EXIT = 1000; }
  const T_DOWN = T_IN + T_ORBIT + T_LAP;            // the craft is down (landed, docked or stopped), or going round
  const routed = hit || train;
  const total = !routed ? T_IN + T_ORBIT + 250 : plane ? T_DOWN + T_ROLL + T_EXIT + 150 : ship ? 3200 : train ? (hit ? 2600 + 150 : 1500 + 1000 + 150) : 0;
  const th0 = Math.PI * 1.15, w = 2 * Math.PI / 1700;   // starting angle, and one lap every 1.7 s
  let last = null, done = false, resolveFn;
  const promise = new Promise(res => { resolveFn = res; });
  const finish = () => {
    if (done) return; done = true;
    box.classList.add('fade');
    setTimeout(() => { box.hidden = true; stage.classList.remove('tilt'); resolveFn(); }, 350);
    removeEventListener('keydown', skip); box.removeEventListener('click', skip);
  };
  /* A click, Escape, Enter or Space skips the animation. Only deliberate keys, and not in its first
     half-second: on phones the on-screen keyboard sends stray key events as it closes after a
     guess (often key "Unidentified", code 229), which used to end the animation before it showed. */
  const opened = performance.now();
  const skip = e => {
    if (performance.now() - opened < 500) return;
    if (e.type === 'keydown' && (e.isComposing || e.keyCode === 229 || !['Escape', 'Enter', ' '].includes(e.key))) return;
    finish();
  };
  box.addEventListener('click', skip); addEventListener('keydown', skip);
  const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
  /* The route is one unbroken line, sampled into points and followed by distance, so the craft
     never jumps, kinks or turns on the spot. marks holds the distance along it at each mark. */
  const route = [], marks = [0];
  let times = [0], speeds = [0];
  if (routed) {
    let len = 0;
    const add = (x, y) => { const p = route[route.length - 1]; if (p) len += Math.hypot(x - p[0], y - p[1]); route.push([x, y, len]); };
    const arc = (ax, ay, rx, ry, from, to) => { for (let i = 1; i <= 48; i++) { const a = from + (to - from) * i / 48; add(ax + rx * Math.cos(a), ay + ry * Math.sin(a)); } };
    const line = (x0, y0, x1, y1) => { if (!route.length) add(x0, y0); for (let i = 1; i <= 40; i++) add(x0 + (x1 - x0) * i / 40, y0 + (y1 - y0) * i / 40); };
    const PI = Math.PI;
    if (plane) {
      // Comes in from off the bottom left of the frame, curving up onto the orbit
      const P0 = [-70, cy + 175], C1 = [cx - r - 70, cy + 175], C2 = [cx - r, cy + 90], P1 = [cx - r, cy];
      add(P0[0], P0[1]);
      for (let i = 1; i <= 48; i++) { const q = i / 48, u = 1 - q; add(u * u * u * P0[0] + 3 * u * u * q * C1[0] + 3 * u * q * q * C2[0] + q * q * q * P1[0], u * u * u * P0[1] + 3 * u * u * q * C1[1] + 3 * u * q * q * C2[1] + q * q * q * P1[1]); }
      marks.push(len);                                   // flown in, at the left of the dot
      arc(cx, cy, r, r, -PI, PI);                        // round the dot
      marks.push(len);
      if (hit) {
        arc(cx + 10, cy, r + 10, 50, PI, 3 * PI / 2);    // widen out from the dot
        add(cx + 90, cy - 50);                           // along the far side of the airstrip
        arc(cx + 90, cy, 50, 50, -PI / 2, PI / 2);       // round its east end
        add(cx - 120, cy + 50);                          // back along the near side
        arc(cx - 120, cy + 25, 25, 25, PI / 2, 3 * PI / 2);   // round the west end onto the centreline
        add(cx - 95, cy); marks.push(len);               // touchdown
        add(cx + 75, cy); marks.push(len);               // rolled out
        line(cx + 75, cy, S + 420, cy); marks.push(len); // and well off the right of the frame, still moving
        times = [0, T_IN, T_IN + T_ORBIT, T_DOWN, T_DOWN + T_ROLL, T_DOWN + T_ROLL + T_EXIT];
        speeds = [0.8, 0.45, 0.5, 0.45, 0.5, 0.7];
      }
    } else if (ship) {
      // Comes in from the left, level with the dot; docks on it, turns in the water and leaves to the left
      line(-90, cy, cx, cy); marks.push(len);
      marks.push(len);                                   // docked
      line(cx, cy, -90, cy); marks.push(len);            // and back out to the left, the way it came in
      times = [0, 900, 1500, 2600]; speeds = [0.45, 0, 0, 0.5];
    } else if (hit) {
      // A train pulls in from the left and stops at the station, then goes on to the right
      line(-170, cy, cx, cy); marks.push(len);
      marks.push(len);                                   // stopped at the station
      line(cx, cy, S + 200, cy); marks.push(len);        // and away to the right
      times = [0, 900, 1600, 2600]; speeds = [0.4, 0, 0, 0.5];
    } else {
      // A train that misses stops short of the station, then goes on to the right
      line(-170, cy, cx - r, cy); marks.push(len);
      marks.push(len);
      line(cx - r, cy, S + 200, cy); marks.push(len);
      times = [0, 900, 1500, 2500]; speeds = [0.4, 0, 0, 0.5];
    }
    if (!times.length || times.length !== marks.length) throw new Error('route timing mismatch');
  }
  // Distance along the route at time t: set times and speeds (px/ms) at the marks, smooth in between
  const along = t => {
    let i = 0; while (i < marks.length - 2 && t > times[i + 1]) i++;
    const h = times[i + 1] - times[i], q = Math.max(0, Math.min(1, (t - times[i]) / h)), q2 = q * q, q3 = q2 * q;
    return (2 * q3 - 3 * q2 + 1) * marks[i] + (q3 - 2 * q2 + q) * h * speeds[i] + (3 * q2 - 2 * q3) * marks[i + 1] + (q3 - q2) * h * speeds[i + 1];
  };
  const at = d => {
    let lo = 0, hi = route.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (route[m][2] <= d) lo = m; else hi = m; }
    const A = route[lo], B = route[hi], q = Math.max(0, Math.min(1, (d - A[2]) / (B[2] - A[2] || 1)));
    return [A[0] + (B[0] - A[0]) * q, A[1] + (B[1] - A[1]) * q];
  };
  // Where the craft is at time t (ms), which way it points, and how high (1 = cruising, 0 = on the ground)
  const where = t => {
    if (routed) {
      const end = route[route.length - 1][2];
      const d = Math.max(4, Math.min(end - 4, along(t))), [x, y] = at(d), [xa, ya] = at(Math.max(0, d - 4)), [xb, yb] = at(Math.min(end, d + 4));
      const landing = plane ? 1 - ease((t - T_IN - T_ORBIT - T_LAP * 0.4) / (T_LAP * 0.6)) : 0;
      return [x, y, Math.atan2(yb - ya, xb - xa), hit ? landing : 0];
    }
    const spot = u => { const a = th0 + w * u, rr = r + (u < T_IN ? (240 - r) * (1 - ease(u / T_IN)) : 0); return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)]; };
    const [x, y] = spot(t), [x2, y2] = spot(t + 16);
    return [x, y, Math.atan2(y2 - y, x2 - x), plane ? 1 : 0];
  };
  // The craft's outline, nose along +x, at the size it is drawn
  const craft = (stroke) => {
    ctx.beginPath();
    if (ship) {
      ctx.moveTo(14, 0); ctx.lineTo(4, -7); ctx.lineTo(-12, -7); ctx.lineTo(-12, 7); ctx.lineTo(4, 7); ctx.closePath();
      ctx.moveTo(-2, -7); ctx.lineTo(-2, -12); ctx.lineTo(3, -12); ctx.lineTo(3, -7); ctx.closePath();   // funnel
    } else if (train) {
      // Cars in a row, the lead car at the front: each a rounded box with a chimney on its roof
      const cars = sz + 1;
      for (let k = 0; k < cars; k++) ctx.rect(-18 + k * 16.5 + 0.5, -6, 15, 12);
      ctx.rect(-18 + (cars - 1) * 16.5 + 9, -11, 3.5, 5);   // the chimney on the lead car
    } else { // a small airliner seen from above, nose pointing along +x
      ctx.moveTo(16, 0); ctx.lineTo(10, -2); ctx.lineTo(2, -2.5); ctx.lineTo(-4, -14); ctx.lineTo(-8, -14); ctx.lineTo(-5, -2.5); ctx.lineTo(-12, -2.5);
      ctx.lineTo(-16, -7); ctx.lineTo(-18, -7); ctx.lineTo(-16, 0); ctx.lineTo(-18, 7); ctx.lineTo(-16, 7); ctx.lineTo(-12, 2.5); ctx.lineTo(-5, 2.5);
      ctx.lineTo(-8, 14); ctx.lineTo(-4, 14); ctx.lineTo(2, 2.5); ctx.lineTo(10, 2); ctx.closePath(); }
    ctx.fill(); if (stroke) ctx.stroke();
  };
  // Where the smoke comes from, in the craft's own outline: the engines, the funnel, the chimney
  const anchor = () => ship ? [-2, -12] : train ? [-18 + sz * 16.5 + 10.75, -11] : [-17, 0];
  const runway = a => {
    if (a <= 0) return;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(cx, cy);
    ctx.fillStyle = '#2b302d'; ctx.fillRect(-115, -15, 230, 30);
    ctx.fillStyle = '#e8efe9';
    for (let i = 0; i < 6; i++) { ctx.fillRect(-109, -12 + i * 4.4, 12, 2.4); ctx.fillRect(97, -12 + i * 4.4, 12, 2.4); }   // threshold stripes
    for (let x = -83; x < 80; x += 22) ctx.fillRect(x, -1, 12, 2);                                                         // centreline
    ctx.restore();
  };
  // The track a train runs along: two rails and sleepers, along the line of the station
  const track = () => {
    ctx.save(); ctx.strokeStyle = 'rgba(138,122,90,.9)'; ctx.lineWidth = 1.2;
    for (let x = 0; x < S; x += 9) { ctx.beginPath(); ctx.moveTo(x, cy + 22); ctx.lineTo(x, cy + 27); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(220,252,228,.55)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, cy + 22.5); ctx.lineTo(S, cy + 22.5); ctx.moveTo(0, cy + 26.5); ctx.lineTo(S, cy + 26.5); ctx.stroke();
    ctx.restore();
  };
  // The sea under a ship: rows of short crests rolling to the left, each row a little out of step,
  // fading out towards the edge like the water itself
  // Seabed: coral and swaying seaweed, drawn near the bottom of the disc
  const REEF = [[-120, 120, 'c'], [-96, 132, 'w'], [-40, 150, 'c'], [-18, 140, 'w'], [30, 156, 'c'], [60, 130, 'w'], [96, 146, 'c'], [-70, 165, 'w'], [120, 110, 'w'], [-130, 100, 'c']];
  const reef = t => {
    ctx.lineCap = 'round';
    REEF.forEach(([dx, dy, k], i) => {
      const x = cx + dx, y = cy + dy;
      if (k === 'c') {
        ctx.strokeStyle = i % 2 ? '#e8745a' : '#ffa07a'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 14); ctx.moveTo(x, y - 8); ctx.lineTo(x - 7, y - 16); ctx.moveTo(x, y - 9); ctx.lineTo(x + 6, y - 17); ctx.moveTo(x - 1, y - 14); ctx.lineTo(x - 4, y - 22); ctx.stroke();
      } else {
        const sway = Math.sin(t / 900 + i * 1.3) * 5;
        ctx.strokeStyle = i % 2 ? '#3fae73' : '#2f8f5b'; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + sway, y - 12, x + sway * 1.4, y - 22); ctx.quadraticCurveTo(x + sway * 0.4, y - 30, x + sway * 1.8, y - 38); ctx.stroke();
      }
    });
  };
  const waves = t => {
    ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (let row = 0; row < 13; row++) {
      const y = 20 + row * 30, shift = (t * (0.018 + (row % 3) * 0.005) + row * 37) % 56, swell = 3 + 1.5 * Math.sin(t / 420 + row * 1.7);
      for (let x = -56 - shift; x < S + 56; x += 56) {
        const a = 0.5 * Math.max(0, 1 - Math.hypot(x + 14 - cx, y - cy) / 190); if (a < 0.02) continue;
        ctx.strokeStyle = `rgba(190,232,240,${a})`; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 7, y - swell * 1.6, x + 14, y); ctx.quadraticCurveTo(x + 21, y + swell * 0.8, x + 28, y); ctx.stroke();
      }
    }
  };
  /* Smoke: the same puffs as the live map's emitter, from the engines, the funnel or the chimney,
     and more of them from bigger craft. Each puff swells and fades as it drifts back. */
  const puffs = []; let puffAcc = 0;
  const smoke = (x, y, ang, sc, dt, alt) => {
    if (plane && alt < 0.3) return;   // no exhaust once it is on the ground
    puffAcc += smokeRate * dt / 16;
    const colour = train ? '154,165,158' : '201,214,204';
    const [ax, ay] = anchor();
    while (puffAcc >= 1) {
      puffAcc -= 1;
      const jx = (Math.random() - 0.5) * 3, jy = (Math.random() - 0.5) * 3;
      const px = x + (Math.cos(ang) * (ax + jx) - Math.sin(ang) * (ay + jy)) * sc, py = y + (Math.sin(ang) * (ax + jx) + Math.cos(ang) * (ay + jy)) * sc;
      puffs.push({ x: px, y: py, vx: -0.25 - Math.random() * 0.2, vy: -0.25 - Math.random() * 0.25, age: 0, life: 1100 + Math.random() * 500, r: (2.4 + sz * 0.9) * sc, colour });
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; p.age += dt; if (p.age > p.life) { puffs.splice(i, 1); continue; }
      const q = p.age / p.life; p.x += p.vx * dt / 16; p.y += p.vy * dt / 16;
      ctx.globalAlpha = 0.5 * (1 - q); ctx.fillStyle = `rgb(${p.colour})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.8 + q * 2.2), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  const drawCraft = (x, y, ang, alt, col, t) => {
    /* Floating: a plane rises and falls on the air while its shadow stays put, easing off as it
       lands; a boat bobs and rocks on the water; a train stays on its rails. */
    const wave = Math.sin(t / 700 * 2 * Math.PI), lift = ship ? 2.5 * wave : train ? 0 : 5 * wave * alt;
    const sc = scale * (1 + 0.35 * alt + lift * 0.012) * (plane ? 1 : 1.1);
    ctx.save(); ctx.translate(x + 10 * alt, y + 14 * alt); ctx.rotate(ang); ctx.globalAlpha = 0.25 + 0.25 * (1 - alt);
    ctx.fillStyle = '#081a0f'; ctx.scale(scale, scale); craft(false); ctx.restore();
    ctx.save(); ctx.translate(x, y - lift); ctx.rotate(ang + (ship ? 0.06 * Math.cos(t / 700 * 2 * Math.PI) : 0)); ctx.scale(sc, sc);
    ctx.fillStyle = col; ctx.strokeStyle = C.sea; ctx.lineWidth = 1.2 / sc; craft(true); ctx.restore();
    return sc;
  };
  const frame = now => {
    if (done) return;
    if (last === null) last = now;
    const t = now - last, dt = Math.min(64, t - (frame.prev ?? t)); frame.prev = t;
    ctx.clearRect(0, 0, S, S);
    // Ground: a soft disc of land around the destination (a blue one for water)
    const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 200); g.addColorStop(0, ship ? '#23647a' : C.land); g.addColorStop(1, ship ? 'rgba(35,100,122,0)' : 'rgba(61,107,72,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    if (ship) { waves(t); reef(t); }
    if (train) track();
    const onApproach = hit && t > T_IN + T_ORBIT;
    if (plane && hit) runway(Math.min(1, Math.max(0, (t - T_IN - T_ORBIT * 0.7) / 350)));
    // The orbit ring, and the destination
    ctx.strokeStyle = 'rgba(220,252,228,.35)'; ctx.setLineDash([4, 6]); ctx.lineWidth = 1.2;
    if (!onApproach && !(train && hit)) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, 2 * Math.PI); ctx.stroke(); }
    ctx.setLineDash([]);
    const pulse = 6 + 3 * Math.sin(t / 180);
    ctx.fillStyle = hit ? C.ok : C.lime; ctx.beginPath(); ctx.arc(cx, cy, onApproach && plane ? 0 : 5, 0, 2 * Math.PI); ctx.fill();
    if (!onApproach) { ctx.strokeStyle = hit ? C.ok : C.lime; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, pulse, 0, 2 * Math.PI); ctx.stroke(); }
    // The craft, pointing the way it is moving, with its smoke behind it
    const [x0, y0, ang, alt] = where(t), x = Math.round(x0 / PIX) * PIX, y = Math.round(y0 / PIX) * PIX;   // whole pixels
    const sc = drawCraft(x, y, ang, alt, ship ? C.gold : train ? '#f1ead8' : C.lime, t);
    smoke(x, y, ang, sc, dt, alt);
    // Words, and the tilt into the landing view
    if (t > T_IN * 0.6 && !cap.textContent) cap.textContent = hit ? 'Right destination' : destOnly ? `Right destination: now the ${ship ? 'ship' : train ? 'train' : 'aircraft'} size` : train ? 'Not this station' : `${fmt(km, 0)} km away`;
    if (hit && plane && t > T_IN + T_ORBIT + 100 && !stage.classList.contains('tilt')) stage.classList.add('tilt');
    if (hit && t > T_DOWN) cap.textContent = ship ? 'Docked' : train ? 'Arrived' : 'Landed';
    out.clearRect(0, 0, cv.width, cv.height); out.drawImage(off, 0, 0, cv.width, cv.height);
    if (t >= total) return finish();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return promise;
}

/* After each guess, one more fact about the journey appears above the game, each a little more
   telling than the last: what its CO2 means in trees, in driving, per person, how long it took,
   and finally how far it went. They are not labelled as hints; they are the point of the game. */
const CAR_KG_PER_KM = M.GOV.car;       // average car
const SEA_KG_PER_TKM = M.GOV.sea;      // average container ship (both UK government 2026 factors)
function gameFacts() {
  const c = game.co2, cruise = isCruise(), t = c.total;
  const trees = t * 1000 / TREE_KG_PER_YEAR, carKm = t * 1000 / CAR_KG_PER_KM;
  const train = isTrain(), kmh = cruise ? 33 : train ? 100 : (M.typeByCode[game.p.type] || {}).kmh || 800, hours = game.km / kmh;
  const this_ = cruise ? 'this voyage' : train ? 'this journey' : 'this flight';
  const dur = hours >= 48 ? `${fmt(hours / 24, 0)} days` : hours >= 1.5 ? `${fmt(hours, 0)} hours` : `${fmt(hours * 60, 0)} minutes`;
  const cargo = c.unit === 'tonne of cargo', per = 'per passenger';
  const yearly = WORLD_PER_PERSON_T;   // the world average person's CO2 for a whole year
  const shareOfYear = c.share / yearly;
  return [
    [`${fmt(trees, 0)} mature trees`, ` would need a full year, every leaf of them, to pull ${this_}'s CO₂ back out of the air.`, 'A mature tree absorbs about 22 kg of CO₂ a year (CPRE).'],
    [`${fmt(carKm, 0)} km`, ` of driving puts out the same${carKm > 40075 ? `: you could lap the planet ${fmt(carKm / 40075, 1)} times and still be behind` : ''}.`, 'About 0.166 kg of CO₂ per km (UK government conversion factors).'],
    cargo
      // Cargo: the same goods by container ship instead. Sea routes follow the coasts, so the voyage
      // is taken as a third longer than the flight; 0.01612 kg CO2e per tonne-km is the UK government's
      // average for a container ship (conversion factors 2026)
      ? (() => {
          const goods = t / c.share, sea = goods * game.km * 1.33 * SEA_KG_PER_TKM / 1000;
          return [`${fmt(sea, sea < 1 ? 2 : 1)} tonnes of CO₂`, ` is all the same ${fmt(goods, 0)} tonnes would have cost by container ship — ${fmt(t / sea, 0)} times less, for cargo that would have arrived anyway. The ${fmt(t - sea, t - sea < 10 ? 1 : 0)} tonnes of difference bought nothing but speed.`, 'Container ship: 0.01612 kg of CO₂ per tonne-km (UK government), over a sea route taken as a third longer than the flight.'];
        })()
      : [`${fmt(shareOfYear * 100, shareOfYear < 0.1 ? 1 : 0)}%`, ` of everything the average person on Earth emits in a whole year${c.atLeast ? ', at the lowest honest estimate' : ''} — spent by one passenger, in ${dur}.`, `One passenger's share here is ${c.atLeast ? 'at least ' : ''}${fmt(c.share, c.share < 1 ? 2 : 1)} tonnes of CO₂; the world average is about ${yearly} tonnes a person a year (Global Carbon Budget 2025).`],
    [`About ${dur}`, cruise ? ' at sea, and that is the whole of it: there is no faster or slower version of this voyage that changes the number much.' : train ? ' by rail, stops included. The same trip by plane would emit several times as much.' : ' in the air. Most of a flight\'s carbon is burned whatever the weather, the seat, or how light you packed.', null],
    [`${fmt(game.km, 0)} km`, cruise ? ' sailed between the two ports.' : train ? ' of track, which is also why rail figures are honest: the route is the route.' : ' flown, measured the shortest way. The real path is longer, so this is the kind figure.', null]
  ];
}
function renderFacts(over) {
  const n = over ? 5 : Math.min(5, game.guesses.length), list = $('#game-facts');
  const facts = gameFacts().slice(0, n);
  // Only the new ones are added, so earlier facts don't replay their entrance
  if (list.children.length > n || list.dataset.game !== game.kind + game.idx + game.daily) { list.innerHTML = ''; list.dataset.game = game.kind + game.idx + game.daily; }
  for (let i = list.children.length; i < facts.length; i++) {
    const [big, text, src] = facts[i], li = document.createElement('li');
    li.innerHTML = `<b>${esc(big)}</b>${esc(text)}${src ? `<span class="src">${esc(src)}</span>` : ''}`;
    list.append(li);
  }
}

/* The approach strip at the top of the game: with each guess the plane comes one step further
   down the glide path towards the runway. A win lands it and it rolls out along the runway; running
   out of guesses sends it round again, climbing away. Cruise puzzles use a ship sailing in to a quay. */
/* The craft in the strip, drawn for its kind and its size (five sizes of each: a bigger aircraft is
   longer and has more engines, a bigger ship more decks and funnels, a bigger train more coaches).
   Each gives off smoke from its engines, funnel or chimney, from the same kind of emitter as the
   map's puffs, more of it from bigger craft. Each craft is drawn about its centre, nose to the right. */
const CRAFT_SCALE = [0.7, 0.84, 1, 1.18, 1.36];
const CRAFT_FILL = { plane: '#dcfce4', boat: '#ffd166', train: '#f1ead8' };
/* A few liveries for each kind, so two rounds running do not put the same craft on the strip.
   body is the hull or fuselage, trim the tail fin, the funnels or the locomotive's front. */
const CRAFT_LIVERY = {
  plane: [{ body: '#dcfce4', trim: '#ff5c72' }, { body: '#e8f3ff', trim: '#2f6fd0' },
          { body: '#f1ead8', trim: '#1f7a4d' }, { body: '#ffe9c4', trim: '#c2410c' }],
  boat: [{ body: '#ffd166', trim: '#ff5c72' }, { body: '#e8f3ff', trim: '#1b4f8a' },
         { body: '#f4f1ea', trim: '#1f7a4d' }, { body: '#d8c3a5', trim: '#2b302d' }],
  train: [{ body: '#f1ead8', trim: '#9a3f72' }, { body: '#c4a7ff', trim: '#3b2a5e' },
          { body: '#8fd3ff', trim: '#1b4f8a' }, { body: '#ffb4a2', trim: '#7a2230' }],
};
const craftLivery = (kind, v) => CRAFT_LIVERY[kind][((v | 0) % CRAFT_LIVERY[kind].length + CRAFT_LIVERY[kind].length) % CRAFT_LIVERY[kind].length];
const CRAFT_SMOKE = { plane: '#c9d6cc', boat: '#c9d6cc', train: '#9aa59e' };
function craftParts(kind, rank, v = 0) {
  const stroke = 'stroke="#1f3a27" stroke-width="0.8"';
  const liv = craftLivery(kind, v);
  if (kind === 'plane') {
    const L = [22, 26, 30, 34, 38][rank], h = [2.2, 2.5, 2.8, 3.1, 3.4][rank], xt = -L / 2, xn = L / 2;
    const nacelles = [0, 1, 1, 1, 2][rank];   // a turboprop has a propeller instead of jet engines
    let svg = `<path d="M${xn},0 C${xn},${-h * 0.8} ${xn - h * 1.2},${-h} ${xn - h * 2.4},${-h} L${xt + h * 2},${-h} C${xt},${-h} ${xt},${h} ${xt + h * 2},${h} L${xn - h * 2.4},${h} C${xn - h * 1.2},${h} ${xn},${h * 0.8} ${xn},0Z" fill="${liv.body}" ${stroke}/>`;
    svg += `<path d="M${xt + h * 2},${-h} L${xt},${-h * 2.8} L${xt + h * 1.2},${-h * 2.8} L${xt + h * 3.2},${-h} Z" fill="${liv.trim}" ${stroke}/>`;
    svg += `<path d="M${-L * 0.12},${h * 0.6} L${L * 0.2},${h * 0.6} L${-L * 0.02},${h * 3.4} L${-L * 0.2},${h * 3.4} Z" fill="${liv.body}" ${stroke}/>`;
    if (!nacelles) svg += `<path d="M${xn + 1},${-h * 1.8} L${xn + 1},${h * 1.8}" stroke="${liv.body}" stroke-width="1.3" stroke-linecap="round"/>`;
    for (let k = 0; k < nacelles; k++) {
      const x = nacelles === 2 ? (k ? L * 0.1 : -L * 0.16) : -L * 0.08, w = nacelles === 2 ? L * 0.14 : L * 0.18;
      svg += `<rect x="${x}" y="${h * 0.8}" width="${w}" height="${h * 1.3}" rx="${h * 0.6}" fill="${liv.body}" ${stroke}/>`;
    }
    // A stripe along the windows, in the tail's colour
    svg += `<rect x="${xt + h * 2.4}" y="${-h * 0.25}" width="${L - h * 4}" height="${h * 0.5}" fill="${liv.trim}" opacity=".85"/>`;
    return { svg, anchor: [xt - 1, 0] };
  }
  if (kind === 'boat') {
    const L = [22, 26, 30, 34, 38][rank], h = 3.2, tiers = [1, 1, 2, 2, 3][rank], funnels = [1, 1, 1, 2, 2][rank];
    const cx = -L * 0.05;
    let svg = `<path d="M${-L / 2},${-h} L${L / 2 + 3},${-h} L${L / 2 - 4},${h * 1.6} L${-L / 2 + 4},${h * 1.6} Z" fill="${liv.body}" ${stroke}/>`;
    for (let k = 0; k < tiers; k++) {
      const w = L * (0.66 - k * 0.14);
      svg += `<rect x="${cx - w / 2}" y="${-h - (k + 1) * h * 0.8}" width="${w}" height="${h * 0.8}" rx="0.8" fill="#f4f1ea" ${stroke}/>`;
    }
    const top = -h - tiers * h * 0.8, fx = i => cx + (i - (funnels - 1) / 2) * L * 0.13;
    for (let f = 0; f < funnels; f++) svg += `<rect x="${fx(f) - 1.9}" y="${top - h * 1.5}" width="3.8" height="${h * 1.5}" rx="0.8" fill="${liv.trim}" ${stroke}/>`;
    return { svg, anchor: [fx(0), top - h * 1.5] };
  }
  // A train: coaches in a row, the lead coach at the right with a nose and a chimney
  const cars = rank + 1, cw = 11, ch = rank >= 3 ? 8 : 7, gap = 1.5, W = cars * cw + (cars - 1) * gap, xr = W / 2 - 0;
  let svg = '';
  for (let k = 0; k < cars; k++) {
    const x = -W / 2 + k * (cw + gap);
    svg += `<rect x="${x}" y="${-ch}" width="${cw}" height="${ch}" rx="2" fill="${k === cars - 1 ? liv.trim : liv.body}" ${stroke}/>`;
    svg += `<rect x="${x + 2}" y="${-ch + 2}" width="3" height="2.4" fill="#2b302d"/><rect x="${x + 6.5}" y="${-ch + 2}" width="3" height="2.4" fill="#2b302d"/>`;
    svg += `<circle cx="${x + 3}" cy="0.8" r="1.1" fill="#2b302d"/><circle cx="${x + cw - 3}" cy="0.8" r="1.1" fill="#2b302d"/>`;
  }
  const lead = W / 2;
  svg += `<path d="M${lead},${-ch} L${lead + 3.5},${-ch * 0.5} L${lead},0Z" fill="${liv.trim}" ${stroke}/>`;
  svg += `<rect x="${lead - cw * 0.4}" y="${-ch - 3.5}" width="3" height="3.5" fill="#9aa59e" ${stroke}/>`;
  return { svg, anchor: [lead - cw * 0.4 + 1.5, -ch - 3.5] };
}
let craftKey = '';
// Draws the craft for this kind and size (only when either changes)
// Turns a craft's SVG into a small bitmap: one pixel per 2 units, with hard edges (no half-transparent pixels)
function pixelCraft(inner) {
  const PX = 2, w = 80 / PX, h = 50 / PX;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 4}" height="${h * 4}" viewBox="-40 -25 80 50">${inner}</svg>`;
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h);
      const d = x.getImageData(0, 0, w, h);
      for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] >= 110 ? 255 : 0;
      x.putImageData(d, 0, 0);
      resolve(c.toDataURL());
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}
function setCraft(kind, rank, v = 0) {
  const key = kind + rank + '-' + v;
  if (key === craftKey) return;
  craftKey = key;
  const { svg, anchor } = craftParts(kind, rank, v);
  // Pixel art: the craft is drawn once as a small bitmap (2 units to a pixel, hard edges) and shown scaled up
  $('#gl-bob').innerHTML = `<g id="gl-${kind}" transform="scale(${CRAFT_SCALE[rank]})"><image id="gl-pix" x="-40" y="-25" width="80" height="50" preserveAspectRatio="none" style="image-rendering:pixelated"/></g>`;
  pixelCraft(svg).then(url => { if (craftKey === key) { const im = $('#gl-pix'); if (im) im.setAttribute('href', url); } });
  glideSmoke.anchor = anchor; glideSmoke.rank = rank;
  $('#gl-smoke').setAttribute('fill', CRAFT_SMOKE[kind]);
  glideSmoke.puffs = [];
}
// The smoke: puffs from the craft's exhaust, funnel or chimney, drifting back along its track
const glideSmoke = { puffs: [], acc: 0, last: 0, anchor: [0, 0], rank: 0, raf: 0, quiet: false };
function smokeFrame(now) {
  glideSmoke.raf = 0;
  const g = $('#gl-smoke'); if (!g || !$('#gl-craft')) return;
  const dt = glideSmoke.last ? Math.min(64, now - glideSmoke.last) : 16; glideSmoke.last = now;
  glideSmoke.acc += [0.05, 0.08, 0.12, 0.18, 0.25][glideSmoke.rank] * dt / 16;
  const [ax, ay] = glideSmoke.anchor;
  // No new smoke inside a tunnel or once the craft has landed, docked or gone round
  if (glideSmoke.quiet) glideSmoke.acc = 0;
  while (glideSmoke.acc >= 1) { glideSmoke.acc -= 1; glideSmoke.puffs.push({ x: ax + (Math.random() - 0.5) * 2, y: ay, age: 0, life: 1400 + Math.random() * 600, r: 1.6 + glideSmoke.rank * 0.45 + Math.random() * 0.8 }); }
  glideSmoke.puffs = glideSmoke.puffs.filter(p => (p.age += dt) < p.life);
  for (const p of glideSmoke.puffs) { p.x -= 0.035 * dt; p.y -= 0.02 * dt; }
  // Pixel art: each puff is a disc of 2-unit squares, its opacity in steps
  g.innerHTML = glideSmoke.puffs.map(p => {
    const q = p.age / p.life, rr = p.r * (0.8 + q * 2.2) , n = Math.max(1, Math.round(rr / 2)), gx = Math.round(p.x / 2), gy = Math.round(p.y / 2);
    let cells = '';
    for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) if (dx * dx + dy * dy <= n * n) cells += `<rect x="${(gx + dx) * 2}" y="${(gy + dy) * 2}" width="2" height="2"/>`;
    return `<g opacity="${(Math.round(0.5 * (1 - q) * 4) / 4).toFixed(2)}">${cells}</g>`;
  }).join('');
  glideSmoke.raf = requestAnimationFrame(smokeFrame);
}
// The size the strip shows: the one picked on screen, else the answer once it is locked in, else the last guess
function craftRank() {
  if (sizeSolved()) return answerSize().rank;
  const v = $('#g-type').value;
  if (v && sizeOf(v)) return sizeOf(v).rank;
  if (game.guesses.length) return sizeOf(game.guesses[game.guesses.length - 1][1]).rank;
  return 2;
}
$('#g-type').addEventListener('change', () => { if (game) setCraft(game.kind, craftRank(), glideLivery); });

/* The approach strip at the top of the game: with each guess the craft comes one step further down
   the glide path towards the runway (a plane), along to the quay (a boat) or along the track to the
   platform (a train). A win lands it, docks it or brings it in, and running out of guesses sends it
   away. A new round sends the old craft off to the right, and the next one comes in from the left. */
let glideFor = null, glideTimer = null, glideKind = null, glideLivery = 0;   // glideKind: what is on the strip now, which may not be what the new round wants
function renderGlide(over, won) {
  const craft = $('#gl-craft'); if (!craft) return;
  /* A new puzzle: the craft flies off to the right (taking off again if it had landed), then comes
     back in from the far left for the new one. Anything that redraws the strip meanwhile waits for
     it: the last state asked for is drawn when the craft returns. */
  const puzzle = game.kind + (game.daily ? 'd' : 'p') + game.idx + '-' + game.p.from + game.p.to;
  if (glideTimer && puzzle === glideFor) { glideTimer.next = () => renderGlide(over, won); return; }
  if (glideFor !== null && puzzle !== glideFor && !reduceMotionGame) {
    if (glideTimer) clearTimeout(glideTimer.id);
    glideFor = puzzle;
    const wait = { next: () => renderGlide(over, won) }; glideTimer = wait;
    $('.glide').classList.remove('still'); $('#gl-note').textContent = '';
    /* What leaves is whatever is on the strip now, not what the next round wants: a train must
       roll into its tunnel, never climb away like a plane. A boat turns around first, then leaves
       to the left the way it came in; everything else leaves to the right. */
    const going = glideKind || game.kind;
    const bob = $('#gl-bob');
    const out = { plane: 'translate(650px,18px) rotate(-9deg)', boat: 'translate(-90px,54px) rotate(0deg)', train: 'translate(650px,57px) rotate(0deg)' }[going];
    const turn = going === 'boat' ? 420 : 0;   // long enough to read as coming about
    if (turn) { bob.style.transition = 'transform .42s steps(7, end)'; bob.style.transform = 'scaleX(-1)'; }
    wait.id = setTimeout(() => {
      craft.style.transition = 'transform 1.1s steps(70, end)'; craft.style.transform = out;
      wait.id = setTimeout(() => {
        bob.style.transition = 'none'; bob.style.transform = 'none';
        craft.style.transition = 'none'; craft.style.transform = `translate(-40px,${{ plane: 18, boat: 54, train: 57 }[game.kind]}px) rotate(0deg)`;
        craft.getBoundingClientRect();   // apply the jump before the next move is animated
        craft.style.transition = 'transform 1.1s steps(70, end)';
        glideTimer = null; wait.next();
      }, 1150);
    }, turn);
    return;
  }
  glideFor = puzzle;
  const kind = game.kind, n = game.guesses.length;
  glideKind = kind;
  // The same round always gets the same livery, so it does not change under the player mid-game
  glideLivery = [...puzzle].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  setCraft(kind, craftRank(), glideLivery);
  if (!glideSmoke.raf && !reduceMotionGame) glideSmoke.raf = requestAnimationFrame(smokeFrame);
  $('#gl-ground').toggleAttribute('hidden', kind !== 'plane');
  $('#gl-water').toggleAttribute('hidden', kind !== 'boat'); $('#gl-waves').toggleAttribute('hidden', kind !== 'boat');
  $('#gl-path').toggleAttribute('hidden', kind !== 'plane'); $('#gl-rails').toggleAttribute('hidden', kind !== 'train'); $('#gl-tunnels').toggleAttribute('hidden', kind !== 'train'); $('#gl-reef').toggleAttribute('hidden', kind !== 'boat');
  /* How far along: how close the best guess so far is to the answer, on the same scale as the
     circling animation (0 for 20,000 km away, 1 for the right place). Without a guess it starts
     at the far left; with the right destination but the wrong size it waits just short of the runway. */
  const near = km => 1 - Math.min(1, Math.log(1 + km / 40) / Math.log(1 + 20000 / 40));
  const best = n ? Math.max(...game.guesses.map(([d, ty]) => { const j = judge(d, ty); return j.destCls === 'ok' ? 1 : near(j.dist); })) : 0;
  const f = destSolved() && !won ? 0.92 : Math.min(0.88, best * 0.88);
  let x, y, deg;
  if (kind === 'boat') { x = won ? 538 : 30 + f * 500; y = 54; deg = 0; }
  else if (kind === 'train') { x = won ? 538 : over ? 620 : 30 + f * 500; y = 57; deg = 0; }
  else if (won) { x = 560; y = 57; deg = 0; }                     // touched down and rolled out
  else if (over) { x = 620; y = -12; deg = -14; }                   // going round
  else { x = 30 + f * 414; y = 21 + f * 39 - 3; deg = Math.atan2(39, 414) * 180 / Math.PI; }
  craft.style.transform = `translate(${x}px,${y}px) rotate(${deg}deg)`;
  glideSmoke.quiet = !!(won || over) || (kind === 'train' && (x < 40 || x > 530));
  $('.glide').classList.toggle('still', !!(won || over));
  const left = MAX_GUESSES - n;
  const done = { plane: 'Landed', boat: 'Docked', train: 'Arrived' }[kind], away = { plane: 'Go-around: out of guesses', boat: 'Turned away', train: 'Left without you' }[kind];
  $('#gl-note').textContent = won ? done : over ? away : n ? `${left} guess${left === 1 ? '' : 'es'} left` : '';
}

function renderGuesses() {
  const anim = game.animate != null && !reduceMotionGame ? game.animate : -1;
  game.animate = null;
  const rows = game.guesses.map(([d, ty], i) => {
    const j = judge(d, ty), f = i === anim;
    const fx = n => f ? ` flip" style="animation-delay:${n * FLIP_STAGGER}ms` : '';
    return `<div class="row"><div class="cell dest ${j.destCls}${fx(0)}"><div class="flagbox f-${j.flagCls}" title="${j.flagNote}"><span aria-hidden="true">${j.g.flag}</span><span class="vh">${esc(j.g.country)}, ${j.flagNote}</span></div><div class="destbody">${esc(j.g.label || j.g.city)}<span>${j.destNote}</span></div></div>
      <div class="cell ${j.typeCls}${fx(1)}"><div>${esc(j.z.name)}<span>${j.size}</span></div></div></div>`;
  });
  for (let i = game.guesses.length; i < MAX_GUESSES; i++) rows.push('<div class="row"><div class="cell empty"></div><div class="cell empty"></div></div>');
  $('#guesses').innerHTML = rows.join('');
  const won = destSolved() && sizeSolved();
  const over = won || game.guesses.length >= MAX_GUESSES;
  $('#guess-form').querySelectorAll('input,select,button').forEach(el => el.disabled = over);
  // Lock parts already guessed correctly
  const dLock = destSolved() && !over, sLock = sizeSolved() && !over;
  if (destSolved()) { destIn.value = label(game.b); destChosen = game.b; }
  destIn.disabled = over || dLock; destIn.classList.toggle('locked', destSolved());
  $('#g-type').disabled = over || sLock; $('#g-type').classList.toggle('locked', sizeSolved());
  if (sizeSolved()) $('#g-type').value = answerSize().id;
  $('#lock-dest').hidden = !destSolved(); $('#lock-size').hidden = !sizeSolved();
  if (anim >= 0) {
    // Particles burst as each tile turns face up (halfway through its flip)
    $('#guesses').querySelectorAll('.cell.flip').forEach((el, n) => {
      const b = el.getBoundingClientRect();
      const box = { left: b.left + scrollX, top: b.top + scrollY, width: b.width, height: b.height };
      setTimeout(() => burst(el, box), n * FLIP_STAGGER + FLIP_MS / 2);
    });
  }
  const settle = anim >= 0 ? FLIP_STAGGER + FLIP_MS : 0;   // let the tiles land before the result shows
  if (over) { if (anim >= 0) track(won ? 'game/won' : 'game/lost'); setTimeout(() => renderReveal(won), settle); }
  // A new fact appears once the tiles have landed (straight away when the puzzle is loaded)
  setTimeout(() => renderFacts(over), anim >= 0 ? settle + 300 : 0);
  setTimeout(() => renderGlide(over, won), anim >= 0 ? settle : 0);
  setTimeout(() => worldP.then(land => {
    if (anim >= 0) resetGameZoom();   // a new guess refits the view
    drawGameMap(land, over);
    // On a phone the map sits above the game: after a guess, bring it back into view so the
    // new arrow is seen. Only when the map is off screen, and only after a fresh guess.
    if (anim >= 0 && matchMedia('(max-width: 820px)').matches) {
      const r = $('#game-map').getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight)
        $('#game-map').scrollIntoView({ behavior: reduceMotionGame ? 'auto' : 'smooth', block: 'start' });
    }
  }), settle);
}

// Game map: the origin, each guess, and an arrow from each wrong guess heading along
// the shortest route towards the answer. The answer itself appears only when the game ends.
/* The guess map can be zoomed and panned (Equal Earth only). Instead of scaling the picture,
   each zoom step redraws the map with a larger projection, so dots, arrows and labels stay the
   same size. On touch screens the map takes touches itself (as the live map does): one finger
   pans and two fingers pinch to zoom. Letting a first finger scroll the page and waiting for a
   second one didn't work, because by then the browser has already claimed the gesture. */
let gameT = d3.zoomIdentity, gameMapArgs = null, gameBase = null, gameTurn = 0, gameProj = null, gamePtr = null;
/* Panning east or west turns the world (it wraps round, with no edge); zooming turns it too, so
   that the place under the pointer stays there. The projection's centre line always stays in the
   middle of the frame: Equal Earth ends in a curved edge half a world either side of it, and when
   zooming used to slide it out of the frame, that edge cut off whatever lay beyond. gameTurn is how
   far the world has been turned from the fitted view, in degrees. Panning north or south
   stops where the top of the Arctic or the bottom of Antarctica meets the frame. EE holds Equal
   Earth's half-height (pole to equator) and width per radian of longitude at the equator, at
   scale 1, used to turn pixels into degrees and to find the poles. */
const GAME_W = 600, GAME_H = 340;
const EE = (() => { const p = d3.geoEqualEarth().scale(1).translate([0, 0]); return { pole: -p([0, 90])[1], perRad: p([180 / Math.PI, 0])[0] }; })();
// The equator's height on screen for a zoom transform, kept so the poles never come inside the frame
function gameEquatorY(t) {
  const s = gameBase.s0 * t.k, half = s * EE.pole, y = t.y + gameBase.ty * t.k;
  return 2 * half <= GAME_H ? GAME_H / 2 : Math.min(half, Math.max(GAME_H - half, y));
}
const gameZoom = d3.zoom().scaleExtent([1, 24])
  .constrain(t => gameBase ? d3.zoomIdentity.translate(t.x, gameEquatorY(t) - gameBase.ty * t.k).scale(t.k) : t)
  .filter(e => !e.button)
  .on('start', e => { gamePtr = gamePointer(e); })
  .on('zoom', e => {
    const was = gameProj, from = gamePtr, to = gamePointer(e), zoomed = e.transform.k !== gameT.k;
    gameT = e.transform; gamePtr = to;
    if (was && to) {
      // The place that was under the pointer is put back under it, by turning the world. A second
      // finger landing or lifting moves the pointer (their midpoint) without moving the map
      const p0 = e.sourceEvent.type === 'wheel' || !from || from.n !== to.n ? to : from;
      const a = lonUnder(was, p0), b = lonUnder(gameProjection(), to);
      if (a !== null && b !== null) gameTurn += b - a;
      else if (!zoomed) gameTurn += (to[0] - p0[0]) / (gameBase.s0 * gameT.k * EE.perRad) * 180 / Math.PI;
      gameTurn = ((gameTurn + 540) % 360 + 360) % 360 - 180;
    }
    if (gameMapArgs) drawGameMap(...gameMapArgs);
  });
// The pointer (or the midpoint of the fingers) in map units, with how many there are
function gamePointer(e) {
  if (!e.sourceEvent) return null;
  const ps = d3.pointers(e.sourceEvent, d3.select('#game-map').node()); if (!ps.length) return null;
  return Object.assign([d3.mean(ps, p => p[0]), d3.mean(ps, p => p[1])], { n: ps.length });
}
// The longitude drawn at a point, or null if the point is outside the world
function lonUnder(proj, p) {
  const ll = proj.invert(p); if (!ll || !isFinite(ll[0]) || !isFinite(ll[1])) return null;
  const q = proj(ll); return q && Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.5 ? ll[0] : null;
}
// The fitted view (gameBase) with the visitor's zoom and pan on top
const gameProjection = () => d3.geoEqualEarth().scale(gameBase.s0 * gameT.k)
  .translate([GAME_W / 2, gameEquatorY(gameT)]).rotate([gameTurn - gameBase.lon, 0]);
d3.select('#game-map').call(gameZoom).on('dblclick.zoom', null);
function resetGameZoom() { gameT = d3.zoomIdentity; gameTurn = 0; gamePtr = null; d3.select('#game-map').call(gameZoom.transform, d3.zoomIdentity); }
/* When a round is won the guess map closes in on the answer, so the place stops being a dot on a
   world map and becomes somewhere with a coastline. The world is turned so the answer is in the
   middle (the projection's centre line never moves), then the zoom is run as a transition. */
function zoomGameTo(pt, k) {
  if (!gameBase || reduceMotionGame) return;
  const s = gameBase.s0 * k;
  const dy = d3.geoEqualEarth().scale(s).translate([0, 0]).rotate([0, 0])([0, pt.lat])[1];
  gameTurn = modN(gameBase.lon - pt.lon + 180, 360) - 180;
  const t = d3.zoomIdentity.translate(0, GAME_H / 2 - dy - gameBase.ty * k).scale(k);
  d3.select('#game-map').transition().duration(1100).call(gameZoom.transform, t);
}

function drawGameMap(land, over) {
  gameMapArgs = [land, over];
  const GW = 600, GH = 340, svgG = d3.select('#game-map');
  const guesses = game.guesses.map(([d]) => place(d));
  const pts = [game.a, ...guesses, ...(over ? [game.b] : [])].map(a => [a.lon, a.lat]);
  /* Fit the view to the points, padded by 20 degrees so a single airport is not zoomed in too far.
     The view is centred on the shortest stretch of longitude holding them all (found from the
     widest empty gap between them), so points either side of the Pacific sit close together. */
  const lons = pts.map(p => p[0]).sort(d3.ascending), lats = pts.map(p => p[1]);
  let gap = -1, west = lons[0];
  lons.forEach((l, i) => { const g = i ? l - lons[i - 1] : l + 360 - lons[lons.length - 1]; if (g > gap) { gap = g; west = l; } });
  const half = Math.min(179.9, (360 - gap) / 2 + 20), lon = west + (360 - gap) / 2;
  const south = Math.max(-75, d3.min(lats) - 15), north = Math.min(80, d3.max(lats) + 15);
  // The corners, and the equator if it is in view, where the map is widest
  const rows = south < 0 && north > 0 ? [south, 0, north] : [south, north];
  const box = { type: 'MultiPoint', coordinates: rows.flatMap(la => [[lon - half, la], [lon + half, la]]) };
  const fit = d3.geoEqualEarth().rotate([-lon, 0]).fitExtent([[16, 16], [GW - 16, GH - 16]], box);
  gameBase = { s0: fit.scale(), ty: fit.translate()[1], lon };
  const proj = gameProj = gameProjection();
  proj.clipExtent([[-4, -4], [GW + 4, GH + 4]]);   // nothing outside the frame is drawn
  const gp = d3.geoPath(proj);
  const P = a => proj([a.lon, a.lat]);
  if (gameT.k > 2) loadDetail(() => {});
  /* Easy mode names every place that could be the answer, so the game is about reading a map
     rather than knowing one. Hard mode leaves the map blank and you type a name to find it. */
  let easyBits = '';
  if (!hardMode()) {
    // Busiest first, so the space on the map goes to the places most people have heard of
    const cands = guessList(game.kind).slice().sort((x, y) => (y.routes || 0) - (x.routes || 0) || (y.rank || 0) - (x.rank || 0));
    const taken = [game.a, ...guesses, ...(over ? [game.b] : [])].map(P).filter(Boolean);
    const seen = [];
    for (const a of cands) {
      const q = proj([a.lon, a.lat]);
      if (!q || q[0] < 24 || q[0] > GW - 24 || q[1] < 14 || q[1] > GH - 14) continue;
      if (taken.some(o => Math.hypot(o[0] - q[0], o[1] - q[1]) < 30)) continue;                 // clear of the dots already on the map
      if (seen.some(o => Math.abs(o[0] - q[0]) < 46 && Math.abs(o[1] - q[1]) < 11)) continue;   // no overlapping names
      seen.push(q);
      if (seen.length > 42) break;
      easyBits += `<circle class="gcand" cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="1.8"/>` +
        `<text class="gcandlabel" x="${q[0].toFixed(1)}" y="${(q[1] - 4).toFixed(1)}" text-anchor="middle">${esc(a.city || a.name || a.iata)}</text>`;
    }
  }
  const coast = gameT.k > 2 && detail ? detail.land : land;   // detailed coastline when zoomed in
  const parts = [`<path class="sea" d="${gp({ type: 'Sphere' })}"/><path class="gland" d="${gp(coast)}"/>`];
  if (easyBits) parts.push(easyBits);
  if (over) parts.push(`<path class="groute" d="${gp({ type: 'LineString', coordinates: game.line || [[game.a.lon, game.a.lat], [game.b.lon, game.b.lat]] })}"/>`);
  game.guesses.forEach(([d], i) => {
    const g = place(d), j = judge(d, game.guesses[i][1]);
    if (j.destCls === 'ok') return;
    // Arrow snapped to the nearest of eight compass points of the plain map direction
    // (see mapBearing), pointing straight up for north. Its length grows with the square root
    // of the distance, capped, so near and far guesses look different without giving the answer away.
    // The arrow sweeps slowly across its whole compass sector (22.5° either side), so it reads
    // as "somewhere this way", not an exact bearing. The label stays still.
    const [x0, y0] = P(g);
    const deg = j.dir * 45 - 90, ang = deg * Math.PI / 180, L = Math.max(14, Math.min(90, Math.sqrt(j.dist)));
    const lx = x0 + (L + 11) * Math.cos(ang), ly = y0 + (L + 11) * Math.sin(ang);
    /* The arrow is coloured by how far off the guess is: red a long way out, through amber, to
       green as it closes in. Each one is drawn twice, a dark wide stroke first and the colour on
       top, so a green arrow still reads against green land. */
    const col = guessColour(j.dist);
    parts.push(`<g transform="translate(${x0},${y0}) rotate(${deg})"><g>${sweep(i)}
        <path class="garrow out" d="M7,0H${L}"/><path class="ghead out" d="M${L + 2},0l-11,-6v12Z"/>
        <path class="garrow" style="stroke:${col}" d="M7,0H${L}"/><path class="ghead" style="fill:${col}" d="M${L + 2},0l-11,-6v12Z"/></g></g>
      <text class="gdir" x="${lx}" y="${ly}">${COMPASS_ABBR[j.dir]}</text>`);
  });
  /* Each label tries a few spots around its dot (upper right, lower right, upper left, lower
     left, above, below) and takes the first one clear of the labels already placed. Widths are
     estimated from the character count (12px monospace, flags a little wider). */
  const placed = [];
  const dot = (a, cls, text) => {
    const [x, y] = P(a), w = text.length * 7.3 + 8, h = 14;
    const spots = [[x + 8, y - 7, 'start'], [x + 8, y + 16, 'start'], [x - 8, y - 7, 'end'], [x - 8, y + 16, 'end'], [x, y - 12, 'middle'], [x, y + 22, 'middle']];
    const boxOf = ([tx, ty, anc]) => { const x0 = anc === 'start' ? tx : anc === 'end' ? tx - w : tx - w / 2; return [x0 - 2, ty - h + 2, x0 + w + 2, ty + 4]; };
    const hit = b => placed.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    // Best is clear of other labels and fully inside the frame; failing that, just inside, then just clear
    const inside = b => b[0] >= 0 && b[2] <= GW && b[1] >= 0 && b[3] <= GH;
    const spot = spots.find(sp => !hit(boxOf(sp)) && inside(boxOf(sp))) || spots.find(sp => inside(boxOf(sp))) || spots.find(sp => !hit(boxOf(sp))) || spots[0];
    placed.push(boxOf(spot));
    return `<circle class="${cls}" cx="${x}" cy="${y}" r="5"/><text class="glabel" x="${spot[0]}" y="${spot[1]}" text-anchor="${spot[2]}">${esc(text)}</text>`;
  };
  // Each point is labelled with its number (for guesses), flag, place and code
  const name = a => `${a.flag} ${a.city}${a.port ? '' : ` (${a.iata})`}`;
  // Every dot is an obstacle for every label, so no label covers another guess
  [game.a, ...game.guesses.map(([d]) => place(d)), ...(over ? [game.b] : [])].forEach(a => { const [x, y] = P(a); placed.push([x - 6, y - 6, x + 6, y + 6]); });
  parts.push(dot(game.a, 'gorigin', `Start: ${name(game.a)}`));
  game.guesses.forEach(([d, ty], i) => { const j = judge(d, ty); parts.push(dot(j.g, 'g' + j.destCls, `${i + 1}. ${name(j.g)}`)); });
  if (over) parts.push(dot(game.b, 'ganswer', `Answer: ${name(game.b)}`));
  // The map is drawn into its own layer, under a fixed, invisible touch layer that is never
  // replaced: phones stop sending a gesture's touches once the shape first touched is removed,
  // and every zoom step redraws the map, so touches must land on something that stays put
  let layer = svgG.select('g.gm-layer');
  if (layer.empty()) {
    svgG.selectAll('*').remove();
    layer = svgG.append('g').attr('class', 'gm-layer');
    svgG.append('rect').attr('class', 'gm-touch').attr('width', GW).attr('height', GH).attr('fill', 'transparent');
  }
  layer.html(parts.join(''));
}

// Train comparison for routes where rail is a real alternative: per-passenger CO2 of the
// flight divided by the train's (rail distance x average GB rail emissions per passenger-km).
// Both per passenger, both from the government's 2026 factors
const trainKg = () => game.p.train.km * M.GOV.rail;
function lessonText() {
  const p = game.p;
  if (p.lesson.includes('{trainFly}')) {
    // One passenger flying the same straight-line distance, against the train's share of the same journey
    const flight = M.journeyCO2('A20N', M.distanceKm(game.a, game.b), game.a, game.b);
    const times = flight.share / game.co2.share;
    return p.lesson.replace('{trainFly}', fmt(times, times < 10 ? 1 : 0));
  }
  if (p.lesson.includes('{flyTimes}')) {
    // Cruise against flying the same trip: per passenger, government flight figures
    const fly = M.journeyCO2('A20N', M.distanceKm(game.a, game.b), game.a, game.b);
    return p.lesson.replace('{flyTimes}', atLeastFmt(game.co2.share / fly.share, 1));
  }
  if (p.lesson.includes('{jetTimes}')) {
    const seat = M.journeyCO2('A20N', game.km, game.a, game.b);   // an airline seat on the same route
    return p.lesson.replace('{jetTimes}', atLeastFmt(game.co2.share / seat.share, 0));
  }
  // The rest: the share of one passenger (or one tonne of goods), as a weight and as driving, and
  // air freight against a container ship (its route a third longer than the flight)
  const share = game.co2.share, words = { carKm: () => fmt(share * 1000 / CAR_KG_PER_KM, 0), kg: () => fmt(share * 1000, 0), returnKg: () => fmt(share * 2000, 0),
    return: () => fmt(share * 2, 1), share: () => fmt(share, 1), seaTimes: () => fmt(share * 1000 / (game.km * 1.33 * SEA_KG_PER_TKM), 0) };
  if (!p.train) return p.lesson.replace(/\{(\w+)\}/g, (m, k) => words[k] ? words[k]() : m);
  const n = x => x < 10 ? fmt(x, 1) : fmt(x, 0);
  return p.lesson.replace('{trainTimes}', n(game.co2.share * 1000 / trainKg()));
}
function renderReveal(won) {
  recordDay();   // counted once the whole day is done
  const { p, a, b, co2, km, kind } = game;
  const stats = store.get('overhead-stats', { played: 0, won: 0, streak: 0, last: null });
  const el = $('#reveal'); el.hidden = false;
  const t = kind === 'plane' ? M.typeByCode[p.type] : null;
  const boxes = kind === 'boat'
    ? (() => { const cz = M.cruiseSizeById[p.size]; return `<div><span class="small">The ship</span><b>${esc(cz.name)} cruise ship</b><span class="small">about ${cz.berths.toLocaleString('en-GB')} passengers</span></div>
      <div><span class="small">Distance by sea</span><b>${fmt(km, 0)} km</b><span class="small">${fmt(km / 1.852, 0)} nautical miles</span></div>`; })()
    : kind === 'train'
      ? (() => { const z = M.trainSizeById[p.size]; return `<div><span class="small">The train</span><b>${esc(z.name)}</b><span class="small">${esc(z.desc)} · about ${z.seats} seats</span></div>
      <div><span class="small">Distance by rail</span><b>${fmt(km, 0)} km</b><span class="small">the straight line, times 1.2 for the track</span></div>`; })()
      : (() => { const z = M.sizeById[t.size]; return `<div><span class="small">The aircraft</span><b>${esc(t.name)}</b><span class="small">${esc(z.name)} · ${esc(CAT_NAME[t.cat].toLowerCase())}</span></div>
      <div><span class="small">Distance flown</span><b>${fmt(km, 0)} km</b><span class="small">${fmt(km / 1.609344, 0)} miles</span></div>`; })();
  // The next round still to play, after this one if there is one
  const after = day.rounds.findIndex((r, i) => i > day.cur && !roundOver(r, day.guesses[i]));
  const next = after >= 0 ? after : day.rounds.findIndex((r, i) => i !== day.cur && !roundOver(r, day.guesses[i]));
  const allDone = dayOver();
  const table = `<ul class="facts" style="grid-template-columns:repeat(3,minmax(0,1fr))">${day.rounds.map((r, i) => {
    const g = day.guesses[i];
    return `<li><b>${KIND_NAME[r.kind]}</b>${roundWon(r, g) ? `Got it in ${g.length}` : 'Not this time'}<span class="src">${esc(label(placeFor(r.kind, r.p.to)))}</span></li>`;
  }).join('')}</ul>`;
  const record = day.daily && allDone ? `<p class="small">Played ${stats.played} · won ${stats.won} · streak ${stats.streak}</p>` : '';
  el.innerHTML = `<h3>${won ? 'Got it.' : 'Not this time.'} ${esc(a.city)} → ${esc(b.city)}</h3>
    <div class="plane-reveal">${boxes}</div>
    <p>${fmt(km, 0)} km. ${co2.atLeast ? 'At least ' : ''}${(co2.atLeast ? atLeastFmt : fmt)(co2.total, 1)} tonnes of CO₂ emitted in total, ${co2.atLeast ? 'at least' : 'about'} ${(co2.atLeast ? atLeastFmt : fmt)(co2.share, 2)} tonnes of CO₂ per ${esc(co2.unit)}.</p>
    <details class="howworked"><summary>How this was worked out</summary><p class="small">${esc(co2.basis)}.</p></details>
    <p><b>${esc(lessonText())}</b></p>${p.train ? `<p class="small">UK government figures, per passenger: flight ${fmt(km, 0)} km × ${M.GOV.pax.domestic} kg of CO₂ per km = ${fmt(co2.share * 1000, 0)} kg of CO₂; train (${esc(p.train.route)}) ${fmt(p.train.km, 0)} km × ${M.GOV.rail} kg of CO₂ per km = ${fmt(trainKg(), 0)} kg of CO₂.</p>` : ''}
    ${allDone ? `${table}${record}` : ''}
    <div class="bar">${allDone ? '' : next >= 0 ? `<button class="primary" id="next-round">Next round: ${KIND_NAME[day.rounds[next].kind]} →</button>` : ''}<button ${allDone ? 'class="primary"' : ''} id="share">${allDone && day.daily ? 'Copy today’s result' : 'Copy this round'}</button>${day.daily ? '' : '<button id="again">New practice game</button>'}<a href="#act">Do something about it →</a><span class="small" id="share-msg" role="status"></span></div>`;
  const nb = $('#next-round'); if (nb) nb.onclick = () => startRound(next);
  const again = $('#again'); if (again) again.onclick = practice;
  $('#share').onclick = async () => {
    const text = allDone && day.daily
      ? `Overhead daily #${day.num} · ${day.rounds.map((r, i) => `${KIND_NAME[r.kind]} ${roundWon(r, day.guesses[i]) ? day.guesses[i].length : 'X'}/${MAX_GUESSES}`).join(' · ')}`
      : `Overhead ${game.daily ? 'daily' : 'practice'} #${game.num} ${KIND_NAME[kind]} ${won ? game.guesses.length : 'X'}/${MAX_GUESSES}\n` +
        game.guesses.map(([d, ty]) => { const j = judge(d, ty), c = { ok: '🟩', mid: '🟨', bad: '🟥' }; return c[j.destCls] + c[j.typeCls]; }).join('\n');
    try { await navigator.clipboard.writeText(text); $('#share-msg').textContent = 'Copied.'; }
    catch { $('#share-msg').textContent = 'Copy blocked here. Select and copy: ' + text; }
  };
}

$('#guess-form').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('#g-dest').value.trim();
  const dest = destChosen || guessList(kindOf()).find(a => norm(label(a)) === norm(v) || norm(a.label) === norm(v) || norm(a.iata) === norm(v)) || (searchAirports(v).length === 1 ? searchAirports(v)[0] : null);
  const type = sizeSolved() ? answerSize().id : $('#g-type').value;
  if (!dest) { $('#g-msg').textContent = 'Pick a destination from the suggestions.'; return; }
  if (!type) { $('#g-msg').textContent = { plane: 'Pick an aircraft size.', boat: 'Pick a ship size.', train: 'Pick a train size.' }[kindOf()]; return; }
  $('#g-msg').textContent = '';
  const destWasSolved = destSolved();   // once the destination is locked in, wrong-size guesses skip the approach
  if (!game.guesses.length) { track(game.daily ? 'game/daily-started' : 'game/practice-started'); askHeard(); }
  game.guesses.push([dest.iata, type]);
  game.animate = game.guesses.length - 1;
  saveGuesses();
  $('#g-dest').value = ''; destChosen = null;
  // The plane (or ship) approaches first; the tiles flip once it has finished
  const j = judge(dest.iata, type);
  $('#guess-form button[type=submit]').disabled = true;
  // It only lands when the destination and the size are both right. The right destination with
  // the wrong size circles close in and waits; after that, guesses play nothing until the size is right.
  const destRight = j.destCls === 'ok', bothRight = destRight && j.typeCls === 'ok';
  const rank = sizeOf(type).rank;   // the craft is drawn at the size guessed
  (bothRight ? playApproach(0, true, kindOf(), false, rank)
    : destWasSolved ? Promise.resolve()
    : playApproach(j.dist, false, kindOf(), destRight, rank)).then(() => {
    $('#guess-form button[type=submit]').disabled = false;
    renderGuesses();
    // A win closes the map in on the answer, once the board has been redrawn with it on
    if (bothRight) requestAnimationFrame(() => zoomGameTo(game.b, kindOf() === 'boat' ? 9 : 6));
  });
  // Ready for the next guess on a computer; on a phone this would pop the keyboard over the tiles
  if (!destIn.disabled && matchMedia('(pointer: fine)').matches) destIn.focus();
});

onShowMap = () => requestAnimationFrame(() => { fitFrame(); drawCanvas(); drawAirports(); drawPlanes(); });

/* --head is how tall the sticky header actually is. It is set here rather than guessed in the
   stylesheet because the header's height changes with the font, the logo and how many tabs wrap:
   the banner underneath it, the map's height and every scroll-to-anchor are measured from it. */
{
  const head = document.querySelector('header');
  if (head) {
    const setHead = () => document.documentElement.style.setProperty('--head', Math.round(head.getBoundingClientRect().height) + 'px');
    setHead();
    addEventListener('resize', setHead);
    if (window.ResizeObserver) new ResizeObserver(setHead).observe(head);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(setHead);
  }
}

/* ---------- When an electric car pays off ----------
   The ICCT's 2025 European life-cycle study: a new battery electric car emits about 63 g CO2e/km
   over its life against 235 for petrol, and starts about 40% further in debt from manufacturing.
   The debt is repaid after roughly 17,000 km. Everything here follows from those three numbers. */
const EV = { bev: 63, petrol: 235, breakEvenKm: 17000 };
{
  const r = $('#ev-km'), val = $('#ev-kmval'), mi = $('#ev-mi'), bars = $('#ev-bars'), out = $('#ev-out');
  if (r && bars) {
    const draw = () => {
      const km = +r.value;
      val.textContent = km.toLocaleString('en-GB') + ' km';
      mi.textContent = 'about ' + (Math.round(km / 1.609 / 100) * 100).toLocaleString('en-GB') + ' miles';
      const years = EV.breakEvenKm / km;
      const months = Math.round(years * 12);
      // A year of driving, each way, in kg
      const bev = EV.bev * km / 1000, pet = EV.petrol * km / 1000;
      bars.innerHTML = [
        { k: 'Petrol, every year', v: pet, cls: 'hi' },
        { k: 'Electric, every year', v: bev, cls: 'low' },
      ].map(x => `<div class="${x.cls}"><span>${x.k}</span><i style="--w:${(x.v / pet * 100).toFixed(1)}%"></i><b>${Math.round(x.v).toLocaleString('en-GB')} kg</b></div>`).join('');
      const saved = Math.round(pet - bev);
      out.innerHTML = `At that mileage the battery&rsquo;s extra carbon is paid back in about <b>`
        + (months < 22 ? `${months} months` : `${(years).toFixed(1)} years`)
        + `</b>, and after that you save about <b>${saved.toLocaleString('en-GB')} kg of CO\u2082 a year</b> &mdash; `
        + `${(saved / 100).toFixed(1)} tonnes of CO\u2082 over ten years.`;
    };
    r.oninput = draw;
    r.addEventListener('change', () => track('cars/break-even'));
    draw();
  }
}

/* ---------- One seat, three ways (private jets) ----------
   The point of the tool is the ratio, not the absolute numbers, so every figure is taken the way
   that flatters private flying: fuel only with no contrail warming, a mid-size jet rather than a
   large one, and 4.7 people aboard rather than the 41% of flights that carry nobody. The airline
   figure, by contrast, does count contrails. The gap survives all of that. */
const JET_ROUTES = [
  { n: 'London to Nice', km: 1030, a: { lat: 51.15, lon: -0.18 }, b: { lat: 43.66, lon: 7.21 }, rail: 1450 },
  { n: 'London to Geneva', km: 750, a: { lat: 51.15, lon: -0.18 }, b: { lat: 46.24, lon: 6.11 }, rail: 1050 },
  { n: 'London to Paris', km: 344, a: { lat: 51.15, lon: -0.18 }, b: { lat: 49.01, lon: 2.55 }, rail: 460 },
  { n: 'London to Edinburgh', km: 534, a: { lat: 51.15, lon: -0.18 }, b: { lat: 55.95, lon: -3.37 }, rail: 650 },
  { n: 'Paris to Milan', km: 640, a: { lat: 49.01, lon: 2.55 }, b: { lat: 45.63, lon: 8.72 }, rail: 850 },
];
{
  const sel = $('#jet-route'), bars = $('#jet-bars'), note = $('#jet-note');
  if (sel && bars) {
    sel.innerHTML = JET_ROUTES.map((r, i) => `<option value="${i}">${esc(r.n)}</option>`).join('');
    const draw = () => {
      const r = JET_ROUTES[+sel.value] || JET_ROUTES[0];
      const jet = M.journeyCO2('C56X', r.km, r.a, r.b).share * 1000;          // kg per person
      const air = M.journeyCO2('A20N', r.km, r.a, r.b).share * 1000;
      const train = r.rail ? M.GOV.rail * r.rail : null;                      // kg per person over the real rail route
      const rows = [
        { k: 'Private jet seat', v: jet, cls: 'hi' },      // hi is the site's worst-case red
        { k: 'Airline seat', v: air, cls: '' },
      ];
      if (train != null) rows.push({ k: 'Train seat', v: train, cls: 'low' });
      const top = Math.max(...rows.map(x => x.v));
      bars.innerHTML = rows.map(x =>
        `<div class="${x.cls}"><span>${x.k}</span><i style="--w:${(x.v / top * 100).toFixed(1)}%"></i><b>${x.v < 10 ? x.v.toFixed(1) : Math.round(x.v)} kg</b></div>`).join('');
      const ratio = air > 0 ? jet / air : 0;
      note.innerHTML = `One person flying privately emits about <b>${ratio.toFixed(1)} times</b> what the same person emits in an airline seat`
        + (train != null ? `, and about <b>${Math.round(jet / train)} times</b> what they emit on the train.` : '.');
    };
    sel.onchange = () => { draw(); track('start/private-jet'); };
    if (window.M) draw(); else addEventListener('load', draw);
  }
}


/* ---------- Contents rail (Start page) ----------
   One bar per section down the left edge. It opens out to show the names while the page is
   scrolling and folds back to bare bars a moment after it stops, so it is there when you are
   looking for your place and out of the way when you are reading. */
{
  const rail = $('#contents');
  if (rail) {
    const heads = [...document.querySelectorAll('#view-start .story article.sec h2')];
    heads.forEach((h, i) => { if (!h.id) h.id = 'sec-' + (i + 1); });
    rail.innerHTML = heads.map(h => {
      const name = h.textContent.replace(/^\d+\.\s*/, '').trim();
      return `<a href="#${h.id}" title="${esc(h.textContent.trim())}"><span>${esc(name.length > 30 ? name.slice(0, 29) + '…' : name)}</span></a>`;
    }).join('');
    const links = [...rail.querySelectorAll('a')];
    let shut = null;
    const mark = () => {
      // The section being read is the last one whose heading has passed a third of the way down
      let cur = 0;
      heads.forEach((h, i) => { if (h.getBoundingClientRect().top < innerHeight * 0.34) cur = i; });
      links.forEach((a, i) => a.setAttribute('aria-current', String(i === cur)));
    };
    const onScroll = () => {
      if ($('#view-start').hidden) { rail.classList.remove('open'); return; }
      rail.classList.add('open'); mark();
      clearTimeout(shut); shut = setTimeout(() => rail.classList.remove('open'), 900);
    };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('hashchange', () => { rail.hidden = $('#view-start').hidden; });
    rail.addEventListener('click', e => {
      const a = e.target.closest('a'); if (!a) return;
      e.preventDefault();
      const el = $(a.getAttribute('href'));
      if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
    rail.hidden = $('#view-start').hidden;
    mark();
  }
}

/* ---------- Start page tools ---------- */
// 1. Perception gap: guess how many people would give 1% of their income
{
  const r = $('#gap-guess'), val = $('#gap-val');
  r.oninput = () => { val.textContent = r.value + '%'; };
  $('#gap-go').onclick = () => {
    track('start/perception-gap'); askHeard();
    const out = $('#gap-out'); out.hidden = false;
    $('#gap-n-you').textContent = r.value + '%';
    const bars = out.querySelectorAll('.bars i');
    bars.forEach(b => { b.dataset.w = b.style.getPropertyValue('--w') || ''; b.style.setProperty('--w', '0%'); });
    $('#gap-b-you').dataset.w = r.value + '%';
    requestAnimationFrame(() => requestAnimationFrame(() => bars.forEach(b => b.style.setProperty('--w', b.dataset.w))));
    $('#gap-go').textContent = 'Try again';
  };
}
// 2. Journey planner: from one place to another, every way of getting there (UK government 2026
// factors, kg CO2e per passenger-km; trains outside Britain at the world average)
{
  const ROAD = 1.2, UK = 'United Kingdom';   // by road or rail is about a fifth further than the straight line (Edinburgh to London: 534 km and about 640)
  const state = { from: { name: 'Edinburgh', cc: 'GB', country: UK, lat: 55.95, lon: -3.19, land: null, rail: 1 }, to: { name: 'London', cc: 'GB', country: UK, lat: 51.51, lon: -0.12, land: null, rail: 1 } };
  const ISLES = /shetland|orkney|eilean|western isles|isles of scilly|isle of wight/i;
  let DB = null, dbWait = null, GBLAND = null, NILAND = null;
  const load = () => dbWait = dbWait || fetch('data/places.json?v=' + window.SITE_V).then(r => r.json()).then(d => {
    for (const c of d.countries) if (c[0] === 'US') c[1] = 'USA';
    DB = d.places.map(([name, c, lat, lon, land]) => ({ name, cc: d.countries[c][0], country: d.countries[c][1], rail: d.countries[c][2], lat: lat / 100, lon: lon / 100, land, key: norm(name) }));
    GBLAND = DB.find(p => p.name === 'London' && p.cc === 'GB').land; NILAND = DB.find(p => p.name === 'Belfast').land;
  }).catch(() => { dbWait = null; });
  const flag = cc => cc ? String.fromCodePoint(...[...cc].map(c => 127397 + c.charCodeAt(0))) : '';
  const showName = p => `${p.name}${p.country === UK ? '' : ', ' + p.country}`;
  // UK towns and villages, or a postcode, from postcodes.io; everywhere else from the site's own list
  const ukPlace = (name, area, country, lat, lon) => {
    const ni = country === 'Northern Ireland', isle = ISLES.test(area || '');
    return { name, sub: area || country, cc: 'GB', country: UK, rail: ni || isle ? 0 : 1, lat, lon, land: isle ? 'isle ' + area : ni ? 'NI' : 'GB' };
  };
  async function ukSearch(q) {
    try {
      if (/^[a-z]{1,2}\d[a-z\d]?\s*\d[a-z]{2}$/i.test(q)) {
        const r = (await (await fetch('https://api.postcodes.io/postcodes/' + encodeURIComponent(q))).json()).result;
        return r ? [ukPlace(r.postcode, r.admin_district, r.country, r.latitude, r.longitude)] : [];
      }
      const r = (await (await fetch('https://api.postcodes.io/places?limit=20&q=' + encodeURIComponent(q))).json()).result || [];
      const size = { City: 0, Town: 1, 'Suburban Area': 3, Village: 2, Hamlet: 4 };
      return r.filter(p => p.local_type in size).sort((a, b) => size[a.local_type] - size[b.local_type]).map(p => ukPlace(p.name_1, p.county_unitary || p.district_borough || p.region, p.country, p.latitude, p.longitude));
    } catch { return []; }
  }
  const landOf = p => p.land === 'GB' || p.land === null ? GBLAND ?? 'GB' : p.land === 'NI' ? NILAND ?? 'NI' : p.land;
  for (const side of ['from', 'to']) {
    const input = $('#jp-' + side), list = $('#jp-' + side + '-list');
    let opts = [], at = -1, turn = 0, timer = null;
    const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
    const paint = () => {
      list.innerHTML = opts.map((p, i) => `<li role="option" id="jp-${side}-${i}" aria-selected="${i === at}"><span>${flag(p.cc)}</span><b>${esc(p.name)}</b><small>${esc(p.sub || p.country)}</small></li>`).join('') || '<li class="none">No place found. Try the nearest town.</li>';
      list.hidden = false; input.setAttribute('aria-expanded', 'true');
      at >= 0 ? input.setAttribute('aria-activedescendant', `jp-${side}-${at}`) : input.removeAttribute('aria-activedescendant');
      [...list.querySelectorAll('[role=option]')].forEach((li, i) => li.onpointerdown = e => { e.preventDefault(); choose(opts[i]); });
    };
    const choose = p => { state[side] = p; input.value = showName(p); close(); draw(); track('start/journey'); askHeard(); };
    const find = async () => {
      const q = input.value.trim(), me = ++turn; if (q.length < 2) { opts = []; close(); return; }
      await load(); if (me !== turn) return;
      const key = norm(q.split(',')[0]), all = DB || [];
      const mine = all.filter(p => p.key.startsWith(key)).slice(0, 7);
      opts = mine; at = -1; if (opts.length) paint();
      if (q.length >= 3) {
        const uk = await ukSearch(q.split(',')[0]); if (me !== turn || document.activeElement !== input) return;
        const near = p => mine.some(m => m.cc === 'GB' && M.distanceKm(m, p) < 12);
        const exact = uk.filter(p => !near(p) && norm(p.name) === key), rest = uk.filter(p => !near(p) && norm(p.name) !== key);
        opts = [...mine.filter(m => m.key === key), ...exact.slice(0, 3), ...mine.filter(m => m.key !== key), ...exact.slice(3), ...rest].slice(0, 8);
        paint();
      }
    };
    input.addEventListener('focus', () => { load(); input.select(); });
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(find, 160); });
    input.addEventListener('blur', () => { turn++; clearTimeout(timer); close(); input.value = showName(state[side]); });
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (opts.length && !list.hidden) { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length; paint(); } }
      else if (e.key === 'Enter') { e.preventDefault(); if (opts.length && !list.hidden) choose(opts[Math.max(0, at)]); }
      else if (e.key === 'Escape') close();
    });
  }
  $('#jp-swap').onclick = () => { [state.from, state.to] = [state.to, state.from]; for (const s of ['from', 'to']) $('#jp-' + s).value = showName(state[s]); draw(); };
  const ICON = { walk: 'M9 2.5a1.7 1.7 0 1 0 .1 0zM7 7l4-1 2 4 3 1M10 7l-1 6 4 3 1 6M9 13l-3 8', train: 'M6 3h8a3 3 0 0 1 3 3v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3zM3 10h14M6 14h.1M14 14h.1M6 17l-2 4M14 17l2 4',
    bus: 'M4 3h12a1 1 0 0 1 1 1v13H3V4a1 1 0 0 1 1-1zM3 11h14M6 14h.1M14 14h.1M5 17v3M15 17v3', car: 'M2 12l2-6h12l2 6v5H2zM2 12h16M5 14.5h.1M15 14.5h.1M4 17v2M16 17v2', plane: 'M10 2c1 0 1.500 1.500 1.500 3v3.500l7 4v2l-7-2v4l2.500 2v1.500L10 19l-4 1v-1.500l2.500-2v-4l-7 2v-2l7-4V5c0-1.500.500-3 1.500-3z' };
  function draw() {
    const a = state.from, b = state.to, out = $('#jp-out'), gc = M.distanceKm(a, b), home = a.country === UK && b.country === UK;
    if (gc < 1) { out.innerHTML = '<p>Those are the same place. Pick two different ones.</p>'; return; }
    const la = landOf(a), lb = landOf(b), joined = la === lb, d = gc * ROAD, far = gc > 5000, land = joined && !far;
    const rows = [];
    if (land && d <= 30) rows.push(['walk', 'Walk or cycle', d, 0]);
    if (land && a.rail && b.rail && d >= 3) rows.push(['train', 'Train', d, d * (home ? M.GOV.rail : TRAIN_KG.world)]);
    if (land && d > 30) rows.push(['bus', 'Coach', d, d * 0.03948]);
    if (land && d <= 40) rows.push(['bus', 'Local bus', d, d * 0.10151]);
    if (land) rows.push(['car', 'Car, two people', d, d * M.GOV.car / 2], ['car', 'Car, alone', d, d * M.GOV.car]);
    if (gc >= 150) rows.push(['plane', 'Plane', gc, M.journeyCO2('A20N', gc, a, b).share * 1000]);
    rows.sort((x, y) => x[3] - y[3]);
    const max = Math.max(...rows.map(r => r[3])), kg = v => v === 0 ? 'none' : v < 10 ? fmt(v, 1) + ' kg' : fmt(v, 0) + ' kg', by = k => rows.find(r => r[1] === k);
    const pl = by('Plane'), tr = by('Train'), alone = by('Car, alone'), best = rows[0];
    let line = '';
    if (pl && tr) line = `The plane emits <b>${timesFmt(pl[3] / tr[3])} times</b> as much as the train.`;
    else if (pl && !land) line = `${joined ? 'It is too far to go by land in any sensible time' : 'There is sea in the way'}, so this only shows flying. One seat there and back emits <b>${fmt(pl[3] * 2, 0)} kg of CO₂</b>.`;
    else if (best && best[3] === 0) line = 'Close enough to walk or cycle, which emits nothing.';
    else if (tr && alone) line = `Driving alone emits <b>${timesFmt(alone[3] / tr[3])} times</b> as much as the train.`;
    else if (!rows.length) line = 'There is sea in the way, and it is too short to fly. A ferry is the way to go, but there is no figure for it here.';
    const twist = pl && alone && alone[3] > pl[3] && land ? ' Driving alone comes out worse than one seat on a full plane here. With two in the car, it doesn\'t.' : '';
    out.innerHTML = `${rows.map(r => `<div class="jprow${r === rows[0] && rows.length > 1 ? ' best' : r[3] === max && rows.length > 1 ? ' worst' : ''}">
        <svg viewBox="0 0 20 23" aria-hidden="true"><path d="${ICON[r[0]]}"/></svg>
        <div><span class="jpname">${r[1]}${r === rows[0] && rows.length > 1 ? ' <em>Least CO₂</em>' : ''}</span><small>about ${fmt(r[2] > 100 ? Math.round(r[2] / 10) * 10 : r[2], 0)} km</small><i style="width:${max ? Math.max(0.8, 100 * r[3] / max) : 0}%"></i></div>
        <b>${kg(r[3])}<small>${r[3] ? 'of CO₂' : 'CO₂'}</small></b></div>`).join('')}<p class="jpline">${line}${twist}</p>`;
  }
  draw();
}
/* Start page banner inviting visitors to the daily puzzle; closing it is remembered on this device */
{
  const bar = $('#playbanner');
  if (bar && !store.get('overhead-hide-playbanner')) bar.hidden = false;
  $('#playbanner-x')?.addEventListener('click', () => { bar.hidden = true; store.set('overhead-hide-playbanner', 1); track('banner/closed'); });
  bar?.querySelector('a')?.addEventListener('click', () => track('banner/play'));
}

/* Diet tool: a year of each diet's greenhouse gas emissions, from Scarborough et al. (2023), Nature
   Food, Table 3 (median kg CO2e a day, standardised to 2,000 kcal), with the difference from the
   chosen diet to a vegetarian one in driving and in trees */
{
  const DIETS = [['Lots of meat', 10.24], ['Some meat', 7.04], ['A little meat', 5.37], ['Fish, no meat', 4.74], ['Vegetarian', 4.16], ['Vegan', 2.47]];
  const tool = $('#diet-tool');
  if (tool) {
    const draw = i => {
      const yr = DIETS.map(([n, d]) => [n, d * 365]), max = yr[0][1];
      $('#diet-bars').innerHTML = yr.map(([n, v], j) => `<div class="${j === i ? 'worst' : ''}"><span>${n}</span><i style="width:${100 * v / max}%"></i><b>${Math.round(v).toLocaleString('en-GB')} kg CO₂</b></div>`).join('');
      tool.querySelectorAll('[data-d]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.d === i)));
      const veg = DIETS[4][1] * 365, mine = yr[i][1], diff = mine - veg;
      $('#diet-line').innerHTML = diff > 1
        ? `Going vegetarian would stop about <b>${Math.round(diff).toLocaleString('en-GB')} kg of CO₂</b> a year from being emitted: as much as driving an average car ${Math.round(diff / CAR_KG_PER_KM).toLocaleString('en-GB')} km, or what ${Math.round(diff / 22).toLocaleString('en-GB')} trees absorb in a year.`
        : i === 5 ? `A vegan diet emits about <b>${Math.round(veg - mine).toLocaleString('en-GB')} kg of CO₂</b> a year less than a vegetarian one.` : `This is the vegetarian diet: <b>${Math.round(mine).toLocaleString('en-GB')} kg of CO₂</b> a year.`;
    };
    tool.querySelectorAll('[data-d]').forEach(b => b.onclick = () => draw(+b.dataset.d));
    draw(0);
  }
}

// 3. Delivery speed: relative emissions for the same deliveries (MIT CTL: -36% for 1-2 days, -56% for 3-4 days)
{
  const LEVEL = [100, 64, 44];
  const PARCELS = 4.6e9, KG_PER_PARCEL = 0.4, TREES = PARCELS * KG_PER_PARCEL / TREE_KG_PER_YEAR;
  /* A forest of a hundred trees scattered over a clearing: all together they are the next-day total,
     so each is 1% of it. They start on a loose grid and are nudged off it, so they never bunch up or
     line up; those nearer the front are bigger and drawn over the ones behind. Waiting longer fades
     some from all over the wood. */
  const box = $('#ship-vans'), N = 100, COLS = 13, ROWS = 8;
  let current = 0, seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const spots = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) spots.push({ x: (c + 0.5 + (r % 2 ? 0.25 : -0.25) + (rnd() - 0.5) * 0.8) / COLS, y: (r + 0.5 + (rnd() - 0.5) * 0.8) / ROWS, o: rnd() });
  spots.sort((a, b) => a.o - b.o).length = N;             // a few gaps, anywhere
  spots.forEach((p, i) => { p.i = i; }); spots.sort((a, b) => a.y - b.y);
  box.innerHTML = spots.map(p => OAK.replace('<svg ', `<svg style="left:${(4 + 92 * p.x).toFixed(1)}%;top:${(14 + 82 * p.y).toFixed(1)}%;--s:${(0.72 + 0.5 * p.y + 0.16 * p.o).toFixed(2)};fill:hsl(${Math.round(128 + 22 * p.o)} ${Math.round(28 + 10 * p.o)}% ${Math.round(38 + 20 * p.y)}%)" `)).join('');
  const vans = [...box.children];
  $('#ship-each').textContent = `${(TREES / N / 1e6).toFixed(1)} million trees (1% of the next-day total)`;
  const set = i => {
    current = i;
    const keep = Math.round(N * LEVEL[i] / 100);
    vans.forEach((v, j) => v.classList.toggle('gone', spots[j].i >= keep));
    $('#ship-trees').textContent = Math.round(TREES * LEVEL[i] / 100 / 1e6) + ' million';
    $('#ship-maths').textContent = '4.6 billion parcels × 0.4 kg of CO₂ each' + (i ? ` × ${LEVEL[i]}% (${100 - LEVEL[i]}% less for waiting)` : '') + ' ÷ 22 kg of CO₂ absorbed per tree per year';
    $('#ship-if').textContent = ['if every parcel went next day', 'if every delivery could take 1 to 2 days longer', 'if every delivery could take 3 to 4 days longer'][i];
    $('#ship-pct').textContent = i ? (100 - LEVEL[i]) + '%' : 'Most';
    $('#ship-says').textContent = i ? 'less CO₂ than next-day delivery' : 'CO₂: next day is the most polluting choice';
    $('#ship-tool').querySelectorAll('[data-i]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.i === i)));
  };
  $('#ship-tool').querySelectorAll('[data-i]').forEach(b => b.onclick = () => set(+b.dataset.i));
  set(0);
}
// 4. Where plastic goes (OECD 2019): guess, then the 100 dots sort themselves
{
  const r = $('#pl-guess'), dots = $('#pl-dots');
  dots.innerHTML = '<i></i>'.repeat(100);
  const ds = [...dots.children];
  const showGuess = () => { $('#pl-val').textContent = r.value; ds.forEach((d, i) => { d.style.background = i < +r.value ? 'var(--ok)' : ''; }); };
  r.oninput = () => { $('#pl-legend').hidden = true; $('#pl-note').hidden = true; showGuess(); };
  $('#pl-go').onclick = () => {
    const COLS = [[9, 'var(--ok)'], [19, 'var(--coral)'], [50, '#8a9a8e'], [22, 'var(--gold)']];
    let i = 0;
    COLS.forEach(([n, c]) => { for (let k = 0; k < n; k++, i++) { const d = ds[i]; setTimeout(() => { d.style.background = c; }, i * 12); } });
    $('#pl-legend').hidden = false; $('#pl-note').hidden = false;
  };
  showGuess();
}

/* "How did you hear about us?" One question, asked once: after a minute on the site, or straight
   after the first game guess, letter copy or Start page tool, whichever comes first. "Not now"
   asks again on a later visit (at most twice in all). Only the chosen category is counted. */
const heardCard = $('#heard');
let heardTimer = null;
function askHeard() {
  if (EMBED || countingOff() || store.get('overhead-heard', null) || store.get('overhead-heard-asks', 0) >= 2) return;
  if (!heardCard.hidden || sessionStorage.getItem('overhead-heard-later')) return;
  clearTimeout(heardTimer);
  heardTimer = setTimeout(() => {
    heardCard.hidden = false; requestAnimationFrame(() => heardCard.classList.add('in'));
    store.set('overhead-heard-asks', store.get('overhead-heard-asks', 0) + 1);
    track('heard/shown');
  }, 1200);
}
const hideHeard = () => { heardCard.classList.remove('in'); setTimeout(() => { heardCard.hidden = true; }, 350); };
/* The card is a four-question survey, one question at a time: how they heard, whether they feel
   more informed, a star rating, and an optional comment. Answers go to the project's Google Form
   (the same one as the Contact page review) when the last step is sent, or when the card is
   closed after at least one answer. */
const survey = {}; let surveySent = false;
function sendSurvey() {
  const F = CFG.REVIEW_FORM || {};
  if (surveySent || !F.action || !Object.keys(survey).length) return;
  surveySent = true;
  const body = new FormData();
  if (F.heard) body.append(F.heard, survey.heard || 'not answered');
  if (survey.informed && F.informed) body.append(F.informed, survey.informed);
  if (survey.rate && F.rating) body.append(F.rating, survey.rate);
  if (survey.text && F.comment) body.append(F.comment, survey.text);
  fetch(F.action, { method: 'POST', mode: 'no-cors', body }).catch(() => {});
  track('survey/sent');
}
const step = n => {
  heardCard.querySelectorAll('.hq').forEach(q => { q.hidden = +q.dataset.step !== n; });
  heardCard.querySelector('.hstep').textContent = `Question ${n} of 4`;
  const first = heardCard.querySelector(`.hq[data-step="${n}"] button, .hq[data-step="${n}"] textarea`); if (first) first.focus({ preventScroll: true });
};
const finish = () => {
  sendSurvey();
  heardCard.querySelectorAll('.hq').forEach(q => { q.hidden = true; });
  heardCard.querySelector('.hstep').textContent = '';
  heardCard.querySelector('.hq[data-step="1"]').insertAdjacentHTML('beforebegin', '<p class="hdone" style="margin:0">Thank you, that really helps the project.</p>');
  setTimeout(hideHeard, 1400);
};
heardCard.querySelectorAll('[data-h]').forEach(b => b.onclick = () => {
  survey.heard = b.dataset.h; store.set('overhead-heard', b.dataset.h); track('heard/' + b.dataset.h); step(2);
});
heardCard.querySelectorAll('[data-informed]').forEach(b => b.onclick = () => { survey.informed = b.dataset.informed; step(3); });
heardCard.querySelectorAll('[data-rate]').forEach(b => b.onclick = () => { survey.rate = b.dataset.rate; step(4); });
$('#heard-send').onclick = () => { const t = $('#heard-text').value.trim(); if (t) survey.text = t; finish(); };
heardCard.querySelector('.x').onclick = () => {
  if (Object.keys(survey).length) sendSurvey();
  else { try { sessionStorage.setItem('overhead-heard-later', '1'); } catch (e) {} }
  hideHeard();
};
setTimeout(askHeard, 60000);

// Contact page: the project email address from js/config.js
if (CFG.CONTACT_EMAIL) $('#contact-mail').innerHTML = `Email <a href="mailto:${esc(CFG.CONTACT_EMAIL)}">${esc(CFG.CONTACT_EMAIL)}</a>`;

// Reviews: sent to the project's Google Form (set in js/config.js). Google Forms accepts a plain
// form post from another site; the reply can't be read, so a sent request counts as delivered.
$('#review-form').addEventListener('submit', async e => {
  e.preventDefault();
  const msg = $('#review-msg'), rate = ($('#review-form input[name=rate]:checked') || {}).value, text = $('#review-text').value.trim(), informed = ($('#review-form input[name=informed]:checked') || {}).value;
  if (!rate && !text && !informed) { msg.textContent = 'Answer a question or write something first.'; return; }
  const F = CFG.REVIEW_FORM || {};
  if (!F.action) {
    msg.innerHTML = CFG.CONTACT_EMAIL ? `Reviews open soon. Until then, <a href="mailto:${esc(CFG.CONTACT_EMAIL)}?subject=${encodeURIComponent('Overhead review')}&body=${encodeURIComponent((rate ? rate + '/5\n' : '') + text)}">email it to us</a>.` : 'Reviews open soon.';
    return;
  }
  const body = new FormData();
  if (informed && F.informed) body.append(F.informed, informed);
  if (rate && F.rating) body.append(F.rating, rate);
  if (text && F.comment) body.append(F.comment, text);
  if (F.heard) body.append(F.heard, store.get('overhead-heard', '') || 'not answered');
  try {
    await fetch(F.action, { method: 'POST', mode: 'no-cors', body });
    track('review/sent');
    $('#review-form').innerHTML = '<h2>Thank you</h2><p>Your review has been sent. It really helps the project.</p>';
  } catch { msg.textContent = 'That did not send. Check your connection and try again.'; }
});

/* Privacy page: opt out of being counted, and clear everything this site keeps on the device */
{
  const box = $('#pv-optout'), msg = $('#pv-msg');
  box.checked = countingOff();
  if (navigator.globalPrivacyControl === true) { box.checked = true; box.disabled = true; $('#pv-gpc').hidden = false; }
  box.onchange = () => {
    try { box.checked ? localStorage.setItem('overhead-no-count', '1') : localStorage.removeItem('overhead-no-count'); } catch {}
    msg.textContent = box.checked ? 'Done: your visits will not be counted and you won\'t be asked how you heard about the site.' : 'Counting is back on. Thank you.';
  };
  $('#pv-clear').onclick = () => {
    try {
      Object.keys(localStorage).filter(k => k.startsWith('overhead-')).forEach(k => localStorage.removeItem(k));
      Object.keys(sessionStorage).filter(k => k.startsWith('overhead-')).forEach(k => sessionStorage.removeItem(k));
    } catch {}
    box.checked = navigator.globalPrivacyControl === true;
    msg.textContent = 'Cleared: game progress, streaks, your letter draft and your answers are gone from this device.';
  };
}

/* ---------- MP letter ---------- */
/* The policies the letter page asks about, in order. t: the policy; d: what it would do; f: a fact to
   use, with its source. Facts checked on 15 December 2026, including what is already law, so nobody
   asks their MP for something that has been done. Add one here and it joins the questions. */
const SRC = (u, t) => `<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const ISSUES = [
  { id: 'ffl', g: 'Flying', t: 'A frequent flyer levy that multiplies with every flight', d: 'Your first return flight each year is free of it. After that it doubles each time: for example £25 on the second, £50 on the third, £100 on the fourth, £800 on the seventh.', f: `15% of people in the UK take 70% of the flights (${SRC('https://www.creds.ac.uk/publications/elite-status-global-inequalities-in-flying/', 'Possible')}).` },
  { id: 'pj', g: 'Flying', t: 'A levy on private flights', d: 'A charge on every private jet flight, full or empty, big enough to match its pollution.', f: `A private jet carries 4.7 people on average when it carries anyone, and 41% fly empty (${SRC('https://www.transportenvironment.org/uploads/files/202209_private_jets_FINAL_with_addendum_2024-05-07-140647_xczq.pdf', 'Transport & Environment')}). A higher passenger tax will cover all private jets of 5.7 tonnes or more from ${SRC('https://www.gov.uk/government/publications/air-passenger-duty-and-private-jets', 'April 2027')}, so ask your MP to go further.` },
  { id: 'fuel', g: 'Flying', t: 'Tax jet fuel as petrol is taxed', d: 'Drivers pay duty on every litre. Airlines would too.', f: `Aviation fuel incurs no duty and plane tickets carry no VAT, in the ${SRC('https://www.gov.uk/government/consultations/reform-of-air-passenger-duty-for-private-jets/outcome/reform-of-air-passenger-duty-for-private-jets-consultation-response', "Treasury's own words")}.` },
  { id: 'short', g: 'Flying', t: 'A levy on flights where a train will do', d: 'A charge on short flights within Britain where there is a good rail route, spent on cheaper train tickets.', f: `A train emits about a seventh as much CO₂ per passenger as a UK domestic flight over the same distance (${SRC('https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2026', 'UK government, 2026')}).` },
  { id: 'plastic', g: 'Plastic', t: 'A levy on single-use plastic', d: 'A charge on throwaway packaging, bottles, cups and wrapping, so that the wasteful option stops being the cheapest.', f: `Charging for plastic bags cut their use at England's main supermarkets by 98%, from 7.6 billion a year to ${SRC('https://www.gov.uk/government/publications/carrier-bag-charge-summary-of-data-in-england/single-use-plastic-carrier-bags-charge-data-for-england-2025-to-2026', '126 million')}.` },
  { id: 'refill', g: 'Plastic', t: 'Refills and loose food in every big supermarket', d: 'Large shops would have to sell fruit and vegetables loose, and offer refills of everyday goods.', f: `Only 9% of the world's plastic waste is recycled (${SRC('https://www.oecd.org/en/about/news/press-releases/2022/02/plastic-pollution-is-growing-relentlessly-as-waste-management-and-recycling-fall-short.html', 'OECD')}). A 20p deposit on drinks bottles and cans starts in ${SRC('https://www.daera-ni.gov.uk/articles/extended-producer-responsibility-deposit-return-scheme', 'October 2027')}, but other packaging isn't covered by it.` },
  { id: 'nextday', g: 'Deliveries', t: 'A levy on next-day delivery', d: 'A small charge on the fastest deliveries, with slower ones free of it. Medicines and other essentials would be exempt.', f: `Waiting one to two days longer can cut a delivery's CO₂ by 36%, and three to four days by 56%, says an MIT researcher (${SRC('https://www.pbs.org/newshour/nation/fast-shipping-has-environmental-impact-as-delivery-becomes-more-polluting', 'Associated Press')}).` },
  { id: 'label', g: 'Deliveries', t: 'Show the CO₂ of each delivery option at checkout', d: 'Online shops would have to show it beside the price, with the slowest option chosen by default.', f: `The UK sent and received 4.6 billion parcels in 2025/26 (${SRC('https://www.ofcom.org.uk/post/market-performance/ofcom-reviews-consumer-protections-for-parcel-deliveries', 'Ofcom')}).` },
  { id: 'cargo', g: 'Deliveries', t: 'A carbon price on goods flown in', d: 'Goods that arrive by air would pay for the extra pollution, unless they are urgent, such as medicines.', f: `On an international flight, moving a tonne of goods emits at least 55 times as much CO₂ as moving it the same distance by container ship (${SRC('https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2026', 'UK government, 2026')}).` },
  { id: 'cruise', g: 'Cruises', t: 'Make cruise ships pay for the whole voyage', d: 'A levy on cruises from UK ports that covers the trip abroad, and a rule to plug in to clean power when docked.', f: `Since July 2026 ships pay for emissions on trips between UK ports and while in port, but ${SRC('https://www.gov.uk/government/consultations/uk-ets-scope-expansion-maritime-sector', 'not for international voyages')}. Europe's 218 cruise ships emitted more sulphur oxides in 2022 than a billion cars (${SRC('https://transportenvironment.org/uploads/files/2023-Cruise-ship-study.pdf', 'Transport & Environment')}).` },
  { id: 'indirect', g: 'Flying', t: 'Charge indirect routes by the whole journey', d: 'Levies would count the distance from where you start to where you finish, not each leg, so a trip with a stopover never costs less than flying direct.', f: `Direct routes tended to produce less CO₂ than connecting ones, by about 100 kg per person on average (${SRC('https://phys.org/news/2019-10-carbon-emissions-soar-tourism-heights.pdf', 'Annals of Tourism Research study, 2019')}).` },
  { id: 'fares', g: 'Getting around', t: 'Cheaper trains and buses', d: 'Fares low enough that public transport costs less than driving or flying, paid for by the levies above.', f: `Transport within the UK is the source of 31% of its greenhouse gas emissions (${SRC('https://www.gov.uk/government/statistics/provisional-uk-greenhouse-gas-emissions-statistics-2025/2025-uk-greenhouse-gas-emissions-provisional-figures-statistical-release', 'UK government, 2025 figures')}).` },
  { id: 'flatfares', g: 'Getting around', t: 'Flat public transport fares, with no peak or variable pricing', d: 'One fare for each journey, the same at every hour, so taking the train or bus is never dearer at the busy times people need it. The levies above would pay for it.', f: `A ScotRail trial that removed peak fares found no significant shift from car to rail use, so flat fares on their own may not be enough (${SRC('https://transport.gov.scot/media/spen0osc/scotrail-peak-fares-removal-pilot-final-evaluation-report-august-2024.pdf', 'Transport Scotland, 2024')}).` },
  { id: 'walk', g: 'Getting around', t: 'Safe walking and cycling routes in every town', d: 'Protected cycle lanes and pavements, starting with the way to school.', f: `An average car emits 0.166 kg of CO₂ for every kilometre (${SRC('https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2026', 'UK government, 2026')}). Walking and cycling burn no fuel at all.` },
  { id: 'homes', g: 'Homes', t: 'Insulate cold homes', d: 'Grants to insulate homes, starting with the people who struggle most to heat them. It cuts bills as well as emissions.', f: `Buildings and the products used in them are the source of 22% of the UK's greenhouse gas emissions, mostly from burning fuel in homes (${SRC('https://www.gov.uk/government/statistics/provisional-uk-greenhouse-gas-emissions-statistics-2025/2025-uk-greenhouse-gas-emissions-provisional-figures-statistical-release', 'UK government, 2025 figures')}).` },
  { id: 'food', g: 'Food', t: 'A good plant-based meal on every public menu', d: 'Schools, hospitals and council canteens would offer one every day, beside the other choices.', f: `Vegans' diets have about a quarter of the greenhouse gas emissions of high meat-eaters' (${SRC('https://pmc.ncbi.nlm.nih.gov/articles/PMC10365988', 'Nature Food')}, 55,504 people in the UK).` },
  { id: 'ads', g: 'Big polluters', t: 'End advertising for fossil fuels', d: 'A national ban on adverts for the most polluting products and companies, as there is for tobacco.', f: `Edinburgh and Sheffield have ended them on ${SRC('https://www.ox.ac.uk/news/2025-07-08-expert-comment-would-ban-fossil-fuel-advertising-usher-new-era-corporate', 'council-owned billboards')}. The government said in 2024 that it had ${SRC('https://www.parallelparliament.co.uk/petitions/700024/ban-fossil-fuel-advertising-and-sponsorship', 'no plans')} for a national ban.` },
  { id: 'pays', g: 'Big polluters', t: 'Make fossil fuel companies pay for climate damage', d: 'A levy on the largest producers, spent on flood defences and on helping people with the cost of change.', f: `100 fossil fuel producers are linked to 71% of industrial greenhouse gas emissions since 1988 (${SRC('https://www.cdp.net/en/articles/media/new-report-shows-just-100-companies-are-source-of-over-70-of-emissions', 'CDP')}).` },
  { id: 'young', g: 'Young people', t: 'Climate education, and support for climate anxiety', d: 'Every school would teach what can be done, not only what is going wrong, with support for pupils who are struggling.', f: `75% of 16 to 25-year-olds surveyed in ten countries said the future is frightening (${SRC('https://pubmed.ncbi.nlm.nih.gov/34895496/', 'The Lancet Planetary Health')}).` }
];
const LF = ['l-place', 'l-msg'];
// The draft (postcode, chosen points, message) is only kept for this browser tab, so it survives a
// reload but is wiped when the tab closes. It never leaves the device unless the visitor copies it.
const draft = {
  get() { try { return JSON.parse(sessionStorage.getItem('overhead-letter') || '{}'); } catch { return {}; } },
  set(v) { try { sessionStorage.setItem('overhead-letter', JSON.stringify(v)); } catch {} }
};
try { localStorage.removeItem('overhead-letter'); localStorage.removeItem('overhead-copies'); localStorage.removeItem('overhead-proj'); } catch {}   // from older versions
const saved = draft.get();
const votes = { a: {}, done: [], at: 0, ...(saved.votes || {}) };
const yesIds = () => ISSUES.filter(q => votes.a[q.id] === 'y').map(q => q.id);
LF.forEach(id => { const el = $('#' + id); if (el && id in saved) el.type === 'checkbox' ? el.checked = saved[id] : el.value = saved[id]; });

/* WriteToThem's rules for campaigns: no pre-written text (identical messages are blocked), the
   writer's own postcode only, UK residents only. So the site offers points and facts, the visitor
   writes the message, and the link opens WriteToThem at their MP's form with their postcode,
   marked as a campaign message and as coming from this site (writetothem.com/about-linktous). */
const SITE_REF = 'https://www.whatsoverhead.co.uk/#act';
function wttLink() {
  const pc = tidyPc($('#l-place').value);
  const q = new URLSearchParams({ a: 'westminstermp', message_type: 'campaigning', fyr_extref: SITE_REF });
  if (POSTCODE.test(pc)) q.set('pc', pc);
  return 'https://www.writetothem.com/?' + q.toString();
}
// The fact sentences offered beside each point: a message that copies one of them word for word
// gets a gentle nudge, since many people sending the same sentence is what WriteToThem blocks
const words = t => t.toLowerCase().replace(/[^a-z0-9%£ ]+/g, ' ').split(/\s+/).filter(Boolean);
function copiedChunk(msg) {
  const m = ' ' + words(msg).join(' ') + ' ';
  for (const q of ISSUES) {
    const w = words(`${q.t} ${q.d} ${q.f.replace(/<[^>]+>/g, '')}`);
    for (let i = 0; i + 8 <= w.length; i++) if (m.includes(' ' + w.slice(i, i + 8).join(' ') + ' ')) return true;
  }
  return false;
}
function renderLetter() {
  const msg = $('#l-msg').value, n = words(msg).length, low = msg.toLowerCase();
  const asked = yesIds(), left = asked.filter(id => !votes.done.includes(id)).length;
  const guide = [
    [/\b(live|living|constituen|grew up|my (town|village|city|area))/.test(low), 'Say that you live in the constituency, and where'],
    [n >= 40, 'Say why this matters to you: something you have seen, or worry about'],
    [asked.length > 0 && !left, asked.length ? `Make your points in your own words, ticking each one off as you go${left ? ` (${left} left)` : ''}` : 'Answer the questions in step 2 to build your list of points'],
    [/\?|\b(where you stand|your view|respond|reply|let me know|tell me)\b/.test(low), 'Ask your MP a direct question, so they have to reply']
  ];
  $('#guide').innerHTML = guide.map(([ok, t]) => `<li class="${ok ? 'done' : ''}">${t}</li>`).join('');
  $('#msg-check').textContent = !n ? '' : copiedChunk(msg)
    ? 'Some of this is word for word from the list of policies. Put it in your own words, as MPs tend to set aside letters that all say the same thing.'
    : n < 40 ? `${n} words so far. A short paragraph or two is plenty.` : `${n} words. Looks good: read it through, then send it.`;
  $('#wtt').href = wttLink(); renderMail();
  const s = { votes }; LF.forEach(id => { const el = $('#' + id); s[id] = el.type === 'checkbox' ? el.checked : el.value; });
  draft.set(s);
}
$('#letter-form').addEventListener('input', renderLetter);
$('#l-msg').addEventListener('input', renderLetter);
$('#letter-form').addEventListener('submit', e => e.preventDefault());
/* Sending: the letter goes from the visitor's own email, already addressed, so nobody has to leave
   for another site and nothing passes through this one. A mailto link opens their email app; Gmail
   and Outlook.com have their own addresses for a new message. Some apps cut off long mailto links
   (Windows stops at about 2,000 characters), so a long letter is copied as well and the email opens
   with a line saying to paste it. */
const MAILTO_MAX = 1900;
function letterParts() {
  const name = $('#m-name').value.trim(), addr = addressLines().join('\n'), pc = tidyPc($('#m-pc').value) || tidyPc($('#l-place').value);
  const msg = $('#l-msg').value.trim(), greet = /^\s*(dear|hi|hello|good (morning|afternoon|evening))\b/i.test(msg) ? '' : `Dear ${mpFound ? mpFound.name : 'MP'},\n\n`;
  const sign = /\b(yours (sincerely|faithfully)|kind regards|best wishes|regards)\b/i.test(msg.slice(-160)) ? '\n\n' : '\n\nYours sincerely,\n\n';
  return { subject: `Climate action: from a constituent${mpFound ? ' in ' + mpFound.con : ''}`, body: `${greet}${msg}${sign}${[name, addr].filter(Boolean).join('\n')}` };
}
// What is still needed before it can be sent, or '' when ready
function mailNeeds() {
  if (words($('#l-msg').value).length < 15) return 'Write a few lines of your letter first.';
  if (!mpFound) return 'Enter your postcode in step 1 to find your MP.';
  if (!mpFound.email) return `Parliament doesn't list an email address for ${mpFound.name}. Use WriteToThem below instead.`;
  if (!$('#m-name').value.trim() || !$('#m-addr1').value.trim() || !$('#m-town').value.trim()) return 'Add your name and address, so your MP knows you are a constituent.';
  return '';
}
function renderMail() {
  const needs = mailNeeds(), { subject, body } = letterParts(), to = mpFound && mpFound.email || '', q = encodeURIComponent;
  const crlf = body.replace(/\n/g, '\r\n'), full = `mailto:${to}?subject=${q(subject)}&body=${q(crlf)}`, long = full.length > MAILTO_MAX;
  /* The send button is never disabled. A button that does nothing tells you nothing: pressing it
     when something is missing lists what to fix instead, as the GOV.UK pattern for errors does. */
  const a = $('#mail-mp');
  a.dataset.long = long ? '1' : '';
  a.dataset.href = needs ? '' : (long ? `mailto:${to}?subject=${q(subject)}&body=${q('[Paste your letter here: it has been copied for you]')}` : full);
  $('#mail-gmail').href = `https://mail.google.com/mail/?view=cm&fs=1&to=${q(to)}&su=${q(subject)}&body=${q(crlf)}`;
  $('#mail-outlook').href = `https://outlook.live.com/mail/0/deeplink/compose?to=${q(to)}&subject=${q(subject)}&body=${q(crlf)}`;
  $('#mail-other').hidden = !!needs;
  $('#mail-how').textContent = needs || (long ? `Opens your email app, addressed to ${mpFound.name} (${to}). Your letter is too long for some apps to fill in, so it is copied for you: paste it into the email.`
    : `Opens your email app with your letter filled in, addressed to ${mpFound.name} (${to}). Read it through, then press send.`);
}
const copyLetter = async () => { try { await navigator.clipboard.writeText(letterParts().body); return true; } catch { return false; } };
$('#mail-mp').addEventListener('click', async e => {
  const needs = mailNeeds();
  if (needs) { e.preventDefault(); sendProblems(); return; }
  clearActErrors();   // whatever was wrong has been put right
  const href = e.currentTarget.dataset.href;
  track('letter/email'); askHeard();
  if (e.currentTarget.dataset.long) $('#copy-msg').textContent = await copyLetter() ? 'Letter copied: paste it into the email.' : 'Copy your letter and paste it into the email.';
  else $('#copy-msg').textContent = '';
  if (href) location.href = href;
});

for (const id of ['mail-gmail', 'mail-outlook']) $('#' + id).addEventListener('click', () => { track('letter/email'); askHeard(); });
for (const id of ['m-name', 'm-addr1', 'm-addr2', 'm-town', 'm-pc']) $('#' + id).addEventListener('input', renderMail);
$('#copy-letter').onclick = async () => {
  if (words($('#l-msg').value).length < 15) { $('#copy-msg').textContent = 'Write a few lines first.'; $('#l-msg').focus(); return; }
  const ok = await copyLetter(); if (ok) { track('letter/copied'); askHeard(); }
  $('#copy-msg').textContent = ok ? 'Letter copied.' : 'Copy blocked here: select your letter and copy it.';
};
$('#wtt').addEventListener('click', () => track('letter/writetothem'));

/* Postcode → constituency → MP, filled straight into the boxes. postcodes.io gives the
   constituency for a postcode; the UK Parliament Members API gives who currently holds it.
   If either can't be reached, WriteToThem still finds the MP from the postcode. */
const POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
/* Postcodes are accepted however they are typed. The GOV.UK address pattern asks services to take
   lower case, missing spaces, extra spaces and stray punctuation rather than rejecting them, so
   everything that is not a letter or a digit is dropped before the postcode is checked. */
const tidyPc = v => (v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const prettyPc = v => { const t = tidyPc(v); return t.length > 3 ? t.replace(/(.{3})$/, ' $1') : t; };
const okPc = v => POSTCODE.test(tidyPc(v));

/* The address is asked for in separate boxes, each carrying the autocomplete name the browser
   expects, so a saved address fills itself in. Nothing here depends on that working: every box can
   be typed into, and the town and postcode are filled from the postcode lookup as a head start. */
const addressLines = () => [$('#m-addr1'), $('#m-addr2'), $('#m-town')].map(el => el.value.trim())
  .concat(prettyPc($('#m-pc').value)).filter(Boolean);

/* ---- One step at a time ---- */
let actStep = 1;
function showActStep(n, focus) {
  actStep = n;
  for (let i = 1; i <= 3; i++) $('#act-' + i).hidden = i !== n;
  [...$('#act-steps').children].forEach((li, i) => {
    i + 1 === n ? li.setAttribute('aria-current', 'step') : li.removeAttribute('aria-current');
    li.classList.toggle('done', i + 1 < n);
  });
  clearActErrors();
  if (focus !== false) {
    const h = $('#act-' + n + '-h');
    h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true });
    // Scroll to the progress bar rather than the heading, so which step you are on stays in view
    $('#act-steps').scrollIntoView({ block: 'start', behavior: reduceMotionGame ? 'auto' : 'smooth' });
  }
}
function clearActErrors() {
  $('#act-errors').hidden = true;
  document.querySelectorAll('#view-act .fielderr').forEach(el => { el.hidden = true; el.textContent = ''; });
  document.querySelectorAll('#view-act .erroring').forEach(el => el.classList.remove('erroring'));
}
/* Every problem is listed at the top and repeated beside the box it belongs to, and the list takes
   keyboard focus, so it is the first thing read out. Each entry moves focus to its box. */
function showActErrors(list) {
  clearActErrors();
  if (!list.length) return false;
  $('#act-errors-title').textContent = list.length > 1 ? 'There is a problem with your answers' : 'There is a problem with your answer';
  $('#act-errors-list').innerHTML = list.map(e =>
    `<li><button type="button" class="linkbtn" data-goto="${e.id}">${esc(e.msg)}</button></li>`).join('');
  for (const e of list) {
    const p = $('#' + e.id + '-err'), f = $('#' + e.id);
    if (p) { p.textContent = e.msg; p.hidden = false; }
    if (f) f.classList.add('erroring');
  }
  const box = $('#act-errors');
  box.hidden = false; box.focus();
  box.scrollIntoView({ block: 'start', behavior: reduceMotionGame ? 'auto' : 'smooth' });
  return true;
}
$('#act-errors-list').addEventListener('click', e => {
  const b = e.target.closest('[data-goto]'); if (!b) return;
  const f = $('#' + b.dataset.goto); if (f) { f.focus(); f.scrollIntoView({ block: 'center', behavior: reduceMotionGame ? 'auto' : 'smooth' }); }
});
// What is still missing before the letter can be sent, as a list for the summary at the top
function sendProblems() {
  const bad = [];
  if (words($('#l-msg').value).length < 15) bad.push({ id: 'l-msg', msg: 'Write a few lines of your letter' });
  if (!$('#m-name').value.trim()) bad.push({ id: 'm-name', msg: 'Enter your full name' });
  if (!$('#m-addr1').value.trim()) bad.push({ id: 'm-addr1', msg: 'Enter the first line of your address' });
  if (!$('#m-town').value.trim()) bad.push({ id: 'm-town', msg: 'Enter your town or city' });
  if (!bad.length && !mpFound) bad.push({ id: 'l-place', msg: 'Enter a postcode that finds your MP' });
  return showActErrors(bad);
}

let lookupFor = '', mpFound = null;   // mpFound: { name, con, email } once the postcode has been looked up
async function findMP() {
  const pc = tidyPc($('#l-place').value);
  const status = $('#mp-status');
  if (!POSTCODE.test(pc)) { status.textContent = 'Enter a full UK postcode, like EH8 9YL.'; return; }
  if (pc === lookupFor) return;
  // Show it back in the usual form: capitals, one space before the last three characters
  $('#l-place').value = prettyPc(pc); renderLetter();
  lookupFor = pc; mpFound = null; renderMail(); status.textContent = 'Looking up your constituency…';
  try {
    const r = await fetch('https://api.postcodes.io/postcodes/' + encodeURIComponent(pc));
    if (r.status === 404) { status.textContent = 'That postcode was not found. Check it and try again.'; lookupFor = ''; return; }
    track('letter/mp-lookup');   // that a lookup happened, never the postcode
    const res = (await r.json()).result;
    const con = res && (res.parliamentary_constituency_2024 || res.parliamentary_constituency);
    if (!con) throw new Error('no constituency');
    prefillAddress(res);   // postcode and town, so only the street is left to type
    status.textContent = `Constituency: ${con}. Finding your MP…`;
    try {
      const m = await (await fetch('https://members-api.parliament.uk/api/Location/Constituency/Search?take=20&searchText=' + encodeURIComponent(con))).json();
      const hit = (m.items || []).map(i => i.value).find(c => c.name.toLowerCase() === con.toLowerCase());
      const mp = hit && hit.currentRepresentation && hit.currentRepresentation.member && hit.currentRepresentation.member.value;
      if (!mp) { status.textContent = `Constituency: ${con}. There is no sitting MP listed right now (for example during an election). You can still write to them through WriteToThem once a new MP is elected.`; return; }
      /* Their email address, from the same service: the Westminster office if it lists one. The letter
         is never sent to it from here, only put into the visitor's own email (see mail links below) */
      let email = null;
      try {
        const c = (await (await fetch(`https://members-api.parliament.uk/api/Members/${mp.id}/Contact`)).json()).value || [];
        const ok = x => /^[^\s@,;?&]+@[^\s@,;?&]+\.[a-z]+$/i.test((x.email || '').trim());
        const at = c.find(x => x.type === 'Parliamentary office' && ok(x)) || c.find(ok);
        email = at ? at.email.trim() : null;
      } catch {}
      if (pc !== lookupFor) return;   // another postcode was typed meanwhile
      mpFound = { name: mp.nameDisplayAs, con, email }; prefillAddress(res); renderMail();
      const party = mp.latestParty && mp.latestParty.name;
      status.textContent = `Your MP is ${mp.nameDisplayAs}${party ? ` (${party})` : ''}, MP for ${con}.`;
    } catch { status.textContent = `Constituency: ${con}. WriteToThem will show you your MP.`; }
  } catch { lookupFor = ''; status.textContent = "Couldn't look that up just now, but WriteToThem will find your MP from your postcode."; }
}
/* Step 2 asks about each policy in turn, yes or no. The ones with a yes are then listed beside the
   message box, to be ticked off as they are written about. votes.a holds the answers, votes.done the
   ticked ones in the order they were ticked, and votes.at the question being asked (past the last
   one, the list is shown). All of it is kept with the letter draft, in this browser tab only. */
/* The postcode lookup knows the local authority but not the street, so it fills in what it can and
   leaves the rest. Only empty boxes are touched: anything already typed, or filled in by the
   browser from a saved address, is left exactly as it is. */
function prefillAddress(res) {
  const pcBox = $('#m-pc');
  if (pcBox && !pcBox.value.trim()) pcBox.value = prettyPc($('#l-place').value);
  const town = $('#m-town');
  if (town && !town.value.trim() && res) {
    // "City of Edinburgh" and "Bristol, City of" are council names; the town is the part that is left
    const d = (res.admin_district || res.parish || '').replace(/^City of\s+/i, '').replace(/,\s*City of$/i, '').trim();
    if (d && !/^(unparished|county)/i.test(d)) town.value = d;
  }
}

/* Moving between the three steps. Nothing is checked on the way back, only on the way forward. */
$('#act-next-1').onclick = async () => {
  const v = $('#l-place').value;
  if (!v.trim()) return void showActErrors([{ id: 'l-place', msg: 'Enter your postcode' }]);
  if (!okPc(v)) return void showActErrors([{ id: 'l-place', msg: 'Enter a full UK postcode, like EH8 9YL' }]);
  clearActErrors();
  await findMP();        // the letter still works if this cannot be reached: WriteToThem finds the MP
  showActStep(2);
};
$('#act-back-2').onclick = () => showActStep(1);
$('#act-next-2').onclick = () => showActStep(3);
$('#act-back-3').onclick = () => showActStep(2);

const svEl = $('#survey'), ptsEl = $('#pts');
function renderSurvey(focus) {
  const n = ISSUES.length, listing = votes.at >= n;
  svEl.hidden = listing; $('#points').hidden = !listing;
  $('#act-2-h').textContent = listing ? 'Your points' : 'What should Parliament talk about?';
  if (listing) { renderPoints(); if (focus) $('#act-2-h').scrollIntoView({ block: 'start', behavior: reduceMotionGame ? 'auto' : 'smooth' }); return; }
  const q = ISSUES[votes.at], yes = yesIds().length, a = votes.a[q.id];
  svEl.innerHTML = `<div class="sv-top"><span>${esc(q.g)}</span><span>${votes.at + 1} of ${n}</span></div>
    <div class="sv-bar"><i style="width:${100 * votes.at / n}%"></i></div>
    <p class="sv-q">Should this be brought up in Parliament?</p>
    <h4 tabindex="-1">${esc(q.t)}</h4><p>${esc(q.d)}</p><p class="fact">${q.f}</p>
    <div class="sv-btns"><button type="button" data-a="y" aria-pressed="${a === 'y'}">Yes</button><button type="button" data-a="n" aria-pressed="${a === 'n'}">No</button></div>
    <div class="sv-nav"><button type="button" class="ghostbtn" data-go="back"${votes.at ? '' : ' disabled style="visibility:hidden"'}>Back</button><button type="button" class="ghostbtn" data-go="end">${yes ? `Finish with ${yes} point${yes === 1 ? '' : 's'}` : 'Skip the questions'}</button></div>`;
  if (focus) svEl.querySelector('h4').focus({ preventScroll: true });
}
svEl.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.a) {
    const id = ISSUES[votes.at].id; votes.a[id] = b.dataset.a;
    if (b.dataset.a === 'n') votes.done = votes.done.filter(x => x !== id);
    votes.at++;
    if (votes.at >= ISSUES.length) track('letter/questions-answered');   // that they were answered, never the answers
  } else votes.at = b.dataset.go === 'back' ? votes.at - 1 : ISSUES.length;
  renderSurvey(true); renderLetter();
});
$('#pts-change').onclick = () => { votes.at = 0; renderSurvey(true); renderLetter(); };

// The list: points still to make first, in the order asked, then those ticked off
function renderPoints() {
  const yes = yesIds(), order = yes.filter(id => !votes.done.includes(id)).concat(votes.done.filter(id => yes.includes(id)));
  $('#pts-how').textContent = !yes.length ? "You haven't said yes to anything yet. Change your answers, or write about something of your own."
    : 'Put each of these in your own words in your message, then tick it off. MPs take more notice of a letter that isn\'t copied.' + (yes.length > 4 ? ` You have ${yes.length}: a short letter about the two or three that matter most to you works best, and you can always write again.` : '');
  ptsEl.innerHTML = order.map(id => {
    const q = ISSUES.find(x => x.id === id), d = votes.done.includes(id);
    return `<li data-id="${id}"${d ? ' class="done"' : ''}><label><input type="checkbox"${d ? ' checked' : ''}><b>${esc(q.t)}</b></label><span class="fact">${q.f}</span></li>`;
  }).join('');
}
/* Ticking a point off: it turns a solid bright green and shrinks to nothing towards its left edge,
   which stays where it is; the points below close up; then it grows back out of the same edge at the
   bottom of the list, darkening to its crossed-out colour. Unticking does the same on the way back up. */
const PT_BRIGHT = '#3ddc84', PT_SHRINK = 380, PT_GROW = 460;
async function movePoint(li, done) {
  const id = li.dataset.id, box = li.querySelector('input');
  votes.done = votes.done.filter(x => x !== id); if (done) votes.done.push(id);
  renderLetter();
  const place = () => {
    li.classList.toggle('done', done);
    // Done goes last; not done goes back to its place among the points still to make
    const rank = x => ISSUES.findIndex(q => q.id === x.dataset.id);
    const before = done ? null : [...ptsEl.children].find(x => x !== li && (x.classList.contains('done') || rank(x) > rank(li)));
    ptsEl.insertBefore(li, before || null);
  };
  if (reduceMotionGame || !li.animate) { place(); box.focus({ preventScroll: true }); return; }
  box.disabled = true;
  const inner = [...li.children], colour = () => getComputedStyle(li).backgroundColor, from = colour();
  inner.forEach(x => x.animate([{ opacity: 1 }, { opacity: 0 }], { duration: PT_SHRINK * 0.3, fill: 'forwards' }));
  const shrink = li.animate([{ transform: 'scaleX(1)', backgroundColor: from }, { transform: 'scaleX(1)', backgroundColor: PT_BRIGHT, offset: 0.3 }, { transform: 'scaleX(0)', backgroundColor: PT_BRIGHT }], { duration: PT_SHRINK, easing: 'ease-in', fill: 'forwards' });
  await shrink.finished.catch(() => {});
  if (!li.isConnected) return;   // the list was redrawn meanwhile
  const was = new Map([...ptsEl.children].map(x => [x, x.offsetTop]));
  place();
  for (const x of ptsEl.children) { const dy = was.get(x) - x.offsetTop; if (x !== li && dy) x.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 260, easing: 'ease-out', composite: 'add' }); }
  const to = (shrink.cancel(), colour());
  const grow = li.animate([{ transform: 'scaleX(0)', backgroundColor: PT_BRIGHT }, { transform: 'scaleX(1)', backgroundColor: PT_BRIGHT, offset: 0.65 }, { transform: 'scaleX(1)', backgroundColor: to }], { duration: PT_GROW, delay: 240, easing: 'ease-out', fill: 'backwards' });
  inner.forEach(x => { x.getAnimations().forEach(a => a.cancel()); x.animate([{ opacity: 0 }, { opacity: 0, offset: 0.65 }, { opacity: 1 }], { duration: PT_GROW, delay: 240, fill: 'backwards' }); });
  await grow.finished.catch(() => {});
  box.disabled = false; if (document.activeElement === document.body) box.focus({ preventScroll: true });
}
ptsEl.addEventListener('change', e => { const li = e.target.closest('li'); if (li) movePoint(li, e.target.checked); });
renderSurvey(); renderLetter();
$('#l-place').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#act-next-1').click(); } });
// Looks up on its own once a complete postcode has been typed
let pcTimer;
$('#l-place').addEventListener('input', () => { clearTimeout(pcTimer); if (okPc($('#l-place').value)) pcTimer = setTimeout(findMP, 500); });
// Cruise embed: tell the Start page how tall the content is, so the frame fits the map plus any open ship panel
if (EMBED && parent !== window) {
  const report = () => parent.postMessage({ type: 'overhead-embed-height', h: Math.ceil($('#view-map').getBoundingClientRect().bottom + scrollY + 6), panel: !!$('#panel:not(.closed) h3') }, location.origin);
  const ro = new ResizeObserver(report); ro.observe($('#view-map')); ro.observe($('#panel')); report();
}
}
