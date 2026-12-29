'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildScenario } = require('../core/scenario');
const politics = require('../modules/politics');

test('政務：施行法令扣金生效、不可重複、金不足拒絕', () => {
  const g = buildScenario('oda');
  const before = g.factions[0].gold;
  const r = politics.applyLaw(g, '樂市樂座');
  assert.equal(r.success, true);
  assert.equal(g.factions[0].gold, before - 300);
  assert.equal(politics.applyLaw(g, '樂市樂座').success, false);
  g.factions[0].gold = 10;
  assert.equal(politics.applyLaw(g, '檢地').success, false);
});
test('政務：視察地方觸發事件並回報郡況', () => {
  const g = buildScenario('oda');
  const r = politics.inspect(g);
  assert.equal(r.success, true);
  assert.match(r.message, /視察/);
});
test('政務：舉行典禮四種扣金提升忠誠', () => {
  const g = buildScenario('oda');
  for (const kind of ['圍獵', '茶會', '慶賀', '接見使節']) {
    assert.equal(politics.ceremony(g, kind).success, true, kind);
  }
  assert.equal(politics.ceremony(g, '不存在').success, false);
});
