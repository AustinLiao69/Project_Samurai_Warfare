'use strict';
const $ = (s) => document.querySelector(s);
let politicsMenu = [], commandBar = [];
const pageHistory = []; let currentPageId = 'page-home';
function wizardBack() { const prev = pageHistory.pop(); goToPage(prev || 'page-home', true); }

let loadingCount = 0;
function showLoading() {
  loadingCount++;
  let el = document.getElementById('loading');
  if (!el) { el = document.createElement('div'); el.id = 'loading';
    el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
    el.innerHTML = '<div class="loading-box"><div class="loading-spinner"></div><p>執行中…</p></div>';
    document.body.appendChild(el); }
  el.hidden = false; document.body.setAttribute('aria-busy', 'true');
}
function hideLoading() {
  loadingCount = Math.max(0, loadingCount - 1);
  if (loadingCount > 0) return;
  const el = document.getElementById('loading'); if (el) el.hidden = true;
  document.body.removeAttribute('aria-busy');
}
async function api(path, opts) {
  showLoading();
  try {
    const r = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...opts });
    return await r.json();
  } finally { hideLoading(); }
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
  const mb = document.getElementById('mapBack'); if (mb) mb.onclick = () => goToPage('page-home'); [['page-home','banner-retainer','評定間'],['page-retainer','banner-retainer','家臣團'],['page-map','banner-map','全國地圖']].forEach(([id,cls,label])=>{const el=document.getElementById(id); if(el && !el.querySelector('.page-banner')){const d=document.createElement('div'); d.className='page-banner '+cls; d.textContent=label; el.prepend(d);}});
  buildPolitics(); buildCommandBar(); buildModuleMenu(); buildPages(); watchPageScroll();
  if (menu.snapshot.inGame) enterGame(menu.snapshot, (await api('/api/game/state')).map);
}
document.querySelectorAll('[data-menu]').forEach(btn => {
  btn.onclick = async () => {
    const id = btn.dataset.menu;
    if (id === 'new_game') {
      const f = await api('/api/factions');
      showDialog('選擇勢力', '<p>永祿三年・桶狹間前夕，選擇你要扮演的勢力：</p>', [
        ...f.factions.map(x => ({ label: `${x.name}（${x.provinces.join('・')}，金 ${x.gold}）`,
          onClick: async () => { const r = await post('/api/game/new', { factionId: x.id }); enterGame(r.snapshot, r.map); } })),
        { label: '取消' },
      ]);
    } else if (id === 'load_game') {
      openSlots('load', true);
    } else if (id === 'custom_retainer') {
      showDialog('自創武將', '<label>武將姓名 <input id="customName" maxlength="20"></label>' +
        '<p>初始評價依武將評價文字評語顯示。</p>', [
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
  $('#overlay').hidden = true;
  $('#mainMenu').hidden = true;
  $('#gameScreen').hidden = false;
  renderHud(snapshot); renderMap(map); { const slot=document.getElementById('mapSlot'), m=document.getElementById('mapArea'); if(slot&&m){slot.appendChild(m); m.hidden=false;} }
  loadAllPages();
}
async function loadAllPages() {
  openRetainerPanel();
  for (const [name] of MODULE_BUTTONS) openModulePanel(name);
}
function renderHud(s) {
  const era = s.year === 1560 ? '永祿三年' : s.year + '年';
  const months = ['一','二','三','四','五','六','七','八','九','十','十一','十二'];
  $('#hud').innerHTML = `<span>${era}${months[s.month-1]}月</span>` +
    `<span>${s.playerFaction.name}</span>`;
}
function renderMap(map) {
  if (!map) return;
  $('#localMap').hidden = true; $('#map').hidden = false;
  $('#mapTitle').innerHTML = `全國地圖 — ${map.modeLabel}（點令制國進入地方地圖） <button id="mapModeSwitch">切換地圖模式</button>`;
  $('#mapModeSwitch').onclick = async () => { const r = await post('/api/map/switch-mode'); if (r.success) { renderHud(r.snapshot); renderMap(r.map); } };
  $('#map').innerHTML = map.provinces.map(p => {
    const armies = map.armies.filter(a => a.provinceId === p.id)
      .map(a => `<div class="army${a.rumor ? ' rumor' : ''}">${a.label}</div>`).join('');
    return `<div class="province" data-province="${p.id}" style="background:${p.color}">
      <h3>${p.name}</h3><div>${p.factionName}</div>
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
  el.innerHTML = local.castles.map(c => `<h3>${c.name}（${c.levelLabel}，城主：${c.lordName}）</h3>
    <table><tr><th>郡</th><th>類型</th><th>產能</th><th>駐兵</th><th>代官</th><th>知行</th><th>設施</th></tr>
    ${c.districts.map(d => `<tr><td>${d.name}</td><td>${d.type}</td><td>${d.outputLabel}</td>` +
      `<td>${d.garrisonLabel}</td><td>${d.daikanName}</td><td>${d.holderName}</td><td>${d.facilitiesLabel}</td></tr>`).join('')}
    </table>`).join('');
  $('#backMap').onclick = async () => renderMap((await post('/api/map/exit-local')).map);
}

// 奉行六部門
const BUGYO = [
  ['政務奉行','人事、內政、地方治理', ['assign_role','govern_district','apply_law','inspect_territory','hold_ceremony']],
  ['勘定奉行','財政、稅收、預算、帳務', []],
  ['軍奉行','軍隊管理、軍備、作戰規劃', ['recruit_peasants']],
  ['目付','情報蒐集、監察、情報分析', []],
  ['取次','外交、談判、對外聯絡', []],
  ['兵糧奉行','糧食、物資、補給與運輸', []],
];
function buildPolitics() {
  const box = $('#politicsMenu'); box.innerHTML = '';
  const byId = {}; politicsMenu.forEach(i => byId[i.id] = i);
  BUGYO.forEach(([name, duty, ids]) => {
    const head = document.createElement('button');
    head.innerHTML = name.replace('奉行','<br>奉行');
    const subBox = document.createElement('div');
    subBox.className = 'sub'; subBox.hidden = true;
    const addBtn = (label, fn) => { const b=document.createElement('button'); b.textContent=label; b.onclick=fn; subBox.appendChild(b); };
    ids.forEach(id => { const item = byId[id]; if (item) addBtn(item.label, () => openPoliticsPage(item)); });
    if (name === '勘定奉行') addBtn('領國財政', () => { goToPage('page-territory_finance'); openModulePanel('territory_finance'); });
    if (name === '軍奉行') { addBtn('軍事', () => { goToPage('page-military'); openModulePanel('military'); });
      addBtn('戰報', () => { goToPage('page-battle_report'); openModulePanel('battle_report'); }); }
    if (name === '目付') { addBtn('忍者', () => { goToPage('page-intelligence'); openModulePanel('intelligence'); });
      addBtn('領國', () => { goToPage('page-territory'); openModulePanel('territory'); });
      addBtn('地圖', () => { const slot=document.getElementById('mapSlot'), m=document.getElementById('mapArea'); if(slot&&m){slot.appendChild(m); m.hidden=false;} goToPage('page-map'); });
      addBtn('勢力情報', () => runCommand('faction_info'));
      addBtn('朝廷情報', () => runCommand('court_info'));
      addBtn('幕府情報', () => runCommand('shogunate_info'));
 }
    if (name === '取次') addBtn('外交', () => { goToPage('page-diplomacy'); openModulePanel('diplomacy'); });
    if (name === '兵糧奉行') addBtn('領國軍糧', () => { goToPage('page-territory_supply'); openModulePanel('territory_supply'); });
    head.onclick = () => { subBox.hidden = !subBox.hidden; };
    box.append(head, subBox);
  });
}
const POLITICS_PAGE = { assign_role: 'retainer', manage_retainers: 'retainer',
  govern: 'territory', grant_territory: 'territory', levy: 'military', council: 'council' };
function ensurePage(id, title) {
  let el = document.getElementById(id);
  if (!el) { el = document.createElement('section'); el.className = 'page module-page'; el.id = id; $('#pages').appendChild(el); }
  el.innerHTML = `<div class="page-banner banner-home">${title}</div>` + '<button class="back-home">← 回評定間</button><button class="wizard-back">上一步</button><div class="sub-body"></div>';
  el.querySelector('.back-home').onclick = () => goToPage('page-home');
  const wb = el.querySelector('.wizard-back'); if (wb) wb.onclick = () => wizardBack();
  el.querySelectorAll('.wizard-cancel').forEach(b => b.onclick = () => { const fb=b.closest('.form-body'); if(fb) fb.hidden=true; });
  el.querySelectorAll('.form-toggle').forEach(h => h.onclick = () => { const b=h.nextElementSibling; if(b) b.hidden=!b.hidden; });
  el.querySelectorAll('.mod-lines li').forEach(li => { li.style.cursor='pointer'; li.onclick = () => {
    const m = li.textContent.match(/・(.+?郡)/); if (!m) return;
    el.querySelectorAll('select').forEach(sel => { [...sel.options].forEach(o => { if (o.textContent.includes(m[1])) sel.value=o.value; }); });
    const f = el.querySelector('.mod-form'); if (f) f.scrollIntoView({behavior:'smooth'});
    showDialog(m[1], '<p>已選定此郡，往下選治理指令執行。</p>'); }; });
  return el;
}
async function openPoliticsPage(item, sub) {
  if (item.id === 'govern_district') { goToPage('page-territory'); openModulePanel('territory'); return; }
  const el = ensurePage('politics-' + item.id, item.label); const wb=el.querySelector('.wizard-back'); if(wb) wb.onclick=()=>{ if (sub) openPoliticsPage(item); else wizardBack(); };
  goToPage(el.id);
  const body = el.querySelector('.sub-body');
  if (item.sub.length && !sub) {
    body.innerHTML = item.sub.map(x => `<button class="action-link">${x} →</button>`).join('');
    body.querySelectorAll('button').forEach((b, i) => b.onclick = () => openPoliticsPage(item, item.sub[i]));
    return;
  }
  if (item.id === 'recruit_peasants') {
    const terr = await api('/api/modules/territory');
    const tax = ((terr.panel||{}).actions||[]).find(a => a.id === 'set_tax');
    const opts = tax ? tax.fields.find(f => f.name === 'districtId').options : [];
    body.innerHTML = `<label>郡 <select id="polTerr">${opts.map(o=>`<option value="${o.value}">${o.label}</option>`).join('')}</select></label><button class="action-link" id="polGo">召集農民兵</button>`;
    body.querySelector('#polGo').onclick = async () => {
      const r = await post('/api/modules/military/recruit', { districtId: body.querySelector('#polTerr').value });
      showDialog('結果',`<p>${(r.result||r).message || '完成'}</p>`); loadAllPages();
    };
    return;
  }
  if (item.id === 'assign_role') {
    const info = await api('/api/info/retainers');
    let distSel=''; if(sub==='官職'){const titles=[...(info.courtTitles||[]),...(info.shogunateTitles||[])]; distSel=titles.length?`<label>官職 <select id="polTitle">${titles.map(t=>`<option>${t}</option>`).join('')}</select></label>`:'<p>大名家沒有官職，不能任命</p>';} if(sub==='代官'){const terr=await api('/api/modules/territory'); const tax=((terr.panel||{}).actions||[]).find(a=>a.id==='set_tax'); const opts=tax?tax.fields.find(f=>f.name==='districtId').options:[]; distSel=`<label>郡 <select id="polDist">${opts.map(o=>`<option value="${o.value}">${o.label}</option>`).join('')}</select></label>`;} const deptSel = sub === '奉行' ? `<label>奉行眾職位 <select id="polDept">${['政務奉行','勘定奉行','軍奉行','目付','取次','兵糧奉行'].map(x=>`<option>${x}</option>`).join('')}</select></label>` : '';
    body.innerHTML = `<label>家臣 <select id="polRet">${(info.retainers||[]).filter(x=>x.rank!=='大名').map(x=>`<option value="${x.id}">${x.name}（${x.rank}）</option>`).join('')}</select></label>${deptSel}${distSel}<button class="action-link" id="polGo">任命${sub}</button><button class="action-link" id="polDismiss">解除${sub}</button>`;
    body.querySelector('#polDismiss').onclick = async () => { const dist=body.querySelector('#polDist'); const r=dist?await post('/api/modules/territory/dismiss_daikan',{districtId:dist.value}):await post(`/api/politics/${item.id}`,{sub,retainerId:body.querySelector('#polRet').value,role:'解除奉行'}); showDialog('結果',`<p>${r.message||(r.result||{}).message||'完成'}</p>`); };
    body.querySelector('#polGo').onclick = async () => {
      const dept = body.querySelector('#polDept'); const dist = body.querySelector('#polDist'); const r = dist ? await post('/api/modules/territory/assign_daikan', { districtId: dist.value, retainerId: body.querySelector('#polRet').value }) : await post(`/api/politics/${item.id}`, { sub, retainerId: body.querySelector('#polRet').value, role: dept ? dept.value : (body.querySelector('#polTitle') ? body.querySelector('#polTitle').value : sub) });
      showDialog('結果',`<p>${r.message || (r.result||{}).message || '完成'}</p>`); loadAllPages();
    };
    return;
  }
  if (item.id === 'govern_district') { goToPage('page-territory'); openModulePanel('territory'); return; }
  if (item.id === 'manage_retainers' && sub === '任免家臣') {
    goToPage('page-retainer'); return openRetainerPanel('manage');
  }
  if (item.id === 'manage_retainers' && sub !== '任免家臣') {
    const info = await api('/api/info/retainers');
    body.innerHTML = `<label>家臣 <select id="polRet">${(info.retainers||[]).map(x=>`<option value="${x.id}">${x.name}（${x.rank}）</option>`).join('')}</select></label><button class="action-link" id="polGo">執行${sub}</button>`;
    body.querySelector('#polGo').onclick = async () => {
      const r = await post(`/api/politics/${item.id}`, { sub, retainerId: body.querySelector('#polRet').value });
      showDialog('結果',`<p>${(r.result||{}).message || '完成'}</p>`); loadAllPages();
    };
    return;
  }
  if (item.id === 'grant_territory') {
    const info = await api('/api/info/retainers');
    const terr = await api('/api/modules/territory');
    const grant = ((terr.panel||{}).actions||[]).find(a => a.id === 'grant');
    const opts = grant ? grant.fields.find(f => f.name === 'territoryId').options : [];
    body.innerHTML = `<label>封地 <select id="polTerr">${opts.map(o=>`<option value="${o.value}">${o.label}</option>`).join('')}</select></label>` +
      `<label>受封者 <select id="polRet">${(info.retainers||[]).map(x=>`<option value="${x.id}">${x.name}（${x.rank}）</option>`).join('')}</select></label>` +
      '<button class="action-link" id="polGo">確認知行分配</button>';
    body.querySelector('#polGo').onclick = async () => {
      const r = await post(`/api/politics/${item.id}`, { sub, territoryId: body.querySelector('#polTerr').value, retainerId: body.querySelector('#polRet').value });
      showDialog('結果',`<p>${(r.result||{}).message || '完成'}</p>`); loadAllPages();
    };
    return;
  }
  if (item.id === 'apply_law') {
    const info = await api('/api/info/retainers');
    const lawInfo = await post('/api/politics/apply_law', {});
    const laws = ['樂市樂座','關所廢止','檢地','刀狩令','撰錢令','分國法'];
    const cats = { '樂市樂座':'經濟','關所廢止':'經濟','撰錢令':'經濟','刀狩令':'軍事','檢地':'內政','分國法':'內政' };
    if (sub === '廢止法令') {
      body.innerHTML = `<label>法令 <select id="polLaw">${laws.map(x=>`<option>${x}</option>`).join('')}</select></label><p>${(lawInfo.result||{}).message||''}</p><button class="action-link" id="polGo">廢止法令</button>`;
      body.querySelector('#polGo').onclick = () => {
        const law = body.querySelector('#polLaw').value;
        showDialog('確認執行', `<p>對象：${law}</p><p>負責人：政務奉行</p><p>成本：無</p><p>預期效果：廢止法令，民心略降</p><p>反對者：支持該法令者</p>`, [
          { label: '取消' }, { label: '確定', onClick: async () => {
            const r = await post('/api/politics/apply_law', { sub, law });
            showDialog('結果', `<p>${(r.result||{}).message||'完成'}</p><p>實際變化：${(r.result||{}).changes||(r.result||{}).message||''}</p><p>負責人回報品質：政務奉行回報</p>`); loadAllPages(); } }]);
      };
      return;
    }
    body.innerHTML = `<p>${(lawInfo.result||{}).message||''}</p>` +
      `<label>法令（經濟／軍事／內政） <select id="polLaw">${laws.map(x=>`<option ${x===sub?'selected':''}>${x}</option>`).join('')}</select></label>` +
      `<label>負責人 <select id="polResp">${(info.retainers||[]).filter(x=>x.rank!=='大名').map(x=>`<option value="${x.id}">${x.name}（${x.rank}）</option>`).join('')}</select></label>` +
      '<button class="action-link" id="polGo">施行法令</button>';
    body.querySelector('#polGo').onclick = () => {
      const law = body.querySelector('#polLaw').value;
      const respName = body.querySelector('#polResp').selectedOptions[0].textContent;
      showDialog('確認執行', `<p>對象：${cats[law]}・${law}</p><p>負責人：${respName}</p><p>成本：見法令清單耗金</p><p>預期效果：見法令清單效果</p><p>反對者：見法令清單反對者</p>`, [
        { label: '取消' }, { label: '確定', onClick: async () => {
          const r = await post('/api/politics/apply_law', { sub: law, law, responsibleId: body.querySelector('#polResp').value });
          const res = r.result || {};
          showDialog('結果', `<p>${res.message||'完成'}</p><p>實際變化：${res.changes||res.message||''}</p><p>負責人回報品質：${res.reportQuality||''}</p>`); loadAllPages(); } }]);
    };
    return;
  }
  if (item.id === 'manage_retainers' && sub === '功績紀錄') {
    const info = await api('/api/info/retainers');
    body.innerHTML = `<label>家臣 <select id="polRet">${(info.retainers||[]).filter(x=>x.rank!=='大名').map(x=>`<option value="${x.id}">${x.name}（${x.rank}）</option>`).join('')}</select></label><button class="action-link" id="polGo">查看功績紀錄</button>`;
    body.querySelector('#polGo').onclick = async () => {
      const r = await api('/api/retainers/' + body.querySelector('#polRet').value + '/profile');
      const p = r.profile || {};
      showDialog('功績紀錄', `<p>${p.name||''}功績紀錄：${(p.merits&&p.merits.length)?p.merits.join('、'):'無'}</p>`);
    };
    return;
  }
  if (item.id === 'inspect_territory') {
    const info = await api('/api/info/retainers');
    const terr = await api('/api/modules/territory');
    const tax = ((terr.panel || {}).actions || []).find(a => a.id === 'set_tax');
    const opts = tax ? tax.fields.find(f => f.name === 'districtId').options : [];
    body.innerHTML = `<label>郡 <select id="polTerr">${opts.map(o => `<option value="${o.value}">${o.label}</option>`).join('')}</select></label>` +
      `<label>隨行家臣 <select id="polRet"><option value="">（無隨行）</option>${(info.retainers || []).filter(x => x.rank !== '大名').map(x => `<option value="${x.id}">${x.name}（${x.rank}）</option>`).join('')}</select></label>` +
      '<button class="action-link" id="polGo">開始視察</button>';
    body.querySelector('#polGo').onclick = async () => {
      const districtId = body.querySelector('#polTerr').value;
      const companionId = body.querySelector('#polRet').value || undefined;
      const r = await post('/api/politics/inspect_territory', { sub, districtId, companionId });
      const res = r.result || {};
      if (!res.needsChoice) return showDialog('結果', `<p>${res.message || '完成'}</p>`);
      showDialog(`視察・${res.event.name}`,
        `<p>${res.message}</p>` + res.choices.map(c => `<p><strong>${c.label}</strong>：${c.desc}</p>`).join(''),
        res.choices.map(c => ({ label: c.label, onClick: async () => {
          const r2 = await post('/api/politics/inspect_territory', { sub, districtId, companionId, choice: c.label });
          const res2 = r2.result || {};
          showDialog('視察結果', `<p>${res2.message || '完成'}</p>`);
          loadAllPages();
        } })));
    };
    return;
  }
  if (item.id === 'hold_ceremony') {
    const info = await api('/api/info/retainers');
    body.innerHTML = `<label>主持人 <select id="polHost"><option value="">（無主持人）</option>${(info.retainers||[]).filter(x=>x.rank!=='大名').map(x=>`<option value="${x.id}">${x.name}（${x.rank}）</option>`).join('')}</select></label>` +
      `<label>邀請對象 <select id="polInvitee"><option value="">（全體／依儀式）</option>${(info.retainers||[]).filter(x=>x.rank!=='大名').map(x=>`<option value="${x.id}">${x.name}（${x.rank}）</option>`).join('')}</select></label>` +
      '<label>規模 <select id="polScale"><option>小</option><option selected>中</option><option>大</option></select></label>' +
      `<button class="action-link" id="polGo">舉行${sub}</button>`;
    body.querySelector('#polGo').onclick = async () => {
      const hostId = body.querySelector('#polHost').value || undefined;
      const scale = body.querySelector('#polScale').value;
      const hostName = body.querySelector('#polHost').selectedOptions[0].textContent; const inviteeId = body.querySelector('#polInvitee').value || undefined; const inviteeName = body.querySelector('#polInvitee').selectedOptions[0].textContent;
      showDialog('確認執行', `<p>對象：${sub}</p><p>負責人（主持人）：${hostName}</p><p>邀請對象：${inviteeName}</p><p>成本：依規模計算</p><p>預期效果：忠誠／民心變化</p><p>反對者：無已知反對者</p>`, [
        { label: '取消' },
        { label: '確定', onClick: async () => {
          const r = await post('/api/politics/hold_ceremony', { sub, kind: sub, hostId, inviteeId, scale });
          showDialog('儀式結果', `<p>${(r.result||{}).message || '完成'}</p><p>實際變化：${(r.result||{}).changes||''}</p><p>負責人回報品質：${(r.result||{}).reportQuality||''}</p>`);
          loadAllPages();
        } },
      ]);
    };
    return;
  }
  body.innerHTML = '<p class="ret-meta">執行中…</p>';
  let r; try { r = await post(`/api/politics/${item.id}`, { sub }); }
  catch (e) { showDialog('結果','<p>執行失敗，請重新整理再試</p>'); return; }
  const res = r.result || {};
  showDialog('結果',`<p>${res.message || (res.success ? '完成' : '未完成')}</p>`);
  loadAllPages();
}
async function runPolitics(item, sub) {
  if (item.id === 'manage_retainers' && sub === '任免家臣') {
    goToPage('page-retainer'); return openRetainerPanel('manage');
  }
  if (item.id === 'assign_role') {
    goToPage('page-retainer'); return openRetainerPanel('group');
  }
  if (POLITICS_PAGE[item.id] && POLITICS_PAGE[item.id] !== 'retainer') {
    goToPage('page-' + POLITICS_PAGE[item.id]);
    openModulePanel(POLITICS_PAGE[item.id]);
    if (!sub) return;
  }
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
  showDialog('回合結束', `<ul>${steps}</ul><p>已自動存檔（${r.autoSave.name}）。</p><p>新月份開始，召開評定會議。</p>`,
    [{ label: '召開評定', onClick: () => { goToPage('page-council'); openModulePanel('council'); } }, { label: '稍後' }]);
};

// 設定選單（開發者選項／讀取／儲存／回到主畫面）
function buildCommandBar() {
  const bar = $('#settingsMenu'); if (!bar) return; bar.innerHTML = '';
  const devBtn = document.createElement('button'); devBtn.textContent = '開發者選項';
  devBtn.onclick = () => openDevOptions(); bar.appendChild(devBtn);
  commandBar.forEach(cmd => {
    const btn = document.createElement('button');
    btn.textContent = cmd.label;
    btn.onclick = () => runCommand(cmd.id);
    bar.appendChild(btn);
  });
}
async function runCommand(id) {
  if (id === 'save') return openSlots('save');
  if (id === 'load') return confirmDialog('讀取', '讀取將覆蓋目前進度，確定嗎？', () => openSlots('load'));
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
  else if (r.retainers) {
    html = '<ul>' + r.retainers.map(x =>
      `<li>${x.name}（${x.rank}・${x.lineage}・兵力 ${x.forces}${x.superiorName ? '・直屬' + x.superiorName : ''}）${x.evaluation}</li>`).join('') + '</ul>';
    return showDialog(r.title || '武將情報', html,
      [{ label: '家臣團組織', onClick: () => { goToPage('page-retainer'); openRetainerPanel(); } }, { label: '關閉' }]);
  }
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
  showDialog(mode === 'save' ? '儲存' : '讀取',
    row(data.auto, true) + data.slots.map(s => row(s, false)).join(''));
  document.querySelectorAll('[data-save]').forEach(b => b.onclick = async () => {
    const slot = b.dataset.save;
    const existing = data.slots.find(s => s.slot == slot);
    const doSave = async () => {
      const r = await post(`/api/saves/${slot}`, {});
      showDialog('儲存', `<p>${r.success ? `已儲存至槽位 ${slot}（${r.slot.name}）。` : r.message}</p>`);
    };
    if (existing && !existing.empty) confirmDialog('覆寫存檔', `槽位 ${slot} 已有存檔，確定覆寫嗎？`, doSave);
    else doSave();
  });
  document.querySelectorAll('[data-load]').forEach(b => b.onclick = async () => {
    const r = await post(`/api/saves/${b.dataset.load}/load`);
    if (r.success) enterGame(r.snapshot, r.map);
    else showDialog('讀取', `<p>${r.message}</p>`);
  });
}

function buildPages() {
  const pages = $('#pages');
  MODULE_BUTTONS.forEach(([name, label]) => {
    const sec = document.createElement('section');
    sec.className = 'page module-page'; sec.id = 'page-' + name;
    sec.innerHTML =       `<div class="page-banner ${name==='military'||name==='battle_report'?'banner-army':name==='intelligence'?'banner-ninja':name.startsWith('territory')?'banner-map':'banner-retainer'}">${label}</div><h2 class="page-title">${label}</h2>`;
    sec.innerHTML = sec.innerHTML.replace('<h2', '<button class="back-home">← 回評定間</button><button class="wizard-back">上一步</button><h2');
    sec.querySelector('.back-home').onclick = () => goToPage('page-home');
    sec.querySelector('.wizard-back').onclick = () => wizardBack();
    pages.appendChild(sec);
  });
  document.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => {
    const box = document.getElementById(b.dataset.toggle);
    box.hidden = !box.hidden;
    b.textContent = b.textContent.replace(/[▾▸]/, box.hidden ? '▸' : '▾');
    b.setAttribute('aria-expanded', String(!box.hidden));
  });
}
let pageScrollTimer = null;
document.addEventListener('DOMContentLoaded', () => {});
function watchPageScroll() {
  const pages = $('#pages');
  pages.addEventListener('scroll', () => {
    clearTimeout(pageScrollTimer);
    pageScrollTimer = setTimeout(() => {
      const idx = Math.round(pages.scrollLeft / pages.clientWidth);
      const ids = ['page-home', 'page-retainer', ...MODULE_BUTTONS.map(x => 'page-' + x[0])];
      const id = ids[idx];
      if (id === 'page-retainer') openRetainerPanel();
      else if (id && id !== 'page-home') openModulePanel(id.replace('page-', ''));
    }, 250);
  });
}
function goToPage(id, isBack) {
  const pages = $('#pages'), el = document.getElementById(id);
  if (!el) return;
  if (!isBack && currentPageId && currentPageId !== id) pageHistory.push(currentPageId);
  currentPageId = id;
  pages.scrollTo({ left: el.offsetLeft, behavior: 'smooth' });
}
init();

// ---- 家臣團組織樹（0003）：層級縮排、兵力小計、任命/解除 ----
// 設計（frontend-design）：組織樹即軍團編制表——旗幟色階級籤＋縮排指揮鏈；
// ui-ux-pro-max：觸控 >=44px、手機單欄不裁切、操作結果即時回饋。
let retainerTree = null;
let retainerMode = 'group'; // group=家臣團（組織圖/配屬），manage=任免（任命階級）
async function openRetainerPanel(mode) {
  if (mode) retainerMode = mode;
  const r = await api('/api/retainers/tree');
  if (!r.success) return showDialog('家臣團', `<p>${r.message}</p>`);
  retainerTree = r;
  renderRetainerPanel();
}
function flattenTree(node, depth, out) {
  out = out || [];
  out.push({ ...node, depth });
  (node.children || []).forEach(c => flattenTree(c, depth + 1, out));
  return out;
}
function renderRetainerPanel(message) {
  const mode = retainerMode;
  const flat = flattenTree(retainerTree.root, 0);
  const direct = flat.filter(x => x.rank === '直臣');
  const ronin = retainerTree.ronin || [];
  const candidates = [...direct, ...ronin];
  const superiors = flat.filter(x => ['大名', '宿老', '家老', '部將', '侍大將'].includes(x.rank));
  const leaders = flat.filter(x => ['宿老', '家老', '部將', '侍大將'].includes(x.rank));
  const assignable = flat.filter(x => x.rank !== '大名' && !(x.children && x.children.length)).concat(ronin);
  const supName = id => { const n = flat.find(x => x.id === id); return n ? n.name : ''; };
  const el = $('#page-retainer');
  el.innerHTML = `<div class="page-banner banner-retainer">${mode === 'manage' ? '任免' : '家臣團'}</div><button class="back-home">← 回評定間</button><button class="wizard-back">上一步</button>` +
    '';
  el.innerHTML +=
    '' +
    '<div class="ret-tree">' + flat.map(x =>
      `<div class="ret-node" data-depth="${x.depth}" data-node="${x.id}" ${x.depth >= 2 ? 'hidden' : ''} style="margin-left:${Math.min(x.depth * 1.1, 3.3)}rem">` +
         (x.children && x.children.length ? `<button class="ret-toggle" data-toggle-node="${x.id}" aria-expanded="false">▸</button>` : '') + `
         <span class="ret-rank rank-${x.rank}">${x.rank}</span>
         <button class="person-name" data-person="${x.id}">${x.name}</button><span class="ret-meta">${x.lineage}・兵力 ${x.forces}` +
         `${x.children && x.children.length ? `・團總兵力 ${x.groupForces}` : ''}</span>` +
         (mode === 'manage' && !['大名','直臣'].includes(x.rank)
           ? `<button class="ret-dismiss" data-dismiss="${x.id}" data-superior="${x.superiorId}">解除</button>` : '') +
       '</div>').join('') +
    (ronin.length ? '<h3>浪人</h3>' + ronin.map(x =>
      `<div class="ret-node"><span class="ret-rank">${x.rank}</span><button class="person-name" data-person="${x.id}">${x.name}</button>` +
      `<span class="ret-meta">${x.lineage}</span></div>`).join('') : '') +
    '</div>' +
    (mode === 'manage' ?
    '<form id="foundForm" class="ret-form"><h3>成立家臣團（只有家老以上：宿老／家老）</h3>' +
    '<label>家臣（直臣）<select id="fdCandidate">' +
      (direct.length ? direct.map(x => `<option value="${x.id}">${x.name}（${x.lineage}）</option>`).join('')
        : '<option value="">（無可成立的直臣）</option>') +
    '</select></label>' +
    '<label>職位<select id="fdRank"><option value="家老">家老</option><option value="宿老">宿老</option></select></label>' +
    '<button type="submit">成立家臣團</button></form>' : '') +
    (mode === 'group' ?
    '<form id="assignForm" class="ret-form"><h3>配屬家臣</h3>' +
    '<label>家臣（直臣／浪人／可調配者）<select id="asCandidate">' +
      assignable.map(x => `<option value="${x.id}">${x.name}（${x.rank}${x.superiorId ? '・現屬' + supName(x.superiorId) : ''}）</option>`).join('') +
    '</select></label>' +
    '<label>目標家臣團（團長）<select id="asLeader">' +
      leaders.map(x => `<option value="${x.id}">${x.name}家臣團（${x.rank}・團總兵力 ${x.groupForces}）</option>`).join('') +
    '</select></label>' +
    '<label>職位<select id="asRank"></select></label>' +
    '<button type="submit">配屬</button>' +
    '<p class="ret-meta">直臣／浪人配屬入團；已配屬且無下屬者可調配至另一團。名額與職位依團長階級。家臣團不能任命階級，配屬只可屬臣／組頭；宿老／家老／部將／侍大將請至任免任命。</p></form>' : '') +
    (mode === 'manage' ?
    '<form id="appointForm" class="ret-form"><h3>任命</h3>' +
    '<label>家臣（直臣/浪人）<select id="apCandidate">' +
      candidates.map(x => `<option value="${x.id}">${x.name}（${x.rank}・${x.lineage}）</option>`).join('') +
    '</select></label>' +
    '<label>直屬上司<select id="apSuperior">' +
      superiors.map(x => `<option value="${x.id}">${x.name}（${x.rank}）</option>`).join('') +
    '</select></label>' +
    '<label>職位<select id="apRank"></select></label>' +
    '<button type="submit">任命</button>' +
    '<p class="ret-meta">只有任免才可以任命階級（宿老／家老／部將／侍大將／屬臣／組頭）。層級封閉：任命由直屬上司執行，大名不得直接干涉二級家臣團。</p></form>' : '');
  const rankSel = $('#apRank'), supSel = $('#apSuperior');
  const fillRanks = () => {
    if (!supSel || !rankSel) return;
    const sup = superiors.find(x => x.id === supSel.value);
    const ranks = Object.keys(retainerTree.appointRules[sup.rank] || {}).filter(k => !k.startsWith('_'));
    rankSel.innerHTML = ranks.map(rk => `<option value="${rk}">${rk}（兵力 ${retainerTree.forceCap[rk]}）</option>`).join('');
  };
  if (supSel) { supSel.onchange = fillRanks; fillRanks(); }
  const foundForm = $('#foundForm'); if (foundForm) foundForm.onsubmit = async (e) => {
    e.preventDefault();
    if (direct.length === 0 || !$('#fdCandidate').value)
      return showDialog('成立家臣團', '<p>目前沒有可成立家臣團的家臣（無直臣），請先解除現職回收為直臣，或任命浪人為直臣後再成立家臣團。</p>');
    const daimyo = flat.find(x => x.rank === '大名');
    const r = await post('/api/retainers/found-group', {
      retainerId: $('#fdCandidate').value, newRank: $('#fdRank').value });
    if (r.tree) retainerTree = r.tree;
    renderRetainerPanel(r.message);
  };
  const appointForm = $('#appointForm'); if (appointForm) appointForm.onsubmit = async (e) => {
    e.preventDefault();
    if (!candidates.length) return showDialog('任命', '<p>目前沒有可任命的家臣（直臣／浪人皆無），無法任命。</p>');
    const r = await post('/api/retainers/appoint', {
      actorId: supSel.value, superiorId: supSel.value,
      retainerId: $('#apCandidate').value, newRank: rankSel.value });
    if (r.tree) retainerTree = r.tree;
    renderRetainerPanel(r.message);
  };
  const asLeader = $('#asLeader'), asRank = $('#asRank');
  const fillAssignRanks = () => {
    const leader = leaders.find(x => x.id === asLeader.value);
    const ranks = leader ? Object.keys(retainerTree.appointRules[leader.rank] || {}).filter(k => ['屬臣', '組頭'].includes(k)) : [];
    asRank.innerHTML = ranks.map(rk => `<option value="${rk}">${rk}（兵力 ${retainerTree.forceCap[rk]}）</option>`).join('');
  };
  if (asLeader) { asLeader.onchange = fillAssignRanks; fillAssignRanks(); }
  const assignForm = $('#assignForm');
  if (assignForm) assignForm.onsubmit = (e) => {
    e.preventDefault();
    const cand = assignable.find(x => x.id === $('#asCandidate').value);
    const leader = leaders.find(x => x.id === asLeader.value);
    if (!cand || !leader) return showDialog('配屬家臣', '<p>請選擇家臣與目標家臣團。</p>');
    confirmDialog('配屬家臣', `將${cand.name}配屬至${leader.name}家臣團（職位${asRank.value}），確定嗎？`, async () => {
      const r = await post('/api/retainers/assign-group',
        { retainerId: cand.id, leaderId: leader.id, newRank: asRank.value });
      if (r.tree) retainerTree = r.tree;
      renderRetainerPanel(r.message);
    });
  };
  document.querySelectorAll('[data-dismiss]').forEach(b => b.onclick = () =>
    confirmDialog('解除任命', '解除後本人與其下屬回收為直臣，確定嗎？', async () => {
      const r = await post('/api/retainers/dismiss',
        { actorId: b.dataset.superior, retainerId: b.dataset.dismiss });
      if (r.tree) retainerTree = r.tree;
      renderRetainerPanel(r.message);
    }));
  el.querySelector('.back-home').onclick = () => goToPage('page-home');
  const rwb = el.querySelector('.wizard-back'); if (rwb) rwb.onclick = () => wizardBack();
  el.querySelectorAll('.wizard-cancel').forEach(b => b.onclick = () => { const fb=b.closest('.form-body'); if(fb) fb.hidden=true; });
  el.querySelectorAll('.form-toggle').forEach(h => h.onclick = () => { const b=h.nextElementSibling; if(b) b.hidden=!b.hidden; });
  el.querySelectorAll('.mod-lines li').forEach(li => { li.style.cursor='pointer'; li.onclick = () => {
    const m = li.textContent.match(/・(.+?郡)/); if (!m) return;
    el.querySelectorAll('select').forEach(sel => { [...sel.options].forEach(o => { if (o.textContent.includes(m[1])) sel.value=o.value; }); });
    const f = el.querySelector('.mod-form'); if (f) f.scrollIntoView({behavior:'smooth'});
    showDialog(m[1], '<p>已選定此郡，往下選治理指令執行。</p>'); }; });
  el.querySelectorAll('[data-person]').forEach(b => b.onclick = () => openPerson(b.dataset.person));
  el.querySelectorAll('[data-toggle-node]').forEach(b => b.onclick = () => {
    const open = b.getAttribute('aria-expanded') === 'true';
    b.setAttribute('aria-expanded', String(!open)); b.textContent = open ? '▸' : '▾';
    const parent = flat.find(x => x.id === b.dataset.toggleNode);
    const ids = new Set(flattenTree(parent, 0).slice(1).map(y => y.id));
    el.querySelectorAll('.ret-node').forEach(n => {
      if (ids.has(n.dataset.node)) n.hidden = open || Number(n.dataset.depth) > parent.depth + 1;
    });
  });
  if (message) showDialog(mode === 'manage' ? '任免' : '家臣團', `<p>${message}</p>`);
  else if (mode === 'manage' && direct.length === 0)
    showDialog('成立家臣團', '<p>目前沒有可成立家臣團的家臣（無直臣），請先解除現職回收為直臣，或任命浪人為直臣後再成立家臣團。</p>');
}

// ---- 模組面板（0004 起）：通用表單渲染，延續戰情室古風 ----
const MODULE_BUTTONS = [['work', '工作分配'], ['intrigue', '謀略'], ['territory', '領國治理'], ['territory_finance', '領國財政'], ['territory_supply', '領國軍糧'], ['military', '軍事'], ['battle_report', '戰報'], ['intelligence', '忍者'], ['postwar', '處置'], ['faction', '派系思想'], ['evaluation', '武將評價'], ['diplomacy', '外交'], ['council', '評議']];
const HOME_BUTTONS = [['council', '評議'], ['work', '工作分配'], ['intrigue', '謀略'], ['faction', '派系思想'], ['postwar', '處置'], ['evaluation', '武將評價'], ['diplomacy', '外交']];
function buildModuleMenu() {
  const karo = $('#karoMenu'); if (karo) { karo.innerHTML = '';
    { const b = document.createElement('button'); b.textContent = '家臣團';
      b.onclick = () => { goToPage('page-retainer'); openRetainerPanel('group'); }; karo.appendChild(b); }
    politicsMenu.filter(i => ['manage_retainers','grant_territory'].includes(i.id)).forEach(item => {
      const b = document.createElement('button'); b.textContent = item.label;
      b.onclick = () => openPoliticsPage(item); karo.appendChild(b);
    });
    { const b = document.createElement('button'); b.textContent = '處置';
      b.onclick = () => { goToPage('page-postwar'); openModulePanel('postwar'); }; karo.appendChild(b); }
    { const b = document.createElement('button'); b.textContent = '工作分配';
      b.onclick = () => { goToPage('page-work'); openModulePanel('work'); }; karo.appendChild(b); }
  }
  const box = $('#moduleMenu'); if (!box) return; box.innerHTML = '';
  HOME_BUTTONS.filter(([name]) => !['work','postwar'].includes(name)).forEach(([name, label]) => {
    const b = document.createElement('button'); b.textContent = label;
    b.onclick = () => { goToPage('page-' + name); openModulePanel(name); }; box.appendChild(b);
  });
}
async function openModulePanel(name, message) {
  const r = await api(`/api/modules/${name}`);
  if (!r.success) return showDialog('軍務', `<p>${r.message}</p>`);
  renderModulePanel(name, r.panel, message);
}
function renderModulePanel(name, panel, message) {
  const el = $('#page-' + name);
  el.innerHTML = `<div class="page-banner ${name==='military'||name==='battle_report'?'banner-army':name==='intelligence'?'banner-ninja':name.startsWith('territory')?'banner-map':'banner-retainer'}">${panel.title}</div><button class="back-home">← 回評定間</button><button class="wizard-back">上一步</button>` + '' +
    '<ul class="mod-lines">' + panel.lines.map(l => `<li>${l}</li>`).join('') + '</ul>' +
    (panel.note ? `<p class="ret-meta">${panel.note}</p>` : '') +
    panel.actions.map(a => `<form class="ret-form mod-form" data-action="${a.id}"><h3 class="form-toggle" style="cursor:pointer">${a.label} ▸</h3><div class="form-body" hidden>` +
      a.fields.map(f => f.options
        ? `<label>${f.label}<select name="${f.name}">` +
          f.options.map(o => `<option value="${o.value}">${o.label}</option>`).join('') + '</select></label>'
        : `<label>${f.label}<input name="${f.name}" ${f.type ? `type="${f.type}"` : ''} ${f.value != null ? `value="${f.value}"` : ''}></label>`).join('') +
      '<button type="submit">下一步</button><button type="button" class="wizard-cancel">取消</button></div></form>').join('');
  el.querySelectorAll('.mod-form').forEach(form => form.onsubmit = async (e) => {
    e.preventDefault();
    const body = {}; new FormData(form).forEach((v, k) => body[k] = isNaN(v) || v === '' ? v : Number(v));
    const label = form.querySelector('h3').textContent;
    const summary = [...form.querySelectorAll('select,input')].map(el => el.options ? el.options[el.selectedIndex].textContent : el.value).filter(x=>x&&x.trim()).join('、');
    const fieldText = [...form.querySelectorAll('label')].map(l => l.textContent.trim());
    const respField = [...form.querySelectorAll('select,input')].find(el => /負責人|主持人|家臣|主將|使者|受封者/.test(el.closest('label') ? el.closest('label').textContent : ''));
    const responsible = respField ? (respField.options ? respField.options[respField.selectedIndex].textContent : respField.value) : '負責奉行';
    const costMatch = label.match(/耗金\s*(\d+)/);
    const cost = costMatch ? '耗金' + costMatch[1] : (body.amount != null ? '數量／金額 ' + body.amount : '無直接成本');
    const ok = await new Promise(res => { showDialog('確認執行', `<p>「${label}」</p><p>對象：${summary}</p><p>負責人：${responsible}</p><p>成本：${cost}</p><p>預期效果：${label.replace(' ▸','')}</p><p>反對者：無已知反對者</p><button id="wizYes">確定</button> <button id="wizNo">取消</button>`);
      document.getElementById('wizYes').onclick = () => { $('#overlay').hidden = true; res(true); };
      document.getElementById('wizNo').onclick = () => { $('#overlay').hidden = true; res(false); }; });
    if (!ok) return;
    const r = await post(`/api/modules/${name}/${form.dataset.action}`, body);
    if (r.snapshot) renderHud(r.snapshot);
    renderModulePanel(name, r.panel || panel); goToPage(el.id, true); setTimeout(() => showDialog('結果', `<p>${r.message || (r.success ? '執行完成' : '執行失敗')}</p><p>實際變化：${r.changes || r.message || ''}</p><p>負責人回報品質：${r.reportQuality || ''}</p>`), 50);
  });
  el.querySelector('.back-home').onclick = () => goToPage('page-home');
  const wb2 = el.querySelector('.wizard-back'); if (wb2) wb2.onclick = () => wizardBack();
  el.querySelectorAll('.wizard-cancel').forEach(b => b.onclick = () => { const fb=b.closest('.form-body'); if(fb) fb.hidden=true; });
  el.querySelectorAll('.form-toggle').forEach(h => h.onclick = () => { const b=h.nextElementSibling; if(b) b.hidden=!b.hidden; });
  el.querySelectorAll('.mod-lines li').forEach(li => { li.style.cursor='pointer'; li.onclick = () => {
    const m = li.textContent.match(/・(.+?郡)/); if (!m) return;
    el.querySelectorAll('select').forEach(sel => { [...sel.options].forEach(o => { if (o.textContent.includes(m[1])) sel.value=o.value; }); });
    const f = el.querySelector('.mod-form'); if (f) f.scrollIntoView({behavior:'smooth'});
    showDialog(m[1], '<p>已選定此郡，往下選治理指令執行。</p>'); }; });
}

async function openPerson(id) {
  const r = await api('/api/retainers/' + id + '/profile');
  if (!r.success) return showDialog('武將個人總覽', `<p>${r.message}</p>`);
  const p = r.profile;
  showDialog(p.name,
    '<ul class="mod-lines">' +
    `<li>階級 ${p.rank}・系譜 ${p.lineage || ''}</li>` +
    (p.forces != null ? `<li>兵力 ${p.forces}・團總兵力 ${p.groupForces}</li>` : '') +
    (p.loyalty ? `<li>忠誠 ${p.loyalty}</li>` : '') +
    (p.evaluation ? `<li>評價 ${p.evaluation}</li>` : '') +
    (p.superiorName ? `<li>直屬上司 ${p.superiorName}</li>` : '') +
    `<li>負責工作 ${p.works.length ? p.works.join('、') : '無'}</li><li>功績紀錄 ${(p.merits&&p.merits.length)?p.merits.join('、'):'無'}</li><li>成長紀錄 ${(p.growth&&p.growth.length)?p.growth.join('、'):'無'}</li>` +
    `<li>下屬 ${p.subordinates.length ? p.subordinates.map(x => x.name + '（' + x.rank + '）').join('、') : '無'}</li>` +
    '</ul>');
}

async function openDevOptions() {
  const info = await api('/api/info/retainers');
  const rets = (info.retainers||[]).map(x=>`<option value="${x.id}">${x.name}（${x.rank}）</option>`).join('');
  showDialog('開發者選項', `
    <p>資源 金<input id="dvGold" type="number" value="1000"> 軍糧<input id="dvSupply" type="number" value="0"> 威信<input id="dvPrestige" type="number" value="0"> <button id="dvRes">調整</button></p>
    <p>時間 跳月<input id="dvMonths" type="number" value="1"> <button id="dvTime">跳轉</button></p>
    <p>家臣 <select id="dvRet">${rets}</select> 忠誠<input id="dvLoy" type="number" value="70"> 兵力<input id="dvForces" type="number" value="1000"> <button id="dvRetGo">調整</button> <button id="dvRetDel">移除</button></p>
    <p>新增家臣 <input id="dvName" placeholder="名字"> <button id="dvAdd">新增</button></p>
    <p>朝廷官職 <input id="dvCourt" placeholder="例 從六位下"> <button id="dvCourtGo">發放</button></p>
    <p>幕府官職 <input id="dvShog" placeholder="例 管領"> <button id="dvShogGo">發放</button></p>
    <p id="dvMsg"></p>`);
  const msg = async (act, body) => { const r = await post('/api/dev/'+act, body);
    document.querySelector('#dvMsg').textContent = r.message || '完成'; loadAllPages(); };
  document.querySelector('#dvRes').onclick = () => msg('resource', { gold:+dvGold.value, supply:+dvSupply.value, prestige:+dvPrestige.value });
  document.querySelector('#dvTime').onclick = () => msg('time', { months:+dvMonths.value });
  document.querySelector('#dvRetGo').onclick = () => msg('retainer', { retainerId:dvRet.value, loyalty:+dvLoy.value, forces:+dvForces.value });
  document.querySelector('#dvRetDel').onclick = () => msg('remove_retainer', { retainerId:dvRet.value });
  document.querySelector('#dvAdd').onclick = () => msg('add_retainer', { name:dvName.value });
  document.querySelector('#dvCourtGo').onclick = () => msg('court_title', { title:dvCourt.value });
  document.querySelector('#dvShogGo').onclick = () => msg('shogunate_title', { title:dvShog.value });
}

document.addEventListener('click', e => { const o=document.getElementById('overlay'); if(o && e.target===o) o.hidden=true; });
