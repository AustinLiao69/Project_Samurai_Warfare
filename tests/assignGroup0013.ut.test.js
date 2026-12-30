'use strict';
// F001 配屬家臣（0013/0014 同步）：直臣/浪人配屬至家臣團、已配屬者調配、限制與 message。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { buildScenario } = require('../core/scenario');
const retainer = require('../modules/retainer');
const byId = (g, id) => g.retainers.find(r => r.id === id);

test('配屬：直臣配屬至家老團為屬臣，superiorId/rank/兵力同步', () => {
  const g = buildScenario();
  const r = retainer.assignToGroup(g, { retainerId: 'niwa_nagahide', leaderId: 'shibata_katsuie', newRank: '屬臣' });
  assert.equal(r.success, true, r.message);
  assert.ok(r.message.includes('配屬') && r.message.includes('柴田勝家'));
  const t = byId(g, 'niwa_nagahide');
  assert.equal(t.superiorId, 'shibata_katsuie');
  assert.equal(t.rank, '屬臣');
  assert.equal(t.currentForces, 600);
});

test('配屬：浪人配屬至部將團為組頭', () => {
  const g = buildScenario();
  retainer.dismiss(g, { retainerId: 'niwa_nagahide', mode: 'ronin' });
  const ronin = byId(g, 'niwa_nagahide');
  assert.equal(ronin.rank, '浪人');
  const busho = g.retainers.find(r => r.rank === '部將' && r.factionId === 'oda');
  const r = retainer.assignToGroup(g, { retainerId: ronin.id, leaderId: busho.id, newRank: '組頭' });
  assert.equal(r.success, true, r.message);
  assert.equal(byId(g, ronin.id).superiorId, busho.id);
});

test('調配：已配屬無下屬者可調至另一團', () => {
  const g = buildScenario();
  retainer.assignToGroup(g, { retainerId: 'niwa_nagahide', leaderId: 'shibata_katsuie', newRank: '屬臣' });
  retainer.appoint(g, { retainerId: 'ikeda_tsuneoki', newRank: '家老' });
  const r = retainer.assignToGroup(g, { retainerId: 'niwa_nagahide', leaderId: 'ikeda_tsuneoki', newRank: '屬臣' });
  assert.equal(r.success, true, r.message);
  assert.ok(r.message.includes('調配'));
  assert.equal(byId(g, 'niwa_nagahide').superiorId, 'ikeda_tsuneoki');
});

test('限制：大名不可配屬、不可配屬至大名本家、不可配屬給自己', () => {
  const g = buildScenario();
  const daimyo = g.retainers.find(r => r.rank === '大名');
  assert.equal(retainer.assignToGroup(g, { retainerId: daimyo.id, leaderId: 'shibata_katsuie', newRank: '屬臣' }).success, false);
  const r = retainer.assignToGroup(g, { retainerId: 'niwa_nagahide', leaderId: daimyo.id, newRank: '直臣' });
  assert.equal(r.success, false); assert.ok(r.message);
  assert.equal(retainer.assignToGroup(g, { retainerId: 'shibata_katsuie', leaderId: 'shibata_katsuie', newRank: '屬臣' }).success, false);
});

test('限制：有下屬者不可直接調配、不可配屬至自己下屬（循環）', () => {
  const g = buildScenario();
  // 柴田有下屬，不可調配
  retainer.appoint(g, { retainerId: 'ikeda_tsuneoki', newRank: '家老' });
  const r1 = retainer.assignToGroup(g, { retainerId: 'shibata_katsuie', leaderId: 'ikeda_tsuneoki', newRank: '屬臣' });
  assert.equal(r1.success, false); assert.ok(r1.message.includes('下屬'));
  // 前田是柴田下屬的部將；把柴田配屬給前田 = 循環（同時有下屬先擋，message 須存在）
  const maeda = g.retainers.find(r => r.superiorId === 'shibata_katsuie' && r.rank === '部將');
  if (maeda) assert.equal(retainer.assignToGroup(g, { retainerId: 'shibata_katsuie', leaderId: maeda.id, newRank: '組頭' }).success, false);
});

test('限制：職位不符團長權限與名額已滿拒絕、重複配屬拒絕', () => {
  const g = buildScenario();
  // 家老不可任命組頭
  assert.equal(retainer.assignToGroup(g, { retainerId: 'niwa_nagahide', leaderId: 'shibata_katsuie', newRank: '組頭' }).success, false);
  // 柴田屬臣名額 3：填滿後再配屬拒絕
  const directs = g.retainers.filter(r => r.rank === '直臣' && r.factionId === 'oda').map(r => r.id);
  let filled = g.retainers.filter(r => r.superiorId === 'shibata_katsuie' && r.rank === '屬臣').length;
  for (const id of directs) {
    if (filled >= 3) break;
    if (retainer.assignToGroup(g, { retainerId: id, leaderId: 'shibata_katsuie', newRank: '屬臣' }).success) filled++;
  }
  assert.equal(filled, 3);
  const extra = g.retainers.find(r => r.rank === '直臣' && r.factionId === 'oda');
  const over = retainer.assignToGroup(g, { retainerId: extra.id, leaderId: 'shibata_katsuie', newRank: '屬臣' });
  assert.equal(over.success, false); assert.ok(over.message.includes('名額'));
  // 重複配屬同一團同一職位
  const member = g.retainers.find(r => r.superiorId === 'shibata_katsuie' && r.rank === '屬臣');
  const dup = retainer.assignToGroup(g, { retainerId: member.id, leaderId: 'shibata_katsuie', newRank: '屬臣' });
  assert.equal(dup.success, false); assert.ok(dup.message.includes('已配屬'));
});

test('入口接線：API 路由與前端配屬表單＋結果對話框', () => {
  const idx = fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8');
  assert.ok(idx.includes('/api/retainers/assign-group'));
  const app = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8');
  assert.ok(app.includes('配屬家臣'));
  assert.ok(app.includes('assign-group'));
  assert.ok(app.includes('目標家臣團'));
});
