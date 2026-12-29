/* combat/spawning.js — 首领支援技能、野外/首领/副本刷怪 */
const BOSS_SUPPORT_PACKAGES = {
  beast_alpha: ['低吼','硬皮','嗜血','狂暴','呼唤同伴'],
  warlord_command: ['战吼','铁壁','召集守卫','狂暴','弱点洞察'],
  undead_lord: ['亡者护佑','邪咒回涌','亡灵再起','暗影修补','灵魂虹吸'],
  dragon_tyrant: ['弱点洞察','铁壁','嗜血','狂暴','呼唤同伴'],
  arcane_master: ['护体屏障','奥术护壁','复苏结界','虚空裂隙','弱点洞察'],
  elemental_core: ['石肤','元素涌现','护体屏障','奥术护壁','生命绽放'],
  wild_ritual: ['自愈','生命绽放','疾风','呼唤同伴','复苏结界'],
  void_prophet: ['护体屏障','虚空裂隙','奥术护壁','弱点洞察','邪咒回涌']
};
const BOSS_SUPPORT_OVERRIDES = {
  '霍格':'beast_alpha',
  '纳尔图':'undead_lord',
  '莫斯虎尔的复仇之灵':'void_prophet',
  '阿鲁高的侍从':'arcane_master',
  '山口烈焰':'dragon_tyrant',
  '沙鳞之翼':'beast_alpha',
  '萨格雷·烈焰之心':'elemental_core',
  '斯特拉霍尔姆勋爵':'warlord_command',
  '加兹瑞拉':'wild_ritual',
  '拉格纳罗斯的仆从':'elemental_core',
  '瓦斯琪':'wild_ritual',
  '伊利丹·怒风':'void_prophet',
  '辛达苟萨':'dragon_tyrant',
  '奥妮克希亚':'dragon_tyrant',
  '卡扎克':'void_prophet',
  '摩摩尔':'arcane_master',
  '格鲁尔':'warlord_command',
  '凯尔萨斯·逐日者':'arcane_master',
  '阿尔萨斯·巫妖王':'undead_lord',
  '鲁西弗隆':'elemental_core',
  '奈法利安':'dragon_tyrant',
  '克尔苏加德':'undead_lord'
};
function supportSkillByName(name){
  return MON_SUPPORT_SKILLS.find(sk => sk.name === name) || null;
}
function supportSkillsByNames(names, lvl){
  const level = Math.max(1, lvl || 1);
  return (names || []).map(supportSkillByName).filter(sk => sk && level >= (sk.minLvl || 1));
}
function supportSkillIsHealing(sk){
  return !!sk && (sk.healPct || 0) > 0;
}
function clampBossSupportSkills(skills, maxHealing){
  const out = [];
  let healingCount = 0;
  for(const sk of (skills || [])){
    if(!sk) continue;
    if(supportSkillIsHealing(sk)){
      if(healingCount >= Math.max(0, maxHealing || 0)) continue;
      healingCount++;
    }
    if(out.some(x => x.name === sk.name)) continue;
    out.push(sk);
  }
  return out;
}
function buildSupportSkillCandidatePool(name, kind, lvl, isBoss){
  const tags = mobSkillTags(name, kind, !!isBoss);
  const level = Math.max(1, lvl || 1);
  let pool = MON_SUPPORT_SKILLS
    .filter(sk => level >= (sk.minLvl || 1))
    .map(sk => {
      const matches = (sk.tags || []).reduce((sum, tag) => {
        const idx = tags.indexOf(tag);
        return idx >= 0 ? sum + Math.max(1, tags.length - idx) : sum;
      }, 0);
      return matches > 0 ? { skill: sk, score: matches } : null;
    })
    .filter(Boolean);
  if(pool.length){
    const bestScore = pool.reduce((best, entry) => Math.max(best, entry.score), 0);
    const minScore = bestScore >= 5 ? bestScore - 2 : (bestScore >= 3 ? 2 : 1);
    pool = pool.filter(entry => entry.score >= minScore);
  }
  if(!pool.length){
    pool = MON_SUPPORT_SKILLS
      .filter(sk => level >= (sk.minLvl || 1) && (sk.tags || []).includes(isBoss ? 'boss' : 'generic'))
      .map(sk => ({ skill: sk, score: 1 }));
  }
  return pool;
}
function pickMonSupportSkills(name, kind, lvl, count, isBoss){
  const pool = buildSupportSkillCandidatePool(name, kind, lvl, isBoss);
  if(!pool.length) return [];
  const picks = [];
  const used = new Set();
  const total = Math.max(1, count || 1);
  while(picks.length < total){
    const candidates = pool.filter(entry => !used.has(entry.skill.name));
    if(!candidates.length) break;
    const skill = pickWeightedSkill(candidates);
    if(!skill) break;
    picks.push(skill);
    used.add(skill.name);
  }
  return picks;
}
function inferBossSupportPackage(name){
  if(!name) return 'warlord_command';
  const clean = String(name).replace(/^[^\u4e00-\u9fa5A-Za-z]+/, '');
  if(BOSS_SUPPORT_OVERRIDES[clean]) return BOSS_SUPPORT_OVERRIDES[clean];
  if(/龙|奈法利安|奥妮克希亚|辛达苟萨|雏龙/.test(clean)) return 'dragon_tyrant';
  if(/亡灵|巫妖|克尔苏加德|阿尔萨斯|骷髅|幽魂|怨灵|纳克萨玛斯/.test(clean)) return 'undead_lord';
  if(/炎|焰|火|熔岩|拉格纳罗斯|元素/.test(clean)) return 'elemental_core';
  if(/术士|法师|虚空|奥术|先知|摩摩尔|凯尔萨斯|阿鲁高|暗影/.test(clean)) return 'arcane_master';
  if(/戈隆|督军|将军|领主|可汗|兽人|格鲁尔|赫洛德/.test(clean)) return 'warlord_command';
  if(/野兽|狼|熊|虎|豹|猎犬|猛犸|霍格|沙鳞|加兹瑞拉/.test(clean)) return 'beast_alpha';
  if(/德鲁伊|植物|孢子|沼泽|瓦斯琪|自然/.test(clean)) return 'wild_ritual';
  if(/伊利丹|卡扎克|虚空|恶魔|深渊/.test(clean)) return 'void_prophet';
  return 'warlord_command';
}
function buildMonsterSupportPool(name, kind, lvl, isBoss, desiredCount){
  const count = Math.max(0, desiredCount == null ? 1 : desiredCount);
  if(count === 0) return [];
  if(!isBoss){
    return pickMonSupportSkills(name, kind, lvl, count, false);
  }
  const pkg = inferBossSupportPackage(name);
  let pool = clampBossSupportSkills(supportSkillsByNames(BOSS_SUPPORT_PACKAGES[pkg], lvl), 1).slice(0, count);
  if(pool.length < count){
    const bonus = pickMonSupportSkills(name, kind, lvl, count, true);
    for(const sk of bonus){
      if(pool.length >= count) break;
      if(supportSkillIsHealing(sk) && pool.some(supportSkillIsHealing)) continue;
      if(!pool.some(x => x.name === sk.name)) pool.push(sk);
    }
  }
  return clampBossSupportSkills(pool, 1);
}
function pickMonSupportSkill(name, kind, lvl, isBoss){
  return pickMonSupportSkills(name, kind, lvl, 1, isBoss)[0] || null;
}

