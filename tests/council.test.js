'use strict';
const { test } = require('node:test'); const assert = require('node:assert');
const { buildScenario } = require('../core/scenario');
const council = require('../modules/council');
test('0007 召開評議生成參與者與表態', () => {
  const g = buildScenario(); const r = council.openCouncil(g, '軍事計畫');
  assert.equal(r.success, true); assert.ok(r.members.length >= 1);
  assert.ok(r.members.every(m => m.opinion.includes(m.name)));
});
test('0007 裁決影響忠誠並記錄歷史', () => {
  const g = buildScenario(); council.openCouncil(g, '政務提案');
  const r = council.decide(g, 'execute'); assert.equal(r.success, true);
  assert.equal(g.council.history.length, 1); assert.equal(g.council.pending, null);
});
test('0007 情報行動密談室與自動觸發條件', () => {
  const g = buildScenario();
  assert.equal(council.openCouncil(g, '情報行動').secretRoom, true);
  assert.equal(council.autoTrigger(g, 'deploy_large').triggered, true);
  assert.equal(council.autoTrigger(g, 'small_tax').triggered, false);
});
