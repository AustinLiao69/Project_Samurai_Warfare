'use strict';
// 派系思想模組（0010 v0.3 / SRS_0010 FR-FAC-001~012）：六維度派系、衝突矩陣、
// 首領派動態生成、繼承人派、偏袒影響、評議忠誠修正。
const intrigue = require('./intrigue');
const LABEL = '派系思想（0010）';
const DIMENSIONS = {
  origin: ['譜代派', '外樣派', '直臣派'], governance: ['武功派', '文治派'],
  leader: [], heir: ['世子派', '二子派', '養子派'],
  court: ['勤王派', '幕府派', '割據派'], seniority: ['老臣派', '新進派'],
};
const CONFLICTS = [['譜代派', '外樣派'], ['武功派', '文治派'], ['世子派', '二子派'],
  ['世子派', '養子派'], ['勤王派', '割據派'], ['老臣派', '新進派']];
const fail = m => ({ success: false, implemented: true, message: m });
function leaderName(g, r) { // FR-FAC-003/004：以直屬一級首領命名
  let cur = r;
  while (cur && cur.superiorId) { const sup = g.retainers.find(x => x.id === cur.superiorId);
    if (!sup) break;
    if (['宿老', '家老'].includes(sup.rank)) return `${sup.name.slice(0, 2)}派`;
    cur = sup; }
  return '本家派';
}
function assignFaction(g, r) {
  if (r.faction) return r.faction;
  const ev = r.eval || {};
  r.faction = {
    origin: r.lineage === '外樣' ? '外樣派' : (r.rank === '直臣' && r.lineage !== '一門' ? '直臣派' : '譜代派'),
    governance: (ev.military || 50) >= (ev.politics || 50) ? '武功派' : '文治派',
    leader: leaderName(g, r),
    heir: r.lineage === '外樣' ? '二子派' : '世子派',
    court: (ev.politics || 50) >= 75 ? '勤王派' : (ev.charisma || 50) >= 75 ? '幕府派' : '割據派',
    seniority: ['宿老', '家老', '屬臣'].includes(r.rank) ? '老臣派' : '新進派',
  };
  return r.faction;
}
function ensureAll(g) { g.retainers.filter(r => r.factionId === g.playerFactionId && r.rank !== '大名')
  .forEach(r => assignFaction(g, r)); }
function summary(g) { ensureAll(g); const out = {};
  for (const dim of Object.keys(DIMENSIONS)) { out[dim] = {};
    for (const r of g.retainers.filter(x => x.factionId === g.playerFactionId && x.rank !== '大名')) {
      const v = r.faction[dim]; out[dim][v] = (out[dim][v] || 0) + 1; } }
  return out; }
function generateHeirFactions(g, heirType) { // FR-FAC-007
  ensureAll(g);
  for (const r of g.retainers.filter(x => x.factionId === g.playerFactionId && x.rank !== '大名')) {
    if (r.lineage === '外樣') r.faction.heir = heirType === '養子' ? '養子派' : '二子派';
    else if (r.faction.seniority === '老臣派') r.faction.heir = '世子派'; }
  g.heirEvent = { type: heirType || '元服', turn: g.currentTurn };
  return { success: true, implemented: true,
    message: `繼承人${heirType || '元服'}，擁立派系生成：世子派/二子派/養子派立場分化` };
}
function favorLeaderFaction(g, leaderFaction) { // FR-FAC-006
  ensureAll(g); let hit = 0;
  for (const r of g.retainers.filter(x => x.factionId === g.playerFactionId && x.rank !== '大名')) {
    if (r.faction.leader === leaderFaction) intrigue.applyLoyaltyDelta(g, r.id, 8, '偏袒本派');
    else if (r.faction.leader !== '本家派') { intrigue.applyLoyaltyDelta(g, r.id, -8, '偏袒他派'); hit++; } }
  return { success: true, implemented: true,
    message: `偏袒${leaderFaction}，其他首領派 ${hit} 人忠誠下降` };
}
function councilModifier(r, category, decision) { // FR-FAC-012 ±5
  if (!r.faction) return 0;
  const war = r.faction.governance === '武功派';
  if (category === '軍事評議') return (decision === 'execute') === war ? 5 : -5;
  if (category === '行政評議') return (decision === 'execute') !== war ? 5 : -5;
  return 0;
}
function redistributeAfterLeaderLoss(g, leaderId) { // FR-FAC-005
  ensureAll(g); let n = 0;
  for (const r of g.retainers.filter(x => x.factionId === g.playerFactionId && x.rank !== '大名')) {
    if (r.superiorId === leaderId || (r.faction.leader && leaderId &&
        r.faction.leader.startsWith((g.retainers.find(x => x.id === leaderId) || {}).name?.slice(0, 2) || '∅'))) {
      r.faction.leader = '本家派'; n++; } }
  return { success: true, implemented: true, message: `首領失去地位，${n} 名成員重新分配傾向（本家派）` };
}
module.exports = { label: LABEL, implemented: true, DIMENSIONS, CONFLICTS, assignFaction,
  ensureAll, summary, generateHeirFactions, favorLeaderFaction, councilModifier,
  redistributeAfterLeaderLoss,
  panel(g) { const s = summary(g); const dimLabel = { origin: '出身', governance: '政務',
      leader: '首領', heir: '繼承人', court: '朝廷幕府', seniority: '年資' };
    return { title: '派系思想', lines: [
      ...Object.entries(s).map(([dim, counts]) =>
        `${dimLabel[dim]}：` + Object.entries(counts).map(([k, v]) => `${k} ${v}人`).join('、')),
      '主要衝突：' + CONFLICTS.map(c => c.join(' vs ')).join('；')],
      actions: [
        { id: 'heir', label: '繼承人事件（生成擁立派系）', fields: [{ name: 'heirType', label: '類型',
          options: [{ value: '元服', label: '子孫元服' }, { value: '養子', label: '收養養子' }] }] },
        { id: 'meeting', label: '首領會談', fields: [{ name: 'leaderFaction', label: '派系', options: Object.keys(s.leader).map(k => ({ value: k, label: k })) }] },
        { id: 'favor', label: '偏袒首領派', fields: [{ name: 'leaderFaction', label: '派系',
          options: Object.keys(s.leader).map(k => ({ value: k, label: k })) }] }],
      note: '每位武將六維度各選一派；派系影響評議表態與忠誠修正（±5）。' }; },
  action(g, id, body) {
    if (id === 'heir') return generateHeirFactions(g, body.heirType);
    if (id === 'favor') return favorLeaderFaction(g, body.leaderFaction);
    if (id === 'meeting') { ensureAll(g); const members=g.retainers.filter(x=>x.factionId===g.playerFactionId&&x.faction&&x.faction.leader===body.leaderFaction); if(!members.length) return fail('該派系無成員可會談'); members.forEach(r=>intrigue.applyLoyaltyDelta(g,r.id,3,'首領會談')); const others=g.retainers.filter(x=>x.factionId===g.playerFactionId&&x.rank!=='大名'&&x.faction&&x.faction.leader!==body.leaderFaction); others.forEach(r=>intrigue.applyLoyaltyDelta(g,r.id,-1,'首領會談他派不滿')); return {success:true,implemented:true,members:members.length,message:`與${body.leaderFaction}首領會談：本派${members.length}人忠誠+3，他派${others.length}人忠誠-1`}; }
    return fail('未知操作'); } };