function wildMonsterHpMultiplier(lvl){
  if(typeof GameBalanceRules !== 'undefined' && GameBalanceRules.wildMonsterHpMultiplier){
    return GameBalanceRules.wildMonsterHpMultiplier(lvl);
  }
  const level = Math.max(1, Math.floor(lvl || 1));
  const curveLow = Math.max(0, Math.min(1, (level - 10) / 25));
  const curveMid = Math.max(0, Math.min(1, (level - 40) / 30));
  const curveHigh = Math.max(0, Math.min(1, (level - 70) / 20));
  const curveEnd = Math.max(0, Math.min(1, (level - 95) / 15));
  return +(5.2 + curveLow * 0.85 + curveMid * 1.05 + curveHigh * 1.25 + curveEnd * 0.95).toFixed(2);
}
function applyWildMonsterHpScaling(mon, lvl){
  if(!mon || mon.isBoss) return mon;
  const mult = wildMonsterHpMultiplier(lvl || mon.lvl);
  mon.hpMax = Math.max(1, Math.floor(mon.hpMax * mult));
  mon.hp = mon.hpMax;
  mon._wildMonster = true;
  mon._wildHpMult = mult;
  return mon;
}
const SPEC_ADAPTATION_NAMES = {
  warrior:'破甲与怒气适应', mage:'法术循环适应', priest:'圣光暗影适应', rogue:'终结技适应',
  hunter:'猎手节奏适应', shaman:'元素图腾适应', paladin:'圣能祝福适应', warlock:'灵魂契约适应', druid:'自然形态适应'
};
function specAdaptationTier(mon, opts){
  if(!state?.specialization || !mon) return 0;
  const lvl = Math.max(state.hero?.lvl || 1, mon.lvl || 1);
  const base = lvl >= 70 ? 3 : lvl >= 50 ? 2 : lvl >= 30 ? 1 : 0;
  const boss = mon.isBoss ? 1 : 0;
  const dungeon = (state.mode === 'dungeon' || state.mode === 'mythic') ? 1 : 0;
  const raid = mon._isRaid || mon._isEpicRaid ? 1 : 0;
  const mythic = state.mode === 'mythic' ? 1 : 0;
  const worldBoss = mon.isWorldBoss ? 2 : 0;
  const extra = opts?.extra || 0;
  return Math.max(0, Math.min(7, base + boss + dungeon + raid + mythic + worldBoss + extra));
}
function applySpecAdaptationToMonster(mon, opts){
  const tier = specAdaptationTier(mon, opts);
  if(!mon || tier <= 0 || mon._specAdaptTier) return mon;
  const bossMul = mon.isBoss ? 1.45 : 1;
  const hpPct = (0.055 + tier * 0.025) * bossMul;
  const atkPct = (0.025 + tier * 0.014) * (mon.isBoss ? 1.25 : 1);
  const defPct = 0.018 + tier * 0.010;
  mon.hpMax = Math.max(1, Math.floor(mon.hpMax * (1 + hpPct)));
  mon.hp = mon.hpMax;
  mon.atk = Math.max(1, Math.floor(mon.atk * (1 + atkPct)));
  mon.def = Math.max(0, Math.floor(mon.def * (1 + defPct)));
  mon._specAdaptTier = tier;
  mon._specAdaptName = SPEC_ADAPTATION_NAMES[state.cls] || '专精适应';
  mon._specAdaptDesc = `敌人正在适应你的专精循环: 生命+${Math.round(hpPct*100)}%, 攻击+${Math.round(atkPct*100)}%, 防御+${Math.round(defPct*100)}%`;
  if(mon.isBoss || state.mode === 'dungeon' || state.mode === 'mythic'){
    mon.dmgReduction = Math.max(mon.dmgReduction || 0, Math.min(0.26, 0.04 + tier * 0.018));
  }
  setMonsterTrickAura(mon, 'specAdapt', { name:mon._specAdaptName, icon:'🧬', desc:mon._specAdaptDesc }, 0, { stacks:tier });
  return mon;
}
function currentSpecMeterForCombat(){
  if(typeof currentSpecCombatMeter === 'function') return currentSpecCombatMeter();
  if(typeof globalThis?.currentSpecCombatMeter === 'function') return globalThis.currentSpecCombatMeter();
  return null;
}
function triggerMonsterSpecAdaptationPressure(mon, now){
  if(!mon || mon.hp <= 0 || !mon._specAdaptTier) return;
  const meter = currentSpecMeterForCombat();
  if(!meter || !(meter.max > 0)) return;
  const hot = (meter.stacks || 0) >= Math.max(3, Math.ceil(meter.max * 0.8));
  if(!hot) return;
  const cd = mon.isBoss ? 6000 : 9000;
  if(!classRuntimeReady('monster-spec-adapt:' + (mon._uid || mon.name), cd, now)) return;
  const tier = mon._specAdaptTier || 1;
  const shield = Math.max(1, Math.floor(mon.hpMax * (mon.isBoss ? 0.018 : 0.012) * Math.min(5, tier)));
  mon._arcaneShield = (mon._arcaneShield || 0) + shield;
  syncMonsterShieldAura(mon);
  mon._trickSpdBuff = Math.max(mon._trickSpdBuff || 0, now + (mon.isBoss ? 4200 : 2800));
  mon._trickSpdPct = Math.max(mon._trickSpdPct || 0, 10 + tier * 5);
  setMonsterTrickAura(mon, 'specPressure', { name:'专精反制', icon:'🧬', desc:`你即将完成${meter.name || '专精'}循环,敌人获得护盾与急速` }, mon._trickSpdBuff);
  showMonsterFloat(mon, '🧬反制', '#f9a8d4', { variant:'boss', scale:1.05 });
  if(mon.isBoss) log(`🧬 ${mon.bossName || mon.name} 适应了你的${meter.name || '专精节奏'}, 获得护盾与急速`, 'bad');
}

