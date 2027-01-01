'use strict';
// 0013 完全遵守補齊：視察二選一彈窗、戰前勝率計算、成長紀錄寫入、loading
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildScenario } = require('../core/scenario');
const politics = require('../modules/politics');
const military = require('../modules/military');
const evaluation = require('../modules/evaluation');

test('0013 F009 視察先跳事件二選一，未裁決不結算', () => {
  const g = buildScenario('oda');
  const district = g.provinces[0].castles[0].districts[0];
  const before = { loyalty: district.loyalty, gold: g.factions[0].gold };
  const companion = g.retainers.find(r => r.factionId === 'oda' && r.rank !== '大名');
  const r = politics.inspect(g, district.id, { companionId: companion.id });
  assert.equal(r.success, true);
  assert.equal(r.needsChoice, true);
  assert.equal(r.choices.length, 2);
  assert.ok(r.event.name && r.message.includes('請裁決'));
  assert.equal(district.loyalty, before.loyalty);
  assert.equal(g.factions[0].gold, before.gold);
  assert.ok(g.politics.pendingInspection);
});

test('0013 F009 視察裁決後結算，結果含民心/忠誠/情報三欄', () => {
  const g = buildScenario('oda');
  const district = g.provinces[0].castles[0].districts[0];
  const companion = g.retainers.find(r => r.factionId === 'oda' && r.rank !== '大名');
  const preview = politics.inspect(g, district.id, { companionId: companion.id });
  const r = politics.inspect(g, district.id,
    { companionId: companion.id, choice: preview.choices[0].label });
  assert.equal(r.success, true);
  assert.equal(r.needsChoice, false);
  assert.equal(r.choice, preview.choices[0].label);
  assert.ok('morale' in r.changes && 'loyalty' in r.changes && 'intel' in r.changes);
  assert.match(r.message, /民心(上升|下降|不變)/);
  assert.match(r.message, /忠誠(上升|下降|不變)/);
  assert.match(r.message, /情報(上升|下降|不變)/);
  assert.equal(g.politics.pendingInspection, null);
  assert.equal(g.politics.inspections, 1);
});

test('0013 F009 視察二選一彈窗前端接線', () => {
  const app = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8');
  assert.ok(app.includes("item.id === 'inspect_territory'"));
  assert.ok(app.includes('needsChoice'));
  assert.ok(app.includes('res.choices.map'));
  assert.ok(app.includes('choice: c.label'));
});

test('0013 F013 戰前勝率依兵力計算為文字分級', () => {
  assert.equal(military.winRateLabel(1000, 100), '優勢');
  assert.equal(military.winRateLabel(500, 500), '均勢');
  assert.equal(military.winRateLabel(100, 1000), '劣勢');
  const g = buildScenario('oda');
  const dep = military.deploy(g, { commanderId: 'oda_nobunaga', costShareHouse: 1 });
  const r = military.estimateBattle(g,
    { unitId: dep.unit.id, targetType: 'district', targetId: 'mikawa_nukata', mode: 'field' });
  assert.equal(r.success, true);
  assert.ok(['優勢', '均勢', '劣勢'].includes(r.winRateLabel));
  assert.match(r.message, /戰前評定：攻擊.+勝率(優勢|均勢|劣勢)/);
  assert.ok(!/\d+%/.test(r.message), '勝率只顯示文字，不露百分比');
  const panel = military.panel(g);
  assert.ok(panel.actions.some(a => a.id === 'estimate'));
  const viaAction = military.action(g, 'estimate',
    { unitId: dep.unit.id, target: 'district:mikawa_nukata', mode: 'field' });
  assert.equal(viaAction.winRateLabel, r.winRateLabel);
});

test('0013 F013 戰鬥結果含戰前評定勝率', () => {
  const g = buildScenario('oda');
  const dep = military.deploy(g, { commanderId: 'oda_nobunaga', costShareHouse: 1 });
  const r = military.battle(g,
    { unitId: dep.unit.id, targetType: 'district', targetId: 'mikawa_nukata' });
  assert.match(r.message, /戰前評定勝率(優勢|均勢|劣勢)/);
  assert.ok(g.military.battles[0].winRateLabel);
});

