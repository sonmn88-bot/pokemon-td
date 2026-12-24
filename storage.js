// ===== STORAGE.JS - v28 세션 B: 보관함 + 랜덤 합성 + 레시피 + 합성 연출 =====
// (설계서 §3) 뽑기 결과는 보관함으로 → 보관함/필드에서 같은 등급 3개를 골라 랜덤 합성.
// App 프로토타입 확장 방식 (ui-builders.js와 동일). index.html에서 ui-builders.js 다음에 로드.

Object.assign(App.prototype, {
  // ---------- 상태 ----------
  _storageReset() {
    this._inventory = [];
    this._mergeState = { history: [] };
    this._placingId = null;
    this._uidSeq = 0;
  },

  _addToStorage(defs) {
    if (!this._inventory) this._storageReset();
    for (const d of defs) { d._uid = ++this._uidSeq; this._inventory.push(d); }
    this.renderStorageStrip();
    if (this._autoGrow && !this._autoGrowing) setTimeout(() => this._autoGrow(), 0); // 새로 얻은 먹이를 필드에 자동 반영
  },

  // key: 'id' (가장 낮은 ★부터 — 키워둔 애가 딸려 나가지 않게) 또는 'id@★' (그 ★ 그대로)
  _takeFromStorageById(key) {
    const [id, st] = String(key).split('@');
    let best = -1;
    this._inventory.forEach((d, i) => {
      if (d.id !== id) return;
      const k = d._stack || 1;
      if (st) { if (k === Number(st) && best < 0) best = i; }
      else if (best < 0 || k < (this._inventory[best]._stack || 1)) best = i;
    });
    return best >= 0 ? this._inventory.splice(best, 1)[0] : null;
  },


  _placeFromStorage(id, slotIdx) {
    const slot = this.engine?.towerSlots[slotIdx];
    if (!slot || slot.occupied) return false;
    const def = this._takeFromStorageById(id);
    if (!def) return false;
    this._placePulledTower(def, slotIdx);
    const g = window.GRADES[def.grade];
    this.showWaveAnnounce(`${def.name} 배치!`, g.color);
    this._placingId = null;
    this.renderStorageStrip();
    return true;
  },

  // ---------- 하단 보관함 바 ----------
  // 같은 종은 하나로 묶어 ×N 표시 (좁은 모바일 화면에서도 많이 보이게)
  _storageGroups() {
    const map = new Map();
    for (const d of this._inventory || []) {
      const key = d.id + '@' + (d._stack || 1); // ★이 다르면 따로 표시 (★5 만든 애가 ★1에 섞여 구분 안 되던 문제)
      if (!map.has(key)) map.set(key, { def: d, count: 0, key, stack: d._stack || 1 });
      map.get(key).count++;
    }
    const order = window.MERGE_ORDER;
    return [...map.values()].sort((a, b) =>
      order.indexOf(b.def.grade) - order.indexOf(a.def.grade) || b.stack - a.stack || a.def.name.localeCompare(b.def.name));
  },

  // 합성 가능한 게 있는지 (버튼에 빨간 점)
  _mergeAvailable() {
    const counts = {};
    for (const d of this._allMaterials().map(m => m.def)) counts[d.grade] = (counts[d.grade] || 0) + 1;
    if (['normal', 'rare', 'epic'].some(g => (counts[g] || 0) >= (this.engine?._mergeNeed || 3))) return true;
    const defs = this._allMaterials().map(m => m.def);
    return (window.RECIPES || []).some(r => r.pick(defs, { miracle: this.engine?._miracle }));
  },

  renderStorageStrip() {
    const strip = document.getElementById('storage-strip');
    if (!strip) return;
    strip.innerHTML = '';
    const groups = this._storageGroups();
    const MAX = 7;

    const mergeBtn = document.createElement('button');
    mergeBtn.className = 'tower-btn storage-merge-btn';
    mergeBtn.innerHTML = `<span class="tower-btn-emoji">${ICON('flask', 24)}</span><span class="tower-btn-name">합성</span><span class="tower-btn-cost">${(this._inventory||[]).length}개 보관</span>`;
    if (this.engine && this._mergeAvailable()) mergeBtn.classList.add('has-dot');
    mergeBtn.title = '같은 등급 3개 → 다음 등급 랜덤 / 유니크 레시피';
    mergeBtn.addEventListener('click', () => this.openMergePanel());
    strip.appendChild(mergeBtn);

    for (const { def, count, key, stack } of groups.slice(0, MAX)) {
      const g = window.GRADES[def.grade];
      const b = document.createElement('button');
      // v3.6: 같은 종 3개(확정 진화) = 초록 점, 필드의 메가 원본에 먹일 수 있으면 '먹이' 표시
      const feedable = window.MEGA?.feedMats && this.engine?.towers.some(t => MEGA.feedMats(this, t).some(m => m.id === def.id)); // v3.8: 실제로 먹일 수 있는 재료만
      b.className = 'storage-item' + (this._placingId === key ? ' placing' : '') + (count >= 3 && stack === 1 ? ' ready' : '') + (stack > 1 ? ' grown' : '');
      b.style.setProperty('--gc', g.color);
      b.innerHTML = `<span class="si-emoji">${PKM(def, 30)}</span><span class="si-stars">${stack > 1 ? `<b class="si-grow">★${stack}</b>` : '★'.repeat(g.stars)}</span>${count > 1 ? `<span class="si-count">×${count}</span>` : ''}${feedable ? '<span class="si-feed">먹이</span>' : window.MEGA_OF?.[def.id] ? `<span class="si-mega">${ICON('gem', 11)}</span>` : ''}`;
      b.title = `${def.name} (${g.name})${stack > 1 ? ' 각성 ★' + stack : ''} - 탭해서 배치`;
      b.addEventListener('click', () => this._onStorageItemTap(key));
      strip.appendChild(b);
    }
    if (groups.length > MAX) {
      const more = document.createElement('button');
      more.className = 'storage-item more';
      more.textContent = `+${groups.length - MAX}`;
      more.addEventListener('click', () => this.openMergePanel());
      strip.appendChild(more);
    }
  },

  _onStorageItemTap(id) { // id = 보관 키('id@★')
    if (!this.engine) return;
    const sel = this.engine.selectedSlotIdx;
    if (sel !== null && sel !== undefined && !this.engine.towerSlots[sel]?.occupied) {
      this._placeFromStorage(id, sel);
      return;
    }
    this._placingId = this._placingId === id ? null : id;
    if (this._placingId) this.showWaveAnnounce('빈 슬롯을 탭해서 배치', '#6aa8ff');
    this.renderStorageStrip();
  },

  // ---------- 재료 목록 (보관함 + 필드) ----------
  _allMaterials(includeField = true) {
    const list = (this._inventory || []).map(d => ({ key: 's' + d._uid, kind: 'store', def: d, uid: d._uid }));
    if (includeField && this.engine) {
      this.engine.towerSlots.forEach((s, i) => {
        if (s.occupied && s.tower?._gachaId) list.push({ key: 'f' + i, kind: 'field', def: s.tower.def, slotIdx: i });
      });
    }
    return list;
  },

  _consumeMaterials(entries) {
    for (const m of entries) {
      if (m.kind === 'store') {
        const i = this._inventory.findIndex(d => d._uid === m.uid);
        if (i >= 0) this._inventory.splice(i, 1);
      } else {
        const slot = this.engine.towerSlots[m.slotIdx];
        if (slot?.tower) {
          this.engine.towers = this.engine.towers.filter(t => t !== slot.tower);
          if (this.engine.selectedTower === slot.tower) { this.engine.selectedTower = null; document.getElementById('tower-panel')?.remove(); }
          slot.occupied = false; slot.tower = null;
        }
      }
    }
    const fieldUsed = entries.filter(m => m.kind !== 'store').length;
    if (fieldUsed) this.showWaveAnnounce(`필드 타워 ${fieldUsed}마리를 재료로 썼어요 — 빈 자리를 채워주세요`, '#ff8da1');
    if (window.applyTowerSynergies) window.applyTowerSynergies(this.engine.towers);
  },

  _trackNewTower(def) {
    if (!this.missionTracker) return;
    const st = this.missionTracker.stats;
    st.mergeCount++;
    st.collectedIds.add(def.id);
    if (['rare','epic','legend','unique'].includes(def.grade)) st.totalRareCount++;
    if (['epic','legend','unique'].includes(def.grade)) st.totalEpicCount++;
    if (['legend','unique'].includes(def.grade)) st.totalLegendCount++;
    if (def.grade === 'unique') st.totalUniqueCount++;
    this.missionTracker.check();
  },

  // ---------- 합성 패널 ----------
  openMergePanel() {
    if (!this.engine) return;
    window.closeOtherPanels && closeOtherPanels('.merge-overlay');
    document.querySelector('.merge-overlay')?.remove();
    document.getElementById('hero-panel')?.remove(); // v6: 뒤에 비치지 않게
    if (!this._mergeUi) this._mergeUi = { grade: 'normal', field: false, sel: new Set() }; // v3.10: 기본 OFF — 켜져 있으면 합성할 때 필드 타워가 빠져 수비가 무너졌음
    const ui = this._mergeUi;
    ui.sel = ui._preSel || new Set(); ui._preSel = null; // v6: 타워 창 '진화'에서 미리 고른 3마리는 유지

    const overlay = document.createElement('div');
    overlay.className = 'merge-overlay';
    document.getElementById('game-screen').appendChild(overlay);

    const render = () => {
      const mats = this._allMaterials(ui.field);
      const byKey = new Map(mats.map(m => [m.key, m]));
      for (const k of [...ui.sel]) if (!byKey.has(k)) ui.sel.delete(k);
      const selected = [...ui.sel].map(k => byKey.get(k));
      const allDefs = this._allMaterials(true).map(m => m.def);
      const gradeCount = g => mats.filter(m => m.def.grade === g).length;

      // 레시피
      const recipeHtml = (window.RECIPES || []).map(r => {
        const ok = !!r.pick(allDefs, { miracle: this.engine._miracle }) && this.engine.gold >= r.cost;
        return `<button class="mg-recipe ${ok ? 'ready' : ''}" data-recipe="${r.id}" ${ok ? '' : 'disabled'}>
          <span class="mg-r-emoji">${window.GachaTowerDefs?.[r.id] ? PKM(window.GachaTowerDefs[r.id], 40) : r.emoji}</span>
          <span class="mg-r-text"><b>${r.name}</b><small>${r.desc}</small></span>
          <span class="mg-r-go">${ok ? '제작' : ICON('lock', 16)}</span></button>`;
      }).join('');

      const tabs = window.MERGE_ORDER.map(g => {
        const G = window.GRADES[g];
        return `<button class="mg-tab ${ui.grade === g ? 'on' : ''}" data-grade="${g}" style="--gc:${G.color}">${'★'.repeat(G.stars)} ${G.name}<i>${gradeCount(g)}</i></button>`;
      }).join('');

      const list = mats.filter(m => m.def.grade === ui.grade)
        .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'store' ? -1 : 1) || (a.def._stack || 1) - (b.def._stack || 1) || a.def.name.localeCompare(b.def.name));
      const G = window.GRADES[ui.grade];
      const cards = list.length ? list.map(m => `
        <button class="mg-card ${ui.sel.has(m.key) ? 'sel' : ''}" data-key="${m.key}" style="--gc:${G.color}">
          ${m.kind === 'field' ? '<span class="mg-field">필드</span>' : ''}
          ${window.MEGA_OF?.[m.def.id] ? '<span class="mg-megabadge">메가</span>' : ''}${(m.def._stack || 1) > 1 ? `<span class="mg-grown">★${m.def._stack}</span>` : ''}<span class="mg-emoji">${PKM(m.def, 34)}</span><span class="mg-name">${m.def.name}</span>
        </button>`).join('') : `<div class="mg-empty">이 등급의 포켓몬이 없어요</div>`;

      const n = selected.length, need = this.engine._mergeNeed || 3; // 토게피 '기적'이면 랜덤 합성 재료 4개
      const sameGrade = n === need && selected.every(m => m.def.grade === selected[0].def.grade);
      const canRandom = sameGrade && !!window.NEXT_GRADE[selected[0].def.grade];
      const evoId = n === 3 && selected.every(m => m.def.id === selected[0].def.id) ? window.MERGE_EVOLUTION[selected[0].def.id] : null;
      const sellSum = selected.reduce((a, m) => a + window.sellValue(m.def), 0);
      const nextG = window.NEXT_GRADE[ui.grade] ? window.GRADES[window.NEXT_GRADE[ui.grade]] : null;

      overlay.innerHTML = `
        <div class="mg-head"><div class="mg-title">${ICON('flask', 20)} 합성 연구소</div><button class="mg-x" data-act="close" aria-label="닫기">${ICON('close', 18)}</button></div>
        <div class="mg-recipes">${recipeHtml}</div>
        <div class="mg-tabs">${tabs}</div>
        <div class="mg-opts">
          <label><input type="checkbox" data-act="field" ${ui.field ? 'checked' : ''}> 필드 타워도 재료로</label>
          <label title="필드의 메가·레전드에 먹이를 알아서 먹이고, ★5 + 메가스톤이면 (형태가 1개일 때) 바로 메가진화"><input type="checkbox" data-act="ag" ${this._autoGrowOn && this._autoGrowOn() ? 'checked' : ''}> 자동 성장</label>
          <button class="mg-auto" data-act="auto">자동 3개</button>
          <button class="mg-auto all" data-act="all" ${window.NEXT_GRADE[ui.grade] ? '' : 'disabled'}>이 등급 전부</button>
          <button class="mg-auto all allg" data-act="allg" title="낮은 등급부터 3개씩 계속 합성해 위 등급까지 한 번에 (보관함 먼저, '필드 타워도 재료로'를 켜면 배치된 노말·레어 ★1도 · ★2 이상·배치된 에픽 이상은 그대로)">모든 등급 한 번에</button>
          <label title="뽑기·합성 결과를 빈 자리 중 길을 가장 많이 덮는 곳에 알아서 둠. 직접 둔 타워는 옮기지 않음"><input type="checkbox" data-act="autoplace" ${this._autoPlaceOn() ? 'checked' : ''}> 자동 배치</label>
        </div>
        <div class="mg-msg" hidden></div>
        <div class="mg-grid">${cards}</div>
        ${(this.engine._luckyCoins || 0) > 0 ? `<div class="mg-coin">행운의 동전 ${this.engine._luckyCoins}개 — 다음 랜덤 합성은 2개 중 선택</div>` : ''}
        <div class="mg-actions">
        <div class="mg-hint" style="grid-column:1/-1">${nextG ? `같은 등급 아무거나 3개 → <b style="color:${nextG.color}">${nextG.name}</b> 랜덤 · 같은 종 3개면 확정 진화도 가능` : '이 등급은 랜덤 합성이 없어요 (유니크는 위 레시피로)'}</div>
          <button class="mg-btn rnd" data-act="random" ${canRandom ? '' : 'disabled'}>${ICON('dice', 16)}랜덤 합성 <span class="mg-n">${n}/${need}</span></button>
          <button class="mg-btn evo" data-act="evolve" ${evoId ? '' : 'disabled'}>${ICON('sparkle', 15)}확정 진화${evoId ? ' → ' + [].concat(evoId).map(x => window.GachaTowerDefs[x].name).join('/') + (Array.isArray(evoId) ? ' 중 1' : '') : ''}</button>
          <button class="mg-btn sell" data-act="sell" ${n ? '' : 'disabled'}>판매 +${sellSum}</button>
        </div>`;

      overlay.querySelector('[data-act="close"]').onclick = () => { overlay.remove(); this.renderStorageStrip(); };
      overlay.querySelector('[data-act="ag"]').onchange = e => { try { localStorage.setItem('pokemontd_autogrow', e.target.checked ? '1' : '0'); } catch (_) {} if (e.target.checked) this._autoGrow && this._autoGrow(); };
      overlay.querySelector('[data-act="field"]').onchange = e => { ui.field = e.target.checked; render(); };
      overlay.querySelectorAll('.mg-tab').forEach(b => b.onclick = () => { ui.grade = b.dataset.grade; ui.sel.clear(); render(); });
      overlay.querySelectorAll('.mg-card').forEach(b => b.onclick = () => {
        const k = b.dataset.key;
        if (ui.sel.has(k)) ui.sel.delete(k); else if (ui.sel.size < Math.max(3, this.engine._mergeNeed || 3)) ui.sel.add(k);
        render();
      });
      overlay.querySelector('[data-act="auto"]').onclick = () => {
        ui.sel.clear();
        // 보관함 우선, 그다음 필드. 같은 종이 3개 이상이면 그걸 먼저 (확정 진화 가능하게)
        const pool = list.filter(m => (m.def._stack || 1) < 2); // 키워둔(★2+) 포켓몬은 자동 재료에서 제외
        const byId = {}; pool.forEach(m => (byId[m.def.id] = byId[m.def.id] || []).push(m));
        const triple = Object.values(byId).find(a => a.length >= 3);
        (triple || pool).slice(0, triple ? 3 : (this.engine._mergeNeed || 3)).forEach(m => ui.sel.add(m.key));
        render();
      };
      // v3.2: 일괄 합성 - 보관함의 이 등급을 3개씩 전부 합성 (같은 종 3개는 확정 진화 우선, 필드 타워는 건드리지 않음)
      overlay.querySelector('[data-act="all"]').onclick = () => this._bulkMergeUi([ui.grade], overlay, ui.field);
      overlay.querySelector('[data-act="allg"]').onclick = () => this._bulkMergeUi(window.MERGE_ORDER.filter(g => window.NEXT_GRADE[g]), overlay, ui.field);
      overlay.querySelector('[data-act="autoplace"]').onchange = e => { try { localStorage.setItem('pokemontd_autoplace', e.target.checked ? '1' : '0'); } catch (_) {} if (e.target.checked) this._autoFillFromStorage(); };
      overlay.querySelector('[data-act="random"]').onclick = () => {
        if (!canRandom) return;
        const grade = selected[0].def.grade;
        this._consumeMaterials(selected);
        this._mergeState.jumpChance = this.engine._mergeJumpChance || 0;
        this._mergeState.pityWeight = this.engine._pityWeight || 1.5;
        this._mergeState.jumped = false;
        const res = window.rollRandomMerge(grade, this._mergeState);
        overlay.remove();
        const finish = d => { this._addToStorage([d]); this._trackNewTower(d); this.openMergePanel(); };
        if ((this.engine._luckyCoins || 0) > 0) {
          // 🪙 행운의 동전: 후보 2개 중 선택
          this.engine._luckyCoins--;
          const jumped1 = this._mergeState.jumped;
          this._mergeState.jumped = false;
          const res2 = window.rollRandomMerge(grade, this._mergeState);
          this._playMergeChoice([res, res2], jumped1 || this._mergeState.jumped, d => {
            if (this.engine._coinRefund) { // 토게피 '복리': 안 고른 후보는 판매 금액으로
              const g = window.sellValue(d === res ? res2 : res);
              this.engine.addGold(g);
              this.showWaveAnnounce(`복리 +${g}g`, '#ffc24b');
            }
            finish(d);
          });
        } else {
          this._playMergeReveal(res, { jumped: this._mergeState.jumped }, () => finish(res));
        }
      };
      overlay.querySelector('[data-act="evolve"]').onclick = () => {
        if (!evoId) return;
        this._consumeMaterials(selected);
        const res = { ...window.GachaTowerDefs[window.getEvolutionId(selected[0].def.id)], _starLevel: 1 };
        overlay.remove();
        this._playMergeReveal(res, { evolve: true, from: selected[0].def }, () => { this._addToStorage([res]); this._trackNewTower(res); this.openMergePanel(); });
      };
      overlay.querySelector('[data-act="sell"]').onclick = () => {
        if (!n) return;
        this._consumeMaterials(selected);
        this.engine.addGold(sellSum);
        this.SFX.play('buy');
        this.showWaveAnnounce(`${n}개 판매 +${sellSum}g`, '#34d399');
        ui.sel.clear(); render(); this.renderStorageStrip();
      };
      overlay.querySelectorAll('[data-recipe]').forEach(b => b.onclick = () => {
        const r = window.RECIPES.find(x => x.id === b.dataset.recipe);
        const all = this._allMaterials(true);
        const idx = r.pick(all.map(m => m.def), { miracle: this.engine._miracle });
        if (!idx) return;
        // v3.8: 재료 레전드를 직접 고름 → v5.4: 평범한 재료(★1·보관함)로 충분하면 알아서 고르고, 키운 애(★2+)·필드 타워가 필요할 때만 직접 고르기
        const legs = all.filter(m => m.def.grade === 'legend');
        const need = r.id === 'mew' ? 3 : 2, distinct = r.id === 'mew';
        const miracleMix = r.id === 'mew' && this.engine._miracle && new Set(legs.map(m => m.def.id)).size < 3;
        if (legs.length >= need && !miracleMix) {
          const auto = this._autoLegends(legs, need, distinct);
          const go = picked => {
            if (!this.engine.spendGold(r.cost)) { this.showWaveAnnounce('골드가 부족해요', '#ff5c7a'); return; }
            const used = r.id === 'mewtwo' ? [all.find(m => m.def.id === 'mew'), ...picked] : picked;
            this._consumeMaterials(used);
            const res = { ...window.GachaTowerDefs[r.id], _starLevel: 1 };
            const birds = r.id === 'mew' && ['articuno','zapdos','moltres'].every(id => used.some(m => m.def.id === id));
            overlay.remove();
            if (auto) this.showWaveAnnounce(`재료 자동 선택: ${picked.map(m => m.def.name).join(' · ')}`, '#a78bfa');
            this._playMergeReveal(res, { recipe: true, birds }, () => { this._addToStorage([res]); this._trackNewTower(res); this.openMergePanel(); });
          };
          if (auto) return go(auto);
          return this._pickRecipeLegends(r, legs, need, distinct, go);
        }
        if (!this.engine.spendGold(r.cost)) return;
        const used = idx.map(i => all[i]);
        const birds = r.id === 'mew' && ['articuno','zapdos','moltres'].every(id => used.some(m => m.def.id === id));
        this._consumeMaterials(used);
        const res = { ...window.GachaTowerDefs[r.id], _starLevel: 1 };
        overlay.remove();
        this._playMergeReveal(res, { recipe: true, birds }, () => { this._addToStorage([res]); this._trackNewTower(res); this.openMergePanel(); });
      });
    };
    render();
  },

  // v3.8 레시피 재료 선택 (뮤: 서로 다른 레전드 3 / 뮤츠: 레전드 2)
  // 레시피 재료 자동 선택: 보관함의 ★1 중 덜 아까운 순(중복 종 우선, 메가 원본 뒤로). 키운 애·필드 타워가 필요하면 null → 직접 고르기
  _autoLegends(legs, need, distinct) {
    const cnt = {}; legs.forEach(m => { cnt[m.def.id] = (cnt[m.def.id] || 0) + 1; });
    const cost = m => (m.kind === 'field' ? 100 : 0) + ((m.def._stack || 1) - 1) * 20 + (window.MEGA_OF?.[m.def.id] ? 10 : 0) - (cnt[m.def.id] > 1 ? 5 : 0);
    const sorted = legs.slice().sort((a, b) => cost(a) - cost(b)), out = [], seen = new Set();
    for (const m of sorted) { if (out.length >= need) break; if (distinct && seen.has(m.def.id)) continue; seen.add(m.def.id); out.push(m); }
    return out.length === need && out.every(m => cost(m) < 20) ? out : null;
  },
  _pickRecipeLegends(r, legs, need, distinct, done) {
    const ov = document.createElement('div');
    ov.className = 'merge-overlay recipe-pick';
    const sel = new Set();
    const draw = () => {
      const ids = [...sel].map(k => legs.find(m => m.key === k).def.id);
      const ok = sel.size === need && (!distinct || new Set(ids).size === need);
      ov.innerHTML = `<div class="mg-head"><div class="mg-title">${r.name} 재료 고르기</div><button class="mg-x" data-x aria-label="닫기">${ICON('close', 18)}</button></div>
        <div class="mg-hint">${distinct ? '서로 다른 레전드' : '레전드'} ${need}마리를 고르세요 · ${sel.size}/${need}${r.cost ? ` · ${ICON('coin', 12)}${r.cost}` : ''}</div>
        <div class="mg-grid">${legs.map(m => `<button class="mg-card ${sel.has(m.key) ? 'sel' : ''}" data-k="${m.key}" style="--gc:${window.GRADES.legend.color}">
          ${m.kind === 'field' ? '<span class="mg-field">필드</span>' : ''}<span class="mg-emoji">${PKM(m.def, 34)}</span><span class="mg-name">${m.def.name}${(m.def._stack || 1) > 1 ? ' ★' + m.def._stack : ''}</span></button>`).join('')}</div>
        <div class="mg-actions"><button class="mg-btn evo" data-go ${ok ? '' : 'disabled'}>${ICON('sparkle', 15)}${r.name} 만들기</button></div>`;
      ov.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
        const k = b.dataset.k;
        if (sel.has(k)) sel.delete(k);
        else if (sel.size < need) {
          const id = legs.find(m => m.key === k).def.id;
          if (distinct && [...sel].some(x => legs.find(m => m.key === x).def.id === id)) { this.showWaveAnnounce('같은 종은 1마리만', '#ff5c7a'); return; }
          sel.add(k);
        }
        draw();
      });
      ov.querySelector('[data-x]').onclick = () => ov.remove();
      ov.querySelector('[data-go]').onclick = () => { if (!ok) return; ov.remove(); done([...sel].map(k => legs.find(m => m.key === k))); };
    };
    draw();
    document.getElementById('game-screen').appendChild(ov);
  },

  // ---------- 행운의 동전: 후보 2개 중 선택 ----------
  _playMergeChoice(defs, jumped, done) {
    const ov = document.createElement('div');
    ov.className = 'merge-reveal choice';
    const big = defs.some(d => d.grade === 'legend' || d.grade === 'unique');
    if (big) ov.classList.add('cutin');
    ov.style.setProperty('--gc', window.GRADES[defs[0].grade].color);
    ov.innerHTML = `<div class="mr-pick-title">행운의 동전 — 하나를 고르세요${jumped ? ' (2단 상승!)' : ''}</div>
      <div class="mr-pick-row">${defs.map((d, i) => {
        const G = window.GRADES[d.grade];
        return `<div class="mr-card shown" data-i="${i}" style="--gc:${G.color}"><div class="mr-emoji">${PKM(d, 72)}</div>
          <div class="mr-name"><div class="mr-tag">${'★'.repeat(G.stars)} ${G.name}</div><b>${d.name}</b><small>${d.desc || ''}</small></div></div>`;
      }).join('')}</div>`;
    document.getElementById('game-screen').appendChild(ov);
    this.SFX.play('pull_epic');
    ov.querySelectorAll('[data-i]').forEach(c => c.addEventListener('click', () => {
      ov.remove();
      done(defs[Number(c.dataset.i)]);
    }));
  },

  // ---------- 합성 연출: 슬롯머신 → 공개 (탭하면 스킵) ----------
  _playMergeReveal(def, opts, done) {
    const G = window.GRADES[def.grade];
    const pool = opts.evolve && opts.from ? [opts.from] : opts.recipe ? [def] : (window.GRADE_POOLS[def.grade] || [def.id]).map(id => window.GachaTowerDefs[id]).filter(Boolean); // 레시피는 결과가 정해져 있어 다른 포켓몬(뮤츠 등)을 굴리지 않음
    const big = def.grade === 'legend' || def.grade === 'unique';
    document.querySelectorAll('.merge-reveal.toast').forEach(o => o.remove()); // v6 3차: 결과는 안 막는 작은 표시 — 몰리면 최신 것 하나만
    const ov = document.createElement('div');
    ov.className = 'merge-reveal toast' + (opts.evolve && opts.from ? ' evolve' : '');
    ov.style.setProperty('--gc', G.color);
    ov.innerHTML = `<div class="mr-card spinning"><div class="mr-emoji">${ICON('help', 48)}</div><div class="mr-name">합성 중...</div></div>`;
    document.getElementById('game-screen').appendChild(ov);
    const card = ov.querySelector('.mr-card'), em = ov.querySelector('.mr-emoji'), nm = ov.querySelector('.mr-name');

    let phase = 'spin', t = 0, delay = 55, timer = null, closeTimer = null;
    let doneCalled = false; const callDone = () => { if (doneCalled) return; doneCalled = true; done && done(); };
    const finish = () => { if (phase === 'closed') return; phase = 'closed'; clearTimeout(timer); clearTimeout(closeTimer); ov.classList.add('out'); setTimeout(() => ov.remove(), 250); callDone(); };
    const reveal = () => {
      phase = 'shown'; clearTimeout(timer);
      card.classList.remove('spinning'); card.classList.add('shown');
      if (big) ov.classList.add('cutin');
      em.innerHTML = opts.evolve && opts.from ? `<span class="mr-evo">${PKM(opts.from, 40)}<i>→</i>${PKM(def, 72)}</span>` : PKM(def, 72); // v6 진화 전후
      const tag = opts.birds ? '전설의 새 3신조! ' : opts.jumped ? '행운의 2단 상승! ' : opts.evolve ? '진화! ' : '';
      nm.innerHTML = `<div class="mr-tag">${tag}${'★'.repeat(G.stars)} ${G.name}</div><b>${def.name}</b><small>${opts.evolve && opts.from ? `<span class="mr-stat">공격력 ${opts.from.damage} → ${def.damage}</span><span class="mr-stat">사거리 ${opts.from.range} → ${def.range}</span>` : (def.desc || '')}</small>`;
      this.SFX.play(big ? 'merge' : def.grade === 'epic' ? 'pull_epic' : 'pull_rare');
      if (big) { try { navigator.vibrate && navigator.vibrate([60, 40, 120]); } catch (e) {} this.engine?.triggerScreenShake(8, 0.35); }
      callDone(); // 결과는 바로 반영, 표시는 잠깐 보였다 사라짐
      closeTimer = setTimeout(finish, big ? 1900 : 1300);
    };
    const spin = () => {
      if (phase !== 'spin') return;
      const d = pool[Math.floor(Math.random() * pool.length)];
      em.innerHTML = PKM(d, 72); nm.textContent = d.name;
      t += delay; delay *= 1.12; // 점점 느려지는 슬롯머신
      if (t >= 520) reveal(); else timer = setTimeout(spin, delay);
    };
    if (opts.evolve && opts.from) { reveal(); return; } // 진화는 돌리기 없이 그 자리에서 바로
    this.SFX.play('pull_normal');
    spin();
  },
});

