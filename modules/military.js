'use strict';
// 軍事模組（0006 v1.2 / SRS_0006 FR-MIL-001~021）：城兵/農兵、家臣團出兵、
// 軍糧士氣、野戰/圍城/攻城（多丸城門）、軍費分擔。戰棋地圖與地形未實作（明標）。
const retainer = require('./retainer');
const territory = require('./territory');
const intrigue = require('./intrigue');
const evaluation = require('./evaluation');
const LABEL = '軍事（0006）';
const MARU = ['城門區（外郭）', '三之丸', '二之丸', '一之丸', '本丸'];
const fail = m => ({ success: false, implemented: true, message: m });
function ensure(g) {
  g.military = g.military || { units: [], battles: [], seq: 0 };
  g.military.units = g.military.units || []; g.military.battles = g.military.battles || [];
  g.military.seq = g.military.seq || 0;
  // 戰報流水號（0014 BattleRecord.id）：舊存檔以既有戰報筆數補預設
  if (g.military.battleSeq == null) g.military.battleSeq = g.military.battles.length;
  // 舊存檔遷移：g.armies（地圖標示）併入 military.units 後刪除，軍勢只留單軌（0014）
  if (Array.isArray(g.armies)) {
    for (const a of g.armies) if (!g.military.units.some(u => u.id === a.id))
      g.military.units.push({ kind: '家臣團', status: '待命', morale: 80, ...a });
    delete g.armies;
  }
  for (const u of g.military.units) if (!u.factionId) u.factionId = g.playerFactionId;
  return g.military;
}
function player(g) { return g.factions.find(f => f.id === g.playerFactionId); }
// 單位顯示名（0013 F012/F013、0014 Unit）：農兵以召集郡命名（xx郡兵，如愛知郡兵），
// 家臣團以主將命名；unit.id（unit_N）只作內部鍵，畫面永不顯示。舊存檔缺欄位中文防呆。
function unitDisplayName(g, u) {
  if (!u) return '部隊';
  if (u.kind === '農兵') {
    const found = u.districtId ? territory.findDistrict(g, u.districtId) : null;
    if (found) return `${found.district.name}兵`;
    const prov = u.provinceId ? g.provinces.find(x => x.id === u.provinceId) : null;
    return prov ? `${prov.name}農民兵` : '農民兵';
  }
  const cmd = u.commanderId ? g.retainers.find(r => r.id === u.commanderId) : null;
  return cmd ? `${cmd.name}家臣團` : '家臣團';
}
function recruitPeasants(g, districtId) { // FR-MIL-001/003/006
  const found = territory.findDistrict(g, districtId);
  if (!found || found.province.factionId !== g.playerFactionId) return fail('請選擇自家郡召集');
  const d = territory.ensureDistrict(found.district);
  if (d.recruiting) return fail(`${d.name}農兵集結中`);
  const amount = 200 * d.facilityLevels.military + d.garrison; // 人口估算骨架：軍設施等級代替
  d.recruiting = true; d.agriculturePenalty = true; // 下一期農業收成下滑
  const m = ensure(g);
  const unit = { id: `unit_${++m.seq}`, kind: '農兵', troops: amount, districtId,
    factionId: g.playerFactionId, provinceId: found.province.id, scouted: true,
    status: '集結中', readyTurn: g.currentTurn + 1, morale: 60, commanderId: null };
  m.units.push(unit);
  return { success: true, implemented: true, unit,
    message: `${d.name}召集 ${amount} 人，集結需 1 個月（前3月自負軍糧），農業收成將下滑` };
}
function castleForcesCap(g) { let cap = 0;
  for (const p of g.provinces.filter(p => p.factionId === g.playerFactionId))
    for (const c of p.castles) cap += c.level * 500; return cap; } // FR-MIL-002
