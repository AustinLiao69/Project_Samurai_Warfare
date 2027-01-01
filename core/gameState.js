'use strict';
// 核心系統狀態機（SRS_0002 §2.3 回合流程、§6.1 列舉、FR-CORE-003/004/005/007）
// 子系統內部邏輯不在本模組：政務呼叫委派 modules/，未實作者回傳結構化「模組未實作」。

const GamePhase = Object.freeze({
  MAIN_MENU: 'MAIN_MENU', POLITICS: 'POLITICS', MILITARY: 'MILITARY',
  COUNCIL: 'COUNCIL', INTELLIGENCE: 'INTELLIGENCE', TURN_END: 'TURN_END',
});
// diplomacy/military 以 lazy require 載入，避免與 retainer→gameState 循環相依
const PHASE_LABEL = { MAIN_MENU: '主選單', POLITICS: '政務', MILITARY: '軍事階段',
  COUNCIL: '評議階段', INTELLIGENCE: '情報階段', TURN_END: '回合結束' };

const MapMode = Object.freeze({ FACTION: 'FACTION', DIPLOMACY: 'DIPLOMACY', TERRITORY: 'TERRITORY' });
const MAP_MODE_ORDER = [MapMode.FACTION, MapMode.DIPLOMACY, MapMode.TERRITORY];
const MAP_MODE_LABEL = { FACTION: '勢力圖', DIPLOMACY: '外交形勢圖', TERRITORY: '分封圖' };
// 外交形勢圖顏色（0002 §四：紅＝敵對、藍＝同盟、綠＝婚姻、紫＝從屬）
const DIPLOMACY_COLOR = { hostile: '#c0392b', alliance: '#2471a3', marriage: '#229954', vassal: '#7d3c98', neutral: '#9a8f7a' };
const DIPLOMACY_LABEL = { hostile: '敵對', alliance: '同盟', marriage: '婚姻', vassal: '從屬', neutral: '中立' };

// 設定選單 3 項（讀取／儲存／回到主畫面；開發者選項另加）
const COMMAND_BAR = [
  { id: 'load', label: '讀取' }, { id: 'save', label: '儲存' },
  { id: 'main_menu', label: '回到主畫面' },
];

// 政務主選單 9 項＋第二層子選單（FR-CORE-004/005）；target 為呼叫目標模組
const POLITICS_MENU = [
  { id: 'assign_role', label: '任命', target: 'retainer', sub: ['奉行', '官職', '代官'] },
  { id: 'govern_district', label: '治理', target: 'territory', sub: [] },
  { id: 'apply_law', label: '法令', target: 'core', sub: ['樂市樂座', '關所廢止', '檢地', '刀狩令', '撰錢令', '分國法', '廢止法令'] },
  { id: 'inspect_territory', label: '視察', target: 'core',
    sub: ['各郡城狀況'] }, // 點選郡城觸發事件，事件池待設計（OI-CORE-04）
  { id: 'hold_ceremony', label: '儀式', target: 'core',
    sub: ['圍獵', '茶會', '慶賀', '接見使節'] },
  { id: 'recruit_peasants', label: '召集', target: 'military',
    sub: ['選擇郡城'] },
  { id: 'manage_retainers', label: '任免', target: 'retainer',
    sub: ['任免家臣', '功績紀錄', '評定忠誠', '獎賞家臣：家寶', '獎賞家臣：感謝狀', '獎賞家臣：賜字', '獎賞家臣：改姓'] },
  { id: 'grant_territory', label: '授予知行', target: 'territory',
    sub: ['選擇封地（郡／城）', '指定受封者', '確認知行分配'] },
];

function notImplemented(moduleLabel, action) {
  return { success: false, implemented: false, module: moduleLabel, action,
    message: `「${moduleLabel}」模組尚未實作（介面已定義，待對應規格模組 branch 實作）` };
}

class GameState {
  constructor(gameData) {
    this.data = gameData || null;
    this.phase = GamePhase.MAIN_MENU;
    this.mapMode = MapMode.FACTION;
    this.localProvinceId = null; // 地方地圖模式（FR-CORE-008），null＝全國地圖
    this.log = [];
  }
  get inGame() { return !!this.data; }

