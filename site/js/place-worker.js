/* Runs the label layout (js/place.js) off the main thread. See drawPlaces in app.js. */
importScripts('place.js');
// The fonts the labels are drawn in, loaded here too, so the widths measured match the page's exactly
const ready = Promise.all([
  new FontFace('JetBrains Mono', `url(${self.location.origin}/fonts/jetbrains-mono-bold.woff)`, { weight: '600 800' }),
  new FontFace('Twemoji Country Flags', `url(${self.location.origin}/fonts/twemoji-flags.woff2)`, { unicodeRange: 'U+1F1E6-1F1FF,U+1F3F4,U+E0062-E007F' })
].map(f => f.load().then(loaded => { self.fonts.add(loaded); return loaded; })));
const ctx = new OffscreenCanvas(1, 1).getContext('2d');
const state = makePlaceState((text, size) => { ctx.font = `600 ${size}px ${state.fam}`; return ctx.measureText(text).width; });
ready.then(() => self.postMessage({ ready: true }), () => self.postMessage({ ready: false }));
self.onmessage = async e => {
  await ready;
  state.fam = e.data.fam;
  self.postMessage(layoutPlaces(e.data, state));
};
