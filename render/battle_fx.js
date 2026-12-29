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
let _buffBarStruct = '';     // 增益条结构签名(不含倒计时),变化才重建 DOM
let _lastMonListPaint = 0;
let _lastBuffBarPaint = 0;
let _lastDmgMeterPaint = 0;
let _invFilterSlot = 'all';   // 背包部位筛选
let _invFilterRarity = 'all'; // 背包品质筛选
let _dmSampleTotal = 0, _dmSampleTs = 0;   // 峰值秒伤采样基线
let _dmDpsTrendValue = 0, _dmDpsTrendTs = 0, _dmDpsTrendDir = 'stable', _dmDpsTrendPct = 0;
let _dmRecentSkillSig = '';
let _stageSkillChainSig = '';
let _dmCombatSummarySig = '';
let _dmSkillFxGuideSig = '';
let _dmCastKitSig = '';
let _dmTacticsSig = '';
let _dmCombatTempoSig = '';
let _dmCombatHeatSig = '';
let _combatNextActionSig = '';
let _navBadgePaint = 0, _expLivePaint = 0; // 导航红点 / 远征实时刷新节流
const _headerResourceLast = {};
const _resourceBarLast = { value:null, max:null, key:'' };
const _hpBarLast = {};
function combatSchoolShortName(school) {
  return ({
    fire:'火焰',
    frost:'冰霜',
    arcane:'奥术',
    nature:'自然',
    shadow:'暗影',
    holy:'神圣',
    physical:'物理',
    heal:'治疗',
    shield:'护盾'
  })[school] || '技能';
}
function combatSkillFxGuideMeta(school) {
  return ({
    fire:{ text:'红橙爆点', title:'火焰技能:红橙轨迹和爆点,通常代表爆发、灼烧或燃烧类伤害。' },
    frost:{ text:'冰蓝碎光', title:'冰霜技能:冰蓝轨迹和棱形爆点,常见于减速、冻结和冰霜伤害。' },
    arcane:{ text:'奥紫符光', title:'奥术技能:紫色轨迹和符文爆点,常见于法力、时间、星辰和相位效果。' },
    nature:{ text:'自然绿光', title:'自然技能:绿色轨迹和叶形爆点,常见于闪电、大地、毒素和自然法术。' },
    shadow:{ text:'暗紫黑焰', title:'暗影技能:暗紫爆点,常见于虚空、死亡、恐惧、腐蚀和高危首领技能。' },
    holy:{ text:'圣金闪光', title:'神圣技能:金色闪光,常见于圣光、审判、祝福和制裁效果。' },
    physical:{ text:'银白斩线', title:'物理技能:银白轨迹,常见于射击、斩击、猛击、冲锋和武器攻击。' },
    heal:{ text:'绿色抬血', title:'治疗技能:绿色反馈,表示主角或随从获得生命恢复。' },
    shield:{ text:'蓝色护盾', title:'护盾技能:蓝色反馈,表示护盾、防护、壁垒或守护效果。' }
  })[school] || { text:'技能反馈', title:'技能释放时会出现起手光、轨迹和命中爆点。' };
}
function escapeDmgMeterText(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
    '&':'&amp;',
    '<':'&lt;',
    '>':'&gt;',
    '"':'&quot;',
    "'":'&#39;'
  }[ch]));
}

