'use strict';
// 評議模組（0007 v1.1 / SRS_0007 FR-COU-001~012）：主動/自動觸發、四類議題、
// 表態生成、裁決忠誠影響、偏袒派系懲罰、情報行動密談室。
const intrigue = require('./intrigue');
const factionMod = require('./faction');
const LABEL = '評議（0007）';
const TOPICS = { '政務提案': '行政評議', '軍事計畫': '軍事評議', '人事任免': '特別評議', '情報行動': '情報行動' };
const OPINIONS = {
  '行政評議': { support: '內政乃立國之本，臣贊成推行。', oppose: '當前民力未復，恐難負擔，望殿下三思。' },
  '軍事評議': { support: '兵貴神速，臣願為先鋒。', oppose: '糧草不足，恐難長期作戰，望殿下三思。' },
  '特別評議': { support: '此乃安定家臣團之要，臣贊成。', oppose: '茲事體大，恐引起家臣團不安。' },
  '情報行動': { support: '知己知彼，忍者先行正是時候。', oppose: '敵方戒備森嚴，貿然行動恐暴露身分。' },
};
const fail = m => ({ success: false, implemented: true, message: m });
function ensure(g) { g.council = g.council || { pending: null, history: [], factionPower: {}, favor: { lineage: null, streak: 0 } };
  const c = g.council;
  c.pending = c.pending || null; c.history = c.history || []; c.factionPower = c.factionPower || {};
  c.favor = c.favor || { lineage: null, streak: 0 };
  // F030-F035 欄位預設與舊存檔遷移（0014 第二十一節）
  c.proposals = c.proposals || []; c.daimyoAgenda = c.daimyoAgenda || [];
  c.agenda = c.agenda || { turn: 0, points: 0, items: [] };
  c.decisions = c.decisions || []; c.proposalSeq = c.proposalSeq || 0;
  const f = g.factions && g.factions.find(x => x.id === g.playerFactionId);
  if (f && f.prestige == null) f.prestige = 50;
  return c; }
