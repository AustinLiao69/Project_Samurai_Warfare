'use strict';
// F001 沒人可成立家臣團時跳對話框通知（0013/0014 同步）。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const { buildScenario } = require('../core/scenario');
const retainer = require('../modules/retainer');

test('候選人：只列自家直臣', () => {
  const g = buildScenario();
  const c = retainer.foundGroupCandidates(g);
  assert.ok(c.length > 0);
  assert.ok(c.every(r => r.rank === '直臣' && r.factionId === g.playerFactionId));
});

test('沒人可成立：無直臣時 foundGroup 拒絕並說明且不變更', () => {
  const g = buildScenario();
  g.retainers.filter(r => r.factionId === g.playerFactionId && r.rank === '直臣')
    .forEach(r => { r.rank = '屬臣'; });
  assert.equal(retainer.foundGroupCandidates(g).length, 0);
  const before = JSON.stringify(g.retainers.map(r => [r.id, r.rank, r.superiorId]));
  const r = retainer.foundGroup(g, { retainerId: '', newRank: '家老' });
  assert.equal(r.success, false);
  assert.ok(r.message.includes('目前沒有可成立家臣團的家臣'), r.message);
  assert.equal(JSON.stringify(g.retainers.map(x => [x.id, x.rank, x.superiorId])), before);
});

test('沒選家臣：foundGroup 拒絕並說明', () => {
  const g = buildScenario();
  const r = retainer.foundGroup(g, { newRank: '家老' });
  assert.equal(r.success, false);
  assert.ok(r.message.includes('目前沒有可成立家臣團的家臣'), r.message);
});

test('接線：前端無直臣時跳對話框通知且不送出', () => {
  const s = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8');
  assert.ok(s.includes('目前沒有可成立家臣團的家臣'));
  assert.ok(/direct\.length === 0/.test(s) || /!direct\.length/.test(s));
  assert.ok(s.includes("showDialog('成立家臣團'"));
});