  startGame(gameData) {
    // 舊存檔 schema 遷移（0014）：abilities→eval、外交/軍勢雙軌併入單軌
    for (const r of gameData.retainers || []) {
      if (r.abilities) {
        if (!r.eval) r.eval = { military: r.abilities.military ?? 50, strategy: r.abilities.intelligence ?? 50,
          politics: r.abilities.politics ?? 50, charisma: r.abilities.charisma ?? 50 };
        delete r.abilities;
      }
    }
    // 0014 舊存檔預設值遷移：根陣列、勢力、郡、家臣缺欄位補預設（第八節規則2）
    if (gameData.schemaVersion == null) gameData.schemaVersion = 1;
    for (const k of ['titles','customRetainers','pendingPostWar','roninPool','events'])
      if (!Array.isArray(gameData[k])) gameData[k] = [];
    if (!gameData.gameFlags || typeof gameData.gameFlags !== 'object') gameData.gameFlags = {};
    for (const f of gameData.factions || []) {
      if (f.gold == null) f.gold = 0;
      if (f.militarySupply == null) f.militarySupply = 0;
      if (!Array.isArray(f.courtTitles)) f.courtTitles = [];
      if (!Array.isArray(f.shogunateTitles)) f.shogunateTitles = [];
      delete f.daimyoName; // 無寫入點欄位移除，面板由 daimyoId 衍生（0014）
    }
    for (const p of gameData.provinces || []) for (const c of p.castles || [])
      for (const d of c.districts || []) {
        if (!Array.isArray(d.facilities)) d.facilities = [];
        if (d.taxRate == null) d.taxRate = 0.3;
        if (d.loyalty == null) d.loyalty = 50;
        if (d.output == null) d.output = 0;
        if (d.garrison == null) d.garrison = 0;
        if (d.rebellionRisk == null) d.rebellionRisk = 0;
        if (d.daikanId === undefined) d.daikanId = null;
        if (d.holderId === undefined) d.holderId = null;
      }
    for (const r of gameData.retainers || []) {
      if (!Array.isArray(r.merits)) r.merits = [];
      if (!Array.isArray(r.growth)) r.growth = [];
      if (!Array.isArray(r.territoryIds)) r.territoryIds = [];
      if (!r.eval) r.eval = { military: 50, strategy: 50, politics: 50, charisma: 50 };
      if (r.loyaltyValue == null) r.loyaltyValue = 50;
      if (r.currentForces == null) r.currentForces = 0;
    }
    require('../modules/diplomacy').ensure(gameData);
    require('../modules/military').ensure(gameData);
    this.data = gameData;
    this.phase = GamePhase.POLITICS;
    this.mapMode = MapMode.FACTION;
    this.localProvinceId = null;
    this.log = [`${gameData.currentYear}年${gameData.currentMonth}月 — ${gameData.scenarioName}，評定間開始`];
    return this.snapshot();
  }
  backToMainMenu() {
    this.data = null; this.phase = GamePhase.MAIN_MENU; this.localProvinceId = null;
    return { phase: this.phase };
  }

  // 地圖模式循環切換（FR-CORE-007）
  switchMapMode() {
    const i = MAP_MODE_ORDER.indexOf(this.mapMode);
    this.mapMode = MAP_MODE_ORDER[(i + 1) % MAP_MODE_ORDER.length];
    return this.mapMode;
  }
  enterLocalMap(provinceId) {
    if (!this.data || !this.data.provinces.some(p => p.id === provinceId)) return null;
    this.localProvinceId = provinceId;
    return this.provinceDetail(provinceId);
  }
  exitLocalMap() { this.localProvinceId = null; }

  faction(id) { return this.data.factions.find(f => f.id === id) || null; }
  retainerName(id) {
    const r = this.data.retainers.find(r => r.id === id);
    return r ? r.name : '—';
  }

  // 全國地圖：依目前模式回傳每令制國的顯示色與標示（FR-CORE-007/009）
  mapView() {
    const player = this.faction(this.data.playerFactionId);
    const provinces = this.data.provinces.map(p => {
      const owner = this.faction(p.factionId);
      let color, badge;
      if (this.mapMode === MapMode.DIPLOMACY) {
        const rel = p.factionId === player.id ? 'neutral' : require('../modules/diplomacy').statusFor(this.data, p.factionId);
        color = p.factionId === player.id ? player.color : DIPLOMACY_COLOR[rel];
        badge = p.factionId === player.id ? '自家領' : DIPLOMACY_LABEL[rel];
      } else if (this.mapMode === MapMode.TERRITORY) {
        color = owner.color;
        badge = `知行：${this.retainerName(p.holderId)}`;
      } else {
        color = owner.color;
        badge = `⚑ ${owner.crest}`;
      }
      return { id: p.id, name: p.name, factionId: p.factionId, factionName: owner.name,
        color, badge };
    });
    const armies = require('../modules/military').ensure(this.data).units
      .filter(a => (a.troops || 0) > 0 && a.status !== '撤退' && a.provinceId)
      .map(a => {
      const own = a.factionId === this.data.playerFactionId;
      if (own || a.scouted) {
        return { id: a.id, rumor: false, provinceId: a.provinceId,
          label: `⚑ ${this.retainerName(a.commanderId)} 軍 ${a.troops} 人${a.direction ? '（' + a.direction + '）' : ''}` };
      }
      return { id: a.id, rumor: true, provinceId: a.provinceId, label: '謠言：似有大軍集結（未偵查）' };
    });
    return { mode: this.mapMode, modeLabel: MAP_MODE_LABEL[this.mapMode], provinces, armies };
  }

