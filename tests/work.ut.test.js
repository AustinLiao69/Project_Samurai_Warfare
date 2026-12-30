const { test } = require('node:test');
const assert = require('node:assert');
const work = require('../modules/work');
const { buildScenario } = require('../core/scenario');
test('work assigned to people with load quality', () => {
  const d = buildScenario('oda');
  const p = work.panel(d);
  assert.ok(p.lines.length >= 10);
  const first = d.work.assignments[0];
  const r = work.act(d, 'move_work', { task: first.task, personId: 'common_official' });
  assert.ok(r.success);
  assert.ok(work.act(d, 'add_work', { task: '治水', personId: 'common_official' }).success);
});
