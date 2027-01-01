'use strict';
// F002 成立家臣團（0013/0014 同步）：不選武將階級，只選家臣成立；團長階級系統內定。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const { buildScenario } = require('../core/scenario');
const retainer = require('../modules/retainer');
const byId = (g,id)=>g.retainers.find(r=>r.id===id);
const direct = g=>g.retainers.find(r=>r.rank==='直臣'&&r.factionId==='oda');

test('成立：只選家臣、不帶階級即可成立家臣團，結果框不提階級',()=>{
  const g=buildScenario(); const t=direct(g);
  const r=retainer.foundGroup(g,{retainerId:t.id});
  assert.equal(r.success,true,r.message);
  assert.ok(r.message.includes('成立')&&r.message.includes(t.name),r.message);
  assert.ok(!/宿老|家老|部將|侍大將/.test(r.message),r.message);
  assert.equal(byId(g,t.id).superiorId,g.retainers.find(r=>r.rank==='大名').id);
});
test('成立：即使傳入階級也忽略，不由玩家選階級',()=>{
  for(const rank of ['宿老','部將','侍大將','屬臣','組頭']){
    const g=buildScenario(); const t=direct(g);
    const r=retainer.foundGroup(g,{retainerId:t.id,newRank:rank});
    assert.equal(r.success,true,rank+' '+r.message);
    assert.equal(byId(g,t.id).rank,retainer.FOUND_GROUP_RANK,rank);
  }
});
test('限制：appoint 大名直任部將仍拒絕（任命階級與成立分開）',()=>{
  const g=buildScenario(); const t=direct(g); const d=g.retainers.find(r=>r.rank==='大名');
  const r=retainer.appoint(g,{actorId:d.id,superiorId:d.id,retainerId:t.id,newRank:'部將'});
  assert.equal(r.success,false); assert.ok(r.message.includes('只有家老以上'),r.message);
});
test('接線：成立表單無職位/階級下拉，任命標籤只寫家臣',()=>{
  const s=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8');
  assert.ok(s.includes('/api/retainers/found-group'));
  assert.ok(!s.includes('fdRank'),'成立表單不得有階級下拉');
  assert.ok(!s.includes('成立家臣團（只有家老以上'),'成立標題不得提階級');
  assert.ok(s.includes("'<label>家臣<select id=\"fdCandidate\">'"),'成立標籤只寫家臣');
  assert.ok(s.includes("'<label>家臣<select id=\"apCandidate\">'"),'任命標籤只寫家臣');
  assert.ok(!s.includes('家臣（直臣/浪人）'),'任命標籤不得寫直臣浪人');
  assert.ok(!s.includes('家臣（直臣）'),'成立標籤不得寫直臣');
  const idx=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8');
  assert.ok(idx.includes('/api/retainers/found-group'));
});