function applyThreatStatMods(mon, source, pressure, roleMult){
  if(!mon || !source) return { hp:0, atk:0, def:0 };
  const mod = source.mod || {};
  const p = Math.max(0.75, pressure || source.pressure || 1);
  const role = Math.max(0.5, roleMult || 1);
  const hpPct = Math.max(0, mod.hp || 0) * p * role;
  const atkPct = Math.max(0, mod.atk || 0) * p * role;
  const defPct = Math.max(0, mod.def || 0) * p * role;
  if(hpPct){ mon.hpMax = Math.max(1, Math.floor(mon.hpMax * (1 + hpPct))); mon.hp = mon.hpMax; }
  if(atkPct) mon.atk = Math.max(1, Math.floor(mon.atk * (1 + atkPct)));
  if(defPct) mon.def = Math.max(0, Math.floor(mon.def * (1 + defPct)));
  if(mod.dr) mon.dmgReduction = Math.max(mon.dmgReduction || 0, Math.min(mon.isBoss ? 0.48 : 0.30, (mon.dmgReduction || 0) + mod.dr * p * role));
  if(mod.crit) mon.critChance = Math.max(mon.critChance || 0, Math.min(0.65, (mon.critChance || 0) + mod.crit * p * role));
  if(mod.dodge) mon.dodgeChance = Math.max(mon.dodgeChance || 0, Math.min(0.42, (mon.dodgeChance || 0) + mod.dodge * p * role));
  if(mod.leech) mon.lifeSteal = Math.max(mon.lifeSteal || 0, Math.min(0.36, (mon.lifeSteal || 0) + mod.leech * p * role));
  if(mod.spd) mon.atkInterval = Math.max(mon.isBoss ? 760 : 980, Math.floor((mon.atkInterval || 1600) / (1 + mod.spd * p * role)));
  return { hp:hpPct, atk:atkPct, def:defPct };
}

function applyRareEliteMutationScaling(mon, rare, map){
  if(!mon || !rare || typeof getRareEliteMutations !== 'function') return mon;
  const mutations = getRareEliteMutations(rare, map);
  if(!mutations.length) return mon;
  let hp = 0, atk = 0, def = 0;
  for(const mut of mutations){
    const delta = applyThreatStatMods(mon, mut, 1.18, 1.22);
    hp += delta.hp; atk += delta.atk; def += delta.def;
  }
  mon._rareMutations = mutations;
  mon._rareMutationDesc = `稀有异变: 生命+${Math.round(hp*100)}%, 攻击+${Math.round(atk*100)}%, 防御+${Math.round(def*100)}%`;
  setMonsterTrickAura(mon, 'rareMutation', { name:'稀有异变', icon:mutations[0].icon || '⭐', desc:mon._rareMutationDesc }, 0, { stacks:mutations.length, desc:mon._rareMutationDesc });
  return mon;
}

function applyWorldRenownAlertScalingToMonster(mon, map, opts){
  if(!mon || typeof worldRenownBonuses !== 'function') return mon;
  map = map || (typeof getMap === 'function' ? getMap() : null);
  if(!map) return mon;
  const bonus = worldRenownBonuses(map.key);
  const alert = Math.max(0, bonus.alert || 0);
  if(alert <= 0) return mon;
  const role = mon.isRareElite ? 1.18 : (mon.isBoss ? 1.05 : 0.72);
  const hpPct = Math.min(0.42, alert * 0.026 * role);
  const atkPct = Math.min(0.30, alert * 0.018 * role);
  const defPct = Math.min(0.28, alert * 0.015 * role);
  mon.hpMax = Math.max(1, Math.floor(mon.hpMax * (1 + hpPct)));
  mon.hp = mon.hpMax;
  mon.atk = Math.max(1, Math.floor(mon.atk * (1 + atkPct)));
  mon.def = Math.max(0, Math.floor(mon.def * (1 + defPct)));
  if(alert >= 4) mon.dmgReduction = Math.max(mon.dmgReduction || 0, Math.min(mon.isBoss ? 0.50 : 0.28, (mon.dmgReduction || 0) + alert * 0.004 * role));
  if(alert >= 6) mon.critChance = Math.max(mon.critChance || 0, Math.min(0.58, (mon.critChance || 0) + alert * 0.004 * role));
  mon._worldRenownAlert = {
    mapKey:map.key,
    alert,
    rank:bonus.rank || 0,
    desc:`区域警戒 ${alert}: 声望补给提高你的收益,敌人同步强化生命+${Math.round(hpPct*100)}%,攻击+${Math.round(atkPct*100)}%,防御+${Math.round(defPct*100)}%`
  };
  setMonsterTrickAura(mon, 'worldRenownAlert', { name:'区域警戒', icon:'🏕️', desc:mon._worldRenownAlert.desc }, 0, { stacks:alert, desc:mon._worldRenownAlert.desc });
  return mon;
}

/* 野外机制触发器: 稀有异变的周期效果(区域威胁与据点系统已删除) */
function applyWorldZoneThreatEffects(mon, now){
  if(!(state.mode === 'world' || state.mode === 'boss') || !mon || mon.hp <= 0) return;
  const mutations = Array.isArray(mon._rareMutations) ? mon._rareMutations : [];
  if(!mutations.length) return;
  const sources = mutations
    .map(m => ({ ...m, rareMutation:true, pressure:1.15 }));
  for(const src of sources){
    const mod = src.mod || {};
    const cd = Math.max(8500, Math.floor((mod.tickMs || 17000) / Math.max(0.8, src.pressure || 1)));
    const key = `zone:${src.key}`;
    if(now - (mon[key] || 0) < cd) continue;
    mon[key] = now;
    const p = Math.max(0.9, src.pressure || 1);
    const live = (state.currentMonsters || []).filter(x => x && x.hp > 0);
    if(mod.dmgPct){
      const dmg = Math.max(1, Math.floor((state.hero.hpMax || 1) * mod.dmgPct * p + (mon.lvl || 1) * 1.2));
      applyHeroDamage(dmg, mon, { label:t=>(src.icon || '🧭') + '-' + t, color:'#fbbf24', now, variant:'boss' });
    }
    if(mod.burnDpsPct){
      applyHeroDebuff('burn', mod.burnMs || 4200, { dps:Math.max(1, Math.floor((state.hero.hpMax || 1) * mod.burnDpsPct * p)) });
    }
    const debuff = mod.debuff || (mod.altDebuff && Math.random() < 0.45 ? mod.altDebuff : '');
    if(debuff) applyHeroDebuff(debuff, mod.debuffMs || mod.altDebuffMs || 3600);
    if(mod.drainPct){
      const drain = Math.min(state.resource || 0, Math.floor((state.resourceMax || 0) * mod.drainPct * Math.min(1.6, p)));
      if(drain > 0){
        state.resource = Math.max(0, state.resource - drain);
        showFloat($('hero-emoji'), `${src.icon || '🧭'}-${drain}`, '#93c5fd', { variant:'status', scale:1.04 });
      }
    }
    if(mod.shieldPct){
      for(const target of live){
        const shield = Math.max(1, Math.floor(target.hpMax * mod.shieldPct * p));
        target._arcaneShield = (target._arcaneShield || 0) + shield;
        syncMonsterShieldAura(target);
        showMonsterFloat(target, `${src.icon || '🛡️'}盾`, '#93c5fd');
      }
    }
    if(mod.healPct){
      for(const target of live){
        const heal = Math.max(1, Math.floor(target.hpMax * mod.healPct * p));
        target.hp = Math.min(target.hpMax, target.hp + heal);
        showMonsterFloat(target, `${src.icon || '🌿'}+${heal}`, '#86efac', { variant:'heal' });
      }
    }
    if(mod.hastePct){
      for(const target of live){
        target._trickSpdBuff = Math.max(target._trickSpdBuff || 0, now + 5200);
        target._trickSpdPct = Math.max(target._trickSpdPct || 0, Math.round(mod.hastePct * 100 * p));
        setMonsterTrickAura(target, 'zoneThreatHaste', { name:src.name, icon:src.icon || '🧭', desc:'攻击速度提高' }, target._trickSpdBuff);
      }
    }
    if(mod.summonTheme && (!mod.summonBossOnly || mon.isBoss) && live.length < 5){
      summonMonsterAlly(mon, { summonCount:1, summonTheme:mod.summonTheme, summonHpPct:0.13, summonAtkPct:0.28, summonDefPct:0.32 }, now);
    }
    setMonsterTrickAura(mon, 'zoneThreatActive:' + src.key, { name:src.name, icon:src.icon || '🧭', desc:src.desc || '野外机制正在影响战斗' }, now + 6500, { desc:src.desc || '野外机制正在影响战斗' });
    showMonsterFloat(mon, `${src.icon || '🧭'}威胁`, '#fbbf24', { variant:'boss', scale:1.05 });
    const sourceName = '稀有异变';
    log(`${src.icon || '🧭'} ${sourceName}「${src.name}」触发: ${src.desc || '野外环境正在施压'}`, 'epic');
    if(typeof markDirty === 'function') markDirty('hero', 'stage');
    break;
  }
}

