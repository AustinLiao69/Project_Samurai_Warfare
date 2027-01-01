'use strict';
// 政務補完（0002 核心政務）：施行法令、視察地方（事件池）、舉行典禮。
const intrigue = require('./intrigue');
const evaluation = require('./evaluation');
const D = require('../core/display');
const fail = m => ({ success: false, implemented: true, message: m });
const LAWS = {
  '樂市樂座': { category: '經濟', responsibleRole: '勘定奉行', opponents: '座商人', cost: 300, desc: '廢除座的特權，商業繁盛、民心上升',
    apply(g, f) { ownDistricts(g).forEach(d => { if (d.type === '商業') d.output += 10; d.loyalty = clamp(d.loyalty + 3); }); } },
  '關所廢止': { category: '經濟', responsibleRole: '勘定奉行', opponents: '關所守衛與地方豪族', cost: 200, desc: '撤除領內關卡，商業活絡、民心上升',
    apply(g) { ownDistricts(g).forEach(d => { if (d.type === '商業') d.output += 5; d.loyalty = clamp(d.loyalty + 5); }); } },
  '檢地': { category: '內政', responsibleRole: '政務奉行', opponents: '隱田豪族', cost: 400, desc: '清丈田地，農業豐產、民心略降、家臣忠誠上升',
    apply(g) { ownDistricts(g).forEach(d => { if (d.type === '農業') d.output += 10; d.loyalty = clamp(d.loyalty - 5); });
      ownRetainers(g).forEach(r => intrigue.applyLoyaltyDelta(g, r.id, 2, '檢地')); } },
  '刀狩令': { category: '軍事', responsibleRole: '軍奉行', opponents: '一揆眾與寺社', cost: 250, desc: '收繳民間兵器，駐兵增加、民心下降',
    apply(g) { ownDistricts(g).forEach(d => { if (d.type === '軍事') d.garrison += 50; d.loyalty = clamp(d.loyalty - 8); }); } },
  '撰錢令': { category: '經濟', responsibleRole: '勘定奉行', opponents: '惡錢流通的商人', cost: 150, desc: '禁用惡錢，商業活絡', apply(g){ownDistricts(g).forEach(d=>{if(d.type==='商業')d.output+=5;});} },
  '分國法': { category: '內政', responsibleRole: '政務奉行', opponents: '守舊派家臣', cost: 350, desc: '制定分國法，民心上升', apply(g){ownDistricts(g).forEach(d=>{d.loyalty=clamp(d.loyalty+5);});} },
};
const CEREMONIES = {
  '圍獵': { cost: 150, desc: '與家臣圍獵，全家臣忠誠上升', loyalty: 2 },
  '茶會': { cost: 100, desc: '茶會款待重臣，重臣忠誠上升', loyalty: 4, ranks: ['宿老', '家老'] },
  '慶賀': { cost: 200, desc: '慶賀領地安泰，民心與忠誠上升', loyalty: 1, morale: 6 },
  '接見使節': { cost: 120, desc: '接見朝廷／幕府使節，威望提升（情報府經驗）', agency: true },
};
const INSPECT_EVENTS = [
  { name: '農民邀請', text: '農民獻上新米款待', choices: [
    { label: '接受款待', desc: '與民同樂，民心提升', morale: 5, loyalty: 1, intel: 1 },
    { label: '婉拒賞賜農民', desc: '耗金賞賜，民心大升', morale: 8, gold: -80, loyalty: 2, intel: 1 }] },
  { name: '陳情', text: '百姓陳情稅負過重', choices: [
    { label: '減免稅負', desc: '減免部分稅負，民心提升、金錢減少', morale: 6, gold: -100, loyalty: 1, intel: 2 },
    { label: '維持稅負', desc: '維持稅負，民心下降', morale: -4, loyalty: -1, intel: 1 }] },
  { name: '賞賜請求', text: '地方豪族請求賞賜', choices: [
    { label: '賜金安撫', desc: '賜金安撫，民心提升', gold: -150, morale: 3, loyalty: 2, intel: 1 },
    { label: '拒絕賞賜', desc: '拒絕請求，民心下降', morale: -3, loyalty: -1, intel: 2 }] },
  { name: '遇匪', text: '巡視途中遇山賊', choices: [
    { label: '出兵擊退', desc: '擊退山賊，駐兵威望提升', garrison: 30, morale: 2, loyalty: 1, intel: 2 },
    { label: '招安山賊', desc: '招安為鄉勇，駐兵增加、民心略降', garrison: 50, morale: -2, gold: -50, intel: 3 }] },
  { name: '豐收吉兆', text: '田地豐收在望', choices: [
    { label: '舉行豐收祭', desc: '農業產能與民心提升', output: 5, morale: 3, loyalty: 1, intel: 1 },
    { label: '增收年貢', desc: '趁豐收增收，產能提升、民心下降', output: 8, morale: -4, gold: 100, intel: 1 }] },
];
const clamp = v => Math.max(0, Math.min(100, v));
function ownDistricts(g) {
  return g.provinces.filter(p => p.factionId === g.playerFactionId)
    .flatMap(p => p.castles.flatMap(c => c.districts));
}
function ownRetainers(g) {
  return g.retainers.filter(r => r.factionId === g.playerFactionId && r.rank !== '大名');
}
function ensure(g) {
  g.politics = g.politics || { laws: [], lawResponsible: {}, ceremonies: 0, inspections: 0, seed: 1560, intel: 0 }; if (!g.politics.lawResponsible) g.politics.lawResponsible = {}; if (g.politics.intel == null) g.politics.intel = 0;
  return g.politics;
}
function faction(g) { return g.factions.find(f => f.id === g.playerFactionId); }

