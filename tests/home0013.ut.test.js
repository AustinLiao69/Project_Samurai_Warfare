const test=require('node:test'); const assert=require('node:assert');
const {buildScenario}=require('../core/scenario'); const diplomacy=require('../modules/diplomacy');
test('婚姻同盟拒絕',()=>{const g=buildScenario('oda'); diplomacy.ensure(g); const o=g.factions.find(f=>f.id!=='oda'); assert.equal(diplomacy.act(g,'marriage',{factionId:o.id}).success,false);});