function applyWorldRenownAlertEffects(mon, now){
  if(!(state.mode === 'world' || state.mode === 'boss') || !mon || mon.hp <= 0 || !mon._worldRenownAlert) return;
  const alert = Math.max(0, mon._worldRenownAlert.alert || 0);
  if(alert < 3) return;
  const cd = Math.max(9500, 23000 - alert * 900);
  if(now - (mon._lastWorldRenownAlertPulse || 0) < cd) return;
  mon._lastWorldRenownAlertPulse = now;
  const dmg = Math.max(1, Math.floor((state.hero.hpMax || 1) * (0.010 + alert * 0.0025) + (mon.lvl || 1) * 0.8));
  applyHeroDamage(dmg, mon, { label:t=>'🏕️-' + t, color:'#67e8f9', now, variant:'boss' });
  if(alert >= 5) applyHeroDebuff(alert >= 9 ? 'vulnerable' : 'weaken', 3200 + alert * 180);
  const live = (state.currentMonsters || []).filter(x => x && x.hp > 0);
  for(const target of live){
    if(alert >= 4){
      const shield = Math.max(1, Math.floor(target.hpMax * Math.min(0.08, 0.012 + alert * 0.004)));
      target._arcaneShield = (target._arcaneShield || 0) + shield;
      syncMonsterShieldAura(target);
    }
    if(alert >= 7){
      target._trickSpdBuff = Math.max(target._trickSpdBuff || 0, now + 4200);
      target._trickSpdPct = Math.max(target._trickSpdPct || 0, 14 + alert * 2);
      setMonsterTrickAura(target, 'worldAlertHaste', { name:'警戒急袭', icon:'🏕️', desc:'当地敌人因警戒升高获得短暂急速' }, target._trickSpdBuff);
    }
  }
  setMonsterTrickAura(mon, 'worldRenownAlertPulse', { name:'警戒巡逻', icon:'🏕️', desc:'区域警戒触发巡逻打击、护盾和压迫' }, now + 6200, { desc:'区域警戒触发巡逻打击、护盾和压迫' });
  showMonsterFloat(mon, `🏕️警戒${alert}`, '#67e8f9', { variant:'boss', scale:1.04 });
  log(`🏕️ 区域警戒 ${alert} 触发巡逻压迫: 敌人获得护盾并压低你的节奏`, 'bad');
  if(typeof markDirty === 'function') markDirty('hero', 'stage');
}

function makeMonster(name,lvl,isBoss,maxRarity){
  const hp=Math.floor((100+lvl*lvl*9.0)*(isBoss?18:1));
  const kind=isBoss?null:mobKind(name);   // boss 走自己的被动,小怪用身份技能
  const msList=pickMonSkills(name, kind, lvl, 1);
  const supportSkills=buildMonsterSupportPool(name, kind, lvl, isBoss, 1);
  const now = Date.now();
  return {name,isBoss,lvl,hpMax:hp,hp,atk:Math.floor((8+lvl*3.0)*(isBoss?1.8:1)*1.2),
    def:Math.floor((3+lvl*1.3)*(isBoss?1.5:1)),baseGold:Math.floor(5+lvl*1.5),
    baseXp:Math.floor(30+lvl*5.0),goldReward:Math.floor((5+lvl*1.5)*(isBoss?18:1)),
    honorReward:isBoss?Math.floor(15+lvl*3):0,dropRate:isBoss?1.0:0.18,
    gemChance:isBoss?1.0:0.015,maxRarity:maxRarity||'uncommon',_uid:monUidSeq++,
    _dots:{},_dotLegacyImported:true,_lastDotTick:0,
    kind, _monSkills:isBoss?[]:msList, _monSkill:isBoss?null:(msList[0]||null),
    _monSupportSkills:supportSkills,_supportSkillCooldowns:{},_lastSupportSkill:Date.now()-rng(3000,9000),
    _lastSkill:Date.now()-rng(1000,4000),                  // 进场1-4秒后首放
    _lastTrick:0,_nextTrickAt:isBoss?(now+8000+rng(0,2500)):0,
    dmgReduction:kind==='tank'?0.30:0,                        // 坦克:受到伤害-30%
    atkInterval:(isBoss?1400:1700)+rng(-200,200),    // 每只独立攻速(带抖动,避免同步出手)
    _lastAtk:Date.now()-rng(0,1200)};                // 进场即错峰
}
function calcXP(mon){
  const baseXp=mon.baseXp*(mon.isBoss?10:1);
  const lvlDiff=state.hero.lvl-mon.lvl;let mult=1.0;
  if(lvlDiff>=15)mult=0.1;else if(lvlDiff>=10)mult=0.3;else if(lvlDiff>=5)mult=0.6;else if(lvlDiff<=-5)mult=1.5;else if(lvlDiff<=-3)mult=1.3;
  return Math.floor(baseXp*mult);
}
/* 越级收益惩罚:把 calcXP 的等级差思路扩到金币/掉落,碾压远低于自身等级的怪不再划算,
   逼玩家去打对级内容——让大量地图/副本重新有意义。对级(diff<5)无惩罚。 */
