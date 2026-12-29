'use strict';
// 0003 家臣團測試（FR-RET-001~010）：任命名額、回收、兵力推算四組合、越階拒絕、API。
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { buildScenario } = require('../core/scenario');
const retainer = require('../modules/retainer');

const byId = (g, id) => g.retainers.find(r => r.id === id);
const directIds = (g) => g.retainers.filter(r => r.rank === '直臣' && r.factionId === 'oda').map(r => r.id);

test('兵力推算四組合對照規格第五節（FR-RET-009）', () => {
  assert.equal(retainer.maxGroupForces('宿老', '部將'), 13600);
  assert.equal(retainer.maxGroupForces('宿老', '侍大將'), 11200);
  assert.equal(retainer.maxGroupForces('家老', '部將'), 11000);
  assert.equal(retainer.maxGroupForces('家老', '侍大將'), 8600);
});

test('初始組織：柴田家老團總兵力含下層、系譜分類齊全', () => {
  const g = buildScenario();
  // 柴田 2000 + 屬臣 600x2 + 前田 1000 + 組頭 200x2 = 4600
  assert.equal(retainer.groupTotalForces(g, 'shibata_katsuie'), 4600);
  assert.ok(g.retainers.every(r => ['一門', '譜代', '外樣'].includes(r.lineage)));
  const t = retainer.tree(g);
  assert.equal(t.root.name, '織田信長');
  assert.ok(t.totalForces > 0);
});

test('任命：大名任命家老組團、家老任命屬臣與二級團長', () => {
  const g = buildScenario();
  let r = retainer.appoint(g, { retainerId: 'niwa_nagahide', newRank: '家老' });
  assert.equal(r.success, true);
  assert.equal(byId(g, 'niwa_nagahide').currentForces, 2000);
  r = retainer.appoint(g, { actorId: 'niwa_nagahide', superiorId: 'niwa_nagahide',
    retainerId: 'ikeda_tsuneoki', newRank: '屬臣' });
  assert.equal(r.success, true);
  r = retainer.appoint(g, { actorId: 'niwa_nagahide', superiorId: 'niwa_nagahide',
    retainerId: 'mori_yoshinari', newRank: '部將' });
  assert.equal(r.success, true);
  r = retainer.appoint(g, { actorId: 'mori_yoshinari', superiorId: 'mori_yoshinari',
    retainerId: 'sassa_narimasa', newRank: '組頭' });
  assert.equal(r.success, true);
  // 丹羽團：2000 + 600 + 1000 + 200 = 3800
  assert.equal(retainer.groupTotalForces(g, 'niwa_nagahide'), 3800);
});

test('任命名額上限：家老屬臣最多 3、二級團最多 4、部將組頭最多 4', () => {
  const g = buildScenario();
  retainer.appoint(g, { retainerId: 'niwa_nagahide', newRank: '家老' });
  const ids = directIds(g);
  for (let i = 0; i < 3; i++) {
    assert.equal(retainer.appoint(g, { actorId: 'niwa_nagahide', superiorId: 'niwa_nagahide',
      retainerId: ids[i], newRank: '屬臣' }).success, true);
  }
  const over = retainer.appoint(g, { actorId: 'niwa_nagahide', superiorId: 'niwa_nagahide',
    retainerId: ids[3], newRank: '屬臣' });
  assert.equal(over.success, false);
  assert.match(over.message, /名額已滿/);
  const rest = directIds(g);
  for (let i = 0; i < 4; i++) {
    assert.equal(retainer.appoint(g, { actorId: 'niwa_nagahide', superiorId: 'niwa_nagahide',
      retainerId: rest[i], newRank: '侍大將' }).success, true);
  }
  const overGroup = retainer.appoint(g, { actorId: 'niwa_nagahide', superiorId: 'niwa_nagahide',
    retainerId: directIds(g)[0], newRank: '部將' });
  assert.equal(overGroup.success, false);
  assert.match(overGroup.message, /下級家臣團已滿/);
  // 部將組頭上限（前田已有 2 組頭，再加 2 滿、第 5 名拒絕）
  const two = directIds(g).slice(0, 2);
  two.forEach(id => assert.equal(retainer.appoint(g,
    { actorId: 'maeda_toshiie', superiorId: 'maeda_toshiie', retainerId: id, newRank: '組頭' }).success, true));
  const overKumi = retainer.appoint(g, { actorId: 'maeda_toshiie', superiorId: 'maeda_toshiie',
    retainerId: directIds(g)[0], newRank: '組頭' });
  assert.equal(overKumi.success, false);
});

