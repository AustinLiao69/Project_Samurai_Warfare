'use strict';
// F001 成立家臣團（0013/0014 同步）：只有家老以上（宿老/家老）可成立一級家臣團。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const path = require('path');
const { buildScenario } = require('../core/scenario');
const retainer = require('../modules/retainer');
const byId = (g,id)=>g.retainers.find(r=>r.id===id);
const direct = g=>g.retainers.find(r=>r.rank==='直臣'&&r.factionId==='oda');

test('成立：直臣升家老成立家臣團',()=>{
  const g=buildScenario(); const t=direct(g);
  const r=retainer.foundGroup(g,{retainerId:t.id,newRank:'家老'});
  assert.equal(r.success,true,r.message); assert.ok(r.message.includes('成立')&&r.message.includes('家老'));
  assert.equal(byId(g,t.id).rank,'家老');
});
test('成立：直臣升宿老成立家臣團',()=>{
  const g=buildScenario(); const t=direct(g);
  const r=retainer.foundGroup(g,{retainerId:t.id,newRank:'宿老'});
  assert.equal(r.success,true,r.message); assert.equal(byId(g,t.id).rank,'宿老');
});
test('限制：部將/侍大將/屬臣/組頭不可成立一級家臣團且不變更',()=>{
  for(const rank of ['部將','侍大將','屬臣','組頭']){
    const g=buildScenario(); const t=direct(g);
    const r=retainer.foundGroup(g,{retainerId:t.id,newRank:rank});
    assert.equal(r.success,false,rank); assert.ok(r.message.includes('只有家老以上'),r.message);
    assert.equal(byId(g,t.id).rank,'直臣');
  }
});
test('限制：appoint 大名直任部將亦拒絕並說明家老以上',()=>{
  const g=buildScenario(); const t=direct(g); const d=g.retainers.find(r=>r.rank==='大名');
  const r=retainer.appoint(g,{actorId:d.id,superiorId:d.id,retainerId:t.id,newRank:'部將'});
  assert.equal(r.success,false); assert.ok(r.message.includes('只有家老以上'),r.message);
});
test('接線：前端成立表單只列家老/宿老並走 found-group',()=>{
  const s=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8');
  assert.ok(s.includes('/api/retainers/found-group'));
  assert.ok(s.includes('只有家老以上'));
  const idx=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8');
  assert.ok(idx.includes('/api/retainers/found-group'));
});
