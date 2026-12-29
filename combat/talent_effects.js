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
  trackShield('hero', amount, '护盾');
  if(!quiet) showFloat($('hero-emoji'), '🛡️+' + amount, '#93c5fd', { variant:'shield', scale:1.04 });
  if(typeof pulseCombatEl === 'function') pulseCombatEl($('hero-emoji'), 'shield', 260);
  showGuardianTriggerFx($('hero-emoji'), 'shield', amount, {
    target:'hero',
    max:maxHp,
    quiet:!!quiet,
    important:!quiet || amount >= Math.max(1, maxHp * 0.045),
    label:'护盾'
  });
  if((!quiet || amount >= Math.max(1, maxHp * 0.045)) && typeof stageEdgeFx === 'function') stageEdgeFx('shield', { intensity:0.78 });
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
  showDefenseOutcomeFx($('hero-emoji'), 'absorb', {
    target:'hero',
    amount:absorb,
    max:state.hero?.hpMax || 1,
    important:absorb >= Math.max(1, amount * 0.55) || absorb >= Math.max(1, (state.hero?.hpMax || 1) * 0.08),
    label:'吸收'
  });
  if(absorb >= Math.max(1, amount * 0.55) || absorb >= Math.max(1, (state.hero?.hpMax || 1) * 0.08)){
    combatCueToast('护盾吸收', '挡下 '+fmt(absorb), 'shield');
    if(typeof stageEdgeFx === 'function') stageEdgeFx('shield', { intensity:0.92 });
  }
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
  showStatusSigilFx(monsterFloatAnchor(mon), dotKey || 'dot', {
    target:mon._uid || mon.name || 'monster',
    kind:'dot',
    icon:meta?.icon || mon._dots[key].icon || '☠️',
    label:meta?.name || mon._dots[key].name || '持续伤害',
    important:!!mon.isBoss
  });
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
function skillBonusPctFromMap(map, key){
  if(!map || !key) return 0;
  return map[key] || 0;
}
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
  if(fx.bonusPerAuraStack && fx.bonusPerAuraStack.key){
    mult *= 1 + skillAuraStacks(fx.bonusPerAuraStack.key) * (fx.bonusPerAuraStack.pct || 0);
  }
  if(fx.bonusIfBuff){
    for(const [buffKey, pct] of Object.entries(fx.bonusIfBuff)) if(buffActive(buffKey, now)) mult *= 1 + pct;
  }
  if(fx.forceCritIfBuff && buffActive(fx.forceCritIfBuff, now)) forceCrit = true;
  if(fx.forceCritIfState && monsterStateActive(mon, fx.forceCritIfState)) forceCrit = true;
  if(fx.forceCritIfDotCount && dotCount >= fx.forceCritIfDotCount) forceCrit = true;
  const specMod = calcSpecIdentityRuntimeBonus(skillKey, sk, mon, now, dotCount);
  if(specMod.mult) mult *= specMod.mult;
  if(specMod.forceCrit) forceCrit = true;
  const stanceMod = calcSpecStanceRuntimeBonus(skillKey, sk, mon, now, dotCount);
  if(stanceMod.mult) mult *= stanceMod.mult;
  if(stanceMod.forceCrit) forceCrit = true;
  const coreMod = calcSpecCoreRuntimeBonus(skillKey, sk, mon, now, dotCount);
  if(coreMod.mult) mult *= coreMod.mult;
  if(coreMod.forceCrit) forceCrit = true;
  return { fx, mult, forceCrit, dotCount };
}
function calcSpecIdentityRuntimeBonus(skillKey, sk, mon, now, dotCount){
  if(!sk || sk.type !== 'dmg') return { mult:1, forceCrit:false };
  const cls = activeHeroClassKey();
  const spec = activeHeroSpecKey();
  const name = sk.name || '';
  const lowHp = !!(mon && mon.hp > 0 && mon.hp <= mon.hpMax * 0.35);
  const hasSummon = activeAllySummonCount(now) > 0;
  let mult = 1;
  let forceCrit = false;

  if(cls === 'warrior' && spec === 'arms'){
    const st = skillAuraStacks('w_sunder');
    mult *= 1 + st * (/致死|巨人|斩杀|灭战者/.test(name) ? 0.08 : 0.04);
    if(lowHp && /斩杀|致死|巨人/.test(name)) forceCrit = true;
  } else if(cls === 'warrior' && spec === 'fury'){
    const st = skillAuraStacks('w_rage');
    mult *= 1 + st * 0.045 + (buffActive('w_recklessness', now) ? 0.14 : 0);
  } else if(cls === 'warrior' && spec === 'prot'){
    const st = skillAuraStacks('w_block');
    mult *= 1 + st * 0.045 + (buffActive('shield', now) || buffActive('w_ironwall', now) ? 0.12 : 0);
  } else if(cls === 'mage' && spec === 'arcane'){
    const st = skillAuraStacks('arcaneCharge');
    mult *= 1 + st * (/弹幕|涌动/.test(name) ? 0.13 : 0.065);
  } else if(cls === 'mage' && spec === 'fire'){
    const st = skillAuraStacks('m_heat');
    mult *= 1 + st * 0.045 + dotCount * 0.045;
    if(st >= 5 && /炎爆|流星|火焰冲击|凤凰/.test(name)) forceCrit = true;
  } else if(cls === 'mage' && spec === 'frost'){
    const st = skillAuraStacks('m_frost');
    mult *= 1 + st * 0.035;
    if(monsterStateActive(mon, 'frozen')){
      mult *= /冰枪|彗星|宝珠|冰风暴/.test(name) ? 1.42 : 1.22;
      if(/冰枪|彗星/.test(name)) forceCrit = true;
    }
  } else if(cls === 'priest' && spec === 'discipline'){
    mult *= 1 + skillAuraStacks('p_grace') * 0.035 + (monsterStateActive(mon, 'exposed') ? 0.22 : 0);
  } else if(cls === 'priest' && spec === 'holy'){
    mult *= 1 + skillAuraStacks('p_grace') * 0.025;
  } else if(cls === 'priest' && spec === 'shadow'){
    mult *= 1 + skillAuraStacks('p_insanity') * 0.045 + dotCount * 0.055;
  } else if(cls === 'rogue' && spec === 'assassination'){
    mult *= 1 + skillAuraStacks('r_venom') * 0.045 + dotCount * 0.06;
  } else if(cls === 'rogue' && spec === 'combat'){
    const st = skillAuraStacks('r_combo');
    mult *= 1 + st * (/正中|杀戮|切割/.test(name) ? 0.075 : 0.035) + (buffActive('s_haste', now) ? 0.12 : 0);
  } else if(cls === 'rogue' && spec === 'subtlety'){
    mult *= 1 + skillAuraStacks('r_combo') * 0.045 + (monsterStateActive(mon, 'exposed') ? 0.24 : 0) + (buffActive('shadowstep', now) ? 0.22 : 0);
  } else if(cls === 'hunter' && spec === 'bm'){
    mult *= 1 + skillAuraStacks('h_beastBond') * 0.045 + (hasSummon ? 0.18 : 0);
  } else if(cls === 'hunter' && spec === 'marks'){
    mult *= 1 + (monsterStateActive(mon, 'marked') ? 0.34 : 0) + (/瞄准|精确|杀戮|百发|二连/.test(name) ? 0.10 : 0);
    if(monsterStateActive(mon, 'marked') && /杀戮|瞄准/.test(name)) forceCrit = true;
  } else if(cls === 'hunter' && spec === 'survival'){
    mult *= 1 + dotCount * 0.085 + (/炸弹|陷阱|屠戮|猫鼬/.test(name) ? 0.12 : 0);
  } else if(cls === 'shaman' && spec === 'element'){
    mult *= 1 + skillAuraStacks('stormCharge') * 0.07 + (buffActive('s_empower', now) ? 0.14 : 0);
  } else if(cls === 'shaman' && spec === 'enhancement'){
    mult *= 1 + skillAuraStacks('sh_maelstrom') * 0.055 + (buffActive('windfury', now) ? 0.16 : 0);
  } else if(cls === 'shaman' && spec === 'restoration'){
    mult *= 1 + skillAuraStacks('sh_totem') * 0.025;
  } else if(cls === 'paladin' && spec === 'holy'){
    mult *= 1 + skillAuraStacks('pa_bulwark') * 0.025;
  } else if(cls === 'paladin' && spec === 'prot'){
    const st = skillAuraStacks('pa_bulwark');
    mult *= 1 + st * 0.045 + (buffActive('pa_devotion', now) || buffActive('sacredShield', now) ? 0.12 : 0);
  } else if(cls === 'paladin' && spec === 'ret'){
    const st = skillAuraStacks('pa_holyPower');
    mult *= 1 + st * (/裁决|清算|愤怒之锤/.test(name) ? 0.09 : 0.045) + (monsterStateActive(mon, 'judged') ? 0.16 : 0);
  } else if(cls === 'warlock' && spec === 'affliction'){
    mult *= 1 + skillAuraStacks('wl_shard') * 0.035 + dotCount * 0.075;
  } else if(cls === 'warlock' && spec === 'demonology'){
    mult *= 1 + skillAuraStacks('wl_shard') * 0.045 + (hasSummon ? 0.22 : 0);
  } else if(cls === 'warlock' && spec === 'destruction'){
    const st = skillAuraStacks('wl_ember');
    mult *= 1 + st * (/混乱|大灾变|灵魂之火/.test(name) ? 0.095 : 0.05) + dotCount * 0.03;
  } else if(cls === 'druid' && spec === 'balance'){
    const st = skillAuraStacks('d_astral');
    mult *= 1 + st * (/星涌|星辰|新月/.test(name) ? 0.085 : 0.045) + dotCount * 0.035;
  } else if(cls === 'druid' && spec === 'feral'){
    mult *= 1 + skillAuraStacks('d_combo') * 0.055 + dotCount * 0.065;
  } else if(cls === 'druid' && spec === 'resto'){
    mult *= 1 + skillAuraStacks('d_harmony') * 0.025;
  }
  return { mult, forceCrit };
}
function calcSpecIdentityHealMult(skillKey, sk, now){
  const cls = activeHeroClassKey();
  const spec = activeHeroSpecKey();
  if(!sk || sk.type !== 'heal') return 1;
  let mult = 1;
  if(cls === 'priest' && spec === 'discipline') mult += skillAuraStacks('p_grace') * 0.04;
  else if(cls === 'priest' && spec === 'holy') mult += skillAuraStacks('p_grace') * 0.065;
  else if(cls === 'shaman' && spec === 'restoration') mult += skillAuraStacks('sh_totem') * 0.065;
  else if(cls === 'paladin' && spec === 'holy') mult += skillAuraStacks('pa_bulwark') * 0.045 + (buffActive('kings', now) ? 0.10 : 0);
  else if(cls === 'druid' && spec === 'resto') mult += skillAuraStacks('d_harmony') * 0.065;
  else if(cls === 'warrior' && spec === 'prot') mult += skillAuraStacks('w_block') * 0.035;
  mult *= calcSpecStanceHealMult(now);
  mult *= calcSpecCoreHealMult(skillKey, sk, now);
  return mult;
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
function skillElementTags(skillKey, sk){
  if(!sk) return [];
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''} ${sk.icon || ''}`;
  const tags = new Set();
  if(/火|炎|燃|灼|流星|凤凰|熔岩|献祭|混乱|余烬/.test(text)) tags.add('fire');
  if(/冰|霜|寒|雪|冻结|彗星|宝珠/.test(text)) tags.add('frost');
  if(/闪电|雷|风暴|震击|风怒|过载|元素/.test(text)) tags.add('storm');
  if(/圣|神圣|审判|祝福|黎明|真言|惩罚|圣光/.test(text)) tags.add('holy');
  if(/暗|虚空|痛|腐蚀|鬼影|灵魂|恶魔|恐惧|邪能|末日/.test(text)) tags.add('shadow');
  if(/自然|月火|阳炎|星火|愤怒|回春|生命|绽放|治疗|根须|荆棘|野性成长/.test(text)) tags.add('nature');
  if(/毒|钉刺|锁喉|割裂|毁伤|奉毒|君王/.test(text)) tags.add('poison');
  if(/斩|击|盾|剑|刃|背刺|撕碎|撕咬|横扫|冲锋|压制|致死|巨人|复仇|物理|流血/.test(text)) tags.add('physical');
  if(/奥术|奥能|飞弹|弹幕|阿鲁尼斯|魔网/.test(text)) tags.add('arcane');
  if(/宠物|野兽|兽群|杀戮|瞄准|印记|奇美拉|射击|倒刺/.test(text)) tags.add('beast');
  if(sk.dot) tags.add('dot');
  return Array.from(tags);
}
function skillElementReactionTip(skillKey, sk){
  const tags = skillElementTags(skillKey, sk);
  const names = [];
  if(tags.includes('fire')) names.push('冻结/易碎目标: 熔甲碎冰');
  if(tags.includes('frost')) names.push('灼热/DOT目标: 蒸汽爆裂');
  if(tags.includes('storm')) names.push('不稳定/风暴烙印目标: 风暴过载');
  if(tags.includes('holy')) names.push('审判/赎罪目标: 圣辉震荡');
  if(tags.includes('shadow')) names.push('DOT/末日目标: 暗影蔓延');
  if(tags.includes('poison')) names.push('DOT/毒花目标: 毒爆');
  if(tags.includes('physical')) names.push('破甲/创伤/破绽目标: 裂甲出血');
  if(tags.includes('nature')) names.push('缠绕/生命种子目标: 荆棘绞杀');
  if(tags.includes('arcane')) names.push('不稳定目标: 奥能坍缩');
  if(tags.includes('beast')) names.push('印记/猎伤目标: 猎群追击');
  return names.slice(0, 3).join('；');
}
function markSkillElementReaction(meta, now){
  if(!meta) return;
  addSkillAura('skill_reaction', {
    add:1,
    max:1,
    duration:meta.durationMs || 5200,
    icon:meta.icon || '✹',
    name:meta.name || '技能反应',
    desc:meta.desc || '技能元素命中了合适的目标状态,触发额外效果。',
  });
  markDirty('skills','hero','stage');
}
function triggerSkillElementReaction(rule, mon, dmgDone, sk, now, ctx){
  if(!rule || !mon || mon.hp <= 0 || !(dmgDone > 0)) return false;
  const base = Math.max(1, Math.floor(dmgDone));
  const reactionMult = masteryReactionMult() * (1 + skillMechanicFxBonus('reactionDmgPct') / 100);
  const supportMult = masterySupportEchoMult() * (1 + skillMechanicFxBonus('mechanicShieldPct') / 100);
  let fired = false;
  if(rule.state) applyMonsterState(mon, rule.state, rule.stateMs || 8000);
  if(rule.dotPct) applyMonsterDot(mon, 'elementReaction:' + rule.key, Math.max(1, Math.floor(base * rule.dotPct * reactionMult * (1 + skillMechanicFxBonus('reactionDotPct') / 100))), rule.dotMs || 7500, { icon:rule.icon, name:rule.name, source:'skillReaction' });
  if(rule.damagePct) fired = applySkillFollowupDamage(mon, base * rule.damagePct * reactionMult, rule.icon || sk?.icon || '✹', rule.color || '#facc15', now) > 0 || fired;
  if(rule.damagePerDotPct){
    const dots = getMonsterDotCount(mon, now);
    if(dots > 0) fired = applySkillFollowupDamage(mon, base * dots * rule.damagePerDotPct * reactionMult, rule.icon || sk?.icon || '✹', rule.color || '#facc15', now) > 0 || fired;
  }
  if(rule.splashPct && !ctx?.isAOE) fired = splashSkillDamage(mon, base * reactionMult, rule.splashPct, rule.icon || sk?.icon || '✹', now) > 0 || fired;
  if(rule.spreadDotPct) spreadDotFromMonster(mon, rule.spreadDotPct, rule.dotMs || 8000);
  if(rule.shieldPct) addTalentShield(Math.floor(state.hero.hpMax * rule.shieldPct * supportMult), true, 8500);
  if(rule.healPct) healHeroAmount(Math.floor(state.hero.hpMax * rule.healPct * supportMult), rule.icon || sk?.icon || '✹', '#6ee7b7', 'hero', rule.name);
  if(rule.resource) grantTalentResource(rule.resource + masteryMechanicResourceBonus() + skillMechanicFxBonus('reactionResource'));
  if(rule.summon) specTacticSummon(rule.summon, now);
  showMonsterFloat(mon, `${rule.icon || '✹'}${rule.name}`, rule.color || '#facc15', { variant:'buff', important:true });
  markSkillElementReaction(rule, now);
  if(typeof log === 'function') log(`${rule.icon || '✹'} 技能反应「${rule.name}」触发: ${rule.desc}`, 'good');
  return fired || true;
}
function processSkillElementReactions(skillKey, sk, mon, dmgDone, ctx){
  if(!mon || mon.hp <= 0 || !(dmgDone > 0) || !sk) return false;
  const now = ctx?.now || Date.now();
  const tags = skillElementTags(skillKey, sk);
  if(tags.length === 0) return false;
  const cdKeyBase = `skill-element:${skillKey}:${mon._uid || mon.name || 'target'}`;
  const dotCount = getMonsterDotCount(mon, now);
  const rules = [];
  if(tags.includes('fire') && (monsterStateActive(mon, 'frozen') || monsterStateActive(mon, 'brittle'))){
    rules.push({ key:'meltArmor', icon:'🔥', name:'熔甲碎冰', color:'#fb923c', desc:'火焰击碎寒冰,造成爆裂伤害并施加易伤。', damagePct:0.22, state:'sunder', stateMs:12000, splashPct:0.12 });
  }
  if(tags.includes('frost') && (monsterStateActive(mon, 'fever') || dotCount > 0)){
    rules.push({ key:'steamBurst', icon:'❄️', name:'蒸汽爆裂', color:'#93c5fd', desc:'冰霜压住灼热,制造蒸汽溅射并减速敌人。', damagePct:0.14, splashPct:0.20, state:'slow', stateMs:4500, shieldPct:0.018 });
  }
  if(tags.includes('storm') && (monsterStateActive(mon, 'unstable') || monsterStateActive(mon, 'stormBrand') || monsterStateActive(mon, 'slow'))){
    rules.push({ key:'stormOverload', icon:'⛈️', name:'风暴过载', color:'#67e8f9', desc:'导电状态被风暴引爆,弹射闪电并返还资源。', damagePct:0.18, splashPct:0.28, resource:6 });
  }
  if(tags.includes('holy') && (monsterStateActive(mon, 'judged') || monsterStateActive(mon, 'penanceMark') || monsterStateActive(mon, 'holyBrand'))){
    rules.push({ key:'holyShockwave', icon:'✨', name:'圣辉震荡', color:'#fde68a', desc:'圣光在审判印记中回响,造成冲击并为你生成护盾。', damagePct:0.16, shieldPct:0.032, healPct:0.018 });
  }
  if(tags.includes('shadow') && (dotCount > 0 || monsterStateActive(mon, 'doomBrand') || monsterStateActive(mon, 'voidTorn'))){
    rules.push({ key:'voidSpread', icon:'🌑', name:'暗影蔓延', color:'#c084fc', desc:'暗影沿持续伤害裂缝扩散,留下虚空裂口并传播 DOT。', dotPct:0.12, spreadDotPct:0.45, state:'voidTorn', stateMs:8500 });
  }
  if(tags.includes('poison') && (dotCount > 0 || monsterStateActive(mon, 'venomBloom'))){
    rules.push({ key:'venomPop', icon:'🐍', name:'毒爆', color:'#86efac', desc:'毒素遇到已有伤口爆开,按持续伤害数量追加毒性爆发。', damagePerDotPct:0.075, dotPct:0.10, state:'venomBloom', stateMs:8500 });
  }
  if(tags.includes('physical') && (monsterStateActive(mon, 'sunder') || monsterStateActive(mon, 'trauma') || monsterStateActive(mon, 'exposed'))){
    rules.push({ key:'hemorrhage', icon:'🩸', name:'裂甲出血', color:'#fda4af', desc:'武器沿护甲裂口撕开伤口,追加出血持续伤害。', damagePct:0.12, dotPct:0.13, state:'trauma', stateMs:8500 });
  }
  if(tags.includes('nature') && (monsterStateActive(mon, 'rooted') || monsterStateActive(mon, 'lifeSeed'))){
    rules.push({ key:'thornBind', icon:'🌿', name:'荆棘绞杀', color:'#86efac', desc:'自然法术收紧根须,造成荆棘持续伤害并生成护盾。', damagePct:0.10, dotPct:0.12, shieldPct:0.025, state:'rooted', stateMs:5200 });
  }
  if(tags.includes('arcane') && monsterStateActive(mon, 'unstable')){
    rules.push({ key:'arcaneCollapse', icon:'🔷', name:'奥能坍缩', color:'#c4b5fd', desc:'奥术不稳定坍缩,造成爆发伤害、溅射并返还资源。', damagePct:0.24, splashPct:0.18, resource:8 });
  }
  if(tags.includes('beast') && (monsterStateActive(mon, 'marked') || monsterStateActive(mon, 'huntWound'))){
    rules.push({ key:'packPursuit', icon:'🐾', name:'猎群追击', color:'#7dd3fc', desc:'猎群嗅到标记弱点,追加追咬并强化兽群协同。', damagePct:0.15, summon:'beast', resource:5 });
  }
  for(const rule of rules.slice(0, 2)){
    if(classRuntimeReady(`${cdKeyBase}:${rule.key}`, rule.cooldownMs || 2600, now)) triggerSkillElementReaction(rule, mon, dmgDone, sk, now, ctx || {});
  }
  return rules.length > 0;
}
function skillMechanicFxBonus(field){
  let total = specMasteryEngineBonus(field);
  for(const fx of talentFxList()){
    if(!fx || (fx.type !== 'skillMechanic' && fx.type !== 'skillReaction' && fx.type !== 'skillEcho' && fx.type !== 'skillMark' && fx.type !== 'skillWeave' && fx.type !== 'skillRhythm' && fx.type !== 'skillControl' && fx.type !== 'skillWeakness' && fx.type !== 'skillPrep' && fx.type !== 'skillOverload' && fx.type !== 'skillResource' && fx.type !== 'skillHarvest' && fx.type !== 'skillPact' && fx.type !== 'skillField' && fx.type !== 'skillCharge' && fx.type !== 'skillRune')) continue;
    total += +(fx[field] || 0);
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
function specEngineDescText(){
  const p = currentSpecMasteryEngine();
  if(p) return `${p.name}: ${masterySimpleFocus(p)}`;
  return '';
}