function combatRecentSkillEffectText(item) {
  const type = String(item?.type || 'skill');
  const status = String(item?.status || '').trim();
  const hits = item?.hits || 0;
  const target = item?.target || '';
  if (status) return status;
  if (type === 'heal') return target && target !== '自身' ? `回复${target}` : '回复';
  if (type === 'shield') return target && target !== '自身' ? `护住${target}` : '护盾';
  if (type === 'buff') return '增益';
  if (type === 'summon') return '召唤';
  if (type === 'danger') return hits > 1 ? `压制x${hits}` : '高危';
  if (hits > 1) return `命中x${hits}`;
  if (hits === 1) return target ? `命中${target}` : '命中';
  return '起手';
}
function combatRecentSkillHitText(item) {
  const hits = item?.hits || 0;
  if (hits > 1) return `x${hits}`;
  if (hits === 1 && item?.target) return '命中';
  return '';
}
function combatRecentSkillAmountMeta(item) {
  const damage = Math.floor(item?.damage || 0);
  const heal = Math.floor(item?.heal || 0);
  const shield = Math.floor(item?.shield || 0);
  const taken = Math.floor(item?.taken || 0);
  if (heal > 0) return { kind:'heal', short:'+' + fmt(heal), label:'治疗 ' + fmt(heal), title:'累计治疗 ' + fmt(heal) };
  if (shield > 0) return { kind:'shield', short:'+' + fmt(shield), label:'护盾 ' + fmt(shield), title:'累计护盾 ' + fmt(shield) };
  if (damage > 0) {
    const bossHit = item?.actor === 'boss' || taken > 0;
    const sourceText = item?.actor === 'boss' ? '首领技能' : '敌方技能';
    return {
      kind:bossHit ? 'taken' : 'damage',
      short:(bossHit ? '-' : '') + fmt(damage),
      label:(bossHit ? '造成承伤 ' : '伤害 ') + fmt(damage),
      title:(bossHit ? sourceText + '累计命中 ' : '累计伤害 ') + fmt(damage)
    };
  }
  return null;
}
function combatRecentSkillDetailText(item) {
  const amount = combatRecentSkillAmountMeta(item);
  const max = Math.floor(item?.maxAmount || 0);
  const crits = item?.crits || 0;
  const parts = [];
  if (amount) parts.push(amount.title);
  if (max > 0) parts.push('最高一跳 ' + fmt(max));
  if (crits > 0) parts.push('暴击 ' + crits + ' 次');
  return parts.join(', ');
}
function combatRecentSkillTags(item, list, now, idx) {
  const tags = [];
  const pushTag = (key, text, title) => {
    if (!key || tags.some(t => t.key === key)) return;
    tags.push({ key, text, title });
  };
  const actor = String(item?.actor || 'hero');
  const school = String(item?.school || 'physical');
  const type = String(item?.type || 'skill');
  const hits = item?.hits || 0;
  const crits = item?.crits || 0;
  const target = String(item?.target || '');
  const status = String(item?.status || '');
  const policy = String(item?.interruptPolicy || '');
  const danger = actor === 'boss' && (type === 'danger' || item?.threat === 'high' || item?.threat === 'extreme' || item?.empowered);
  if (danger) pushTag('danger', item?.empowered ? '灭团' : '高危', '首领危险技能,优先打断、减伤或治疗');
  if (actor === 'boss' && policy) {
    if (policy === 'none') pushTag('immune', '不可断', '这类首领技能不能打断,需要用治疗、护盾或减伤处理');
    else if (policy === 'hard' || item?.empowered) pushTag('interrupt', '必断', '高价值读条,优先保留打断技能');
    else if (policy === 'soft') pushTag('interrupt', '可断', '打断能降低后续压力,但可能仍有余波');
  }
  if ((type === 'heal' || (item?.heal || 0) > 0) && ((item?.heal || 0) > 0 || (item?.maxAmount || 0) > 0)) {
    pushTag('rescue', /主角|英雄|随从/.test(target) ? '抬血' : '救场', '治疗技能刚刚生效');
  } else if ((type === 'shield' || (item?.shield || 0) > 0) && ((item?.shield || 0) > 0 || (item?.maxAmount || 0) > 0)) {
    pushTag('guard', '护住', '护盾或防护技能刚刚生效');
  }
  if (idx === 0) {
    const chain = (list || []).filter(x => x && x.actor === actor && x.school === school && now - (x.ts || 0) < 3200).length;
    if (chain >= 2) pushTag('chain', `连动x${chain}`, `最近 ${combatSchoolShortName(school)} 技能连续触发 ${chain} 次`);
  }
  if (item?.aoe || hits >= 3 || target.includes('+') || /全体|多目标|持续伤害/.test(target)) pushTag('aoe', 'AOE', '命中多个目标或造成群体效果');
  if (/眩晕|沉默|恐惧|冻结|缴械|减速|控场/.test(status)) pushTag('control', '控场', '这次技能附带控制或压制效果');
  if (/易伤|易爆|破绽/.test(status)) pushTag('vuln', '易伤', '目标受到增伤类状态影响');
  if (/持续|流血|中毒|灼烧|凋零|瘟疫|腐蚀|炸弹|吸取/.test(status)) pushTag('dot', '持续', '这次技能带持续伤害或后续结算');
  if (actor === 'companion' && ((item?.damage || 0) > 0 || (item?.heal || 0) > 0 || (item?.shield || 0) > 0)) pushTag('companion', '随从技', '随从正在贡献有效技能');
  if (crits > 0) pushTag('crit', `暴击x${crits}`, `本次技能暴击 ${crits} 次`);
  return tags.slice(0, 4);
}
function combatRecentSkillTargetText(item) {
  const target = String(item?.target || '').trim();
  const hits = item?.hits || 0;
  if (!target && hits <= 0) return '';
  if (!target) return hits > 1 ? '多目标' : '目标';
  if (target.includes('+') || /全体|持续伤害/.test(target)) return `→${target.length > 5 ? '多目标' : target}`;
  if (/英雄|主角|你/.test(target)) return '→主角';
  if (/随从/.test(target)) return '→随从';
  if (/召唤/.test(target)) return '→召唤';
  if (/自身/.test(target)) return '自身';
  if (/敌人|目标/.test(target)) return '→敌人';
  return `→${target.slice(0, 5)}`;
}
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
function updateResourceBarFeedback(cls, value, max) {
  const wrap = $('b-mp-wrap');
  if (!wrap || !cls) return;
  const next = Math.floor(value || 0);
  const nextMax = Math.max(1, Math.floor(max || 0));
  const key = cls.resKey || 'mp';
  const reset = _resourceBarLast.value == null || _resourceBarLast.max !== nextMax || _resourceBarLast.key !== key;
  if (reset) {
    _resourceBarLast.value = next;
    _resourceBarLast.max = nextMax;
    _resourceBarLast.key = key;
    return;
  }
  const delta = next - _resourceBarLast.value;
  _resourceBarLast.value = next;
  if (!delta) return;
  const gain = delta > 0;
  const em = document.createElement('em');
  em.className = 'resource-bar-delta ' + (gain ? 'gain' : 'spend') + ' ' + key;
  em.textContent = (gain ? '+' : '') + fmt(delta);
  wrap.appendChild(em);
  while (wrap.querySelectorAll('.resource-bar-delta').length > 3) {
    wrap.querySelector('.resource-bar-delta')?.remove();
  }
  setTimeout(() => em.remove(), gain ? 820 : 700);
}
function updateHpBarFeedback(key, fillEl, value, max, opts) {
  if (!key || !fillEl) return;
  const wrap = fillEl.closest?.('.bar');
  if (!wrap) return;
  const nextMax = Math.max(1, Math.floor(max || 0));
  const next = Math.max(0, Math.min(nextMax, Math.floor(value || 0)));
  const prev = _hpBarLast[key];
  if (!prev || prev.max !== nextMax || opts?.reset || next <= 0 || prev.value <= 0) {
    _hpBarLast[key] = { value:next, max:nextMax };
    return;
  }
  const delta = next - prev.value;
  _hpBarLast[key] = { value:next, max:nextMax };
  const threshold = opts?.threshold || Math.max(1, Math.floor(nextMax * 0.006));
  if (!delta || Math.abs(delta) < threshold) return;
  const gain = delta > 0;
  const cls = gain ? 'bar-gain-flash' : 'bar-loss-flash';
  wrap.classList.remove('bar-gain-flash', 'bar-loss-flash');
  void wrap.offsetWidth;
  wrap.classList.add(cls);
  const em = document.createElement('em');
  em.className = 'hp-bar-delta ' + (gain ? 'gain' : 'loss') + (opts?.side ? ' ' + opts.side : '');
  em.textContent = (gain ? '+' : '-') + fmt(Math.abs(delta));
  wrap.appendChild(em);
  while (wrap.querySelectorAll('.hp-bar-delta').length > 3) {
    wrap.querySelector('.hp-bar-delta')?.remove();
  }
  setTimeout(() => {
    wrap.classList.remove(cls);
    em.remove();
  }, gain ? 900 : 760);
}
function dmgMeterTrendMeta(dps, total) {
  const now = Date.now();
  if (!total || dps <= 0) {
    _dmDpsTrendValue = 0;
    _dmDpsTrendTs = 0;
    _dmDpsTrendDir = 'stable';
    _dmDpsTrendPct = 0;
    return { dir:'stable', icon:'', label:'', title:'暂无伤害数据' };
  }
  if (!_dmDpsTrendTs || !_dmDpsTrendValue) {
    _dmDpsTrendValue = dps;
    _dmDpsTrendTs = now;
    return { dir:'stable', icon:'→', label:'稳定', title:'正在建立秒伤趋势' };
  }
  if (now - _dmDpsTrendTs >= 1200) {
    const prev = Math.max(1, _dmDpsTrendValue);
    const pct = (dps - prev) / prev;
    _dmDpsTrendDir = pct > 0.08 ? 'up' : (pct < -0.08 ? 'down' : 'stable');
    _dmDpsTrendPct = Math.round(Math.abs(pct) * 100);
    _dmDpsTrendValue = dps;
    _dmDpsTrendTs = now;
  }
  if (_dmDpsTrendDir === 'up') return { dir:'up', icon:'▲', label:`+${_dmDpsTrendPct}%`, title:`秒伤上升 ${_dmDpsTrendPct}%` };
  if (_dmDpsTrendDir === 'down') return { dir:'down', icon:'▼', label:`-${_dmDpsTrendPct}%`, title:`秒伤下降 ${_dmDpsTrendPct}%` };
  return { dir:'stable', icon:'→', label:'稳定', title:'秒伤基本稳定' };
}
function incomingPressureSource(ds) {
  if (!ds) return null;
  const combined = {};
  const addMap = (map, prefix) => {
    for (const [raw, amount] of Object.entries(map || {})) {
      const name = String(raw || '').trim();
      const value = Math.max(0, amount || 0);
      if (!name || value <= 0) continue;
      const key = `${prefix}${name}`;
      combined[key] = (combined[key] || 0) + value;
    }
  };
  addMap(ds.takenSources, '');
  addMap(ds.compTakenSources, '随从:');
  const entries = Object.entries(combined).sort((a, b) => b[1] - a[1]);
  if (!entries.length) return null;
  return { name:entries[0][0], amount:entries[0][1] };
}
function compactPressureSourceName(name) {
  const raw = String(name || '').replace(/^随从:/, '随从·').trim();
  if (!raw) return '未知';
  const parts = raw.split('·').filter(Boolean);
  const label = parts.length >= 2 ? `${parts[0]}·${parts[parts.length - 1]}` : raw;
  const chars = Array.from(label);
  return chars.length > 9 ? chars.slice(0, 8).join('') + '…' : label;
}
function pressureSourceCounterAdvice(source, ds) {
  const raw = String(source || '').trim();
  if (!raw) return '观察压力来源';
  const recentBossCast = ds?.lastBossCastName && raw.includes(ds.lastBossCastName);
  if (/随从:/.test(raw)) return '护随从';
  if (recentBossCast || /读条|施法|裂隙|处刑|陨石|风暴|收割|虹吸|禁令|敕令|点名|爆发|毁灭|末日/.test(raw)) return '优先打断/减伤';
  if (/持续|瘟疫|流血|灼烧|燃烧|中毒|腐蚀|凋零|衰老/.test(raw)) return '补治疗';
  if (/召唤|援军|镜像|仆从|小怪/.test(raw)) return '先清召唤物';
  if (/易伤|破绽|易爆|虚弱/.test(raw)) return '等减益';
  return '留治疗/减伤';
}
function topDamageSkillEntry() {
  const ds = (typeof dmgStats !== 'undefined') ? dmgStats : null;
  if (!ds) return null;
  let best = null;
  const scan = (map, who) => {
    Object.entries(map || {}).forEach(([name, amount]) => {
      const value = Math.floor(amount || 0);
      if (value <= 0) return;
      if (!best || value > best.amount) best = { who, name, amount: value };
    });
  };
  scan(ds.heroSkills, '主角');
  scan(ds.compSkills, '随从');
  return best;
}
function updateStageSkillChain(list, now) {
  const el = $('combat-skill-chain');
  if (!el) return;
  const fresh = (list || []).filter(x => now - (x.ts || 0) <= 9000).slice(0, 3);
  const stageSig = fresh.map(x => `${x.actor}:${x.school}:${x.type}:${x.threat}:${x.interruptPolicy || ''}:${x.empowered}:${x.aoe ? 1 : 0}:${x.icon}:${x.name}:${x.hits || 0}:${x.target || ''}:${x.status || ''}:${x.damage || 0}:${x.heal || 0}:${x.shield || 0}:${x.taken || 0}:${x.maxAmount || 0}:${x.crits || 0}`).join('|');
  if (!fresh.length) {
    if (_stageSkillChainSig === '') return;
    _stageSkillChainSig = '';
    el.replaceChildren();
    return;
  }
  if (stageSig === _stageSkillChainSig) return;
  _stageSkillChainSig = stageSig;
  el.replaceChildren();
  const actorIcon = { hero:'我', companion:'伴', boss:'首', enemy:'敌' };
  fresh.forEach((item, idx) => {
    const actor = String(item.actor || 'hero').replace(/[^a-z0-9_-]/gi, '') || 'hero';
    const school = String(item.school || 'physical').replace(/[^a-z0-9_-]/gi, '') || 'physical';
    const type = String(item.type || 'skill').replace(/[^a-z0-9_-]/gi, '') || 'skill';
    const danger = actor === 'boss' && (type === 'danger' || item.threat === 'high' || item.threat === 'extreme' || item.empowered);
    const amount = combatRecentSkillAmountMeta(item);
    const tags = combatRecentSkillTags(item, fresh, now, idx);
    const chip = document.createElement('span');
    chip.className = `combat-skill-chain-chip actor-${actor} school-${school} type-${type}${amount ? ' has-amount amount-' + amount.kind : ''}${idx === 0 ? ' is-latest' : ''}${danger ? ' is-danger' : ''}`;
    chip.title = `${combatSchoolShortName(school)} · ${item.icon || ''}${item.name || ''} · ${combatRecentSkillEffectText(item)}${combatRecentSkillTargetText(item) ? ' ' + combatRecentSkillTargetText(item) : ''}${combatRecentSkillDetailText(item) ? ' · ' + combatRecentSkillDetailText(item) : ''}${tags.length ? ' · ' + tags.map(t => t.title).join(' ') : ''}`;
    const source = document.createElement('b');
    source.textContent = actorIcon[actor] || '技';
    const name = document.createElement('span');
    name.textContent = `${item.icon || ''}${item.name || ''}`;
    chip.append(source, name);
    if (amount) {
      const result = document.createElement('i');
      result.textContent = amount.short;
      chip.appendChild(result);
    }
    // 只保留需要立刻反应的标签(高危/打断), 其余信息在 tooltip 里
    const alertTag = tags.find(t => t.key === 'danger' || t.key === 'interrupt' || t.key === 'immune');
    if (alertTag) {
      const tag = document.createElement('em');
      tag.className = `combat-skill-chain-tag tag-${alertTag.key}`;
      tag.textContent = alertTag.text;
      tag.title = alertTag.title;
      chip.appendChild(tag);
    }
    el.appendChild(chip);
  });
}

