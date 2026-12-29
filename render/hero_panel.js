/* render/hero_panel.js — 角色面板、装备、背包、商店与属性来源 */

/* ---------- 各面板的完整重建函数 ---------- */
function renderHero() {
  const c = getCls(); if (!c) return;
  const h = state.hero;

  $('class-label').innerHTML = `${classIcon(state.cls, 18, c.icon)} ${c.name}`;
  $('class-label').style.background = c.color;
  $('class-label').style.color = '#000';

  // 资源条颜色
  const wrap = $('b-mp-wrap');
  wrap.classList.remove('mp','rage','energy');
  if (c.resKey === 'rage') wrap.classList.add('rage');
  else if (c.resKey === 'energy') wrap.classList.add('energy');
  else wrap.classList.add('mp');

  // 属性
  const a = state._attrs || c.baseAttrs;
  const isPrimary = c.attackAttr;
  const atkFromPrimary = Math.floor((a[isPrimary]||0) * 1.5);
  attrTips = {
    str: `<b>力量 ${fmt(a.str)}</b><div>攻击力 +${isPrimary==='str'?atkFromPrimary:0}</div><div class="muted">战士/圣骑士主属性</div>`,
    agi: `<b>敏捷 ${fmt(a.agi)}</b><div>攻击力 +${isPrimary==='agi'?atkFromPrimary:0}</div><div class="muted">盗贼/猎人/德鲁伊主属性</div>`,
    int: `<b>智力 ${fmt(a.int)}</b><div>法力上限 +${(a.int||0)*5}</div><div>攻击力 +${isPrimary==='int'?atkFromPrimary:0}</div><div class="muted">法师/牧师/萨满/术士主属性</div>`,
    spi: `<b>精神 ${fmt(a.spi)}</b><div>生命回复 +${Math.floor((a.spi||0)*0.2)}/秒</div><div>法力回复 +${Math.floor((a.spi||0)*0.3)}/秒</div>`,
    sta: `<b>耐力 ${fmt(a.sta)}</b><div>生命上限 +${(a.sta||0)*10}</div><div>防御 +${Math.floor((a.sta||0)*0.3)}</div>`,
  };
  $('a-str').textContent = fmt(a.str);
  $('a-agi').textContent = fmt(a.agi);
  $('a-int').textContent = fmt(a.int);
  $('a-spi').textContent = fmt(a.spi);
  $('a-sta').textContent = fmt(a.sta);
  // 战斗属性
  $('s-atk').textContent = fmt(h.atk);
  $('s-def').textContent = fmt(h.def);
  $('s-crit').textContent = h.crit.toFixed(1)+'%';
  $('s-critd').textContent = h.critd.toFixed(0)+'%';
  $('s-spd').textContent = h.spd.toFixed(2)+'/秒';
  $('s-reg').textContent = fmt(h.reg)+'/秒';

  // 平均装备等级(魔兽装等):已穿戴部位装等的平均值
  if ($('s-ilvl')) {
    let sum = 0, n = 0;
    for (const k of SLOT_ORDER) {
      const it = state.equipped[k];
      if (it) { const lv = itemLevelOf(it); if (lv > 0) { sum += lv; n++; } }
    }
    $('s-ilvl').textContent = n ? Math.round(sum / n) : 0;
  }

  $('talent-points').textContent = state.talentPoints;

  // 副属性
  $('s-leech').textContent = ((state.hero.leech||0)*0.5).toFixed(1)+'%';   // 每点吸血=0.5%实际吸血
  $('s-vers').textContent = (state.hero.vers||0).toFixed(1)+'%';
  if ($('s-haste')) $('s-haste').textContent = (state.hero.haste||0).toFixed(1)+'%';
  $('s-mastery').textContent = fmt(state.hero.mastery||0);
  // 副属性来源明细(全能/精通,单位一致);hover 数值查看
  { const bv = statSourceBreakdown('vers'); $('s-vers').title = bv ? '全能加成来源:\n' + bv : ''; if ($('s-vers')) $('s-vers').style.cursor = bv ? 'help' : 'default'; }
  { const bm = statSourceBreakdown('mastery', false); $('s-mastery').title = bm ? '精通加成来源:\n' + bm : ''; $('s-mastery').style.cursor = bm ? 'help' : 'default'; }
  if ($('s-dodge')) $('s-dodge').textContent = (state.hero.dodge||0).toFixed(1)+'%';

  // 精通效果
  const specTree = state.specialization ? c.trees.find(t=>t.key===state.specialization) : null;
  $('mastery-desc').textContent = (typeof masteryDescText==='function') ? masteryDescText() : (specTree ? specTree.masteryDesc||'' : '未选择专精');

  // 额外加成(来源汇总)
  const srcs = state._statSources;
  const total = srcs && srcs._total;
  const bonusKeys = [
    {key:'atkPct', label:'攻击', fmt:v => '+' + v.toFixed(1) + '%'},
    {key:'hpPct',  label:'生命', fmt:v => '+' + v.toFixed(1) + '%'},
    {key:'defPct', label:'防御', fmt:v => '+' + v.toFixed(1) + '%'},
    {key:'spdPct', label:'攻速', fmt:v => '+' + v.toFixed(1) + '%'},
    {key:'critdPct', label:'暴伤', fmt:v => '+' + v.toFixed(0) + '%'},
  ];
  const bonusEl = $('bonus-row');
  if (bonusEl && total) {
    const parts = bonusKeys.map(b => {
      const v = total[b.key] || 0;
      const bd = statSourceBreakdown(b.key);
      const tip = bd ? ` title="${b.label}加成来源:&#10;${bd}"` : '';
      return `<span class="bonus-chip${v>0?' has':''}"${tip} style="cursor:${bd?'help':'default'}">${b.label} ${b.fmt(v)}</span>`;
    });
    bonusEl.innerHTML = parts.join('');
  } else if (bonusEl) {
    bonusEl.innerHTML = '<span class="muted" style="font-size:10px">暂无额外加成(装备/天赋/随从等可提供)</span>';
  }
  const setPanel = $('set-panel');
  if (setPanel) {
    const gate = (typeof currentXpGate === 'function') ? currentXpGate() : null;
    const gateHtml = gate
      ? `<div class="stage-gate-note"><b>阶段试炼:</b> 已卡在 等级${gate.level}，击败 <b>${gate.name}</b> 后继续获得经验</div>`
      : '';
    const setHtml = (typeof renderSetPanelHtml === 'function')
      ? renderSetPanelHtml()
      : '<div class="muted" style="font-size:11px">未装备套装部件</div>';
    setPanel.innerHTML = gateHtml + setHtml;
  }
  bindUnitTip($('hero-emoji'), heroUnitTipHtml);
}

