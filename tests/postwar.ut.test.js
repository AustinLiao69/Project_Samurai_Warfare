'use strict';
const { test } = require('node:test'); const assert = require('node:assert');
const { buildScenario } = require('../core/scenario');
const military = require('../modules/military');
const postwar = require('../modules/postwar');
function conquered() { const g = buildScenario();
  const dep = military.deploy(g, { commanderId: 'oda_nobunaga', costShareHouse: 1 });
  military.battle(g, { unitId: dep.unit.id, targetType: 'district', targetId: 'mikawa_nukata' });
  return g; }
test('0009 公式：初始忠誠與不滿度', () => {
  assert.equal(postwar.initialLoyalty(2, '封地'), 55);
  assert.equal(postwar.dissatisfaction(10, 500, 1000), 5);
});
test('0009 沒收統治衝擊→整團收編', () => {
  const g = conquered(); const id = g.pendingPostWar[0].id;
  assert.equal(postwar.decideTerritory(g, id, 'confiscate').nextStep, 2);
  const d = g.provinces.find(p=>p.id==='mikawa').castles[0].districts[0];
  assert.equal(d.loyalty, 50);
  assert.equal(postwar.decideCorps(g, id, 'whole').success, true);
  assert.equal(g.pendingPostWar.length, 0);
});
test('0009 投降保地無賞賜引發不滿，賞賜抵消', () => {
  const g = conquered(); const id = g.pendingPostWar[0].id;
  // 攻擊方改為柴田以觀察不滿（大名本人不計）
  g.pendingPostWar[0].attackerCommanderId = 'shibata_katsuie';
  assert.equal(postwar.decideTerritory(g, id, 'surrender').success, true);
  const cmd = g.retainers.find(r=>r.id==='shibata_katsuie');
  assert.ok(cmd.dissatisfaction > 0);
  assert.equal(postwar.grantReward(g, 'shibata_katsuie', '封地').success, true);
});
test('0009 統治衝擊恢復', () => {
  const g = conquered(); const id = g.pendingPostWar[0].id;
  postwar.decideTerritory(g, id, 'confiscate');
  for (let i = 0; i < 8; i++) postwar.recovery(g);
  const d = g.provinces.find(p=>p.id==='mikawa').castles[0].districts[0];
  assert.ok(d.loyalty >= 80 && !d.underShock);
});