function participants(g) {
  const holders = new Set();
  for (const p of g.provinces) { if (p.holderId) holders.add(p.holderId);
    for (const c of p.castles) { if (c.assignedRetainerId) holders.add(c.assignedRetainerId);
      for (const d of c.districts) if (d.holderId) holders.add(d.holderId); } }
  return g.retainers.filter(r => r.factionId === g.playerFactionId && r.rank !== '大名' &&
    (['宿老', '家老'].includes(r.rank) || holders.has(r.id)));
}
function stanceOf(r, category) { // FR-COU-005：派系/政務傾向/忠誠
  let score = 0;
  const warlike = r.eval && r.eval.military >= r.eval.politics;
  if (category === '軍事評議') score += warlike ? 2 : -2;
  if (category === '行政評議') score += warlike ? -1 : 2;
  if (r.lineage === '外樣' && category === '特別評議') score -= 1;
  if (r.lineage === '一門') score += 1;
  if ((r.loyaltyValue == null ? 60 : r.loyaltyValue) < 41) score -= 2;
  if (r.faction) { // 0010 派系欄位（若已建立）
    if (r.faction.governance === '武功派' && category === '軍事評議') score += 2;
    if (r.faction.governance === '文治派' && category === '軍事評議') score -= 2;
  }
  return score > 0 ? '贊成' : score < 0 ? '反對' : '中立';
}
function openCouncil(g, topic) {
  const category = TOPICS[topic] || topic || '行政評議';
  if (!OPINIONS[category]) return fail(`議題須為 ${Object.keys(TOPICS).join('／')}`);
  const c = ensure(g);
  const members = participants(g).map(r => { const stance = stanceOf(r, category);
    const pool = OPINIONS[category];
    return { retainerId: r.id, name: r.name, rank: r.rank, lineage: r.lineage, stance,
      opinion: `${r.rank}・${r.name}：「${stance === '反對' ? pool.oppose : stance === '贊成' ? pool.support : '臣靜觀其變，遵從殿下裁決。'}」（${stance}）` }; });
  c.pending = { topic: topic || category, category, members, turn: g.currentTurn };
  const counts = { 贊成: 0, 反對: 0, 中立: 0 }; members.forEach(m => counts[m.stance]++);
  return { success: true, implemented: true, category, members, counts,
    secretRoom: category === '情報行動',
    message: category === '情報行動'
      ? '密談室：忍者首領入席，請至情報面板指派任務（0008）'
      : `${category}召開：贊成 ${counts.贊成}、反對 ${counts.反對}、中立 ${counts.中立}，請大名裁決` };
}
function decide(g, decision) { // FR-COU-008/009/010/011
  const c = ensure(g); if (!c.pending) return fail('目前沒有待裁決的評議');
  if (!['execute', 'veto'].includes(decision)) return fail('裁決須為 execute（執行）或 veto（否決）');
  const { members, category, topic } = c.pending;
  const counts = { 贊成: 0, 反對: 0, 中立: 0 }; members.forEach(m => counts[m.stance]++);
  const majoritySupport = counts.贊成 >= counts.反對;
  const deltas = [];
  for (const m of members) {
    let delta = 0;
    if (decision === 'execute' && m.stance === '反對' && !majoritySupport) delta = -12;
    else if (decision === 'execute' && m.stance === '贊成') delta = 8;
    else if (decision === 'veto' && m.stance === '贊成' && majoritySupport) delta = -12;
    else if (decision === 'veto' && m.stance === '反對') delta = 8;
    const member = g.retainers.find(r => r.id === m.retainerId);
    delta += factionMod.councilModifier(member || {}, category, decision); // FR-FAC-012
    if (delta) deltas.push({ retainerId: m.retainerId, delta, reason: `評議裁決：${topic}` });
    c.factionPower[m.lineage] = (c.factionPower[m.lineage] || 0) +
      ((decision === 'execute') === (m.stance === '贊成') && m.stance !== '中立' ? 1 : 0);
  }
  intrigue.applyBatchDeltas(g, deltas);
  // 偏袒檢查：連續3次裁決與同一系譜多數立場一致
  const byLineage = {};
  members.forEach(m => { byLineage[m.lineage] = byLineage[m.lineage] || { s: 0, o: 0 };
    if (m.stance === '贊成') byLineage[m.lineage].s++; if (m.stance === '反對') byLineage[m.lineage].o++; });
  const favored = Object.keys(byLineage).find(l =>
    (decision === 'execute' && byLineage[l].s > byLineage[l].o) ||
    (decision === 'veto' && byLineage[l].o > byLineage[l].s));
  let favorNote = '';
  if (favored && favored === c.favor.lineage) c.favor.streak++;
  else { c.favor = { lineage: favored || null, streak: favored ? 1 : 0 }; }
  if (c.favor.streak >= 3) {
    const others = g.retainers.filter(r => r.factionId === g.playerFactionId &&
      r.rank !== '大名' && r.lineage !== favored);
    intrigue.applyBatchDeltas(g, others.map(r => ({ retainerId: r.id, delta: -15, reason: '連續偏袒同一派系' })));
    favorNote = `；連續偏袒${favored}派，其他派系集體忠誠下降`;
    c.favor.streak = 0;
  }
  c.history.push({ turn: g.currentTurn, topic, category, decision, counts });
  c.pending = null;
  return { success: true, implemented: true,
    message: `${category}裁決：${decision === 'execute' ? '執行' : '否決'}（贊成${counts.贊成}/反對${counts.反對}）${favorNote}` };
}
function autoTrigger(g, action) { // FR-COU-002
  const map = { tax_change_large: '行政評議', new_castle: '行政評議', declare_war: '外交評議',
    alliance: '外交評議', peace: '外交評議', marriage: '外交評議',
    deploy_large: '軍事評議', appoint_commander: '軍事評議',
    heir: '特別評議', grant_castle: '特別評議', national_law: '特別評議' };
  const category = map[action];
  if (!category) return { triggered: false, message: '小規模行為不觸發評議' };
  return { triggered: true, category, message: `自動觸發${category}` };
}
function checkAutoTrigger(g) {
  const c = ensure(g);
  return { success: true, implemented: true,
    message: c.pending ? `有待裁決評議：${c.pending.category}` : '無待裁決評議' };
}

// ===== F030-F035 封建權謀主循環（0013/0014 同步）=====
const LEVEL_POINTS = { '小事': 1, '中事': 2, '大事': 3 };
const AGENDA_POINT_LIMIT = 6;
const REASONS = ['家中安定','功績卓著','師出有名','財政困難','時機未到','證據確鑿'];
function ownRetainers(g) { return g.retainers.filter(r => r.factionId === g.playerFactionId && r.rank !== '大名' && !r.dead); }
function playerFaction(g) { return g.factions.find(f => f.id === g.playerFactionId) || {}; }
function leaderOf(g, r) { try { factionMod.ensureAll && factionMod.ensureAll(g); } catch(e) {}
  return (r.faction && r.faction.leader) || r.lineage || '本家派'; }
