/* =========================================================
   skills_ext.js — 给每个职业追加 4 个新技能(爆发/减伤/功能/特色)
   ----------------------------------------------------------
   - 在 data.js 之后加载,把新技能注入 CLASSES[x].skills
   - 新增 buff 走通用 BUFF_FX 表(combat.recomputeStats 统一读取),
     减伤 dr 由 buffDamageReductionMult() 在受击结算时应用
   - buff 的 duration 单位毫秒(与现有技能一致);无 castTime = 瞬发
   ========================================================= */

/* 通用增益效果表(键以 s_ 开头,避免与旧硬编码 buff 冲突;
   同名键跨职业复用没问题——一个角色只有一个职业的技能) */
const BUFF_FX = {
  s_burst:    { atkMul:1.33,  critdAdd:20 },              // 爆发:攻击+33%、暴伤+20
  s_empower:  { critAdd:17,  critdAdd:34 },              // 法术爆发:暴击+17、暴伤+34
  s_frenzy:   { atkMul:1.20,  spdMul:1.20 },               // 狂热:攻击+20%、攻速+20%
  s_mitigate: { dr:0.34 },                                // 减伤34%
  s_barrier:  { dr:0.40 },                                // 护盾:减伤40%
  s_haste:    { spdMul:1.33 },                            // 急速:攻速+33%
  s_lifesurge:{ leechAdd:20, atkMul:1.13 },              // 生命洪流:吸血+20、攻击+13%
  s_avatar:   { atkMul:1.27, dr:0.25 },                    // 化身(终极):攻+27%、减伤25%

  /* ===== 职业风味爆发/减伤(去同化:每职业独立数值与倾向) ===== */
  w_reckless: { atkMul:1.30, critAdd:12, critdAdd:24 },    // 战士·鲁莽:近战暴击爆发
  w_ironwall: { dr:0.45 },                                 // 战士·钢铁壁垒:重甲减伤墙
  m_combust:  { critAdd:20, critdAdd:40 },                 // 法师·燃烧:火法暴击/暴伤爆发
  m_iceblock: { dr:0.40 },                                 // 法师·寒冰屏障:纯减伤
  p_voidform: { atkMul:1.22, critAdd:10, critdAdd:20 },    // 牧师·暗影形态
  r_dance:    { atkMul:1.20, spdMul:1.18, critdAdd:15 },   // 盗贼·剑刃乱舞
  h_burst:    { atkMul:1.28, critAdd:10, critdAdd:22 },    // 猎人·杀戮命令
  sh_frenzy:  { atkMul:1.18, spdMul:1.25 },                // 萨满·嗜血:急速倾向
  pa_wrath:   { atkMul:1.28, critAdd:12, critdAdd:24 },    // 骑士·复仇之怒
  wl_dark:    { critAdd:20, critdAdd:38 },                 // 术士·黑暗灵魂
  d_zerk:     { atkMul:1.20, spdMul:1.20, critAdd:8 },     // 德鲁伊·狂暴
  w_shieldBlock:{ defMul:1.22, dr:0.18 },                  // 防战·盾牌格挡:高防御+反击窗口
  pa_devotion:{ atkMul:1.13, defMul:1.18, regAdd:6, dr:0.16 }, // 防骑·虔诚祝福:属性+回复+减伤
  p_grace:    { defMul:1.12, critAdd:4, regAdd:5 },        // 牧师·恩典:治疗职业给随从/自身的续航增益
  sh_ancestral:{ spdMul:1.12, regAdd:4, dr:0.10 },         // 萨满·先祖护持:图腾式支援
  d_lifebloom:{ defMul:1.10, regAdd:7 },                   // 德鲁伊·生命绽放:持续恢复与小防御
  h_beastBond:{ atkMul:1.14, spdMul:1.10 },                // 猎人·兽群羁绊:宠物/召唤物协同
};



const MONSTER_STATE_META = {
  slow:    { icon:'❄️', name:'减速',   desc:'攻击速度降低约33%' },
  sunder:  { icon:'🩸', name:'易伤',   desc:'普通目标受到伤害提高18%,Boss受到伤害提高25%' },
  decay:   { icon:'👴', name:'衰老',   desc:'受到治疗和生命回复降低30%' },
  decay2:  { icon:'🌑', name:'凋零',   desc:'受到治疗降低55%,生命回复降低65%' },
  judged:  { icon:'⚖️', name:'审判',   desc:'十字军打击额外+55%,奉献额外+35%,神圣风暴额外+45%' },
  frozen:  { icon:'🧊', name:'冻结',   desc:'暴风雪额外+50%伤害' },
  exposed: { icon:'🗡️', name:'破绽',   desc:'背刺额外+60%伤害' },
  terror:  { icon:'👻', name:'恐惧',   desc:'目标陷入恐惧状态' },
  marked:  { icon:'🎯', name:'猎人印记', desc:'射击猎精准技能会造成额外伤害' },
  rooted:  { icon:'🌿', name:'缠绕',   desc:'被自然法术束缚,后续自然技能更容易接上' },
  dot:     { icon:'☠️', name:'持续伤害', desc:'目标身上已有持续伤害效果' },
  trauma:  { icon:'🩸', name:'创伤', desc:'被武器撕开弱点,后续处决/流血类技能更危险' },
  fever:   { icon:'🔥', name:'灼热', desc:'火焰在护甲下蔓延,会被火系收束技能引爆' },
  brittle: { icon:'❄️', name:'易碎', desc:'寒冰让目标变脆,碎裂类技能会追加伤害' },
  unstable:{ icon:'🔷', name:'不稳定', desc:'奥术或元素能量失衡,会被倾泻类技能引爆' },
  penanceMark:{ icon:'⚖️', name:'赎罪印记', desc:'戒律法术留下印记,后续伤害会转化为护盾' },
  voidTorn:{ icon:'🌑', name:'虚空裂口', desc:'暗影持续侵蚀目标,会被虚空类技能扩散' },
  venomBloom:{ icon:'🐍', name:'毒花', desc:'毒药在体内积蓄,终结技会触发毒爆' },
  huntWound:{ icon:'🎯', name:'猎伤', desc:'被猎人锁定的弱点,精准射击会穿透' },
  stormBrand:{ icon:'⛈️', name:'风暴烙印', desc:'元素能量导电,风暴技能会过载弹射' },
  holyBrand:{ icon:'🌟', name:'圣印', desc:'圣光审判目标,裁决或护盾技能会引爆圣能' },
  doomBrand:{ icon:'💜', name:'末日契印', desc:'邪能契约正在收紧,术士收割技能会爆发' },
  astralBrand:{ icon:'🌗', name:'星痕', desc:'日月星辉校准目标,星界技能会坠落追击' },
  lifeSeed:{ icon:'🌿', name:'生命种子', desc:'自然能量扎根,治疗收束会绽放为护盾与恢复' },
};
















/* 每个职业 4 个新技能:爆发 / 减伤 / 功能性 / 职业特色 */
const NEW_SKILLS = {
  warrior: {
    w_recklessness:{name:'鲁莽',     icon:'💢', desc:'爆发:6秒内攻击+30%、暴击+12、暴伤+24', mp:25, type:'buff', buff:'w_reckless', duration:6000, unlockLvl:26},
    w_ironwall:    {name:'钢铁壁垒', icon:'🧱', desc:'减伤:5秒内受到伤害降低45%', mp:20, type:'buff', buff:'w_ironwall', duration:5000, unlockLvl:34},
    w_enrageRegen: {name:'狂怒回复', icon:'❤️‍🔥',desc:'功能:立即恢复35%最大生命',      mp:15, type:'heal', heal:0.35,                       unlockLvl:44},
    w_avatar:      {name:'天神下凡', icon:'⚡', desc:'特色:8秒攻击+27%、受到伤害降低25%',mp:40, type:'buff', buff:'s_avatar',   duration:7500, unlockLvl:54},
    w_colossus:    {name:'巨人之击', icon:'🪨', desc:'招牌:5倍攻击的破甲重击', mp:45, type:'dmg', mul:5, unlockLvl:60,
                    fx:{ applyTargetState:'sunder', stateDurationMs:15000, bonusStates:{ sunder:0.4 } }},
    w_rampage:     {name:'怒火乱舞', icon:'😤', desc:'招牌:4倍攻击的狂怒连舞', mp:40, type:'dmg', mul:4, unlockLvl:70,
                    fx:{ extraHitPct:0.4 }},
  },
  mage: {
    m_combustion:{name:'燃烧',     icon:'🔥', desc:'爆发:5秒内暴击+20、暴伤+40',    mp:40, type:'buff', buff:'m_combust',  duration:5000, unlockLvl:26},
    m_iceBlock:  {name:'寒冰屏障', icon:'🧊', desc:'减伤:4秒内受到伤害降低40%',      mp:30, type:'buff', buff:'m_iceblock', duration:4000,  unlockLvl:34},
    m_arcanePower:{name:'奥术强化',icon:'🌀', desc:'功能:5秒内攻速+33%',           mp:25, type:'buff', buff:'s_haste',    duration:5000, unlockLvl:44},
    m_meteor:    {name:'流星',     icon:'☄️', desc:'特色:3倍火焰范围伤害并灼烧',    mp:60, type:'dmg',  mul:9, dot:true,                    unlockLvl:54},
    m_arcaneBarrage:{name:'奥术弹幕',icon:'🌟',desc:'招牌:4倍奥术伤害',            mp:35, type:'dmg', mul:4, unlockLvl:60, castTime:0,
                    fx:{ }},
    m_iceLance:  {name:'冰枪术',   icon:'🧊', desc:'招牌:3倍寒冰伤害',             mp:25, type:'dmg', mul:3, unlockLvl:70, castTime:0,
                    fx:{ bonusStates:{ frozen:0.6 } }},
  },
  priest: {
    p_shadowform:{name:'暗影形态', icon:'🌑', desc:'爆发:6秒内攻击+22%、暴击+10、暴伤+20', mp:40, type:'buff', buff:'p_voidform', duration:6000, unlockLvl:26},
    p_pwShield:  {name:'真言术·盾',icon:'🟡', desc:'减伤:5秒内受到伤害降低40%', mp:30, type:'buff', buff:'s_barrier',  duration:5000, unlockLvl:34},
    p_holyNova:  {name:'神圣新星', icon:'✨', desc:'功能:立即恢复40%最大生命',      mp:35, type:'heal', heal:0.40,                       unlockLvl:44},
    p_mindBlast: {name:'心灵震爆', icon:'💥', desc:'特色:3倍精神伤害,必定暴击',    mp:50, type:'dmg',  mul:9, alwaysCrit:true,             unlockLvl:54},
    p_voidEruption:{name:'虚空爆发',icon:'🌌',desc:'招牌:5倍暗影伤害',           mp:50, type:'dmg', mul:5, unlockLvl:60, castTime:0,
                    fx:{ bonusPerDot:0.18 }},
    p_penance:   {name:'惩罚',     icon:'⚜️',desc:'招牌:4倍神圣伤害并治疗',      mp:40, type:'dmg', mul:4, unlockLvl:70, castTime:0,
                    fx:{ healFromDamagePct:0.4 }},
  },
  rogue: {
    r_bladeflurry:{name:'剑刃乱舞',icon:'🗡️', desc:'爆发:6秒内攻击+20%、攻速+18%、暴伤+15', mp:35, type:'buff', buff:'r_dance', duration:6000, unlockLvl:26},
    r_evasion:   {name:'闪避',     icon:'💨', desc:'减伤:4秒内受到伤害降低34%',      mp:30, type:'buff', buff:'s_mitigate', duration:4000,  unlockLvl:34},
    r_adrenaline:{name:'冲动',     icon:'⚡', desc:'功能:5秒内攻速+33%',           mp:30, type:'buff', buff:'s_haste',    duration:5000, unlockLvl:44},
    r_eviscerate:{name:'切割',     icon:'🩸', desc:'特色:5倍攻击,吸血30%并致流血',  mp:45, type:'dmg',  mul:10, dot:true, lifeSteal:0.3,      unlockLvl:54},
    r_envenom:   {name:'奉毒',     icon:'🐍', desc:'招牌:4倍攻击的剧毒终结',        mp:40, type:'dmg', mul:4, unlockLvl:60,
                    fx:{ bonusPerDot:0.2 }},
    r_shadowstrike:{name:'暗袭',   icon:'👤', desc:'招牌:4倍攻击,对破绽目标致命',   mp:38, type:'dmg', mul:4, unlockLvl:70,
                    fx:{ bonusStates:{ exposed:0.7 } }},
  },
  hunter: {
    h_killCommand:{name:'杀戮命令',icon:'🐺', desc:'命令宠物撕咬:5倍攻击,宠物在场或印记目标时更痛', mp:35, type:'dmg', mul:5, unlockLvl:26,
                    fx:{ bonusStates:{ marked:0.25 } }},
    h_feignDeath:{name:'假死',     icon:'🦗', desc:'减伤:4秒内受到伤害降低34%',      mp:25, type:'buff', buff:'s_mitigate', duration:4000,  unlockLvl:34},
    h_rapidFire: {name:'急速射击', icon:'🏹', desc:'功能:5秒内攻速+33%',           mp:25, type:'buff', buff:'s_haste',    duration:5000, unlockLvl:44},
    h_explosiveShot:{name:'爆炸射击',icon:'💥',desc:'特色:5倍攻击,引爆灼烧',        mp:45, type:'dmg',  mul:10, dot:true,                    unlockLvl:54},
    h_coordinatedAssault:{name:'协同猛攻',icon:'🐾',desc:'招牌:5倍攻击的兽群强袭',  mp:45, type:'dmg', mul:5, unlockLvl:60,
                    fx:{ extraHitPct:0.4 }},
    h_chimaera:  {name:'奇美拉射击',icon:'🐉',desc:'招牌:4倍攻击,对中毒/钉刺目标暴增', mp:38, type:'dmg', mul:4, unlockLvl:70,
                    fx:{ bonusPerDot:0.28 }},
  },
  shaman: {
    s_bloodlust: {name:'嗜血',     icon:'🩸', desc:'爆发:6秒内攻击+18%、攻速+25%', mp:35, type:'buff', buff:'sh_frenzy',  duration:6000, unlockLvl:26},
    s_earthShield:{name:'大地之盾',icon:'🪨', desc:'减伤:5秒内受到伤害降低40%', mp:30, type:'buff', buff:'s_barrier',  duration:5000, unlockLvl:34},
    s_healingTide:{name:'治疗之泉',icon:'💧', desc:'功能:立即恢复35%最大生命',      mp:35, type:'heal', heal:0.35,                       unlockLvl:44},
    s_stormstrike:{name:'风暴打击',icon:'⚡', desc:'特色:4倍闪电伤害',              mp:45, type:'dmg',  mul:9,                              unlockLvl:54},
    sh_earthShock:{name:'大地震击',icon:'🌎',desc:'招牌:4倍自然伤害',             mp:35, type:'dmg', mul:4, unlockLvl:60, castTime:0,
                    fx:{ }},
    sh_lavaLash: {name:'熔岩猛击',icon:'🌋',desc:'招牌:4倍火焰的漩涡释放',        mp:38, type:'dmg', mul:4, unlockLvl:70, castTime:0,
                    fx:{ extraHitPctIfBuff:{ key:'windfury', pct:0.4 } }},
  },
  paladin: {
    pa_avengingWrath:{name:'复仇之怒',icon:'⚖️',desc:'爆发:6秒内攻击+28%、暴击+12、暴伤+24',mp:40, type:'buff', buff:'pa_wrath', duration:6000, unlockLvl:26},
    pa_guardian: {name:'守护者',   icon:'🟨', desc:'减伤:5秒内受到伤害降低34%',    mp:30, type:'buff', buff:'s_mitigate', duration:5000, unlockLvl:34},
    pa_flashLight:{name:'圣光闪现',icon:'🌟', desc:'功能:立即恢复40%最大生命',      mp:35, type:'heal', heal:0.40,                       unlockLvl:44},
    pa_holyWrath:{name:'神圣风暴', icon:'🔨', desc:'特色:4倍神圣范围伤害',          mp:45, type:'dmg',  mul:9,                              unlockLvl:54},
    pa_templarVerdict:{name:'圣殿裁决',icon:'⚔️',desc:'招牌:5倍神圣伤害的裁决',     mp:45, type:'dmg', mul:5, unlockLvl:60, castTime:0,
                    fx:{ bonusStates:{ judged:0.4 } }},
    pa_hammerWrath:{name:'愤怒之锤',icon:'🔨',desc:'招牌:5倍神圣伤害,残血斩杀',     mp:38, type:'dmg', mul:5, unlockLvl:70, castTime:0,
                    fx:{ bonusVsLowHp:0.8, executeThreshold:0.35, resourceGainOnKill:10 }},
  },
  warlock: {
    wl_darkSoul: {name:'黑暗灵魂', icon:'😈', desc:'爆发:6秒内暴击+20、暴伤+38%',  mp:40, type:'buff', buff:'wl_dark',    duration:6000, unlockLvl:26},
    wl_demonSkin:{name:'恶魔皮肤', icon:'🟪', desc:'减伤:5秒内受到伤害降低40%', mp:30, type:'buff', buff:'s_barrier',  duration:5000, unlockLvl:34},
    wl_lifeTap:  {name:'生命通道', icon:'🩸', desc:'功能:6秒内吸血+20、攻击+13%',  mp:30, type:'buff', buff:'s_lifesurge',duration:6000, unlockLvl:44},
    wl_chaosBolt:{name:'混乱之箭', icon:'🟣', desc:'特色:5倍暗影火,必暴并灼烧',    mp:55, type:'dmg',  mul:10, dot:true, alwaysCrit:true,   unlockLvl:54},
    wl_maleficRapture:{name:'邪能狂涌',icon:'💜',desc:'招牌:4倍暗影伤害,痛苦越多越狠',mp:42, type:'dmg', mul:4, unlockLvl:60, castTime:0,
                    fx:{ bonusPerDot:0.28 }},
    wl_demonbolt:{name:'恶魔之箭',icon:'😈',desc:'招牌:5倍暗影火,变身期间更强',     mp:45, type:'dmg', mul:5, unlockLvl:70, castTime:0,
                    fx:{ bonusIfBuff:{ demonForm:0.5 } }},
  },
  druid: {
    d_berserk:   {name:'狂暴',     icon:'🐻', desc:'爆发:6秒内攻击+20%、攻速+20%、暴击+8', mp:35, type:'buff', buff:'d_zerk', duration:6000, unlockLvl:26},
    d_barkskin:  {name:'树皮术',   icon:'🌳', desc:'减伤:4秒内受到伤害降低34%',      mp:25, type:'buff', buff:'s_mitigate', duration:4000,  unlockLvl:34},
    d_rejuv:     {name:'回春术',   icon:'🌿', desc:'功能:立即恢复35%最大生命',      mp:30, type:'heal', heal:0.35,                       unlockLvl:44},
    d_ferociousBite:{name:'凶猛撕咬',icon:'🐾',desc:'特色:5倍攻击,吸血30%',         mp:40, type:'dmg',  mul:10, lifeSteal:0.3,               unlockLvl:54},
    d_starsurge: {name:'新月强击',icon:'🌟',desc:'招牌:4倍奥术伤害,吃月火/星界能量', mp:42, type:'dmg', mul:4, unlockLvl:60, castTime:0,
                    fx:{ bonusPerDot:0.2 }},
    d_primalWrath:{name:'野性狂怒',icon:'🐾',desc:'招牌:4倍范围撕咬,消耗连击',      mp:40, type:'dmg', mul:4, aoe:true, unlockLvl:70,
                    fx:{ }},
  },
};