test('0013 F022 成長紀錄寫入：行動與評價升級都留紀錄', () => {
  const g = buildScenario('oda');
  const r = g.retainers.find(x => x.id === 'kinoshita_tokichiro');
  r.eval.military = 30; delete r.growth;
  for (let i = 0; i < 5; i++) evaluation.recordAction(g, r.id, 'military', i < 3);
  assert.ok(Array.isArray(r.growth) && r.growth.length >= 5);
  assert.ok(r.growth.some(x => x.includes('軍事成功')));
  assert.ok(r.growth.some(x => x.includes('軍事失敗')));
  assert.ok(r.growth.some(x => x.includes('嶄露頭角')), '升級敘事也寫入成長紀錄');
  const panel = evaluation.panel(g);
  assert.ok(panel.lines.some(l => l.includes(r.name) && l.includes('成長紀錄：') && !l.endsWith('無')));
});

test('0013 共用流程 loading：API 執行中顯示、完成或失敗都關閉', () => {
  const app = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '../public/style.css'), 'utf8');
  assert.ok(app.includes('function showLoading()'));
  assert.ok(app.includes('function hideLoading()'));
  assert.ok(app.includes('showLoading();'));
  assert.ok(app.includes('finally { hideLoading(); }'));
  assert.ok(app.includes('loadingCount'));
  assert.ok(css.includes('#loading'));
  assert.ok(css.includes('.loading-spinner'));
});

const territory = require('../modules/territory');
const faction = require('../modules/faction');
const diplomacy = require('../modules/diplomacy');
function fixture() {
  return { currentTurn: 3, playerFactionId: 'oda',
    factions: [{ id: 'oda', name: '織田家', gold: 3000, militarySupply: 0, daimyoId: 'nobu' },
      { id: 'ima', name: '今川家', gold: 1000, daimyoId: 'yoshi' }],
    retainers: [
      { id: 'nobu', name: '織田信長', rank: '大名', factionId: 'oda', lineage: '一門', loyaltyValue: 100, eval: { military: 90, strategy: 80, politics: 80, charisma: 90 } },
      { id: 'a', name: '甲', rank: '家老', factionId: 'oda', lineage: '譜代', superiorId: 'nobu', loyaltyValue: 60, currentForces: 2000, eval: { military: 80, strategy: 70, politics: 75, charisma: 100 } },
      { id: 'b', name: '乙', rank: '直臣', factionId: 'oda', lineage: '外樣', superiorId: 'a', loyaltyValue: 60, currentForces: 1000, eval: { military: 50, strategy: 50, politics: 50, charisma: 25 } },
      { id: 'yoshi', name: '今川義元', rank: '大名', factionId: 'ima', eval: { military: 60, politics: 60, charisma: 60 } }],
    provinces: [
      { id: 'owari', name: '尾張', factionId: 'oda', holderId: 'nobu', castles: [{ id: 'c1', name: '清洲城', level: 2, districts: [
        { id: 'd1', name: '愛知郡', type: '農業', output: 100, loyalty: 50, garrison: 100, facilities: [] },
        { id: 'd2', name: '春日井郡', type: '商業', output: 100, loyalty: 50, garrison: 100, facilities: [] }] }] },
      { id: 'suruga', name: '駿河', factionId: 'ima', holderId: 'yoshi', castles: [{ id: 'c2', name: '駿府城', level: 2, districts: [
        { id: 'd3', name: '安倍郡', type: '農業', output: 100, loyalty: 50, garrison: 100, facilities: [] }] }] }] };
}

