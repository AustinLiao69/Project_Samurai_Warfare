'use strict';
const { test } = require('node:test'); const assert = require('node:assert');
const { buildScenario } = require('../core/scenario');
const intelligence = require('../modules/intelligence');
test('0008 成功率公式與等級限制', () => {
  const g = buildScenario(); const i = intelligence.ensure(g);
  assert.equal(intelligence.successRate(g, i.ninjas[0], '刺探', 'imagawa', 0), 80);
  assert.equal(intelligence.dispatch(g, { ninjaId: 'ninja_3', type: '暗殺', targetFactionId: 'imagawa' }).success, false);
});
test('0008 派遣後任務中不可再派，回合完成揭露情報層', () => {
  const g = buildScenario();
  const r = intelligence.dispatch(g, { ninjaId: 'ninja_1', type: '刺探', targetFactionId: 'imagawa' });
  assert.equal(r.success, true);
  assert.equal(intelligence.dispatch(g, { ninjaId: 'ninja_1', type: '刺探', targetFactionId: 'saito' }).success, false);
  const done = intelligence.processMissions(g);
  assert.equal(done.implemented, true);
  assert.equal(intelligence.ensure(g).ninjas[0].available, true);
});
test('0008 朝廷幕府情報與防諜', () => {
  const g = buildScenario();
  assert.equal(intelligence.courtInfo(g).implemented, true);
  assert.equal(intelligence.action(g, 'counter', {}).success, true);
});
