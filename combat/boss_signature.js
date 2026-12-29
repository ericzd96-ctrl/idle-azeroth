/* combat/boss_signature.js — 最终首领招牌机制 */

/* ---------- 副本/大秘境最终Boss招牌机制 ----------
   30个副本的最终Boss按序轮转四种机制, 让"打谁"变成"该怎么打谁":
   enrage 软狂暴 / mines 地雷阵 / brood 召唤眷属 / phase 双阶段 */
const BOSS_SIG_ROTATION = ['enrage','mines','brood','phase'];
const BOSS_SIG_MECH_META = {
  enrage: { icon:'🔥', name:'狂暴之心', desc:'战斗超过45秒后, Boss攻击力每8秒递增6%。速战速决!' },
  mines:  { icon:'💣', name:'地雷阵',   desc:'Boss会在战斗区布下红圈地雷, 点击红圈拆除, 踩爆会受伤。' },
  brood:  { icon:'🥚', name:'召唤眷属', desc:'Boss血量降至70%和40%时召唤援军。' },
  phase:  { icon:'😤', name:'双阶段',   desc:'Boss血量降至50%时进入狂怒阶段: 攻击提升且技能更凶。' },
};
function dungeonSigMechKey(dgKey){
  const i = DUNGEONS.findIndex(d => d.key === dgKey);
  return BOSS_SIG_ROTATION[((i % BOSS_SIG_ROTATION.length) + BOSS_SIG_ROTATION.length) % BOSS_SIG_ROTATION.length];
}
function attachBossSignature(mon, dg, isFinalBoss){
  if(!mon || !mon.isBoss || !isFinalBoss || !dg) return;
  const key = dungeonSigMechKey(dg.key);
  const meta = BOSS_SIG_MECH_META[key];
  if(!meta) return;
  mon._sigMech = key;
  mon._sigEnrageNextAt = Date.now() + 45000;
  mon._sigEnrageStacks = 0;
  mon._sigNextMineAt = Date.now() + 8000;
  log(`${meta.icon} ☠️ 招牌机制【${meta.name}】: ${meta.desc}`, 'epic');if(typeof playSfx==='function')playSfx('boss');
}
let _sigMine = null;
function sigRemoveMine(){
  if(_sigMine){ try{ _sigMine.el.remove(); }catch(e){} _sigMine = null; }
}
function sigSpawnMine(mon){
  const st = document.getElementById('stage');
  const anchor = (typeof monsterFloatAnchor==='function') ? monsterFloatAnchor(mon) : null;
  if(!st || !anchor) return;
  const sRect = st.getBoundingClientRect();
  const r = anchor.getBoundingClientRect();
  if(!r.width || !sRect.width) return;
  const size = Math.max(44, Math.min(80, Math.max(r.width, r.height) * 0.85));
  const x = r.left - sRect.left + r.width/2 - size/2 + rng(-70, 70);
  const y = r.top - sRect.top + r.height/2 - size/2 + rng(-26, 26);
  const el = document.createElement('div');
  el.className = 'boss-sig-mine';
  el.textContent = '💣';
  el.title = '点击拆除地雷!';
  el.style.left = Math.max(4, Math.min(sRect.width - size - 4, x)) + 'px';
  el.style.top = Math.max(4, Math.min(sRect.height - size - 4, y)) + 'px';
  el.style.width = size + 'px';
  el.style.height = size + 'px';
  el.addEventListener('click', () => {
    if(_sigMine && _sigMine.el === el){ sigRemoveMine(); log('💣 你眼疾手快拆除了地雷!', 'good'); if(typeof playSfx==='function')playSfx('loot'); }
  });
  st.appendChild(el);
  _sigMine = { el, expiresAt: Date.now() + 3400 };
}
function sigSpawnAdd(boss){
  const dg = DUNGEONS.find(d => d.key === (state.dungeonState ? state.dungeonState.key : null));
  const power = Math.max(1, (dg?.reqLvl || boss.lvl || 10));
  const bossEmojis = (dg?.bosses||[]).map(b => b.emoji).filter(Boolean);
  const temoji = bossEmojis.length ? choice(bossEmojis) : '👹';
  const hp = Math.max(1, Math.floor(boss.hpMax * 0.16));
  const m = { name: temoji + choice(['爪牙','眷属','仆从','触须']), isBoss:false,
    lvl:Math.max(1, boss.lvl||1), hpMax:hp, hp,
    atk:Math.max(1, Math.floor(boss.atk*0.5)), def:Math.max(0, Math.floor(boss.def*0.7)),
    baseGold:Math.floor(6+power*1.5), baseXp:Math.floor(15+power*2),
    goldReward:Math.floor(8+power*2), honorReward:1,
    dropRate:0.12, gemChance:0.02, maxRarity:'uncommon', fromDungeon:true,
    _summoned:true, _uid:monUidSeq++, _dots:{}, _dotLegacyImported:true, _lastDotTick:0, _spawnAt:Date.now(),
    _monSkill:null, _monSkills:[], _monSupportSkills:[], _supportSkillCooldowns:{},
    _lastSkill:Date.now()-rng(800,2500), _lastTrick:0, _nextTrickAt:0,
    _lastAtk:Date.now()-rng(0,800), atkInterval:1200, threat:Math.max(1, Math.floor(boss.atk*0.4)) };
  state.currentMonsters.push(m);
  log(`🥚 ${boss.bossName||boss.name} 召唤了 ${m.name}!`, 'bad');
}
function tickBossSignature(){
  if(typeof document==='undefined' || document.hidden) return;
  if(state.mode !== 'dungeon'){ sigRemoveMine(); return; }
  const mon = (state.currentMonsters||[]).find(m => m && m.isBoss && m._sigMech && m.hp > 0);
  if(!mon){ sigRemoveMine(); return; }
  const now = Date.now();
  const mech = mon._sigMech;
  if(mech === 'enrage' && now >= (mon._sigEnrageNextAt || 0)){
    if(!mon._sigEnrageStacks) log(`🔥 ${mon.bossName||mon.name} 狂暴了! 攻击开始不断攀升!`, 'bad');
    mon._sigEnrageStacks = Math.min(20, (mon._sigEnrageStacks||0) + 1);
    mon.atk = Math.floor(mon.atk * 1.06);
    mon._sigEnrageNextAt = now + 8000;
  }
  if(mech === 'brood'){
    const frac = mon.hp / Math.max(1, mon.hpMax);
    if(frac <= 0.7 && !mon._sigBrood70){ mon._sigBrood70 = true; sigSpawnAdd(mon); }
    if(frac <= 0.4 && !mon._sigBrood40){ mon._sigBrood40 = true; sigSpawnAdd(mon); }
  }
  if(mech === 'phase' && !mon._sigPhase2 && mon.hp / Math.max(1, mon.hpMax) <= 0.5){
    mon._sigPhase2 = true;
    mon.atk = Math.floor(mon.atk * 1.15);
    try{
      mon._monSupportSkills = buildMonsterSupportPool(mon.bossName || mon.name, null, mon.lvl || 10, true, 4);
      mon._supportSkillCooldowns = {};
    }catch(e){}
    log(`😤 ${mon.bossName||mon.name} 进入狂怒阶段, 技能变得更凶了!`, 'bad');
  }
  if(mech === 'mines'){
    if(_sigMine){
      if(now >= _sigMine.expiresAt){
        sigRemoveMine();
        const dmg = Math.max(1, Math.floor((state.hero?.hpMax||1) * 0.07));
        log('💣 你没注意到地雷, 被炸伤了!', 'bad');if(typeof playSfx==='function')playSfx('boom');
        if(typeof applyHeroDamage==='function') applyHeroDamage(dmg, mon, { source:'地雷' });
      }
    } else if(now >= (mon._sigNextMineAt || 0)){
      mon._sigNextMineAt = now + 9000 + rng(0, 5000);
      sigSpawnMine(mon);
    }
  }
}
