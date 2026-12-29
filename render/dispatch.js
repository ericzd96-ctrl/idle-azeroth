/* render/dispatch.js — 按钮状态刷新与 dirty 分发 */

/* ---------- 按钮状态就地更新(不重建 DOM) ---------- */
function updateCdDisplays() {
  document.querySelectorAll('.map-item').forEach(el => {
    const key = el.dataset.mapKey;
    const m = MAPS.find(x => x.key === key);
    const btn = el.querySelector('.boss-btn');
    if (!m || !btn) return;
    const bCdLeft = Math.max(0, Math.ceil(((state.bossCd[key] || 0) - Date.now()) / 1000));
    const bOnCd = bCdLeft > 0;
    const bReq = Math.max(1, (m.boss.lvl || 1) - 5);
    const bLvlOk = typeof contentReqMet === 'function' ? contentReqMet(bReq) : state.hero.lvl >= bReq;
    const bCanFree = bLvlOk && !bOnCd && state.mode === 'world';
    const bCanTicket = bLvlOk && bOnCd && state.gem >= CD_SKIP_GEM && state.mode === 'world';
    const canBoss = bCanFree || bCanTicket;
    const newText = !bLvlOk ? '进度不足'
      : (!bOnCd ? '挑战(免费)'
      : (bCanTicket ? `${CD_SKIP_GEM}💎挑战 (冷却 ${fmtCd(bCdLeft)})` : `冷却 ${fmtCd(bCdLeft)}`));
    if (btn.textContent !== newText) btn.textContent = newText;
    btn.disabled = !canBoss;
    btn.classList.toggle('epic', canBoss);
  });
  document.querySelectorAll('.dungeon-item').forEach(el => {
    const key = el.dataset.dungeonKey;
    const dg = DUNGEONS.find(d => d.key === key);
    const btn = el.querySelector('.enter-btn');
    const cdSpan = el.querySelector('.cd-display');
    if (!dg || !btn) return;
    const cdEnd = state.dungeonCd[key] || 0;
    const cdLeft = Math.max(0, Math.ceil((cdEnd - Date.now()) / 1000));
    const onCd = cdLeft > 0;
    const access = (typeof dungeonAccessInfo === 'function') ? dungeonAccessInfo(dg) : { ok:(state.hero.lvl >= dg.reqLvl), short:'进度不足' };
    const lvlOk = access.ok;
    const canFree = lvlOk && !onCd && state.mode === 'world';
    const canTicket = lvlOk && onCd && state.gem >= CD_SKIP_GEM && state.mode === 'world';
    const canEnter = canFree || canTicket;
    const statusText = !lvlOk ? (access.short || '进度不足')
      : onCd ? `<span style="color:#fb923c">⏳冷却 ${fmtCd(cdLeft)}</span>${canTicket ? ` · ${CD_SKIP_GEM}💎跳过` : ''}`
      : '<span style="color:#6ee7b7">✅可挑战(免费)</span>';
    const btnText = canFree ? '免费进入' : (canTicket ? `${CD_SKIP_GEM}💎进入` : '进入');
    if (cdSpan && cdSpan.innerHTML !== statusText) cdSpan.innerHTML = statusText;
    if (btn.textContent !== btnText) btn.textContent = btnText;
    btn.disabled = !canEnter;
    // 禁用时给出原因,避免"点了没反应"
    btn.title = canEnter ? '' : (access.reason || access.short || (state.mode !== 'world' ? '当前战斗结束后再来' : '进度不足'));
    btn.classList.toggle('epic', canEnter);
    // CD状态变化时同步变暗/恢复(CD结束立即恢复高亮,无需整列重建)
    const dim = onCd ? '0.6' : '';
    if (el.style.opacity !== dim) el.style.opacity = dim;
    el.classList.toggle('on-cd', onCd);
  });
}

/* ---------- dirty 分发 ---------- */
function processDirty() {
  if (isDirty('all')) {
    renderHero(); renderEquipment(); renderInventory();
    renderShop(); renderSkills(); renderTalents();
    if (typeof renderPassives==='function') renderPassives();
    renderMap(); renderDungeon(); renderCompanion();
    if (typeof renderProgression==='function') renderProgression();
    if (typeof renderEvents==='function') renderEvents();
    if (typeof renderAscend==='function') renderAscend();
    if (typeof renderTowerPanel==='function') renderTowerPanel();
    if (typeof renderLife==='function') renderLife();
    if (typeof renderArtifact==='function') renderArtifact();
    if (typeof renderMounts==='function') renderMounts();
    if (typeof renderArena==='function') renderArena();
    clearAllDirty();
    return;
  }
  if (isDirty('hero'))      { renderHero();      clearDirty('hero'); }
  if (isDirty('equipment')) { renderEquipment(); clearDirty('equipment'); }
  if (isDirty('inventory')) { renderInventory(); clearDirty('inventory'); }
  if (isDirty('shop'))      { renderShop();      clearDirty('shop'); }
  if (isDirty('skills'))    { renderSkills(); if (typeof renderPassives==='function') renderPassives(); clearDirty('skills'); }
  if (isDirty('talents'))   { renderTalents();   clearDirty('talents'); }
  if (isDirty('loadout')&&typeof renderLoadouts==='function') { renderLoadouts(); clearDirty('loadout'); }
  if (isDirty('map'))       { renderMap();       clearDirty('map'); }
  if (isDirty('dungeon'))   { renderDungeon();   if (typeof renderTowerPanel==='function') renderTowerPanel(); clearDirty('dungeon'); }
  if (isDirty('companion')) { renderCompanion(); clearDirty('companion'); }
  if (isDirty('progression')&&typeof renderProgression==='function') { renderProgression(); clearDirty('progression'); }
  if (isDirty('events')&&typeof renderEvents==='function') { renderEvents(); clearDirty('events'); }
  if (isDirty('ascend')&&typeof renderAscend==='function') { renderAscend(); clearDirty('ascend'); }
  if (isDirty('life')&&typeof renderLife==='function') { renderLife(); clearDirty('life'); }
  if (isDirty('artifact')&&typeof renderArtifact==='function') { renderArtifact(); clearDirty('artifact'); }
  if (isDirty('mount')&&typeof renderMounts==='function') { renderMounts(); clearDirty('mount'); }
  if (isDirty('arena')&&typeof renderArena==='function') { renderArena(); clearDirty('arena'); }
  updateNavBadges();
  expeditionLiveTick();
  if (typeof questLiveTick === 'function') questLiveTick();
  if (typeof paragonLiveTick === 'function') paragonLiveTick();
  if (typeof lifeBuffTick === 'function') lifeBuffTick();
  if (isDirty('stronghold')) { renderStronghold(); clearDirty('stronghold'); }
  if (isDirty('quests')&&typeof renderQuests==='function') { renderQuests(); clearDirty('quests'); }
  if (isDirty('paragon')&&typeof renderParagon==='function') { renderParagon(); clearDirty('paragon'); }
  if (isDirty('stage'))     { clearDirty('stage'); /* stage 信息已在 updateBattleVisuals 处理 */ }
}

/* 全局点击关闭已固定的 tooltip(触屏场景) */
document.addEventListener('click', e => {
  if (!_tipPinned || !_tipPinnedOwner) return;
  const tip = document.getElementById('compare-tip');
  if (tip && tip.contains(e.target)) return;
  if (!_tipPinnedOwner.contains(e.target)) {
    unpinTip();
  }
});
