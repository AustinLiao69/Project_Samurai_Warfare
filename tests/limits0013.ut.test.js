const test=require('node:test'); const assert=require('node:assert');
const territory=require('../modules/territory');
function g(){return {playerFactionId:'oda',factions:[{id:'oda',gold:1000}],retainers:[{id:'nobu',name:'織田信長',rank:'大名',factionId:'oda',abilities:{politics:80}},{id:'a',name:'甲',rank:'直臣',factionId:'oda',abilities:{politics:60}}],provinces:[{factionId:'oda',castles:[{districts:[{id:'d1',name:'愛知郡',daikanId:null,facilities:[],output:100}]}]}]};}
test('大名不能當代官',()=>{const r=territory.action(g(),'assign_daikan',{districtId:'d1',retainerId:'nobu'}); assert.equal(r.success,false); assert.ok(r.message);});
test('同郡同人不可重複',()=>{const x=g(); territory.action(x,'assign_daikan',{districtId:'d1',retainerId:'a'}); const r=territory.action(x,'assign_daikan',{districtId:'d1',retainerId:'a'}); assert.equal(r.success,false);});

const retainer=require('../modules/retainer');
test('官職欄位紀錄',()=>{const x=g(); x.factions[0].courtTitles=['彈正忠']; const r=retainer.assignRole(x,'a','彈正忠'); assert.equal(r.success,true); assert.equal(x.retainers[1].title,'彈正忠');});

test('解除代官',()=>{const x=g(); territory.action(x,'assign_daikan',{districtId:'d1',retainerId:'a'}); const r=territory.action(x,'dismiss_daikan',{districtId:'d1'}); assert.equal(r.success,true);});

test('同郡不可任命不同代官',()=>{const x=g(); x.retainers.push({id:'b',name:'乙',rank:'直臣',factionId:'oda',abilities:{politics:50}}); territory.action(x,'assign_daikan',{districtId:'d1',retainerId:'a'}); const r=territory.action(x,'assign_daikan',{districtId:'d1',retainerId:'b'}); assert.equal(r.success,false);});
