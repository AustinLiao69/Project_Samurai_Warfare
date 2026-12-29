'use strict';
const { test } = require('node:test'); const assert = require('node:assert');
const { buildScenario } = require('../core/scenario');
const evaluation = require('../modules/evaluation');
const retainer = require('../modules/retainer');
test('0011 四面向文字評語不露數值', () => {
  const g = buildScenario(); const pub = retainer.getAll(g)[0];
  assert.match(pub.evaluation, /軍事：/); assert.ok(!('eval' in pub));
  assert.equal(evaluation.word('military', 90), '無敵猛將');
  assert.equal(evaluation.word('politics', 10), '治事無能');
});
test('0011 行動統計與評價演化', () => {
  const g = buildScenario(); const r = g.retainers.find(x=>x.id==='kinoshita_tokichiro');
  r.eval.military = 30;
  for (let i = 0; i < 5; i++) evaluation.recordAction(g, r.id, 'military', i < 3);
  assert.equal(evaluation.word('military', r.eval.military), '嶄露頭角');
});
test('0011 自創武將入局', () => {
  const g = buildScenario();
  const r = evaluation.createCustom(g, { name: '測試武將', focus: 'strategy' });
  assert.equal(r.success, true);
  assert.ok(g.retainers.some(x => x.name === '測試武將' && x.rank === '直臣'));
});
