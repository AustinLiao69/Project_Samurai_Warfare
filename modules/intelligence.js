'use strict';
// 情報模組介面 stub（對應 0008 情報模組，尚未實作）：情報查看、回合情報階段。
const { notImplemented } = require('../core/gameState');
const LABEL = '情報（0008）';
module.exports = {
  label: LABEL, implemented: false,
  processMissions(gameData) { return notImplemented(LABEL, 'process_missions'); },
  factionInfo(gameData) {
    return gameData.factions.map(f => ({ id: f.id, name: f.name, crest: f.crest,
      provinces: gameData.provinces.filter(p => p.factionId === f.id).map(p => p.name) }));
  },
  // 朝廷／幕府狀態資料尚未建模（待對應規格），明示未實作
  courtInfo() { return notImplemented(LABEL, 'court_info'); },
  shogunateInfo() { return notImplemented(LABEL, 'shogunate_info'); },
};