(function injectNewSkills() {
  if (typeof CLASSES === 'undefined') return;
  for (const clsKey in NEW_SKILLS) {
    const cls = CLASSES[clsKey];
    if (!cls || !cls.skills) continue;
    const adds = NEW_SKILLS[clsKey];
    for (const skKey in adds) {
      if (!cls.skills[skKey]) cls.skills[skKey] = adds[skKey];  // 幂等
    }
  }
})();

const SKILL_REWORKS = {
  warrior: {
    cleave:{ desc:'对当前目标造成3倍伤害,并横扫周围敌人', aoe:true, cd:5, fx:{ resourceGain:4 } },
    thunderClap:{ desc:'对所有敌人造成2倍伤害并减速,为斩杀做准备', aoe:true, cd:8, fx:{ bonusVsLowHp:0.18, executeThreshold:0.35 } },
    battleShout:{ desc:'15秒攻击+30%,期间致死打击与斩杀额外造成伤害' },
    mortalStrike:{ desc:'3倍攻击,附带8秒凋零,对破甲目标额外造成60%伤害', cd:9, fx:{ applyTargetState:'decay2', stateDurationMs:8000, bonusStates:{ sunder:0.6 } } },
    bloodthirst:{ desc:'4倍攻击,吸血50%,并在低血时额外恢复', cd:8, fx:{ healFromDamagePct:0.25, healBonusIfSelfHpBelow:0.55, extraHealPct:0.08 } },
    execute:{ desc:'5倍攻击,消耗全部怒气,对残血与破甲目标造成更高伤害', cd:12, fx:{ bonusStates:{ sunder:0.45 }, bonusVsLowHp:0.7, executeThreshold:0.35, resourceGainOnKill:12 } },
    sunderArmor:{ desc:'3倍攻击并施加15秒破甲', cd:7, fx:{ applyTargetState:'sunder', stateDurationMs:15000, resourceGain:6 } },
    sweepingStrikes:{ desc:'5倍范围伤害,对残血敌人额外提高伤害', aoe:true, cd:18, fx:{ bonusVsLowHp:0.35, executeThreshold:0.4 } },
    bladestorm:{ desc:'8倍范围伤害,对每个被命中的敌人追加旋风斩', aoe:true, cd:24, fx:{ extraHitPct:0.35 } },
    shieldWall:{ desc:'15秒减伤50%,并在持续期间提升反击能力', cd:28 },
    w_recklessness:{ desc:'6秒内攻击+30%、暴击+12、暴伤+24,适合斩杀窗口', cd:24 },
    w_avatar:{ desc:'8秒攻防兼备,武器技和斩杀都更稳定', cd:28 },
    w_colossus:{ cd:14 },
    w_rampage:{ cd:10 },
  },
  mage: {
    arcane:{ desc:'3倍奥术伤害', cd:4, fx:{ } },
    arcaneExplosion:{ desc:'3倍范围奥术伤害', aoe:true, cd:10, fx:{ } },
    fireball:{ desc:'3倍伤害并施加点燃与8秒衰老,为炎爆与流星铺垫', cd:6, fx:{ applyTargetState:'decay', stateDurationMs:8000, applyDotKey:'skill:fireball', dotName:'点燃', dotIcon:'🔥', dotPct:0.18, dotMs:6000 } },
    frostbolt:{ desc:'3倍伤害并冰缓目标,让冰枪更致命', cd:6, fx:{ applyTargetState:'frozen', stateDurationMs:7000, bonusStates:{ slow:0.2 } } },
    iceBarrier:{ desc:'15秒受到伤害降低40%,护体存在时寒冰法术更稳' },
    pyroblast:{ desc:'7倍必暴,对点燃目标额外60%并引爆灼烧', cd:14, fx:{ bonusStates:{ dot:0.6 }, bonusPerDot:0.18, consumeDots:true, applyDotKey:'skill:pyroblast', dotName:'炎爆灼烧', dotIcon:'☄️', dotPct:0.12, dotMs:5000 } },
    blizzard:{ desc:'5倍范围伤害,对减速/冻结目标额外提高伤害', aoe:true, cd:16, fx:{ bonusStates:{ slow:0.35, frozen:0.5 } } },
    m_combustion:{ desc:'5秒内暴击+20、暴伤+40%,适合火法爆发' },
    m_meteor:{ desc:'9倍范围火焰伤害,对带灼烧目标额外增伤并附加新灼烧', aoe:true, cd:24, fx:{ bonusStates:{ dot:0.45 }, applyDotKey:'skill:m_meteor', dotName:'流星余烬', dotIcon:'☄️', dotPct:0.14, dotMs:5000 } },
  },
  priest: {
    smite:{ desc:'2倍神圣伤害,若你有真言术盾,将把部分伤害转为治疗', cd:4, fx:{ healFromDamagePct:0.2, healFromDamagePctIfBuff:{ key:'shield', pct:0.4 } } },
    shadowWord:{ desc:'3倍伤害并施加暗言术·痛与8秒凋零,为暗影技能提供联动', cd:6, fx:{ applyTargetState:'decay2', stateDurationMs:8000, applyDotKey:'skill:shadowWord', dotName:'暗言术·痛', dotIcon:'🌑', dotPct:0.16, dotMs:7000 } },
    shield:{ desc:'15秒受到伤害降低33%,并让惩击转化为额外治疗' },
    heal:{ desc:'恢复40%生命,过量治疗将转化为护盾', cd:12, fx:{ shieldFromOverhealPct:0.65 } },
    holyNova:{ desc:'3倍范围神圣伤害并自愈,敌人越多恢复越多', aoe:true, cd:10, fx:{ healFromDamagePct:0.32 } },
    powerInfusion:{ desc:'15秒攻速+50%,让惩击与心灵震爆更快成型' },
    mindBlast:{ desc:'4倍伤害,对带暗言术·痛的目标额外造成伤害,获得护盾', cd:9, fx:{ bonusPerDot:0.25, shieldFromDamagePct:0.16 } },
    p_pwShield:{ desc:'5秒受到伤害降低40%,适合戒律窗口' },
    p_holyNova:{ desc:'立即恢复40%生命,并留下短暂护盾', fx:{ shieldFromHealPct:0.25 } },
    p_mindBlast:{ desc:'9倍必暴暗影冲击,对持续伤害目标收益更高', fx:{ bonusPerDot:0.3, shieldFromDamagePct:0.18 } },
  },
  rogue: {
    sinister:{ desc:'2倍伤害,命中减速/中毒目标时更易追击', cd:4, fx:{ bonusStates:{ slow:0.2 }, resourceGain:4 } },
    backstab:{ desc:'3倍伤害,对减速/破绽目标额外造成伤害', cd:5, fx:{ bonusStates:{ slow:0.6, exposed:0.5 } } },
    poison:{ desc:'3倍伤害并施加致命毒药与8秒衰老,为终结技提供收益', cd:6, fx:{ applyTargetState:'decay', stateDurationMs:8000, applyDotKey:'skill:poison', dotName:'致命毒药', dotIcon:'🐍', dotPct:0.17, dotMs:7000 } },
    evasion:{ desc:'15秒受到伤害降低34%,帮助你撑过危险窗口' },
    kidneyShot:{ desc:'4倍伤害,击晕并顺带打断读条,同时让目标进入破绽状态', cd:18, fx:{ applyTargetState:'exposed', stateDurationMs:7000 } },
    killingSpree:{ desc:'7倍必暴,对中毒目标追加连击', cd:16, fx:{ bonusPerDot:0.22, extraHitPct:0.45 } },
    shadow:{ desc:'15秒攻击+50%,且下一个终结技必定暴击' },
    r_bladeflurry:{ desc:'6秒攻速与攻击提升,盗贼进入连打窗口' },
    r_adrenaline:{ desc:'5秒攻速+33%,更快倾泻终结技' },
    r_eviscerate:{ desc:'10倍攻击,中毒则额外增伤并引爆持续伤害', cd:14, fx:{ bonusPerDot:0.28, forceCritIfBuff:'shadowstep', consumeDots:true, applyDotKey:'skill:r_eviscerate', dotName:'撕裂伤口', dotIcon:'🩸', dotPct:0.1, dotMs:5000 } },
  },
  hunter: {
    arcaneShot:{ desc:'2倍攻击,对带钉刺目标额外提高伤害', cd:4, fx:{ bonusPerDot:0.18 } },
    serpentSting:{ desc:'3倍攻击并施加毒蛇钉刺与8秒衰老,为瞄准与爆炸射击做准备', cd:6, fx:{ applyTargetState:'decay', stateDurationMs:8000, applyDotKey:'skill:serpentSting', dotName:'毒蛇钉刺', dotIcon:'🐍', dotPct:0.16, dotMs:7000 } },
    rapidFire:{ desc:'15秒攻速+60%,让射击循环明显提速' },
    aimed:{ desc:'4倍必暴,对带钉刺目标额外提高伤害', cd:10, fx:{ bonusPerDot:0.32 } },
    multi:{ desc:'3倍范围伤害,命中的敌人越多越适合接杀戮射击', aoe:true, cd:8, fx:{ bonusVsLowHp:0.12, executeThreshold:0.4 } },
    killShot:{ desc:'7倍攻击,对残血目标造成更高伤害并在击杀后返还能量', cd:12, fx:{ bonusVsLowHp:0.8, executeThreshold:0.35, resourceGainOnKill:14 } },
    bestialWrath:{ desc:'15秒攻击+40%,野兽之怒期间高倍率技能更狠' },
    h_killCommand:{ desc:'命令宠物撕咬:5倍攻击,有宠物/印记目标时是稳定的爆发技' },
    h_explosiveShot:{ desc:'10倍爆炸射击,对带钉刺目标额外增伤并溅射附近敌人', cd:14, fx:{ bonusPerDot:0.3, splashPct:0.35 } },
  },
  shaman: {
    lightning:{ desc:'2倍闪电伤害', cd:4, fx:{ } },
    flameShock:{ desc:'3倍伤害并施加烈焰震击与8秒衰老,点燃后续爆发', cd:6, fx:{ applyTargetState:'decay', stateDurationMs:8000, applyDotKey:'skill:flameShock', dotName:'烈焰震击', dotIcon:'🔥', dotPct:0.16, dotMs:7000 } },
    earthShield:{ desc:'15秒受到伤害降低33%,并强化你的治疗波' },
    chainLightning:{ desc:'4倍范围闪电伤害', aoe:true, cd:10, fx:{ } },
    healingWave:{ desc:'恢复35%生命,过量治疗会转成大地护盾', cd:12, fx:{ shieldFromOverhealPct:0.55, shieldBonusIfBuff:{ key:'earthShield', pct:0.2 } } },
    bloodlust:{ desc:'15秒攻速+80%,让萨满进入狂风窗口' },
    windfury:{ desc:'15秒攻速+60%,期间风暴打击会额外追击' },
    s_bloodlust:{ desc:'6秒短爆发,急速更集中' },
    s_stormstrike:{ desc:'9倍风暴打击,受烈焰震击/风怒共同强化', cd:12, fx:{ bonusPerDot:0.2, bonusIfBuff:{ windfury:0.4 }, extraHitPctIfBuff:{ key:'windfury', pct:0.4 } } },
  },
  paladin: {
    judgement:{ desc:'2倍神圣伤害并施加审判与8秒衰老,为制裁与神圣风暴开路', cd:5, fx:{ applyTargetState:[{ key:'judged', durMs:12000 }, { key:'decay', durMs:8000 }] } },
    consecration:{ desc:'3倍范围神圣伤害,对被审判敌人额外提高伤害', aoe:true, cd:10, fx:{ bonusStates:{ judged:0.35 } } },
    holyLight:{ desc:'恢复40%生命,过量治疗会化为圣光护盾', cd:12, fx:{ shieldFromOverhealPct:0.75 } },
    crusader:{ desc:'3倍必暴,对被审判目标额外提高伤害并回复生命', cd:8, fx:{ bonusStates:{ judged:0.55 }, healFromDamagePct:0.22 } },
    blessingKings:{ desc:'15秒全属性+20%,适合长线战斗' },
    avengingWrath:{ desc:'15秒攻击+50%,配合审判窗口爆发' },
    divineShield:{ desc:'15秒减伤80%,濒危时强保命' },
    pa_avengingWrath:{ desc:'6秒爆发更锐利' },
    pa_flashLight:{ desc:'立即恢复40%生命,并留下一层护盾', cd:9, fx:{ shieldFromHealPct:0.3 } },
    pa_holyWrath:{ desc:'9倍范围神圣风暴,对被审判敌人更狠', aoe:true, cd:16, fx:{ bonusStates:{ judged:0.45 } } },
  },
  warlock: {
    shadowBolt:{ desc:'3倍暗影伤害,目标每多一种痛苦效果伤害越高', cd:5, fx:{ bonusPerDot:0.18 } },
    immolate:{ desc:'3倍火焰伤害并施加献祭,和腐蚀术可同时存在', cd:6, fx:{ applyDotKey:'skill:immolate', dotName:'献祭', dotIcon:'🔥', dotPct:0.17, dotMs:7000 } },
    corruption:{ desc:'3倍暗影伤害并施加腐蚀术,是术士循环的起点', cd:6, fx:{ applyDotKey:'skill:corruption', dotName:'腐蚀术', dotIcon:'🧿', dotPct:0.15, dotMs:8000 } },
    unstableAffliction:{ desc:'4倍伤害并施加痛苦无常与8秒凋零', cd:7, fx:{ applyTargetState:'decay2', stateDurationMs:8000, applyDotKey:'skill:unstableAffliction', dotName:'痛苦无常', dotIcon:'💜', dotPct:0.18, dotMs:8000 } },
    drainLife:{ desc:'4倍吸取生命,低血时额外治疗并留下护盾', cd:12, fx:{ healFromDamagePct:0.35, healBonusIfSelfHpBelow:0.6, shieldFromDamagePct:0.12 } },
    fear:{ desc:'3倍伤害并减速,让献祭与混乱之箭更容易打满', cd:10, fx:{ applyTargetState:'terror', stateDurationMs:6000 } },
    chaosBolt:{ desc:'8倍混乱之箭,引爆痛苦', cd:16, fx:{ bonusPerDot:0.26, consumeDots:true, splashPct:0.25 } },
    incinerate:{ desc:'5倍烧尽,对痛苦缠身的目标额外提高伤害', cd:8, fx:{ bonusPerDot:0.22 } },
    wl_darkSoul:{ desc:'6秒暗影增幅,非常适合多DOT爆发' },
    wl_lifeTap:{ desc:'6秒吸血+20与攻击+13%,配合生命通道续航' },
    wl_chaosBolt:{ desc:'10倍混乱之箭,必暴,引爆痛苦', cd:18, fx:{ bonusPerDot:0.32, consumeDots:true, splashPct:0.35 } },
  },
  druid: {
    wrath:{ desc:'2倍自然伤害,对带月火术的目标额外提高伤害', cd:4, fx:{ bonusPerDot:0.2 } },
    swipe:{ desc:'2倍范围横扫,对残血敌人额外提高伤害', aoe:true, cd:8, fx:{ bonusVsLowHp:0.22, executeThreshold:0.4 } },
    rejuvenation:{ desc:'恢复35%生命,过量治疗会化为自然护盾', cd:10, fx:{ shieldFromOverhealPct:0.5 } },
    moonfire:{ desc:'3倍伤害并施加月火术与8秒衰老,是平衡与野性的共同起点', cd:6, fx:{ applyTargetState:'decay', stateDurationMs:8000, applyDotKey:'skill:moonfire', dotName:'月火术', dotIcon:'🌙', dotPct:0.16, dotMs:7000 } },
    starfire:{ desc:'5倍奥术伤害', fx:{ } },
    bite:{ desc:'4倍必暴,对带月火术或残血目标额外提高伤害', cd:10, fx:{ bonusPerDot:0.24, bonusVsLowHp:0.5, executeThreshold:0.35 } },
    berserk:{ desc:'15秒攻击+40%攻速+30%,野性窗口全面强化' },
    barkskin:{ desc:'15秒减伤60%,帮助德鲁伊稳住回复节奏' },
    d_berserk:{ desc:'6秒短爆发,野性全开' },
    d_rejuv:{ desc:'立即恢复35%生命,并留下自然护盾', cd:8, fx:{ shieldFromHealPct:0.25 } },
    d_ferociousBite:{ desc:'10倍凶猛撕咬,对残血与月火目标额外提高伤害', cd:14, fx:{ bonusPerDot:0.3, bonusVsLowHp:0.55, executeThreshold:0.35 } },
  },
};

