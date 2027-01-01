'use strict';
const { test } = require('node:test'); const assert = require('node:assert');
const fs = require('fs'); const path = require('path');
const { buildScenario } = require('../core/scenario');
const council = require('../modules/council');

test('F030 呈報能力準確度/立場/風險揭露/文官fallback/大名不呈報', () => {
  const g = buildScenario();
  const hi = council.report(g, { topic: '領國財政', retainerId: 'niwa_nagahide' }); // politics88 strategy75
  assert.equal(hi.success, true); assert.ok(hi.report.current && hi.report.suggestion);
  assert.ok(hi.report.hiddenRisk, '智謀夠高揭露未說出口風險');
  assert.ok(hi.message.includes('丹羽長秀'));
  const lo = council.report(g, { topic: '領國財政', retainerId: 'hachisuka_masakatsu' }); // politics45 strategy62
  assert.ok(!lo.report.hiddenRisk || lo.report.accuracy !== hi.report.accuracy);
  assert.notEqual(hi.report.suggestion, lo.report.suggestion, '換人答案不同');
  const fb = council.report(g, { topic: '領國財政' });
  assert.ok(fb.message.includes('大眾臉文官'));
  const daimyo = council.report(g, { topic: '領國財政', retainerId: 'oda_nobunaga' });
  assert.equal(daimyo.success, false); assert.ok(daimyo.message.includes('大名'));
});

test('F031 每月提案生成上限/欄位/空狀態/逾期擱置後果', () => {
  const g = buildScenario();
  const r = council.generateProposals(g);
  assert.equal(r.success, true); assert.ok(r.proposals.length >= 1 && r.proposals.length <= 6);
  const proposers = r.proposals.map(p => p.proposerId);
  assert.equal(new Set(proposers).size, proposers.length, '每人每月至多一案');
  for (const p of r.proposals) { assert.ok(p.reason && p.level && p.deadlineTurn >= g.currentTurn && p.status === '待議'); assert.ok(Array.isArray(p.supporters) && Array.isArray(p.opponents)); }
  const again = council.generateProposals(g);
  assert.equal(again.proposals.length, r.proposals.length, '同月不重複生成');
  // 逾期：把期限改到過去，推進檢查
  const p0 = g.council.proposals[0]; const proposer = g.retainers.find(x => x.id === p0.proposerId);
  const before = proposer.loyaltyValue; p0.deadlineTurn = g.currentTurn - 1;
  const exp = council.expireProposals(g);
  assert.ok(exp.expired >= 1); assert.ok(['逾期爆發','擱置'].includes(p0.status));
  assert.ok(proposer.loyaltyValue < before, '逾期提案人忠誠下降');
  const g2 = buildScenario(); g2.retainers = g2.retainers.filter(x => x.rank === '大名' || x.factionId !== g2.playerFactionId);
  const empty = council.generateProposals(g2);
  assert.ok(empty.message.includes('本月家臣無提案'));
});

test('F032 大名議程新增/表態/威望與硬推代價', () => {
  const g = buildScenario();
  const add = council.addDaimyoAgenda(g, { type: '出兵', targetName: '今川家', level: '大事' });
  assert.equal(add.success, true); assert.ok(add.item.supporters.length + add.item.opponents.length >= 1);
  assert.ok(add.message.includes('今川家'));
  // 硬推：反對多時准許仍可但忠誠代價
  const item = g.council.daimyoAgenda[0];
  item.supporters = []; item.opponents = g.retainers.filter(x => x.factionId === 'oda' && x.rank !== '大名').slice(0,3).map(x=>x.id);
  const before = item.opponents.map(id => g.retainers.find(x=>x.id===id).loyaltyValue);
  const dec = council.decideItem(g, { sourceType: 'daimyoAgenda', sourceId: item.id, verdict: '准', reasonCode: '家中安定', force: true });
  assert.equal(dec.success, true); assert.ok(dec.message.includes('硬推'));
  const after = item.opponents.map(id => g.retainers.find(x=>x.id===id).loyaltyValue);
  assert.ok(after.some((v,i)=>v<before[i]));
});

