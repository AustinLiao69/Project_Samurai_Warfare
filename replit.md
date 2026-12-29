# 《戰國三代記》(Sengoku Sandai-ki)

**Product Owner**: AustinLiao69
**目標**: 戰國時代單人策略模擬遊戲，最終以 Godot 4.x + GDScript 開發

---

## 當前狀態

- 文件完備（PM001–PM004、PM006–PM009、SRS_0002–SRS_0011、SPEC 0000–0011）
- MVP Webapp 互動原型：Python + Flask，運行於 Port 5000
- Webapp 路徑：`00.Documentation/0050.MVP/webapp/app.py`
- 啟動指令：`python3 '00.Documentation/0050.MVP/webapp/app.py'`
- Godot 正式版尚未開始，`src/` 為預留

## Branch

- `main`：正式版（舊文件版，整理完成後才更新，未經明說不動、不 publish）
- `dev`：開發主線（2026-12-29 自 `MVP` 建立，`bd0a72f2`）
- `MVP`：2026-05-01 MVP 快照，保留不動
- `doc-review`：2026-04-30 文件審查線（`ce25b067`），與 MVP 關係待查
- 需求開新 branch（六碼數字 + bugfix/feature/tweak + 簡述），PR 併 `dev`

---

## 目錄結構

```
00.Documentation/
├── 0.對話/                    ← 任務往來（YYYYMMDD.主題.md）
├── 0030.SPECs/                ← 0000.Product_SPEC ~ 0011.武將評價模組
├── 0040.Project documents/    ← PM001~PM004、PM009、武將名單、User story
├── 0050.MVP/                  ← PM006~PM008 + webapp/（Flask 原型）
├── 0070.Reviews/  0080.Reports/  0090.Miscellaneous/
10. Development documents/1010.SRS/   ← SRS_0002~SRS_0011（GDScript 介面規格）
70.CCGS Skill Testing Framework/      ← 框架測試工具（optional，可移除）
80.Character potrait/  81.Prompt_Character/
.claude/                              ← Claude Code Game Studios（72 skills）
.agents/skills/                       ← Matt Pocock 27 + UI design 3
design/  docs/  production/  src/（Godot 預留）
9999.工作日誌.csv                      ← 所有工作記錄
```

---

## MVP Webapp 互動功能（PM006 對應）

| Use Case | 功能 |
|---------|------|
| UC-004 | 結束回合：資源結算、月份推進、設施完工 |
| UC-010 | 點擊郡點 → 詳情 Modal |
| UC-011 | 設施升級（扣金、建設計時） |
| UC-012 | 年貢率拉桿（10-60%，即時預估） |
| UC-022 | 攻郡野戰（選武將、公式結算、戰報） |

另有家臣任命（城主/代官）、升遷、家臣團方針、郡顯示於地圖。

---

## 重要規格

- **武將四面向**：軍事 / 智謀 / 政治 / 魅力（玩家僅見文字評語，不見數值）
- **忠誠度**：唯一忠誠指標，6 個等級（臣服如山→潛在叛徒）
- **MVP 範圍**：Phase 1–3，2 勢力（織田 vs 今川），4 城，8 郡
- **正式版**：Godot 4.x + GDScript，webapp 僅為視覺原型

---

## 工作規則

- 每次任務完成後依 `SeniorPM.md` SOP：更新 `9999.工作日誌.csv`、
  視需要更新 PM006 規格、在 `00.Documentation/0.對話/` 記錄對話。
- 開發運用 `.agents/skills/` 的 Matt Pocock skills 與 UI design skills，
  見 `00.Documentation/0040.Project documents/PM009.Skills使用指南.md`。
- GitHub 操作用 GitHub MCP；Replit Agent 只做 web／DB 操作，不寫 code。