(function injectSkillReworks() {
  if (typeof CLASSES === 'undefined') return;
  for (const [clsKey, skills] of Object.entries(SKILL_REWORKS)) {
    const cls = CLASSES[clsKey];
    if (!cls || !cls.skills) continue;
    for (const [skillKey, patch] of Object.entries(skills)) {
      if (!cls.skills[skillKey]) continue;
      Object.assign(cls.skills[skillKey], patch);
    }
  }
})();

const CLASS_MECHANIC_SKILL_PATCHES = {
  warrior: {
    shieldWall:{ desc:'15秒减伤50%', fx:{ } },
    challengingShout:{ desc:'10秒减伤并嘲讽战场', buff:'w_shieldBlock', fx:{ } },
    w_ironwall:{ desc:'5秒钢铁壁垒', buff:'w_ironwall', fx:{ } },
    thunderClap:{ desc:'范围雷霆一击,降低敌速', fx:{ bonusVsLowHp:0.18, executeThreshold:0.35 } },
  },
  mage: {
    dragonBreath:{ desc:'瞬发龙息造成火焰伤害,对点燃目标额外提高并刷新炽热', fx:{ bonusStates:{ dot:0.35 }, applyDotKey:'skill:dragonBreath', dotName:'龙息余焰', dotIcon:'🐲', dotPct:0.12, dotMs:5000 } },
    slow:{ desc:'减速并施加冻结印记,冰枪术和暴风雪会吃到碎裂收益', fx:{ applyTargetState:[{ key:'frozen', durMs:7000 }] } },
    timeWarp:{ desc:'15秒时间扭曲', fx:{ } },
    m_arcanePower:{ desc:'5秒奥术强化', fx:{ } },
  },
  priest: {
    shield:{ desc:'15秒真言术盾,同时给随从施加恩典护盾', fx:{ companionShieldPct:0.10, companionBuff:'p_grace', companionBuffMs:10000 } },
    p_pwShield:{ desc:'5秒强力真言术盾,同步给随从加盾和恩典', fx:{ companionShieldPct:0.12, companionBuff:'p_grace', companionBuffMs:10000 } },
    heal:{ desc:'治疗主角并让随从获得溅射治疗与恩典', fx:{ shieldFromOverhealPct:0.65, companionHealPct:0.28, companionShieldPct:0.05, companionBuff:'p_grace', companionBuffMs:10000 } },
    p_holyNova:{ desc:'立即恢复生命,并让随从获得治疗、护盾和恩典', fx:{ shieldFromHealPct:0.25, companionHealPct:0.22, companionShieldPct:0.08, companionBuff:'p_grace', companionBuffMs:10000 } },
    powerInfusion:{ desc:'15秒能量灌注,主角和随从一起获得急速与恩典', fx:{ companionBuff:'p_grace', companionBuffMs:12000, companionShieldPct:0.06 } },
    divineHymn:{ desc:'神圣赞美诗大治疗,会同时治疗随从并给双方加护盾', fx:{ companionHealPct:0.40, companionShieldPct:0.10, companionBuff:'p_grace', companionBuffMs:12000 } },
  },
  hunter: {
    summonPet:{ desc:'召唤宠物持续作战', fx:{ } },
    huntersMark:{ desc:'猎人印记施加破绽和钉刺窗口', fx:{ applyTargetState:[{ key:'marked', durMs:14000 }, { key:'exposed', durMs:9000 }] } },
    bestialWrath:{ desc:'15秒攻击+40%,强化猎人与宠物', fx:{ } },
    h_killCommand:{ desc:'命令宠物撕咬:5倍攻击,宠物在场或印记目标时更痛', fx:{ bonusStates:{ marked:0.25 } } },
    h_coordinatedAssault:{ desc:'兽群协同猛攻', fx:{ extraHitPct:0.45, extraHitPctIfSummon:0.35 } },
    stampede:{ desc:'兽群奔腾召唤多只野兽', fx:{ } },
  },
  shaman: {
    earthShield:{ desc:'大地之盾保护主角与随从', fx:{ companionShieldPct:0.08, companionBuff:'sh_ancestral', companionBuffMs:10000 } },
    s_earthShield:{ desc:'强力大地之盾,同步保护随从', fx:{ companionShieldPct:0.10, companionBuff:'sh_ancestral', companionBuffMs:10000 } },
    healingWave:{ desc:'治疗主角,过量转盾,恢复专精会额外治疗随从', fx:{ shieldFromOverhealPct:0.55, shieldBonusIfBuff:{ key:'earthShield', pct:0.2 }, companionHealPct:0.24, companionShieldPct:0.05, companionBuff:'sh_ancestral', companionBuffMs:9000 } },
    s_healingTide:{ desc:'治疗之泉涌起,同时治疗随从并给双方图腾护持', fx:{ companionHealPct:0.30, companionShieldPct:0.07, companionBuff:'sh_ancestral', companionBuffMs:10000 } },
    spiritLink:{ desc:'灵魂链接让主角与随从互相分担压力', fx:{ companionHealPct:0.18, companionShieldPct:0.12, companionBuff:'sh_ancestral', companionBuffMs:12000 } },
    thunderstorm:{ desc:'雷霆风暴击退战场', fx:{ applyTargetState:'shocked', stateDurationMs:8000 } },
  },
  paladin: {
    blessingKings:{ desc:'王者祝福提高属性,防骑依靠祝福滚回复和护盾', fx:{ companionBuff:'pa_devotion', companionBuffMs:12000, companionShieldPct:0.08 } },
    sacredShield:{ desc:'圣洁护盾,同时保护随从', fx:{ companionBuff:'pa_devotion', companionBuffMs:12000, companionShieldPct:0.10 } },
    divineShield:{ desc:'圣盾术高额减伤', fx:{ companionShieldPct:0.08, companionBuff:'pa_devotion', companionBuffMs:10000 } },
    pa_guardian:{ desc:'守护者减伤,随从同步获得虔诚祝福', fx:{ companionBuff:'pa_devotion', companionBuffMs:10000, companionShieldPct:0.08 } },
    holyLight:{ desc:'圣光术恢复生命', fx:{ shieldFromOverhealPct:0.75, companionHealPct:0.20, companionShieldPct:0.06, companionBuff:'pa_devotion', companionBuffMs:9000 } },
    flashOfLight:{ desc:'圣光闪现快速救急,同时给随从小治疗', fx:{ shieldFromHealPct:0.22, companionHealPct:0.16, companionShieldPct:0.04, companionBuff:'pa_devotion', companionBuffMs:7000 } },
    pa_flashLight:{ desc:'瞬发圣光闪现,随从同步获得治疗与虔诚护持', fx:{ shieldFromHealPct:0.3, companionHealPct:0.22, companionShieldPct:0.08, companionBuff:'pa_devotion', companionBuffMs:9000 } },
    hammerOfRighteous:{ desc:'正义之锤对被审判目标更痛', fx:{ bonusStates:{ judged:0.40 } } },
  },
  warlock: {
    inferno:{ desc:'召唤地狱火,每个恶魔在场都会让恶魔之箭更强', fx:{ } },
    metamorphosis:{ desc:'恶魔变身,强化恶魔之箭、吸血和恶魔召唤循环', fx:{ } },
    shadowFury:{ desc:'暗影之怒范围压制,对多DOT目标额外提高并散播痛苦', fx:{ bonusPerDot:0.18, spreadDotsPct:0.45, applyTargetState:'terror', stateDurationMs:7000 } },
    soulFire:{ desc:'灵魂之火必暴,目标痛苦越多越痛并转化为护盾', fx:{ bonusPerDot:0.25, shieldFromDamagePct:0.10 } },
    wl_demonbolt:{ desc:'恶魔之箭,恶魔形态或召唤物在场时都会强化', fx:{ bonusIfBuff:{ demonForm:0.5 }, extraHitPctIfSummon:0.30 } },
  },
  druid: {
    rejuvenation:{ desc:'回春术治疗主角,恢复专精会同步滋养随从并叠自然调和', fx:{ shieldFromOverhealPct:0.5, companionHealPct:0.22, companionShieldPct:0.05, companionBuff:'d_lifebloom', companionBuffMs:10000 } },
    wildGrowth:{ desc:'野性成长治疗主角和随从,叠自然调和', fx:{ companionHealPct:0.28, companionShieldPct:0.06, companionBuff:'d_lifebloom', companionBuffMs:10000 } },
    tranquility:{ desc:'宁静大量治疗,为随从和主角留下自然护盾', fx:{ companionHealPct:0.38, companionShieldPct:0.10, companionBuff:'d_lifebloom', companionBuffMs:12000 } },
    barkskin:{ desc:'树皮术减伤,同时给随从套上生命绽放', fx:{ companionShieldPct:0.08, companionBuff:'d_lifebloom', companionBuffMs:10000 } },
    entanglingRoots:{ desc:'纠缠根须施加缠绕,平衡/恢复德可借自然调和强化后续伤害', fx:{ applyTargetState:'rooted', stateDurationMs:9000 } },
    hurricane:{ desc:'飓风范围伤害,会消耗1层自然调和打出额外风暴', fx:{ applyTargetState:'slow', stateDurationMs:6000 } },
  },
};

(function injectClassMechanicSkillPatches() {
  if (typeof CLASSES === 'undefined') return;
  for (const [clsKey, skills] of Object.entries(CLASS_MECHANIC_SKILL_PATCHES)) {
    const cls = CLASSES[clsKey];
    if (!cls || !cls.skills) continue;
    for (const [skillKey, patch] of Object.entries(skills)) {
      if (!cls.skills[skillKey]) continue;
      const sk = cls.skills[skillKey];
      const mergedFx = Object.assign({}, sk.fx || {}, patch.fx || {});
      Object.assign(sk, patch);
      if (Object.keys(mergedFx).length) sk.fx = mergedFx;
    }
  }
})();

const SPEC_SIGNATURE_SKILLS = {
  warrior: {
    w_overpower:{ name:'压制', icon:'⚔️', desc:'武器专精:4倍攻击', mp:24, type:'dmg', mul:4, unlockLvl:16, fx:{ bonusStates:{ sunder:0.45 } } },
    w_ragingBlow:{ name:'怒击', icon:'😡', desc:'狂暴专精:4倍双持猛击,叠暴怒并追加一次轻击', mp:26, type:'dmg', mul:4, unlockLvl:16, fx:{ extraHitPct:0.25 } },
    w_shieldSlam:{ name:'盾牌猛击', icon:'🛡️', desc:'防护专精:3倍盾击', mp:22, type:'dmg', mul:3, unlockLvl:1, fx:{ shieldFromDamagePct:0.12 } },
    w_revenge:{ name:'复仇', icon:'🧱', desc:'防护专精:4倍反击', mp:28, type:'dmg', mul:4, unlockLvl:24, fx:{ extraHitPctIfBuff:{ key:'w_shieldBlock', pct:0.35 } } },
  },
  mage: {
    m_arcaneBlast:{ name:'奥术冲击', icon:'🔷', desc:'奥术专精:3倍奥术伤害', mp:18, type:'dmg', mul:3, unlockLvl:1, castTime:1.8, fx:{ } },
    m_livingBomb:{ name:'活动炸弹', icon:'💣', desc:'火焰专精:3倍火焰伤害并附加活动炸弹,为炎爆/流星铺点燃', mp:26, type:'dmg', mul:3, dot:true, unlockLvl:18, castTime:0, fx:{ applyTargetState:'decay', stateDurationMs:8000, applyDotKey:'skill:m_livingBomb', dotName:'活动炸弹', dotIcon:'💣', dotPct:0.2, dotMs:8000 } },
    m_frozenOrb:{ name:'冰冻宝珠', icon:'🧊', desc:'冰霜专精:4倍范围冰霜伤害', mp:36, type:'dmg', mul:4, aoe:true, unlockLvl:18, castTime:0, fx:{ applyTargetState:[{ key:'frozen', durMs:8000 }, { key:'slow', durMs:8000 }] } },
  },
  priest: {
    p_prayerMending:{ name:'愈合祷言', icon:'✨', desc:'神圣专精:恢复生命,并给随从弹跳治疗与恩典', mp:32, type:'heal', heal:0.32, unlockLvl:16, fx:{ companionHealPct:0.22, companionShieldPct:0.05, companionBuff:'p_grace', companionBuffMs:10000 } },
    p_devouringPlague:{ name:'噬灵疫病', icon:'🦠', desc:'暗影专精:4倍暗影伤害,目标痛苦越多越强并治疗自身', mp:34, type:'dmg', mul:4, dot:true, unlockLvl:18, fx:{ bonusPerDot:0.28, healFromDamagePct:0.28 } },
  },
  rogue: {
    r_mutilate:{ name:'毁伤', icon:'🗡️', desc:'刺杀专精:4倍攻击', mp:28, type:'dmg', mul:4, unlockLvl:16, fx:{ bonusPerDot:0.3 } },
    r_bladeRush:{ name:'剑刃冲刺', icon:'⚔️', desc:'战斗专精:4倍攻击', mp:30, type:'dmg', mul:4, unlockLvl:18, fx:{ extraHitPct:0.28 } },
    r_shadowDance:{ name:'暗影之舞', icon:'🌑', desc:'敏锐专精:6秒进入暗影爆发,暗袭/背刺更致命', mp:30, type:'buff', buff:'shadowstep', duration:6000, unlockLvl:22 },
  },
  hunter: {
    h_barbedShot:{ name:'倒刺射击', icon:'🐾', desc:'兽王专精:3倍射击,让宠物追击', mp:22, type:'dmg', mul:3, unlockLvl:1, fx:{ extraHitPctIfSummon:0.25 } },
    h_preciseShot:{ name:'精确射击', icon:'🎯', desc:'射击专精:4倍远程伤害,对猎人印记目标额外提高', mp:30, type:'dmg', mul:4, unlockLvl:16, fx:{ bonusStates:{ marked:0.45, exposed:0.3 } } },
    h_wildfireBomb:{ name:'野火炸弹', icon:'💣', desc:'生存专精:4倍火焰范围伤害,附加持续灼烧', mp:34, type:'dmg', mul:4, aoe:true, dot:true, unlockLvl:18, fx:{ applyDotKey:'skill:h_wildfireBomb', dotName:'野火', dotIcon:'💣', dotPct:0.18, dotMs:7000, splashPct:0.25 } },
  },
  shaman: {
    sh_elementalBlast:{ name:'元素冲击', icon:'🌋', desc:'元素专精:4倍元素伤害', mp:34, type:'dmg', mul:4, unlockLvl:18, fx:{ } },
    sh_crashLightning:{ name:'毁灭闪电', icon:'⚡', desc:'增强专精:4倍范围近战闪电,叠漩涡并触发风怒追击', mp:32, type:'dmg', mul:4, aoe:true, unlockLvl:18, fx:{ extraHitPctIfBuff:{ key:'windfury', pct:0.35 } } },
    sh_riptide:{ name:'激流', icon:'🌊', desc:'恢复专精:快速治疗主角和随从', mp:28, type:'heal', heal:0.28, unlockLvl:1, fx:{ companionHealPct:0.18, companionBuff:'sh_ancestral', companionBuffMs:9000 } },
  },
  paladin: {
    pa_beacon:{ name:'圣光道标', icon:'🌟', desc:'神圣专精:治疗主角并把一部分圣光转给随从', mp:30, type:'heal', heal:0.30, unlockLvl:16, fx:{ companionHealPct:0.24, companionShieldPct:0.06, companionBuff:'pa_devotion', companionBuffMs:10000 } },
    pa_shieldRighteous:{ name:'正义盾击', icon:'🛡️', desc:'防护专精:3倍盾击,获得护盾', mp:24, type:'dmg', mul:3, unlockLvl:1, fx:{ shieldFromDamagePct:0.16 } },
    pa_bladeJustice:{ name:'公正之剑', icon:'⚔️', desc:'惩戒专精:4倍神圣攻击', mp:30, type:'dmg', mul:4, unlockLvl:16, fx:{ bonusStates:{ judged:0.5 } } },
  },
  warlock: {
    wl_agony:{ name:'痛楚', icon:'💜', desc:'痛苦专精:2倍暗影伤害', mp:20, type:'dmg', mul:2, dot:true, unlockLvl:1, fx:{ applyDotKey:'skill:wl_agony', dotName:'痛楚', dotIcon:'💜', dotPct:0.16, dotMs:9000 } },
    wl_handGuldan:{ name:'古尔丹之手', icon:'😈', desc:'恶魔学识专精:4倍暗影火,恶魔在场时追加追击', mp:34, type:'dmg', mul:4, unlockLvl:16, fx:{ extraHitPctIfSummon:0.35 } },
    wl_conflagrate:{ name:'燃烧', icon:'🔥', desc:'毁灭专精:瞬发火焰爆发', mp:26, type:'dmg', mul:4, unlockLvl:16, castTime:0, fx:{ bonusPerDot:0.22 } },
  },
  druid: {
    d_eclipse:{ name:'星涌术', icon:'🌠', desc:'平衡专精:4倍星界伤害', mp:34, type:'dmg', mul:4, unlockLvl:16, fx:{ } },
    d_rake:{ name:'斜掠', icon:'🐾', desc:'野性专精:3倍流血攻击', mp:24, type:'dmg', mul:3, dot:true, unlockLvl:1, fx:{ applyDotKey:'skill:d_rake', dotName:'斜掠流血', dotIcon:'🐾', dotPct:0.16, dotMs:7000 } },
    d_lifebloomSpell:{ name:'生命绽放', icon:'🌿', desc:'恢复专精:恢复生命,过量治疗转护盾并强化随从', mp:30, type:'heal', heal:0.30, unlockLvl:16, fx:{ shieldFromOverhealPct:0.55, companionHealPct:0.20, companionBuff:'d_lifebloom', companionBuffMs:10000 } },
  },
};

