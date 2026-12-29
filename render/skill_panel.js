/* render/skill_panel.js — 技能、天赋、技能栏与下一步提示 */

function renderSkills() {
  const c = getCls(); if (!c) return;
  if (typeof syncAllowedSkillUnlocks === 'function') syncAllowedSkillUnlocks();
  if (typeof pruneSelectedSkillsForCurrentSpec === 'function') pruneSelectedSkillsForCurrentSpec();
  const skl = $('skill-list');
  skl.innerHTML = `<div class="muted" style="margin-bottom:6px;font-size:11px">手动技能栏 <b style="color:var(--accent)">${state.selectedSkills.length}</b>/8 · 自动施法会从已解锁且启用的技能中择机释放，不受手动技能栏限制；资源不足或冷却中会等待。打断/控制默认关闭。</div>`;
  const specProfile = (typeof currentSpecSkillProfile === 'function') ? currentSpecSkillProfile() : null;
  if (specProfile) {
    const specDiv = document.createElement('div');
    specDiv.className = 'skill-item';
    specDiv.style.borderColor = 'rgba(96,165,250,.55)';
    specDiv.innerHTML = `
      <div class="row"><b style="color:#bfdbfe">${specProfile.icon || '🎯'} 当前专精: ${specProfile.name}</b><span class="pill">专精技能池</span></div>
      <div class="muted" style="font-size:11px;line-height:1.45">${specProfile.desc}</div>`;
    skl.appendChild(specDiv);
    const core = currentSpecCoreForCombat();
    if (core) {
      const coreDiv = document.createElement('div');
      coreDiv.className = 'skill-item';
      coreDiv.style.borderColor = 'rgba(251,191,36,.55)';
      coreDiv.innerHTML = `
        <div class="row"><b style="color:#fde68a">${core.icon} 专精核心: ${core.name}</b><span class="pill">${core.threshold || core.max || 6} 层终结</span></div>
        <div class="muted" style="font-size:11px;line-height:1.45">用「积攒」技能叠层,叠满后用「终结」技能引爆。${core.desc}</div>`;
      skl.appendChild(coreDiv);
    }
  } else {
    const hintDiv = document.createElement('div');
    hintDiv.className = 'skill-item';
    hintDiv.style.borderColor = 'rgba(148,163,184,.35)';
    hintDiv.innerHTML = `<div class="muted" style="font-size:11px;line-height:1.45">未选择专精时只显示少量入门技能。选择专精后,技能页会切换为该专精独有技能池。</div>`;
    skl.appendChild(hintDiv);
  }
  for (const [skKey, sk] of classSkillEntriesSorted(c)) {
    const unlocked = !!state.unlockedSkills[skKey];
    const isSel = state.selectedSkills.includes(skKey);
    const cdSec = getSkillCd(sk);
    const div = document.createElement('div');
    div.className = 'skill-item';
    div.style.borderColor = isSel ? 'var(--accent)' : '';
    const lockInfo = sk.unlockLvl ? `(等级${sk.unlockLvl})` : '(天赋解锁)';
    const baseDesc = sk._baseDesc || sk.desc || '';
    const detailDesc = sk._detailDesc || '';
    const skillIconHtml = (typeof skillIcon === 'function') ? skillIcon(sk.name, 18, skillVisualFallback(sk)) : sk.icon;
    const castLabel = sk.castTime > 0 ? `${sk.castTime}秒读条` : '瞬发';
    const role = skillBarRole(skKey, sk, specCoreUi(Date.now()));
    const autoTags = skillAutoRoleTagsHtml(skKey, sk);
    div.innerHTML = `
      <div class="row">
        <b style="color:${unlocked?'inherit':'var(--muted)'}">${skillIconHtml} ${sk.name}</b>
        <span class="pill skill-role-${role}">${SKILL_ROLE_LABEL[role]}</span><span class="pill">${unlocked?'已解锁':lockInfo}</span>
      </div>
      <div class="muted">${baseDesc}</div>
      ${autoTags}
      ${detailDesc ? `<div class="muted" style="margin-top:4px;color:#cbd5e1;font-size:11px;line-height:1.45">联动: ${detailDesc}</div>` : ''}
      <div class="row">
        <span class="muted">${c.resource} ${sk.mp} · 冷却 ${cdSec}秒 · ${castLabel}</span>
        ${unlocked ? `<button class="${isSel?'success':''}" data-action="selectskill" data-key="${skKey}">${isSel?'取消':'选用'}</button>` : ''}
      </div>`;
    skl.appendChild(div);
  }
}

