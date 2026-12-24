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
    slices: 8,         // 몸을 나눌 가로 띠 수 (작게 보이면 자동으로 줄임)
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
    fxBudget: 10,      // 한 프레임에 맞는 효과(불꽃·물방울·잎 등)를 자세히 그리는 적 수 — 넘으면 색만 (적이 많을 때 가볍게)
  });
  // v7 1안이 기본: 화면 재질(놋쇠·법랑) + 포켓몬 크게. 주소에 ?ui=0 / ?big=0 이면 예전 모습(전후 비교용). 바닥 그림은 ?look=2(2b) 스위치
  if (!/[?&]ui=0/.test(location.search)) document.documentElement.classList.add('ui7');
  if (!/[?&]big=0/.test(location.search)) { const old = /[?&]bodyfit=0/.test(location.search); J.unitMinPx = old ? 44 : 30; J.unitMaxScale = old ? 2.6 : 2.2; } // v8: 44→30 (길 폭 18px에 비해 2.4배라 커 보였음, ?bodyfit=0 예전)

  // ---------- 0) 새 그림이 오면 자동으로 쓰기 (파일 이름은 docs/overhaul/ART_BRIEF.md) ----------
  // assets/towers/attack/manifest.json = 공격 자세 그림이 있는 포켓몬 id 목록, assets/ui/manifest.json = 들어온 화면 재질 이름 목록
  J._atk = new Set(); J._atkImg = {};
  if (typeof fetch !== 'undefined') {
    fetch('assets/towers/attack/manifest.json').then(r => r.ok ? r.json() : []).then(a => { (a || []).forEach(id => J._atk.add(id)); }).catch(() => {});
    fetch('assets/ui/manifest.json').then(r => r.ok ? r.json() : []).then(a => { const q = (location.search.match(/[?&]uiimg=([^&]*)/) || [])[1]; if (q === '0') return; (q ? q.split(',') : (a || [])).forEach(n => document.documentElement.classList.add('ui7-' + n)); }).catch(() => {}); // ?uiimg=이름,이름 → 목록과 상관없이 그것만 켜서 비교, ?uiimg=0 전부 끔
  }
  const atkImg = id => { if (!J._atk.has(id)) return null; const im = J._atkImg[id] || (J._atkImg[id] = (window.loadSpriteImage ? loadSpriteImage('assets/towers/attack/' + id + '.png') : null)); return im && im.complete && im.naturalWidth ? im : null; };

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
    const w0 = b ? b.w : (img.naturalWidth || img.width), h0 = b ? b.h : (img.naturalHeight || img.height);
    const s = Math.min(1, J.lodPx / Math.max(w0, h0)), tw = Math.max(4, Math.round(w0 * s)), th = Math.max(4, Math.round(h0 * s));
    let c;
    if (tint) {
      const base = lod(img, b, null); c = document.createElement('canvas'); c.width = base.width; c.height = base.height;
      const g = c.getContext('2d'); g.drawImage(base, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = tint; g.fillRect(0, 0, c.width, c.height);
    } else {
      const src = window.litSprite && img.naturalWidth ? litSprite(img) : img;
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
    const pass = [[3.2, 0.28, '#ffd23a'], [1.4, 0.85, '#ffe96a'], [0.5, 1, '#fffbe6']]; // 굵은 빛 → 가는 심 (배열 새로 안 만듦)
    for (const [k, al, col] of pass) { ctx.beginPath(); for (const p of m._sp) { ctx.moveTo(cx + p[0][0] * rx, cy + p[0][1] * ry); for (let i = 1; i < p.length; i++) ctx.lineTo(cx + p[i][0] * rx, cy + p[i][1] * ry); }
      ctx.globalAlpha = a * al; ctx.strokeStyle = col; ctx.lineWidth = Math.max(0.6, w * k); ctx.stroke(); }
    ctx.restore();
  }

  // ---------- 2) 포켓몬 움직임 (타워·영웅 공통) ----------
  const now = () => (window.app && app.engine && app.engine.gameTime) || performance.now() / 1000;
  // 타입마다 색: 기운(glow)·번쩍(flash)·불꽃(spark)
  const TY = {
    electric: { g: 'rgba(255,236,110,A)', f: '#fff4a0', c: '#ffe96a' },
    fire:     { g: 'rgba(255,150,60,A)',  f: '#ffd2a0', c: '#ff8a3a' },
    water:    { g: 'rgba(110,190,255,A)', f: '#d6efff', c: '#6cc4ff' },
    grass:    { g: 'rgba(140,230,110,A)', f: '#e2ffd0', c: '#7be06a' },
    psychic:  { g: 'rgba(205,140,255,A)', f: '#f3dcff', c: '#c77dff' },
    normal:   { g: 'rgba(255,255,240,A)', f: '#ffffff', c: '#ffffff' },
  };
  const tyOf = t => TY[t] ? t : 'normal';
  const tGlow = ty => glow(TY[ty].g, 'g_' + ty);
  const mo = u => u._mo || (u._mo = { s: 0, v: 0, chg: 0, fire: 0, dir: 1, ph: Math.random() * 6.28 });
  // u: 타워나 영웅, tgt: 지금 노리는 적, cd: 남은 쿨타임, fr: 초당 공격
  function unitUpdate(u, dt, tgt, cd, fr) {
    if (!J.motion) return;
    const m = mo(u);
    if (tgt) m.dir = tgt.x >= u.x ? 1 : -1;
    const cT = Math.min(J.chargeT, 0.45 / (fr || 1));
    if (tgt && cd > 0 && cd < cT) m.chg = Math.max(m.chg, 1 - cd / cT);
    else m.chg = Math.max(0, m.chg - dt * 7);
    if (m.fire > 0) m.fire = Math.max(0, m.fire - dt);
    const goal = -m.dir * J.anticip * m.chg;
    m.v += (J.springK * (goal - m.s) - J.springD * m.v) * dt; m.s += m.v * dt;
    if (m.s > 14) m.s = 14; else if (m.s < -14) m.s = -14;
  }
  const towerUpdate = (t, dt) => unitUpdate(t, dt, t.target, t.cooldown, t.fireRate);
  function onFire(u, ty) {
    if (!J.motion) return;
    const m = mo(u); m.fire = J.fireT; m.v += m.dir * J.kick; m.chg = 0;
    ty = ty || u._moType || (u.def && u.def.type);
    const E = u.engine || (window.app && app.engine);
    if (ty === 'electric' && E && E.w3) m._boltNext = true; // 투사체가 생기면 번개 줄기를 붙임
  }
  // 몸을 띠로 나눠 그림 (src = 미리 줄인 그림, x = 가운데, feet = 발끝 y)
  function drawSlices(ctx, src, m, x, feet, W, H, N, lean, alpha) {
    const sw = src.width, sh = src.height, tm = now();
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    for (let i = 0; i < N; i++) {
      const hTop = 1 - i / N, hBot = 1 - (i + 1) / N, h = (hTop + hBot) / 2;          // 발끝 0 ~ 머리 1
      const off = m.s * Math.pow(h, 1.6) + lean * h + Math.sin(tm * 1.9 + m.ph + h * 2.2) * 0.5 * h;
      const sy0 = Math.floor(sh * i / N), sy1 = Math.floor(sh * (i + 1) / N);
      ctx.drawImage(src, 0, sy0, sw, Math.max(1, sy1 - sy0), x - W / 2 + off, feet - H + H * i / N, W, H / N + 0.7); // 0.7 겹쳐 틈 방지
    }
  }
  // 힘 모을 때 타입별 작은 움직임 (몸 주위)
  function chargeFx(ctx, m, ty, cx, cy, W, H, a, tm) {
    const C = TY[ty].c;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    if (ty === 'electric') { ctx.restore(); sparks(ctx, m, cx + m.s * 0.6, cy, W * 0.6, H * 0.55, 3, Math.max(1.1, W * 0.05), a, tm); return; }
    ctx.fillStyle = C; ctx.strokeStyle = C;
    if (ty === 'fire') { for (let k = 0; k < 5; k++) { const p = (tm * 1.6 + k / 5 + m.ph) % 1, x = cx + Math.sin(k * 2.3 + m.ph) * W * 0.35, y = cy + H * 0.35 - p * H * 0.9, r = Math.max(1, W * 0.045 * (1 - p)); ctx.globalAlpha = a * (1 - p); ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill(); } }
    else if (ty === 'water') { for (let k = 0; k < 6; k++) { const an = tm * 4 + k * 1.047, x = cx + Math.cos(an) * W * 0.5, y = cy + Math.sin(an) * H * 0.18 + H * 0.15; ctx.globalAlpha = a * 0.9; ctx.beginPath(); ctx.arc(x, y, Math.max(1, W * 0.04), 0, 6.283); ctx.fill(); } }
    else if (ty === 'grass') { for (let k = 0; k < 4; k++) { const an = tm * 2.4 + k * 1.571, x = cx + Math.cos(an) * W * 0.45, y = cy + Math.sin(an) * H * 0.3; ctx.globalAlpha = a; ctx.beginPath(); ctx.ellipse(x, y, Math.max(1.2, W * 0.07), Math.max(0.6, W * 0.03), an, 0, 6.283); ctx.fill(); } }
    else if (ty === 'psychic') { ctx.lineWidth = Math.max(1, W * 0.035); for (let k = 0; k < 2; k++) { const p = (tm * 1.8 + k * 0.5) % 1; ctx.globalAlpha = a * (1 - p); ctx.beginPath(); ctx.ellipse(cx, cy, W * (0.3 + p * 0.5), H * (0.12 + p * 0.2), 0, 0, 6.283); ctx.stroke(); } }
    else { ctx.globalAlpha = a * 0.6; const gs = W * (0.9 + a * 0.4); ctx.drawImage(tGlow(ty), cx - gs / 2, cy - gs / 2, gs, gs); }
    ctx.restore();
  }
  // 그림 한 장을 움직임 붙여 그림. dw·sh = 원래 폭·높이, feet = 발끝
  function drawUnit(ctx, u, img, b, dw, sh, feet, bobY, ty) {
    if (!J.motion) return false;
    const m = mo(u), tm = now(); ty = tyOf(ty);
    const ai = m.fire > 0 && u.def ? atkImg(u.def.id) : null; // 쏘는 동안 공격 자세 그림(있으면)
    if (ai) { img = ai; b = window.SpriteBoundsCache && SpriteBoundsCache['assets/towers/attack/' + u.def.id + '.png'] || null; }
    const src = lod(img, b);
    const fp = m.fire > 0 ? m.fire / J.fireT : 0, st = fp > 0 ? Math.sin(Math.PI * Math.min(1, (1 - fp) * 1.6 + 0.35)) * fp : 0; // 쏘는 순간 늘어났다 빠르게 복귀
    const br = Math.sin(tm * 2.6 + m.ph);
    const sy = 1 - J.squashC * m.chg + J.stretchF * st + J.breathe * br, sx = 1 + J.squashC * 0.7 * m.chg - J.stretchF * 0.55 * st - J.breathe * 0.5 * br;
    const W = dw * sx, H = sh * sy, f = feet + bobY * 0.4, lean = m.dir * J.lunge * st;
    const px = (window.app && app.engine && app.engine.camera ? app.engine.camera.zoom : 1) * H;
    const N = px < 30 ? 3 : px < 56 ? 5 : J.slices; // 작게 보일수록 띠 수를 줄여 가볍게
    const a = Math.max(m.chg, fp);
    if (a > 0.05) { const gs = W * (1.1 + 0.5 * a); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 * a; ctx.drawImage(tGlow(ty), u.x - gs / 2 + m.s * 0.5, f - H * 0.55 - gs / 2, gs, gs); ctx.restore(); }
    // 쉬는 중(힘 모으기·쏘기·출렁임 없음)엔 띠로 나누지 않고 한 장으로 → 대부분의 프레임이 가벼움
    if (a < 0.02 && Math.abs(m.s) < 0.25 && Math.abs(m.v) < 3) ctx.drawImage(src, u.x - W / 2, f - H, W, H);
    else drawSlices(ctx, src, m, u.x, f, W, H, N, lean);
    if (fp > 0.55) { ctx.save(); drawSlices(ctx, lod(img, b, TY[ty].f), m, u.x, f, W, H, N, lean, (fp - 0.55) * 0.5); ctx.restore(); } // 번쩍은 쏘는 첫 순간 잠깐·옅게(최대 0.22) → 어떤 포켓몬인지 계속 보임
    if (m.chg > 0.25 || fp > 0) chargeFx(ctx, m, ty, u.x, f - H * 0.5, W, H, Math.min(1, Math.max(m.chg, fp * 1.2)), tm);
    if (fp > 0) { const gs = W * 1.05 * fp; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.55 * fp; ctx.drawImage(tGlow(ty), u.x + m.dir * W * 0.58 - gs / 2, f - H * 0.6 - gs / 2, gs, gs); ctx.restore(); } // 입·손 앞쪽에서만 번쩍
    return true;
  }
  function drawTower(ctx, t, img, b, imgPath, dw, sh, feet, bobY) { return drawUnit(ctx, t, img, b, dw, sh, feet, bobY, t.def && t.def.type); }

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

  // ---------- 3) 맞는 쪽: 타입마다 한눈에 다르게 ----------
  // 전기: 찌릿 떨림·노랑/하양 번갈아·몸 위 전기  /  불: 뒤로 움찔·주황 그을림·불티와 연기
  // 물: 맞은 방향으로 밀림·파란 물기·물방울 튐  /  풀: 납작 눌림·초록 물듦·잎사귀 흩날림
  // 에스퍼: 좌우로 일렁임·보라 물듦·파동 고리  /  노말: 크게 눌림·하얀 번쩍·별 모양 충격선
  const HIT = { electric: 0.36, fire: 0.42, water: 0.36, grass: 0.4, psychic: 0.45, normal: 0.24 };
  function onEnemyHit(en, ty, src) {
    if (!J.motion || !HIT[ty]) return;
    en._hitFx = ty; en._hitFxT = en._hitFxT0 = ty === 'electric' ? J.shockT : HIT[ty];
    if (src) { const dx = en.x - src.x, dy = en.y - src.y, L = Math.hypot(dx, dy) || 1; en._hitDx = dx / L; en._hitDy = dy / L; } else { en._hitDx = 1; en._hitDy = 0; }
  }
  function enemyUpdate(en, dt) { if (en._hitFxT > 0) en._hitFxT -= dt; }
  // 그리기 전 모양 바꾸기: {ox, oy, sx, sy}
  const XF = { ox: 0, oy: 0, sx: 1, sy: 1 };
  function enemyXform(en) {
    XF.ox = 0; XF.oy = 0; XF.sx = 1; XF.sy = 1;
    if (!(en._hitFxT > 0)) return XF;
    const p = en._hitFxT / en._hitFxT0, e = p * p, tm = now(), dx = en._hitDx || 0;
    switch (en._hitFx) {
      case 'electric': XF.ox = (Math.random() - 0.5) * 2 * J.shockJit; XF.oy = (Math.random() - 0.5) * J.shockJit; break;
      case 'fire': XF.ox = dx * 3 * e; XF.sy = 1 - 0.08 * e; XF.sx = 1 + 0.05 * e; break;
      case 'water': XF.ox = dx * 7 * Math.sin(Math.PI * Math.min(1, (1 - p) * 1.3)) * p + dx * 2 * e; XF.sx = 1 + 0.06 * e; break;
      case 'grass': XF.sy = 1 - 0.18 * e; XF.sx = 1 + 0.12 * e; break;
      case 'psychic': XF.ox = Math.sin(tm * 38) * 3 * p; XF.sx = 1 + Math.sin(tm * 38 + 1.5) * 0.08 * p; XF.oy = -3 * Math.sin(Math.PI * (1 - p)); break;
      case 'normal': XF.sy = 1 - 0.22 * e; XF.sx = 1 + 0.18 * e; break;
    }
    return XF;
  }
  const enemyJitter = en => enemyXform(en).ox; // 예전 호출부 호환
  // 덧그림: 물들임 + 타입별 작은 효과
  function enemyOver(ctx, en, img, b, dx, dy, w, h) {
    if (!(en._hitFxT > 0)) return;
    const ty = en._hitFx, p = Math.max(0, en._hitFxT / en._hitFxT0), tm = now(), cx = dx + w / 2, cy = dy + h * 0.55, age = 1 - p;
    const E = window.app && app.engine; let rich = true; if (E) { if (E._moFrame !== E._frameSkip) { E._moFrame = E._frameSkip; E._moFx = 0; } rich = E._moFx++ < J.fxBudget; }
    const m = en._mo || (en._mo = {}), lw = Math.max(1, w * 0.035);
    ctx.save();
    if (ty === 'electric') {
      const fl = Math.floor(tm * 30) % 2;
      ctx.globalAlpha = (0.45 + 0.45 * p) * (fl ? 1 : 0.5); ctx.drawImage(lod(img, b, fl ? '#fff36a' : '#ffffff'), dx, dy, w, h); ctx.restore();
      if (!rich) return;
      sparks(ctx, m, cx, cy, w * 0.55, h * 0.5, 3, Math.max(1, w * 0.045), 0.6 + 0.4 * p, tm);
      if (p > 0.7) { const gs = w * 1.8 * (p - 0.7) / 0.3; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9; ctx.drawImage(tGlow('electric'), cx - gs / 2, cy - gs / 2, gs, gs); ctx.restore(); }
      return;
    }
    const sheet = window.FXSheets && FXSheets.get(ty, 'hit'); // 효과 그림이 들어오면 그것으로 (assets/v6/fx)
    if (sheet) { FXSheets.draw(ctx, sheet, en._hitFxT0 - en._hitFxT, cx, cy, w * 1.8, 0, false); }
    const T = TY[ty];
    if (ty === 'fire') { ctx.globalAlpha = 0.5 * p; ctx.drawImage(lod(img, b, '#ff6a1a'), dx, dy, w, h); ctx.globalAlpha = 0.3 * p; ctx.drawImage(lod(img, b, '#3a1606'), dx, dy, w, h); }
    else { ctx.globalAlpha = (ty === 'normal' ? 0.4 : ty === 'psychic' ? 0.35 : 0.45) * p; ctx.drawImage(lod(img, b, ty === 'normal' ? '#ffffff' : T.c), dx, dy, w, h); }
    if (!rich) { ctx.restore(); return; }
    // 맞는 순간 터짐
    if (p > 0.6) { const gs = w * 1.6 * (p - 0.6) / 0.4; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; ctx.drawImage(tGlow(ty), cx - gs / 2, cy - gs / 2, gs, gs); ctx.globalCompositeOperation = 'source-over'; }
    const seed = (en._sd || (en._sd = Math.random() * 100));
    if (ty === 'fire') {        // 불티(위로) + 연기(회색, 천천히)
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = '#ffb347';
      for (let k = 0; k < 5; k++) { const x = cx + Math.sin(seed + k * 1.9) * w * 0.35, y = cy - age * h * (0.5 + 0.12 * k); ctx.globalAlpha = p; ctx.beginPath(); ctx.arc(x, y, Math.max(0.9, w * 0.04 * p), 0, 6.283); ctx.fill(); }
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#5a5050';
      for (let k = 0; k < 2; k++) { const x = cx + (k ? 1 : -1) * w * 0.15, y = dy + h * 0.25 - age * h * 0.5, r = w * (0.12 + age * 0.18); ctx.globalAlpha = 0.35 * p; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill(); }
    } else if (ty === 'water') { // 물방울이 바깥으로 튀며 떨어짐
      ctx.fillStyle = '#bfe6ff';
      for (let k = 0; k < 7; k++) { const an = -Math.PI * (0.15 + 0.7 * k / 6) + (en._hitDx || 0) * 0.4, v = w * (0.6 + 0.25 * Math.sin(seed + k)); const x = cx + Math.cos(an) * v * age, y = cy + Math.sin(an) * v * age + age * age * h * 0.9; ctx.globalAlpha = p; ctx.beginPath(); ctx.arc(x, y, Math.max(0.9, w * 0.045), 0, 6.283); ctx.fill(); }
    } else if (ty === 'grass') { // 잎사귀가 돌며 흩날림
      ctx.fillStyle = '#5fcf63';
      for (let k = 0; k < 7; k++) { const an = seed + k * 0.898, x = cx + Math.cos(an) * w * (0.2 + age * 0.75), y = cy + Math.sin(an) * h * 0.35 - age * h * 0.35; ctx.globalAlpha = Math.min(1, p * 1.3); ctx.fillStyle = k % 2 ? '#5fcf63' : '#9be36a'; ctx.beginPath(); ctx.ellipse(x, y, Math.max(1.6, w * 0.12), Math.max(0.8, w * 0.05), an + tm * 8, 0, 6.283); ctx.fill(); }
    } else if (ty === 'psychic') { // 보라 파동 고리
      ctx.strokeStyle = '#d6a6ff'; ctx.lineWidth = lw * 1.4;
      for (let k = 0; k < 2; k++) { const q = Math.min(1, age * 1.4 + k * 0.25); ctx.globalAlpha = (1 - q) * 0.9; ctx.beginPath(); ctx.ellipse(cx, cy, w * (0.3 + q * 0.6), h * (0.12 + q * 0.25), 0, 0, 6.283); ctx.stroke(); }
    } else {                     // 노말: 별 모양 충격선
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = lw * 1.3; ctx.lineCap = 'round'; ctx.globalAlpha = p;
      for (let k = 0; k < 6; k++) { const an = k * 1.047 + seed, r0 = w * (0.25 + age * 0.3), r1 = r0 + w * 0.2 * p; ctx.beginPath(); ctx.moveTo(cx + Math.cos(an) * r0, cy + Math.sin(an) * r0 * 0.7); ctx.lineTo(cx + Math.cos(an) * r1, cy + Math.sin(an) * r1 * 0.7); ctx.stroke(); }
    }
    ctx.restore();
  }

  window.MOTION = { lod, towerUpdate, unitUpdate, onFire, drawTower, drawUnit, onProjectile, onEnemyHit, enemyUpdate, enemyXform, enemyJitter, enemyOver, BoltFX };
})();