(function injectSpecSignatureSkills() {
  if (typeof CLASSES === 'undefined') return;
  for (const [clsKey, skills] of Object.entries(SPEC_SIGNATURE_SKILLS)) {
    const cls = CLASSES[clsKey];
    if (!cls || !cls.skills) continue;
    for (const [skillKey, sk] of Object.entries(skills)) {
      if (!cls.skills[skillKey]) cls.skills[skillKey] = sk;
    }
  }
})();

const SPEC_EXTRA_SKILLS = {
  warrior: {
    w_skullsplitter:{ name:'碎颅打击', icon:'🪓', desc:'武器专精:4倍攻击', mp:22, type:'dmg', mul:4, unlockLvl:28, fx:{ resourceGain:8 } },
    w_warbreaker:{ name:'灭战者', icon:'🔨', desc:'武器专精:范围破甲重击,对破甲目标更强', mp:42, type:'dmg', mul:5, aoe:true, unlockLvl:52, fx:{ applyTargetState:'sunder', stateDurationMs:15000, bonusStates:{ sunder:0.35 } } },
    w_bloodbath:{ name:'浴血奋战', icon:'🩸', desc:'狂暴专精:4倍流血攻击,叠暴怒并吸血', mp:28, type:'dmg', mul:4, dot:true, lifeSteal:0.25, unlockLvl:30, fx:{ } },
    w_odynFury:{ name:'奥丁之怒', icon:'⚡', desc:'狂暴专精:范围烈焰猛击,消耗暴怒造成爆发', mp:46, type:'dmg', mul:6, aoe:true, unlockLvl:58, fx:{ } },
    w_shieldCharge:{ name:'盾牌冲锋', icon:'🛡️', desc:'防护专精:冲锋盾击,获得护盾', mp:26, type:'dmg', mul:4, unlockLvl:32, fx:{ shieldFromDamagePct:0.18 } },
    w_lastStand:{ name:'破釜沉舟', icon:'⛰️', desc:'防护专精:立即恢复生命并强化下一轮反震', mp:24, type:'heal', heal:0.30, unlockLvl:48, fx:{ shieldFromHealPct:0.30 } },
  },
  mage: {
    m_touchMagi:{ name:'大法师之触', icon:'🔮', desc:'奥术专精:施加奥术印记,后续奥术伤害更高', mp:30, type:'dmg', mul:3, unlockLvl:24, fx:{ applyTargetState:'exposed', stateDurationMs:9000 } },
    m_arcaneSurge:{ name:'奥术涌动', icon:'🌌', desc:'奥术专精:终结技,造成爆发伤害并回复资源', mp:48, type:'dmg', mul:6, unlockLvl:56, fx:{ resourceGain:12 } },
    m_fireBlast:{ name:'火焰冲击', icon:'🔥', desc:'火焰专精:瞬发火焰暴击窗口', mp:24, type:'dmg', mul:3, alwaysCrit:true, unlockLvl:24, castTime:0, fx:{ } },
    m_flamestrike:{ name:'烈焰风暴', icon:'🌋', desc:'火焰专精:范围火焰伤害,点燃所有敌人', mp:44, type:'dmg', mul:5, aoe:true, dot:true, unlockLvl:50, fx:{ applyDotKey:'skill:m_flamestrike', dotName:'烈焰风暴', dotIcon:'🌋', dotPct:0.14, dotMs:7000 } },
    m_flurry:{ name:'冰风暴', icon:'🌨️', desc:'冰霜专精:冻结目标', mp:28, type:'dmg', mul:3, unlockLvl:24, castTime:0, fx:{ applyTargetState:{ key:'frozen', durMs:8000 } } },
    m_cometStorm:{ name:'彗星风暴', icon:'☄️', desc:'冰霜专精:范围冰霜爆发,对冻结目标额外提高', mp:46, type:'dmg', mul:5, aoe:true, unlockLvl:54, fx:{ bonusStates:{ frozen:0.55, slow:0.25 } } },
  },
  priest: {
    p_schism:{ name:'教派分歧', icon:'⚖️', desc:'戒律专精:4倍神圣伤害,让后续惩罚/惩击更强', mp:28, type:'dmg', mul:4, unlockLvl:24, fx:{ applyTargetState:'exposed', stateDurationMs:8000, shieldFromDamagePct:0.12 } },
    p_powerBarrier:{ name:'真言术·障', icon:'🛡️', desc:'戒律专精:大护盾,主角和随从一起获得恩典', mp:42, type:'buff', buff:'p_grace', duration:10000, unlockLvl:52, fx:{ companionShieldPct:0.12, companionBuff:'p_grace', companionBuffMs:10000 } },
    p_serenity:{ name:'圣言术·静', icon:'🌟', desc:'神圣专精:强效单体治疗,过量治疗转护盾', mp:38, type:'heal', heal:0.45, unlockLvl:28, fx:{ shieldFromOverhealPct:0.80, companionHealPct:0.14 } },
    p_prayerHealing:{ name:'治疗祷言', icon:'🙏', desc:'神圣专精:治疗主角并溅射治疗随从', mp:44, type:'heal', heal:0.36, unlockLvl:50, fx:{ companionHealPct:0.30, companionShieldPct:0.06 } },
    p_mindFlay:{ name:'精神鞭笞', icon:'🌀', desc:'暗影专精:暗影引导伤害', mp:24, type:'dmg', mul:3, unlockLvl:24, fx:{ bonusPerDot:0.18 } },
    p_shadowCrash:{ name:'暗影冲撞', icon:'🌌', desc:'暗影专精:范围暗影爆发,对持续伤害目标更强', mp:46, type:'dmg', mul:5, aoe:true, unlockLvl:54, fx:{ bonusPerDot:0.26 } },
  },
  rogue: {
    r_garrote:{ name:'锁喉', icon:'🩸', desc:'刺杀专精:流血起手,附加持续伤害', mp:24, type:'dmg', mul:3, dot:true, unlockLvl:24, fx:{ } },
    r_kingsbane:{ name:'君王之灾', icon:'🐍', desc:'刺杀专精:毒药终结技,目标DOT越多越强', mp:42, type:'dmg', mul:5, unlockLvl:56, fx:{ bonusPerDot:0.32 } },
    r_betweenEyes:{ name:'正中眉心', icon:'🎯', desc:'战斗专精:手枪终结技', mp:34, type:'dmg', mul:5, alwaysCrit:true, unlockLvl:34, fx:{ } },
    r_rollBones:{ name:'命运骨骰', icon:'🎲', desc:'战斗专精:短爆发', mp:28, type:'buff', buff:'s_haste', duration:7000, unlockLvl:46, fx:{ } },
    r_secretTechnique:{ name:'袖剑风暴', icon:'🌑', desc:'敏锐专精:范围暗影终结,破绽目标额外提高', mp:42, type:'dmg', mul:5, aoe:true, unlockLvl:50, fx:{ bonusStates:{ exposed:0.45 } } },
    r_gloomblade:{ name:'幽暗之刃', icon:'🗡️', desc:'敏锐专精:暗影背刺,叠连击并制造破绽', mp:24, type:'dmg', mul:3, unlockLvl:24, fx:{ applyTargetState:'exposed', stateDurationMs:7000 } },
  },
  hunter: {
    h_bestialCleave:{ name:'野兽顺劈', icon:'🐾', desc:'兽王专精:宠物范围撕咬,召唤物在场时追加追击', mp:30, type:'dmg', mul:4, aoe:true, unlockLvl:28, fx:{ extraHitPctIfSummon:0.30 } },
    h_direBeast:{ name:'凶暴野兽', icon:'🐺', desc:'兽王专精:召唤野兽助战', mp:36, type:'summon', summonCount:1, summonPower:0.75, summonDuration:14000, unlockLvl:46, fx:{ } },
    h_doubleTap:{ name:'二连发', icon:'🎯', desc:'射击专精:下个强力射击窗口,叠破绽并提高爆发', mp:28, type:'buff', buff:'h_burst', duration:6000, unlockLvl:36, fx:{ } },
    h_trueshot:{ name:'百发百中', icon:'🏹', desc:'射击专精:长弓爆发,提高攻速与暴击窗口', mp:42, type:'buff', buff:'rapidFire', duration:10000, unlockLvl:54 },
    h_butchery:{ name:'屠戮', icon:'🪓', desc:'生存专精:近战范围劈砍,对灼烧/中毒目标更强', mp:30, type:'dmg', mul:4, aoe:true, unlockLvl:32, fx:{ bonusPerDot:0.22 } },
    h_mongooseBite:{ name:'猫鼬撕咬', icon:'🦷', desc:'生存专精:单体连击,目标DOT越多伤害越高', mp:28, type:'dmg', mul:4, unlockLvl:42, fx:{ bonusPerDot:0.26, extraHitPct:0.20 } },
  },
  shaman: {
    sh_lavaBurst2:{ name:'熔岩爆裂·过载', icon:'🌋', desc:'元素专精:对烈焰震击目标必定暴击并叠雷霆', mp:34, type:'dmg', mul:4, alwaysCrit:true, unlockLvl:30, fx:{ bonusPerDot:0.22 } },
    sh_stormkeeper:{ name:'风暴守护者', icon:'⛈️', desc:'元素专精:短爆发', mp:38, type:'buff', buff:'s_empower', duration:7000, unlockLvl:52, fx:{ } },
    sh_feralSpirit:{ name:'幽魂狼', icon:'🐺', desc:'增强专精:召唤幽魂狼助战', mp:36, type:'summon', summonCount:2, summonPower:0.45, summonDuration:12000, unlockLvl:40, fx:{ } },
    sh_sundering:{ name:'裂地术', icon:'🌎', desc:'增强专精:范围地裂,消耗漩涡造成爆发', mp:42, type:'dmg', mul:5, aoe:true, unlockLvl:58, fx:{ } },
    sh_chainHeal:{ name:'治疗链', icon:'🔗', desc:'恢复专精:治疗主角和随从', mp:38, type:'heal', heal:0.34, unlockLvl:32, fx:{ companionHealPct:0.28, companionShieldPct:0.05 } },
    sh_cloudburst:{ name:'暴雨图腾', icon:'🌧️', desc:'恢复专精:治疗后留下护盾', mp:42, type:'heal', heal:0.28, unlockLvl:56, fx:{ shieldFromHealPct:0.45, companionShieldPct:0.10 } },
  },
  paladin: {
    pa_holyShock:{ name:'神圣震击', icon:'✨', desc:'神圣专精:瞬发治疗/伤害,给随从圣光护盾', mp:26, type:'heal', heal:0.26, unlockLvl:24, fx:{ companionHealPct:0.16, companionShieldPct:0.06, companionBuff:'pa_devotion', companionBuffMs:9000 } },
    pa_lightDawn:{ name:'黎明之光', icon:'🌅', desc:'神圣专精:群体圣光治疗,强化随从支援', mp:44, type:'heal', heal:0.38, unlockLvl:54, fx:{ companionHealPct:0.32, companionShieldPct:0.08 } },
    pa_avengerShield:{ name:'复仇者之盾', icon:'🛡️', desc:'防护专精:盾牌弹射,沉默战场', mp:30, type:'dmg', mul:4, aoe:true, unlockLvl:30, fx:{ shieldFromDamagePct:0.10 } },
    pa_ardentDefender:{ name:'炽热防御者', icon:'🔥', desc:'防护专精:减伤并在危急时回血', mp:34, type:'buff', buff:'pa_devotion', duration:8000, unlockLvl:50, fx:{ companionShieldPct:0.08 } },
    pa_wakeAshes:{ name:'灰烬觉醒', icon:'🔥', desc:'惩戒专精:范围圣焰', mp:46, type:'dmg', mul:5, aoe:true, unlockLvl:48, fx:{ applyTargetState:'judged', stateDurationMs:10000 } },
    pa_finalReckoning:{ name:'最终清算', icon:'⚖️', desc:'惩戒专精:对审判目标造成巨额神圣爆发', mp:52, type:'dmg', mul:7, unlockLvl:64, fx:{ bonusStates:{ judged:0.65 } } },
  },
  warlock: {
    wl_haunt:{ name:'鬼影缠身', icon:'👻', desc:'痛苦专精:暗影缠身,提高后续DOT爆发', mp:30, type:'dmg', mul:4, dot:true, unlockLvl:28, fx:{ bonusPerDot:0.22 } },
    wl_seedCorruption:{ name:'腐蚀之种', icon:'🌱', desc:'痛苦专精:范围腐蚀,多DOT铺场', mp:46, type:'dmg', mul:5, aoe:true, dot:true, unlockLvl:54, fx:{ applyDotKey:'skill:wl_seedCorruption', dotName:'腐蚀之种', dotIcon:'🌱', dotPct:0.16, dotMs:8000 } },
    wl_callDreadstalkers:{ name:'召唤恐惧猎犬', icon:'🐺', desc:'恶魔学识专精:召唤恶魔猎犬,强化恶魔之箭', mp:38, type:'summon', summonCount:2, summonPower:0.48, summonDuration:12000, unlockLvl:34, fx:{ } },
    wl_implosion:{ name:'内爆', icon:'💥', desc:'恶魔学识专精:恶魔在场时范围爆发', mp:40, type:'dmg', mul:5, aoe:true, unlockLvl:52, fx:{ extraHitPctIfSummon:0.45 } },
    wl_rainFire:{ name:'火焰之雨', icon:'🌧️', desc:'毁灭专精:范围火雨', mp:44, type:'dmg', mul:5, aoe:true, dot:true, unlockLvl:44, fx:{ applyDotKey:'skill:wl_rainFire', dotName:'火焰之雨', dotIcon:'🔥', dotPct:0.14, dotMs:7000 } },
    wl_cataclysm:{ name:'大灾变', icon:'☄️', desc:'毁灭专精:大范围混乱爆发,对献祭目标更强', mp:56, type:'dmg', mul:7, aoe:true, unlockLvl:62, fx:{ bonusPerDot:0.30 } },
  },
  druid: {
    d_sunfire:{ name:'阳炎术', icon:'☀️', desc:'平衡专精:范围太阳灼烧', mp:28, type:'dmg', mul:3, aoe:true, dot:true, unlockLvl:24, fx:{ applyDotKey:'skill:d_sunfire', dotName:'阳炎术', dotIcon:'☀️', dotPct:0.14, dotMs:7000 } },
    d_starfall:{ name:'星辰坠落', icon:'🌠', desc:'平衡专精:范围星界爆发,星界能量越高越强', mp:46, type:'dmg', mul:5, aoe:true, unlockLvl:56, fx:{ } },
    d_shred:{ name:'撕碎', icon:'🗡️', desc:'野性专精:高频爪击', mp:24, type:'dmg', mul:3, unlockLvl:24, fx:{ bonusPerDot:0.18 } },
    d_rip:{ name:'割裂', icon:'🩸', desc:'野性专精:终结技,造成流血爆发', mp:38, type:'dmg', mul:4, dot:true, unlockLvl:44, fx:{ applyDotKey:'skill:d_rip', dotName:'割裂', dotIcon:'🩸', dotPct:0.20, dotMs:8000 } },
    d_swiftmend:{ name:'迅捷治愈', icon:'🍃', desc:'恢复专精:瞬发治疗,过量转盾并治疗随从', mp:26, type:'heal', heal:0.28, unlockLvl:24, fx:{ shieldFromOverhealPct:0.65, companionHealPct:0.16 } },
    d_efflorescence:{ name:'百花齐放', icon:'🌺', desc:'恢复专精:持续治疗场,主角和随从一起获得生命绽放', mp:44, type:'heal', heal:0.34, unlockLvl:54, fx:{ companionHealPct:0.28, companionShieldPct:0.08, companionBuff:'d_lifebloom', companionBuffMs:12000 } },
  },
};