function stanceFor(g, r, type) {
  const ev = r.eval || {}; let score = 0;
  if (['出兵','處置'].includes(type)) score += (ev.military||50) >= (ev.politics||50) ? 2 : -2;
  else if (['修城','減稅','要求知行','建設'].includes(type)) score += (ev.politics||50) >= 60 ? 2 : -1;
  else if (['聯姻'].includes(type)) score += (ev.charisma||50) >= 60 ? 2 : -1;
  if ((r.loyaltyValue == null ? 60 : r.loyaltyValue) < 41) score -= 2;
  const prestige = playerFaction(g).prestige == null ? 50 : playerFaction(g).prestige;
  if (prestige >= 70) score += 1; if (prestige < 30) score -= 1;
  return score > 0 ? '支持' : score < 0 ? '反對' : '保留';
}
function stances(g, type, excludeId) {
  const supporters = [], opponents = [];
  for (const r of participants(g).concat(ownRetainers(g).filter(r=>['宿老','家老'].includes(r.rank))))
    { if (r.id === excludeId) continue; const st = stanceFor(g, r, type);
      if (st === '支持' && !supporters.includes(r.id)) supporters.push(r.id);
      if (st === '反對' && !opponents.includes(r.id)) opponents.push(r.id); }
  return { supporters, opponents };
}
function nameOf(g, id) { const r = g.retainers.find(x => x.id === id); return r ? r.name : '大眾臉文官'; }

// F030 家臣呈報
function report(g, body) {
  ensure(g); body = body || {};
  const topic = body.topic || '家中事務';
  let r = body.retainerId ? g.retainers.find(x => x.id === body.retainerId) : null;
  if (r && r.rank === '大名') return fail('大名是裁決者，不作呈報，請選負責家臣');
  if (body.retainerId && !r) return fail('找不到呈報家臣');
  if (!r && body.role) r = ownRetainers(g).find(x => x.role === body.role) || null;
  const isOfficial = !r;
  const ev = r ? (r.eval || {}) : { politics: 40, strategy: 40, military: 40, charisma: 40 };
  const abilityKey = /財政|治理|法令|稅/.test(topic) ? 'politics' : /軍事|出兵|戰/.test(topic) ? 'military'
    : /外交|聯姻|使者/.test(topic) ? 'charisma' : 'strategy';
  const ability = ev[abilityKey] || 50;
  const accuracy = ability >= 80 ? '精準' : ability >= 60 ? '大致可信' : '粗略，恐有漏報';
  const f = playerFaction(g);
  const stance = isOfficial ? '無立場' : (r.role === '目付' ? '偏懷疑' : r.role === '政務奉行' ? '偏家中安定'
    : ['宿老','家老'].includes(r.rank) ? '偏本派利益' : '就事論事');
  const current = `${topic}現況：金${f.gold||0}、軍糧${f.militarySupply||0}，家中家臣${ownRetainers(g).length}人`;
  const suggestion = ability >= 70 ? `建議先小步試行${topic}，並安撫反對者（${stance}）`
    : ability >= 55 ? `建議照舊推進${topic}，留意成本（${stance}）`
    : `只報喜：${topic}應無大礙，可直接推行（${stance}）`;
  const hiddenRisk = (ev.strategy || 0) >= 70 || (r && r.role === '目付')
    ? `未說出口的風險：${topic}恐牽動派系不滿與忠誠，宜先探查人心` : null;
  const reporterName = isOfficial ? '大眾臉文官' : r.name;
  return { success: true, implemented: true,
    report: { reporterId: isOfficial ? 'common_official' : r.id, reporterName, topic, current, suggestion, hiddenRisk, accuracy, stance },
    message: `${reporterName}呈報「${topic}」：${current}。${suggestion}。${hiddenRisk ? hiddenRisk + '。' : ''}（準確度${accuracy}）` };
}

