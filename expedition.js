/* =========================================================
   expedition.js — 放置小号军团 / 远征(账号共享)
   ----------------------------------------------------------
   - 非当前出战的角色组成"远征军团",离线/在线都被动产出账号资源
   - 产出 = 金币 / 精华 / 钻石,按各成员等级累加,惰性按时间结算
   - 产出倍率由营地的【远征军营】提供(stronghold.js campBonus)
   - 储备上限 = EXPEDITION_CAP_HOURS 小时产量(超过停产,需领取)
   ========================================================= */

const EXPEDITION_CAP_HOURS = 12;     // 离线/储备上限(小时)

function ensureExpeditionState() {
  if (typeof account === 'undefined' || !account) return null;
  if (!account.expedition || typeof account.expedition !== 'object') {
    account.expedition = { level: 0, lastClaim: 0, acc: { gold: 0, essence: 0, gem: 0 } };
  }
  const e = account.expedition;
  if (typeof e.level !== 'number') e.level = 0;
  if (typeof e.lastClaim !== 'number') e.lastClaim = 0;
  if (!e.acc || typeof e.acc !== 'object') e.acc = { gold: 0, essence: 0, gem: 0 };
  for (const k of ['gold', 'essence', 'gem']) if (typeof e.acc[k] !== 'number') e.acc[k] = 0;
  return e;
}

/* 远征成员 = 所有非当前出战且已建好的角色 */
function expeditionMembers() {
  if (typeof characters === 'undefined' || !Array.isArray(characters)) return [];
  const activeIdx = (typeof activeCharIndex === 'number') ? activeCharIndex : -1;
  return characters.filter((c, i) => i !== activeIdx && c && c.cls);
}

/* 单个成员每小时产出 */
function expeditionMemberRate(c) {
  const lvl = Math.max(1, c?.hero?.lvl || 1);
  return {
    gold: Math.pow(lvl, 1.55) * 3.5 + 30,
    essence: lvl / 35,
    gem: lvl / 130,
  };
}

function expeditionMultiplier() {
  return 1 + (typeof campBonus === 'function' ? campBonus('expeditionPct') : 0) / 100;
}

/* 军团合计每小时产出(含远征军营加成) */
function expeditionRatePerHour() {
  let gold = 0, essence = 0, gem = 0;
  for (const c of expeditionMembers()) {
    const r = expeditionMemberRate(c);
    gold += r.gold; essence += r.essence; gem += r.gem;
  }
  const mult = expeditionMultiplier();
  return { gold: gold * mult, essence: essence * mult, gem: gem * mult };
}

/* 惰性结算:把上次结算到现在的产出(按 CAP 截断)累进储备池 */
function expeditionAdvance(now) {
  const e = ensureExpeditionState();
  if (!e) return;
  now = now || Date.now();
  if (!e.lastClaim) { e.lastClaim = now; return; }       // 首次:仅设基线,不追溯
  let dtH = (now - e.lastClaim) / 3600000;
  e.lastClaim = now;
  if (dtH <= 0) return;
  dtH = Math.min(dtH, EXPEDITION_CAP_HOURS);
  const r = expeditionRatePerHour();
  const cap = EXPEDITION_CAP_HOURS;
  e.acc.gold = Math.min((e.acc.gold || 0) + r.gold * dtH, r.gold * cap);
  e.acc.essence = Math.min((e.acc.essence || 0) + r.essence * dtH, r.essence * cap);
  e.acc.gem = Math.min((e.acc.gem || 0) + r.gem * dtH, r.gem * cap);
}

/* 储备是否已满(用于 UI 提示) */
function expeditionStorageFull() {
  const e = ensureExpeditionState(); if (!e) return false;
  const r = expeditionRatePerHour();
  if (r.gold <= 0) return false;
  return (e.acc.gold || 0) >= r.gold * EXPEDITION_CAP_HOURS - 1;
}

function claimExpedition() {
  expeditionAdvance(Date.now());
  const e = ensureExpeditionState(); if (!e) return;
  const g = Math.floor(e.acc.gold || 0), es = Math.floor(e.acc.essence || 0), gm = Math.floor(e.acc.gem || 0);
  if (g + es + gm <= 0) { log('🚩 远征军团暂无可领取的产出', 'info'); return; }
  e.acc.gold -= g; e.acc.essence -= es; e.acc.gem -= gm;
  account.gold = (account.gold || 0) + g;
  account.essence = (account.essence || 0) + es;
  account.gem = (account.gem || 0) + gm;
  if (typeof progressionOnGoldGain === 'function' && g > 0) progressionOnGoldGain(g);
  log(`🚩 远征军团带回:+${g}💰 +${es}🔮 +${gm}💎`, 'good');
  markDirty('hero', 'shop');
  if (typeof renderStronghold === 'function') renderStronghold();
  if (typeof saveState === 'function') saveState();
}

/* ---------- 渲染(嵌在营地页) ---------- */
function campExpeditionHtml() {
  expeditionAdvance(Date.now());
  const e = ensureExpeditionState();
  const members = expeditionMembers();
  const rate = expeditionRatePerHour();
  const full = expeditionStorageFull();
  const ready = Math.floor(e.acc.gold || 0) + Math.floor(e.acc.essence || 0) + Math.floor(e.acc.gem || 0) > 0;
  if (!members.length) {
    return `<div class="camp-expedition"><b>🚩 远征军团</b>
      <div class="muted">再创建一个角色,未出战的角色会自动远征,离线也能带回金币、精华和钻石。</div></div>`;
  }
  const names = members.map(c => `${c.name || '无名'} Lv.${c.hero?.lvl || 1}`).join('、');
  return `<div class="camp-expedition ${full ? 'is-full' : ''}">
    <div class="camp-expedition-main">
      <b>🚩 远征军团${full ? ' · 储备已满' : ''}</b>
      <div class="camp-expedition-store">${fmt(Math.floor(e.acc.gold || 0))}💰 ${Math.floor(e.acc.essence || 0)}🔮 ${Math.floor(e.acc.gem || 0)}💎</div>
      <div class="muted">每小时 +${fmt(Math.floor(rate.gold))}💰 +${rate.essence.toFixed(2)}🔮 +${rate.gem.toFixed(2)}💎 · 最多储备 ${EXPEDITION_CAP_HOURS} 小时 · 派遣: ${names}</div>
    </div>
    <button class="${ready ? 'gold' : ''}" data-action="expClaim" ${ready ? '' : 'disabled'}>领取</button>
  </div>`;
}