function skillAutoRoleTagsHtml(skillKey, sk) {
  if (!sk) return '';
  const tags = [];
  const kind = (typeof autoSkillKind === 'function') ? autoSkillKind(skillKey, sk) : (sk.type === 'interrupt' ? 'interrupt' : 'damage');
  const kindMap = {
    damage:['伤害', 'dmg'],
    burst:['爆发', 'burst'],
    buff:['Buff/治疗/减伤', 'buff'],
    interrupt:['打断/控制', 'interrupt']
  };
  const km = kindMap[kind] || kindMap.damage;
  tags.push({ text:`自动:${km[0]}`, cls:km[1] });
  const castTime = (typeof getCastTime === 'function') ? getCastTime(sk) : (sk.castTime || 0);
  if (sk.type === 'interrupt') tags.push({ text:'应急打断', cls:'interrupt' });
  else if (sk.interruptCast && castTime <= 0) tags.push({ text:'应急控制打断', cls:'interrupt' });
  else if (sk.interruptCast) tags.push({ text:'读条控制:命中可断', cls:'control' });
  if (typeof bossCastResponseKind === 'function') {
    const response = bossCastResponseKind(skillKey, sk);
    if (response === 'heal') tags.push({ text:'读条保命:治疗', cls:'heal' });
    else if (response === 'defensive') tags.push({ text:'读条保命:减伤', cls:'defensive' });
  }
  if (!tags.length) return '';
  return `<div class="skill-role-tags">${tags.map(t => `<span class="skill-role-tag ${t.cls}">${tipAttrText(t.text)}</span>`).join('')}</div>`;
}


function getTalentRow(t, idx) {
  if (typeof t.req === 'number' && t.req > 0) {
    for (let i = TALENT_ROW_REQ.length - 1; i >= 0; i--) {
      if (t.req >= TALENT_ROW_REQ[i]) return i;
    }
  }
  if (idx >= 4) return 2;
  if (idx >= 2) return 1;
  return 0;
}
const TALENT_ROW_REQ = [0, 5, 10, 15, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56];

function bossCastResponseKind(skillKey, sk) {
  if (!sk) return '';
  if (sk.type === 'heal' || sk.heal || sk.healPct) return 'heal';
  if (typeof isDefensiveSkill === 'function' && isDefensiveSkill(skillKey, sk)) return 'defensive';
  const text = `${sk.name || ''} ${sk.desc || ''} ${sk.buff || ''}`;
  if (/治疗|恢复|圣疗|愈合|链疗|宁静|生命/.test(text)) return 'heal';
  if (/减伤|护盾|盾|屏障|壁垒|防御|格挡|闪避|圣盾|守护|树皮|冰箱|庇护/.test(text)) return 'defensive';
  return '';
}

function skillUiCost(skillKey, sk, cls) {
  if (!sk) return 0;
  const c = cls || (typeof getCls === 'function' ? getCls() : null);
  let cost = Math.max(0, sk.mp || 0);
  if (state.hero?.costReduction > 0 && cost > 0) cost = Math.max(1, Math.floor(cost * (1 - state.hero.costReduction / 100)));
  if (sk.consumeRage && c?.resKey === 'rage') cost = Math.min(Math.max(10, cost), Math.max(10, state.resource || 0));
  return cost;
}