(function injectSpecExtraSkills() {
  if (typeof CLASSES === 'undefined') return;
  for (const [clsKey, skills] of Object.entries(SPEC_EXTRA_SKILLS)) {
    const cls = CLASSES[clsKey];
    if (!cls || !cls.skills) continue;
    for (const [skillKey, sk] of Object.entries(skills)) {
      if (!cls.skills[skillKey]) cls.skills[skillKey] = sk;
    }
  }
})();

const SPEC_SKILL_LOADOUTS = {
  warrior: {
    core:['interrupt','shockwave'], novice:['cleave','thunderClap'],
    arms:{ icon:'⚔️', name:'武器战', desc:'围绕破甲印记、压制、致死打击与斩杀构建节奏,偏单体斩杀。', skills:['cleave','sunderArmor','w_overpower','mortalStrike','shockwave','shatteringThrow','execute','sweepingStrikes','w_recklessness','w_avatar','w_colossus','bladestorm'] },
    fury:{ icon:'😡', name:'狂暴战', desc:'用怒击、嗜血和怒火乱舞叠暴怒,靠多段追击与吸血续战。', skills:['cleave','w_ragingBlow','bloodthirst','battleShout','shockwave','w_recklessness','w_enrageRegen','execute','w_rampage','bladestorm'] },
    prot:{ icon:'🛡️', name:'防护战', desc:'盾牌猛击、雷霆一击和盾墙构筑防线,边打边补护盾。', skills:['thunderClap','w_shieldSlam','shieldWall','shockwave','w_ironwall','w_revenge','challengingShout','w_enrageRegen'] },
  },
  mage: {
    core:['interrupt','polymorph'], novice:['arcane','fireball','frostbolt'],
    arcane:{ icon:'🔷', name:'奥术法', desc:'只使用奥术冲击、飞弹、奥爆、弹幕和时间系技能,叠充能后爆发。', skills:['m_arcaneBlast','arcane','arcaneExplosion','m_arcanePower','m_arcaneBarrage','mirrorImage','timeWarp','polymorph'] },
    fire:{ icon:'🔥', name:'火法', desc:'只使用火焰技能,点燃、活动炸弹、燃烧、炎爆和流星组成爆发链。', skills:['fireball','m_livingBomb','m_combustion','pyroblast','dragonBreath','m_meteor'] },
    frost:{ icon:'❄️', name:'冰法', desc:'只使用冰霜控制与碎裂技能,冻结后用冰枪、暴风雪、冰冻宝珠打爆发。', skills:['frostbolt','iceBarrier','m_iceBlock','slow','blizzard','m_frozenOrb','m_iceLance'] },
  },
  priest: {
    core:['interrupt','smite','shackleUndead'], novice:['smite','shield','heal','shadowWord'],
    discipline:{ icon:'🛡️', name:'戒律牧', desc:'真言术盾、惩罚和能量灌注把伤害转成治疗与随从护盾。', skills:['smite','shield','p_pwShield','p_penance','shackleUndead','powerInfusion','p_holyNova'] },
    holy:{ icon:'✨', name:'神牧', desc:'治疗术、恢复、愈合祷言、神圣新星和赞美诗专注群体回复。', skills:['smite','heal','renew','p_prayerMending','holyNova','shackleUndead','holyFire','p_holyNova','divineHymn'] },
    shadow:{ icon:'🌑', name:'暗牧', desc:'暗言术、心灵震爆、噬灵疫病、暗影形态和虚空爆发组成持续伤害循环。', skills:['shadowWord','mindBlast','p_devouringPlague','shackleUndead','p_shadowform','p_mindBlast','shadowDeath','p_voidEruption'] },
  },
  rogue: {
    core:['interrupt','evasion','kidneyShot'], novice:['sinister','poison','backstab'],
    assassination:{ icon:'🐍', name:'刺杀贼', desc:'只围绕毒药、毁伤、割裂、奉毒和死亡标记打持续毒伤。', skills:['poison','r_mutilate','garrote','rupture','r_envenom','deathMark','r_evasion'] },
    combat:{ icon:'⚔️', name:'战斗贼', desc:'邪恶打击、背刺、剑刃乱舞、冲动和杀戮盛宴走正面连击。', skills:['sinister','backstab','r_bladeRush','r_bladeflurry','r_adrenaline','killingSpree','throw','evasion'] },
    subtlety:{ icon:'🌑', name:'敏锐贼', desc:'背刺、暗影之舞、暗袭、绞喉和暗影斗篷围绕破绽爆发。', skills:['backstab','kidneyShot','r_shadowDance','r_shadowstrike','garrote','shadow','cloakOfShadows','r_evasion'] },
  },
  hunter: {
    core:['interrupt','concussiveShot'], novice:['arcaneShot','serpentSting','summonPet'],
    bm:{ icon:'🐾', name:'兽王猎', desc:'召唤宠物、倒刺射击、狂野怒火和协同猛攻强化宠物追击。', skills:['summonPet','h_barbedShot','concussiveShot','bestialWrath','h_killCommand','h_coordinatedAssault','stampede','h_feignDeath'] },
    marks:{ icon:'🎯', name:'射击猎', desc:'猎人印记、精确射击、瞄准射击、急速射击和杀戮射击组成远程狙击。', skills:['arcaneShot','huntersMark','h_preciseShot','aimed','concussiveShot','rapidFire','h_rapidFire','killShot','barrage','h_chimaera'] },
    survival:{ icon:'💣', name:'生存猎', desc:'毒蛇钉刺、野火炸弹、爆炸射击、冰冻陷阱和奇美拉打陷阱DOT。', skills:['serpentSting','h_wildfireBomb','explosiveShot','h_explosiveShot','freezingTrap','concussiveShot','multi','h_chimaera','h_feignDeath'] },
  },
  shaman: {
    core:['interrupt','hex'], novice:['lightning','healingWave'],
    element:{ icon:'🌋', name:'元素萨', desc:'闪电箭、烈焰震击、熔岩爆裂、闪电链和元素冲击走法术爆发。', skills:['lightning','flameShock','lavaBurst','chainLightning','hex','sh_earthShock','sh_elementalBlast','earthquake','thunderstorm'] },
    enhancement:{ icon:'⚡', name:'增强萨', desc:'风怒武器、风暴打击、毁灭闪电、熔岩猛击和嗜血走近战漩涡。', skills:['windfury','s_stormstrike','sh_crashLightning','hex','sh_lavaLash','s_bloodlust','bloodlust','s_earthShield'] },
    restoration:{ icon:'🌊', name:'恢复萨', desc:'治疗波、激流、大地之盾、治疗之泉和灵魂链接支援主角与随从。', skills:['healingWave','sh_riptide','earthShield','hex','s_earthShield','s_healingTide','spiritLink','bloodlust'] },
  },
  paladin: {
    core:['interrupt','judgement','hammerOfJustice'], novice:['judgement','holyLight','crusader'],
    holy:{ icon:'✨', name:'奶骑', desc:'圣光术、圣光闪现、道标、王者祝福和神圣愤怒专注治疗支援。', skills:['holyLight','flashOfLight','pa_flashLight','pa_beacon','hammerOfJustice','blessingKings','sacredShield','holyWrath'] },
    prot:{ icon:'🛡️', name:'防骑', desc:'审判、正义盾击、圣盾、奉献和圣洁护盾交替使用,用护盾换稳定。', skills:['judgement','pa_shieldRighteous','divineShield','hammerOfJustice','consecration','hammerOfRighteous','sacredShield','pa_guardian','blessingKings'] },
    ret:{ icon:'⚔️', name:'惩戒骑', desc:'十字军打击、公正之剑、审判、复仇之怒、圣殿裁决和愤怒之锤打圣能爆发。', skills:['judgement','crusader','pa_bladeJustice','hammerOfJustice','avengingWrath','pa_avengingWrath','pa_templarVerdict','pa_hammerWrath','pa_holyWrath','seraphim'] },
  },
  warlock: {
    core:['interrupt','fear','shadowFury'], novice:['shadowBolt','corruption','incinerate'],
    affliction:{ icon:'💜', name:'痛苦术', desc:'痛楚、腐蚀术、痛苦无常和邪能狂涌堆多DOT后引爆。', skills:['wl_agony','corruption','unstableAffliction','drainLife','shadowFury','wl_maleficRapture','wl_darkSoul','fear'] },
    demonology:{ icon:'😈', name:'恶魔术', desc:'暗影箭、古尔丹之手、地狱火、恶魔变身和恶魔之箭围绕召唤物。', skills:['shadowBolt','drainLife','wl_handGuldan','shadowFury','inferno','metamorphosis','wl_demonbolt','wl_demonSkin','wl_lifeTap'] },
    destruction:{ icon:'🔥', name:'毁灭术', desc:'献祭、烧尽、燃烧、灵魂之火和混乱之箭堆余烬爆发。', skills:['immolate','incinerate','wl_conflagrate','shadowFury','soulFire','chaosBolt','wl_chaosBolt','wl_darkSoul','wl_demonSkin'] },
  },
  druid: {
    core:['interrupt','entanglingRoots'], novice:['wrath','moonfire','d_rake','rejuvenation'],
    balance:{ icon:'🌗', name:'平衡德', desc:'月火、愤怒、星火、星涌、新月强击和飓风走星界能量循环。', skills:['moonfire','wrath','starfire','d_eclipse','d_starsurge','hurricane','entanglingRoots'] },
    feral:{ icon:'🐾', name:'野德', desc:'斜掠、横扫、凶猛撕咬、狂暴和野性狂怒围绕连击点/流血。', skills:['d_rake','swipe','bite','berserk','d_berserk','d_ferociousBite','d_primalWrath'] },
    resto:{ icon:'🌿', name:'奶德', desc:'回春、生命绽放、野性成长、树皮术和宁静治疗主角与随从。', skills:['rejuvenation','d_lifebloomSpell','d_rejuv','barkskin','d_barkskin','wildGrowth','tranquility','entanglingRoots'] },
  },
};

const SPEC_EXTRA_SKILL_KEYS = {
  warrior:{ arms:['w_skullsplitter','w_warbreaker'], fury:['w_bloodbath','w_odynFury'], prot:['w_shieldCharge','w_lastStand'] },
  mage:{ arcane:['m_touchMagi','m_arcaneSurge'], fire:['m_fireBlast','m_flamestrike'], frost:['m_flurry','m_cometStorm'] },
  priest:{ discipline:['p_schism','p_powerBarrier'], holy:['p_serenity','p_prayerHealing'], shadow:['p_mindFlay','p_shadowCrash'] },
  rogue:{ assassination:['r_garrote','r_kingsbane'], combat:['r_betweenEyes','r_rollBones'], subtlety:['r_gloomblade','r_secretTechnique'] },
  hunter:{ bm:['h_bestialCleave','h_direBeast'], marks:['h_doubleTap','h_trueshot'], survival:['h_butchery','h_mongooseBite'] },
  shaman:{ element:['sh_lavaBurst2','sh_stormkeeper'], enhancement:['sh_feralSpirit','sh_sundering'], restoration:['sh_chainHeal','sh_cloudburst'] },
  paladin:{ holy:['pa_holyShock','pa_lightDawn'], prot:['pa_avengerShield','pa_ardentDefender'], ret:['pa_wakeAshes','pa_finalReckoning'] },
  warlock:{ affliction:['wl_haunt','wl_seedCorruption'], demonology:['wl_callDreadstalkers','wl_implosion'], destruction:['wl_rainFire','wl_cataclysm'] },
  druid:{ balance:['d_sunfire','d_starfall'], feral:['d_shred','d_rip'], resto:['d_swiftmend','d_efflorescence'] },
};

(function appendSpecExtraSkillPools() {
  for (const [clsKey, specs] of Object.entries(SPEC_EXTRA_SKILL_KEYS)) {
    const clsProfile = SPEC_SKILL_LOADOUTS[clsKey];
    if (!clsProfile) continue;
    for (const [specKey, keys] of Object.entries(specs)) {
      const profile = clsProfile[specKey];
      if (!profile) continue;
      if (!Array.isArray(profile.skills)) profile.skills = [];
      for (const key of keys) {
        if (!profile.skills.includes(key)) profile.skills.push(key);
      }
    }
  }
})();

