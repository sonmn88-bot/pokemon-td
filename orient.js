// v6 가로 모드 기본: 폰을 세로로 들고 열면 "가로로 돌려 주세요" 안내 (세로로 계속하기 선택은 기억)
// iPhone Safari는 화면 방향 잠금이 안 되니 안내로 처리, 안드로이드는 잠금도 시도(전체화면이 아니면 조용히 실패)
(function () {
  const KEY = 'ptd_portrait_ok';
  const mq = window.matchMedia ? matchMedia('(orientation: portrait) and (pointer: coarse) and (max-width: 820px)') : null;
  let el = null;
  const okPortrait = () => { try { return localStorage.getItem(KEY) === '1'; } catch (_) { return false; } };
  function build() {
    el = document.createElement('div'); el.id = 'rotate-hint'; el.hidden = true;
    el.innerHTML = '<div class="rh-card"><div class="rh-phone" aria-hidden="true"><i></i></div><b>가로로 돌려서 해 주세요</b><p>맵이 한눈에 넓게 보여요</p><button class="rh-btn" type="button">세로로 계속하기</button></div>';
    el.querySelector('.rh-btn').addEventListener('click', () => { try { localStorage.setItem(KEY, '1'); } catch (_) {} el.hidden = true; });
    document.body.appendChild(el);
  }
  function check() { if (!mq) return; if (!el) build(); el.hidden = !(mq.matches && !okPortrait()); }
  if (mq) { (mq.addEventListener ? mq.addEventListener('change', check) : mq.addListener(check)); }
  if (document.body) check(); else document.addEventListener('DOMContentLoaded', check);
  window.addEventListener('pointerdown', () => { try { const o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(() => {}); } catch (_) {} }, { once: true, passive: true });
})();
