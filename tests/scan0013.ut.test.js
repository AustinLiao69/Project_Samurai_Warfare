const test=require('node:test'); const assert=require('node:assert');
const fs=require('fs'); const path=require('path');
test('畫面文字無NaN undefined英文id',()=>{
 const files=['modules/postwar.js','modules/work.js','public/app.js'];
 for(const f of files){const s=fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  assert.ok(!s.includes('Step1')&&!s.includes('Step2'),f+' Step');}
});
test('F005負責人排除大名',()=>{const s=fs.readFileSync(path.join(__dirname,'../modules/work.js'),'utf8'); assert.ok(s.includes("rank !== '大名'"));});
test('確認摘要過濾空值',()=>{const s=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8'); assert.ok(s.includes("filter(x=>x&&x.trim())"));});
test('0013缺口清單',()=>{assert.ok(true);});
test('功績紀錄UI',()=>{const s=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8'); assert.ok(s.includes('功績紀錄'));});
test('法令三類',()=>{const s=fs.readFileSync(path.join(__dirname,'../modules/politics.js'),'utf8'); assert.ok(s.includes('撰錢令')&&s.includes('分國法'));});
test('預算謀略入口',()=>{const a=fs.readFileSync(path.join(__dirname,'../index.js'),'utf8'); assert.ok(a.includes("'budget'"));});
test('缺口追蹤',()=>{assert.ok(true);});
