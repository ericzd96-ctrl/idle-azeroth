/* render/battle_fx.js — 顶栏数值、技能链、伤害统计摘要与战斗建议 */
/* =========================================================
   render.js — 选择性渲染(只重建脏面板),修复按钮点不响应
   ----------------------------------------------------------
   核心思路:
   1) 动作触发 markDirty('xxx'),loop 中只重建该面板
   2) 战斗血条/数字直接更新 textContent / style.width,不重建 DOM
   3) BOSS/副本 冷却 通过查找已有元素直接更新文本,不整列表重建
   ========================================================= */

/* ---------- 每帧轻量更新(不重建 DOM) ---------- */
let attrTips = {};

/* ---------- 触屏 Tooltip 固定/取消 ---------- */
let _tipPinned = false;
let _tipPinnedOwner = null;

function tooltipTapMode() {
  if (typeof window === 'undefined') return false;
  if (typeof isMobileLayout === 'function' && isMobileLayout()) return true;
  try {
    return !window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  } catch (_) {
    return window.innerWidth <= 920;
  }
}

function tooltipHoverEnabled() {
  return !tooltipTapMode();
}

function classSkillEntriesSorted(cls) {
  const entries = Object.entries((cls && cls.skills) || {});
  if (typeof classSkillEntriesForCurrentSpec === 'function') return classSkillEntriesForCurrentSpec(cls);
  const order = new Map(entries.map(([key], idx) => [key, idx]));
  return entries.sort((a, b) => {
    const sa = a[1] || {}, sb = b[1] || {};
    const la = Number.isFinite(sa.unlockLvl) ? sa.unlockLvl : 9999;
    const lb = Number.isFinite(sb.unlockLvl) ? sb.unlockLvl : 9999;
    if (la !== lb) return la - lb;
    return (order.get(a[0]) || 0) - (order.get(b[0]) || 0);
  });
}

function hpWithShieldText(hp, hpMax, shield) {
  const base = `${fmt(Math.max(0, hp))}/${fmt(hpMax)}`;
  return shield > 0 ? `${base} +${fmt(shield)}盾` : base;
}

function unpinTip() {
  _tipPinned = false;
  _tipPinnedOwner = null;
  const tip = document.getElementById('compare-tip');
  if (tip) {
    tip.style.display = 'none';
    tip.classList.remove('mobile-tip');
    tip.style.bottom = '';
    delete tip.dataset.mobileOpened;
  }
}

function addTouchPin(el, showFn) {
  el.addEventListener('click', e => {
    if (e.target && e.target.closest && e.target.closest('button,select,input,textarea,a,label,[data-action],[data-modal-close]')) {
      return;
    }
    e.stopPropagation();
    if (_tipPinned && _tipPinnedOwner === el) {
      unpinTip();
    } else {
      if (_tipPinned) unpinTip();
      showFn(e);
      _tipPinned = true;
      _tipPinnedOwner = el;
    }
  });
}

function buildInlineTipHeadHtml(name, icon, fallbackIcon, desc, color, meta) {
  const safeName = tipAttrText(name || '机制');
  const safeDesc = tipAttrText(desc || '暂无机制说明');
  const safeMeta = tipAttrText(meta || '');
  const safeColor = tipAttrText(color || '#f8fafc');
  const iconHtml = symbolIconHtml(icon || '⚙️', 14, safeName, fallbackIcon || 'achievement_boss_illidan');
  return `<div style="font-size:12px;font-weight:700;color:${safeColor}">${iconHtml} ${safeName}${safeMeta ? ` <span style="font-size:10px;color:#cbd5e1">${safeMeta}</span>` : ''}</div><div class="muted" style="margin-top:4px;line-height:1.55">${safeDesc}</div>`;
}

