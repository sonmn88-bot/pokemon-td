// jsdom 대체 페이지: playwright page와 비슷한 goto/evaluate/on 만 제공 (화면 없이 게임 코드 실행)
const { JSDOM, ResourceLoader, VirtualConsole } = require(process.env.JSDOM_PATH || "jsdom");
function ctx2d() {
  const noop = () => {}, grad = { addColorStop: noop };
  const special = { measureText: () => ({ width: 0 }), createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => ({}),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }), createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
    isPointInPath: () => false, getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, inverse() { return this; } }), getLineDash: () => [] };
  const store = {};
  return new Proxy(store, { get: (o, k) => k in special ? special[k] : k in o ? o[k] : (typeof k === 'string' && /^[a-z]/.test(k) && !['canvas', 'font', 'fillStyle', 'strokeStyle', 'globalAlpha', 'lineWidth'].includes(k) ? noop : undefined), set: (o, k, v) => { o[k] = v; return true; } });
}
class LocalOnly extends ResourceLoader { fetch(url, opts) { if (!/^http:\/\/localhost/.test(url)) return Promise.resolve(Buffer.from('')); if (/\.(png|jpe?g|webp|glb|mp3|woff2?)(\?|$)/.test(url)) return Promise.resolve(Buffer.from('')); return super.fetch(url, opts); } }
async function newPage(url, onError) {
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => onError && onError('JSDOM ' + (e.message || e)));
  vc.on('error', (...a) => onError && onError('CONSOLE ' + a.join(' ')));
  if (process.env.SIM_LOG) vc.on('log', (...a) => console.log('[page]', ...a));
  const dom = await JSDOM.fromURL(url, { runScripts: 'dangerously', resources: new LocalOnly(), pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.HTMLCanvasElement.prototype.getContext = function () { return this._c || (this._c = ctx2d()); };
      w.HTMLCanvasElement.prototype.toDataURL = () => 'data:,';
      w.HTMLCanvasElement.prototype.toBlob = cb => cb(null);
      w.fetch = (u, o) => fetch(new URL(u, w.location.href), o);
      w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {} });
      w.navigator.vibrate = () => {};
      w.ResizeObserver = class { observe() {} disconnect() {} };
      w.addEventListener('error', ev => onError && onError('PAGEERROR ' + (ev.error && ev.error.stack || ev.message)));
    } });
  await new Promise(r => dom.window.addEventListener('load', r));
  await new Promise(r => setTimeout(r, 300));
  const w = dom.window;
  return { window: w, evaluate: (fn, arg) => w.eval(`(${fn.toString()})(${JSON.stringify(arg === undefined ? null : arg)})`), close: () => w.close() };
}
module.exports = { newPage };
