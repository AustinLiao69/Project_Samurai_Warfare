# 《戰國三代記》(Sengoku Sandai-ki)

**Product Owner**: AustinLiao69
**目標**: 戰國時代單人策略模擬遊戲，以 Godot 4.x + GDScript 開發

---

## 當前狀態

- 規格權威：`00.Documentation/0030.SPECs/0000.Product_SPEC.md`、模組規格
  0001–0011、`10. Development documents/1010.SRS/`（SRS_0002–SRS_0011）
- 不採用 MVP／階段計畫分法，開發直接以規格模組分 feature branch
- Godot 正式版尚未開始，`src/` 為預留；目前無可執行遊戲程式

## Branch

- `main`：正式版（舊文件版，整理完成後才更新，未經明說不動、不 publish）
- `dev`：開發主線
- `MVP`：2026-05-01 歷史快照，保留不動
- 需求開新 branch（六碼數字 + bugfix/feature/tweak + 簡述），PR 併 `dev`

---

## 目錄結構

```
00.Documentation/
├── 0.對話/                    ← 任務往來（YYYYMMDD.主題.md）
├── 0030.SPECs/                ← 0000.Product_SPEC ~ 0011.武將評價模組
├── 0040.Project documents/    ← PM001、PM003、PM004、PM009、武將名單、User story
├── 0070.Reviews/  0080.Reports/  0090.Miscellaneous/
10. Development documents/1010.SRS/   ← SRS_0002~SRS_0011（GDScript 介面規格）
80.Character potrait/  81.Prompt_Character/
.claude/                              ← Claude Code Game Studios（72 skills）
.agents/skills/                       ← Matt Pocock 27 + UI design 3
design/  docs/  production/  src/（Godot 預留）
9999.工作日誌.csv                      ← 所有工作記錄
```

---

## 重要規格

- **武將四面向**：軍事 / 智謀 / 政治 / 魅力（玩家僅見文字評語，不見數值）
- **忠誠度**：唯一忠誠指標，6 個等級（臣服如山→潛在叛徒）
- **正式版**：Godot 4.x + GDScript

---

## 工作規則

- 每次任務完成後依 `SeniorPM.md` SOP：更新 `9999.工作日誌.csv`、
  視需要更新規格書、在 `00.Documentation/0.對話/` 記錄對話。
- 開發運用 `.agents/skills/` 的 Matt Pocock skills 與 UI design skills，
  見 `00.Documentation/0040.Project documents/PM009.Skills使用指南.md`。
- GitHub 操作用 GitHub MCP；Replit Agent 只做 web／DB 操作，不寫 code。
