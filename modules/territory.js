'use strict';
// 領國模組（0005 v1.1 / SRS_0005 FR-TER-001~014）：令制國→城→郡、年貢、設施升級、知行、收入結算。
const intrigue = require('./intrigue');
const politics = require('./politics');
const LABEL = '領國';
const D = require('../core/display');
const FACILITIES = {
  agriculture: { label: '農業', names: ['村落', '農村', '農莊'], costs: [0, 100, 300], months: [0, 1, 2] },
  commerce: { label: '商業', names: ['市集', '商街', '行會'], costs: [0, 120, 360], months: [0, 1, 2] },
  military: { label: '軍事', names: ['駐屯地', '兵營', '軍陣營'], costs: [0, 150, 400], months: [0, 1, 2] },
};
const TYPE_FACILITY = { '農業': 'agriculture', '商業': 'commerce', '軍事': 'military' };
const fail = m => ({ success: false, implemented: true, message: m });
function eachDistrict(g, fn) { for (const p of g.provinces) for (const c of p.castles)
  for (const d of c.districts) fn(d, c, p); }
function findDistrict(g, id) { let out = null; eachDistrict(g, (d, c, p) => {
  if (d.id === id) out = { district: d, castle: c, province: p }; }); return out; }
function ensureDistrict(d) {
  if (!Array.isArray(d.facilities)) d.facilities = [];
  if (d.loyalty == null) d.loyalty = 50;
  if (d.output == null) d.output = 0;
  if (d.garrison == null) d.garrison = 0;
  if (d.rebellionRisk == null) d.rebellionRisk = 0;
  if (d.taxRate == null) d.taxRate = 0.3;
  if (d.highTaxTurns == null) d.highTaxTurns = 0;
  if (!d.facilityLevels) { d.facilityLevels = { agriculture: 1, commerce: 1, military: 1 };
    const key = TYPE_FACILITY[d.type]; if (key && d.facilities.length) d.facilityLevels[key] = Math.min(3, 1 + d.facilities.length - 1); }
  if (!d.construction) d.construction = null;
  if (d.holderId === undefined) d.holderId = null;
  return d;
}
function kokudaka(d) { return districtOutput(d) * 100; } // 石高（衍生：產出×100石，0014登記不另存）
function districtOutput(d) { ensureDistrict(d);
  const key = TYPE_FACILITY[d.type]; const lv = key ? d.facilityLevels[key] : 1;
  return Math.round(d.output * (1 + (lv - 1) * 0.5)); }
