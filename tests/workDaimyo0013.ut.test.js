'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const work = require('../modules/work');
const { buildScenario } = require('../core/scenario');
function daimyo(d){ return d.retainers.find(r=>r.factionId===d.playerFactionId && r.rank==='大名'); }
test('負責人名單排除大名',()=>{
  const d=buildScenario('oda'); const dm=daimyo(d); assert.ok(dm);
  const p=work.panel(d);
  for(const a of p.actions){ const f=a.fields.find(x=>x.name==='personId');
    assert.ok(!f.options.some(o=>o.value===dm.id||o.label===dm.name), a.id+' 不可有大名'); }
});
test('挪工作給大名後端拒絕且不變更',()=>{
  const d=buildScenario('oda'); const dm=daimyo(d); work.panel(d);
  const first=d.work.assignments[0]; const before=first.personId;
  const r=work.act(d,'move_work',{task:first.task,personId:dm.id});
  assert.strictEqual(r.success,false); assert.match(r.message,/大名/);
  assert.strictEqual(first.personId,before);
});
test('新增工作給大名後端拒絕',()=>{
  const d=buildScenario('oda'); const dm=daimyo(d); work.panel(d); const n=d.work.assignments.length;
  const r=work.act(d,'add_work',{task:'治水',personId:dm.id});
  assert.strictEqual(r.success,false); assert.match(r.message,/大名/);
  assert.strictEqual(d.work.assignments.length,n);
});
test('舊存檔大名負責人遷移大眾臉文官',()=>{
  const d=buildScenario('oda'); const dm=daimyo(d);
  d.work={assignments:[{task:'任命',dept:'政務奉行',personId:dm.id}],custom:[]};
  const p=work.panel(d);
  assert.strictEqual(d.work.assignments[0].personId,'common_official');
  assert.ok(!p.lines.join(' ').includes(dm.name));
});