function overLevelPenalty(mon){
  const d=state.hero.lvl-(mon?mon.lvl:state.hero.lvl);
  if(d>=15)return 0.1;if(d>=10)return 0.25;if(d>=5)return 0.5;return 1;
}
function spawnMonster(){
  initCompanionHp();state.currentMonsters=[];
  state.worldSearch = null;
  state._currentRareElite = null;
  // 新战斗清除随从护盾;英雄护盾改为按持续时间到期(不再每波清盾,否则秒杀刷怪时护盾瞬间消失)
  state._compBarrier = 0;
  if(state.mode==='travel')return;
  if(state.mode==='dungeon'||state.mode==='mythic')return spawnDungeonMonster();
  if(state.mode==='tower')return spawnTowerMonster();
  if(state.mode==='boss')return spawnZoneBoss();
  const map=getMap();if(!map){state.currentMap=MAPS[0].key;state.currentSubzone=0;return spawnMonster();}
  const sub=map.sub[state.currentSubzone]||map.sub[0];
  if(typeof maybeSpawnRareEliteEncounter==='function'&&maybeSpawnRareEliteEncounter(map, sub)) return;
  // 敌群:野外可同时刷出 1~4 只敌人(怪群越大,单只攻击略降,避免瞬秒,但总收益更高)
  const packRoll=Math.random();
  const heroLvl=Math.max(1,state.hero?.lvl||1);
  const count=(typeof GameBalanceRules!=='undefined'&&GameBalanceRules.worldPackSize)
    ? GameBalanceRules.worldPackSize(heroLvl,packRoll)
    : (packRoll<0.07?4:packRoll<0.25?3:packRoll<0.55?2:1);
  const atkDamp=count>=3?0.8:(count===2?0.9:1);
  for(let i=0;i<count;i++){
    const mobName=choice(sub.mobs.split('|'));
    const rolledLvl=rng(sub.lvl[0],sub.lvl[1]);
    const lvl=(typeof GameBalanceRules!=='undefined'&&GameBalanceRules.worldMonsterLevel)
      ? GameBalanceRules.worldMonsterLevel(heroLvl,sub.lvl[0],sub.lvl[1],rolledLvl)
      : rolledLvl;
    const rareRoll=Math.random();
    const maxR=rareRoll<0.06?'epic':rareRoll<0.20?'rare':'uncommon';   // 2026-06-16 提高小怪爆蓝/紫上限概率(epic 0.02→0.06, rare 0.08→0.20)
    const m=makeMonster(mobName,lvl,false,maxR);
    applyWildMonsterHpScaling(m, lvl);
    applyWorldRenownAlertScalingToMonster(m, map);
    applySpecAdaptationToMonster(m);
    if(atkDamp!==1)m.atk=Math.max(1,Math.floor(m.atk*atkDamp));
    m.threat=m.atk*(0.6+Math.random()*0.8);   // 初始仇恨(攻击越高越容易被英雄锁定)
    state.currentMonsters.push(m);
  }
  applyCompanionChallengeScalingToCurrent();
}
function spawnZoneBoss(){
  state.currentMonsters=[];const map=getMap();if(!map)return;
  const maxR=map.boss.lvl>=60?'legend':'epic';
  const mon=makeMonster(map.boss.emoji+map.boss.name,map.boss.lvl,true,maxR);
  mon._monSupportSkills = buildMonsterSupportPool(map.boss.name, null, map.boss.lvl, true, map.boss.supportCount || 2);
  mon._supportSkillCooldowns = {};
  mon._nextTrickAt = Date.now() + 8000 + rng(0, 2500);
  // 应用地图BOSS被动
  if(map.boss.passive){
    if(map.boss.passive.dodgeChance)mon.dodgeChance=map.boss.passive.dodgeChance;
    if(map.boss.passive.critChance)mon.critChance=map.boss.passive.critChance;
    if(map.boss.passive.dmgReduction)mon.dmgReduction=map.boss.passive.dmgReduction;
    if(map.boss.passive.atkBonus)mon.atk=Math.floor(mon.atk*(1+map.boss.passive.atkBonus));
    if(map.boss.passive.leech)mon.lifeSteal=map.boss.passive.leech;
  }
  applyWorldRenownAlertScalingToMonster(mon, map, { boss:true });
  applySpecAdaptationToMonster(mon, { extra:1 });
  state.currentMonsters.push(mon);
  applyCompanionChallengeScalingToCurrent();
}
function spawnDungeonMonster(){
  state.currentMonsters=[];const ds=state.dungeonState||state.mythicState;if(!ds)return;
  const dg=DUNGEONS.find(d=>d.key===ds.key);if(!dg)return;
  const boss=(dg.bosses||[]).find(b=>b.wave===ds.wave);const isBoss=!!boss;
  const isEpicRaid=!!dg.epicRaid;
  const dungeonPower=(typeof dg.powerLvl==='number'&&dg.powerLvl>0)?dg.powerLvl:dg.reqLvl;
  const power=dungeonPower+(isBoss?3:0);
  const scale=ds.scale||1;
  // 小怪名与副本对应:用本副本 BOSS 的 emoji + 角色词(让副本小怪有辨识度)
  const bossEmojis=(dg.bosses||[]).map(b=>b.emoji).filter(Boolean);
  const temoji=bossEmojis.length?choice(bossEmojis):(dg.icon||'👹');
  const name=isBoss?(boss.emoji+boss.name):(temoji+choice(['爪牙','守卫','暴徒','狂徒','奴仆','哨兵','卫士','督军']));
  // 副本小怪大幅强于野外:血量×4 / 攻击×1.6 / 防御×1.6(野外同级只是 ×1.8/×1/×1)
  const isRaid=dg.type==='raid';
  const isFinalBoss=isBoss&&boss===dg.bosses[dg.bosses.length-1];
  const bossMaxRarity=isRaid?(isFinalBoss?'legend':'epic'):(isBoss?'legend':'rare');
  const trashDamageSkillCount = !isBoss ? (isRaid ? 2 : 1) : 0;
  const trashSupportSkillCount = !isBoss ? (isRaid ? 2 : 1) : 0;
  const bossSupportSkillCount = isBoss ? (boss.supportCount || (isRaid ? (isFinalBoss ? 4 : 2) : (isFinalBoss ? 2 : 1))) : 0;
  const monSkills = !isBoss ? pickMonSkills(name, null, power, trashDamageSkillCount) : [];
  const _dgTier = (typeof gearTierForDungeon==='function') ? gearTierForDungeon(dg.key) : (isEpicRaid?3:0);
  const req = dg.reqLvl || power;
  const curveLow = Math.max(0, Math.min(1, (req - 20) / 25));
  const curveMid = Math.max(0, Math.min(1, (req - 45) / 25));
  const curveHigh = Math.max(0, Math.min(1, (req - 70) / 10));
  const curve = {
    hp: 1 + curveLow * 0.18 + curveMid * 0.42 + curveHigh * 0.72,
    atk: 1 + curveLow * 0.15 + curveMid * 0.55 + curveHigh * 0.95,
    def: 1 + curveLow * 0.08 + curveMid * 0.24 + curveHigh * 0.42,
  };
  const atkTempo = 1 + curveLow * 0.04 + curveMid * 0.08 + curveHigh * 0.12;
  state.currentMonsters.push({name,isBoss,bossName:isBoss?boss.name:null,
    lvl:Math.max(1,Math.floor(power*1.05)),
    hpMax:Math.floor((100+power*power*8.6)*(isBoss?29.5:4.8)*scale*curve.hp),hp:Math.floor((100+power*power*8.6)*(isBoss?29.5:4.8)*scale*curve.hp),
    atk:Math.floor((12+power*3.7+Math.pow(power,1.18)*1.45)*(isBoss?2.35:1.85)*scale*curve.atk),def:Math.floor((4+power*1.7)*(isBoss?1.62:1.72)*scale*curve.def),
    baseGold:Math.floor(10+power*3),baseXp:Math.floor(35+power*5),
    goldReward:Math.floor((10+power*3)*(isBoss?15:1.5)*scale),honorReward:isBoss?Math.floor(25+power*2.5):2,
    dropRate:isBoss?1.0:0.35,gemChance:isBoss?0.8:0.05,maxRarity:bossMaxRarity,fromDungeon:true,_uid:monUidSeq++,
    _dots:{},_dotLegacyImported:true,_lastDotTick:0,
    _isRaidFinal:isRaid&&isFinalBoss,_isRaid:isRaid,_isEpicRaid:isEpicRaid,
    _spawnAt:Date.now(),
    _monSkills:isBoss?[]:monSkills,_monSkill:isBoss?null:(monSkills[0]||null),_monSupportSkills:buildMonsterSupportPool(isBoss?boss.name:name,null,power,isBoss,isBoss?bossSupportSkillCount:trashSupportSkillCount),_supportSkillCooldowns:{},_lastSupportSkill:Date.now()-rng(3000,9000),_lastSkill:Date.now()-rng(1000,4000),_lastTrick:0,_nextTrickAt:isBoss?(Date.now()+8000+rng(0,2500)):0,
    atkInterval:Math.max(isBoss?900:1080, Math.floor(((isBoss?1400:1700)/atkTempo)+rng(-160,160))),_lastAtk:Date.now()-rng(0,1200)});
  // 来源难度梯队:怪物强度 普通(0) < 英雄(1) < 团本(2) < 史诗团本(3=原史诗团本值,不变)
  const mon = state.currentMonsters[state.currentMonsters.length-1];
  const DG_TIER_MON = {
    1:{ trash:{hp:1.55,atk:1.34,def:1.20}, boss:{hp:1.90,atk:1.56,def:1.34}, final:{hp:2.20,atk:1.74,def:1.42} },   // 英雄
    2:{ trash:{hp:1.95,atk:1.56,def:1.28}, boss:{hp:2.60,atk:1.95,def:1.48}, final:{hp:3.10,atk:2.24,def:1.64} },   // 团本
    3:{ trash:{hp:2.25,atk:1.74,def:1.34}, boss:{hp:3.05,atk:2.18,def:1.60}, final:{hp:3.80,atk:2.52,def:1.84} },   // 史诗团本
    4:{ trash:{hp:1.85,atk:1.50,def:1.28}, boss:{hp:2.45,atk:1.82,def:1.42}, final:{hp:2.85,atk:2.05,def:1.55} },   // 史诗5人本(介于英雄/团本之间)
  };
  const _tm = DG_TIER_MON[_dgTier];
  if (_tm) {
    const m = isBoss ? (isFinalBoss ? _tm.final : _tm.boss) : _tm.trash;
    const tune = GameBalanceRules.dungeonTierTuning(_dgTier);
    mon.hpMax = Math.floor(mon.hpMax * m.hp * tune.hp); mon.hp = mon.hpMax;
    mon.atk = Math.floor(mon.atk * m.atk * tune.atk);
    mon.def = Math.floor(mon.def * m.def);
    if (_dgTier >= 2) {   // 团本/史诗团本额外给奖励(英雄本的回报来自更高品质装备梯队)
      mon.goldReward = Math.floor(mon.goldReward * (isBoss ? 1.5 : 1.25));
      mon.baseXp = Math.floor(mon.baseXp * (isBoss ? 1.45 : 1.2));
    }
  }
  // 低级普通副本以前太容易被一身绿装的爆发技能跳过机制。这里给 30 级前普通本补耐久,
  // 让 BOSS 至少能进入循环,但不影响英雄/团本/史诗本的既有难度曲线。
  const earlyDungeonBand = (state.mode === 'dungeon' && !isRaid && _dgTier === 0 && req < 30)
    ? Math.max(0, Math.min(1, (30 - req) / 18))
    : 0;
  if (earlyDungeonBand > 0) {
    const hpMult = isBoss
      ? (1 + earlyDungeonBand * (isFinalBoss ? 1.05 : 0.85))
      : (1 + earlyDungeonBand * 0.38);
    const defMult = isBoss ? (1 + earlyDungeonBand * 0.22) : (1 + earlyDungeonBand * 0.10);
    mon.hpMax = Math.floor(mon.hpMax * hpMult); mon.hp = mon.hpMax;
    mon.def = Math.floor(mon.def * defMult);
    mon._earlyDungeonResolve = {
      hpMult,
      defMult,
      dr: isBoss ? Math.min(0.32, 0.10 + earlyDungeonBand * 0.22) : Math.min(0.16, 0.04 + earlyDungeonBand * 0.08)
    };
  }
  if (state.mode === 'dungeon' && ds.contractLevel > 0 && typeof dungeonContractInfo === 'function') {
    const contract = dungeonContractInfo(ds.contractLevel);
    mon.hpMax = Math.floor(mon.hpMax * (contract.hp || 1)); mon.hp = mon.hpMax;
    mon.atk = Math.floor(mon.atk * (contract.atk || 1));
    mon.def = Math.floor(mon.def * (contract.def || 1));
    mon.goldReward = Math.floor(mon.goldReward * (contract.reward || 1));
    mon.baseXp = Math.floor(mon.baseXp * (1 + ((contract.reward || 1) - 1) * 0.5));
    mon._dungeonContractLevel = ds.contractLevel;
  }
  const alertInfo = (state.mode === 'dungeon' && typeof dungeonAlertInfo === 'function') ? dungeonAlertInfo(ds) : null;
  if (alertInfo && alertInfo.level > 0) {
    mon.hpMax = Math.floor(mon.hpMax * alertInfo.hp); mon.hp = mon.hpMax;
    mon.atk = Math.floor(mon.atk * alertInfo.atk);
    mon.def = Math.floor(mon.def * alertInfo.def);
    mon.atkInterval = Math.max(isBoss ? 720 : 840, Math.floor(mon.atkInterval / alertInfo.haste));
    mon.goldReward = Math.floor(mon.goldReward * alertInfo.reward);
    mon.baseXp = Math.floor(mon.baseXp * (1 + ((alertInfo.reward || 1) - 1) * 0.5));
    mon._dungeonAlertLevel = alertInfo.level;
  }
  if (state.mode === 'dungeon' && ds.timer?.expired && ds.timer.overtimeStacks > 0) {
    const overtime = Math.min(12, ds.timer.overtimeStacks || 0);
    const mult = 1 + overtime * 0.045;
    mon.hpMax = Math.floor(mon.hpMax * (1 + overtime * 0.025)); mon.hp = mon.hpMax;
    mon.atk = Math.floor(mon.atk * mult);
    mon.def = Math.floor(mon.def * (1 + overtime * 0.018));
    mon._dungeonOvertimeStacks = overtime;
  }
  // 副本/大秘境 BOSS 被动:优先读数据中的passive,否则用默认
  if (isBoss) {
    mon.dodgeChance=0; mon.critChance=0; mon.critMult=2.0; mon.stunChance=0; mon.instantCast=true;
    if (boss.passive) {
      if (boss.passive.dodgeChance) mon.dodgeChance = boss.passive.dodgeChance;
      if (boss.passive.critChance) mon.critChance = boss.passive.critChance;
      if (boss.passive.dmgReduction) mon.dmgReduction = boss.passive.dmgReduction;
      if (boss.passive.atkBonus) mon.atk = Math.floor(mon.atk * (1 + boss.passive.atkBonus));
      if (boss.passive.leech) mon.lifeSteal = boss.passive.leech;
      if (boss.passive.stunChance) mon.stunChance = boss.passive.stunChance;
    } else {
      mon.dodgeChance=0.15; mon.critChance=0.25; mon.stunChance=0.12;
    }
  }
  if (mon._earlyDungeonResolve?.dr) {
    mon.dmgReduction = Math.max(mon.dmgReduction || 0, mon._earlyDungeonResolve.dr);
  }
  if (ds.affixes) {
    mon._affixes = ds.affixes;
    mon._arcaneShield = 0;
    for (const af of ds.affixes) {
      const mod = af.mod || {};
      if (mod.trashHp && !isBoss) { mon.hpMax = Math.floor(mon.hpMax * (1+mod.trashHp)); mon.hp = mon.hpMax; }
      if (mod.bossHp && isBoss) { mon.hpMax = Math.floor(mon.hpMax * (1+mod.bossHp)); mon.hp = mon.hpMax; }
      if (mod.bossDmg && isBoss) mon.atk = Math.floor(mon.atk * (1+mod.bossDmg));
      if (mod.trashDmg && !isBoss) mon.atk = Math.floor(mon.atk * (1+mod.trashDmg));
      if (mod.trashDef && !isBoss) mon.def = Math.floor(mon.def * (1+mod.trashDef));
      if (mod.bossDef && isBoss) mon.def = Math.floor(mon.def * (1+mod.bossDef));
      if (mod.trashHaste && !isBoss) mon.atkInterval = Math.max(760, Math.floor(mon.atkInterval / (1 + mod.trashHaste)));
      if (mod.bossHaste && isBoss) mon.atkInterval = Math.max(640, Math.floor(mon.atkInterval / (1 + mod.bossHaste)));
      if (mod.bossLeech && isBoss) mon.lifeSteal = Math.max(mon.lifeSteal || 0, mod.bossLeech);
      if (mod.bonusGoldPct) mon.goldReward = Math.floor(mon.goldReward * (1 + mod.bonusGoldPct));
    }
    if (state.mode === 'dungeon' && !isBoss && ds.affixes.some(a => a?.mod?.addPatrol) && Math.random() < 0.45) {
      const patrol = Object.assign({}, mon, {
        name: `${temoji}巡逻铁卫`,
        hpMax: Math.max(1, Math.floor(mon.hpMax * 0.55)),
        hp: Math.max(1, Math.floor(mon.hpMax * 0.55)),
        atk: Math.max(1, Math.floor(mon.atk * 0.60)),
        def: Math.max(0, Math.floor(mon.def * 0.80)),
        goldReward: Math.max(1, Math.floor(mon.goldReward * 0.45)),
        honorReward: Math.max(1, Math.floor((mon.honorReward || 1) * 0.45)),
        baseXp: Math.max(1, Math.floor(mon.baseXp * 0.45)),
        dropRate: Math.min(mon.dropRate || 0.1, 0.18),
        gemChance: Math.min(mon.gemChance || 0, 0.03),
        _dungeonAdd: true,
        _uid: monUidSeq++,
        _dots: {},
        _dotLegacyImported: true,
        _lastDotTick: 0,
        _spawnAt: Date.now(),
        _monSkills: [],
        _monSkill: null,
        _monSupportSkills: [],
        _supportSkillCooldowns: {},
        _lastAtk: Date.now() - rng(0, 800),
      });
      state.currentMonsters.push(patrol);
    }
  }
  if (alertInfo && alertInfo.level >= 3 && !isBoss && Math.random() < alertInfo.eliteChance) {
    const captain = Object.assign({}, mon, {
      name: `${temoji}戒备队长`,
      hpMax: Math.max(1, Math.floor(mon.hpMax * 0.85)),
      hp: Math.max(1, Math.floor(mon.hpMax * 0.85)),
      atk: Math.max(1, Math.floor(mon.atk * 0.82)),
      def: Math.max(0, Math.floor(mon.def * 1.10)),
      goldReward: Math.max(1, Math.floor(mon.goldReward * 0.70)),
      honorReward: Math.max(1, Math.floor((mon.honorReward || 1) * 0.70)),
      baseXp: Math.max(1, Math.floor(mon.baseXp * 0.70)),
      dropRate: Math.min(0.24, (mon.dropRate || 0.1) + 0.04),
      gemChance: Math.min(0.08, (mon.gemChance || 0) + 0.02),
      _uid: monUidSeq++,
      _dots: {},
      _dotLegacyImported: true,
      _lastDotTick: 0,
      _dungeonAdd: true,
      _spawnAt: Date.now(),
      _supportSkillCooldowns: {},
      _lastSkill: Date.now() - rng(800, 2200),
      _lastAtk: Date.now() - rng(0, 800),
      _lastSupportSkill: Date.now() - rng(1200, 3600),
    });
    state.currentMonsters.push(captain);
    log(`🚨 警戒${alertInfo.level}: ${captain.name} 加入战斗`, 'bad');
  }
  // 主题词缀增援(禁令系统已删除, 仅保留军势类词缀的增援概率)
  const affixAddChance = state.mode === 'dungeon' && !isBoss
    ? (Array.isArray(ds.affixes) ? ds.affixes : [])
      .reduce((sum, rule) => sum + (rule?.mod?.edictAddChance || 0) + (rule?.mod?.ambushChance || 0), 0)
    : 0;
  if (affixAddChance > 0 && Math.random() < Math.min(0.55, affixAddChance)) {
    const enforcer = Object.assign({}, mon, {
      name: `${temoji}增援兵`,
      hpMax: Math.max(1, Math.floor(mon.hpMax * 0.72)),
      hp: Math.max(1, Math.floor(mon.hpMax * 0.72)),
      atk: Math.max(1, Math.floor(mon.atk * 0.74)),
      def: Math.max(0, Math.floor(mon.def * 0.92)),
      goldReward: Math.max(1, Math.floor(mon.goldReward * 0.55)),
      honorReward: Math.max(1, Math.floor((mon.honorReward || 1) * 0.55)),
      baseXp: Math.max(1, Math.floor(mon.baseXp * 0.55)),
      dropRate: Math.min(0.22, (mon.dropRate || 0.1) + 0.025),
      gemChance: Math.min(0.06, (mon.gemChance || 0) + 0.012),
      _uid: monUidSeq++,
      _dots: {},
      _dotLegacyImported: true,
      _lastDotTick: 0,
      _dungeonAdd: true,
      _spawnAt: Date.now(),
      _supportSkillCooldowns: {},
      _lastSkill: Date.now() - rng(800, 2200),
      _lastAtk: Date.now() - rng(0, 800),
      _lastSupportSkill: Date.now() - rng(1200, 3600),
    });
    state.currentMonsters.push(enforcer);
    log(`🚩 增援: ${enforcer.name} 加入战斗`, 'bad');
  }
  if (isBoss && typeof getDungeonBossCouncilMembers === 'function') {
    spawnDungeonCouncilMembers(mon, boss, dg, ds);
  }
  if (isBoss && typeof applyDungeonBossTacticsOnSpawn === 'function') {
    for(const bossUnit of (state.currentMonsters || [])){
      if(bossUnit && bossUnit.hp > 0 && bossUnit.isBoss && (bossUnit.bossName === boss.name || bossUnit._councilGroupName === boss.name)){
        applyDungeonBossTacticsOnSpawn(bossUnit, boss, dg, ds);
        if(typeof applyDungeonBossChallengesOnSpawn === 'function') applyDungeonBossChallengesOnSpawn(bossUnit, boss, dg, ds);
        if(typeof applyDungeonBossGrandMechanicsOnSpawn === 'function') applyDungeonBossGrandMechanicsOnSpawn(bossUnit, boss, dg, ds);
      }
    }
  }
  if (state.mode === 'dungeon' && typeof applyDungeonCombatRoomSpawn === 'function') {
    applyDungeonCombatRoomSpawn(ds, dg, mon, isBoss, Date.now());
  }
  for(const unit of (state.currentMonsters || [])){
    if(unit && unit.hp > 0) applyDungeonCataclysmSpawnScaling(unit, ds, !!unit.isBoss);
    if(unit && unit.hp > 0) applySpecAdaptationToMonster(unit, { extra:isFinalBoss ? 1 : 0 });
  }
  if(isBoss) attachBossSignature(mon, dg, isFinalBoss);
  if(isBoss && isFinalBoss && typeof showStoryModal === 'function' && typeof dungeonBossIntroScript === 'function'){
    const _introKey = (state.mode === 'mythic' ? 'm:' : 'd:') + dg.key;
    if (!state._storyBossIntro || typeof state._storyBossIntro !== 'object') state._storyBossIntro = {};
    if (!state._storyBossIntro[_introKey]){
      state._storyBossIntro[_introKey] = true;
      /* 冻结Boss, 对话结束再开战 */
      mon._lastAtk = Date.now() + 600000;
      mon._lastSupportSkill = Date.now() + 600000;
      mon._nextTrickAt = Date.now() + 600000;
      showStoryModal(dungeonBossIntroScript(dg), () => {
        mon._lastAtk = Date.now();
        mon._lastSupportSkill = Date.now() - 1000;
        mon._nextTrickAt = Date.now() + 6000;
      });
    }
  }
  applyCompanionChallengeScalingToCurrent();
}