function renderTalents() {
  const c = getCls(); if (!c) return;
  if (typeof renderLoadouts === 'function') renderLoadouts();
  $('talent-points').textContent = state.talentPoints;
  const rb = $('btn-reset-talents'); if (rb) rb.textContent = state.freeRespecUsed ? '洗点 50💎' : '洗点 (首次免费)';
  const tl = $('talent-list');
  tl.innerHTML = '';

  // 专精选择横幅
  const specBar = document.createElement('div');
  specBar.style.cssText = 'display:flex;gap:4px;margin-bottom:8px';
  for (const tree of c.trees) {
    const isSpec = state.specialization === tree.key;
    const btn = document.createElement('button');
    btn.className = isSpec ? 'epic' : '';
    btn.style.cssText = `flex:1;padding:8px 4px;font-size:13px;${isSpec?'font-weight:bold':''}`;
    btn.innerHTML = `${specIcon(state.cls, tree.key, 18, tree.icon)} ${tree.name}`;
    btn.addEventListener('click', () => {
      if (state.specialization === tree.key) return; // 不能取消,只能切换
      state.specialization = tree.key;
      if (typeof syncAllowedSkillUnlocks === 'function') syncAllowedSkillUnlocks({ logNew:true });
      if (typeof pruneSelectedSkillsForCurrentSpec === 'function') pruneSelectedSkillsForCurrentSpec();
      recomputeStats();
      markDirty('talents', 'skills', 'stage', 'hero');
    });
    specBar.appendChild(btn);
  }
  tl.appendChild(specBar);

  if (state.specialization) {
    const specTree = c.trees.find(t=>t.key===state.specialization);
    tl.appendChild(Object.assign(document.createElement('div'), {
      className: 'muted',
      style: 'text-align:center;margin-bottom:8px;font-size:11px',
      innerHTML: `🎯 精通(${state.hero.mastery||0}): ${(typeof masteryDescText==='function')?masteryDescText():(specTree?.masteryDesc||'')}`
    }));
  }

  // 渲染三棵树
  for (const tree of c.trees) {
    const isActive = tree.key === state.specialization;
    if (state.specialization && !isActive) continue;   // 已选专精:仅显示该专精的天赋树
    const sumInTree = Object.values(state.talents[tree.key] || {}).reduce((a,b)=>a+b, 0);
    const treeDiv = document.createElement('div');
    treeDiv.className = 'wow-tree' + (isActive ? ' active' : ' locked');

    // 树头
    const head = document.createElement('div');
    head.className = 'wow-tree-head';
    head.innerHTML = `<b>${specIcon(state.cls, tree.key, 18, tree.icon)} ${tree.name}</b><span class="pill">${sumInTree}</span>`;
    treeDiv.appendChild(head);

    if (!isActive && !state.specialization) {
      // 未选专精: 提示
      const hint = document.createElement('div');
      hint.className = 'muted';
      hint.style.cssText = 'text-align:center;padding:8px;font-size:11px';
      hint.textContent = '请先选择专精';
      treeDiv.appendChild(hint);
    } else if (!isActive) {
      // 其他专精: 灰色显示
      const locked = document.createElement('div');
      locked.className = 'muted';
      locked.style.cssText = 'text-align:center;padding:6px;font-size:11px';
      locked.textContent = '已选择其他专精';
      treeDiv.appendChild(locked);
    }

    // 按行分组渲染天赋
    const talentsByRow = {};
    for (let i = 0; i < tree.talents.length; i++) {
      const t = tree.talents[i];
      const row = getTalentRow(t, i);
      if (!talentsByRow[row]) talentsByRow[row] = [];
      talentsByRow[row].push({...t, idx: i});
    }

    const maxRow = Math.max(...Object.keys(talentsByRow).map(Number));
    for (let row = 0; row <= maxRow; row++) {
      const rowTalents = talentsByRow[row] || [];
      if (rowTalents.length === 0) continue;   // 跳过无天赋的空行(某些树有 req 断档,否则只渲染"需X点"标签=空内容)
      const rowDiv = document.createElement('div');
      rowDiv.className = 'wow-row';
      rowDiv.dataset.row = row;

      // 行标签
      const rowLabel = document.createElement('div');
      rowLabel.className = 'wow-row-label';
      rowLabel.textContent = `需${TALENT_ROW_REQ[row] || 0}点`;
      rowDiv.appendChild(rowLabel);

      const nodes = document.createElement('div');
      nodes.className = 'wow-nodes';

      for (const t of rowTalents) {
        const cur = isActive ? ((state.talents[tree.key]||{})[t.key] || 0) : 0;
        const maxed = cur >= t.max;
        const reqMet = isActive && (!t.req || sumInTree >= t.req);
        const canBuy = isActive && !maxed && reqMet && state.talentPoints > 0;
        const reqBadge = (!reqMet && isActive && t.req) ? `<span class="ranks">需${t.req}点</span>` : '';
        const node = document.createElement('div');
        node.className = 'wow-node' +
          (maxed ? ' maxed' : '') +
          (canBuy ? ' can-buy' : '') +
          (!isActive ? ' inactive' : '') +
          (!reqMet && isActive ? ' locked' : '');

        node.innerHTML = `
          <div class="wow-node-icon">${t.name[0]}</div>
          <div class="wow-node-info">
            <div class="wow-node-name">${t.name} <span class="ranks">${cur}/${t.max}</span>${reqBadge}</div>
            <div class="wow-node-desc">${t.desc}</div>
          </div>`;

        if (canBuy) {
          node.style.cursor = 'pointer';
          node.addEventListener('click', () => buyTalent(tree.key, t.key));
        }
        nodes.appendChild(node);
      }
      rowDiv.appendChild(nodes);
      treeDiv.appendChild(rowDiv);
    }
    tl.appendChild(treeDiv);
  }
}


