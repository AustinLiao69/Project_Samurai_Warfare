'use strict';
// 評議模組介面 stub（對應 0007 評議模組，尚未實作）：政務「評定會議」、回合評議觸發檢查。
const { notImplemented } = require('../core/gameState');
const LABEL = '評議（0007）';
module.exports = {
  label: LABEL, implemented: false,
  openCouncil(gameData, topic) { return notImplemented(LABEL, 'open_council'); },
  checkAutoTrigger(gameData) { return notImplemented(LABEL, 'check_auto_trigger'); },
};