const SPEC_TALENT_THEME_PATCHES = {
  warrior:{
    arms:{ masteryDesc:'破甲印记、压制、灭战者与斩杀伤害 +2%/精通', unlockSkill:'w_overpower', unlockName:'压制', unlockDesc:'解锁: 压制(武器核心连击)' },
    fury:{ masteryDesc:'暴怒层数、怒击、浴血奋战与怒火乱舞伤害 +2%/精通', unlockSkill:'w_ragingBlow', unlockName:'怒击', unlockDesc:'解锁: 怒击(狂暴核心连击)' },
    prot:{ masteryDesc:'盾牌格挡、盾牌猛击、复仇与反震护盾 +3%/精通', unlockSkill:'w_shieldSlam', unlockName:'盾牌猛击', unlockDesc:'解锁: 盾牌猛击(防护核心)' },
  },
  mage:{
    arcane:{ masteryDesc:'奥术充能、奥术冲击、奥术弹幕与奥术涌动伤害 +3%/精通', unlockSkill:'m_arcaneBlast', unlockName:'奥术冲击', unlockDesc:'解锁: 奥术冲击(奥法核心)' },
    fire:{ masteryDesc:'点燃、活动炸弹、火焰冲击、炎爆与流星伤害 +4%/精通', unlockSkill:'m_livingBomb', unlockName:'活动炸弹', unlockDesc:'解锁: 活动炸弹(火法核心)' },
    frost:{ masteryDesc:'冻结、指尖寒冰、冰风暴、冰枪与彗星风暴伤害 +3%/精通', unlockSkill:'m_frozenOrb', unlockName:'冰冻宝珠', unlockDesc:'解锁: 冰冻宝珠(冰法核心)' },
  },
  priest:{
    discipline:{ masteryDesc:'护盾、恩典、惩罚、教派分歧与随从护盾 +4%/精通', unlockSkill:'p_schism', unlockName:'教派分歧', unlockDesc:'解锁: 教派分歧(戒律输出治疗)' },
    holy:{ masteryDesc:'圣言术、愈合祷言、治疗祷言和随从治疗 +5%/精通', unlockSkill:'p_prayerMending', unlockName:'愈合祷言', unlockDesc:'解锁: 愈合祷言(神圣支援)' },
    shadow:{ masteryDesc:'疯狂、噬灵疫病、精神鞭笞与虚空爆发伤害 +3%/精通', unlockSkill:'p_devouringPlague', unlockName:'噬灵疫病', unlockDesc:'解锁: 噬灵疫病(暗影核心)' },
  },
  rogue:{
    assassination:{ masteryDesc:'毒锋、毁伤、锁喉、君王之灾和持续毒伤 +4%/精通', unlockSkill:'r_mutilate', unlockName:'毁伤', unlockDesc:'解锁: 毁伤(刺杀核心)' },
    combat:{ masteryDesc:'连击点、剑刃冲刺、正中眉心和杀戮盛宴伤害 +3%/精通', unlockSkill:'r_bladeRush', unlockName:'剑刃冲刺', unlockDesc:'解锁: 剑刃冲刺(战斗核心)' },
    subtlety:{ masteryDesc:'破绽、暗影之舞、幽暗之刃和暗袭伤害 +4%/精通', unlockSkill:'r_shadowDance', unlockName:'暗影之舞', unlockDesc:'解锁: 暗影之舞(敏锐核心)' },
  },
  hunter:{
    bm:{ masteryDesc:'兽群羁绊、倒刺射击、凶暴野兽与协同猛攻伤害 +4%/精通', unlockSkill:'h_barbedShot', unlockName:'倒刺射击', unlockDesc:'解锁: 倒刺射击(兽王核心)' },
    marks:{ masteryDesc:'猎人印记、精确射击、二连发、瞄准和杀戮射击伤害 +4%/精通', unlockSkill:'h_preciseShot', unlockName:'精确射击', unlockDesc:'解锁: 精确射击(射击核心)' },
    survival:{ masteryDesc:'野火炸弹、猫鼬撕咬、屠戮和陷阱DOT伤害 +4%/精通', unlockSkill:'h_wildfireBomb', unlockName:'野火炸弹', unlockDesc:'解锁: 野火炸弹(生存核心)' },
  },
  shaman:{
    element:{ masteryDesc:'雷霆充能、熔岩爆裂、元素冲击和风暴守护者伤害 +4%/精通', unlockSkill:'sh_elementalBlast', unlockName:'元素冲击', unlockDesc:'解锁: 元素冲击(元素核心)' },
    enhancement:{ masteryDesc:'漩涡之力、风暴打击、毁灭闪电和幽魂狼伤害 +4%/精通', unlockSkill:'sh_crashLightning', unlockName:'毁灭闪电', unlockDesc:'解锁: 毁灭闪电(增强核心)' },
    restoration:{ masteryDesc:'激流、治疗链、暴雨图腾和图腾共鸣治疗 +5%/精通', unlockSkill:'sh_riptide', unlockName:'激流', unlockDesc:'解锁: 激流(恢复核心)' },
  },
  paladin:{
    holy:{ masteryDesc:'神圣震击、圣光道标、黎明之光和随从圣光治疗 +5%/精通', unlockSkill:'pa_holyShock', unlockName:'神圣震击', unlockDesc:'解锁: 神圣震击(奶骑核心)' },
    prot:{ masteryDesc:'圣光壁垒、正义盾击、复仇者之盾和防骑回血护盾 +4%/精通', unlockSkill:'pa_shieldRighteous', unlockName:'正义盾击', unlockDesc:'解锁: 正义盾击(防骑核心)' },
    ret:{ masteryDesc:'圣能、公正之剑、灰烬觉醒、圣殿裁决和最终清算伤害 +4%/精通', unlockSkill:'pa_bladeJustice', unlockName:'公正之剑', unlockDesc:'解锁: 公正之剑(惩戒核心)' },
  },
  warlock:{
    affliction:{ masteryDesc:'痛楚、鬼影缠身、腐蚀之种和多DOT引爆伤害 +5%/精通', unlockSkill:'wl_agony', unlockName:'痛楚', unlockDesc:'解锁: 痛楚(痛苦核心)' },
    demonology:{ masteryDesc:'恶魔召唤、古尔丹之手、恐惧猎犬和恶魔之箭伤害 +5%/精通', unlockSkill:'wl_handGuldan', unlockName:'古尔丹之手', unlockDesc:'解锁: 古尔丹之手(恶魔核心)' },
    destruction:{ masteryDesc:'余烬、燃烧、火焰之雨、大灾变和混乱之箭伤害 +4%/精通', unlockSkill:'wl_conflagrate', unlockName:'燃烧', unlockDesc:'解锁: 燃烧(毁灭核心)' },
  },
  druid:{
    balance:{ masteryDesc:'星界能量、阳炎、星涌、星辰坠落和新月强击伤害 +4%/精通', unlockSkill:'d_eclipse', unlockName:'星涌术', unlockDesc:'解锁: 星涌术(平衡核心)' },
    feral:{ masteryDesc:'撕咬连击、斜掠、撕碎、割裂和凶猛撕咬伤害 +4%/精通', unlockSkill:'d_rake', unlockName:'斜掠', unlockDesc:'解锁: 斜掠(野性核心)' },
    resto:{ masteryDesc:'生命绽放、迅捷治愈、百花齐放和随从治疗 +5%/精通', unlockSkill:'d_lifebloomSpell', unlockName:'生命绽放', unlockDesc:'解锁: 生命绽放(恢复核心)' },
  },
};

(function patchSpecTalentThemes() {
  if (typeof CLASSES === 'undefined') return;
  for (const [clsKey, specs] of Object.entries(SPEC_TALENT_THEME_PATCHES)) {
    const cls = CLASSES[clsKey];
    if (!cls || !Array.isArray(cls.trees)) continue;
    for (const [specKey, patch] of Object.entries(specs)) {
      const tree = cls.trees.find(t => t.key === specKey);
      if (!tree) continue;
      tree.masteryDesc = patch.masteryDesc;
      const unlockTalent = (tree.talents || []).find(t => t.unlockSkill);
      if (unlockTalent) {
        unlockTalent.unlockSkill = patch.unlockSkill;
        unlockTalent.name = patch.unlockName;
        unlockTalent.desc = patch.unlockDesc;
      }
    }
  }
})();







function specCore(key, icon, name, desc, generator, spender, payoff, opts) {
  return Object.assign({
    key, icon, name, desc,
    max: opts?.max || 6,
    threshold: opts?.threshold || opts?.max || 6,
    durationMs: opts?.durationMs || 18000,
    generator,
    spender,
    gain: Object.assign({ dmg:1, heal:1, buff:1, summon:1, defensive:1, generatorAdd:1 }, opts?.gain || {}),
    passive: Object.assign({ damagePctPerStack:0.012, healPctPerStack:0.012 }, opts?.passive || {}),
    payoff: Object.assign({ damagePct:0.18, resource:5 }, payoff || {}),
  }, opts?.extra || {});
}

const SPEC_CORE_SYSTEMS = {
  warrior:{
    arms:specCore('armsExecutionEngine','🪓','斩杀校准','压制、破甲和致死打击会校准处决角度;满层用斩杀/巨人之击收束,造成破甲追击并让目标暴露。',/压制|破甲|致死|碎颅|灭战者|巨人/,/斩杀|巨人|灭战者/,{ damagePctPerStack:0.075, state:['sunder','exposed'], extraHitPct:0.18, resource:8 },{ passive:{ damagePctPerStack:0.014 } }),
    fury:specCore('furyBloodboilEngine','😡','血沸节拍','嗜血、怒击和乱舞会让血液沸腾;满层用怒火乱舞/奥丁之怒释放,触发追击、回血和急速窗口。',/嗜血|怒击|浴血|怒火|乱舞|奥丁|鲁莽/,/怒火|乱舞|奥丁|斩杀/,{ damagePctPerStack:0.055, extraHitPct:0.26, healPct:0.045, buff:'s_frenzy', buffMs:4200 },{ passive:{ damagePctPerStack:0.011 } }),
    prot:specCore('protBastionEngine','🛡️','壁垒压力','盾牌、复仇和雷霆会累积壁垒压力;满层用盾击/复仇收束,获得厚盾并按防御反震。',/盾|复仇|雷霆|壁垒|格挡|盾墙/,/盾牌猛击|盾击|复仇|盾牌冲锋/,{ damagePctPerStack:0.035, shieldPct:0.08, state:'trauma', resource:10 },{ passive:{ damagePctPerStack:0.008, shieldPctPerStack:0.006 } }),
  },
  mage:{
    arcane:specCore('arcaneLeylineEngine','🔷','魔网过载','奥术技能会压缩魔网;满层用弹幕/涌动倾泻,返还法力并制造不稳定爆发。',/奥术|飞弹|冲击|弹幕|涌动|阿鲁尼斯/,/弹幕|涌动|大法师/,{ damagePctPerStack:0.065, state:'unstable', splashPct:0.22, resource:16, cooldownPct:0.18 },{ passive:{ damagePctPerStack:0.016 } }),
    fire:specCore('fireKindlingEngine','🔥','燃点链','火球、凤凰、流星和燃烧会串起燃点;满层用炎爆/烈焰风暴收束,点燃并扩散灼烧。',/火|炎|燃|凤凰|流星|灼烧|烈焰/,/炎爆|流星|烈焰风暴|大灾/,{ damagePctPerStack:0.06, dotPct:0.18, spreadDotPct:0.55, splashPct:0.20, state:'fever' },{ passive:{ damagePctPerStack:0.011 } }),
    frost:specCore('frostShatterEngine','❄️','碎裂温差','寒冰、冰风暴、宝珠和屏障会制造温差;满层用冰枪/彗星收束,冻结并打出碎裂护盾。',/冰|霜|寒|雪|宝珠|屏障|彗星/,/冰枪|彗星|碎裂|冰风暴/,{ damagePctPerStack:0.055, state:'frozen', shieldPct:0.055, extraHitPct:0.16, forceCrit:true },{ passive:{ damagePctPerStack:0.012 } }),
  },
  priest:{
    discipline:specCore('discAtonementEngine','⚖️','赎罪回路','真言术、护盾和惩罚会建立赎罪回路;满层用惩罚/惩击收束,把伤害转为主角与随从护盾。',/真言|盾|障|惩罚|惩击|教派|分歧/,/惩罚|惩击|光明之怒/,{ damagePctPerStack:0.04, shieldPct:0.075, companionShieldPct:0.08, state:'penanceMark' },{ passive:{ damagePctPerStack:0.008, healPctPerStack:0.018 } }),
    holy:specCore('holyChoirEngine','✨','圣言合唱','治疗、祷言和圣言会让圣光合唱升调;满层用圣言/治疗祷言收束,治疗主角和随从并留下护盾。',/治疗|祷言|圣言|恢复|神圣|圣光/,/治疗祷言|圣言|神圣新星|圣光/,{ healPct:0.16, shieldPct:0.055, companionHealPct:0.10, companionShieldPct:0.055, resource:8 },{ passive:{ damagePctPerStack:0.006, healPctPerStack:0.022 } }),
    shadow:specCore('shadowEntropyEngine','🌑','虚空熵变','暗言、鞭笞、心灵和疫病会提高虚空熵;满层用虚空爆发/噬灵疫病收束,扩散暗影持续伤害。',/暗言|痛|鞭笞|心灵|暗影|疫病|虚空/,/虚空|噬灵|疫病|冲撞/,{ damagePctPerStack:0.065, dotPct:0.17, spreadDotPct:0.60, state:'voidTorn', resource:8 },{ passive:{ damagePctPerStack:0.012 } }),
  },
  rogue:{
    assassination:specCore('assnVenomEngine','🐍','毒液调配','锁喉、割裂、毁伤和毒药会调配毒液;满层用奉毒/君王之灾收束,触发毒爆并延长痛苦。',/锁喉|割裂|毁伤|毒|君王/,/奉毒|君王|毒/,{ damagePctPerStack:0.058, dotPct:0.18, state:'venomBloom', forceCrit:true, resource:8 },{ passive:{ damagePctPerStack:0.012 } }),
    combat:specCore('combatTempoEngine','⚔️','刀锋节拍','邪恶打击、剑刃冲刺和命运骨骰会推进节拍;满层用正中眉心/杀戮盛宴收束,刷新冷却并乱舞溅射。',/邪恶|剑刃|冲刺|命运|骨骰|切割|眉心/,/正中|眉心|杀戮|切割/,{ damagePctPerStack:0.052, splashPct:0.30, cooldownPct:0.30, buff:'s_haste', buffMs:3500 },{ passive:{ damagePctPerStack:0.011 } }),
    subtlety:specCore('subUmbralEngine','🌑','暗幕步点','背刺、暗影之舞和袖剑会在目标背后布下步点;满层用暗袭/秘技收束,制造破绽并追加暗影刀。',/背刺|幽暗|暗影|袖剑|暗袭|绞喉/,/暗袭|袖剑|秘技|暗影/,{ damagePctPerStack:0.06, state:'exposed', extraHitPct:0.24, forceCrit:true, resource:8 },{ passive:{ damagePctPerStack:0.013 } }),
  },
  hunter:{
    bm:specCore('bmPackEngine','🐾','兽群号令','宠物、倒刺和野兽技能会吹响号令;满层用杀戮命令/协同猛攻收束,召唤兽群追咬。',/宠物|野兽|倒刺|杀戮|兽群|召唤|协同/,/杀戮|协同|猛攻|兽群/,{ damagePctPerStack:0.045, summon:'beast', extraHitPct:0.22, companionShieldPct:0.055, resource:10 },{ passive:{ damagePctPerStack:0.010 } }),
    marks:specCore('marksBallisticEngine','🎯','弹道测算','印记、瞄准和百发会完成弹道测算;满层用瞄准/杀戮射击收束,标记弱点并必暴穿透。',/印记|标记|瞄准|百发|二连|精确|奇美拉/,/杀戮|奇美拉|瞄准|精确/,{ damagePctPerStack:0.07, state:'marked', forceCrit:true, splashPct:0.18, resource:8 },{ passive:{ damagePctPerStack:0.015 } }),
    survival:specCore('survTrapEngine','💣','陷阱网络','钉刺、炸弹、陷阱和近战会布置陷阱网络;满层用猫鼬/屠戮收束,束缚并引燃野火。',/钉刺|陷阱|毒蛇|野火|炸弹|猫鼬|猛禽/,/猫鼬|屠戮|猛禽|爆炸/,{ damagePctPerStack:0.052, dotPct:0.17, state:'rooted', spreadDotPct:0.38, resource:8 },{ passive:{ damagePctPerStack:0.011 } }),
  },
  shaman:{
    element:specCore('eleConduitEngine','⛈️','元素导线','闪电、熔岩和震击会铺设元素导线;满层用元素冲击/风暴守护者收束,过载弹射。',/闪电|熔岩|震击|雷霆|元素|风暴/,/元素冲击|风暴守护|风暴|拉登/,{ damagePctPerStack:0.062, splashPct:0.32, state:'stormBrand', resource:10 },{ passive:{ damagePctPerStack:0.014 } }),
    enhancement:specCore('enhWolfEngine','🌀','幽魂双狼','风暴打击、毁灭闪电和幽魂狼会积蓄双狼节奏;满层用裂地/熔岩猛击收束,触发风怒连击。',/风暴打击|毁灭闪电|风怒|幽魂|漩涡|狼|熔岩/,/裂地|熔岩猛击|熔岩|毁灭/,{ damagePctPerStack:0.052, extraHitPct:0.30, buff:'windfury', buffMs:4200, resource:12 },{ passive:{ damagePctPerStack:0.012 } }),
    restoration:specCore('restTideEngine','🌊','潮汐库容','激流、治疗波、治疗链和图腾会积蓄潮汐;满层用治疗链/暴雨图腾收束,治疗全队并制造护盾。',/激流|治疗波|治疗链|链愈|图腾|潮汐|暴雨/,/暴雨|潮汐|治疗链|图腾/,{ healPct:0.15, shieldPct:0.055, companionHealPct:0.10, companionShieldPct:0.06, resource:10 },{ passive:{ damagePctPerStack:0.006, healPctPerStack:0.022 } }),
  },
  paladin:{
    holy:specCore('hpalBeaconEngine','🌟','道标折射','神圣震击、圣光和祝福会折射道标;满层用黎明/圣光收束,双目标治疗并护盾随从。',/神圣震击|圣光|祝福|道标|黎明|治疗/,/黎明|圣光|震击/,{ healPct:0.16, shieldPct:0.05, companionHealPct:0.105, companionShieldPct:0.06, resource:8 },{ passive:{ damagePctPerStack:0.006, healPctPerStack:0.021 } }),
    prot:specCore('ppalConsecrateEngine','🛡️','奉献矩阵','审判、奉献、复仇者之盾和祝福会展开奉献矩阵;满层用盾击/复仇者之盾收束,护盾反击。',/审判|奉献|复仇者|盾|正义|祝福|圣盾/,/正义盾击|盾击|复仇者|盾/,{ damagePctPerStack:0.038, shieldPct:0.085, splashPct:0.20, state:'holyBrand', resource:10 },{ passive:{ damagePctPerStack:0.008, shieldPctPerStack:0.006 } }),
    ret:specCore('retJudgmentEngine','⚜️','裁决天平','审判、十字军和公正之剑会压低裁决天平;满层用圣殿裁决/愤怒之锤收束,必暴清算。',/审判|十字军|公正|灰烬|复仇之怒|圣能/,/圣殿裁决|裁决|最终清算|愤怒之锤/,{ damagePctPerStack:0.07, state:'judged', forceCrit:true, resource:8 },{ passive:{ damagePctPerStack:0.014 } }),
  },
  warlock:{
    affliction:specCore('affRotEngine','💜','腐蚀账本','痛楚、腐蚀、鬼影和痛苦会记录灵魂债务;满层用邪能狂涌/腐蚀之种收束,扩散所有痛苦。',/痛楚|腐蚀|痛苦|鬼影|缠身|吸取/,/邪能狂涌|腐蚀之种|收割|狂涌/,{ damagePctPerStack:0.052, dotPct:0.18, spreadDotPct:0.68, state:'doomBrand', resource:10 },{ passive:{ damagePctPerStack:0.011 } }),
    demonology:specCore('demoLegionEngine','😈','军团队列','恶魔、恐惧猎犬和古尔丹之手会排队穿门;满层用内爆/恶魔之箭收束,召唤恶魔协击。',/恐惧猎犬|古尔丹|恶魔|召唤|曼阿里|内爆/,/内爆|恶魔之箭|吞噬|恶魔/,{ damagePctPerStack:0.05, summon:'demon', extraHitPct:0.24, companionShieldPct:0.055, resource:10 },{ passive:{ damagePctPerStack:0.011 } }),
    destruction:specCore('destRiftEngine','🔥','混乱裂隙','献祭、烧尽、燃烧和火雨会撕开裂隙;满层用混乱之箭/裂隙收束,必暴并点燃周围。',/献祭|烧尽|燃烧|火焰之雨|大灾变|混乱/,/混乱之箭|混乱|灵魂之火|裂隙/,{ damagePctPerStack:0.073, forceCrit:true, dotPct:0.16, splashPct:0.24, state:'fever' },{ passive:{ damagePctPerStack:0.015 } }),
  },
  druid:{
    balance:specCore('balanceOrbitEngine','🌗','日月轨道','月火、阳炎、愤怒和星火会校准日月轨道;满层用星涌/星落收束,落下星界溅射。',/月火|阳炎|日炎|星火|愤怒|星涌|星辰/,/星涌|星辰|新月|星落/,{ damagePctPerStack:0.06, splashPct:0.30, state:'astralBrand', resource:10 },{ passive:{ damagePctPerStack:0.013 } }),
    feral:specCore('feralHuntEngine','🐾','猎杀本能','斜掠、撕碎、割裂和横扫会唤醒猎杀本能;满层用凶猛撕咬/野性狂怒收束,必暴并撕开深裂。',/斜掠|撕碎|横扫|割裂|流血|凶猛/,/凶猛|撕咬|野性狂怒/,{ damagePctPerStack:0.064, forceCrit:true, dotPct:0.16, extraHitPct:0.20, state:'trauma' },{ passive:{ damagePctPerStack:0.013 } }),
    resto:specCore('restGroveEngine','🌿','林地生长','回春、生命绽放、迅捷治愈和宁静会让林地生长;满层用百花/宁静收束,治疗主角和随从并生成自然护盾。',/回春|生命绽放|迅捷|治愈|野性成长|宁静|百花/,/百花|宁静|母树|绽放/,{ healPct:0.17, shieldPct:0.055, companionHealPct:0.11, companionShieldPct:0.06, resource:8 },{ passive:{ damagePctPerStack:0.006, healPctPerStack:0.023 } }),
  },
};