/* 某加成的"按来源拆分"明细字符串(读 state._statSources,降序);供属性面板 tooltip。
   pct=true 加 % 后缀(攻击/生命/全能等),false 为扁平值(精通) */
function statSourceBreakdown(key, pct) {
  if (pct === undefined) pct = true;
  const srcs = state._statSources;
  if (!srcs) return '';
  const rows = [];
  for (const [name, d] of Object.entries(srcs)) {
    if (name === '_total' || !d) continue;
    const v = d[key] || 0;
    if (v) rows.push({ name, v });
  }
  if (!rows.length) return '';
  rows.sort((a, b) => b.v - a.v);
  return rows.map(r => `${r.name} ${r.v > 0 ? '+' : ''}${(+r.v).toFixed(1)}${pct ? '%' : ''}`).join('\n');
}

/* 魔兽装等(物品等级)展示文案,如 "装等208";与佩戴需求"等级X"区分 */
function itemLevelOf(it) {
  if (!it) return 0;
  if (typeof it.ilvl === 'number' && it.ilvl > 0) return it.ilvl;
  return (typeof computeItemLevel === 'function') ? computeItemLevel(it) : 0;
}
function itemLevelText(it) {
  const lv = itemLevelOf(it);
  return lv > 0 ? `<span style="color:#fbbf24">装等${lv}</span>` : '';
}

