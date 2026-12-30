'use strict';
// 0014 檢視 3034-3037 缺漏：功績寫入、預算驗證、廢止法令真執行、大名名衍生、舊存檔預設、骨架城主 id
const test = require('node:test'); const assert = require('node:assert');
const { buildScenario } = require('../core/scenario');
const { GameState } = require('../core/gameState');
const intrigue = require('../modules/intrigue');
const territory = require('../modules/territory');
const politics = require('../modules/politics');
const diplomacy = require('../modules/diplomacy');

test('0014功績：獎賞寫入 retainer.merits', () => {
  const g = buildScenario('oda');
  const r = g.retainers.find(x => x.factionId === 'oda' && x.rank !== '大名');
  const res = intrigue.reward(g, r.id, Object.keys(intrigue.REWARDS)[0]);
  assert.ok(res.success, res.message);
  assert.ok(Array.isArray(r.merits) && r.merits.length === 1 && r.merits[0].includes('獎賞'));
});

test('0014預算：總和須100、只存三欄數值，非法拒絕且不寫入', () => {
  const g = buildScenario('oda'); const f = g.factions.find(x => x.id === 'oda');
  assert.strictEqual(territory.action(g, 'budget', { military: 50, internal: 50, diplomacy: 50 }).success, false);
  assert.strictEqual(f.budget, undefined);
  const ok = territory.action(g, 'budget', { military: '40', internal: 40, diplomacy: 20, evil: 999 });
  assert.ok(ok.success, ok.message);
  assert.deepStrictEqual(f.budget, { military: 40, internal: 40, diplomacy: 20 });
});

test('0014法令：territory abolish_law 真廢止，未施行拒絕（非假成功）', () => {
  const g = buildScenario('oda');
  assert.strictEqual(territory.action(g, 'abolish_law', { law: '樂市樂座' }).success, false);
  assert.ok(politics.applyLaw(g, '樂市樂座').success);
  const res = territory.action(g, 'abolish_law', { law: '樂市樂座' });
  assert.ok(res.success, res.message);
  assert.ok(!g.politics.laws.includes('樂市樂座'));
  const f = g.factions.find(x => x.id === 'oda');
  assert.ok(!(f.laws || []).includes('樂市樂座'));
});

test('0014外交：面板大名名由 daimyoId 衍生，不靠無寫入點 daimyoName', () => {
  const g = buildScenario('oda');
  const lines = diplomacy.panel(g).lines.join('\n');
  const other = g.factions.find(f => f.id !== 'oda');
  const daimyo = g.retainers.find(r => r.id === other.daimyoId);
  assert.ok(lines.includes(daimyo.name), lines);
  assert.ok(!lines.includes('（）'), lines);
});

test('0014舊存檔：缺欄位補預設不崩（facilities/merits/eval/根陣列/schemaVersion）', () => {
  const g = buildScenario('oda');
  delete g.schemaVersion; delete g.titles; delete g.pendingPostWar; delete g.events;
  const d = g.provinces[0].castles[0].districts[0];
  delete d.facilities; delete d.taxRate; delete d.loyalty;
  const r = g.retainers[1]; delete r.merits; delete r.growth; delete r.territoryIds; delete r.eval;
  const gs = new GameState(); gs.startGame(g);
  assert.strictEqual(g.schemaVersion, 1);
  assert.deepStrictEqual(g.titles, []); assert.deepStrictEqual(g.pendingPostWar, []);
  assert.deepStrictEqual(d.facilities, []); assert.strictEqual(d.taxRate, 0.3);
  assert.ok(typeof d.loyalty === 'number');
  assert.deepStrictEqual(r.merits, []); assert.deepStrictEqual(r.growth, []);
  assert.deepStrictEqual(r.eval, { military: 50, strategy: 50, politics: 50, charisma: 50 });
  // 領國結算不因缺 facilities 崩
  assert.ok(territory.action(g, 'budget', { military: 40, internal: 40, diplomacy: 20 }).success);
});

test('0014骨架：城 assignedRetainerId 為有效 id 或 null，不填人名', () => {
  const g = buildScenario('oda'); const ids = new Set(g.retainers.map(r => r.id));
  for (const p of g.provinces) for (const c of p.castles)
    assert.ok(c.assignedRetainerId == null || ids.has(c.assignedRetainerId), c.name + ':' + c.assignedRetainerId);
});

test('0014功績：戰勝寫入主將 merits（戰功）', () => {
  const military = require('../modules/military');
  const g = buildScenario('oda');
  const dep = military.deploy(g, { commanderId: 'oda_nobunaga', costShareHouse: 1 });
  const r = military.battle(g, { unitId: dep.unit.id, targetType: 'district', targetId: 'mikawa_nukata' });
  assert.strictEqual(r.captured, true);
  const cmd = g.retainers.find(x => x.id === 'oda_nobunaga');
  assert.ok((cmd.merits || []).some(m => m.includes('戰功')), JSON.stringify(cmd.merits));
});
