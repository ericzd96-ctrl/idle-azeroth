/* render/map_panel.js — 地图与区域 */

function renderMap() {
  if (typeof renderCampaign === 'function') renderCampaign();
  const mapCur = getMap();
  if (mapCur) {
    const subCur = mapCur.sub[state.currentSubzone];
    const mapCurIconHtml = symbolIconHtml(mapCur.icon, 16, mapCur.name, 'inv_misc_map_01');
    if (subCur) $('cur-location').innerHTML = `${mapCurIconHtml} ${mapCur.name} · ${subCur.name} (${typeof contentRangeLabel === 'function' ? contentRangeLabel(subCur.lvl[0], subCur.lvl[1]) : `等级${subCur.lvl[0]}-${subCur.lvl[1]}`})`;
    else $('cur-location').innerHTML = `${mapCurIconHtml} ${mapCur.name}`;
  }
  const ml = $('map-list');
  ml.innerHTML = '';
  const sortedMaps = [...MAPS].sort((a, b) => {
    const aMid = (a.lvlRange[0] + a.lvlRange[1]) / 2;
    const bMid = (b.lvlRange[0] + b.lvlRange[1]) / 2;
    const hl = (typeof playerProgressLevel === 'function') ? playerProgressLevel() : state.hero.lvl;
    const aFit = hl >= a.lvlRange[0] && hl <= a.lvlRange[1];
    const bFit = hl >= b.lvlRange[0] && hl <= b.lvlRange[1];
    if (aFit !== bFit) return aFit ? -1 : 1;
    return Math.abs(hl - aMid) - Math.abs(hl - bMid);
  });
  const progressLvl = (typeof playerProgressLevel === 'function') ? playerProgressLevel() : state.hero.lvl;
  const compactLimit = progressLvl < 10 ? 1 : (progressLvl < 30 ? 6 : 8);
  let visibleMaps = window.__showAllMaps ? sortedMaps : sortedMaps.slice(0, compactLimit);
  if (!window.__showAllMaps && mapCur && !visibleMaps.some(m => m.key === mapCur.key)) {
    visibleMaps = [mapCur, ...visibleMaps.filter(m => m.key !== mapCur.key)].slice(0, compactLimit);
  }
  for (const m of visibleMaps) {
    const isCurrent = m.key === state.currentMap;
    const progressLvl = (typeof playerProgressLevel === 'function') ? playerProgressLevel() : state.hero.lvl;
    const tooHigh = progressLvl < m.lvlRange[0] - 3;
    const div = document.createElement('div');
    div.className = 'map-item' + (isCurrent ? ' current' : '') + (tooHigh ? ' warn' : '');
    div.dataset.mapKey = m.key;
    const bossPanelIcon = (typeof entityIcon === 'function') ? entityIcon(m.boss.name, 18, m.boss.emoji) : m.boss.emoji;
    const mapIconHtml = symbolIconHtml(m.icon, 18, m.name, 'inv_misc_map_01');
    const mapArt = m.art ? `<div class="map-art-banner" style="background-image:linear-gradient(180deg, rgba(11,15,25,.14), rgba(11,15,25,.72)), url('${m.art}')"></div>` : '';
    const renownTag = worldRenownTagHtml(m, { metaVisible:true });
    let html = `
      <div class="map-head">
        <span class="mname">${mapIconHtml} ${m.name}</span>
        <span><span class="map-faction faction-${m.faction}">${m.faction}</span> <span class="pill">${typeof contentRangeLabel === 'function' ? contentRangeLabel(m.lvlRange[0], m.lvlRange[1]) : `等级${m.lvlRange[0]}-${m.lvlRange[1]}`}</span></span>
      </div>
      ${mapArt}
      <div class="map-desc">${m.desc}${tooHigh?' · ⚠️ 当前终局进度偏低,请谨慎推进':''}</div>
      ${renownTag ? `<div class="muted" style="font-size:11px;margin:4px 0 6px">区域声望 ${renownTag}</div>` : ''}
      <div class="sub-list">`;
    m.sub.forEach((s, idx) => {
      const subKey = `${m.key}-${idx}`;
      const active = isCurrent && state.currentSubzone === idx && state.mode === 'world';
      const cleared = state.subzoneCleared[subKey];
      html += `<button class="sub-btn ${active?'active':''}" data-action="subzone" data-map="${m.key}" data-sub="${idx}">
        ${cleared?'<span class="sub-cleared">✅ </span>':''}${s.name}
        <span class="sub-lvl">${typeof contentRangeLabel === 'function' ? contentRangeLabel(s.lvl[0], s.lvl[1]) : `等级${s.lvl[0]}-${s.lvl[1]}`}</span>
      </button>`;
    });
    html += `</div>`;
    const lmDone = (typeof zoneLandmarkDone === 'function') && zoneLandmarkDone(m.key);
    const chainDone = (typeof zoneChainDone === 'function') && zoneChainDone(m.key);
    const chainReady = (typeof zoneAllCleared === 'function') && zoneAllCleared(m);
    html += `<div class="map-content-row">
      <button class="map-landmark-btn${lmDone ? ' done' : ''}" data-action="maplandmark" data-map="${m.key}" ${lmDone ? 'disabled' : ''}>📍 ${lmDone ? '地标已发现' : '探索地标'}</button>
      ${chainReady ? `<button class="map-chain-btn${chainDone ? ' done' : ''}" data-action="mapchain" data-map="${m.key}" ${chainDone ? 'disabled' : ''}>📜 ${chainDone ? '事件链已完成' : '区域事件链'}</button>` : ''}
    </div>`;
    const bCdEnd = state.bossCd[m.key] || 0;
    const bCdLeft = Math.max(0, Math.ceil((bCdEnd - Date.now()) / 1000));
    const bOnCd = bCdLeft > 0;
    const bReq = Math.max(1, (m.boss.lvl || 1) - 5);
    const bLvlOk = typeof contentReqMet === 'function' ? contentReqMet(bReq) : state.hero.lvl >= bReq;
    const bCanFree = bLvlOk && !bOnCd && state.mode === 'world';
    const bCanTicket = bLvlOk && bOnCd && state.gem >= CD_SKIP_GEM && state.mode === 'world';
    const canBoss = bCanFree || bCanTicket;
    const bossText = !bLvlOk ? '进度不足'
      : (!bOnCd ? '挑战(免费)'
      : (bCanTicket ? `${CD_SKIP_GEM}💎挑战 (冷却 ${fmtCd(bCdLeft)})` : `冷却 ${fmtCd(bCdLeft)}`));
    html += `
      <div class="boss-row">
        <div class="boss-info">
          <div><span class="bname boss-name-tip" data-bosskey="${m.key}">${bossPanelIcon} ${m.boss.name}</span> <span class="pill">${typeof contentReqLabel === 'function' ? contentReqLabel(m.boss.lvl) : `等级${m.boss.lvl}`}</span></div>
          <div class="muted">${m.boss.desc}</div>
        </div>
        <button class="boss-btn ${canBoss?'epic':''}" data-action="boss" data-map="${m.key}" ${canBoss?'':'disabled'}>${bossText}</button>
      </div>`;
    const rare = (typeof getRareEliteForMap === 'function') ? getRareEliteForMap(m.key) : null;
    if (rare) {
      const rareIconHtml = (typeof entityIcon === 'function') ? entityIcon(rare.name, 16, rare.emoji || '⭐') : (rare.emoji || '⭐');
      const rareSeen = state._currentRareElite === rare.key;
      html += `
        <div class="boss-row" style="margin-top:6px;border-top:1px dashed rgba(148,163,184,.18);padding-top:6px">
          <div class="boss-info">
            <div><span class="bname rare-name-tip" data-rarekey="${rare.key}" style="cursor:help">${rareIconHtml} ${rare.name}</span> <span class="pill">等级${rare.lvl}</span></div>
            <div class="muted">${rare.desc}</div>
          </div>
          <div class="muted" style="font-size:11px;text-align:right">${rareSeen ? '已现身' : ((typeof rareEliteEncountersUnlocked === 'function' && !rareEliteEncountersUnlocked()) ? `勇者${typeof RARE_ELITE_ENCOUNTER_MIN_LEVEL !== 'undefined' ? RARE_ELITE_ENCOUNTER_MIN_LEVEL : 30}级后可遭遇` : `野外约 ${Math.round((rare.spawnChance || 0.025) * 1000) / 10}% 遭遇`)}</div>
        </div>`;
    }
    if (typeof renderZoneBounty === 'function') html += renderZoneBounty(m);
    div.innerHTML = html;
    bindInlineTipElements(div);
    // BOSS名字hover显示技能/被动
    const nameEl = div.querySelector('.boss-name-tip');
    if (nameEl && m.boss.skills) {
      nameEl.style.cursor = 'help';
      const showBossTip = e => {
        let tip = '<b>'+bossPanelIcon+' '+m.boss.name+' '+(typeof contentReqLabel === 'function' ? contentReqLabel(m.boss.lvl) : ('等级'+m.boss.lvl))+'</b>';
        if (m.boss.skills) {
          tip += '<div style=\"margin-top:3px;color:#fbbf24\">技能:</div>';
          m.boss.skills.forEach(s => {
            tip += bossSkillLineHtml(s, { iconSize:16, tagColor:'#fbbf24' });
          });
        }
        if (m.boss.passive) {
          tip += '<div style="margin-top:3px;color:#6ee7b7">被动:</div>';
          const p = m.boss.passive;
          if (p.dodgeChance) tip += '<div>💨 闪避 +'+(p.dodgeChance*100)+'%</div>';
          if (p.critChance) tip += '<div>💥 暴击 +'+(p.critChance*100)+'%</div>';
          if (p.dmgReduction) tip += '<div>🛡️ 减伤 +'+(p.dmgReduction*100)+'%</div>';
          if (p.atkBonus) tip += '<div>⚔️ 攻击 +'+(p.atkBonus*100)+'%</div>';
          if (p.leech) tip += '<div>🩸 吸血 +'+(p.leech*100)+'%</div>';
        }
        const tipEl = $('compare-tip');
        tipEl.querySelector('.compare-head').innerHTML = tip;
        tipEl.querySelector('.compare-body').innerHTML = '';
        tipEl.style.display = 'block';
        positionTip(tipEl, e);
      };
      nameEl.addEventListener('mouseenter', e => { if (!tooltipHoverEnabled()) return; showBossTip(e); });
      nameEl.addEventListener('mouseleave', () => { if (!tooltipHoverEnabled()) return; if (!_tipPinned) $('compare-tip').style.display = 'none'; });
      nameEl.addEventListener('mousemove', e => { if (!tooltipHoverEnabled()) return; positionTip($('compare-tip'), e); });
      addTouchPin(nameEl, showBossTip);
    }
    // BOSS按钮hover掉落预览
    const bossBtn = div.querySelector('.boss-btn');
    if (bossBtn) {
      const showBossLoot = e => {
        const isHighBoss=m.boss.lvl>=60;
        const bossDrops = [
          {name:'💰 金币 ×'+(m.boss.lvl*30),rarity:'common',stats:{}},
          {name:'✨ 经验 ×'+(m.boss.lvl*15),rarity:'common',stats:{}},
          isHighBoss
            ? {name:'🎁 必掉 等级'+m.boss.lvl+' 紫装 ×1',rarity:'epic',stats:{}}
            : {name:'🎁 必掉 等级'+m.boss.lvl+' 蓝装 ×1',rarity:'rare',stats:{}},
          isHighBoss
            ? {name:'🎉 15% 额外掉落 橙装 ×1',rarity:'legend',stats:{}}
            : {name:'🎉 15% 额外掉落 紫装 ×1',rarity:'epic',stats:{}},
          {name:'💎 钻石 ×3~8',rarity:'rare',stats:{}},
          {name:'📊 首次免费 · 冷却最高1小时 · 冷却中可用钻石跳过',rarity:'legend',stats:{}},
        ];
        showLootTip(e, bossDrops, `${bossPanelIcon} ${m.boss.name} 掉落`);
      };
      bossBtn.addEventListener('mouseenter', e => { if (!tooltipHoverEnabled()) return; showBossLoot(e); });
      bossBtn.addEventListener('mousemove', e => { if (!tooltipHoverEnabled()) return; positionTip($('compare-tip'), e); });
      addTouchPin(bossBtn, showBossLoot);
    }
    const rareNameEl = div.querySelector('.rare-name-tip');
    if (rareNameEl && rare) {
      const showRareTip = e => {
        const tipEl = $('compare-tip');
        tipEl.querySelector('.compare-head').innerHTML = rareEliteTipHtml(rare);
        tipEl.querySelector('.compare-body').innerHTML = '';
        tipEl.style.display = 'block';
        positionTip(tipEl, e);
      };
      rareNameEl.addEventListener('mouseenter', e => { if (!tooltipHoverEnabled()) return; showRareTip(e); });
      rareNameEl.addEventListener('mouseleave', () => { if (!tooltipHoverEnabled()) return; if (!_tipPinned) $('compare-tip').style.display = 'none'; });
      rareNameEl.addEventListener('mousemove', e => { if (!tooltipHoverEnabled()) return; positionTip($('compare-tip'), e); });
      addTouchPin(rareNameEl, showRareTip);
    }
    ml.appendChild(div);
  }
  if (sortedMaps.length > compactLimit) {
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'map-list-toggle';
    toggle.dataset.action = 'togglemaplist';
    const hiddenCount = Math.max(0, sortedMaps.length - visibleMaps.length);
    toggle.textContent = window.__showAllMaps ? '收起世界地图' : `查看全部区域（另有 ${hiddenCount} 个）`;
    toggle.setAttribute('aria-expanded', window.__showAllMaps ? 'true' : 'false');
    ml.appendChild(toggle);
  }
}
