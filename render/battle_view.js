/* render/battle_view.js — 敌人列表、伤害面板、战斗区刷新 */
/* ---------- 伤害统计(战斗日志下方) ---------- */

function updateBattleVisuals() {
  if (!state.cls) return;
  const c = getCls();
  const h = state.hero;
  const now = Date.now();

  const recap = state.lastDeathRecap;
  const recapEl = $('death-recap');
  if (recapEl) {
    recapEl.hidden = !recap || !!recap.dismissed;
    if (recap && recapEl.dataset.recapAt !== String(recap.at)) {
      recapEl.dataset.recapAt = String(recap.at);
      $('death-recap-cause').textContent = recap.cause || '战斗失败';
      $('death-recap-detail').textContent = `${recap.source || '敌人'}最后造成 ${fmt(recap.lastHit || 0)} 伤害 · 本场承伤 ${fmt(recap.taken || 0)} / 治疗 ${fmt(recap.heal || 0)}`;
      $('death-recap-advice').textContent = state.hero.lvl < 4
        ? `打开背包点「一键穿最优」，再挑战当前区域。${recap.advice || ''}`
        : (recap.advice || '调整装备和技能后再试。');
    }
  }

  const autoStatusEl = $('auto-skill-status');
  if (autoStatusEl) {
    let autoText = '自动施法：已关闭';
    if (state.autoSkill) {
      const recent = state._lastAutoSkillCast;
      if (recent && now - recent.at < 20000) {
        autoText = `自动施法：最近释放 ${recent.name}（${Math.floor((now - recent.at) / 1000)} 秒前）`;
      } else {
        const autoSkills = (typeof autoCastSkillEntries === 'function' ? autoCastSkillEntries(c) : [])
          .filter(([key, sk]) => sk.type !== 'interrupt' && (typeof autoSkillAllowed !== 'function' || autoSkillAllowed(key, sk)));
        if (!autoSkills.length) autoText = '自动施法：当前没有已解锁且启用的技能';
        else {
          const affordable = autoSkills.filter(([, sk]) => state.resource >= (sk.mp || 0));
          if (!affordable.length) {
            const minCost = Math.min(...autoSkills.map(([, sk]) => sk.mp || 0));
            autoText = `自动施法：等待${c.resource} ${fmt(state.resource)}/${fmt(minCost)}`;
          } else if (affordable.every(([key]) => state.skillCooldowns[key] > now)) autoText = '自动施法：等待技能冷却';
          else autoText = '自动施法：等待合适目标或攻击时机';
        }
      }
    }
    if (autoStatusEl.textContent !== autoText) autoStatusEl.textContent = autoText;
  }

  // 残血暗角:生命 <25% 时给战斗区加红色脉冲暗角
  const _st = $('stage');
  if (_st) {
    const _ratio = (h && h.hpMax > 0) ? state.hp / h.hpMax : 1;
    _st.classList.toggle('low-hp', _ratio > 0 && _ratio < 0.25);
  }

  // 头部 stats(签名缓存, 避免每帧 innerHTML)
  const race = RACES[state.race];
  const cls = getCls();
  const accountTitle = (typeof account!=='undefined' && account?.title) || '';
  const curTitle = accountTitle || state.title || '';
  const progLvl = (typeof playerProgressLevel === 'function') ? playerProgressLevel() : state.hero.lvl;
  const hNameSig = `${state.name}|${curTitle}|${state.cls}|${state.hero.lvl}|${progLvl}`;
  if (_hNameLastSig !== hNameSig) {
    _hNameLastSig = hNameSig;
    const titleHtml = curTitle ? `<span class="pill" style="background:var(--gold);color:#000;font-weight:bold" title="成就称号">${curTitle}</span> ` : '';
    const heroChip = (typeof uiIcon === 'function') ? uiIcon('hero', 'xs', '角色') : (race?.icon || '👤');
    const progHtml = progLvl > state.hero.lvl ? `<span class="pill" style="background:rgba(125,211,252,.18);color:#7dd3fc">终局${progLvl}</span>` : '';
    $('h-name').innerHTML = `${heroChip} <b>${state.name||'冒险者'}</b> ${titleHtml}<span class="pill">${classIcon(state.cls, 16, cls?.icon||'')} 等级${state.hero.lvl}</span>${progHtml}`;
  }
  $('h-name').title = '点击切换角色';
  setHeaderResourceText('h-gold', 'gold', state.gold);
  setHeaderResourceText('h-gem', 'gem', state.gem);
  setHeaderResourceText('h-honor', 'honor', state.honor);
  setHeaderResourceText('h-essence', 'essence', state.essence || 0);
  document.querySelectorAll('.advanced-resource').forEach(el => { el.hidden = state.hero.lvl < Number(el.dataset.minLevel || 1); });
  if ($('btn-speed')) {
    const bs = state.battleSpeed || 1;
    const lbl = `⏩ ${bs}倍`;
    const title = `战斗倍速 ${bs}倍: 同步加速普攻、读条、技能冷却和找怪节奏。`;
    if ($('btn-speed').textContent !== lbl) $('btn-speed').textContent = lbl;
    if ($('btn-speed').title !== title) $('btn-speed').title = title;
    $('btn-speed').classList.toggle('gold', bs > 1);
  }

  // XP / HP / 资源条
  setBar($('b-xp'), h.lvl >= MAX_LEVEL ? 100 : h.xp / xpNeeded(h.lvl) * 100,
    h.lvl >= MAX_LEVEL ? '已满' : `${fmt(h.xp)}/${fmt(xpNeeded(h.lvl))}`);
  const heroShield = Math.max(0, state?.talentState?.shield || 0);
  setBar($('b-hp'), state.hp/h.hpMax*100, hpWithShieldText(state.hp, h.hpMax, heroShield));
  setBar($('b-hp2'), state.hp/h.hpMax*100, hpWithShieldText(state.hp, h.hpMax, heroShield));
  setBar($('b-mp'), state.resource/state.resourceMax*100,
    `${c.resource} ${fmt(state.resource)}/${fmt(state.resourceMax)}`);

  // 怪物信息(竖排敌人列表)
  const monPaintGap = isMobileLayout() ? 120 : 80;
  if (now - _lastMonListPaint >= monPaintGap || isDirty('stage')) {
    renderMonList();
    _lastMonListPaint = now;
  }

  // 等级、英雄表情
  $('s-lvl').textContent = h.lvl;
  $('hero-lvl-tag').textContent = h.lvl;
  // 战斗头像:用当前专精图标,未选专精回退职业 emoji(每帧调用,故按签名缓存,避免重建 <img> 闪烁)
  const heEl = $('hero-emoji');
  const avKey = state.specialization ? (state.cls + ':' + state.specialization) : ('emoji:' + state.cls);
  if (heEl.dataset.av !== avKey) {
    heEl.dataset.av = avKey;
    heEl.innerHTML = state.specialization
      ? specIcon(state.cls, state.specialization, 72, c.icon)
      : classIcon(state.cls, 72, c.icon);
  }

  // 关卡信息(签名缓存, 避免每帧重建 DOM)
  const zoneSig = (() => {
    const base = `${state.mode}|${state.currentMap}|${state.currentSubzone}`;
    if (state.mode === 'world') {
      const sk = `${state.currentMap}-${state.currentSubzone}`;
      return base + `|${state.subzoneKills[sk]||0}|${state.subzoneCleared[sk]||''}`;
    }
    if (state.mode === 'dungeon') {
      const ds = state.dungeonState || {};
      const timerSig = ds.timer ? `${ds.timer.expired ? 1 : 0}:${ds.timer.overtimeStacks || 0}:${ds.timer.overtimePulses || 0}` : '';
      return base + `|${ds.wave}|${ds.key}|${timerSig}`;
    }
    if (state.mode === 'mythic') return base + `|${state.mythicState?.wave}|${state.mythicState?.key}|${state.mythicState?.level}`;
    if (state.mode === 'tower') return base + `|${state.towerState?.floor}|${state.towerState?.coinThisRun}`;
    if (state.mode === 'boss') return base;
    if (state.mode === 'travel') return base + `|${state.travel?.mapKey}`;
    return base;
  })();
  if (_lastZoneSig !== zoneSig) {
    _lastZoneSig = zoneSig;
  if (state.mode === 'travel') {
    const t = state.travel;
    const map = MAPS.find(m => m.key === (t && t.mapKey));
    const travelIconHtml = (typeof uiIcon === 'function') ? uiIcon('travel', 'sm', '旅行') : '🐴';
    const mapIconHtml = map ? symbolIconHtml(map.icon, 16, map.name, 'inv_misc_map_01') : '';
    $('h-zone').innerHTML = `${travelIconHtml} 旅行中...`;
    $('zone-name').innerHTML = `${travelIconHtml} 前往 ${map ? `${mapIconHtml} ${map.name}` : '...'}`;
    $('progress-text').innerHTML = `<b>正在骑马赶路...</b>`;
  } else if (state.mode === 'world') {
    const map = getMap();
    const sub = map.sub[state.currentSubzone];
    const mapIconHtml = symbolIconHtml(map.icon, 16, map.name, 'inv_misc_map_01');
    if (!sub) { $('h-zone').innerHTML = `${mapIconHtml} ${map.name}`; $('zone-name').innerHTML = `${mapIconHtml} ${map.name}`; $('progress-text').innerHTML = ''; }
    else {
      const subKey = `${state.currentMap}-${state.currentSubzone}`;
      const subKills = state.subzoneKills[subKey] || 0;
      const cleared = state.subzoneCleared[subKey];
      // 顶部一行只留"有变化"的信息: 声望/警戒为 0 时不占位, 明细看悬浮提示与地图页。
      // 寻找目标倒计时不再放这里(怪物列表占位行已有), 避免这一行每秒重渲染/换行把下面内容顶得上下跳
      const renownBonus = (typeof worldRenownBonuses === 'function') ? worldRenownBonuses(map.key) : null;
      const renownTag = (!renownBonus || renownBonus.rank > 0 || renownBonus.alert > 0)
        ? worldRenownTagHtml(map, { metaVisible:false })
        : '';
      $('h-zone').innerHTML = `${mapIconHtml} ${map.name} · ${sub.name}`;
      $('zone-name').innerHTML = `${mapIconHtml} ${map.name} · ${sub.name} (等级${sub.lvl[0]}-${sub.lvl[1]})`;
      const killGoal = typeof subzoneKillGoal === 'function' ? subzoneKillGoal(state.currentMap, state.currentSubzone) : 50;
      $('progress-text').innerHTML = `探索进度 <b>${Math.min(subKills,killGoal)}</b> / ${killGoal} ${cleared?'✅':''}${renownTag ? ` · ${renownTag}` : ''}`;
      bindInlineTipElements($('progress-text'));
    }
  } else if (state.mode === 'boss') {
    const map = getMap();
    const mapIconHtml = symbolIconHtml(map.icon, 16, map.name, 'inv_misc_map_01');
    const bossBattleIconHtml = statusIconHtml('首领战', '⚔️', 16);
    $('h-zone').innerHTML = `${mapIconHtml} ${map.name} · ${bossBattleIconHtml}首领战`;
    $('zone-name').innerHTML = `${bossBattleIconHtml} ${mapIconHtml} ${map.name} · 首领战`;
    $('progress-text').innerHTML = `<b>${map.boss.name}</b>`;
    bindInlineTipElements($('progress-text'));
  } else if (state.mode === 'dungeon') {
    const dg = DUNGEONS.find(d => d.key === state.dungeonState.key);
    if (!dg) return;
    const bossList = dg.bosses || [];
    const killedBosses = bossList.filter(b => b.wave < state.dungeonState.wave).length;
    const curBoss = bossList.find(b => b.wave === state.dungeonState.wave);
    const isRaid = dg.type === 'raid';
    const typeTag = isRaid ? '<span style=\"color:#fbbf24\">[团本]</span>' : '<span style=\"color:#6ee7b7\">[5人本]</span>';
    const dungeonIconHtml = (typeof dungeonIcon === 'function') ? dungeonIcon(dg.key, dg.name, 16, dg.icon) : dg.icon;
    const contract = (state.dungeonState.contractLevel > 0 && typeof dungeonContractInfo === 'function') ? dungeonContractInfo(state.dungeonState.contractLevel) : null;
    const contractTag = contract ? ` <span style="color:#fcd34d">${contract.icon || '📜'}${contract.name}</span>` : '';
    const timerStatus = (typeof dungeonTimerStatus === 'function') ? dungeonTimerStatus(state.dungeonState) : null;
    const councilMembers = curBoss && typeof getDungeonBossCouncilMembers === 'function' ? getDungeonBossCouncilMembers(curBoss) : [];
    const liveCouncil = councilMembers.length > 1 ? (state.currentMonsters || []).filter(m => m && m.hp > 0 && m._councilGroupName === curBoss.name).length : 0;
    const councilTag = liveCouncil ? ` · <span style="color:#fcd34d">👥${liveCouncil}/${councilMembers.length}</span>` : '';
    $('h-zone').innerHTML = `${dungeonIconHtml} ${dg.name}`;
    $('zone-name').innerHTML = `${dungeonIconHtml} ${dg.name} ${typeTag}${contractTag}`;
    const bossTag = curBoss ? ` ⚔️<b style=\"color:var(--legend)\">${curBoss.name}</b>` : '';
    $('progress-text').innerHTML = `波次 ${state.dungeonState.wave}/${dg.waves} · 首领 ${killedBosses}/${bossList.length}${bossTag}${councilTag}${timerStatus ? ` · ⏳${timerStatus.text}` : ''}`;
    bindInlineTipElements($('progress-text'));
  } else if (state.mode === 'mythic') {
    const ms = state.mythicState;
    const dg = DUNGEONS.find(d => d.key === ms.key);
    if (!dg) return;
    const bossList = dg.bosses || [];
    const killedBosses = bossList.filter(b => b.wave < ms.wave).length;
    const curBoss = bossList.find(b => b.wave === ms.wave);
    const bossTag = curBoss ? ` ⚔️<b style="color:var(--legend)">${curBoss.name}</b>` : '';
    const affixStr = (ms.affixes && ms.affixes.length > 0)
      ? ' '+ms.affixes.map(a => `<span style="background:rgba(239,68,68,0.12);color:#f87171;padding:0 4px;border-radius:3px;font-size:10px;margin:0 1px;cursor:help"
        onmouseenter="showAffixTip(event,'${a.name}','${a.desc}')"
        onmouseleave="hideAffixTip()">${symbolIconHtml(a.icon, 12, a.name, 'spell_holy_powerinfusion')}</span>`).join('')
      : '';
    const mythicIconHtml = (typeof uiIcon === 'function') ? uiIcon('ascend', 'sm', '大秘境') : '🌟';
    $('h-zone').innerHTML = `${mythicIconHtml} 大秘境 +${ms.level||state.mythicLevel}`;
    $('zone-name').innerHTML = `${mythicIconHtml} 大秘境 +${ms.level||state.mythicLevel} · ${dg.name}${affixStr}`;
    $('progress-text').innerHTML = `波次 ${ms.wave}/${dg.waves} · 首领 ${killedBosses}/${bossList.length}${bossTag}`;
  } else if (state.mode === 'tower') {
    const ts = state.towerState;
    if (ts) {
      const type = (typeof towerMonsterType === 'function') ? towerMonsterType(ts.floor) : 'normal';
      const typeTag = type==='boss'?` ${symbolIconHtml('👑', 14, '首领', 'achievement_boss_lichking')}首领`:type==='elite'?` ${symbolIconHtml('🗡️', 14, '精英', 'ability_rogue_eviscerate')}精英`:'';
      const towerIconHtml = symbolIconHtml('⛰️', 16, '无尽塔', 'achievement_dungeon_naxxramas');
      $('h-zone').innerHTML = `${towerIconHtml} 无尽塔 · 第${ts.floor}层`;
      $('zone-name').innerHTML = `${towerIconHtml} 无尽塔 · 第${ts.floor}层${typeTag}`;
      $('progress-text').innerHTML = `本次 +${ts.coinThisRun||0}🏅 · 最高 ${state.tower?.highest||0} 层`;
    }
    }
  }

  setBar($('b-mp2'), state.resource/state.resourceMax*100, `${c.resource} ${fmt(state.resource)}`);
  renderCompanionUnit(now);
  renderAllySummonBar(now);
  renderCorePips(now);

  // 技能栏(只在dirty时重建, 否则只更新CD;拖拽排序进行中不重建以免打断)
  if ((!$('skill-bar')?.children?.length || isDirty('skills')) && !skillDragging) renderSkillBar();
  else updateSkillBarCd();

  // 增益图标条
  const buffPaintGap = isMobileLayout() ? 220 : 140;
  if (now - _lastBuffBarPaint >= buffPaintGap || isDirty('stage') || isDirty('hero') || isDirty('companion')) {
    setHtmlIfChanged($('buff-bar'), unitStatusHtml(heroStatusList(now)));
    _lastBuffBarPaint = now;
  }

  // 神器招牌技能冷却(每帧更新)
  renderArtifactSkillBar(now);

  // stage 样式 / 离开按钮显隐
  const stage = $('stage');
  if (state.mode === 'world' || state.mode === 'travel') {
    stage.classList.remove('dungeon');
    $('btn-leave').style.display = 'none';
  } else {
    stage.classList.add('dungeon');
    const leaveMeta = {
      dungeon: ['离开副本', '离开当前副本: 进度丢失,保留已获得战利品和副本冷却。'],
      mythic: ['离开大秘境', '离开当前大秘境: 进度丢失,已获得装备保留。'],
      boss: ['撤离首领', '撤离地图首领战: 返回野外,下次需要重新开始挑战。'],
      worldboss: ['撤离世界Boss', '撤离世界Boss战: CD不重置,之后可以重新挑战。'],
      tower: ['撤离无尽塔', '撤离无尽塔: 本次进度结束,已得荣誉和最高层保留。'],
    }[state.mode] || ['离开战斗', '离开当前特殊战斗并返回世界。'];
    const leaveBtn = $('btn-leave');
    leaveBtn.style.display = '';
    const leaveText = `🚪 ${leaveMeta[0]}`;
    if (leaveBtn.textContent.trim() !== leaveText) leaveBtn.textContent = leaveText;
    if (leaveBtn.title !== leaveMeta[1]) leaveBtn.title = leaveMeta[1];
  }

  // 伤害统计(每帧就地刷新)
  const meterPaintGap = isMobileLayout() ? 260 : 180;
  if (now - _lastDmgMeterPaint >= meterPaintGap || isDirty('stage')) {
    updateDmgMeter();
    _lastDmgMeterPaint = now;
  }
}

