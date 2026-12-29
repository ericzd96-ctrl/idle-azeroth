/* combat/feedback.js — 精通文案、战斗飘字、施法与反应演出 */
/* =========================================================
   combat.js — 战斗、伤害、技能、怪物、物品、装备
   ========================================================= */

/* ---------- 精通(mastery)被动:按专精映射到一种效果原型,数值随精通点数提升(2026-06-16) ---------- */

/* ---------- Buff 中文名映射(供 UI 显示,覆盖所有来源:玩家技能/随从/硬编码) ---------- */
const BUFF_NAMES = {
  // 玩家技能 + BUFF_FX (效果已减1/3)
  s_burst:       { icon:'💢', name:'爆发',     desc:'攻击+33%·暴伤+20' },
  s_empower:     { icon:'🔥', name:'法术爆发', desc:'暴击+17·暴伤+34' },
  s_frenzy:      { icon:'😡', name:'狂热',     desc:'攻击+20%·攻速+20%' },
  s_mitigate:    { icon:'🧱', name:'减伤',     desc:'受到伤害-34%' },
  s_barrier:     { icon:'🪨', name:'护盾',     desc:'受到伤害-40%' },
  s_haste:       { icon:'💨', name:'急速',     desc:'攻速+33%' },
  s_lifesurge:   { icon:'🩸', name:'生命洪流', desc:'吸血+20·攻击+13%' },
  s_avatar:      { icon:'⚡', name:'天神下凡', desc:'攻+27%·减伤25%' },
  // 职业技能 buff (来自 skills_ext.js BUFF_FX / SKILL_AURA_LIBRARY)
  w_reckless:    { icon:'😡', name:'鲁莽',     desc:'攻击+27%·暴伤+20' },
  w_ironwall:    { icon:'🛡️', name:'钢铁壁垒', desc:'受到伤害-45%' },
  w_shieldBlock: { icon:'🧱', name:'盾牌格挡', desc:'防御+22%·减伤18%' },
  m_combust:     { icon:'🔥', name:'燃烧',     desc:'暴击+17·暴伤+34' },
  m_iceblock:    { icon:'❄️', name:'寒冰护体', desc:'受到伤害-40%' },
  p_grace:       { icon:'✨', name:'恩典',     desc:'防御+12%·暴击+4·回复+5' },
  p_voidform:    { icon:'🌑', name:'暗影形态', desc:'攻击+22%·暴击+10·暴伤+20' },
  r_dance:       { icon:'🔪', name:'剑刃乱舞', desc:'攻击+20%·攻速+18%·暴伤+15' },
  h_burst:       { icon:'🎯', name:'杀戮命令', desc:'攻击+28%·暴击+10·暴伤+22' },
  h_beastBond:   { icon:'🐾', name:'兽群羁绊', desc:'攻击+14%·攻速+10%' },
  sh_frenzy:     { icon:'⚡', name:'嗜血',     desc:'攻击+18%·攻速+25%' },
  sh_ancestral:  { icon:'🪬', name:'先祖护持', desc:'攻速+12%·回复+4·减伤10%' },
  pa_wrath:      { icon:'⚖️', name:'复仇之怒', desc:'攻击+28%·暴击+12·暴伤+24' },
  pa_devotion:   { icon:'⚜️', name:'虔诚祝福', desc:'攻击+13%·防御+18%·回复+6·减伤16%' },
  wl_dark:       { icon:'👁️', name:'黑暗灵魂', desc:'暴击+20·暴伤+38' },
  d_zerk:        { icon:'🐻', name:'狂暴',     desc:'攻击+20%·攻速+20%·暴击+8' },
  d_lifebloom:   { icon:'🌿', name:'生命绽放', desc:'防御+10%·回复+7' },
  // 硬编码 buff (效果已减1/3)
  shield:        { icon:'🛡️', name:'盾墙',     desc:'受到伤害-33%' },
  divine:        { icon:'✨', name:'神圣守护', desc:'受到伤害-45%' },
  bark:          { icon:'🌳', name:'树皮术',   desc:'受到伤害-40%' },
  iceBarrier:    { icon:'🧊', name:'寒冰屏障', desc:'受到伤害-40%' },
  earthShield:   { icon:'🪨', name:'大地之盾', desc:'受到伤害-33%' },
  evasion:       { icon:'💨', name:'闪避',     desc:'受到伤害-34%' },
  bestial:       { icon:'🐻', name:'野兽狂怒', desc:'攻击×1.27' },
  shadowstep:    { icon:'🌑', name:'暗影步',   desc:'攻击×1.33' },
  battleShout:   { icon:'📯', name:'战斗怒吼', desc:'攻击×1.20' },
  kings:         { icon:'👑', name:'王者祝福', desc:'攻+13%·防+13%' },
  berserk:       { icon:'😡', name:'狂暴',     desc:'攻×1.27·攻速×1.20' },
  windfury:      { icon:'⚡', name:'风怒',     desc:'攻速×1.40' },
  rapidFire:     { icon:'🏹', name:'急速射击', desc:'攻速×1.40' },
  bloodlust:     { icon:'🩸', name:'嗜血',     desc:'攻速×1.47' },
  timeWarp:      { icon:'🌀', name:'时间扭曲', desc:'攻速×1.53' },
  sacredShield:  { icon:'🟡', name:'圣盾',     desc:'防御×1.27·回复+3' },
  seraphim:      { icon:'😇', name:'炽天使',   desc:'攻×1.40·全能+7' },
  demonForm:     { icon:'😈', name:'恶魔形态', desc:'攻×1.33·吸血+10' },
};
const MASTERY_TYPE = {
  dmgAmp:    { per:0.6,  fmt:n=>`直接伤害更高。` },
  dotAmp:    { per:1.2,  fmt:n=>`持续伤害更高。` },
  leechAmp:  { per:0.3,  fmt:n=>`吸血效果更强。` },
  dr:        { per:0.25, fmt:n=>`受到伤害更低。` },
  healAmp:   { per:0.8,  fmt:n=>`治疗和护盾更强。` },
  critdAmp:  { per:1.5,  fmt:n=>`暴击伤害更高。` },
  bleedOnCrit:{ per:0.5, fmt:n=>`暴击会追加流血。` },
  reactionAmp:{ per:0.75, fmt:n=>`状态反应和资源返还更强。` },
  echoAmp:   { per:0.85, fmt:n=>`技能余波和爆发更强。` },
  supportEcho:{ per:0.75, fmt:n=>`治疗、护盾和支援更强。` },
  guardianEcho:{ per:0.55, fmt:n=>`护盾、反击和减伤更强。` },
};
// 专精 → 精通效果(同名 key 的不同职业共享同一原型,如 prot=减伤 / holy=治疗,语义一致)
const MASTERY_SPEC = { arms:'echoAmp', fury:'echoAmp', prot:'guardianEcho', arcane:'reactionAmp', fire:'reactionAmp', frost:'echoAmp', discipline:'supportEcho', holy:'supportEcho', shadow:'reactionAmp', assassination:'echoAmp', combat:'echoAmp', subtlety:'echoAmp', bm:'echoAmp', marks:'reactionAmp', survival:'reactionAmp', element:'reactionAmp', enhancement:'echoAmp', restoration:'supportEcho', ret:'reactionAmp', affliction:'reactionAmp', demonology:'echoAmp', destruction:'reactionAmp', balance:'reactionAmp', feral:'echoAmp', resto:'supportEcho' };
const SPEC_MASTERY_ENGINE = {
  warrior:{
    arms:{ icon:'🪓', name:'创伤压制', desc:'精通强化破甲处决链: 核心收束、连段奖励、裂甲反应和裂伤余波随精通提高。', bonus:{ corePayoffPct:0.42, chainPayoffPct:0.34, specReactionPct:0.28, echoDmgPct:0.22, coreGainPct:0.10 } },
    fury:{ icon:'😡', name:'无尽狂怒', desc:'精通强化暴怒循环: 临场强化、狂乱姿态、核心收束和怒火余波随精通提高。', bonus:{ procPct:0.36, stancePct:0.28, corePayoffPct:0.34, echoDmgPct:0.28, resource:0.018 } },
    prot:{ icon:'🛡️', name:'盾墙纪律', desc:'精通强化盾反壁垒: 护盾治疗联动、姿态、核心护盾和承伤减免随精通提高。', bonus:{ supportPct:0.38, stancePct:0.24, corePayoffPct:0.25, mechanicShieldPct:0.34, takenPct:0.10 } },
  },
  mage:{
    arcane:{ icon:'🔷', name:'法网坍缩', desc:'精通强化奥术倾泻: 状态反应、核心收束、核心叠层和奥术裂纹随精通提高。', bonus:{ reactionDmgPct:0.32, specReactionPct:0.34, corePayoffPct:0.36, coreGainPct:0.14, echoResource:0.018 } },
    fire:{ icon:'🔥', name:'点燃主宰', desc:'精通强化火焰铺场: 反应 DOT、DOT 扩散、核心爆发和火痕余波随精通提高。', bonus:{ reactionDotPct:0.40, echoDotPct:0.34, dotSpreadPct:0.34, corePayoffPct:0.30, specReactionPct:0.32 } },
    frost:{ icon:'❄️', name:'碎冰晶核', desc:'精通强化冻结碎裂: 余波伤害、姿态护盾、核心收束和碎冰临场强化随精通提高。', bonus:{ echoDmgPct:0.34, echoDurationPct:0.22, stancePct:0.22, corePayoffPct:0.30, mechanicShieldPct:0.22 } },
  },
  priest:{
    discipline:{ icon:'⚖️', name:'赎罪棱镜', desc:'精通强化戒律赎罪: 支援护盾、专精反应、核心治疗和临场护盾随精通提高。', bonus:{ supportPct:0.42, specReactionPct:0.24, corePayoffPct:0.24, procPct:0.20, mechanicShieldPct:0.36 } },
    holy:{ icon:'✨', name:'圣言回响', desc:'精通强化神圣合唱: 治疗护盾联动、核心治疗、姿态治疗和圣辉余波随精通提高。', bonus:{ supportPct:0.46, corePayoffPct:0.22, stancePct:0.22, mechanicShieldPct:0.32, echoDurationPct:0.18 } },
    shadow:{ icon:'🌑', name:'虚空织疫', desc:'精通强化暗影疫病: 状态反应、DOT 扩散、核心爆发和暗影余波随精通提高。', bonus:{ specReactionPct:0.36, reactionDotPct:0.34, dotSpreadPct:0.36, corePayoffPct:0.30, echoDmgPct:0.20 } },
  },
  rogue:{
    assassination:{ icon:'🐍', name:'毒液定式', desc:'精通强化毒药处刑: 毒爆反应、DOT 扩散、核心收束和毒雾余波随精通提高。', bonus:{ specReactionPct:0.36, reactionDotPct:0.32, echoDotPct:0.34, dotSpreadPct:0.30, corePayoffPct:0.28 } },
    combat:{ icon:'⚔️', name:'乱舞节拍', desc:'精通强化战斗连击: 连段奖励、临场强化、姿态和裂伤余波随精通提高。', bonus:{ chainPayoffPct:0.40, procPct:0.28, stancePct:0.24, echoDmgPct:0.24, resource:0.016 } },
    subtlety:{ icon:'🌑', name:'暗幕穿刺', desc:'精通强化敏锐伏击: 临场强化、核心收束、破绽反应和暗影余波随精通提高。', bonus:{ procPct:0.38, corePayoffPct:0.32, specReactionPct:0.28, echoDmgPct:0.24, coreGainPct:0.10 } },
  },
  hunter:{
    bm:{ icon:'🐾', name:'兽群统御', desc:'精通强化兽群指挥: 召唤协击、临场强化、核心围猎和猎群余波随精通提高。', bonus:{ procPct:0.28, corePayoffPct:0.32, chainPayoffPct:0.26, echoDmgPct:0.26, supportPct:0.18 } },
    marks:{ icon:'🎯', name:'弱点测距', desc:'精通强化射击窗口: 标记反应、核心穿透、临场强化和奥术/物理余波随精通提高。', bonus:{ specReactionPct:0.34, corePayoffPct:0.36, procPct:0.26, reactionDmgPct:0.24, coreGainPct:0.10 } },
    survival:{ icon:'💣', name:'野火网络', desc:'精通强化生存陷阱: DOT 扩散、状态反应、核心野火和毒/火余波随精通提高。', bonus:{ dotSpreadPct:0.36, specReactionPct:0.32, corePayoffPct:0.28, reactionDotPct:0.28, echoDotPct:0.24 } },
  },
  shaman:{
    element:{ icon:'⛈️', name:'元素过载', desc:'精通强化元素导线: 过载反应、核心弹射、连段奖励和导电余波随精通提高。', bonus:{ specReactionPct:0.36, reactionDmgPct:0.30, corePayoffPct:0.32, chainPayoffPct:0.24, echoDmgPct:0.20 } },
    enhancement:{ icon:'🌀', name:'风怒漩涡', desc:'精通强化增强节奏: 临场强化、姿态追击、核心风怒和导电余波随精通提高。', bonus:{ procPct:0.34, stancePct:0.28, corePayoffPct:0.30, echoDmgPct:0.22, resource:0.018 } },
    restoration:{ icon:'🌊', name:'潮汐回流', desc:'精通强化恢复潮汐: 治疗护盾联动、核心治疗、姿态和生命余波随精通提高。', bonus:{ supportPct:0.46, corePayoffPct:0.22, stancePct:0.22, mechanicShieldPct:0.34, echoDurationPct:0.18 } },
  },
  paladin:{
    holy:{ icon:'🌟', name:'道标折射', desc:'精通强化神圣道标: 治疗护盾联动、核心治疗、圣辉余波和临场强化随精通提高。', bonus:{ supportPct:0.44, corePayoffPct:0.24, procPct:0.18, mechanicShieldPct:0.34, echoDurationPct:0.18 } },
    prot:{ icon:'🛡️', name:'奉献壁垒', desc:'精通强化防骑壁垒: 祝福护盾、姿态、核心反击和承伤减免随精通提高。', bonus:{ supportPct:0.38, stancePct:0.26, corePayoffPct:0.28, mechanicShieldPct:0.34, takenPct:0.10 } },
    ret:{ icon:'⚜️', name:'圣能清算', desc:'精通强化惩戒裁决: 核心收束、审判反应、连段奖励和圣辉余波随精通提高。', bonus:{ corePayoffPct:0.38, specReactionPct:0.30, chainPayoffPct:0.28, echoDmgPct:0.22, coreGainPct:0.10 } },
  },
  warlock:{
    affliction:{ icon:'💜', name:'痛苦账本', desc:'精通强化痛苦收割: DOT 扩散、持续反应、核心收割和暗影余波随精通提高。', bonus:{ dotSpreadPct:0.40, reactionDotPct:0.36, specReactionPct:0.34, corePayoffPct:0.28, echoDotPct:0.28 } },
    demonology:{ icon:'😈', name:'军团统御', desc:'精通强化恶魔军团: 召唤协击、临场强化、核心恶魔和护盾联动随精通提高。', bonus:{ procPct:0.30, corePayoffPct:0.32, chainPayoffPct:0.24, supportPct:0.22, echoDmgPct:0.20 } },
    destruction:{ icon:'🔥', name:'混乱余烬', desc:'精通强化毁灭裂隙: 核心混乱、DOT 扩散、火痕余波和临场强化随精通提高。', bonus:{ corePayoffPct:0.40, dotSpreadPct:0.30, echoDmgPct:0.26, procPct:0.24, reactionDmgPct:0.22 } },
  },
  druid:{
    balance:{ icon:'🌗', name:'星蚀轨道', desc:'精通强化日月循环: 核心星落、连段奖励、星痕反应和自然余波随精通提高。', bonus:{ corePayoffPct:0.34, chainPayoffPct:0.30, specReactionPct:0.28, echoDmgPct:0.22, dotSpreadPct:0.22 } },
    feral:{ icon:'🐾', name:'血爪猎杀', desc:'精通强化野性流血: 核心撕咬、DOT 扩散、临场强化和裂伤余波随精通提高。', bonus:{ corePayoffPct:0.36, dotSpreadPct:0.28, procPct:0.26, echoDotPct:0.24, specReactionPct:0.24 } },
    resto:{ icon:'🌿', name:'生命调和', desc:'精通强化恢复林地: 治疗护盾联动、核心治疗、姿态和生命余波随精通提高。', bonus:{ supportPct:0.48, corePayoffPct:0.22, stancePct:0.22, mechanicShieldPct:0.34, echoDurationPct:0.18 } },
  },
};
/* 精通: 每点使核心资源的终结爆发、治疗与护盾提高 0.5% */
const MASTERY_CORE_PER = 0.5;
function masteryCoreMult(){ return 1 + (state?.hero?.mastery || 0) * MASTERY_CORE_PER / 100; }
function masterySpecType(){ return MASTERY_SPEC[state.specialization] || null; }
function masteryFor(type){ return masterySpecType()===type ? (state.hero.mastery||0) : 0; }
function masteryDmgMult(){ return 1 + masteryFor('dmgAmp')*MASTERY_TYPE.dmgAmp.per/100; }       // 输出伤害增幅
function currentSpecMasteryEngine(){
  if(typeof state === 'undefined' || !state) return null;
  return SPEC_MASTERY_ENGINE[state.cls]?.[state.specialization] || null;
}
function specMasteryEngineBonus(field){
  const p = currentSpecMasteryEngine();
  const mastery = state?.hero?.mastery || 0;
  if(!p || !p.bonus) return 0;
  if(p.bonus[field]) return mastery * p.bonus[field];
  const b = p.bonus;
  if(field === 'markDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.specReactionPct || 0, b.echoDmgPct || 0, b.procPct || 0) * 0.55;
  if(field === 'markDotPct') return mastery * Math.max(b.reactionDotPct || 0, b.echoDotPct || 0, b.dotSpreadPct || 0) * 0.55;
  if(field === 'markSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.55;
  if(field === 'markDurationPct') return mastery * Math.max(b.coreGainPct || 0, b.echoDurationPct || 0) * 0.45;
  if(field === 'markSpreadPct') return mastery * (b.dotSpreadPct || 0) * 0.45;
  if(field === 'markSplashPct') return mastery * Math.max(b.chainPayoffPct || 0, b.specReactionPct || 0) * 0.35;
  if(field === 'markResource') return mastery * (b.resource || 0);
  if(field === 'weaveDmgPct') return mastery * Math.max(b.chainPayoffPct || 0, b.procPct || 0, b.corePayoffPct || 0) * 0.45;
  if(field === 'weaveDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.45;
  if(field === 'weaveSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.45;
  if(field === 'weaveResource') return mastery * (b.resource || 0);
  if(field === 'rhythmDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.chainPayoffPct || 0, b.procPct || 0) * 0.40;
  if(field === 'rhythmDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.40;
  if(field === 'rhythmSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.40;
  if(field === 'rhythmChargePct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.30;
  if(field === 'rhythmResource') return mastery * (b.resource || 0);
  if(field === 'controlDmgPct') return mastery * Math.max(b.specReactionPct || 0, b.corePayoffPct || 0, b.procPct || 0) * 0.42;
  if(field === 'controlSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.42;
  if(field === 'controlDurationPct') return mastery * Math.max(b.coreGainPct || 0, b.echoDurationPct || 0) * 0.38;
  if(field === 'controlResource') return mastery * (b.resource || 0);
  if(field === 'weaknessDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.procPct || 0, b.specReactionPct || 0) * 0.44;
  if(field === 'weaknessDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.44;
  if(field === 'weaknessSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.44;
  if(field === 'weaknessRevealPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.34;
  if(field === 'weaknessResource') return mastery * (b.resource || 0);
  if(field === 'prepDmgPct') return mastery * Math.max(b.chainPayoffPct || 0, b.corePayoffPct || 0, b.procPct || 0) * 0.46;
  if(field === 'prepDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.46;
  if(field === 'prepSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.46;
  if(field === 'prepGainPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.36;
  if(field === 'prepResource') return mastery * (b.resource || 0);
  if(field === 'overloadDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.chainPayoffPct || 0, b.procPct || 0) * 0.43;
  if(field === 'overloadDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.43;
  if(field === 'overloadSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.43;
  if(field === 'overloadGainPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.32;
  if(field === 'overloadResource') return mastery * (b.resource || 0);
  if(field === 'resourceDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.procPct || 0, b.chainPayoffPct || 0) * 0.40;
  if(field === 'resourceDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.40;
  if(field === 'resourceSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.40;
  if(field === 'resourceGainPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.35;
  if(field === 'resourceReturn') return mastery * (b.resource || 0);
  if(field === 'harvestDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.chainPayoffPct || 0, b.procPct || 0) * 0.45;
  if(field === 'harvestDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.45;
  if(field === 'harvestSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.45;
  if(field === 'harvestGainPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.35;
  if(field === 'harvestResource') return mastery * (b.resource || 0);
  if(field === 'pactDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.chainPayoffPct || 0, b.procPct || 0) * 0.42;
  if(field === 'pactDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.42;
  if(field === 'pactSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.42;
  if(field === 'pactGainPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.32;
  if(field === 'pactResource') return mastery * (b.resource || 0);
  if(field === 'fieldDmgPct') return mastery * Math.max(b.specReactionPct || 0, b.chainPayoffPct || 0, b.corePayoffPct || 0) * 0.44;
  if(field === 'fieldDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.44;
  if(field === 'fieldSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.44;
  if(field === 'fieldGainPct') return mastery * Math.max(b.coreGainPct || 0, b.echoDurationPct || 0, b.procPct || 0) * 0.34;
  if(field === 'fieldResource') return mastery * (b.resource || 0);
  if(field === 'chargeDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.chainPayoffPct || 0, b.procPct || 0) * 0.44;
  if(field === 'chargeDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.44;
  if(field === 'chargeSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.44;
  if(field === 'chargeGainPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.34;
  if(field === 'chargeResource') return mastery * (b.resource || 0);
  if(field === 'runeDmgPct') return mastery * Math.max(b.corePayoffPct || 0, b.chainPayoffPct || 0, b.specReactionPct || 0) * 0.44;
  if(field === 'runeDotPct') return mastery * Math.max(b.dotSpreadPct || 0, b.reactionDotPct || 0, b.echoDotPct || 0) * 0.44;
  if(field === 'runeSupportPct') return mastery * Math.max(b.supportPct || 0, b.mechanicShieldPct || 0) * 0.44;
  if(field === 'runeGainPct') return mastery * Math.max(b.coreGainPct || 0, b.procPct || 0) * 0.34;
  if(field === 'runeResource') return mastery * (b.resource || 0);
  return 0;
}
function masteryTakenMult(){ return 1 - Math.min(30, masteryFor('dr')*MASTERY_TYPE.dr.per + masteryFor('guardianEcho')*0.18)/100; } // 受击减伤(封顶30%)
function masteryDescText(){
  const sys = (typeof currentSpecCoreSystem === 'function') ? currentSpecCoreSystem() : null;
  if(!sys) return '未选择专精';
  const pct = Math.round(((masteryCoreMult() - 1) * 1000)) / 10;
  return `${sys.icon} ${sys.name}: 满层终结的伤害、治疗与护盾 +${pct}%`;
}

function normalizeSkillFxSchool(school){
  const safe = String(school || '').replace(/[^a-z0-9_-]/gi, '').toLowerCase();
  return /^(fire|frost|arcane|nature|shadow|holy|physical|heal|shield)$/.test(safe) ? safe : '';
}
function skillVisualSchool(skillKey, sk, actor){
  if(!sk) return 'physical';
  const explicitSchool = normalizeSkillFxSchool(sk.school);
  if(explicitSchool) return explicitSchool;
  if(sk.type === 'heal' || sk.heal || sk.healPct) return 'heal';
  if(sk.type === 'buff' && /盾|护|壁|屏障|格挡|防御|守护|shield|barrier/i.test(`${sk.name || ''} ${sk.desc || ''} ${sk.buff || ''}`)) return 'shield';
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''} ${sk.icon || ''} ${sk.buff || ''}`.toLowerCase();
  if(/治疗|恢复|愈合|回春|生命绽放|活血|圣疗|heal|mend|renew|rejuvenation|lifebloom/.test(text)) return 'heal';
  if(/盾|护盾|屏障|壁垒|守护|格挡|防御|保护|shield|barrier|guard|ward|protection/.test(text) || sk.shieldPct) return 'shield';
  if(/惩击|圣言|圣光|圣火|神圣|审判|制裁|祝福|holy|smite|light|judgement|justice/.test(text)) return 'holy';
  if(/月火|星火|星涌|星辰|星落|月神|moonfire|starfire|starsurge|starfall/.test(text)) return 'arcane';
  if(/献祭|烧尽|混乱之箭|火球|炎爆|烈焰震击|凤凰|fire|flame|burn|ignite|immolate|incinerate|chaosbolt|pyro|meteor|wildfire|bomb/.test(text)) return 'fire';
  if(/火|炎|焰|灼|燃|熔|爆|炸弹|流星|陨石|龙息|野火/.test(text) || sk.dotSkill) return 'fire';
  if(/冰|霜|寒|雪|冻结|冰枪|冰风暴|凛风|frost|ice|freeze|blizzard|chill/.test(text) || sk.freeze) return 'frost';
  if(/奥术|奥能|法力|魔网|星|星辰|星落|时序|时间|相位|传送|折跃|arcane|mana|time|phase|star|warp/.test(text) || sk.manaDrain || sk.mirror) return 'arcane';
  if(/自然|闪电|雷|风暴|大地|治疗波|月火|阳炎|根须|毒|毒液|瘟毒|图腾|nature|storm|lightning|earth|wrath|poison|venom|totem/.test(text)) return 'nature';
  if(/暗影|虚空|死亡|邪|恶魔|痛苦|腐蚀|吸血|灵魂|恐惧|凋零|诅咒|末日|毁灭|处刑|禁令|敕令|点名|shadow|void|death|fel|soul|fear|decay|curse|doom/.test(text) || sk.fear || sk.soulLink || sk.soulDrain || sk.plague || sk.decay || sk.decay2) return 'shadow';
  if(/圣|光|神圣|审判|制裁|祝福|holy|light|judgement|justice/.test(text)) return 'holy';
  if(actor === 'boss' && (sk.threat === 'high' || sk.threat === 'extreme' || sk._empowered)) return 'shadow';
  if(/射击|瞄准|箭|斩|击|猛击|冲锋|撕咬|爪|刃|拳|踢|物理|shot|strike|slash|cleave|charge|bite|claw|kick/.test(text)) return 'physical';
  return 'physical';
}
function skillSupportVisualSchool(skillKey, sk, actor){
  if(!sk) return skillVisualSchool(skillKey, sk, actor);
  if(sk.type === 'heal' || sk.heal || sk.healPct) return 'heal';
  const text = `${skillKey || ''} ${sk.name || ''} ${sk.desc || ''} ${sk.icon || ''} ${sk.buff || ''}`.toLowerCase();
  if(sk.shieldPct || /盾|护盾|屏障|壁垒|守护|格挡|防御|shield|barrier|guard|ward/.test(text)) return 'shield';
  if(sk.type === 'buff' || sk.type === 'support' || sk.type === 'summon' || sk.summonCount){
    const inferred = skillVisualSchool(skillKey, sk, actor);
    return inferred === 'physical' ? 'holy' : inferred;
  }
  return skillVisualSchool(skillKey, sk, actor);
}
function combatSkillStatusText(sk, target){
  if(!sk) return '';
  const parts = [];
  const add = txt => { if(txt && !parts.includes(txt)) parts.push(txt); };
  if(sk.freeze) add('冻结');
  if(sk.fear) add('恐惧');
  if(sk.stun) add('眩晕');
  if(sk.silence) add('沉默');
  if(sk.disarm) add('缴械');
  if(sk.slow) add('减速');
  if(sk.manaDrain && target !== 'companion') add('抽蓝');
  if(sk.brittle) add('易爆');
  if(sk.vulnerable || sk.sunder || sk.revenge) add('易伤');
  if(sk.weaken) add('虚弱');
  if(sk.cripple) add('残废');
  if(sk.decay || sk.decay2 || sk.wither) add('凋零');
  if(sk.dot || sk.dotSkill || sk.plague || sk.bleed) add('持续');
  if(sk.soulDrain) add('吸取');
  if(sk.soulLink) add('灵魂链');
  if(sk.bomb) add('炸弹');
  if(sk.summonCount) add('召唤');
  if(sk.shieldPct) add('护盾');
  return parts.slice(0, 3).join('、');
}
function bossCastIsDamage(cast){
  return !!(cast && typeof cast.mul === 'number' && cast.mul > 0 && cast.type !== 'heal' && cast.type !== 'buff' && cast.type !== 'support' && !cast.summonCount);
}
function showBossCastStartFx(cast, mon, opts){
  if(!cast || !mon || typeof document === 'undefined' || document.hidden) return;
  const sourceEl = monsterFloatAnchor(mon);
  if(!sourceEl) return;
  const school = bossCastIsDamage(cast) ? skillVisualSchool(null, cast, 'boss') : skillSupportVisualSchool(null, cast, 'boss');
  const dangerous = cast._empowered || cast.threat === 'high' || cast.threat === 'extreme';
  showSkillCastFx(sourceEl, cast, {
    actor:'boss',
    school,
    pulse:dangerous ? 'danger' : 'bosscast',
    duration:opts?.instant ? 360 : 540,
    label:!opts?.instant,
    important:dangerous
  });
}
