/* combat/skill_systems.js — 技能循环机制:回响、编织、节奏、控制、弱点、过载、资源、收割、契约、领域、蓄能、符文 */
function applySkillHitEffects(skillKey, sk, mon, dmgDone, ctx){
  const fx = skillFxMeta(skillKey, sk);
  const now = ctx?.now || Date.now();
  if(!mon || dmgDone <= 0) return;
  if(fx.consumeDots) consumeMonsterDots(mon, fx.consumeDotKeys);
  if(sk.dot){
    const dotKey = fx.applyDotKey || ('skill:' + skillKey);
    applyMonsterDot(mon, dotKey, Math.floor(dmgDone * (fx.dotPct || 0.15) * (1 + (state.hero.dotBonus || 0) / 100)), fx.dotMs || 5000, { icon: fx.dotIcon || sk.icon || '🔥', name: fx.dotName || sk.name || '持续伤害', source: skillKey });
  }
  if(fx.applyTargetState) applyMonsterState(mon, fx.applyTargetState, fx.stateDurationMs || 6000);
  if(fx.healFromDamagePct) healHeroAmount(healFromPct(dmgDone, fx.healFromDamagePct), sk.icon || '💚', '#6ee7b7');
  if(fx.healFromDamagePctIfBuff && buffActive(fx.healFromDamagePctIfBuff.key, now)) healHeroAmount(healFromPct(dmgDone, fx.healFromDamagePctIfBuff.pct || 0), sk.icon || '💚', '#6ee7b7');
  if(fx.healBonusIfSelfHpBelow && state.hp / Math.max(1, state.hero.hpMax) <= (fx.healBonusIfSelfHpBelow || 0.5)) healHeroAmount(healFromPct(state.hero.hpMax, fx.extraHealPct || 0), '💚', '#6ee7b7');
  if(fx.shieldFromDamagePct) addTalentShield(healFromPct(dmgDone, fx.shieldFromDamagePct), true);
  if(fx.resourceGain) grantTalentResource(fx.resourceGain);
  if(fx.consumeState){
    const states = Array.isArray(fx.consumeState) ? fx.consumeState : [fx.consumeState];
    for(const stateKey of states) clearMonsterState(mon, stateKey);
  }
  if(fx.extraHitPct) applySkillFollowupDamage(mon, dmgDone * fx.extraHitPct, sk.icon || '✨', '#fbbf24', now);
  if(fx.extraHitPctIfBuff && buffActive(fx.extraHitPctIfBuff.key, now)) applySkillFollowupDamage(mon, dmgDone * (fx.extraHitPctIfBuff.pct || 0), sk.icon || '✨', '#fbbf24', now);
  if(fx.splashPct && !ctx?.isAOE) splashSkillDamage(mon, dmgDone, fx.splashPct, sk.icon || '💥', now);
  if(fx.spreadDotsPct) spreadDotFromMonster(mon, fx.spreadDotsPct, fx.dotMs || 5000);
  if(fx.resourceGainOnKill && mon.hp <= 0) grantTalentResource(fx.resourceGainOnKill);
  processSpecCore(skillKey, sk, mon, dmgDone, Object.assign({ now, hit:true }, ctx || {}));
}
function applySkillHealEffects(skillKey, sk, amount, overheal){
  const fx = skillFxMeta(skillKey, sk);
  if(fx.shieldFromOverhealPct && overheal > 0) addTalentShield(Math.floor(overheal * fx.shieldFromOverhealPct), true);
  if(fx.shieldFromHealPct && amount > 0) addTalentShield(Math.floor(amount * fx.shieldFromHealPct), true);
  if(fx.shieldBonusIfBuff && buffActive(fx.shieldBonusIfBuff.key)) addTalentShield(Math.floor(amount * (fx.shieldBonusIfBuff.pct || 0)), true);
  const now = Date.now();
  processSpecCore(skillKey, sk, null, amount, { overheal, heal:true, now });
}
function ensureClassRuntime(){
  if(!state.classRuntime) state.classRuntime = { cds:{} };
  if(!state.classRuntime.cds) state.classRuntime.cds = {};
  return state.classRuntime;
}
function classRuntimeReady(key, cooldownMs, now){
  const rt = ensureClassRuntime();
  const ts = now || Date.now();
  if((rt.cds[key] || 0) > ts) return false;
  rt.cds[key] = ts + (cooldownMs || 0);
  return true;
}
function activeHeroClassKey(){ return state.cls || ''; }
function activeHeroSpecKey(){ return state.specialization || ''; }
