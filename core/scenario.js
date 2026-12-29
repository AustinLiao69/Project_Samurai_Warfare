'use strict';
// 初始劇本骨架：永祿三年（1560）桶狹間前夕，織田 vs 今川。
// 依 0002.核心系統 / SRS_0002 資料模型（令制國 → 城 → 郡）。
// 注意：這是骨架資料——勢力、令制國、城、郡與少數代表性家臣，
// 完整武將名單與數值平衡待各模組（0003 家臣團、0005 領國、0011 武將評價）實作時補齊。

const SCENARIO_ID = 'scenario_1560_okehazama';

function district(id, name, type, output, garrison, loyalty, facilities) {
  return { id, name, type, output, garrison, loyalty, facilities: facilities || [] };
}
function castle(id, name, level, lordId, districts) {
  return { id, name, level, assignedRetainerId: lordId, districts };
}
function province(id, name, factionId, holderId, castles) {
  return { id, name, type: '令制國', factionId, holderId, castles };
}
function retainer(id, name, factionId, rank, lineage, loyalty, evalScores) {
  // evalScores 為內部四面向數值（軍事/智謀/政治/魅力），玩家只見文字評語（0011 定義，尚未實作）
  return { id, name, factionId, rank, lineage, loyaltyValue: loyalty, superiorId: null, eval: evalScores };
}

function buildScenario() {
  const factions = [
    { id: 'oda', name: '織田家', daimyoId: 'oda_nobunaga', color: '#b03a2e', crest: '織田木瓜',
      gold: 3000, militarySupply: 2000, diplomacy: { imagawa: 'hostile', saito: 'hostile' } },
    { id: 'imagawa', name: '今川家', daimyoId: 'imagawa_yoshimoto', color: '#2e5a88', crest: '今川二引兩',
      gold: 8000, militarySupply: 6000, diplomacy: { oda: 'hostile' } },
    { id: 'saito', name: '齋藤家', daimyoId: 'saito_yoshitatsu', color: '#4a7a3a', crest: '齋藤二頭波',
      gold: 4000, militarySupply: 3000, diplomacy: { oda: 'hostile' } },
  ];

  const provinces = [
    province('owari', '尾張', 'oda', 'oda_nobunaga', [
      castle('kiyosu', '清洲城', 2, 'oda_nobunaga', [
        district('owari_aitchi', '愛知郡', '農業', 120, 300, 70, ['水田']),
        district('owari_kaito', '海東郡', '商業', 150, 200, 65, ['市場']),
        district('owari_niwa', '丹羽郡', '農業', 100, 250, 60, []),
      ]),
      castle('nagoya', '那古野城', 1, 'oda_nobuhide_legacy', [
        district('owari_chita', '知多郡', '商業', 110, 150, 55, ['港']),
      ]),
    ]),
    province('suruga', '駿河', 'imagawa', 'imagawa_yoshimoto', [
      castle('sumpu', '駿府城', 3, 'imagawa_yoshimoto', [
        district('suruga_abe', '安倍郡', '商業', 180, 500, 80, ['市場', '城下町']),
        district('suruga_udo', '有渡郡', '農業', 130, 300, 75, ['水田']),
      ]),
    ]),
    province('totomi', '遠江', 'imagawa', 'imagawa_yoshimoto', [
      castle('hamamatsu', '引間城', 1, 'iio_tsuranari', [
        district('totomi_hamana', '濱名郡', '農業', 120, 250, 60, []),
        district('totomi_toyoda', '豐田郡', '農業', 100, 200, 58, []),
      ]),
    ]),
    province('mikawa', '三河', 'imagawa', 'matsudaira_motoyasu', [
      castle('okazaki', '岡崎城', 1, 'matsudaira_motoyasu', [
        district('mikawa_nukata', '額田郡', '農業', 90, 200, 50, []),
        district('mikawa_kamo', '加茂郡', '軍事', 70, 300, 45, ['砦']),
      ]),
    ]),
    province('mino', '美濃', 'saito', 'saito_yoshitatsu', [
      castle('inabayama', '稻葉山城', 2, 'saito_yoshitatsu', [
        district('mino_atsumi', '厚見郡', '農業', 130, 350, 62, ['水田']),
        district('mino_mugi', '武儀郡', '軍事', 80, 300, 55, []),
      ]),
    ]),
  ];

  const retainers = [
    retainer('oda_nobunaga', '織田信長', 'oda', '大名', '一門', 100, { military: 92, strategy: 90, politics: 85, charisma: 95 }),
    retainer('shibata_katsuie', '柴田勝家', 'oda', '家老', '譜代', 85, { military: 90, strategy: 60, politics: 55, charisma: 70 }),
    retainer('niwa_nagahide', '丹羽長秀', 'oda', '部將', '譜代', 90, { military: 70, strategy: 75, politics: 88, charisma: 75 }),
    retainer('kinoshita_tokichiro', '木下藤吉郎', 'oda', '組頭', '外樣', 80, { military: 65, strategy: 85, politics: 80, charisma: 90 }),
    retainer('imagawa_yoshimoto', '今川義元', 'imagawa', '大名', '一門', 100, { military: 70, strategy: 75, politics: 88, charisma: 80 }),
    retainer('matsudaira_motoyasu', '松平元康', 'imagawa', '部將', '外樣', 40, { military: 78, strategy: 88, politics: 90, charisma: 85 }),
    retainer('iio_tsuranari', '飯尾連龍', 'imagawa', '部將', '譜代', 65, { military: 72, strategy: 60, politics: 58, charisma: 60 }),
    retainer('saito_yoshitatsu', '齋藤義龍', 'saito', '大名', '一門', 100, { military: 75, strategy: 70, politics: 65, charisma: 60 }),
  ];

  return {
    schemaVersion: 1,
    scenarioId: SCENARIO_ID,
    scenarioName: '永祿三年・桶狹間前夕',
    currentTurn: 1,
    currentYear: 1560,
    currentMonth: 5,
    playerFactionId: 'oda',
    factions,
    provinces,
    retainers,
    armies: [
      // 己方軍勢完整顯示；敵方未偵查時只顯示謠言標示（FR-CORE-009）
      { id: 'army_oda_main', factionId: 'oda', commanderId: 'oda_nobunaga', troops: 2000, provinceId: 'owari', direction: null, scouted: true },
      { id: 'army_imagawa_main', factionId: 'imagawa', commanderId: 'imagawa_yoshimoto', troops: 25000, provinceId: 'suruga', direction: '西進', scouted: false },
    ],
    titles: [],          // 稱號一覽：解鎖規則待設計，目前無已解鎖稱號
    customRetainers: [], // 自創武將（FR-CORE-001）
    gameFlags: {},
  };
}

module.exports = { SCENARIO_ID, buildScenario };
