/* The page background: contour lines of smooth Perlin noise, painted once on a canvas that stays
   fixed to the window (so it does not slide about as the page scrolls). Few levels and low
   frequency, so the lines are gradual rather than busy. The lines take their colour from the
   current background, so they follow the colour scheme. Not drawn in the embedded map frames. */
(function () {
  if (document.documentElement.classList.contains('embed')) return;
  const cv = document.createElement('canvas');
  cv.id = 'bgcontour'; cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv);

  // Ken Perlin's improved noise, with a fixed permutation so the pattern is the same on every visit
  const perm = (() => {
    const p = [...Array(256).keys()]; let seed = 20261216;
    for (let i = 255; i > 0; i--) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; const j = seed % (i + 1); [p[i], p[j]] = [p[j], p[i]]; }
    return p.concat(p);
  })();
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10), lerp = (a, b, t) => a + (b - a) * t;
  const grad = (h, x, y) => { const k = h & 7, u = k < 4 ? x : y, v = k < 4 ? y : x; return ((k & 1) ? -u : u) + ((k & 2) ? -2 * v : 2 * v); };
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
    const u = fade(xf), v = fade(yf);
    const aa = perm[perm[X] + Y], ab = perm[perm[X] + Y + 1], ba = perm[perm[X + 1] + Y], bb = perm[perm[X + 1] + Y + 1];
    return lerp(lerp(grad(aa, xf, yf), grad(ba, xf - 1, yf), u), lerp(grad(ab, xf, yf - 1), grad(bb, xf - 1, yf - 1), u), v) / 2;
  }
  // Two octaves: a broad shape, with a little finer detail on top
  const field = (x, y) => noise(x / 340, y / 340) + 0.22 * noise(x / 150 + 17.3, y / 150 + 4.1);

  // Marching squares: for each cell, the edges the contour crosses (T, R, B, L) for each corner pattern
  const EDGES = [null, ['L', 'B'], ['B', 'R'], ['L', 'R'], ['T', 'R'], ['T', 'L', 'B', 'R'], ['T', 'B'], ['T', 'L'],
    ['T', 'L'], ['T', 'B'], ['T', 'R', 'L', 'B'], ['T', 'R'], ['L', 'R'], ['R', 'B'], ['B', 'L'], null];

  function draw() {
    const W = innerWidth, H = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Lines in the colour of the current background, a little lighter or darker than it
    const bg = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g).map(Number);
    const light = (0.299 * bg[0] + 0.587 * bg[1] + 0.114 * bg[2]) < 128;
    ctx.strokeStyle = light ? 'rgba(40,70,50,0.10)' : 'rgba(220,252,228,0.075)';
    ctx.lineWidth = 1; ctx.lineCap = 'round';

    const C = 12, nx = Math.ceil(W / C) + 1, ny = Math.ceil(H / C) + 1;
    const val = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) val[j * nx + i] = field(i * C, j * C);
    let lo = Infinity, hi = -Infinity; for (const v of val) { if (v < lo) lo = v; if (v > hi) hi = v; }
    // A few levels across the range, evenly spaced, so only a handful of lines show
    const levels = [];
    const step = (hi - lo) / 8;
    for (let k = 1; k < 8; k++) levels.push(lo + k * step);

    ctx.beginPath();
    for (const lv of levels) {
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const a = val[j * nx + i], b = val[j * nx + i + 1], c = val[(j + 1) * nx + i + 1], d = val[(j + 1) * nx + i];
        const idx = (a >= lv ? 8 : 0) | (b >= lv ? 4 : 0) | (c >= lv ? 2 : 0) | (d >= lv ? 1 : 0);
        const e = EDGES[idx]; if (!e) continue;
        const x0 = i * C, y0 = j * C;
        // The point on each edge where the level is crossed
        const pt = {
          T: () => [x0 + C * (lv - a) / (b - a || 1e-9), y0],
          R: () => [x0 + C, y0 + C * (lv - b) / (c - b || 1e-9)],
          B: () => [x0 + C * (lv - d) / (c - d || 1e-9), y0 + C],
          L: () => [x0, y0 + C * (lv - a) / (d - a || 1e-9)]
        };
        for (let s = 0; s + 1 < e.length; s += 2) {
          const p = pt[e[s]](), q = pt[e[s + 1]]();
          ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]);
        }
      }
    }
    ctx.stroke();
  }

  let timer = null;
  const redraw = () => { clearTimeout(timer); timer = setTimeout(draw, 150); };
  addEventListener('resize', redraw);
  // Re-tint when the colour scheme changes
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  if (scheme.addEventListener) scheme.addEventListener('change', redraw);
  draw();
})();
