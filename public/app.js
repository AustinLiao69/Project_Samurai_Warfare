'use strict';
const $ = (s) => document.querySelector(s);
let politicsMenu = [], commandBar = [];

async function api(path, opts) {
  const r = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
  return r.json();
}
const post = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body || {}) });

// ---- 對話框 ----
function showDialog(title, bodyHtml, buttons) {
  $('#dialogTitle').textContent = title;
  $('#dialogBody').innerHTML = bodyHtml;
  const box = $('#dialogButtons'); box.innerHTML = '';
  (buttons || [{ label: '關閉' }]).forEach(b => {
    const btn = document.createElement('button');
    btn.textContent = b.label;
    btn.onclick = () => { $('#overlay').hidden = true; if (b.onClick) b.onClick(); };
    box.appendChild(btn);
  });
  $('#overlay').hidden = false;
}
function confirmDialog(title, text, onYes) {
  showDialog(title, `<p>${text}</p>`, [
    { label: '取消' }, { label: '確定', onClick: onYes },
  ]);
}

// ---- 主選單 ----
async function init() {
  const menu = await api('/api/menu');
  politicsMenu = menu.politicsMenu; commandBar = menu.commandBar;
  buildPolitics(); buildCommandBar();
  if (menu.snapshot.inGame) enterGame(menu.snapshot, (await api('/api/game/state')).map);
}
document.querySelectorAll('[data-menu]').forEach(btn => {
  btn.onclick = async () => {
    const id = btn.dataset.menu;
    if (id === 'new_game') {
      const r = await post('/api/game/new');
      enterGame(r.snapshot, r.map);
    } else if (id === 'load_game') {
      openSlots('load', true);
    } else if (id === 'custom_retainer') {
      showDialog('自創武將', '<label>武將姓名 <input id="customName" maxlength="20"></label>' +
        '<p>初始評價待 0011 武將評價模組定義（OI-CORE-02）。</p>', [
        { label: '取消' },
        { label: '建立', onClick: async () => {
            const name = document.getElementById('customName').value;
            const r = await post('/api/custom-retainer', { name });
            showDialog('自創武將', `<p>${r.success ? `已建立「${r.retainer.name}」。${r.note}` : r.message}</p>`);
          } },
      ]);
    } else if (id === 'titles') {
      const r = await api('/api/titles');
      showDialog('稱號一覽', r.titles.length
        ? '<ul>' + r.titles.map(t => `<li>${t}</li>`).join('') + '</ul>'
        : `<p>${r.note}</p>`);
    }
  };
});

// ---- 遊戲畫面 ----
function enterGame(snapshot, map) {
  $('#mainMenu').hidden = true;
  $('#gameScreen').hidden = false;
  renderHud(snapshot); renderMap(map);
}
function renderHud(s) {
  $('#hud').innerHTML = `<span>${s.scenarioName}</span><span>${s.year}年${s.month}月</span>` +
    `<span>第 ${s.turn} 回合</span><span>${s.phaseLabel}</span>` +
    `<span>${s.playerFaction.name}</span><span>金 ${s.playerFaction.gold}</span>` +
    `<span>軍糧 ${s.playerFaction.militarySupply}</span><span>地圖：${s.mapModeLabel}</span>`;
  $('#log').textContent = (s.log || []).join('\n');
}
function renderMap(map) {
  if (!map) return;
  $('#localMap').hidden = true; $('#map').hidden = false;
  $('#mapTitle').textContent = `全國地圖 — ${map.modeLabel}（點令制國進入地方地圖）`;
  $('#map').innerHTML = map.provinces.map(p => {
    const armies = map.armies.filter(a => a.provinceId === p.id)
      .map(a => `<div class="army${a.rumor ? ' rumor' : ''}">${a.label}</div>`).join('');
    return `<div class="province" data-province="${p.id}" style="background:${p.color}">
      <h3>${p.name}</h3><div>${p.factionName}・城 ${p.castleCount} 座</div>
      <div class="badge">${p.badge}</div>${armies}</div>`;
  }).join('');
  document.querySelectorAll('.province').forEach(el => {
    el.onclick = async () => {
      const r = await api(`/api/map/province/${el.dataset.province}`);
      if (r.success) renderLocal(r.local);
    };
  });
}
function renderLocal(local) {
  $('#map').hidden = true;
  const el = $('#localMap'); el.hidden = false;
  $('#mapTitle').innerHTML = `地方地圖 — ${local.name}（${local.factionName}，知行：${local.holderName}） ` +
    '<button id="backMap">回全國地圖</button>';
  el.innerHTML = local.castles.map(c => `<h3>${c.name}（Lv${c.level}，城主：${c.lordName}）</h3>
    <table><tr><th>郡</th><th>類型</th><th>產能</th><th>駐兵</th><th>忠誠度</th><th>設施</th></tr>
    ${c.districts.map(d => `<tr><td>${d.name}</td><td>${d.type}</td><td>${d.output}</td>` +
      `<td>${d.garrison}</td><td>${d.loyalty}</td><td>${d.facilities.join('、') || '—'}</td></tr>`).join('')}
    </table>`).join('');
  $('#backMap').onclick = async () => renderMap((await post('/api/map/exit-local')).map);
}

