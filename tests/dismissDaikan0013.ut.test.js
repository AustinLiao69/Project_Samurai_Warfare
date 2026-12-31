'use strict';
const test=require('node:test'); const assert=require('node:assert/strict');
const fs=require('node:fs'); const path=require('node:path');
const territory=require('../modules/territory');
function g(){return {playerFactionId:'oda',factions:[{id:'oda',gold:1000}],retainers:[{id:'nobu',name:'織田信長',rank:'大名',factionId:'oda',eval:{politics:80}},{id:'shibata',name:'柴田勝家',rank:'家老',factionId:'oda',eval:{politics:60}}],provinces:[{factionId:'oda',castles:[{name:'清洲城',level:3,districts:[{id:'d1',name:'愛知郡',type:'農業',daikanId:'shibata',facilities:[],facilityLevels:{agriculture:1,commerce:1,military:1},output:100,taxRate:0.3,loyalty:50,garrison:0}]}]}]};}
test('更換代官旁有解除代官選項且顯示現任者',()=>{const p=territory.panel(g());const ids=p.actions.map(a=>a.id);assert.ok(ids.includes('assign_daikan'));assert.ok(ids.includes('dismiss_daikan'));const dis=p.actions.find(a=>a.id==='dismiss_daikan');assert.equal(dis.label,'解除代官');assert.ok(dis.fields[0].options[0].label.includes('柴田勝家'));});
test('解除代官清daikanId且結果訊息寫明郡與原代官',()=>{const x=g();const r=territory.action(x,'dismiss_daikan',{districtId:'d1'});assert.equal(r.success,true);assert.equal(x.provinces[0].castles[0].districts[0].daikanId,null);assert.ok(r.message.includes('愛知郡')&&r.message.includes('柴田勝家'));});
test('無代官解除拒絕且有message',()=>{const x=g();x.provinces[0].castles[0].districts[0].daikanId=null;const r=territory.action(x,'dismiss_daikan',{districtId:'d1'});assert.equal(r.success,false);assert.ok(r.message.includes('無代官'));});
test('解除後可再任命新代官',()=>{const x=g();territory.action(x,'dismiss_daikan',{districtId:'d1'});const r=territory.action(x,'assign_daikan',{districtId:'d1',retainerId:'shibata'});assert.equal(r.success,true);});
test('領國治理入口含dismiss_daikan',()=>{const s=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8');assert.ok(s.includes("'assign_daikan','dismiss_daikan'"));});