/* ---------- 单位状态图标 ---------- */
function unitStatusHtml(list){
  const shown = list.slice(0, 7);
  const more = list.length - shown.length;
  return shown.map(s => `<span class="st ${s.kind}" title="${String(s.tip || s.name).replace(/"/g, '&quot;')}">${statusIconHtml(s.name, s.icon, 18)}${s.text ? `<b>${s.text}</b>` : ''}</span>`).join('')
    + (more > 0 ? `<span class="st more" title="${list.slice(7).map(s => s.name).join('、').replace(/"/g, '&quot;')}">+${more}</span>` : '');
}
function setHtmlIfChanged(el, html){ if(el && el._html !== html){ el._html = html; el.innerHTML = html; } }
function secLeft(ts, now){ return Math.max(1, Math.ceil((ts - now) / 1000)) + 's'; }

function heroStatusList(now){
  const out = [], meta = buffMetaForClass();
  const shield = Math.floor(state?.talentState?.shield || 0);
  if(shield > 0) out.push({ kind:'buff', name:'护盾', icon:'🛡️', text:fmt(shield), tip:`护盾\n可吸收 ${fmt(shield)} 伤害` });
  for(const [k, d] of Object.entries(state.heroDebuffs || {})){
    if(!(d?.expire > now)) continue;
    const fx = DEBUFF_FX[k]; if(fx) out.push({ kind:'debuff', name:fx.name, icon:fx.icon || '☠️', text:secLeft(d.expire, now), tip:`${fx.name}\n${fx.desc || ''}${d.dps ? ` 每秒 ${fmt(d.dps)} 伤害` : ''}` });
  }
  if((state.heroStunUntil || 0) > now) out.push({ kind:'debuff', name:'无法行动', icon:'💫', text:secLeft(state.heroStunUntil, now) });
  for(const [k, expire] of Object.entries(state.buffs || {})){
    if(!(expire > now)) continue;
    const m = meta[k] || BUFF_NAMES[k]; if(m) out.push({ kind:'buff', name:m.name, icon:m.icon || '✨', text:secLeft(expire, now), tip:`${m.name}\n${m.desc || ''}` });
  }
  return out;
}
function monsterStatusList(m, now){
  const out = [];
  const dots = mainMonsterDots(m, now);
  if(dots.length) out.push({ kind:'debuff', name:'持续伤害', icon:dots[0].icon || '🔥', text:fmt(dots.reduce((s, d) => s + (d.dps || 0), 0)) + '/s', tip:`持续伤害\n${dots.map(d => `${d.name || '灼烧'} ${fmt(d.dps || 0)}/秒`).join('\n')}` });
  if(m.sunderUntil > now) out.push({ kind:'debuff', name:'破甲', icon:'🔨', text:secLeft(m.sunderUntil, now), tip:`破甲\n受到的伤害提高 ${m.isBoss ? 25 : 18}%` });
  if(m.stunUntil > now) out.push({ kind:'debuff', name:'击晕', icon:'💫', text:secLeft(m.stunUntil, now) });
  if(m.slowUntil > now) out.push({ kind:'debuff', name:'减速', icon:'❄️', text:secLeft(m.slowUntil, now) });
  if(m._arcaneShield > 0) out.push({ kind:'buff', name:'护盾', icon:'🔮', text:fmt(m._arcaneShield) });
  for(const [k, expire] of Object.entries(m._skillStates || {})){
    const s = MONSTER_STATE_META[k];
    if(s && expire > now) out.push({ kind:'debuff', name:s.name, icon:s.icon, text:secLeft(expire, now), tip:`${s.name}\n${s.desc || ''}` });
  }
  return out;
}

