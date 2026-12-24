// v7 첫 화면 장면: 생성 도구로 만든 풍경(assets/title/scene.json)이 있으면 켜짐. 없으면 예전 첫 화면 그대로.
// 풍경 그림은 한 장 그대로 쓰고, 움직임(카메라 흐름·빛줄기·구름 그림자·꽃잎·반딧불·포켓몬 대기 동작)만 코드로 얹는다.
(function () {
  const Q = new URLSearchParams(location.search);
  if (Q.get('title') === '0') return;
  const scr = document.getElementById('title-screen');
  if (!scr) return;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

  fetch('assets/title/scene.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(cfg => {
    if (!cfg || !cfg.land) return;
    const isPort = () => innerHeight > innerWidth * 1.1;
    const pickCfg = () => cfg.land; // v7: 세로 화면은 쓰지 않음(폰을 세로로 들면 shell.html이 가로로 돌려 보여 줌)
    const pre = new Image(); pre.src = 'assets/title/' + pickCfg().img;
    pre.onload = () => build(cfg, pickCfg, isPort);
  }).catch(() => {});

  // 제목 로고: 글자마다 나눠 아치로 얹고, 뒤 겹(두꺼운 테두리·입체 그림자)과 앞 겹(밝은 금빛 채움)을 겹침
  function word(text, cls, step, lift) {
    const w = document.createElement('div'); w.className = 'ts-word ' + cls; const n = text.length;
    [...text].forEach((ch, i) => {
      const k = i - (n - 1) / 2, sp = document.createElement('span'); sp.className = 'ts-ch';
      sp.style.transform = `translateY(${(k * k * lift).toFixed(2)}em) rotate(${(k * step).toFixed(1)}deg)`;
      sp.style.setProperty('--d', (0.12 + i * 0.05).toFixed(2) + 's');
      sp.innerHTML = `<b>${ch}</b><em aria-hidden="true">${ch}</em>`; w.appendChild(sp);
    });
    return w;
  }
  function buildLogo() {
    const logo = scr.querySelector('.title-logo'), label = scr.querySelector('.title-poke-label'); if (!logo) return;
    const box = document.createElement('div'); box.className = 'ts-logo'; box.setAttribute('role', 'img'); box.setAttribute('aria-label', 'Pokémon Tower Defense');
    const badge = document.createElement('div'); badge.className = 'ts-badge'; badge.textContent = 'POKÉMON';
    box.append(badge, word('TOWER', 'ts-tower', 4.2, 0.018), word('DEFENSE', 'ts-defense', 2.2, 0.006));
    logo.replaceWith(box); if (label) label.remove();
  }
  function build(cfg, pickCfg, isPort) {
    scr.classList.add('scene');
    const bg = document.createElement('div'); bg.className = 'ts-bg';
    const img = document.createElement('img'); img.className = 'ts-img'; img.alt = ''; img.decoding = 'async';
    bg.appendChild(img);
    const rays = document.createElement('div'); rays.className = 'ts-rays';
    const shade = document.createElement('canvas'); shade.className = 'ts-fx';
    const stage = document.createElement('div'); stage.className = 'ts-stage'; stage.setAttribute('aria-hidden', 'true');
    const veil = document.createElement('div'); veil.className = 'ts-veil';
    const first = scr.firstChild;
    [bg, rays, shade, stage, veil].forEach(el => scr.insertBefore(el, first));
    const oldRow = scr.querySelector('.title-pokemon-row'); if (oldRow) oldRow.style.display = 'none';
    buildLogo();

    // 포켓몬: 게임에 이미 있는 그림만 사용, 풍경 좌표(0~1)에 발을 붙임
    let cur = null, pk = [];
    function layout() {
      const c = pickCfg();
      if (cur !== c) { cur = c; img.src = 'assets/title/' + c.img; makePk(c); }
      const W = scr.clientWidth, H = scr.clientHeight, ar = c.w / c.h;
      // cover + 살짝 크게(카메라가 흐를 여유)
      let dw = W * 1.06, dh = dw / ar; if (dh < H * 1.06) { dh = H * 1.06; dw = dh * ar; }
      const fx = c.focusX ?? 0.5, ox = Math.min(0, Math.max(W - dw, W * 0.5 - dw * fx)), oy = (H - dh) * (c.focusY ?? 0.5);
      Object.assign(img.style, { width: dw + 'px', height: dh + 'px', left: ox + 'px', top: oy + 'px' });
      const unit = Math.min(W, H);
      // v8: 화면이 4:3처럼 좁으면 풍경 양 끝이 잘려 끝의 포켓몬이 화면 밖으로 나가던 것 → 가운데 기준으로 간격을 같은 비율로 좁혀 모두 화면 안에
      let k = 1; pk.forEach(p => { const xs = ox + p.d.x * dw, s = unit * p.d.s, off = Math.abs(xs - W / 2); if (off > 1) k = Math.min(k, Math.max(0.3, (W * 0.47 - s * 0.45) / off)); });
      pk.forEach(p => {
        const x = W / 2 + (ox + p.d.x * dw - W / 2) * k, y = oy + p.d.y * dh, s = unit * p.d.s;
        Object.assign(p.el.style, { left: (x - s / 2) + 'px', top: (y - s) + 'px', width: s + 'px', height: s + 'px' });
        p.base = { x, y, s };
      });
      walker.zy = c.walkY ?? 0.86; walker.hz = (oy + (c.horizonY ?? 0.64) * dh) / H; walker.y = oy + (c.walkY ?? 0.86) * dh; walker.s = unit * (c.walkS ?? 0.13); walker.W = W;
      shade.width = Math.round(W / 2); shade.height = Math.round(H / 2);
    }
    function makePk(c) {
      stage.innerHTML = ''; pk = [];
      (c.pokemon || []).forEach((d, i) => {
        // 풍경에 붙게: 발밑 그림자(빛이 왼쪽 위라 오른쪽 아래로), 발끝은 풀에 살짝 묻힘, 색감은 풍경 쪽으로, 멀수록 흐리게
        const el = document.createElement('div'); el.className = 'ts-pk idle-' + (d.idle || IDLES[i % IDLES.length]);
        const far = Math.max(0, Math.min(1, (0.88 - d.y) / 0.18)); el.style.setProperty('--far', far.toFixed(2));
        el.innerHTML = '<i class="ts-shadow"></i><img alt="" onerror="this.parentNode.style.display=\'none\'" src="assets/towers/' + d.id + '.png"' + (d.flip ? ' class="flip"' : '') + '>';
        el.style.zIndex = Math.round(d.y * 100); if (d.shade) { el.classList.add('shaded'); el.style.setProperty('--shade', d.shade); } el.style.animationDelay = (-i * 0.53).toFixed(2) + 's'; el.querySelector('img').style.animationDelay = (-i * 0.71).toFixed(2) + 's';
        stage.appendChild(el); pk.push({ el, d });
      });
      // 지나가는 포켓몬: 그림을 먼저 다 받아 확인한 뒤에만 붙임 (못 받으면 아이폰이 '?' 깨진 그림 표시를 띄우므로 아예 안 붙임)
      walker.el = null; const src = 'assets/towers/' + (c.walker || 'pikachu') + '.png', pre = new Image(), tag = ++walker.gen;
      const ok = () => { if (tag !== walker.gen || !pre.naturalWidth) return; const im = document.createElement('img'); im.className = 'ts-walk'; im.alt = ''; im.width = im.height = 64; im.src = pre.src; stage.appendChild(im); walker.el = im; };
      pre.onload = () => (pre.decode ? pre.decode().catch(() => {}) : Promise.resolve()).then(ok);
      pre.onerror = () => { if (!pre.dataset.retry) { pre.dataset.retry = 1; pre.src = src + '?r=' + Date.now(); } };
      pre.src = src;
    }
    const IDLES = ['breathe', 'sway', 'hop', 'look', 'breathe2'];
    const walker = { el: null, gen: 0, t: -1, next: 2.2, y: 0, s: 40, W: 800 };

    // 꽃잎·반딧불·구름 그림자 (작은 점과 흐린 얼룩만, 그림은 그리지 않음)
    const ctx = shade.getContext('2d');
    const motes = Array.from({ length: 26 }, () => ({ x: Math.random(), y: 0.45 + Math.random() * 0.55, r: 0.6 + Math.random() * 1.4, ph: Math.random() * 6.28, sp: 0.15 + Math.random() * 0.25 }));
    const petals = Array.from({ length: 14 }, () => ({ x: Math.random(), y: Math.random(), r: 1.6 + Math.random() * 1.8, ph: Math.random() * 6.28, rot: Math.random() * 6.28, c: Math.random() < 0.6 ? '255,214,232' : '255,250,235' }));
    const clouds = Array.from({ length: 3 }, (_, i) => ({ x: Math.random() * 1.2 - 0.1, y: 0.25 + i * 0.3, r: 0.3 + Math.random() * 0.15 }));
    let tx = 0, ty = 0, px = 0, py = 0;
    addEventListener('pointermove', e => { tx = (e.clientX / innerWidth - 0.5); ty = (e.clientY / innerHeight - 0.5); }, { passive: true });
    addEventListener('deviceorientation', e => { if (e.gamma != null) { tx = Math.max(-0.5, Math.min(0.5, e.gamma / 60)); ty = Math.max(-0.5, Math.min(0.5, (e.beta - 40) / 80)); } }, { passive: true });

    let last = performance.now(), T = 0, frame = 0;
    function loop(now) {
      if (!scr.classList.contains('active')) { req = 0; return; }
      req = requestAnimationFrame(loop);
      if (window.__tsPause) { last = now; return; } // 화면 기록용: 바깥에서 __titleScene.step(dt)로 한 칸씩
      if ((frame++ & 1) && !window.__tsFull) return; // 30fps
      step(Math.min(0.1, (now - last) / 1000)); last = now;
    }
    function step(dt) {
      T += dt;
      px += (tx - px) * 0.04; py += (ty - py) * 0.04;
      // 카메라: 아주 느린 좌우 흐름 + 손가락·기울기 시차
      const cam = RM ? 0 : Math.sin(T * 0.07) * 0.012;
      bg.style.transform = `translate3d(${(cam - px * 0.012) * 100}%,${-py * 0.8}%,0) scale(${1 + Math.sin(T * 0.05) * 0.008})`;
      stage.style.transform = `translate3d(${(cam - px * 0.02) * 100}%,${-py * 1.4}%,0)`;
      const W = shade.width, H = shade.height;
      ctx.clearRect(0, 0, W, H);
      // 구름 그림자: 풀밭 위로 크고 흐린 어둠이 천천히 지나감
      ctx.globalCompositeOperation = 'source-over';
      // 풀밭(지평선 아래)에만, 원을 세로로 눌러 그려 가장자리까지 부드럽게 사라짐
      const hz = Math.max(0.3, Math.min(0.9, walker.hz || 0.62)) * H;
      ctx.save(); ctx.beginPath(); ctx.rect(0, hz, W, H - hz); ctx.clip();
      const fade = ctx.createLinearGradient(0, hz, 0, hz + H * 0.12);
      clouds.forEach(c => {
        c.x += dt * 0.006; if (c.x > 1.4) c.x = -0.4;
        const R = c.r * W, cy = hz + (H - hz) * c.y;
        ctx.save(); ctx.translate(c.x * W, cy); ctx.scale(1, 0.28);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
        g.addColorStop(0, 'rgba(10,40,30,0.15)'); g.addColorStop(0.6, 'rgba(10,40,30,0.07)'); g.addColorStop(1, 'rgba(10,40,30,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.fill(); ctx.restore();
      });
      // 지평선 바로 아래는 그림자를 옅게
      ctx.globalCompositeOperation = 'destination-out'; fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fade; ctx.fillRect(0, hz, W, H * 0.12); ctx.restore();
      // 반딧불 같은 따뜻한 빛 점
      ctx.globalCompositeOperation = 'lighter';
      motes.forEach(m => {
        m.ph += dt * m.sp * 3; m.y -= dt * 0.006 * m.sp; if (m.y < 0.4) { m.y = 1.02; m.x = Math.random(); }
        const a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(m.ph * 1.7)), x = (m.x + Math.sin(m.ph) * 0.01) * W, y = m.y * H;
        ctx.fillStyle = `rgba(255,236,160,${a * 0.35})`; ctx.beginPath(); ctx.arc(x, y, m.r * 3, 0, 6.283); ctx.fill();
        ctx.fillStyle = `rgba(255,248,210,${a})`; ctx.beginPath(); ctx.arc(x, y, m.r, 0, 6.283); ctx.fill();
      });
      // 꽃잎: 바람 따라 비스듬히
      ctx.globalCompositeOperation = 'source-over';
      petals.forEach(p => {
        p.ph += dt; p.x += dt * (0.025 + 0.01 * Math.sin(p.ph)); p.y += dt * 0.018; p.rot += dt * 1.4;
        if (p.x > 1.05 || p.y > 1.05) { p.x = -0.05; p.y = Math.random() * 0.7; }
        ctx.save(); ctx.translate(p.x * W, p.y * H); ctx.rotate(p.rot); ctx.scale(1, 0.45 + 0.4 * Math.abs(Math.sin(p.ph * 2)));
        ctx.fillStyle = `rgba(${p.c},0.85)`; ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.6, 0, 0, 6.283); ctx.fill(); ctx.restore();
      });
      // 가끔 한 마리가 풀밭을 가로질러 달려감
      if (walker.el && !RM) {
        if (walker.t < 0) { walker.next -= dt; if (walker.next <= 0) { walker.t = 0; walker.dir = Math.random() < 0.5 ? 1 : -1; } walker.el.style.opacity = 0; }
        else {
          walker.t += dt / 5.5; const u = walker.t, s = walker.s;
          const x = walker.dir > 0 ? -s + u * (walker.W + 2 * s) : walker.W + s - u * (walker.W + 2 * s);
          const hop = Math.abs(Math.sin(u * 44)) * s * 0.12;
          walker.el.style.cssText = `z-index:${Math.round((walker.zy || 0.88) * 100)};opacity:1;width:${s}px;height:${s}px;transform:translate3d(${x - s / 2}px,${walker.y - s - hop}px,0) scaleX(${walker.dir > 0 ? 1 : -1})`;
          if (u >= 1) { walker.t = -1; walker.next = 7 + Math.random() * 6; }
        }
      }
    }
    let req = 0;
    // 첫 화면 음악: 소리는 첫 터치 뒤에만 나옴(브라우저 규칙). 여기선 '틀고 싶다'만 걸어 두면 audio.js가 첫 터치 때 재생
    const music = () => { const B = window.GameAudio && GameAudio.bgm; if (B && scr.classList.contains('active') && !B._want) B.start('title'); };
    const kick = () => { music(); if (!req && scr.classList.contains('active')) { last = performance.now(); req = requestAnimationFrame(loop); } };
    layout(); kick();
    addEventListener('resize', () => { layout(); });
    new MutationObserver(kick).observe(scr, { attributes: true, attributeFilter: ['class'] });
    window.__titleScene = { layout, cfg, step };
  }
})();
