# 《戰國三代記》(Sengoku Sandai-ki) — 專案說明

## 專案概述

《戰國三代記》是一款以日本戰國時代為背景的深度策略模擬遊戲（PC）：
深度的封建社會模擬、家臣團內部政治（忠誠、派系、叛變風險）、
令制國 → 城 → 郡多層級領地管理、城兵與農兵區分的軍事系統。

- **正式版**：Godot 4.x + GDScript（尚未開始，`src/` 為預留）
- **目前可玩**：Python + Flask MVP webapp 互動原型（織田 vs 今川、4 城 8 郡）
- **Product Owner**：AustinLiao69

## MVP Webapp 啟動

```bash
python3 '00.Documentation/0050.MVP/webapp/app.py'   # Port 5000
```

主要功能（對應 `00.Documentation/0050.MVP/PM006.MVP_SRS.md`）：
結束回合結算、郡詳情、設施升級、年貢率調整、攻郡野戰、家臣任命與升遷。

## 目錄結構

```
00.Documentation/
├── 0.對話/                    # 任務往來與回饋紀錄（YYYYMMDD.主題.md）
├── 0030.SPECs/                # 0000.Product_SPEC ~ 0011.武將評價模組
├── 0040.Project documents/    # PM001~PM004、PM009、武將名單、User story
├── 0050.MVP/                  # PM006~PM008 + webapp/（Flask 原型）
├── 0070.Reviews/              # 審查報告
├── 0080.Reports/              # 報告
└── 0090.Miscellaneous/
10. Development documents/1010.SRS/   # GDScript 介面規格（SRS_0002~SRS_0011）
70.CCGS Skill Testing Framework/      # Claude Code Game Studios 框架測試工具（optional）
80.Character potrait/                 # 角色設計與立繪 prompt（0101~0116）
81.Prompt_Character/                  # 角色生成 prompt
.claude/                              # Claude Code Game Studios：72 skills + agents
.agents/skills/                       # Matt Pocock skills 27 + UI design skills 3
design/  docs/  production/           # 框架配套文件
src/                                  # Godot 正式版預留（尚未開始）
main.py                               # 部署入口（gunicorn main:app）
replit.md                             # Replit 專案狀態與工作規則
SeniorPM.md                           # 每次任務 SOP（工作日誌、規格、對話紀錄）
9999.工作日誌.csv                      # 所有工作記錄
```

## Branch 流程

- `main`：正式版（目前為舊文件版，整理完成後才更新）
- `dev`：開發主線（2026-12-29 自 `MVP` 建立）
- `MVP`：2026-05-01 的 MVP 快照，保留不動
- 需求一律開新 branch（六碼數字 + `bugfix`/`feature`/`tweak` + 簡述），
  測試完成後開 PR 併入 `dev`；`dev` 驗收後才併 `main`，publish 須明說。

## Skills

開發時運用 `.agents/skills/` 的 Matt Pocock skills（規劃 grill-me／to-spec、
實作 implement、測試 tdd、檢查 code-review、查 bug diagnosing-bugs）與
UI design skills（frontend-design、ui-ux-pro-max、impeccable 安全版），
詳見 `00.Documentation/0040.Project documents/PM009.Skills使用指南.md`。
`.claude/` 的遊戲開發框架 skills 與上述並存。
