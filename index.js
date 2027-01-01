'use strict';
// 《戰國三代記》web app 入口（Node.js + Express，比照 repeat 技術棧）
// 0002 核心系統：主選單、常駐命令列、政務選單、地圖三模式、存讀檔、回合推進。
const path = require('path');
const express = require('express');
const { GameState, COMMAND_BAR, POLITICS_MENU, notImplemented } = require('./core/gameState');
const { SaveSystem, MAX_SLOTS } = require('./core/saveSystem');
const retainer = require('./modules/retainer');
const territory = require('./modules/territory');
const council = require('./modules/council');
const military = require('./modules/military');
const intelligence = require('./modules/intelligence');
const politics = require('./modules/politics');
const intrigue = require('./modules/intrigue');
const postwar = require('./modules/postwar');
const faction = require('./modules/faction');
const evaluation = require('./modules/evaluation');
const work = require('./modules/work');
const diplomacy = require('./modules/diplomacy');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// 存檔後端：有 DATABASE_URL 用 Postgres（dev/正式 DB 分開）；SAVE_DIR 明確指定時用本機檔案（測試）。
const saveSystem = new SaveSystem(process.env.SAVE_DIR ? { saveDir: process.env.SAVE_DIR } : {});
const game = new GameState();

function requireGame(res) {
  if (game.inGame) return true;
  res.status(409).json({ success: false, message: '尚未開始遊戲，請先「從頭開始」或讀取存檔' });
  return false;
}

// 主選單四選項（FR-CORE-001）
app.get('/api/menu', (req, res) => {
  res.json({ title: '戰國三代記', options: [
    { id: 'new_game', label: '從頭開始' }, { id: 'load_game', label: '讀取' },
    { id: 'custom_retainer', label: '自創武將' }, { id: 'titles', label: '稱號一覽' },
  ], commandBar: COMMAND_BAR, politicsMenu: POLITICS_MENU, snapshot: game.snapshot() });
});

app.get('/api/factions', (req, res) => {
  const { buildScenario } = require('./core/scenario');
  const d = buildScenario();
  res.json({ factions: d.factions.map(f => ({ id: f.id, name: f.name, crest: f.crest, gold: f.gold, militarySupply: f.militarySupply,
    provinces: d.provinces.filter(p => p.factionId === f.id).map(p => p.name) })) });
});
app.post('/api/game/new', async (req, res) => {
  const data = saveSystem.initNewGame(req.body && req.body.factionId);
  const snapshot = game.startGame(data);
  try { await saveSystem.autoSave(game.data); } catch (e) { /* 自動存檔失敗不擋開局 */ }
  res.json({ success: true, snapshot, map: game.mapView() });
});
// server 重啟後自動還原自動存檔，避免已開局卻顯示尚未開始
(async () => { try { const d = await saveSystem.loadGame(0); if (d && !game.inGame) game.startGame(d); } catch (e) {} })();
app.get('/api/game/state', (req, res) => {
  res.json({ snapshot: game.snapshot(), map: game.inGame ? game.mapView() : null,
    local: game.localProvinceId ? game.provinceDetail(game.localProvinceId) : null });
});
app.post('/api/game/main-menu', (req, res) => res.json({ success: true, ...game.backToMainMenu() }));

