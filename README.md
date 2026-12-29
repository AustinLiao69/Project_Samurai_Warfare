# 《戰國三代記》(Sengoku Sandai-ki) — 專案說明

## 專案概述

《戰國三代記》是一款以日本戰國時代為背景的深度策略模擬遊戲（PC）：
深度的封建社會模擬、家臣團內部政治（忠誠、派系、叛變風險）、
令制國 → 城 → 郡多層級領地管理、城兵與農兵區分的軍事系統。

- **目前載體**：web app（Node.js + Express，比照 repeat 技術棧），
  0002 核心系統已實作（主選單、常駐命令列、政務選單、地圖三模式、存讀檔、回合推進）
- **Godot**：先擱置（`src/` 預留），規格書第 2 章 Godot 技術規格暫不適用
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
10. Development documents/1010.SRS/   # 模組 SRS（SRS_0002~SRS_0011）
80.Character potrait/                 # 角色設計與立繪 prompt（0101~0116）
81.Prompt_Character/                  # 角色生成 prompt
.claude/                              # Claude Code Game Studios：72 skills + agents
.agents/skills/                       # Matt Pocock skills 27 + UI design skills 3
design/  docs/  production/           # 框架配套文件
index.js                              # Express 入口（port 5000）
core/                                 # 核心系統：狀態機、存讀檔、初始劇本
modules/                              # 子系統（家臣團 0003 已實作；領國/評議/戰爭軍備/情報 stub）
public/                               # 前端（原生 HTML/CSS/JS）
tests/                                # node --test 測試
saves/                                # 本機 fallback 存檔 JSON（正式存檔在 Postgres）
src/                                  # Godot 預留（擱置中）
replit.md                             # Replit 專案狀態與工作規則
SeniorPM.md                           # 每次任務 SOP（工作日誌、規格、對話紀錄）
9999.工作日誌.csv                      # 所有工作記錄
```

## 啟動與測試

```bash
npm install
npm start        # http://localhost:5000
npm test         # 全部（UT+SIT）
npm run test:ut  # 單元測試 tests/*.ut.test.js（純邏輯）
npm run test:sit # 整合測試 tests/*.sit.test.js（真 API 流程）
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

## 資料庫（Postgres，dev 與正式區分開）

存檔存 Postgres（比照 repeat，`pg` 套件），程式只讀環境變數 `DATABASE_URL`，
連線字串由 Replit 環境提供、不寫死在程式碼：

- **dev**：Replit development DB（開發時自動注入 `DATABASE_URL`）
- **正式區**：publish 後 Replit production DB，與 dev 完全分開、互不影響
- 環境判定：`NODE_ENV=production` 或 `REPLIT_DEPLOYMENT=1` 為正式區，其餘 dev
- 護欄：DB 的 `meta.environment` 記錄首次連線環境，之後環境不符（dev 程式連到
  正式 DB 或反之）拒絕寫入並報錯，防止混用
- 啟動時自動 migration 建表（`save_slots`、`meta`），idempotent 可重跑
- 無 `DATABASE_URL` 時：dev fallback 本機 JSON 檔 `saves/`（本機測試用）；
  正式區直接報錯不 fallback，避免正式資料寫錯地方
- 0004 封建權謀：已實作（累積 branch）
- 0005 領國：已實作（累積 branch）
- 0006 戰爭軍備：已實作（累積 branch）
- 0007 評議：已實作（累積 branch）
- 0008 情報：已實作（累積 branch）
- 0009 戰後處置：已實作（累積 branch）
- 0010 派系思想：已實作（累積 branch）
- 0011 武將評價：已實作（累積 branch）