test('0013 F010 儀式主持人魅力與規模影響成本/效果，UI 有主持人規模確認', () => {
  const rs = politics.ceremony(fixture(), '慶賀', { hostId: 'b', scale: '小' });
  const rb = politics.ceremony(fixture(), '慶賀', { hostId: 'a', scale: '大' });
  assert.ok(rb.cost > rs.cost && rb.moraleDelta > rs.moraleDelta);
  assert.ok(rb.message.includes('主持人甲') && rb.message.includes('規模大'));
  const app = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8');
  assert.ok(app.includes('polHost') && app.includes('polScale') && app.includes('儀式結果'));
});

test('0013 成長寫入觸發點：視察/儀式/使者', () => {
  const x = fixture();
  const first = politics.inspect(x, 'd1', { companionId: 'a' });
  politics.inspect(x, 'd1', { companionId: 'a', choice: first.choices[0].label });
  assert.ok(x.retainers[1].growth.some(s => s.includes('政治')));
  politics.ceremony(x, '茶會', { hostId: 'a', scale: '中' });
  assert.ok(x.retainers[1].growth.some(s => s.includes('魅力')));
  diplomacy.act(x, 'envoy', { factionId: 'ima', envoyId: 'b' });
  assert.ok(x.retainers[2].growth.some(s => s.includes('魅力')));
});

test('0013 F013 勝率含副將與路線', () => {
  const x = fixture();
  x.military = { units: [{ id: 'u1', kind: '家臣團', troops: 3000, commanderId: 'a', viceId: 'b', route: '迂迴', morale: 80, status: '出兵中' }], battles: [], seq: 1 };
  const r = military.estimateBattle(x, { unitId: 'u1', targetType: 'district', targetId: 'd3', mode: 'field' });
  assert.ok(r.message.includes('副將乙') && r.message.includes('路線迂迴') && !r.message.includes('%'));
});

test('0013 F019 運輸路線損耗與同郡拒絕', () => {
  const t = territory.panel(fixture()).actions.find(a => a.id === 'transport');
  assert.ok(t.fields.some(f => f.name === 'route') && t.fields.some(f => f.name === 'fromDistrictId'));
  const water = territory.action(fixture(), 'transport', { amount: 100, route: '水路', fromDistrictId: 'd1', toDistrictId: 'd2' });
  const land = territory.action(fixture(), 'transport', { amount: 100, route: '陸路', fromDistrictId: 'd1', toDistrictId: 'd2' });
  const mountain = territory.action(fixture(), 'transport', { amount: 100, route: '山路', fromDistrictId: 'd1', toDistrictId: 'd2' });
  assert.ok(water.loss < land.loss && land.loss < mountain.loss);
  assert.ok(water.message.includes('水路') && water.message.includes('愛知郡'));
  assert.equal(territory.action(fixture(), 'transport', { amount: 100, fromDistrictId: 'd1', toDistrictId: 'd1' }).success, false);
});

test('0013 F021 派系會談結果：本派升他派降文字分級', () => {
  const x = fixture(); faction.ensureAll(x);
  const leader = x.retainers[1].faction.leader;
  const before = x.retainers[1].loyaltyValue;
  const r = faction.action(x, 'meeting', { leaderFaction: leader });
  assert.equal(r.success, true);
  assert.ok(r.members >= 1 && r.message.includes('忠誠上升') && !/\d/.test(r.message));
  assert.ok(x.retainers[1].loyaltyValue > before);
  assert.equal(faction.action(fixture(), 'meeting', { leaderFaction: '不存在派' }).success, false);
});

test('0013 F018 使者魅力加成與拒絕大名/無使者', () => {
  const rh = diplomacy.act(fixture(), 'envoy', { factionId: 'ima', envoyId: 'a' });
  const rl = diplomacy.act(fixture(), 'envoy', { factionId: 'ima', envoyId: 'b' });
  assert.ok(rh.bonus > rl.bonus);
  assert.ok(rh.message.includes('使者甲') && /關係.+轉為/.test(rh.message) && !/\d/.test(rh.message));
  assert.equal(diplomacy.act(fixture(), 'envoy', { factionId: 'ima', envoyId: 'nobu' }).success, false);
  assert.equal(diplomacy.act(fixture(), 'envoy', { factionId: 'ima' }).success, false);
});