function setTaxRate(g, districtId, rate) {
  const found = findDistrict(g, districtId); if (!found) return fail('找不到該郡');
  if (found.province.factionId !== g.playerFactionId) return fail('只能設定自家領地的年貢');
  rate = ({'輕徭':0.15,'寬鬆':0.2,'適中':0.3,'沉重':0.4,'苛重':0.5})[rate] ?? Number(rate); if (!(rate >= 0.1 && rate <= 0.5)) return fail('請選擇年貢輕重');
  ensureDistrict(found.district);
  const deltaPct = Math.abs(rate - found.district.taxRate) * 100;
  found.district.taxRate = rate;
  return { success: true, implemented: true, councilTrigger: deltaPct >= 10,
    message: `${found.district.name}年貢設為${D.taxGrade(rate)}${deltaPct >= 10 ? '（變動甚大，應觸發行政評議）' : ''}` };
}
function upgradeFacility(g, districtId, category) {
  const found = findDistrict(g, districtId); if (!found) return fail('找不到該郡');
  if (found.province.factionId !== g.playerFactionId) return fail('只能升級自家領地設施');
  const spec = FACILITIES[category]; if (!spec) return fail('請選擇設施類別');
  const d = ensureDistrict(found.district);
  if (d.construction) return fail(`${d.name}已有設施建造中`);
  const lv = d.facilityLevels[category];
  if (lv >= 3) return fail(`${spec.label}設施已最高級（${spec.names[2]}）`);
  const cost = spec.costs[lv], months = spec.months[lv];
  const faction = g.factions.find(f => f.id === g.playerFactionId);
  if (faction.gold < cost) return fail(`金錢不足（需 ${cost}，現有 ${faction.gold}）`);
  faction.gold -= cost;
  d.construction = { category, toLevel: lv + 1, monthsLeft: months };
  return { success: true, implemented: true,
    message: `${d.name}${spec.names[lv - 1]}→${spec.names[lv]} 建造開始（耗金 ${cost}，期間舊設施運作）` };
}
function collectAll(g) { // FR-TER-004~007,009：月結算、建造進度、忠誠/叛亂風險
  const faction = g.factions.find(f => f.id === g.playerFactionId);
  let gold = 0, supply = 0; const notes = [];
  eachDistrict(g, (d, c, p) => { ensureDistrict(d);
    if (d.construction) { d.construction.monthsLeft -= 1;
      if (d.construction.monthsLeft <= 0) { d.facilityLevels[d.construction.category] = d.construction.toLevel;
        notes.push(`${d.name}${FACILITIES[d.construction.category].names[d.construction.toLevel - 1]}完工`);
        d.construction = null; } }
    if (p.factionId !== g.playerFactionId) return;
    const amount = Math.floor(districtOutput(d) * d.taxRate); // 超出產量保護：比例上限50%<產量
    if (d.type === '軍事') supply += amount; else gold += amount;
    if (d.taxRate > 0.3) { d.highTaxTurns += 1;
      const delta = Math.max(-5, -Math.round((d.taxRate - 0.3) * 50));
      d.loyalty = Math.max(0, d.loyalty + delta);
      const risk = Math.round((d.taxRate / 0.5) * d.highTaxTurns * 10); // 叛亂風險%（骨架係數）
      d.rebellionRisk = risk;
      if (risk >= 100 && !d.rebelled) { d.rebelled = true; g.events = g.events || [];
        g.events.push({ type: 'district_rebellion', turn: g.currentTurn, districtId: d.id,
          message: `${d.name}因高年貢叛亂！` }); notes.push(`${d.name}叛亂`); }
    } else { d.highTaxTurns = 0; d.rebellionRisk = 0; d.loyalty = Math.min(100, d.loyalty + 1); }
  });
  faction.gold += gold; faction.militarySupply += supply;
  return { success: true, implemented: true, gold, supply,
    message: `年貢結算：金 +${gold}、軍糧 +${supply}${notes.length ? '；' + notes.join('、') : ''}` };
}
function grantTerritory(g, territoryId, retainerId) { // FR-TER-012：郡或城知行
  const r = g.retainers.find(x => x.id === retainerId);
  if (!r || r.factionId !== g.playerFactionId) return fail('請選擇自家家臣');
  let target = null, kind = null;
  eachDistrict(g, (d, c, p) => { if (d.id === territoryId && p.factionId === g.playerFactionId) { target = d; kind = '郡'; }
    if (c.id === territoryId && p.factionId === g.playerFactionId) { target = c; kind = '城'; } });
  if (!target) return fail('找不到自家郡／城');
  target.holderId = retainerId; r.territoryIds = r.territoryIds || [];
  if (!r.territoryIds.includes(territoryId)) r.territoryIds.push(territoryId);
  intrigue.applyLoyaltyDelta(g, retainerId, 15, '授予知行');
  const koku = kind === '郡' ? kokudaka(target) : null; return { success: true, implemented: true, kokudaka: koku, changes: `${target.name}知行持有人改為${r.name}，忠誠上升`, reportQuality: '筆頭家老回報：知行授予完成', message: `授予${r.name}${target.name}（${kind}${koku ? '，' + D.kokudakaGrade(koku) : ''}）知行，忠誠上升` };
}
function revokeTerritory(g, territoryId) { // FR-TER-013
  let target = null; eachDistrict(g, (d, c) => {
    if (d.id === territoryId) target = d; if (c.id === territoryId) target = c; });
  if (!target || !target.holderId) return fail('該領地無知行持有者');
  const holder = target.holderId; target.holderId = null;
  const r = g.retainers.find(x => x.id === holder);
  if (r) r.territoryIds = (r.territoryIds || []).filter(t => t !== territoryId);
  intrigue.applyLoyaltyDelta(g, holder, -20, '撤回知行');
  return { success: true, implemented: true, message: `撤回${target.name}知行，持有者忠誠下降` };
}
function financeLines(g) { const own = ownDistricts(g);
  if (!own.length) return ['尚無自家郡，無年貢可顯示'];
  let gold = 0, supply = 0;
  const rows = own.map(({ d, c }) => { const out = districtOutput(d);
    const amt = Math.floor(out * d.taxRate);
    if (d.type === '軍事') supply += amt; else gold += amt;
    return `${c.name}・${d.name}（${d.type}郡）年貢${D.taxGrade(d.taxRate)}、產出${D.outputGrade(out)}、預估月收 ${d.type === '軍事' ? '軍糧' : '金'} ${amt}`; });
  return [`各郡年貢預估月收：金 ${gold}、軍糧 ${supply}`, ...rows]; }
