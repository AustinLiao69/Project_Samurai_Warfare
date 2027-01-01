'use strict';
// 謀略模組（0004 v1.0 / SRS_0004 FR-INT-001~013）：忠誠唯一屬性、文字分級、
// 情報遮蔽（過期分級）、獎賞、叛亂觸發。派系行為細則屬 0010，忍者屬 0008。
const LABEL = '謀略（0004）';
const LEVELS = [
  { min: 91, label: '臣服如山', desc: '眼神堅定，誓死追隨殿下。' },
  { min: 76, label: '忠心耿耿', desc: '神色恭敬，行事毫不遲疑。' },
  { min: 61, label: '表面恭敬', desc: '表面恭敬，心思難以看透。' },
  { min: 41, label: '意圖未明', desc: '言辭含糊，立場搖擺不定。' },
  { min: 21, label: '暗懷異志', desc: '面色陰沉，沉默不語。' },
  { min: 0, label: '潛在叛徒', desc: '目光閃爍，似在暗中策動什麼。' },
];
const REWARDS = { // 封賞 delta 依 FR-INT-004 +10~+25；費用為骨架平衡值
  '家寶': { delta: 20, cost: 500 }, '感謝狀': { delta: 10, cost: 50 },
  '賜字': { delta: 12, cost: 100 }, '改姓': { delta: 18, cost: 200 },
};
const clamp = v => Math.max(0, Math.min(100, Math.round(v)));
const levelOf = v => LEVELS.find(l => clamp(v) >= l.min);
const find = (g, id) => g.retainers.find(r => r.id === id) || null;
function ensure(r) {
  if (r.loyaltyValue == null) r.loyaltyValue = 60;
  if (!r.knownLoyaltyLevel) r.knownLoyaltyLevel = levelOf(r.loyaltyValue).label; // 初始顯示
  if (r.traitorTurns == null) r.traitorTurns = 0;
  return r;
}
function displayLoyalty(r) { ensure(r); const l = LEVELS.find(x => x.label === r.knownLoyaltyLevel) || LEVELS[3];
  return { level: l.label, description: `${r.name}${l.desc}` }; }