// F031 每月家臣提案
const PROPOSAL_TYPES = [
  { type:'出兵', level:'大事', cost:{gold:300,supply:500}, reason:'邊境可乘，宜先發制人' },
  { type:'修城', level:'中事', cost:{gold:400,supply:0}, reason:'城防老舊，宜修繕以安人心' },
  { type:'減稅', level:'中事', cost:{gold:200,supply:0}, reason:'民力未復，減稅可安撫領民' },
  { type:'聯姻', level:'大事', cost:{gold:500,supply:0}, reason:'聯姻可固同盟、牽制敵國' },
  { type:'要求知行', level:'中事', cost:{gold:0,supply:0}, reason:'功績未賞，請求授予知行' },
  { type:'建設', level:'小事', cost:{gold:150,supply:0}, reason:'小修水利，利於農耕' },
];
function generateProposals(g) {
  const c = ensure(g);
  const existing = c.proposals.filter(p => p.turn === g.currentTurn);
  if (existing.length) return { success:true, implemented:true, proposals: existing,
    message:`本月家臣提案${existing.length}案（已生成）` };
  const candidates = ownRetainers(g).filter(r => r.role || ['宿老','家老'].includes(r.rank));
  const proposers = candidates.slice(0, 6);
  if (!proposers.length) return { success:true, implemented:true, proposals: [],
    message:'本月家臣無提案' };
  const created = proposers.map((r, i) => {
    const spec = PROPOSAL_TYPES[(g.currentTurn + i) % PROPOSAL_TYPES.length];
    const st = stances(g, spec.type, r.id);
    const item = { id:'proposal_'+(++c.proposalSeq), turn:g.currentTurn, year:g.currentYear, month:g.currentMonth,
      proposerId:r.id, type:spec.type, targetId:null, targetName:spec.type, reason:`${r.name}提案：${spec.reason}`,
      costEstimate:{...spec.cost}, supporters:st.supporters, opponents:st.opponents,
      level:spec.level, deadlineTurn:g.currentTurn+2, status:'待議' };
    c.proposals.push(item); return item;
  });
  c.proposals = c.proposals.filter(p => p.turn >= g.currentTurn - 3);
  return { success:true, implemented:true, proposals: created,
    message:`本月家臣提案${created.length}案：${created.map(p=>nameOf(g,p.proposerId)+'「'+p.type+'」').join('、')}` };
}
function expireProposals(g) {
  const c = ensure(g); let expired = 0; const notes = [];
  for (const p of c.proposals) {
    if (p.status === '待議' && p.deadlineTurn < g.currentTurn) {
      p.status = p.type === '出兵' ? '逾期爆發' : '擱置'; expired++;
      intrigue.applyLoyaltyDelta(g, p.proposerId, -6, '提案逾期未處理');
      notes.push(`${nameOf(g,p.proposerId)}「${p.type}」逾期${p.status==='逾期爆發'?'爆發':'擱置'}，提案人覺得被冷落`);
    }
  }
  return { success:true, implemented:true, expired,
    message: expired ? notes.join('；') : '無逾期提案' };
}

// F032 大名議程
function addDaimyoAgenda(g, body) {
  const c = ensure(g); body = body || {};
  if (!body.type) return fail('請選擇大名議程類型');
  const level = LEVEL_POINTS[body.level] ? body.level : '中事';
  const st = stances(g, body.type, null);
  const item = { id:'agenda_'+(++c.proposalSeq), type:body.type, targetId:body.targetId||null,
    targetName:body.targetName||body.type, level, supporters:st.supporters, opponents:st.opponents, status:'待議' };
  c.daimyoAgenda.push(item);
  return { success:true, implemented:true, item,
    message:`大名議程「${item.type}・${item.targetName}」已列入評定間：支持${st.supporters.length}人、反對${st.opponents.length}人` };
}

// F033 議程排序
function findItem(g, id) { const c = ensure(g);
  return c.proposals.find(x=>x.id===id) || c.daimyoAgenda.find(x=>x.id===id) || null; }
function setAgenda(g, body) {
  const c = ensure(g); body = body || {};
  const ids = body.itemIds || (body.itemId ? [body.itemId] : []);
  if (!ids.length) return fail('請選擇排入本月評定的議案');
  let points = 0;
  for (const id of ids) { const item = findItem(g, id);
    if (!item) return fail('找不到議案，請重新整理議程清單');
    if (body.levels && body.levels[id] && body.levels[id] !== item.level && item.level === '大事')
      return fail('大事不可降級為小事偷渡，請照大事排入議程');
    points += LEVEL_POINTS[item.level] || 2; }
  if (points > AGENDA_POINT_LIMIT)
    return fail(`本月議程點數不足：需${points}點、上限${AGENDA_POINT_LIMIT}點，請減少議案或擱置下月`);
  c.agenda = { turn:g.currentTurn, points, items:[...ids] };
  return { success:true, implemented:true, agenda:c.agenda,
    message:`本月評定議程已排定${ids.length}案，佔用議程點數${points}/${AGENDA_POINT_LIMIT}` };
}