function renderEquipment() {
  const eg = $('equip-grid');
  eg.innerHTML = '';
  for (const k of SLOT_ORDER) {
    const it = state.equipped[k];
    const slotIconHtml = (typeof slotIcon === 'function') ? slotIcon(k, 16, SLOT_INFO[k].icon) : SLOT_INFO[k].icon;
    const div = document.createElement('div');
    div.className = 'slot' + (it ? ' '+it.bcls : '');
    div.dataset.slot = k;
    if (it) {
      if (typeof syncItemIdentity === 'function') syncItemIdentity(it);
      const stats = Object.entries(it.stats).map(([sk,v])=>fmtMod(sk, v)).join(' ');
      const extras = (typeof itemBonusSummary==='function') ? itemBonusSummary(it) : '';
      const itemNameHtml = (typeof itemDisplayNameHtml === 'function') ? itemDisplayNameHtml(it,{slotBadge:true}) : it.name;
      div.innerHTML = `<div class="label">${slotIconHtml} ${SLOT_INFO[k].label}</div>
        <div class="name ${it.cls}">${itemNameHtml}${extras}</div>
        <div class="stats">${itemLevelText(it)}${it.reqLvl?' · 等级'+it.reqLvl:''} · ${stats}</div>`;
      div.title = '点击查看详情/卸下';
    } else {
      div.innerHTML = `<div class="label">${slotIconHtml} ${SLOT_INFO[k].label}</div>
        <div class="muted" style="font-size:11px">空</div>`;
    }
    eg.appendChild(div);
  }
}

