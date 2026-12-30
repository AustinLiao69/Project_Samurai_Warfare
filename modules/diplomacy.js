'use strict';
// 外交：取次負責，勢力關係與談判
const evaluation = require('./evaluation');
function ensure(g) {
  if (!g.diplomacy) g.diplomacy = { relations: {} };
  for (const f of g.factions) if (f.id !== g.playerFactionId && g.diplomacy.relations[f.id] == null)
    g.diplomacy.relations[f.id] = 50;
  return g.diplomacy;
}
function panel(g) {
  const d = ensure(g);
  const others = g.factions.filter(f => f.id !== g.playerFactionId);
  return { title: '外交', lines: others.map(f =>
    `${f.name}（${f.daimyoName || ''}）關係 ${d.relations[f.id]} ${d.relations[f.id] >= 70 ? '友好' : d.relations[f.id] <= 30 ? '敵對' : '中立'}`),
    note: '取次負責外交談判與對外聯絡；贈禮可改善關係。',
    actions: [{ id: 'gift', label: '贈禮', fields: [
      { name: 'factionId', label: '勢力', options: others.map(f => ({ value: f.id, label: f.name })) },
      { name: 'gold', label: '金', type: 'number', value: 100 }] },
    { id: 'alliance', label: '締結同盟（關係需60以上）', fields: [{ name: 'factionId', label: '勢力', options: others.map(f => ({ value: f.id, label: f.name })) }] },
    { id: 'marriage', label: '婚姻同盟（關係需70以上）', fields: [{ name: 'factionId', label: '勢力', options: others.map(f => ({ value: f.id, label: f.name })) }] },
    { id: 'truce', label: '停戰談判', fields: [{ name: 'factionId', label: '勢力', options: others.map(f => ({ value: f.id, label: f.name })) }] },
    { id: 'envoy', label: '派遣使者（魅力影響）', fields: [
      { name: 'factionId', label: '勢力', options: others.map(f => ({ value: f.id, label: f.name })) },
      { name: 'envoyId', label: '使者', options: g.retainers.filter(r=>r.factionId===g.playerFactionId&&r.rank!=='大名').map(r=>({value:r.id,label:r.name})) }] }] };
}
function act(g, action, body) {
  const d = ensure(g); const fid = body && body.factionId;
  if (!fid || d.relations[fid] == null) return { success: false, message: '找不到該勢力' };
  if (action === 'gift') {
    const gold = Math.max(0, Number(body.gold) || 0);
    const me = g.factions.find(f => f.id === g.playerFactionId);
    if (me.gold < gold) return { success: false, message: '金不足' };
    me.gold -= gold; d.relations[fid] = Math.min(100, d.relations[fid] + Math.floor(gold / 20));
    return { success: true, message: `贈禮 ${gold} 金，關係提升` };
  }
  if (action === 'alliance') { if (d.relations[fid] < 60) return { success:false, message:'關係不足60，無法同盟' };
    d.alliances = d.alliances || []; if (!d.alliances.includes(fid)) d.alliances.push(fid);
    return { success:true, message:'同盟締結' }; }
  if (action === 'marriage') { if (d.relations[fid] < 70) return { success:false, message:'關係不足70' };
    d.relations[fid]=100; return { success:true, message:'婚姻同盟成立' }; }
  if (action === 'truce') { d.relations[fid]=Math.max(d.relations[fid],50); return { success:true, message:'停戰成立' }; }
  if (action === 'envoy') { const env=g.retainers.find(r=>r.id===body.envoyId&&r.factionId===g.playerFactionId&&r.rank!=='大名'); if(!env) return {success:false,message:'請選擇自家使者（大名不可）'}; const charisma=(env.eval||{}).charisma||50; const bonus=Math.round(charisma/20); const before=d.relations[fid]; d.relations[fid]=Math.min(100,before+5+bonus); evaluation.recordAction(g,env.id,'charisma',true); const target=g.factions.find(f=>f.id===fid); return {success:true,bonus,message:`派遣使者${env.name}（魅力加成+${bonus}）前往${target?target.name:''}，關係${before}→${d.relations[fid]}`}; }
  return { success: false, message: '未知外交操作' };
}
module.exports = { panel, act, action: act, ensure };