function deploy(g, { commanderId, viceId, route, costShareHouse }) { // FR-MIL-005/007/019/020/021
  const cmd = g.retainers.find(r => r.id === commanderId);
  if (!cmd || cmd.factionId !== g.playerFactionId) return fail('請指定自家主將（家臣團首領）');
  if (!['大名', '宿老', '家老', '部將', '侍大將'].includes(cmd.rank)) return fail('主將須為家臣團首領');
  const troops = retainer.groupTotalForces(g, commanderId);
  const total = retainer.calculateAllForces(g);
  const share = costShareHouse == null ? 1 : Math.max(0, Math.min(1, Number(costShareHouse)));
  const m = ensure(g);
  const home = g.provinces.find(p => p.factionId === g.playerFactionId);
  const unit = { id: `unit_${++m.seq}`, kind: '家臣團', troops, commanderId,
    factionId: g.playerFactionId, provinceId: home ? home.id : null, scouted: true,
    status: '出兵中', viceId: viceId||null, route: route||'直進', morale: 80, costShareHouse: share, deployedTurn: g.currentTurn };
  m.units.push(unit);
  if (share < 1) intrigue.applyLoyaltyDelta(g, commanderId,
    -Math.round((1 - share) * 10), '軍費由家臣團分擔');
  const councilTrigger = troops > total * 0.3;
  return { success: true, implemented: true, unit, councilTrigger,
    message: `${cmd.name}率家臣團 ${troops} 人出兵（本家軍費分擔 ${Math.round(share * 100)}%）` +
      (councilTrigger ? '；兵力超過本家總兵力30%，應觸發軍事評議（0007）' : '') };
}
function power(troops, evalMilitary, morale) {
  return troops * (0.5 + (evalMilitary || 50) / 100) * ((morale == null ? 80 : morale) / 100); }
function winRateLabel(atk, def) { const rate = atk + def > 0 ? atk / (atk + def) : 0;
  return rate >= 0.65 ? '優勢' : rate >= 0.45 ? '均勢' : '劣勢'; }
function findTarget(g, targetType, targetId) {
  let province = null, castle = null, district = null;
  for (const p of g.provinces) for (const c of p.castles) {
    if (targetType === 'castle' && c.id === targetId) { castle = c; province = p; }
    for (const d of c.districts) if (targetType === 'district' && d.id === targetId) {
      district = d; castle = c; province = p; } }
  return { province, castle, district }; }
