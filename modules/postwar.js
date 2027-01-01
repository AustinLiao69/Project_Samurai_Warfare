'use strict';
// 處置模組（0009 v3.0 / SRS_0009 FR-PWS-001~006）：領地處置、家臣團處理、
// 不滿度、收編忠誠公式、統治衝擊恢復。
const intrigue = require('./intrigue');
const LABEL = '處置（0009）';
const fail = m => ({ success: false, implemented: true, message: m });
const REWARD_BONUS = { '封地': 15, '加官': 10, '金錢': 5, '寶物': 8 };
function pending(g) { g.pendingPostWar = g.pendingPostWar || []; return g.pendingPostWar; }
function initialLoyalty(enemyYears, reward) {
  return Math.max(0, Math.min(100, 50 - (enemyYears || 0) * 5 + (REWARD_BONUS[reward] || 0))); }
function dissatisfaction(base, corpsTroops, totalTroops) {
  return Math.round((base == null ? 10 : base) * (totalTroops ? corpsTroops / totalTroops : 1)); }
const NEGOTIATE_TERMS = { '保地歸附': '原領主保留領地歸附', '減封歸附': '原領主減封一半歸附，統治衝擊較小', '人質歸附': '原領主送人質歸附，忠誠較高', '賞賜歸附': '耗金300賞賜後歸附，功臣不滿抵消' };
function negotiate(g, pendingId, term) {
  const item = pending(g).find(p => p.id === pendingId);
  if (!item) return fail('找不到待處置的佔領領地（須先攻佔敵領地）');
  if (!NEGOTIATE_TERMS[term]) return fail(`投降條件須為 ${Object.keys(NEGOTIATE_TERMS).join('／')}`);
  const province = g.provinces.find(p => p.id === item.provinceId);
  item.negotiatedTerm = term;
  return { success: true, implemented: true, term, changes: `已向${province ? province.name : '佔領領地'}提出條件：${term}`,
    reportQuality: '取次回報：談判條件已送達', message: `投降談判：向${province ? province.name : '佔領領地'}提出「${term}」（${NEGOTIATE_TERMS[term]}），請以投降保地確認執行` };
}
function decideTerritory(g, pendingId, choice, opts) {
  opts = opts || {};
  const item = pending(g).find(p => p.id === pendingId);
  if (!item) return fail('找不到待處置的佔領領地（須先攻佔敵領地）');
  if (item.step && item.step !== 1) return fail('領地處置已決定，請進行家臣團處理');
  const province = g.provinces.find(p => p.id === item.provinceId);
  if (choice === 'confiscate') { // 沒收：統治衝擊
    item.step = 2; item.choice = choice;
    for (const c of province.castles) for (const d of c.districts) {
      d.garrison = Math.round(d.garrison * 0.5);
      d.output = Math.round(d.output * 0.5); d.loyalty = 50; d.underShock = true; }
    province.holderId = g.factions.find(f => f.id === g.playerFactionId).daimyoId;
    return { success: true, implemented: true, nextStep: 2,
      message: `沒收${province.name}，大名直轄；統治衝擊：兵力/年貢減半、民心降至50。請選擇家臣團處理` };
  }
  if (choice === 'surrender') { // 投降保地（含談判條件）
    const term = opts.term || item.negotiatedTerm || '保地歸附';
    if (!NEGOTIATE_TERMS[term]) return fail(`投降條件須為 ${Object.keys(NEGOTIATE_TERMS).join('／')}`);
    const pf = g.factions.find(f => f.id === g.playerFactionId);
    if (term === '賞賜歸附') { if (pf.gold < 300) return fail('金錢不足（賞賜歸附需300）'); pf.gold -= 300; opts.reward = opts.reward || '金錢'; }
    const lord = g.retainers.find(r => r.factionId === item.fromFactionId && r.rank === '大名');
    if (lord) { lord.factionId = g.playerFactionId; lord.rank = '家老';
      lord.superiorId = g.factions.find(f => f.id === g.playerFactionId).daimyoId;
      lord.loyaltyValue = Math.min(100, initialLoyalty(opts.enemyYears, opts.reward) + (term === '人質歸附' ? 10 : 0)); lord.knownLoyaltyLevel = null; }
    province.holderId = lord ? lord.id : province.holderId;
    if (term === '減封歸附') for (const c of province.castles) for (const d of c.districts) { d.output = Math.round(d.output * 0.75); d.loyalty = Math.max(0, d.loyalty - 5); }
    let note = '';
    if (!opts.reward) { // 不滿度
      const inc = dissatisfaction(10, item.attackerTroops, item.totalAttackerTroops);
      const cmd = g.retainers.find(r => r.id === item.attackerCommanderId);
      if (cmd && cmd.id !== (lord && lord.id)) {
        cmd.dissatisfaction = (cmd.dissatisfaction || 0) + inc;
        intrigue.applyLoyaltyDelta(g, cmd.id, -inc, '戰後不滿：投降保地未獲賞賜');
        note = `；攻擊方${cmd.name}不滿度 +${inc}，忠誠下降`; }
    }
    g.pendingPostWar = pending(g).filter(p => p.id !== pendingId);
    return { success: true, implemented: true,
      term, changes: `投降條件${term}成立${note}`, reportQuality: '取次回報：歸附完成', message: `原領主以「${term}」歸附，保留領地與家臣團結構${note}` };
  }
  return fail('領地處置須為 confiscate（沒收）或 surrender（投降保地）');
}
function decideCorps(g, pendingId, choice, opts) {
  opts = opts || {};
  const item = pending(g).find(p => p.id === pendingId);
  if (!item || item.step !== 2) return fail('須先完成沒收領地（Step 1）');
  const members = g.retainers.filter(r => r.factionId === item.fromFactionId);
  const daimyoId = g.factions.find(f => f.id === g.playerFactionId).daimyoId;
  const setLoyalty = r => { r.loyaltyValue = initialLoyalty(opts.enemyYears, opts.reward);
    r.knownLoyaltyLevel = null; };
  let message;
  if (choice === 'whole') {
    for (const r of members) { r.factionId = g.playerFactionId; setLoyalty(r);
      if (r.rank === '大名') { r.rank = '家老'; r.superiorId = daimyoId; } }
    message = `整團收編 ${members.length} 人，保留結構，初始忠誠偏低存在叛亂風險`;
  } else if (choice === 'selective') {
    const keep = new Set(opts.keepIds || members.slice(0, 1).map(r => r.id));
    for (const r of members) {
      if (keep.has(r.id)) { r.factionId = g.playerFactionId; r.rank = '直臣';
        r.superiorId = daimyoId; r.currentForces = 1000; setLoyalty(r); }
      else { r.rank = '浪人'; r.superiorId = null; r.currentForces = 0; g.roninPool = g.roninPool || [];
        g.roninPool.push(r.id); } }
    message = `分化收編：精選 ${keep.size} 人為直臣，其餘成浪人入浪人池`;
  } else if (choice === 'disband') {
    for (const r of members) { r.rank = '浪人'; r.superiorId = null; r.currentForces = 0;
      g.roninPool = g.roninPool || []; g.roninPool.push(r.id); }
    message = `全部解散 ${members.length} 人成浪人，消除叛亂源但損失戰力`;
  } else return fail('家臣團處理須為 whole/selective/disband');
  g.pendingPostWar = pending(g).filter(p => p.id !== pendingId);
  return { success: true, implemented: true, message };
}
function grantReward(g, retainerId, reward) { // FR-PWS-004b/c 抵消不滿
  const r = g.retainers.find(x => x.id === retainerId);
  if (!r) return fail('找不到家臣');
  const bonus = REWARD_BONUS[reward]; if (!bonus) return fail(`賞賜須為 ${Object.keys(REWARD_BONUS).join('／')}`);
  const offset = Math.min(r.dissatisfaction || 0, bonus);
  r.dissatisfaction = (r.dissatisfaction || 0) - offset;
  intrigue.applyLoyaltyDelta(g, retainerId, bonus, `戰後賞賜：${reward}`);
  return { success: true, implemented: true,
    message: `頒布${reward}予${r.name}，不滿度抵消 ${offset}，忠誠上升` };
}
function recovery(g) { // FR-PWS-006 統治衝擊恢復
  const notes = [];
  for (const p of g.provinces) for (const c of p.castles) for (const d of c.districts) {
    if (!d.underShock) continue;
    if ((d.taxRate || 0.3) > 0.4) { notes.push(`${d.name}年貢過高，恢復停止`); continue; }
    const holder = g.retainers.find(r => r.id === (d.holderId || p.holderId));
    const politics = holder && holder.eval ? holder.eval.politics : 50;
    const gain = 5 + (politics > 60 ? Math.round((politics - 60) * 0.02 * 5) : 0);
    d.loyalty = Math.min(100, d.loyalty + gain);
    if (d.loyalty >= 80) { d.underShock = false; d.output *= 2; d.garrison *= 2;
      notes.push(`${d.name}民心恢復，兵力與年貢恢復正常`); }
  }
  return { success: true, implemented: true,
    message: notes.length ? notes.join('；') : '統治恢復結算完成' };
}
module.exports = { label: LABEL, implemented: true, REWARD_BONUS, NEGOTIATE_TERMS, negotiate, initialLoyalty,
  dissatisfaction, decideTerritory, decideCorps, grantReward, recovery, pending,
  panel(g) { const list = pending(g);
    return { title: '處置', lines: list.length
      ? list.map(p => `佔領${(g.provinces.find(x => x.id === p.provinceId) || {}).name}（原屬${(g.factions.find(x=>x.id===p.fromFactionId)||{}).name||''}）${p.step === 2 ? '，待家臣團處理' : '，待領地處置'}`)
      : ['目前無待處置的佔領領地（攻佔敵郡/城後出現）。'],
      actions: [
        { id: 'territory', label: '第一步 領地處置', fields: [
          { name: 'pendingId', label: '待處置', options: list.map(p => ({ value: p.id, label: `佔領${(g.provinces.find(x=>x.id===p.provinceId)||{}).name||''}` })) },
          { name: 'choice', label: '方式', options: [
            { value: 'confiscate', label: '沒收領地' }, { value: 'surrender', label: '投降保地' }] },
          { name: 'term', label: '投降條件（投降保地時）', options: Object.keys(NEGOTIATE_TERMS).map(k => ({ value: k, label: k })) },
          { name: 'reward', label: '賞賜（投降保地時，可空）', options: [
            { value: '', label: '（無賞賜）' }, ...Object.keys(REWARD_BONUS).map(k => ({ value: k, label: k }))] }] },
        { id: 'negotiate', label: '投降條件談判', fields: [
          { name: 'pendingId', label: '待處置', options: list.map(p => ({ value: p.id, label: `佔領${(g.provinces.find(x=>x.id===p.provinceId)||{}).name||''}` })) },
          { name: 'term', label: '投降條件', options: Object.entries(NEGOTIATE_TERMS).map(([k, v]) => ({ value: k, label: `${k}（${v}）` })) }] },
        { id: 'corps', label: '第二步 家臣團處理', fields: [
          { name: 'pendingId', label: '待處置', options: list.map(p => ({ value: p.id, label: `佔領${(g.provinces.find(x=>x.id===p.provinceId)||{}).name||''}` })) },
          { name: 'choice', label: '方式', options: [
            { value: 'whole', label: '整團收編' }, { value: 'selective', label: '分化收編' },
            { value: 'disband', label: '全部解散' }] }] },
        { id: 'reward', label: '頒布賞賜抵消不滿', fields: [
          { name: 'retainerId', label: '家臣', options: g.retainers
            .filter(r => r.factionId === g.playerFactionId && r.rank !== '大名')
            .map(r => ({ value: r.id, label: `${r.name}（不滿 ${r.dissatisfaction || 0}）` })) },
          { name: 'reward', label: '賞賜', options: Object.keys(REWARD_BONUS).map(k => ({ value: k, label: k })) }] }],
      note: '沒收有統治衝擊（民心每月恢復）；投降保地無賞賜引發功臣不滿。' }; },
  action(g, id, body) {
    if (id === 'negotiate') return negotiate(g, body.pendingId, body.term);
    if (id === 'territory') return decideTerritory(g, body.pendingId, body.choice,
      { reward: body.reward || null, term: body.term || null });
    if (id === 'corps') return decideCorps(g, body.pendingId, body.choice, {});
    if (id === 'reward') return grantReward(g, body.retainerId, body.reward);
    return fail('未知操作'); } };
