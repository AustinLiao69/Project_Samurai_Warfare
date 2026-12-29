# 《戰國三代記》(Sengoku Sandai-ki) — 專案說明

## 專案概述

《戰國三代記》是一款以日本戰國時代為背景的深度策略模擬遊戲（PC）：
深度的封建社會模擬、家臣團內部政治（忠誠、派系、叛變風險）、
令制國 → 城 → 郡多層級領地管理、城兵與農兵區分的軍事系統。

- **正式版**：Godot 4.x + GDScript（`src/` 為預留）
- **規格權威**：`00.Documentation/0030.SPECs/0000.Product_SPEC.md` 與各模組規格
  （0001–0011）、`10. Development documents/1010.SRS/`（SRS_0002–SRS_0011）。
  不採用 MVP／階段計畫分法，開發直接以規格模組分 feature branch。
- **Product Owner**：AustinLiao69

## 目錄結構

```
00.Documentation/
├── 0.對話/                    # 任務往來與回饋紀錄（YYYYMMDD.主題.md）
├── 0030.SPECs/                # 0000.Product_SPEC ~ 0011.武將評價模組
├── 0040.Project documents/    # PM001、PM003、PM004、PM009、武將名單、User story
├── 0070.Reviews/              # 審查報告
├── 0080.Reports/              # 報告
└── 0090.Miscellaneous/
10. Development documents/1010.SRS/   # GDScript 介面規格（SRS_0002~SRS_0011）
80.Character potrait/                 # 角色設計與立繪 prompt（0101~0116）
81.Prompt_Character/                  # 角色生成 prompt
.claude/                              # Claude Code Game Studios：72 skills + agents
.agents/skills/                       # Matt Pocock skills 27 + UI design skills 3
design/  docs/  production/           # 框架配套文件
src/                                  # Godot 正式版預留
replit.md                             # Replit 專案狀態與工作規則
SeniorPM.md                           # 每次任務 SOP（工作日誌、規格、對話紀錄）
9999.工作日誌.csv                      # 所有工作記錄
```

## Branch 流程

- `main`：正式版（目前為舊文件版，整理完成後才更新）
- `dev`：開發主線
- `MVP`：2026-05-01 的歷史快照，保留不動
- 需求一律開新 branch（六碼數字 + `bugfix`/`feature`/`tweak` + 簡述），
  以規格模組為單位分工；測試完成後開 PR 併入 `dev`；
  `dev` 驗收後才併 `main`，publish 須明說。

## Skills

開發時運用 `.agents/skills/` 的 Matt Pocock skills（規劃 grill-me／to-spec、
實作 implement、測試 tdd、檢查 code-review、查 bug diagnosing-bugs）與
UI design skills（frontend-design、ui-ux-pro-max、impeccable 安全版），
詳見 `00.Documentation/0040.Project documents/PM009.Skills使用指南.md`。
`.claude/` 的遊戲開發框架 skills 與上述並存。
