/* Label layout for the stations and ports on the map (see drawPlaces in app.js).

   layoutPlaces works out which dots and names to draw, from positions already projected to the screen.
   It is pure, so the same code runs in a Web Worker (js/place-worker.js), which keeps the page responsive
   while the labels are worked out, and on the page itself when the worker is not ready.

   The rules are those of the first version of drawPlaces: each point is given a dot unless it shares a
   grid cell with a dot already placed, and gets a name on the right of its dot, or else on the left, unless
   that name would overlap a name or an airport label already placed. Names stop after 160 in each layer.

   Request: { seq, dpr, cw, ch, size, fam, zl, names: [id, text] (new names since the last request),
              boxes: [x0,y0,x1,y1, ...] (airport labels already placed), layers: [{ cell, namesOk, pts }] }
   where pts is [x, y, nameId, x, y, nameId, ...] in the order the points should be considered.
   Result: { seq, layers: [{ dots: [x, y, ...], names: [nameId, x0, y, ...] }] }

   st is the state kept between requests: st.names (text by id), st.width(id, size) measuring a name. */
function makePlaceState(measure) {
  const st = { names: [], widths: new Map(), measure };
  st.width = (id, size) => {
    const key = id + '|' + size;
    let w = st.widths.get(key);
    if (w === undefined) {
      if (st.widths.size > 20000) st.widths.clear();   // sizes change continuously as you zoom: keep the cache bounded
      st.widths.set(key, w = st.measure(st.names[id], size));
    }
    return w;
  };
  return st;
}

function layoutPlaces(req, st) {
  for (const [id, text] of req.names) st.names[id] = text;
  const { dpr, cw, size, boxes: first } = req;
  // Overlap tests against the boxes placed so far, through a grid, so each test looks only at nearby boxes.
  // Only whether any box overlaps is needed, so the order the boxes are checked in does not matter.
  const G = 64 * dpr, grid = new Map(), boxes = [];
  const cellKey = (x, y) => x * 134217728 + y;
  const span = (b, f) => { for (let x = Math.floor(b[0] / G); x <= Math.floor(b[2] / G); x++) for (let y = Math.floor(b[1] / G); y <= Math.floor(b[3] / G); y++) f(cellKey(x, y)); };
  const addBox = b => { const i = boxes.length; boxes.push(b); span(b, k => { const l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]); }); };
  const hits = b => {
    let found = false;
    span(b, k => {
      if (found) return;
      const l = grid.get(k); if (!l) return;
      for (const i of l) { const o = boxes[i]; if (b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]) { found = true; return; } }
    });
    return found;
  };
  for (let i = 0; i < first.length; i += 4) addBox([first[i], first[i + 1], first[i + 2], first[i + 3]]);
  const layers = [];
  for (const L of req.layers) {
    const dots = [], names = [];
    const taken = new Set(), pts = L.pts;
    let nNames = 0;
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i], y = pts[i + 1], id = pts[i + 2];
      const key = Math.floor(x / L.cell) * 100000 + Math.floor(y / L.cell);
      if (taken.has(key)) continue; taken.add(key);
      dots.push(x, y);
      if (!L.namesOk || nNames > 160) continue;
      const tw = st.width(id, size);
      for (const side of [1, -1]) {
        const x0 = side > 0 ? x + 6 * dpr : x - 6 * dpr - tw, b = [x0 - 3 * dpr, y - size * 0.65, x0 + tw + 3 * dpr, y + size * 0.65];
        if (b[0] < 0 || b[2] > cw || hits(b)) continue;
        addBox(b); names.push(id, x0, y); nNames++; break;
      }
    }
    layers.push({ dots, names });
  }
  return { seq: req.seq, layers };
}
