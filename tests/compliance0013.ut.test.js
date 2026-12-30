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
  assert.match(r.message, /民心變化/);
  assert.match(r.message, /忠誠變化/);
  assert.match(r.message, /情報變化/);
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
