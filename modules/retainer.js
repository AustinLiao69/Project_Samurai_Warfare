'use strict';
// 家臣團模組（0003 家臣團模組 v1.0 / SRS_0003 FR-RET-001~010）
// 三層級：本家（大名）→ 一級（宿老/家老）→ 二級（部將/侍大將）→ 組頭。
// 層級封閉（FR-RET-003/008）：任命/解除只能由直屬上司執行，大名不得直接干涉二級家臣團。
// 忠誠度（0004）、武將評價（0011）、派系行為（0010）不在本模組，維持 stub 明標。
const { notImplemented } = require('../core/gameState');
const intrigue = require('./intrigue');
const evaluation = require('./evaluation');
const LABEL = '家臣團（0003）';

const RANK = Object.freeze({
  DAIMYO: '大名', SHUKURO: '宿老', KARO: '家老', ZOKUSHIN: '屬臣',
  JIKISHIN: '直臣', BUSHO: '部將', SAMURAI_TAISH: '侍大將', KUMIGASHIRA: '組頭', RONIN: '浪人',
});
// FR-RET-001 兵力上限（硬性限制）
const FORCE_CAP = { '大名': 5000, '宿老': 4000, '家老': 2000, '屬臣': 600, '直臣': 1000,
  '部將': 1000, '侍大將': 600, '組頭': 200, '浪人': 0 };
// 每位上司可任命的下屬階級與名額（null＝不限；_groups＝下級家臣團上限）
const APPOINT_RULES = {
  '大名': { '宿老': null, '家老': null, '直臣': null },
  '宿老': { '屬臣': 4, '部將': null, '侍大將': null, _groups: 4 },
  '家老': { '屬臣': 3, '部將': null, '侍大將': null, _groups: 4 },
  '部將': { '組頭': 4 },
  '侍大將': { '組頭': 3 },
  '屬臣': {}, '直臣': {}, '組頭': {}, '浪人': {},
};
const LINEAGES = ['一門', '譜代', '外樣']; // FR-RET-006

const fail = (message) => ({ success: false, implemented: true, message });
const ok = (message, extra) => ({ success: true, implemented: true, message, ...(extra || {}) });

function getRetainer(gameData, id) { return gameData.retainers.find(r => r.id === id) || null; }
function factionRetainers(gameData, factionId) {
  return gameData.retainers.filter(r => r.factionId === (factionId || gameData.playerFactionId));
}
function daimyoOf(gameData, factionId) {
  const f = gameData.factions.find(x => x.id === (factionId || gameData.playerFactionId));
  return f ? getRetainer(gameData, f.daimyoId) : null;
}
function subordinates(gameData, id) { return gameData.retainers.filter(r => r.superiorId === id); }
function descendants(gameData, id) {
  const out = [];
  for (const s of subordinates(gameData, id)) { out.push(s, ...descendants(gameData, s.id)); }
  return out;
}
function forcesOf(r) {
  const cap = FORCE_CAP[r.rank] ?? 0;
  return Math.min(r.currentForces == null ? cap : r.currentForces, cap);
}
function groupTotalForces(gameData, leaderId) {
  const leader = getRetainer(gameData, leaderId);
  if (!leader) return 0;
  return forcesOf(leader) + descendants(gameData, leaderId).reduce((s, r) => s + forcesOf(r), 0);
}
function calculateAllForces(gameData, factionId) {
  return factionRetainers(gameData, factionId).reduce((s, r) => s + forcesOf(r), 0);
}
// 規格第五節：滿編一級家臣團最大兵力推算
function maxGroupForces(leaderRank, subLeaderRank) {
  const rules = APPOINT_RULES[leaderRank];
  if (!rules || !rules._groups) return null;
  const subRules = APPOINT_RULES[subLeaderRank];
  if (!subRules || subRules['組頭'] == null) return null;
  return FORCE_CAP[leaderRank]
    + rules['屬臣'] * FORCE_CAP['屬臣']
    + rules._groups * (FORCE_CAP[subLeaderRank] + subRules['組頭'] * FORCE_CAP['組頭']);
}
function isInSameChain(gameData, aId, bId) {
  let cur = getRetainer(gameData, bId);
  while (cur) { if (cur.id === aId) return true; cur = cur.superiorId ? getRetainer(gameData, cur.superiorId) : null; }
  return false;
}
function canAppoint(gameData, superiorId, newRank) {
  const sup = getRetainer(gameData, superiorId);
  if (!sup) return { ok: false, message: '找不到上司' };
  const rules = APPOINT_RULES[sup.rank] || {};
  if (!(newRank in rules)) return { ok: false, message: `${sup.name}（${sup.rank}）無權任命「${newRank}」` };
  const subs = subordinates(gameData, superiorId);
  if (newRank === '部將' || newRank === '侍大將') {
    const groups = subs.filter(r => r.rank === '部將' || r.rank === '侍大將').length;
    if (groups >= rules._groups) return { ok: false, message: `${sup.name}的下級家臣團已滿（最多 ${rules._groups} 個）` };
  } else if (rules[newRank] != null) {
    const n = subs.filter(r => r.rank === newRank).length;
    if (n >= rules[newRank]) return { ok: false, message: `${sup.name}的「${newRank}」名額已滿（最多 ${rules[newRank]} 名）` };
  }
  return { ok: true };
}