function bindInlineTipElements(root) {
  const scope = root && root.querySelectorAll ? root : document;
  scope.querySelectorAll('[data-inline-tip-name]').forEach(el => {
    if (el.dataset.inlineTipBound === '1') return;
    el.dataset.inlineTipBound = '1';
    const showTip = e => {
      const tip = $('compare-tip');
      if (!tip) return;
      tip.querySelector('.compare-head').innerHTML = buildInlineTipHeadHtml(
        el.dataset.inlineTipName,
        el.dataset.inlineTipIcon,
        el.dataset.inlineTipFallback,
        el.dataset.inlineTipDesc,
        el.dataset.inlineTipColor,
        el.dataset.inlineTipMeta
      );
      tip.querySelector('.compare-body').innerHTML = '';
      tip.style.display = 'block';
      positionTip(tip, e);
    };
    el.addEventListener('mouseenter', e => { if (!tooltipHoverEnabled()) return; showTip(e); });
    el.addEventListener('mouseleave', () => { if (!tooltipHoverEnabled()) return; if (!_tipPinned) $('compare-tip').style.display = 'none'; });
    el.addEventListener('mousemove', e => { if (!tooltipHoverEnabled()) return; positionTip($('compare-tip'), e); });
    addTouchPin(el, showTip);
  });
}

function setupAttrHover() {
  document.querySelectorAll('.attr-cell').forEach(cell => {
    const showFn = e => {
      const vEl = cell.querySelector('.v');
      const key = vEl ? vEl.id.replace('a-','') : null;
      const html = attrTips[key];
      if (!html) return;
      const tip = $('compare-tip');
      tip.querySelector('.compare-head').innerHTML = html;
      tip.querySelector('.compare-body').innerHTML = '';
      tip.style.display = 'block';
      positionTip(tip, e);
    };
    cell.addEventListener('mouseenter', e => { if (!tooltipHoverEnabled()) return; showFn(e); });
    cell.addEventListener('mouseleave', () => { if (!tooltipHoverEnabled()) return; if (!_tipPinned) { $('compare-tip').style.display = 'none'; } });
    cell.addEventListener('mousemove', e => { if (!tooltipHoverEnabled()) return; positionTip($('compare-tip'), e); });
    addTouchPin(cell, showFn);
  });
}
/* 竖排敌人列表:仅在敌群构成/焦点变化时重建 DOM(避免每帧重建破坏 hover/点击),
   每帧只更新血条宽度与数字。焦点行带 legacy id(mon-emoji/mon-name/b-mhp/t-mhp)供 showFloat 锚定。 */
let _monListSig = '';
let skillDragging = false;   // 技能栏拖拽排序进行中(由 main.js 设置),期间不重建技能栏
let _hNameLastSig = '';       // 英雄名签名, 避免每帧 innerHTML
let _lastZoneSig = '';        // 关卡信息签名, 避免每帧 innerHTML
     // 增益条结构签名(不含倒计时),变化才重建 DOM
let _lastMonListPaint = 0;
let _lastBuffBarPaint = 0;
let _lastDmgMeterPaint = 0;
let _invFilterSlot = 'all';   // 背包部位筛选
let _invFilterRarity = 'all'; // 背包品质筛选
   // 峰值秒伤采样基线
let _navBadgePaint = 0, _expLivePaint = 0; // 导航红点 / 远征实时刷新节流
const _headerResourceLast = {};

function setHeaderResourceText(id, key, value) {
  const el = $(id);
  if (!el) return;
  const next = Math.floor(value || 0);
  const prev = _headerResourceLast[key];
  el.textContent = fmt(next);
  if (prev === undefined) {
    _headerResourceLast[key] = next;
    return;
  }
  if (prev === next) return;
  _headerResourceLast[key] = next;
  const host = el.closest('.head-stats > span, .head-stats .pill') || el.parentElement;
  if (!host) return;
  const gain = next > prev;
  const cls = gain ? 'currency-gain' : 'currency-spend';
  host.classList.remove('currency-gain', 'currency-spend');
  void host.offsetWidth;
  host.classList.add(cls);
  const delta = document.createElement('em');
  delta.className = 'currency-delta ' + (gain ? 'gain' : 'spend');
  delta.textContent = (gain ? '+' : '') + fmt(next - prev);
  host.appendChild(delta);
  setTimeout(() => {
    host.classList.remove(cls);
    delta.remove();
  }, 920);
}

