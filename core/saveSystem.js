'use strict';
// 存讀檔系統（FR-CORE-010/011/012 的 web 版）：10 個玩家槽位＋1 個自動存檔槽。
// 後端（比照 repeat）：有 DATABASE_URL → Postgres（dev 用 development DB、
// 正式區 publish 用 production DB，兩者分開，見 core/db.js 護欄）；
// 無 DATABASE_URL 且為 dev 環境 → fallback 本機 JSON 檔 saves/（本機測試用，明標 fallback）；
// 正式區無 DATABASE_URL → 直接報錯，不 fallback。
// 介面全 async：saveGame / autoSave / loadGame / deleteSlot / slotInfo / listSlots。
const fs = require('fs');
const path = require('path');
const { buildScenario } = require('./scenario');
const { resolveBackend, getPool, migrate } = require('./db');

const MAX_SLOTS = 10;
const AUTO_SLOT = 0;

function factionName(gameData) {
  const f = (gameData.factions || []).find(x => x.id === gameData.playerFactionId);
  return f ? f.name : null;
}
function emptyInfo(slot) {
  return { slot, empty: true, name: null, year: null, month: null, faction: null, thumbnail: null };
}
function infoFrom(slot, name, gameData, savedAt) {
  return { slot, empty: false, name, year: gameData.currentYear, month: gameData.currentMonth,
    turn: gameData.currentTurn, faction: factionName(gameData),
    thumbnail: null, // 縮圖：web 版尚未實作
    savedAt };
}

class SaveSystem {
  // options: { saveDir, env }；傳字串視為 saveDir（舊呼叫相容）。
  // 明確指定 saveDir → 本機檔案後端（測試用）；否則依環境變數決定後端。
  constructor(options) {
    if (typeof options === 'string') options = { saveDir: options };
    options = options || {};
    this.env = options.env || process.env;
    if (options.saveDir) {
      this.backend = 'file';
      this.environment = 'dev';
      this.saveDir = options.saveDir;
    } else {
      const resolved = resolveBackend(this.env); // 正式區無 DATABASE_URL 在此報錯
      this.backend = resolved.backend;
      this.environment = resolved.environment;
      this.saveDir = this.env.SAVE_DIR || path.join(__dirname, '..', 'saves');
    }
    if (this.backend === 'file') fs.mkdirSync(this.saveDir, { recursive: true });
    this._ready = null; // Postgres migration（含環境護欄）只跑一次
  }

  // 啟動時呼叫：Postgres 後端跑 migration＋護欄；檔案後端 no-op。回傳後端資訊。
  async init() {
    if (this.backend === 'postgres') await this._ensureDb();
    return { backend: this.backend, environment: this.environment };
  }
  _ensureDb() {
    if (!this._ready) {
      this._ready = migrate(getPool(this.env), this.environment)
        .catch(err => { this._ready = null; throw err; });
    }
    return this._ready;
  }

  checkSlot(slot) {
    if (!Number.isInteger(slot) || slot < AUTO_SLOT || slot > MAX_SLOTS) {
      throw new Error(`存檔槽位須為 0（自動）至 ${MAX_SLOTS}`);
    }
  }
  slotPath(slot) {
    this.checkSlot(slot);
    return path.join(this.saveDir, slot === AUTO_SLOT ? 'auto.json' : `slot_${slot}.json`);
  }
  initNewGame(factionId) { return buildScenario(factionId); }

  async saveGame(slot, gameData, name) {
    this.checkSlot(slot);
    const saveName = name || `${gameData.currentYear}年${gameData.currentMonth}月`;
    if (this.backend === 'postgres') {
      await this._ensureDb(); // 護欄：環境不符在此拒絕，不會寫入
      const { rows } = await getPool(this.env).query(
        `INSERT INTO save_slots (slot, name, year, month, faction, game_data, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, now())
         ON CONFLICT (slot) DO UPDATE SET name = EXCLUDED.name, year = EXCLUDED.year,
           month = EXCLUDED.month, faction = EXCLUDED.faction,
           game_data = EXCLUDED.game_data, updated_at = now()
         RETURNING updated_at`,
        [slot, saveName, gameData.currentYear, gameData.currentMonth,
         factionName(gameData), JSON.stringify(gameData)]);
      return infoFrom(slot, saveName, gameData, rows[0].updated_at.toISOString());
    }
    // fallback：本機 JSON 檔（僅 dev 無 DATABASE_URL 或測試指定 saveDir 時）
    const payload = { slot, name: saveName, savedAt: new Date().toISOString(), gameData };
    fs.writeFileSync(this.slotPath(slot), JSON.stringify(payload, null, 2), 'utf8');
    return infoFrom(slot, saveName, gameData, payload.savedAt);
  }
  async autoSave(gameData) { return this.saveGame(AUTO_SLOT, gameData, '自動存檔'); }

  async loadGame(slot) {
    this.checkSlot(slot);
    if (this.backend === 'postgres') {
      await this._ensureDb();
      const { rows } = await getPool(this.env).query(
        'SELECT game_data FROM save_slots WHERE slot = $1', [slot]);
      return rows.length ? rows[0].game_data : null;
    }
    const p = this.slotPath(slot);
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, 'utf8')).gameData || null;
  }

  async deleteSlot(slot) {
    this.checkSlot(slot);
    if (this.backend === 'postgres') {
      await this._ensureDb();
      const r = await getPool(this.env).query('DELETE FROM save_slots WHERE slot = $1', [slot]);
      return r.rowCount > 0;
    }
    const p = this.slotPath(slot);
    if (!fs.existsSync(p)) return false;
    fs.unlinkSync(p);
    return true;
  }

  async slotInfo(slot) {
    this.checkSlot(slot);
    if (this.backend === 'postgres') {
      await this._ensureDb();
      const { rows } = await getPool(this.env).query(
        'SELECT name, game_data, updated_at FROM save_slots WHERE slot = $1', [slot]);
      if (!rows.length) return emptyInfo(slot);
      return infoFrom(slot, rows[0].name, rows[0].game_data, rows[0].updated_at.toISOString());
    }
    const p = this.slotPath(slot);
    if (!fs.existsSync(p)) return emptyInfo(slot);
    const payload = JSON.parse(fs.readFileSync(p, 'utf8'));
    return infoFrom(slot, payload.name, payload.gameData, payload.savedAt);
  }

  async listSlots() {
    if (this.backend === 'postgres') {
      await this._ensureDb();
      const { rows } = await getPool(this.env).query(
        'SELECT slot, name, game_data, updated_at FROM save_slots');
      const bySlot = new Map(rows.map(r => [r.slot,
        infoFrom(r.slot, r.name, r.game_data, r.updated_at.toISOString())]));
      const slots = [];
      for (let s = 1; s <= MAX_SLOTS; s++) slots.push(bySlot.get(s) || emptyInfo(s));
      return { auto: bySlot.get(AUTO_SLOT) || emptyInfo(AUTO_SLOT), slots };
    }
    const slots = [];
    for (let s = 1; s <= MAX_SLOTS; s++) slots.push(await this.slotInfo(s));
    return { auto: await this.slotInfo(AUTO_SLOT), slots };
  }
}

module.exports = { SaveSystem, MAX_SLOTS, AUTO_SLOT };
