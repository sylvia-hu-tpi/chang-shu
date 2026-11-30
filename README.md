# 彰秀醫院 智慧衛教與營養照護平台 — 專案交接包

## 資料夾

| 路徑 | 內容 |
|---|---|
| `code/` | 程式包(可獨立建置) |
| `reference/` | 院方/客戶提供的原始資料,**未修改**,與程式分開存放 |
| `docs/` | 內部文件:規格書、院方需求整理與 demo 修改清單(xlsx) |

> `reference/` 與 `code/demo/` 含院方真實病歷資料(病歷號、檢驗值),僅限專案夥伴內部使用,**不可上傳公開 repo、不可外傳**。

## 程式包 `code/`

三個部分,對應網站三個頁面:

1. **衛教中心**(`/`)— `src/`,Vite + React + TypeScript + recharts。
   - 病患搜尋、檢驗趨勢圖(區間可選,預設 9 個月)、衛教作業、衛教歷史紀錄查詢。
   - 歷史紀錄目前存瀏覽器 localStorage(key `csh-education-records-v1`)+ 5 筆種子資料,**沒有後端**。
2. **營養照護紀錄**(`/nutrition.html`)— 純 JS 單檔頁面。
   - 原始碼:`demo/nutrition-pipeline/site.template.html`(病患資料已去識別化後注入)。
   - 產出:`site/nutrition.html`,由 `build.py` 產生,**不要直接改產出檔**。
3. **舊版**(`/legacy.html`)— `Chang-Shu-H-main/index.html`,Google AI Studio 打包檔,**無原始碼**。
   - 導覽列隱藏,只能用網址進入。`site/inject-nav.js` 負責讓它與新頁面的導覽列串起來。

### 環境
Node 20、Python 3.12(僅建營養頁需要)、`pdftotext`(poppler;僅建營養頁需要)。

### 指令
```bash
cd code
npm ci
npm run dev       # 衛教中心開發,網址帶 /chang-shu/ 前綴(vite base)
npm run build     # 輸出 dist/

# 重建營養照護紀錄頁(讀 ../reference,輸出到 site/nutrition.html)
python3 -I demo/nutrition-pipeline/build.py
```
`build.py` 內建去識別化檢查:輸出含病歷號或原始日期會直接中止。

### 部署
repo 根目錄的 `.github/workflows/deploy.yml`(GitHub Pages,在 `code/` 下執行):`npm ci && npm run build`,再把 `legacy.html`、`nutrition.html`、`inject-nav.js` 複製進 `dist/`。push 到 `main` 或在 Actions 頁手動執行時部署,網址 `https://sylvia-hu-tpi.github.io/chang-shu/`。
- `vite.config.ts` 的 `base: '/chang-shu/'` 要與 repo 名稱一致;換 repo 時一併修改。
- `nutrition.html` 內 QR code 在 `file://` 開啟時的備援網址是 `https://sylvia-hu-tpi.github.io/chang-shu/nutrition.html`(來源在 `demo/nutrition-pipeline/site.template.html`);換部署網址時一併修改。
- `.gitignore` 已排除 `demo/`(含真實病歷號)。

## 目前狀態與邊界

- 前後端未串接,HIS 整合延後;資料皆為示意或去識別化。
- 標示「示意」的項目是暫代值:Bilirubin、入院病摘、飲食醫囑、醫令代碼、理想體重/調整體重公式、熱量與蛋白質係數、營養品清單等。
- 營養部頁籤目前隱藏(`src/App.tsx` 的 `SHOW_NUTRITION_DEPT = false`、`site/inject-nav.js`、`site.template.html`)。
- **住院暫存(平板化階段二已實作)**:住院訪視紀錄分段精靈每段暫存在這台平板的 IndexedDB(加密、未回寫保留 24 小時,常數 `STASH_TTL_MS`),第 4 段按「回寫 HIS」才回寫;HIS 回寫目前為模擬。與下一項的門診暫存是兩件事。加密的限制:金鑰與密文存在同一組 IndexedDB,Chromium 系(Android、Windows)複製 IndexedDB 目錄就能連同金鑰解開暫存;iPad(WebKit)較安全;防護目標只限於「一般翻資料夾看不到明文」。
- **未實作,待院方釐清再做**:新「暫存」流程(門診:簽名後暫存、之後完成病歷,與目前「簽名即鎖定」衝突)、檢驗項目勾選、營養品與介入措施維護後台、衛教率匯出、HIS 回寫。
- 各部門的歷史紀錄放在各自頁面內(衛教中心 / 營養照護紀錄),不放進全站導覽列。

## 重要參考(`reference/`)
- `秀傳醫院-智慧衛教與營養照護平台-需求架構討論_20260924.pdf` — PM 彙整的客戶需求
- `回覆昕力提問門診營養紀錄20261109.xlsx` — 院方最新回覆(其中暫存定義與維護權限兩點風險高)
- `門診營養紀錄建議 2026.10.20.xlsx`、各流程 pptx/pdf — 營養端需求
- `衛教中心-*`、`3個病歷的檢驗值/`、`營養部-營養紀錄/` — 個案與檢驗資料
