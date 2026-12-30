const test=require('node:test'); const assert=require('node:assert');
const politics=require('../modules/politics'); const faction=require('../modules/faction');
const territory=require('../modules/territory'); const intrigue=require('../modules/intrigue');
function g(){return {playerFactionId:'oda',factions:[{id:'oda',name:'織田家',gold:2000,militarySupply:0,daimyoId:'nobu'},{id:'ima',name:'今川家',gold:1000}],
retainers:[{id:'nobu',name:'織田信長',rank:'大名',factionId:'oda',eval:{politics:80,charisma:80}},{id:'a',name:'甲',rank:'家老',factionId:'oda',eval:{politics:75,charisma:75},loyaltyValue:60},{id:'e',name:'敵將',rank:'家老',factionId:'ima',loyaltyValue:60}],
provinces:[{id:'owari',name:'尾張',factionId:'oda',castles:[{id:'c1',name:'清洲城',districts:[{id:'d1',name:'愛知郡',type:'農業',output:100,loyalty:50,garrison:100,facilities:[]}]}]}]};}
test('視察隨行裁決',()=>{const r=politics.inspect(g(),'d1',{companionId:'a',choice:'減免'}); assert.ok(r.message.includes('隨行甲')); assert.ok(r.message.includes('裁決'));});
test('儀式主持人規模',()=>{const r=politics.ceremony(g(),'茶會',{hostId:'a',scale:'大'}); assert.ok(r.message.includes('主持人甲'));});
test('法令廢止',()=>{const x=g(); politics.applyLaw(x,'樂市樂座'); const r=politics.abolishLaw(x,'樂市樂座'); assert.equal(r.success,true);});
test('派系首領會談入口',()=>{const x=g(); faction.ensureAll(x); const p=faction.panel(x); assert.ok(p.actions.some(a=>a.id==='meeting')); const r=faction.action(x,'meeting',{leaderFaction:'本家派'}); assert.ok(r.message.includes('會談'));});
test('軍糧運輸損耗徵收',()=>{const x=g(); const r=territory.action(x,'transport',{amount:100}); assert.ok(r.message.includes('損耗10')); const r2=territory.action(x,'requisition',{}); assert.ok(r2.message.includes('徵收'));});
test('謀略離間流言招降入口',()=>{const p=intrigue.panel(g()); for(const id of ['sow','rumor','recruit']) assert.ok(p.actions.some(a=>a.id===id),id);});
