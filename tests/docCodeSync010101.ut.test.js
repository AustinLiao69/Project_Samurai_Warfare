const test = require('node:test'); const assert = require('node:assert');
const fs = require('fs'); const path = require('path');
const { buildScenario } = require('../core/scenario');
const politics = require('../modules/politics');
const territory = require('../modules/territory');
const postwar = require('../modules/postwar');
const intrigue = require('../modules/intrigue');
const { POLITICS_MENU } = require('../core/gameState');
const app = fs.readFileSync(path.join(__dirname, '../public/app.js'), 'utf8');
const idx = fs.readFileSync(path.join(__dirname, '../index.js'), 'utf8');

test('上一步回上一層（pageHistory/wizardBack），模組頁與戰報有上一步鈕', () => {
  assert.ok(app.includes('pageHistory') && app.includes('function wizardBack'));
  assert.ok(app.includes("['council', '評議']"), '評議頁在 MODULE_BUTTONS 建立');
  assert.ok(!app.includes("wb.onclick = () => goToPage('page-home')"));
});
test('確認框欄位與結果框欄位', () => {
  for (const k of ['對象：', '負責人：', '成本：', '預期效果：', '反對者：', '實際變化：', '負責人回報品質：'])
    assert.ok(app.includes(k), k);
  assert.ok(idx.includes('result.changes') && idx.includes('result.reportQuality'));
});
test('F008 法令三類/負責人/反對者/廢止入口', () => {
  const g = buildScenario();
  const cats = new Set(Object.values(politics.LAWS).map(l => l.category));
  assert.deepEqual([...cats].sort(), ['內政', '軍事', '經濟'].sort());
  for (const l of Object.values(politics.LAWS)) assert.ok(l.responsibleRole && l.opponents && l.cost > 0);
  const menu = POLITICS_MENU.find(m => m.id === 'apply_law');
  for (const x of ['撰錢令', '分國法', '廢止法令']) assert.ok(menu.sub.includes(x), x);
  const r = politics.applyLaw(g, '撰錢令', { responsibleId: 'murai_sadakatsu' });
  assert.equal(r.success, true); assert.equal(r.category, '經濟');
  assert.equal(g.politics.lawResponsible['撰錢令'], 'murai_sadakatsu');
  assert.deepEqual(g.factions[0].laws, g.politics.laws);
  assert.equal(politics.applyLaw(buildScenario(), '分國法', { responsibleId: 'oda_nobunaga' }).success, false);
  assert.ok(territory.panel(g).actions.some(a => a.id === 'abolish_law'));
  assert.equal(territory.action(g, 'abolish_law', { law: '撰錢令' }).success, true);
  assert.ok(!g.politics.laws.includes('撰錢令'));
});
test('F003 知行大小分級與現持有人', () => {
  const g = buildScenario();
  const grant = territory.panel(g).actions.find(a => a.id === 'grant');
  const label = grant.fields[0].options[0].label;
  assert.ok(/(小知行|偏小|中等|豐厚|大知行)/.test(label) && label.includes('現持有人') && !/\d/.test(label), label);
  const r = territory.grantTerritory(g, 'owari_niwa', 'niwa_nagahide');
  assert.ok(r.kokudaka > 0 && !/\d/.test(r.message));
  const label2 = territory.panel(g).actions.find(a => a.id === 'grant').fields[0].options.find(o => o.value === 'owari_niwa').label;
  assert.ok(label2.includes('丹羽長秀'), label2);
});
test('F004 投降條件談判', () => {
  const g = buildScenario();
  g.pendingPostWar = [{ id: 'pw_1', provinceId: 'suruga', fromFactionId: 'imagawa', attackerCommanderId: 'shibata_katsuie', attackerTroops: 1000, totalAttackerTroops: 2000 }];
  assert.ok(postwar.panel(g).actions.some(a => a.id === 'negotiate'));
  assert.equal(postwar.negotiate(g, 'pw_1', '不存在').success, false);
  const n = postwar.negotiate(g, 'pw_1', '人質歸附');
  assert.equal(n.success, true); assert.ok(n.message.includes('人質歸附'));
  const r = postwar.decideTerritory(g, 'pw_1', 'surrender', {});
  assert.equal(r.success, true); assert.equal(r.term, '人質歸附');
  const lord = g.retainers.find(x => x.id === 'imagawa_yoshimoto');
  assert.equal(lord.factionId, 'oda'); assert.ok(lord.loyaltyValue >= 60);
});
test('F010 儀式邀請對象', () => {
  const g = buildScenario();
  const before = g.retainers.find(r => r.id === 'niwa_nagahide').loyaltyValue;
  const other = g.retainers.find(r => r.id === 'ikeda_tsuneoki').loyaltyValue;
  const r = politics.ceremony(g, '慶賀', { hostId: 'murai_sadakatsu', inviteeId: 'niwa_nagahide', scale: '中' });
  assert.equal(r.success, true); assert.ok(r.message.includes('邀請對象丹羽長秀'));
  assert.ok(g.retainers.find(x => x.id === 'niwa_nagahide').loyaltyValue > before);
  assert.equal(g.retainers.find(x => x.id === 'ikeda_tsuneoki').loyaltyValue, other);
  assert.ok(app.includes('polInvitee'));
});
test('F020 謀略負責人', () => {
  const g = buildScenario();
  for (const id of ['sow', 'rumor', 'recruit']) {
    const a = intrigue.panel(g).actions.find(x => x.id === id);
    assert.ok(a.fields.some(f => f.name === 'responsibleId'), id);
  }
  assert.equal(intrigue.action(g, 'sow', { retainerId: 'matsudaira_motoyasu' }).success, false);
  assert.equal(intrigue.action(g, 'sow', { responsibleId: 'oda_nobunaga', retainerId: 'matsudaira_motoyasu' }).success, false);
  const r = intrigue.action(g, 'sow', { responsibleId: 'murai_sadakatsu', retainerId: 'matsudaira_motoyasu' });
  assert.equal(r.success, true); assert.ok(r.message.includes('村井貞勝負責離間'));
});
test('F002 功績紀錄入口', () => {
  assert.ok(POLITICS_MENU.find(m => m.id === 'manage_retainers').sub.includes('功績紀錄'));
  assert.ok(app.includes("sub === '功績紀錄'"));
});
test('F026 評議頁建立與入口', () => {
  assert.ok(app.includes("['council', '評議']"));
  assert.ok(app.includes("goToPage('page-council')"));
});
test('死 code 清理與開發者選項訊息欄', () => {
  assert.ok(!app.includes('buildIntelMenu'));
  assert.ok(app.includes('id="dvMsg"'));
  const css = fs.readFileSync(path.join(__dirname, '../public/style.css'), 'utf8');
  assert.ok(!css.includes('#commandToggle') && !css.includes('#pageDots'));
});
test('Playwright E2E 驗結果框', () => {
  const e2e = fs.readFileSync(path.join(__dirname, 'e2e-buttons.cjs'), 'utf8');
  for (const k of ['實際變化', '負責人回報品質', 'wizard-back', "require('playwright')"]) assert.ok(e2e.includes(k), k);
});
