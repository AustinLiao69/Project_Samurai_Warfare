'use strict';
// 情報模組（0008 / SRS_0008 FR-INT-I-001~016）：忍者、六種任務、層級情報、
// 成功率公式、情報真假、防諜、忍者里/浪人忍者（骨架）、朝廷/幕府情報。
const intrigue = require('./intrigue');
const military = require('./military');
const LABEL = '情報';
const D = require('../core/display');
const BASE_RATE = { 1: 40, 2: 55, 3: 65, 4: 75, 5: 85 };
const MISSIONS = {
  '刺探': { turns: 1, minLevel: 1, spec: '刺探' }, '造謠': { turns: 1, minLevel: 1, spec: '操縱' },
  '破壞': { turns: 1, minLevel: 1, spec: '破壞' }, '離間': { turns: 2, minLevel: 3, spec: '操縱' },
  '籠絡': { turns: 3, minLevel: 3, spec: '操縱' }, '暗殺': { turns: 2, minLevel: 4, spec: '暗殺' },
};
const INTEL_LAYERS = ['軍力評估', '將領名單', '部隊位置', '移動路線'];
const fail = m => ({ success: false, implemented: true, message: m });
function ensure(g) {
  g.intelligence = g.intelligence || { ninjas: [
    { id: 'ninja_1', name: '忍者・甲', level: 3, specialization: '刺探', available: true, exposed: false },
    { id: 'ninja_2', name: '忍者・乙', level: 2, specialization: '破壞', available: true, exposed: false },
    { id: 'ninja_3', name: '忍者・丙', level: 1, specialization: '操縱', available: true, exposed: false }],
    missions: [], intel: {}, alert: {}, counterIntelLevel: 0, agencyLevel: 1, seq: 0, rngSeed: 1560 };
  return g.intelligence;
}
function rand(g) { const i = ensure(g); i.rngSeed = (i.rngSeed * 1103515245 + 12345) % 2147483648;
  return i.rngSeed / 2147483648; }
