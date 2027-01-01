'use strict';
// F001/F002 分工（0013/0014 同步）：成立家臣團在家臣團頁；家臣團不能任命階級，只有任免可任命階級。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const { buildScenario } = require('../core/scenario');
const retainer = require('../modules/retainer');
const app = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8');

test('配屬：不可配屬為團長階級（宿老/家老/部將/侍大將）且不變更，訊息指引任免', () => {
  for (const rank of ['宿老', '家老', '部將', '侍大將']) {
    const g = buildScenario();
    const t = g.retainers.find(r => r.id === 'niwa_nagahide');
    const before = { rank: t.rank, superiorId: t.superiorId, currentForces: t.currentForces };
    const r = retainer.assignToGroup(g, { retainerId: t.id, leaderId: 'shibata_katsuie', newRank: rank });
    assert.equal(r.success, false, rank);
    assert.ok(r.message.includes('家臣團不能任命階級') && r.message.includes('任免'), r.message);
    assert.deepEqual({ rank: t.rank, superiorId: t.superiorId, currentForces: t.currentForces }, before);
  }
});
test('配屬：屬臣/組頭仍可配屬（非團長階級）', () => {
  const g = buildScenario();
  const r = retainer.assignToGroup(g, { retainerId: 'niwa_nagahide', leaderId: 'shibata_katsuie', newRank: '屬臣' });
  assert.equal(r.success, true, r.message);
});
test('任免：appoint 仍可任命家老，家老可任命部將', () => {
  const g = buildScenario();
  const d = g.retainers.find(r => r.rank === '大名');
  const t = g.retainers.find(r => r.rank === '直臣' && r.factionId === 'oda');
  const r1 = retainer.appoint(g, { actorId: d.id, superiorId: d.id, retainerId: t.id, newRank: '家老' });
  assert.equal(r1.success, true, r1.message);
  const t2 = g.retainers.find(r => r.rank === '直臣' && r.factionId === 'oda');
  const r2 = retainer.appoint(g, { actorId: t.id, superiorId: t.id, retainerId: t2.id, newRank: '部將' });
  assert.equal(r2.success, true, r2.message);
  assert.equal(t2.rank, '部將');
});
test('接線：成立表單在家臣團頁，任命階級表單只在任免模式', () => {
  assert.ok(app.includes("retainerMode"), 'mode state');
  assert.ok(app.includes("openRetainerPanel('manage')"), '任免 opens manage mode');
  assert.ok(app.includes("openRetainerPanel('group')"), '家臣團 opens group mode');
  // 成立表單只在 group（家臣團）條件下渲染，任免不放成立表單
  assert.ok(/mode === 'group' \?\s*'[^']*foundForm/.test(app), 'found form gated to group');
  assert.ok(!/mode === 'manage' \?\s*'[^']*foundForm/.test(app), 'found form not in manage');
  assert.ok(/mode === 'manage' \?\s*'[^']*appointForm/.test(app), 'appoint form gated to manage');
  assert.ok(app.includes('家臣團不能任命階級'), 'group page note');
  // 配屬職位只列屬臣/組頭
  assert.ok(app.includes("['屬臣', '組頭']"), 'assign ranks limited');
});