/* ---------- 敌人 ---------- */
function monsterDisplayName(raw){
  const arr = Array.from(String(raw || '敌人'));
  return arr.length > 1 && /[^\u4e00-\u9fa5A-Za-z0-9]/.test(arr[0]) ? arr.slice(1).join('').replace(/^\uFE0F/, '') : arr.join('');
}
function renderMonList(){
  const wrap = $('mon-list'); if(!wrap) return;
  const all = state.currentMonsters || [], now = Date.now();
  const focus = all.find(m => m.hp > 0) || all[0] || null;
  const searching = !all.length && state.mode === 'world' && (state.worldSearch?.until || 0) > now;
  const sig = searching ? 'search' : all.map(m => m._uid + (m === focus ? 'F' : '') + (m.hp > 0 ? '' : 'D')).join('|');
  if(sig !== _monListSig){
    _monListSig = sig;
    wrap.innerHTML = searching
      ? '<div class="unit-search"><span>🔎</span> 正在寻找下一批敌人…</div>'
      : all.map(m => {
        const name = monsterDisplayName(m.name), f = m === focus;
        return `<div class="unit unit-enemy${m.isBoss ? ' boss' : ''}${f ? ' focus' : ''}${m._summoned || m._dungeonAdd ? ' add' : ''}" data-uid="${m._uid}">
          <div class="unit-body">
            <div class="unit-name"${f ? ' id="mon-name"' : ''}><b>${name}</b><small>${m.lvl}级</small></div>
            <div class="bar hp"><i${f ? ' id="b-mhp"' : ''}></i><span${f ? ' id="t-mhp"' : ''}></span></div>
            <div class="unit-status"></div>
          </div>
          <div class="unit-icon"${f ? ' id="mon-emoji"' : ''}>${entityIcon(name, m.isBoss ? 72 : 44, Array.from(m.name)[0])}</div>
        </div>`;
      }).join('');
    if(focus) attachFocusBossHover(focus);
    wrap.querySelectorAll('.unit[data-uid]').forEach(row => {
      const mon = all.find(m => String(m._uid) === row.dataset.uid);
      if(mon){ attachMonsterHover(row.querySelector('.unit-icon'), mon); attachMonsterHover(row.querySelector('.unit-name'), mon); }
    });
  }
  const castUid = bossCasting ? bossCastingMonster(bossCasting)?._uid : null;
  for(const m of all){
    const row = wrap.querySelector(`[data-uid="${m._uid}"]`); if(!row) continue;
    const frac = Math.max(0, Math.min(1, m.hp / Math.max(1, m.hpMax)));
    row.classList.toggle('dead', m.hp <= 0);
    row.classList.toggle('execute', frac > 0 && frac <= 0.2);
    row.classList.toggle('casting', castUid === m._uid);
    setBar(row.querySelector('.bar > i'), frac * 100, m.hp > 0 ? `${fmt(m.hp)} / ${fmt(m.hpMax)}` : '已击败');
    setHtmlIfChanged(row.querySelector('.unit-status'), m.hp > 0 ? unitStatusHtml(monsterStatusList(m, now)) : '');
  }
}

