'use strict';
const { test } = require('node:test'); const assert = require('node:assert');
const { buildScenario } = require('../core/scenario');
const territory = require('../modules/territory');
test('0005 年貢範圍與結算', () => {
  const g = buildScenario();
  assert.equal(territory.setTaxRate(g, 'owari_aitchi', 0.6).success, false);
  assert.equal(territory.setTaxRate(g, 'owari_aitchi', 0.4).councilTrigger, true);
  const gold = g.factions[0].gold; const r = territory.collectAll(g);
  assert.ok(r.gold > 0 && g.factions[0].gold > gold);
});
test('0005 設施升級扣金、建造月數、金不足拒絕', () => {
  const g = buildScenario();
  const r = territory.upgradeFacility(g, 'owari_niwa', 'agriculture');
  assert.equal(r.success, true);
  territory.collectAll(g);
  const d = territory.findDistrict(g, 'owari_niwa').district;
  assert.equal(d.facilityLevels.agriculture, 2);
  g.factions[0].gold = 0;
  assert.equal(territory.upgradeFacility(g, 'owari_kaito', 'commerce').success, false);
});
test('0005 知行授予與撤回影響忠誠', () => {
  const g = buildScenario(); const r0 = g.retainers.find(r=>r.id==='niwa_nagahide').loyaltyValue;
  assert.equal(territory.grantTerritory(g, 'owari_niwa', 'niwa_nagahide').success, true);
  assert.ok(g.retainers.find(r=>r.id==='niwa_nagahide').loyaltyValue > r0);
  assert.equal(territory.revokeTerritory(g, 'owari_niwa').success, true);
});
test('0005 高年貢降民心累積叛亂風險', () => {
  const g = buildScenario(); territory.setTaxRate(g, 'owari_aitchi', 0.5);
  const before = territory.findDistrict(g, 'owari_aitchi').district.loyalty;
  territory.collectAll(g);
  const d = territory.findDistrict(g, 'owari_aitchi').district;
  assert.ok(d.loyalty < before && d.rebellionRisk > 0);
});