function spawnDungeonCouncilMembers(primary, bossData, dg, ds){
  const members = getDungeonBossCouncilMembers(bossData);
  if(!primary || !bossData || !members || members.length <= 1) return;
  const groupKey = `${dg.key}:${ds.wave}:${bossData.name}`;
  const base = Object.assign({}, primary);
  const count = members.length;
  for(let i = 0; i < count; i++){
    const cfg = members[i];
    const target = i === 0 ? primary : Object.assign({}, base, {
      _uid: monUidSeq++,
      _dots: {},
      _dotLegacyImported: true,
      _lastDotTick: 0,
      _supportSkillCooldowns: {},
      _monSkills: (base._monSkills || []).slice(),
      _monSupportSkills: (base._monSupportSkills || []).slice(),
      _spawnAt: Date.now(),
      _lastAtk: Date.now() - rng(0, 1200),
      _lastSkill: Date.now() - rng(1000, 4000),
      _lastSupportSkill: Date.now() - rng(3000, 9000),
      _nextTrickAt: Date.now() + 7000 + rng(0, 3000),
    });
    target.name = `${cfg.icon || bossData.emoji || '👹'}${cfg.name}`;
    target.bossName = bossData.name;
    target._council = true;
    target._councilGroupKey = groupKey;
    target._councilGroupName = bossData.name;
    target._councilMemberName = cfg.name;
    target._councilRole = cfg.role || '首领成员';
    target._councilMemberIndex = i;
    target._councilMemberCount = count;
    target.hpMax = Math.max(1, Math.floor(base.hpMax * (cfg.hp || 0.7)));
    target.hp = target.hpMax;
    target.atk = Math.max(1, Math.floor(base.atk * (cfg.atk || 0.82)));
    target.def = Math.max(0, Math.floor(base.def * (cfg.def || 1)));
    target.goldReward = Math.max(1, Math.floor((base.goldReward || 1) / count));
    target.honorReward = Math.max(1, Math.floor((base.honorReward || 1) / count));
    target.baseXp = Math.max(1, Math.floor((base.baseXp || 1) / count));
    target._councilLootOnlyOnFinal = true;
    if(i > 0) state.currentMonsters.push(target);
  }
  ds.multiBossWaves = (ds.multiBossWaves || 0) + 1;
  log(`👥 多首领遭遇: ${bossData.name} 分成 ${members.map(m => m.name).join('、')} 同时参战`, 'bad');
}