function successRate(g, ninja, type, targetFactionId, collaborators) {
  const spec = MISSIONS[type];
  let rate = BASE_RATE[ninja.level] + (ninja.specialization === spec.spec ? 15 : 0)
    + (collaborators || 0) * 10 - ((ensure(g).alert[targetFactionId] || 0) * 10);
  if (ninja.exposed) rate -= 20;
  return Math.max(5, Math.min(95, rate));
}
function dispatch(g, { ninjaId, type, targetFactionId, targetRetainerId, collaboratorId }) {
  const i = ensure(g); const ninja = i.ninjas.find(n => n.id === ninjaId);
  if (!ninja) return fail('找不到忍者');
  if (!ninja.available) return fail(`${ninja.name}任務中，不可再派遣`);
  const spec = MISSIONS[type]; if (!spec) return fail(`任務須為 ${Object.keys(MISSIONS).join('／')}`);
  if (ninja.level < spec.minLevel) return fail(`${type}需更高階忍者（${ninja.name}為${D.levelGrade(ninja.level)}）`);
  const target = g.retainers.find(r => r.id === targetRetainerId);
  if (type === '暗殺' && target && target.rank === '大名' && ninja.level < 5)
    return fail('暗殺大名需 Lv5 忍者');
  let collaborators = 0;
  if (collaboratorId) { const c = i.ninjas.find(n => n.id === collaboratorId);
    if (!c || !c.available || c.id === ninjaId) return fail('協作忍者不可用');
    c.available = false; collaborators = 1; }
  ninja.available = false;
  const mission = { id: `mission_${++i.seq}`, ninjaId, collaboratorId: collaboratorId || null,
    type, targetFactionId: targetFactionId || (target && target.factionId),
    targetRetainerId: targetRetainerId || null, turnsLeft: spec.turns,
    rate: successRate(g, ninja, type, targetFactionId, collaborators) };
  i.missions.push(mission);
  return { success: true, implemented: true, mission,
    message: `${ninja.name}執行「${type}」，需時${spec.turns<=1?'短':spec.turns<=2?'中':'長'}，成功把握${D.grade100(mission.rate)}` };
}
function resolveMission(g, m) {
  const i = ensure(g); const ninja = i.ninjas.find(n => n.id === m.ninjaId);
  const success = rand(g) * 100 < m.rate;
  const target = g.retainers.find(r => r.id === m.targetRetainerId);
  let message;
  if (!success) {
    i.alert[m.targetFactionId] = Math.min(5, (i.alert[m.targetFactionId] || 0) + 1);
    if (rand(g) < 0.3) { ninja.exposed = true; message = `${m.type}失敗，${ninja.name}身分暴露，敵方警戒提升`; }
    else message = `${m.type}失敗，無收穫，敵方警戒提升`;
    return message;
  }
  switch (m.type) {
    case '刺探': {
      if (target) { const r = intrigue.revealLoyalty(g, target.id, ninja.level);
        message = `刺探成功：${r.message}`; break; }
      const cur = i.intel[m.targetFactionId] || { layer: 0, reports: [] };
      cur.layer = Math.min(INTEL_LAYERS.length, cur.layer + 1);
      const faction = g.factions.find(f => f.id === m.targetFactionId);
      const armies = military.ensure(g).units.filter(a => a.factionId === m.targetFactionId);
      armies.forEach(a => { a.scouted = true; });
      const isFalse = rand(g) < 0.2;
      const report = { layer: INTEL_LAYERS[cur.layer - 1], turn: g.currentTurn, false: isFalse,
        text: `${faction ? faction.name : ''} ${INTEL_LAYERS[cur.layer - 1]}：` +
          (cur.layer === 1 ? `金 ${faction.gold}、軍糧 ${faction.militarySupply}` :
           cur.layer === 2 ? g.retainers.filter(r => r.factionId === m.targetFactionId).map(r => r.name).join('、') :
           armies.map(a => { const prov = g.provinces.find(x => x.id === a.provinceId);
             return `${military.unitDisplayName(g, a)} ${a.troops}人${prov ? '於' + prov.name : ''}`; }).join('、') || '無軍勢動向') };
      const prev = cur.reports[cur.reports.length - 1];
      if (prev && prev.layer === report.layer && prev.text !== report.text) report.suspect = true;
      cur.reports.push(report); i.intel[m.targetFactionId] = cur;
      message = `刺探成功，獲得情報：${report.text}${report.suspect ? '（與前報矛盾，情報存疑）' : ''}`;
      break; }
    case '離間': if (target) intrigue.applyLoyaltyDelta(g, target.id, -15, '離間');
      message = `離間成功，${target ? target.name : '目標'}忠誠下降`; break;
    case '籠絡': if (target) { target.insideAgent = (target.insideAgent || 0) + 1;
        intrigue.applyLoyaltyDelta(g, target.id, -10, '籠絡（轉向我方）'); }
      message = `籠絡進展：${target ? target.name : '目標'}信任累積中`; break;
    case '造謠': for (const p of g.provinces.filter(p => p.factionId === m.targetFactionId))
        for (const c of p.castles) for (const d of c.districts) d.loyalty = Math.max(0, d.loyalty - 5);
      message = '造謠成功，目標領地民心下降'; break;
    case '破壞': { let done = false;
      for (const p of g.provinces.filter(p => p.factionId === m.targetFactionId))
        for (const c of p.castles) for (const d of c.districts)
          if (!done && d.facilities.length) { d.facilities.pop(); d.output = Math.max(10, d.output - 20); done = true; }
      message = done ? '破壞成功，敵方設施受損、產出下降' : '破壞成功，敵方補給受擾'; break; }
    case '暗殺': if (target) { target.dead = true; target.currentForces = 0; target.rank = '浪人'; target.superiorId = null; }
      message = `暗殺成功，${target ? target.name : '目標'}身亡`; break;
    default: message = '任務完成';
  }
  return message;
}
function processMissions(g) {
  const i = ensure(g); const done = [];
  for (const m of [...i.missions]) { m.turnsLeft -= 1;
    if (m.turnsLeft <= 0) { done.push(resolveMission(g, m));
      const ninja = i.ninjas.find(n => n.id === m.ninjaId); if (ninja) ninja.available = true;
      if (m.collaboratorId) { const c = i.ninjas.find(n => n.id === m.collaboratorId); if (c) c.available = true; }
      i.missions = i.missions.filter(x => x.id !== m.id); } }
  return { success: true, implemented: true, reports: done,
    message: done.length ? done.join('；') : '情報階段：無任務完成' };
}
module.exports = { label: LABEL, implemented: true, MISSIONS, INTEL_LAYERS, ensure, dispatch,
  processMissions, successRate,
  factionInfo(g) { const i = ensure(g);
    return g.factions.map(f => ({ id: f.id, name: f.name, crest: f.crest,
      provinces: g.provinces.filter(p => p.factionId === f.id).map(p => p.name),
      intelLayer: (i.intel[f.id] || {}).layer || 0,
      reports: ((i.intel[f.id] || {}).reports || []).map(r => r.text) })); },
  courtInfo(g) { return { success: true, implemented: true,
    message: '朝廷情報：朝廷權威衰微，各大名爭取官位名分；勤王派家臣重視朝廷詔命。' }; },
  shogunateInfo(g) { return { success: true, implemented: true,
    message: '幕府情報：足利幕府名存實亡，將軍權威僅及畿內；幕府派家臣擁護將軍權威。' }; },
  panel(g) { const i = ensure(g);
    const enemies = g.factions.filter(f => f.id !== g.playerFactionId);
    return { title: '忍者', lines: [
      ...i.ninjas.map(n => `${n.name}（${D.levelGrade(n.level)}）專精${n.specialization} ${n.available ? '待命' : '任務中'}${n.exposed ? '（身分暴露）' : ''}`),
      ...i.missions.map(m => `任務 ${m.type} ${m.turnsLeft<=1?'即將回報':'尚在進行'}（成功把握${D.grade100(m.rate)}）`),
      ...Object.entries(i.intel).flatMap(([fid, v]) => v.reports.map(r => `情報：${r.text}`)),
      `防諜${D.levelGrade((i.counterIntelLevel||0)+1)}、忍者里${D.levelGrade(i.agencyLevel)}`],
      actions: [
        { id: 'dispatch', label: '派遣忍者', fields: [
          { name: 'ninjaId', label: '忍者', options: i.ninjas.map(n => ({ value: n.id, label: `${n.name}（${D.levelGrade(n.level)}）` })) },
          { name: 'type', label: '任務', options: Object.keys(MISSIONS).map(t => ({ value: t, label: t })) },
          { name: 'targetFactionId', label: '目標勢力', options: enemies.map(f => ({ value: f.id, label: f.name })) },
          { name: 'targetRetainerId', label: '目標家臣（刺探忠誠/離間/籠絡/暗殺）',
            options: [{ value: '', label: '（無）' }, ...g.retainers.filter(r => r.factionId !== g.playerFactionId)
              .map(r => ({ value: r.id, label: `${r.name}（${r.rank}）` }))] }] },
        { id: 'probe_impression', label: '探查家臣印象（忍者刺探自家家臣忠誠）', fields: [
          { name: 'ninjaId', label: '忍者', options: i.ninjas.map(n => ({ value: n.id, label: `${n.name}（${D.levelGrade(n.level)}）` })) },
          { name: 'targetRetainerId', label: '自家家臣',
            options: g.retainers.filter(r => r.factionId === g.playerFactionId && r.rank !== '大名')
              .map(r => ({ value: r.id, label: `${r.name}（${r.rank}）` })) }] },
        { id: 'report', label: '情報彙報', fields: [] },
        { id: 'counter', label: '設置防諜網（耗金200）', fields: [] },
        { id: 'agency', label: '升級忍者里（耗金500）', fields: [] },
        { id: 'hire', label: '雇用浪人忍者（耗金300，一次性）', fields: [] }],
      note: '刺探情報有假情報機率；任務需回合數，期間忍者不可再派遣。' }; },
  action(g, id, body) { const i = ensure(g); const f = g.factions.find(x => x.id === g.playerFactionId);
    if (id === 'report') return { success:true, implemented:true, message:`忍者里${D.levelGrade(i.agencyLevel||1)}，防諜${D.levelGrade((i.counterLevel||0)+1)}` };
    if (id === 'dispatch') return dispatch(g, { ...body, targetRetainerId: body.targetRetainerId || null });
    if (id === 'probe_impression') {
      const ninja = i.ninjas.find(n => n.id === body.ninjaId);
      if (!ninja) return fail('找不到忍者');
      if (!ninja.available) return fail(`${ninja.name}任務中，不可探查`);
      const r = intrigue.revealLoyalty(g, body.targetRetainerId, ninja.level);
      return { success: r.success, implemented: true,
        message: r.success ? `探查家臣印象：${r.message}` : r.message }; }
    if (id === 'counter') { if (f.gold < 200) return fail('金錢不足');
      f.gold -= 200; i.counterIntelLevel++; return { success: true, implemented: true,
        message: `防諜網強化，警戒${D.levelGrade(i.counterIntelLevel+1)}` }; }
    if (id === 'agency') { if (f.gold < 500) return fail('金錢不足');
      f.gold -= 500; i.agencyLevel++;
      i.ninjas.forEach(n => { if (n.level < Math.min(5, 2 + i.agencyLevel)) n.level++; });
      return { success: true, implemented: true, message: `忍者里升為${D.levelGrade(i.agencyLevel)}，忍者本領提升` }; }
    if (id === 'hire') { if (f.gold < 300) return fail('金錢不足');
      f.gold -= 300; const n = { id: `ronin_ninja_${++i.seq}`, name: '浪人忍者', level: 4,
        specialization: '暗殺', available: true, exposed: false, oneTime: true };
      i.ninjas.push(n); return { success: true, implemented: true, message: '雇用高超浪人忍者（一次性）' }; }
    return fail('未知操作'); } };
