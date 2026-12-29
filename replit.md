# 《戰國三代記》(Sengoku Sandai-ki)

**Product Owner**: AustinLiao69
**目標**: 戰國時代單人策略模擬遊戲；目前以 web app（Node.js + Express）開發，Godot 先擱置

---

## 當前狀態

- 規格權威：`00.Documentation/0030.SPECs/0000.Product_SPEC.md`、模組規格
  0001–0011、`10. Development documents/1010.SRS/`（SRS_0002–SRS_0011）
- 不採用 MVP／階段計畫分法，開發直接以規格模組分 feature branch
- 0002 核心系統 web 版已實作：主選單四選項、常駐命令列 8 項、政務 9 項＋子選單、
  地圖三模式切換＋地方地圖、存讀檔 10 槽＋自動存檔、結束回合推進月份
- 家臣團（0003）已實作：三層級組織、任命/解除回收、層級封閉、組織樹 UI；領國/評議/戰爭軍備/情報為介面 stub
- 啟動：`npm install && npm start`（port `process.env.PORT || 5000`）；測試分層：`npm run test:ut`（單元）／`npm run test:sit`（API 整合）／`npm test`（全部）；branch 跑 UT、併 dev 跑全部
- Godot 先擱置，`src/` 為預留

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
10. Development documents/1010.SRS/   ← SRS_0002~SRS_0011（模組 SRS）
80.Character potrait/  81.Prompt_Character/
.claude/                              ← Claude Code Game Studios（72 skills）
.agents/skills/                       ← Matt Pocock 27 + UI design 3
design/  docs/  production/  src/（Godot 預留，擱置中）
index.js  core/  modules/  public/  tests/  saves/   ← web app（Node+Express）
9999.工作日誌.csv                      ← 所有工作記錄
```

---

## 重要規格

- **武將四面向**：軍事 / 智謀 / 政治 / 魅力（玩家僅見文字評語，不見數值）
- **忠誠度**：唯一忠誠指標，6 個等級（臣服如山→潛在叛徒）
- **載體**：web app（Node.js + Express）；Godot 擱置

---

## 工作規則

- 每次任務完成後依 `SeniorPM.md` SOP：更新 `9999.工作日誌.csv`、
  視需要更新規格書、在 `00.Documentation/0.對話/` 記錄對話。
- 開發運用 `.agents/skills/` 的 Matt Pocock skills 與 UI design skills，
  見 `00.Documentation/0040.Project documents/PM009.Skills使用指南.md`。
- GitHub 操作用 GitHub MCP；Replit Agent 只做 web／DB 操作，不寫 code。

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
