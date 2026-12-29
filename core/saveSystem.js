'use strict';
// 存讀檔系統（FR-CORE-010/011/012 的 web 版）：10 個玩家槽位＋1 個自動存檔槽，
// JSON 檔存於 saves/（可由 SAVE_DIR 環境變數覆寫，測試用 tmp 目錄）。
const fs = require('fs');
const path = require('path');
const { buildScenario } = require('./scenario');

const MAX_SLOTS = 10;
const AUTO_SLOT = 0;

class SaveSystem {
  constructor(saveDir) {
    this.saveDir = saveDir || process.env.SAVE_DIR || path.join(__dirname, '..', 'saves');
    fs.mkdirSync(this.saveDir, { recursive: true });
  }
  slotPath(slot) {
    if (!Number.isInteger(slot) || slot < AUTO_SLOT || slot > MAX_SLOTS) {
      throw new Error(`存檔槽位須為 0（自動）至 ${MAX_SLOTS}`);
    }
    return path.join(this.saveDir, slot === AUTO_SLOT ? 'auto.json' : `slot_${slot}.json`);
  }
  initNewGame() { return buildScenario(); }

  saveGame(slot, gameData, name) {
    const payload = {
      slot, name: name || `${gameData.currentYear}年${gameData.currentMonth}月`,
      savedAt: new Date().toISOString(), gameData,
    };
    fs.writeFileSync(this.slotPath(slot), JSON.stringify(payload, null, 2), 'utf8');
    return this.slotInfo(slot);
  }
  autoSave(gameData) { return this.saveGame(AUTO_SLOT, gameData, '自動存檔'); }

  loadGame(slot) {
    const p = this.slotPath(slot);
    if (!fs.existsSync(p)) return null;
    const payload = JSON.parse(fs.readFileSync(p, 'utf8'));
    return payload.gameData || null;
  }
  deleteSlot(slot) {
    const p = this.slotPath(slot);
    if (!fs.existsSync(p)) return false;
    fs.unlinkSync(p);
    return true;
  }
  slotInfo(slot) {
    const p = this.slotPath(slot);
    if (!fs.existsSync(p)) {
      return { slot, empty: true, name: null, year: null, month: null, faction: null, thumbnail: null };
    }
    const payload = JSON.parse(fs.readFileSync(p, 'utf8'));
    const g = payload.gameData;
    const faction = g.factions.find(f => f.id === g.playerFactionId);
    return { slot, empty: false, name: payload.name, year: g.currentYear, month: g.currentMonth,
      turn: g.currentTurn, faction: faction ? faction.name : null,
      thumbnail: null, // 縮圖：web 版尚未實作
      savedAt: payload.savedAt };
  }
  listSlots() {
    const slots = [];
    for (let s = 1; s <= MAX_SLOTS; s++) slots.push(this.slotInfo(s));
    return { auto: this.slotInfo(AUTO_SLOT), slots };
  }
}

module.exports = { SaveSystem, MAX_SLOTS, AUTO_SLOT };