function renderInventory() {
  // 清理槽位无效的物品
  state.inventory = state.inventory.filter(it => SLOT_INFO[it.slot]);
  const cap = (typeof invCap === 'function') ? invCap() : 60;
  const cntEl = $('inv-count');
  cntEl.textContent = state.inventory.length;
  cntEl.style.color = state.inventory.length >= cap ? '#ef4444' : (state.inventory.length >= cap * 0.9 ? '#f59e0b' : '');
  const capEl = $('inv-cap'); if (capEl) capEl.textContent = cap;
  const expBtn = $('btn-expand-inv');
  if (expBtn && typeof invExpandCost === 'function') {
    const atMax = (typeof INV_CAP_MAX !== 'undefined') && cap >= INV_CAP_MAX;
    expBtn.textContent = atMax ? '🎒 已满级' : '🎒 扩容 ' + fmt(invExpandCost()) + '💰';
    expBtn.disabled = atMax;
  }

  // 按品质→等级排序: 传说>史诗>精良>优秀>普通, 同品质高等级优先
  const rarityOrder = ['legend','epic','rare','uncommon','common'];
  state.inventory.sort((a,b) => rarityOrder.indexOf(a.rarity) - rarityOrder.indexOf(b.rarity) || itemLevelOf(b) - itemLevelOf(a) || (b.reqLvl||0) - (a.reqLvl||0));

  // 高亮自动售卖按钮
  const asVal = state.autoSellRarity || 'off';
  ['off','common','uncommon','rare'].forEach(k => {
    const btn = document.getElementById('btn-as-' + k);
    if (btn) {
      btn.classList.toggle('active', asVal === k);
      if (asVal === k) { btn.style.background = 'var(--accent)'; btn.style.color = '#000'; btn.style.fontWeight = 'bold'; }
      else { btn.style.background = ''; btn.style.color = ''; btn.style.fontWeight = ''; }
    }
  });

  // 部位筛选下拉:首次构建选项 + 同步当前值
  const fsel = document.getElementById('inv-filter-slot');
  if (fsel) {
    if (!fsel.options.length) {
      const slots = (typeof SLOT_ORDER !== 'undefined') ? SLOT_ORDER : Object.keys(SLOT_INFO);
      fsel.innerHTML = '<option value="all">全部</option>' +
        slots.map(k => `<option value="${k}">${SLOT_INFO[k] ? SLOT_INFO[k].label : k}</option>`).join('');
    }
    if (fsel.value !== (_invFilterSlot || 'all')) fsel.value = _invFilterSlot || 'all';
  }

  // 品质筛选下拉
  const rsel = document.getElementById('inv-filter-rarity');
  if (rsel) {
    if (!rsel.options.length) {
      const rs = [['all', '全部'], ['legend', '传说'], ['epic', '史诗'], ['rare', '精良'], ['uncommon', '优秀'], ['common', '普通']];
      rsel.innerHTML = rs.map(([k, label]) => `<option value="${k}">${label}</option>`).join('');
    }
    if (rsel.value !== (_invFilterRarity || 'all')) rsel.value = _invFilterRarity || 'all';
  }

  const il = $('inv-list');
  il.innerHTML = '';
  const tip = $('compare-tip');

  let shown = 0;
  for (const it of state.inventory) {
    if (!SLOT_INFO[it.slot]) continue; // 跳过槽位无效的物品
    if (_invFilterSlot && _invFilterSlot !== 'all' && it.slot !== _invFilterSlot) continue;
    if (_invFilterRarity && _invFilterRarity !== 'all' && it.rarity !== _invFilterRarity) continue;
    shown++;
    if (typeof syncItemIdentity === 'function') syncItemIdentity(it);
    const equipped = state.equipped[it.slot];
    const _mainSet = (it._mainStats && it._mainStats.length) ? it._mainStats : [it._mainStat || (SLOT_INFO[it.slot] && SLOT_INFO[it.slot].mainStat)];
    const stats = Object.entries(it.stats).map(([k,v])=> _mainSet.includes(k) ? `<b style="color:#fde68a">${fmtMod(k, v)}</b>` : fmtMod(k, v)).join(' ');
    const row = document.createElement('div');
    row.className = 'inv-item ' + it.bcls + (it.locked ? ' locked' : '');
    row.dataset.id = it.id;
    const extras = (typeof itemBonusSummary==='function') ? itemBonusSummary(it) : '';
    const slotIconHtml = (typeof slotIcon === 'function') ? slotIcon(it.slot, 16, SLOT_INFO[it.slot].icon) : SLOT_INFO[it.slot].icon;
    const itemNameHtml = (typeof itemDisplayNameHtml === 'function') ? itemDisplayNameHtml(it,{slotBadge:true}) : it.name;
    row.innerHTML = `
      <div class="info">
        <div class="name ${it.cls}">${it.locked?'🔒 ':''}${slotIconHtml} ${itemNameHtml}${extras}</div>
        <div class="stats">${SLOT_INFO[it.slot].label} · ${itemLevelText(it)}${it.reqLvl?" · 等级"+it.reqLvl:""} · ${stats}</div>
      </div>
      <div class="btns">
        <button data-action="lock" data-id="${it.id}" title="${it.locked?'已锁定(点击解锁)':'锁定(防止出售)'}">${it.locked?'🔒':'🔓'}</button>
        <button data-action="detail" data-id="${it.id}" title="详情/词缀/宝石/附魔">🔍</button>
        <button class="primary" data-action="equip" data-id="${it.id}">装备</button>
        <button data-action="sell" data-id="${it.id}"${it.locked?' disabled title="已锁定"':''}>${it.sell}💰</button>
      </div>`;

    const showCompare = e => {
      const diff = calcCompare(it, equipped);
      const newNameHtml = (typeof itemDisplayNameHtml === 'function') ? itemDisplayNameHtml(it,{slotBadge:true}) : it.name;
      const oldNameHtml = equipped ? ((typeof itemDisplayNameHtml === 'function') ? itemDisplayNameHtml(equipped,{slotBadge:true}) : equipped.name) : '';
      tip.querySelector('.compare-head').innerHTML = `
        <div>${slotIconHtml} ${SLOT_INFO[it.slot].label} 对比</div>
        <div class="name ${it.cls}" style="font-size:11px">🆕 ${newNameHtml}</div>
        ${equipped ? `<div class="name ${equipped.cls}" style="font-size:11px">📌 ${oldNameHtml}</div>` : '<div class="muted" style="font-size:11px">📌 当前栏位为空</div>'}
      `;
      tip.querySelector('.compare-body').innerHTML = diff;
      tip.style.display = 'block';
      positionTip(tip, e);
    };
    row.addEventListener('mouseenter', e => { if (!tooltipHoverEnabled()) return; showCompare(e); });
    row.addEventListener('mouseleave', () => { if (!tooltipHoverEnabled()) return; if (!_tipPinned) tip.style.display = 'none'; });
    row.addEventListener('mousemove', e => { if (!tooltipHoverEnabled()) return; positionTip(tip, e); });
    addTouchPin(row, showCompare);

    il.appendChild(row);
  }
  if (shown === 0) {
    const empty = document.createElement('div');
    empty.className = 'muted';
    empty.style.cssText = 'padding:12px;text-align:center;font-size:12px';
    empty.textContent = state.inventory.length ? '没有符合筛选条件的装备(可切换筛选)' : '背包是空的';
    il.appendChild(empty);
  }
}

