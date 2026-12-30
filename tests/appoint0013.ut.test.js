const test=require('node:test'); const assert=require('node:assert');
const {buildScenario}=require('../core/scenario'); const retainer=require('../modules/retainer');
test('無官職不能任命',()=>{const g=buildScenario('oda'); const r=g.retainers.find(x=>x.rank!=='大名'); const res=retainer.assignRole(g,r.id,'從六位下'); assert.equal(res.success,false);});