// 任命（FR-RET-002~004）：actorId 必須是直屬上司本人（層級封閉）
function appoint(gameData, { actorId, retainerId, newRank, superiorId }) {
  const daimyo = daimyoOf(gameData);
  const supId = superiorId || (daimyo && daimyo.id);
  const actor = actorId || supId;
  const target = getRetainer(gameData, retainerId);
  const sup = getRetainer(gameData, supId);
  if (!target) return fail('找不到該家臣');
  if (!sup) return fail('找不到上司');
  if (target.rank === '大名') return fail('大名不可被任命');
  if (target.factionId !== sup.factionId) return fail('不可任命他勢力家臣');
  if (actor !== supId) return fail('層級封閉：僅能由直屬上司任命，不得越階指揮（FR-RET-003）');
  if (sup.rank === '大名' && !['宿老','家老','直臣'].includes(newRank))
    return fail('只有家老以上（宿老／家老）才可成立家臣團，部將／侍大將為二級團長須由家老以上任命');
  const check = canAppoint(gameData, supId, newRank);
  if (!check.ok) return fail(check.message);
  const isDirect = target.superiorId === (daimyo && daimyo.id) && target.rank === '直臣';
  const isRonin = target.rank === '浪人' && !target.superiorId;
  if (!isDirect && !isRonin) {
    return fail(`${target.name}目前為${target.rank}，須先解除現職回收為直臣後再任命`);
  }
  target.rank = newRank;
  target.superiorId = supId;
  target.currentForces = FORCE_CAP[newRank];
  return ok(`已任命${target.name}為${newRank}（直屬${sup.name}，兵力 ${FORCE_CAP[newRank]}）`,
    { retainer: publicRetainer(gameData, target) });
}

// 解除/回收（FR-RET-005）：actor 須為直屬上司；解除一級團時全團回收為直臣或解散為浪人
function dismiss(gameData, { actorId, retainerId, mode }) {
  const daimyo = daimyoOf(gameData);
  const target = getRetainer(gameData, retainerId);
  if (!target) return fail('找不到該家臣');
  if (target.rank === '大名') return fail('大名不可解除');
  const actor = actorId || target.superiorId;
  if (actor !== target.superiorId) {
    return fail('層級封閉：僅能由直屬上司解除任命，不得越階干涉（FR-RET-003）');
  }
  const affected = [target, ...descendants(gameData, target.id)];
  const toRonin = mode === 'ronin';
  for (const r of affected) {
    if (toRonin || (r === target && r.superiorId === (daimyo && daimyo.id) && r.rank === '直臣')) {
      r.rank = '浪人'; r.superiorId = null; r.currentForces = 0;
    } else {
      r.rank = '直臣'; r.superiorId = daimyo.id; r.currentForces = FORCE_CAP['直臣'];
    }
  }
  const names = affected.map(r => r.name).join('、');
  return ok(toRonin ? `已解散，${names} 成為浪人` : `已解除任命，${names} 回收為直臣`,
    { affected: affected.map(r => r.id) });
}

function setForces(gameData, retainerId, forces) {
  const r = getRetainer(gameData, retainerId);
  if (!r) return fail('找不到該家臣');
  if (!Number.isInteger(forces) || forces < 0) return fail('兵力須為非負整數');
  if (forces > FORCE_CAP[r.rank]) return fail(`${r.rank}兵力上限 ${FORCE_CAP[r.rank]}，不可設定 ${forces}`);
  r.currentForces = forces;
  return ok(`${r.name}兵力設定為 ${forces}`);
}

