/* combat/dungeon_boss.js — 副本首领导演、弱点、挑战与大型机制 */
const DUNGEON_BOSS_DIRECTOR_SKILLS = [
  { key:'annihilationRite', icon:'🕯️', name:'湮灭仪式', mul:3.8, aoe:true, castTime:3.2, cd:18, threat:'extreme', interruptPolicy:'hard', desc:'长读条灭团技,如果读完会重创全体并施加虚弱。', match:/古神|克苏恩|恩佐斯|尤格|虚空|低语|梦魇|腐化|暗影/ },
  { key:'twilightJudgment', icon:'☄️', name:'暮光审判', mul:3.2, aoe:true, castTime:2.8, cd:16, dotSkill:true, dotSecs:7, threat:'high', interruptPolicy:'soft', desc:'陨星审判,造成持续灼烧;打断后仍会留下余波。', match:/龙|暮光|黑龙|红龙|蓝龙|龙息|奈法|奥妮克希亚/ },
  { key:'arcaneLockdown', icon:'🔮', name:'奥术封锁', mul:2.2, castTime:2.4, cd:14, manaDrain:true, silence:1600, shieldPct:0.08, threat:'high', interruptPolicy:'soft', desc:'封锁技能与资源,并为首领补上一层奥术盾。', match:/奥术|魔网|法师|星界|群星|符文|魔法/ },
  { key:'bloodHarvest', icon:'🩸', name:'鲜血收割', mul:2.6, castTime:2.2, cd:15, lifeSteal:0.55, bleed:true, vulnerable:true, threat:'high', interruptPolicy:'soft', desc:'吸取玩家生命治疗自身,并留下易伤出血窗口。', match:/鲜血|血|吸血|王子|女王|屠夫|献祭/ },
  { key:'plagueBloom', icon:'🦠', name:'瘟疫绽放', mul:2.0, aoe:true, castTime:2.6, cd:17, plague:true, summonCount:1, summonTheme:'nature', threat:'high', interruptPolicy:'soft', desc:'让瘟疫爆开并召唤污染爪牙。', match:/毒|瘟疫|腐|虫|蛛|螳螂|软泥|孢子|感染/ },
  { key:'stormJailer', icon:'⚡', name:'雷狱锁链', mul:2.5, castTime:2.0, cd:13, silence:1500, slow:true, threat:'medium', interruptPolicy:'soft', desc:'雷霆锁链会沉默并减速玩家。', match:/雷|风暴|闪电|诺库德|奥丁|电|云/ },
  { key:'forgeReset', icon:'🛡️', name:'熔炉重铸', type:'support', castTime:2.5, cd:18, shieldPct:0.14, drBuffSecs:7, drBuffPct:0.28, defBuffSecs:7, defBuffPct:45, threat:'high', interruptPolicy:'soft', desc:'重铸装甲,获得护盾、减伤和防御强化。', match:/钢铁|机械|泰坦|构造|黑石|熔炉|护甲|守卫|巨像/ },
  { key:'necroticSentence', icon:'🧊', name:'凋零判决', mul:2.7, castTime:2.3, cd:16, decay2:true, freeze:true, summonCount:1, summonTheme:'undead', threat:'high', interruptPolicy:'hard', desc:'冻结目标并压低治疗,同时唤起亡者。', match:/巫妖|冰|霜|亡|天灾|死亡|寒|墓|骨|克尔苏加德|阿尔萨斯/ },
  { key:'felCataclysm', icon:'😈', name:'邪能灾变', mul:3.4, aoe:true, castTime:3.0, cd:18, dotSkill:true, dotSecs:6, summonCount:1, summonTheme:'demon', threat:'extreme', interruptPolicy:'hard', desc:'邪能裂隙爆发,重创全体并召来恶魔。', match:/恶魔|邪能|军团|伊利丹|基尔加丹|阿克蒙德|地狱|末日/ },
  { key:'executionOrder', icon:'🎯', name:'处刑指令', mul:3.0, castTime:2.4, cd:19, brittle:true, threat:'high', interruptPolicy:'hard', desc:'点名处刑,未打断会让玩家进入易爆状态。', match:/./ }
];
const DUNGEON_BOSS_DIRECTOR_EVENTS = [
  { key:'ritualTotem', icon:'🕯️', name:'仪式锚点', cd:26000, match:/古神|克苏恩|恩佐斯|尤格|虚空|低语|梦魇|腐化|邪能|恶魔|军团|奥术|法师|符文|魔法/, desc:'召唤限时仪式物;若未击破,首领会获得护盾并强制释放高危技能。' },
  { key:'mirrorEchoes', icon:'🪞', name:'镜像分身', cd:32000, match:/影|暗|镜|幻象|潜行|幽魂|灵魂|议会|双子|夫妇|与/, desc:'血量阶段召出镜像分身,分身存活时首领更难被爆发击杀。' },
  { key:'executeScript', icon:'💀', name:'斩杀脚本', cd:999999, match:/./, desc:'低血量时进入斩杀流程,强制读条处刑并提高攻击节奏。' },
  { key:'shieldCounterplay', icon:'💥', name:'破盾反制', cd:0, match:/./, desc:'打破首领护盾会造成短暂破绽,返还资源并削弱首领。' },
  { key:'addSacrifice', icon:'🔺', name:'献祭爪牙', cd:30000, match:/鲜血|血|吸血|瘟疫|虫|蛛|恶魔|邪能|亡|天灾|死亡/, desc:'首领会吞噬场上爪牙恢复并强化,逼迫玩家优先清理召唤物。' }
];
function getDungeonBossDirectorSkills(bossData){
  const text = dungeonBossSpectacleText(bossData);
  if(!text.trim()) return [];
  const out = [];
  for(const sk of DUNGEON_BOSS_DIRECTOR_SKILLS){
    if(sk.match.test(text)) out.push(Object.assign({}, sk));
  }
  return out.slice(0, 4);
}
function getDungeonBossDirectorEvents(bossData){
  const text = dungeonBossSpectacleText(bossData);
  if(!text.trim()) return [];
  const out = [];
  for(const ev of DUNGEON_BOSS_DIRECTOR_EVENTS){
    if(ev.match.test(text)) out.push(ev);
  }
  return out.slice(0, 5);
}
function dungeonBossDirectorCounter(key){
  const ds = state.dungeonState || state.mythicState;
  if(!ds) return;
  ds.bossDirectorEvents = (ds.bossDirectorEvents || 0) + 1;
  if(key){
    if(!ds.bossDirectorBreakdown) ds.bossDirectorBreakdown = {};
    ds.bossDirectorBreakdown[key] = (ds.bossDirectorBreakdown[key] || 0) + 1;
  }
}
function queueDungeonBossSkill(mon, skill, reason){
  if(!mon || !skill) return;
  if(!mon._queuedBossSkills) mon._queuedBossSkills = [];
  const copy = Object.assign({}, skill);
  copy._director = true;
  copy._directorReason = reason || '';
  mon._queuedBossSkills.push(copy);
  lastBossSkill = 0;
}
function spawnDungeonDirectorAdd(mon, cfg, now){
  if(!mon || !cfg) return null;
  const add = makeMonster((cfg.icon || '🔺') + (cfg.name || '机制物'), Math.max(1, mon.lvl - 1), false, 'rare');
  add.hpMax = Math.max(20, Math.floor(mon.hpMax * (cfg.hpPct || 0.11)));
  add.hp = add.hpMax;
  add.atk = Math.max(1, Math.floor(mon.atk * (cfg.atkPct || 0.24)));
  add.def = Math.max(0, Math.floor(mon.def * (cfg.defPct || 0.38)));
  add.baseGold = 0; add.baseXp = 0; add.goldReward = 0; add.honorReward = 0; add.dropRate = 0; add.gemChance = 0;
  add._summoned = true;
  add._directorAdd = cfg.key || 'director';
  add._summonerId = mon._uid;
  add._summonerName = mon.bossName || mon.name || '首领';
  add._summonerIsBoss = true;
  add._expiresAt = now + (cfg.durationMs || 11000);
  add._expireEffect = cfg.expireEffect || null;
  add._monSupportSkills = [];
  add._supportSkillCooldowns = {};
  state.currentMonsters.push(add);
  showMonsterFloat(add, (cfg.icon || '🔺') + (cfg.name || '机制物'), '#f0abfc', { variant:'boss', scale:1.05 });
  markDirty('stage');
  return add;
}
function resolveDungeonDirectorAddExpiry(add, now){
  if(!add || add.hp <= 0 || !add._expireEffect || !add._summonerId) return false;
  if(now < (add._expiresAt || 0)) return false;
  const boss = (state.currentMonsters || []).find(x => x && x.hp > 0 && x._uid === add._summonerId);
  if(boss){
    if(add._expireEffect === 'ritual'){
      boss._arcaneShield = (boss._arcaneShield || 0) + Math.max(1, Math.floor(boss.hpMax * 0.08));
      boss._trickAtkBuff = now + 7000;
      boss._trickAtkPct = Math.max(boss._trickAtkPct || 0, 35);
      syncMonsterShieldAura(boss);
      const skill = getDungeonBossDirectorSkills(getMonsterBossData(boss) || { name:boss.bossName || boss.name })[0] || DUNGEON_BOSS_DIRECTOR_SKILLS[DUNGEON_BOSS_DIRECTOR_SKILLS.length - 1];
      queueDungeonBossSkill(boss, skill, '仪式完成');
      log(`🕯️ ${boss.bossName || boss.name} 的仪式完成,下一次读条被强化!`, 'bad');
      showMonsterFloat(boss, '🕯️仪式完成', '#f0abfc', { variant:'boss', scale:1.1 });
    }else if(add._expireEffect === 'echo'){
      boss._monsterDrBuffUntil = now + 6000;
      boss._monsterDrBuffPct = Math.max(boss._monsterDrBuffPct || 0, 0.22);
      log(`🪞 镜像维持了首领的防御矩阵`, 'bad');
      showMonsterFloat(boss, '🪞镜像护主', '#c4b5fd');
    }
  }
  add.hp = 0;
  return true;
}
function applyDungeonBossDirectorMechanics(now){
  if(!(state.mode === 'dungeon' || state.mode === 'mythic')) return;
  const ds = state.dungeonState || state.mythicState;
  if(!ds) return;
  for(const add of (state.currentMonsters || [])){
    if(add && add.hp > 0 && add._directorAdd && add._expiresAt) resolveDungeonDirectorAddExpiry(add, now);
  }
  let fired = 0;
  for(const mon of (state.currentMonsters || [])){
    if(!mon || mon.hp <= 0 || !mon.isBoss) continue;
    const bossData = getMonsterBossData(mon) || { name:mon.bossName || mon.name, emoji:mon.emoji || '👹' };
    const events = getDungeonBossDirectorEvents(bossData);
    if(!mon._directorLast) mon._directorLast = {};
    const hpFrac = mon.hpMax > 0 ? mon.hp / mon.hpMax : 1;
    const shieldNow = mon._arcaneShield || 0;
    if((mon._directorPrevShield || 0) > 0 && shieldNow <= 0){
      mon.stunUntil = Math.max(mon.stunUntil || 0, now + 1400);
      mon.sunderUntil = Math.max(mon.sunderUntil || 0, now + 7000);
      state.resource = Math.min(state.resourceMax || 100, (state.resource || 0) + Math.max(8, Math.floor((state.resourceMax || 100) * 0.18)));
      if(typeof grantNextSkillCrit === 'function') grantNextSkillCrit(1);
      dungeonBossDirectorCounter('shieldBreak');
      noteDungeonBossChallenge(mon, 'shieldBreak');
      log(`💥 你击碎了 ${mon.bossName || mon.name} 的机制护盾,获得资源并制造破绽!`, 'epic');
      showMonsterFloat(mon, '💥破盾破绽', '#fde047', { variant:'boss', scale:1.12 });
      markDirty('hero', 'stage');
    }
    mon._directorPrevShield = shieldNow;
    if(events.some(e => e.key === 'executeScript') && hpFrac <= 0.22 && !mon._directorExecuteUsed){
      mon._directorExecuteUsed = true;
      mon.atkInterval = Math.max(620, Math.floor((mon.atkInterval || 1200) * 0.82));
      queueDungeonBossSkill(mon, DUNGEON_BOSS_DIRECTOR_SKILLS.find(s => s.key === 'executionOrder'), '低血斩杀');
      dungeonBossDirectorCounter('executeScript');
      log(`💀 ${mon.bossName || mon.name} 进入斩杀脚本,下一次读条将点名处刑!`, 'bad');
      showMonsterFloat(mon, '💀斩杀脚本', '#fecaca', { variant:'boss', scale:1.1 });
      fired++;
    }
    if(events.some(e => e.key === 'mirrorEchoes') && hpFrac <= 0.66 && !mon._directorEcho66){
      mon._directorEcho66 = true;
      spawnDungeonDirectorAdd(mon, { key:'echo', icon:'🪞', name:'镜像回声', hpPct:0.10, atkPct:0.28, defPct:0.28, durationMs:13000, expireEffect:'echo' }, now);
      spawnDungeonDirectorAdd(mon, { key:'echo', icon:'🪞', name:'镜像回声', hpPct:0.10, atkPct:0.28, defPct:0.28, durationMs:13000, expireEffect:'echo' }, now);
      mon._monsterDrBuffUntil = now + 9000;
      mon._monsterDrBuffPct = Math.max(mon._monsterDrBuffPct || 0, 0.18);
      dungeonBossDirectorCounter('mirrorEchoes');
      log(`🪞 ${mon.bossName || mon.name} 分裂出镜像回声,先清镜像会轻松很多!`, 'bad');
      fired++;
    }
    if(events.some(e => e.key === 'ritualTotem') && now - (mon._directorLast.ritualTotem || 0) > 26000){
      mon._directorLast.ritualTotem = now;
      spawnDungeonDirectorAdd(mon, { key:'ritual', icon:'🕯️', name:'仪式锚点', hpPct:0.13, atkPct:0.18, defPct:0.45, durationMs:11500, expireEffect:'ritual' }, now);
      dungeonBossDirectorCounter('ritualTotem');
      log(`🕯️ ${mon.bossName || mon.name} 召唤仪式锚点,限时击破可阻止强化读条!`, 'bad');
      fired++;
    }
    if(events.some(e => e.key === 'addSacrifice') && now - (mon._directorLast.addSacrifice || 0) > 30000){
      const adds = (state.currentMonsters || []).filter(x => x && x.hp > 0 && x._summoned && x._summonerId === mon._uid);
      if(adds.length){
        mon._directorLast.addSacrifice = now;
        const victim = adds[0];
        victim.hp = 0;
        const heal = Math.max(1, Math.floor(mon.hpMax * 0.055));
        mon.hp = Math.min(mon.hpMax, mon.hp + heal);
        mon._trickAtkBuff = now + 6500;
        mon._trickAtkPct = Math.max(mon._trickAtkPct || 0, 32);
        dungeonBossDirectorCounter('addSacrifice');
        log(`🔺 ${mon.bossName || mon.name} 献祭了爪牙,恢复生命并强化攻击!`, 'bad');
        showMonsterFloat(mon, `🔺+${heal}`, '#fda4af', { variant:'heal', scale:1.06 });
        fired++;
      }
    }
    if(fired >= 2) break;
  }
}
const DUNGEON_BOSS_TACTICS = [
  { key:'royalCommand', icon:'👑', name:'王者号令', match:/王|皇帝|领主|女王|议会|酋长|指挥|统御/, desc:'首领会周期性号令全场,给所有敌人加护盾并提高攻击。' },
  { key:'dragonFury', icon:'🐉', name:'龙怒升温', match:/龙|暮光|奈法|奥妮克希亚|瓦里奥那|塞拉图斯|龙息|飞龙/, desc:'首领血量越低龙怒越高,火焰机制更频繁且伤害更高。' },
  { key:'oldGodWhisper', icon:'👁️', name:'古神低语', match:/古神|克苏恩|恩佐斯|尤格|低语|疯狂|腐化|梦魇|虚空|眼/, desc:'低语会周期叠加精神压力,抽取资源并制造恐惧/易伤。' },
  { key:'bloodHunger', icon:'🩸', name:'鲜血饥渴', match:/鲜血|血|吸血|女王|王子|屠夫|献祭|心脏/, desc:'玩家生命越低,首领越容易吸血并进入嗜血。' },
  { key:'titanProtocol', icon:'⚙️', name:'泰坦协议', match:/泰坦|机械|钢铁|构造|熔炉|守卫|巨像|机器人|黑石/, desc:'首领轮换防御、攻击、净化协议,像机器一样滚动强化。' },
  { key:'necroticHarvest', icon:'☠️', name:'亡者收割', match:/巫妖|亡|天灾|死亡|骸骨|墓|霜|冰|克尔苏加德|阿尔萨斯/, desc:'首领会收割亡魂,召唤亡者并压制治疗。' },
  { key:'felPact', icon:'😈', name:'邪能契约', match:/恶魔|邪能|军团|伊利丹|基尔加丹|阿克蒙德|地狱|末日/, desc:'邪能契约会用护盾换爆发,并不断拉来恶魔爪牙。' },
  { key:'stormCharge', icon:'⚡', name:'风暴充能', match:/风暴|雷|闪电|诺库德|奥丁|莱杉|电|云|天神/, desc:'首领会积累充能,满层后释放强力链击。' },
  { key:'arcaneRunes', icon:'🔮', name:'奥术符文阵', match:/奥术|魔网|法师|符文|星界|群星|魔法|艾利桑德|麦迪文/, desc:'战场会出现符文核心,击破能打断能量循环。' },
  { key:'shadowDuel', icon:'🪞', name:'暗影决斗', match:/影|暗|镜|幻象|潜行|刺客|幽魂|灵魂|暮光/, desc:'首领会制造决斗标记,让玩家短时间承受更高单体压力。' },
  { key:'berserkClock', icon:'⏱️', name:'狂暴计时', match:/./, desc:'所有副本首领都会随战斗时间逐步升温,拖太久会越来越危险。' },
];
function getDungeonBossTactics(bossData){
  const text = dungeonBossSpectacleText(bossData);
  if(!text.trim()) return [];
  const out = [];
  for(const tactic of DUNGEON_BOSS_TACTICS){
    if(tactic.match.test(text)) out.push(tactic);
  }
  const generic = DUNGEON_BOSS_TACTICS.find(t => t.key === 'berserkClock');
  if(generic && !out.some(t => t.key === generic.key)) out.push(generic);
  return out.slice(0, 4);
}
function dungeonBossTacticCounter(key){
  const ds = state.dungeonState || state.mythicState;
  if(!ds) return;
  ds.bossTacticEvents = (ds.bossTacticEvents || 0) + 1;
  if(key){
    if(!ds.bossTacticBreakdown) ds.bossTacticBreakdown = {};
    ds.bossTacticBreakdown[key] = (ds.bossTacticBreakdown[key] || 0) + 1;
  }
}
function applyDungeonBossTacticsOnSpawn(mon, bossData, dg, ds){
  if(!mon || !mon.isBoss || !bossData) return;
  const tactics = getDungeonBossTactics(bossData);
  if(!tactics.length) return;
  mon._bossTactics = tactics.map(t => t.key);
  mon._bossTacticLast = {};
  mon._bossTacticStacks = {};
  mon._bossTacticStartedAt = Date.now();
  for(const t of tactics){
    setMonsterTrickAura(mon, 'bossTactic:' + t.key, { name:t.name, icon:t.icon, desc:t.desc }, 0, { desc:t.desc });
  }
  if(ds) ds.bossTacticsSeen = (ds.bossTacticsSeen || 0) + tactics.length;
  showMonsterFloat(mon, `🎭战术×${tactics.length}`, '#f9a8d4', { variant:'boss', scale:1.06 });
}
function bossHasTactic(mon, key){ return !!(mon && Array.isArray(mon._bossTactics) && mon._bossTactics.includes(key)); }
function triggerBossTactic(mon, key, now, cd){
  if(!mon || mon.hp <= 0 || !bossHasTactic(mon, key)) return false;
  if(!mon._bossTacticLast) mon._bossTacticLast = {};
  if(now - (mon._bossTacticLast[key] || 0) < cd) return false;
  mon._bossTacticLast[key] = now;
  dungeonBossTacticCounter(key);
  return true;
}
function applyDungeonBossTacticMechanics(now){
  if(!(state.mode === 'dungeon' || state.mode === 'mythic')) return;
  const ds = state.dungeonState || state.mythicState;
  if(!ds) return;
  let fired = 0;
  for(const mon of (state.currentMonsters || [])){
    if(!mon || mon.hp <= 0 || !mon.isBoss || !mon._bossTactics?.length) continue;
    const hpFrac = mon.hpMax > 0 ? mon.hp / mon.hpMax : 1;
    if(bossHasTactic(mon, 'dragonFury')){
      const desired = hpFrac <= 0.25 ? 3 : (hpFrac <= 0.50 ? 2 : (hpFrac <= 0.75 ? 1 : 0));
      const current = mon._bossTacticStacks.dragonFury || 0;
      if(desired > current){
        mon._bossTacticStacks.dragonFury = desired;
        mon.atk = Math.floor(mon.atk * (1 + 0.05 * (desired - current)));
        mon._trickSpdBuff = Math.max(mon._trickSpdBuff || 0, now + 9000);
        mon._trickSpdPct = Math.max(mon._trickSpdPct || 0, 18 + desired * 6);
        setMonsterTrickAura(mon, 'bossTactic:dragonFuryStacks', { name:'龙怒升温', icon:'🐉', desc:`龙怒 ${desired} 层:攻击和攻速提高` }, 0, { stacks:desired, desc:`龙怒 ${desired} 层:攻击和攻速提高` });
        showMonsterFloat(mon, `🐉龙怒${desired}`, '#fb923c', { variant:'boss', scale:1.08 });
        dungeonBossTacticCounter('dragonFuryStack');
        fired++;
      }
    }
    if(triggerBossTactic(mon, 'royalCommand', now, 19000)){
      const allies = (state.currentMonsters || []).filter(x => x && x.hp > 0);
      for(const a of allies){
        a._arcaneShield = (a._arcaneShield || 0) + Math.max(1, Math.floor(a.hpMax * 0.035));
        a._trickAtkBuff = Math.max(a._trickAtkBuff || 0, now + 6200);
        a._trickAtkPct = Math.max(a._trickAtkPct || 0, 24);
        syncMonsterShieldAura(a);
        showMonsterFloat(a, '👑号令', '#fde68a');
      }
      log(`👑 ${mon.bossName || mon.name} 发出王者号令,全场敌人获得护盾和攻击强化`, 'bad');
      fired++;
    }
    if(triggerBossTactic(mon, 'oldGodWhisper', now, 17000)){
      const stacks = (mon._bossTacticStacks.oldGodWhisper || 0) + 1;
      mon._bossTacticStacks.oldGodWhisper = Math.min(8, stacks);
      const dmg = dungeonBossSpectacleDmg(0.022 + stacks * 0.003, mon, 0.7);
      applyHeroDamage(dmg, mon, { label:t=>'👁️-' + t, color:'#c084fc', now });
      const drain = Math.min(state.resource || 0, Math.floor((state.resourceMax || 100) * (0.06 + stacks * 0.01)));
      if(drain > 0) state.resource = Math.max(0, (state.resource || 0) - drain);
      if(stacks % 3 === 0) applyHeroDebuff('fear', 900);
      else applyHeroDebuff('vulnerable', 3600);
      showMonsterFloat(mon, `👁️低语${stacks}`, '#c084fc', { variant:'boss' });
      fired++;
    }
    if(triggerBossTactic(mon, 'bloodHunger', now, (state.hp || 0) < (state.hero.hpMax || 1) * 0.45 ? 10500 : 16500)){
      const dmg = applyHeroDamage(dungeonBossSpectacleDmg((state.hp || 0) < (state.hero.hpMax || 1) * 0.45 ? 0.048 : 0.026, mon, 1.0), mon, { label:t=>'🩸-' + t, color:'#ef4444', now });
      const heal = Math.max(1, Math.floor((dmg || 1) * 0.8));
      mon.hp = Math.min(mon.hpMax, mon.hp + heal);
      mon._trickLeech = Math.max(mon._trickLeech || 0, now + 7000);
      mon._trickLeechPct = Math.max(mon._trickLeechPct || 0, 24);
      showMonsterFloat(mon, `🩸+${heal}`, '#fda4af', { variant:'heal' });
      fired++;
    }
    if(triggerBossTactic(mon, 'titanProtocol', now, 15000)){
      const step = ((mon._bossTacticStacks.titanProtocol || 0) % 3) + 1;
      mon._bossTacticStacks.titanProtocol = step;
      if(step === 1){
        mon._arcaneShield = (mon._arcaneShield || 0) + Math.max(1, Math.floor(mon.hpMax * 0.07));
        syncMonsterShieldAura(mon);
        showMonsterFloat(mon, '⚙️防御协议', '#93c5fd');
      }else if(step === 2){
        mon._trickAtkBuff = Math.max(mon._trickAtkBuff || 0, now + 7000);
        mon._trickAtkPct = Math.max(mon._trickAtkPct || 0, 34);
        showMonsterFloat(mon, '⚙️攻击协议', '#fca5a5');
      }else{
        mon._monsterDrBuffUntil = Math.max(mon._monsterDrBuffUntil || 0, now + 6200);
        mon._monsterDrBuffPct = Math.max(mon._monsterDrBuffPct || 0, 0.24);
        applyHeroDebuff('weaken', 4200);
        showMonsterFloat(mon, '⚙️净化协议', '#f0abfc');
      }
      fired++;
    }
    if(triggerBossTactic(mon, 'necroticHarvest', now, 21000)){
      applyHeroDebuff('decay2', 5200);
      summonMonsterAlly(mon, { summonCount:1, summonTheme:'undead', summonHpPct:0.17, summonAtkPct:0.32, summonDefPct:0.42 }, now);
      mon._arcaneShield = (mon._arcaneShield || 0) + Math.max(1, Math.floor(mon.hpMax * 0.025));
      syncMonsterShieldAura(mon);
      showMonsterFloat(mon, '☠️收割', '#d8b4fe');
      fired++;
    }
    if(triggerBossTactic(mon, 'felPact', now, 18500)){
      mon._arcaneShield = (mon._arcaneShield || 0) + Math.max(1, Math.floor(mon.hpMax * 0.045));
      mon._trickAtkBuff = Math.max(mon._trickAtkBuff || 0, now + 5800);
      mon._trickAtkPct = Math.max(mon._trickAtkPct || 0, 30);
      syncMonsterShieldAura(mon);
      summonMonsterAlly(mon, { summonCount:1, summonTheme:'demon', summonHpPct:0.16, summonAtkPct:0.36, summonDefPct:0.34 }, now);
      applyHeroDebuff('burn', 4800, { dps:dungeonBossSpectacleDmg(0.010, mon, 0.3) });
      showMonsterFloat(mon, '😈契约', '#fb923c');
      fired++;
    }
    if(triggerBossTactic(mon, 'stormCharge', now, 9000)){
      const charge = (mon._bossTacticStacks.stormCharge || 0) + 1;
      mon._bossTacticStacks.stormCharge = charge;
      showMonsterFloat(mon, `⚡充能${charge}`, '#67e8f9');
      if(charge >= 3){
        mon._bossTacticStacks.stormCharge = 0;
        applyHeroDamage(dungeonBossSpectacleDmg(0.065, mon, 2.0), mon, { label:t=>'⚡-' + t, color:'#67e8f9', now, variant:'boss' });
        applyHeroDebuff('silence', 1400);
        log(`⚡ ${mon.bossName || mon.name} 释放满层风暴充能!`, 'bad');
      }
      fired++;
    }
    if(triggerBossTactic(mon, 'arcaneRunes', now, 23000)){
      const rune = spawnDungeonDirectorAdd(mon, { key:'rune', icon:'🔮', name:'奥术符文核心', hpPct:0.10, atkPct:0.10, defPct:0.50, durationMs:10000, expireEffect:'ritual' }, now);
      if(rune){
        rune._bossTacticReward = { type:'arcaneRune' };
        log(`🔮 ${mon.bossName || mon.name} 展开奥术符文核心,击破可反制能量循环`, 'bad');
      }
      fired++;
    }
    if(triggerBossTactic(mon, 'shadowDuel', now, 20000)){
      applyHeroDebuff('brittle', 5200);
      mon._monsterDrBuffUntil = Math.max(mon._monsterDrBuffUntil || 0, now + 5200);
      mon._monsterDrBuffPct = Math.max(mon._monsterDrBuffPct || 0, 0.18);
      showMonsterFloat(mon, '🪞决斗标记', '#f0abfc');
      log(`🪞 ${mon.bossName || mon.name} 标记你进入暗影决斗`, 'bad');
      fired++;
    }
    if(triggerBossTactic(mon, 'berserkClock', now, 26000)){
      const stack = Math.min(10, (mon._bossTacticStacks.berserkClock || 0) + 1);
      mon._bossTacticStacks.berserkClock = stack;
      mon.atk = Math.floor(mon.atk * 1.035);
      if(stack % 2 === 0){
        mon._trickSpdBuff = Math.max(mon._trickSpdBuff || 0, now + 6000);
        mon._trickSpdPct = Math.max(mon._trickSpdPct || 0, 15 + stack);
      }
      setMonsterTrickAura(mon, 'bossTactic:berserkClockStacks', { name:'狂暴计时', icon:'⏱️', desc:`战斗拖延使首领攻击提高(${stack}层)` }, 0, { stacks:stack, desc:`战斗拖延使首领攻击提高(${stack}层)` });
      showMonsterFloat(mon, `⏱️狂暴${stack}`, '#fb7185', { variant:'boss' });
      fired++;
    }
    if(fired >= 3) break;
  }
  if(fired && typeof markDirty === 'function') markDirty('hero', 'stage');
}
const DUNGEON_BOSS_WEAKPOINTS = [
  { key:'dragonWing', icon:'🪽', name:'龙翼裂口', match:/龙|暮光|奈法|奥妮克希亚|瓦里奥那|塞拉图斯|龙息|飞龙/, threshold:0.72, hpPct:0.095, durationMs:11500, desc:'击破后使首领短暂硬直并降低攻速;超时会触发灼热俯冲。' },
  { key:'oldGodEye', icon:'👁️', name:'凝视之眼', match:/古神|克苏恩|恩佐斯|尤格|眼|低语|疯狂|梦魇|虚空|腐化/, threshold:0.78, hpPct:0.085, durationMs:10500, desc:'击破后返还资源并打断低语;超时会造成恐惧和易伤。' },
  { key:'bloodHeart', icon:'🫀', name:'鲜血心脏', match:/鲜血|血|吸血|女王|王子|屠夫|献祭|心脏/, threshold:0.66, hpPct:0.10, durationMs:12000, desc:'击破后压制首领吸血;超时会为首领大量回血。' },
  { key:'forgePlate', icon:'🛡️', name:'装甲接缝', match:/钢铁|机械|泰坦|构造|熔炉|护甲|守卫|巨像|机器人|黑石/, threshold:0.74, hpPct:0.11, durationMs:12500, desc:'击破后破甲并移除护盾;超时会重新装甲化。' },
  { key:'necroticPhylactery', icon:'⚱️', name:'命匣裂纹', match:/巫妖|亡|天灾|死亡|骸骨|墓|霜|冰|克尔苏加德|阿尔萨斯/, threshold:0.62, hpPct:0.09, durationMs:12000, desc:'击破后压制亡者召唤;超时会召唤亡魂并施加凋零。' },
  { key:'felAnchor', icon:'🟢', name:'邪能锚点', match:/恶魔|邪能|军团|伊利丹|基尔加丹|阿克蒙德|地狱|末日/, threshold:0.70, hpPct:0.10, durationMs:11000, desc:'击破后让邪能反噬首领;超时会召来恶魔援军。' },
  { key:'stormRod', icon:'⚡', name:'风暴导体', match:/风暴|雷|闪电|诺库德|奥丁|莱杉|电|云|天神/, threshold:0.68, hpPct:0.085, durationMs:10000, desc:'击破后清空风暴充能;超时会释放链雷。' },
  { key:'arcaneFocus', icon:'🔮', name:'奥术焦点', match:/奥术|魔网|法师|符文|星界|群星|魔法|艾利桑德|麦迪文/, threshold:0.76, hpPct:0.09, durationMs:10500, desc:'击破后反制读条并返还资源;超时会加速首领下一次施法。' },
  { key:'royalBanner', icon:'🚩', name:'统御战旗', match:/王|皇帝|领主|女王|议会|酋长|指挥|统御/, threshold:0.82, hpPct:0.10, durationMs:13000, desc:'击破后削弱全场敌人;超时会触发王者号令。' },
  { key:'shadowMask', icon:'🎭', name:'暗影面具', match:/影|暗|镜|幻象|潜行|刺客|幽魂|灵魂|暮光/, threshold:0.58, hpPct:0.085, durationMs:10000, desc:'击破后驱散暗影决斗;超时会让玩家易爆。' },
  { key:'exposedCore', icon:'💠', name:'暴露核心', match:/./, threshold:0.40, hpPct:0.075, durationMs:9500, desc:'通用弱点,击破后获得爆发窗口;超时会让首领小幅狂暴。' },
];
function getDungeonBossWeakpoints(bossData){
  const text = dungeonBossSpectacleText(bossData);
  if(!text.trim()) return [];
  const out = [];
  for(const wp of DUNGEON_BOSS_WEAKPOINTS){
    if(wp.match.test(text)) out.push(wp);
  }
  const generic = DUNGEON_BOSS_WEAKPOINTS.find(w => w.key === 'exposedCore');
  if(generic && !out.some(w => w.key === generic.key)) out.push(generic);
  return out.slice(0, 4);
}
function dungeonBossWeakpointCounter(key){
  const ds = state.dungeonState || state.mythicState;
  if(!ds) return;
  ds.bossWeakpointEvents = (ds.bossWeakpointEvents || 0) + 1;
  if(key){
    if(!ds.bossWeakpointBreakdown) ds.bossWeakpointBreakdown = {};
    ds.bossWeakpointBreakdown[key] = (ds.bossWeakpointBreakdown[key] || 0) + 1;
  }
}
function spawnDungeonBossWeakpoint(mon, wp, now){
  if(!mon || !wp) return null;
  const add = spawnDungeonDirectorAdd(mon, {
    key:'weakpoint:' + wp.key,
    icon:wp.icon,
    name:wp.name,
    hpPct:wp.hpPct || 0.08,
    atkPct:0.08,
    defPct:0.35,
    durationMs:wp.durationMs || 10000
  }, now);
  if(!add) return null;
  add._bossWeakpoint = wp.key;
  add._bossWeakpointName = wp.name;
  add._bossWeakpointReward = { type:wp.key, bossUid:mon._uid };
  add._bossWeakpointExpireAt = add._expiresAt;
  add._expireEffect = null;
  const ds = state.dungeonState || state.mythicState;
  if(ds) ds.bossWeakpointsSpawned = (ds.bossWeakpointsSpawned || 0) + 1;
  dungeonBossWeakpointCounter('spawn:' + wp.key);
  log(`${wp.icon} ${mon.bossName || mon.name} 暴露弱点: ${wp.name}!`, 'bad');
  return add;
}
function resolveDungeonBossWeakpointExpiry(obj, now){
  if(!obj || obj.hp <= 0 || !obj._bossWeakpoint || !obj._bossWeakpointExpireAt || now < obj._bossWeakpointExpireAt) return false;
  const boss = (state.currentMonsters || []).find(x => x && x.hp > 0 && x._uid === obj._summonerId);
  const key = obj._bossWeakpoint;
  if(boss){
    if(key === 'dragonWing'){
      applyHeroDamage(dungeonBossSpectacleDmg(0.045, boss, 1.4), boss, { label:t=>'🪽-' + t, color:'#fb923c', now });
      applyHeroDebuff('burn', 4200, { dps:dungeonBossSpectacleDmg(0.010, boss, 0.25) });
    }else if(key === 'oldGodEye'){
      applyHeroDebuff('fear', 1000);
      applyHeroDebuff('vulnerable', 4200);
    }else if(key === 'bloodHeart'){
      const heal = Math.max(1, Math.floor(boss.hpMax * 0.075));
      boss.hp = Math.min(boss.hpMax, boss.hp + heal);
      showMonsterFloat(boss, '🫀+' + heal, '#fda4af', { variant:'heal' });
    }else if(key === 'forgePlate'){
      boss._arcaneShield = (boss._arcaneShield || 0) + Math.max(1, Math.floor(boss.hpMax * 0.08));
      boss._monsterDrBuffUntil = Math.max(boss._monsterDrBuffUntil || 0, now + 6500);
      boss._monsterDrBuffPct = Math.max(boss._monsterDrBuffPct || 0, 0.28);
      syncMonsterShieldAura(boss);
    }else if(key === 'necroticPhylactery'){
      applyHeroDebuff('decay2', 5600);
      summonMonsterAlly(boss, { summonCount:1, summonTheme:'undead', summonHpPct:0.18, summonAtkPct:0.34, summonDefPct:0.42 }, now);
    }else if(key === 'felAnchor'){
      summonMonsterAlly(boss, { summonCount:1, summonTheme:'demon', summonHpPct:0.18, summonAtkPct:0.38, summonDefPct:0.34 }, now);
      applyHeroDebuff('burn', 5200, { dps:dungeonBossSpectacleDmg(0.011, boss, 0.3) });
    }else if(key === 'stormRod'){
      applyHeroDamage(dungeonBossSpectacleDmg(0.055, boss, 1.8), boss, { label:t=>'⚡-' + t, color:'#67e8f9', now });
      applyHeroDebuff('silence', 1200);
    }else if(key === 'arcaneFocus'){
      boss._trickSpdBuff = Math.max(boss._trickSpdBuff || 0, now + 6000);
      boss._trickSpdPct = Math.max(boss._trickSpdPct || 0, 28);
      if(bossCasting && bossCasting.bossName === boss.bossName) bossCasting.duration = Math.max(700, bossCasting.duration - 450);
    }else if(key === 'royalBanner'){
      for(const m of (state.currentMonsters || [])){
        if(!m || m.hp <= 0) continue;
        m._arcaneShield = (m._arcaneShield || 0) + Math.max(1, Math.floor(m.hpMax * 0.035));
        syncMonsterShieldAura(m);
      }
    }else if(key === 'shadowMask'){
      applyHeroDebuff('brittle', 5500);
    }else{
      boss.atk = Math.floor(boss.atk * 1.04);
      showMonsterFloat(boss, '💠核心稳定', '#fca5a5');
    }
    showMonsterFloat(boss, `${obj._bossWeakpointName || '弱点'}超时`, '#fb7185', { variant:'boss' });
  }
  obj._roomExpired = true;
  obj.hp = 0;
  dungeonBossWeakpointCounter('expired:' + key);
  return true;
}
function applyDungeonBossWeakpointReward(mon){
  if(!mon?._bossWeakpointReward) return false;
  const ds = state.dungeonState || state.mythicState;
  const key = mon._bossWeakpointReward.type;
  const boss = (state.currentMonsters || []).find(x => x && x.hp > 0 && x._uid === mon._bossWeakpointReward.bossUid);
  const now = Date.now();
  const gain = Math.max(8, Math.floor((state.resourceMax || 100) * 0.14));
  state.resource = Math.min(state.resourceMax || 100, (state.resource || 0) + gain);
  if(typeof grantNextSkillCrit === 'function') grantNextSkillCrit(1);
  if(boss){
    if(!boss._bossTacticStacks) boss._bossTacticStacks = {};
    boss.stunUntil = Math.max(boss.stunUntil || 0, now + 900);
    boss.sunderUntil = Math.max(boss.sunderUntil || 0, now + 6000);
    if(key === 'dragonWing'){
      boss._trickSpdBuff = 0;
      boss.atkInterval = Math.min(2200, Math.floor((boss.atkInterval || 1200) * 1.12));
    }else if(key === 'oldGodEye'){
      boss._bossTacticStacks.oldGodWhisper = 0;
    }else if(key === 'bloodHeart'){
      boss.lifeSteal = Math.max(0, (boss.lifeSteal || 0) * 0.55);
      boss._trickLeech = 0;
    }else if(key === 'forgePlate'){
      boss._arcaneShield = 0;
      boss._monsterDrBuffUntil = 0;
      syncMonsterShieldAura(boss);
    }else if(key === 'necroticPhylactery'){
      boss._monsterDrBuffUntil = Math.min(boss._monsterDrBuffUntil || 0, now + 1000);
    }else if(key === 'felAnchor'){
      applyMonsterDot(boss, 'weakpoint:fel', Math.max(1, Math.floor(boss.hpMax * 0.006)), 5000, { icon:'😈', name:'邪能反噬', source:'weakpoint' });
    }else if(key === 'stormRod'){
      boss._bossTacticStacks.stormCharge = 0;
    }else if(key === 'arcaneFocus'){
      if(bossCasting && bossCasting.bossName === boss.bossName){
        hideBossCastBar();
        bossCasting = null;
        log('🔮 奥术焦点反制了首领当前读条!', 'good');
      }
    }else if(key === 'royalBanner'){
      for(const m of (state.currentMonsters || [])){
        if(m && m.hp > 0){
          m._trickAtkBuff = 0;
          showMonsterFloat(m, '🚩溃散', '#bfdbfe');
        }
      }
    }else if(key === 'shadowMask'){
      boss._monsterDrBuffUntil = 0;
    }else{
      boss._monsterDrBuffUntil = 0;
    }
    showMonsterFloat(boss, `${mon._bossWeakpointName || '弱点'}破坏`, '#fde047', { variant:'boss', scale:1.1 });
  }
  if(ds){
    ds.bossWeakpointsBroken = (ds.bossWeakpointsBroken || 0) + 1;
    ds.bossTacticObjectivesBroken = (ds.bossTacticObjectivesBroken || 0) + 1;
  }
  if(boss){
    noteDungeonBossChallenge(boss, 'weakpoint');
    noteDungeonBossChallenge(boss, 'objective');
  }
  dungeonBossWeakpointCounter('broken:' + key);
  log(`${mon._bossWeakpointName || 'Boss弱点'} 被击破: 资源 +${gain},下个技能必暴,首领露出破绽`, 'epic');
  markDirty('hero', 'stage');
  return true;
}
function applyDungeonBossWeakpointMechanics(now){
  if(!(state.mode === 'dungeon' || state.mode === 'mythic')) return;
  for(const obj of (state.currentMonsters || [])){
    if(obj && obj.hp > 0 && obj._bossWeakpoint) resolveDungeonBossWeakpointExpiry(obj, now);
  }
  for(const mon of (state.currentMonsters || [])){
    if(!mon || mon.hp <= 0 || !mon.isBoss) continue;
    const bossData = getMonsterBossData(mon) || { name:mon.bossName || mon.name, emoji:mon.emoji || '👹' };
    const weakpoints = getDungeonBossWeakpoints(bossData);
    if(!weakpoints.length) continue;
    if(!mon._bossWeakpointSeen) mon._bossWeakpointSeen = {};
    const hpFrac = mon.hpMax > 0 ? mon.hp / mon.hpMax : 1;
    for(let i = 0; i < weakpoints.length; i++){
      const wp = weakpoints[i];
      const threshold = Math.max(0.18, (wp.threshold || 0.50) - i * 0.10);
      if(hpFrac <= threshold && !mon._bossWeakpointSeen[wp.key]){
        mon._bossWeakpointSeen[wp.key] = 1;
        spawnDungeonBossWeakpoint(mon, wp, now);
        break;
      }
    }
  }
}
const DUNGEON_BOSS_CHALLENGE_SEALS = [
  { key:'cleanInterrupts', icon:'🦶', name:'精准打断', event:'interrupt', target:1, match:/奥术|法师|魔法|古神|低语|邪能|恶魔|巫妖|符文|议会/, desc:'在本场首领战中成功打断1次可打断读条;高危读条被打断时还会制造短暂破绽。' },
  { key:'weakpointHunter', icon:'💠', name:'弱点猎手', event:'weakpoint', target:1, match:/龙|古神|鲜血|机械|巫妖|恶魔|风暴|奥术|王|影/, desc:'击破1个首领暴露的弱点;弱点通常在血线变化或机制窗口出现。' },
  { key:'addControl', icon:'👥', name:'控场清理', event:'addKill', target:2, match:/召唤|亡|恶魔|虫|瘟疫|议会|军团|血/, desc:'击杀2个首领召唤物或机制援军;优先转火小怪可以阻止献祭、护盾或额外读条。' },
  { key:'shieldBreaker', icon:'💥', name:'破盾专家', event:'shieldBreak', target:1, match:/护盾|奥术|机械|钢铁|泰坦|魔法|符文/, desc:'打破1次首领机制护盾;破盾会返还资源并让首领短暂易伤。' },
  { key:'ritualDenied', icon:'🕯️', name:'仪式否决', event:'objective', target:1, match:/仪式|古神|邪能|奥术|符文|低语|恶魔/, desc:'摧毁1个仪式锚点、符文核心或限时机制目标;未处理通常会强化首领下一次读条。' },
  { key:'swiftKill', icon:'⏱️', name:'速战速决', event:'killFast', target:1, seconds:55, match:/./, desc:'从首领出现开始55秒内击败它;适合爆发、斩杀和资源规划构筑。' },
  { key:'healthyFinish', icon:'❤️', name:'稳健收尾', event:'killHealthy', target:1, hpPct:0.35, match:/./, desc:'击败首领时自身生命不低于35%;需要防御技能、治疗窗口或更干净的机制处理。' },
];
function getDungeonBossChallengeSeals(bossData){
  const text = dungeonBossSpectacleText(bossData);
  if(!text.trim()) return [];
  const out = [];
  for(const ch of DUNGEON_BOSS_CHALLENGE_SEALS){
    if(ch.match.test(text)) out.push(Object.assign({}, ch));
  }
  const byKey = {};
  const unique = [];
  for(const ch of out){
    if(byKey[ch.key]) continue;
    byKey[ch.key] = true;
    unique.push(ch);
  }
  for(const key of ['swiftKill', 'healthyFinish']){
    if(unique.some(ch => ch.key === key)) continue;
    const generic = DUNGEON_BOSS_CHALLENGE_SEALS.find(ch => ch.key === key);
    if(generic) unique.push(Object.assign({}, generic));
  }
  return unique.slice(0, 4);
}
function applyDungeonBossChallengesOnSpawn(mon, bossData, dg, ds){
  if(!mon || !mon.isBoss || !bossData) return;
  const challenges = getDungeonBossChallengeSeals(bossData);
  if(!challenges.length) return;
  mon._bossChallenges = challenges.map(ch => Object.assign({}, ch, { progress:0, completed:false, failed:false, startedAt:Date.now() }));
  if(ds){
    ds.bossChallengesStarted = (ds.bossChallengesStarted || 0) + mon._bossChallenges.length;
    ds.bossChallengeSeals = ds.bossChallengeSeals || {};
    for(const ch of mon._bossChallenges){
      const key = ch.key || ch.name;
      if(!key) continue;
      if(!ds.bossChallengeSeals[key]){
        ds.bossChallengeSeals[key] = {
          key,
          name:ch.name,
          icon:ch.icon,
          desc:ch.desc,
          event:ch.event,
          target:ch.target,
          seconds:ch.seconds,
          hpPct:ch.hpPct,
          started:0,
          completed:0,
        };
      }
      ds.bossChallengeSeals[key].started = (ds.bossChallengeSeals[key].started || 0) + 1;
    }
  }
  showMonsterFloat(mon, `🏅挑战×${mon._bossChallenges.length}`, '#facc15', { variant:'boss', scale:1.04 });
}
function dungeonBossChallengeOwner(unit){
  if(!unit) return null;
  if(unit.isBoss) return unit;
  if(unit._summonerId){
    return (state.currentMonsters || []).find(x => x && x.hp > 0 && x.isBoss && x._uid === unit._summonerId) || null;
  }
  return null;
}
function completeDungeonBossChallenge(mon, ch, reason){
  if(!mon || !ch || ch.completed || ch.failed) return false;
  ch.completed = true;
  ch.completedAt = Date.now();
  ch.reason = reason || ch.name;
  const ds = state.dungeonState || state.mythicState;
  if(ds){
    ds.bossChallengesCompleted = (ds.bossChallengesCompleted || 0) + 1;
    const key = ch.key || ch.name;
    ds.bossChallengeSeals = ds.bossChallengeSeals || {};
    if(key){
      if(!ds.bossChallengeSeals[key]){
        ds.bossChallengeSeals[key] = {
          key,
          name:ch.name,
          icon:ch.icon,
          desc:ch.desc,
          event:ch.event,
          target:ch.target,
          seconds:ch.seconds,
          hpPct:ch.hpPct,
          started:0,
          completed:0,
        };
      }
      ds.bossChallengeSeals[key].completed = (ds.bossChallengeSeals[key].completed || 0) + 1;
    }
  }
  showMonsterFloat(mon, `🏅${ch.name}`, '#facc15', { variant:'boss', scale:1.08 });
  log(`🏅 Boss挑战完成: ${mon.bossName || mon.name} - ${ch.name}`, 'epic');
  return true;
}
function noteDungeonBossChallenge(unit, event, count){
  const mon = dungeonBossChallengeOwner(unit);
  if(!mon || !mon._bossChallenges?.length) return;
  const amount = Math.max(1, count || 1);
  for(const ch of mon._bossChallenges){
    if(ch.completed || ch.failed || ch.event !== event) continue;
    ch.progress = Math.min(ch.target || 1, (ch.progress || 0) + amount);
    if(ch.progress >= (ch.target || 1)) completeDungeonBossChallenge(mon, ch, event);
  }
}
function finalizeDungeonBossChallenges(mon, councilStillFighting){
  if(!mon || !mon.isBoss || councilStillFighting || !mon._bossChallenges?.length) return;
  const now = Date.now();
  for(const ch of mon._bossChallenges){
    if(ch.completed || ch.failed) continue;
    if(ch.event === 'killFast'){
      const elapsed = now - (mon._bossTacticStartedAt || mon._spawnAt || now);
      if(elapsed <= (ch.seconds || 55) * 1000) completeDungeonBossChallenge(mon, ch, 'killFast');
      else ch.failed = true;
    }else if(ch.event === 'killHealthy'){
      if((state.hp || 0) >= (state.hero.hpMax || 1) * (ch.hpPct || 0.35)) completeDungeonBossChallenge(mon, ch, 'killHealthy');
      else ch.failed = true;
    }
  }
  const completed = mon._bossChallenges.filter(ch => ch.completed).length;
  if(completed <= 0) return;
  const ds = state.dungeonState || state.mythicState;
  const gold = Math.max(1, Math.floor((mon.goldReward || 1) * completed * 0.08));
  const honor = completed * (mon._isRaid ? 4 : 2);
  const gems = completed >= 3 ? 1 : (Math.random() < completed * 0.18 ? 1 : 0);
  state.gold += gold;
  state.honor += honor;
  if(gems > 0) state.gem += gems;
  if(ds){
    ds.bossChallengeBonusGold = (ds.bossChallengeBonusGold || 0) + gold;
    ds.bossChallengeBonusHonor = (ds.bossChallengeBonusHonor || 0) + honor;
    ds.bossChallengeBonusGems = (ds.bossChallengeBonusGems || 0) + gems;
  }
  log(`🏅 Boss挑战奖励: +${gold}💰 +${honor}荣誉${gems ? ' +' + gems + '💎' : ''}`, 'legend');
}
const DUNGEON_BOSS_GRAND_THEMES = [
  { key:'dragon', icon:'🐉', name:'龙裔', color:'#fb923c', match:/龙|暮光|奈法|奥妮克希亚|瓦里奥那|塞拉图斯|龙息|飞龙/, desc:'龙裔威压改变战场节奏。' },
  { key:'oldgod', icon:'👁️', name:'古神', color:'#c084fc', match:/古神|克苏恩|恩佐斯|尤格|眼|低语|疯狂|梦魇|虚空|腐化/, desc:'古神低语侵蚀心智。' },
  { key:'blood', icon:'🩸', name:'鲜血', color:'#fda4af', match:/鲜血|血|吸血|女王|王子|屠夫|献祭|心脏/, desc:'鲜血仪式会转化伤害与治疗。' },
  { key:'forge', icon:'⚙️', name:'熔炉', color:'#93c5fd', match:/钢铁|机械|泰坦|构造|熔炉|护甲|守卫|巨像|机器人|黑石/, desc:'熔炉协议滚动强化首领。' },
  { key:'death', icon:'☠️', name:'亡寒', color:'#d8b4fe', match:/巫妖|亡|天灾|死亡|骸骨|墓|霜|冰|克尔苏加德|阿尔萨斯/, desc:'亡寒魔法压制恢复。' },
  { key:'fel', icon:'😈', name:'邪能', color:'#fb923c', match:/恶魔|邪能|军团|伊利丹|基尔加丹|阿克蒙德|地狱|末日/, desc:'邪能契约召来援军。' },
  { key:'storm', icon:'⚡', name:'风暴', color:'#67e8f9', match:/风暴|雷|闪电|诺库德|奥丁|莱杉|电|云|天神/, desc:'风暴能量会连锁爆发。' },
  { key:'arcane', icon:'🔮', name:'奥术', color:'#a78bfa', match:/奥术|魔网|法师|符文|星界|群星|魔法|艾利桑德|麦迪文/, desc:'奥术矩阵干扰资源。' },
  { key:'shadow', icon:'🪞', name:'暗影', color:'#f0abfc', match:/影|暗|镜|幻象|潜行|刺客|幽魂|灵魂|暮光/, desc:'暗影幻象制造错误窗口。' },
  { key:'royal', icon:'👑', name:'统御', color:'#fde68a', match:/王|皇帝|领主|女王|议会|酋长|指挥|统御/, desc:'统御号令会强化全场。' },
  { key:'plague', icon:'🦠', name:'瘟疫', color:'#a3e635', match:/毒|瘟疫|腐|虫|蛛|螳螂|软泥|孢子|感染/, desc:'瘟疫会持续扩散。' },
  { key:'flame', icon:'🌋', name:'熔火', color:'#f97316', match:/火|炎|熔|岩浆|拉格纳罗斯|凤凰|燃烧|烈焰|灰烬/, desc:'熔火脉冲压迫生命线。' },
  { key:'tidal', icon:'🌊', name:'深潮', color:'#38bdf8', match:/水|海|潮|娜迦|鱼|深渊|潮汐|水元素/, desc:'深潮会拖慢行动。' },
  { key:'earth', icon:'⛰️', name:'裂地', color:'#d6d3d1', match:/石|土|山|地|岩|元素|巨人|裂地|地震/, desc:'裂地冲击破坏节奏。' },
  { key:'beast', icon:'🐾', name:'猎群', color:'#fbbf24', match:/兽|狼|熊|虎|豹|猎犬|猎群|野性|荒野/, desc:'猎群会压迫目标。' },
  { key:'holy', icon:'✨', name:'圣光', color:'#fde68a', match:/圣|光|天使|守护|审判|神圣|净化/, desc:'圣光会保护首领。' },
  { key:'void', icon:'🕳️', name:'虚空', color:'#c4b5fd', match:/虚空|裂隙|以太|深渊|空间|扭曲/, desc:'虚空会撕开战场。' },
  { key:'venom', icon:'🐍', name:'剧毒', color:'#86efac', match:/毒|蛇|蛛|蝎|酸|腐液|毒牙/, desc:'剧毒会叠加持续伤害。' },
  { key:'time', icon:'⏳', name:'时序', color:'#67e8f9', match:/时|时间|永恒|青铜|沙漏|回响/, desc:'时序会扰动冷却和读条。' },
  { key:'generic', icon:'🎭', name:'霸主', color:'#f9a8d4', match:/./, desc:'霸主威压提供通用首领机制。' },
];
const DUNGEON_BOSS_GRAND_FORMS = [
  { key:'pulse', name:'脉冲', cd:12000, effect:'pulse', desc:'周期造成主题伤害。' },
  { key:'bulwark', name:'壁垒', cd:16000, effect:'shield', desc:'为首领或全场敌人附加护盾。' },
  { key:'edict', name:'禁令', cd:18000, effect:'debuff', desc:'施加控制或易伤类减益。' },
  { key:'summon', name:'召唤', cd:21000, effect:'summon', desc:'召唤主题援军加入战斗。' },
  { key:'siphon', name:'虹吸', cd:17000, effect:'drain', desc:'燃烧资源并治疗首领。' },
  { key:'brand', name:'点名', cd:19000, effect:'brand', desc:'给玩家打上危险标记。' },
  { key:'overload', name:'过载', cd:22000, effect:'enrage', desc:'短时间提高首领输出。' },
  { key:'fracture', name:'裂隙', cd:24000, effect:'objective', desc:'生成可击破机制目标。' },
  { key:'counter', name:'反制', cd:20000, effect:'counter', desc:'干扰玩家施法和资源节奏。' },
  { key:'cataclysm', name:'灾变', cd:28000, effect:'cataclysm', desc:'长间隔高压爆发。' },
];
const DUNGEON_BOSS_GRAND_MECHANIC_CATALOG = DUNGEON_BOSS_GRAND_THEMES.flatMap((theme, ti) =>
  DUNGEON_BOSS_GRAND_FORMS.map((form, fi) => ({
    key:`grand:${theme.key}:${form.key}`,
    icon:theme.icon,
    name:`${theme.name}${form.name}`,
    theme:theme.key,
    form:form.key,
    effect:form.effect,
    color:theme.color,
    match:theme.match,
    cd:form.cd + ((ti + fi) % 4) * 900,
    desc:`${theme.desc}${form.desc}`
  }))
);
function getDungeonBossGrandMechanics(bossData, limit){
  const text = dungeonBossSpectacleText(bossData);
  if(!text.trim()) return [];
  let pool = DUNGEON_BOSS_GRAND_MECHANIC_CATALOG.filter(m => m.match.test(text));
  if(!pool.length) pool = DUNGEON_BOSS_GRAND_MECHANIC_CATALOG.filter(m => m.theme === 'generic');
  const seedText = bossData?.name || text;
  const seed = Math.abs(String(seedText).split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0));
  pool = pool.slice().sort((a, b) => {
    const av = (a.key.length * 31 + seed + a.name.charCodeAt(0)) % 997;
    const bv = (b.key.length * 31 + seed + b.name.charCodeAt(0)) % 997;
    return av - bv;
  });
  return pool.slice(0, limit || 6).map(m => Object.assign({}, m));
}
function dungeonBossGrandCounter(key){
  const ds = state.dungeonState || state.mythicState;
  if(!ds) return;
  ds.bossGrandMechanicsTriggered = (ds.bossGrandMechanicsTriggered || 0) + 1;
  if(key){
    if(!ds.bossGrandMechanicBreakdown) ds.bossGrandMechanicBreakdown = {};
    ds.bossGrandMechanicBreakdown[key] = (ds.bossGrandMechanicBreakdown[key] || 0) + 1;
  }
}
function applyDungeonBossGrandMechanicsOnSpawn(mon, bossData, dg, ds){
  if(!mon || !mon.isBoss || !bossData) return;
  const mechanics = getDungeonBossGrandMechanics(bossData, 6);
  if(!mechanics.length) return;
  mon._bossGrandMechanics = mechanics;
  mon._bossGrandLast = {};
  for(const mech of mechanics.slice(0, 4)){
    setMonsterTrickAura(mon, 'bossGrand:' + mech.key, { name:mech.name, icon:mech.icon, desc:mech.desc }, 0, { desc:mech.desc });
  }
  if(ds) ds.bossGrandMechanicsAssigned = (ds.bossGrandMechanicsAssigned || 0) + mechanics.length;
}
function grandSummonTheme(mech){
  if(['dragon','flame'].includes(mech.theme)) return 'fire';
  if(['death'].includes(mech.theme)) return 'undead';
  if(['fel'].includes(mech.theme)) return 'demon';
  if(['storm','earth','tidal','arcane'].includes(mech.theme)) return 'elemental';
  if(['plague','venom','beast'].includes(mech.theme)) return 'beast';
  if(['oldgod','void','shadow'].includes(mech.theme)) return 'void';
  return 'soldier';
}
function triggerDungeonBossGrandMechanic(mon, mech, now){
  if(!mon || mon.hp <= 0 || !mech) return false;
  const color = mech.color || '#f9a8d4';
  dungeonBossGrandCounter(mech.key);
  if(mech.effect === 'pulse'){
    applyHeroDamage(dungeonBossSpectacleDmg(0.030, mon, 1.0), mon, { label:t=>mech.icon + '-' + t, color, now });
  }else if(mech.effect === 'shield'){
    const targets = Math.random() < 0.45 ? (state.currentMonsters || []).filter(x => x && x.hp > 0) : [mon];
    for(const t of targets){
      t._arcaneShield = (t._arcaneShield || 0) + Math.max(1, Math.floor(t.hpMax * 0.035));
      syncMonsterShieldAura(t);
      showMonsterFloat(t, mech.icon + '壁垒', color);
    }
  }else if(mech.effect === 'debuff'){
    const debuffs = ['vulnerable','weaken','chill','cripple','decay'];
    applyHeroDebuff(debuffs[(mech.key.length + now) % debuffs.length], 4200);
  }else if(mech.effect === 'summon'){
    summonMonsterAlly(mon, { summonCount:1, summonTheme:grandSummonTheme(mech), summonHpPct:0.16, summonAtkPct:0.34, summonDefPct:0.36 }, now);
  }else if(mech.effect === 'drain'){
    const drain = Math.min(state.resource || 0, Math.floor((state.resourceMax || 100) * 0.10));
    state.resource = Math.max(0, (state.resource || 0) - drain);
    const heal = Math.max(1, Math.floor(mon.hpMax * 0.018 + drain * 2));
    mon.hp = Math.min(mon.hpMax, mon.hp + heal);
    showMonsterFloat(mon, mech.icon + '+' + heal, color, { variant:'heal' });
  }else if(mech.effect === 'brand'){
    applyHeroDebuff('brittle', 4600);
    applyHeroDamage(dungeonBossSpectacleDmg(0.022, mon, 0.8), mon, { label:t=>mech.icon + '-' + t, color, now });
  }else if(mech.effect === 'enrage'){
    mon._trickAtkBuff = Math.max(mon._trickAtkBuff || 0, now + 6000);
    mon._trickAtkPct = Math.max(mon._trickAtkPct || 0, 22);
    mon._trickSpdBuff = Math.max(mon._trickSpdBuff || 0, now + 6000);
    mon._trickSpdPct = Math.max(mon._trickSpdPct || 0, 18);
    showMonsterFloat(mon, mech.icon + '过载', color, { variant:'boss' });
  }else if(mech.effect === 'objective'){
    const add = spawnDungeonDirectorAdd(mon, { key:'grand:' + mech.key, icon:mech.icon, name:mech.name + '核心', hpPct:0.085, atkPct:0.08, defPct:0.36, durationMs:9000 }, now);
    if(add){
      add._bossTacticReward = { type:'arcaneRune' };
      add._grandMechanicObjective = mech.key;
    }
  }else if(mech.effect === 'counter'){
    if(bossCasting && bossCasting.bossName === mon.bossName) bossCasting.duration = Math.max(850, bossCasting.duration - 300);
    applyHeroDebuff('silence', 900);
    const drain = Math.min(state.resource || 0, Math.floor((state.resourceMax || 100) * 0.07));
    state.resource = Math.max(0, (state.resource || 0) - drain);
  }else if(mech.effect === 'cataclysm'){
    applyHeroDamage(dungeonBossSpectacleDmg(0.052, mon, 1.8), mon, { label:t=>mech.icon + '-' + t, color, now, variant:'boss' });
    applyHeroDebuff(mech.theme === 'death' ? 'decay2' : 'burn', 5200, { dps:dungeonBossSpectacleDmg(0.010, mon, 0.3) });
  }
  showMonsterFloat(mon, `${mech.icon}${mech.name}`, color, { variant:'boss', scale:1.04 });
  showBossPhaseFx(mon, mech.name, { icon:mech.icon || '🎭', desc:mech.desc || '', type:'grand', danger:['cataclysm','brand','pulse','counter'].includes(mech.effect), school:mech.theme === 'fire' || mech.theme === 'flame' || mech.theme === 'dragon' ? 'fire' : mech.theme === 'storm' || mech.theme === 'tidal' ? 'nature' : mech.theme === 'death' || mech.theme === 'void' || mech.theme === 'shadow' ? 'shadow' : '' });
  log(`${mech.icon} ${mon.bossName || mon.name} 触发扩展Boss机制: ${mech.name}`, 'bad');
  if(typeof markDirty === 'function') markDirty('hero', 'stage');
  return true;
}
function applyDungeonBossGrandMechanics(now){
  if(!(state.mode === 'dungeon' || state.mode === 'mythic')) return;
  let fired = 0;
  for(const mon of (state.currentMonsters || [])){
    if(!mon || mon.hp <= 0 || !mon.isBoss || !mon._bossGrandMechanics?.length) continue;
    if(!mon._bossGrandLast) mon._bossGrandLast = {};
    for(const mech of mon._bossGrandMechanics){
      const cd = Math.max(9000, mech.cd || 16000);
      if(!mon._bossGrandLast[mech.key]) mon._bossGrandLast[mech.key] = (mon._spawnAt || now) + 5000 - cd;
      if(now - mon._bossGrandLast[mech.key] < cd) continue;
      mon._bossGrandLast[mech.key] = now;
      triggerDungeonBossGrandMechanic(mon, mech, now);
      fired++;
      break;
    }
    if(fired >= 2) break;
  }
}
function dungeonRoomCounter(ds, key){
  if(!ds) return;
  ds.roomEvents = (ds.roomEvents || 0) + 1;
  if(key){
    if(!ds.roomEventBreakdown) ds.roomEventBreakdown = {};
    ds.roomEventBreakdown[key] = (ds.roomEventBreakdown[key] || 0) + 1;
  }
}
function getDungeonRoomMod(ds, key){
  const room = (ds?.combatRooms || []).find(r => r && r.key === key);
  return room ? (room.mod || {}) : null;
}
function spawnDungeonRoomUnit(base, cfg, now){
  if(!base || !cfg) return null;
  const add = makeMonster((cfg.icon || '🎲') + (cfg.name || '房间目标'), Math.max(1, (base.lvl || 1) - (cfg.lvlOffset || 1)), false, cfg.rarity || 'rare');
  add.hpMax = Math.max(20, Math.floor((base.hpMax || 100) * (cfg.hpPct || 0.22)));
  add.hp = add.hpMax;
  add.atk = Math.max(1, Math.floor((base.atk || 1) * (cfg.atkPct || 0.42)));
  add.def = Math.max(0, Math.floor((base.def || 0) * (cfg.defPct || 0.45)));
  add.baseGold = cfg.goldReward || 0;
  add.baseXp = cfg.xpReward || 0;
  add.goldReward = cfg.goldReward || 0;
  add.honorReward = cfg.honorReward || 0;
  add.dropRate = cfg.dropRate || 0;
  add.gemChance = cfg.gemChance || 0;
  add.maxRarity = cfg.maxRarity || 'common';
  add._uid = monUidSeq++;
  add._dots = {};
  add._dotLegacyImported = true;
  add._lastDotTick = 0;
  add._summoned = true;
  add._dungeonAdd = true;
  add._roomAdd = cfg.roomKey || cfg.key || true;
  add._roomObjective = cfg.objective || null;
  add._roomExpireEffect = cfg.expireEffect || null;
  add._roomReward = cfg.reward || null;
  add._summonerId = base._uid;
  add._summonerName = base.bossName || base.name || '敌人';
  add._summonerIsBoss = !!base.isBoss;
  add._spawnAt = now;
  add._expiresAt = cfg.durationMs ? now + cfg.durationMs : 0;
  add._monSkills = cfg.skills || [];
  add._monSkill = add._monSkills[0] || null;
  add._monSupportSkills = cfg.supportSkills || [];
  add._supportSkillCooldowns = {};
  add._lastSkill = now - rng(800, 2400);
  add._lastSupportSkill = now - rng(1200, 3600);
  add._lastAtk = now - rng(0, 900);
  state.currentMonsters.push(add);
  if(cfg.announce !== false) showMonsterFloat(add, (cfg.icon || '🎲') + (cfg.name || '房间目标'), cfg.color || '#f9a8d4', { variant:'boss', scale:1.05 });
  return add;
}
function applyDungeonCombatRoomSpawn(ds, dg, primary, isBoss, now){
  if(state.mode !== 'dungeon' || !ds?.combatRooms?.length || !primary) return;
  const waveKey = `roomSpawn:${ds.wave}`;
  if(ds[waveKey]) return;
  ds[waveKey] = 1;
  ds._roomWaveStartedAt = now;
  for(const room of ds.combatRooms){
    const mod = room.mod || {};
    if(mod.openerHasteMs){
      for(const m of (state.currentMonsters || [])){
        if(!m || m.hp <= 0) continue;
        m._trickSpdBuff = Math.max(m._trickSpdBuff || 0, now + mod.openerHasteMs);
        m._trickSpdPct = Math.max(m._trickSpdPct || 0, Math.round((mod.openerHastePct || 0.2) * 100));
        setMonsterTrickAura(m, 'roomOpener', { name:room.name, icon:room.icon, desc:'房间开场攻速提高' }, m._trickSpdBuff);
      }
    }
    if(!isBoss && mod.ambushChance && Math.random() < mod.ambushChance){
      spawnDungeonRoomUnit(primary, { roomKey:room.key, icon:'🗡️', name:'伏击刺客', hpPct:0.46, atkPct:0.72, defPct:0.42, skills:pickMonSkills('暗影刺客', null, primary.lvl || 1, 1), color:'#f0abfc' }, now);
      dungeonRoomCounter(ds, 'ambush');
      log(`🗡️ ${room.name}: 伏击刺客从侧翼加入战斗`, 'bad');
    }
    if(!isBoss && mod.shooterChance && Math.random() < mod.shooterChance){
      spawnDungeonRoomUnit(primary, { roomKey:room.key, icon:'🏹', name:'攻城射手', hpPct:0.38, atkPct:0.62, defPct:0.34, skills:pickMonSkills('攻城射手', null, primary.lvl || 1, 1), color:'#fdba74' }, now);
      dungeonRoomCounter(ds, 'shooter');
      log(`🏹 ${room.name}: 攻城射手占据高台`, 'bad');
    }
    if(mod.treasureEvery && ds.wave % mod.treasureEvery === 0){
      const guard = spawnDungeonRoomUnit(primary, { roomKey:room.key, icon:'🎁', name:'宝箱守卫', hpPct:isBoss?0.18:0.62, atkPct:0.58, defPct:0.80, reward:{type:'treasure', goldPct:mod.bonusGoldPct || 0.15}, goldReward:Math.max(1, Math.floor((primary.goldReward || 1) * 0.25)), color:'#fcd34d' }, now);
      if(guard){
        for(const m of (state.currentMonsters || [])){
          if(!m || m === guard || m.hp <= 0) continue;
          m._arcaneShield = (m._arcaneShield || 0) + Math.max(1, Math.floor(m.hpMax * (mod.guardShieldPct || 0.035)));
          syncMonsterShieldAura(m);
        }
        dungeonRoomCounter(ds, 'treasureGuard');
        log(`🎁 ${room.name}: 宝箱守卫保护了战利品`, 'bad');
      }
    }
    if(isBoss && mod.altarBoss){
      spawnDungeonRoomUnit(primary, { roomKey:room.key, objective:'altar', icon:'🩸', name:'鲜血祭坛', hpPct:0.12, atkPct:0.12, defPct:0.55, durationMs:mod.altarDurationMs || 18000, reward:{type:'altar'}, color:'#fda4af' }, now);
      dungeonRoomCounter(ds, 'bloodAltar');
      log(`🩸 ${room.name}: 鲜血祭坛开始为首领蓄能`, 'bad');
    }
  }
  if(typeof markDirty === 'function') markDirty('stage');
}
function resolveDungeonRoomObjectiveExpiry(obj, ds, now){
  if(!obj || obj.hp <= 0 || !obj._roomObjective || !obj._expiresAt || now < obj._expiresAt) return false;
  const living = (state.currentMonsters || []).filter(x => x && x.hp > 0 && x !== obj);
  if(obj._roomExpireEffect === 'relic'){
    for(const m of living){
      m._arcaneShield = (m._arcaneShield || 0) + Math.max(1, Math.floor(m.hpMax * 0.045));
      m._trickAtkBuff = Math.max(m._trickAtkBuff || 0, now + 6000);
      m._trickAtkPct = Math.max(m._trickAtkPct || 0, 25);
      syncMonsterShieldAura(m);
      showMonsterFloat(m, '🔮失控', '#c4b5fd');
    }
    log('🔮 失控圣物爆发,敌人获得护盾和攻击强化', 'bad');
  }else if(obj._roomExpireEffect === 'portal'){
    const base = living.find(x => x.isBoss) || living[0];
    if(base){
      spawnDungeonRoomUnit(base, { roomKey:'unstablePortal', icon:'🌀', name:'传送援军', hpPct:0.34, atkPct:0.52, defPct:0.36, skills:pickMonSkills('传送援军', null, base.lvl || 1, 1), color:'#93c5fd' }, now);
      log('🌀 传送门稳定成形,额外援军抵达', 'bad');
    }
  }else if(obj._roomExpireEffect === 'illusion'){
    for(const m of living.filter(x => x.isBoss)){
      m._monsterDrBuffUntil = Math.max(m._monsterDrBuffUntil || 0, now + 4200);
      m._monsterDrBuffPct = Math.max(m._monsterDrBuffPct || 0, 0.18);
    }
  }
  obj._roomExpired = true;
  obj.hp = 0;
  dungeonRoomCounter(ds, `${obj._roomObjective}:expired`);
  return true;
}
function applyDungeonCombatRoomEffects(ds, mon, now){
  if(state.mode !== 'dungeon' || !ds?.combatRooms?.length || !mon) return;
  const beforeEvents = ds.roomEvents || 0;
  for(const obj of (state.currentMonsters || [])){
    if(obj && obj.hp > 0 && obj._roomObjective) resolveDungeonRoomObjectiveExpiry(obj, ds, now);
  }
  for(const room of ds.combatRooms){
    const mod = room.mod || {};
    const prefix = `room:${room.key}`;
    if(mod.flameTickMs && now - (ds[`${prefix}:flame`] || 0) > mod.flameTickMs){
      ds[`${prefix}:flame`] = now;
      const dmg = Math.max(1, Math.floor((state.hero.hpMax || 1) * (mod.flameDamagePct || 0.04)));
      applyHeroDamage(dmg, mon, { label:t=>'🔥-' + t, color:'#fb923c', now });
      applyHeroDebuff('burn', mod.burnMs || 3500, { dps:Math.max(1, Math.floor((state.hero.hpMax || 1) * (mod.burnDpsPct || 0.01))) });
      dungeonRoomCounter(ds, 'flameJets');
    }
    if(mod.relicTickMs && now - (ds[`${prefix}:relic`] || 0) > mod.relicTickMs){
      const aliveRelic = (state.currentMonsters || []).some(x => x && x.hp > 0 && x._roomObjective === 'relic');
      if(!aliveRelic){
        ds[`${prefix}:relic`] = now;
        spawnDungeonRoomUnit(mon, { roomKey:room.key, objective:'relic', expireEffect:'relic', icon:'🔮', name:'失控圣物', hpPct:0.10, atkPct:0.10, defPct:0.42, durationMs:mod.relicDurationMs || 9500, reward:{type:'relic'}, color:'#c4b5fd' }, now);
        dungeonRoomCounter(ds, 'relicSpawn');
        log('🔮 失控圣物出现: 击破可获得资源和必暴,超时会强化敌人', 'bad');
      }
    }
    if(mod.altarTickMs && now - (ds[`${prefix}:altar`] || 0) > mod.altarTickMs){
      const altarAlive = (state.currentMonsters || []).some(x => x && x.hp > 0 && x._roomObjective === 'altar');
      if(altarAlive){
        ds[`${prefix}:altar`] = now;
        for(const m of (state.currentMonsters || [])){
          if(!m || m.hp <= 0 || m._roomObjective) continue;
          const heal = Math.max(1, Math.floor(m.hpMax * (mod.altarHealPct || 0.04)));
          m.hp = Math.min(m.hpMax, m.hp + heal);
          showMonsterFloat(m, '🩸+' + heal, '#fda4af', { variant:'heal' });
        }
        dungeonRoomCounter(ds, 'altarHeal');
      }
    }
    if(mod.stormTickMs && now - (ds[`${prefix}:storm`] || 0) > mod.stormTickMs){
      ds[`${prefix}:storm`] = now;
      applyHeroDamage(Math.max(1, Math.floor((state.hero.hpMax || 1) * (mod.stormDamagePct || 0.04))), mon, { label:t=>'⚡-' + t, color:'#67e8f9', now });
      if((state.resource || 0) > (state.resourceMax || 100) * 0.45){
        const drain = Math.min(state.resource || 0, Math.floor((state.resourceMax || 100) * (mod.drainPct || 0.12)));
        state.resource = Math.max(0, (state.resource || 0) - drain);
        applyHeroDebuff('silence', mod.silenceMs || 1000);
        showFloat($('hero-emoji'), '⚡-' + drain, '#67e8f9', { variant:'status' });
      }
      dungeonRoomCounter(ds, 'stormConduit');
    }
    if(mod.frostTickMs && now - (ds[`${prefix}:frost`] || 0) > mod.frostTickMs){
      ds[`${prefix}:frost`] = now;
      applyHeroDebuff('chill', mod.chillMs || 5000);
      showFloat($('hero-emoji'), '🧊锁链', '#93c5fd', { variant:'status' });
      for(const m of (state.currentMonsters || [])){
        if(!m || m.hp <= 0) continue;
        m._arcaneShield = (m._arcaneShield || 0) + Math.max(1, Math.floor(m.hpMax * (mod.shieldPct || 0.025)));
        syncMonsterShieldAura(m);
      }
      dungeonRoomCounter(ds, 'frostLocks');
    }
    if(mod.mazeTickMs && now - (ds[`${prefix}:maze`] || 0) > mod.mazeTickMs){
      ds[`${prefix}:maze`] = now;
      spawnDungeonRoomUnit(mon, { roomKey:room.key, objective:'illusion', expireEffect:'illusion', icon:'🪞', name:'迷宫幻影', hpPct:0.13, atkPct:0.36, defPct:0.30, durationMs:mod.illusionDurationMs || 12000, color:'#f0abfc' }, now);
      if(Math.random() < 0.42) applyHeroDebuff('fear', mod.fearMs || 900);
      else applyHeroDebuff('vulnerable', mod.vulnerableMs || 4200);
      dungeonRoomCounter(ds, 'shadowMaze');
      log('🪞 暗影迷宫扭曲了战场,幻影加入战斗', 'bad');
    }
    if(mod.arrowTickMs && now - (ds[`${prefix}:arrow`] || 0) > mod.arrowTickMs){
      ds[`${prefix}:arrow`] = now;
      applyHeroDamage(Math.max(1, Math.floor((state.hero.hpMax || 1) * (mod.arrowDamagePct || 0.035))), mon, { label:t=>'🏹-' + t, color:'#fdba74', now });
      dungeonRoomCounter(ds, 'siegeArrows');
    }
    if(mod.portalTickMs && now - (ds[`${prefix}:portal`] || 0) > mod.portalTickMs){
      const alivePortal = (state.currentMonsters || []).some(x => x && x.hp > 0 && x._roomObjective === 'portal');
      if(!alivePortal){
        ds[`${prefix}:portal`] = now;
        spawnDungeonRoomUnit(mon, { roomKey:room.key, objective:'portal', expireEffect:'portal', icon:'🌀', name:'不稳定传送门', hpPct:0.11, atkPct:0.08, defPct:0.35, durationMs:mod.portalDurationMs || 10000, reward:{type:'portal'}, color:'#93c5fd' }, now);
        if(mod.bossCastJitter && mon.isBoss && bossCasting) bossCasting.duration = Math.max(800, bossCasting.duration - 350);
        dungeonRoomCounter(ds, 'portalSpawn');
        log('🌀 不稳定传送门打开,限时击破可阻止援军', 'bad');
      }
    }
  }
  if((ds.roomEvents || 0) !== beforeEvents && typeof markDirty === 'function') markDirty('hero', 'stage');
}
function handleCouncilMemberDeath(mon, hasLivingMembers){
  if(!mon?._councilGroupKey) return;
  const ds = state.dungeonState || state.mythicState;
  if(ds) ds.councilMembersDefeated = (ds.councilMembersDefeated || 0) + 1;
  const survivors = (state.currentMonsters || []).filter(x => x && x !== mon && x.hp > 0 && x._councilGroupKey === mon._councilGroupKey);
  if(!survivors.length) return;
  for(const s of survivors){
    s.atk = Math.floor(s.atk * 1.08);
    s.def = Math.floor(s.def * 1.04);
    s._councilVengeance = (s._councilVengeance || 0) + 1;
    showMonsterFloat(s, `⚖️复仇${s._councilVengeance}`, '#fb7185', { variant:'boss', scale:1.05 });
  }
  log(`⚖️ ${mon._councilGroupName} 成员倒下,其余首领进入复仇状态`, 'bad');
  if(hasLivingMembers && typeof markDirty === 'function') markDirty('stage');
}
/* 破甲(sunder)现在实际表现为易伤:护甲在当前公式里收益很低,直接增伤更清晰。 */
const MONSTER_SUNDER_TAKEN_MULT = 1.18;
const MONSTER_SUNDER_BOSS_TAKEN_MULT = 1.25;
