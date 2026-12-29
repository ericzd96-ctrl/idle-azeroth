/* combat/talent_effects.js — 天赋触发、光环、持续伤害、元素反应与技能标记基础 */

/* ---------- 天赋特效运行时 ---------- */
function talentAuraMeta(key){ return (typeof TALENT_AURA_LIBRARY === 'object' && TALENT_AURA_LIBRARY[key]) || null; }
function talentFxList(){
  const tfx = state._talentFx || [];
  const sfx = state._setFx || [];
  const afx = state._artifactFx || [];
  return tfx.concat(sfx, afx);
}
function ensureTalentState(){
  if(!state.talentAuras) state.talentAuras = {};
  if(!state.talentState) state.talentState = { cds:{}, flags:{}, shield:0 };
  if(!state.talentState.cds) state.talentState.cds = {};
  if(!state.talentState.flags) state.talentState.flags = {};
  if(typeof state.talentState.shield !== 'number') state.talentState.shield = 0;
  if(typeof state.talentState.shieldExpire !== 'number') state.talentState.shieldExpire = 0;
  return state.talentState;
}
function pruneTalentAuras(now){
  if(!state.talentAuras) return false;
  let changed = false;
  for(const [k, expire] of Object.entries(state.talentAuras)){
    if(!(expire > now)){ delete state.talentAuras[k]; changed = true; }
  }
  return changed;
}
function hasTalentAura(key){ return !!(state.talentAuras && state.talentAuras[key] > Date.now()); }
function addTalentAura(key, quiet){
  const meta = talentAuraMeta(key);
  if(!meta) return;
  ensureTalentState();
  const now = Date.now();
  const expire = now + (meta.duration || 5000);
  if((state.talentAuras[key] || 0) >= expire - 250) return;
  state.talentAuras[key] = expire;
  if(!quiet) showFloat($('hero-emoji'), meta.icon || '✨', '#6ee7b7', { variant:'heal', scale:1.04 });
  if(typeof pulseCombatEl === 'function') pulseCombatEl($('hero-emoji'), 'heal', 240);
  recomputeStats();
  markDirty('hero');
}
function addTalentShield(amount, quiet, durationMs){
  amount = Math.max(0, Math.floor(amount || 0));
  if(amount <= 0) return 0;
  const rt = ensureTalentState();
  const maxHp = Math.max(1, state.hero?.hpMax || 1);
  rt.shield += amount;
  rt.shieldExpire = Math.max(rt.shieldExpire || 0, Date.now() + (durationMs || 10000));   // 护盾有持续时间, 到期自动消失(不再每波清盾)
  if(!quiet) showFloat($('hero-emoji'), '🛡️+' + amount, '#93c5fd', { variant:'shield', scale:1.04 });
  if(typeof pulseCombatEl === 'function') pulseCombatEl($('hero-emoji'), 'shield', 260);
  markDirty('hero');
  return amount;
}
const SHIELD_ABSORB_RATIO = 0.75;
const BOSS_SKILL_HEAL_MULT = 0.5;
function shieldAbsorbAmount(pool, amount){
  pool = Math.max(0, Math.floor(pool || 0));
  amount = Math.max(0, Math.floor(amount || 0));
  if(pool <= 0 || amount <= 0) return 0;
  const perHitCap = Math.max(1, Math.floor(amount * SHIELD_ABSORB_RATIO));
  return Math.min(pool, perHitCap);
}
function bossSkillHealPct(value){
  value = +value || 0;
  if(value <= 0) return 0;
  return +(value * BOSS_SKILL_HEAL_MULT).toFixed(3);
}
function bossSkillHealAmount(mon, value){
  if(!mon || !(mon.hpMax > 0)) return 0;
  const pct = bossSkillHealPct(value);
  if(pct <= 0) return 0;
  return Math.max(1, Math.floor(mon.hpMax * pct));
}
function absorbTalentShield(amount){
  amount = Math.max(0, Math.floor(amount || 0));
  if(amount <= 0) return 0;
  const rt = ensureTalentState();
  if(rt.shield <= 0) return amount;
  const absorb = shieldAbsorbAmount(rt.shield, amount);
  rt.shield -= absorb;
  showFloat($('hero-emoji'), '🛡️-' + absorb, '#93c5fd', { variant:'shield-break', scale:1.02 });
  if(typeof pulseCombatEl === 'function') pulseCombatEl($('hero-emoji'), 'shield', 260);
  markDirty('hero');
  return amount - absorb;
}
function talentCooldownReady(key, cooldownMs, now){
  if(!cooldownMs) return true;
  const rt = ensureTalentState();
  if((rt.cds[key] || 0) > now) return false;
  rt.cds[key] = now + cooldownMs;
  return true;
}
function skillMatches(fx, skillKey){
  if(!fx.skill) return true;
  return Array.isArray(fx.skill) ? fx.skill.includes(skillKey) : fx.skill === skillKey;
}
function monsterStateActive(mon, stateKey){
  if(!mon || !stateKey) return false;
  const now = Date.now();
  if(stateKey === 'dot') return getMonsterDotDps(mon, now) > 0;
  if(stateKey === 'slow') return !!(mon.slowUntil > now);
  if(stateKey === 'sunder') return !!(mon.sunderUntil > now);
  if(stateKey === 'boss') return !!mon.isBoss;
  if(mon._skillStates && mon._skillStates[stateKey] > now) return true;
  return false;
}
function monsterStateCount(mon, now){
  if(!mon) return 0;
  const ts = now || Date.now();
  let count = 0;
  if(mon.slowUntil > ts) count++;
  if(mon.sunderUntil > ts) count++;
  if(mon._skillStates) for(const until of Object.values(mon._skillStates)) if(until > ts) count++;
  return count;
}
function ensureMonsterDots(mon, now){
  if(!mon) return {};
  now = now || Date.now();
  if(!mon._dots) mon._dots = {};
  if(!mon._dotLegacyImported && mon.dot > 0 && mon.dotEnd > now){
    mon._dots._legacy = { key:'_legacy', name:'灼烧/中毒', icon:'🔥', dps:mon.dot, expire:mon.dotEnd };
  }
  mon._dotLegacyImported = true;
  for(const [key, dot] of Object.entries(mon._dots)){
    if(!dot || !(dot.expire > now) || !(dot.dps > 0)) delete mon._dots[key];
  }
  let total = 0, latest = 0;
  for(const dot of Object.values(mon._dots)){
    total += dot.dps || 0;
    latest = Math.max(latest, dot.expire || 0);
  }
  mon.dot = total > 0 ? total : 0;
  mon.dotEnd = latest > now ? latest : 0;
  return mon._dots;
}
function getMonsterDots(mon, now){
  return Object.values(ensureMonsterDots(mon, now)).sort((a, b) => (b.dps || 0) - (a.dps || 0));
}
function getMonsterDotCount(mon, now){
  return getMonsterDots(mon, now).length;
}
function monsterHasDotKey(mon, dotKey, now){
  if(!mon || !dotKey) return false;
  const dots = ensureMonsterDots(mon, now);
  return !!(dots && dots[dotKey] && dots[dotKey].expire > (now || Date.now()));
}
function getMonsterDotDps(mon, now){
  ensureMonsterDots(mon, now);
  return mon && mon.dot > 0 ? mon.dot : 0;
}
function applyMonsterDot(mon, dotKey, dps, durMs, meta){
  if(!mon || !(dps > 0)) return 0;
  const now = Date.now();
  ensureMonsterDots(mon, now);
  const key = dotKey || '_generic';
  const expire = now + (durMs || 5000);
  const prev = mon._dots[key];
  mon._dots[key] = {
    key,
    name: meta?.name || prev?.name || '持续伤害',
    icon: meta?.icon || prev?.icon || '🔥',
    source: meta?.source || prev?.source || key,
    dps: Math.max(prev?.dps || 0, Math.floor(dps)),
    expire: Math.max(prev?.expire || 0, expire),
  };
  ensureMonsterDots(mon, now);
  return mon._dots[key].dps;
}
function tickMonsterDots(mon, now, tickInterval){
  let total = getMonsterDotDps(mon, now);
  if(total <= 0) return 0;
  if(now - (mon._lastDotTick || 0) <= tickInterval) return 0;
  mon._lastDotTick = now;
  total = monsterIncomingDamage(mon, total);
  mon.hp -= total;
  trackDmg('hero', total);
  return total;
}
function consumeMonsterDots(mon, keys){
  if(!mon) return 0;
  const now = Date.now();
  const dots = ensureMonsterDots(mon, now);
  let removed = 0;
  const dotKeys = keys ? (Array.isArray(keys) ? keys : [keys]) : Object.keys(dots);
  for(const key of dotKeys){
    const dot = dots[key];
    if(!dot) continue;
    removed += dot.dps || 0;
    delete dots[key];
  }
  ensureMonsterDots(mon, now);
  return removed;
}
function clearMonsterState(mon, stateKey){
  if(!mon || !stateKey) return;
  if(stateKey === 'slow') mon.slowUntil = 0;
  else if(stateKey === 'sunder') mon.sunderUntil = 0;
  else if(mon._skillStates) delete mon._skillStates[stateKey];
}
function ensureSkillRuntime(){
  if(!state.skillRuntime) state.skillRuntime = { auras:{} };
  if(!state.skillRuntime.auras) state.skillRuntime.auras = {};
  return state.skillRuntime;
}
function pruneSkillAuras(now){
  const rt = ensureSkillRuntime();
  let changed = false;
  for(const [key, aura] of Object.entries(rt.auras)){
    if(!aura) { delete rt.auras[key]; changed = true; continue; }
    if(aura.expire && aura.expire <= now){ delete rt.auras[key]; changed = true; }
  }
  return changed;
}
function getSkillAura(key){
  const rt = ensureSkillRuntime();
  const aura = rt.auras[key];
  if(!aura) return null;
  if(aura.expire && aura.expire <= Date.now()){ delete rt.auras[key]; return null; }
  return aura;
}
function skillAuraStacks(key){
  return getSkillAura(key)?.stacks || 0;
}
function hasSkillAura(key){
  return skillAuraStacks(key) > 0;
}
function addSkillAura(key, cfg){
  if(!key) return 0;
  const rt = ensureSkillRuntime();
  const now = Date.now();
  const prev = getSkillAura(key) || { stacks:0, expire:0 };
  const add = cfg?.add || 0;
  const max = cfg?.max || prev.max || 1;
  const duration = cfg?.duration || prev.duration || 0;
  const nextStacks = Math.max(0, Math.min(max, (prev.stacks || 0) + add));
  if(nextStacks <= 0){ delete rt.auras[key]; return 0; }
  rt.auras[key] = {
    key,
    icon: cfg?.icon || prev.icon || '',
    name: cfg?.name || prev.name || '',
    desc: cfg?.desc || prev.desc || '',
    stacks: nextStacks,
    max,
    duration,
    expire: duration ? now + duration : 0,
  };
  return nextStacks;
}
function consumeSkillAura(key, cfg){
  const aura = getSkillAura(key);
  if(!aura) return 0;
  if(cfg?.all){ const out = aura.stacks || 0; ensureSkillRuntime().auras[key] = null; delete ensureSkillRuntime().auras[key]; return out; }
  const add = cfg?.add || -1;
  return addSkillAura(key, { add, max:aura.max, duration:aura.duration });
}
function buffActive(buffKey, now){
  return !!(buffKey && state.buffs && state.buffs[buffKey] > (now || Date.now()));
}
function healFromPct(base, pct){
  if(!(pct > 0) || !(base > 0)) return 0;
  return Math.max(1, Math.floor(base * pct));
}
function skillFxMeta(skillKey, sk){ return (sk && sk.fx) || {}; }
function calcSkillRuntimeBonus(skillKey, sk, mon, now){
  const fx = skillFxMeta(skillKey, sk);
  let mult = 1;
  let forceCrit = false;
  const dotCount = getMonsterDotCount(mon, now);
  if(fx.bonusStates){
    for(const [stateKey, pct] of Object.entries(fx.bonusStates)){
      if(monsterStateActive(mon, stateKey)) mult *= 1 + pct;
    }
  }
  if(fx.bonusPerDot && dotCount > 0) mult *= 1 + dotCount * fx.bonusPerDot;
  if(fx.executeThreshold && fx.bonusVsLowHp && mon && mon.hp > 0 && mon.hp <= mon.hpMax * fx.executeThreshold) mult *= 1 + fx.bonusVsLowHp;
  if(fx.bonusIfBuff){
    for(const [buffKey, pct] of Object.entries(fx.bonusIfBuff)) if(buffActive(buffKey, now)) mult *= 1 + pct;
  }
  if(fx.forceCritIfBuff && buffActive(fx.forceCritIfBuff, now)) forceCrit = true;
  if(fx.forceCritIfState && monsterStateActive(mon, fx.forceCritIfState)) forceCrit = true;
  if(fx.forceCritIfDotCount && dotCount >= fx.forceCritIfDotCount) forceCrit = true;
  const coreMod = calcSpecCoreRuntimeBonus(skillKey, sk, mon, now, dotCount);
  if(coreMod.mult) mult *= coreMod.mult;
  if(coreMod.forceCrit) forceCrit = true;
  return { fx, mult, forceCrit, dotCount };
}
function applySkillFollowupDamage(mon, amount, icon, color, now){
  now = now || Date.now();
  amount = Math.max(0, Math.floor(amount || 0));
  if(!mon || mon.hp <= 0 || amount <= 0) return 0;
  const shieldResult = absorbMonsterBarrier(mon, amount, icon || '🛡️');
  amount = shieldResult.remaining;
  const dr = monsterDamageReduction(mon, now);
  if(dr && amount > 0) amount = Math.max(1, Math.floor(amount * (1 - dr)));
  if(amount <= 0) return 0;
  mon.hp -= amount;
  trackDmg('hero', amount);
  showMonsterFloat(mon, (icon || '✨') + '-' + amount, color || '#fbbf24', { important:true });
  return amount;
}
function splashSkillDamage(sourceMon, amount, pct, icon, now){
  if(!(pct > 0) || !(amount > 0)) return 0;
  let total = 0;
  for(const other of state.currentMonsters){
    if(other === sourceMon || other.hp <= 0) continue;
    total += applySkillFollowupDamage(other, amount * pct, icon || '💥', '#f59e0b', now);
  }
  return total;
}
function specEngineFxBonus(field){
  let total = specMasteryEngineBonus(field);
  for(const fx of talentFxList()){
    if(!fx || fx.type !== 'specEngine') continue;
    total += +(fx[field] || 0);
  }
  if(field === 'resource') return Math.floor(total);
  return total;
}
function specEngineFxMult(field){
  return 1 + specEngineFxBonus(field) / 100;
}