/* ---------- 召唤物 ---------- */
function renderAllySummonBar(now){
  const el = $('ally-summons'); if(!el) return;
  const units = livingAllySummons(now);
  el.hidden = !units.length;
  setHtmlIfChanged(el, units.map(u => `<div class="summon" title="${u.baseName || u.name} · 攻击 ${fmt(u.atk)}"><span>${u.icon || '🐾'}</span><i style="width:${Math.max(0, Math.round(u.hp / Math.max(1, u.hpMax) * 100))}%"></i></div>`).join(''));
}

/* ---------- 核心资源 ---------- */
function specCoreUi(now){
  const sys = currentSpecCoreForCombat(); if(!sys) return null;
  const max = sys.threshold || sys.max || 6;
  const stacks = Math.min(max, ensureSpecCoreRuntime(sys, now).stacks || 0);
  return { sys, max, stacks, full:stacks >= max };
}
function renderCorePips(now){
  const el = $('core-pips'); if(!el) return;
  const c = specCoreUi(now);
  el.hidden = !c; if(!c) return;
  el.classList.toggle('full', c.full);
  el.title = `${c.sys.name}\n${c.sys.desc}`;
  setHtmlIfChanged(el, `<span>${c.sys.icon} ${c.sys.name}</span><em>${Array.from({ length:c.max }, (_, i) => `<i class="${i < c.stacks ? 'on' : ''}"></i>`).join('')}</em>${c.full ? '<b>可终结</b>' : ''}`);
}