function currentSpecCoreSystem() {
  if (typeof state === 'undefined' || !state) return null;
  return SPEC_CORE_SYSTEMS[state.cls]?.[state.specialization] || null;
}


if (typeof window !== 'undefined') {
  window.SPEC_CORE_SYSTEMS = SPEC_CORE_SYSTEMS;
  window.currentSpecCoreSystem = currentSpecCoreSystem;
}

const SPEC_STARTER_UNLOCKS = {
  mage:{ fireball:1, frostbolt:1, m_arcaneBlast:1 },
  priest:{ shield:1, heal:1, shadowWord:1 },
  rogue:{ poison:1, backstab:1 },
  hunter:{ summonPet:1, aimed:1, serpentSting:1 },
  shaman:{ healingWave:1, windfury:1, s_stormstrike:1 },
  paladin:{ holyLight:1, crusader:1, divineShield:12 },
  warlock:{ corruption:1, drainLife:1, incinerate:1 },
  druid:{ moonfire:1, bite:1, barkskin:12, rejuvenation:1 },
};

(function applySpecStarterUnlocks() {
  if (typeof CLASSES === 'undefined') return;
  for (const [clsKey, skills] of Object.entries(SPEC_STARTER_UNLOCKS)) {
    const cls = CLASSES[clsKey];
    if (!cls || !cls.skills) continue;
    for (const [skillKey, lvl] of Object.entries(skills)) {
      if (cls.skills[skillKey]) cls.skills[skillKey].unlockLvl = lvl;
    }
  }
})();

function specSkillProfile(clsKey, specKey) {
  const clsProfile = SPEC_SKILL_LOADOUTS[clsKey];
  if (!clsProfile) return null;
  return (specKey && clsProfile[specKey]) || null;
}

function specSkillAllowedSet(clsKey, specKey) {
  const clsProfile = SPEC_SKILL_LOADOUTS[clsKey];
  if (!clsProfile) return null;
  const keys = new Set(clsProfile.core || []);
  const profile = specSkillProfile(clsKey, specKey);
  const pool = profile ? (profile.skills || []) : (clsProfile.novice || []);
  for (const key of pool) keys.add(key);
  return keys;
}

function isSkillAllowedForSpec(clsKey, specKey, skillKey) {
  const set = specSkillAllowedSet(clsKey, specKey);
  return !set || set.has(skillKey);
}

function isSkillAllowedForCurrentSpec(skillKey) {
  if (typeof state === 'undefined' || !state) return true;
  return isSkillAllowedForSpec(state.cls, state.specialization, skillKey);
}

function classSkillEntriesForCurrentSpec(cls) {
  const entries = Object.entries((cls && cls.skills) || {});
  const filtered = (typeof state === 'undefined') ? entries : entries.filter(([key]) => isSkillAllowedForCurrentSpec(key));
  return filtered.sort((a, b) => {
    const sa = a[1] || {}, sb = b[1] || {};
    const la = Number.isFinite(sa.unlockLvl) ? sa.unlockLvl : 9999;
    const lb = Number.isFinite(sb.unlockLvl) ? sb.unlockLvl : 9999;
    if (la !== lb) return la - lb;
    return entries.findIndex(([key]) => key === a[0]) - entries.findIndex(([key]) => key === b[0]);
  });
}

function pruneSelectedSkillsForCurrentSpec() {
  if (typeof state === 'undefined' || !state || !Array.isArray(state.selectedSkills)) return 0;
  const before = state.selectedSkills.length;
  state.selectedSkills = state.selectedSkills.filter(key => state.unlockedSkills?.[key] && isSkillAllowedForCurrentSpec(key));
  return before - state.selectedSkills.length;
}

function syncAllowedSkillUnlocks(opts) {
  if (typeof state === 'undefined' || !state || typeof getCls !== 'function') return 0;
  const cls = getCls();
  if (!cls || !cls.skills) return 0;
  let learned = 0;
  for (const [key, sk] of classSkillEntriesForCurrentSpec(cls)) {
    if (sk.unlockLvl && state.hero.lvl >= sk.unlockLvl && !state.unlockedSkills[key]) {
      state.unlockedSkills[key] = true;
      learned++;
      if (opts?.logNew && typeof log === 'function') log('✨ 学会了 [' + sk.name + ']', 'good');
    }
  }
  pruneSelectedSkillsForCurrentSpec();
  if (learned && typeof markDirty === 'function') markDirty('skills');
  return learned;
}

function currentSpecSkillProfile() {
  if (typeof state === 'undefined' || !state) return null;
  return specSkillProfile(state.cls, state.specialization);
}

function skillPctText(pct) {
  return Math.round((pct || 0) * 100) + '%';
}

function skillSecText(ms) {
  return ((ms || 0) / 1000).toFixed(((ms || 0) % 1000) ? 1 : 0).replace(/\.0$/, '') + '秒';
}


function skillStateName(key) {
  if (key && typeof key === 'object' && key.key) key = key.key;
  if (key === 'dot') return '带持续伤害';
  return (typeof MONSTER_STATE_META === 'object' && MONSTER_STATE_META[key] && MONSTER_STATE_META[key].name) || key;
}

const BUFF_NAME_OVERRIDES = {
  battleShout: '战斗怒吼',
  windfury: '风怒',
  earthShield: '大地之盾',
  kings: '王者祝福',
  bestial: '野兽之怒',
  rapidFire: '急速射击',
  shield: '真言术盾',
  berserk: '狂暴',
  shadowstep: '暗影步',
  bloodlust: '嗜血',
  w_shieldBlock: '盾牌格挡',
  pa_devotion: '虔诚祝福',
  p_grace: '恩典',
  sh_ancestral: '先祖护持',
  d_lifebloom: '生命绽放',
  h_beastBond: '兽群羁绊',
};

function skillBuffName(key, clsKey) {
  if (!key) return '';
  if (BUFF_NAME_OVERRIDES[key]) return BUFF_NAME_OVERRIDES[key];
  const cls = clsKey && typeof CLASSES !== 'undefined' ? CLASSES[clsKey] : null;
  if (cls && cls.skills) {
    for (const sk of Object.values(cls.skills)) {
      if (sk && sk.type === 'buff' && sk.buff === key) return sk.name;
    }
  }
  for (const cls of Object.values(typeof CLASSES === 'undefined' ? {} : CLASSES)) {
    for (const sk of Object.values((cls && cls.skills) || {})) {
      if (sk && sk.type === 'buff' && sk.buff === key) return sk.name;
    }
  }
  return key;
}

function buildBuffEffectParts(buffKey) {
  const fx = buffKey && BUFF_FX[buffKey];
  if (!fx) return [];
  const parts = [];
  if (fx.atkMul) parts.push(`攻击+${Math.round((fx.atkMul - 1) * 100)}%`);
  if (fx.defMul) parts.push(`防御+${Math.round((fx.defMul - 1) * 100)}%`);
  if (fx.spdMul) parts.push(`攻速+${Math.round((fx.spdMul - 1) * 100)}%`);
  if (fx.critAdd) parts.push(`暴击+${fx.critAdd}`);
  if (fx.critdAdd) parts.push(`暴伤+${fx.critdAdd}%`);
  if (fx.leechAdd) parts.push(`吸血+${fx.leechAdd}`);
  if (fx.dr) parts.push(`减伤${Math.round(fx.dr * 100)}%`);
  return parts;
}

function buildSkillDetailParts(clsKey, sk, baseDesc) {
  const fx = sk && sk.fx;
  const parts = [];

  if (sk && sk.type === 'buff' && sk.buff && !/%/.test(baseDesc || '')) {
    parts.push(...buildBuffEffectParts(sk.buff));
  }
  if (sk && sk.interruptCast) parts.push('命中时可顺带打断读条');
  if (sk && sk.stun && !/击晕|眩晕/.test(baseDesc || '')) parts.push(`击晕${skillSecText(sk.stunMs || 1500)}`);

  if (!fx) return parts;

  if (fx.applyTargetState) {
    const states = Array.isArray(fx.applyTargetState) ? fx.applyTargetState : [fx.applyTargetState];
    for (const state of states) {
      const key = state && typeof state === 'object' ? state.key : state;
      const dur = state && typeof state === 'object' ? (state.durMs || state.durationMs || fx.stateDurationMs || 10000) : (fx.stateDurationMs || 10000);
      if (key) parts.push(`施加${skillStateName(key)}${skillSecText(dur)}`);
    }
  }
  if (fx.bonusStates) {
    for (const [stateKey, pct] of Object.entries(fx.bonusStates)) {
      parts.push(`对${skillStateName(stateKey)}目标额外+${skillPctText(pct)}伤害`);
    }
  }
  if (fx.bonusPerDot) parts.push(`目标每有1种持续伤害额外+${skillPctText(fx.bonusPerDot)}伤害`);
  if (fx.bonusVsLowHp) parts.push(`目标低于${skillPctText(fx.executeThreshold || 0.35)}生命时额外+${skillPctText(fx.bonusVsLowHp)}伤害`);
  if (fx.bonusIfBuff) {
    if (fx.bonusIfBuff.key) parts.push(`${skillBuffName(fx.bonusIfBuff.key, clsKey)}期间额外+${skillPctText(fx.bonusIfBuff.pct)}伤害`);
    else for (const [buffKey, pct] of Object.entries(fx.bonusIfBuff)) parts.push(`${skillBuffName(buffKey, clsKey)}期间额外+${skillPctText(pct)}伤害`);
  }
  if (fx.forceCritIfBuff) parts.push(`${skillBuffName(fx.forceCritIfBuff, clsKey)}期间必定暴击`);
  if (fx.consumeDots) parts.push('消耗目标身上的持续伤害');
  if (fx.consumeState) {
    const states = Array.isArray(fx.consumeState) ? fx.consumeState : [fx.consumeState];
    parts.push(`消耗${states.map(skillStateName).join('、')}`);
  }
  if (fx.applyDotKey) parts.push(`附加${fx.dotName || '持续伤害'}(${skillPctText(fx.dotPct)}攻击/秒,持续${skillSecText(fx.dotMs || 5000)})`);
  if (fx.healFromDamagePct) parts.push(`回复造成伤害的${skillPctText(fx.healFromDamagePct)}生命`);
  if (fx.healFromDamagePctIfBuff) parts.push(`${skillBuffName(fx.healFromDamagePctIfBuff.key, clsKey)}期间额外回复${skillPctText(fx.healFromDamagePctIfBuff.pct)}伤害量生命`);
  if (fx.extraHealPct && fx.healBonusIfSelfHpBelow) parts.push(`生命低于${skillPctText(fx.healBonusIfSelfHpBelow)}时额外恢复${skillPctText(fx.extraHealPct)}最大生命`);
  if (fx.shieldFromOverhealPct) parts.push(`过量治疗的${skillPctText(fx.shieldFromOverhealPct)}转为护盾`);
  if (fx.shieldFromHealPct) parts.push(`额外获得相当于治疗量${skillPctText(fx.shieldFromHealPct)}的护盾`);
  if (fx.shieldFromDamagePct) parts.push(`额外获得相当于伤害${skillPctText(fx.shieldFromDamagePct)}的护盾`);
  if (fx.shieldBonusIfBuff) parts.push(`${skillBuffName(fx.shieldBonusIfBuff.key, clsKey)}期间额外获得相当于治疗量${skillPctText(fx.shieldBonusIfBuff.pct)}的护盾`);
  if (fx.extraHitPct) parts.push(`追加1次${skillPctText(fx.extraHitPct)}伤害追击`);
  if (fx.extraHitPctIfBuff) parts.push(`${skillBuffName(fx.extraHitPctIfBuff.key, clsKey)}期间追加1次${skillPctText(fx.extraHitPctIfBuff.pct)}伤害追击`);
  if (fx.splashPct) parts.push(`对附近敌人造成${skillPctText(fx.splashPct)}溅射伤害`);
  if (fx.resourceGain) parts.push(`命中获得${fx.resourceGain}点资源`);
  if (fx.resourceGainOnKill) parts.push(`击杀返还${fx.resourceGainOnKill}点资源`);
  if (fx.companionHealPct) parts.push(`同时治疗随从${skillPctText(fx.companionHealPct)}随从最大生命`);
  if (fx.companionShieldPct) parts.push(`同时给随从${skillPctText(fx.companionShieldPct)}最大生命护盾`);
  if (fx.companionBuff) parts.push(`随从获得${skillBuffName(fx.companionBuff, clsKey)}${skillSecText(fx.companionBuffMs || 8000)}`);
  if (fx.extraHitPctIfSummon) parts.push(`有召唤物/宠物时追加${skillPctText(fx.extraHitPctIfSummon)}伤害追击`);

  return parts;
}

function syncSkillDescriptions() {
  if (typeof CLASSES === 'undefined') return;
  for (const [clsKey, cls] of Object.entries(CLASSES)) {
    if (!cls || !cls.skills) continue;
    for (const sk of Object.values(cls.skills)) {
      if (!sk) continue;
      const base = sk._rawDesc || sk.desc || '';
      sk._rawDesc = base;
      const parts = buildSkillDetailParts(clsKey, sk, base);
      sk._baseDesc = base;
      sk._detailDesc = parts.join('；');
      sk.desc = parts.length ? `${base} · ${parts.join('；')}` : base;
    }
  }
}

syncSkillDescriptions();

const AUTO_DEFENSIVE_BUFFS = new Set(['shield','divine','bark','iceBarrier','earthShield','evasion','s_mitigate','s_barrier','sacredShield','w_shieldBlock','pa_devotion','p_grace','sh_ancestral','d_lifebloom']);

