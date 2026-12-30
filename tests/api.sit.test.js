'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { GameState, MapMode, POLITICS_MENU, COMMAND_BAR } = require('../core/gameState');
const { SaveSystem, MAX_SLOTS } = require('../core/saveSystem');
const { detectEnvironment, resolveBackend, assertEnvironmentMatch } = require('../core/db');
const { buildScenario } = require('../core/scenario');

function tmpSaveSystem() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sengoku-saves-'));
  return { dir, saves: new SaveSystem(dir) };
}


let server, base;
before(async () => {
  process.env.SAVE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sengoku-api-'));
  delete process.env.DATABASE_URL; // API 測試走本機檔案 fallback，不碰真 DB
  delete require.cache[require.resolve('../index.js')];
  const { app } = require('../index.js');
  await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server && server.close());
const post = (p, body) => fetch(base + p, { method: 'POST',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
  .then(r => r.json());

test('API：主選單四選項', async () => {
  const r = await fetch(base + '/api/menu').then(r => r.json());
  assert.deepEqual(r.options.map(o => o.label), ['從頭開始', '讀取存檔', '自創武將', '稱號一覽']);
});

test('API：新遊戲→地圖切換→結束回合（自動存檔）→存讀檔', async () => {
  let r = await post('/api/game/new');
  assert.equal(r.snapshot.year, 1560);
  assert.equal(r.map.modeLabel, '勢力圖');
  r = await post('/api/map/switch-mode');
  assert.equal(r.map.modeLabel, '外交形勢圖');
  r = await post('/api/game/end-turn');
  assert.equal(r.snapshot.month, 6);
  assert.equal(r.autoSave.empty, false);
  assert.equal(r.steps.find(s=>s.step==='事件結算').implemented, true); // 0004 叛變檢查已實作
  assert.equal(r.steps.find(s=>s.step==='收入結算').implemented, true); // 0005
  assert.ok(r.steps.filter(s=>!['事件結算','收入結算','軍事結算','評議觸發檢查','情報階段'].includes(s.step)).every(s => s.implemented === false));
  r = await post('/api/saves/1', { name: 'API測試' });
  assert.equal(r.slot.name, 'API測試');
  await post('/api/game/end-turn'); // 推進到 7 月
  r = await post('/api/saves/1/load');
  assert.equal(r.snapshot.month, 6); // 讀回存檔的 6 月
});

test('API：評定每月自動召開（模組面板）、子選項驗證', async () => {
  let r = await fetch(base + '/api/modules/council').then(x => x.json());
  assert.equal(r.success, true);
  const bad = await fetch(base + '/api/politics/hold_ceremony', { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sub: '不存在' }) });
  assert.equal(bad.status, 400);
});

test('API：情報面板與自創武將、稱號一覽', async () => {
  let r = await fetch(base + '/api/info/retainers').then(r => r.json());
  assert.ok(r.retainers.some(x => x.name === '織田信長'));
  assert.ok(!('eval' in r.retainers[0])); // 內部評價數值不外露
  r = await post('/api/custom-retainer', { name: '測試武將' });
  assert.equal(r.success, true);
  r = await fetch(base + '/api/titles').then(r => r.json());
  assert.deepEqual(r.titles, []);
});

test('API：新遊戲→任命家老組團→組織樹兵力→解除回收→存檔含家臣團', async () => {
  await post('/api/game/new');
  let r = await post('/api/retainers/appoint', { retainerId: 'niwa_nagahide', newRank: '家老' });
  assert.equal(r.success, true);
  r = await post('/api/retainers/appoint', { actorId: 'niwa_nagahide', superiorId: 'niwa_nagahide',
    retainerId: 'ikeda_tsuneoki', newRank: '屬臣' });
  assert.equal(r.success, true);
  // 越階：大名直接任命丹羽的屬臣
  r = await post('/api/retainers/appoint', { actorId: 'oda_nobunaga', superiorId: 'niwa_nagahide',
    retainerId: 'mori_yoshinari', newRank: '屬臣' });
  assert.equal(r.success, false);
  assert.match(r.message, /層級封閉/);
  let tree = await fetch(base + '/api/retainers/tree').then(x => x.json());
  const niwa = tree.root.children.find(c => c.id === 'niwa_nagahide');
  assert.equal(niwa.groupForces, 2600); // 2000 + 屬臣 600
  // 政務入口接真邏輯
  r = await post('/api/politics/manage_retainers', { sub: '任免家臣' });
  assert.equal(r.result.implemented, true);
  r = await post('/api/politics/manage_retainers', { sub: '評定忠誠' });
  assert.equal(r.result.implemented, true);
  // 存檔 roundtrip 含家臣團結構
  await post('/api/saves/1', { name: '家臣團測試' });
  r = await post('/api/retainers/dismiss', { actorId: 'oda_nobunaga', retainerId: 'niwa_nagahide' });
  assert.equal(r.success, true);
  tree = await fetch(base + '/api/retainers/tree').then(x => x.json());
  assert.equal(tree.root.children.find(c => c.id === 'niwa_nagahide').rank, '直臣');
  await post('/api/saves/1/load');
  tree = await fetch(base + '/api/retainers/tree').then(x => x.json());
  assert.equal(tree.root.children.find(c => c.id === 'niwa_nagahide').rank, '家老');
});

test('SIT：工作分配挪移與新增跨模組', async () => {
  await post('/api/game/new', { factionId: 'oda' });
  let r = await fetch(base + '/api/modules/work').then(x => x.json());
  assert.ok(r.panel.lines.length >= 10);
  r = await post('/api/modules/work/move_work', { task: '治理', personId: 'common_official' });
  assert.ok(r.success !== false);
  r = await post('/api/modules/work/add_work', { task: '治水', personId: 'common_official' });
  assert.ok(r.success !== false);
});
test('SIT：各模組面板皆可載入', async () => {
  await post('/api/game/new', { factionId: 'oda' });
  for (const m of ['intrigue','territory','military','council','intelligence','postwar','faction','evaluation','work']) {
    const r = await fetch(base + '/api/modules/' + m).then(x => x.json());
    assert.equal(r.success, true, m);
  }
});
test('SIT：選勢力開局與自動存檔還原', async () => {
  let r = await post('/api/game/new', { factionId: 'imagawa' });
  assert.equal(r.snapshot.playerFaction.name, '今川家');
  r = await fetch(base + '/api/saves').then(x => x.json());
  assert.equal(r.auto.empty, false);
});
test('SIT：政務法令視察儀式流程', async () => {
  await post('/api/game/new', { factionId: 'oda' });
  for (const [id, sub] of [['apply_law','樂市樂座'],['inspect_territory','各郡城狀況'],['hold_ceremony','茶會']]) {
    const r = await post('/api/politics/' + id, { sub });
    assert.ok(r.result, id);
  }
});
test('SIT：結束回合全結算步驟', async () => {
  await post('/api/game/new', { factionId: 'oda' });
  const r = await post('/api/game/end-turn');
  assert.ok(r.steps.length >= 5);
  assert.equal(r.autoSave.empty, false);
});
