'use strict';
// F012/F013 單位顯示名（0013/0014）：農兵以召集郡命名（xx郡兵，如愛知郡兵），
// 家臣團以主將命名；畫面不露 unit_N 等英文 id。id 只作內部鍵（0014 Unit.id）。
const { test } = require('node:test'); const assert = require('node:assert');
const { buildScenario } = require('../core/scenario');
const military = require('../modules/military');

// 掃描玩家看得到的文字：面板 lines/note、動作 label、欄位 label、選項 label
function visibleText(panel) {
  const parts = [...(panel.lines || []), panel.note || '', panel.title || ''];
  for (const a of panel.actions || []) {
    parts.push(a.label);
    for (const f of a.fields || []) {
      parts.push(f.label);
      for (const o of f.options || []) parts.push(o.label);
    }
  }
  return parts.join('\n');
}
const ENGLISH_ID = /unit_\d|pw_\d|battle_\d|[a-z]+_[a-z]+|NaN|undefined/;

test('F013 農兵顯示為xx郡兵（愛知郡兵），不露 unit_N', () => {
  const g = buildScenario();
  const r = military.recruitPeasants(g, 'owari_aitchi');
  assert.equal(r.success, true); assert.ok(r.message);
  const p = military.panel(g);
  assert.ok(p.lines.some(l => l.includes('愛知郡兵')), p.lines.join('|'));
  assert.ok(!ENGLISH_ID.test(visibleText(p)), visibleText(p));
});

test('F013 家臣團顯示為主將家臣團，不露英文 id', () => {
  const g = buildScenario();
  military.recruitPeasants(g, 'owari_kaito');
  const dep = military.deploy(g, { commanderId: 'oda_nobunaga', costShareHouse: 1 });
  assert.equal(dep.success, true);
  const p = military.panel(g);
  assert.ok(p.lines.some(l => l.includes('海東郡兵')), p.lines.join('|'));
  assert.ok(p.lines.some(l => l.includes('織田信長家臣團')), p.lines.join('|'));
  assert.ok(!ENGLISH_ID.test(visibleText(p)), visibleText(p));
});

test('F013 戰前評定／攻擊的單位選項標籤用郡兵／主將名，不露 unit_N', () => {
  const g = buildScenario();
  military.recruitPeasants(g, 'owari_niwa');
  military.deploy(g, { commanderId: 'oda_nobunaga', costShareHouse: 1 });
  const p = military.panel(g);
  for (const id of ['estimate', 'battle']) {
    const act = p.actions.find(a => a.id === id);
    const labels = act.fields.find(f => f.name === 'unitId').options.map(o => o.label);
    assert.ok(labels.some(l => l.includes('丹羽郡兵')), labels.join('|'));
    assert.ok(labels.some(l => l.includes('織田信長家臣團')), labels.join('|'));
    assert.ok(!labels.some(l => ENGLISH_ID.test(l)), labels.join('|'));
  }
});

test('F012 集結完成訊息用郡兵名', () => {
  const g = buildScenario();
  military.recruitPeasants(g, 'owari_aitchi');
  g.currentTurn += 1;
  const r = military.upkeep(g);
  assert.ok(r.message.includes('愛知郡兵'), r.message);
  assert.ok(!ENGLISH_ID.test(r.message), r.message);
});

test('F013 舊存檔單位缺 districtId／commanderId 仍中文顯示、不露 id', () => {
  const g = buildScenario();
  g.military = { units: [
    { id: 'unit_1', kind: '農兵', troops: 450, status: '待命', morale: 60 },
    { id: 'unit_5', kind: '家臣團', troops: 1000, status: '撤退', morale: 58 },
  ], battles: [], seq: 5 };
  const p = military.panel(g);
  const text = visibleText(p);
  assert.ok(!ENGLISH_ID.test(text), text);
  assert.ok(p.lines.some(l => /兵 兵力450人 待命 士氣良好/.test(l)), p.lines.join('|'));
  assert.ok(p.lines.some(l => l.includes('家臣團 兵力1000人')), p.lines.join('|'));
});

test('F013 unitDisplayName：郡兵／主將家臣團／防呆', () => {
  const g = buildScenario();
  assert.equal(typeof military.unitDisplayName, 'function');
  assert.equal(military.unitDisplayName(g, { kind: '農兵', districtId: 'owari_aitchi' }), '愛知郡兵');
  assert.equal(military.unitDisplayName(g, { kind: '家臣團', commanderId: 'oda_nobunaga' }), '織田信長家臣團');
  assert.ok(!ENGLISH_ID.test(military.unitDisplayName(g, { kind: '農兵' })));
  assert.ok(!ENGLISH_ID.test(military.unitDisplayName(g, { kind: '家臣團' })));
});