// 結束回合：推進月份＋自動存檔（FR-CORE-011）
app.post('/api/game/end-turn', async (req, res) => {
  if (!requireGame(res)) return;
  try {
    const result = game.endTurn({
      events: () => { const a = intrigue.checkRebellion(game.data); const b = postwar.recovery(game.data);
        return { implemented: true, message: [a.message, b.message].join('；') }; },
      collectAll: () => territory.collectAll(game.data),
      councilCheck: () => council.monthlyCycle(game.data),
      intelligence: () => intelligence.processMissions(game.data),
      military: () => military.upkeep(game.data),
    });
    const auto = await saveSystem.autoSave(game.data);
    res.json({ success: true, steps: result.steps, snapshot: result.snapshot, map: game.mapView(), autoSave: auto });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// 地圖切換（FR-CORE-007）與地方地圖（FR-CORE-008）
app.post('/api/map/switch-mode', (req, res) => {
  if (!requireGame(res)) return;
  game.switchMapMode();
  res.json({ success: true, map: game.mapView(), snapshot: game.snapshot() });
});
app.get('/api/map/province/:id', (req, res) => {
  if (!requireGame(res)) return;
  const detail = game.enterLocalMap(req.params.id);
  if (!detail) return res.status(404).json({ success: false, message: '找不到該令制國' });
  res.json({ success: true, local: detail });
});
app.post('/api/map/exit-local', (req, res) => {
  game.exitLocalMap();
  res.json({ success: true, map: game.inGame ? game.mapView() : null });
});

// 政務選單（FR-CORE-004/005）：依 target 委派子系統，未實作明示
const POLITICS_DISPATCH = {
  assign_role: (sub, body) => retainer.assignRole(game.data, body.retainerId, body.role, body),
  govern_district: (sub, body) => territory.governDistrict(game.data, body.districtId, body),
  apply_law: (sub, body) => sub === '廢止法令' || body.action === 'abolish' ? politics.abolishLaw(game.data, body.law || body.name) : politics.applyLaw(game.data, body.law || sub, body),
  inspect_territory: (sub, body) => politics.inspect(game.data, body.districtId, body),
  hold_ceremony: (sub, body) => politics.ceremony(game.data, body.kind || sub, body),
  open_council: (sub) => council.openCouncil(game.data, sub),
  recruit_peasants: (sub, body) => body.districtId ? military.recruitPeasants(game.data, body.districtId) : { success: true, implemented: true, message: '召集農民兵：請於戰爭軍備面板選擇郡城' },
  manage_retainers: (sub, body) => retainer.manageRetainers(game.data, sub, body),
  grant_territory: (sub, body) => body.territoryId ? territory.grantTerritory(game.data, body.territoryId, body.retainerId) : territory.governDistrict(game.data),
};
app.post('/api/dev/:action', (req, res) => {
  if (!requireGame(res)) return;
  const g = game.data; const f = g.factions.find(x => x.id === g.playerFactionId);
  const b = req.body || {}; const r = g.retainers.find(x => x.id === b.retainerId);
  const act = req.params.action;
  if (act === 'resource') { f.gold += Number(b.gold)||0; f.militarySupply += Number(b.supply)||0; f.prestige = (f.prestige||0)+(Number(b.prestige)||0); }
  else if (act === 'time') { g.currentMonth += Number(b.months)||0; while (g.currentMonth > 12) { g.currentMonth -= 12; g.currentYear++; } while (g.currentMonth < 1) { g.currentMonth += 12; g.currentYear--; } delete g.year; delete g.month; }
  else if (act === 'retainer' && r) { if (b.loyalty != null) { r.loyaltyValue = Math.max(0,Math.min(100,Number(b.loyalty))); delete r.loyalty; }
    if (b.forces != null) r.currentForces = Number(b.forces); if (b.rank) r.rank = b.rank;
    if (b.superiorId !== undefined) r.superiorId = b.superiorId || null; }
  else if (act === 'add_retainer') g.retainers.push({ id: 'dev_'+Date.now(), name: b.name||'新家臣', factionId: g.playerFactionId,
    rank: b.rank||'直臣', lineage: '外樣', superiorId: null, currentForces: Number(b.forces)||500, loyaltyValue: 70, role: null, territoryIds: [],
    eval: { military:50, strategy:50, politics:50, charisma:50 } });
  else if (act === 'remove_retainer' && r) g.retainers = g.retainers.filter(x => x.id !== r.id);
  else if (act === 'court_title') { f.courtTitles = f.courtTitles || [];
    if (b.title && !f.courtTitles.includes(b.title)) f.courtTitles.push(b.title);
    if (b.remove) f.courtTitles = f.courtTitles.filter(t => t !== b.remove); }
  else if (act === 'shogunate_title') { f.shogunateTitles = f.shogunateTitles || [];
    if (b.title && !f.shogunateTitles.includes(b.title)) f.shogunateTitles.push(b.title);
    if (b.remove) f.shogunateTitles = f.shogunateTitles.filter(t => t !== b.remove); }
  else if (act === 'relation') { diplomacy.setRelation(g, b.factionId, b.value); }
  else return res.status(400).json({ success:false, message:'未知開發者操作' });
  res.json({ success:true, message:'開發者調整完成', courtTitles: f.courtTitles||[], shogunateTitles: f.shogunateTitles||[] });
});
app.get('/api/politics', (req, res) => res.json({ menu: POLITICS_MENU }));
app.post('/api/politics/:id', (req, res) => {
  if (!requireGame(res)) return;
  const item = POLITICS_MENU.find(m => m.id === req.params.id);
  if (!item) return res.status(404).json({ success: false, message: '找不到該政務' });
  const sub = (req.body && req.body.sub) || null;
  if (sub && item.sub.length && !item.sub.includes(sub)) {
    return res.status(400).json({ success: false, message: `「${item.label}」沒有子選項「${sub}」` });
  }
  res.json({ label: item.label, sub, result: POLITICS_DISPATCH[item.id](sub, req.body || {}) });
});

// 家臣團組織樹與任免（0003 FR-RET-002~005；層級封閉由模組驗證）
app.get('/api/retainers/tree', (req, res) => {
  if (!requireGame(res)) return;
  res.json({ success: true, ...retainer.tree(game.data) });
});
app.get('/api/retainers/:id/profile', (req, res) => {
  if (!requireGame(res)) return;
  const r = game.data.retainers.find(x => x.id === req.params.id);
  if (!r) return res.status(404).json({ success: false, message: '找不到該武將' });
  const pub = retainer.getAll(game.data).find(x => x.id === r.id) || { id: r.id, name: r.name, rank: r.rank, lineage: r.lineage };
  const works = game.data.work ? (game.data.work.assignments || []).filter(a => a.personId === r.id).map(a => a.task) : [];
  const subs = game.data.retainers.filter(x => x.superiorId === r.id).map(x => ({ id: x.id, name: x.name, rank: x.rank }));
  res.json({ success: true, profile: { ...pub, factionId: r.factionId, works, subordinates: subs, merits: r.merits || [], growth: r.growth || [] } });
});
app.post('/api/retainers/appoint', (req, res) => {
  if (!requireGame(res)) return;
  const result = retainer.appoint(game.data, req.body || {});
  res.status(result.success ? 200 : 400).json({ ...result, tree: retainer.tree(game.data) });
});
app.post('/api/retainers/found-group', (req, res) => {
  if (!requireGame(res)) return;
  const result = retainer.foundGroup(game.data, req.body || {});
  res.status(result.success ? 200 : 400).json({ ...result, tree: retainer.tree(game.data) });
});
app.post('/api/retainers/assign-group', (req, res) => {
  if (!requireGame(res)) return;
  const result = retainer.assignToGroup(game.data, req.body || {});
  res.status(result.success ? 200 : 400).json({ ...result, tree: retainer.tree(game.data) });
});
app.post('/api/retainers/dismiss', (req, res) => {
  if (!requireGame(res)) return;
  const result = retainer.dismiss(game.data, req.body || {});
  res.status(result.success ? 200 : 400).json({ ...result, tree: retainer.tree(game.data) });
});

// 常駐命令列情報面板（FR-CORE-003）
app.get('/api/info/:kind', (req, res) => {
  if (!requireGame(res)) return;
  switch (req.params.kind) {
    case 'faction': return res.json({ title: '勢力情報', factions: intelligence.factionInfo(game.data) });
    case 'retainers': { const f=game.data.factions.find(x=>x.id===game.data.playerFactionId)||{}; return res.json({ title: '武將情報', retainers: retainer.getAll(game.data), courtTitles:f.courtTitles||[], shogunateTitles:f.shogunateTitles||[] }); }
    case 'court': return res.json({ title: '朝廷情報', result: intelligence.courtInfo(game.data) });
    case 'shogunate': return res.json({ title: '幕府情報', result: intelligence.shogunateInfo(game.data) });
    default: return res.status(404).json({ success: false, message: '找不到該情報' });
  }
});

// 模組面板（0004 起逐模組加入）：GET 回標題/內容行/操作表單，POST 執行操作
const territoryView = (title, ids) => ({ panel: g => { const p = territory.panel(g);
  return { ...p, title, lines: title === '領國治理' ? p.lines : title === '領國財政' ? territory.financeLines(g) : title === '領國軍糧' ? territory.supplyLines(g) : [], actions: p.actions.filter(a => ids.includes(a.id)) }; },
  action: (g, id, body) => territory.action(g, id, body) });
const MODULES = { intrigue, territory: territoryView('領國治理', ['set_tax','upgrade','pacify','assign_daikan','dismiss_daikan','policy','project','lawsuit','market','temple','survey','daikan_review','abolish_law','grant','revoke']),
  territory_finance: territoryView('領國財政', ['set_tax','budget','loan','mint']),
  territory_supply: territoryView('領國軍糧', ['buy_supply','transport','requisition']),
  military, battle_report: { panel: g => military.battleReportPanel(g),
    action: () => ({ success: false, implemented: true, message: '戰報為彙整頁，無可執行操作' }) },
  council, intelligence, postwar, faction, evaluation, work, diplomacy };

// F030-F035 封建權謀主循環 API（0013）
app.get('/api/council/report', (req, res) => { if (!requireGame(res)) return;
  const r = council.report(game.data, req.query); res.status(r.success?200:400).json(r); });
app.get('/api/council/proposals', (req, res) => { if (!requireGame(res)) return;
  res.json(council.generateProposals(game.data)); });
app.post('/api/council/daimyo-agenda', (req, res) => { if (!requireGame(res)) return;
  const r = council.addDaimyoAgenda(game.data, req.body||{}); res.status(r.success?200:400).json({...r, panel:council.panel(game.data)}); });
app.post('/api/council/agenda', (req, res) => { if (!requireGame(res)) return;
  const r = council.setAgenda(game.data, req.body||{}); res.status(r.success?200:400).json({...r, panel:council.panel(game.data)}); });
app.post('/api/council/decide', (req, res) => { if (!requireGame(res)) return;
  const r = council.decideItem(game.data, req.body||{}); res.status(r.success?200:400).json({...r, panel:council.panel(game.data)}); });

app.get('/api/modules/:name', (req, res) => {
  if (!requireGame(res)) return;
  const m = MODULES[req.params.name];
  if (!m || !m.panel) return res.status(404).json({ success: false, message: '找不到該模組面板' });
  res.json({ success: true, panel: m.panel(game.data) });
});
app.post('/api/modules/:name/:action', (req, res) => {
  if (!requireGame(res)) return;
  const m = MODULES[req.params.name];
  if (!m || !m.action) return res.status(404).json({ success: false, message: '找不到該模組操作' });
  const result = m.action(game.data, req.params.action, req.body || {});
  if (result.changes && typeof result.changes === 'object') result.changes = result.message || '已執行';
  if (!result.changes) result.changes = result.message || (result.success ? '執行完成' : '未執行');
  if (!result.reportQuality) result.reportQuality = result.success ? '負責人回報：已完成並回報結果' : '負責人回報：未執行，原因如上';
  res.status(result.success ? 200 : 400).json({ ...result, panel: m.panel(game.data), snapshot: game.snapshot() });
});

// 存讀檔（FR-CORE-010/011）：槽位 1..10，0 為自動存檔（唯讀載入）
app.get('/api/saves', async (req, res) => {
  try { res.json(await saveSystem.listSlots()); }
  catch (err) { res.status(500).json({ success: false, message: err.message }); }
});
app.post('/api/saves/:slot', async (req, res) => {
  if (!requireGame(res)) return;
  const slot = Number(req.params.slot);
  if (!Number.isInteger(slot) || slot < 1 || slot > MAX_SLOTS) {
    return res.status(400).json({ success: false, message: '存檔位置不正確' });
  }
  try {
    const info = await saveSystem.saveGame(slot, game.data, req.body && req.body.name);
    res.json({ success: true, slot: info });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});
app.post('/api/saves/:slot/load', async (req, res) => {
  const slot = Number(req.params.slot);
  if (!Number.isInteger(slot) || slot < 0 || slot > MAX_SLOTS) {
    return res.status(400).json({ success: false, message: '存檔位置不正確' });
  }
  try {
    const data = await saveSystem.loadGame(slot);
    if (!data) return res.status(404).json({ success: false, message: '該槽位沒有存檔' });
    res.json({ success: true, snapshot: game.startGame(data), map: game.mapView() });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});
app.delete('/api/saves/:slot', async (req, res) => {
  const slot = Number(req.params.slot);
  if (!Number.isInteger(slot) || slot < 1 || slot > MAX_SLOTS) {
    return res.status(400).json({ success: false, message: '存檔位置不正確' });
  }
  try { res.json({ success: await saveSystem.deleteSlot(slot) }); }
  catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// 自創武將（FR-CORE-001；屬性初始值範圍待 0011，OI-CORE-02）與稱號一覽
app.post('/api/custom-retainer', (req, res) => {
  const name = ((req.body && req.body.name) || '').trim();
  if (!name) return res.status(400).json({ success: false, message: '請輸入武將姓名' });
  if (game.inGame) { const r = evaluation.createCustom(game.data, { name, focus: req.body.focus });
    return res.json({ success: true, retainer: r.retainer, note: r.message }); }
  res.json({ success: true, retainer: { name, evaluation: '開局後建立才會入局' },
    note: '尚未開始遊戲，僅建立名片（開局後再建立才會入局）' });
});
app.get('/api/titles', (req, res) => {
  res.json({ title: '稱號一覽', titles: game.inGame ? game.data.titles : [],
    note: '稱號解鎖規則尚未設計，目前無已解鎖稱號' });
});

if (require.main === module) {
  const port = process.env.PORT || 5000;
  // 啟動先跑 DB migration＋環境護欄；失敗直接退出，不靜默 fallback（避免寫錯 DB）。
  saveSystem.init()
    .then(info => {
      console.log(`存檔後端：${info.backend}（環境：${info.environment}）`);
      app.listen(port, '0.0.0.0', () => console.log(`戰國三代記 web app listening on ${port}`));
    })
    .catch(err => { console.error('存檔系統啟動失敗：', err.message); process.exit(1); });
}
module.exports = { app, game, saveSystem };