function calcCompare(newItem, oldItem) {
  const suf = (k) => isPercentStat(k) ? '%' : '';
  if (!oldItem) {
    let html = '<div class="muted" style="margin-bottom:4px">当前栏位为空,推荐装备</div>';
    for (const [k, v] of Object.entries(newItem.stats)) {
      html += `<div class="compare-up">${fmtStatName(k)}: +${v}${suf(k)}</div>`;
    }
    return html;
  }
  const allKeys = new Set([...Object.keys(newItem.stats), ...Object.keys(oldItem.stats)]);
  let html = '';
  for (const k of allKeys) {
    const nv = newItem.stats[k] || 0;
    const ov = oldItem.stats[k] || 0;
    const diff = nv - ov;
    const label = fmtStatName(k);
    const sf = suf(k);
    if (diff > 0) {
      html += `<div class="compare-up">${label} +${diff}${sf}</div>`;
    } else if (diff < 0) {
      html += `<div class="compare-down">${label} ${diff}${sf}</div>`;
    } else {
      html += `<div class="compare-same">${label} =</div>`;
    }
  }
  if (!html) html = '<div class="muted">无可比属性</div>';
  return html;
}

function scaleLootStats(stats, rarityKey, power) {
  const rarity = RARITY.find(r=>r.key===rarityKey);
  const mult = rarity ? rarity.mult : 1;
  const baseVal = {
    atk:2+power*0.8, def:1+power*0.5, hp:8+power*4, crit:1+power*0.05,
    critd:5+power*0.4, reg:1+power*0.1, str:1+power*0.4, agi:1+power*0.4,
    int:1+power*0.4, spi:1+power*0.3, sta:1+power*0.4,
    leech:0.5+power*0.04, vers:0.5+power*0.04, mastery:1+power*0.08,
  };
  const result = {};
  for (const [k, v] of Object.entries(stats)) {
    const bv = baseVal[k] || 1;
    result[k] = Math.max(1, Math.floor(bv * 0.3 * v * mult));
  }
  return result;
}

function showLootTip(e, items, title) {
  const tip = $('compare-tip');
  let html = `<div style="font-weight:bold;margin-bottom:4px">${title||'掉落预览'}</div>`;
  if (!items || items.length === 0) {
    html += '<div class="muted">无专属掉落</div>';
  } else {
    for (const it of items) {
      const r = RARITY.find(r=>r.key===it.rarity);
      const epicBadge = (typeof itemEpicRaidBadge === 'function') ? itemEpicRaidBadge(it, true) : '';
      if (typeof syncItemIdentity === 'function') syncItemIdentity(it);
      const itemNameHtml = (typeof itemDisplayNameHtml === 'function') ? itemDisplayNameHtml(it,{slotBadge:true}) : it.name;
      const ilvlTxt = itemLevelOf(it) > 0 ? itemLevelText(it) + ' · ' : '';
      html += `<div class="${r?.cls||''}" style="font-size:11px;margin:1px 0">${itemNameHtml}${epicBadge} <span style="opacity:.6">${it.slot&&SLOT_INFO[it.slot]?SLOT_INFO[it.slot].label+' · ':''}${ilvlTxt}${(it.stats?Object.entries(it.stats).map(([k,v])=>fmtMod(k, v)).join(' '):'')}</span></div>`;
    }
  }
  tip.querySelector('.compare-head').innerHTML = html;
  tip.querySelector('.compare-body').innerHTML = '';
  tip.style.display = 'block';
  positionTip(tip, e);
}
function hideLootTip() { if (!_tipPinned) $('compare-tip').style.display = 'none'; }

