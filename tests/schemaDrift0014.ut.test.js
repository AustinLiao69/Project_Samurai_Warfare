'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { buildScenario } = require('../core/scenario');
const { GameState, MapMode } = require('../core/gameState');
const diplomacy = require('../modules/diplomacy');
const military = require('../modules/military');
const intelligence = require('../modules/intelligence');

test('abilities 殘留清除：code 不讀 abilities，舊存檔遷移為 eval', () => {
  for (const p of ['modules/work.js', 'modules/territory.js', 'index.js', 'core/scenario.js']) {
    assert.ok(!fs.readFileSync(path.join(__dirname, '..', p), 'utf8').includes('abilities'), p);
  }
  const g = buildScenario('oda');
  g.retainers.push({ id: 'old', name: '舊家臣', factionId: 'oda', rank: '直臣', lineage: '外樣',
    superiorId: null, currentForces: 100, loyaltyValue: 50, territoryIds: [],
    abilities: { military: 11, intelligence: 22, politics: 33, charisma: 44 } });
  const game = new GameState(); game.startGame(g);
  const old = g.retainers.find(r => r.id === 'old');
  assert.deepEqual(old.eval, { military: 11, strategy: 22, politics: 33, charisma: 44 });
  assert.equal(old.abilities, undefined);
});

test('外交單軌：scenario 無 faction.diplomacy，同盟/婚姻/停戰即時反映地圖', () => {
  const g = buildScenario('oda');
  assert.ok(g.factions.every(f => f.diplomacy === undefined));
  const game = new GameState(); game.startGame(g); game.mapMode = MapMode.DIPLOMACY;
  assert.equal(game.mapView().provinces.find(p => p.id === 'suruga').badge, '敵對');
  diplomacy.ensure(g); g.diplomacy.relations.imagawa = 60;
  assert.equal(diplomacy.act(g, 'alliance', { factionId: 'imagawa' }).success, true);
  assert.equal(game.mapView().provinces.find(p => p.id === 'suruga').badge, '同盟');
  g.diplomacy.relations.imagawa = 70;
  assert.equal(diplomacy.act(g, 'marriage', { factionId: 'imagawa' }).success, true);
  assert.deepEqual(g.diplomacy.marriages, ['imagawa']);
  assert.equal(game.mapView().provinces.find(p => p.id === 'suruga').badge, '婚姻');
  const g2 = buildScenario('oda'); const game2 = new GameState(); game2.startGame(g2);
  game2.mapMode = MapMode.DIPLOMACY;
  assert.equal(diplomacy.act(g2, 'truce', { factionId: 'imagawa' }).success, true);
  assert.equal(game2.mapView().provinces.find(p => p.id === 'suruga').badge, '中立');
});

test('外交舊存檔遷移：faction.diplomacy 併入 g.diplomacy 後刪除', () => {
  const g = buildScenario('oda');
  g.factions.find(f => f.id === 'oda').diplomacy = { imagawa: 'alliance', saito: 'hostile' };
  delete g.diplomacy;
  diplomacy.ensure(g);
  assert.ok(g.diplomacy.relations.imagawa >= 60);
  assert.ok(g.diplomacy.alliances.includes('imagawa'));
  assert.ok(g.diplomacy.relations.saito <= 30);
  assert.ok(g.factions.every(f => f.diplomacy === undefined));
});

test('軍勢單軌：scenario 無 g.armies，地圖由 military.units 衍生', () => {
  const g = buildScenario('oda');
  assert.equal(g.armies, undefined);
  assert.ok(Array.isArray(g.military.units));
  const game = new GameState(); game.startGame(g);
  const before = game.mapView().armies;
  assert.equal(before.find(a => a.id === 'army_imagawa_main').rumor, true);
  assert.equal(before.find(a => a.id === 'army_oda_main').rumor, false);
  const dep = military.deploy(g, { commanderId: 'shibata_katsuie' });
  assert.equal(dep.success, true);
  assert.ok(game.mapView().armies.some(a => a.id === dep.unit.id && a.label.includes(String(dep.unit.troops))));
  dep.unit.troops -= 100;
  assert.ok(game.mapView().armies.find(a => a.id === dep.unit.id).label.includes(String(dep.unit.troops)));
});

test('軍勢舊存檔遷移與情報偵查同步 units', () => {
  const g = buildScenario('oda');
  g.armies = [{ id: 'army_old', factionId: 'imagawa', commanderId: 'imagawa_yoshimoto',
    troops: 1234, provinceId: 'suruga', direction: '西進', scouted: false }];
  delete g.military;
  military.ensure(g);
  assert.equal(g.armies, undefined);
  const unit = g.military.units.find(u => u.id === 'army_old');
  assert.equal(unit.troops, 1234);
  intelligence.ensure(g);
  const r = intelligence.dispatch(g, { ninjaId: 'ninja_1', type: '刺探', targetFactionId: 'imagawa' });
  assert.equal(r.success, true, r.message);
  intelligence.processMissions(g);
  assert.equal(unit.scouted, true);
});