const SKILL_AI_OVERRIDES = {
  warrior: {
    cleave:{ priorityTag:'builder' },
    battleShout:{ priorityTag:'buff', useIfBuffMissing:'battleShout', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    sunderArmor:{ priorityTag:'setup', applyTargetState:'sunder', useIfTargetMissing:'sunder', avoidIfTargetHpBelow:0.2 },
    mortalStrike:{ priorityTag:'spender', useIfTargetHas:'sunder', preferOnBoss:true },
    execute:{ priorityTag:'execute', useIfTargetHpBelow:0.35, preferOnBoss:true },
    shieldWall:{ priorityTag:'defBuff', useIfSelfHpBelow:0.42 },
    thunderClap:{ priorityTag:'aoe', minEnemies:3 },
    sweepingStrikes:{ priorityTag:'aoe', minEnemies:2, preferOnBoss:true },
    bladestorm:{ priorityTag:'aoe', minEnemies:3, preferOnBoss:true },
    w_recklessness:{ priorityTag:'buff', useIfBuffMissing:'w_reckless', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    w_ironwall:{ priorityTag:'defBuff', useIfSelfHpBelow:0.45 },
    w_colossus:{ priorityTag:'spender', applyTargetState:null, useIfTargetMissing:null, preferOnBoss:true },
    w_rampage:{ priorityTag:'spender', preferOnBoss:true },
  },
  mage: {
    fireball:{ priorityTag:'dot', applyTargetState:'dot', useIfTargetDotKeyMissing:'skill:fireball', avoidIfTargetHpBelow:0.18 },
    pyroblast:{ priorityTag:'spender', useIfDotCountAtLeast:1, preferOnBoss:true },
    frostbolt:{ priorityTag:'setup', applyTargetState:'slow', useIfTargetMissing:'slow', avoidIfTargetHpBelow:0.18 },
    arcaneExplosion:{ priorityTag:'aoe', minEnemies:3 },
    blizzard:{ priorityTag:'aoe', minEnemies:3, preferOnBoss:true },
    iceBarrier:{ priorityTag:'defBuff', useIfSelfHpBelow:0.48 },
    arcane:{ priorityTag:'builder' },
    m_combustion:{ priorityTag:'buff', useIfBuffMissing:'m_combust', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    m_iceBlock:{ priorityTag:'defBuff', useIfSelfHpBelow:0.42 },
    m_meteor:{ priorityTag:'spender', applyTargetState:null, useIfTargetMissing:null, useIfDotCountAtLeast:1, preferOnBoss:true },
    m_arcaneBarrage:{ priorityTag:'spender', preferOnBoss:true },
    m_iceLance:{ priorityTag:'spender', applyTargetState:null, useIfTargetMissing:null, preferOnBoss:true },
  },
  priest: {
    shield:{ priorityTag:'defBuff', useIfSelfHpBelow:0.78, useIfBuffMissing:'shield' },
    heal:{ priorityTag:'heal', useIfSelfHpBelow:0.68 },
    holyNova:{ priorityTag:'aoe', minEnemies:3, preferOnBoss:true },
    shadowWord:{ priorityTag:'dot', applyTargetState:'dot', useIfTargetDotKeyMissing:'skill:shadowWord', avoidIfTargetHpBelow:0.18 },
    mindBlast:{ priorityTag:'spender', useIfDotCountAtLeast:1, preferOnBoss:true },
    p_pwShield:{ priorityTag:'defBuff', useIfSelfHpBelow:0.48 },
    p_mindBlast:{ priorityTag:'spender', useIfDotCountAtLeast:1, preferOnBoss:true },
    p_voidEruption:{ priorityTag:'spender', preferOnBoss:true },
    p_penance:{ priorityTag:'strike', preferOnBoss:true },
  },
  rogue: {
    sinister:{ priorityTag:'builder' },
    backstab:{ priorityTag:'strike', useIfTargetHas:'slow', preferOnBoss:true },
    poison:{ priorityTag:'dot', applyTargetState:'dot', useIfTargetMissing:'dot', avoidIfTargetHpBelow:0.18 },
    kidneyShot:{ priorityTag:'setup', applyTargetState:'slow', useIfTargetMissing:'slow', avoidIfTargetHpBelow:0.2 },
    evasion:{ priorityTag:'defBuff', useIfSelfHpBelow:0.45 },
    killingSpree:{ priorityTag:'spender', useIfTargetHas:'dot', preferOnBoss:true },
    shadow:{ priorityTag:'buff', useIfBuffMissing:'shadowstep', preferOnBoss:true, avoidIfTargetHpBelow:0.22 },
    r_evasion:{ priorityTag:'defBuff', useIfSelfHpBelow:0.45 },
    r_bladeflurry:{ priorityTag:'buff', useIfBuffMissing:'r_dance', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    r_adrenaline:{ priorityTag:'buff', useIfBuffMissing:'s_haste', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    r_eviscerate:{ priorityTag:'spender', applyTargetState:null, useIfTargetMissing:null, preferOnBoss:true },
    r_envenom:{ priorityTag:'spender', applyTargetState:null, useIfTargetMissing:null, preferOnBoss:true },
    r_shadowstrike:{ priorityTag:'spender', preferOnBoss:true },
  },
  hunter: {
    arcaneShot:{ priorityTag:'builder' },
    serpentSting:{ priorityTag:'dot', applyTargetState:'dot', useIfTargetDotKeyMissing:'skill:serpentSting', avoidIfTargetHpBelow:0.18 },
    aimed:{ priorityTag:'spender', useIfDotCountAtLeast:1, preferOnBoss:true },
    killShot:{ priorityTag:'execute', useIfTargetHpBelow:0.35, preferOnBoss:true },
    multi:{ priorityTag:'aoe', minEnemies:3 },
    rapidFire:{ priorityTag:'buff', useIfBuffMissing:'rapidFire', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    bestialWrath:{ priorityTag:'buff', useIfBuffMissing:'bestial', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    h_killCommand:{ priorityTag:'spender', preferOnBoss:true, avoidIfTargetHpBelow:0.2 },
    h_feignDeath:{ priorityTag:'defBuff', useIfSelfHpBelow:0.45 },
    h_rapidFire:{ priorityTag:'buff', useIfBuffMissing:'s_haste', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    h_explosiveShot:{ priorityTag:'spender', applyTargetState:null, useIfTargetMissing:null, useIfTargetDotKeyPresent:'skill:serpentSting', preferOnBoss:true },
    h_coordinatedAssault:{ priorityTag:'spender', preferOnBoss:true },
    h_chimaera:{ priorityTag:'spender', useIfDotCountAtLeast:1, preferOnBoss:true },
  },
  shaman: {
    earthShield:{ priorityTag:'defBuff', useIfSelfHpBelow:0.72, useIfBuffMissing:'earthShield' },
    healingWave:{ priorityTag:'heal', useIfSelfHpBelow:0.68 },
    flameShock:{ priorityTag:'dot', applyTargetState:'dot', useIfTargetDotKeyMissing:'skill:flameShock', avoidIfTargetHpBelow:0.18 },
    chainLightning:{ priorityTag:'aoe', minEnemies:3 },
    bloodlust:{ priorityTag:'buff', useIfBuffMissing:'bloodlust', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    windfury:{ priorityTag:'buff', useIfBuffMissing:'windfury', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    s_bloodlust:{ priorityTag:'buff', useIfBuffMissing:'sh_frenzy', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    s_earthShield:{ priorityTag:'defBuff', useIfSelfHpBelow:0.48 },
    s_healingTide:{ priorityTag:'heal', useIfSelfHpBelow:0.62, preferOnBoss:true },
    lightning:{ priorityTag:'builder' },
    s_stormstrike:{ priorityTag:'spender', useIfDotCountAtLeast:1, preferOnBoss:true },
    sh_earthShock:{ priorityTag:'spender', preferOnBoss:true },
    sh_lavaLash:{ priorityTag:'spender', preferOnBoss:true },
  },
  paladin: {
    judgement:{ priorityTag:'setup', applyTargetState:[{ key:'judged', durMs:12000 }, { key:'decay', durMs:8000 }], useIfTargetMissing:'decay', avoidIfTargetHpBelow:0.2, preferOnBoss:true },
    holyLight:{ priorityTag:'heal', useIfSelfHpBelow:0.68 },
    divineShield:{ priorityTag:'defBuff', useIfSelfHpBelow:0.42 },
    crusader:{ priorityTag:'spender', useIfTargetHas:'judged', preferOnBoss:true },
    consecration:{ priorityTag:'aoe', minEnemies:3 },
    blessingKings:{ priorityTag:'buff', useIfBuffMissing:'kings', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    avengingWrath:{ priorityTag:'buff', useIfBuffMissing:'bestial', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    pa_avengingWrath:{ priorityTag:'buff', useIfBuffMissing:'pa_wrath', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    pa_guardian:{ priorityTag:'defBuff', useIfSelfHpBelow:0.45 },
    pa_flashLight:{ priorityTag:'heal', useIfSelfHpBelow:0.8, preferOnBoss:true },
    pa_holyWrath:{ priorityTag:'aoe', minEnemies:3, preferOnBoss:true },
    pa_templarVerdict:{ priorityTag:'spender', applyTargetState:null, useIfTargetMissing:null, preferOnBoss:true },
    pa_hammerWrath:{ priorityTag:'execute', useIfTargetHpBelow:0.35, preferOnBoss:true },
  },
  warlock: {
    shadowBolt:{ priorityTag:'builder' },
    corruption:{ priorityTag:'dot', applyTargetState:'dot', useIfTargetDotKeyMissing:'skill:corruption', avoidIfTargetHpBelow:0.18 },
    immolate:{ priorityTag:'dot', applyTargetState:'dot', useIfTargetDotKeyMissing:'skill:immolate', avoidIfTargetHpBelow:0.18, preferOnBoss:true },
    chaosBolt:{ priorityTag:'spender', useIfDotCountAtLeast:2, preferOnBoss:true },
    drainLife:{ priorityTag:'heal', useIfSelfHpBelow:0.72, preferOnBoss:true },
    incinerate:{ priorityTag:'strike', useIfDotCountAtLeast:1, preferOnBoss:true },
    fear:{ priorityTag:'strike', avoidIfTargetHpBelow:0.2 },
    wl_demonSkin:{ priorityTag:'defBuff', useIfSelfHpBelow:0.48 },
    wl_darkSoul:{ priorityTag:'buff', useIfBuffMissing:'wl_dark', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    wl_lifeTap:{ priorityTag:'buff', useIfBuffMissing:'s_lifesurge', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    wl_chaosBolt:{ priorityTag:'spender', applyTargetState:null, useIfTargetMissing:null, useIfDotCountAtLeast:2, preferOnBoss:true },
    unstableAffliction:{ priorityTag:'dot', applyTargetState:'dot', useIfTargetDotKeyMissing:'skill:unstableAffliction', avoidIfTargetHpBelow:0.18 },
    wl_maleficRapture:{ priorityTag:'spender', applyTargetState:null, useIfTargetMissing:null, preferOnBoss:true },
    wl_demonbolt:{ priorityTag:'strike', preferOnBoss:true },
  },
  druid: {
    rejuvenation:{ priorityTag:'heal', useIfSelfHpBelow:0.78 },
    barkskin:{ priorityTag:'defBuff', useIfSelfHpBelow:0.45 },
    moonfire:{ priorityTag:'dot', applyTargetState:'dot', useIfTargetDotKeyMissing:'skill:moonfire', avoidIfTargetHpBelow:0.18 },
    wrath:{ priorityTag:'spender', useIfDotCountAtLeast:1, preferOnBoss:true },
    bite:{ priorityTag:'execute', useIfTargetHpBelow:0.35, preferOnBoss:true },
    swipe:{ priorityTag:'aoe', minEnemies:3 },
    berserk:{ priorityTag:'buff', useIfBuffMissing:'berserk', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    d_berserk:{ priorityTag:'buff', useIfBuffMissing:'d_zerk', preferOnBoss:true, avoidIfTargetHpBelow:0.25 },
    d_barkskin:{ priorityTag:'defBuff', useIfSelfHpBelow:0.45 },
    d_rejuv:{ priorityTag:'heal', useIfSelfHpBelow:0.68, preferOnBoss:true },
    d_ferociousBite:{ priorityTag:'execute', useIfTargetHpBelow:0.35, preferOnBoss:true },
    d_starsurge:{ priorityTag:'spender', applyTargetState:null, useIfTargetMissing:null, preferOnBoss:true },
    d_primalWrath:{ priorityTag:'spender', preferOnBoss:true },
  },
};

function inferSkillAi(clsKey, skillKey, sk) {
  const ai = {};
  const text = `${sk?.name || ''} ${sk?.desc || ''}`;
  if (sk.type === 'heal') {
    ai.priorityTag = 'heal';
    ai.useIfSelfHpBelow = sk.heal >= 0.45 ? 0.5 : sk.heal >= 0.35 ? 0.68 : 0.82;
    ai.preferOnBoss = true;
    return ai;
  }
  if (sk.type === 'buff') {
    if (AUTO_DEFENSIVE_BUFFS.has(sk.buff) || /减伤|防御|护盾/.test(text)) {
      ai.priorityTag = 'defBuff';
      ai.useIfSelfHpBelow = 0.48;
    } else {
      ai.priorityTag = 'buff';
      if (sk.buff) ai.useIfBuffMissing = sk.buff;
      ai.preferOnBoss = true;
      ai.avoidIfTargetHpBelow = 0.25;
    }
    return ai;
  }
  if (sk.dot) {
    ai.priorityTag = 'dot';
    ai.applyTargetState = 'dot';
    ai.useIfTargetMissing = 'dot';
    ai.avoidIfTargetHpBelow = 0.18;
  } else if (sk.debuff === 'sunder' || /破甲/.test(text)) {
    ai.priorityTag = 'setup';
    ai.applyTargetState = 'sunder';
    ai.useIfTargetMissing = 'sunder';
    ai.avoidIfTargetHpBelow = 0.2;
  } else if (sk.slow || /减速|冰冻|缠绕/.test(text)) {
    ai.priorityTag = 'setup';
    ai.applyTargetState = 'slow';
    ai.useIfTargetMissing = 'slow';
    ai.avoidIfTargetHpBelow = 0.2;
  } else if (/斩杀|杀戮射击|暗言术·灭|死亡标记/.test(sk.name || '')) {
    ai.priorityTag = 'execute';
    ai.useIfTargetHpBelow = /杀戮射击/.test(sk.name || '') ? 0.4 : 0.35;
    ai.preferOnBoss = true;
  } else if (/范围|横扫|风暴|暴风雪|新星|多重|飓风|爆炸/.test(text)) {
    ai.priorityTag = 'aoe';
    ai.minEnemies = 3;
    ai.preferOnBoss = true;
  } else if ((sk.mul || 0) >= 6) {
    ai.priorityTag = 'spender';
    ai.preferOnBoss = true;
    ai.avoidIfTargetHpBelow = 0.18;
  } else if ((sk.mul || 0) >= 4) {
    ai.priorityTag = 'strike';
  } else {
    ai.priorityTag = 'builder';
  }
  return ai;
}

function normalizeSkillAi(sk, ai, override) {
  const out = Object.assign({}, ai);
  const hasOverride = (key) => !!(override && Object.prototype.hasOwnProperty.call(override, key));
  const hasExplicitMinEnemies = !!(override && Object.prototype.hasOwnProperty.call(override, 'minEnemies'));
  const isTrueAoeSkill = !!(sk && (sk.aoe || (sk.mul || 0) >= 4));

  if (!isTrueAoeSkill && !hasExplicitMinEnemies) delete out.minEnemies;
  if (out.priorityTag !== 'aoe' && !hasExplicitMinEnemies) delete out.minEnemies;
  if (out.priorityTag === 'aoe' && !isTrueAoeSkill) out.priorityTag = (sk && (sk.mul || 0) >= 6) ? 'spender' : 'strike';

  if (out.useIfTargetDotKeyMissing || out.useIfTargetDotKeyPresent) {
    if (!hasOverride('useIfTargetMissing')) delete out.useIfTargetMissing;
    if (!hasOverride('useIfTargetHas')) delete out.useIfTargetHas;
    if (!hasOverride('applyTargetState')) delete out.applyTargetState;
  }

  if (out.useIfTargetHas) {
    if (!hasOverride('useIfTargetMissing')) delete out.useIfTargetMissing;
    if (!hasOverride('applyTargetState')) delete out.applyTargetState;
  }

  if (out.useIfDotCountAtLeast !== undefined || out.useIfDotCountBelow !== undefined) {
    if (!hasOverride('useIfTargetMissing')) delete out.useIfTargetMissing;
    if (!hasOverride('applyTargetState')) delete out.applyTargetState;
  }

  if ((override && override.priorityTag === 'builder') || out.priorityTag === 'builder') {
    if (!hasOverride('applyTargetState')) delete out.applyTargetState;
    if (!hasOverride('useIfTargetMissing')) delete out.useIfTargetMissing;
    if (!hasOverride('useIfTargetHas')) delete out.useIfTargetHas;
    if (!hasOverride('useIfTargetDotKeyPresent')) delete out.useIfTargetDotKeyPresent;
    if (!hasOverride('useIfTargetDotKeyMissing')) delete out.useIfTargetDotKeyMissing;
    if (!hasOverride('useIfDotCountAtLeast')) delete out.useIfDotCountAtLeast;
    if (!hasOverride('useIfDotCountBelow')) delete out.useIfDotCountBelow;
  }

  return out;
}

(function injectSkillAi() {
  if (typeof CLASSES === 'undefined') return;
  for (const [clsKey, cls] of Object.entries(CLASSES)) {
    if (!cls || !cls.skills) continue;
    const overrides = SKILL_AI_OVERRIDES[clsKey] || {};
    for (const [skillKey, sk] of Object.entries(cls.skills)) {
      const base = inferSkillAi(clsKey, skillKey, sk);
      const override = overrides[skillKey] || {};
      sk.ai = normalizeSkillAi(sk, Object.assign({}, base, sk.ai || {}, override), override);
    }
  }
})();
