/* combat/fx.js — 战斗表现:飘字、出手、飞行物、受击、死亡、提示横幅
   原则:一次出手 = 出手动作 + 命中反馈 + 一个数字。状态信息交给单位下方的图标,不用飘字重复。 */
const FX_SCHOOL_COLOR = {
  physical:'#e2e8f0', fire:'#fb923c', frost:'#7dd3fc', arcane:'#c4b5fd', shadow:'#a78bfa', holy:'#fde68a',
  nature:'#86efac', storm:'#93c5fd', poison:'#a3e635', bleed:'#f87171', heal:'#6ee7b7', shield:'#93c5fd', artifact:'#fbbf24',
};
const FX_MAX_FLOATS = 14;
let _fxFloatLane = 0;

function fxOff(){ return document.hidden || combatFxMode() === 'minimal'; }
function fxAnim(el, frames, ms, opts){ if(el && el.animate) return el.animate(frames, Object.assign({ duration:ms, easing:'ease-out' }, opts || {})); }
function fxUnit(el){ return el?.closest?.('.unit') || el; }
function fxCenter(el){
  if(el?.id === 'comp-mini') el = $('comp-icon');
  const field = $('stage'); if(!el || !field) return null;
  const a = el.getBoundingClientRect(), b = field.getBoundingClientRect();
  if(!a.width || !b.width) return null;
  return { x:a.left - b.left + a.width / 2, y:a.top - b.top + a.height / 2, w:a.width, h:a.height };
}
function fxSchool(skillKey, sk, opts){ return opts?.school || skillVisualSchool(skillKey, sk, opts?.actor || 'hero') || 'physical'; }

/* 敌人的头像元素(飘字与命中锚点) */
function monsterFloatAnchor(mon){
  if(!mon) return null;
  const find = () => document.querySelector(`#mon-list [data-uid="${mon._uid}"] .unit-icon`);
  const el = find();
  if(el) return el;
  renderMonList();
  return find();
}

/* ---------- 飘字 ---------- */
function showFloat(targetEl, text, color, opts){
  if(targetEl?.id === 'comp-mini') targetEl = $('comp-icon');
  text = String(text);
  const layer = $('float-layer');
  if(!layer || !targetEl || document.hidden) return;
  // 自己人头上只飘重要数字:护盾吸收、零碎回复和资源变化由血条与状态图标表达
  const num = /^\D*([+-])(\d+)$/.exec(text);
  const ally = !targetEl.closest?.('#mon-list');
  if(ally){
    if(opts?.variant === 'shield' || opts?.variant === 'shield-break' || /^🛡️/.test(text)) return;
    const max = targetEl.id === 'comp-icon' ? (computeCompanionStats()?.hpMax || 1) : (state.hero?.hpMax || 1);
    if(num && Number(num[2]) < max * 0.02) return;
  }
  if(num) text = num[1] + num[2];
  const variant = opts?.variant || (/^\D*\+/.test(text) ? 'heal' : 'hit');
  const important = !!opts?.important || variant === 'crit' || variant === 'boss' || variant === 'status' || variant === 'control';
  if(layer.childElementCount >= FX_MAX_FLOATS && !important) return;
  const c = fxCenter(targetEl); if(!c) return;
  const el = document.createElement('div');
  el.className = `float-dmg ${variant}`;
  el.style.color = color || '';
  el.textContent = String(text).replace(/\d{5,}/g, n => fmt(Number(n)));
  // 交错落点,避免连续数字叠在一起
  _fxFloatLane = (_fxFloatLane + 1) % 5;
  el.style.left = Math.max(34, Math.min(layer.clientWidth - 34, c.x + (_fxFloatLane - 2) * 17)) + 'px';
  el.style.top = (c.y - c.h * 0.35 - (_fxFloatLane % 2) * 14) + 'px';
  layer.appendChild(el);
  setTimeout(() => el.remove(), variant === 'crit' || variant === 'boss' ? 1100 : 850);
}
function showMonsterFloat(mon, text, color, opts){ showFloat(monsterFloatAnchor(mon), text, color, opts); }

/* ---------- 出手与命中 ---------- */
function fxLunge(sourceEl, targetEl, px){
  const a = fxCenter(sourceEl), b = fxCenter(targetEl); if(!a || !b) return;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, d = px || 16;
  fxAnim(sourceEl, [{ transform:'none' }, { transform:`translate(${(b.x - a.x) / len * d}px,${(b.y - a.y) / len * d}px) scale(1.08)` }, { transform:'none' }], 240);
}
function fxHit(targetEl, kind){
  if(fxOff() || !targetEl) return;
  const big = kind === 'crit' || kind === 'danger' || kind === 'boss';
  if(kind === 'heal' || kind === 'shield' || kind === 'artifact'){
    const col = FX_SCHOOL_COLOR[kind];
    fxAnim(fxUnit(targetEl), [{ boxShadow:`0 0 0 0 ${col}` }, { boxShadow:`0 0 18px 3px ${col}` }, { boxShadow:'0 0 0 0 transparent' }], 480);
    return;
  }
  const x = big ? 6 : 3;
  fxAnim(targetEl, [{ transform:'none', filter:'brightness(2.4)' }, { transform:`translateX(${x}px)` }, { transform:`translateX(-${x}px)` }, { transform:'none', filter:'none' }], big ? 280 : 180);
  if(big) fxAnim(fxUnit(targetEl), [{ boxShadow:'inset 0 0 0 2px rgba(248,113,113,.9)' }, { boxShadow:'inset 0 0 0 2px transparent' }], 380);
}
function pulseCombatEl(el, kind){ fxHit(el, kind); }
function pulseMonsterEl(mon, kind){ fxHit(monsterFloatAnchor(mon), kind); }

