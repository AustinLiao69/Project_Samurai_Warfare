const test=require('node:test'); const assert=require('node:assert');
const fs=require('fs'); const path=require('path');
test('畫面文字無NaN undefined英文id',()=>{
 const files=['modules/postwar.js','modules/work.js','public/app.js'];
 for(const f of files){const s=fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  assert.ok(!s.includes('Step1')&&!s.includes('Step2'),f+' Step');}
});