function applyLoyaltyDelta(g, id, delta, reason) {
  const r = find(g, id); if (!r) return { success: false, implemented: true, message: '找不到該家臣' };
  ensure(r); const before = levelOf(r.loyaltyValue).label;
  r.loyaltyValue = clamp(r.loyaltyValue + delta);
  return { success: true, implemented: true, retainerId: id, reason: reason || '',
    message: `${r.name}忠誠度${delta >= 0 ? '上升' : '下降'}（${before} → ${levelOf(r.loyaltyValue).label}，實際分級未探查前不顯示）` };
}
function applyBatchDeltas(g, deltas) { return deltas.map(d => applyLoyaltyDelta(g, d.retainerId, d.delta, d.reason)); }
// 探查揭露（0008 忍者呼叫）：普通忍者最多揭露「意圖未明」，Lv>=3 才揭露低忠誠（FR-INT-008）
function revealLoyalty(g, id, ninjaLevel) {
  const r = find(g, id); if (!r) return { success: false, implemented: true, message: '找不到該家臣' };
  ensure(r); let label = levelOf(r.loyaltyValue).label;
  if ((label === '暗懷異志' || label === '潛在叛徒') && (ninjaLevel || 1) < 3) label = '意圖未明';
  r.knownLoyaltyLevel = label; r.loyaltyKnownTurn = g.currentTurn;
  return { success: true, implemented: true, message: `探查得知${r.name}忠誠：${label}`, level: label };
}
function reward(g, retainerId, rewardType) {
  const spec = REWARDS[rewardType];
  if (!spec) return { success: false, implemented: true, message: `獎賞種類須為 ${Object.keys(REWARDS).join('／')}` };
  const r = find(g, retainerId); if (!r) return { success: false, implemented: true, message: '請選擇受賞家臣' };
  const faction = g.factions.find(f => f.id === g.playerFactionId);
  if (faction.gold < spec.cost) return { success: false, implemented: true, message: `金錢不足（需 ${spec.cost}，現有 ${faction.gold}）` };
  faction.gold -= spec.cost;
  r.merits = r.merits || []; r.merits.push(`第${g.currentTurn || 1}回合 獎賞：${rewardType}`); if (r.merits.length > 50) r.merits.shift();
  const res = applyLoyaltyDelta(g, retainerId, spec.delta, `獎賞：${rewardType}`);
  return { ...res, message: `賜${r.name}${rewardType}（耗金 ${spec.cost}），忠誠上升。` };
}
function assess(g) { // 評定忠誠：只顯示已知分級，不露數值（FR-INT-003/006）
  return g.retainers.filter(r => r.factionId === g.playerFactionId && r.rank !== '大名').map(r => ({
    id: r.id, name: r.name, rank: r.rank, ...displayLoyalty(r),
    knownTurn: r.loyaltyKnownTurn || null }));
}
const SEVERITY = { '宿老': '極嚴重', '家老': '嚴重', '部將': '中等', '侍大將': '中等' };
function checkRebellion(g) { // FR-INT-012/013：連續3回合潛在叛徒觸發叛變事件
  g.events = g.events || []; const triggered = [];
  for (const r of g.retainers.filter(x => x.factionId === g.playerFactionId && x.rank !== '大名')) {
    ensure(r);
    r.traitorTurns = r.loyaltyValue <= 20 ? r.traitorTurns + 1 : 0;
    if (r.traitorTurns >= 3 && !r.rebelled) {
      r.rebelled = true;
      const ev = { type: 'rebellion', turn: g.currentTurn, retainerId: r.id,
        severity: SEVERITY[r.rank] || '輕微',
        message: `${r.name}（${r.rank}）謀反！嚴重程度：${SEVERITY[r.rank] || '輕微'}（叛變後續處置待事件系統）` };
      g.events.push(ev); triggered.push(ev);
    }
  }
  return { success: true, implemented: true, triggered,
    message: triggered.length ? triggered.map(e => e.message).join('；') : '無叛變事件' };
}
module.exports = { label: LABEL, implemented: true, LEVELS, REWARDS, levelOf, displayLoyalty,
  applyLoyaltyDelta, applyBatchDeltas, revealLoyalty, reward, assess, checkRebellion, ensure,
  panel(g) { return { title: '謀略・忠誠評定', lines: assess(g).map(a =>
      `${a.name}（${a.rank}）：${a.level} — ${a.description}${a.knownTurn ? `（第${a.knownTurn}回合探查）` : '（未探查，初始印象）'}`),
    actions: ['sow','rumor','recruit'].map(id => ({ id, label: { sow: '離間', rumor: '流言', recruit: '招降' }[id], fields: [
      { name: 'responsibleId', label: '負責人', options: g.retainers.filter(r => r.factionId === g.playerFactionId && r.rank !== '大名').map(r => ({ value: r.id, label: `${r.name}（${r.rank}）` })) },
      { name: 'retainerId', label: '對象', options: g.retainers.filter(r => r.factionId !== g.playerFactionId).map(r => ({ value: r.id, label: r.name })) }] })).concat([ { id: 'reward', label: '獎賞家臣', fields: [
      { name: 'retainerId', label: '家臣', options: assess(g).map(a => ({ value: a.id, label: a.name })) },
      { name: 'rewardType', label: '獎賞', options: Object.keys(REWARDS).map(k => ({ value: k, label: `${k}（耗金${REWARDS[k].cost}）` })) }] }]),
     note: '謀略：離間／流言／招降（選負責人＋對象，負責人智謀影響效果）。忠誠只顯示文字分級；未探查時為過期資訊，低忠誠須高階忍者（0008）揭露。' }; },
  action(g, id, body) { if (id === 'reward') return reward(g, body.retainerId, body.rewardType); if(['sow','recruit','rumor'].includes(id)){
      const resp = g.retainers.find(x => x.id === body.responsibleId);
      if (!resp || resp.factionId !== g.playerFactionId) return { success: false, implemented: true, message: '請選擇自家負責家臣' };
      if (resp.rank === '大名') return { success: false, implemented: true, message: '大名不可擔任謀略負責人，請選家臣' };
      const r = g.retainers.find(x => x.id === body.retainerId);
      if (!r) return { success: false, implemented: true, message: '請選擇對象' };
      const delta = 3 + Math.round(((resp.eval || {}).strategy || 50) / 25);
      r.loyaltyValue = Math.max(0, (r.loyaltyValue == null ? 50 : r.loyaltyValue) - delta);
      const label = { sow: '離間', rumor: '流言', recruit: '招降' }[id];
      return { success: true, implemented: true, responsibleName: resp.name,
        changes: `${r.name}忠誠下降（負責人${resp.name}智謀影響）`,
        reportQuality: `${resp.name}回報：${label}已執行`,
        message: `${resp.name}負責${label}：${r.name}忠誠變化` }; }
    return { success: false, implemented: true, message: '未知操作' }; } };
