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
const FORCE_CAP = { '大名': 5000, '宿老': 4000, '家老': 2000, '屬臣': 600, '直臣': 1000,
  '部將': 1000, '侍大將': 600, '組頭': 200, '浪人': 0 }; // FR-RET-001
function retainer(id, name, factionId, rank, lineage, loyalty, evalScores, superiorId) {
  // evalScores 為內部四面向數值（軍事/智謀/政治/魅力），玩家只見文字評語（0011 定義，尚未實作）
  // superiorId：直屬上司（0003 三層級組織）；大名為 null
  return { id, name, factionId, rank, lineage, loyaltyValue: loyalty,
    superiorId: superiorId || null, currentForces: FORCE_CAP[rank] ?? 0,
    territoryIds: [], eval: evalScores };
}

function buildScenario(playerFactionId) {
  const factions = [
    { id: 'oda', name: '織田家', daimyoId: 'oda_nobunaga', color: '#b03a2e', crest: '織田木瓜',
      gold: 3000, militarySupply: 2000 },
    { id: 'imagawa', name: '今川家', daimyoId: 'imagawa_yoshimoto', color: '#2e5a88', crest: '今川二引兩',
      gold: 8000, militarySupply: 6000 },
    { id: 'saito', name: '齋藤家', daimyoId: 'saito_yoshitatsu', color: '#4a7a3a', crest: '齋藤二頭波',
      gold: 4000, militarySupply: 3000 },
  ];

  const provinces = [
    province('owari', '尾張', 'oda', 'oda_nobunaga', [
      castle('kiyosu', '清洲城', 2, 'oda_nobunaga', [
        district('owari_aitchi', '愛知郡', '農業', 120, 300, 70, ['水田']),
        district('owari_kaito', '海東郡', '商業', 150, 200, 65, ['市場']),
        district('owari_niwa', '丹羽郡', '農業', 100, 250, 60, []),
      ]),
      castle('nagoya', '那古野城', 1, '織田信秀（故）', [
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

  // 家臣骨架（0003）：織田家足以組一級/二級家臣團的人數；完整名單待武將資料補齊，明標骨架。
  const retainers = [
    retainer('oda_nobunaga', '織田信長', 'oda', '大名', '一門', 100, { military: 92, strategy: 90, politics: 85, charisma: 95 }),
    // 一級家臣團：柴田勝家（家老）＋屬臣＋二級團（前田利家部將＋組頭）
    retainer('shibata_katsuie', '柴田勝家', 'oda', '家老', '譜代', 85, { military: 90, strategy: 60, politics: 55, charisma: 70 }, 'oda_nobunaga'),
    retainer('sakuma_nobumori', '佐久間信盛', 'oda', '屬臣', '譜代', 70, { military: 68, strategy: 55, politics: 60, charisma: 55 }, 'shibata_katsuie'),
    retainer('hayashi_hidesada', '林秀貞', 'oda', '屬臣', '譜代', 60, { military: 55, strategy: 65, politics: 70, charisma: 50 }, 'shibata_katsuie'),
    retainer('maeda_toshiie', '前田利家', 'oda', '部將', '譜代', 88, { military: 82, strategy: 60, politics: 62, charisma: 78 }, 'shibata_katsuie'),
    retainer('kinoshita_tokichiro', '木下藤吉郎', 'oda', '組頭', '外樣', 80, { military: 65, strategy: 85, politics: 80, charisma: 90 }, 'maeda_toshiie'),
    retainer('hachisuka_masakatsu', '蜂須賀正勝', 'oda', '組頭', '外樣', 75, { military: 70, strategy: 62, politics: 45, charisma: 60 }, 'maeda_toshiie'),
    // 直臣（可任命為宿老/家老，或由家老任命為屬臣/二級團長）
    retainer('niwa_nagahide', '丹羽長秀', 'oda', '直臣', '譜代', 90, { military: 70, strategy: 75, politics: 88, charisma: 75 }, 'oda_nobunaga'),
    retainer('ikeda_tsuneoki', '池田恆興', 'oda', '直臣', '譜代', 85, { military: 75, strategy: 62, politics: 58, charisma: 68 }, 'oda_nobunaga'),
    retainer('mori_yoshinari', '森可成', 'oda', '直臣', '譜代', 88, { military: 80, strategy: 58, politics: 50, charisma: 65 }, 'oda_nobunaga'),
    retainer('sassa_narimasa', '佐佐成政', 'oda', '直臣', '譜代', 82, { military: 78, strategy: 60, politics: 55, charisma: 62 }, 'oda_nobunaga'),
    retainer('takigawa_kazumasu', '瀧川一益', 'oda', '直臣', '外樣', 78, { military: 76, strategy: 70, politics: 60, charisma: 64 }, 'oda_nobunaga'),
    retainer('murai_sadakatsu', '村井貞勝', 'oda', '直臣', '譜代', 84, { military: 50, strategy: 68, politics: 85, charisma: 60 }, 'oda_nobunaga'),
    retainer('kawajiri_hidetaka', '河尻秀隆', 'oda', '直臣', '譜代', 80, { military: 72, strategy: 55, politics: 52, charisma: 58 }, 'oda_nobunaga'),
    retainer('oda_nobukane', '織田信包', 'oda', '直臣', '一門', 86, { military: 60, strategy: 58, politics: 65, charisma: 66 }, 'oda_nobunaga'),
    retainer('hirate_hirohide', '平手汎秀', 'oda', '直臣', '譜代', 72, { military: 58, strategy: 66, politics: 72, charisma: 55 }, 'oda_nobunaga'),
    retainer('aoyama_yosuke', '青山與三右衛門', 'oda', '直臣', '譜代', 68, { military: 62, strategy: 50, politics: 48, charisma: 52 }, 'oda_nobunaga'),
    retainer('harada_naomasa', '原田直政', 'oda', '直臣', '譜代', 74, { military: 74, strategy: 52, politics: 46, charisma: 56 }, 'oda_nobunaga'),
    retainer('hanawa_naomasa', '塙直政', 'oda', '直臣', '外樣', 70, { military: 71, strategy: 54, politics: 44, charisma: 54 }, 'oda_nobunaga'),
    retainer('imagawa_yoshimoto', '今川義元', 'imagawa', '大名', '一門', 100, { military: 70, strategy: 75, politics: 88, charisma: 80 }),
    retainer('matsudaira_motoyasu', '松平元康', 'imagawa', '直臣', '外樣', 40, { military: 78, strategy: 88, politics: 90, charisma: 85 }, 'imagawa_yoshimoto'),
    retainer('iio_tsuranari', '飯尾連龍', 'imagawa', '直臣', '譜代', 65, { military: 72, strategy: 60, politics: 58, charisma: 60 }, 'imagawa_yoshimoto'),
    retainer('saito_yoshitatsu', '齋藤義龍', 'saito', '大名', '一門', 100, { military: 75, strategy: 70, politics: 65, charisma: 60 }),
  ];

  return {
    schemaVersion: 1,
    scenarioId: SCENARIO_ID,
    scenarioName: '永祿三年・桶狹間前夕',
    currentTurn: 1,
    currentYear: 1560,
    currentMonth: 5,
    playerFactionId: ['oda','imagawa','saito'].includes(playerFactionId) ? playerFactionId : 'oda',
    factions,
    provinces,
    retainers,
    // 軍勢單軌：實際出兵單位即地圖標示來源（0014），敵方未偵查只顯示謠言（FR-CORE-009）
    military: { seq: 0, battles: [], units: [
      { id: 'army_oda_main', kind: '家臣團', factionId: 'oda', commanderId: 'oda_nobunaga', troops: 2000, provinceId: 'owari', direction: null, scouted: true, status: '待命', morale: 80 },
      { id: 'army_imagawa_main', kind: '家臣團', factionId: 'imagawa', commanderId: 'imagawa_yoshimoto', troops: 25000, provinceId: 'suruga', direction: '西進', scouted: false, status: '待命', morale: 80 },
    ] },
    // 外交單軌（0013）：relations 數值＋alliances/marriages，地圖狀態由此衍生
    diplomacy: { relations: Object.fromEntries(factions
        .filter(f => f.id !== (['oda','imagawa','saito'].includes(playerFactionId) ? playerFactionId : 'oda'))
        .map(f => [f.id, (f.id === 'oda' || (['oda','imagawa','saito'].includes(playerFactionId) ? playerFactionId : 'oda') === 'oda') ? 20 : 50])),
      alliances: [], marriages: [] },
    titles: [],          // 稱號一覽：解鎖規則待設計，目前無已解鎖稱號
    customRetainers: [], // 自創武將（FR-CORE-001）
    gameFlags: {},
  };
}

module.exports = { SCENARIO_ID, buildScenario };
