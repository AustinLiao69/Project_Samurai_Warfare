'use strict';
// F011 領國財政（0013/0014）：財政頁顯示每個自家郡的年貢率（district.taxRate）。
const { test } = require('node:test'); const assert = require('node:assert');
const fs = require('node:fs'); const path = require('node:path');
const { buildScenario } = require('../core/scenario');
const territory = require('../modules/territory');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('F011 財政頁列出每個自家郡年貢率', () => {
  const g = buildScenario();
  const own = territory.ownDistricts(g);
  assert.ok(own.length > 0);
  const lines = territory.financeLines(g);
  for (const { d, c } of own) {
    const line = lines.find(l => l.includes(d.name));
    assert.ok(line, `缺 ${d.name}：${lines.join('|')}`);
    assert.ok(line.includes(c.name), line);
    assert.ok(line.includes(`年貢率 ${Math.round(d.taxRate * 100)}%`), line);
  }
  assert.ok(!/NaN|undefined|owari_|mikawa_/.test(lines.join('\n')), lines.join('|'));
});

test('F011 各郡年貢率不同時逐郡顯示，改率後同步', () => {
  const g = buildScenario();
  const own = territory.ownDistricts(g);
  territory.setTaxRate(g, own[0].d.id, 0.45);
  if (own[1]) territory.setTaxRate(g, own[1].d.id, 0.15);
  const lines = territory.financeLines(g);
  assert.ok(lines.find(l => l.includes(own[0].d.name)).includes('年貢率 45%'));
  if (own[1]) assert.ok(lines.find(l => l.includes(own[1].d.name)).includes('年貢率 15%'));
});

test('F011 舊存檔缺 taxRate 以預設 30% 顯示；無自家郡空狀態', () => {
  const g = buildScenario();
  for (const { d } of territory.ownDistricts(g)) delete d.taxRate;
  const lines = territory.financeLines(g);
  assert.ok(lines.some(l => l.includes('年貢率 30%')), lines.join('|'));
  g.playerFactionId = 'no_such_faction';
  assert.ok(territory.financeLines(g).some(l => l.includes('尚無自家郡')));
});

test('F011 入口接線：領國財政面板帶年貢率清單（非空 lines）', () => {
  const idx = read('index.js');
  assert.ok(idx.includes('financeLines'), 'territory_finance 須用 financeLines');
  assert.ok(!idx.includes("lines: title === '領國治理' ? p.lines : []"), '財政頁 lines 不可為空');
});