test('F033 議程排序點數上限/等級佔用/大事不可降級', () => {
  const g = buildScenario(); council.generateProposals(g);
  council.addDaimyoAgenda(g, { type: '修城', targetName: '清洲城', level: '大事' });
  const items = [...g.council.proposals, ...g.council.daimyoAgenda];
  const all = council.setAgenda(g, { itemIds: items.map(x=>x.id) });
  // 點數有限：全選可能超限須拒絕或截斷並說明
  if (!all.success) assert.ok(all.message.includes('議程'));
  const one = council.setAgenda(g, { itemIds: [items[0].id] });
  assert.equal(one.success, true); assert.ok(one.agenda.points > 0);
  const big = g.council.daimyoAgenda[0];
  const down = council.setAgenda(g, { itemIds: [big.id], levels: { [big.id]: '小事' } });
  assert.equal(down.success, false); assert.ok(down.message.includes('大事'));
});

test('F034/F035 裁決理由代價/證據限制/忠誠三層/氣氛不露數值', () => {
  const g = buildScenario(); council.generateProposals(g);
  const p = g.council.proposals[0];
  const noEvidence = council.decideItem(g, { sourceType: 'proposal', sourceId: p.id, verdict: '駁', reasonCode: '證據確鑿' });
  assert.equal(noEvidence.success, false); assert.ok(noEvidence.message.includes('證據'));
  const proposer = g.retainers.find(x=>x.id===p.proposerId); const before = proposer.loyaltyValue;
  const dec = council.decideItem(g, { sourceType: 'proposal', sourceId: p.id, verdict: '准', reasonCode: '功績卓著' });
  assert.equal(dec.success, true); assert.ok(dec.atmosphere); assert.ok(!/\d/.test(dec.message.replace(/\d+月|\d+年/g,'')), '結果不露忠誠數值: '+dec.message);
  const rec = g.council.decisions[g.council.decisions.length-1];
  assert.ok(rec.loyaltyEffects.length >= 1);
  const layers = new Set(rec.loyaltyEffects.map(e=>e.layer));
  assert.ok(layers.has('當事人'));
  const main = rec.loyaltyEffects.find(e=>e.layer==='當事人');
  const others = rec.loyaltyEffects.filter(e=>e.layer==='其他');
  if (others.length) assert.ok(Math.abs(main.delta) >= Math.abs(others[0].delta));
  assert.ok(proposer.loyaltyValue !== before || main.delta === 0);
  // 擱置也是裁決
  const g2 = buildScenario(); council.generateProposals(g2); const p2 = g2.council.proposals[0];
  const shelve = council.decideItem(g2, { sourceType:'proposal', sourceId:p2.id, verdict:'擱置', reasonCode:'時機未到' });
  assert.equal(shelve.success, true); assert.equal(p2.status, '擱置');
});

test('面板與API接線/舊存檔預設', () => {
  const g = buildScenario(); g.council = { pending: null, history: [] }; // 舊存檔
  const panel = council.panel(g);
  const text = panel.lines.join('\n') + panel.actions.map(a=>a.label).join('\n');
  for (const k of ['家臣提案','大名議程','議程','裁決']) assert.ok(text.includes(k), k);
  assert.ok(!/proposal_|agenda_|NaN|undefined/.test(text));
  assert.ok(Array.isArray(g.council.proposals) && Array.isArray(g.council.decisions));
  const idx = fs.readFileSync(path.join(__dirname,'../index.js'),'utf8');
  for (const route of ['/api/council/report','/api/council/proposals','/api/council/daimyo-agenda','/api/council/agenda','/api/council/decide'])
    assert.ok(idx.includes(route), route);
});
