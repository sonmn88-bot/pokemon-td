// ===== MOTION.JS — v7 움직임 시안 (작업 브랜치 시험용) =====
// 1) 그림 미리 줄여 두기: 512px 그림을 매 프레임 줄여 그리면 느리고 자글거림 → 잘라서 160px로 한 번 줄여 재사용
// 2) 포켓몬 움직임: 숨쉬기 → 힘 모으기(움츠림) → 쏘기(앞으로 튀며 늘어남) → 되돌아오기
//    그림을 가로 띠로 나눠 위쪽(귀·머리)이 몸보다 늦게 따라오게 휘어서 통짜로 흔들리는 느낌을 없앰
// 3) 전기: 힘 모을 때 몸에 불꽃, 쏠 때 번쩍 + 번개 줄기, 맞은 적은 찌릿찌릿 떨림·노란 번쩍·몸 위 전기
// 4) 부하: 화면 밖은 쉼, 띠 수는 크기 따라 줄임, 번개 모양은 2프레임마다만 다시 만듦
// 값은 juice.config.js의 JUICE에 모음. 주소에 ?motion=0 이면 끔(전후 비교용). 공격 속도·피해 계산은 건드리지 않음.
(function () {
  const J = window.JUICE || (window.JUICE = {});
  Object.assign(J, {
    motion: !/[?&]motion=0/.test(location.search),
    lodPx: 160,        // 미리 줄여 둘 그림 크기(긴 쪽 px)
    slices: 10,        // 몸을 나눌 가로 띠 수 (작게 보이면 자동으로 줄임)
    chargeT: 0.22,     // 쏘기 전 힘 모으는 시간(초) — 공격 간격보다 길면 간격의 45%로 줄임
    fireT: 0.18,       // 쏘고 늘어났다 돌아오는 시간(초)
    squashC: 0.16,     // 힘 모을 때 눌림
    stretchF: 0.2,    // 쏠 때 늘어남
    anticip: 5,        // 힘 모을 때 뒤로 젖히는 거리(머리 끝 기준, 월드 px)
    lunge: 5,          // 쏠 때 앞으로 튀는 거리
    kick: 120,         // 쏠 때 머리가 앞으로 튕기는 세기 (귀·머리가 늦게 따라옴)
    springK: 220, springD: 13,
    breathe: 0.03,     // 숨쉬기 크기
    shockT: 0.36,      // 전기 맞은 적이 찌릿거리는 시간(초)
    shockJit: 2.6,     // 떨림 폭(월드 px)
    sparkPerSec: 26,   // 전기 불꽃 다시 만드는 횟수
  });
  // v7 1안이 기본: 화면 재질(놋쇠·법랑) + 포켓몬 크게. 주소에 ?ui=0 / ?big=0 이면 예전 모습(전후 비교용). 바닥 그림은 ?look=2(2b) 스위치
  if (!/[?&]ui=0/.test(location.search)) document.documentElement.classList.add('ui7');
  if (!/[?&]big=0/.test(location.search)) { J.unitMinPx = 44; J.unitMaxScale = 2.6; }

  // ---------- 1) 미리 줄인 그림 ----------
  const LOD = new Map();
  function stepDown(src, sx, sy, sw, sh, tw, th) {
    let cur = src, cx = sx, cy = sy, cw = sw, ch = sh;
    while (cw / 2 >= tw * 1.05 || ch / 2 >= th * 1.05) {
      const nw = Math.max(tw, Math.round(cw / 2)), nh = Math.max(th, Math.round(ch / 2));
      const c = document.createElement('canvas'); c.width = nw; c.height = nh; const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high'; g.drawImage(cur, cx, cy, cw, ch, 0, 0, nw, nh);
      cur = c; cx = 0; cy = 0; cw = nw; ch = nh;
    }
    const c = document.createElement('canvas'); c.width = tw; c.height = th; const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(cur, cx, cy, cw, ch, 0, 0, tw, th);
    return c;
  }
  function lod(img, b, tint) {
    let m = LOD.get(img); if (!m) LOD.set(img, m = {});
    const k = (b ? 'b' : 'n') + (tint || '');
    if (m[k]) return m[k];
    const w0 = b ? b.w : img.naturalWidth, h0 = b ? b.h : img.naturalHeight;
    const s = Math.min(1, J.lodPx / Math.max(w0, h0)), tw = Math.max(4, Math.round(w0 * s)), th = Math.max(4, Math.round(h0 * s));
    let c;
    if (tint) {
      const base = lod(img, b, null); c = document.createElement('canvas'); c.width = base.width; c.height = base.height;
      const g = c.getContext('2d'); g.drawImage(base, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = tint; g.fillRect(0, 0, c.width, c.height);
    } else {
      const src = window.litSprite ? litSprite(img) : img;
      c = stepDown(src, b ? b.x : 0, b ? b.y : 0, w0, h0, tw, th);
    }
    return (m[k] = c);
  }

  // ---------- 효과 그림 (한 번만 만들어 재사용) ----------
  const FX = {};
  function glow(color, key) {
    if (FX[key]) return FX[key];
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, color.replace('A', '0.95')); gr.addColorStop(0.35, color.replace('A', '0.45')); gr.addColorStop(1, color.replace('A', '0'));
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return (FX[key] = c);
  }
  const yGlow = () => glow('rgba(255,236,110,A)', 'yg'), wGlow = () => glow('rgba(255,255,235,A)', 'wg');

  // 번개 한 줄기: 두 점 사이를 지그재그로 (갈래 1개)
  function boltPts(x1, y1, x2, y2, seg, amp) {
    const pts = [[x1, y1]], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    for (let i = 1; i < seg; i++) { const t = i / seg, o = (Math.random() - 0.5) * 2 * amp * Math.sin(Math.PI * t); pts.push([x1 + dx * t + nx * o, y1 + dy * t + ny * o]); }
    pts.push([x2, y2]); return pts;
  }
  function strokeBolt(ctx, pts, w, a) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.globalAlpha = a * 0.28; ctx.strokeStyle = '#ffd23a'; ctx.lineWidth = w * 3.2; ctx.stroke();
    ctx.globalAlpha = a * 0.85; ctx.strokeStyle = '#ffe96a'; ctx.lineWidth = w * 1.4; ctx.stroke();
    ctx.globalAlpha = a; ctx.strokeStyle = '#fffbe6'; ctx.lineWidth = Math.max(0.6, w * 0.5); ctx.stroke();
  }
  function sparks(ctx, m, cx, cy, rx, ry, n, w, a, now) {
    if (!m._sp || now - m._spAt > 1 / J.sparkPerSec) { // 일정 간격으로만 모양을 새로 (매 프레임 X)
      m._spAt = now; m._sp = [];
      for (let i = 0; i < n; i++) {
        const a0 = Math.random() * Math.PI * 2, a1 = a0 + (0.6 + Math.random() * 0.9) * (Math.random() < 0.5 ? -1 : 1);
        const r0 = 0.55 + Math.random() * 0.5, r1 = 0.55 + Math.random() * 0.5;
        m._sp.push(boltPts(Math.cos(a0) * r0, Math.sin(a0) * r0, Math.cos(a1) * r1, Math.sin(a1) * r1, 4, 0.22));
      }
    }
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const p of m._sp) strokeBolt(ctx, p.map(q => [cx + q[0] * rx, cy + q[1] * ry]), w, a);
    ctx.restore();
  }

  // ---------- 2) 포켓몬 움직임 ----------
  const now = () => (window.app && app.engine && app.engine.gameTime) || performance.now() / 1000;
  function towerUpdate(t, dt) {
    if (!J.motion) return;
    const m = t._mo || (t._mo = { s: 0, v: 0, chg: 0, fire: 0, dir: 1, ph: Math.random() * 6.28 });
    if (t.target) m.dir = t.target.x >= t.x ? 1 : -1;
    const fr = t.fireRate || 1, cT = Math.min(J.chargeT, 0.45 / fr);
    if (t.target && t.cooldown > 0 && t.cooldown < cT) m.chg = Math.max(m.chg, 1 - t.cooldown / cT);
    else m.chg = Math.max(0, m.chg - dt * 7);
    if (m.fire > 0) m.fire = Math.max(0, m.fire - dt);
    const goal = -m.dir * J.anticip * m.chg;
    m.v += (J.springK * (goal - m.s) - J.springD * m.v) * dt; m.s += m.v * dt;
    if (m.s > 14) m.s = 14; else if (m.s < -14) m.s = -14;
  }
  function onFire(t) {
    if (!J.motion) return;
    const m = t._mo; if (!m) return;
    m.fire = J.fireT; m.v += m.dir * J.kick; m.chg = 0;
    const E = t.engine, ty = t.def && t.def.type;
    if (ty === 'electric' && E && E.w3) m._boltNext = true; // 투사체가 생기면 번개 줄기를 붙임
  }
  // 몸을 띠로 나눠 그림 (src = 미리 줄인 그림, x = 가운데, feet = 발끝 y)
  function drawSlices(ctx, src, t, m, x, feet, W, H, N, lean, alpha) {
    const sw = src.width, sh = src.height, tm = now();
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    for (let i = 0; i < N; i++) {
      const hTop = 1 - i / N, hBot = 1 - (i + 1) / N, h = (hTop + hBot) / 2;          // 발끝 0 ~ 머리 1
      const off = m.s * Math.pow(h, 1.6) + lean * h + Math.sin(tm * 1.9 + m.ph + h * 2.2) * 0.5 * h;
      const sy0 = Math.floor(sh * i / N), sy1 = Math.floor(sh * (i + 1) / N);
      const dy0 = feet - H + H * i / N;
      ctx.drawImage(src, 0, sy0, sw, Math.max(1, sy1 - sy0), x - W / 2 + off, dy0, W, H / N + 0.7); // 0.7 겹쳐 틈 방지
    }
  }
  // 반환 true면 그렸음. dw·sh = 원래 그리던 폭·높이, feet = 발끝, bobY = 숨쉬기 위아래
  function drawTower(ctx, t, img, b, imgPath, dw, sh, feet, bobY) {
    if (!J.motion) return false;
    const m = t._mo || (t._mo = { s: 0, v: 0, chg: 0, fire: 0, dir: 1, ph: Math.random() * 6.28 });
    const E = t.engine; if (E && E._moCull && !E._moCull(t)) return false;
    const src = lod(img, b), tm = now();
    const fp = m.fire > 0 ? m.fire / J.fireT : 0, st = fp > 0 ? Math.sin(Math.PI * Math.min(1, (1 - fp) * 1.6 + 0.35)) * fp : 0; // 쏘는 순간 늘어났다 빠르게 복귀
    const br = Math.sin(tm * 2.6 + m.ph);
    const sy = 1 - J.squashC * m.chg + J.stretchF * st + J.breathe * br, sx = 1 + J.squashC * 0.7 * m.chg - J.stretchF * 0.55 * st - J.breathe * 0.5 * br;
    const W = dw * sx, H = sh * sy, f = feet + bobY * 0.4, lean = m.dir * J.lunge * st;
    const px = (window.app && app.engine && app.engine.camera ? app.engine.camera.zoom : 1) * H;
    const N = px < 26 ? 4 : px < 44 ? 7 : J.slices;
    const ty = t.def && t.def.type, elec = ty === 'electric';
    // 힘 모으기: 몸 뒤 노란 기운
    if (elec && (m.chg > 0.05 || fp > 0)) {
      const a = Math.max(m.chg, fp), gs = W * (1.1 + 0.5 * a);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 * a;
      ctx.drawImage(yGlow(), t.x - gs / 2 + m.s * 0.5, f - H * 0.55 - gs / 2, gs, gs); ctx.restore();
    }
    drawSlices(ctx, src, t, m, t.x, f, W, H, N, lean);
    // 쏘는 순간 몸이 하얗게·노랗게 번쩍
    if (fp > 0.25) { ctx.save(); drawSlices(ctx, lod(img, b, elec ? '#fff4a0' : '#ffffff'), t, m, t.x, f, W, H, N, lean, (fp - 0.25) * 0.9); ctx.restore(); }
    if (elec && (m.chg > 0.25 || fp > 0)) {
      const a = Math.min(1, Math.max(m.chg, fp * 1.2));
      sparks(ctx, m, t.x + m.s * 0.6, f - H * 0.5, W * 0.6, H * 0.55, 3 + (fp > 0 ? 3 : 0), Math.max(1.1, W * 0.05), a, tm);
      if (fp > 0) { const gs = W * 1.6 * fp; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = fp; ctx.drawImage(wGlow(), t.x + m.dir * W * 0.38 - gs / 2, f - H * 0.62 - gs / 2, gs, gs); ctx.restore(); }
    }
    return true;
  }

  // ---------- 번개 줄기: 포켓몬 볼 → 적 몸 가운데, 투사체가 날아가는 만큼 뻗어 맞는 순간 닿음 ----------
  class BoltFX {
    constructor(src, proj, E) { this.src = src; this.p = proj; this.E = E; this.life = 0; this.dead = false; this.d0 = null; this.tail = 0; this._at = -1; }
    update(dt) {
      this.life += dt;
      if (this.p.done || !this.p.target) { this.tail += dt; if (this.tail > 0.1) this.dead = true; }
      else if (this.d0 === null) this.d0 = Math.hypot(this.p.target.x - this.p.x, this.p.target.y - this.p.y) || 1;
      if (this.life > 2) this.dead = true;
    }
    draw(ctx) { // 화면 좌표 (엔진이 dpr 변환만 걸어 줌)
      const E = this.E, W3 = E.w3, t = this.src, tg = this.p.target; if (!W3 || !tg) return;
      const A = W3.project(t.x, t.y), B = W3.project(tg.x, tg.y), k = W3.groundK;
      const hT = (t._moH || 40) * 0.6 * A.s * k, hE = (tg.size || 14) * 1.7 * 0.5 * B.s * k;
      const ax = A.x + (t._mo ? t._mo.dir : 1) * 6 * A.s, ay = A.y - hT, bx = B.x, by = B.y - hE;
      let prog = 1; if (!this.p.done && this.d0) prog = Math.max(0.15, Math.min(1, 1 - Math.hypot(tg.x - this.p.x, tg.y - this.p.y) / this.d0));
      const hx = ax + (bx - ax) * prog, hy = ay + (by - ay) * prog, L = Math.hypot(hx - ax, hy - ay);
      const fr = Math.floor(this.life * J.sparkPerSec); if (fr !== this._at) { this._at = fr; this._pts = boltPts(ax, ay, hx, hy, Math.max(4, Math.round(L / 9)), Math.min(10, L * 0.12)); this._br = L > 30 ? boltPts(this._pts[2][0], this._pts[2][1], hx + (Math.random() - 0.5) * 18, hy + (Math.random() - 0.5) * 14, 4, 5) : null; }
      const a = this.p.done ? Math.max(0, 1 - this.tail / 0.1) : 1, w = Math.max(1.4, 2.8 * A.s);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      strokeBolt(ctx, this._pts, w, a); if (this._br) strokeBolt(ctx, this._br, w * 0.6, a * 0.7);
      const gs = (this.p.done ? 60 : 30) * A.s; ctx.globalAlpha = 0.9 * a; ctx.drawImage(yGlow(), hx - gs / 2, hy - gs / 2, gs, gs);
      ctx.restore();
    }
  }
  function onProjectile(proj) { // 투사체가 만들어질 때 (towers.js)
    const t = proj.src; if (!J.motion || !t || !t._mo || !t._mo._boltNext) return false;
    t._mo._boltNext = false; const E = proj.engine; if (!E || !E.w3) return false;
    proj._bolt = true; E.particles.push(new BoltFX(t, proj, E)); return true;
  }

  // ---------- 3) 맞는 쪽: 타입별 반응 (시안은 전기만 완성, 나머지는 틀) ----------
  const HIT = {
    electric: { t: () => J.shockT },
    // fire:  { t: () => 0.3 },  // 그을림(어두운 주황 덧칠) + 움찔(뒤로 1px) — 다음 단계
    // water: { t: () => 0.25 }, // 맞은 방향으로 밀림 — 다음 단계
  };
  function onEnemyHit(en, ty) { if (!J.motion || !HIT[ty]) return; en._hitFx = ty; en._hitFxT = HIT[ty].t(); }
  function enemyUpdate(en, dt) { if (en._hitFxT > 0) en._hitFxT -= dt; }
  // 적 그리기 전에 떨림 오프셋, 그린 뒤 덧그림
  function enemyJitter(en) { if (!(en._hitFxT > 0) || en._hitFx !== 'electric') return 0; return (Math.random() - 0.5) * 2 * J.shockJit; }
  function enemyOver(ctx, en, img, b, dx, dy, w, h) {
    if (!(en._hitFxT > 0) || en._hitFx !== 'electric') return;
    const p = en._hitFxT / J.shockT, fl = Math.floor(now() * 30) % 2; // 1/30초마다 노랑·하양 번갈아
    ctx.save(); ctx.globalAlpha = (0.45 + 0.45 * p) * (fl ? 1 : 0.5);
    ctx.drawImage(lod(img, b, fl ? '#fff36a' : '#ffffff'), dx, dy, w, h); ctx.restore();
    const m = en._mo || (en._mo = {});
    sparks(ctx, m, dx + w / 2, dy + h * 0.55, w * 0.55, h * 0.5, 4, Math.max(1, w * 0.045), 0.6 + 0.4 * p, now());
    if (p > 0.7) { const gs = w * 1.8 * (p - 0.7) / 0.3; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9; ctx.drawImage(yGlow(), dx + w / 2 - gs / 2, dy + h * 0.5 - gs / 2, gs, gs); ctx.restore(); } // 맞는 순간 번쩍
  }

  window.MOTION = { lod, towerUpdate, onFire, drawTower, onProjectile, onEnemyHit, enemyUpdate, enemyJitter, enemyOver, BoltFX };
})();
