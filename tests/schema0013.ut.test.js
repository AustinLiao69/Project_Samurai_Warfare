const {test}=require('node:test'); const assert=require('node:assert'); const fs=require('fs'); const path=require('path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('0013欄位統一',()=>{const i=read('index.js'); assert.ok(i.includes('g.currentMonth')); assert.ok(!i.includes('r.loyalty =')); assert.ok(i.includes('loyaltyValue: 70')); assert.ok(read('modules/politics.js').includes('f.laws')); assert.ok(read('modules/territory.js').includes('daikan.eval'));});