function publicRetainer(gameData, r) {
  const sup = r.superiorId ? getRetainer(gameData, r.superiorId) : null;
  return { id: r.id, name: r.name, rank: r.rank, lineage: r.lineage,
    forces: forcesOf(r), forceCap: FORCE_CAP[r.rank],
    superiorId: r.superiorId, superiorName: sup ? sup.name : null,
    subordinateCount: subordinates(gameData, r.id).length,
    groupForces: groupTotalForces(gameData, r.id),
    evaluation: evaluation.evaluationOf(r),
    loyalty: intrigue.displayLoyalty(r).level };
}
function getAll(gameData) { return factionRetainers(gameData).map(r => publicRetainer(gameData, r)); }
function tree(gameData) {
  const daimyo = daimyoOf(gameData);
  const node = (r) => ({ ...publicRetainer(gameData, r),
    children: subordinates(gameData, r.id)
      .sort((a, b) => (FORCE_CAP[b.rank] - FORCE_CAP[a.rank]) || a.name.localeCompare(b.name, 'zh-Hant'))
      .map(node) });
  const ronin = factionRetainers(gameData).filter(r => r.rank === '浪人').map(r => publicRetainer(gameData, r));
  return { root: daimyo ? node(daimyo) : null, ronin,
    totalForces: calculateAllForces(gameData), appointRules: APPOINT_RULES, forceCap: FORCE_CAP };
}

// 配屬家臣（F001）：把直臣/浪人配屬至家臣團，或把已配屬且無下屬者調配至另一團。
// 家臣團不能任命階級：配屬職位只可屬臣/組頭，團長階級只有任免（F002 appoint/foundGroup）可任命。
// 團長限宿老/家老/部將/侍大將（大名為本家、非家臣團）；職位與名額依 APPOINT_RULES。
const GROUP_LEADER_RANKS = ['宿老', '家老', '部將', '侍大將'];
function assignToGroup(gameData, { retainerId, leaderId, newRank } = {}) {
  const target = getRetainer(gameData, retainerId);
  const leader = getRetainer(gameData, leaderId);
  if (!target) return fail('找不到該家臣');
  if (!leader) return fail('找不到目標家臣團團長');
  if (target.rank === '大名') return fail('大名不可配屬至家臣團');
  if (leader.rank === '大名') return fail('大名為本家，不是家臣團；請選擇宿老／家老／部將／侍大將的家臣團');
  if (!GROUP_LEADER_RANKS.includes(leader.rank)) return fail(`${leader.name}（${leader.rank}）沒有家臣團，不可配屬家臣`);
  if (target.id === leader.id) return fail('不可把家臣配屬給自己');
  if (target.factionId !== leader.factionId) return fail('不可配屬他勢力家臣');
  if (isInSameChain(gameData, target.id, leader.id)) return fail(`不可把${target.name}配屬至其下屬${leader.name}的家臣團（組織循環）`);
  const daimyo = daimyoOf(gameData);
  const isDirect = target.superiorId === (daimyo && daimyo.id) && target.rank === '直臣';
  const isRonin = target.rank === '浪人' && !target.superiorId;
  const isAssigned = !isDirect && !isRonin;
  if (isAssigned && subordinates(gameData, target.id).length) {
    return fail(`${target.name}尚有下屬，須先解除其下屬或解除其家臣團後再調配`);
  }
  if (GROUP_LEADER_RANKS.includes(newRank))
    return fail(`家臣團不能任命階級「${newRank}」，階級（宿老／家老／部將／侍大將）只有任免才可以任命；家臣團配屬只可配屬為屬臣／組頭`);
  if (target.superiorId === leader.id && target.rank === newRank) {
    return fail(`${target.name}已配屬至${leader.name}家臣團（${newRank}），不可重複配屬`);
  }
  const check = canAppoint(gameData, leader.id, newRank);
  if (!check.ok) return fail(check.message);
  const fromName = isAssigned && target.superiorId
    ? (getRetainer(gameData, target.superiorId) || {}).name : null;
  target.rank = newRank;
  target.superiorId = leader.id;
  target.currentForces = FORCE_CAP[newRank];
  const verb = isAssigned ? '調配' : '配屬';
  return ok(`已將${target.name}${fromName ? `自${fromName}家臣團` : ''}${verb}至${leader.name}家臣團（職位${newRank}，兵力 ${FORCE_CAP[newRank]}）`,
    { retainer: publicRetainer(gameData, target) });
}

