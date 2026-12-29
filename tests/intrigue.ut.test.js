'use strict';
const { test } = require('node:test'); const assert = require('node:assert');
const { buildScenario } = require('../core/scenario');
const intrigue = require('../modules/intrigue');
test('0004 忠誠六級邊界與夾緊', () => {
  assert.equal(intrigue.levelOf(91).label, '臣服如山');
  assert.equal(intrigue.levelOf(20).label, '潛在叛徒');
  const g = buildScenario();
  intrigue.applyLoyaltyDelta(g, 'niwa_nagahide', 50); assert.equal(g.retainers.find(r=>r.id==='niwa_nagahide').loyaltyValue, 100);
  intrigue.applyLoyaltyDelta(g, 'niwa_nagahide', -500); assert.equal(g.retainers.find(r=>r.id==='niwa_nagahide').loyaltyValue, 0);
});
test('0004 情報遮蔽：未探查顯示舊分級，低忠誠需高階忍者', () => {
  const g = buildScenario(); const r = g.retainers.find(x=>x.id==='niwa_nagahide');
  intrigue.displayLoyalty(r); r.loyaltyValue = 10;
  assert.equal(intrigue.displayLoyalty(r).level, '忠心耿耿'); // 過期
  assert.equal(intrigue.revealLoyalty(g, r.id, 2).level, '意圖未明');
  assert.equal(intrigue.revealLoyalty(g, r.id, 3).level, '潛在叛徒');
  assert.ok(!JSON.stringify(intrigue.assess(g)).includes('loyaltyValue'));
});
test('0004 獎賞扣金提升忠誠，金不足拒絕', () => {
  const g = buildScenario(); const gold = g.factions[0].gold;
  assert.equal(intrigue.reward(g, 'niwa_nagahide', '家寶').success, true);
  assert.equal(g.factions[0].gold, gold - 500);
  g.factions[0].gold = 10; assert.equal(intrigue.reward(g, 'niwa_nagahide', '家寶').success, false);
});
test('0004 連續3回合潛在叛徒觸發叛變', () => {
  const g = buildScenario(); const r = g.retainers.find(x=>x.id==='shibata_katsuie'); r.loyaltyValue = 5;
  intrigue.checkRebellion(g); intrigue.checkRebellion(g);
  assert.equal(intrigue.checkRebellion(g).triggered.length, 1);
  assert.equal(intrigue.checkRebellion(g).triggered.length, 0);
});