// v8 2차: 합성 누르는 횟수 줄이기 + 자동 배치 (빈 자리만 채움, 이미 둔 타워는 절대 옮기지 않음)
Object.assign(App.prototype, {
  _autoPlaceOn() { try { return localStorage.getItem('pokemontd_autoplace') !== '0'; } catch (_) { return true; } },
  // 빈 자리 중 그 타워 사거리 안에 길이 가장 많이 들어오는 곳
  _bestEmptySlot(def) {
    const e = this.engine; if (!e) return -1;
    const pts = ((e.paths && e.paths[0]) || []).filter((_, i) => i % 3 === 0), R = (def && def.range) || 160;
    let best = -1, bs = -1;
    e.towerSlots.forEach((sl, i) => { if (sl.occupied) return; let sc = 0; for (const p of pts) if (Math.hypot(p.x - sl.x, p.y - sl.y) <= R) sc++; if (sc > bs) { bs = sc; best = i; } });
    return best;
  },
  // 보관함에서 높은 등급부터 빈 자리에 둠. 놓은 수를 돌려줌
  _autoFillFromStorage(max = 99) {
    if (!this._autoPlaceOn() || !this._inventory || !this.engine) return 0;
    const order = window.MERGE_ORDER; let n = 0;
    while (n < max) {
      const cand = this._inventory.filter(d => !(d.grade === 'unique' && this.engine.towers.some(t => t._gachaId === d.id)))
        .sort((a, b) => order.indexOf(b.grade) - order.indexOf(a.grade) || (b._stack || 1) - (a._stack || 1))[0];
      if (!cand) break;
      const si = this._bestEmptySlot(cand); if (si < 0) break;
      const def = this._takeFromStorageById(cand.id + '@' + (cand._stack || 1)); if (!def) break;
      this._placePulledTower(def, si); const t = this.engine.towerSlots[si].tower; if (t) t._autoPlaced = true; n++;
    }
    if (n) this.renderStorageStrip();
    return n;
  },
  // 한 등급을 보관함에서 3개씩 전부 합성 (예전 '한 번에 전부'와 같은 규칙)
  _bulkMergeGrade(grade, useField = false) { // useField: 합성 창 '필드 타워도 재료로'가 켜져 있으면 배치된 ★1도 재료로 (보관함 먼저)
    if (!window.NEXT_GRADE[grade]) return { results: [], note: '' };
        const results = [];
        // v3.10: 메가 원본은 '필드의 같은 종(원본·메가)을 ★5까지 먹일 만큼'만 남기고 나머지는 합성에 포함
        //   (메가는 종마다 1마리라 메가를 만든 뒤 남는 원본은 먹이 말고 쓸 데가 없음). 필드에 그 종이 없으면 전부 보관
        const megaNeed = id => { // 메가가 ★5 완성이면 원본은 전부 여분, 아니면 (메가 먹이용 ★5 원본을 또 키워야 하니) 전부 보관
          const mg = this.engine.towers.find(t => t.def && t.def.megaOf === id);
          return mg && ((mg.def._stack || 1) >= 5) ? 0 : Infinity; };
        for (;;) {
          const all = this._allMaterials(useField).filter(m => m.def.grade === grade && (m.def._stack || 1) < 2 && (m.kind !== 'field' || grade === 'normal' || grade === 'rare')), taken = {}; // ★2+는 보호, 필드는 노말·레어만(에픽 이상 배치는 그대로)
          const pool = all.filter(m => {
            if (!window.MEGA_OF?.[m.def.id]) return true;
            const spare = all.filter(x => x.def.id === m.def.id).length - megaNeed(m.def.id); // 먹이로 필요한 수를 뺀 여분만 재료로
            taken[m.def.id] = (taken[m.def.id] || 0) + 1;
            return taken[m.def.id] <= spare;
          });
          if (pool.length < 3) break;
          const rn = this.engine._mergeNeed || 3;
          const byId = {}; pool.forEach(m => (byId[m.def.id] = byId[m.def.id] || []).push(m));
          const triple = Object.values(byId).find(a => a.length >= 3 && window.MERGE_EVOLUTION[a[0].def.id]);
          if (!triple && pool.length < rn) break;
          const use = (triple || pool).slice(0, triple ? 3 : rn);
          this._consumeMaterials(use);
          let res;
          if (triple) res = { ...window.GachaTowerDefs[window.getEvolutionId(use[0].def.id)], _starLevel: 1 };
          else {
            this._mergeState.jumpChance = this.engine._mergeJumpChance || 0;
            this._mergeState.pityWeight = this.engine._pityWeight || 1.5;
            res = window.rollRandomMerge(grade, this._mergeState);
          }
          this._addToStorage([res]); this._trackNewTower(res); results.push(res);
        }
        const keptMega = this._allMaterials(false).filter(m => m.def.grade === grade && window.MEGA_OF?.[m.def.id]).length;
        const onField = useField ? 0 : this._allMaterials(true).filter(m => m.kind === 'field' && m.def.grade === grade).length;
        const note = [keptMega ? `메가 먹이용 원본 ${keptMega}마리는 남겨뒀어요` : '', onField ? `배치된 ${onField}마리는 그대로예요` : ''].filter(Boolean).join(' · ');
    return { results, note };
  },
  // grades를 낮은 등급부터 차례로 → 합성으로 생긴 위 등급도 이어서 합성
  _bulkMergeUi(grades, overlay, useField = false) {
    const results = []; let note = '';
    for (const g of grades) { const r = this._bulkMergeGrade(g, useField); results.push(...r.results); if (r.note) note = r.note; }
    if (!results.length) {
      // 폰 의견(12-24): 창이 열려 있으면 위 알림이 가려져 '반응 없음'으로 보였음 → 이유를 창 안 그 자리에
      const why = (grades.length > 1 ? '합칠 수 있는 같은 등급이 3마리 이상 없어요' : `${window.GRADES[grades[0]]?.name || ''} 등급이 3마리 미만이에요`) + (useField ? ' (★2 이상·배치된 에픽 이상은 빼고 셈)' : ' (보관함만 셈 · 배치된 것도 쓰려면 \'필드 타워도 재료로\')') + (note ? ` · ${note}` : '');
      const box = overlay && overlay.querySelector('.mg-msg');
      if (box) { box.textContent = why; box.hidden = false; box.classList.remove('pop'); void box.offsetWidth; box.classList.add('pop'); } else this.showWaveAnnounce(why, '#ff5c7a');
      return;
    }
    const placed = this._autoFillFromStorage();
    this.SFX.play(results.some(d => d.grade === 'legend' || d.grade === 'unique') ? 'pull_epic' : 'merge');
    if (overlay) { overlay.remove(); this.openMergePanel(); }
    const ov = document.createElement('div');
    ov.className = 'merge-bulk';
    ov.innerHTML = `<div class="mb-card"><b>${results.length}번 합성 완료${placed ? ` · ${placed}마리 자동 배치` : ''}</b><div class="mb-row">${results.slice(-12).map(d =>
      `<span style="--gc:${window.GRADES[d.grade].color}">${PKM(d, 40)}<i>${d.name}</i></span>`).join('')}</div>${note ? `<small>${note}</small>` : ''}</div>`;
    document.querySelectorAll('.merge-bulk').forEach(o => o.remove());
    setTimeout(() => { ov.classList.add('out'); setTimeout(() => ov.remove(), 250); }, 2400);
    document.getElementById('game-screen').appendChild(ov);
  },
});
