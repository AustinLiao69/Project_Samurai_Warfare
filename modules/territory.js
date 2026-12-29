'use strict';
// 領國模組介面 stub（對應 0005 領國模組，尚未實作）
// 政務「治理郡城」「授予知行」、回合「收入結算」。
const { notImplemented } = require('../core/gameState');
const LABEL = '領國（0005）';
module.exports = {
  label: LABEL, implemented: false,
  governDistrict(gameData, districtId, params) { return notImplemented(LABEL, 'govern_district'); },
  grantTerritory(gameData, territoryId, retainerId) { return notImplemented(LABEL, 'grant_territory'); },
  collectAll(gameData) { return notImplemented(LABEL, 'collect_all'); },
};