function estimateBattle(g, { unitId, targetType, targetId, mode }) {
  const m = ensure(g); const unit = m.units.find(u => u.id === unitId);
  if (!unit) return fail('找不到出兵單位，請先出兵/召集');
  const { province, castle, district } = findTarget(g, targetType, targetId);
  if (!province) return fail('找不到攻擊目標');
  if (province.factionId === g.playerFactionId) return fail('不可攻擊自家領地');
  const cmd = g.retainers.find(r => r.id === unit.commanderId) ||
    g.retainers.find(r => r.id === player(g).daimyoId);
  const vice = g.retainers.find(r => r.id === unit.viceId);
  const enemy = g.retainers.find(r => r.id === province.holderId);
  const defenderEval = enemy && enemy.eval ? enemy.eval.military : 60;
  const defenderTroops = targetType === 'district' ? district.garrison
    : castle.level * 500 + castle.districts.reduce((sum, d) => sum + d.garrison, 0);
  const targetName = targetType === 'district' ? district.name : castle.name;
  let atk = power(unit.troops, cmd.eval && cmd.eval.military, unit.morale);
  if (vice) atk *= 1.05;
  let def = power(defenderTroops, defenderEval, 80) * (targetType === 'castle' ? 1.5 : 1);
  if (unit.route === '迂迴') def *= 0.95;
  if (targetType === 'castle' && mode === 'siege') def *= 0.8;
  const label = winRateLabel(atk, def);
  return { success: true, implemented: true, winRateLabel: label, targetName,
    message: `戰前評定：攻擊${targetName}勝率${label}（我軍 ${unit.troops} 人對守軍 ${defenderTroops} 人${vice ? '，副將' + vice.name + '助陣' : ''}${unit.route ? '，路線' + unit.route : ''}）` };
}
function battle(g, { unitId, targetType, targetId, mode }) { // FR-MIL-012~018
  const m = ensure(g); const unit = m.units.find(u => u.id === unitId);
  if (!unit) return fail('找不到出兵單位，請先出兵/召集');
  if (unit.status === '集結中') return fail('農兵集結中，尚不能投入戰鬥（FR-MIL-006）');
  const cmd = g.retainers.find(r => r.id === unit.commanderId) ||
    g.retainers.find(r => r.id === player(g).daimyoId);
  let defenderTroops, defenderEval = 60, targetName, province = null, castle = null, district = null;
  for (const p of g.provinces) for (const c of p.castles) {
    if (targetType === 'castle' && c.id === targetId) { castle = c; province = p; }
    for (const d of c.districts) if (targetType === 'district' && d.id === targetId) {
      district = d; castle = c; province = p; } }
  if (!province) return fail('找不到攻擊目標');
  if (province.factionId === g.playerFactionId) return fail('不可攻擊自家領地');
  const enemy = g.retainers.find(r => r.id === province.holderId);
  if (enemy && enemy.eval) defenderEval = enemy.eval.military;
  if (targetType === 'district') { targetName = district.name; defenderTroops = district.garrison; }
  else { targetName = castle.name;
    defenderTroops = castle.level * 500 + castle.districts.reduce((s, d) => s + d.garrison, 0); }
  const est = estimateBattle(g, { unitId, targetType, targetId, mode });
  const atk = power(unit.troops, cmd.eval && cmd.eval.military, unit.morale);
  const def = power(defenderTroops, defenderEval, 80) * (targetType === 'castle' ? 1.5 : 1);
  let result, captured = false, losses = 0; const layers = [];
  if (targetType === 'castle' && mode === 'siege') { // 圍城：自動消耗守方軍糧
    const drain = Math.round(200 * (0.5 + (cmd.eval.politics || 50) / 100));
    castle.siegeSupply = (castle.siegeSupply == null ? defenderTroops : castle.siegeSupply) - drain;
    unit.morale = Math.max(0, unit.morale - 5);
    captured = castle.siegeSupply <= 0;
    result = captured ? `${targetName}軍糧耗盡，開城投降` :
      `包圍${targetName}，守方軍糧剩 ${castle.siegeSupply}（每回合消耗 ${drain}）`;
  } else {
    if (targetType === 'castle') { // 攻城多丸推進
      let remaining = atk;
      for (const maru of MARU) { const gate = def / MARU.length;
        layers.push(`${maru}：${remaining > gate ? '突破城門' : '受阻於城門'}`);
        remaining -= gate; if (remaining <= 0) break; }
      captured = remaining > 0;
    } else captured = atk > def;
    const lossRate = Math.min(0.6, def / (atk + def) * 0.5);
    losses = Math.round(unit.troops * lossRate);
    unit.troops -= losses; unit.morale = Math.max(0, unit.morale - Math.round(lossRate * 40));
    result = `${targetType === 'castle' ? '攻城' : '野戰'}${targetName}：${captured ? '勝利，佔領' : '敗退'}，我軍損失 ${losses} 人，士氣 ${unit.morale}`;
    evaluation.recordAction(g, cmd.id, 'military', captured);
  }
  result = `戰前評定勝率${est.winRateLabel}。` + result;
  const record = { id: `battle_${++m.battleSeq}`, turn: g.currentTurn,
    year: g.currentYear, month: g.currentMonth, unitId, commanderId: cmd.id,
    targetType, targetId, targetName, mode: mode || 'field',
    captured, losses, moraleAfter: unit.morale, result, layers, winRateLabel: est.winRateLabel };
  m.battles.push(record); if (m.battles.length > 100) m.battles.splice(0, m.battles.length - 100);
  if (captured) { // 佔領 → 待處置（0009），先記錄不直接改領地歸屬細則
    g.pendingPostWar = g.pendingPostWar || [];
    g.pendingPostWar.push({ id: `pw_${g.pendingPostWar.length + 1}`, provinceId: province.id,
      castleId: castle.id, districtId: district ? district.id : null,
      fromFactionId: province.factionId, attackerCommanderId: cmd.id,
      attackerTroops: unit.troops, totalAttackerTroops: unit.troops, turn: g.currentTurn });
    province.factionId = g.playerFactionId; province.holderId = player(g).daimyoId;
    cmd.merits = cmd.merits || []; cmd.merits.push(`第${g.currentTurn}回合 戰功：佔領${targetName}`); if (cmd.merits.length > 50) cmd.merits.shift();
    result += '；已佔領，待處置（0009）';
  }
  return { success: true, implemented: true, captured, layers, message: result };
}
function upkeep(g) { // FR-MIL-008/009/011：軍糧消耗、士氣恢復、農兵集結完成
  const m = ensure(g); const f = player(g); const notes = [];
  for (const u of m.units) {
    if (u.status === '集結中' && g.currentTurn >= u.readyTurn) {
      u.status = '待命'; notes.push(`${unitDisplayName(g, u)} ${u.troops} 人集結完成`); }
    if (u.status === '出兵中') {
      const cmd = g.retainers.find(r => r.id === u.commanderId);
      const politics = cmd && cmd.eval ? cmd.eval.politics : 50;
      const cost = Math.round(u.troops / 10 * (1.2 - politics / 200) * (u.costShareHouse == null ? 1 : u.costShareHouse));
      f.militarySupply -= cost;
      const charisma = cmd && cmd.eval ? cmd.eval.charisma : 50;
      u.morale = Math.min(100, u.morale + Math.round(charisma / 20));
      if (f.militarySupply < 0) { f.militarySupply = 0; u.status = '撤退'; u.morale = Math.max(0, u.morale - 30);
        notes.push(`${cmd ? cmd.name : ''}軍糧耗盡，自動撤退，士氣崩潰`); }
    }
  }
  return { success: true, implemented: true,
    message: notes.length ? notes.join('；') : '軍事結算完成（軍糧/士氣）' };
}
function battleReportPanel(g) { // F029 戰報：軍奉行下獨立頁，戰報資訊自軍事面板移至此
  const m = ensure(g);
  const battles = [...m.battles].reverse(); // 最新在上
  if (!battles.length) return { title: '戰報', lines: ['尚無戰報：出兵作戰後，戰果會記錄在此。'],
    actions: [], note: '戰報由軍奉行彙整：每場戰鬥的回合、主將、目標、勝率評定、損失與結果。' };
  const wins = battles.filter(x => x.captured).length;
  const lines = [`戰報共 ${battles.length} 場（佔領 ${wins} 場）`];
  for (const b of battles) {
    const cmd = g.retainers.find(r => r.id === b.commanderId);
    const when = b.year != null && b.month != null ? `${b.year}年${b.month}月` : `第${b.turn}回合`;
    lines.push(`${when} 戰果：${b.result}`);
    const detail = [cmd ? `主將 ${cmd.name}` : null,
      b.targetName ? `目標 ${b.targetName}` : null,
      b.winRateLabel ? `戰前評定勝率${b.winRateLabel}` : null,
      b.losses != null ? `我軍損失 ${b.losses} 人` : null,
      b.captured ? '已佔領，待處置' : null].filter(Boolean).join('・');
    if (detail) lines.push(detail);
    if (b.layers && b.layers.length) lines.push(...b.layers);
  }
  return { title: '戰報', lines, actions: [],
    note: '戰報由軍奉行彙整，最新在上；佔領後至筆頭家老「處置」處理。' };
}
module.exports = { label: LABEL, implemented: true, MARU, recruitPeasants, deploy, battle, upkeep, estimateBattle, winRateLabel,
  castleForcesCap, ensure, battleReportPanel, unitDisplayName,
  panel(g) { const m = ensure(g);
    const leaders = g.retainers.filter(r => r.factionId === g.playerFactionId &&
      ['大名', '宿老', '家老', '部將', '侍大將'].includes(r.rank));
    const targets = [];
    for (const p of g.provinces.filter(p => p.factionId !== g.playerFactionId))
      for (const c of p.castles) { targets.push({ value: `castle:${c.id}`, label: `城：${p.name}・${c.name}` });
        for (const d of c.districts) targets.push({ value: `district:${d.id}`, label: `郡：${p.name}・${d.name}` }); }
    const retainerForces = retainer.calculateAllForces(g);
    const castleForces = territory.ownDistricts(g).reduce((a, { d }) => a + (d.garrison || 0), 0);
    const peasantForces = m.units.filter(u => u.kind === '農兵').reduce((a, u) => a + (u.troops || 0), 0);
    const totalForces = retainerForces + castleForces + peasantForces;
    return { title: '軍事', lines: [
      `全勢力兵力 ${totalForces}（家臣團 ${retainerForces}＋城兵 ${castleForces}＋農民兵 ${peasantForces}）`,
      `城兵上限合計 ${castleForcesCap(g)}（城等級×500）；軍糧 ${player(g).militarySupply}`,
      ...(m.units.length ? m.units.map(u => `${unitDisplayName(g, u)} ${u.troops}人 ${u.status} 士氣${u.morale}`) : ['尚無出兵單位']),
      '戰果紀錄請至軍奉行「戰報」查看。'],
      actions: [
        { id: 'recruit', label: '召集', fields: [{ name: 'districtId', label: '郡',
          options: territory.ownDistricts(g).map(({ d }) => ({ value: d.id, label: d.name })) }] },
        { id: 'deploy', label: '家臣團出兵', fields: [
          { name: 'commanderId', label: '主將', options: leaders.map(r => ({ value: r.id, label: `${r.name}（${r.rank}）` })) },
          { name: 'viceId', label: '副將', options: leaders.map(r => ({ value: r.id, label: r.name })) },
          { name: 'route', label: '進軍路線', options: [{value:'直進',label:'直進'},{value:'迂迴',label:'迂迴'}] },
          { name: 'costShareHouse', label: '本家軍費分擔比例（0–1）', type: 'number', value: 1 }] },
        { id: 'estimate', label: '戰前評定（文字勝率）', fields: [
          { name: 'unitId', label: '單位', options: m.units.map(u => ({ value: u.id, label: `${unitDisplayName(g, u)}${u.troops}人` })) },
          { name: 'target', label: '目標', options: targets },
          { name: 'mode', label: '方式', options: [{ value: 'field', label: '野戰/強攻' }, { value: 'siege', label: '圍城（僅城）' }] }] },
        { id: 'battle', label: '攻擊（野戰/圍城/攻城）', fields: [
          { name: 'unitId', label: '單位', options: m.units.map(u => ({ value: u.id, label: `${unitDisplayName(g, u)}${u.troops}人` })) },
          { name: 'target', label: '目標', options: targets },
          { name: 'mode', label: '方式', options: [{ value: 'field', label: '野戰/強攻' }, { value: 'siege', label: '圍城（僅城）' }] }] }],
      note: '戰前評定：依兵力、主副將能力、士氣、路線與城防計算，勝率以文字顯示（優勢／均勢／劣勢）。戰棋地圖、地形、特殊攻城兵未實作；佔領後待處置（0009）。' }; },
  action(g, id, body) {
    if (id === 'recruit') return recruitPeasants(g, body.districtId);
    if (id === 'deploy') return deploy(g, body);
    if (id === 'estimate') { const [targetType, targetId] = String(body.target || '').split(':');
      return estimateBattle(g, { unitId: body.unitId, targetType, targetId, mode: body.mode }); }
    if (id === 'battle') { const [targetType, targetId] = String(body.target || '').split(':');
      return battle(g, { unitId: body.unitId, targetType, targetId, mode: body.mode }); }
    return fail('未知操作'); } };