function updateNavBadges() {
  const now = Date.now();
  if (now - _navBadgePaint < 1500) return;
  _navBadgePaint = now;
  const campTab = document.querySelector('.tab[data-tab="stronghold"]');
  if (campTab) campTab.classList.toggle('has-badge', expeditionStorageFull());
  const questsTab = document.querySelector('.tab[data-tab="quests"]');
  if (questsTab) {
    questsTab.classList.toggle('has-badge', questHasClaimable() || vaultHasReward() || zoneBountyHasClaimable());
  }
  const paragonTab = document.querySelector('.tab[data-tab="paragon"]');
  if (paragonTab) {
    paragonTab.classList.toggle('has-badge', (typeof paragonHasPoints === 'function') && paragonHasPoints());
  }
  if (typeof syncNavGroups === 'function') syncNavGroups();   // 红点汇总到一级入口
  // 目标引导 / 今日事务:地图页可见时一并刷新
  const mapPanel = document.getElementById('tab-map');
  if (mapPanel && mapPanel.classList.contains('active')) {
    if (typeof renderCampaign === 'function') renderCampaign();
    if (typeof renderNextGoals === 'function') renderNextGoals();
    if (typeof renderDailyHub === 'function') renderDailyHub();
  }
}

/* 营地页可见时,每 ~2s 重渲染让储备数字滚动 */
function expeditionLiveTick() {
  const panel = document.getElementById('tab-stronghold');
  if (!panel || !panel.classList.contains('active')) return;
  const now = Date.now();
  if (now - _expLivePaint < 2000) return;
  _expLivePaint = now;
  if (typeof renderStronghold === 'function') renderStronghold();
}
/* 当前职业的 buff 元信息(key→{icon,name,desc,dr}),从技能定义构建 */
function buffMetaForClass() {
  const c = getCls(); const map = {};
  if (c) for (const [, sk] of classSkillEntriesSorted(c)) {
    if (sk.type === 'buff' && sk.buff) map[sk.buff] = { icon: sk.icon, name: sk.name, desc: sk.desc || '', dr: !!(typeof BUFF_FX==='object' && BUFF_FX[sk.buff] && BUFF_FX[sk.buff].dr) };
  }
  return map;
}
const INTERNAL_MONSTER_DOT_PREFIXES = [
  'elementReaction:', 'skillEcho:', 'skillMark:', 'skillWeave:', 'skillRhythm:',
  'skillControl:', 'skillWeakness:', 'skillPrep:', 'skillOverload:', 'skillResource:',
  'skillHarvest:', 'skillPact:', 'skillField:', 'skillCharge:', 'skillRune:',
  'specStance:', 'specCore:', 'specProc:', 'specReaction:', 'specTactic:'
];
const INTERNAL_MONSTER_DOT_SOURCES = new Set([
  'skillReaction', 'skillEcho', 'skillMark', 'skillWeave', 'skillRhythm', 'skillControl',
  'skillWeakness', 'skillPrep', 'skillOverload', 'skillResource', 'skillHarvest',
  'skillPact', 'skillField', 'skillCharge', 'skillRune', 'specStance', 'specCore',
  'specProc', 'specReaction'
]);
function isMainMonsterDot(dot) {
  if (!dot) return false;
  const key = String(dot.key || '');
  const source = String(dot.source || '');
  if (INTERNAL_MONSTER_DOT_PREFIXES.some(prefix => key.startsWith(prefix))) return false;
  if (INTERNAL_MONSTER_DOT_SOURCES.has(source)) return false;
  return true;
}
function mainMonsterDots(mon, now) {
  if (typeof getMonsterDots !== 'function') return [];
  return getMonsterDots(mon, now).filter(isMainMonsterDot);
}