function applyLaw(g, lawName, opts = {}) {
  const responsible = opts.responsibleId ? g.retainers.find(r => r.id === opts.responsibleId) : null;
  if (opts.responsibleId && (!responsible || responsible.factionId !== g.playerFactionId)) return fail('請選擇自家負責家臣');
  if (responsible && responsible.rank === '大名') return fail('大名不可擔任法令負責人，請選家臣');
  const p = ensure(g), f = faction(g), law = LAWS[lawName];
  if (!law) return { success: true, implemented: true,
    message: '施行法令：' + Object.entries(LAWS).map(([n, l]) =>
      `${l.category}・${n}（耗金${l.cost}，負責${l.responsibleRole}，反對者${l.opponents}${p.laws.includes(n) ? '，已施行' : ''}）${l.desc}`).join('；') };
  if (p.laws.includes(lawName)) return fail(`「${lawName}」已施行，不可重複`);
  if (f.gold < law.cost) return fail(`金錢不足（需 ${law.cost}，現有 ${f.gold}）`);
  f.gold -= law.cost; law.apply(g, f); p.laws.push(lawName); f.laws=[...p.laws]; if (responsible) p.lawResponsible[lawName] = responsible.id;
  return { success: true, implemented: true, category: law.category, cost: law.cost, opponents: law.opponents,
    responsibleName: responsible ? responsible.name : law.responsibleRole,
    changes: `耗金${law.cost}，${law.desc}`, reportQuality: responsible ? `${responsible.name}回報：法令已施行` : `${law.responsibleRole}回報：法令已施行`,
    message: `施行「${lawName}」（${law.category}，負責${responsible ? responsible.name : law.responsibleRole}，反對者${law.opponents}）：${law.desc}` };
}
function inspect(g, districtId, opts={}) {
  const p = ensure(g), f = faction(g);
  const districts = ownDistricts(g);
  if (!districts.length) return fail('尚無自家郡可視察');
  const pending = p.pendingInspection || null;
  let d, companion, ev;
  if (opts.choice && pending) {
    d = districts.find(x => x.id === pending.districtId);
    companion = g.retainers.find(r => r.id === pending.companionId);
    ev = INSPECT_EVENTS.find(x => x.name === pending.eventName);
  }
  if (!d) d = districts.find(x => x.id === districtId) || districts[p.inspections % districts.length];
  if (!companion) companion = g.retainers.find(r => r.id === opts.companionId);
  if (!ev) { p.seed = (p.seed * 1103515245 + 12345) % 2147483648; ev = INSPECT_EVENTS[p.seed % INSPECT_EVENTS.length]; }
  const bonus = companion ? Math.round(((companion.eval || {}).politics || 50) / 25) : 0;
  if (!opts.choice) {
    p.pendingInspection = { districtId: d.id, companionId: companion ? companion.id : null, eventName: ev.name };
    return { success: true, implemented: true, needsChoice: true,
      districtId: d.id, districtName: d.name, companionId: companion ? companion.id : null,
      event: { name: ev.name, text: ev.text },
      choices: ev.choices.map(c => ({ label: c.label, desc: c.desc })),
      message: `視察${d.name}${companion ? '（隨行' + companion.name + '）' : ''}：【${ev.name}】${ev.text}，請裁決` };
  }
  const choice = ev.choices.find(c => c.label === opts.choice || c.label.startsWith(opts.choice)) || ev.choices[0];
  p.pendingInspection = null; p.inspections++;
  const moraleDelta = (choice.morale || 0) + (choice.morale > 0 ? bonus : 0);
  d.loyalty = clamp(d.loyalty + moraleDelta);
  if (choice.gold) f.gold = Math.max(0, f.gold + choice.gold);
  if (choice.garrison) d.garrison += choice.garrison;
  if (choice.output) d.output += choice.output;
  let loyaltyDelta = 0;
  if (companion && choice.loyalty) { loyaltyDelta = choice.loyalty; intrigue.applyLoyaltyDelta(g, companion.id, loyaltyDelta, '視察裁決'); }
  const intelDelta = choice.intel || 0; p.intel = (p.intel || 0) + intelDelta;
  if (companion) evaluation.recordAction(g, companion.id, 'politics', moraleDelta >= 0);
  const fmt = v => D.changeWord(v);
  return { success: true, implemented: true, needsChoice: false, event: { name: ev.name, text: ev.text },
    choice: choice.label, changes: { morale: moraleDelta, loyalty: loyaltyDelta, intel: intelDelta },
    message: `視察${d.name}${companion ? '（隨行' + companion.name + '）' : ''}裁決：${choice.label} 【${ev.name}】${choice.desc}｜民心${fmt(moraleDelta)}（現${D.moraleGrade(d.loyalty)}）｜忠誠${fmt(loyaltyDelta)}｜情報${fmt(intelDelta)}` };
}
function ceremony(g, kind, opts={}) { const host=g.retainers.find(r=>r.id===opts.hostId); const invitee=opts.inviteeId?g.retainers.find(r=>r.id===opts.inviteeId):null; if(opts.inviteeId&&(!invitee||invitee.factionId!==g.playerFactionId)) return fail('請選擇自家邀請對象'); const scale=opts.scale==='大'?2:opts.scale==='小'?0.5:1;
  const p = ensure(g), f = faction(g), c = CEREMONIES[kind];
  if (!c) return fail(`典禮須為 ${Object.keys(CEREMONIES).join('／')}`);
  const cost=Math.round(c.cost*scale); if (f.gold < cost) return fail(`金錢不足（需 ${cost}，現有 ${f.gold}）`);
  f.gold -= cost; p.ceremonies++;
  const hostBonus = host ? Math.round(((host.eval || {}).charisma || 50) / 25) : 0;
  const loyaltyDelta = c.loyalty ? Math.max(1, Math.round(c.loyalty * scale)) + (hostBonus >= 3 ? 1 : 0) : 0;
  if (loyaltyDelta) (invitee ? [invitee].filter(r => r.rank !== '大名') : ownRetainers(g)
    .filter(r => !c.ranks || c.ranks.includes(r.rank)))
    .forEach(r => intrigue.applyLoyaltyDelta(g, r.id, loyaltyDelta, kind));
  const moraleDelta = c.morale ? Math.round(c.morale * scale) : 0;
  if (moraleDelta) ownDistricts(g).forEach(d => { d.loyalty = clamp(d.loyalty + moraleDelta); });
  if (host) evaluation.recordAction(g, host.id, 'charisma', true);
  if (c.agency) { g.intelligence = g.intelligence || { agencyLevel: 1 }; g.intelligence.agencyLevel = (g.intelligence.agencyLevel || 1) + 1; }
  return { success: true, implemented: true, cost, loyaltyDelta, moraleDelta, inviteeName: invitee ? invitee.name : null, changes: `耗金${cost}，忠誠${D.changeWord(loyaltyDelta)}，民心${D.changeWord(moraleDelta)}`, reportQuality: host ? `${host.name}回報：儀式完成` : '主持人回報：儀式完成', message: `舉行「${kind}」${host?'主持人'+host.name+'（魅力加成）':''}${invitee?'，邀請對象'+invitee.name:''}規模${opts.scale||'中'}，耗金${cost}，忠誠${D.changeWord(loyaltyDelta)}，民心${D.changeWord(moraleDelta)}：${c.desc}` };
}
function abolishLaw(g,name){const p=ensure(g); if(!p.laws.includes(name)) return fail('該法令未施行'); p.laws=p.laws.filter(x=>x!==name); delete p.lawResponsible[name]; const f=g.factions.find(x=>x.id===g.playerFactionId); if(f) f.laws=[...p.laws]; ownDistricts(g).forEach(d=>d.loyalty=clamp(d.loyalty-2)); return {success:true,implemented:true,message:`廢止「${name}」，民心略降`};}
module.exports = { LAWS, CEREMONIES, INSPECT_EVENTS, applyLaw, inspect, ceremony, abolishLaw };
