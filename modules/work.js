'use strict';
// 以人為出發點：工作掛在人身上，奉行是預設工作模組，可挪出/加入
const D = require('../core/display');
const DEPARTMENTS = [
  ['政務奉行', ['任命','治理','法令','視察','儀式']],
  ['勘定奉行', ['領國財政']],
  ['軍奉行', ['召集','軍事']],
  ['目付', ['忍者','領國']],
  ['取次', ['勢力情報']],
  ['兵糧奉行', ['領國軍糧']],
];
function isDaimyo(data,id){ const r=data.retainers.find(x=>x.id===id); return !!(r&&r.rank==='大名'); }
function ensureWork(data) {
  if (data.work) { // 舊存檔防呆：大名不可為工作負責人，遷移大眾臉文官（0013 F005）
    for (const a of data.work.assignments||[]) if (isDaimyo(data,a.personId)) a.personId='common_official';
    return data.work; }
  const officials = data.retainers.filter(r => r.factionId === data.playerFactionId && r.rank !== '大名');
  const work = { assignments: [], custom: [] };
  let i = 0;
  for (const [dept, tasks] of DEPARTMENTS) {
    const person = officials[i % Math.max(officials.length,1)];
    for (const task of tasks) work.assignments.push({ task, dept, personId: person ? person.id : 'common_official' });
    i++;
  }
  data.work = work;
  return work;
}
function personName(data, id) {
  if (id === 'common_official') return '大眾臉文官';
  const r = data.retainers.find(x => x.id === id);
  return r ? r.name : '大眾臉文官';
}
function loadOf(work, personId) { return work.assignments.filter(a => a.personId === personId).length; }
function loadLabel(n) { return n <= 2 ? '輕鬆' : n <= 4 ? '忙碌' : '過勞'; }
function quality(data, personId) {
  const r = data.retainers.find(x => x.id === personId);
  const e=(r&&r.eval)||{}; const ability = r ? Math.round(((e.politics||50)+(e.strategy||50)+(e.military||50)+(e.charisma||50))/4) : 50;
  const load = loadOf(ensureWork(data), personId);
  return Math.max(10, Math.min(100, ability - Math.max(0, load - 2) * 10));
}
function panel(data) {
  const work = ensureWork(data);
  const lines = work.assignments.map(a =>
    `${a.dept}・${a.task} — 負責人 ${personName(data, a.personId)}（負荷 ${loadLabel(loadOf(work, a.personId))}、品質${D.qualityGrade(quality(data, a.personId))}${loadOf(work,a.personId)>4?'，過勞警告':''}）`);
  const people = data.retainers.filter(r => r.factionId === data.playerFactionId && r.rank !== '大名')
    .map(r => ({ id: r.id, name: r.name }));
  people.push({ id: 'common_official', name: '大眾臉文官' });
  return { title: '工作分配', lines, note: '工作掛在人身上，可挪給別人或新增；負荷越重品質越差，能力決定執行結果。',
    actions: [
      { id: 'move_work', label: '挪工作給別人', fields: [
        { name: 'task', label: '工作', type: 'select', options: work.assignments.map(a => ({ value: a.task, label: `${a.dept}・${a.task}（${personName(data,a.personId)}）` })) },
        { name: 'personId', label: '新負責人', type: 'select', options: people.map(p => ({ value: p.id, label: p.name })) } ] },
      { id: 'add_work', label: '新增工作', fields: [
        { name: 'task', label: '工作名稱', type: 'text' },
        { name: 'personId', label: '負責人', type: 'select', options: people.map(p => ({ value: p.id, label: p.name })) } ] },
    ] };
}
function act(data, action, params) {
  const work = ensureWork(data);
  if (action === 'move_work') {
    const a = work.assignments.find(x => x.task === params.task);
    if (!a) return { success: false, message: '找不到該工作' };
    if (isDaimyo(data, params.personId)) return { success: false, message: '大名不可擔任工作負責人，請選家臣或大眾臉文官' };
    a.personId = params.personId;
    return { success: true, message: `「${a.task}」已挪給 ${personName(data, a.personId)}（負荷 ${loadLabel(loadOf(work,a.personId))}、品質${D.qualityGrade(quality(data,a.personId))}）` };
  }
  if (action === 'add_work') {
    if (!params.task) return { success: false, message: '請輸入工作名稱' };
    if (isDaimyo(data, params.personId)) return { success: false, message: '大名不可擔任工作負責人，請選家臣或大眾臉文官' };
    work.assignments.push({ task: params.task, dept: '自訂', personId: params.personId || 'common_official' });
    return { success: true, message: `新增工作「${params.task}」，負責人 ${personName(data, params.personId)}` };
  }
  return { success: false, message: '未知操作' };
}
module.exports = { DEPARTMENTS, ensureWork, panel, act, action: act, quality, loadOf };