/* ---------- 首领读条 ---------- */
function renderBossCast(bc, pct, remainMs){
  const wrap = $('boss-cast-bar-wrap'); if(!wrap) return;
  const canStop = bc.interruptPolicy !== 'none';
  const danger = !!bc._empowered || bc.threat === 'high' || bc.threat === 'extreme';
  const damaging = typeof bc.mul === 'number' && bc.mul > 0 && bc.type !== 'heal' && bc.type !== 'buff' && !bc.summonCount;
  const target = !damaging ? '强化自身' : bc.aoe ? '全体' : (bc._target?.kind === 'companion' ? '随从' : bc._target?.kind === 'summon' ? '召唤物' : '你');
  wrap.className = `boss-cast show${danger ? ' danger' : ''}${canStop ? ' can-stop' : ''}`;
  const text = `${bc.icon || '✨'} ${bc.name || '施法'}`;
  if($('boss-cast-name').textContent !== text) $('boss-cast-name').textContent = text;
  const hint = `${damaging ? '目标:' : ''}${target} · ${canStop ? '可打断' : '不可打断'}`;
  if($('boss-cast-hint').textContent !== hint) $('boss-cast-hint').textContent = hint;
  $('boss-cast-time').textContent = (remainMs / 1000).toFixed(1);
  $('boss-b-cast').style.width = pct + '%';
  $('hero-unit').classList.toggle('targeted', damaging && (bc.aoe || target === '你'));
  $('comp-mini').classList.toggle('targeted', damaging && (bc.aoe || target === '随从'));
}
function clearBossCastView(){
  const wrap = $('boss-cast-bar-wrap'); if(wrap) wrap.className = 'boss-cast';
  $('hero-unit')?.classList.remove('targeted');
  $('comp-mini')?.classList.remove('targeted');
}

