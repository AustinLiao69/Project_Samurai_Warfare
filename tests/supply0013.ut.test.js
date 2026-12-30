'use strict';
// F019 領國軍糧（0013/0014）：顯示目前總兵糧狀況（faction.militarySupply）。
const { test } = require('node:test'); const assert = require('node:assert');
const fs = require('node:fs'); const path = require('node:path');
const { buildScenario } = require('../core/scenario');
const territory = require('../modules/territory');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const player = g => g.factions.find(f => f.id === g.playerFactionId);

test('F019 軍糧頁顯示目前總兵糧與預估月收', () => {
  const g = buildScenario();
  const lines = territory.supplyLines(g);
  assert.ok(lines[0].includes(`目前總兵糧 ${player(g).militarySupply}`), lines.join('|'));
  assert.ok(lines.some(l => l.includes('預估月收軍糧')), lines.join('|'));
  assert.ok(!/NaN|undefined|owari_|unit_/.test(lines.join('\n')), lines.join('|'));
});

test('F019 購買／徵收後總兵糧同步更新', () => {
  const g = buildScenario(); const before = player(g).militarySupply;
  assert.ok(territory.action(g, 'buy_supply', { amount: 100 }).success);
  assert.ok(territory.supplyLines(g)[0].includes(`目前總兵糧 ${before + 100}`));
  assert.ok(territory.action(g, 'requisition', {}).success);
  assert.ok(territory.supplyLines(g)[0].includes(`目前總兵糧 ${before + 300}`));
});

test('F019 出兵中單位顯示預估月消耗與可支撐月數', () => {
  const g = buildScenario();
  g.military.units = [{ id: 'unit_x', kind: '家臣團', troops: 1000, status: '出兵中',
    commanderId: player(g).daimyoId, costShareHouse: 1, morale: 80 }];
  const lines = territory.supplyLines(g);
  assert.ok(lines.some(l => l.includes('出兵中 1 單位') && l.includes('1000 人')), lines.join('|'));
  assert.ok(lines.some(l => /預估月消耗軍糧 \d+/.test(l)), lines.join('|'));
  assert.ok(lines.some(l => l.includes('可支撐')), lines.join('|'));
});

test('F019 舊存檔缺 militarySupply 以 0 顯示；無出兵顯示無消耗', () => {
  const g = buildScenario(); delete player(g).militarySupply; g.military.units = [];
  const lines = territory.supplyLines(g);
  assert.ok(lines[0].includes('目前總兵糧 0'), lines.join('|'));
  assert.ok(lines.some(l => l.includes('目前無出兵消耗')), lines.join('|'));
});

test('F019 入口接線：領國軍糧面板帶總兵糧清單（非空 lines）', () => {
  const idx = read('index.js');
  assert.ok(idx.includes('supplyLines'), 'territory_supply 須用 supplyLines');
});
