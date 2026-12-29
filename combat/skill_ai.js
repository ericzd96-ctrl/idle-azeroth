/* combat/skill_ai.js — 状态与天赋增减伤、自动施法评分与选择 */
function applyMonsterState(mon, stateKey, durMs){
  if(!mon || !stateKey) return;
  if(Array.isArray(stateKey)){
    for(const entry of stateKey){
      if(typeof entry === 'string') applyMonsterState(mon, entry, durMs);
      else if(entry && typeof entry === 'object' && entry.key) applyMonsterState(mon, entry.key, entry.durMs || entry.durationMs || durMs);
    }
    return;
  }
  const now = Date.now();
  if(stateKey === 'sunder'){
    mon.sunderUntil = Math.max(mon.sunderUntil || 0, now + (durMs || 15000));
    showStatusSigilFx(monsterFloatAnchor(mon), 'sunder', { target:mon._uid || mon.name || 'monster', kind:'vulnerable', icon:'🩸', label:'易伤', important:!!mon.isBoss });
    return;
  }
  if(stateKey === 'slow'){
    mon.slowUntil = Math.max(mon.slowUntil || 0, now + (durMs || 4500));
    showStatusSigilFx(monsterFloatAnchor(mon), 'slow', { target:mon._uid || mon.name || 'monster', kind:'freeze', icon:'❄️', label:'减速', important:!!mon.isBoss });
    return;
  }
  if(!mon._skillStates) mon._skillStates = {};
  mon._skillStates[stateKey] = now + (durMs || 10000);
  showStatusSigilFx(monsterFloatAnchor(mon), stateKey, { target:mon._uid || mon.name || 'monster', important:!!mon.isBoss });
}
function talentDamageMult(mon, skillKey){
  let mult = 1;
  for(const fx of talentFxList()){
    if(fx.type === 'vsBoss' && mon?.isBoss && fx.dmgPct) mult *= 1 + fx.dmgPct/100;
    else if(fx.type === 'executeWindow' && mon && mon.hp > 0 && mon.hp <= mon.hpMax * (fx.threshold || 0.35) && fx.dmgPct) mult *= 1 + fx.dmgPct/100;
    else if(fx.type === 'vsState' && monsterStateActive(mon, fx.state) && fx.dmgPct) mult *= 1 + fx.dmgPct/100;
    else if(fx.type === 'skillAmp' && skillMatches(fx, skillKey) && (!fx.state || monsterStateActive(mon, fx.state)) && fx.dmgPct) mult *= 1 + fx.dmgPct/100;
    else if(fx.type === 'whileAura' && (hasTalentAura(fx.auraKey) || (typeof hasSkillAura==='function' && hasSkillAura(fx.auraKey))) && (!fx.skill || skillMatches(fx, skillKey)) && fx.dmgPct) mult *= 1 + fx.dmgPct/100;
    else if(fx.type === 'whileBuff' && buffActive(fx.buffKey) && (!fx.skill || skillMatches(fx, skillKey)) && fx.dmgPct) mult *= 1 + fx.dmgPct/100;
    else if(fx.type === 'auraStackAmp' && fx.dmgPctPerStack && typeof skillAuraStacks==='function'){ const st = skillAuraStacks(fx.auraKey); if(st > 0) mult *= 1 + st*fx.dmgPctPerStack/100; }   // 招牌充能层数叠伤
  }
  return mult;
}
function talentTakenMult(mon){
  let mult = 1;
  for(const fx of talentFxList()){
    if(fx.type === 'vsBoss' && mon?.isBoss && fx.takenPct) mult *= 1 - Math.min(80, fx.takenPct)/100;
    else if(fx.type === 'whileAura' && hasTalentAura(fx.auraKey) && fx.takenPct) mult *= 1 - Math.min(80, fx.takenPct)/100;
    else if(fx.type === 'whileBuff' && buffActive(fx.buffKey) && fx.takenPct) mult *= 1 - Math.min(80, fx.takenPct)/100;
  }
  return mult;
}
function grantTalentResource(amount){
  amount = Math.max(0, Math.floor(amount || 0));
  if(amount <= 0) return;
  state.resource = Math.min(state.resourceMax, state.resource + amount);
  showFloat($('hero-emoji'), '⚡+' + amount, '#fbbf24');
}
function grantNextSkillCrit(count){
  const rt = ensureTalentState();
  rt.flags.nextSkillCrit = (rt.flags.nextSkillCrit || 0) + (count || 1);
  showFloat($('hero-emoji'), '✨必暴', '#fbbf24');
}
function artifactProcReady(key, now, cooldownMs){
  const rt = ensureTalentState();
  const procKey = 'artifactProc:' + key;
  if((rt.flags[procKey] || 0) > now) return false;
  rt.flags[procKey] = now + (cooldownMs || 900);
  return true;
}
function artifactProcVisual(fx, mon, opts){
  if(!fx || fx.source !== 'artifact') return;
  const now = opts?.now || Date.now();
  const tag = opts?.tag || fx.type || 'proc';
  if(!artifactProcReady((fx.artifactKey || fx.artifactName || 'artifact') + ':' + tag, now, opts?.cooldownMs || 900)) return;
  const targetEl = opts?.targetEl || ((opts?.target === 'hero' || !mon) ? $('hero-emoji') : monsterFloatAnchor(mon));
  const frameEl = opts?.frameEl || targetEl?.closest?.('.fighter, .mon-row, #comp-mini');
  if(!targetEl) return;
  const label = opts?.label || '✦ 神器触发';
  showFloat(targetEl, label, '#f5d0fe', {
    variant:'artifact',
    scale:opts?.scale || 1.04,
    duration:opts?.duration || 760,
    important:true,
    y:opts?.target === 'hero' ? -6 : 0
  });
  if(typeof pulseCombatEl === 'function') pulseCombatEl(targetEl, 'artifact', opts?.pulseDuration || 280);
  if(frameEl && frameEl !== targetEl && typeof pulseCombatEl === 'function') pulseCombatEl(frameEl, 'artifact', Math.max(opts?.pulseDuration || 280, 340));
  if(typeof log === 'function'){
    const targetName = opts?.target === 'hero' ? '你' : (mon?.bossName || mon?.name || '敌人');
    log(`✦ 神器触发：${fx.artifactName || '未知节点'} · ${targetName}`, 'good');
  }
}
function activeArtifactDamageFx(mon, skillKey){
  const out = [];
  for(const fx of (state._artifactFx || [])){
    if(fx.type === 'vsBoss' && mon?.isBoss && fx.dmgPct) out.push(fx);
    else if(fx.type === 'executeWindow' && mon && mon.hp > 0 && mon.hp <= mon.hpMax * (fx.threshold || 0.35) && fx.dmgPct) out.push(fx);
    else if(fx.type === 'vsState' && monsterStateActive(mon, fx.state) && fx.dmgPct) out.push(fx);
    else if(fx.type === 'skillAmp' && skillMatches(fx, skillKey) && (!fx.state || monsterStateActive(mon, fx.state)) && fx.dmgPct) out.push(fx);
    else if(fx.type === 'whileAura' && hasTalentAura(fx.auraKey) && (!fx.skill || skillMatches(fx, skillKey)) && fx.dmgPct) out.push(fx);
    else if(fx.type === 'whileBuff' && buffActive(fx.buffKey) && (!fx.skill || skillMatches(fx, skillKey)) && fx.dmgPct) out.push(fx);
  }
  return out;
}
function activeArtifactTakenFx(mon){
  const out = [];
  for(const fx of (state._artifactFx || [])){
    if(fx.type === 'vsBoss' && mon?.isBoss && fx.takenPct) out.push(fx);
    else if(fx.type === 'whileAura' && hasTalentAura(fx.auraKey) && fx.takenPct) out.push(fx);
    else if(fx.type === 'whileBuff' && buffActive(fx.buffKey) && fx.takenPct) out.push(fx);
  }
  return out;
}
function consumeNextSkillCrit(sk){
  if(!sk || sk.type !== 'dmg') return false;
  const rt = ensureTalentState();
  if((rt.flags.nextSkillCrit || 0) <= 0) return false;
  rt.flags.nextSkillCrit -= 1;
  return true;
}
function resetSkillCooldown(skillKey, pct){
  if(!skillKey || !state.skillCooldowns) return;
  const now = Date.now();
  const cur = state.skillCooldowns[skillKey] || 0;
  if(cur <= now) return;
  if(!pct || pct >= 1) delete state.skillCooldowns[skillKey];
  else state.skillCooldowns[skillKey] = Math.max(now, cur - Math.floor((cur - now) * pct));
  markDirty('skills');
}
function spreadDotFromMonster(mon, ratio, dotMs){
  const dots = getMonsterDots(mon);
  if(!mon || dots.length === 0) return;
  const alive = state.currentMonsters.filter(x => x.hp > 0 && x !== mon);
  if(alive.length === 0) return;
  const target = alive[0];
  for(const dot of dots){
    const spread = Math.max(1, Math.floor((dot.dps || 0) * (ratio || 0.5)));
    applyMonsterDot(target, dot.key, spread, dotMs || Math.max(1000, (dot.expire || Date.now()) - Date.now()), { icon: dot.icon, name: dot.name, source: dot.source });
  }
  showMonsterFloat(mon, '☠️蔓延', '#c084fc');
}
function healHeroAmount(amount, icon, color, source, skillLabel){
  amount = Math.max(0, Math.floor(amount || 0));
  if(amount <= 0) return { applied:0, overheal:0 };
  amount = Math.max(0, Math.floor(amount * heroDebuffHealMult()));
  if(amount <= 0) return { applied:0, overheal:0 };
  const before = state.hp;
  state.hp = Math.min(state.hero.hpMax, state.hp + amount);
  const applied = state.hp - before;
  const overheal = Math.max(0, amount - applied);
  if(applied > 0) trackHeal(source || 'hero', applied, skillLabel);
  if(applied > 0){
    showFloat($('hero-emoji'), (icon || '') + '+' + applied, color || '#6ee7b7', { variant:'heal', scale:1.06 });
    if(typeof pulseCombatEl === 'function') pulseCombatEl($('hero-emoji'), 'heal', 240);
    const maxHp = Math.max(1, state.hero.hpMax || 1);
    showGuardianTriggerFx($('hero-emoji'), 'heal', applied, {
      target:'hero',
      max:maxHp,
      important:before / maxHp <= 0.55 || applied >= maxHp * 0.06,
      label:'治疗'
    });
    if(typeof stageEdgeFx === 'function' && (before / maxHp <= 0.55 || applied >= maxHp * 0.06)) stageEdgeFx('heal', { intensity:before / maxHp <= 0.32 ? 1 : 0.76 });
    if(before / maxHp <= 0.32 && state.hp / maxHp >= 0.42) combatCueToast('治疗救回', '+' + fmt(applied), 'heal');
  }
  return { applied, overheal };
}
function normalizeTrackedSkillLabel(skillLabel){
  if(!skillLabel) return '';
  return String(skillLabel)
    .replace(/<[^>]+>/g, '')
    .replace(/^[^A-Za-z0-9\u4e00-\u9fa5]+/u, '')
    .trim();
}
function applyHeroDamage(amount, mon, opts){
  const now = opts?.now || Date.now();
  let amountIn = Math.max(0, Math.floor(amount || 0));
  if(state.heroDebuffs && state.heroDebuffs.brittle && state.heroDebuffs.brittle.expire > now){
    amountIn *= 2;
    delete state.heroDebuffs.brittle;
  }
  const taken = absorbTalentShield(amountIn);
  if(taken <= 0) return 0;
  const defensiveArtifactFx = activeArtifactTakenFx(mon);
  if(defensiveArtifactFx.length) artifactProcVisual(defensiveArtifactFx[0], mon, { now, target:'hero', tag:'taken' });
  state.hp -= taken;
  const maxHp = Math.max(1, state.hero?.hpMax || 1);
  trackTaken(taken, {
    source: opts?.source || mon?.bossName || mon?.name || '敌人',
    skill: opts?.skillName || opts?.skill || opts?.sourceSkill || '',
    boss: !!mon?.isBoss
  });
  if(typeof stageEdgeFx === 'function' && (mon?.isBoss || taken >= maxHp * 0.08 || state.hp <= maxHp * 0.35)){
    stageEdgeFx(state.hp <= maxHp * 0.22 ? 'critical' : 'danger', { intensity:Math.min(1.25, 0.68 + taken / maxHp * 2.3) });
  }
  if(opts?.skillName || opts?.skill || opts?.sourceSkill){
    recordCombatSkillAmount(mon?.isBoss ? 'boss' : 'enemy', 'taken', opts?.skillName || opts?.skill || opts?.sourceSkill, taken, {
      target:'主角',
      force:true,
      icon:opts?.icon || '',
      school:normalizeSkillFxSchool(opts?.school) || (mon?.isBoss ? 'shadow' : 'physical'),
      threat:mon?.isBoss ? 'high' : ''
    });
  }
  if(typeof combatHeavyImpactFx === 'function' && (mon?.isBoss || taken >= maxHp * 0.14 || state.hp <= maxHp * 0.28)){
    combatHeavyImpactFx($('hero-emoji'), mon?.isBoss ? 'boss' : 'danger', {
      target:'hero',
      critical:state.hp <= maxHp * 0.22 || taken >= maxHp * 0.22,
      intensity:Math.min(1.35, 0.72 + taken / maxHp * 2.6),
      school:mon?.isBoss ? 'shadow' : 'physical',
      flash:mon?.isBoss ? 'danger' : ''
    });
  }
  applyClassMechanicOnTakeDamage(mon, taken, amountIn, now);
  if(state._soulLinkUntil > now && mon && mon.hp > 0){
    const healBack = Math.max(1, Math.floor(taken * 0.25));
    mon.hp = Math.min(mon.hpMax, mon.hp + healBack);
    showMonsterFloat(mon, '🔗+' + healBack, '#a78bfa');
  }
  if(opts?.show !== false){
    const text = typeof opts?.label === 'function' ? opts.label(taken) : (opts?.label || ('-' + taken));
    showFloat($('hero-emoji'), text, opts?.color || '#ff7a7a', {
      variant: opts?.variant || ((mon?.isBoss || taken >= state.hero.hpMax * 0.12) ? 'boss' : 'hit'),
      scale: mon?.isBoss ? 1.08 : 1
    });
  }
  if(mon?.isBoss || taken >= maxHp * 0.12 || state.hp <= maxHp * 0.24){
    showDefenseOutcomeFx($('hero-emoji'), 'danger', {
      target:'hero',
      sourceEl:mon ? monsterFloatAnchor(mon) : null,
      amount:taken,
      max:maxHp,
      important:true,
      label:mon?.isBoss ? '首领命中' : '重击'
    });
  }
  if(typeof pulseCombatEl === 'function') pulseCombatEl($('hero-emoji'), (mon?.isBoss || taken >= state.hero.hpMax * 0.12) ? 'danger' : 'hit', mon?.isBoss ? 300 : 220);
  return taken;
}
function talentProcKey(fx, suffix){
  return [fx.key || fx.talentKey || fx.name || fx.aura || fx.type, suffix || 'base'].join(':');
}
function skillAiMeta(skillKey, sk){ return (sk && sk.ai) || {}; }
function stateRequirementMet(mon, req){
  if(!req) return true;
  if(Array.isArray(req)) return req.some(x => monsterStateActive(mon, x));
  return monsterStateActive(mon, req);
}
const SPEC_AUTO_PROFILES = {
  'warrior:arms': { aura:'w_sunder', max:5, builder:/破甲|压制|碎颅|灭战者/, spender:/致死|巨人|斩杀|灭战者/, setup:/破甲|灭战者/ },
  'warrior:fury': { aura:'w_rage', max:5, builder:/怒击|嗜血|浴血|乱舞|暴怒/, spender:/怒火|奥丁|斩杀|剑刃风暴/, setup:/鲁莽|战斗怒吼/ },
  'warrior:prot': { aura:'w_block', max:5, builder:/盾|雷霆|复仇|挑战/, spender:/复仇|盾牌猛击|盾牌冲锋/, setup:/盾墙|破釜|铁壁/ },
  'mage:arcane': { aura:'arcaneCharge', max:4, builder:/奥术冲击|飞弹|奥爆|大法师/, spender:/弹幕|涌动/, setup:/大法师|奥术强化|镜像/ },
  'mage:fire': { aura:'m_heat', max:5, builder:/火球|活动炸弹|火焰冲击|灼烧|龙息/, spender:/炎爆|流星|烈焰风暴|凤凰/, setup:/燃烧|活动炸弹/ },
  'mage:frost': { aura:'m_frost', max:5, builder:/寒冰箭|冰风暴|冰冻宝珠|暴风雪/, spender:/冰枪|彗星|冰冻宝珠/, setup:/冰风暴|冰冻|寒冰屏障/ },
  'priest:discipline': { aura:'p_grace', max:5, builder:/惩击|惩罚|盾|教派/, spender:/教派|惩罚|神圣新星/, setup:/真言|灌注|障/ },
  'priest:holy': { aura:'p_grace', max:5, builder:/治疗|恢复|愈合|祷言/, spender:/圣言|赞美诗|治疗祷言/, setup:/恢复|愈合/ },
  'priest:shadow': { aura:'p_insanity', max:6, builder:/暗言|鞭笞|心灵|疫病/, spender:/虚空|疫病|冲撞|灭/, setup:/暗言|暗影形态/ },
  'rogue:assassination': { aura:'r_venom', max:5, builder:/毒|毁伤|锁喉|割裂/, spender:/奉毒|君王|死亡标记/, setup:/毒|锁喉|割裂/ },
  'rogue:combat': { aura:'r_combo', max:5, builder:/邪恶|背刺|剑刃|冲刺/, spender:/正中|杀戮|切割/, setup:/骨骰|冲动|剑刃乱舞/ },
  'rogue:subtlety': { aura:'r_combo', max:5, builder:/幽暗|背刺|暗袭|袖剑|绞喉/, spender:/袖剑|暗袭|暗影/, setup:/暗影之舞|幽暗|肾击/ },
  'hunter:bm': { aura:'h_beastBond', max:5, builder:/宠物|倒刺|野兽|杀戮|兽群/, spender:/杀戮|协同|野兽顺劈|兽群/, setup:/召唤|凶暴|狂野怒火/ },
  'hunter:marks': { aura:'h_frenzy', max:5, builder:/印记|精确|奥术射击|急速/, spender:/瞄准|杀戮|奇美拉|百发/, setup:/印记|二连|百发/ },
  'hunter:survival': { aura:'h_frenzy', max:5, builder:/钉刺|炸弹|陷阱|野火/, spender:/猫鼬|屠戮|爆炸|奇美拉/, setup:/陷阱|钉刺|野火/ },
  'shaman:element': { aura:'stormCharge', max:4, builder:/闪电|熔岩|震击|元素/, spender:/元素冲击|风暴守护|地震|熔岩爆裂/, setup:/烈焰震击|风暴守护/ },
  'shaman:enhancement': { aura:'sh_maelstrom', max:5, builder:/风怒|风暴打击|毁灭闪电|幽魂/, spender:/裂地|熔岩猛击|毁灭/, setup:/幽魂|嗜血|风怒/ },
  'shaman:restoration': { aura:'sh_totem', max:5, builder:/治疗波|激流|大地之盾|治疗链/, spender:/治疗链|暴雨|灵魂链接/, setup:/大地之盾|治疗之泉|激流/ },
  'paladin:holy': { aura:'pa_bulwark', max:5, builder:/圣光|震击|道标|祝福/, spender:/黎明|圣光道标|神圣愤怒/, setup:/道标|王者|圣洁护盾/ },
  'paladin:prot': { aura:'pa_bulwark', max:5, builder:/审判|盾击|复仇者|奉献|祝福/, spender:/复仇者|正义盾击|守护者/, setup:/圣盾|炽热|王者|圣洁/ },
  'paladin:ret': { aura:'pa_holyPower', max:5, builder:/十字军|公正|审判|灰烬/, spender:/裁决|清算|愤怒之锤|圣殿/, setup:/复仇之怒|灰烬|审判/ },
  'warlock:affliction': { aura:'wl_shard', max:5, builder:/痛楚|腐蚀|鬼影|痛苦/, spender:/狂涌|腐蚀之种|鬼影/, setup:/痛楚|腐蚀|痛苦无常/ },
  'warlock:demonology': { aura:'wl_shard', max:5, builder:/古尔丹|恐惧|召唤|恶魔/, spender:/内爆|恶魔之箭|古尔丹/, setup:/召唤|恐惧猎犬|地狱火/ },
  'warlock:destruction': { aura:'wl_ember', max:5, builder:/献祭|烧尽|燃烧|火焰之雨/, spender:/混乱|大灾变|灵魂之火/, setup:/献祭|黑暗灵魂|火焰之雨/ },
  'druid:balance': { aura:'d_astral', max:5, builder:/月火|阳炎|愤怒|星火/, spender:/星涌|星辰|新月|飓风/, setup:/月火|阳炎|根须/ },
  'druid:feral': { aura:'d_combo', max:5, builder:/斜掠|撕碎|横扫/, spender:/割裂|凶猛|野性狂怒|原始/, setup:/斜掠|狂暴/ },
  'druid:resto': { aura:'d_harmony', max:5, builder:/回春|生命绽放|迅捷|野性成长/, spender:/百花|宁静|野性成长/, setup:/回春|生命绽放|树皮/ },
};
function specIdentityAutoSkillScoreBonus(skillKey, sk, mon, ctx, dotCount){
  const profile = SPEC_AUTO_PROFILES[activeHeroClassKey() + ':' + activeHeroSpecKey()];
  if(!profile || !sk) return 0;
  const name = sk.name || '';
  const stacks = skillAuraStacks(profile.aura);
  const max = profile.max || 5;
  const high = stacks >= Math.max(3, Math.ceil(max * 0.8));
  const low = stacks <= Math.floor(max * 0.4);
  const builder = profile.builder && profile.builder.test(name);
  const spender = profile.spender && profile.spender.test(name);
  const setup = profile.setup && profile.setup.test(name);
  let bonus = 0;
  if(setup) bonus += 10;
  if(builder) bonus += low ? 26 : 8;
  if(spender) bonus += high ? 42 : -10;
  if(sk.type === 'heal' && /priest:holy|priest:discipline|shaman:restoration|paladin:holy|druid:resto/.test(activeHeroClassKey() + ':' + activeHeroSpecKey())){
    bonus += Math.round((1 - ctx.hpFrac) * 35) + stacks * 3;
  }
  if(activeHeroClassKey() === 'hunter' && activeHeroSpecKey() === 'bm'){
    if((sk.type === 'summon' || sk.summonCount) && activeAllySummonCount(ctx.now) === 0) bonus += 34;
    if(spender && activeAllySummonCount(ctx.now) > 0) bonus += 18;
  }
  if(activeHeroClassKey() === 'hunter' && activeHeroSpecKey() === 'marks'){
    if(setup && !monsterStateActive(mon, 'marked')) bonus += 24;
    if(spender && monsterStateActive(mon, 'marked')) bonus += 28;
  }
  if(activeHeroClassKey() === 'mage' && activeHeroSpecKey() === 'fire'){
    if(setup && dotCount <= 0) bonus += 18;
    if(spender && dotCount > 0) bonus += dotCount * 8;
  }
  if(activeHeroClassKey() === 'mage' && activeHeroSpecKey() === 'frost'){
    if(setup && !monsterStateActive(mon, 'frozen')) bonus += 20;
    if(spender && monsterStateActive(mon, 'frozen')) bonus += 32;
  }
  if(activeHeroClassKey() === 'warlock' && activeHeroSpecKey() === 'affliction'){
    if(setup && dotCount < 2) bonus += 20;
    if(spender && dotCount >= 2) bonus += dotCount * 10;
  }
  if(activeHeroClassKey() === 'druid' && activeHeroSpecKey() === 'feral'){
    if(spender && dotCount > 0) bonus += dotCount * 8;
  }
  if(ctx.aliveN > 1 && sk.aoe) bonus += Math.min(18, ctx.aliveN * 5);
  if(ctx.targetHpFrac < 0.25 && /斩杀|杀戮|愤怒之锤|凶猛|处决/.test(name)) bonus += 22;
  return bonus;
}
function autoSkillScore(skillKey, sk, mon, ctx){
  const ai = skillAiMeta(skillKey, sk);
  const summonSkill = sk.type === 'summon' || sk.summonCount;
  const tag = ai.priorityTag || (summonSkill ? 'summon' : 'builder');
  const base = { heal:120, defBuff:110, buff:80, summon:88, setup:78, spender:86, execute:92, aoe:74, dot:72, strike:56, builder:40 }[tag] || 40;
  const dotCount = getMonsterDotCount(mon, ctx.now);
  if(sk.type === 'buff' && sk.buff && state.buffs[sk.buff] > ctx.now) return null;
  if(summonSkill && !canSummonAllies(sk, 'hero', ctx.now)) return null;
  if(ai.useIfBuffMissing && state.buffs[ai.useIfBuffMissing] > ctx.now) return null;
  if(ai.useIfBuffActive && !buffActive(ai.useIfBuffActive, ctx.now)) return null;
  if(ai.onlyOnBoss && !mon.isBoss) return null;
  if(ai.minEnemies && ctx.aliveN < ai.minEnemies) return null;
  if(ai.useIfSelfHpBelow && ctx.hpFrac > ai.useIfSelfHpBelow) return null;
  if(sk.type === 'heal' && !ai.useIfSelfHpBelow && ctx.hpFrac > 0.75) return null;
  if(ai.useIfTargetHpBelow && ctx.targetHpFrac > ai.useIfTargetHpBelow) return null;
  if(ai.avoidIfTargetHpBelow && ctx.targetHpFrac <= ai.avoidIfTargetHpBelow) return null;
  if(ai.useIfTargetHas && !stateRequirementMet(mon, ai.useIfTargetHas)) return null;
  if(ai.useIfTargetMissing && stateRequirementMet(mon, ai.useIfTargetMissing)) return null;
  if(ai.useIfDotCountAtLeast && dotCount < ai.useIfDotCountAtLeast) return null;
  if(ai.useIfDotCountBelow !== undefined && dotCount >= ai.useIfDotCountBelow) return null;
  if(ai.useIfTargetDotKeyPresent && !monsterHasDotKey(mon, ai.useIfTargetDotKeyPresent, ctx.now)) return null;
  if(ai.useIfTargetDotKeyMissing && monsterHasDotKey(mon, ai.useIfTargetDotKeyMissing, ctx.now)) return null;
  if(ai.useIfChargeAtLeast && skillAuraStacks(ai.useIfChargeKey) < ai.useIfChargeAtLeast) return null;

  let score = base;
  if(mon.isBoss && ai.preferOnBoss) score += 18;
  if(tag === 'heal') score += Math.round((1 - ctx.hpFrac) * 120);
  if(tag === 'defBuff') score += Math.round((1 - ctx.hpFrac) * 105);
  if(tag === 'execute') score += Math.round((1 - ctx.targetHpFrac) * 70);
  if(tag === 'summon'){
    score += (2 - Math.min(2, allySummonOwnerCount('hero', ctx.now))) * 18;
    if(mon.isBoss) score += 16;
    if(ctx.targetHpFrac < 0.2 && !mon.isBoss) score -= 14;
  }
  if(tag === 'setup' && ai.useIfTargetMissing) score += 16;
  if(tag === 'dot' && ai.useIfTargetMissing) score += 12;
  if(tag === 'dot' && ai.useIfTargetDotKeyMissing) score += 12;
  if(tag === 'spender' && ai.useIfTargetHas) score += 16;
  if(tag === 'spender' && ai.useIfTargetDotKeyPresent) score += 16;
  if(tag === 'spender' && ai.useIfDotCountAtLeast) score += dotCount * 8;
  if(tag === 'spender' && ai.useIfChargeKey) score += skillAuraStacks(ai.useIfChargeKey) * 6;
  if(tag === 'aoe') score += Math.min(18, ctx.aliveN * 6);
  score += specIdentityAutoSkillScoreBonus(skillKey, sk, mon, ctx, dotCount);
  if((sk.mul || 0) >= 6 && mon.isBoss) score += 8;
  if(sk.castTime >= 2 && !mon.isBoss && ctx.targetHpFrac < 0.2) score -= 12;
  if((skillAiMeta(skillKey, sk).priorityTag === 'buff') && ctx.targetHpFrac < 0.35 && !mon.isBoss) score -= 8;
  return score;
}
function autoCastSkillEntries(cls){
  if(!cls || !cls.skills) return [];
  return Object.entries(cls.skills)
    .filter(([skillKey, sk]) => !!state.unlockedSkills[skillKey] && sk && sk.type !== 'passive' && (typeof isSkillAllowedForCurrentSpec !== 'function' || isSkillAllowedForCurrentSpec(skillKey)))
    .sort((a, b) => {
      const la = Number.isFinite(a[1]?.unlockLvl) ? a[1].unlockLvl : 9999;
      const lb = Number.isFinite(b[1]?.unlockLvl) ? b[1].unlockLvl : 9999;
      if (la !== lb) return la - lb;
      return 0;
    });
}
function autoSkillConfig(){
  if(!state.autoSkillConfig) state.autoSkillConfig = { damage:true, burst:true, buff:true, interrupt:false };
  return state.autoSkillConfig;
}
function autoSkillKindEnabled(kind){
  const cfg = autoSkillConfig();
  return cfg[kind] !== false;
}
function autoSkillKind(skillKey, sk){
  if(!sk) return 'damage';
  if(sk.type === 'interrupt') return 'interrupt';
  const ai = skillAiMeta(skillKey, sk);
  const tag = ai.priorityTag || '';
  if(sk.type === 'heal' || isDefensiveSkill(skillKey, sk)) return 'buff';
  if(sk.type === 'buff'){
    const text = `${sk.name || ''} ${sk.desc || ''}`;
    if(tag === 'buff' && /爆发|鲁莽|燃烧|嗜血|狂暴|复仇|黑暗灵魂|杀戮命令|天神下凡|暗影形态/.test(text)) return 'burst';
    return 'buff';
  }
  if(sk.type === 'summon' || sk.summonCount) return 'burst';
  if(sk.type === 'dmg'){
    if(tag === 'execute' || tag === 'spender' || tag === 'aoe') return 'burst';
    if((sk.mul || 0) >= 5 || sk.alwaysCrit || (sk.cd || 0) >= 12) return 'burst';
    return 'damage';
  }
  return 'damage';
}
function autoSkillAllowed(skillKey, sk){
  return autoSkillKindEnabled(autoSkillKind(skillKey, sk));
}
function autoInterruptCandidateRank(skillKey, sk, order){
  if(!sk) return null;
  if(sk.type === 'interrupt') return { skillKey, sk, order, priority:0 };
  if(sk.interruptCast && getCastTime(sk) <= 0) return { skillKey, sk, order, priority:1 };
  return null;
}
function tryAutoInterrupt(autoSkills, now){
  if(!bossCasting || !autoSkillKindEnabled('interrupt')) return false;
  if(bossCasting.interruptPolicy === 'none') return false;
  const ready = [];
  for(let order = 0; order < autoSkills.length; order++){
    const [skKey, sk] = autoSkills[order];
    const candidate = autoInterruptCandidateRank(skKey, sk, order);
    if(!candidate) continue;
    if(state.skillCooldowns[skKey] && state.skillCooldowns[skKey] > now) continue;
    let cost = sk.mp || 0;
    if(state.hero.costReduction > 0) cost = Math.max(1, Math.floor(cost * (1 - state.hero.costReduction / 100)));
    if(state.resource < cost) continue;
    ready.push({ ...candidate, cost, cd:sk.cd || 0 });
  }
  if(!ready.length) return false;
  ready.sort((a, b) => a.priority - b.priority || a.cd - b.cd || a.cost - b.cost || a.order - b.order);
  castSkill(ready[0].skillKey, false);
  return true;
}
function shouldSkipAutoDamageForInterruptReserve(skillKey, sk){
  if(!sk?.interruptCast || !autoSkillKindEnabled('interrupt')) return false;
  if(getCastTime(sk) > 0) return false;
  const now = Date.now();
  if(!bossCasting || bossCasting.interruptPolicy === 'none') return false;
  if(state.skillCooldowns[skillKey] && state.skillCooldowns[skillKey] > now) return false;
  const duration = Math.max(1, bossCasting.duration || 1);
  const elapsed = Math.max(0, now - (bossCasting.startTime || now));
  const remainFrac = Math.max(0, (duration - elapsed) / duration);
  const highValue = bossCasting.interruptPolicy === 'hard' || bossCasting._empowered || bossCasting.threat === 'high' || bossCasting.threat === 'extreme';
  return highValue && remainFrac > 0.28;
}
function runTalentAction(fx, mon, value, ctx, now){
  const artifactTarget = (fx.healPct || fx.shieldPct || fx.type === 'afterHeal' || fx.type === 'lowHp') ? 'hero' : 'monster';
  artifactProcVisual(fx, mon, { now, target:artifactTarget, tag:'trigger' });
  if(fx.aura) addTalentAura(fx.aura, true);
  if(fx.grantCharge && fx.grantCharge.key){
    const gc = fx.grantCharge;
    addSkillAura(gc.key, { add: gc.add || 1, max: gc.max || (SKILL_AURA_LIBRARY[gc.key]?.maxStacks) || 1, duration: gc.duration || 12000 });
  }
  if(fx.resource) grantTalentResource(fx.resource);
  if(fx.healPct) healHeroAmount(Math.floor(state.hero.hpMax * fx.healPct), fx.healIcon || '💚', '#6ee7b7');
  if(fx.shieldPct) addTalentShield(Math.floor(state.hero.hpMax * fx.shieldPct), true);
  if(fx.nextSkillCrit) grantNextSkillCrit(fx.nextSkillCrit);
  if(fx.extraHitMul && mon && mon.hp > 0){
    let extra = Math.max(1, Math.floor((value || state.hero.atk) * fx.extraHitMul));
    extra = absorbMonsterBarrier(mon, extra, fx.icon || '🛡️').remaining;
    const dr = monsterDamageReduction(mon, now);
    if(dr && extra > 0) extra = Math.max(1, Math.floor(extra * (1 - dr)));
    if(extra > 0){
      mon.hp -= extra;
      trackDmg('hero', extra);
      showMonsterFloat(mon, (fx.extraHitIcon || '⚔️') + '-' + extra, '#fbbf24');
    }
  }
  if(fx.applyDotPct && mon && mon.hp > 0){
    const dot = Math.max(1, Math.floor((value || state.hero.atk) * fx.applyDotPct * (1 + (state.hero.dotBonus || 0)/100)));
    applyMonsterDot(mon, 'talent:' + talentProcKey(fx, 'dot'), dot, fx.dotMs || 5000, { icon: fx.dotIcon || '☠️', name: fx.dotName || '天赋持续伤害', source: fx.name || fx.key || 'talent' });
    showMonsterFloat(mon, fx.dotIcon || '☠️', '#c084fc');
  }
  if(fx.spreadDotPct) spreadDotFromMonster(mon, fx.spreadDotPct, fx.dotMs || 5000);
  if(fx.resetSkill) resetSkillCooldown(fx.resetSkill, fx.resetPct || 1);
  // 套装触发效果
  if(fx.auraKey && typeof applySetAura === 'function') applySetAura(fx.auraKey);
  if(fx.extraDmgPct && mon && mon.hp > 0){
    let extra = Math.max(1, Math.floor((value || state.hero.atk) * fx.extraDmgPct));
    const dr = monsterDamageReduction(mon, now);
    if(dr && extra > 0) extra = Math.max(1, Math.floor(extra * (1 - dr)));
    if(extra > 0){ mon.hp -= extra; trackDmg('hero', extra); showMonsterFloat(mon, '🛡️⚔️-' + extra, '#fbbf24'); }
  }
  if(fx.holyDmgPct && mon && mon.hp > 0){
    let extra = Math.max(1, Math.floor((value || state.hero.atk) * fx.holyDmgPct));
    const dr = monsterDamageReduction(mon, now);
    if(dr && extra > 0) extra = Math.max(1, Math.floor(extra * (1 - dr)));
    if(extra > 0){ mon.hp -= extra; trackDmg('hero', extra); showMonsterFloat(mon, '✨-' + extra, '#fbbf24'); }
  }
  if(fx.extraHitPct && mon && mon.hp > 0){
    let extra = Math.max(1, Math.floor((value || state.hero.atk) * fx.extraHitPct));
    const dr = monsterDamageReduction(mon, now);
    if(dr && extra > 0) extra = Math.max(1, Math.floor(extra * (1 - dr)));
    if(extra > 0){ mon.hp -= extra; trackDmg('hero', extra); showMonsterFloat(mon, '👊-' + extra, '#fbbf24'); }
  }
  if(fx.chainDmgPct && mon && mon.hp > 0){
    let extra = Math.max(1, Math.floor((value || state.hero.atk) * fx.chainDmgPct));
    const dr = monsterDamageReduction(mon, now);
    if(dr && extra > 0) extra = Math.max(1, Math.floor(extra * (1 - dr)));
    if(extra > 0){ mon.hp -= extra; trackDmg('hero', extra); showMonsterFloat(mon, '⚡-' + extra, '#fbbf24'); }
  }
  if(fx.nextCrit && typeof grantNextSkillCrit === 'function') grantNextSkillCrit(fx.nextCrit);
  if(fx.dotPct && mon && mon.hp > 0 && typeof applyMonsterDot === 'function'){
    const dot = Math.max(1, Math.floor((value || state.hero.atk) * fx.dotPct * (1 + (state.hero.dotBonus || 0)/100)));
    applyMonsterDot(mon, 'set:' + (fx._setKey || 'dot'), dot, fx.dotMs || 5000, { icon:'☠️', name:'套装毒伤', source:'set' });
  }
}
function processTalentOnCrit(mon, value, ctx){
  const now = Date.now();
  for(const fx of talentFxList()){
    if(fx.type !== 'onCrit') continue;
    if(!skillMatches(fx, ctx?.skillKey)) continue;
    if(fx.state && !monsterStateActive(mon, fx.state)) continue;
    if(fx.chance && Math.random() * 100 > fx.chance) continue;
    if(!talentCooldownReady(talentProcKey(fx, 'crit'), fx.cooldown || 0, now)) continue;
    runTalentAction(fx, mon, value, ctx, now);
  }
}
function processTalentOnKill(mon){
  const now = Date.now();
  for(const fx of talentFxList()){
    if(fx.type !== 'onKill') continue;
    if(fx.requireDot && !monsterStateActive(mon, 'dot')) continue;
    if(!talentCooldownReady(talentProcKey(fx, 'kill'), fx.cooldown || 0, now)) continue;
    runTalentAction(fx, mon, getMonsterDotDps(mon, now) || state.hero.atk, { mon }, now);
  }
}
function processTalentLowHp(mon, now){
  const hpPct = state.hp / Math.max(1, state.hero.hpMax);
  for(const fx of talentFxList()){
    if(fx.type !== 'lowHp') continue;
    if(hpPct > (fx.threshold || 0.35)) continue;
    if(!talentCooldownReady(talentProcKey(fx, 'lowhp'), fx.cooldown || 30000, now)) continue;
    runTalentAction(fx, mon, state.hero.hpMax, { mon }, now);
  }
}
function processTalentAfterSkill(skillKey, sk, mon, value, ctx){
  const now = Date.now();
  processSkillResourceLoop(skillKey, sk, mon, value, Object.assign({ now }, ctx || {}));
  processSkillPact(skillKey, sk, mon, value, Object.assign({ now }, ctx || {}));
  processSkillField(skillKey, sk, mon, value, Object.assign({ now }, ctx || {}));
  processSkillCharge(skillKey, sk, mon, value, Object.assign({ now }, ctx || {}));
  processSkillRune(skillKey, sk, mon, value, Object.assign({ now }, ctx || {}));
  for(const fx of talentFxList()){
    if(fx.type !== 'afterSkill') continue;
    if(!skillMatches(fx, skillKey)) continue;
    if(fx.state && !monsterStateActive(mon, fx.state)) continue;
    if(fx.chance && Math.random() * 100 > fx.chance) continue;
    if(!talentCooldownReady(talentProcKey(fx, 'skill:' + skillKey), fx.cooldown || 0, now)) continue;
    runTalentAction(fx, mon, value, Object.assign({ skillKey, sk }, ctx || {}), now);
  }
}
function processTalentAfterHeal(skillKey, amount, overheal){
  const now = Date.now();
  for(const fx of talentFxList()){
    if(fx.type !== 'afterHeal') continue;
    if(!skillMatches(fx, skillKey)) continue;
    if(!talentCooldownReady(talentProcKey(fx, 'heal:' + skillKey), fx.cooldown || 0, now)) continue;
    if(fx.overhealShieldPct && overheal > 0) addTalentShield(Math.floor(overheal * fx.overhealShieldPct), true);
    runTalentAction(fx, null, amount, { skillKey, overheal }, now);
  }
}