// 成立家臣團（F001）：只有家老以上（宿老/家老）可成立一級家臣團。
const FOUND_GROUP_RANKS = ['宿老', '家老'];
const NO_FOUND_CANDIDATE = '目前沒有可成立家臣團的家臣（無直臣），請先解除現職回收為直臣，或任命浪人為直臣後再成立家臣團';
function foundGroupCandidates(gameData) {
  const daimyo = daimyoOf(gameData);
  return factionRetainers(gameData).filter(r => r.rank === '直臣' && (!daimyo || r.superiorId === daimyo.id));
}
function foundGroup(gameData, { retainerId, newRank } = {}) {
  if (!FOUND_GROUP_RANKS.includes(newRank))
    return fail('只有家老以上（宿老／家老）才可成立家臣團，請選家老或宿老');
  const daimyo = daimyoOf(gameData);
  if (!daimyo) return fail('找不到大名');
  if (!retainerId || foundGroupCandidates(gameData).length === 0)
    return fail(NO_FOUND_CANDIDATE);
  const r = appoint(gameData, { actorId: daimyo.id, superiorId: daimyo.id, retainerId, newRank });
  if (!r.success) return r;
  const t = getRetainer(gameData, retainerId);
  return ok(`已成立${t.name}家臣團（${newRank}，兵力 ${FORCE_CAP[newRank]}）`, { retainer: publicRetainer(gameData, t) });
}
function merits(r){return r.merits||[]}
module.exports = {
  label: LABEL, implemented: true, RANK, FORCE_CAP, APPOINT_RULES, LINEAGES,
  getRetainer, getAll, tree, appoint, dismiss, setForces, assignToGroup, GROUP_LEADER_RANKS, foundGroup, FOUND_GROUP_RANKS, foundGroupCandidates, NO_FOUND_CANDIDATE,
  canAppoint: (g, s, r) => canAppoint(g, s, r).ok,
  groupTotalForces, calculateAllForces, maxGroupForces, isInSameChain,
  assignRole(gameData, retainerId, role, opts) { if(role==='解除奉行'){const r=getRetainer(gameData,retainerId); if(!r||!r.role) return fail(opts&&opts.sub==='官職'?'該家臣無官職':'該家臣無奉行職位'); const old=r.role; r.role=null; if(r.title===old) r.title=null; return ok(`解除${r.name}的${old}`);}
    if (!retainerId || !role) return ok('任命：請選擇家臣與職位', { tree: tree(gameData) });
    const r = getRetainer(gameData, retainerId);
    if (!r) return fail('找不到該家臣');
    if (role === '官職') return fail('請選擇朝廷或幕府官職'); if (role !== '代官' && !['政務奉行','勘定奉行','軍奉行','目付','取次','兵糧奉行'].includes(role)) {
      const f = gameData.factions.find(x => x.id === r.factionId);
      const titles = [...(f.courtTitles||[]), ...(f.shogunateTitles||[])];
      if (!titles.includes(role)) return fail(`大名家沒有「${role}」官職，不能任命`);
    }
    const holder = gameData.retainers.find(x => x.id !== r.id && x.factionId === r.factionId && x.role === role);
    if (holder) return fail(`${role}已由${holder.name}擔任，不能重複任命`);
    if (r.rank === '大名') return fail('大名不能當奉行');
    r.role = role; r.title = role;
    return ok(`任命${r.name}為${role}`);
  },
  manageRetainers(gameData, action, params) {
    params = params || {};
    if (action === '任免家臣' || !action) {
      if (params.action === 'appoint') return appoint(gameData, params);
      if (params.action === 'dismiss') return dismiss(gameData, params);
      return ok('家臣管理・任免家臣', { tree: tree(gameData) });
    }
    if (action === '評定忠誠') return { success: true, implemented: true, message: '忠誠評定（僅顯示已知分級）', assessments: intrigue.assess(gameData) };
    if (String(action).startsWith('獎賞家臣')) return this.rewardRetainer(gameData, params.retainerId, action);
    return fail(`家臣管理沒有「${action}」`);
  },
  rewardRetainer(gameData, retainerId, action) { const t = String(action||'').replace('獎賞家臣：',''); return intrigue.reward(gameData, retainerId, t); },
};