  // 地方地圖：城與郡詳情（FR-CORE-008）
  provinceDetail(provinceId) {
    const p = this.data.provinces.find(p => p.id === provinceId);
    if (!p) return null;
    const owner = this.faction(p.factionId);
    const own = p.factionId === this.data.playerFactionId;
    const grade = v => v >= 80 ? '豐饒' : v >= 50 ? '普通' : v >= 20 ? '貧瘠' : '荒蕪';
    const levelLabel = l => l >= 3 ? '堅城' : l === 2 ? '中城' : '小城';
    return { id: p.id, name: p.name, factionName: owner.name, holderName: this.retainerName(p.holderId),
      castles: p.castles.map(c => ({ id: c.id, name: c.name, levelLabel: own ? levelLabel(c.level || 1) : '不明',
        lordName: this.retainerName(c.assignedRetainerId),
        districts: c.districts.map(d => own ? {
          name: d.name, type: d.type, outputLabel: grade(d.output || 0),
          garrisonLabel: `${d.garrison || 0} 人`, daikanName: d.daikanId ? this.retainerName(d.daikanId) : '（無代官）',
          holderName: d.holderId ? this.retainerName(d.holderId) : '—',
          facilitiesLabel: (d.facilities || []).join('、') || '—',
        } : {
          name: d.name, type: d.type, outputLabel: '不明', garrisonLabel: '不明',
          daikanName: d.daikanId ? this.retainerName(d.daikanId) : '（無代官）',
          holderName: '不明', facilitiesLabel: '不明',
        }) })) };
  }

  // 回合結束（SRS §2.3 流程）：各結算步驟委派子系統，未實作步驟明記於 log，不假裝結算
  endTurn(hooks) {
    if (!this.data) throw new Error('尚未開始遊戲');
    const steps = [];
    const run = (label, fn) => {
      const r = fn ? fn() : notImplemented(label, 'end_turn');
      steps.push({ step: label, implemented: !!(r && r.implemented), message: (r && r.message) || '' });
    };
    this.phase = GamePhase.TURN_END;
    run('事件結算', hooks && hooks.events);
    run('收入結算', hooks && hooks.collectAll);
    run('評議觸發檢查', hooks && hooks.councilCheck);
    run('情報階段', hooks && hooks.intelligence);
    run('軍事結算', hooks && hooks.military);
    // 時間推進：一回合＝一個月
    this.data.currentTurn += 1;
    this.data.currentMonth += 1;
    if (this.data.currentMonth > 12) { this.data.currentMonth = 1; this.data.currentYear += 1; }
    this.phase = GamePhase.POLITICS;
    const msg = `${this.data.currentYear}年${this.data.currentMonth}月 — 第 ${this.data.currentTurn} 回合，評定間開始`;
    this.log.push(msg);
    return { steps, snapshot: this.snapshot() };
  }

  snapshot() {
    if (!this.data) return { phase: this.phase, phaseLabel: PHASE_LABEL[this.phase], inGame: false };
    const player = this.faction(this.data.playerFactionId);
    return {
      inGame: true, phase: this.phase, phaseLabel: PHASE_LABEL[this.phase],
      turn: this.data.currentTurn, year: this.data.currentYear, month: this.data.currentMonth,
      scenarioName: this.data.scenarioName,
      playerFaction: { id: player.id, name: player.name, gold: player.gold, militarySupply: player.militarySupply },
      mapMode: this.mapMode, mapModeLabel: MAP_MODE_LABEL[this.mapMode],
      localProvinceId: this.localProvinceId,
      log: this.log.slice(-20),
    };
  }
}

module.exports = { GamePhase, PHASE_LABEL, MapMode, MAP_MODE_ORDER, MAP_MODE_LABEL,
  DIPLOMACY_COLOR, DIPLOMACY_LABEL, COMMAND_BAR, POLITICS_MENU, notImplemented, GameState };