/* ---------- 技能栏 ---------- */
function skillBarRole(key, sk, core){
  if(sk.type === 'interrupt') return 'interrupt';
  if(core){
    const text = skillTextForReaction(key, sk, {});
    if(coreRegexMatches(core.sys.spender, text)) return 'finisher';
    if(coreRegexMatches(core.sys.generator, text)) return 'builder';
  }
  if(sk.type === 'heal') return 'heal';
  return isDefensiveSkill(key, sk) ? 'defend' : (sk.type === 'buff' ? 'buff' : 'damage');
}
const SKILL_ROLE_LABEL = { interrupt:'打断', finisher:'终结', builder:'积攒', heal:'治疗', defend:'减伤', buff:'强化', damage:'伤害' };
function renderSkillBar(){
  const bar = $('skill-bar'), c = getCls(); if(!bar || !c) return;
  if(typeof pruneSelectedSkillsForCurrentSpec === 'function') pruneSelectedSkillsForCurrentSpec();
  if(!state.selectedSkills.length){ bar.innerHTML = '<div class="muted">还没有放入技能栏的技能,自动施法仍会使用全部已解锁技能</div>'; return; }
  const core = specCoreUi(Date.now()), unit = c.resKey === 'rage' ? '怒气' : c.resKey === 'energy' ? '能量' : '法力';
  bar.innerHTML = state.selectedSkills.map(key => {
    const sk = c.skills[key]; if(!sk) return '';
    const role = skillBarRole(key, sk, core);
    const tip = `${sk.name}(${SKILL_ROLE_LABEL[role]})\n${sk.desc || ''}\n消耗 ${skillUiCost(key, sk, c)} ${unit} · 冷却 ${getSkillCd(sk)} 秒`;
    return `<button type="button" class="skill-btn role-${role}" data-skill="${key}" draggable="true" title="${tip.replace(/"/g, '&quot;')}" aria-label="${sk.name}">
      <span class="sk-icon">${skillIcon(sk.name, 40, sk.icon)}</span><i class="sk-cd"></i><b class="sk-time"></b>
      <span class="sk-name">${sk.name}</span>${role === 'finisher' || role === 'interrupt' ? `<span class="sk-tag">${SKILL_ROLE_LABEL[role]}</span>` : ''}
    </button>`;
  }).join('');
  updateSkillBarCd();
}
function updateSkillBarCd(){
  const bar = $('skill-bar'), c = getCls(); if(!bar || !c) return;
  const now = Date.now(), core = specCoreUi(now);
  const canStop = !!bossCasting && bossCasting.interruptPolicy !== 'none';
  bar.querySelectorAll('.skill-btn').forEach(btn => {
    const key = btn.dataset.skill, sk = c.skills[key]; if(!sk) return;
    const left = Math.max(0, (state.skillCooldowns[key] || 0) - now);
    const total = Math.max(1, getSkillCd(sk) * 1000 / castSpeedMul());
    const starved = (state.resource || 0) < skillUiCost(key, sk, c);
    btn.classList.toggle('on-cd', left > 0);
    btn.classList.toggle('starved', !left && starved);
    btn.classList.toggle('hot', !left && !starved && ((btn.classList.contains('role-finisher') && !!core?.full) || (btn.classList.contains('role-interrupt') && canStop)));
    btn.querySelector('.sk-cd').style.height = left ? Math.min(100, left / total * 100) + '%' : '0';
    const t = left ? (left > 9500 ? Math.ceil(left / 1000) : (left / 1000).toFixed(1)) : '';
    const el = btn.querySelector('.sk-time'); if(el.textContent !== String(t)) el.textContent = t;
  });
}
function renderArtifactSkillBar(now){
  const el = $('artifact-skill-bar'); if(!el) return;
  const rank = artifactSkillRank(), spec = activeArtifactSpec();
  const def = rank > 0 && spec ? artifactSkillDef(state.cls, spec) : null;
  el.hidden = !def?.mul; if(!def?.mul) return;
  const left = Math.max(0, (state.artifactSkillCd || 0) - now);
  el.classList.toggle('ready', !left);
  el.title = `神器技能(自动释放)\n${artifactSkillDescText(def)}`;
  setHtmlIfChanged(el, `${symbolIcon(def.icon, 18, def.name)}<span>${def.name}</span><b>${left ? Math.ceil(left / 1000) + 's' : '就绪'}</b>`);
}

