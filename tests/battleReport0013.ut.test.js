'use strict';
// F029 戰報（0013/0014）：軍奉行下獨立戰報頁，戰報資訊自軍事面板移出。
const { test } = require('node:test'); const assert = require('node:assert');
const fs = require('node:fs'); const path = require('node:path');
const { buildScenario } = require('../core/scenario');
const military = require('../modules/military');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('F029 戰報空狀態：尚無戰鬥顯示空狀態文字', () => {
  const g = buildScenario();
  const p = military.battleReportPanel(g);
  assert.equal(p.title, '戰報');
  assert.ok(p.lines.some(l => l.includes('尚無戰報')), p.lines.join('|'));
  assert.deepEqual(p.actions, []);
});

test('F029 戰鬥寫入戰報紀錄欄位（0014 BattleRecord）', () => {
  const g = buildScenario();
  const dep = military.deploy(g, { commanderId: 'oda_nobunaga', costShareHouse: 1 });
  const r = military.battle(g, { unitId: dep.unit.id, targetType: 'district', targetId: 'mikawa_nukata' });
  assert.equal(r.success, true); assert.ok(r.message);
  assert.equal(g.military.battles.length, 1);
  const b = g.military.battles[0];
  assert.ok(b.id); assert.equal(b.turn, g.currentTurn);
  assert.equal(b.year, g.currentYear); assert.equal(b.month, g.currentMonth);
  assert.equal(b.commanderId, 'oda_nobunaga');
  assert.ok(b.targetName && !b.targetName.includes('_'));
  assert.equal(typeof b.losses, 'number');
  assert.ok(['優勢', '均勢', '劣勢'].includes(b.winRateLabel));
  assert.ok(g.military.battleSeq >= 1);
});

test('F029 戰報頁顯示戰果且不露英文 id，軍事面板不再顯示戰報', () => {
  const g = buildScenario();
  const dep = military.deploy(g, { commanderId: 'oda_nobunaga', costShareHouse: 1 });
  military.battle(g, { unitId: dep.unit.id, targetType: 'district', targetId: 'mikawa_nukata' });
  const report = military.battleReportPanel(g);
  const text = report.lines.join('\n');
  assert.match(text, /戰報|戰果/);
  assert.ok(!/unit_\d|mikawa|oda_nobunaga|NaN|undefined/.test(text), text);
  const mil = military.panel(g);
  assert.ok(!mil.lines.some(l => l.includes('戰前評定勝率')), mil.lines.join('|'));
});

test('F029 舊存檔戰報紀錄缺新欄位仍可顯示（遷移防呆）', () => {
  const g = buildScenario();
  g.military = { units: [], battles: [{ turn: 3, unitId: 'unit_9', targetType: 'district',
    targetId: 'mikawa_nukata', mode: 'field', captured: true, result: '野戰額田郡：勝利，佔領',
    layers: [], winRateLabel: '優勢' }], seq: 9 };
  const p = military.battleReportPanel(g);
  assert.ok(p.lines.some(l => l.includes('額田郡')));
  assert.ok(!p.lines.join('\n').includes('unit_9'));
  assert.equal(g.military.battleSeq, 1);
});

test('F029 入口接線：軍奉行下戰報按鈕、模組面板、頁面清單', () => {
  const app = read('public/app.js'); const idx = read('index.js');
  assert.ok(app.includes("addBtn('戰報'"), '軍奉行下須有戰報按鈕');
  assert.ok(app.includes("['battle_report', '戰報']"), 'MODULE_BUTTONS 須含戰報頁');
  assert.ok(app.includes("openModulePanel('battle_report')"));
  assert.ok(idx.includes('battle_report'), 'index MODULES 須含 battle_report');
  assert.ok(idx.includes('battleReportPanel'));
});
