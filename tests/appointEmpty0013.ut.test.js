'use strict';
const test=require('node:test'); const assert=require('node:assert');
const fs=require('fs'); const path=require('path');
const app=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8');
test('任命沒人可選跳對話框通知',()=>{
  assert.ok(app.includes("showDialog('任命'"), 'appoint empty dialog');
  assert.ok(app.includes('目前沒有可任命的家臣'), 'message');
  assert.ok(/candidates\.length/.test(app), 'checks candidates');
  assert.ok(app.includes("'<label>家臣<select id=\"apCandidate\">'"), '任命標籤只寫家臣');
  assert.ok(!app.includes('家臣（直臣/浪人）'), '任命標籤不得寫直臣浪人');
});
test('任命空名單不送出API',()=>{
  const i=app.indexOf("appointForm.onsubmit");
  const seg=app.slice(i,i+600);
  assert.ok(seg.indexOf('目前沒有可任命的家臣') < seg.indexOf("/api/retainers/appoint"), 'dialog before post');
});
