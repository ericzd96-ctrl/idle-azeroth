/* combat/monsters.js — 怪物技能池、友方召唤物 */

/* ---------- 怪物 ---------- */
let monUidSeq=1;   // 每只敌人唯一 id(供 UI 点击切目标 / 渲染追踪)
// 野外小怪按名称判定"身份",赋予符合身份的技能(2026-06-16)
function mobKind(name){
  if(/猪|犀|牛|象|蛮|羊|鹿|马|熊|虎|狮|狼|猛犸|科多/.test(name)){return /熊|龟|蟹|甲|盾|岩|石/.test(name)?'tank':'charger';}
  if(/法师|术士|萨满|巫|祭司|先知|咒|灵|鬼|魔导|施法|奥术|元素/.test(name))return 'caster';
  if(/卫兵|守卫|护卫|盾|龟|蟹|甲|岩|石|骑士|战士|督军|领主/.test(name))return 'tank';
  return null;
}
function mobSkillTags(name, kind, isBoss){
  const tags = [];
  const push = tag => { if(tag && !tags.includes(tag)) tags.push(tag); };
  if(isBoss) push('boss');
  if(/蜘蛛|蛛|蝎|蛇|毒|蠕虫|爬虫|虫|异虫|蚊/.test(name)) { push('poison'); push('beast'); }
  if(/亡灵|食尸鬼|骨|骷髅|怨灵|幽灵|鬼|死|天灾|尸|亡魂|灵魂/.test(name)) { push('undead'); push('spirit'); }
  if(/火|焰|炎|熔岩|地狱火|炎魔/.test(name)) { push('fire'); push('elemental'); }
  if(/冰|霜|雪|寒|冻/.test(name)) { push('frost'); push('elemental'); }
  if(/雷|电|风暴|风|空气/.test(name)) { push('storm'); push('elemental'); }
  if(/龙|雏龙|飞龙/.test(name)) push('dragon');
  if(/机器人|机甲|傀儡|造物|守护者|泰坦/.test(name)) push('construct');
  if(/劫匪|盗贼|刺客|斥候|特工|猎手|强盗|窃贼/.test(name)) push('rogue');
  if(/兽人|战士|卫兵|守卫|护卫|督军|骑士|领主|巨魔|掠夺者|指挥官/.test(name)) push('soldier');
  if(/树精|鞭笞者|蘑菇|真菌|孢子|沼泽行者/.test(name)) push('nature');
  if(/水|潮汐|海|鲨|龟|鳄|湖|沼泽/.test(name)) push('aquatic');
  if(/鹰|狮鹫|角鹰兽|风蛇|翼/.test(name)) push('storm');
  if(/猪|野猪|公猪|鹿|马|狼|虎|狮|猎犬|豹|鳄鱼|猩猩|迅猛龙|雄鹿/.test(name)) { push('beast'); push('charger'); }
  if(/犀|牛|象|猛犸|熊|暴龙|巨熊/.test(name)) { push('beast'); push('brute'); }
  if(/元素|奥术|法师|术士|祭司|先知|巫|咒|虚空|日怒|魔导|施法/.test(name)) push('caster');
  if(kind) push(kind);
  return tags;
}
// 小怪技能池(扩展版,按主题/等级抽取,支持更多 debuff)
const MON_SKILLS = [
  {name:'重击',icon:'💥',mul:1.5,stun:1000,tags:['soldier','brute','tank','construct','generic']},
  {name:'猛击',icon:'👊',mul:2.0,stun:800,tags:['beast','brute','tank','soldier','construct','generic']},
  {name:'冲锋',icon:'🐗',mul:1.8,stun:600,tags:['beast','charger','soldier','brute','generic']},
  {name:'撕裂',icon:'🩸',mul:1.5,dot:2,tags:['beast','brute','dragon','rogue','generic']},
  {name:'穿刺',icon:'🗡️',mul:1.8,dot:2,tags:['poison','beast','rogue','soldier','generic']},
  {name:'破甲',icon:'🔨',mul:1.5,weaken:true,tags:['tank','soldier','construct','brute']},
  {name:'盾击',icon:'🛡️',mul:1.4,silence:2000,minLvl:12,tags:['tank','soldier','construct']},
  {name:'断筋',icon:'🦵',mul:1.6,cripple:true,minLvl:10,tags:['soldier','rogue','beast','brute']},
  {name:'凿骨打击',icon:'🪓',mul:1.7,brittle:true,minLvl:18,tags:['brute','undead','soldier','construct']},
  {name:'雷霆一击',icon:'⚡',mul:1.5,slow:true,tags:['tank','soldier','storm','construct']},
  {name:'旋风斩',icon:'🌀',mul:1.8,tags:['soldier','rogue','storm','generic']},
  {name:'横扫打击',icon:'🪓',mul:1.9,tags:['beast','brute','soldier','generic']},
  {name:'毒刃',icon:'🗡️',mul:1.5,dot:4,tags:['poison','rogue']},
  {name:'毒液喷吐',icon:'🦂',mul:1.5,dot:5,tags:['poison']},
  {name:'毒牙撕咬',icon:'🐍',mul:1.6,dot:4,minLvl:8,tags:['poison','beast']},
  {name:'麻痹毒针',icon:'🪡',mul:1.4,cripple:true,minLvl:16,tags:['poison']},
  {name:'腐毒感染',icon:'🦠',mul:1.4,plague:true,minLvl:24,tags:['poison','undead']},
  {name:'火球术',icon:'🔥',mul:1.5,dot:3,tags:['fire','caster','dragon']},
  {name:'灼热之触',icon:'🔥',mul:1.5,dot:3,tags:['fire','elemental','caster']},
  {name:'烈焰冲击',icon:'🌋',mul:1.7,dot:4,minLvl:14,tags:['fire','caster','dragon','elemental']},
  {name:'熔岩爆裂',icon:'🌋',mul:1.9,brittle:true,minLvl:28,tags:['fire','dragon','elemental']},
  {name:'寒冰箭',icon:'❄️',mul:1.5,slow:true,tags:['frost','caster']},
  {name:'冰霜之握',icon:'❄️',mul:1.5,slow:true,tags:['frost','undead','caster']},
  {name:'冰枪穿刺',icon:'🧊',mul:1.6,freeze:1200,minLvl:18,tags:['frost','caster','dragon']},
  {name:'寒冰新星',icon:'❄️',mul:1.4,freeze:1500,minLvl:26,tags:['frost','caster','elemental']},
  {name:'暗影箭',icon:'🌑',mul:1.8,weaken:true,tags:['undead','caster','spirit']},
  {name:'暗言术·痛',icon:'☠️',mul:1.5,dot:3,tags:['undead','caster','spirit']},
  {name:'暗影打击',icon:'💀',mul:2.0,weaken:true,tags:['undead','rogue','caster']},
  {name:'骨刺',icon:'🦴',mul:1.8,stun:1000,tags:['undead']},
  {name:'灵魂尖啸',icon:'👻',mul:1.4,fear:1800,minLvl:20,tags:['spirit','undead','caster']},
  {name:'枯萎诅咒',icon:'🥀',mul:1.4,decay:true,minLvl:24,tags:['undead','caster','spirit']},
  {name:'凋零之触',icon:'🌑',mul:1.5,decay2:true,minLvl:42,tags:['undead','caster','spirit']},
  {name:'灵魂虹吸',icon:'🧛',mul:1.5,soulDrain:true,minLvl:30,tags:['spirit','undead','caster']},
  {name:'灵魂锁链',icon:'🔗',mul:1.5,soulLink:true,minLvl:45,tags:['spirit','undead','caster']},
  {name:'奥术飞弹',icon:'✨',mul:1.8,tags:['caster']},
  {name:'法力灼烧',icon:'💧',mul:1.4,manaDrain:40,minLvl:20,tags:['caster','spirit']},
  {name:'虚空震击',icon:'🌀',mul:1.6,silence:2000,minLvl:30,tags:['caster','spirit','elemental']},
  {name:'风暴打击',icon:'⚡',mul:2.0,slow:true,tags:['storm','soldier','dragon','elemental']},
  {name:'连环闪电',icon:'🌩️',mul:1.7,manaDrain:25,minLvl:24,tags:['storm','caster','elemental']},
  {name:'静电震爆',icon:'⚡',mul:1.5,silence:1500,minLvl:32,tags:['storm','elemental','caster']},
  {name:'地震',icon:'🌍',mul:1.5,stun:800,tags:['construct','tank','brute','elemental']},
  {name:'岩刺突袭',icon:'🪨',mul:1.7,brittle:true,minLvl:20,tags:['construct','tank','elemental']},
  {name:'龙息术',icon:'🐉',mul:1.8,dot:4,minLvl:18,tags:['dragon','fire']},
  {name:'龙翼震击',icon:'🪽',mul:1.7,stun:900,minLvl:20,tags:['dragon','soldier']},
  {name:'尾击横扫',icon:'🦴',mul:1.7,slow:true,minLvl:16,tags:['dragon','beast']},
  {name:'藤蔓缠绕',icon:'🌿',mul:1.4,cripple:true,minLvl:12,tags:['nature','caster','elemental']},
  {name:'孢子侵染',icon:'🍄',mul:1.4,decay:true,minLvl:22,tags:['nature','poison']},
];
const MON_SKILL_FALLBACKS = {
  beast: ['撕裂','冲锋','猛击','穿刺','横扫打击','断筋'],
  brute: ['重击','猛击','冲锋','破甲','凿骨打击','横扫打击'],
  charger: ['冲锋','重击','猛击','断筋'],
  poison: ['毒液喷吐','毒刃','穿刺','毒牙撕咬','麻痹毒针','腐毒感染'],
  undead: ['暗影箭','暗影打击','骨刺','暗言术·痛','冰霜之握','灵魂尖啸','枯萎诅咒'],
  spirit: ['暗言术·痛','灵魂尖啸','灵魂虹吸','灵魂锁链','法力灼烧'],
  fire: ['火球术','灼热之触','烈焰冲击','熔岩爆裂','龙息术'],
  frost: ['寒冰箭','冰霜之握','冰枪穿刺','寒冰新星'],
  storm: ['风暴打击','雷霆一击','旋风斩','连环闪电','静电震爆'],
  caster: ['火球术','寒冰箭','暗影箭','暗言术·痛','灼热之触','冰霜之握','奥术飞弹','法力灼烧','虚空震击'],
  dragon: ['龙息术','龙翼震击','尾击横扫','撕裂','火球术','风暴打击'],
  construct: ['重击','雷霆一击','破甲','地震','盾击','岩刺突袭'],
  rogue: ['毒刃','穿刺','撕裂','旋风斩','暗影打击','断筋'],
  soldier: ['重击','猛击','冲锋','破甲','雷霆一击','旋风斩','盾击','断筋'],
  tank: ['重击','猛击','破甲','雷霆一击','地震','盾击','岩刺突袭'],
  nature: ['藤蔓缠绕','孢子侵染','撕裂'],
  elemental: ['灼热之触','烈焰冲击','寒冰新星','连环闪电','地震','风暴打击'],
  aquatic: ['撕裂','断筋','冲锋'],
  generic: ['重击','撕裂','猛击','冲锋','旋风斩','横扫打击']
};
function pickWeightedSkill(pool){
  const total = pool.reduce((sum, entry) => sum + Math.max(1, entry.weight || entry.score || 1), 0);
  let roll = Math.random() * total;
  for(const entry of pool){
    roll -= Math.max(1, entry.weight || entry.score || 1);
    if(roll <= 0) return entry.skill || entry;
  }
  return (pool[pool.length - 1] || {}).skill || pool[pool.length - 1];
}
function buildMonSkillCandidatePool(name, kind, lvl){
  const tags = mobSkillTags(name, kind, false);
  const level = Math.max(1, lvl || 1);
  let pool = MON_SKILLS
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
    const fallbackNames = new Set([...(MON_SKILL_FALLBACKS[kind] || []), ...(MON_SKILL_FALLBACKS.generic || [])]);
    pool = MON_SKILLS
      .filter(sk => level >= (sk.minLvl || 1) && fallbackNames.has(sk.name))
      .map(sk => ({ skill: sk, score: 1 }));
  }
  if(!pool.length){
    pool = MON_SKILLS
      .filter(sk => level >= (sk.minLvl || 1) && (sk.tags || []).includes('generic'))
      .map(sk => ({ skill: sk, score: 1 }));
  }
  return pool;
}
function pickMonSkills(name, kind, lvl, count){
  const pool = buildMonSkillCandidatePool(name, kind, lvl);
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
function pickMonSkill(name, kind, lvl){
  return pickMonSkills(name, kind, lvl, 1)[0] || null;
}
const MON_SUPPORT_SKILLS = [
  {name:'低吼', icon:'📯', desc:'6秒攻击提高20%', minLvl:1, atkBuffSecs:6, atkBuffPct:20, cd:12000, tags:['beast','soldier','generic']},
  {name:'硬皮', icon:'🪵', desc:'6秒防御提高20%', minLvl:1, defBuffSecs:6, defBuffPct:20, cd:13000, tags:['beast','tank','generic']},
  {name:'喘息', icon:'💚', desc:'恢复8%最大生命', minLvl:1, healPct:0.08, cd:15000, tags:['generic','beast','soldier']},
  {name:'战吼', icon:'📯', desc:'8秒攻击提高30%', minLvl:8, atkBuffSecs:8, atkBuffPct:30, cd:12000, tags:['soldier','brute','boss','generic']},
  {name:'疾风', icon:'💨', desc:'6秒攻速提高40%', minLvl:10, spdBuffSecs:6, spdBuffPct:40, cd:12000, tags:['beast','storm','rogue','boss']},
  {name:'石肤', icon:'🪨', desc:'8秒防御提高35%', minLvl:12, defBuffSecs:8, defBuffPct:35, cd:13000, tags:['tank','construct','elemental','boss']},
  {name:'护体屏障', icon:'🔮', desc:'获得15%最大生命值的护盾', minLvl:16, shieldPct:0.15, cd:14000, tags:['caster','construct','boss','elemental']},
  {name:'自愈', icon:'💚', desc:'恢复15%最大生命', minLvl:8, healPct:0.15, cd:14000, tags:['beast','nature','aquatic','generic','boss']},
  {name:'亡者护佑', icon:'☠️', desc:'获得10%最大生命值护盾', minLvl:12, shieldPct:0.10, cd:15000, tags:['undead','spirit']},
  {name:'邪咒回涌', icon:'🧿', desc:'恢复10%最大生命并6秒暴击提高25%', minLvl:14, healPct:0.10, critBuffSecs:6, critBuffPct:25, cd:17000, tags:['caster','spirit','undead']},
  {name:'暗影修补', icon:'🌑', desc:'恢复12%最大生命并获得25%减伤6秒', minLvl:26, healPct:0.12, drBuffSecs:6, drBuffPct:0.25, cd:18000, tags:['undead','spirit','caster','boss']},
  {name:'狂暴', icon:'😡', desc:'6秒攻击提高35%,攻速提高25%', minLvl:18, atkBuffSecs:6, atkBuffPct:35, spdBuffSecs:6, spdBuffPct:25, cd:16000, tags:['beast','brute','soldier','boss']},
  {name:'铁壁', icon:'🛡️', desc:'6秒减伤30%', minLvl:18, drBuffSecs:6, drBuffPct:0.30, cd:16000, tags:['tank','construct','boss']},
  {name:'嗜血', icon:'🩸', desc:'8秒吸血18%', minLvl:20, leechBuffSecs:8, leechBuffPct:18, cd:16000, tags:['beast','undead','boss','brute']},
  {name:'弱点洞察', icon:'👁️', desc:'6秒暴击率提高35%', minLvl:20, critBuffSecs:6, critBuffPct:35, cd:15000, tags:['rogue','caster','boss','dragon']},
  {name:'复苏结界', icon:'✨', desc:'恢复10%最大生命并获得12%护盾', minLvl:28, healPct:0.10, shieldPct:0.12, cd:17000, tags:['caster','nature','boss']},
  {name:'奥术护壁', icon:'🌀', desc:'获得18%最大生命值护盾并8秒减伤20%', minLvl:34, shieldPct:0.18, drBuffSecs:8, drBuffPct:0.20, cd:18000, tags:['caster','construct','elemental','boss']},
  {name:'呼唤同伴', icon:'📣', desc:'召唤1只同伴助战', minLvl:14, summonCount:1, summonTheme:'beast', cd:18000, tags:['beast','charger','boss']},
  {name:'亡灵再起', icon:'☠️', desc:'召唤1个亡灵仆从', minLvl:24, summonCount:1, summonTheme:'undead', cd:19000, tags:['undead','spirit','boss']},
  {name:'虚空裂隙', icon:'🛸', desc:'召唤1个虚空爪牙并获得20%护盾', minLvl:38, summonCount:1, summonTheme:'void', shieldPct:0.20, cd:22000, tags:['caster','spirit','boss']},
  {name:'元素涌现', icon:'🌪️', desc:'召唤1个元素爪牙并6秒攻速提高35%', minLvl:32, summonCount:1, summonTheme:'elemental', spdBuffSecs:6, spdBuffPct:35, cd:20000, tags:['elemental','storm','fire','frost','boss']},
  {name:'召集守卫', icon:'🚩', desc:'召唤1名守卫并6秒防御提高30%', minLvl:30, summonCount:1, summonTheme:'soldier', defBuffSecs:6, defBuffPct:30, cd:20000, tags:['soldier','tank','construct','boss']},
  {name:'生命绽放', icon:'🌿', desc:'恢复18%最大生命并8秒回复强化', minLvl:26, healPct:0.18, drBuffSecs:5, drBuffPct:0.15, cd:17000, tags:['nature','aquatic','boss']}
];
const MON_SUPPORT_SUMMONS = {
  beast: { icon:'🐺', names:['猎犬同伴','荒野幼兽','狂野扑袭者'] },
  undead: { icon:'💀', names:['骸骨仆从','幽魂爪牙','亡者残躯'] },
  elemental: { icon:'🌪️', names:['元素碎片','风暴幼体','失控元素'] },
  void: { icon:'🛸', names:['虚空仆从','裂隙幽影','以太爪牙'] },
  demon: { icon:'😈', names:['邪能卫士','深渊爪牙','燃烧恶魔'] },
  fire: { icon:'🔥', names:['余烬仆从','熔火幼体','烈焰爪牙'] },
  nature: { icon:'🌿', names:['孢子仆从','藤蔓守卫','林地爪牙'] },
  soldier: { icon:'👤', names:['受召守卫','战场援军','狂热卫士'] },
  generic: { icon:'👹', names:['爪牙','仆从','召唤物'] }
};
const ALLY_SUMMON_THEMES = {
  beast:   { icon:'🐺', names:['战狼伙伴','荒野猎犬','迅捷猎豹'], hpPct:0.24, atkPct:0.62, defPct:0.55, spd:1.18, crit:10, critd:155, aggro:0.58, leechPct:0.06, executeBonus:0.18, executeThreshold:0.36, frenzyThreshold:0.45, frenzyAtkBonus:0.16, frenzySpdMul:1.18, skillName:'撕咬扑袭', skillIcon:'🦴', skillMul:1.90, skillCd:7200, skillDotPct:0.14, skillDotMs:7000, skillCrit:10, extraSkills:[{ name:'裂爪撕扯', icon:'🩸', mul:1.78, cdMs:7600, dotPct:0.18, dotMs:8000, desc:'撕裂利爪造成更强流血' }, { name:'猎群奔袭', icon:'🐾', mul:1.88, cdMs:8200, slow:true, slowMs:3200, splashPct:0.18, desc:'迅猛突袭并波及周围目标' }, { name:'狂野怒嚎', icon:'📯', mul:1.96, cdMs:9000, critBonus:12, healSelfPct:0.06, executeBonus:0.18, executeThreshold:0.35, desc:'战吼强化扑杀并回复自身' }] },
  undead:  { icon:'🧟', names:['骸骨战士','亡者勇士','寒骨侍从'], hpPct:0.26, atkPct:0.58, defPct:0.60, spd:0.96, crit:7, critd:150, aggro:0.52, damageTakenMult:0.92, leechPct:0.04, bonusVsDot:0.16, reviveOnce:true, revivePct:0.34, skillName:'尸群撕扯', skillIcon:'☠️', skillMul:1.82, skillCd:7800, skillDotPct:0.12, skillDotMs:7000, skillSplashPct:0.22, extraSkills:[{ name:'瘟骨投矛', icon:'🦴', mul:1.92, cdMs:8000, dotPct:0.16, dotMs:8000, stateKey:'blighted', stateMs:8000, desc:'投出瘟疫骨矛并附加瘟疫印记' }, { name:'寒墓缠握', icon:'🧊', mul:1.84, cdMs:8600, slow:true, slowMs:4200, stateKey:'chilled', stateMs:8000, desc:'寒墓之手减速并侵蚀敌人' }, { name:'亡魂吞噬', icon:'👻', mul:2.02, cdMs:9200, bonusVsDot:0.24, healSelfPct:0.08, desc:'撕咬受创目标并吞噬生命' }] },
  demon:   { icon:'🔥', names:['地狱火','邪能恶魔','深渊卫士'], hpPct:0.30, atkPct:0.74, defPct:0.62, spd:0.94, crit:8, critd:165, aggro:0.66, leechPct:0.05, splashPct:0.16, bonusVsState:'torment', bonusStatePct:0.20, skillName:'邪焰践踏', skillIcon:'💥', skillMul:2.18, skillCd:8200, skillDotPct:0.18, skillDotMs:8000, skillSplashPct:0.30, skillStateKey:'torment', skillStateMs:7000, extraSkills:[{ name:'邪能撕咬', icon:'😈', mul:1.94, cdMs:7600, dotPct:0.14, dotMs:7000, stateKey:'torment', stateMs:7000, desc:'邪能啃噬并留下痛苦印记' }, { name:'地狱震波', icon:'🌋', mul:2.04, cdMs:8600, splashPct:0.24, slow:true, slowMs:3500, desc:'震荡烈焰冲击前排并减速' }, { name:'末日灼烧', icon:'☄️', mul:2.28, cdMs:9400, dotPct:0.22, dotMs:9000, critdBonus:20, bonusVsState:'torment', bonusStatePct:0.22, desc:'引爆邪火造成更持久的灼烧' }] },
  phoenix: { icon:'🦜', names:['炽焰凤凰'], hpPct:0.22, atkPct:0.72, defPct:0.44, spd:1.26, crit:15, critd:170, aggro:0.34, dotPct:0.12, dotMs:6000, damageTakenMult:0.94, splashPct:0.14, bonusVsDot:0.18, reviveOnce:true, revivePct:0.42, skillName:'烈羽焚空', skillIcon:'🪽', skillMul:2.04, skillCd:6800, skillDotPct:0.22, skillDotMs:9000, skillSplashPct:0.20, skillCritd:18, extraSkills:[{ name:'灰烬俯冲', icon:'☄️', mul:2.02, cdMs:7600, dotPct:0.18, dotMs:8000, splashPct:0.18, desc:'俯冲轰炸并洒下大片余烬' }, { name:'涅火尖啸', icon:'🎇', mul:2.10, cdMs:8400, critBonus:14, bonusVsDot:0.24, desc:'对灼烧目标打出更高爆发' }, { name:'焚天回旋', icon:'🔥', mul:2.16, cdMs:9200, slow:true, slowMs:3200, splashPct:0.26, desc:'卷起火羽旋风烧穿敌阵' }] },
  nature:  { icon:'🌳', names:['自然树人','林地守卫','古树幼灵'], hpPct:0.30, atkPct:0.54, defPct:0.72, spd:0.90, crit:6, critd:150, aggro:0.62, damageTakenMult:0.86, bonusVsState:'rooted', bonusStatePct:0.24, retaliatePct:0.14, skillName:'根须重击', skillIcon:'🌿', skillMul:1.76, skillCd:7600, skillSlow:true, skillSlowMs:4200, skillStateKey:'rooted', skillStateMs:7000, skillHealSelfPct:0.08, extraSkills:[{ name:'藤鞭绞杀', icon:'🌱', mul:1.82, cdMs:7800, stateKey:'rooted', stateMs:9000, bonusVsState:'rooted', bonusStatePct:0.24, desc:'缠绕已被束缚的目标' }, { name:'林泉回息', icon:'💧', mul:1.70, cdMs:8600, healSelfPct:0.10, slow:true, slowMs:3200, desc:'恢复自身并放缓敌人动作' }, { name:'古木震荡', icon:'🌲', mul:1.98, cdMs:9400, stun:true, stunMs:1100, bonusVsState:'rooted', bonusStatePct:0.20, desc:'古树猛砸,对被束缚目标更痛' }] },
  fire:    { icon:'🔥', names:['火焰之子','余烬化身','熔火幼体'], hpPct:0.20, atkPct:0.68, defPct:0.42, spd:1.10, crit:12, critd:165, aggro:0.38, dotPct:0.10, dotMs:5000, splashPct:0.20, bonusVsDot:0.24, damageTakenMult:0.95, skillName:'熔火爆裂', skillIcon:'🌋', skillMul:2.06, skillCd:7200, skillDotPct:0.20, skillDotMs:8000, skillSplashPct:0.26, extraSkills:[{ name:'烈焰喷溅', icon:'🌋', mul:1.96, cdMs:7600, dotPct:0.20, dotMs:8000, splashPct:0.18, desc:'喷发火浆并灼烧周围敌人' }, { name:'焚烬突进', icon:'🚀', mul:2.08, cdMs:8400, executeBonus:0.26, executeThreshold:0.40, desc:'对残血目标发起灼烧突袭' }, { name:'爆燃冲击', icon:'💥', mul:2.18, cdMs:9200, bonusVsDot:0.28, critdBonus:16, desc:'引爆已有火种造成暴烈爆发' }] },
  void:    { icon:'🛸', names:['虚空影魔','裂隙幽影','以太仆从'], hpPct:0.23, atkPct:0.66, defPct:0.48, spd:1.08, crit:12, critd:160, aggro:0.42, damageTakenMult:0.90, bonusVsState:'torment', bonusStatePct:0.22, bonusVsSlow:0.18, skillName:'虚空撕裂', skillIcon:'🌌', skillMul:1.94, skillCd:7600, skillSlow:true, skillSlowMs:4500, skillStateKey:'torment', skillStateMs:7000, extraSkills:[{ name:'裂隙侵蚀', icon:'🕳️', mul:1.88, cdMs:7800, stateKey:'torment', stateMs:9000, dotPct:0.16, dotMs:7000, desc:'撕开裂隙持续侵蚀目标' }, { name:'虚空迟滞', icon:'🫧', mul:1.92, cdMs:8600, slow:true, slowMs:4800, bonusVsState:'torment', bonusStatePct:0.20, desc:'让敌人动作滞涩并扩大痛苦印记' }, { name:'以太震爆', icon:'✨', mul:2.12, cdMs:9400, splashPct:0.24, critBonus:10, desc:'震爆虚空余波,扫过周围敌人' }] },
  soldier: { icon:'🛡️', names:['受命守卫','战场援军','钢铁卫兵'], hpPct:0.28, atkPct:0.56, defPct:0.68, spd:0.92, crit:7, critd:150, aggro:0.70, damageTakenMult:0.84, retaliatePct:0.28, bonusVsState:'sunder', bonusStatePct:0.18, skillName:'盾击压制', skillIcon:'🔨', skillMul:1.86, skillCd:8000, skillStun:true, skillStunMs:900, skillSunder:true, skillSunderMs:14000, extraSkills:[{ name:'列阵突刺', icon:'🗡️', mul:1.84, cdMs:7800, sunder:true, sunderMs:15000, bonusVsState:'sunder', bonusStatePct:0.22, desc:'对破甲目标追加突刺伤害' }, { name:'守卫反击', icon:'🛡️', mul:1.90, cdMs:8600, stun:true, stunMs:1100, critBonus:8, desc:'盾反重击并打断敌人节奏' }, { name:'战旗冲锋', icon:'🚩', mul:2.02, cdMs:9400, splashPct:0.20, slow:true, slowMs:3000, desc:'举旗冲阵并迫使敌方退让' }] },
  generic: { icon:'🐾', names:['召唤兽','战斗仆从','援护单位'], hpPct:0.24, atkPct:0.58, defPct:0.54, spd:1.00, crit:8, critd:155, aggro:0.44, damageTakenMult:0.96, leechPct:0.04, bonusVsSlow:0.14, skillName:'协同猛袭', skillIcon:'✨', skillMul:1.74, skillCd:7600, skillCrit:6, extraSkills:[{ name:'夹击冲锋', icon:'⚡', mul:1.84, cdMs:7800, critBonus:10, desc:'抓住空隙发动迅猛夹击' }, { name:'援护压制', icon:'🪢', mul:1.88, cdMs:8600, slow:true, slowMs:3600, splashPct:0.16, desc:'援护突击并压制周围敌人' }, { name:'连携猛扑', icon:'💫', mul:1.96, cdMs:9400, executeBonus:0.20, executeThreshold:0.35, healSelfPct:0.06, desc:'协同终结并顺势恢复自身' }] }
};
const HERO_SUMMON_BOOST = {
  power:1.10,
  hp:3.00,
  atk:1.24,
  def:1.08,
  spd:1.06,
  crit:3,
  critd:8,
};
const COMPANION_SUMMON_BOOST = {
  power:1.06,
  hp:1.89,
  atk:1.34,
  def:1.12,
  spd:1.08,
  crit:4,
  critd:8,
};
let allySummonUidSeq = 1;
function ensureAllySummons(){
  if(!Array.isArray(state._allySummons)) state._allySummons = [];
  return state._allySummons;
}
function allySummonAnchor(unit){
  if(unit?._uid){
    const el = document.querySelector(`[data-ally-summon-uid="${unit._uid}"]`);
    if(el) return el;
  }
  return unit?._ownerType === 'companion' ? $('comp-mini') : $('hero-emoji');
}
function livingAllySummons(now){
  const ts = now || Date.now();
  return ensureAllySummons().filter(unit => unit && unit.hp > 0 && (!unit.expireAt || unit.expireAt > ts));
}
function pruneAllySummons(now){
  const ts = now || Date.now();
  const pool = ensureAllySummons();
  const next = pool.filter(unit => unit && unit.hp > 0 && (!unit.expireAt || unit.expireAt > ts));
  if(next.length !== pool.length){
    state._allySummons = next;
    markDirty('stage','companion');
  }
}
function allySummonOwnerCount(ownerId, now){
  return livingAllySummons(now).filter(unit => unit._ownerId === ownerId).length;
}
function allySummonRoom(skill, ownerId, now){
  const living = livingAllySummons(now);
  const ownerCap = Math.max(1, skill?.summonCap || skill?.summonCount || 1);
  const totalCap = Math.max(ownerCap, skill?.summonTotalCap || 5);
  const ownCount = living.filter(unit => unit._ownerId === ownerId).length;
  return Math.max(0, Math.min(ownerCap - ownCount, totalCap - living.length));
}
function canSummonAllies(skill, ownerId, now){
  return allySummonRoom(skill, ownerId, now) > 0;
}
function allySummonUnlockCount(skill, owner, cfg){
  const extraCount = Array.isArray(cfg?.extraSkills) ? cfg.extraSkills.length : 0;
  if(owner?.source === 'companion'){
    const slots = Math.max(1, owner?.summonSkillSlots || skill?.summonSkillSlots || 2);
    return Math.max(1, Math.min(1 + extraCount, slots));
  }
  if(owner?.source !== 'hero') return 1;
  const baseLvl = Math.max(1, skill?.unlockLvl || owner?.lvl || state.hero.lvl || 1);
  const ownerLvl = Math.max(baseLvl, owner?.lvl || state.hero.lvl || baseLvl);
  return Math.max(1, Math.min(1 + extraCount, 1 + Math.floor(Math.max(0, ownerLvl - baseLvl) / 10)));
}
function makeAllySummonSkillPack(skill, cfg, owner, now, index){
  const primary = {
    name:skill.summonSkillName || cfg.skillName || '协同猛袭',
    icon:skill.summonSkillIcon || cfg.skillIcon || skill.summonIcon || cfg.icon || '✨',
    mul:skill.summonSkillMul || cfg.skillMul || 1.75,
    cdMs:skill.summonSkillCd || cfg.skillCd || 7800,
    dotPct:skill.summonSkillDotPct ?? cfg.skillDotPct ?? 0,
    dotMs:skill.summonSkillDotMs || cfg.skillDotMs || 7000,
    slow:skill.summonSkillSlow ?? cfg.skillSlow ?? false,
    slowMs:skill.summonSkillSlowMs || cfg.skillSlowMs || 4000,
    stun:skill.summonSkillStun ?? cfg.skillStun ?? false,
    stunMs:skill.summonSkillStunMs || cfg.skillStunMs || 1200,
    sunder:skill.summonSkillSunder ?? cfg.skillSunder ?? false,
    sunderMs:skill.summonSkillSunderMs || cfg.skillSunderMs || 12000,
    splashPct:skill.summonSkillSplashPct ?? cfg.skillSplashPct ?? 0,
    stateKey:skill.summonSkillStateKey || cfg.skillStateKey || '',
    stateMs:skill.summonSkillStateMs || cfg.skillStateMs || 7000,
    critBonus:skill.summonSkillCrit ?? cfg.skillCrit ?? 0,
    critdBonus:skill.summonSkillCritd ?? cfg.skillCritd ?? 0,
    healSelfPct:skill.summonSkillHealSelfPct ?? cfg.skillHealSelfPct ?? 0,
    bonusVsBoss:skill.summonSkillBonusVsBoss ?? cfg.skillBonusVsBoss ?? 0,
    bonusVsDot:skill.summonSkillBonusVsDot ?? cfg.skillBonusVsDot ?? 0,
    bonusVsSlow:skill.summonSkillBonusVsSlow ?? cfg.skillBonusVsSlow ?? 0,
    bonusVsState:skill.summonSkillBonusVsState || cfg.skillBonusVsState || '',
    bonusStatePct:skill.summonSkillBonusStatePct ?? cfg.skillBonusStatePct ?? 0,
    executeBonus:skill.summonSkillExecuteBonus ?? cfg.skillExecuteBonus ?? 0,
    executeThreshold:skill.summonSkillExecuteThreshold ?? cfg.skillExecuteThreshold ?? 0.35,
    desc:`主动技能 · 冷却 ${((skill.summonSkillCd || cfg.skillCd || 7800) / 1000).toFixed(1).replace(/\.0$/,'')} 秒`
  };
  const unlocked = allySummonUnlockCount(skill, owner, cfg);
  // 额外技能支持技能级覆盖(summonExtraSkills), 未提供时回退主题配置
  const extras = Array.isArray(skill.summonExtraSkills) ? skill.summonExtraSkills.slice(0, Math.max(0, unlocked - 1))
    : Array.isArray(cfg.extraSkills) ? cfg.extraSkills.slice(0, Math.max(0, unlocked - 1)) : [];
  const all = [primary].concat(extras);
  return all.map((entry, skillIdx) => ({
    name:entry.name || primary.name,
    icon:entry.icon || primary.icon,
    mul:entry.mul || primary.mul,
    cdMs:entry.cdMs || primary.cdMs,
    dotPct:entry.dotPct ?? 0,
    dotMs:entry.dotMs || 7000,
    slow:!!entry.slow,
    slowMs:entry.slowMs || 4000,
    stun:!!entry.stun,
    stunMs:entry.stunMs || 1200,
    sunder:!!entry.sunder,
    sunderMs:entry.sunderMs || 12000,
    splashPct:entry.splashPct ?? 0,
    stateKey:entry.stateKey || '',
    stateMs:entry.stateMs || 7000,
    critBonus:entry.critBonus || 0,
    critdBonus:entry.critdBonus || 0,
    healSelfPct:entry.healSelfPct ?? 0,
    bonusVsBoss:entry.bonusVsBoss || 0,
    bonusVsDot:entry.bonusVsDot || 0,
    bonusVsSlow:entry.bonusVsSlow || 0,
    bonusVsState:entry.bonusVsState || '',
    bonusStatePct:entry.bonusStatePct ?? 0,
    executeBonus:entry.executeBonus || 0,
    executeThreshold:entry.executeThreshold ?? 0.35,
    desc:entry.desc || primary.desc,
    readyAt:now + (owner?.source === 'companion' ? 2800 : 3600) + index * 380 + skillIdx * 620 + rng(0, 520),
  }));
}
function allySummonFrenzyActive(unit){
  return !!(unit?.frenzyThreshold > 0 && unit?.hp > 0 && unit?.hpMax > 0 && unit.hp <= unit.hpMax * unit.frenzyThreshold);
}
/* 猎人宠物专属天赋(兽王树): 使用时从 state.talents 现算, 不依赖缓存 */
function heroPetTalentMods(){
  const c = getCls(); if (!c) return {};
  const out = {};
  for (const tree of c.trees) {
    const tals = state.talents && state.talents[tree.key];
    if (!tals) continue;
    for (const t of tree.talents) {
      if (!t.mod) continue;
      const rank = tals[t.key] || 0;
      if (rank <= 0) continue;
      for (const [k, v] of Object.entries(t.mod)) {
        if (k === 'petAtkPct' || k === 'petTakenCut' || k === 'petBondPct' || k === 'petDurSec') out[k] = (out[k] || 0) + v * rank;
      }
    }
  }
  return out;
}
function allySummonAttackSpeed(unit){
  let spd = Math.max(0.45, unit?.spd || 1);
  if(allySummonFrenzyActive(unit)) spd *= unit.frenzySpdMul || 1;
  // 兽群羁绊同步提升猎人宠物攻速(每层 +4%)
  if(unit?._ownerType === 'hero'){
    const bondStacks = skillAuraStacks('h_beastBond');
    if(bondStacks > 0) spd *= 1 + bondStacks * 0.04;
  }
  return spd;
}
function allySummonDamageMult(unit, mon, skill, now){
  let mult = 1;
  const applyBonus = src => {
    if(!src || !mon) return;
    if(src.bonusVsBoss && mon.isBoss) mult *= 1 + src.bonusVsBoss;
    if(src.bonusVsDot && getMonsterDotCount(mon, now) > 0) mult *= 1 + src.bonusVsDot;
    if(src.bonusVsSlow && mon.slowUntil > now) mult *= 1 + src.bonusVsSlow;
    if(src.bonusVsState && monsterStateActive(mon, src.bonusVsState)) mult *= 1 + (src.bonusStatePct || 0.3);
    if(src.executeBonus && mon.hp > 0 && mon.hp <= mon.hpMax * (src.executeThreshold || 0.35)) mult *= 1 + src.executeBonus;
  };
  applyBonus(unit);
  applyBonus(skill);
  if(allySummonFrenzyActive(unit)) mult *= 1 + (unit.frenzyAtkBonus || 0);
  // 兽群羁绊反向联动: 每层羁绊同步强化猎人自己的召唤物(人宠合一天赋提高每层收益)
  if(unit?._ownerType === 'hero'){
    const bondStacks = skillAuraStacks('h_beastBond');
    if(bondStacks > 0) mult *= 1 + bondStacks * (0.06 + (heroPetTalentMods().petBondPct || 0) / 100);
  }
  return mult;
}
function allySummonSkillDisplay(unit){
  const skills = Array.isArray(unit?._skills) && unit._skills.length ? unit._skills : null;
  if(!skills){
    return {
      icon:unit?._skillIcon || unit?.icon || '✨',
      name:unit?._skillName || '协同猛袭',
      readyAt:unit?._skillReadyAt || 0,
      count:1,
    };
  }
  let soonest = skills[0];
  for(const skill of skills){
    if((skill.readyAt || 0) < (soonest.readyAt || 0)) soonest = skill;
  }
  return {
    icon:skills[0].icon || unit?.icon || '✨',
    name:skills[0].name || '协同猛袭',
    readyAt:soonest.readyAt || 0,
    count:skills.length,
  };
}
function pickAllySummonSkill(unit, now){
  const skills = Array.isArray(unit?._skills) ? unit._skills : [];
  if(!skills.length) return null;
  const start = Math.max(0, unit._skillCursor || 0) % skills.length;
  for(let i = 0; i < skills.length; i++){
    const idx = (start + i) % skills.length;
    if((skills[idx].readyAt || 0) <= now){
      unit._skillCursor = (idx + 1) % skills.length;
      return skills[idx];
    }
  }
  return null;
}
function allySummonDamageSource(unit){
  return unit?._ownerType === 'companion' ? 'comp' : 'hero';
}
function allySideFloatOpts(opts){
  return Object.assign({ lane:'ally-right' }, opts || {});
}
function applyAllySummonSplash(unit, mon, dmg, pct, icon, color){
  pct = Math.max(0, pct || 0);
  if(pct <= 0 || !Array.isArray(state.currentMonsters)) return;
  for(const target of state.currentMonsters){
    if(target === mon || !target || target.hp <= 0) continue;
    let splash = Math.max(1, Math.floor(dmg * pct));
    splash = absorbMonsterBarrier(target, splash, icon || unit?.icon || '💥').remaining;
    const dr = monsterDamageReduction(target, Date.now());
    if(dr && splash > 0) splash = Math.max(1, Math.floor(splash * (1 - dr)));
    if(splash <= 0) continue;
    target.hp -= splash;
    trackDmg(allySummonDamageSource(unit), splash, false, unit?._skillName || unit?.baseName || unit?.name);
    showMonsterFloat(target, (icon || unit?.icon || '💥') + '-' + splash, color || '#fca5a5', allySideFloatOpts({ variant:'comp', scale:1, important:true }));
  }
}
function makeAllySummon(skill, owner, now, index){
  const theme = skill.summonTheme || 'generic';
  const cfg = ALLY_SUMMON_THEMES[theme] || ALLY_SUMMON_THEMES.generic;
  const ownerIsCompanion = owner?.source === 'companion';
  const ownerBoost = owner?.source === 'companion' ? COMPANION_SUMMON_BOOST : (owner?.source === 'hero' ? HERO_SUMMON_BOOST : null);
  const summonPower = (skill.summonPower || 1) * (ownerBoost?.power || 1);
  // 主角召唤物吃宠物专属天赋(兽王树: 野兽训练/厚皮野兽/野性之心)
  const petMods = owner?.source === 'hero' ? heroPetTalentMods() : {};
  const summonName = skill.summonName || choice(cfg.names || ['召唤兽']);
  const summonIcon = skill.summonIcon || cfg.icon || owner.icon || '🐾';
  const fullName = Array.from(String(summonName || '')).some(ch => /[^\u4e00-\u9fa5A-Za-z0-9]/.test(ch)) ? summonName : `${summonIcon}${summonName}`;
  const hpPct = (skill.summonHpPct || cfg.hpPct || 0.24) * (ownerBoost?.hp || 1);
  const atkPct = (skill.summonAtkPct || cfg.atkPct || 0.58) * (ownerBoost?.atk || 1);
  const defPct = (skill.summonDefPct || cfg.defPct || 0.54) * (ownerBoost?.def || 1);
  const spd = +((skill.summonSpd || cfg.spd || 1) * (ownerBoost?.spd || 1)).toFixed(2);
  const durationMs = (skill.summonDuration || cfg.duration || 18000) + (petMods.petDurSec || 0) * 1000;
  const summonSkills = makeAllySummonSkillPack(skill, cfg, owner, now, index);
  const displaySkill = summonSkills[0] || {};
  const skillDisplay = { icon:displaySkill.icon || summonIcon || '✨', name:displaySkill.name || '协同猛袭', readyAt:displaySkill.readyAt || 0 };
  const unlockedSkills = summonSkills.length;
  const skillUnlockText = owner?.source === 'hero'
    ? `主角召唤成长：每高于解锁等级 10 级多解锁 1 个技能（当前 ${unlockedSkills} 个）`
    : `随从召唤成长：按随从品质/星级解锁额外技能（当前 ${unlockedSkills} 个）`;
  return {
    _uid:`ally-${allySummonUidSeq++}`,
    name:fullName,
    baseName:summonName,
    icon:summonIcon,
    lvl:owner.lvl || state.hero.lvl || 1,
    hpMax:Math.max(12, Math.floor((owner.hpMax || state.hero.hpMax || 50) * hpPct * summonPower)),
    hp:0,
    atk:Math.max(1, Math.floor((owner.atk || state.hero.atk || 1) * atkPct * summonPower * (1 + (petMods.petAtkPct || 0) / 100))),
    def:Math.max(0, Math.floor((owner.def || state.hero.def || 0) * defPct * summonPower)),
    spd,
    crit:(skill.summonCrit || cfg.crit || Math.max(5, Math.floor((owner.crit || state.hero.crit || 5) * 0.45))) + (ownerBoost?.crit || 0),
    critd:(skill.summonCritd || cfg.critd || Math.max(150, Math.floor((owner.critd || state.hero.critd || 150) * 0.92))) + (ownerBoost?.critd || 0),
    aggro:skill.summonAggro ?? cfg.aggro ?? 0.44,
    dotPct:skill.summonDotPct ?? cfg.dotPct ?? 0,
    dotMs:skill.summonDotMs || cfg.dotMs || 5000,
    slow:!!skill.summonSlow,
    slowMs:skill.summonSlowMs || 3000,
    splashPct:skill.summonSplashPct ?? cfg.splashPct ?? 0,
    leechPct:skill.summonLeechPct ?? cfg.leechPct ?? 0,
    damageTakenMult:Math.max(0.4, (skill.summonDamageTakenMult ?? cfg.damageTakenMult ?? 1) * (1 - (petMods.petTakenCut || 0) / 100)),
    bonusVsBoss:skill.summonBonusVsBoss ?? cfg.bonusVsBoss ?? 0,
    bonusVsDot:skill.summonBonusVsDot ?? cfg.bonusVsDot ?? 0,
    bonusVsSlow:skill.summonBonusVsSlow ?? cfg.bonusVsSlow ?? 0,
    bonusVsState:skill.summonBonusVsState || cfg.bonusVsState || '',
    bonusStatePct:skill.summonBonusStatePct ?? cfg.bonusStatePct ?? 0,
    executeBonus:skill.summonExecuteBonus ?? cfg.executeBonus ?? 0,
    executeThreshold:skill.summonExecuteThreshold ?? cfg.executeThreshold ?? 0.35,
    retaliatePct:skill.summonRetaliatePct ?? cfg.retaliatePct ?? 0,
    reviveOnce:skill.summonReviveOnce ?? cfg.reviveOnce ?? false,
    revivePct:skill.summonRevivePct ?? cfg.revivePct ?? 0.35,
    frenzyThreshold:skill.summonFrenzyThreshold ?? cfg.frenzyThreshold ?? 0,
    frenzyAtkBonus:skill.summonFrenzyAtkBonus ?? cfg.frenzyAtkBonus ?? 0,
    frenzySpdMul:skill.summonFrenzySpdMul ?? cfg.frenzySpdMul ?? 1,
    _skills:summonSkills,
    _skillCursor:0,
    _skillName:skillDisplay.name,
    _skillIcon:skillDisplay.icon,
    _skillReadyAt:skillDisplay.readyAt,
    _skillUnlockText:skillUnlockText,
    _ownerId:owner.id,
    _ownerName:owner.name,
    _ownerType:owner.source,
    _ownerIcon:owner.icon,
    _ownerSkill:skill.name,
    _theme:theme,
    expireAt:now + durationMs,
    _nextAtkAt:now + (ownerIsCompanion ? 260 : 450) + index * 140 + rng(0, 220),
  };
}
function summonAlliedUnits(skill, now, owner){
  if(!skill || !owner) return 0;
  pruneAllySummons(now);
  const room = allySummonRoom(skill, owner.id, now);
  const count = Math.max(0, Math.min(skill.summonCount || 1, room));
  if(count <= 0) return 0;
  const pool = ensureAllySummons();
  for(let i = 0; i < count; i++){
    const summon = makeAllySummon(skill, owner, now, i);
    summon.hp = summon.hpMax;
    pool.push(summon);
  }
  const anchor = owner.source === 'companion' ? $('comp-mini') : $('hero-emoji');
  if(anchor) showFloat(anchor, (skill.icon || '🐾') + '召唤', '#93c5fd', { variant:'shield', scale:1.03 });
  markDirty('stage','companion');
  return count;
}
function applyAllySummonDamage(unit, amount, mon, opts){
  if(!unit || unit.hp <= 0) return 0;
  const taken = Math.max(1, Math.floor((amount || 0) * Math.max(0.3, unit.damageTakenMult || 1)));
  unit.hp = Math.max(0, unit.hp - taken);
  if(unit.retaliatePct > 0 && mon && mon.hp > 0){
    const retaliate = Math.max(1, Math.floor(taken * unit.retaliatePct));
    mon.hp -= retaliate;
    trackDmg(allySummonDamageSource(unit), retaliate, false, '反击');
    showMonsterFloat(mon, (unit.icon || '🛡️') + '-' + retaliate, '#fca5a5', allySideFloatOpts({ variant:'comp', scale:1.02 }));
  }
  if(opts?.show !== false){
    const anchor = allySummonAnchor(unit);
    const text = typeof opts?.label === 'function' ? opts.label(taken) : (opts?.label || ('-' + taken));
    showFloat(anchor, text, opts?.color || '#ff9aa0', { variant: mon?.isBoss ? 'boss' : 'comp', scale:mon?.isBoss ? 1.05 : 1 });
  }
  if(unit.hp <= 0 && unit.reviveOnce && !unit._revived){
    unit._revived = true;
    unit.hp = Math.max(1, Math.floor(unit.hpMax * Math.max(0.2, unit.revivePct || 0.35)));
    unit._nextAtkAt = Date.now() + 900;
    showFloat(allySummonAnchor(unit), '✨复苏', '#6ee7b7', { variant:'heal', scale:1.06 });
    log(`${unit.name} 再度站起继续作战!`,'good');
  } else if(unit.hp <= 0) log(`${unit.name} 被击溃了`,'bad');
  markDirty('stage');
  return taken;
}
function activeCompanionIsTank(){
  const comp=getActiveCompanion();if(!comp)return false;
  const tpl=COMPANIONS.find(c=>c.key===comp.key);
  return !!(tpl&&tpl.role==='tank');
}
function pickMonsterAttackTarget(now){
  // 坦克随从在场且存活时,会主动护卫并高可靠吸仇恨
  const tankPresent = companionTargetable() && activeCompanionIsTank();
  const guardActive = tankPresent && ((state._compGuardUntil || 0) > now || companionTacticKey() === 'guard');
  if(tankPresent && (guardActive ? Math.random()<0.96 : Math.random()<0.88)){
    state._compGuardUntil = Math.max(state._compGuardUntil || 0, now + (guardActive ? 3200 : 1800));
    return { kind:'companion', guard:guardActive };
  }
  const choices = [{ kind:'hero', weight:1.05 }];
  // 坦克随从已由上面的 90% 短路处理,剩余 10% 只在 英雄/召唤物 间分配;非坦克随从仍按仇恨权重参与
  if(companionTargetable() && !tankPresent) choices.push({ kind:'companion', weight:Math.max(0.18, compAggroChance() * 1.7) });
  for(const unit of livingAllySummons(now)) choices.push({ kind:'summon', unit, weight:Math.max(0.12, unit.aggro || 0.35) });
  let total = 0;
  for(const choice of choices) total += choice.weight;
  let roll = Math.random() * total;
  for(const choice of choices){
    roll -= choice.weight;
    if(roll <= 0) return choice;
  }
  return choices[0];
}
function tickAllySummons(now){
  pruneAllySummons(now);
  const summons = livingAllySummons(now);
  if(!summons.length || getAliveMonsters().length === 0) return;
  for(const unit of summons){
    if(unit.hp <= 0 || (unit.expireAt || 0) <= now) continue;
    if((unit._nextAtkAt || 0) > now) continue;
    focusHighestThreat();
    const target = state.currentMonsters.find(mon => mon && mon.hp > 0);
    if(!target) break;
    const summonSkill = pickAllySummonSkill(unit, now);
    const useSkill = !!summonSkill;
    const skillIcon = useSkill ? (summonSkill.icon || unit.icon || '✨') : (unit.icon || '🐾');
    const dmgMult = allySummonDamageMult(unit, target, summonSkill, now);
    const hit = calcDmg(
      unit.atk * dmgMult * (useSkill ? (summonSkill.mul || 1.75) : 1),
      monArmor(target),
      (unit.crit || 5) + (useSkill ? (summonSkill.critBonus || 0) : 0),
      (unit.critd || 150) + (useSkill ? (summonSkill.critdBonus || 0) : 0),
      false,
      target.lvl,
      unit.lvl || state.hero.lvl
    );
    let dealt = absorbMonsterBarrier(target, hit.dmg, skillIcon).remaining;
    const dr = monsterDamageReduction(target, now);
    if(dr && dealt > 0) dealt = Math.max(1, Math.floor(dealt * (1 - dr)));
    target.hp -= dealt;
    if(dealt > 0){
      trackDmg(allySummonDamageSource(unit), dealt, hit.crit, useSkill ? (summonSkill.name || unit.baseName || unit.name) : (unit.baseName || unit.name));
      showMonsterFloat(target, skillIcon + '-' + dealt, hit.crit ? '#fbbf24' : (useSkill ? '#c4b5fd' : '#7dd3fc'), allySideFloatOpts({ variant:hit.crit ? 'crit' : 'comp', scale:(hit.crit || useSkill) ? 1.1 : 1, important:true }));
      showAllySummonStrikeFx(unit, target, summonSkill || null, { skill:useSkill, crit:hit.crit });
      if(unit.dotPct > 0) applyMonsterDot(target, `allysummon:${unit._uid}`, Math.max(1, Math.floor(dealt * unit.dotPct)), unit.dotMs || 5000, { icon:unit.icon || '🔥', name:unit.baseName || unit.name, source:unit._ownerName || '召唤物' });
      if(unit.slow) target.slowUntil = Math.max(target.slowUntil || 0, now + (unit.slowMs || 3000));
      if(unit.splashPct > 0) applyAllySummonSplash(unit, target, dealt, unit.splashPct, unit.icon || '💥', '#fda4af');
      if(unit.leechPct > 0 && unit.hp > 0){
        const heal = Math.max(1, Math.floor(dealt * unit.leechPct));
        unit.hp = Math.min(unit.hpMax, unit.hp + heal);
        showFloat(allySummonAnchor(unit), '+' + heal, '#6ee7b7', { variant:'heal', scale:1.02 });
      }
      if(useSkill){
        showMonsterFloat(target, `${skillIcon}${summonSkill.name || '技能'}`, '#f9a8d4', allySideFloatOpts({ variant:'comp', scale:1.02 }));
        unit._skillName = summonSkill.name || unit._skillName || '协同猛袭';
        unit._skillIcon = summonSkill.icon || unit._skillIcon || unit.icon || '✨';
        if(summonSkill.dotPct > 0) applyMonsterDot(target, `allysummon-skill:${unit._uid}:${summonSkill.name || 'skill'}`, Math.max(1, Math.floor(dealt * summonSkill.dotPct)), summonSkill.dotMs || 7000, { icon:skillIcon, name:summonSkill.name || '召唤技', source:unit.baseName || unit.name });
        if(summonSkill.slow) target.slowUntil = Math.max(target.slowUntil || 0, now + (summonSkill.slowMs || 4000));
        if(summonSkill.stun) target.stunUntil = Math.max(target.stunUntil || 0, now + (summonSkill.stunMs || 1200));
        if(summonSkill.sunder) target.sunderUntil = Math.max(target.sunderUntil || 0, now + (summonSkill.sunderMs || 12000));
        if(summonSkill.stateKey) applyMonsterState(target, summonSkill.stateKey, summonSkill.stateMs || 7000);
        if(summonSkill.splashPct > 0) applyAllySummonSplash(unit, target, dealt, summonSkill.splashPct, skillIcon, '#fda4af');
        if(summonSkill.healSelfPct > 0 && unit.hp > 0){
          const heal = Math.max(1, Math.floor(unit.hpMax * summonSkill.healSelfPct));
          unit.hp = Math.min(unit.hpMax, unit.hp + heal);
          showFloat(allySummonAnchor(unit), '+' + heal, '#6ee7b7', { variant:'comp', scale:1.02 });
        }
        summonSkill.readyAt = now + Math.max(4800, summonSkill.cdMs || 7800);
      }
    }
    const skillDisplay = allySummonSkillDisplay(unit);
    unit._skillName = skillDisplay.name;
    unit._skillIcon = skillDisplay.icon;
    unit._skillReadyAt = skillDisplay.readyAt;
    unit._nextAtkAt = now + Math.max(650, Math.floor(1000 / allySummonAttackSpeed(unit)));
  }
}
