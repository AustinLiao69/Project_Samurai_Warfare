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

test('初始劇本：永祿三年 1560、織田 vs 今川、令制國→城→郡結構', () => {
  const g = buildScenario();
  assert.equal(g.currentYear, 1560);
  assert.equal(g.playerFactionId, 'oda');
  assert.ok(g.factions.some(f => f.id === 'imagawa'));
  const owari = g.provinces.find(p => p.id === 'owari');
  assert.equal(owari.factionId, 'oda');
  assert.ok(owari.castles[0].districts.length >= 1);
});

test('回合推進：一回合一個月、跨年、階段回政務', () => {
  const game = new GameState();
  game.startGame(buildScenario());
  assert.equal(game.phase, 'POLITICS');
  for (let i = 0; i < 8; i++) game.endTurn({});
  assert.equal(game.data.currentYear, 1561); // 1560/5 + 8 個月 = 1561/1
  assert.equal(game.data.currentMonth, 1);
  assert.equal(game.data.currentTurn, 9);
  assert.equal(game.phase, 'POLITICS');
});

test('回合結算步驟：收入結算已實作（0005）、未接 hooks 明示', () => {
  const game = new GameState();
  game.startGame(buildScenario());
  const territory = require('../modules/territory');
  const r = game.endTurn({ collectAll: () => territory.collectAll(game.data) });
  const income = r.steps.find(s => s.step === '收入結算');
  assert.equal(income.implemented, true);
  assert.match(income.message, /年貢結算/);
});

test('地圖模式循環：勢力圖→外交形勢圖→分封圖→勢力圖', () => {
  const game = new GameState();
  game.startGame(buildScenario());
  assert.equal(game.mapMode, MapMode.FACTION);
  assert.equal(game.switchMapMode(), MapMode.DIPLOMACY);
  const diplomacy = game.mapView();
  const suruga = diplomacy.provinces.find(p => p.id === 'suruga');
  assert.equal(suruga.badge, '敵對');
  assert.equal(suruga.color, '#c0392b');
  assert.equal(game.switchMapMode(), MapMode.TERRITORY);
  assert.match(game.mapView().provinces[0].badge, /知行/);
  assert.equal(game.switchMapMode(), MapMode.FACTION);
});

test('敵軍未偵查只顯示謠言標示（FR-CORE-009）', () => {
  const game = new GameState();
  game.startGame(buildScenario());
  const armies = game.mapView().armies;
  assert.equal(armies.find(a => a.id === 'army_imagawa_main').rumor, true);
  assert.equal(armies.find(a => a.id === 'army_oda_main').rumor, false);
});

test('地方地圖：點令制國看城郡詳情', () => {
  const game = new GameState();
  game.startGame(buildScenario());
  const detail = game.enterLocalMap('owari');
  assert.equal(detail.name, '尾張');
  assert.ok(detail.castles.some(c => c.name === '清洲城'));
  assert.equal(game.enterLocalMap('不存在'), null);
});

test('政務選單結構：9 項、子選單照規格、命令列 8 項', () => {
  assert.equal(POLITICS_MENU.length, 9);
  assert.deepEqual(POLITICS_MENU.map(m => m.label),
    ['任命官職', '治理郡城', '施行法令', '視察地方', '舉行典禮', '評定會議', '召集農民兵', '家臣管理', '授予知行']);
  assert.deepEqual(POLITICS_MENU.find(m => m.id === 'hold_ceremony').sub,
    ['圍獵', '茶會', '慶賀', '接見使節']);
  assert.equal(COMMAND_BAR.length, 8);
});

test('存讀檔 roundtrip：10 槽＋自動存檔、真實檔案（fallback 後端）', async () => {
  const { dir, saves } = tmpSaveSystem();
  assert.equal(saves.backend, 'file'); // 明確指定 saveDir → 本機檔案 fallback
  const data = saves.initNewGame();
  data.currentMonth = 9;
  const info = await saves.saveGame(3, data, '測試存檔');
  assert.equal(info.empty, false);
  assert.equal(info.month, 9);
  assert.equal(info.faction, '織田家');
  assert.ok(fs.existsSync(path.join(dir, 'slot_3.json')));
  const loaded = await saves.loadGame(3);
  assert.equal(loaded.currentMonth, 9);
  assert.equal(loaded.playerFactionId, 'oda');
  await saves.autoSave(data);
  assert.ok(fs.existsSync(path.join(dir, 'auto.json')));
  const list = await saves.listSlots();
  assert.equal(list.slots.length, MAX_SLOTS);
  assert.equal(list.auto.empty, false);
  assert.equal(await saves.loadGame(7), null);
  assert.equal(await saves.deleteSlot(3), true);
  assert.equal(await saves.loadGame(3), null);
  await assert.rejects(() => saves.saveGame(11, data), /槽位/);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ---- API 真實路徑（ephemeral port + fetch） ----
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

test('API：政務委派評議已實作（0007）、子選項驗證', async () => {
  let r = await post('/api/politics/open_council', { sub: '政務提案' });
  assert.equal(r.result.implemented, true);
  assert.match(r.result.message, /評議/);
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

// ---- DB 環境判定與護欄（純函式；真 Postgres 連線待 Replit dev 驗證，不以 mock 冒充） ----
test('環境判定：NODE_ENV=production 或 REPLIT_DEPLOYMENT=1 為正式區，其餘 dev', () => {
  assert.equal(detectEnvironment({}), 'dev');
  assert.equal(detectEnvironment({ NODE_ENV: 'development' }), 'dev');
  assert.equal(detectEnvironment({ NODE_ENV: 'production' }), 'production');
  assert.equal(detectEnvironment({ REPLIT_DEPLOYMENT: '1' }), 'production');
  assert.equal(detectEnvironment({ REPLIT_DEPLOYMENT: '0' }), 'dev');
});

test('後端選擇：有 DATABASE_URL 用 Postgres；dev 無 URL fallback 檔案；正式區無 URL 報錯', () => {
  assert.deepEqual(resolveBackend({ DATABASE_URL: 'postgres://x' }),
    { backend: 'postgres', environment: 'dev' });
  assert.deepEqual(resolveBackend({ DATABASE_URL: 'postgres://x', NODE_ENV: 'production' }),
    { backend: 'postgres', environment: 'production' });
  assert.deepEqual(resolveBackend({}), { backend: 'file', environment: 'dev' });
  assert.throws(() => resolveBackend({ NODE_ENV: 'production' }), /DATABASE_URL/);
  assert.throws(() => new SaveSystem({ env: { REPLIT_DEPLOYMENT: '1' } }), /DATABASE_URL/);
});

test('環境護欄：DB 環境與程式環境不符時拒絕', () => {
  assert.equal(assertEnvironmentMatch('dev', 'dev'), true);
  assert.equal(assertEnvironmentMatch('production', 'production'), true);
  assert.equal(assertEnvironmentMatch(null, 'dev'), true); // 首次連線，之後寫入
  assert.throws(() => assertEnvironmentMatch('production', 'dev'), /環境不符/);
  assert.throws(() => assertEnvironmentMatch('dev', 'production'), /環境不符/);
});
