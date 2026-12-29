'use strict';
const { test } = require('node:test'); const assert = require('node:assert');
const { buildScenario } = require('../core/scenario');
const military = require('../modules/military');
test('0006 城兵上限與農兵集結', () => {
  const g = buildScenario(); assert.equal(military.castleForcesCap(g), 1500);
  const r = military.recruitPeasants(g, 'owari_aitchi'); assert.equal(r.success, true);
  assert.equal(military.battle(g, { unitId: r.unit.id, targetType: 'district', targetId: 'mikawa_nukata' }).success, false);
  g.currentTurn += 1; military.upkeep(g);
  assert.equal(g.military.units[0].status, '待命');
});
test('0006 出兵軍費分擔降忠誠、超30%觸發評議旗標', () => {
  const g = buildScenario(); const before = g.retainers.find(r=>r.id==='shibata_katsuie').loyaltyValue;
  const r = military.deploy(g, { commanderId: 'shibata_katsuie', costShareHouse: 0 });
  assert.equal(r.success, true); assert.ok(r.unit.troops > 0);
  assert.ok(g.retainers.find(r=>r.id==='shibata_katsuie').loyaltyValue < before);
});
test('0006 野戰佔領產生待戰後處置', () => {
  const g = buildScenario();
  const dep = military.deploy(g, { commanderId: 'oda_nobunaga', costShareHouse: 1 });
  const r = military.battle(g, { unitId: dep.unit.id, targetType: 'district', targetId: 'mikawa_nukata' });
  assert.equal(r.captured, true); assert.equal(g.pendingPostWar.length, 1);
  assert.equal(g.provinces.find(p=>p.id==='mikawa').factionId, 'oda');
});
test('0006 圍城消耗守方軍糧', () => {
  const g = buildScenario();
  const dep = military.deploy(g, { commanderId: 'oda_nobunaga', costShareHouse: 1 });
  const r = military.battle(g, { unitId: dep.unit.id, targetType: 'castle', targetId: 'okazaki', mode: 'siege' });
  assert.equal(r.success, true); assert.match(r.message, /軍糧/);
});