function positionTip(tip, e) {
  const mobile = typeof isMobileLayout === 'function' ? isMobileLayout() : (typeof window !== 'undefined' && window.innerWidth <= 768);
  if (mobile) {
    tip.classList.add('mobile-tip');
    tip.style.left = '8px';
    tip.style.top = 'auto';
    tip.style.bottom = `calc(8px + env(safe-area-inset-bottom, 0px))`;
    if (!tip.dataset.mobileOpened) {
      tip.scrollTop = 0;
      tip.dataset.mobileOpened = '1';
    }
    return;
  }
  tip.classList.remove('mobile-tip');
  tip.style.bottom = '';
  delete tip.dataset.mobileOpened;
  let x = e.clientX + 16;
  let y = e.clientY - 10;
  const tipW = tip.offsetWidth || 290;
  if (x + tipW + 10 > window.innerWidth) {
    x = Math.max(8, e.clientX - tipW - 16);
  }
  if (y + tip.offsetHeight > window.innerHeight) {
    y = window.innerHeight - tip.offsetHeight - 10;
  }
  if (y < 8) y = 8;
  tip.style.left = x + 'px';
  tip.style.top = y + 'px';
}

function renderShop() {
  const c = getCls();
  const primary = c ? c.attackAttr : 'str';
  const primaryName = fmtStatName(primary);
  // 金币兑换钻石:价格随进度提高,让新手也买得起
  const _prog = (typeof playerProgressLevel === 'function') ? playerProgressLevel() : (state?.hero?.lvl || 1);
  const gemPrice = 4000 * Math.max(1, Math.ceil(_prog / 10));
  const gemOffers = [1, 10].map(n => ({ gem:GEM_EXCHANGE_AMOUNT * n, price:n === 1 ? gemPrice : Math.round(gemPrice * n * 0.85) }));
  $('shop-list').innerHTML = `
    <div style="margin-bottom:12px;padding:10px;background:var(--panel-2);border-radius:8px;border:1px solid var(--gold)">
      <div style="font-weight:bold;margin-bottom:4px">💎 金币兑换钻石</div>
      <div class="muted" style="margin-bottom:6px">抽随从 ${COMPANION_DRAW_GEM}💎 · 冷却中立即再战 ${CD_SKIP_GEM}💎 · 进入大秘境 ${CD_SKIP_GEM}💎</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        ${gemOffers.map(o => `<button class="gold" data-action="buygem" data-amount="${o.gem}" data-price="${o.price}" ${state.gold < o.price ? 'disabled' : ''}>${o.gem}💎 — ${fmt(o.price)}💰</button>`).join('')}
      </div>
    </div>
    <div class="muted" style="margin-bottom:8px">📊 升级时全属性自动+1 · 装备和天赋为主要成长途径</div>
    <div class="shop-item"><b>💪 力量</b>
      <div class="muted">每点: 攻击力 +${primary==='str'?'1.5':'0'} · ${primary==='str'?'<span style="color:var(--accent)">当前职业主属性</span>':'战士/圣骑士主属性'}</div>
    </div>
    <div class="shop-item"><b>🏃 敏捷</b>
      <div class="muted">每点: 暴击率 +0.05% · 攻击力 +${primary==='agi'?'1.5':'0'}${primary==='agi'?' <span style="color:var(--accent)">（主属性）</span>':''}<br>盗贼/猎人/德鲁伊主属性</div>
    </div>
    <div class="shop-item"><b>📚 智力</b>
      <div class="muted">每点: 法力上限 +5 · 攻击力 +${primary==='int'?'1.5':'0'}${primary==='int'?' <span style="color:var(--accent)">（主属性）</span>':''}<br>法师/牧师/萨满/术士主属性</div>
    </div>
    <div class="shop-item"><b>🕯️ 精神</b>
      <div class="muted">每点: 生命回复 +0.2/秒 · 法力回复 +0.3/秒<br>影响战斗中资源续航</div>
    </div>
    <div class="shop-item"><b>❤️ 耐力</b>
      <div class="muted">每点: 生命上限 +10 · 防御 +0.3<br>全职业通用生存属性</div>
    </div>
    <div class="muted" style="margin-top:8px">🎯 <b>当前主属性: ${primaryName}</b> — 每点主属性提供 1.5 攻击力</div>
    ${renderSourceTable()}
  `;
}

