'use strict';
const test = require('node:test'); const assert = require('node:assert');
const fs = require('fs'); const path = require('path');
const { GameState } = require('../core/gameState');
const scenario = require('../core/scenario');
function game() { const g = new GameState(); g.startGame(scenario.buildScenario()); return g; }
test('地方地圖顯示代官且不外洩原始欄位', () => {
  const g = game(); const p = g.data.provinces.find(x => x.factionId === g.data.playerFactionId);
  const d = p.castles[0].districts[0]; const r = g.data.retainers.find(x => x.rank !== '大名');
  d.daikanId = r.id;
  const local = g.provinceDetail(p.id); const ld = local.castles[0].districts[0];
  assert.strictEqual(ld.daikanName, r.name);
  for (const k of ['taxRate','rebellionRisk','daikanId','holderId','loyalty','output']) assert.ok(!(k in ld), k);
  assert.ok(!/\d/.test(ld.outputLabel));
});
test('敵方地方地圖情報遮蔽', () => {
  const g = game(); const p = g.data.provinces.find(x => x.factionId !== g.data.playerFactionId);
  const local = g.provinceDetail(p.id); const ld = local.castles[0].districts[0];
  assert.strictEqual(ld.outputLabel, '不明'); assert.strictEqual(ld.garrisonLabel, '不明');
  assert.strictEqual(ld.facilitiesLabel, '不明');
});
test('retainerName 查不到不露 id', () => { assert.ok(!/oda|_/.test(game().retainerName('oda_unknown'))); });
test('地圖 UI 有三模式切換入口且無城數/Lv/忠誠數字', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.js'), 'utf8');
  assert.ok(app.includes('mapModeSwitch')); assert.ok(!app.includes('castleCount'));
  assert.ok(!app.includes('Lv${')); assert.ok(!app.includes('<th>忠誠度</th>'));
});
test('0013/0014/0015 登記地圖模式與欄位', () => {
  const root = path.join(__dirname, '..', '00.Documentation', '0030.SPECs');
  const d13 = fs.readFileSync(path.join(root, '0013. 功能清單與連接表.md'), 'utf8');
  const d14 = fs.readFileSync(path.join(root, '0014. 資料Schema.md'), 'utf8');
  const d15 = fs.readFileSync(path.join(root, '0015. 頁面清單.md'), 'utf8');
  for (const s of ['外交形勢圖','分封圖','謠言','代官','情報遮蔽']) assert.ok(d13.includes(s), s);
  for (const s of ['factionId','provinceId','scouted','direction','mapMode','localProvinceId']) assert.ok(d14.includes(s), s);
  assert.ok(d15.includes('切換地圖模式'));
});
