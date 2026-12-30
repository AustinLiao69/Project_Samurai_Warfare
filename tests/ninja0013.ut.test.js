const test=require('node:test'); const assert=require('node:assert');
const {buildScenario}=require('../core/scenario'); const intel=require('../modules/intelligence');
test('忍者里字樣',()=>{const g=buildScenario('oda'); const p=intel.panel(g); assert.ok(JSON.stringify(p).includes('忍者'));});
