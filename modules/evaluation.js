'use strict';
// 武將評價模組（0011 v1.0 / SRS_0011 FR-EVAL-001~012）：四面向文字評語、
// 不露數值/等級標籤、行動統計與評價演化、自創武將屬性範圍。
const LABEL = '武將評價（0011）';
const WORDS = {
  military: ['不值一提', '稍通軍事', '嶄露頭角', '頗有勇名', '名將之風', '無敵猛將'],
  strategy: ['毫無機鋒', '略有小計', '聰明機智', '奇謀之將', '謀略過人', '智計百出'],
  politics: ['治事無能', '可堪使用', '能幹之材', '為政清明', '治國之能臣', '天下文臣之宗'],
  charisma: ['不苟言笑', '平庸無奇', '巧舌如簧', '人望漸隆', '呼風喚雨', '魅力無雙'],
};
const DIM_LABEL = { military: '軍事', strategy: '智謀', politics: '政治', charisma: '魅力' };
// 升級門檻：累積次數 + 成功率（軍事依規格表，其餘同構草案 FR-EVAL-004）
const THRESHOLDS = [null,
  { count: 2, rate: 0 }, { count: 5, rate: 0.5 }, { count: 10, rate: 0.6 },
  { count: 20, rate: 0.7 }, { count: 30, rate: 0.8 }];
const fail = m => ({ success: false, implemented: true, message: m });
function gradeIndex(score) { return Math.min(5, Math.floor(Math.max(0, Math.min(100, score)) / 17)); }
function word(dim, score) { return WORDS[dim][gradeIndex(score)]; }
function ensureStats(r) { r.stats = r.stats || { battles: 0, wins: 0, losses: 0,
  intelMissions: 0, intelSuccess: 0, facilityUpgrades: 0, governCount: 0,
  persuadeSuccess: 0, moraleBoosts: 0 }; return r.stats; }
function evaluationOf(r) { const ev = r.eval || {};
  return Object.keys(WORDS).map(dim => `${DIM_LABEL[dim]}：${word(dim, ev[dim] == null ? 50 : ev[dim])}`).join('、'); }
function getScore(g, retainerId, dim) { const r = g.retainers.find(x => x.id === retainerId);
  return r && r.eval ? r.eval[dim] : null; } // 內部計算用，不進 UI
function recordAction(g, retainerId, dim, success) {
  const r = g.retainers.find(x => x.id === retainerId); if (!r) return fail('找不到武將');
  const st = ensureStats(r); r.eval = r.eval || { military: 50, strategy: 50, politics: 50, charisma: 50 };
  const counters = { military: ['battles', 'wins'], strategy: ['intelMissions', 'intelSuccess'],
    politics: ['facilityUpgrades', 'governCount'], charisma: ['persuadeSuccess', 'moraleBoosts'] };
  const [countKey, successKey] = counters[dim] || [];
  if (!countKey) return fail('面向須為 military/strategy/politics/charisma');
  st[countKey]++; if (success) st[successKey]++;
  const count = st[countKey], rate = count ? st[successKey] / count : 0;
  let target = gradeIndex(r.eval[dim]);
  for (let i = 1; i <= 5; i++) if (count >= THRESHOLDS[i].count && rate >= THRESHOLDS[i].rate) target = Math.max(target, i);
  r.growth = r.growth || [];
  r.growth.push(`第${g.currentTurn || 1}回合 ${DIM_LABEL[dim]}${success ? '成功' : '失敗'}`);
  if (r.growth.length > 50) r.growth = r.growth.slice(-50);
  let narrative = null;
  if (target > gradeIndex(r.eval[dim])) {
    r.eval[dim] = Math.round(target * 17 + 8); // 提升到新等級中間值 FR-EVAL-005
    narrative = `${r.name}在${DIM_LABEL[dim]}方面${WORDS[dim][target]}，眾人刮目相看。`;
    r.growth.push(`第${g.currentTurn || 1}回合 ${narrative}`);
  }
  return { success: true, implemented: true, narrative,
    message: narrative || `${r.name}${DIM_LABEL[dim]}評價：${word(dim, r.eval[dim])}` };
}
function createCustom(g, { name, focus }) { // 自創武將屬性範圍（OI-CORE-02 定義）
  name = String(name || '').trim(); if (!name) return fail('請輸入武將姓名');
  const base = { military: 45, strategy: 45, politics: 45, charisma: 45 };
  if (focus && base[focus] != null) base[focus] = 65;
  const r = { id: `custom_${Date.now()}`, name, factionId: g.playerFactionId, rank: '直臣',
    lineage: '外樣', loyaltyValue: 70, knownLoyaltyLevel: null,
    superiorId: g.factions.find(f => f.id === g.playerFactionId).daimyoId,
    currentForces: 1000, territoryIds: [], eval: base, custom: true };
  ensureStats(r); g.retainers.push(r);
  return { success: true, implemented: true, retainer: { id: r.id, name, evaluation: evaluationOf(r) },
    message: `自創武將${name}加入麾下（直臣）：${evaluationOf(r)}` };
}
module.exports = { label: LABEL, implemented: true, WORDS, DIM_LABEL, gradeIndex, word,
  evaluationOf, getScore, recordAction, createCustom, ensureStats,
  panel(g) { return { title: '武將評價',
    lines: g.retainers.filter(r => r.factionId === g.playerFactionId).map(r=>r.name+' 成長紀錄：'+((r.growth&&r.growth.length)?r.growth.join('、'):'無')).concat(g.retainers.filter(r => r.factionId === g.playerFactionId)
      .map(r => `${r.name}（${r.rank}）：${evaluationOf(r)}`)),
    actions: [{ id: 'custom', label: '自創武將', fields: [
      { name: 'name', label: '姓名' },
      { name: 'focus', label: '擅長面向', options: Object.entries(DIM_LABEL)
        .map(([k, v]) => ({ value: k, label: v })) }] }],
    note: '只顯示文字評語，不顯示數值；評價隨參戰/任務/治理等行動演化。' }; },
  action(g, id, body) { if (id === 'custom') return createCustom(g, body); return fail('未知操作'); } };
