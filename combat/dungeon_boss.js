/* combat/dungeon_boss.js — 副本首领导演、弱点、挑战与大型机制 */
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
