const test=require('node:test'); const assert=require('node:assert');
const {buildScenario}=require('../core/scenario'); const territory=require('../modules/territory');
test('安撫民心',()=>{const g=buildScenario('oda'); const d=territory.ownDistricts(g)[0].d; assert.equal(territory.action(g,'pacify',{districtId:d.id}).success,true);});
