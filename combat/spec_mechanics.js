/* combat/spec_mechanics.js — 专精核心、姿态、技能链与职业机制 */
function currentSpecCoreForCombat(){
  if(typeof currentSpecCoreSystem === 'function') return currentSpecCoreSystem();
  if(typeof globalThis?.currentSpecCoreSystem === 'function') return globalThis.currentSpecCoreSystem();
  return null;
}
function coreRegexMatches(re, text){
  if(!re) return false;
  if(re.global || re.sticky) re.lastIndex = 0;
  return re.test(text || '');
}
function ensureSpecCoreRuntime(sys, now){
  const rt = ensureSkillRuntime();
  if(!rt.specCore) rt.specCore = {};
  const cls = activeHeroClassKey();
  const spec = activeHeroSpecKey();
  const ts = now || Date.now();
  if(!sys || rt.specCore.cls !== cls || rt.specCore.spec !== spec || rt.specCore.systemKey !== sys.key || (rt.specCore.expire && rt.specCore.expire <= ts)){
    rt.specCore = { cls, spec, systemKey:sys?.key || '', stacks:0, max:sys?.max || 6, expire:0, lastMarker:'' };
    if(!sys) consumeSkillAura('spec_core', { all:true });
  }
  return rt.specCore;
}
function syncSpecCoreAura(sys, core, now){
  const rt = ensureSkillRuntime();
  if(!sys || !core || !(core.stacks > 0)){
    delete rt.auras.spec_core;
    return;
  }
  const max = sys.max || core.max || 6;
  rt.auras.spec_core = {
    key:'spec_core',
    icon:sys.icon || '✦',
    name:sys.name || '专精核心',
    desc:(sys.desc || '当前专精独有核心资源') + ` 当前 ${core.stacks || 0}/${max}。满层收束: ${sys.payoff?.hint || '触发专属爆发效果'}`,
    stacks:Math.max(0, Math.min(max, core.stacks || 0)),
    max,
    duration:sys.durationMs || 18000,
    expire:core.expire || ((now || Date.now()) + (sys.durationMs || 18000)),
  };
}
function currentSpecCoreState(now){
  const sys = currentSpecCoreForCombat();
  if(!sys) return null;
  const core = ensureSpecCoreRuntime(sys, now);
  if(core.expire && core.expire <= (now || Date.now())){
    core.stacks = 0;
    core.expire = 0;
    syncSpecCoreAura(sys, core, now);
  }
  return { sys, core };
}
function addSpecCoreStacks(sys, amount, reason, now){
  if(!sys || !(amount > 0)) return 0;
  const core = ensureSpecCoreRuntime(sys, now);
  const max = sys.max || core.max || 6;
  const before = core.stacks || 0;
  core.stacks = Math.max(0, Math.min(max, before + amount));
  core.max = max;
  core.expire = (now || Date.now()) + (sys.durationMs || 18000);
  syncSpecCoreAura(sys, core, now);
  markDirty('skills','hero');
  return core.stacks;
}
function resetSpecCore(sys, now){
  const core = ensureSpecCoreRuntime(sys, now);
  core.stacks = 0;
  core.expire = 0;
  syncSpecCoreAura(sys, core, now);
}
function calcSpecCoreRuntimeBonus(skillKey, sk, mon, now, dotCount){
  const stateCore = currentSpecCoreState(now);
  if(!stateCore || !sk || sk.type !== 'dmg') return { mult:1, forceCrit:false };
  const { sys, core } = stateCore;
  const stacks = core.stacks || 0;
  if(stacks <= 0) return { mult:1, forceCrit:false };
  const text = skillTextForReaction(skillKey, sk, {});
  const spender = coreRegexMatches(sys.spender, text);
  const passive = sys.passive || {};
  const payoff = sys.payoff || {};
  let mult = 1 + stacks * (passive.damagePctPerStack || 0) * 1;
  let forceCrit = false;
  if(spender){
    mult *= 1 + stacks * (payoff.damagePctPerStack || 0) * masteryCoreMult();
    if(payoff.forceCrit && stacks >= (sys.threshold || sys.max || 6)) forceCrit = true;
  }
  if(payoff.forceCritIfDot && dotCount > 0 && spender) forceCrit = true;
  if(payoff.forceCritIfState && monsterStateActive(mon, payoff.forceCritIfState) && spender) forceCrit = true;
  return { mult, forceCrit };
}
function calcSpecCoreHealMult(skillKey, sk, now){
  const stateCore = currentSpecCoreState(now);
  if(!stateCore || !sk || sk.type !== 'heal') return 1;
  const { sys, core } = stateCore;
  const stacks = core.stacks || 0;
  if(stacks <= 0) return 1;
  const passive = sys.passive || {};
  const payoff = sys.payoff || {};
  const spender = coreRegexMatches(sys.spender, skillTextForReaction(skillKey, sk, { heal:true }));
  return 1 + stacks * (passive.healPctPerStack || 0) * masteryCoreMult() + (spender ? stacks * (payoff.healPctPerStack || 0) * masteryCoreMult() : 0);
}
function specCoreGainForSkill(sys, skillKey, sk, ctx){
  if(!sys || !sk) return 0;
  const gain = sys.gain || {};
  const text = skillTextForReaction(skillKey, sk, ctx || {});
  let add = 0;
  if(sk.type === 'dmg') add += gain.dmg || 0;
  if(sk.type === 'heal' || ctx?.heal) add += gain.heal || 0;
  if(sk.type === 'buff' || ctx?.buff) add += gain.buff || 0;
  if(sk.type === 'summon' || sk.summonCount || ctx?.summoned) add += gain.summon || 0;
  if(isDefensiveSkill(skillKey, sk)) add += gain.defensive || 0;
  if(sk.dot || /持续|流血|中毒|灼烧|点燃|腐蚀|痛/.test(sk.desc || '')) add += gain.dot || 0;
  if(coreRegexMatches(sys.generator, text)) add += gain.generatorAdd || 0;
  if(add > 0) add *= specEngineFxMult('coreGainPct');
  return Math.max(0, Math.floor(add));
}
function applySpecCorePayoff(sys, target, value, sk, skillKey, ctx, now, stacks){
  const payoff = sys?.payoff || {};
  const base = Math.max(1, Math.floor(value || state.hero.atk || state.hero.hpMax * 0.04 || 1));
  const dmgMult = masteryCoreMult();
  const supportMult = masteryCoreMult();
  let fired = false;
  if(target && target.hp > 0){
    if(payoff.state) applyMonsterState(target, payoff.state, payoff.stateMs || 9000);
    if(payoff.damagePct || payoff.damagePctPerStack){
      const pct = (payoff.damagePct || 0) + stacks * (payoff.damagePctPerStack || 0);
      if(pct > 0) fired = applySkillFollowupDamage(target, base * pct * dmgMult, sys.icon || sk?.icon || '✦', '#facc15', now) > 0 || fired;
    }
    if(payoff.extraHitPct) fired = applySkillFollowupDamage(target, base * payoff.extraHitPct * dmgMult, sys.icon || sk?.icon || '✦', '#fde68a', now) > 0 || fired;
    if(payoff.splashPct && !ctx?.isAOE) fired = splashSkillDamage(target, base * dmgMult, payoff.splashPct, sys.icon || sk?.icon || '✦', now) > 0 || fired;
    if(payoff.dotPct) applyMonsterDot(target, 'specCore:' + sys.key, Math.max(1, Math.floor(base * payoff.dotPct * dmgMult)), payoff.dotMs || 8500, { icon:sys.icon || sk?.icon || '✦', name:sys.name || '专精核心', source:'specCore' });
    if(payoff.spreadDotPct) spreadDotFromMonster(target, payoff.spreadDotPct * masteryCoreMult(), payoff.dotMs || 8500);
    if(payoff.consumeDots){
      const removed = consumeMonsterDots(target);
      if(removed > 0) applySkillFollowupDamage(target, removed * (payoff.consumeDotBurst || 1.1) * dmgMult, sys.icon || '☠️', '#c084fc', now);
    }
  }
  if(payoff.healPct) healHeroAmount(Math.floor(state.hero.hpMax * payoff.healPct * supportMult), sys.icon || sk?.icon || '✦', '#6ee7b7', 'hero', sys.name || '专精核心');
  if(payoff.shieldPct) addTalentShield(Math.floor((state.hero.hpMax * payoff.shieldPct + (state.hero.def || 0) * (payoff.defShieldScale || 0.35)) * supportMult), true, payoff.shieldMs || 9500);
  if(payoff.resource) grantTalentResource(payoff.resource);
  if(payoff.cooldownPct) resetSkillCooldown(skillKey, payoff.cooldownPct);
  if(payoff.buff) grantSpecTacticBuff(payoff.buff, payoff.buffMs || 4500, now);
  if(payoff.summon) specTacticSummon(payoff.summon, now);
  if(payoff.companionHealPct || payoff.companionShieldPct) applyCompanionClassSupport({ companionHealPct:(payoff.companionHealPct || 0) * supportMult, companionShieldPct:(payoff.companionShieldPct || 0) * supportMult }, sk, base, now);
  battleCallout(`${sys.icon} ${sys.name} · ${sk?.name || '终结'}!`, 'burst');
  if(target) fxBurst(monsterFloatAnchor(target), fxSchool(skillKey, sk), true);
  log(`${sys.icon || '✦'} ${sys.name}终结: ${sk?.name || ''}`,'epic');
  markDirty('skills','hero','companion');
  return fired;
}
function processSpecCore(skillKey, sk, mon, value, ctx){
  const sys = currentSpecCoreForCombat();
  if(!sys || !sk) return false;
  const now = ctx?.now || Date.now();
  const core = ensureSpecCoreRuntime(sys, now);
  const marker = `${skillKey}:${now}:${ctx?.isAOE ? 'aoe' : 'one'}:${ctx?.heal ? 'heal' : ''}:${ctx?.buff ? 'buff' : ''}:${ctx?.summoned ? 'summon' : ''}`;
  if(core.lastMarker === marker) return false;
  core.lastMarker = marker;
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  const gained = specCoreGainForSkill(sys, skillKey, sk, ctx || {});
  const stacks = addSpecCoreStacks(sys, gained, sk.name || '', now);
  const threshold = sys.threshold || sys.max || 6;
  const text = skillTextForReaction(skillKey, sk, ctx || {});
  const spender = coreRegexMatches(sys.spender, text);
  if(stacks >= threshold && (spender || sys.autoTrigger)){
    const key = `spec-core:${activeHeroClassKey()}:${activeHeroSpecKey()}:${sys.key}`;
    if(classRuntimeReady(key, sys.cooldownMs || 4800, now)){
      applySpecCorePayoff(sys, target, value, sk, skillKey, ctx || {}, now, stacks);
      resetSpecCore(sys, now);
      return true;
    }
  }
  return gained > 0;
}
function skillTextForReaction(skillKey, sk, ctx){
  return [
    skillKey || '',
    sk?.name || '',
    sk?.desc || '',
    sk?.type || '',
    ctx?.heal ? '治疗' : '',
    ctx?.buff ? '增益' : '',
    ctx?.summoned ? '召唤' : '',
  ].join(' ');
}
function grantSpecTacticBuff(buffKey, durMs, now){
  if(!buffKey) return;
  if(!state.buffs) state.buffs = {};
  state.buffs[buffKey] = Math.max(state.buffs[buffKey] || 0, (now || Date.now()) + (durMs || 4500));
  recomputeStats();
}
function specTacticSummon(kind, now){
  if(typeof summonAlliedUnits !== 'function') return false;
  const demon = kind === 'demon';
  const beast = kind === 'beast';
  if(!demon && !beast) return false;
  return summonAlliedUnits({
    name:demon ? '恶魔传送门' : '兽群围猎',
    icon:demon ? '😈' : '🐾',
    type:'summon',
    summonCount:1,
    summonCap:demon ? 2 : 2,
    summonTheme:demon ? 'demon' : 'beast',
    summonDuration:demon ? 18000 : 16000,
    summonPower:demon ? 0.58 : 0.50,
    summonSkillSlots:2,
    summonSplashPct:demon ? 0.12 : 0.08,
    summonBonusVsBoss:0.16
  }, now, { id:'spec-tactic:' + kind, source:'hero', name:'专精战术', icon:demon ? '😈' : '🐾', lvl:state.hero.lvl, atk:state.hero.atk, def:state.hero.def, hpMax:state.hero.hpMax, crit:state.hero.crit, critd:state.hero.critd });
}
function applyCompanionClassSupport(fx, sk, amount, now){
  if(!fx || typeof companionTargetable !== 'function' || !companionTargetable() || typeof computeCompanionStats !== 'function') return;
  const st = computeCompanionStats();
  if(!st || compDowned()) return;
  if(fx.companionHealPct){
    healCompanionAmount(Math.floor(st.hpMax * fx.companionHealPct), sk?.icon || '💚', '#6ee7b7', 'hero', sk?.name || '职业支援');
  }
  if(fx.companionShieldPct){
    addCompanionBarrier(Math.floor(st.hpMax * fx.companionShieldPct), sk?.icon || '🛡️', '#93c5fd');
  }
  if(fx.companionBuff){
    if(!state._compBuffs) state._compBuffs = {};
    state._compBuffs[fx.companionBuff] = now + (fx.companionBuffMs || 8000);
    markDirty('companion');
  }
}