/* ---------- 属性来源明细表(成长指南) ---------- */
function renderSourceTable() {
  const srcs = state._statSources;
  if (!srcs) return '<div class="muted" style="margin-top:12px">暂无来源数据</div>';
  const sourceOrder = ['天赋','成就','觉醒','生活','神器','坐骑','竞技场','被动','随从','装备','词缀','宝石','附魔','副本印记','套装'];
  const statCols = [
    {key:'atkPct', label:'攻击%', fmt:v => '+' + v.toFixed(1) + '%'},
    {key:'hpPct',  label:'生命%', fmt:v => '+' + v.toFixed(1) + '%'},
    {key:'defPct', label:'防御%', fmt:v => '+' + v.toFixed(1) + '%'},
    {key:'spdPct', label:'攻速%', fmt:v => '+' + v.toFixed(1) + '%'},
    {key:'critdPct', label:'暴伤%', fmt:v => '+' + v.toFixed(0) + '%'},
    {key:'crit', label:'暴击', fmt:v => '+' + v.toFixed(1)},
    {key:'leech', label:'吸血', fmt:v => '+' + v.toFixed(1)},
    {key:'vers', label:'全能', fmt:v => '+' + v.toFixed(1)},
    {key:'mastery', label:'精通', fmt:v => '+' + v.toFixed(1)},
    {key:'haste', label:'极速', fmt:v => '+' + v.toFixed(1)},
    {key:'regFlat', label:'回复', fmt:v => '+' + v.toFixed(0)},
    {key:'extraAtk', label:'额外攻击', fmt:v => '+' + v.toFixed(1) + '%'},
  ];
  // 收集哪些列有数据
  const activeCols = statCols.filter(col => {
    for (const src of sourceOrder) if (srcs[src] && (srcs[src][col.key] || 0) !== 0) return true;
    return (srcs._total && (srcs._total[col.key] || 0) !== 0);
  });
  if (activeCols.length === 0) return '';
  let html = `<details class="src-panel"><summary class="src-panel-title">📊 属性来源明细 <span class="muted">(共${activeCols.length}项, 点击展开)</span></summary>`;
  html += '<div class="src-scroll"><table class="src-table"><thead><tr><th>来源</th>';
  for (const col of activeCols) html += `<th>${col.label}</th>`;
  html += '</tr></thead><tbody>';
  for (const srcName of sourceOrder) {
    const d = srcs[srcName];
    if (!d) continue;
    // 检查是否有任何有效值
    let hasVal = false;
    for (const col of activeCols) { if ((d[col.key] || 0) !== 0) { hasVal = true; break; } }
    if (!hasVal) continue;
    html += `<tr><td class="src-name">${srcName}</td>`;
    for (const col of activeCols) {
      const v = d[col.key] || 0;
      html += `<td class="${v>0?'pos':v<0?'neg':''}">${v!==0?col.fmt(v):'—'}</td>`;
    }
    html += '</tr>';
  }
  // 合计行
  const total = srcs._total;
  if (total) {
    html += '<tr class="src-total"><td>合计</td>';
    for (const col of activeCols) {
      const v = total[col.key] || 0;
      html += `<td class="${v>0?'pos':v<0?'neg':''}">${v!==0?col.fmt(v):'—'}</td>`;
    }
    html += '</tr>';
  }
  html += '</tbody></table></div></details>';
  return html;
}
