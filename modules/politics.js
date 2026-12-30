'use strict';
// 政務補完（0002 核心政務）：施行法令、視察地方（事件池）、舉行典禮。
const intrigue = require('./intrigue');
const fail = m => ({ success: false, implemented: true, message: m });
const LAWS = {
  '樂市樂座': { cost: 300, desc: '廢除座的特權，商業郡產能+10、民心+3',
    apply(g, f) { ownDistricts(g).forEach(d => { if (d.type === '商業') d.output += 10; d.loyalty = clamp(d.loyalty + 3); }); } },
  '關所廢止': { cost: 200, desc: '撤除領內關卡，商業郡產能+5、民心+5',
    apply(g) { ownDistricts(g).forEach(d => { if (d.type === '商業') d.output += 5; d.loyalty = clamp(d.loyalty + 5); }); } },
  '檢地': { cost: 400, desc: '清丈田地，農業郡產能+10、民心-5、家臣忠誠+2',
    apply(g) { ownDistricts(g).forEach(d => { if (d.type === '農業') d.output += 10; d.loyalty = clamp(d.loyalty - 5); });
      ownRetainers(g).forEach(r => intrigue.applyLoyaltyDelta(g, r.id, 2, '檢地')); } },
  '刀狩令': { cost: 250, desc: '收繳民間兵器，軍事郡駐兵+50、民心-8',
    apply(g) { ownDistricts(g).forEach(d => { if (d.type === '軍事') d.garrison += 50; d.loyalty = clamp(d.loyalty - 8); }); } },
  '撰錢令': { cost: 150, desc: '禁用惡錢，商業產能+5', apply(g){ownDistricts(g).forEach(d=>{if(d.type==='商業')d.output+=5;});} },
  '分國法': { cost: 350, desc: '制定分國法，民心+5', apply(g){ownDistricts(g).forEach(d=>{d.loyalty=clamp(d.loyalty+5);});} },
};
const CEREMONIES = {
  '圍獵': { cost: 150, desc: '與家臣圍獵，全家臣忠誠+2', loyalty: 2 },
  '茶會': { cost: 100, desc: '茶會款待重臣，一級家臣忠誠+4', loyalty: 4, ranks: ['宿老', '家老'] },
  '慶賀': { cost: 200, desc: '慶賀領地安泰，民心+6、全家臣忠誠+1', loyalty: 1, morale: 6 },
  '接見使節': { cost: 120, desc: '接見朝廷／幕府使節，威望提升（情報府經驗）', agency: true },
};
const INSPECT_EVENTS = [
  { name: '農民邀請', text: '農民獻上新米款待，民心提升', morale: 5 },
  { name: '陳情', text: '百姓陳情稅負，大名減免部分，民心提升、金錢減少', morale: 6, gold: -100 },
  { name: '賞賜請求', text: '地方豪族請求賞賜，賜金安撫', gold: -150, morale: 3 },
  { name: '遇匪', text: '巡視途中遇山賊，擊退之，駐兵威望提升', garrison: 30 },
  { name: '豐收吉兆', text: '田地豐收在望，農業產能提升', output: 5 },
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
  g.politics = g.politics || { laws: [], ceremonies: 0, inspections: 0, seed: 1560 };
  return g.politics;
}
function faction(g) { return g.factions.find(f => f.id === g.playerFactionId); }

function applyLaw(g, lawName) {
  const p = ensure(g), f = faction(g), law = LAWS[lawName];
  if (!law) return { success: true, implemented: true,
    message: '施行法令：' + Object.entries(LAWS).map(([n, l]) =>
      `${n}（耗金${l.cost}${p.laws.includes(n) ? '，已施行' : ''}）${l.desc}`).join('；') };
  if (p.laws.includes(lawName)) return fail(`「${lawName}」已施行，不可重複`);
  if (f.gold < law.cost) return fail(`金錢不足（需 ${law.cost}，現有 ${f.gold}）`);
  f.gold -= law.cost; law.apply(g, f); p.laws.push(lawName);
  return { success: true, implemented: true, message: `施行「${lawName}」：${law.desc}` };
}
function inspect(g, districtId, opts={}) { const companion=g.retainers.find(r=>r.id===opts.companionId); const bonus=companion?Math.round(((companion.eval||{}).politics||50)/25):0;
  const p = ensure(g), f = faction(g);
  const districts = ownDistricts(g);
  const d = districts.find(x => x.id === districtId) || districts[p.inspections % districts.length];
  p.seed = (p.seed * 1103515245 + 12345) % 2147483648;
  const ev = INSPECT_EVENTS[p.seed % INSPECT_EVENTS.length];
  p.inspections++;
  if (ev.morale) d.loyalty = clamp(d.loyalty + ev.morale + bonus); if(opts.choice==='減免') d.loyalty=clamp(d.loyalty+3);
  if (ev.gold) f.gold = Math.max(0, f.gold + ev.gold);
  if (ev.garrison) d.garrison += ev.garrison;
  if (ev.output) d.output += ev.output;
  return { success: true, implemented: true,
    message: `視察${d.name}${companion?'（隨行'+companion.name+'）':''}${opts.choice?'裁決：'+opts.choice+' ':''}（民心 ${d.loyalty}、產能 ${d.output}、駐兵 ${d.garrison}）：【${ev.name}】${ev.text}` };
}
function ceremony(g, kind, opts={}) { const host=g.retainers.find(r=>r.id===opts.hostId); const scale=opts.scale==='大'?2:opts.scale==='小'?0.5:1;
  const p = ensure(g), f = faction(g), c = CEREMONIES[kind];
  if (!c) return fail(`典禮須為 ${Object.keys(CEREMONIES).join('／')}`);
  const cost=Math.round(c.cost*scale); if (f.gold < cost) return fail(`金錢不足（需 ${cost}，現有 ${f.gold}）`);
  f.gold -= cost; p.ceremonies++;
  if (c.loyalty) ownRetainers(g)
    .filter(r => !c.ranks || c.ranks.includes(r.rank))
    .forEach(r => intrigue.applyLoyaltyDelta(g, r.id, c.loyalty, kind));
  if (c.morale) ownDistricts(g).forEach(d => { d.loyalty = clamp(d.loyalty + c.morale); });
  if (c.agency) { g.intelligence = g.intelligence || { agencyLevel: 1 }; g.intelligence.agencyLevel = (g.intelligence.agencyLevel || 1) + 1; }
  return { success: true, implemented: true, message: `舉行「${kind}」${host?'主持人'+host.name:''}規模${opts.scale||'中'}：${c.desc}` };
}
function abolishLaw(g,name){const p=ensure(g); if(!p.laws.includes(name)) return fail('該法令未施行'); p.laws=p.laws.filter(x=>x!==name); ownDistricts(g).forEach(d=>d.loyalty=clamp(d.loyalty-2)); return {success:true,implemented:true,message:`廢止「${name}」，民心略降`};}
module.exports = { LAWS, CEREMONIES, INSPECT_EVENTS, applyLaw, inspect, ceremony, abolishLaw };