/* ---------- 随从 ---------- */
function renderCompanionUnit(now){
  const box = $('comp-mini'), comp = getActiveCompanion();
  const st = comp && state.mode !== 'travel' ? computeCompanionStats() : null;
  box.hidden = !st; if(!st) return;
  const tpl = COMPANIONS.find(c => c.key === comp.key), down = (state._compDownUntil || 0) > now;
  const sig = `${comp.key}:${comp.stars || 1}`;
  if(box._sig !== sig){
    box._sig = sig;
    $('comp-icon').innerHTML = companionIconHtml(tpl, 44);
    $('comp-mini-name').innerHTML = `<b>${tpl.name}</b><small>${{ tank:'坦克', heal:'辅助', dps:'输出' }[tpl.role] || ''} ${comp.stars || 1}★</small>`;
    $('comp-icon').onmouseenter = e => { if(tooltipHoverEnabled()) showCompanionTip(e); };
    $('comp-icon').onmouseleave = () => { if(!_tipPinned) $('compare-tip').style.display = 'none'; };
    addTouchPin($('comp-icon'), showCompanionTip);
  }
  box.classList.toggle('downed', down);
  const hp = Math.max(0, state._compHp ?? st.hpMax);
  setBar($('b-comp-hp'), down ? 0 : hp / st.hpMax * 100, down ? `倒下 ${secLeft(state._compDownUntil, now)} 后归来` : hpWithShieldText(hp, st.hpMax, Math.max(0, state._compBarrier || 0)));
  const list = [];
  for(const [k, d] of Object.entries(state._compDebuffs || {})) if(d?.expire > now && DEBUFF_FX[k]) list.push({ kind:'debuff', name:DEBUFF_FX[k].name, icon:DEBUFF_FX[k].icon, text:secLeft(d.expire, now) });
  for(const [k, e] of Object.entries(state._compBuffs || {})) if(e > now) list.push({ kind:'buff', name:compBuffName(k), icon:(BUFF_NAMES[k] || BUFF_FX[k] || {}).icon || '✨', text:secLeft(e, now), tip:`${compBuffName(k)}\n${compBuffDesc(k)}` });
  setHtmlIfChanged($('comp-status'), unitStatusHtml(list));
}
function showCompanionTip(e){
  const comp = getActiveCompanion(), st = computeCompanionStats(); if(!comp || !st) return;
  const tpl = COMPANIONS.find(c => c.key === comp.key), tip = $('compare-tip');
  tip.querySelector('.compare-head').innerHTML = `<b>${tpl.name}</b><div class="muted">攻击 ${fmt(st.atk)} · 防御 ${fmt(st.def)} · 生命 ${fmt(st.hpMax)}</div>`;
  tip.querySelector('.compare-body').innerHTML = (st.skills || []).map((s, i) => {
    const left = companionSkillCdLeft(i);
    return `<div style="font-size:11px;margin-top:3px">${skillIcon(s.name, 14, s.icon)} <b>${s.name}</b> <span class="muted">${left > 0 ? Math.ceil(left / 1000) + ' 秒' : '就绪'}</span></div>`;
  }).join('');
  tip.style.display = 'block'; positionTip(tip, e);
}

