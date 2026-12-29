'use strict';
// 家臣團模組介面 stub（對應 0003 家臣團模組，尚未實作）
// 介面簽名照 SRS_0002 §2.2/§3.3：政務「任命官職」「家臣管理」、命令列「武將情報」。
const { notImplemented } = require('../core/gameState');
const LABEL = '家臣團（0003）';
module.exports = {
  label: LABEL, implemented: false,
  assignRole(gameData, retainerId, role) { return notImplemented(LABEL, 'assign_role'); },
  manageRetainers(gameData, action, params) { return notImplemented(LABEL, 'manage_retainers'); },
  rewardRetainer(gameData, retainerId, rewardType) { return notImplemented(LABEL, 'reward_retainer'); },
  // 武將情報唯讀清單：回傳骨架資料中的家臣（不含內部評價數值，文字評語待 0011）
  getAll(gameData) {
    return gameData.retainers
      .filter(r => r.factionId === gameData.playerFactionId)
      .map(r => ({ id: r.id, name: r.name, rank: r.rank, lineage: r.lineage,
        evaluation: '（文字評語待 0011 武將評價模組）' }));
  },
};
