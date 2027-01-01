'use strict';
// 010103 tweak：畫面除兵力／金／糧外不得有數字（2027-01-01 定版）
const { test } = require('node:test'); const assert = require('node:assert');
const fs = require('node:fs'); const path = require('node:path');
const { buildScenario } = require('../core/scenario');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
// 移除允許的數字語境（兵力／金／糧）後，不得殘留阿拉伯數字或百分比
function stripAllowed(s) {
  return String(s)
    .replace(/全勢力兵力\s*\d+（家臣團\s*\d+＋城兵\s*\d+＋農民兵\s*\d+）/g, '')
    .replace(/(耗金|金|軍糧|兵糧|兵力|城兵上限|駐兵兵力|損失兵力|召集兵力|出兵中兵力共|預估月消耗軍糧|預估月收軍糧|每月淨增減|負債|借貸|購買軍糧|運輸軍糧|徵收軍糧|金剩|需|現有)\s*[+-]?\d+/g, '')
    .replace(/預估月收\s*(金|軍糧)\s*\d+/g, '')
    .replace(/損耗\d+，實得\d+/g, '')
    .replace(/\d+\s*人/g, ''); // 兵力人數
}
function assertNoNumbers(text, where) {
  const rest = stripAllowed(text);
  assert.ok(!/[0-9%]/.test(rest), `${where} 殘留數字：${text}（剝除允許後：${rest}）`);
}
test('全部模組面板 lines/note/actions/options 無非允許數字', () => {
  const g = buildScenario();
  const mods = ['intrigue','territory','military','council','intelligence','postwar','faction','evaluation','work','diplomacy'];
  for (const m of mods) { const p = require('../modules/' + m).panel(g);
    const texts = [...(p.lines || []), p.note || '', ...(p.actions || []).flatMap(a => [a.label,
      ...(a.fields || []).flatMap(fl => [fl.label, ...(fl.options || []).map(o => o.label)])])];
    for (const t of texts) assertNoNumbers(t, m);
  }
  const territory = require('../modules/territory');
  territory.financeLines(g).forEach(t => assertNoNumbers(t, 'finance'));
  territory.supplyLines(g).forEach(t => assertNoNumbers(t, 'supply'));
  require('../modules/military').battleReportPanel(g).lines.forEach(t => assertNoNumbers(t, 'battle'));
});
test('郡不顯示忠誠數字：地方地圖無忠誠欄位、領國面板民心分級', () => {
  const { GameState } = require('../core/gameState');
  const gs = new GameState(); gs.startGame(buildScenario('oda'));
  const local = gs.provinceDetail(gs.data.provinces[0].id);
  for (const c of local.castles) { assert.ok(c.levelGrade && !('level' in c));
    for (const d of c.districts) { assert.ok(!('loyalty' in d) && !('output' in d) && d.outputGrade, JSON.stringify(d)); } }
  const app = read('public/app.js');
  assert.ok(!app.includes('<th>忠誠度</th>') && !app.includes('${d.loyalty}') && !app.includes('Lv${c.level}'));
  const lines = require('../modules/territory').panel(buildScenario()).lines.join('\n');
  assert.ok(/民心(民怨沸騰|不安|平穩|安居|歸心)/.test(lines) && !/民心\s*\d/.test(lines));
});
test('代表性訊息文字分級：年貢/關係/品質/士氣/成功把握/支持反對', () => {
  const g = buildScenario(); const territory = require('../modules/territory');
  const own = territory.ownDistricts(g)[0];
  const tax = territory.setTaxRate(g, own.d.id, '沉重');
  assert.ok(tax.success && tax.message.includes('年貢設為沉重') && !/[0-9%]/.test(tax.message), tax.message);
  assert.equal(territory.setTaxRate(g, own.d.id, 0.3).success, true); // 內部數值仍可
  const work = require('../modules/work').panel(g).lines.join('\n');
  assert.ok(/品質(粗疏|平平|穩妥|精良|卓越)/.test(work) && !/品質\s*\d/.test(work));
  const council = require('../modules/council').panel(g).lines.join('\n');
  assert.ok(!/支持\d|反對\d|議程點數/.test(council), council);
  const intel = require('../modules/intelligence').panel(g).lines.join('\n');
  assert.ok(!/Lv\d|成功率\s*\d|%/.test(intel), intel);
  const dip = require('../modules/diplomacy').panel(g).lines.join('\n');
  assert.ok(/關係(敵對|冷淡|中立|友好|親密)/.test(dip) && !/關係\s*\d/.test(dip), dip);
});
test('0013/0014/0015/規格書同步數字顯示定版', () => {
  for (const f of ['0013. 功能清單與連接表.md','0014. 資料Schema.md','0015. 頁面清單.md','0000.Product_SPEC.md'])
    assert.ok(read('00.Documentation/0030.SPECs/' + f).includes('除兵力'), f);
});
