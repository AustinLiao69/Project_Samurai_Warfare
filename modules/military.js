'use strict';
// 戰爭軍備模組介面 stub（對應 0006 戰爭軍備模組，尚未實作）：政務「召集農民兵」、出兵指令。
const { notImplemented } = require('../core/gameState');
const LABEL = '戰爭軍備（0006）';
module.exports = {
  label: LABEL, implemented: false,
  recruitPeasants(gameData, districtId) { return notImplemented(LABEL, 'recruit_peasants'); },
};
