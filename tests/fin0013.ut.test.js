const test=require('node:test'); const assert=require('node:assert');
const {buildScenario}=require('../core/scenario'); const territory=require('../modules/territory');
test('鑄錢',()=>{const g=buildScenario('oda'); assert.equal(territory.action(g,'mint',{}).success,true);});