function updateDmgRecentSkills() {
  const el = $('dm-recent-skills');
  if (!el) return;
  const now = Date.now();
  const list = (typeof combatRecentSkillCasts === 'function') ? combatRecentSkillCasts() : [];
  const sig = list.map(x => `${x.actor}:${x.school}:${x.type}:${x.threat}:${x.interruptPolicy || ''}:${x.empowered}:${x.aoe ? 1 : 0}:${x.icon}:${x.name}:${x.hits || 0}:${x.target || ''}:${x.status || ''}:${x.damage || 0}:${x.heal || 0}:${x.shield || 0}:${x.taken || 0}:${x.maxAmount || 0}:${x.crits || 0}:${Math.floor((now - (x.ts || 0)) / 2500)}`).join('|');
  updateStageSkillChain(list, now);
  if (sig === _dmRecentSkillSig) return;
  _dmRecentSkillSig = sig;
  el.replaceChildren();
  if (!list.length) {
    el.className = 'dm-recent-skills idle';
    const empty = document.createElement('span');
    empty.textContent = '最近技能 -';
    el.appendChild(empty);
    return;
  }
  el.className = 'dm-recent-skills';
  const label = document.createElement('span');
  label.className = 'dm-recent-label';
  label.textContent = '回放';
  el.appendChild(label);
  const actorName = { hero:'主角', companion:'随从', boss:'首领', enemy:'敌人' };
  const actorIcon = { hero:'我', companion:'伴', boss:'首', enemy:'敌' };
  const typeName = { dmg:'伤害', heal:'治疗', shield:'护盾', buff:'增益', summon:'召唤', danger:'高危', skill:'技能' };
  list.forEach((item, idx) => {
    const chip = document.createElement('span');
    const actor = String(item.actor || 'hero').replace(/[^a-z0-9_-]/gi, '') || 'hero';
    const school = String(item.school || 'physical').replace(/[^a-z0-9_-]/gi, '') || 'physical';
    const type = String(item.type || 'skill').replace(/[^a-z0-9_-]/gi, '') || 'skill';
    const danger = actor === 'boss' && (type === 'danger' || item.threat === 'high' || item.threat === 'extreme' || item.empowered);
    const schoolName = combatSchoolShortName(school);
    const effectText = combatRecentSkillEffectText(item);
    const targetText = combatRecentSkillTargetText(item);
    const hitText = combatRecentSkillHitText(item);
    const amount = combatRecentSkillAmountMeta(item);
    const detailText = combatRecentSkillDetailText(item);
    const status = String(item.status || '').trim();
    const tags = combatRecentSkillTags(item, list, now, idx);
    const ageOld = now - (item.ts || 0) > 7500;
    chip.className = `dm-recent-chip actor-${actor} school-${school} type-${type}${amount ? ' has-amount amount-' + amount.kind : ''}${status ? ' has-status' : ''}${tags.length ? ' has-tags' : ''}${idx === 0 ? ' is-latest' : ''}${danger ? ' is-danger' : ''}${ageOld ? ' is-old' : ''}`;
    chip.title = `${actorName[actor] || '技能'}释放 ${schoolName}${typeName[type] || '技能'}: ${item.icon || ''}${item.name || ''}。结果: ${effectText}${targetText ? ',' + targetText.replace(/^→/, '目标 ') : ''}${hitText ? ',' + hitText : ''}${detailText ? ',' + detailText : ''}${tags.length ? ',' + tags.map(t => t.text).join('、') : ''}。${danger ? '高危首领技能,优先打断或开保命。' : ''}`;
    const source = document.createElement('b');
    source.className = 'dm-recent-actor';
    source.textContent = actorIcon[actor] || '技';
    const name = document.createElement('span');
    name.className = 'dm-recent-chip-name';
    name.textContent = `${item.icon || ''}${item.name || ''}`;
    const badge = document.createElement('span');
    badge.className = 'dm-recent-school';
    badge.textContent = danger ? '高危' : schoolName;
    const effect = document.createElement('span');
    effect.className = 'dm-recent-effect';
    effect.textContent = effectText;
    chip.append(source, name, badge, effect);
    if (amount) {
      const amountEl = document.createElement('span');
      amountEl.className = `dm-recent-amount ${amount.kind}`;
      amountEl.textContent = amount.short;
      chip.appendChild(amountEl);
    }
    if (targetText) {
      const target = document.createElement('span');
      target.className = 'dm-recent-target';
      target.textContent = targetText;
      chip.appendChild(target);
    }
    if (hitText) {
      const hits = document.createElement('span');
      hits.className = 'dm-recent-hits';
      hits.textContent = hitText;
      chip.appendChild(hits);
    }
    tags.forEach(tagInfo => {
      const tag = document.createElement('span');
      tag.className = `dm-recent-tag tag-${tagInfo.key}`;
      tag.textContent = tagInfo.text;
      tag.title = tagInfo.title;
      chip.appendChild(tag);
    });
    el.appendChild(chip);
  });
}
function updateDmgCombatSummary(total, healTotal) {
  const el = $('dm-combat-summary');
  if (!el) return;
  const ds = (typeof dmgStats !== 'undefined') ? dmgStats : null;
  if (!ds || !ds.start) {
    el.style.display = 'none';
    el.replaceChildren();
    _dmCombatSummarySig = '';
    return;
  }
  const shieldTotal = (ds.heroShield || 0) + (ds.compShield || 0);
  const takenTotal = (ds.taken || 0) + (ds.compTaken || 0);
  const bossCastDamage = ds.bossCastTotalDamage || 0;
  const chips = [];
  if (total > 0) chips.push({ tone:'info', text:`输出 ${fmt(total)}`, title:`本轮总伤害 ${fmt(total)}` });
  const verdictChip = combatSummaryVerdictChip(ds, total, healTotal, shieldTotal, takenTotal, bossCastDamage);
  if (verdictChip) chips.push(verdictChip);
  if ((ds.interruptSuccesses || 0) || (ds.interruptFails || 0)) {
    const ok = ds.interruptSuccesses || 0;
    const fail = ds.interruptFails || 0;
    chips.push({ tone:fail ? 'warn' : 'good', text:`打断 ${ok}/${ok + fail}`, title:`成功 ${ok} 次,失败 ${fail} 次` });
  }
  if (ds.vulnWindowHits || 0) chips.push({ tone:'good', text:`窗口 ${ds.vulnWindowHits}次`, title:`破绽窗口命中 ${ds.vulnWindowHits} 次,累计 ${fmt(ds.vulnWindowDamage || 0)}` });
  if (ds.bossCastHits || 0) chips.push({ tone:bossCastDamage > 0 ? 'danger' : 'warn', text:`读条命中 ${ds.bossCastHits}`, title:`首领读条命中 ${ds.bossCastHits} 次,累计 ${fmt(bossCastDamage)}` });
  if (takenTotal > 0) chips.push({ tone:takenTotal > Math.max(healTotal + shieldTotal, 1) ? 'danger' : 'warn', text:`承伤 ${fmt(takenTotal)}`, title:`英雄与随从累计承伤 ${fmt(takenTotal)}` });
  const pressureSource = takenTotal > 0 ? incomingPressureSource(ds) : null;
  if (pressureSource) {
    const pressurePct = Math.round(pressureSource.amount / Math.max(1, takenTotal) * 100);
    const counterAdvice = pressureSourceCounterAdvice(pressureSource.name, ds);
    chips.push({
      tone:pressurePct >= 45 ? 'danger' : (pressurePct >= 25 ? 'warn' : 'info'),
      kind:'source',
      text:`主压 ${compactPressureSourceName(pressureSource.name)} ${fmt(pressureSource.amount)}`,
      title:`本场主要承伤来源: ${pressureSource.name},累计 ${fmt(pressureSource.amount)},占总承伤 ${pressurePct}%。建议: ${counterAdvice}。`
    });
  }
  if (takenTotal > 0 || healTotal + shieldTotal > 0) {
    const cover = healTotal + shieldTotal - takenTotal;
    chips.push({
      tone:cover >= 0 ? 'good' : (Math.abs(cover) > Math.max(1, takenTotal * 0.28) ? 'danger' : 'warn'),
      text:cover >= 0 ? `覆盖 +${fmt(cover)}` : `缺口 -${fmt(Math.abs(cover))}`,
      title:`治疗+护盾 ${fmt(healTotal + shieldTotal)},承伤 ${fmt(takenTotal)},生存差额 ${cover >= 0 ? '+' : '-'}${fmt(Math.abs(cover))}`
    });
  }
  if (healTotal + shieldTotal > 0) chips.push({ tone:'good', text:`回复 ${fmt(healTotal + shieldTotal)}`, title:`治疗 ${fmt(healTotal)},护盾 ${fmt(shieldTotal)}` });
  const sig = chips.map(c => `${c.tone}:${c.kind || ''}:${c.text}`).join('|');
  if (!sig) {
    el.style.display = 'none';
    el.replaceChildren();
    _dmCombatSummarySig = '';
    return;
  }
  if (sig === _dmCombatSummarySig) return;
  _dmCombatSummarySig = sig;
  el.replaceChildren();
  const title = document.createElement('span');
  title.className = 'dm-combat-summary-title';
  title.textContent = '本场';
  el.appendChild(title);
  for (const chip of chips.slice(0, 8)) {
    const span = document.createElement('span');
    span.className = `dm-combat-summary-chip ${chip.tone}${chip.kind ? ' ' + chip.kind : ''}`;
    span.textContent = chip.text;
    span.title = chip.title || chip.text;
    el.appendChild(span);
  }
  el.style.display = 'flex';
}
function combatSummaryVerdictChip(ds, total, healTotal, shieldTotal, takenTotal, bossCastDamage) {
  if (!ds || !(ds.kills || 0)) return null;
  const cover = healTotal + shieldTotal - takenTotal;
  const killText = ds.kills > 1 ? `击杀${ds.kills}` : '击杀';
  const fail = ds.interruptFails || 0;
  const ok = ds.interruptSuccesses || 0;
  const bossCastHits = ds.bossCastHits || 0;
  const fast = ds.killFast && ds.killFast <= (ds.kills >= 3 ? 3.2 : 8);
  let tone = 'good';
  let text = `战评 ${killText}`;
  let advice = '继续当前节奏。';
  if (takenTotal > 0 && cover < -Math.max(1, takenTotal * 0.30)) {
    tone = 'danger';
    text = '战评 苦战';
    advice = '治疗、护盾或减伤覆盖不足。';
  } else if (bossCastHits > 0 && bossCastDamage > Math.max(1, takenTotal * 0.42)) {
    tone = 'warn';
    text = '战评 读条压血';
    advice = '下轮优先处理高危读条。';
  } else if (ok > 0 && fail === 0 && bossCastHits === 0) {
    tone = 'good';
    text = '战评 打断优秀';
    advice = '打断节奏很好,继续留给高危读条。';
  } else if (takenTotal > 0 && cover >= 0) {
    tone = 'good';
    text = '战评 稳健';
    advice = '治疗和护盾覆盖住了承伤。';
  } else if (fast) {
    tone = 'info';
    text = '战评 速刷';
    advice = '击杀速度很快,适合继续推进。';
  }
  const best = total > 0 ? (Math.max(ds.hero || 0, ds.comp || 0) / Math.max(1, total)) : 0;
  const leader = (ds.comp || 0) > (ds.hero || 0) ? '随从' : '主角';
  return {
    tone,
    kind:'verdict',
    text,
    title:`${killText}复盘: ${advice} ${leader}贡献最高,约 ${Math.round(best * 100)}%。承伤 ${fmt(takenTotal)},覆盖 ${cover >= 0 ? '+' : '-'}${fmt(Math.abs(cover))}。`
  };
}
function combatTempoState(now, total, healTotal) {
  const ds = (typeof dmgStats !== 'undefined') ? dmgStats : null;
  const list = (typeof combatRecentSkillCasts === 'function') ? combatRecentSkillCasts() : [];
  const fresh = list.filter(x => now - (x.ts || 0) <= 6000);
  if (!fresh.length) {
    if (total > 0) return { tone:'steady', label:'平稳输出', detail:'等待下一次技能节奏', title:'最近 6 秒没有明显技能事件,保持当前输出节奏。' };
    return { tone:'idle', label:'等待战斗', detail:'技能节奏会显示在这里', title:'开始战斗后,这里会总结最近 6 秒的战斗节奏。' };
  }
  const sum = pred => fresh.filter(pred).reduce((n, x) => n + Math.floor(x.damage || x.heal || x.shield || x.taken || 0), 0);
  const heroDmg = sum(x => x.actor === 'hero' && (x.damage || 0) > 0);
  const compDmg = sum(x => x.actor === 'companion' && (x.damage || 0) > 0);
  const bossHit = fresh.filter(x => x.actor === 'boss' && ((x.damage || x.taken || 0) > 0 || x.type === 'danger'));
  const bossDmg = bossHit.reduce((n, x) => n + Math.floor(x.damage || x.taken || 0), 0);
  const support = fresh.filter(x => x.actor !== 'boss' && (x.type === 'heal' || x.type === 'shield' || x.school === 'heal' || x.school === 'shield'));
  const supportAmount = support.reduce((n, x) => n + Math.floor(x.heal || x.shield || 0), 0);
  const crits = fresh.reduce((n, x) => n + Math.floor(x.crits || 0), 0);
  const top = fresh.reduce((best, x) => Math.max(best, Math.floor(x.maxAmount || x.damage || x.taken || 0)), 0);
  const freshTotal = heroDmg + compDmg;
  const overallTotal = Math.max(1, Math.floor(total || 0));
  const dsTaken = ds ? (ds.taken || 0) + (ds.compTaken || 0) : 0;
  const dsCover = Math.floor((healTotal || 0) + (ds?.heroShield || 0) + (ds?.compShield || 0));
  const latest = fresh[0] || {};
  const sameSchool = fresh.filter(x => x.actor === latest.actor && x.actor !== 'boss' && x.school === latest.school).length;
  if (bossHit.length && (bossDmg > supportAmount || bossHit.some(x => x.empowered || x.threat === 'extreme'))) {
    return { tone:'danger', label:'首领压制', detail:`读条命中 ${fmt(Math.max(0, bossDmg))}`, actionKind:'defensive', title:`最近 6 秒首领技能正在制造压力。治疗/护盾覆盖 ${fmt(supportAmount)},本轮总覆盖 ${fmt(dsCover)},总承伤 ${fmt(dsTaken)}。` };
  }
  if (support.length >= 2 && supportAmount > 0 && (bossDmg > 0 || supportAmount >= Math.max(1, dsTaken * 0.18))) {
    return { tone:'safe', label:'救场成功', detail:`覆盖 ${fmt(supportAmount)}`, actionText:'转火输出', title:`最近 6 秒治疗/护盾连续触发 ${support.length} 次,覆盖 ${fmt(supportAmount)}。` };
  }
  if (heroDmg > 0 && compDmg > 0 && freshTotal >= Math.max(1, overallTotal * 0.18)) {
    return { tone:'burst', label:'协同爆发', detail:`主 ${fmt(heroDmg)} · 随 ${fmt(compDmg)}`, actionText:'继续集火', title:`最近 6 秒主角和随从同时输出,合计 ${fmt(freshTotal)}。最高一跳 ${fmt(top)}${crits ? `,暴击 ${crits} 次` : ''}。` };
  }
  if (sameSchool >= 3) {
    const school = combatSchoolShortName(latest.school || 'physical');
    return { tone:'chain', label:`${school}连段`, detail:`技能 x${sameSchool}`, actionText:'延续连段', title:`最近 6 秒连续出现 ${sameSchool} 个${school}系技能,循环节奏较集中。` };
  }
  if (compDmg > heroDmg && compDmg > 0) {
    return { tone:'companion', label:'随从爆发', detail:`随从 ${fmt(compDmg)}`, actionText:'跟随集火', title:`最近 6 秒随从输出超过主角。随从伤害 ${fmt(compDmg)},主角伤害 ${fmt(heroDmg)}。` };
  }
  if (heroDmg > 0 && (crits > 0 || heroDmg >= Math.max(1, overallTotal * 0.16))) {
    return { tone:'burst', label:'主角爆发', detail:`伤害 ${fmt(heroDmg)}`, actionText:'补高伤技', title:`最近 6 秒主角打出爆发。伤害 ${fmt(heroDmg)}${crits ? `,暴击 ${crits} 次` : ''}。` };
  }
  if (support.length >= 2) {
    return { tone:'safe', label:'防护循环', detail:`支援 x${support.length}`, actionText:'稳住输出', title:`最近 6 秒治疗/护盾技能触发 ${support.length} 次,生存节奏稳定。` };
  }
  return { tone:'steady', label:'平稳输出', detail:freshTotal > 0 ? `伤害 ${fmt(freshTotal)}` : combatRecentSkillEffectText(latest), actionText:'观察读条', title:`最近 6 秒没有明显危险事件。最新技能: ${latest.icon || ''}${latest.name || '技能'}。` };
}
function combatAdviceSkillEntries(kind, now) {
  const c = (typeof getCls === 'function') ? getCls() : null;
  const selected = Array.isArray(state?.selectedSkills) ? state.selectedSkills : [];
  const manual = selected.map(key => ({ key, sk:c?.skills?.[key], auto:false })).filter(x => x.sk);
  const auto = (state?.autoSkill && typeof autoCastSkillEntries === 'function')
    ? autoCastSkillEntries(c).map(([key, sk]) => ({ key, sk, auto:true })).filter(x => x.sk)
    : [];
  const seen = {};
  return manual.concat(auto).filter(entry => {
    if (seen[entry.key]) return false;
    seen[entry.key] = true;
    if (kind === 'heal') return bossCastResponseKind(entry.key, entry.sk) === 'heal';
    if (kind === 'defensive') return bossCastResponseKind(entry.key, entry.sk) === 'defensive';
    return false;
  }).map(entry => {
    const use = bossCastUsableSkillState(entry, now);
    return Object.assign(entry, use);
  }).sort((a, b) => {
    if (a.ready !== b.ready) return a.ready ? -1 : 1;
    return a.left - b.left || (a.sk.cd || 0) - (b.sk.cd || 0);
  });
}
function combatAdviceSkillText(kind, now) {
  const best = combatAdviceSkillEntries(kind, now)[0];
  if (!best) return '';
  const prefix = kind === 'heal' ? '治疗' : '减伤';
  if (best.ready) return `按 ${best.sk.name}`;
  if (Number.isFinite(best.left) && best.left > 0) return `${prefix}还差 ${Math.ceil(best.left / 1000)}秒`;
  return `${prefix}缺资源`;
}
function combatAdviceInterruptEntries(now) {
  const c = (typeof getCls === 'function') ? getCls() : null;
  const selected = Array.isArray(state?.selectedSkills) ? state.selectedSkills : [];
  const manual = selected.map(key => ({ key, sk:c?.skills?.[key], auto:false })).filter(x => x.sk);
  const auto = (state?.autoSkill && typeof autoCastSkillEntries === 'function')
    ? autoCastSkillEntries(c).map(([key, sk]) => ({ key, sk, auto:true })).filter(x => x.sk)
    : [];
  const seen = {};
  const entries = manual.concat(auto).filter(entry => {
    if (seen[entry.key]) return false;
    seen[entry.key] = true;
    return entry.sk?.type === 'interrupt' || entry.sk?.interruptCast;
  }).map(entry => {
    const use = (typeof bossCastUsableSkillState === 'function')
      ? bossCastUsableSkillState(entry, now)
      : { ready:false, left:Infinity };
    return Object.assign(entry, use);
  }).sort((a, b) => {
    if (a.ready !== b.ready) return a.ready ? -1 : 1;
    return a.left - b.left || (a.sk.cd || 0) - (b.sk.cd || 0);
  });
  return entries;
}
function combatAdviceInterruptSkillText(now) {
  const entries = combatAdviceInterruptEntries(now);
  const best = entries[0];
  if (!best) return '补一个打断技能';
  if (best.ready) return `按 ${best.sk.name}`;
  if (Number.isFinite(best.left) && best.left > 0) return `打断还差 ${Math.ceil(best.left / 1000)}秒`;
  return '打断缺资源';
}
function combatCastKitMeta(label, entries, opts) {
  entries = Array.isArray(entries) ? entries : [];
  const best = entries[0] || null;
  const count = entries.length;
  if (!count) {
    return {
      tone:'empty',
      text:`${label}:未携带`,
      title:`当前技能配置没有${label}类技能。${opts?.emptyAdvice || '建议补一个应对高压战斗。'}`
    };
  }
  if (best.ready) {
    return {
      tone:opts?.readyTone || 'ready',
      text:`${label}:${best.sk?.name || '就绪'}`,
      title:`${label}就绪: ${best.sk?.name || '技能'}。来源: ${best.auto ? '自动技能' : '手动栏'}。同类技能 ${count} 个。`
    };
  }
  if (Number.isFinite(best.left) && best.left > 0) {
    const sec = Math.ceil(best.left / 1000);
    return {
      tone:'wait',
      text:`${label}:${sec}s`,
      title:`最快${label}技能 ${best.sk?.name || '技能'} 还差 ${sec} 秒。同类技能 ${count} 个。`
    };
  }
  return {
    tone:'resource',
    text:`${label}:缺资源`,
    title:`有${label}技能,但当前资源不足。最快候选: ${best.sk?.name || '技能'}。`
  };
}
function combatAdviceSourceShort(source) {
  const raw = String(source || '').replace(/^随从:/, '随从承伤:').trim();
  if (!raw) return '';
  return raw.length > 9 ? raw.slice(0, 9) + '…' : raw;
}
function combatAdviceRecommendedEntry(now) {
  if (typeof bossCasting !== 'undefined' && bossCasting) return null;
  const hMax = Math.max(1, state?.hero?.hpMax || 1);
  const hpPct = Math.max(0, state?.hp || 0) / hMax;
  const compStats = (typeof computeCompanionStats === 'function') ? computeCompanionStats() : null;
  const compAlive = !!compStats && state?._compHp != null && !(typeof compDowned === 'function' && compDowned());
  const compPct = compAlive ? Math.max(0, state._compHp || 0) / Math.max(1, compStats.hpMax || 1) : 1;
  const ds = (typeof dmgStats !== 'undefined') ? dmgStats : null;
  const takenTotal = (ds?.taken || 0) + (ds?.compTaken || 0);
  const coverTotal = (ds?.heroHeal || 0) + (ds?.compHeal || 0) + (ds?.heroShield || 0) + (ds?.compShield || 0);
  const coverGap = takenTotal - coverTotal;
  let reason = '';
  let kind = '';
  if (hpPct < 0.58) {
    reason = hpPct < 0.42 ? '主角血线偏低' : '提前稳血';
    kind = 'heal';
  } else if (compAlive && compPct < 0.58) {
    reason = compPct < 0.42 ? '随从血线偏低' : '提前照看随从';
    kind = 'heal';
  } else if (coverGap > Math.max(hMax * 0.20, takenTotal * 0.24) && takenTotal > 0) {
    reason = '承伤缺口偏大';
    kind = 'defensive';
  }
  if (!kind) return null;
  const heal = combatAdviceSkillEntries('heal', now)[0] || null;
  const defensive = combatAdviceSkillEntries('defensive', now)[0] || null;
  const entry = kind === 'heal' ? (heal || defensive) : (defensive || heal);
  return entry ? Object.assign({}, entry, { reason, kind:entry.kind || kind }) : null;
}
function combatAdviceSkillPrompt(skillKey, sk, now, cdMs) {
  if (!sk) return null;
  const rec = combatAdviceRecommendedEntry(now);
  if (!rec || rec.key !== skillKey) return null;
  const kind = bossCastResponseKind(skillKey, sk);
  if (!kind) return null;
  const cost = skillUiCost(skillKey, sk);
  const ready = (cdMs || 0) <= 0 && (state.resource || 0) >= cost;
  const label = ready ? (kind === 'heal' ? '建议治疗' : '建议减伤') : (cdMs > 0 ? `${Math.ceil(cdMs / 1000)}秒` : '缺资源');
  const cls = ready ? (kind === 'heal' ? 'heal-hot' : 'defensive-hot') : (kind === 'heal' ? 'heal-wait' : 'defensive-wait');
  const action = ready
    ? `建议现在使用 ${sk.name}: ${rec.reason}。`
    : `建议保留 ${sk.name}: ${cdMs > 0 ? '还在冷却' : '资源不足'}。`;
  return {
    label,
    cls,
    tip:action,
    final:false,
    recommended:ready,
    timerPct:ready ? 100 : 38
  };
}
function updateDmgTopSkill(total) {
  const el = $('dm-top-skill');
  if (!el) return;
  const best = topDamageSkillEntry();
  if (!best) {
    el.className = 'dm-top-skill idle';
    el.textContent = '-';
    el.removeAttribute('title');
    return;
  }
  const pct = total > 0 ? Math.round(best.amount / total * 100) : 0;
  el.className = `dm-top-skill ${best.who === '随从' ? 'companion' : 'hero'}`;
  el.textContent = `${best.who} ${best.name} · ${fmt(best.amount)} · ${pct}%`;
  el.title = `本轮最高伤害来源: ${best.who}的${best.name}, 累计 ${fmt(best.amount)}, 占总伤害 ${pct}%。`;
}
function bossCastReadinessChips(ui) {
  if (!ui) return [];
  const chips = [];
  if (!ui.canInterrupt) {
    chips.push({ cls:'locked', text:'不可断', title:'这次读条不能被打断,需要用治疗、护盾或减伤覆盖。' });
  } else if (ui.ready) {
    chips.push({ cls:ui.urgent ? 'hot' : 'ready', text:'断:就绪', title:`打断已就绪: ${ui.ready.sk?.name || '打断技能'}。`, key:ui.ready.key, ready:true });
  } else if (ui.interruptCount > 0) {
    const left = Math.ceil(Math.max(0, ui.soonestLeft || 0) / 1000);
    chips.push({ cls:left > 0 ? 'wait' : 'empty', text:left > 0 ? `断:${left}s` : '断:缺蓝', title:left > 0 ? `最快打断还差 ${left} 秒。` : '有打断技能,但当前资源不足。' });
  } else {
    chips.push({ cls:'empty', text:'断:无', title:'当前手动栏和自动打断设置里没有可用打断技能。' });
  }
  if (ui.responseReady) {
    const isHeal = ui.responseReady.kind === 'heal';
    chips.push({ cls:isHeal ? 'heal' : 'defense', text:isHeal ? '疗:就绪' : '护:就绪', title:`保命技能已就绪: ${ui.responseReady.sk?.name || (isHeal ? '治疗' : '减伤')}。`, key:ui.responseReady.key, ready:true });
  } else if (ui.responseCount > 0) {
    const left = Math.ceil(Math.max(0, ui.responseSoonestLeft || 0) / 1000);
    chips.push({ cls:left > 0 ? 'wait' : 'empty', text:left > 0 ? `保:${left}s` : '保:缺蓝', title:left > 0 ? `最快保命技能还差 ${left} 秒。` : '有治疗/减伤技能,但当前资源不足。' });
  } else {
    chips.push({ cls:'empty', text:'保:无', title:'当前手动栏和自动技能里没有治疗/护盾/减伤兜底。' });
  }
  return chips;
}
function bossCastEffectChip(cast) {
  if (!cast) return null;
  const parts = [];
  const add = (text) => { if (text && !parts.includes(text)) parts.push(text); };
  const isDamage = (typeof cast.mul === 'number' && cast.mul > 0) && cast.type !== 'heal' && cast.type !== 'buff';
  if (cast.aoe) add('群体');
  if (cast.dotSkill || cast.dot || cast.plague || cast.bleed) add('持续');
  if (cast.stun || cast.silence || cast.disarm || cast.fear || cast.freeze || cast.cripple) add('控制');
  if (cast.vulnerable || cast.sunder || cast.weaken || cast.brittle) add('易伤');
  if (cast.summonCount) add('召唤');
  if (cast.heal || cast.healPct) add('治疗');
  if (cast.shieldPct) add('护盾');
  if (cast.spdBuff || cast.spdBuffSecs || cast.atkBuffSecs || cast.defBuffSecs || cast.drBuffSecs || cast.critBuffSecs || cast.leechBuffSecs) add('强化');
  if (cast.lifeSteal || cast.soulDrain) add('吸血');
  if (cast.manaDrain) add('抽能');
  if (cast.wither || cast.decay || cast.decay2) add('衰减');
  if (cast.bomb) add('炸弹');
  if (isDamage && !parts.length) add((cast.mul || 0) >= 5 || cast.alwaysCrit || cast.threat === 'high' || cast.threat === 'extreme' ? '重击' : '伤害');
  if (!parts.length) add(cast.type === 'heal' ? '治疗' : (cast.type === 'buff' || cast.type === 'support' ? '强化' : '机制'));
  const school = (typeof skillVisualSchool === 'function') ? skillVisualSchool(null, cast, 'boss') : 'physical';
  const schoolName = combatSchoolShortName(school || 'physical');
  const label = `${schoolName}·${parts.slice(0, 2).join('+')}`;
  const target = cast._targetDesc || (cast.aoe ? '全体' : (isDamage ? '当前目标' : '自身'));
  const threat = (typeof bossCastThreatMeta === 'function') ? bossCastThreatMeta(cast)?.label : '';
  return {
    cls:`effect school-${String(school || 'physical').replace(/[^a-z0-9_-]/gi, '') || 'physical'} ${cast.threat === 'high' || cast.threat === 'extreme' || cast._empowered ? 'danger' : ''}`.trim(),
    text:label,
    title:`读条效果: ${schoolName}系 ${parts.join('、')}。目标: ${target}${threat ? '。威胁: ' + threat : ''}。`
  };
}
function bossCastConsequenceChip(cast) {
  if (!cast) return null;
  const parts = [];
  const add = (text) => { if (text && !parts.includes(text)) parts.push(text); };
  const isDamage = (typeof cast.mul === 'number' && cast.mul > 0) && cast.type !== 'heal' && cast.type !== 'buff';
  if (isDamage) add(cast.aoe ? '全体伤害' : '点名伤害');
  if (cast.dotSkill || cast.dot || cast.plague || cast.bleed) add('持续掉血');
  if (cast.stun || cast.silence || cast.disarm || cast.fear || cast.freeze || cast.cripple) add('控制');
  if (cast.vulnerable || cast.brittle || cast.sunder || cast.weaken) add('易伤/虚弱');
  if (cast.manaDrain) add('抽资源');
  if (cast.summonCount) add('召唤小怪');
  if (cast.shieldPct || cast.drBuffSecs || cast.defBuffSecs) add('首领变硬');
  if (cast.atkBuffSecs || cast.spdBuffSecs || cast.critBuffSecs || cast.leechBuffSecs) add('首领强化');
  if (cast.heal || cast.healPct) add('首领回血');
  if (!parts.length) add(cast.interruptPolicy === 'none' ? '机制结算' : '吃到增压');
  const danger = cast._empowered || cast.threat === 'high' || cast.threat === 'extreme' || cast.interruptPolicy === 'hard';
  return {
    cls:`consequence ${danger ? 'danger' : 'warn'}`,
    text:`中:${parts.slice(0, 2).join('+')}`,
    title:`如果没有处理这次读条,将触发: ${parts.join('、')}。`
  };
}
function bossCastCounterChip(ui) {
  if (!ui) return null;
  if (!ui.canInterrupt) {
    return {
      cls:ui.responseReady ? (ui.responseReady.kind === 'heal' ? 'heal' : 'defense') : 'locked',
      text:ui.responseReady ? `解:开${ui.responseReady.kind === 'heal' ? '治疗' : '减伤'}` : '解:硬吃保命',
      title:ui.responseReady ? `不可打断,用 ${ui.responseReady.sk?.name || '保命技能'} 覆盖。` : '不可打断,需要提前开治疗、护盾或减伤。'
    };
  }
  if (ui.ready) {
    return {
      cls:ui.urgent ? 'hot' : 'ready',
      text:ui.urgent ? '解:立刻打断' : '解:可打断',
      title:`使用 ${ui.ready.sk?.name || '打断技能'} 处理这次读条。`
    };
  }
  if (ui.urgent && ui.responseReady) {
    return {
      cls:ui.responseReady.kind === 'heal' ? 'heal' : 'defense',
      text:`解:顶${ui.responseReady.kind === 'heal' ? '治疗' : '减伤'}`,
      title:`打断未就绪,用 ${ui.responseReady.sk?.name || '保命技能'} 覆盖伤害。`
    };
  }
  if (ui.interruptCount > 0) {
    const left = Math.ceil(Math.max(0, ui.soonestLeft || 0) / 1000);
    return {
      cls:left > 0 ? 'wait' : 'empty',
      text:left > 0 ? `解:等${left}s` : '解:补资源',
      title:left > 0 ? `最快打断还差 ${left} 秒。` : '打断技能当前资源不足。'
    };
  }
  return {
    cls:ui.urgent ? 'danger' : 'empty',
    text:ui.urgent ? '解:补打断' : '解:无打断',
    title:'当前技能栏没有可用打断;高危读条建议补一个打断或控制技能。'
  };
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
let _lastNonFocusMonPaint = 0;
let _compMiniHeadSig = '';
let _allySummonSig = '';
/* 当前职业的 buff 元信息(key→{icon,name,desc,dr}),从技能定义构建 */
function buffMetaForClass() {
  const c = getCls(); const map = {};
  if (c) for (const [, sk] of classSkillEntriesSorted(c)) {
    if (sk.type === 'buff' && sk.buff) map[sk.buff] = { icon: sk.icon, name: sk.name, desc: sk.desc || '', dr: !!(typeof BUFF_FX==='object' && BUFF_FX[sk.buff] && BUFF_FX[sk.buff].dr) };
  }
  return map;
}
const MAIN_MONSTER_STATE_KEYS = new Set([
  'decay', 'decay2', 'judged', 'frozen', 'exposed', 'terror', 'marked', 'rooted'
]);
const INTERNAL_MONSTER_STATE_KEYS = new Set([
  'trauma', 'fever', 'brittle', 'unstable', 'penanceMark', 'voidTorn', 'venomBloom',
  'huntWound', 'stormBrand', 'holyBrand', 'doomBrand', 'astralBrand', 'lifeSeed'
]);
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
function isMainMonsterStateKey(stateKey) {
  if (!stateKey || stateKey === 'sunder') return false;
  if (INTERNAL_MONSTER_STATE_KEYS.has(stateKey)) return false;
  return MAIN_MONSTER_STATE_KEYS.has(stateKey);
}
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
/* 焦点敌人当前的减益(debuff)列表 */
function focusDebuffs(now) {
  const mon = state.currentMonsters && state.currentMonsters[0];
  if (!mon || mon.hp <= 0) return [];
  const out = [];
  if (mon.slowUntil > now)   out.push({ icon: '❄️', name: '减速',   desc: '攻击速度降低约33%', left: Math.ceil((mon.slowUntil - now) / 1000) });
  if (typeof getMonsterDots === 'function') {
    for (const dot of mainMonsterDots(mon, now)) {
      out.push({
        icon: dot.icon || '🔥',
        name: dot.name || '持续伤害',
        desc: `每秒受到 ${fmt(dot.dps || 0)} 持续伤害`,
        left: Math.ceil(((dot.expire || now) - now) / 1000)
      });
    }
  } else if (mon.dot > 0 && mon.dotEnd > now) out.push({ icon: '🔥', name: '灼烧/中毒', desc: `每秒受到 ${fmt(mon.dot)} 持续伤害`, left: Math.ceil((mon.dotEnd - now) / 1000) });
  if (mon.sunderUntil > now) out.push({ icon: '🩸', name: '易伤',   desc: mon.isBoss ? '受到伤害提高 25%' : '受到伤害提高 18%', left: Math.ceil((mon.sunderUntil - now) / 1000) });
  if (typeof MONSTER_STATE_META === 'object' && mon._skillStates) {
    for (const [stateKey, expire] of Object.entries(mon._skillStates)) {
      if (!(expire > now)) continue;
      if (!isMainMonsterStateKey(stateKey)) continue;
      const meta = MONSTER_STATE_META[stateKey] || { icon:'✨', name:stateKey, desc:'目标处于特殊状态' };
      out.push({
        icon: meta.icon || '✨',
        name: meta.name || stateKey,
        desc: meta.desc || '目标处于特殊状态',
        left: Math.ceil((expire - now) / 1000)
      });
    }
  }
  return out;
}
function focusBuffs(now) {
  const mon = state.currentMonsters && state.currentMonsters[0];
  if (!mon || mon.hp <= 0) return [];
  const merged = new Map();
  const pushBuff = (entry) => {
    const key = `${entry.base || entry.name}|${entry.icon || ''}`;
    const prev = merged.get(key);
    if (!prev) {
      merged.set(key, Object.assign({}, entry));
      return;
    }
    prev.left = Math.max(prev.left || 0, entry.left || 0);
    prev.stacks = (prev.stacks || 0) + (entry.stacks || 0);
    if (entry.desc && prev.desc && prev.desc !== entry.desc) prev.desc += ` · ${entry.desc}`;
    else if (entry.desc && !prev.desc) prev.desc = entry.desc;
    if ((prev.icon || '') === '' && entry.icon) prev.icon = entry.icon;
  };
  if (mon._trickAuras) {
    const auraMap = mon._trickAuras;
    const activeKeys = [];
    if (mon._trickAtkBuff > now) activeKeys.push('atk');
    if ((mon._trickSpdBuff > now) || (mon.spdBuffUntil > now)) activeKeys.push('spd');
    if (mon._trickDefBuff > now) activeKeys.push('def');
    if (mon._monsterDrBuffUntil > now) activeKeys.push('dr');
    if (mon._trickLeech > now) activeKeys.push('leech');
    if (mon._trickCrit > now) activeKeys.push('crit');
    if ((mon._nextAtkDouble || 0) > 0) activeKeys.push('nextDouble');
    for (const key of Object.keys(auraMap)) {
      const aura = auraMap[key];
      if (!aura) continue;
      const shouldKeep =
        key === 'shield' ? (mon._arcaneShield > 0) :
        key === 'nextDouble' ? ((mon._nextAtkDouble || 0) > 0) :
        key === 'specAdapt' ? !!mon._specAdaptTier :
        key === 'specPressure' ? ((aura.expire || 0) > now) :
        key === 'cataclysmScaling' ? !!mon._cataclysms?.length :
        key.startsWith('cataclysmActive:') ? ((aura.expire || 0) > now) :
        key === 'rareMutation' ? !!mon._rareMutations?.length :
        key === 'worldRenownAlert' ? !!mon._worldRenownAlert :
        key === 'worldRenownAlertPulse' ? ((aura.expire || 0) > now) :
        activeKeys.includes(key);
      if (!shouldKeep) {
        delete auraMap[key];
        continue;
      }
      const stacks = key === 'nextDouble' ? (mon._nextAtkDouble || aura.stacks || 0) : (aura.stacks || 0);
      const expire = key === 'spd' && mon.spdBuffUntil > now ? mon.spdBuffUntil : (aura.expire || 0);
      const left = expire > now ? Math.ceil((expire - now) / 1000) : 0;
      const suffix = stacks > 1 ? ` · ${stacks}层` : '';
      pushBuff({
        icon: aura.icon || '⚡',
        name: (aura.name || key) + suffix,
        base: (aura.name || key),
        stacks: stacks > 1 ? stacks : 0,
        desc: aura.desc || '敌人获得了特殊技巧强化',
        left
      });
    }
  }
  if (mon._arcaneShield > 0 && !(mon._trickAuras && mon._trickAuras.shield)) {
    pushBuff({ icon:'🔮', name:'护体屏障', base:'护体屏障', desc:`吸收 ${fmt(mon._arcaneShield)} 点任意伤害(单次最多75%)`, left:0 });
  }
  return Array.from(merged.values()).map(entry => {
    const stacks = entry.stacks > 1 ? ` · ${entry.stacks}层` : '';
    return Object.assign({}, entry, { name: (entry.base || entry.name) + stacks, stacks: entry.stacks || 0 });
  });
}