test('層級封閉：大名不得直接任命/解除二級家臣團成員、組頭無任命權', () => {
  const g = buildScenario();
  // 大名越階任命組頭（上司是前田，actor 是大名）
  let r = retainer.appoint(g, { actorId: 'oda_nobunaga', superiorId: 'maeda_toshiie',
    retainerId: 'niwa_nagahide', newRank: '組頭' });
  assert.equal(r.success, false);
  assert.match(r.message, /層級封閉/);
  // 大名越階解除前田（直屬柴田）
  r = retainer.dismiss(g, { actorId: 'oda_nobunaga', retainerId: 'maeda_toshiie' });
  assert.equal(r.success, false);
  assert.match(r.message, /層級封閉/);
  // 組頭無任命權
  r = retainer.appoint(g, { actorId: 'kinoshita_tokichiro', superiorId: 'kinoshita_tokichiro',
    retainerId: 'niwa_nagahide', newRank: '組頭' });
  assert.equal(r.success, false);
  assert.match(r.message, /無權任命/);
  assert.equal(retainer.isInSameChain(g, 'shibata_katsuie', 'kinoshita_tokichiro'), true);
  assert.equal(retainer.isInSameChain(g, 'niwa_nagahide', 'kinoshita_tokichiro'), false);
});

test('解除回收：解散一級團全員回收直臣；解散為浪人；直臣解除成浪人後可再任命', () => {
  const g = buildScenario();
  let r = retainer.dismiss(g, { actorId: 'oda_nobunaga', retainerId: 'shibata_katsuie' });
  assert.equal(r.success, true);
  for (const id of ['shibata_katsuie', 'sakuma_nobumori', 'maeda_toshiie', 'kinoshita_tokichiro']) {
    assert.equal(byId(g, id).rank, '直臣');
    assert.equal(byId(g, id).superiorId, 'oda_nobunaga');
  }
  r = retainer.dismiss(g, { actorId: 'oda_nobunaga', retainerId: 'niwa_nagahide' });
  assert.equal(byId(g, 'niwa_nagahide').rank, '浪人');
  r = retainer.appoint(g, { retainerId: 'niwa_nagahide', newRank: '宿老' });
  assert.equal(r.success, true);
  assert.equal(byId(g, 'niwa_nagahide').currentForces, 4000);
  r = retainer.dismiss(g, { actorId: 'oda_nobunaga', retainerId: 'niwa_nagahide', mode: 'ronin' });
  assert.equal(byId(g, 'niwa_nagahide').rank, '浪人');
});

test('兵力上限：超額設定拒絕、評價與忠誠數值不外露、忠誠文字分級（0004）', () => {
  const g = buildScenario();
  assert.equal(retainer.setForces(g, 'shibata_katsuie', 9999).success, false);
  assert.equal(retainer.setForces(g, 'shibata_katsuie', 1500).success, true);
  const pub = retainer.getAll(g)[0];
  assert.ok(!('eval' in pub) && !('loyaltyValue' in pub));
  assert.ok(typeof pub.loyalty === 'string' && pub.loyalty.length);
  assert.equal(retainer.rewardRetainer(g, 'shibata_katsuie', '獎賞家臣：家寶').success, true);
  assert.equal(retainer.manageRetainers(g, '評定忠誠', {}).implemented, true);
});

// ---- API 真實路徑 ----
let server, base;
before(async () => {
  process.env.SAVE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sengoku-ret-'));
  delete process.env.DATABASE_URL;
  delete require.cache[require.resolve('../index.js')];
  const { app } = require('../index.js');
  await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server && server.close());
const post = (p, body) => fetch(base + p, { method: 'POST',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json() }));

test('API：新遊戲→任命家老組團→組織樹兵力→解除回收→存檔含家臣團', async () => {
  await post('/api/game/new');
  let r = await post('/api/retainers/appoint', { retainerId: 'niwa_nagahide', newRank: '家老' });
  assert.equal(r.body.success, true);
  r = await post('/api/retainers/appoint', { actorId: 'niwa_nagahide', superiorId: 'niwa_nagahide',
    retainerId: 'ikeda_tsuneoki', newRank: '屬臣' });
  assert.equal(r.body.success, true);
  // 越階：大名直接任命丹羽的屬臣
  r = await post('/api/retainers/appoint', { actorId: 'oda_nobunaga', superiorId: 'niwa_nagahide',
    retainerId: 'mori_yoshinari', newRank: '屬臣' });
  assert.equal(r.status, 400);
  assert.match(r.body.message, /層級封閉/);
  let tree = await fetch(base + '/api/retainers/tree').then(x => x.json());
  const niwa = tree.root.children.find(c => c.id === 'niwa_nagahide');
  assert.equal(niwa.groupForces, 2600); // 2000 + 屬臣 600
  // 政務入口接真邏輯
  r = await post('/api/politics/manage_retainers', { sub: '任免家臣' });
  assert.equal(r.body.result.implemented, true);
  r = await post('/api/politics/manage_retainers', { sub: '評定忠誠' });
  assert.equal(r.body.result.implemented, true);
  // 存檔 roundtrip 含家臣團結構
  await post('/api/saves/1', { name: '家臣團測試' });
  r = await post('/api/retainers/dismiss', { actorId: 'oda_nobunaga', retainerId: 'niwa_nagahide' });
  assert.equal(r.body.success, true);
  tree = await fetch(base + '/api/retainers/tree').then(x => x.json());
  assert.equal(tree.root.children.find(c => c.id === 'niwa_nagahide').rank, '直臣');
  await post('/api/saves/1/load');
  tree = await fetch(base + '/api/retainers/tree').then(x => x.json());
  assert.equal(tree.root.children.find(c => c.id === 'niwa_nagahide').rank, '家老');
});