function supplyLines(g) { // F019 領國軍糧：目前總兵糧狀況（0013/0014 faction.militarySupply）
  const f = g.factions.find(x => x.id === g.playerFactionId) || {};
  const total = f.militarySupply || 0;
  const own = ownDistricts(g);
  const monthlyIncome = own.filter(({ d }) => d.type === '軍事')
    .reduce((a, { d }) => a + Math.floor(districtOutput(d) * d.taxRate), 0);
  const units = ((g.military && g.military.units) || [])
    .filter(u => u.status === '出兵中' && (!u.factionId || u.factionId === g.playerFactionId));
  const troops = units.reduce((a, u) => a + (u.troops || 0), 0);
  // 預估月消耗與 military.upkeep 結算公式一致（主將政治、本家分擔比例）
  const monthlyCost = units.reduce((a, u) => {
    const cmd = g.retainers.find(r => r.id === u.commanderId);
    const politics = cmd && cmd.eval ? cmd.eval.politics : 50;
    return a + Math.round((u.troops || 0) / 10 * (1.2 - politics / 200) *
      (u.costShareHouse == null ? 1 : u.costShareHouse)); }, 0);
  const net = monthlyIncome - monthlyCost;
  const lines = [`目前總兵糧 ${total}（金 ${f.gold || 0}）`,
    `預估月收軍糧 ${monthlyIncome}`];
  if (!units.length) lines.push('目前無出兵消耗，兵糧只增不減');
  else {
    lines.push(`出兵中兵力共 ${troops} 人，預估月消耗軍糧 ${monthlyCost}`);
    lines.push(`每月淨增減 ${net >= 0 ? '+' : ''}${net}` +
      (monthlyCost > monthlyIncome
        ? `，現有兵糧支撐${D.grade(Math.floor(total / (monthlyCost - monthlyIncome)), [2,4,7], ['不久','數月','頗久','長久'])}`
        : '，月收足以支撐出兵消耗'));
    if (total <= 0) lines.push('警告：兵糧已耗盡，出兵單位將自動撤退、士氣崩潰');
  }
  return lines; }
function ownDistricts(g) { const out = []; eachDistrict(g, (d, c, p) => {
  if (p.factionId === g.playerFactionId) out.push({ d: ensureDistrict(d), c, p }); }); return out; }