// F034/F035 裁決理由與忠誠三層
function decideItem(g, body) {
  const c = ensure(g); body = body || {};
  const item = findItem(g, body.sourceId);
  if (!item) return fail('找不到待裁決議案');
  if (!['准','駁','擱置'].includes(body.verdict)) return fail('裁決須為准、駁或擱置');
  const reasonCode = body.reasonCode || '家中安定';
  if (!REASONS.includes(reasonCode)) return fail('請選擇裁決理由（名分）');
  if (reasonCode === '證據確鑿' && !body.hasEvidence && !(g.politics && g.politics.intel > 0))
    return fail('尚無目付探查證據，不可選「證據確鑿」為裁決理由');
  const isProposal = c.proposals.includes(item);
  const mainId = isProposal ? item.proposerId : null;
  const reasonFactor = ['證據確鑿','師出有名','功績卓著'].includes(reasonCode) ? 0.5
    : reasonCode === '家中安定' ? 0.8 : 1;
  const opponents = item.opponents || [], supporters = item.supporters || [];
  const force = !isProposal && body.verdict === '准' && opponents.length > supporters.length;
  const effects = [];
  const push = (id, layer, delta) => { if (!id || !delta) return;
    if (effects.some(e=>e.retainerId===id)) return;
    effects.push({ retainerId:id, layer, delta: Math.round(delta) }); };
  if (mainId) push(mainId, '當事人', (body.verdict==='准'?8:body.verdict==='駁'?-8:-4) * (body.verdict==='准'?1:reasonFactor));
  const mainLeader = mainId ? leaderOf(g, g.retainers.find(x=>x.id===mainId)||{}) : null;
  for (const r of ownRetainers(g)) {
    if (r.id === mainId) continue;
    if (mainLeader && leaderOf(g,r) === mainLeader)
      push(r.id, '同派系', (body.verdict==='准'?3:body.verdict==='駁'?-3:-2) * reasonFactor);
    else if (opponents.includes(r.id))
      push(r.id, '其他', (body.verdict==='准'?-3:2) * reasonFactor * (force?1.5:1));
    else if (supporters.includes(r.id))
      push(r.id, '其他', (body.verdict==='准'?2:-2) * reasonFactor);
    else push(r.id, '其他', body.verdict==='擱置' ? -1*reasonFactor : 0);
  }
  for (const e of effects) intrigue.applyLoyaltyDelta(g, e.retainerId, e.delta, `裁決：${item.type}（${reasonCode}）`);
  item.status = body.verdict==='准' ? '已准' : body.verdict==='駁' ? '已駁' : '擱置';
  const neg = effects.filter(e=>e.delta<0).length, pos = effects.filter(e=>e.delta>0).length;
  const atmosphere = neg > pos + 2 ? '家中氣氛緊張' : pos > neg ? '家中氣氛安定' : '家中氣氛微妙';
  const mainName = mainId ? nameOf(g, mainId) : '家臣';
  const reaction = body.verdict==='准' ? `${mainName}領命而去` : body.verdict==='駁' ? `${mainName}面色凝重` : `${mainName}暫且退下`;
  const decision = { id:'decision_'+(++c.proposalSeq), turn:g.currentTurn, year:g.currentYear, month:g.currentMonth,
    sourceType: isProposal?'proposal':'daimyoAgenda', sourceId:item.id, verdict:body.verdict,
    reasonCode, reasonLabel:reasonCode, loyaltyEffects:effects, atmosphere };
  c.decisions.push(decision); if (c.decisions.length > 100) c.decisions = c.decisions.slice(-100);
  return { success:true, implemented:true, decision, atmosphere,
    message:`裁決「${item.type}」${body.verdict}（理由：${reasonCode}）${force?'，大名硬推':''}。${reaction}，${atmosphere}。` };
}
function monthlyCycle(g) { // 月初：逾期結算＋生成提案
  const exp = expireProposals(g); const gen = generateProposals(g);
  return { success:true, implemented:true,
    message:[exp.expired?exp.message:null, gen.message].filter(Boolean).join('；') };
}

