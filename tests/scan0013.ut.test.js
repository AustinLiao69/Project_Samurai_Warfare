const test=require('node:test'); const assert=require('node:assert');
const fs=require('fs'); const path=require('path');
const { buildScenario } = require('../core/scenario');
test('畫面文字無NaN undefined英文id（掃全部模組面板 lines/actions/options/message）',()=>{
  const g=buildScenario();
  const mods=['intrigue','territory','military','council','intelligence','postwar','faction','evaluation','work','diplomacy'];
  const bad=/NaN|undefined|unit_\d|pw_\d|Step[12]|ret-msg/;
  for(const m of mods){ const mod=require('../modules/'+m); const p=mod.panel(g);
    const texts=[...(p.lines||[]),p.note||'',...(p.actions||[]).flatMap(a=>[a.label,...a.fields.flatMap(fl=>[fl.label,...(fl.options||[]).map(o=>o.label)])])];
    for(const t of texts) assert.ok(!bad.test(String(t)), m+': '+t);
  }
  const app=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8');
  assert.ok(!app.includes('ret-msg')&&!app.includes('OI-CORE'));
});
test('F005負責人排除大名',()=>{const s=fs.readFileSync(path.join(__dirname,'../modules/work.js'),'utf8'); assert.ok(s.includes("rank !== '大名'"));});
test('確認摘要過濾空值',()=>{const s=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8'); assert.ok(s.includes("filter(x=>x&&x.trim())"));});
test('功績紀錄UI',()=>{const s=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8'); assert.ok(s.includes('功績紀錄'));});
test('法令三類',()=>{const politics=require('../modules/politics'); const cats=new Set(Object.values(politics.LAWS).map(l=>l.category)); assert.deepEqual([...cats].sort(),['內政','軍事','經濟'].sort());});
