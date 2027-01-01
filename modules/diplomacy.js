'use strict';
// 外交：取次負責，勢力關係與談判
const evaluation = require('./evaluation');
const D = require('../core/display');
const STATUS_RELATION = { hostile: 20, neutral: 50, vassal: 60, alliance: 70, marriage: 100 };
function ensure(g) {
  if (!g.diplomacy) g.diplomacy = { relations: {}, alliances: [], marriages: [] };
  g.diplomacy.relations = g.diplomacy.relations || {};
  g.diplomacy.alliances = g.diplomacy.alliances || [];
  g.diplomacy.marriages = g.diplomacy.marriages || [];
  // 舊存檔遷移：faction.diplomacy（狀態字串）併入 g.diplomacy 後刪除，外交只留單軌（0013）
  const player = g.factions.find(f => f.id === g.playerFactionId);
  if (player && player.diplomacy) {
    for (const [fid, status] of Object.entries(player.diplomacy)) {
      if (g.diplomacy.relations[fid] == null && STATUS_RELATION[status] != null)
        g.diplomacy.relations[fid] = STATUS_RELATION[status];
      if (status === 'alliance' && !g.diplomacy.alliances.includes(fid)) g.diplomacy.alliances.push(fid);
      if (status === 'marriage') {
        if (!g.diplomacy.marriages.includes(fid)) g.diplomacy.marriages.push(fid);
        if (!g.diplomacy.alliances.includes(fid)) g.diplomacy.alliances.push(fid);
      }
    }
  }
  for (const f of g.factions) delete f.diplomacy;
  for (const f of g.factions) if (f.id !== g.playerFactionId && g.diplomacy.relations[f.id] == null)
    g.diplomacy.relations[f.id] = 50;
  return g.diplomacy;
}
function statusFor(g, factionId) {
  const d = ensure(g);
  if (d.marriages.includes(factionId)) return 'marriage';
  if (d.alliances.includes(factionId)) return 'alliance';
  return (d.relations[factionId] != null && d.relations[factionId] <= 30) ? 'hostile' : 'neutral';
}
function setRelation(g, factionId, value) {
  const d = ensure(g);
  d.relations[factionId] = Math.max(0, Math.min(100, Number(value) || 0));
  if (d.relations[factionId] < 60) d.alliances = d.alliances.filter(x => x !== factionId);
  if (d.relations[factionId] < 70) d.marriages = d.marriages.filter(x => x !== factionId);
  return d.relations[factionId];
}
function panel(g) {
  const d = ensure(g);
  const others = g.factions.filter(f => f.id !== g.playerFactionId);
  return { title: '外交', lines: others.map(f =>
    { const dm = g.retainers.find(r => r.id === f.daimyoId); return `${f.name}（${dm ? dm.name : '大名'}）關係${D.relationGrade(d.relations[f.id])}`; }),
    note: '取次負責外交談判與對外聯絡；贈禮可改善關係。',
    actions: [{ id: 'gift', label: '贈禮', fields: [
      { name: 'factionId', label: '勢力', options: others.map(f => ({ value: f.id, label: f.name })) },
      { name: 'gold', label: '金', type: 'number', value: 100 }] },
    { id: 'alliance', label: '締結同盟（關係需友好）', fields: [{ name: 'factionId', label: '勢力', options: others.map(f => ({ value: f.id, label: f.name })) }] },
    { id: 'marriage', label: '婚姻同盟（關係需親密）', fields: [{ name: 'factionId', label: '勢力', options: others.map(f => ({ value: f.id, label: f.name })) }] },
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
  if (action === 'alliance') { if (d.relations[fid] < 60) return { success:false, message:'關係未達友好，無法同盟' };
    d.alliances = d.alliances || []; if (!d.alliances.includes(fid)) d.alliances.push(fid);
    return { success:true, message:'同盟締結' }; }
  if (action === 'marriage') { if (d.relations[fid] < 70) return { success:false, message:'關係未達親密，無法婚姻同盟' };
    d.relations[fid]=100; d.alliances = d.alliances || []; d.marriages = d.marriages || [];
    if (!d.alliances.includes(fid)) d.alliances.push(fid);
    if (!d.marriages.includes(fid)) d.marriages.push(fid);
    return { success:true, message:'婚姻同盟成立' }; }
  if (action === 'truce') { d.relations[fid]=Math.max(d.relations[fid],50); return { success:true, message:'停戰成立' }; }
  if (action === 'envoy') { const env=g.retainers.find(r=>r.id===body.envoyId&&r.factionId===g.playerFactionId&&r.rank!=='大名'); if(!env) return {success:false,message:'請選擇自家使者（大名不可）'}; const charisma=(env.eval||{}).charisma||50; const bonus=Math.round(charisma/20); const before=d.relations[fid]; d.relations[fid]=Math.min(100,before+5+bonus); evaluation.recordAction(g,env.id,'charisma',true); const target=g.factions.find(f=>f.id===fid); return {success:true,bonus,message:`派遣使者${env.name}前往${target?target.name:''}，關係${D.relationGrade(before)}轉為${D.relationGrade(d.relations[fid])}`}; }
  return { success: false, message: '未知外交操作' };
}
module.exports = { panel, act, action: act, ensure, statusFor, setRelation };
