const test=require('node:test'); const assert=require('node:assert');
const {buildScenario}=require('../core/scenario');
const territory=require('../modules/territory'); const diplomacy=require('../modules/diplomacy');
test('0013 借貸鑄錢',()=>{const g=buildScenario('oda'); const r=territory.action(g,'loan',{amount:500}); assert.equal(r.success,true);});
test('0013 婚姻同盟關係不足拒絕',()=>{const g=buildScenario('oda'); diplomacy.ensure(g);
  const other=g.factions.find(f=>f.id!=='oda'); const r=diplomacy.act(g,'marriage',{factionId:other.id}); assert.equal(r.success,false);});
test('0013 停戰',()=>{const g=buildScenario('oda'); diplomacy.ensure(g);
  const other=g.factions.find(f=>f.id!=='oda'); assert.equal(diplomacy.act(g,'truce',{factionId:other.id}).success,true);});