/* ---------- 伤害统计 ---------- */
function updateDmgMeter(){
  const d = dmgStats, total = (d.hero || 0) + (d.comp || 0);
  const sec = d.start ? Math.max(1, ((d.last || d.start) - d.start) / 1000) : 1;
  const heroPct = total ? Math.round(d.hero / total * 100) : 0;
  $('dm-dps').textContent = fmt(Math.round(total / sec));
  $('dm-hero-bar').style.width = (total ? heroPct : 0) + '%';
  $('dm-share').textContent = total ? `你 ${heroPct}% · 随从 ${100 - heroPct}%` : '等待战斗';
  if(!$('dm-detail').open) return;
  const rows = Object.entries(d.heroSkills || {}).map(([n, v]) => [n, v, 'hero']).concat(Object.entries(d.compSkills || {}).map(([n, v]) => [n, v, 'comp'])).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const top = rows[0]?.[1] || 1;
  setHtmlIfChanged($('dm-rows'), rows.map(([n, v, w]) => `<div class="dm-line ${w}"><span>${w === 'comp' ? '随从 · ' : ''}${n}</span><div><i style="width:${Math.round(v / top * 100)}%"></i></div><b>${fmt(v)}</b><small>${Math.round(v / total * 100)}%</small></div>`).join('')
    + `<div class="dm-foot">最高一击 ${fmt(Math.max(d.heroMax || 0, d.compMax || 0))} · 治疗 ${fmt((d.heroHeal || 0) + (d.compHeal || 0))} · 承受 ${fmt(d.taken || 0)} · 击杀 ${d.kills || 0} · 用时 ${Math.floor(sec)} 秒</div>`);
}
