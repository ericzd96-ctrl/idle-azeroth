/* combat/skill_systems.js — 技能循环机制:回响、编织、节奏、控制、弱点、过载、资源、收割、契约、领域、蓄能、符文 */
const SKILL_ECHO_RULES = {
  fire:{ icon:'🔥', name:'火痕', desc:'火焰留下的燃烧余波,可被冰霜、风暴或物理技能引爆。', triggers:['frost','storm','physical'], dotPct:0.10, state:'fever' },
  frost:{ icon:'❄️', name:'霜痕', desc:'冰霜留下的低温裂纹,可被火焰或物理技能碎裂。', triggers:['fire','physical'], damagePct:0.16, state:'brittle' },
  storm:{ icon:'⛈️', name:'导电场', desc:'风暴留下的导电场,可被奥术、自然或物理技能过载。', triggers:['arcane','nature','physical'], splashPct:0.18, resource:4, state:'stormBrand' },
  shadow:{ icon:'🌑', name:'暗影泥沼', desc:'暗影留下的侵蚀泥沼,可被神圣或火焰净化爆发。', triggers:['holy','fire'], damagePct:0.14, healPct:0.018, state:'voidTorn' },
  holy:{ icon:'✨', name:'圣辉残响', desc:'神圣留下的圣辉残响,可被物理或自然技能转化为护盾。', triggers:['physical','nature'], shieldPct:0.028, state:'holyBrand' },
  poison:{ icon:'🐍', name:'毒雾', desc:'毒药留下的毒雾,可被火焰、暗影或物理技能引发毒爆。', triggers:['fire','shadow','physical'], damagePerDotPct:0.055, dotPct:0.09, state:'venomBloom' },
  arcane:{ icon:'🔷', name:'奥术裂纹', desc:'奥术留下的空间裂纹,可被任意非奥术伤害坍缩。', triggers:['fire','frost','storm','holy','shadow','nature','poison','physical','beast'], damagePct:0.12, resource:5, state:'unstable' },
  nature:{ icon:'🌿', name:'生命芽', desc:'自然留下的生命芽,可被火焰、神圣或物理技能催化。', triggers:['fire','holy','physical'], healPct:0.022, shieldPct:0.02, state:'lifeSeed' },
  beast:{ icon:'🐾', name:'猎群气味', desc:'猎群留下的气味,可被物理或野兽技能触发追咬。', triggers:['physical','beast'], damagePct:0.13, summon:'beast', state:'huntWound' },
  physical:{ icon:'🩸', name:'裂伤轨迹', desc:'武器留下的裂伤轨迹,可被毒、暗影或火焰技能扩大出血。', triggers:['poison','shadow','fire'], dotPct:0.12, state:'trauma' },
};
function ensureMonsterSkillEchoes(mon, now){
  if(!mon) return {};
  now = now || Date.now();
  if(!mon._skillEchoes) mon._skillEchoes = {};
  for(const [key, echo] of Object.entries(mon._skillEchoes)){
    if(!echo || !(echo.expire > now)) delete mon._skillEchoes[key];
  }
  return mon._skillEchoes;
}
function dominantSkillEchoTag(tags){
  const order = ['fire','frost','storm','holy','shadow','poison','arcane','nature','beast','physical'];
  return order.find(t => tags.includes(t) && SKILL_ECHO_RULES[t]) || '';
}
function addMonsterSkillEcho(mon, tag, sk, now){
  const rule = SKILL_ECHO_RULES[tag];
  if(!mon || !rule) return false;
  const echoes = ensureMonsterSkillEchoes(mon, now);
  const duration = Math.floor((rule.durationMs || 11000) * masteryEchoDurationMult() * (1 + skillMechanicFxBonus('echoDurationPct') / 100));
  echoes[tag] = {
    key:tag,
    icon:rule.icon,
    name:rule.name,
    desc:rule.desc,
    source:sk?.name || '技能',
    expire:(now || Date.now()) + duration,
  };
  showMonsterFloat(mon, `${rule.icon}${rule.name}`, '#fde68a', { variant:'buff' });
  return true;
}
function skillEchoTip(skillKey, sk){
  const tags = skillElementTags(skillKey, sk);
  const leaveTag = dominantSkillEchoTag(tags);
  const leave = leaveTag && SKILL_ECHO_RULES[leaveTag] ? `留下${SKILL_ECHO_RULES[leaveTag].name}` : '';
  const canTrigger = [];
  for(const [key, rule] of Object.entries(SKILL_ECHO_RULES)){
    if(rule.triggers?.some(t => tags.includes(t))) canTrigger.push(rule.name);
  }
  const trigger = canTrigger.length ? `可引爆: ${canTrigger.slice(0, 3).join('、')}` : '';
  return [leave, trigger].filter(Boolean).join('；');
}
function triggerSkillEcho(rule, tag, mon, dmgDone, sk, now, ctx){
  const base = Math.max(1, Math.floor(dmgDone || state.hero.atk || 1));
  const echoMult = masteryEchoMult() * (1 + skillMechanicFxBonus('echoDmgPct') / 100);
  const supportMult = masterySupportEchoMult() * (1 + skillMechanicFxBonus('mechanicShieldPct') / 100);
  let fired = false;
  if(rule.state) applyMonsterState(mon, rule.state, rule.stateMs || 8500);
  if(rule.damagePct) fired = applySkillFollowupDamage(mon, base * rule.damagePct * echoMult, rule.icon || sk?.icon || '✺', '#facc15', now) > 0 || fired;
  if(rule.damagePerDotPct){
    const dotCount = Math.max(1, getMonsterDotCount(mon, now));
    fired = applySkillFollowupDamage(mon, base * dotCount * rule.damagePerDotPct * echoMult, rule.icon || sk?.icon || '✺', '#facc15', now) > 0 || fired;
  }
  if(rule.dotPct) applyMonsterDot(mon, 'skillEcho:' + tag, Math.max(1, Math.floor(base * rule.dotPct * echoMult * (1 + skillMechanicFxBonus('echoDotPct') / 100))), rule.dotMs || 7500, { icon:rule.icon, name:rule.name, source:'skillEcho' });
  if(rule.splashPct && !ctx?.isAOE) fired = splashSkillDamage(mon, base * echoMult, rule.splashPct, rule.icon || sk?.icon || '✺', now) > 0 || fired;
  if(rule.healPct) healHeroAmount(Math.floor(state.hero.hpMax * rule.healPct * supportMult), rule.icon || sk?.icon || '✺', '#6ee7b7', 'hero', rule.name);
  if(rule.shieldPct) addTalentShield(Math.floor(state.hero.hpMax * rule.shieldPct * supportMult), true, 9000);
  if(rule.resource) grantTalentResource(rule.resource + masteryMechanicResourceBonus() + skillMechanicFxBonus('echoResource'));
  if(rule.summon) specTacticSummon(rule.summon, now);
  addSkillAura('skill_echo', { add:1, max:1, duration:5200, icon:rule.icon || '✺', name:rule.name || '技能余波', desc:`${rule.desc} 已被 ${sk?.name || '技能'} 引爆。` });
  showMonsterFloat(mon, `${rule.icon || '✺'}余波爆`, '#facc15', { important:true });
  log(`${rule.icon || '✺'} 技能余波「${rule.name}」被 ${sk?.name || '技能'} 引爆: ${rule.desc}`,'good');
  markDirty('skills','hero','stage');
  return fired || true;
}
function processSkillEchoes(skillKey, sk, mon, dmgDone, ctx){
  if(!mon || mon.hp <= 0 || !(dmgDone > 0) || !sk) return false;
  const now = ctx?.now || Date.now();
  const tags = skillElementTags(skillKey, sk);
  if(tags.length === 0) return false;
  const echoes = ensureMonsterSkillEchoes(mon, now);
  let triggered = false;
  for(const [tag, echo] of Object.entries(echoes)){
    const rule = SKILL_ECHO_RULES[tag];
    if(!rule || !(echo.expire > now)) continue;
    if(!rule.triggers?.some(t => tags.includes(t))) continue;
    if(classRuntimeReady(`skill-echo:${skillKey}:${mon._uid || mon.name || 'target'}:${tag}`, rule.cooldownMs || 2200, now)){
      triggerSkillEcho(rule, tag, mon, dmgDone, sk, now, ctx || {});
      delete echoes[tag];
      triggered = true;
    }
  }
  const leaveTag = dominantSkillEchoTag(tags);
  if(leaveTag) addMonsterSkillEcho(mon, leaveTag, sk, now);
  return triggered;
}
const SKILL_MARK_RULES = {
  fire:{ icon:'🔥', name:'燃烬判词', desc:'火焰判词在护甲下燃烧,满层或被冰霜/物理技能收束时点燃爆发。', detonators:['frost','physical'], damagePct:0.13, dotPct:0.16, state:'fever', color:'#fb923c' },
  frost:{ icon:'❄️', name:'寒狱判词', desc:'冰霜判词让目标脆化,满层或被火焰/物理技能收束时冻结碎裂。', detonators:['fire','physical'], damagePct:0.18, shieldPct:0.018, state:'frozen', color:'#93c5fd' },
  storm:{ icon:'⛈️', name:'雷导判词', desc:'风暴判词把目标变成导体,满层或被奥术/自然技能收束时弹射过载。', detonators:['arcane','nature'], damagePct:0.14, splashPct:0.24, resource:5, state:'stormBrand', color:'#67e8f9' },
  shadow:{ icon:'🌑', name:'虚债判词', desc:'暗影判词记录痛苦债务,满层或被神圣/火焰技能收束时扩散虚空。', detonators:['holy','fire'], dotPct:0.18, spreadDotPct:0.45, state:'voidTorn', color:'#c084fc' },
  holy:{ icon:'✨', name:'圣约判词', desc:'神圣判词把审判转为守护,满层或被物理/自然技能收束时治疗并生成护盾。', detonators:['physical','nature'], damagePct:0.10, healPct:0.022, shieldPct:0.026, state:'holyBrand', color:'#fde68a' },
  poison:{ icon:'🐍', name:'毒契判词', desc:'毒药判词在体内增殖,满层或被火焰/物理技能收束时按 DOT 数量毒爆。', detonators:['fire','physical'], damagePerDotPct:0.065, dotPct:0.14, state:'venomBloom', color:'#bef264' },
  arcane:{ icon:'🔷', name:'奥纹判词', desc:'奥术判词扭曲空间,满层或被非奥术伤害收束时坍缩并返还资源。', detonators:['fire','frost','storm','holy','shadow','nature','poison','physical','beast'], damagePct:0.12, splashPct:0.14, resource:6, state:'unstable', color:'#c4b5fd' },
  nature:{ icon:'🌿', name:'生息判词', desc:'自然判词扎根生命,满层或被神圣/火焰技能收束时绽放治疗护盾。', detonators:['holy','fire','physical'], dotPct:0.10, healPct:0.026, shieldPct:0.022, state:'lifeSeed', color:'#86efac' },
  beast:{ icon:'🐾', name:'猎命判词', desc:'猎群判词锁定弱点,满层或被物理/野兽技能收束时召来追咬。', detonators:['physical','beast'], damagePct:0.15, summon:'beast', state:'huntWound', color:'#7dd3fc' },
  physical:{ icon:'🩸', name:'裂骨判词', desc:'物理判词沿伤口加深,满层或被毒/暗影/火焰技能收束时造成深层流血。', detonators:['poison','shadow','fire'], damagePct:0.10, dotPct:0.17, state:'trauma', color:'#fda4af' },
};
function ensureMonsterSkillMarks(mon, now){
  if(!mon) return {};
  now = now || Date.now();
  if(!mon._skillMarks) mon._skillMarks = {};
  for(const [key, mark] of Object.entries(mon._skillMarks)){
    if(!mark || !(mark.expire > now) || !(mark.stacks > 0)) delete mon._skillMarks[key];
  }
  return mon._skillMarks;
}
function dominantSkillMarkTag(tags){
  const order = ['fire','frost','storm','holy','shadow','poison','arcane','nature','beast','physical'];
  return order.find(t => tags.includes(t) && SKILL_MARK_RULES[t]) || '';
}
function addMonsterSkillMark(mon, tag, sk, now, add){
  const rule = SKILL_MARK_RULES[tag];
  if(!mon || !rule) return 0;
  const marks = ensureMonsterSkillMarks(mon, now);
  const prev = marks[tag] || { stacks:0 };
  const max = 4;
  const duration = Math.floor(13000 * (1 + skillMechanicFxBonus('markDurationPct') / 100));
  const stacks = Math.max(0, Math.min(max, (prev.stacks || 0) + (add || 1)));
  marks[tag] = {
    key:tag,
    icon:rule.icon,
    name:rule.name,
    desc:rule.desc,
    stacks,
    max,
    source:sk?.name || '技能',
    expire:(now || Date.now()) + duration,
  };
  showMonsterFloat(mon, `${rule.icon}${stacks}/${max}`, '#fde68a', { variant:'buff' });
  return stacks;
}
function skillMarkTip(skillKey, sk){
  const tags = skillElementTags(skillKey, sk);
  const leaveTag = dominantSkillMarkTag(tags);
  const leave = leaveTag && SKILL_MARK_RULES[leaveTag] ? `叠加${SKILL_MARK_RULES[leaveTag].name}` : '';
  const detonate = [];
  for(const rule of Object.values(SKILL_MARK_RULES)){
    if(rule.detonators?.some(t => tags.includes(t))) detonate.push(rule.name);
  }
  const trigger = detonate.length ? `可收束: ${detonate.slice(0, 3).join('、')}` : '';
  return [leave, trigger].filter(Boolean).join('；');
}
function detonateSkillMark(mon, tag, rule, stacks, dmgDone, sk, now, ctx){
  if(!mon || mon.hp <= 0 || !rule || !(stacks > 0)) return false;
  const base = Math.max(1, Math.floor(dmgDone || state.hero.atk || 1));
  const markMult = 1 + skillMechanicFxBonus('markDmgPct') / 100;
  const dotMult = 1 + skillMechanicFxBonus('markDotPct') / 100;
  const supportMult = masterySupportEchoMult() * (1 + skillMechanicFxBonus('markSupportPct') / 100);
  const stackMult = 0.55 + stacks * 0.18;
  let fired = false;
  if(rule.state) applyMonsterState(mon, rule.state, rule.stateMs || 9000);
  if(rule.damagePct) fired = applySkillFollowupDamage(mon, base * rule.damagePct * stackMult * markMult, rule.icon || sk?.icon || '✦', rule.color || '#facc15', now) > 0 || fired;
  if(rule.damagePerDotPct){
    const dotCount = Math.max(1, getMonsterDotCount(mon, now));
    fired = applySkillFollowupDamage(mon, base * dotCount * rule.damagePerDotPct * stackMult * markMult, rule.icon || sk?.icon || '✦', rule.color || '#facc15', now) > 0 || fired;
  }
  if(rule.dotPct) applyMonsterDot(mon, 'skillMark:' + tag, Math.max(1, Math.floor(base * rule.dotPct * stackMult * dotMult)), rule.dotMs || 8500, { icon:rule.icon, name:rule.name, source:'skillMark' });
  if(rule.splashPct && !ctx?.isAOE) fired = splashSkillDamage(mon, base * stackMult * markMult, rule.splashPct * (1 + skillMechanicFxBonus('markSplashPct') / 100), rule.icon || sk?.icon || '✦', now) > 0 || fired;
  if(rule.spreadDotPct) spreadDotFromMonster(mon, rule.spreadDotPct * (1 + skillMechanicFxBonus('markSpreadPct') / 100), rule.dotMs || 8500);
  if(rule.healPct) healHeroAmount(Math.floor(state.hero.hpMax * rule.healPct * supportMult), rule.icon || sk?.icon || '✦', '#6ee7b7', 'hero', rule.name);
  if(rule.shieldPct) addTalentShield(Math.floor(state.hero.hpMax * rule.shieldPct * supportMult), true, 9000);
  if(rule.resource) grantTalentResource(rule.resource + skillMechanicFxBonus('markResource'));
  if(rule.summon) specTacticSummon(rule.summon, now);
  addSkillAura('skill_reaction', { add:1, max:1, duration:5200, icon:rule.icon || '✦', name:rule.name || '技能判词', desc:`${rule.desc} 已由 ${sk?.name || '技能'} 收束。` });
  showMonsterFloat(mon, `${rule.icon || '✦'}判词爆`, rule.color || '#facc15', { important:true });
  log(`${rule.icon || '✦'} 技能判词「${rule.name}」收束: ${rule.desc}`,'good');
  markDirty('skills','hero','stage');
  return fired || true;
}
function processSkillMarks(skillKey, sk, mon, dmgDone, ctx){
  if(!mon || mon.hp <= 0 || !(dmgDone > 0) || !sk) return false;
  const now = ctx?.now || Date.now();
  const tags = skillElementTags(skillKey, sk);
  if(tags.length === 0) return false;
  const marks = ensureMonsterSkillMarks(mon, now);
  let fired = false;
  for(const [tag, mark] of Object.entries(marks)){
    const rule = SKILL_MARK_RULES[tag];
    if(!rule || !(mark.expire > now)) continue;
    const detonates = rule.detonators?.some(t => tags.includes(t));
    const full = (mark.stacks || 0) >= (mark.max || 4);
    if((detonates && (mark.stacks || 0) >= 2) || full){
      if(classRuntimeReady(`skill-mark:${skillKey}:${mon._uid || mon.name || 'target'}:${tag}`, rule.cooldownMs || 2600, now)){
        detonateSkillMark(mon, tag, rule, mark.stacks || 1, dmgDone, sk, now, ctx || {});
        delete marks[tag];
        fired = true;
      }
    }
  }
  const leaveTag = dominantSkillMarkTag(tags);
  if(leaveTag){
    const stacks = addMonsterSkillMark(mon, leaveTag, sk, now, sk.dot ? 2 : 1);
    const rule = SKILL_MARK_RULES[leaveTag];
    if(rule && stacks >= 4 && classRuntimeReady(`skill-mark-full:${skillKey}:${mon._uid || mon.name || 'target'}:${leaveTag}`, rule.cooldownMs || 3000, now)){
      detonateSkillMark(mon, leaveTag, rule, stacks, dmgDone, sk, now, ctx || {});
      delete ensureMonsterSkillMarks(mon, now)[leaveTag];
      fired = true;
    }
  }
  return fired;
}
function dominantSkillWeaveTag(skillKey, sk, ctx){
  if(!sk) return '';
  if(sk.type === 'heal' || ctx?.heal) return 'support';
  if(sk.type === 'buff' || ctx?.buff || isDefensiveSkill(skillKey, sk)) return 'guard';
  if(sk.type === 'summon' || sk.summonCount || ctx?.summoned) return 'summon';
  const tags = skillElementTags(skillKey, sk);
  return dominantSkillMarkTag(tags) || tags[0] || '';
}
function weaveTagName(tag){
  const names = {
    fire:'火焰', frost:'冰霜', storm:'风暴', holy:'神圣', shadow:'暗影',
    poison:'毒药', arcane:'奥术', nature:'自然', beast:'野兽', physical:'物理',
    support:'支援', guard:'防御', summon:'召唤'
  };
  return names[tag] || tag || '未知';
}
function ensureSkillWeaveRuntime(now){
  const rt = ensureSkillRuntime();
  if(!rt.weave) rt.weave = { lastTag:'', stacks:0, expire:0, lastSkill:'' };
  const ts = now || Date.now();
  if(rt.weave.expire && rt.weave.expire <= ts) rt.weave = { lastTag:'', stacks:0, expire:0, lastSkill:'' };
  return rt.weave;
}
function skillWeaveFxBonus(field){
  return skillMechanicFxBonus(field);
}
function skillWeaveTip(skillKey, sk){
  const tag = dominantSkillWeaveTag(skillKey, sk, {});
  if(!tag) return '';
  return `织入${weaveTagName(tag)}织线; 与上一种不同类型技能交替时叠加技能织法,3层后触发轮转奖励`;
}
function applySkillWeavePayoff(tag, prevTag, stacks, mon, value, sk, now, ctx){
  const base = Math.max(1, Math.floor(value || state.hero.atk || state.hero.hpMax * 0.04 || 1));
  const dmgMult = (1 + skillWeaveFxBonus('weaveDmgPct') / 100) * (0.55 + stacks * 0.16);
  const dotMult = (1 + skillWeaveFxBonus('weaveDotPct') / 100) * (0.45 + stacks * 0.14);
  const supportMult = masterySupportEchoMult() * (1 + skillWeaveFxBonus('weaveSupportPct') / 100) * (0.55 + stacks * 0.12);
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  let fired = false;
  if(target && target.hp > 0 && sk.type === 'dmg'){
    const hotCold = (prevTag === 'fire' && tag === 'frost') || (prevTag === 'frost' && tag === 'fire');
    const conduit = ['storm','arcane','nature'].includes(prevTag) && ['storm','arcane','nature'].includes(tag) && prevTag !== tag;
    const rot = ['shadow','poison','physical'].includes(prevTag) && ['shadow','poison','physical'].includes(tag) && prevTag !== tag;
    if(hotCold){
      applyMonsterState(target, tag === 'frost' ? 'brittle' : 'fever', 8500);
      fired = applySkillFollowupDamage(target, base * 0.18 * dmgMult, tag === 'frost' ? '❄️' : '🔥', tag === 'frost' ? '#93c5fd' : '#fb923c', now) > 0 || fired;
    } else if(conduit){
      applyMonsterState(target, 'unstable', 8500);
      fired = splashSkillDamage(target, base * dmgMult, 0.14 + stacks * 0.025, '⛈️', now) > 0 || fired;
      grantTalentResource(3 + Math.floor(stacks / 2) + skillWeaveFxBonus('weaveResource'));
    } else if(rot){
      applyMonsterDot(target, 'skillWeave:rot', Math.max(1, Math.floor(base * 0.09 * dotMult)), 8500, { icon:'☠️', name:'腐蚀织法', source:'skillWeave' });
      if(stacks >= 4) spreadDotFromMonster(target, 0.28 + stacks * 0.03, 8500);
      fired = true;
    } else if(tag === 'holy' || tag === 'nature' || prevTag === 'support'){
      healHeroAmount(Math.floor(state.hero.hpMax * 0.012 * supportMult), sk.icon || '✥', '#6ee7b7', 'hero', '技能织法');
      addTalentShield(Math.floor(state.hero.hpMax * 0.010 * supportMult), true, 8500);
      fired = true;
    } else if(tag === 'beast' || tag === 'summon'){
      specTacticSummon('beast', now);
      fired = applySkillFollowupDamage(target, base * 0.12 * dmgMult, '🐾', '#7dd3fc', now) > 0 || fired;
    } else {
      fired = applySkillFollowupDamage(target, base * 0.10 * dmgMult, sk.icon || '✥', '#facc15', now) > 0 || fired;
    }
  }
  if((ctx?.heal || sk.type === 'heal' || tag === 'support') && stacks >= 2){
    healHeroAmount(Math.floor(state.hero.hpMax * 0.018 * supportMult), sk.icon || '✥', '#6ee7b7', 'hero', '支援织法');
    addTalentShield(Math.floor(state.hero.hpMax * 0.014 * supportMult), true, 9000);
    if(typeof companionTargetable === 'function' && companionTargetable() && typeof computeCompanionStats === 'function'){
      const cs = computeCompanionStats();
      if(cs){
        healCompanionAmount(Math.floor(cs.hpMax * 0.045 * supportMult), '✥', '#6ee7b7', 'hero', '支援织法');
        addCompanionBarrier(Math.floor(cs.hpMax * 0.025 * supportMult), '✥', '#93c5fd');
      }
    }
    fired = true;
  }
  if(fired){
    showFloat($('hero-emoji'), `✥${weaveTagName(prevTag)}→${weaveTagName(tag)}`, '#facc15', { variant:'buff', scale:1.05 });
    log(`✥ 技能织法触发: ${weaveTagName(prevTag)} → ${weaveTagName(tag)} (${stacks}层)`, 'good');
    markDirty('skills','hero','companion');
  }
  return fired;
}
function processSkillWeave(skillKey, sk, mon, value, ctx){
  if(!sk) return false;
  const now = ctx?.now || Date.now();
  const tag = dominantSkillWeaveTag(skillKey, sk, ctx || {});
  if(!tag) return false;
  const weave = ensureSkillWeaveRuntime(now);
  const prevTag = weave.lastTag || '';
  const changed = !!prevTag && prevTag !== tag;
  weave.stacks = changed ? Math.min(5, (weave.stacks || 0) + 1) : Math.max(1, weave.stacks || 1);
  weave.lastTag = tag;
  weave.lastSkill = skillKey;
  weave.expire = now + Math.floor(12000 * (1 + skillWeaveFxBonus('weaveDurationPct') / 100));
  const hasWeaveAura = !!getSkillAura('skill_weave');
  addSkillAura('skill_weave', {
    add: changed ? 1 : (hasWeaveAura ? 0 : 1),
    max:5,
    duration:12000,
    icon:'✥',
    name:'技能织法',
    desc:`当前 ${weave.stacks}/5。上一织线: ${weaveTagName(prevTag)}; 当前织线: ${weaveTagName(tag)}。不同类型技能交替会触发轮转奖励。`
  });
  if(changed && weave.stacks >= 2 && classRuntimeReady(`skill-weave:${activeHeroClassKey()}:${activeHeroSpecKey()}:${prevTag}:${tag}`, 1800, now)){
    return applySkillWeavePayoff(tag, prevTag, weave.stacks, mon, value, sk, now, ctx || {});
  }
  markDirty('skills');
  return changed;
}
function rhythmRoleForSkill(skillKey, sk, ctx){
  if(!sk) return '';
  const name = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''}`;
  const fx = skillFxMeta(skillKey, sk);
  const tags = skillElementTags(skillKey, sk);
  if(sk.type === 'heal' || ctx?.heal) return 'support';
  if(sk.type === 'summon' || sk.summonCount || ctx?.summoned) return 'summon';
  if(sk.type === 'buff'){
    if(isDefensiveSkill(skillKey, sk) || fx.shieldFromDamagePct || fx.shieldFromHealPct || /减伤|护盾|盾|屏障|壁垒|防御|格挡|圣盾|守护/.test(name)) return 'guard';
    if(/爆发|攻击|暴击|暴伤|急速|强化|鲁莽|燃烧|天神|化身/.test(name)) return 'burst';
    return 'support';
  }
  if(sk.dot || fx.applyDotKey || fx.spreadDotsPct || tags.some(t => ['shadow','poison'].includes(t)) || /痛苦|腐蚀|毒|流血|撕裂|月火|献祭|瘟疫|灼烧/.test(name)) return 'dot';
  if(sk.aoe || fx.splashPct || /风暴|暴风雪|奉献|流星|刀扇|大灾变|星辰|火雨|雷暴|横扫|乱舞/.test(name)) return 'aoe';
  if((sk.mul || 0) >= 4 || (sk.mp || 0) >= 45 || /终结|斩杀|处决|混乱之箭|炎爆|瞄准|裁决|星涌|毁灭/.test(name)) return 'burst';
  if(tags.includes('holy') || tags.includes('nature')) return 'support';
  if(tags.includes('beast')) return 'summon';
  return 'strike';
}
function rhythmRoleName(role){
  const names = { strike:'打击', burst:'强攻', dot:'痛苦', aoe:'横扫', guard:'壁垒', support:'救援', summon:'协同' };
  return names[role] || role || '未知';
}
function ensureSkillRhythmRuntime(now){
  const rt = ensureSkillRuntime();
  if(!rt.rhythm) rt.rhythm = { role:'', charge:0, expire:0, beats:[] };
  const ts = now || Date.now();
  if(rt.rhythm.expire && rt.rhythm.expire <= ts) rt.rhythm = { role:'', charge:0, expire:0, beats:[] };
  return rt.rhythm;
}
function skillRhythmFxBonus(field){
  return skillMechanicFxBonus(field);
}
function skillRhythmTip(skillKey, sk){
  const role = rhythmRoleForSkill(skillKey, sk, {});
  if(!role) return '';
  return `形成${rhythmRoleName(role)}节拍; 战斗律动满5拍后按当前节拍触发终结收束`;
}
function rhythmDominantRole(beats, fallback){
  const score = {};
  for(const b of beats || []) score[b] = (score[b] || 0) + 1;
  const ordered = ['support','guard','summon','dot','aoe','burst','strike'];
  let best = fallback || 'strike';
  for(const role of ordered){
    if((score[role] || 0) > (score[best] || 0)) best = role;
  }
  return best;
}
function applySkillRhythmFinisher(role, rhythm, mon, value, sk, now, ctx){
  const stacks = Math.max(1, rhythm?.charge || 1);
  const base = Math.max(1, Math.floor(value || state.hero.atk || state.hero.hpMax * 0.035 || 1));
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  const dmgMult = (1 + skillRhythmFxBonus('rhythmDmgPct') / 100) * (0.70 + stacks * 0.12);
  const dotMult = (1 + skillRhythmFxBonus('rhythmDotPct') / 100) * (0.62 + stacks * 0.10);
  const supportMult = masterySupportEchoMult() * (1 + skillRhythmFxBonus('rhythmSupportPct') / 100) * (0.70 + stacks * 0.10);
  let fired = false;
  if(role === 'support'){
    healHeroAmount(Math.floor(state.hero.hpMax * (0.020 + stacks * 0.004) * supportMult), sk.icon || '♬', '#6ee7b7', 'hero', '救援终结');
    addTalentShield(Math.floor(state.hero.hpMax * (0.018 + stacks * 0.003) * supportMult), true, 9500);
    specTacticCompanionSupport('heal', now);
    fired = true;
  } else if(role === 'guard'){
    addTalentShield(Math.floor(state.hero.hpMax * (0.026 + stacks * 0.004) * supportMult), true, 11000);
    grantSpecTacticBuff('s_barrier', 3200 + stacks * 300, now);
    if(target) fired = applySkillFollowupDamage(target, base * 0.12 * dmgMult, '🛡️', '#93c5fd', now) > 0 || fired;
  } else if(role === 'summon'){
    const summonKind = activeHeroClassKey() === 'warlock' ? 'demon' : 'beast';
    specTacticSummon(summonKind, now);
    if(target) fired = applySkillFollowupDamage(target, base * 0.18 * dmgMult, summonKind === 'demon' ? '😈' : '🐾', '#7dd3fc', now) > 0 || fired;
  } else if(role === 'dot'){
    if(target){
      applyMonsterDot(target, 'skillRhythm:dot', Math.max(1, Math.floor(base * 0.14 * dotMult)), 10000, { icon:'☠️', name:'痛苦终结', source:'skillRhythm' });
      if(stacks >= 5) spreadDotFromMonster(target, 0.35 + stacks * 0.025, 9000);
      applyMonsterState(target, 'voidTorn', 9000);
      fired = true;
    }
  } else if(role === 'aoe'){
    if(target){
      applyMonsterState(target, 'unstable', 8500);
      fired = splashSkillDamage(target, base * dmgMult, 0.18 + stacks * 0.025, '♬', now) > 0 || fired;
    }
  } else if(role === 'burst'){
    if(target){
      applyMonsterState(target, 'exposed', 8500);
      fired = applySkillFollowupDamage(target, base * 0.28 * dmgMult, sk.icon || '💥', '#facc15', now) > 0 || fired;
    }
  } else if(target){
    fired = applySkillFollowupDamage(target, base * 0.16 * dmgMult, sk.icon || '♬', '#facc15', now) > 0 || fired;
  }
  const resource = Math.floor(2 + stacks / 2 + skillRhythmFxBonus('rhythmResource'));
  if(resource > 0) grantTalentResource(resource);
  if(fired){
    addSkillAura('skill_rhythm', {
      add:0,
      max:5,
      duration:5200,
      icon:'♬',
      name:'战斗律动',
      desc:`${rhythmRoleName(role)}终结收束已触发。不同技能节拍会决定终结效果: 强攻、痛苦、壁垒、救援、协同或横扫。`
    });
    showFloat($('hero-emoji'), `♬${rhythmRoleName(role)}终结`, '#facc15', { variant:'buff', scale:1.08 });
    log(`♬ 战斗律动触发「${rhythmRoleName(role)}终结」(${stacks}拍)`, 'good');
    markDirty('skills','hero','companion','stage');
  }
  return fired;
}
function processSkillRhythm(skillKey, sk, mon, value, ctx){
  if(!sk) return false;
  const now = ctx?.now || Date.now();
  if(ctx?.isAOE && !classRuntimeReady(`skill-rhythm-aoe-step:${skillKey}`, 250, now)) return false;
  const role = rhythmRoleForSkill(skillKey, sk, ctx || {});
  if(!role) return false;
  const rhythm = ensureSkillRhythmRuntime(now);
  const changed = rhythm.role && rhythm.role !== role;
  const fx = skillFxMeta(skillKey, sk);
  let gain = 1 + (changed ? 1 : 0);
  if(sk.dot || fx.spreadDotsPct || sk.type === 'heal' || sk.type === 'summon' || isDefensiveSkill(skillKey, sk) || (sk.mul || 0) >= 4 || (sk.mp || 0) >= 45) gain += 1;
  gain += Math.floor(skillRhythmFxBonus('rhythmChargePct') / 35);
  rhythm.charge = Math.min(5, Math.max(1, (rhythm.charge || 0) + gain));
  rhythm.role = role;
  rhythm.beats = (rhythm.beats || []).concat(role).slice(-5);
  rhythm.expire = now + 14000;
  addSkillAura('skill_rhythm', {
    add:gain,
    max:5,
    duration:14000,
    icon:'♬',
    name:'战斗律动',
    desc:`当前 ${rhythm.charge}/5。最近节拍: ${(rhythm.beats || []).map(rhythmRoleName).join('、')}。满拍后按主节拍触发终结收束。`
  });
  if(rhythm.charge >= 5 && classRuntimeReady(`skill-rhythm:${activeHeroClassKey()}:${activeHeroSpecKey()}:${role}`, 5200, now)){
    const finisherRole = rhythmDominantRole(rhythm.beats, role);
    const snap = { charge:rhythm.charge, beats:[...(rhythm.beats || [])] };
    rhythm.charge = 0;
    rhythm.beats = [];
    rhythm.role = '';
    rhythm.expire = 0;
    return applySkillRhythmFinisher(finisherRole, snap, mon, value, sk, now, ctx || {});
  }
  markDirty('skills');
  return true;
}
function collectSkillControlStates(skillKey, sk){
  if(!sk) return [];
  const fx = skillFxMeta(skillKey, sk);
  const out = [];
  const addState = (entry) => {
    if(!entry) return;
    if(typeof entry === 'string') out.push(entry);
    else if(typeof entry === 'object' && entry.key) out.push(entry.key);
  };
  if(sk.slow) out.push('slow');
  if(sk.debuff === 'sunder' || sk.sunder) out.push('sunder');
  if(sk.stun) out.push('stun');
  if(sk.silence) out.push('silence');
  if(sk.disarm) out.push('disarm');
  if(sk.fear) out.push('terror');
  if(sk.freeze) out.push('frozen');
  const states = fx.applyTargetState ? (Array.isArray(fx.applyTargetState) ? fx.applyTargetState : [fx.applyTargetState]) : [];
  states.forEach(addState);
  return [...new Set(out)];
}
function skillControlKindFromStates(states, skillKey, sk){
  const text = `${skillKey || ''} ${sk?.name || ''} ${sk?.desc || ''}`;
  if(states.some(x => x === 'sunder' || x === 'exposed') || /破甲|破绽|压制|盾|格挡/.test(text)) return 'sunder';
  if(states.some(x => ['frozen','brittle','slow'].includes(x)) || /冰|霜|寒|冻结|减速/.test(text)) return 'frost';
  if(states.some(x => ['terror','silence','stun','disarm','unstable'].includes(x)) || /沉默|恐惧|眩晕|缴械|打断|封锁/.test(text)) return 'lock';
  if(states.some(x => ['rooted','lifeSeed'].includes(x)) || /缠绕|根须|陷阱|束缚|网/.test(text)) return 'bind';
  return states.length ? 'pressure' : '';
}
function controlKindName(kind){
  const names = { sunder:'易伤', frost:'冰锁', lock:'封锁', bind:'束缚', pressure:'压制' };
  return names[kind] || kind || '控制';
}
function controlKindIcon(kind){
  return ({ sunder:'🔨', frost:'❄️', lock:'🔇', bind:'🌿', pressure:'⛓️' })[kind] || '⛓️';
}
function ensureMonsterSkillControl(mon, now){
  if(!mon) return null;
  const ts = now || Date.now();
  if(mon._skillControl && (!(mon._skillControl.expire > ts) || !(mon._skillControl.stacks > 0))) delete mon._skillControl;
  return mon._skillControl || null;
}
function addMonsterSkillControl(mon, kind, sk, now, add){
  if(!mon || !kind) return 0;
  const prev = ensureMonsterSkillControl(mon, now) || { stacks:0, max:4, beats:[] };
  const max = 4;
  const duration = Math.floor(12500 * (1 + skillMechanicFxBonus('controlDurationPct') / 100));
  const stacks = Math.max(0, Math.min(max, (prev.stacks || 0) + (add || 1)));
  mon._skillControl = {
    kind,
    icon:controlKindIcon(kind),
    name:`${controlKindName(kind)}压力`,
    desc:`${sk?.name || '技能'}制造的控制压力。达到高层后,爆发、DOT、坦克或治疗技能会触发控场清算。`,
    stacks,
    max,
    beats:(prev.beats || []).concat(kind).slice(-4),
    expire:(now || Date.now()) + duration,
  };
  addSkillAura('skill_control', {
    add:add || 1,
    max,
    duration,
    icon:'⛓️',
    name:'控场清算',
    desc:`目标 ${stacks}/${max} 层${controlKindName(kind)}压力。爆发、持续、坦克或治疗技能可清算控制压力。`
  });
  showMonsterFloat(mon, `${controlKindIcon(kind)}${stacks}/${max}`, '#93c5fd', { variant:'buff' });
  return stacks;
}
function skillControlCanConsume(skillKey, sk, control, ctx){
  if(!sk || !control || !(control.stacks > 0)) return false;
  if(ctx?.heal || sk.type === 'heal') return control.stacks >= 2;
  if(sk.type !== 'dmg') return false;
  const fx = skillFxMeta(skillKey, sk);
  if(control.stacks >= 4) return true;
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''}`;
  if(control.stacks >= 3 && (sk.dot || fx.spreadDotsPct || sk.aoe || fx.splashPct || (sk.mul || 0) >= 4 || /斩杀|处决|终结|爆发|毁灭|裁决|彗星|混乱|星涌/.test(text))) return true;
  if(control.stacks >= 2 && (isDefensiveSkill(skillKey, sk) || /盾|壁垒|格挡|守护|奉献|圣光/.test(text))) return true;
  return false;
}
function applySkillControlPayoff(kind, control, mon, value, sk, now, ctx){
  const stacks = Math.max(1, control?.stacks || 1);
  const base = Math.max(1, Math.floor(value || state.hero.atk || state.hero.hpMax * 0.035 || 1));
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  const dmgMult = (1 + skillMechanicFxBonus('controlDmgPct') / 100) * (0.62 + stacks * 0.14);
  const supportMult = masterySupportEchoMult() * (1 + skillMechanicFxBonus('controlSupportPct') / 100) * (0.62 + stacks * 0.12);
  let fired = false;
  if((ctx?.heal || sk.type === 'heal') && stacks >= 2){
    healHeroAmount(Math.floor(state.hero.hpMax * (0.014 + stacks * 0.004) * supportMult), sk.icon || '⛓️', '#6ee7b7', 'hero', '救场清算');
    addTalentShield(Math.floor(state.hero.hpMax * (0.012 + stacks * 0.003) * supportMult), true, 9000);
    specTacticCompanionSupport('heal', now);
    fired = true;
  } else if(target){
    if(kind === 'sunder'){
      applyMonsterState(target, 'sunder', 8000 + stacks * 900);
      applyMonsterState(target, 'exposed', 6500 + stacks * 700);
      fired = applySkillFollowupDamage(target, base * 0.20 * dmgMult, '🔨', '#fbbf24', now) > 0 || fired;
    } else if(kind === 'frost'){
      applyMonsterState(target, 'brittle', 8000 + stacks * 700);
      applyMonsterState(target, 'frozen', 3200 + stacks * 250);
      fired = applySkillFollowupDamage(target, base * 0.18 * dmgMult, '❄️', '#93c5fd', now) > 0 || fired;
    } else if(kind === 'lock'){
      applyMonsterState(target, 'unstable', 8200 + stacks * 650);
      fired = applySkillFollowupDamage(target, base * 0.16 * dmgMult, '🔇', '#c4b5fd', now) > 0 || fired;
      grantTalentResource(2 + stacks + Math.floor(skillMechanicFxBonus('controlResource')));
    } else if(kind === 'bind'){
      applyMonsterState(target, 'rooted', 7500 + stacks * 650);
      applyMonsterDot(target, 'skillControl:bind', Math.max(1, Math.floor(base * 0.08 * dmgMult)), 8500, { icon:'🌿', name:'束缚清算', source:'skillControl' });
      addTalentShield(Math.floor(state.hero.hpMax * 0.009 * supportMult), true, 8500);
      fired = true;
    } else {
      applyMonsterState(target, 'exposed', 6200 + stacks * 500);
      fired = applySkillFollowupDamage(target, base * 0.14 * dmgMult, '⛓️', '#93c5fd', now) > 0 || fired;
    }
  }
  if(fired){
    grantTalentResource(Math.floor(1 + stacks / 2 + skillMechanicFxBonus('controlResource')));
    addSkillAura('skill_control', {
      add:0,
      max:4,
      duration:5200,
      icon:'⛓️',
      name:'控场清算',
      desc:`${controlKindName(kind)}压力被 ${sk?.name || '技能'} 清算。控制技能不再只是减速或易伤,会转化为追击、DOT、护盾或资源。`
    });
    showFloat($('hero-emoji'), `⛓️${controlKindName(kind)}清算`, '#93c5fd', { variant:'buff', scale:1.05 });
    log(`⛓️ 控场清算触发: ${controlKindName(kind)}压力 ${stacks} 层被 ${sk?.name || '技能'} 清算`, 'good');
    markDirty('skills','hero','companion','stage');
  }
  return fired;
}
function processSkillControl(skillKey, sk, mon, value, ctx){
  if(!sk) return false;
  const now = ctx?.now || Date.now();
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  if(!target) return false;
  if(ctx?.isAOE && !classRuntimeReady(`skill-control-aoe-step:${skillKey}`, 250, now)) return false;
  const states = collectSkillControlStates(skillKey, sk);
  const kind = skillControlKindFromStates(states, skillKey, sk);
  const before = ensureMonsterSkillControl(target, now);
  if(kind){
    const setupGain = (sk.slow || sk.debuff === 'sunder' || states.length > 1 || (sk.mp || 0) >= 35) ? 2 : 1;
    addMonsterSkillControl(target, kind, sk, now, setupGain);
  }
  const control = ensureMonsterSkillControl(target, now);
  if(control && skillControlCanConsume(skillKey, sk, control, ctx || {})){
    const payoffKind = control.kind || kind || 'pressure';
    const snap = Object.assign({}, control);
    delete target._skillControl;
    return applySkillControlPayoff(payoffKind, snap, target, value, sk, now, ctx || {});
  }
  if(kind || before) markDirty('skills','stage');
  return !!kind;
}
function skillControlTip(skillKey, sk){
  const states = collectSkillControlStates(skillKey, sk);
  const kind = skillControlKindFromStates(states, skillKey, sk);
  const setup = kind ? `制造${controlKindName(kind)}控制压力` : '';
  const text = `${skillKey || ''} ${sk?.name || ''} ${sk?.desc || ''}`;
  const consume = (sk?.type === 'heal' || sk?.dot || sk?.aoe || (sk?.mul || 0) >= 4 || isDefensiveSkill(skillKey, sk) || /斩杀|处决|终结|爆发|盾|壁垒|圣光|治疗/.test(text)) ? '可在目标有控制压力时触发控场清算' : '';
  return [setup, consume].filter(Boolean).join('；');
}
function weaknessKindName(kind){
  const names = { armor:'护甲', wound:'创口', magic:'魔能', soul:'灵魂', prey:'猎物' };
  return names[kind] || kind || '弱点';
}
function weaknessKindIcon(kind){
  return ({ armor:'🔨', wound:'🩸', magic:'🔷', soul:'🌑', prey:'🐾' })[kind] || '🎯';
}
function skillWeaknessKind(skillKey, sk, ctx){
  if(!sk) return '';
  const tags = skillElementTags(skillKey, sk);
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''}`;
  if(sk.type === 'heal' || ctx?.heal || tags.includes('holy') || /治疗|圣光|赎罪|恩典|祝福/.test(text)) return 'soul';
  if(tags.includes('beast') || sk.type === 'summon' || sk.summonCount || /宠物|野兽|兽群|召唤|猎人|射击|瞄准|杀戮/.test(text)) return 'prey';
  if(tags.some(t => ['arcane','fire','frost','storm','nature'].includes(t)) || /奥术|火|炎|冰|霜|风暴|闪电|星界|元素|熔岩/.test(text)) return 'magic';
  if(sk.dot || tags.some(t => ['poison','shadow'].includes(t)) || /毒|流血|割裂|痛苦|腐蚀|暗影|撕裂|月火|献祭/.test(text)) return 'wound';
  if(tags.includes('physical') || sk.debuff === 'sunder' || /破甲|斩杀|处决|压制|猛击|盾|裁决|打击|挥砍|背刺/.test(text)) return 'armor';
  return (sk.mul || 0) >= 4 ? 'armor' : '';
}
function ensureMonsterSkillWeakness(mon, now){
  if(!mon) return null;
  const ts = now || Date.now();
  if(mon._skillWeakness && (!(mon._skillWeakness.expire > ts) || !(mon._skillWeakness.stacks > 0))) delete mon._skillWeakness;
  return mon._skillWeakness || null;
}
function addMonsterSkillWeakness(mon, kind, sk, now, add){
  if(!mon || !kind) return 0;
  const prev = ensureMonsterSkillWeakness(mon, now) || { stacks:0, max:4, chain:[] };
  const max = 4;
  const duration = Math.floor(13000 * (1 + skillMechanicFxBonus('weaknessRevealPct') / 220));
  const stacks = Math.max(0, Math.min(max, (prev.stacks || 0) + (add || 1)));
  mon._skillWeakness = {
    kind,
    icon:weaknessKindIcon(kind),
    name:`${weaknessKindName(kind)}弱点`,
    desc:`${sk?.name || '技能'}揭露的${weaknessKindName(kind)}弱点。爆发、DOT、治疗或协同技能会按弱点类型利用它。`,
    stacks,
    max,
    chain:(prev.chain || []).concat(kind).slice(-4),
    expire:(now || Date.now()) + duration,
  };
  addSkillAura('skill_weakness', {
    add:add || 1,
    max,
    duration,
    icon:'🎯',
    name:'弱点洞察',
    desc:`目标 ${stacks}/${max} 层${weaknessKindName(kind)}弱点。后续技能可利用弱点造成独特追击。`
  });
  showMonsterFloat(mon, `${weaknessKindIcon(kind)}${stacks}/${max}`, '#facc15', { variant:'buff' });
  return stacks;
}
function skillWeaknessCanExploit(skillKey, sk, weakness, ctx){
  if(!sk || !weakness || !(weakness.stacks > 0)) return false;
  if(ctx?.heal || sk.type === 'heal') return weakness.kind === 'soul' || weakness.stacks >= 3;
  if(sk.type !== 'dmg') return false;
  const fx = skillFxMeta(skillKey, sk);
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''}`;
  if(weakness.stacks >= 4) return true;
  if(weakness.stacks >= 3 && (sk.dot || fx.spreadDotsPct || sk.aoe || fx.splashPct || (sk.mul || 0) >= 4 || /斩杀|处决|终结|爆发|毁灭|裁决|混乱|彗星|星涌|瞄准/.test(text))) return true;
  if(weakness.stacks >= 2 && (ctx?.crit || /精准|破绽|背刺|冰枪|瞄准/.test(text))) return true;
  return false;
}
function applySkillWeaknessExploit(kind, weakness, mon, value, sk, now, ctx){
  const stacks = Math.max(1, weakness?.stacks || 1);
  const base = Math.max(1, Math.floor(value || state.hero.atk || state.hero.hpMax * 0.035 || 1));
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  const dmgMult = (1 + skillMechanicFxBonus('weaknessDmgPct') / 100) * (0.58 + stacks * 0.15);
  const dotMult = (1 + skillMechanicFxBonus('weaknessDotPct') / 100) * (0.52 + stacks * 0.13);
  const supportMult = masterySupportEchoMult() * (1 + skillMechanicFxBonus('weaknessSupportPct') / 100) * (0.62 + stacks * 0.12);
  let fired = false;
  if((ctx?.heal || sk.type === 'heal') && stacks >= 2){
    healHeroAmount(Math.floor(state.hero.hpMax * (0.014 + stacks * 0.004) * supportMult), sk.icon || '🎯', '#6ee7b7', 'hero', '灵魂弱点');
    addTalentShield(Math.floor(state.hero.hpMax * (0.012 + stacks * 0.003) * supportMult), true, 9000);
    specTacticCompanionSupport('heal', now);
    fired = true;
  } else if(target){
    if(kind === 'armor'){
      applyMonsterState(target, 'sunder', 9000 + stacks * 700);
      applyMonsterState(target, 'exposed', 7200 + stacks * 600);
      fired = applySkillFollowupDamage(target, base * 0.18 * dmgMult, '🔨', '#fbbf24', now) > 0 || fired;
    } else if(kind === 'wound'){
      applyMonsterState(target, 'trauma', 8200 + stacks * 650);
      applyMonsterDot(target, 'skillWeakness:wound', Math.max(1, Math.floor(base * 0.10 * dotMult)), 9000, { icon:'🩸', name:'创口弱点', source:'skillWeakness' });
      if(stacks >= 4) healHeroAmount(Math.floor(base * 0.05 * supportMult), '🩸', '#fda4af', 'hero', '创口弱点');
      fired = true;
    } else if(kind === 'magic'){
      applyMonsterState(target, 'unstable', 8500 + stacks * 650);
      fired = splashSkillDamage(target, base * dmgMult, 0.12 + stacks * 0.025, '🔷', now) > 0 || fired;
      grantTalentResource(2 + Math.floor(stacks / 2) + Math.floor(skillMechanicFxBonus('weaknessResource')));
    } else if(kind === 'soul'){
      applyMonsterState(target, 'voidTorn', 8500 + stacks * 650);
      fired = applySkillFollowupDamage(target, base * 0.14 * dmgMult, '🌑', '#c084fc', now) > 0 || fired;
      addTalentShield(Math.floor(state.hero.hpMax * 0.010 * supportMult), true, 9000);
    } else if(kind === 'prey'){
      applyMonsterState(target, 'huntWound', 9000 + stacks * 650);
      specTacticSummon(activeHeroClassKey() === 'warlock' ? 'demon' : 'beast', now);
      fired = applySkillFollowupDamage(target, base * 0.15 * dmgMult, '🐾', '#7dd3fc', now) > 0 || fired;
    }
  }
  if(fired){
    grantTalentResource(Math.floor(1 + stacks / 2 + skillMechanicFxBonus('weaknessResource')));
    addSkillAura('skill_weakness', {
      add:0,
      max:4,
      duration:5200,
      icon:'🎯',
      name:'弱点洞察',
      desc:`${weaknessKindName(kind)}弱点被 ${sk?.name || '技能'} 利用,转化为追击、DOT、护盾、溅射或协同。`
    });
    showFloat($('hero-emoji'), `🎯${weaknessKindName(kind)}利用`, '#facc15', { variant:'buff', scale:1.05 });
    log(`🎯 弱点洞察触发: ${weaknessKindName(kind)}弱点 ${stacks} 层被 ${sk?.name || '技能'} 利用`, 'good');
    markDirty('skills','hero','companion','stage');
  }
  return fired;
}
function processSkillWeakness(skillKey, sk, mon, value, ctx){
  if(!sk) return false;
  const now = ctx?.now || Date.now();
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  if(!target) return false;
  if(ctx?.isAOE && !classRuntimeReady(`skill-weakness-aoe-step:${skillKey}`, 250, now)) return false;
  const existing = ensureMonsterSkillWeakness(target, now);
  if(existing && skillWeaknessCanExploit(skillKey, sk, existing, ctx || {})){
    const snap = Object.assign({}, existing);
    delete target._skillWeakness;
    return applySkillWeaknessExploit(snap.kind || 'armor', snap, target, value, sk, now, ctx || {});
  }
  const kind = skillWeaknessKind(skillKey, sk, ctx || {});
  if(!kind) return false;
  const fx = skillFxMeta(skillKey, sk);
  const revealBonus = Math.floor(skillMechanicFxBonus('weaknessRevealPct') / 35);
  let gain = 1 + revealBonus;
  if(ctx?.crit || (sk.mul || 0) >= 4 || (sk.mp || 0) >= 45 || sk.dot || fx.spreadDotsPct || monsterStateActive(target, 'exposed') || (target.hp > 0 && target.hp <= target.hpMax * 0.35)) gain += 1;
  addMonsterSkillWeakness(target, kind, sk, now, gain);
  markDirty('skills','stage');
  return true;
}
function skillWeaknessTip(skillKey, sk){
  const kind = skillWeaknessKind(skillKey, sk, {});
  const reveal = kind ? `揭露${weaknessKindName(kind)}弱点` : '';
  const text = `${skillKey || ''} ${sk?.name || ''} ${sk?.desc || ''}`;
  const exploit = (sk?.type === 'heal' || sk?.dot || sk?.aoe || (sk?.mul || 0) >= 4 || /暴击|斩杀|处决|终结|爆发|精准|治疗|护盾/.test(text)) ? '可利用目标已有弱点触发追击/护盾/持续伤害' : '';
  return [reveal, exploit].filter(Boolean).join('；');
}
function prepKindName(kind){
  const names = { blade:'武技', spell:'法术', venom:'腐蚀', guard:'壁垒', grace:'救援', pack:'协同' };
  return names[kind] || kind || '蓄势';
}
function prepKindIcon(kind){
  return ({ blade:'⚔️', spell:'🔷', venom:'☠️', guard:'🛡️', grace:'✨', pack:'🐾' })[kind] || '⚙️';
}
function skillPrepKind(skillKey, sk, ctx){
  if(!sk) return '';
  const tags = skillElementTags(skillKey, sk);
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''}`;
  if(sk.type === 'heal' || ctx?.heal || tags.includes('holy') || /治疗|圣光|恩典|赎罪|祝福|恢复/.test(text)) return 'grace';
  if(isDefensiveSkill(skillKey, sk) || /减伤|护盾|壁垒|格挡|防御|守护|盾/.test(text)) return 'guard';
  if(sk.type === 'summon' || sk.summonCount || tags.includes('beast') || /召唤|宠物|野兽|兽群|猎人|杀戮命令/.test(text)) return 'pack';
  if(sk.dot || tags.some(t => ['shadow','poison'].includes(t)) || /毒|流血|痛苦|腐蚀|暗影|撕裂|割裂|献祭|月火/.test(text)) return 'venom';
  if(tags.some(t => ['arcane','fire','frost','storm','nature'].includes(t)) || /奥术|火|炎|冰|霜|风暴|闪电|星界|元素|熔岩|自然/.test(text)) return 'spell';
  if(tags.includes('physical') || sk.debuff === 'sunder' || /破甲|打击|斩杀|处决|压制|背刺|裁决|猛击|挥砍/.test(text)) return 'blade';
  return sk.type === 'dmg' ? 'blade' : '';
}
function skillPrepIsFinisher(skillKey, sk, ctx){
  if(!sk) return false;
  if(ctx?.heal || sk.type === 'heal') return true;
  if(sk.type !== 'dmg') return isDefensiveSkill(skillKey, sk);
  const fx = skillFxMeta(skillKey, sk);
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''}`;
  return !!(sk.aoe || fx.splashPct || fx.spreadDotsPct || (sk.mul || 0) >= 4 || (sk.mp || 0) >= 40 || /斩杀|处决|终结|爆发|毁灭|裁决|混乱|彗星|星涌|瞄准|炎爆|巨人/.test(text));
}
function ensureSkillPrepRuntime(now){
  const rt = ensureSkillRuntime();
  if(!rt.prep) rt.prep = { kind:'', stacks:0, expire:0, chain:[] };
  const ts = now || Date.now();
  if(rt.prep.expire && rt.prep.expire <= ts) rt.prep = { kind:'', stacks:0, expire:0, chain:[] };
  return rt.prep;
}
function addSkillPrep(kind, sk, now, add){
  if(!kind) return 0;
  const prep = ensureSkillPrepRuntime(now);
  const same = !prep.kind || prep.kind === kind;
  const max = 5;
  const gain = Math.max(1, add || 1);
  prep.kind = same ? kind : kind;
  prep.stacks = same ? Math.min(max, (prep.stacks || 0) + gain) : Math.min(max, 1 + gain);
  prep.chain = (prep.chain || []).concat(kind).slice(-5);
  prep.expire = (now || Date.now()) + Math.floor(15000 * (1 + skillMechanicFxBonus('prepGainPct') / 240));
  if(!same && state.skillRuntime?.auras) delete state.skillRuntime.auras.skill_prep;
  addSkillAura('skill_prep', {
    add:same ? gain : Math.max(1, gain),
    max,
    duration:15000,
    icon:'⚙️',
    name:'技能蓄势',
    desc:`当前 ${prep.stacks}/${max} 层${prepKindName(kind)}蓄势。低耗/控场/DOT/治疗/防御技能蓄势,大招会按类型收招。`
  });
  markDirty('skills');
  return prep.stacks;
}
function applySkillPrepFinisher(prep, mon, value, sk, now, ctx){
  const kind = prep?.kind || 'blade';
  const stacks = Math.max(1, prep?.stacks || 1);
  const base = Math.max(1, Math.floor(value || state.hero.atk || state.hero.hpMax * 0.035 || 1));
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  const dmgMult = (1 + skillMechanicFxBonus('prepDmgPct') / 100) * (0.55 + stacks * 0.14);
  const dotMult = (1 + skillMechanicFxBonus('prepDotPct') / 100) * (0.50 + stacks * 0.12);
  const supportMult = masterySupportEchoMult() * (1 + skillMechanicFxBonus('prepSupportPct') / 100) * (0.60 + stacks * 0.11);
  let fired = false;
  if((ctx?.heal || sk.type === 'heal' || kind === 'grace') && stacks >= 2){
    healHeroAmount(Math.floor(state.hero.hpMax * (0.016 + stacks * 0.004) * supportMult), sk.icon || '✨', '#6ee7b7', 'hero', '救援收招');
    addTalentShield(Math.floor(state.hero.hpMax * (0.012 + stacks * 0.003) * supportMult), true, 9500);
    specTacticCompanionSupport('heal', now);
    fired = true;
  } else if(kind === 'guard'){
    addTalentShield(Math.floor(state.hero.hpMax * (0.020 + stacks * 0.004) * supportMult), true, 10000);
    grantSpecTacticBuff('s_barrier', 2600 + stacks * 360, now);
    if(target) fired = applySkillFollowupDamage(target, base * 0.11 * dmgMult, '🛡️', '#93c5fd', now) > 0 || fired;
  } else if(target){
    if(kind === 'spell'){
      applyMonsterState(target, 'unstable', 7600 + stacks * 620);
      fired = splashSkillDamage(target, base * dmgMult, 0.10 + stacks * 0.025, '🔷', now) > 0 || fired;
      grantTalentResource(1 + Math.floor(stacks / 2) + Math.floor(skillMechanicFxBonus('prepResource')));
    } else if(kind === 'venom'){
      applyMonsterState(target, 'trauma', 7800 + stacks * 600);
      applyMonsterDot(target, 'skillPrep:venom', Math.max(1, Math.floor(base * 0.09 * dotMult)), 9000, { icon:'☠️', name:'腐蚀收招', source:'skillPrep' });
      if(stacks >= 4) spreadDotFromMonster(target, 0.26 + stacks * 0.025, 9000);
      fired = true;
    } else if(kind === 'pack'){
      specTacticSummon(activeHeroClassKey() === 'warlock' ? 'demon' : 'beast', now);
      applyMonsterState(target, 'huntWound', 7600 + stacks * 620);
      fired = applySkillFollowupDamage(target, base * 0.14 * dmgMult, '🐾', '#7dd3fc', now) > 0 || fired;
    } else {
      applyMonsterState(target, 'sunder', 7600 + stacks * 600);
      applyMonsterState(target, 'exposed', 6200 + stacks * 520);
      fired = applySkillFollowupDamage(target, base * 0.16 * dmgMult, '⚔️', '#fbbf24', now) > 0 || fired;
    }
  }
  if(fired){
    grantTalentResource(Math.floor(1 + stacks / 2 + skillMechanicFxBonus('prepResource')));
    addSkillAura('skill_prep', {
      add:1,
      max:1,
      duration:5200,
      icon:'⚙️',
      name:'技能蓄势',
      desc:`${prepKindName(kind)}蓄势被 ${sk?.name || '技能'} 收招,转化为追击、DOT、护盾、治疗或协同。`
    });
    showFloat($('hero-emoji'), `⚙️${prepKindName(kind)}收招`, '#facc15', { variant:'buff', scale:1.05 });
    log(`⚙️ 技能蓄势触发: ${prepKindName(kind)}蓄势 ${stacks} 层被 ${sk?.name || '技能'} 收招`, 'good');
    markDirty('skills','hero','companion','stage');
  }
  return fired;
}
function processSkillPreparation(skillKey, sk, mon, value, ctx){
  if(!sk) return false;
  const now = ctx?.now || Date.now();
  if(ctx?.isAOE && !classRuntimeReady(`skill-prep-aoe-step:${skillKey}`, 250, now)) return false;
  const prep = ensureSkillPrepRuntime(now);
  const finisher = skillPrepIsFinisher(skillKey, sk, ctx || {});
  if(finisher && prep.stacks >= 2){
    const snap = Object.assign({}, prep, { chain:[...(prep.chain || [])] });
    const rt = ensureSkillRuntime();
    rt.prep = { kind:'', stacks:0, expire:0, chain:[] };
    if(rt.auras) delete rt.auras.skill_prep;
    return applySkillPrepFinisher(snap, mon, value, sk, now, ctx || {});
  }
  const kind = skillPrepKind(skillKey, sk, ctx || {});
  if(!kind || finisher) return false;
  const fx = skillFxMeta(skillKey, sk);
  let gain = 1 + Math.floor(skillMechanicFxBonus('prepGainPct') / 35);
  if(sk.dot || fx.applyTargetState || sk.slow || sk.type === 'heal' || sk.type === 'buff' || isDefensiveSkill(skillKey, sk) || sk.summonCount) gain += 1;
  addSkillPrep(kind, sk, now, gain);
  return true;
}
function skillPrepTip(skillKey, sk){
  const kind = skillPrepKind(skillKey, sk, {});
  const setup = (kind && !skillPrepIsFinisher(skillKey, sk, {})) ? `积累${prepKindName(kind)}蓄势` : '';
  const finish = skillPrepIsFinisher(skillKey, sk, {}) ? '可消耗已有技能蓄势触发收招' : '';
  return [setup, finish].filter(Boolean).join('；');
}
function overloadKindName(kind){
  const names = { arcane:'奥能', blood:'血性', decay:'腐蚀', guard:'壁垒', grace:'救援', pack:'协同' };
  return names[kind] || kind || '过载';
}
function overloadKindIcon(kind){
  return ({ arcane:'🔷', blood:'🩸', decay:'☠️', guard:'🛡️', grace:'✨', pack:'🐾' })[kind] || '⚡';
}
function skillOverloadKind(skillKey, sk, ctx){
  if(!sk) return '';
  const tags = skillElementTags(skillKey, sk);
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''}`;
  if(sk.type === 'heal' || ctx?.heal || tags.includes('holy') || /治疗|圣光|恢复|恩典|赎罪/.test(text)) return 'grace';
  if(isDefensiveSkill(skillKey, sk) || /护盾|减伤|格挡|壁垒|防御|守护|盾/.test(text)) return 'guard';
  if(sk.type === 'summon' || sk.summonCount || tags.includes('beast') || /召唤|宠物|野兽|兽群|猎人/.test(text)) return 'pack';
  if(sk.dot || tags.some(t => ['shadow','poison'].includes(t)) || /暗影|痛苦|腐蚀|毒|流血|撕裂|割裂|献祭|月火/.test(text)) return 'decay';
  if(tags.some(t => ['arcane','fire','frost','storm','nature'].includes(t)) || /奥术|火|炎|冰|霜|风暴|闪电|星界|元素|熔岩|自然/.test(text)) return 'arcane';
  return 'blood';
}
function skillOverloadCharges(skillKey, sk, ctx){
  if(!sk || sk.type !== 'dmg') return 0;
  const fx = skillFxMeta(skillKey, sk);
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''}`;
  let charges = 0;
  if((sk.mp || 0) >= 40 || (sk.mul || 0) >= 4) charges++;
  if(sk.aoe || fx.splashPct || fx.spreadDotsPct) charges++;
  if(/爆发|终结|斩杀|处决|毁灭|混乱|彗星|星涌|炎爆|巨人|大灾变|流星|天神|化身/.test(text)) charges++;
  charges += Math.floor(skillMechanicFxBonus('overloadGainPct') / 40);
  return Math.min(3, charges);
}
function skillOverloadCanVent(skillKey, sk, ctx){
  if(!sk) return false;
  if(ctx?.heal || sk.type === 'heal') return true;
  if(sk.type === 'buff' || isDefensiveSkill(skillKey, sk)) return true;
  if(sk.type !== 'dmg') return false;
  const fx = skillFxMeta(skillKey, sk);
  return !!(sk.dot || fx.applyTargetState || sk.slow || sk.summonCount || (sk.mp || 0) <= 28 || (sk.mul || 0) <= 3);
}
function ensureSkillOverloadRuntime(now){
  const rt = ensureSkillRuntime();
  if(!rt.overload) rt.overload = { kind:'', stacks:0, expire:0, chain:[] };
  const ts = now || Date.now();
  if(rt.overload.expire && rt.overload.expire <= ts) rt.overload = { kind:'', stacks:0, expire:0, chain:[] };
  return rt.overload;
}
function addSkillOverload(kind, sk, now, add){
  if(!kind || !(add > 0)) return 0;
  const overload = ensureSkillOverloadRuntime(now);
  const max = 5;
  overload.kind = kind;
  overload.stacks = Math.min(max, (overload.stacks || 0) + add);
  overload.chain = (overload.chain || []).concat(kind).slice(-5);
  overload.expire = (now || Date.now()) + Math.floor(12000 * (1 + skillMechanicFxBonus('overloadGainPct') / 240));
  addSkillAura('skill_overload', {
    add,
    max,
    duration:12000,
    icon:'⚡',
    name:'技能过载',
    desc:`当前 ${overload.stacks}/${max} 层${overloadKindName(kind)}过载。高耗能/大招会积累过载,低耗、支援、防御或 DOT 技能会导流为余震。`
  });
  showFloat($('hero-emoji'), `⚡${overload.stacks}/${max}`, '#facc15', { variant:'buff', scale:1.02 });
  markDirty('skills');
  return overload.stacks;
}
function ventSkillOverload(overload, mon, value, sk, now, ctx){
  const kind = overload?.kind || 'arcane';
  const stacks = Math.max(1, overload?.stacks || 1);
  const base = Math.max(1, Math.floor(value || state.hero.atk || state.hero.hpMax * 0.03 || 1));
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  const dmgMult = (1 + skillMechanicFxBonus('overloadDmgPct') / 100) * (0.50 + stacks * 0.13);
  const dotMult = (1 + skillMechanicFxBonus('overloadDotPct') / 100) * (0.48 + stacks * 0.12);
  const supportMult = masterySupportEchoMult() * (1 + skillMechanicFxBonus('overloadSupportPct') / 100) * (0.58 + stacks * 0.10);
  let fired = false;
  if((ctx?.heal || sk.type === 'heal' || kind === 'grace') && stacks >= 2){
    healHeroAmount(Math.floor(state.hero.hpMax * (0.014 + stacks * 0.004) * supportMult), sk.icon || '✨', '#6ee7b7', 'hero', '救援导流');
    addTalentShield(Math.floor(state.hero.hpMax * (0.010 + stacks * 0.003) * supportMult), true, 9000);
    specTacticCompanionSupport('heal', now);
    fired = true;
  } else if(kind === 'guard'){
    addTalentShield(Math.floor(state.hero.hpMax * (0.018 + stacks * 0.004) * supportMult), true, 10000);
    grantSpecTacticBuff('s_barrier', 2400 + stacks * 320, now);
    if(target) fired = applySkillFollowupDamage(target, base * 0.10 * dmgMult, '🛡️', '#93c5fd', now) > 0 || fired;
  } else if(target){
    if(kind === 'arcane'){
      applyMonsterState(target, 'unstable', 7200 + stacks * 620);
      fired = splashSkillDamage(target, base * dmgMult, 0.10 + stacks * 0.025, '⚡', now) > 0 || fired;
    } else if(kind === 'decay'){
      applyMonsterState(target, 'voidTorn', 7600 + stacks * 620);
      applyMonsterDot(target, 'skillOverload:decay', Math.max(1, Math.floor(base * 0.09 * dotMult)), 9000, { icon:'☠️', name:'腐蚀余震', source:'skillOverload' });
      if(stacks >= 4) spreadDotFromMonster(target, 0.24 + stacks * 0.025, 9000);
      fired = true;
    } else if(kind === 'pack'){
      specTacticSummon(activeHeroClassKey() === 'warlock' ? 'demon' : 'beast', now);
      fired = applySkillFollowupDamage(target, base * 0.13 * dmgMult, '🐾', '#7dd3fc', now) > 0 || fired;
    } else {
      applyMonsterState(target, 'trauma', 7600 + stacks * 580);
      applyMonsterDot(target, 'skillOverload:blood', Math.max(1, Math.floor(base * 0.07 * dotMult)), 8500, { icon:'🩸', name:'血性余震', source:'skillOverload' });
      fired = applySkillFollowupDamage(target, base * 0.11 * dmgMult, '🩸', '#fda4af', now) > 0 || fired;
    }
  }
  if(fired){
    grantTalentResource(Math.floor(1 + stacks / 2 + skillMechanicFxBonus('overloadResource')));
    addSkillAura('skill_overload', {
      add:1,
      max:1,
      duration:5200,
      icon:'⚡',
      name:'技能过载',
      desc:`${overloadKindName(kind)}过载被 ${sk?.name || '技能'} 导流,转化为余震、DOT、护盾、治疗或协同。`
    });
    showFloat($('hero-emoji'), `⚡${overloadKindName(kind)}导流`, '#facc15', { variant:'buff', scale:1.05 });
    log(`⚡ 技能过载导流: ${overloadKindName(kind)}过载 ${stacks} 层被 ${sk?.name || '技能'} 转化`, 'good');
    markDirty('skills','hero','companion','stage');
  }
  return fired;
}
function processSkillOverload(skillKey, sk, mon, value, ctx){
  if(!sk) return false;
  const now = ctx?.now || Date.now();
  if(ctx?.isAOE && !classRuntimeReady(`skill-overload-aoe-step:${skillKey}`, 250, now)) return false;
  const overload = ensureSkillOverloadRuntime(now);
  const charges = skillOverloadCharges(skillKey, sk, ctx || {});
  if(charges > 0){
    return addSkillOverload(skillOverloadKind(skillKey, sk, ctx || {}), sk, now, charges) > 0;
  }
  if(overload.stacks >= 2 && skillOverloadCanVent(skillKey, sk, ctx || {})){
    const snap = Object.assign({}, overload, { chain:[...(overload.chain || [])] });
    const rt = ensureSkillRuntime();
    rt.overload = { kind:'', stacks:0, expire:0, chain:[] };
    if(rt.auras) delete rt.auras.skill_overload;
    return ventSkillOverload(snap, mon, value, sk, now, ctx || {});
  }
  return false;
}
function skillOverloadTip(skillKey, sk){
  const charges = skillOverloadCharges(skillKey, sk, {});
  const build = charges > 0 ? `积累${charges}层${overloadKindName(skillOverloadKind(skillKey, sk, {}))}过载` : '';
  const vent = skillOverloadCanVent(skillKey, sk, {}) ? '可导流已有过载触发余震' : '';
  return [build, vent].filter(Boolean).join('；');
}
function resourceLoopKindName(kind){
  const names = { overflow:'满溢', famine:'枯竭', conserve:'节流', support:'支援', decay:'腐蚀' };
  return names[kind] || kind || '资源';
}
function resourceLoopIcon(kind){
  return ({ overflow:'🌊', famine:'🕯️', conserve:'🔁', support:'✨', decay:'☠️' })[kind] || '💠';
}
function resourceLoopKind(skillKey, sk, ctx){
  if(!sk) return '';
  const cost = Math.max(0, ctx?.cost || 0);
  const max = Math.max(1, state.resourceMax || 100);
  const after = Math.max(0, state.resource || 0);
  const before = Math.min(max, after + cost);
  const beforePct = before / max;
  const afterPct = after / max;
  const tags = skillElementTags(skillKey, sk);
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''}`;
  if(sk.type === 'heal' || ctx?.heal || isDefensiveSkill(skillKey, sk) || sk.type === 'buff') return 'support';
  if(sk.dot || tags.some(t => ['shadow','poison'].includes(t)) || /毒|流血|腐蚀|痛苦|暗影|撕裂|割裂|献祭|月火/.test(text)) return 'decay';
  if(cost >= Math.max(35, max * 0.28) || (beforePct >= 0.72 && cost >= 25)) return 'overflow';
  if(afterPct <= 0.28 && cost > 0) return 'famine';
  if(cost > 0 && cost <= Math.max(22, max * 0.18)) return 'conserve';
  return '';
}
function resourceLoopCanVent(skillKey, sk, ctx){
  if(!sk) return false;
  const cost = Math.max(0, ctx?.cost || 0);
  const max = Math.max(1, state.resourceMax || 100);
  if(sk.type === 'heal' || sk.type === 'buff' || ctx?.heal || isDefensiveSkill(skillKey, sk)) return true;
  if(sk.type !== 'dmg') return false;
  const fx = skillFxMeta(skillKey, sk);
  return !!(cost <= Math.max(22, max * 0.18) || sk.dot || fx.applyTargetState || fx.resourceGain || sk.slow);
}
function ensureSkillResourceLoop(now){
  const rt = ensureSkillRuntime();
  if(!rt.resourceLoop) rt.resourceLoop = { kind:'', stacks:0, spent:0, expire:0, chain:[] };
  const ts = now || Date.now();
  if(rt.resourceLoop.expire && rt.resourceLoop.expire <= ts) rt.resourceLoop = { kind:'', stacks:0, spent:0, expire:0, chain:[] };
  return rt.resourceLoop;
}
function addSkillResourceLoop(kind, sk, now, ctx){
  if(!kind) return 0;
  const loop = ensureSkillResourceLoop(now);
  const cost = Math.max(0, ctx?.cost || 0);
  const max = 5;
  const gainBonus = Math.floor(skillMechanicFxBonus('resourceGainPct') / 40);
  const gain = Math.max(1, (cost >= Math.max(35, (state.resourceMax || 100) * 0.28) ? 2 : 1) + gainBonus);
  loop.kind = kind;
  loop.stacks = Math.min(max, (loop.stacks || 0) + gain);
  loop.spent = Math.min((state.resourceMax || 100) * 2, (loop.spent || 0) + cost);
  loop.chain = (loop.chain || []).concat(kind).slice(-5);
  loop.expire = (now || Date.now()) + 14000;
  addSkillAura('skill_resource', {
    add:gain,
    max,
    duration:14000,
    icon:'💠',
    name:'资源回路',
    desc:`当前 ${loop.stacks}/${max} 层${resourceLoopKindName(kind)}回路,记录消耗 ${Math.floor(loop.spent || 0)}。低耗、治疗、防御或 DOT 技能可导流回路。`
  });
  markDirty('skills','hero');
  return loop.stacks;
}
function ventSkillResourceLoop(loop, mon, value, sk, now, ctx){
  const kind = loop?.kind || 'conserve';
  const stacks = Math.max(1, loop?.stacks || 1);
  const spent = Math.max(ctx?.cost || 0, loop?.spent || 0);
  const base = Math.max(1, Math.floor(value || state.hero.atk || state.hero.hpMax * 0.03 || 1));
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  const returnAmt = Math.floor(Math.max(2, spent * (0.12 + stacks * 0.025)) + skillMechanicFxBonus('resourceReturn'));
  const dmgMult = (1 + skillMechanicFxBonus('resourceDmgPct') / 100) * (0.48 + stacks * 0.12);
  const dotMult = (1 + skillMechanicFxBonus('resourceDotPct') / 100) * (0.45 + stacks * 0.11);
  const supportMult = masterySupportEchoMult() * (1 + skillMechanicFxBonus('resourceSupportPct') / 100) * (0.55 + stacks * 0.10);
  let fired = false;
  if(returnAmt > 0) grantTalentResource(returnAmt);
  if(kind === 'support' || sk.type === 'heal' || sk.type === 'buff' || ctx?.heal){
    healHeroAmount(Math.floor(state.hero.hpMax * (0.010 + stacks * 0.003) * supportMult), sk.icon || '💠', '#6ee7b7', 'hero', '支援回路');
    addTalentShield(Math.floor(state.hero.hpMax * (0.010 + stacks * 0.003) * supportMult), true, 9000);
    specTacticCompanionSupport('heal', now);
    fired = true;
  } else if(kind === 'famine'){
    addTalentShield(Math.floor(state.hero.hpMax * (0.014 + stacks * 0.004) * supportMult), true, 9500);
    if(target) fired = applySkillFollowupDamage(target, base * 0.08 * dmgMult, '🕯️', '#fde68a', now) > 0 || fired;
  } else if(kind === 'decay' && target){
    applyMonsterDot(target, 'skillResource:decay', Math.max(1, Math.floor(base * 0.08 * dotMult)), 8500, { icon:'☠️', name:'腐蚀回路', source:'skillResource' });
    if(stacks >= 4) spreadDotFromMonster(target, 0.22 + stacks * 0.02, 8500);
    fired = true;
  } else if(target){
    if(kind === 'overflow') applyMonsterState(target, 'unstable', 7200 + stacks * 520);
    fired = applySkillFollowupDamage(target, base * (kind === 'overflow' ? 0.13 : 0.10) * dmgMult, resourceLoopIcon(kind), kind === 'overflow' ? '#67e8f9' : '#facc15', now) > 0 || fired;
  }
  if(fired || returnAmt > 0){
    addSkillAura('skill_resource', {
      add:1,
      max:1,
      duration:5200,
      icon:'💠',
      name:'资源回路',
      desc:`${resourceLoopKindName(kind)}回路被 ${sk?.name || '技能'} 导流,返还 ${returnAmt} 资源并触发额外效果。`
    });
    showFloat($('hero-emoji'), `💠+${returnAmt}`, '#67e8f9', { variant:'buff', scale:1.04 });
    log(`💠 资源回路导流: ${resourceLoopKindName(kind)}回路 ${stacks} 层,返还 ${returnAmt} 资源`, 'good');
    markDirty('skills','hero','companion','stage');
  }
  return fired || returnAmt > 0;
}
function processSkillResourceLoop(skillKey, sk, mon, value, ctx){
  if(!sk) return false;
  const now = ctx?.now || Date.now();
  const loop = ensureSkillResourceLoop(now);
  if(loop.stacks >= 3 && skillResourceCanVentSafe(skillKey, sk, ctx || {})){
    const snap = Object.assign({}, loop, { chain:[...(loop.chain || [])] });
    const rt = ensureSkillRuntime();
    rt.resourceLoop = { kind:'', stacks:0, spent:0, expire:0, chain:[] };
    if(rt.auras) delete rt.auras.skill_resource;
    return ventSkillResourceLoop(snap, mon, value, sk, now, ctx || {});
  }
  const kind = resourceLoopKind(skillKey, sk, ctx || {});
  if(!kind) return false;
  return addSkillResourceLoop(kind, sk, now, ctx || {}) > 0;
}
function skillResourceCanVentSafe(skillKey, sk, ctx){
  return resourceLoopCanVent(skillKey, sk, ctx || {});
}
function skillResourceTip(skillKey, sk){
  const sample = { cost:sk?.mp || 0 };
  const kind = resourceLoopKind(skillKey, sk, sample);
  const build = kind ? `形成${resourceLoopKindName(kind)}资源回路` : '';
  const vent = resourceLoopCanVent(skillKey, sk, sample) ? '可导流已有资源回路返还资源并触发效果' : '';
  return [build, vent].filter(Boolean).join('；');
}
function harvestKindName(kind){
  const names = { execute:'处决', rot:'腐蚀', soul:'灵魂', hunt:'猎杀', surge:'奥能' };
  return names[kind] || kind || '斩获';
}
function harvestKindIcon(kind){
  return ({ execute:'🗡️', rot:'☠️', soul:'✨', hunt:'🐾', surge:'🔷' })[kind] || '🏹';
}
function skillHarvestKind(skillKey, sk, ctx){
  if(!sk) return 'execute';
  const tags = skillElementTags(skillKey, sk);
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''} ${sk.icon || ''}`;
  if(ctx?.heal || sk.type === 'heal' || tags.includes('holy') || /治疗|圣光|真言|赎罪|祝福|护盾|恢复/.test(text)) return 'soul';
  if(tags.includes('beast') || /宠物|野兽|兽群|杀戮命令|召唤|随从|协同/.test(text)) return 'hunt';
  if(sk.dot || tags.includes('shadow') || tags.includes('poison') || /痛苦|腐蚀|暗影|毒|流血|割裂|撕裂|疫|献祭/.test(text)) return 'rot';
  if(tags.some(t => ['fire','frost','storm','arcane','nature'].includes(t))) return 'surge';
  return 'execute';
}
function skillHarvestExecuteLike(skillKey, sk){
  if(!sk) return false;
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''}`;
  const fx = skillFxMeta(skillKey, sk);
  return !!(/斩杀|处决|终结|收割|杀戮|裁决|毁灭|灭杀|斩获|致死|凶猛撕咬|混乱之箭|奥术弹幕|巨人之击/.test(text) || fx.executeThreshold || (sk.mul || 0) >= 4.5);
}
function skillHarvestCanSpend(skillKey, sk, ctx){
  if(!sk) return false;
  if(ctx?.isAOE) return false;
  if(ctx?.heal || sk.type === 'heal' || sk.type === 'buff' || sk.type === 'summon') return true;
  if(sk.type !== 'dmg') return false;
  const cost = Math.max(0, ctx?.cost || sk.mp || 0);
  const fx = skillFxMeta(skillKey, sk);
  return !!(cost <= Math.max(38, (state.resourceMax || 100) * 0.34) || sk.dot || fx.applyTargetState || fx.splashPct || (sk.mul || 0) <= 4.2);
}
function skillHarvestShouldGain(skillKey, sk, mon, value, ctx){
  if(!sk || sk.type !== 'dmg' || !mon) return false;
  const maxHp = Math.max(1, mon.hpMax || mon.maxHp || 1);
  const hp = Math.max(0, mon.hp || 0);
  const low = hp > 0 && hp / maxHp <= 0.35;
  const killed = hp <= 0;
  const overkill = killed && (value || 0) >= maxHp * 0.12;
  const executeLike = skillHarvestExecuteLike(skillKey, sk);
  const bigFinish = (value || 0) >= maxHp * 0.20 && hp / maxHp <= 0.50;
  return !!(killed || low || overkill || executeLike || bigFinish || ctx?.forceHarvest);
}
function ensureSkillHarvestRuntime(now){
  const rt = ensureSkillRuntime();
  if(!rt.harvest) rt.harvest = { kind:'', stacks:0, expire:0, chain:[], kills:0 };
  const ts = now || Date.now();
  if(rt.harvest.expire && rt.harvest.expire <= ts) rt.harvest = { kind:'', stacks:0, expire:0, chain:[], kills:0 };
  return rt.harvest;
}
function addSkillHarvest(kind, sk, mon, value, ctx, now){
  const harvest = ensureSkillHarvestRuntime(now);
  const killed = !!(mon && mon.hp <= 0);
  const max = 5;
  let gain = (killed ? 2 : 1) + Math.floor(skillMechanicFxBonus('harvestGainPct') / 40);
  if(skillHarvestExecuteLike(ctx?.skillKey, sk)) gain += 1;
  gain = Math.max(1, Math.min(3, gain));
  harvest.kind = kind || harvest.kind || 'execute';
  harvest.stacks = Math.min(max, (harvest.stacks || 0) + gain);
  harvest.kills = Math.min(99, (harvest.kills || 0) + (killed ? 1 : 0));
  harvest.chain = (harvest.chain || []).concat(harvest.kind).slice(-5);
  harvest.expire = (now || Date.now()) + 16000;
  addSkillAura('skill_harvest', {
    add:gain,
    max,
    duration:16000,
    icon:'🏹',
    name:'斩获连锁',
    desc:`当前 ${harvest.stacks}/${max} 层${harvestKindName(harvest.kind)}战果。下一次合适的伤害、治疗、支援或召唤技能会触发终局追猎。`
  });
  showFloat($('hero-emoji'), `🏹+${gain}`, '#fbbf24', { variant:'buff', scale:1.03 });
  markDirty('skills','hero');
  return harvest.stacks;
}
function spendSkillHarvest(harvest, mon, value, sk, now, ctx){
  const kind = harvest?.kind || 'execute';
  const stacks = Math.max(1, harvest?.stacks || 1);
  const base = Math.max(1, Math.floor(value || state.hero.atk || state.hero.hpMax * 0.025 || 1));
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  const dmgMult = (1 + skillMechanicFxBonus('harvestDmgPct') / 100) * (0.50 + stacks * 0.14);
  const dotMult = (1 + skillMechanicFxBonus('harvestDotPct') / 100) * (0.50 + stacks * 0.12);
  const supportMult = masterySupportEchoMult() * (1 + skillMechanicFxBonus('harvestSupportPct') / 100) * (0.58 + stacks * 0.11);
  const resource = Math.floor(1 + stacks / 2 + skillMechanicFxBonus('harvestResource'));
  let fired = false;
  if(resource > 0) grantTalentResource(resource);
  if(kind === 'soul' || ctx?.heal || sk?.type === 'heal' || sk?.type === 'buff'){
    healHeroAmount(Math.floor(state.hero.hpMax * (0.012 + stacks * 0.004) * supportMult), sk?.icon || '✨', '#fde68a', 'hero', '灵魂战果');
    addTalentShield(Math.floor(state.hero.hpMax * (0.014 + stacks * 0.004) * supportMult), true, 9500);
    specTacticCompanionSupport('heal', now);
    fired = true;
  } else if(kind === 'rot' && target){
    applyMonsterDot(target, 'skillHarvest:rot', Math.max(1, Math.floor(base * 0.10 * dotMult)), 9000, { icon:'☠️', name:'腐蚀战果', source:'skillHarvest' });
    if(stacks >= 4) spreadDotFromMonster(target, 0.28 + stacks * 0.02, 9000);
    healHeroAmount(Math.floor(state.hero.hpMax * (0.006 + stacks * 0.002) * supportMult), '☠️', '#c4b5fd', 'hero', '腐蚀吸取');
    fired = true;
  } else if(kind === 'hunt'){
    if(target) fired = applySkillFollowupDamage(target, base * 0.13 * dmgMult, '🐾', '#7dd3fc', now) > 0 || fired;
    specTacticSummon('beast', now);
    specTacticCompanionSupport('shield', now);
    fired = true;
  } else if(kind === 'surge' && target){
    applyMonsterState(target, 'unstable', 7600 + stacks * 600);
    fired = applySkillFollowupDamage(target, base * 0.12 * dmgMult, '🔷', '#a78bfa', now) > 0 || fired;
    fired = splashSkillDamage(target, base, 0.10 + stacks * 0.035, '🔷', now) > 0 || fired;
  } else if(target){
    applyMonsterState(target, 'sunder', 7600 + stacks * 600);
    applyMonsterState(target, 'exposed', 6200 + stacks * 520);
    fired = applySkillFollowupDamage(target, base * 0.15 * dmgMult, '🗡️', '#f87171', now) > 0 || fired;
  }
  if(fired || resource > 0){
    addSkillAura('skill_harvest', {
      add:1,
      max:1,
      duration:5600,
      icon:'🏹',
      name:'终局追猎',
      desc:`${harvestKindName(kind)}战果被 ${sk?.name || '技能'} 消耗,触发追击、扩散、支援或协同,并返还 ${resource} 资源。`
    });
    showFloat($('hero-emoji'), `🏹${harvestKindName(kind)}`, '#fbbf24', { variant:'buff', scale:1.05 });
    log(`🏹 终局追猎: ${harvestKindName(kind)}战果 ${stacks} 层被 ${sk?.name || '技能'} 消耗`, 'good');
    markDirty('skills','hero','companion','stage');
  }
  return fired || resource > 0;
}
function processSkillHarvest(skillKey, sk, mon, value, ctx){
  if(!sk) return false;
  const now = ctx?.now || Date.now();
  if(ctx?.isAOE && !classRuntimeReady(`skill-harvest-aoe-step:${skillKey}`, 260, now)) return false;
  const harvest = ensureSkillHarvestRuntime(now);
  const shouldGain = skillHarvestShouldGain(skillKey, sk, mon, value, ctx || {});
  if(harvest.stacks >= 2 && !shouldGain && skillHarvestCanSpend(skillKey, sk, ctx || {})){
    const snap = Object.assign({}, harvest, { chain:[...(harvest.chain || [])] });
    const rt = ensureSkillRuntime();
    rt.harvest = { kind:'', stacks:0, expire:0, chain:[], kills:0 };
    if(rt.auras) delete rt.auras.skill_harvest;
    return spendSkillHarvest(snap, mon, value, sk, now, ctx || {});
  }
  if(shouldGain){
    return addSkillHarvest(skillHarvestKind(skillKey, sk, ctx || {}), sk, mon, value, Object.assign({ skillKey }, ctx || {}), now) > 0;
  }
  return false;
}
function skillHarvestTip(skillKey, sk){
  if(!sk) return '';
  const sample = { cost:sk.mp || 0 };
  const kind = skillHarvestKind(skillKey, sk, sample);
  const build = sk.type === 'dmg' ? `命中残血、处决或击杀时积累${harvestKindName(kind)}战果` : '';
  const spend = skillHarvestCanSpend(skillKey, sk, sample) ? '可消耗斩获连锁触发终局追猎' : '';
  return [build, spend].filter(Boolean).join('；');
}
function pactKindName(kind){
  const names = { blood:'血契', void:'虚契', oath:'誓契', command:'役契', ember:'烬契' };
  return names[kind] || kind || '契约';
}
function pactKindIcon(kind){
  return ({ blood:'🩸', void:'🌑', oath:'✨', command:'🐾', ember:'🔥' })[kind] || '📜';
}
function skillPactKind(skillKey, sk, ctx){
  if(!sk) return 'blood';
  const tags = skillElementTags(skillKey, sk);
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''} ${sk.icon || ''}`;
  if(sk.type === 'summon' || ctx?.summoned || tags.includes('beast') || /召唤|宠物|野兽|恶魔|军团|兽群|随从/.test(text)) return 'command';
  if(ctx?.heal || sk.type === 'heal' || sk.type === 'buff' || isDefensiveSkill(skillKey, sk) || tags.includes('holy') || /治疗|护盾|祝福|圣光|壁垒|守护|真言/.test(text)) return 'oath';
  if(sk.dot || tags.includes('shadow') || tags.includes('poison') || /痛苦|腐蚀|暗影|毒|流血|献祭|邪能|末日|虚空/.test(text)) return 'void';
  if(tags.some(t => ['fire','frost','storm','arcane','nature'].includes(t))) return 'ember';
  return 'blood';
}
function skillPactSignStrength(skillKey, sk, ctx){
  if(!sk) return 0;
  const cost = Math.max(0, ctx?.cost || sk.mp || 0);
  const max = Math.max(1, state.resourceMax || 100);
  const tags = skillElementTags(skillKey, sk);
  const lowCost = cost <= Math.max(28, max * 0.22);
  const highCost = cost >= Math.max(38, max * 0.30);
  const burst = sk.type === 'dmg' && (sk.mul || 0) >= 4.5;
  const dark = (sk.dot || tags.includes('shadow') || tags.includes('poison')) && !lowCost;
  const support = sk.type === 'heal' || sk.type === 'buff' || isDefensiveSkill(skillKey, sk);
  const command = sk.type === 'summon' || ctx?.summoned || tags.includes('beast');
  if(!(highCost || burst || dark || support || command)) return 0;
  let gain = 1 + Math.floor(skillMechanicFxBonus('pactGainPct') / 45);
  if(highCost || burst) gain += 1;
  if(command || dark) gain += 1;
  if(ctx?.overheal > 0) gain += 1;
  return Math.max(1, Math.min(3, gain));
}
function skillPactCanRedeem(skillKey, sk, ctx){
  if(!sk) return false;
  const cost = Math.max(0, ctx?.cost || sk.mp || 0);
  const max = Math.max(1, state.resourceMax || 100);
  const fx = skillFxMeta(skillKey, sk);
  if(ctx?.heal || sk.type === 'heal' || sk.type === 'buff' || sk.type === 'summon' || isDefensiveSkill(skillKey, sk)) return true;
  if(sk.type !== 'dmg') return false;
  const lowCost = cost <= Math.max(28, max * 0.22);
  return !!(lowCost || fx.applyTargetState || fx.resourceGain || (sk.mul || 0) <= 3.6);
}
function ensureSkillPactRuntime(now, mon){
  const rt = ensureSkillRuntime();
  const ts = now || Date.now();
  if(!rt.pact) rt.pact = { kind:'', stacks:0, debt:0, expire:0, chain:[] };
  if(rt.pact.expire && rt.pact.expire <= ts && rt.pact.stacks > 0){
    const snap = rt.pact;
    const heroMax = Math.max(1, state.hero?.hpMax || 1);
    const cap = Math.max(1, Math.floor(heroMax * 0.075));
    const safeHp = Math.max(0, (state.hp || 0) - 1);
    const backlash = Math.min(safeHp, cap, Math.max(1, Math.floor((snap.debt || heroMax * 0.015) * (0.45 + (snap.stacks || 1) * 0.08))));
    if(backlash > 0) applyHeroDamage(backlash, mon || (state.currentMonsters || []).find(x => x && x.hp > 0), { label:t=>'📜-' + t, color:'#c084fc', now:ts, variant:'hit' });
    log(`⚠️ 契约反噬: ${pactKindName(snap.kind)} ${snap.stacks || 1} 层未及时赎约`, 'bad');
    rt.pact = { kind:'', stacks:0, debt:0, expire:0, chain:[] };
    if(rt.auras) delete rt.auras.skill_pact;
    markDirty('skills','hero');
  }
  return rt.pact;
}
function addSkillPact(kind, gain, sk, value, ctx, now){
  if(!(gain > 0)) return 0;
  const pact = ensureSkillPactRuntime(now);
  const max = 5;
  const cost = Math.max(0, ctx?.cost || sk?.mp || 0);
  const heroMax = Math.max(1, state.hero?.hpMax || 1);
  pact.kind = kind || pact.kind || 'blood';
  pact.stacks = Math.min(max, (pact.stacks || 0) + gain);
  pact.debt = Math.min(heroMax * 0.30, (pact.debt || 0) + Math.max(heroMax * 0.006 * gain, cost * heroMax * 0.00018, (value || 0) * 0.018));
  pact.chain = (pact.chain || []).concat(pact.kind).slice(-5);
  pact.expire = (now || Date.now()) + 15000;
  addSkillAura('skill_pact', {
    add:gain,
    max,
    duration:15000,
    icon:'📜',
    name:'契约代价',
    desc:`当前 ${pact.stacks}/${max} 层${pactKindName(pact.kind)},债务 ${Math.floor(pact.debt || 0)}。及时用低耗、治疗、防御、DOT 或召唤技能赎约可转化为收益。`
  });
  showFloat($('hero-emoji'), `📜+${gain}`, '#c084fc', { variant:'buff', scale:1.03 });
  markDirty('skills','hero');
  return pact.stacks;
}
function redeemSkillPact(pact, mon, value, sk, now, ctx){
  const kind = pact?.kind || 'blood';
  const stacks = Math.max(1, pact?.stacks || 1);
  const debt = Math.max(1, pact?.debt || state.hero.hpMax * 0.012);
  const base = Math.max(1, Math.floor(value || state.hero.atk || state.hero.hpMax * 0.025 || 1));
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  const dmgMult = (1 + skillMechanicFxBonus('pactDmgPct') / 100) * (0.52 + stacks * 0.12);
  const dotMult = (1 + skillMechanicFxBonus('pactDotPct') / 100) * (0.50 + stacks * 0.11);
  const supportMult = masterySupportEchoMult() * (1 + skillMechanicFxBonus('pactSupportPct') / 100) * (0.58 + stacks * 0.10);
  const resource = Math.floor(1 + stacks / 2 + skillMechanicFxBonus('pactResource'));
  let fired = false;
  if(resource > 0) grantTalentResource(resource);
  if(kind === 'oath' || ctx?.heal || sk?.type === 'heal' || sk?.type === 'buff'){
    healHeroAmount(Math.floor((state.hero.hpMax * (0.010 + stacks * 0.003) + debt * 0.30) * supportMult), sk?.icon || '✨', '#fde68a', 'hero', '赎约');
    addTalentShield(Math.floor((state.hero.hpMax * (0.012 + stacks * 0.003) + debt * 0.38) * supportMult), true, 10000);
    specTacticCompanionSupport('heal', now);
    fired = true;
  } else if(kind === 'void' && target){
    applyMonsterDot(target, 'skillPact:void', Math.max(1, Math.floor((base * 0.08 + debt * 0.035) * dotMult)), 9000, { icon:'🌑', name:'虚契赎约', source:'skillPact' });
    if(stacks >= 3) spreadDotFromMonster(target, 0.24 + stacks * 0.025, 9000);
    healHeroAmount(Math.floor((state.hero.hpMax * 0.006 + debt * 0.12) * supportMult), '🌑', '#c4b5fd', 'hero', '虚契吸取');
    fired = true;
  } else if(kind === 'command'){
    if(target) fired = applySkillFollowupDamage(target, (base * 0.10 + debt * 0.030) * dmgMult, '🐾', '#7dd3fc', now) > 0 || fired;
    specTacticSummon(skillElementTags('', sk || {}).includes('shadow') ? 'demon' : 'beast', now);
    specTacticCompanionSupport('shield', now);
    fired = true;
  } else if(kind === 'ember' && target){
    applyMonsterState(target, 'unstable', 7200 + stacks * 520);
    fired = applySkillFollowupDamage(target, (base * 0.11 + debt * 0.032) * dmgMult, '🔥', '#fb923c', now) > 0 || fired;
    fired = splashSkillDamage(target, base + debt * 0.12, 0.10 + stacks * 0.025, '🔥', now) > 0 || fired;
  } else if(target){
    applyMonsterState(target, 'sunder', 7200 + stacks * 520);
    fired = applySkillFollowupDamage(target, (base * 0.13 + debt * 0.038) * dmgMult, '🩸', '#f87171', now) > 0 || fired;
    addTalentShield(Math.floor((state.hero.hpMax * (0.006 + stacks * 0.002) + debt * 0.18) * supportMult), true, 9000);
  }
  if(fired || resource > 0){
    addSkillAura('skill_pact', {
      add:1,
      max:1,
      duration:5600,
      icon:'📜',
      name:'赎约',
      desc:`${pactKindName(kind)}被 ${sk?.name || '技能'} 赎回,债务转化为追击、扩散、护盾或协同,并返还 ${resource} 资源。`
    });
    showFloat($('hero-emoji'), `📜${pactKindName(kind)}`, '#c084fc', { variant:'buff', scale:1.05 });
    log(`📜 契约赎回: ${pactKindName(kind)} ${stacks} 层被 ${sk?.name || '技能'} 转化`, 'good');
    markDirty('skills','hero','companion','stage');
  }
  return fired || resource > 0;
}
function processSkillPact(skillKey, sk, mon, value, ctx){
  if(!sk) return false;
  const now = ctx?.now || Date.now();
  const pact = ensureSkillPactRuntime(now, mon);
  const signGain = skillPactSignStrength(skillKey, sk, ctx || {});
  if(pact.stacks >= 2 && skillPactCanRedeem(skillKey, sk, ctx || {})){
    const snap = Object.assign({}, pact, { chain:[...(pact.chain || [])] });
    const rt = ensureSkillRuntime();
    rt.pact = { kind:'', stacks:0, debt:0, expire:0, chain:[] };
    if(rt.auras) delete rt.auras.skill_pact;
    return redeemSkillPact(snap, mon, value, sk, now, ctx || {});
  }
  if(signGain > 0) return addSkillPact(skillPactKind(skillKey, sk, ctx || {}), signGain, sk, value, ctx || {}, now) > 0;
  return false;
}
function skillPactTip(skillKey, sk){
  if(!sk) return '';
  const sample = { cost:sk.mp || 0 };
  const gain = skillPactSignStrength(skillKey, sk, sample);
  const sign = gain > 0 ? `签下${pactKindName(skillPactKind(skillKey, sk, sample))}${gain}层契约债务` : '';
  const redeem = skillPactCanRedeem(skillKey, sk, sample) ? '可赎回已有契约,把债务转化为收益' : '';
  return [sign, redeem].filter(Boolean).join('；');
}
function fieldKindName(kind){
  const names = { fire:'火海', frost:'霜域', storm:'雷场', arcane:'奥域', nature:'林域', holy:'圣域', shadow:'暗沼', poison:'毒雾', physical:'战阵', beast:'猎场' };
  return names[kind] || kind || '领域';
}
function fieldKindIcon(kind){
  return ({ fire:'🔥', frost:'❄️', storm:'⛈️', arcane:'🔷', nature:'🌿', holy:'✨', shadow:'🌑', poison:'🐍', physical:'🩸', beast:'🐾' })[kind] || '◇';
}
function skillFieldKind(skillKey, sk, ctx){
  if(!sk) return '';
  const tags = skillElementTags(skillKey, sk);
  if(ctx?.heal || sk.type === 'heal') return tags.includes('holy') ? 'holy' : (tags.includes('nature') ? 'nature' : 'holy');
  if(sk.type === 'buff' || isDefensiveSkill(skillKey, sk)) return tags.includes('holy') ? 'holy' : 'physical';
  if(sk.type === 'summon' || ctx?.summoned || tags.includes('beast')) return 'beast';
  const order = ['fire','frost','storm','arcane','nature','holy','shadow','poison','physical','beast'];
  return order.find(t => tags.includes(t)) || (sk.type === 'dmg' ? 'physical' : '');
}
function skillFieldGain(skillKey, sk, ctx){
  const kind = skillFieldKind(skillKey, sk, ctx || {});
  if(!kind) return 0;
  const cost = Math.max(0, ctx?.cost || sk?.mp || 0);
  let gain = 1 + Math.floor(skillMechanicFxBonus('fieldGainPct') / 45);
  if(cost >= Math.max(36, (state.resourceMax || 100) * 0.28) || (sk?.mul || 0) >= 4.5) gain += 1;
  if(sk?.dot || sk?.type === 'heal' || sk?.type === 'summon') gain += 1;
  return Math.max(1, Math.min(3, gain));
}
function ensureSkillFieldRuntime(now){
  const rt = ensureSkillRuntime();
  if(!rt.field) rt.field = { kind:'', stacks:0, power:0, expire:0, chain:[] };
  const ts = now || Date.now();
  if(rt.field.expire && rt.field.expire <= ts) rt.field = { kind:'', stacks:0, power:0, expire:0, chain:[] };
  return rt.field;
}
function addSkillField(kind, gain, sk, value, ctx, now){
  if(!kind || !(gain > 0)) return 0;
  const field = ensureSkillFieldRuntime(now);
  const max = 5;
  field.kind = kind;
  field.stacks = Math.min(max, (field.stacks || 0) + gain);
  field.power = Math.min((state.hero?.hpMax || 1) * 0.20, (field.power || 0) + Math.max(1, (value || state.hero.atk || 1) * 0.04 + (ctx?.cost || sk?.mp || 0) * 12));
  field.chain = (field.chain || []).concat(kind).slice(-5);
  field.expire = (now || Date.now()) + 14500;
  addSkillAura('skill_field', {
    add:gain,
    max,
    duration:14500,
    icon:'◇',
    name:'战场领域',
    desc:`当前 ${field.stacks}/${max} 层${fieldKindName(kind)},场能 ${Math.floor(field.power || 0)}。不同类型技能可转化领域。`
  });
  markDirty('skills','hero');
  return field.stacks;
}
function skillFieldCanShift(field, nextKind){
  return !!(field && field.stacks > 0 && nextKind && field.kind && field.kind !== nextKind);
}
function shiftSkillField(field, nextKind, mon, value, sk, now, ctx){
  const kind = field?.kind || nextKind;
  const stacks = Math.max(1, field?.stacks || 1);
  const power = Math.max(1, field?.power || 1);
  const base = Math.max(1, Math.floor(value || state.hero.atk || 1));
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  const dmgMult = (1 + skillMechanicFxBonus('fieldDmgPct') / 100) * (0.52 + stacks * 0.12);
  const dotMult = (1 + skillMechanicFxBonus('fieldDotPct') / 100) * (0.48 + stacks * 0.12);
  const supportMult = masterySupportEchoMult() * (1 + skillMechanicFxBonus('fieldSupportPct') / 100) * (0.58 + stacks * 0.10);
  const resource = Math.floor(1 + stacks / 2 + skillMechanicFxBonus('fieldResource'));
  let fired = false;
  if(resource > 0) grantTalentResource(resource);
  if(kind === 'holy' || kind === 'nature' || nextKind === 'holy' || ctx?.heal || sk?.type === 'heal'){
    healHeroAmount(Math.floor((state.hero.hpMax * (0.010 + stacks * 0.003) + power * 0.22) * supportMult), sk?.icon || fieldKindIcon(kind), '#6ee7b7', 'hero', '领域转化');
    addTalentShield(Math.floor((state.hero.hpMax * (0.010 + stacks * 0.003) + power * 0.28) * supportMult), true, 9500);
    specTacticCompanionSupport('heal', now);
    fired = true;
  } else if((kind === 'shadow' || kind === 'poison') && target){
    applyMonsterDot(target, 'skillField:' + kind, Math.max(1, Math.floor((base * 0.075 + power * 0.035) * dotMult)), 9000, { icon:fieldKindIcon(kind), name:fieldKindName(kind) + '转化', source:'skillField' });
    if(stacks >= 3) spreadDotFromMonster(target, 0.22 + stacks * 0.025, 9000);
    healHeroAmount(Math.floor((state.hero.hpMax * 0.005 + power * 0.10) * supportMult), fieldKindIcon(kind), '#c4b5fd', 'hero', '领域吸取');
    fired = true;
  } else if(kind === 'beast'){
    if(target) fired = applySkillFollowupDamage(target, (base * 0.11 + power * 0.030) * dmgMult, '🐾', '#7dd3fc', now) > 0 || fired;
    specTacticSummon('beast', now);
    fired = true;
  } else if(kind === 'physical' && target){
    applyMonsterState(target, 'sunder', 6800 + stacks * 520);
    fired = applySkillFollowupDamage(target, (base * 0.12 + power * 0.035) * dmgMult, '🩸', '#f87171', now) > 0 || fired;
    addTalentShield(Math.floor((state.hero.hpMax * 0.006 + power * 0.15) * supportMult), true, 8500);
  } else if(target){
    if(kind === 'fire') applyMonsterState(target, 'fever', 7200 + stacks * 520);
    if(kind === 'frost') applyMonsterState(target, 'brittle', 7200 + stacks * 520);
    if(kind === 'storm' || kind === 'arcane') applyMonsterState(target, 'unstable', 7200 + stacks * 520);
    if(kind === 'nature') applyMonsterState(target, 'rooted', 6200 + stacks * 450);
    fired = applySkillFollowupDamage(target, (base * 0.10 + power * 0.032) * dmgMult, fieldKindIcon(kind), kind === 'frost' ? '#93c5fd' : '#fbbf24', now) > 0 || fired;
    fired = splashSkillDamage(target, base + power * 0.16, 0.09 + stacks * 0.025, fieldKindIcon(kind), now) > 0 || fired;
  }
  if(fired || resource > 0){
    addSkillAura('skill_field', {
      add:1,
      max:1,
      duration:5600,
      icon:'◇',
      name:'领域转化',
      desc:`${fieldKindName(kind)}被 ${sk?.name || '技能'} 转化为伤害、持续伤害、护盾、治疗或协同,并返还 ${resource} 资源。`
    });
    showFloat($('hero-emoji'), `${fieldKindIcon(kind)}转化`, '#fbbf24', { variant:'buff', scale:1.04 });
    log(`◇ 战场领域转化: ${fieldKindName(kind)} ${stacks} 层被 ${sk?.name || '技能'} 引动`, 'good');
    markDirty('skills','hero','companion','stage');
  }
  return fired || resource > 0;
}
function processSkillField(skillKey, sk, mon, value, ctx){
  if(!sk) return false;
  const now = ctx?.now || Date.now();
  const kind = skillFieldKind(skillKey, sk, ctx || {});
  if(!kind) return false;
  const gain = skillFieldGain(skillKey, sk, ctx || {});
  const field = ensureSkillFieldRuntime(now);
  let fired = false;
  if(skillFieldCanShift(field, kind)){
    const snap = Object.assign({}, field, { chain:[...(field.chain || [])] });
    const rt = ensureSkillRuntime();
    rt.field = { kind:'', stacks:0, power:0, expire:0, chain:[] };
    if(rt.auras) delete rt.auras.skill_field;
    fired = shiftSkillField(snap, kind, mon, value, sk, now, ctx || {});
  }
  addSkillField(kind, gain, sk, value, ctx || {}, now);
  return fired || gain > 0;
}
function skillFieldTip(skillKey, sk){
  if(!sk) return '';
  const sample = { cost:sk.mp || 0 };
  const kind = skillFieldKind(skillKey, sk, sample);
  if(!kind) return '';
  const gain = skillFieldGain(skillKey, sk, sample);
  return [`铺设${gain}层${fieldKindName(kind)}`, '可转化已有不同战场领域'].join('；');
}
function chargeKindName(kind){
  const names = { arcane:'奥能', decay:'腐蚀', ward:'守护', pack:'协同', martial:'战技' };
  return names[kind] || kind || '技能';
}
function chargeKindIcon(kind){
  return ({ arcane:'🔷', decay:'☠️', ward:'✨', pack:'🐾', martial:'🩸' })[kind] || '✦';
}
function skillChargeKind(skillKey, sk, ctx){
  if(!sk) return 'martial';
  const tags = skillElementTags(skillKey, sk);
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''} ${sk.icon || ''}`;
  if(ctx?.heal || sk.type === 'heal' || sk.type === 'buff' || isDefensiveSkill(skillKey, sk) || tags.includes('holy') || /治疗|护盾|祝福|圣光|壁垒|守护|真言/.test(text)) return 'ward';
  if(sk.type === 'summon' || ctx?.summoned || tags.includes('beast') || /宠物|野兽|召唤|兽群|随从|恶魔/.test(text)) return 'pack';
  if(sk.dot || tags.includes('shadow') || tags.includes('poison') || /毒|痛苦|腐蚀|暗影|流血|割裂|撕裂|献祭/.test(text)) return 'decay';
  if(tags.some(t => ['fire','frost','storm','arcane','nature'].includes(t))) return 'arcane';
  return 'martial';
}
function skillChargeGain(skillKey, sk, ctx){
  if(!sk) return 0;
  const cost = Math.max(0, ctx?.cost || sk.mp || 0);
  const maxRes = Math.max(1, state.resourceMax || 100);
  const fx = skillFxMeta(skillKey, sk);
  const lowCost = cost > 0 && cost <= Math.max(26, maxRes * 0.22);
  const setup = lowCost || sk.dot || sk.type === 'heal' || sk.type === 'buff' || sk.type === 'summon' || ctx?.summoned || isDefensiveSkill(skillKey, sk) || fx.applyTargetState || sk.slow;
  if(!setup) return 0;
  let gain = 1 + Math.floor(skillMechanicFxBonus('chargeGainPct') / 45);
  if(sk.dot || sk.type === 'heal' || sk.type === 'summon') gain += 1;
  if(fx.applyTargetState || sk.slow) gain += 1;
  return Math.max(1, Math.min(3, gain));
}
function skillChargeCanRelease(skillKey, sk, ctx){
  if(!sk) return false;
  const cost = Math.max(0, ctx?.cost || sk.mp || 0);
  const maxRes = Math.max(1, state.resourceMax || 100);
  if(ctx?.heal || sk.type === 'heal') return true;
  if(sk.type !== 'dmg') return false;
  return !!(cost >= Math.max(32, maxRes * 0.26) || (sk.mul || 0) >= 3.8);
}
function ensureSkillChargeRuntime(now){
  const rt = ensureSkillRuntime();
  if(!rt.charge) rt.charge = { kind:'', stacks:0, power:0, expire:0, chain:[] };
  const ts = now || Date.now();
  if(rt.charge.expire && rt.charge.expire <= ts) rt.charge = { kind:'', stacks:0, power:0, expire:0, chain:[] };
  return rt.charge;
}
function addSkillCharge(kind, gain, sk, value, ctx, now){
  if(!kind || !(gain > 0)) return 0;
  const charge = ensureSkillChargeRuntime(now);
  const max = 5;
  charge.kind = kind;
  charge.stacks = Math.min(max, (charge.stacks || 0) + gain);
  charge.power = Math.min((state.hero?.hpMax || 1) * 0.18, (charge.power || 0) + Math.max(1, (value || state.hero.atk || 1) * 0.035 + (ctx?.cost || sk?.mp || 0) * 10));
  charge.chain = (charge.chain || []).concat(kind).slice(-5);
  charge.expire = (now || Date.now()) + 15500;
  addSkillAura('skill_charge', {
    add:gain,
    max,
    duration:15500,
    icon:'✦',
    name:'技能充能',
    desc:`当前 ${charge.stacks}/${max} 层${chargeKindName(kind)}充能,能量 ${Math.floor(charge.power || 0)}。高耗、爆发或治疗技能可释放充能。`
  });
  markDirty('skills','hero');
  return charge.stacks;
}
function releaseSkillCharge(charge, mon, value, sk, now, ctx){
  const kind = charge?.kind || 'martial';
  const stacks = Math.max(1, charge?.stacks || 1);
  const power = Math.max(1, charge?.power || 1);
  const base = Math.max(1, Math.floor(value || state.hero.atk || 1));
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  const dmgMult = (1 + skillMechanicFxBonus('chargeDmgPct') / 100) * (0.54 + stacks * 0.13);
  const dotMult = (1 + skillMechanicFxBonus('chargeDotPct') / 100) * (0.50 + stacks * 0.12);
  const supportMult = masterySupportEchoMult() * (1 + skillMechanicFxBonus('chargeSupportPct') / 100) * (0.60 + stacks * 0.10);
  const resource = Math.floor(1 + stacks / 2 + skillMechanicFxBonus('chargeResource'));
  let fired = false;
  if(resource > 0) grantTalentResource(resource);
  if(kind === 'ward' || ctx?.heal || sk?.type === 'heal'){
    healHeroAmount(Math.floor((state.hero.hpMax * (0.012 + stacks * 0.003) + power * 0.25) * supportMult), sk?.icon || '✨', '#fde68a', 'hero', '充能释放');
    addTalentShield(Math.floor((state.hero.hpMax * (0.012 + stacks * 0.003) + power * 0.28) * supportMult), true, 10000);
    specTacticCompanionSupport('heal', now);
    fired = true;
  } else if(kind === 'decay' && target){
    applyMonsterDot(target, 'skillCharge:decay', Math.max(1, Math.floor((base * 0.08 + power * 0.035) * dotMult)), 9000, { icon:'☠️', name:'腐蚀充能', source:'skillCharge' });
    if(stacks >= 4) spreadDotFromMonster(target, 0.25 + stacks * 0.025, 9000);
    fired = true;
  } else if(kind === 'pack'){
    if(target) fired = applySkillFollowupDamage(target, (base * 0.11 + power * 0.032) * dmgMult, '🐾', '#7dd3fc', now) > 0 || fired;
    specTacticSummon('beast', now);
    specTacticCompanionSupport('shield', now);
    fired = true;
  } else if(kind === 'arcane' && target){
    applyMonsterState(target, 'unstable', 7200 + stacks * 520);
    fired = applySkillFollowupDamage(target, (base * 0.12 + power * 0.035) * dmgMult, '🔷', '#a78bfa', now) > 0 || fired;
    fired = splashSkillDamage(target, base + power * 0.12, 0.10 + stacks * 0.025, '🔷', now) > 0 || fired;
  } else if(target){
    applyMonsterState(target, 'sunder', 7000 + stacks * 520);
    fired = applySkillFollowupDamage(target, (base * 0.13 + power * 0.036) * dmgMult, '🩸', '#f87171', now) > 0 || fired;
    addTalentShield(Math.floor((state.hero.hpMax * 0.006 + power * 0.16) * supportMult), true, 9000);
  }
  if(fired || resource > 0){
    addSkillAura('skill_charge', {
      add:1,
      max:1,
      duration:5600,
      icon:'✦',
      name:'充能释放',
      desc:`${chargeKindName(kind)}充能被 ${sk?.name || '技能'} 释放,转化为追击、扩散、护盾、治疗或协同,并返还 ${resource} 资源。`
    });
    showFloat($('hero-emoji'), `${chargeKindIcon(kind)}释放`, '#fbbf24', { variant:'buff', scale:1.04 });
    log(`✦ 技能充能释放: ${chargeKindName(kind)}充能 ${stacks} 层被 ${sk?.name || '技能'} 引爆`, 'good');
    markDirty('skills','hero','companion','stage');
  }
  return fired || resource > 0;
}
function processSkillCharge(skillKey, sk, mon, value, ctx){
  if(!sk) return false;
  const now = ctx?.now || Date.now();
  const charge = ensureSkillChargeRuntime(now);
  if(charge.stacks >= 3 && skillChargeCanRelease(skillKey, sk, ctx || {})){
    const snap = Object.assign({}, charge, { chain:[...(charge.chain || [])] });
    const rt = ensureSkillRuntime();
    rt.charge = { kind:'', stacks:0, power:0, expire:0, chain:[] };
    if(rt.auras) delete rt.auras.skill_charge;
    return releaseSkillCharge(snap, mon, value, sk, now, ctx || {});
  }
  const gain = skillChargeGain(skillKey, sk, ctx || {});
  if(gain > 0) return addSkillCharge(skillChargeKind(skillKey, sk, ctx || {}), gain, sk, value, ctx || {}, now) > 0;
  return false;
}
function skillChargeTip(skillKey, sk){
  if(!sk) return '';
  const sample = { cost:sk.mp || 0 };
  const gain = skillChargeGain(skillKey, sk, sample);
  const build = gain > 0 ? `积累${gain}层${chargeKindName(skillChargeKind(skillKey, sk, sample))}充能` : '';
  const release = skillChargeCanRelease(skillKey, sk, sample) ? '可释放已有技能充能触发收束' : '';
  return [build, release].filter(Boolean).join('；');
}
function runeKindName(kind){
  const names = { fire:'火符', frost:'霜符', storm:'雷符', arcane:'奥符', nature:'林符', holy:'圣符', shadow:'影符', poison:'毒符', physical:'刃符', beast:'猎符' };
  return names[kind] || kind || '符文';
}
function runeKindIcon(kind){
  return ({ fire:'🔥', frost:'❄️', storm:'⛈️', arcane:'🔷', nature:'🌿', holy:'✨', shadow:'🌑', poison:'🐍', physical:'🩸', beast:'🐾' })[kind] || 'ᚱ';
}
function runeWordName(kind){
  const names = { triad:'三相符文词', decay:'腐蚀符文词', ward:'守护符文词', pack:'猎群符文词', blade:'战刃符文词', element:'元素符文词' };
  return names[kind] || kind || '符文词';
}
function skillRuneKind(skillKey, sk, ctx){
  if(!sk) return '';
  const tags = skillElementTags(skillKey, sk);
  if(ctx?.heal || sk.type === 'heal') return tags.includes('holy') ? 'holy' : (tags.includes('nature') ? 'nature' : 'holy');
  if(sk.type === 'buff' || isDefensiveSkill(skillKey, sk)) return tags.includes('holy') ? 'holy' : 'physical';
  if(sk.type === 'summon' || ctx?.summoned || tags.includes('beast')) return 'beast';
  const order = ['fire','frost','storm','arcane','nature','holy','shadow','poison','physical','beast'];
  return order.find(t => tags.includes(t)) || (sk.type === 'dmg' ? 'physical' : '');
}
function skillRuneGain(skillKey, sk, ctx){
  const kind = skillRuneKind(skillKey, sk, ctx || {});
  if(!kind) return 0;
  let gain = 1 + Math.floor(skillMechanicFxBonus('runeGainPct') / 50);
  if(sk?.dot || sk?.type === 'heal' || sk?.type === 'summon' || ctx?.summoned) gain += 1;
  if((ctx?.cost || sk?.mp || 0) <= Math.max(24, (state.resourceMax || 100) * 0.20)) gain += 1;
  return Math.max(1, Math.min(3, gain));
}
function skillRuneCanInvoke(skillKey, sk, ctx){
  if(!sk) return false;
  const cost = Math.max(0, ctx?.cost || sk.mp || 0);
  const maxRes = Math.max(1, state.resourceMax || 100);
  if(ctx?.heal || sk.type === 'heal' || sk.type === 'summon') return true;
  if(sk.type !== 'dmg') return false;
  return !!(cost >= Math.max(34, maxRes * 0.27) || (sk.mul || 0) >= 4.0);
}
function ensureSkillRuneRuntime(now){
  const rt = ensureSkillRuntime();
  if(!rt.rune) rt.rune = { runes:[], power:0, expire:0 };
  const ts = now || Date.now();
  if(rt.rune.expire && rt.rune.expire <= ts) rt.rune = { runes:[], power:0, expire:0 };
  if(!Array.isArray(rt.rune.runes)) rt.rune.runes = [];
  return rt.rune;
}
function addSkillRune(kind, gain, sk, value, ctx, now){
  if(!kind || !(gain > 0)) return 0;
  const rune = ensureSkillRuneRuntime(now);
  const max = 5;
  for(let i = 0; i < gain; i++) rune.runes.push(kind);
  rune.runes = rune.runes.slice(-max);
  rune.power = Math.min((state.hero?.hpMax || 1) * 0.18, (rune.power || 0) + Math.max(1, (value || state.hero.atk || 1) * 0.03 + (ctx?.cost || sk?.mp || 0) * 9));
  rune.expire = (now || Date.now()) + 17000;
  addSkillAura('skill_rune', {
    add:gain,
    max,
    duration:17000,
    icon:'ᚱ',
    name:'符文铭刻',
    desc:`已铭刻 ${rune.runes.length}/${max} 枚符文: ${rune.runes.map(runeKindName).join('、')}。大招、治疗或召唤可吟唱符文词。`
  });
  markDirty('skills','hero');
  return rune.runes.length;
}
function runeWordKind(runes, ctx){
  const uniq = new Set(runes || []);
  if((runes || []).includes('holy') || (runes || []).includes('nature') || ctx?.heal) return 'ward';
  if((runes || []).includes('shadow') || (runes || []).includes('poison')) return 'decay';
  if((runes || []).includes('beast')) return 'pack';
  if((runes || []).includes('physical')) return 'blade';
  if(uniq.size >= 3) return 'triad';
  return 'element';
}
function invokeSkillRunes(rune, mon, value, sk, now, ctx){
  const runes = (rune?.runes || []).slice(-5);
  const stacks = Math.max(1, runes.length || 1);
  const diversity = Math.max(1, new Set(runes).size);
  const word = runeWordKind(runes, ctx || {});
  const power = Math.max(1, rune?.power || 1);
  const base = Math.max(1, Math.floor(value || state.hero.atk || 1));
  const target = (mon && mon.hp > 0) ? mon : (state.currentMonsters || []).find(x => x && x.hp > 0);
  const dmgMult = (1 + skillMechanicFxBonus('runeDmgPct') / 100) * (0.48 + stacks * 0.10 + diversity * 0.05);
  const dotMult = (1 + skillMechanicFxBonus('runeDotPct') / 100) * (0.46 + stacks * 0.10 + diversity * 0.04);
  const supportMult = masterySupportEchoMult() * (1 + skillMechanicFxBonus('runeSupportPct') / 100) * (0.56 + stacks * 0.09 + diversity * 0.04);
  const resource = Math.floor(1 + diversity + stacks / 2 + skillMechanicFxBonus('runeResource'));
  let fired = false;
  if(resource > 0) grantTalentResource(resource);
  if(word === 'ward' || ctx?.heal || sk?.type === 'heal'){
    healHeroAmount(Math.floor((state.hero.hpMax * (0.012 + stacks * 0.0025) + power * 0.26) * supportMult), sk?.icon || '✨', '#fde68a', 'hero', '符文词');
    addTalentShield(Math.floor((state.hero.hpMax * (0.012 + stacks * 0.0025) + power * 0.30) * supportMult), true, 10500);
    specTacticCompanionSupport('heal', now);
    fired = true;
  } else if(word === 'decay' && target){
    applyMonsterDot(target, 'skillRune:decay', Math.max(1, Math.floor((base * 0.075 + power * 0.034) * dotMult)), 9500, { icon:'☠️', name:'腐蚀符文词', source:'skillRune' });
    if(stacks >= 4 || diversity >= 3) spreadDotFromMonster(target, 0.24 + stacks * 0.02, 9500);
    healHeroAmount(Math.floor((state.hero.hpMax * 0.005 + power * 0.10) * supportMult), '☠️', '#c4b5fd', 'hero', '符文吸取');
    fired = true;
  } else if(word === 'pack'){
    if(target) fired = applySkillFollowupDamage(target, (base * 0.10 + power * 0.032) * dmgMult, '🐾', '#7dd3fc', now) > 0 || fired;
    specTacticSummon('beast', now);
    specTacticCompanionSupport('shield', now);
    fired = true;
  } else if(word === 'blade' && target){
    applyMonsterState(target, 'sunder', 7400 + stacks * 480);
    applyMonsterState(target, 'exposed', 6000 + stacks * 420);
    fired = applySkillFollowupDamage(target, (base * 0.12 + power * 0.036) * dmgMult, '🩸', '#f87171', now) > 0 || fired;
    addTalentShield(Math.floor((state.hero.hpMax * 0.006 + power * 0.14) * supportMult), true, 9000);
  } else if(target){
    applyMonsterState(target, 'unstable', 7200 + stacks * 480);
    fired = applySkillFollowupDamage(target, (base * 0.11 + power * 0.034) * dmgMult, '🔷', '#a78bfa', now) > 0 || fired;
    fired = splashSkillDamage(target, base + power * 0.14, 0.10 + diversity * 0.025 + stacks * 0.012, '🔷', now) > 0 || fired;
  }
  if(fired || resource > 0){
    addSkillAura('skill_rune', {
      add:1,
      max:1,
      duration:5800,
      icon:'ᚱ',
      name:runeWordName(word),
      desc:`${runeWordName(word)}由 ${runes.map(runeKindName).join('、')} 吟唱,转化为追击、扩散、护盾、治疗或协同,并返还 ${resource} 资源。`
    });
    showFloat($('hero-emoji'), `ᚱ${runeWordName(word)}`, '#c4b5fd', { variant:'buff', scale:1.04 });
    log(`ᚱ 符文词吟唱: ${runeWordName(word)} 被 ${sk?.name || '技能'} 触发`, 'good');
    markDirty('skills','hero','companion','stage');
  }
  return fired || resource > 0;
}
function processSkillRune(skillKey, sk, mon, value, ctx){
  if(!sk) return false;
  const now = ctx?.now || Date.now();
  const rune = ensureSkillRuneRuntime(now);
  if(rune.runes.length >= 3 && skillRuneCanInvoke(skillKey, sk, ctx || {})){
    const snap = { runes:[...rune.runes], power:rune.power || 0, expire:rune.expire || 0 };
    const rt = ensureSkillRuntime();
    rt.rune = { runes:[], power:0, expire:0 };
    if(rt.auras) delete rt.auras.skill_rune;
    return invokeSkillRunes(snap, mon, value, sk, now, ctx || {});
  }
  const gain = skillRuneGain(skillKey, sk, ctx || {});
  if(gain > 0) return addSkillRune(skillRuneKind(skillKey, sk, ctx || {}), gain, sk, value, ctx || {}, now) > 0;
  return false;
}
function skillRuneTip(skillKey, sk){
  if(!sk) return '';
  const sample = { cost:sk.mp || 0 };
  const kind = skillRuneKind(skillKey, sk, sample);
  const gain = skillRuneGain(skillKey, sk, sample);
  const build = kind && gain > 0 ? `铭刻${gain}枚${runeKindName(kind)}` : '';
  const invoke = skillRuneCanInvoke(skillKey, sk, sample) ? '可吟唱已有符文词' : '';
  return [build, invoke].filter(Boolean).join('；');
}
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
  if(fx.grantAura) addSkillAura(fx.grantAura.key, fx.grantAura);
  if(fx.consumeAura) consumeSkillAura(fx.consumeAura.key, fx.consumeAura);
  if(fx.consumeState){
    const states = Array.isArray(fx.consumeState) ? fx.consumeState : [fx.consumeState];
    for(const stateKey of states) clearMonsterState(mon, stateKey);
  }
  if(fx.extraHitPct) applySkillFollowupDamage(mon, dmgDone * fx.extraHitPct, sk.icon || '✨', '#fbbf24', now);
  if(fx.extraHitPctIfBuff && buffActive(fx.extraHitPctIfBuff.key, now)) applySkillFollowupDamage(mon, dmgDone * (fx.extraHitPctIfBuff.pct || 0), sk.icon || '✨', '#fbbf24', now);
  if(fx.splashPct && !ctx?.isAOE) splashSkillDamage(mon, dmgDone, fx.splashPct, sk.icon || '💥', now);
  if(fx.spreadDotsPct) spreadDotFromMonster(mon, fx.spreadDotsPct, fx.dotMs || 5000);
  processSkillElementReactions(skillKey, sk, mon, dmgDone, Object.assign({ now }, ctx || {}));
  processSkillEchoes(skillKey, sk, mon, dmgDone, Object.assign({ now }, ctx || {}));
  processSkillMarks(skillKey, sk, mon, dmgDone, Object.assign({ now }, ctx || {}));
  processSkillWeave(skillKey, sk, mon, dmgDone, Object.assign({ now }, ctx || {}));
  processSkillRhythm(skillKey, sk, mon, dmgDone, Object.assign({ now }, ctx || {}));
  processSkillControl(skillKey, sk, mon, dmgDone, Object.assign({ now }, ctx || {}));
  processSkillWeakness(skillKey, sk, mon, dmgDone, Object.assign({ now }, ctx || {}));
  processSkillPreparation(skillKey, sk, mon, dmgDone, Object.assign({ now }, ctx || {}));
  processSkillOverload(skillKey, sk, mon, dmgDone, Object.assign({ now }, ctx || {}));
  processSkillHarvest(skillKey, sk, mon, dmgDone, Object.assign({ now }, ctx || {}));
  if(fx.resourceGainOnKill && mon.hp <= 0) grantTalentResource(fx.resourceGainOnKill);
  applyClassMechanicAfterSkill(skillKey, sk, mon, dmgDone, Object.assign({ now, hit:true }, ctx || {}));
}
function applySkillHealEffects(skillKey, sk, amount, overheal){
  const fx = skillFxMeta(skillKey, sk);
  if(fx.shieldFromOverhealPct && overheal > 0) addTalentShield(Math.floor(overheal * fx.shieldFromOverhealPct), true);
  if(fx.shieldFromHealPct && amount > 0) addTalentShield(Math.floor(amount * fx.shieldFromHealPct), true);
  if(fx.shieldBonusIfBuff && buffActive(fx.shieldBonusIfBuff.key)) addTalentShield(Math.floor(amount * (fx.shieldBonusIfBuff.pct || 0)), true);
  if(fx.grantAura) addSkillAura(fx.grantAura.key, fx.grantAura);
  const now = Date.now();
  processSkillWeave(skillKey, sk, null, amount, { overheal, heal:true, now });
  processSkillRhythm(skillKey, sk, null, amount, { overheal, heal:true, now });
  processSkillControl(skillKey, sk, null, amount, { overheal, heal:true, now });
  processSkillWeakness(skillKey, sk, null, amount, { overheal, heal:true, now });
  processSkillPreparation(skillKey, sk, null, amount, { overheal, heal:true, now });
  processSkillOverload(skillKey, sk, null, amount, { overheal, heal:true, now });
  processSkillHarvest(skillKey, sk, null, amount, { overheal, heal:true, now });
  applyClassMechanicAfterSkill(skillKey, sk, null, amount, { overheal, heal:true, now });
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
function activeAllySummonCount(now){
  return (typeof livingAllySummons === 'function') ? livingAllySummons(now || Date.now()).length : 0;
}
function currentSpecTacticForCombat(){
  if(typeof currentSpecTacticalWindow === 'function') return currentSpecTacticalWindow();
  if(typeof globalThis?.currentSpecTacticalWindow === 'function') return globalThis.currentSpecTacticalWindow();
  return null;
}