function fxProjectile(sourceEl, targetEl, school, big, done){
  const layer = $('float-layer'), a = fxCenter(sourceEl), b = fxCenter(targetEl);
  if(!layer || !a || !b){ done?.(); return; }
  const col = FX_SCHOOL_COLOR[school] || FX_SCHOOL_COLOR.arcane;
  const el = document.createElement('i');
  el.className = 'fx-bolt' + (big ? ' big' : '');
  el.style.cssText = `left:${a.x}px;top:${a.y}px;--fx:${col}`;
  layer.appendChild(el);
  const an = fxAnim(el, [{ transform:'translate(-50%,-50%) scale(.6)' }, { transform:`translate(calc(-50% + ${b.x - a.x}px), calc(-50% + ${b.y - a.y}px)) scale(1)` }], 230, { easing:'ease-in' });
  const end = () => { el.remove(); done?.(); };
  if(an) an.onfinish = end; else end();
}
function fxBurst(targetEl, school, big){
  const layer = $('float-layer'), c = fxCenter(targetEl); if(!layer || !c) return;
  const el = document.createElement('i');
  el.className = school === 'physical' ? 'fx-slash' : 'fx-burst';
  if(big) el.classList.add('big');
  el.style.cssText = `left:${c.x}px;top:${c.y}px;--fx:${FX_SCHOOL_COLOR[school] || '#fff'}`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 340);
}

/* 普攻 */
function showBasicAttackFx(sourceEl, targetEl, opts){
  if(fxOff() || !sourceEl || !targetEl) return;
  fxLunge(sourceEl, targetEl, opts?.crit ? 22 : 14);
  if(opts?.crit) fxBurst(targetEl, 'physical', true);
}
/* 技能起手:头像闪出技能图标 */
function showSkillCastFx(sourceEl, sk, opts){
  if(fxOff() || !sourceEl) return;
  const col = FX_SCHOOL_COLOR[fxSchool(opts?.skillKey, sk, opts)] || '#fff';
  fxAnim(sourceEl, [{ boxShadow:`0 0 0 0 ${col}` }, { boxShadow:`0 0 20px 5px ${col}` }, { boxShadow:'0 0 0 0 transparent' }], 420);
  if(opts?.skillKey){
    const btn = document.querySelector(`#skill-bar [data-skill="${opts.skillKey}"]`);
    fxAnim(btn, [{ transform:'none' }, { transform:'translateY(-5px) scale(1.1)', filter:'brightness(1.6)' }, { transform:'none' }], 320);
  }
}
/* 技能命中:飞行物 → 爆开 → 受击 */
function showSkillImpactFx(sourceEl, targetEl, sk, opts){
  if(fxOff() || !targetEl) return;
  const school = fxSchool(opts?.skillKey, sk, opts);
  const big = !!opts?.crit || !!opts?.empowered || (opts?.amount || 0) >= (opts?.targetMax || Infinity) * 0.12;
  const land = () => {
    fxBurst(targetEl, school, big);
    fxHit(targetEl, school === 'heal' ? 'heal' : (opts?.actor === 'boss' ? 'danger' : (big ? 'crit' : 'hit')));
    if(opts?.actor === 'boss' && big) stageShakeFx();
  };
  if(!sourceEl || sourceEl === targetEl || opts?.trail === false) land();
  else if(school === 'physical'){ fxLunge(sourceEl, targetEl, 26); setTimeout(land, 110); }
  else fxProjectile(sourceEl, targetEl, school, big, land);
}
function showSkillSelfFx(sourceEl, sk, opts){
  if(fxOff()) return;
  const school = fxSchool(opts?.skillKey, sk, opts);
  fxHit(sourceEl, school === 'heal' ? 'heal' : school === 'shield' ? 'shield' : 'artifact');
}
function showAllySummonStrikeFx(unit, mon){ if(!fxOff()) fxBurst(monsterFloatAnchor(mon), 'physical', false); }
function showMonsterDeathFx(mon){
  if(fxOff()) return;
  const el = document.querySelector(`#mon-list [data-uid="${mon._uid}"]`);
  fxAnim(el, [{ opacity:1, transform:'none' }, { opacity:0, transform:'translateX(24px) scale(.92)' }], 320, { fill:'forwards' });
  if(mon.isBoss) stageShakeFx();
}
function stageShakeFx(){
  if(fxOff()) return;
  fxAnim($('arena'), [{ transform:'none' }, { transform:'translate(-5px,2px)' }, { transform:'translate(5px,-2px)' }, { transform:'translate(-3px,1px)' }, { transform:'none' }], 260);
}

/* ---------- 提示横幅:只报告真正影响战局的事 ---------- */
let _calloutTimer = 0;
function battleCallout(text, kind){
  const el = $('battle-callout'); if(!el || document.hidden) return;
  el.textContent = text;
  el.className = `battle-callout show ${kind || ''}`;
  clearTimeout(_calloutTimer);
  _calloutTimer = setTimeout(() => el.classList.remove('show'), 1700);
}
function showInterruptFx(mon, result){
  if(result === 'immune'){ battleCallout('这个技能无法打断', 'bad'); return; }
  battleCallout(result === 'perfect' ? '打断大招!首领露出破绽' : '打断成功', 'good');
  stageShakeFx();
}
function showBossPhaseFx(mon, title, opts){ battleCallout(`${opts?.icon || '⚔️'} ${mon?.bossName || mon?.name || '首领'} · ${title}`, 'bad'); stageShakeFx(); }
function showSkillDeniedFx(skillKey){
  const btn = document.querySelector(`#skill-bar [data-skill="${skillKey}"]`);
  fxAnim(btn, [{ transform:'none' }, { transform:'translateX(-4px)' }, { transform:'translateX(4px)' }, { transform:'none' }], 200);
}
