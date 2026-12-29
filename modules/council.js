'use strict';
// 評議模組（0007 v1.1 / SRS_0007 FR-COU-001~012）：主動/自動觸發、四類議題、
// 表態生成、裁決忠誠影響、偏袒派系懲罰、情報行動密談室。
const intrigue = require('./intrigue');
const factionMod = require('./faction');
const LABEL = '評議（0007）';
const TOPICS = { '政務提案': '行政評議', '軍事計畫': '軍事評議', '人事任免': '特別評議', '情報行動': '情報行動' };
const OPINIONS = {
  '行政評議': { support: '內政乃立國之本，臣贊成推行。', oppose: '當前民力未復，恐難負擔，望殿下三思。' },
  '軍事評議': { support: '兵貴神速，臣願為先鋒。', oppose: '糧草不足，恐難長期作戰，望殿下三思。' },
  '特別評議': { support: '此乃安定家臣團之要，臣贊成。', oppose: '茲事體大，恐引起家臣團不安。' },
  '情報行動': { support: '知己知彼，忍者先行正是時候。', oppose: '敵方戒備森嚴，貿然行動恐暴露身分。' },
};
const fail = m => ({ success: false, implemented: true, message: m });
function ensure(g) { g.council = g.council || { pending: null, history: [], factionPower: {}, favor: { lineage: null, streak: 0 } };
  return g.council; }