module.exports = { label: LABEL, implemented: true, TOPICS, openCouncil, decide, autoTrigger,
  report, generateProposals, expireProposals, addDaimyoAgenda, setAgenda, decideItem, monthlyCycle, REASONS, LEVEL_POINTS, AGENDA_POINT_LIMIT,
  checkAutoTrigger, participants,
  panel(g) { const c = ensure(g);
    if (!c.proposals.some(p=>p.turn===g.currentTurn)) generateProposals(g);
    const pendingItems = [...c.proposals.filter(p=>p.status==='待議'), ...c.daimyoAgenda.filter(a=>a.status==='待議')];
    const itemLabel = it => c.proposals.includes(it)
      ? `家臣提案・${nameOf(g,it.proposerId)}「${it.type}」（${it.level}，支持${it.supporters.length}/反對${it.opponents.length}）`
      : `大名議程「${it.type}・${it.targetName}」（${it.level}，支持${it.supporters.length}/反對${it.opponents.length}）`;
    return { title: '評議・評定間',
      lines: [
        ...(c.pending ? c.pending.members.map(m => m.opinion) : ['目前無進行中的評議，選擇議題召開。']),
        `本月家臣提案${c.proposals.filter(p=>p.turn===g.currentTurn).length}案、大名議程${c.daimyoAgenda.filter(a=>a.status==='待議').length}案待議；議程點數上限${AGENDA_POINT_LIMIT}（小事1/中事2/大事3）`,
        ...(pendingItems.length ? pendingItems.map(it=>itemLabel(it)+(it.deadlineTurn!=null&&it.deadlineTurn<g.currentTurn?'（已逾期）':'')) : ['本月家臣無提案，議程清空']),
        ...c.decisions.slice(-3).map(d=>`裁決紀錄：${d.verdict}（理由${d.reasonLabel}），${d.atmosphere}`),
        ...c.history.slice(-3).map(h => `評議「${h.topic}」裁決：${h.decision === 'execute' ? '執行' : '否決'}`)],
      actions: [
        { id: 'report', label: '家臣呈報', fields: [
          { name: 'topic', label: '呈報主題', options: ['領國財政','軍事','外交','家中事務'].map(t=>({value:t,label:t})) },
          { name: 'retainerId', label: '呈報家臣', options: ownRetainers(g).map(r=>({value:r.id,label:`${r.name}（${r.rank}${r.role?'・'+r.role:''}）`})) }] },
        { id: 'proposals', label: '每月家臣提案', fields: [] },
        { id: 'daimyo_agenda', label: '新增大名議程', fields: [
          { name: 'type', label: '類型', options: ['出兵','修城','減稅','聯姻','建設','處置'].map(t=>({value:t,label:t})) },
          { name: 'targetName', label: '對象', type: 'text' },
          { name: 'level', label: '會議等級', options: ['小事','中事','大事'].map(t=>({value:t,label:t})) }] },
        ...(pendingItems.length ? [
          { id: 'agenda', label: '議程排序（排入本月評定）', fields: [
            { name: 'itemId', label: '議案', options: pendingItems.map(it=>({value:it.id,label:itemLabel(it)})) }] },
          { id: 'decide_item', label: '裁決議案（選理由）', fields: [
            { name: 'sourceId', label: '議案', options: pendingItems.map(it=>({value:it.id,label:itemLabel(it)})) },
            { name: 'verdict', label: '裁決', options: ['准','駁','擱置'].map(t=>({value:t,label:t})) },
            { name: 'reasonCode', label: '裁決理由（名分）', options: REASONS.map(t=>({value:t,label:t})) }] }] : []),
        { id: 'open', label: '召開評定會議', fields: [{ name: 'topic', label: '議題',
          options: Object.keys(TOPICS).map(t => ({ value: t, label: t })) }] },
        ...(c.pending ? [{ id: 'decide', label: '大名裁決', fields: [{ name: 'decision', label: '裁決',
          options: [{ value: 'execute', label: '執行' }, { value: 'veto', label: '否決' }] }] }] : [])],
      note: '每件事先找負責家臣呈報、進評定間開會；裁決選理由，忠誠三層影響只顯示反應與氣氛。' }; },
  action(g, id, body) { body = body || {};
    if (id === 'open') return openCouncil(g, body.topic);
    if (id === 'decide') return decide(g, body.decision);
    if (id === 'report') return report(g, body);
    if (id === 'proposals') return generateProposals(g);
    if (id === 'daimyo_agenda') return addDaimyoAgenda(g, body);
    if (id === 'agenda') return setAgenda(g, body);
    if (id === 'decide_item') return decideItem(g, { ...body,
      sourceType: ensure(g).proposals.some(p=>p.id===body.sourceId) ? 'proposal' : 'daimyoAgenda' });
    return fail('未知操作'); } };
