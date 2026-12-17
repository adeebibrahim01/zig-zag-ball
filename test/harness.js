// Local stand-in for the Playables test suite: records every message the SDK
// inside the game iframe posts to its parent, with a timestamp.
window.log = [];
const t0 = performance.now();
window.addEventListener('message', (e) => {
  let d = e.data;
  try { d = JSON.parse(JSON.stringify(d)); } catch (x) { d = String(d); }
  window.log.push({ t: Math.round(performance.now() - t0), origin: e.origin, data: d });
});
document.getElementById('f').src =
  '/#debug&origin=' + encodeURIComponent(location.origin + location.pathname);