function participants(g) {
  const holders = new Set();
  for (const p of g.provinces) { if (p.holderId) holders.add(p.holderId);
    for (const c of p.castles) { if (c.assignedRetainerId) holders.add(c.assignedRetainerId);
      for (const d of c.districts) if (d.holderId) holders.add(d.holderId); } }
  return g.retainers.filter(r => r.factionId === g.playerFactionId && r.rank !== '大名' &&
    (['宿老', '家老'].includes(r.rank) || holders.has(r.id)));
}
function stanceOf(r, category) { // FR-COU-005：派系/政務傾向/忠誠
  let score = 0;
  const warlike = r.eval && r.eval.military >= r.eval.politics;
  if (category === '軍事評議') score += warlike ? 2 : -2;
  if (category === '行政評議') score += warlike ? -1 : 2;
  if (r.lineage === '外樣' && category === '特別評議') score -= 1;
  if (r.lineage === '一門') score += 1;
  if ((r.loyaltyValue == null ? 60 : r.loyaltyValue) < 41) score -= 2;
  if (r.faction) { // 0010 派系欄位（若已建立）
    if (r.faction.governance === '武功派' && category === '軍事評議') score += 2;
    if (r.faction.governance === '文治派' && category === '軍事評議') score -= 2;
  }
  return score > 0 ? '贊成' : score < 0 ? '反對' : '中立';
}
function openCouncil(g, topic) {
  const category = TOPICS[topic] || topic || '行政評議';
  if (!OPINIONS[category]) return fail(`議題須為 ${Object.keys(TOPICS).join('／')}`);
  const c = ensure(g);
  const members = participants(g).map(r => { const stance = stanceOf(r, category);
    const pool = OPINIONS[category];
    return { retainerId: r.id, name: r.name, rank: r.rank, lineage: r.lineage, stance,
      opinion: `${r.rank}・${r.name}：「${stance === '反對' ? pool.oppose : stance === '贊成' ? pool.support : '臣靜觀其變，遵從殿下裁決。'}」（${stance}）` }; });
  c.pending = { topic: topic || category, category, members, turn: g.currentTurn };
  const counts = { 贊成: 0, 反對: 0, 中立: 0 }; members.forEach(m => counts[m.stance]++);
  return { success: true, implemented: true, category, members, counts,
    secretRoom: category === '情報行動',
    message: category === '情報行動'
      ? '密談室：忍者首領入席，請至情報面板指派任務（0008）'
      : `${category}召開：贊成 ${counts.贊成}、反對 ${counts.反對}、中立 ${counts.中立}，請大名裁決` };
}
function decide(g, decision) { // FR-COU-008/009/010/011
  const c = ensure(g); if (!c.pending) return fail('目前沒有待裁決的評議');
  if (!['execute', 'veto'].includes(decision)) return fail('裁決須為 execute（執行）或 veto（否決）');
  const { members, category, topic } = c.pending;
  const counts = { 贊成: 0, 反對: 0, 中立: 0 }; members.forEach(m => counts[m.stance]++);
  const majoritySupport = counts.贊成 >= counts.反對;
  const deltas = [];
  for (const m of members) {
    let delta = 0;
    if (decision === 'execute' && m.stance === '反對' && !majoritySupport) delta = -12;
    else if (decision === 'execute' && m.stance === '贊成') delta = 8;
    else if (decision === 'veto' && m.stance === '贊成' && majoritySupport) delta = -12;
    else if (decision === 'veto' && m.stance === '反對') delta = 8;
    const member = g.retainers.find(r => r.id === m.retainerId);
    delta += factionMod.councilModifier(member || {}, category, decision); // FR-FAC-012
    if (delta) deltas.push({ retainerId: m.retainerId, delta, reason: `評議裁決：${topic}` });
    c.factionPower[m.lineage] = (c.factionPower[m.lineage] || 0) +
      ((decision === 'execute') === (m.stance === '贊成') && m.stance !== '中立' ? 1 : 0);
  }
  intrigue.applyBatchDeltas(g, deltas);
  // 偏袒檢查：連續3次裁決與同一系譜多數立場一致
  const byLineage = {};
  members.forEach(m => { byLineage[m.lineage] = byLineage[m.lineage] || { s: 0, o: 0 };
    if (m.stance === '贊成') byLineage[m.lineage].s++; if (m.stance === '反對') byLineage[m.lineage].o++; });
  const favored = Object.keys(byLineage).find(l =>
    (decision === 'execute' && byLineage[l].s > byLineage[l].o) ||
    (decision === 'veto' && byLineage[l].o > byLineage[l].s));
  let favorNote = '';
  if (favored && favored === c.favor.lineage) c.favor.streak++;
  else { c.favor = { lineage: favored || null, streak: favored ? 1 : 0 }; }
  if (c.favor.streak >= 3) {
    const others = g.retainers.filter(r => r.factionId === g.playerFactionId &&
      r.rank !== '大名' && r.lineage !== favored);
    intrigue.applyBatchDeltas(g, others.map(r => ({ retainerId: r.id, delta: -15, reason: '連續偏袒同一派系' })));
    favorNote = `；連續偏袒${favored}派，其他派系集體忠誠下降`;
    c.favor.streak = 0;
  }
  c.history.push({ turn: g.currentTurn, topic, category, decision, counts });
  c.pending = null;
  return { success: true, implemented: true,
    message: `${category}裁決：${decision === 'execute' ? '執行' : '否決'}（贊成${counts.贊成}/反對${counts.反對}）${favorNote}` };
}
function autoTrigger(g, action) { // FR-COU-002
  const map = { tax_change_large: '行政評議', new_castle: '行政評議', declare_war: '外交評議',
    alliance: '外交評議', peace: '外交評議', marriage: '外交評議',
    deploy_large: '軍事評議', appoint_commander: '軍事評議',
    heir: '特別評議', grant_castle: '特別評議', national_law: '特別評議' };
  const category = map[action];
  if (!category) return { triggered: false, message: '小規模行為不觸發評議' };
  return { triggered: true, category, message: `自動觸發${category}` };
}
function checkAutoTrigger(g) {
  const c = ensure(g);
  return { success: true, implemented: true,
    message: c.pending ? `有待裁決評議：${c.pending.category}` : '無待裁決評議' };
}
module.exports = { label: LABEL, implemented: true, TOPICS, openCouncil, decide, autoTrigger,
  checkAutoTrigger, participants,
  panel(g) { const c = ensure(g);
    return { title: '評議・評定會議',
      lines: c.pending ? c.pending.members.map(m => m.opinion)
        : ['目前無進行中的評議，選擇議題召開。',
           ...c.history.slice(-5).map(h => `第${h.turn}回合 ${h.category}「${h.topic}」裁決：${h.decision === 'execute' ? '執行' : '否決'}`)],
      actions: [
        { id: 'open', label: '召開評定會議', fields: [{ name: 'topic', label: '議題',
          options: Object.keys(TOPICS).map(t => ({ value: t, label: t })) }] },
        ...(c.pending ? [{ id: 'decide', label: '大名裁決', fields: [{ name: 'decision', label: '裁決',
          options: [{ value: 'execute', label: '執行' }, { value: 'veto', label: '否決' }] }] }] : [])],
      note: '裁決影響忠誠；情報行動進入密談室（0008 指派忍者）。' }; },
  action(g, id, body) {
    if (id === 'open') return openCouncil(g, body.topic);
    if (id === 'decide') return decide(g, body.decision);
    return fail('未知操作'); } };