// 政務選單 9 項＋子選單
function buildPolitics() {
  const box = $('#politicsMenu'); box.innerHTML = '';
  politicsMenu.forEach(item => {
    const btn = document.createElement('button');
    btn.textContent = item.label;
    const subBox = document.createElement('div');
    subBox.className = 'sub'; subBox.hidden = true;
    item.sub.forEach(sub => {
      const sb = document.createElement('button');
      sb.textContent = sub;
      sb.onclick = () => runPolitics(item, sub);
      subBox.appendChild(sb);
    });
    btn.onclick = () => {
      if (item.sub.length) subBox.hidden = !subBox.hidden;
      else runPolitics(item, null);
    };
    box.append(btn, subBox);
  });
}
async function runPolitics(item, sub) {
  const r = await post(`/api/politics/${item.id}`, { sub });
  const res = r.result || {};
  showDialog(`政務：${item.label}${sub ? '・' + sub : ''}`,
    `<p>${res.message || (res.success ? '完成' : '未完成')}</p>`);
}

$('#endTurn').onclick = async () => {
  const r = await post('/api/game/end-turn');
  if (!r.success) return showDialog('結束回合', `<p>${r.message}</p>`);
  renderHud(r.snapshot); renderMap(r.map);
  const steps = r.steps.map(s => `<li>${s.step}：${s.implemented ? '已結算' : '未實作（' + s.message + '）'}</li>`).join('');
  showDialog('回合結束', `<ul>${steps}</ul><p>已自動存檔（${r.autoSave.name}）。</p>`);
};

// 常駐命令列 8 項
function buildCommandBar() {
  const bar = $('#commandBar'); bar.innerHTML = '';
  commandBar.forEach(cmd => {
    const btn = document.createElement('button');
    btn.textContent = cmd.label;
    btn.onclick = () => runCommand(cmd.id);
    bar.appendChild(btn);
  });
}
async function runCommand(id) {
  if (id === 'save') return openSlots('save');
  if (id === 'load') return confirmDialog('讀取存檔', '讀取存檔將覆蓋目前進度，確定嗎？', () => openSlots('load'));
  if (id === 'main_menu') return confirmDialog('回到主畫面', '未儲存的進度將遺失，確定回到主畫面嗎？', async () => {
    await post('/api/game/main-menu');
    $('#gameScreen').hidden = true; $('#mainMenu').hidden = false;
  });
  if (id === 'map_switch') {
    const r = await post('/api/map/switch-mode');
    if (r.success) { renderHud(r.snapshot); renderMap(r.map); }
    return;
  }
  const kind = { faction_info: 'faction', court_info: 'court',
    shogunate_info: 'shogunate', retainer_info: 'retainers' }[id];
  const r = await api(`/api/info/${kind}`);
  let html = '';
  if (r.factions) html = '<ul>' + r.factions.map(f =>
    `<li>${f.name}（${f.crest}）：${f.provinces.join('、') || '無領地'}</li>`).join('') + '</ul>';
  else if (r.retainers) html = '<ul>' + r.retainers.map(x =>
    `<li>${x.name}（${x.rank}・${x.lineage}）${x.evaluation}</li>`).join('') + '</ul>';
  else html = `<p>${(r.result && r.result.message) || r.message || ''}</p>`;
  showDialog(r.title || '情報', html);
}

// 存讀檔槽位 UI（10 槽＋自動存檔）
async function openSlots(mode, fromMainMenu) {
  const data = await api('/api/saves');
  const row = (s, isAuto) => {
    const label = s.empty ? '（空）' : `${s.name} — ${s.year}年${s.month}月・${s.faction}`;
    let btn = '';
    if (mode === 'save' && !isAuto) btn = `<button data-save="${s.slot}">儲存</button>`;
    if (mode === 'load' && !s.empty) btn = `<button data-load="${s.slot}">讀取</button>`;
    return `<div class="slot"><span>${isAuto ? '自動存檔' : '槽位 ' + s.slot}：${label}</span>${btn}</div>`;
  };
  showDialog(mode === 'save' ? '儲存存檔' : '讀取存檔',
    row(data.auto, true) + data.slots.map(s => row(s, false)).join(''));
  document.querySelectorAll('[data-save]').forEach(b => b.onclick = async () => {
    const slot = b.dataset.save;
    const existing = data.slots.find(s => s.slot == slot);
    const doSave = async () => {
      const r = await post(`/api/saves/${slot}`, {});
      showDialog('儲存存檔', `<p>${r.success ? `已儲存至槽位 ${slot}（${r.slot.name}）。` : r.message}</p>`);
    };
    if (existing && !existing.empty) confirmDialog('覆寫存檔', `槽位 ${slot} 已有存檔，確定覆寫嗎？`, doSave);
    else doSave();
  });
  document.querySelectorAll('[data-load]').forEach(b => b.onclick = async () => {
    const r = await post(`/api/saves/${b.dataset.load}/load`);
    if (r.success) enterGame(r.snapshot, r.map);
    else showDialog('讀取存檔', `<p>${r.message}</p>`);
  });
}

init();
