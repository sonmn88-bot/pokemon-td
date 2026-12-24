// v7 가로 고정: 폰을 세로로 들고 켜면 index.html 맨 위 스크립트가 shell.html로 보내 게임 전체를 돌려 보여 준다.
// 여기서는 가로로 켠 뒤 폰을 세로로 돌린 경우만 안내(세로 화면은 쓰지 않음, 예전 "세로로 계속하기" 기억값 ptd_portrait_ok는 무시)
(function () {
  if (window.top !== window) return; // shell 안에서는 늘 가로
  const mq = window.matchMedia ? matchMedia('(orientation: portrait) and (pointer: coarse) and (max-width: 820px)') : null;
  let el = null;
  function build() {
    el = document.createElement('div'); el.id = 'rotate-hint'; el.hidden = true;
    el.innerHTML = '<div class="rh-card"><div class="rh-phone" aria-hidden="true"><i></i></div><b>폰을 가로로 돌려 주세요</b><p>이 게임은 가로 화면으로 해요</p></div>';
    document.body.appendChild(el);
  }
  function check() { if (!mq) return; if (!el) build(); el.hidden = !mq.matches; }
  if (mq) { (mq.addEventListener ? mq.addEventListener('change', check) : mq.addListener(check)); }
  if (document.body) check(); else document.addEventListener('DOMContentLoaded', check);
  window.addEventListener('pointerdown', () => { try { const o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(() => {}); } catch (_) {} }, { once: true, passive: true });
})();

// v8 돌린 화면(shell이 세로 폰에서 게임을 90도 돌려 보여 줄 때)의 창 스크롤: 손가락 방향과 화면 방향이 어긋나 기본 스크롤이 잘 안 먹던 것 →
// 게임 안쪽 좌표로 직접 스크롤(조금 미끄러지듯 멈춤). 가로로 든 보통 화면에서는 아무것도 안 함
(function () {
  if (!/[?&]inner=1/.test(location.search)) return;
  const rotated = () => { try { return parent !== window && parent.innerHeight > parent.innerWidth; } catch (_) { return false; } };
  const can = (e, ax) => { const cs = getComputedStyle(e), o = ax ? cs.overflowY : cs.overflowX; return /(auto|scroll)/.test(o) && (ax ? e.scrollHeight > e.clientHeight + 2 : e.scrollWidth > e.clientWidth + 2); };
  const find = t => { for (let e = t; e && e.nodeType === 1 && e !== document.body; e = e.parentElement) if (can(e, 1) || can(e, 0)) return e; return null; };
  let el = null, x0 = 0, y0 = 0, st = 0, sl = 0, moved = false, vx = 0, vy = 0, lx = 0, ly = 0, lt = 0, raf = 0;
  addEventListener('touchstart', e => {
    cancelAnimationFrame(raf); el = null;
    if (e.touches.length !== 1 || !rotated()) return;
    el = find(e.target); if (!el) return;
    const t = e.touches[0]; x0 = lx = t.clientX; y0 = ly = t.clientY; lt = performance.now(); st = el.scrollTop; sl = el.scrollLeft; moved = false; vx = vy = 0;
  }, { passive: true, capture: true });
  addEventListener('touchmove', e => {
    if (!el) return;
    const t = e.touches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (!moved && Math.hypot(dx, dy) < 6) return;
    moved = true; e.preventDefault();
    const now = performance.now(), dt = Math.max(1, now - lt);
    vx = 0.8 * vx + 0.2 * (t.clientX - lx) / dt; vy = 0.8 * vy + 0.2 * (t.clientY - ly) / dt; lx = t.clientX; ly = t.clientY; lt = now;
    if (can(el, 1)) el.scrollTop = st - dy; if (can(el, 0)) el.scrollLeft = sl - dx;
  }, { passive: false, capture: true });
  addEventListener('touchend', () => {
    if (!el || !moved) { el = null; return; }
    const s = el; let ux = vx * 16, uy = vy * 16; el = null;
    const glide = () => { ux *= 0.92; uy *= 0.92; s.scrollTop -= uy; s.scrollLeft -= ux; if (Math.abs(ux) + Math.abs(uy) > 0.5) raf = requestAnimationFrame(glide); };
    raf = requestAnimationFrame(glide);
  }, { capture: true });
})();