module.exports = { label: LABEL, implemented: true, FACILITIES, findDistrict, districtOutput,
  setTaxRate, upgradeFacility, kokudaka, collectAll, grantTerritory, revokeTerritory, ownDistricts, ensureDistrict, financeLines, supplyLines,
  governDistrict(g, districtId, params) { params = params || {};
    if (params.action === 'set_tax') return setTaxRate(g, districtId, params.rate);
    if (params.action === 'upgrade') return upgradeFacility(g, districtId, params.category);
    return { success: true, implemented: true, message: '治理郡城：請於領國面板操作',
      districts: ownDistricts(g).map(({ d }) => ({ id: d.id, name: d.name, type: d.type,
        output: districtOutput(d), taxRate: d.taxRate, loyalty: d.loyalty })) }; },
  panel(g) { const own = ownDistricts(g);
    const dOpts = own.map(({ d, c }) => ({ value: d.id, label: `${c.name}・${d.name}` }));
    return { title: '領國・郡城治理', lines: own.map(({ d, c }) =>
      `${c.name}（${D.castleGrade(c.level)}，城兵上限 ${c.level * 500} 人）・${d.name}（${d.type}郡）產出${D.outputGrade(districtOutput(d))}、年貢${D.taxGrade(d.taxRate)}、民心${D.moraleGrade(d.loyalty)}` +
      `、設施 農${D.facilityGrade(d.facilityLevels.agriculture)}／商${D.facilityGrade(d.facilityLevels.commerce)}／軍${D.facilityGrade(d.facilityLevels.military)}` +
      `${d.construction ? '、建造中' : ''}${d.holderId ? '、知行：' + (g.retainers.find(r=>r.id===d.holderId)||{}).name : ''}、代官：${d.daikanId ? (g.retainers.find(r=>r.id===d.daikanId)||{}).name : '大眾臉文官'}`),
      actions: [
        { id: 'set_tax', label: '設定年貢率', fields: [
          { name: 'districtId', label: '郡', options: dOpts },
          { name: 'rate', label: '年貢輕重', options: ['輕徭','寬鬆','適中','沉重','苛重'].map(x=>({value:x,label:x})) }] },
        { id: 'upgrade', label: '設施升級', fields: [
          { name: 'districtId', label: '郡', options: dOpts },
          { name: 'category', label: '類別', options: Object.entries(FACILITIES).map(([k, v]) => ({ value: k, label: v.label })) }] },
        { id: 'grant', label: '授予知行（郡）', fields: [
          { name: 'territoryId', label: '郡（知行大小／現持有人）', options: own.map(({ d, c }) => ({ value: d.id, label: `${c.name}・${d.name}（${D.kokudakaGrade(kokudaka(d))}，現持有人${d.holderId ? (g.retainers.find(r=>r.id===d.holderId)||{}).name : '無'}）` })) },
          { name: 'retainerId', label: '家臣', options: g.retainers.filter(r => r.factionId === g.playerFactionId && r.rank !== '大名')
            .map(r => ({ value: r.id, label: `${r.name}（${r.rank}）` })) }] },
        { id: 'pacify', label: '安撫民心（耗金100）', fields: [{ name: 'districtId', label: '郡', options: dOpts }] },
        { id: 'assign_daikan', label: '更換代官', fields: [
          { name: 'districtId', label: '郡', options: dOpts },
          { name: 'retainerId', label: '家臣', options: g.retainers.filter(r => r.factionId === g.playerFactionId && r.rank !== '大名')
            .map(r => ({ value: r.id, label: `${r.name}（${r.rank}）` })) }] },
        { id: 'dismiss_daikan', label: '解除代官', fields: [
          { name: 'districtId', label: '郡（現任代官）', options: own.map(({ d, c }) => ({ value: d.id,
            label: `${c.name}・${d.name}（代官：${d.daikanId ? (g.retainers.find(r=>r.id===d.daikanId)||{}).name : '無代官'}）` })) }] },
        { id: 'policy', label: '郡政方針', fields: [{ name: 'districtId', label: '郡', options: dOpts },
          { name: 'policy', label: '方針', options: ['農業','商業','軍事','民心'].map(x=>({value:x,label:x})) }] },
        { id: 'project', label: '長期工程（治水/開墾/築城）', fields: [{ name: 'districtId', label: '郡', options: dOpts },
          { name: 'kind', label: '工程', options: ['治水','開墾','築城'].map(x=>({value:x,label:x})) }] },
        { id: 'lawsuit', label: '訴訟裁決', fields: [{ name: 'districtId', label: '郡', options: dOpts },
          { name: 'verdict', label: '裁決', options: ['偏袒農民','偏袒商人','公正裁決'].map(x=>({value:x,label:x})) }] },
        { id: 'market', label: '市場/關所管理', fields: [{ name: 'districtId', label: '郡', options: dOpts },
          { name: 'kind', label: '措施', options: ['開設市場','廢止關所','設置關所'].map(x=>({value:x,label:x})) }] },
        { id: 'temple', label: '寺社保護', fields: [{ name: 'districtId', label: '郡', options: dOpts }] },
        { id: 'survey', label: '檢地', fields: [{ name: 'districtId', label: '郡', options: dOpts }] },
        { id: 'daikan_review', label: '代官考核', fields: [{ name: 'districtId', label: '郡', options: dOpts }] },
        { id: 'loan', label: '借貸（商人）', fields: [{ name: 'amount', label: '金額', type: 'number', value: 500 }] },
        { id: 'mint', label: '鑄錢', fields: [] },
        { id: 'buy_supply', label: '購買軍糧', fields: [{ name: 'amount', label: '數量', type: 'number', value: 100 }] },
        { id: 'transport', label: '運輸軍糧（路線損耗）', fields: [{ name: 'fromDistrictId', label: '出發郡', options: dOpts }, { name: 'toDistrictId', label: '抵達郡', options: dOpts }, { name: 'route', label: '運輸路線', options: [{value:'陸路',label:'陸路（損耗一成）'},{value:'水路',label:'水路（損耗半成）'},{value:'山路',label:'山路（損耗兩成）'}] }, { name: 'amount', label: '數量', type: 'number', value: 100 }] },
        { id: 'requisition', label: '徵收軍糧（民心下降）', fields: [] },
        { id: 'budget', label: '預算分配', fields: [{name:'focus',label:'預算重點',options:['軍事優先','內政優先','外交優先','均衡'].map(x=>({value:x,label:x}))}] },
        { id: 'abolish_law', label: '廢止法令', fields: [
          { name: 'law', label: '法令', options: Object.keys(politics.LAWS).map(k => ({ value: k, label: `${politics.LAWS[k].category}・${k}${(g.politics && g.politics.laws || []).includes(k) ? '（已施行）' : '（未施行）'}` })) }] },
        { id: 'revoke', label: '撤回知行（郡）', fields: [
          { name: 'territoryId', label: '郡（知行大小／現持有人）', options: own.map(({ d, c }) => ({ value: d.id, label: `${c.name}・${d.name}（${D.kokudakaGrade(kokudaka(d))}，現持有人${d.holderId ? (g.retainers.find(r=>r.id===d.holderId)||{}).name : '無'}）` })) }] }],
      note: '年貢每月結算；高年貢降民心並累積叛亂風險；設施升級需建造月數。' }; },
  action(g, id, body) {
    if (id === 'set_tax') return setTaxRate(g, body.districtId, body.rate);
    if (id === 'upgrade') return upgradeFacility(g, body.districtId, body.category);
    if (id === 'grant') return grantTerritory(g, body.territoryId, body.retainerId);
    if(id==='transport'){const f=g.factions.find(x=>x.id===g.playerFactionId); const amt=Math.max(0,Number(body.amount)||100); const route=body.route||'陸路'; const rate=route==='水路'?0.05:route==='山路'?0.2:0.1; const loss=Math.round(amt*rate); const from=ownDistricts(g).find(({d})=>d.id===body.fromDistrictId); const to=ownDistricts(g).find(({d})=>d.id===body.toDistrictId); if((body.fromDistrictId&&!from)||(body.toDistrictId&&!to)) return fail('運輸路線郡不存在'); if(from&&to&&from.d.id===to.d.id) return fail('出發郡與抵達郡不可相同'); f.militarySupply=(f.militarySupply||0)+amt-loss; return {success:true,implemented:true,route,loss,message:`經${route}${from?'由'+from.d.name:''}${to?'至'+to.d.name:''}運輸軍糧${amt}，損耗${loss}，實得${amt-loss}`};} if(id==='requisition'){const f=g.factions.find(x=>x.id===g.playerFactionId); f.militarySupply=(f.militarySupply||0)+200; ownDistricts(g).forEach(({d})=>d.loyalty=Math.max(0,(d.loyalty||50)-5)); return {success:true,implemented:true,message:'徵收軍糧200，民心下降'};} if(id==='budget'){const map={'軍事優先':{military:60,internal:25,diplomacy:15},'內政優先':{military:25,internal:60,diplomacy:15},'外交優先':{military:25,internal:25,diplomacy:50},'均衡':{military:40,internal:40,diplomacy:20}}; const b=map[body.focus]||(body.military!=null?{military:Number(body.military),internal:Number(body.internal),diplomacy:Number(body.diplomacy)}:null); if(!b||Object.values(b).some(v=>!(v>=0))||b.military+b.internal+b.diplomacy!==100) return fail('請選擇預算重點'); const f=g.factions.find(x=>x.id===g.playerFactionId); f.budget=b; return {success:true,implemented:true,message:`預算已分配：${body.focus||'自訂重點'}`};} if(id==='abolish_law'){return require('./politics').abolishLaw(g, body.law||body.name);} if (id === 'buy_supply') { const amt=Math.max(0,Number(body.amount)||0); const f=g.factions.find(x=>x.id===g.playerFactionId);
      if (f.gold<amt) return fail('金不足'); f.gold-=amt; f.militarySupply=(f.militarySupply||0)+amt;
      return {success:true,implemented:true,message:`購買軍糧 ${amt}，金剩 ${f.gold}`} ; }
    if (id === 'revoke') return revokeTerritory(g, body.territoryId);
    if (id === 'pacify') { const f=g.factions.find(x=>x.id===g.playerFactionId);
      const found=ownDistricts(g).find(({d})=>d.id===body.districtId); if(!found) return fail('找不到郡');
      if (f.gold<100) return fail('金不足'); f.gold-=100; found.d.loyalty=Math.min(100,found.d.loyalty+10);
      return {success:true,implemented:true,message:`安撫${found.d.name}，民心${D.moraleGrade(found.d.loyalty)}`} ; }
    if(id==='dismiss_daikan'){const found=ownDistricts(g).find(({d})=>d.id===body.districtId); if(!found) return fail('找不到郡'); if(!found.d.daikanId) return fail(`${found.d.name}無代官，無須解除`); const former=g.retainers.find(r=>r.id===found.d.daikanId); found.d.daikanId=null; return {success:true,implemented:true,message:`解除${found.d.name}代官${former?former.name:''}，改由大眾臉文官代理`};} if (id === 'assign_daikan') { const found=ownDistricts(g).find(({d})=>d.id===body.districtId);
      if(!found) return fail('找不到郡');
      const dup=ownDistricts(g).find(({d})=>d.id!==body.districtId && d.daikanId===body.retainerId);
      if (dup) return fail(`該家臣已是${dup.d.name}代官，不能重複`);
      const rr=g.retainers.find(x=>x.id===body.retainerId); if(rr&&rr.rank==='大名') return fail('大名不能當代官'); if(found.d.daikanId) return fail('該郡已有代官，請先解除再任命'); found.d.daikanId=body.retainerId;
      const r=g.retainers.find(x=>x.id===body.retainerId);
      return {success:true,implemented:true,message:`任命${r?r.name:''}為${found.d.name}代官`} ; }
    if (['policy','project','lawsuit','market','temple','survey','daikan_review'].includes(id)) {
      const found=ownDistricts(g).find(({d})=>d.id===body.districtId); if(!found) return fail('找不到郡');
      const d=found.d; const f=g.factions.find(x=>x.id===g.playerFactionId);
      const daikan=d.daikanId?g.retainers.find(x=>x.id===d.daikanId):null;
      const ability=daikan?((daikan.eval&&daikan.eval.politics)||50):40;
      if (id==='policy') { d.policy=body.policy; return {success:true,implemented:true,message:`${d.name}方針：${body.policy}（代官${daikan?daikan.name:'大眾臉文官'}執行）`}; }
      if (id==='project') { if(f.gold<200) return fail('金不足'); f.gold-=200; d.project={kind:body.kind,progress:Math.round(ability/2)};
        return {success:true,implemented:true,message:`${d.name}${body.kind}開工，進度${D.progressGrade(d.project.progress)}`}; }
      if (id==='lawsuit') { d.loyalty=Math.min(100,d.loyalty+(body.verdict==='公正裁決'?5:2));
        return {success:true,implemented:true,message:`${d.name}訴訟：${body.verdict}，民心${D.moraleGrade(d.loyalty)}`}; }
      if (id==='market') { if(body.kind==='開設市場'){f.gold+=100;} if(body.kind==='廢止關所'){d.loyalty=Math.min(100,d.loyalty+5);}
        if(body.kind==='設置關所'){f.gold+=150; d.loyalty=Math.max(0,d.loyalty-5);}
        return {success:true,implemented:true,message:`${d.name}${body.kind}完成，金${f.gold}，民心${D.moraleGrade(d.loyalty)}`}; }
      if (id==='temple') { if(f.gold<50) return fail('金不足'); f.gold-=50; d.loyalty=Math.min(100,d.loyalty+8); d.ikkiRisk=0;
        return {success:true,implemented:true,message:`保護${d.name}寺社，民心${D.moraleGrade(d.loyalty)}，一揆風險清除`}; }
      if (id==='survey') { d.survey=(d.survey||0)+25; return {success:true,implemented:true,message:`${d.name}檢地${D.progressGrade(d.survey)}`}; }
      if (id==='daikan_review') { const q=ability>=70?'優秀':ability>=50?'普通':'待加強';
        return {success:true,implemented:true,message:`${d.name}代官${daikan?daikan.name:'大眾臉文官'}考核：${q}`}; }
    }
    if (id==='loan') { const f=g.factions.find(x=>x.id===g.playerFactionId); const amt=Number(body.amount)||0;
      f.gold+=amt; f.debt=(f.debt||0)+Math.round(amt*1.2); return {success:true,implemented:true,message:`借貸${amt}，負債${f.debt}`}; }
    if (id==='mint') { const f=g.factions.find(x=>x.id===g.playerFactionId); f.gold+=300;
      return {success:true,implemented:true,message:`鑄錢完成，金${f.gold}（民心略降）`}; }
    return fail('未知操作'); } };
