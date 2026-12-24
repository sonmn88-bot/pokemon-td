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
