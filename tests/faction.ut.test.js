'use strict';
const { test } = require('node:test'); const assert = require('node:assert');
const { buildScenario } = require('../core/scenario');
const faction = require('../modules/faction');
test('0010 六維度派系分配與統計', () => {
  const g = buildScenario(); const s = faction.summary(g);
  assert.ok(Object.keys(s).length === 6);
  assert.ok(s.governance['武功派'] > 0 && s.origin);
  const r = g.retainers.find(x=>x.id==='maeda_toshiie');
  assert.equal(r.faction.leader, '柴田派');
});
test('0010 繼承人派系生成與偏袒影響', () => {
  const g = buildScenario(); faction.ensureAll(g);
  assert.equal(faction.generateHeirFactions(g, '養子').success, true);
  assert.ok(g.retainers.some(r => r.faction && r.faction.heir === '養子派'));
  assert.equal(faction.favorLeaderFaction(g, '柴田派').success, true);
});
test('0010 評議派系修正 ±5', () => {
  const g = buildScenario(); faction.ensureAll(g);
  const war = g.retainers.find(r => r.faction && r.faction.governance === '武功派');
  assert.equal(faction.councilModifier(war, '軍事評議', 'execute'), 5);
  assert.equal(faction.councilModifier(war, '軍事評議', 'veto'), -5);
});
