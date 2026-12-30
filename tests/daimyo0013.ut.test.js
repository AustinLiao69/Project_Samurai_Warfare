const test=require('node:test'); const assert=require('node:assert');
const {buildScenario}=require('../core/scenario'); const retainer=require('../modules/retainer');
test('大名不能當奉行',()=>{const g=buildScenario('oda'); const d=g.retainers.find(x=>x.rank==='大名');
  assert.equal(retainer.assignRole(g,d.id,'政務奉行').success,false);});
