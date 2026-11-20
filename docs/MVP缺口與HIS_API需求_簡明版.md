# 秀傳智慧醫療平台：MVP 缺口與 HIS API 需求（簡明版）

> 日期：2026-11-20
> 本文件是 `HIS_API與MVP缺口盤點_1116-1117.md`、`規格書對照盤點.md`、`HIS_API_Mock規格.md`（v0.2）的濃縮版；逐欄推導與舊版歷程仍以舊版為準。
> 依據：
> - 規格書：`docs/糖尿病衛教系統規格書.html`
> - 11/16 需訪文件：`reference/20261116-營養師訪視病人流程/營養師訪視病人流程1116.pdf`。**10 個綠框【系統抓取重點】＝ API 必備欄位**
> - 11/17 HIS 補充畫面：`reference/20261117-門診營養表單/門診營養表單.html`。**作為「HIS 取得得到哪些欄位」的參考，不要求全納入**
> - MVP：`code/`（衛教中心 React 前端＋營養照護紀錄頁）

**第 1–2 部分**給內部看（缺什麼、補什麼畫面）；**第 3 部分**可單獨給院方資訊室／昕力資訊（要開哪些 API）。

---

## 1. 一頁結論

| 面向 | 結果 |
|---|---|
| 衛教中心 vs 規格書 §3（18 項功能） | ✅ 7 ／ 🟡 3 ／ ❌ 7 ／ 後端 1。規格書 §6 的 17 支 API：`server.ts` 只有 7 支雛形，**前端一支都沒呼叫** |
| 營養頁住院模式 vs 11/16 十項抓取重點 | ✅ 0 ／ 🟡 3 ／ ❌ 7。**住院是缺口最大的一塊** |
| 營養頁門診模式 vs 11/17 HIS 表單 | HD、PD 計算已於 11/20 對齊 HIS；其餘有 16 處不一致或缺少（§2.3），其中 5 處會讓**算出的數字或回寫值**與 HIS 不同 |
| 規格書本身 | 17 支 API 全是平台自己的，**沒有任何「寫回 HIS」的介面定義**（本文第 3 部分補上）；`sessions` 表沒有狀態欄位，存不下草稿／審核 |
| 院方要開的 API | 讀取 26 支（含 3 支代碼表）、寫入 5 支（§3.2）。其中 11/16 十項直接對應 **9 支讀取（R3、R7、R16、R17、R18、R20、R21、R22、R23）＋3 支代碼表** |

上線前**不依賴院方**就能先修的三個風險：QR 圖片由第三方 `api.qrserver.com` 產生（網址含 sessionId 外送）、簽名圖檔以 base64 存瀏覽器 `localStorage`、`?patientId=` 無驗證可任意改。

---

## 2. MVP 還缺什麼

標示：✅ 已有　🟡 部分　❌ 沒有　⚠️ 有但與 HIS 不一致

### 2.1 衛教中心 vs 規格書 §3（未完成項）

| 編號 | 規格要求 | 狀態 | 現況與缺口 |
|---|---|---|---|
| F03 | 基本資料含**血壓** | ❌ | `Patient` 型別與畫面都沒有 |
| F04 | 看診情境切換：已看診（選看診日期帶入）／尚未看診（勾「預做」＋手動日期） | ❌ | 衛教日期固定取當下；沒有看診日期選單與預做勾選 |
| F05／F06 | 臨床指標判讀、衛教主題**內容**建議 | 🟡 | 目前是規則式（檢驗旗標＋固定 23 項主題），沒有文字判讀與內容生成；規格寫地端 Gemma，`server.ts` 仍呼叫 Google Gemini（上線會讓病患資料外送，與規格 §4 抵觸） |
| F11 | 護理人員審核關卡（個管師簽核 → 護理人員通過才回寫） | ❌ | 無狀態、角色、審核畫面；是否在本專案範圍待院方（規格 Q8） |
| F13 | 唯讀 URL／QR，掃碼開唯讀頁 | 🟡 | 會產生 QR，但**沒有任何程式處理 `?view-summary=`，掃了是空白**；規格寫 `viewSummary`、程式寫 `view-summary`，需統一 |
| F14 | PDF 匯出（在唯讀頁按下才即時產生） | ❌ | 衛教中心無；營養頁只有瀏覽器列印 |
| F16 | 同意書備援：線上簽名不能用時匯出衛教主題至院內同意書系統 | ❌ | 無；介接方式也沒有文件 |
| F17 | HIS 簽章 Token 身份交接（輕量 SSO） | ❌ | 只有明文 `?patientId=` |
| F18 | 角色權限（個管師／護理人員） | ❌ | 衛教師名稱寫死為「陳美倫 衛教師」 |
| F15 | 儲存、壓縮、5 年逐筆清除 | 後端 | `server.ts` 用記憶體，重啟即消失；歷史紀錄存 `localStorage` 並附 5 筆種子資料 |

已對上（不用動）：HIS 帶入病歷號、基本資料（缺血壓）、人工覆核、10 項認知評估、回寫預覽、雙方電子簽名、歷史查詢畫面。

### 2.2 營養頁住院模式 vs 11/16 十項【系統抓取重點】

| 編號 | HIS 畫面 | 院方要抓的內容 | MVP 現況 | 缺口 | 對應 API |
|---|---|---|---|---|---|
| A1 | 住院醫囑 IDRS1001 | 床號、年齡、性別、住院日 | 🟡 名單只有代號、年齡、性別 | 補床號、住院日；另可帶住院號、護理站、住院天數／標準天數、DRG、主治醫師、過敏摘要 | R16 |
| A2 | 入院病摘 IDRS1002 Impression | 入院診斷（Active problem）＋既有慢性病（Inactive problem） | ❌ 用示意字串 `ADM_SAMPLE.pi`／`plan` | 改為 Active／Inactive 兩個清單 | R20 |
| A3 | 入院病摘 IDRS1002 Past History | 系統性疾病史、手術史、過敏史 | ❌ | 新增區塊 | R21 |
| A4 | IDRS1001 護理指示 | 飲食醫囑（如 `DIET4`）、管灌處置（如 `47018C N-G feeding`、途徑 NG）、開立／停止時間 | ❌ 示意代碼 `DM-1600`、`REN-LP（示意）` | 改用 HIS 實際代碼（DIET1–DIET5、47018C）與起訖時間 | R17、R24 |
| A5 | 伙食作業 INPS3001 | 實際訂餐：飲食種類、飲食限制類別、管灌（有無 NG、熱量 kcal、蛋白質 g、加鹽量） | ❌ | 新增區塊（22 種飲食種類、28 類限制） | R22、R25、R26 |
| A6 | IDRS1001 目前用藥 | **生效中（未 DC）**用藥，重點 7 類：胰島素、降血糖藥、升壓劑、類固醇、抗生素、利尿劑、軟便劑；藥名、劑量、頻率 | ❌ | 新增區塊；標示重點 7 類、自備藥、高警訊（★） | R7 |
| A7 | 護理資訊 NISQ1015 TPR | **只抓下方表格**：身高／體重、每日攝入、每日排出（含大小便）、指尖血糖 | 🟡 只有攝入的示意計算 | 新增依住院日的表格 | R23 |
| A8 | 護理記錄 DART「轉入護理摘要」 | 過濾冗長文字，只擷取核心病情：主訴與症狀、緊急處置、已執行檢查 | ❌ 以衛教中心紀錄替代 | 新增；「擷取核心段落」是**平台端處理**（規則或 AI），API 只回全文 | R18 |
| A9 | 護理記錄 DART 最新幾筆 | 實際進食量、管灌消化（反抽量）、腸胃症狀、意識活動力、呼吸器（如 PCV 40%） | ❌ | 新增最新 N 筆純文字 | R18 |
| A10 | 檢驗報告查詢 | 住院期間（及近期門診）檢驗：數值、單位、參考值、異常；重點 Albumin、AST/ALT、BUN、Cr、eGFR、Na、K、Cl、CRP、Glucose、HbA1c、Cholesterol、TG、HDL、LDL、Hgb、WBC；可自由勾選；**正常黑、偏低藍、偏高紅** | 🟡 可點數值看歷史；**無紅藍色、無勾選** | 補顏色規則與勾選；eGFR 直接用 HIS（HIS 自 1150130 起以 CKD-EPI 計算），不補算 | R3 |

### 2.3 營養頁門診模式 vs 11/17 HIS 表單（需對齊或補）

`★` ＝ 不改會讓數字或回寫值與 HIS 不同；其餘為畫面或流程差異。

| 項目 | HIS 表單 | MVP 現況 | 建議 |
|---|---|---|---|
| ★ 熱量簡易法係數 | `30 kcal/kg`（示例，60 kg → 1800） | `kcalFactor: 28`（→ 1680） | 預設改對齊，待院方確認標準值 |
| ★ 六大類名稱 | 全穀雜糧、豆魚蛋肉、蔬菜、水果、油脂堅果（新制） | 五穀根莖、豆魚肉中脂、奶類全脂…（舊制） | 待院方確認新舊制；影響每份營養素換算 |
| ★ 抽菸／飲酒／檳榔 | 戒／無／有 | 無／有／已戒酒／已戒檳榔 | 改為戒／無／有 |
| ★ 學習狀況 | 意願、理解力：佳／可／差；衛教後認知：完全了解／普通了解；行為改變：執行力佳／執行力可／嘗試改變 | 每組多「不適用」，文字不同 | 對齊值域 |
| ★ 水腫（是／否） | 有 | 無 | 新增欄位 |
| 運動 | 單一文字「運動習慣說明」 | 結構化（次數、分鐘、種類） | 保留結構化並組字串回寫，或改單欄（11/09 院方要求「留空白填種類」，較接近單欄） |
| 24 小時飲食 | 營養師**輸入自由文字** → 系統自動分派六大類份數 | 營養師直接輸入份數（方向相反） | 確認流程方向 |
| 六大類表 | 建議份數／實際攝取／實際佔比／達成率，標「過多、不足」 | 有份數與百分比 | 補達成率與過多／不足標示 |
| 血壓 | 收縮、舒張兩欄 | 單一字串 | 拆兩欄 |
| 門診用藥 | `1. Metformin 500mg 1# PO BID AC`（每次量、途徑、頻率、時機） | 無此顯示 | 新增（資料來自 R7 的 `quantityPerDose`、`timing`） |
| 癌別 | 癌別 checkbox（畫面寫 14 大癌別，門診原型列 8 項，住院表單列 15 項） | 無 | 新增，清單待院方 |
| 衛教單張 | AI 個人化內容、營養師微調、「重新生成」「復原範本」 | 可編輯，無復原與 AI 原稿保存 | 補保存 AI 原稿與修改版、復原範本 |
| 病患簽署 | 病患用**手機掃動態 QR**（Token、14 分鐘有效）簽名 | 螢幕上的簽名板；QR 只是掃碼看單張 | 不同流程；需先確認手機能否連入院內網（見 Q-R） |
| 稽核欄位 | 建立人／日、修改人／日（`115/10/04`） | 無 | 畫面底部顯示，回應帶回 |
| 清單 | 院區（彰秀／濱秀／竹秀）、追蹤／預掛名單、單號 FormNo、住院號 CSNO、收案醫師、醫令代號（LDM1…） | 部分 | 補欄位與篩選；是否跨院區待確認 |
| 檢驗 | 紅高藍低、可切換檢驗日期 | 無顏色 | 同 A10 |
| HD 預脫水重量＝透析前 − 透析後 | ✅ 已對齊 | | |
| PD：總容量 mL × 平均濃度 % → 含糖量 g → 吸收 65% → × 3.4 kcal/g（例：8000 mL×1.5%＝120 g → 78.0 g → 265.2 kcal）；折抵 1.8 份主食 | ✅ 已對齊（折抵主食份數是否顯示待確認） | | |

### 2.4 還要補的 Demo 畫面

優先順序：**P1**＝11/16 院方明列、必須能 demo；**P2**＝讓 demo 與 HIS 不打架；**P3**＝可緩，等院方回覆。

**A. 營養頁住院模式（全為 P1）**

| # | 畫面／區塊 | 內容 | API |
|---|---|---|---|
| D1 | 住院病人表頭 | 床號、年齡、性別、住院日、住院天數／標準天數、主治醫師、過敏摘要 | R16 |
| D2 | 入院診斷＋過去病史 | Active／Inactive problem；系統性疾病史 7 類、手術史、過敏史 | R20、R21 |
| D3 | 飲食醫囑與管灌 | 醫令代碼、名稱、途徑、開立／停止時間 | R17 |
| D4 | 伙食作業（實際訂餐） | 飲食種類、飲食限制、有無 NG、管灌熱量／蛋白質／加鹽 | R22 |
| D5 | 目前用藥 | 僅生效中；7 類重點藥物標示、自備藥、高警訊 | R7 |
| D6 | TPR 數值表 | 依住院日：身高體重、攝入、排出（尿量、排便次數）、指尖血糖；IO 差異由平台算 | R23 |
| D7 | 護理記錄 | 「轉入護理摘要」核心段落＋最新 N 筆 DART（示意擷取結果） | R18 |
| D8 | 檢驗：紅高藍低＋勾選 | 正常黑／偏低藍／偏高紅；可勾選要看的項目 | R3 |

**B. 營養頁門診模式**

| # | 修改 | 優先 |
|---|---|---|
| D9 | 水腫欄、血壓兩欄、抽菸飲酒檳榔值域、學習狀況值域、熱量係數 | P2 |
| D10 | 六大類表：達成率、過多／不足；名稱改新制（待確認） | P2 |
| D11 | 24 小時飲食自由文字 → 自動分派（示意） | P3 |
| D12 | 門診用藥區塊（`Metformin 500mg 1# PO BID AC` 格式） | P2 |
| D13 | 癌別 checkbox、單張「重新生成／復原範本」、稽核四欄、清單的單號／追蹤預掛 | P3 |
| D14 | 病患手機掃碼簽署（動態 QR＋倒數） | P3（待 Q-R） |

**C. 衛教中心**

| # | 畫面 | 優先 |
|---|---|---|
| D15 | 血壓欄（資訊卡） | P2 |
| D16 | 看診情境切換：已看診（看診日期下拉）／預做（勾選＋手動日期） | P1 |
| D17 | 唯讀檢視頁（QR 掃碼後打開）；統一 `view-summary` 命名 | P1 |
| D18 | 簽名後狀態：草稿／待審核／已完成，與審核畫面（若納入範圍） | P2（待 Q8） |
| D19 | PDF 匯出按鈕（唯讀頁內） | P2 |
| D20 | 歷史查詢標示「示意資料」；QR 改前端本機產生、字型與套件改離線打包 | P1（不需院方） |

---

## 3. 院方需開的 API

### 3.1 通則

| 項目 | 約定 |
|---|---|
| 位置與傳輸 | `https://<院方 API 主機>/api/v1`，僅限 HTTPS，僅限院內網路或 VPN |
| 格式 | JSON、UTF-8；欄位名稱英文 camelCase，中文只放在值裡 |
| 認證 | `Authorization: Bearer <token>`，token 由 HIS 簽發、本平台驗證（HMAC 或 RSA 待定）；**每次請求要能辨識操作者**（稽核） |
| 病歷號 | **字串**，保留前導零（`"0000012"`） |
| 日期 | 建議 `YYYY-MM-DD`、時間 `YYYY-MM-DDTHH:mm:ss+08:00`。HIS 各模組不一致（IDRS 與門診表單為民國七碼 `1151004`；住院營養照護記錄為西元 `20261112`；稽核欄為 `115/10/04`），**請院方逐支標註實際格式**，由我方轉換 |
| 數值 | 檢驗值同時給 `valueText`（原字串）與 `valueNumeric`（可轉才給，否則 `null`） |
| 空值 | 沒有就給 `null`，不要省略欄位、不要用空字串 |
| 回應 | 成功 `{ "data": …, "meta": { "requestId", "generatedAt", "total"? } }`；失敗 `{ "error": { "code", "message", "requestId", "details"? } }` |
| 狀態碼 | 200＋空陣列＝查得到但沒資料；404 `PATIENT_NOT_FOUND` 只用於病歷號不存在；400 `INVALID_PARAMETER`、401 `UNAUTHORIZED`、403 `FORBIDDEN`、409 `CONFLICT`（紀錄已鎖定）、422 `VALIDATION_FAILED`、503 `HIS_UNAVAILABLE` |
| 重送保護 | 寫入類（W1、W4）帶 `Idempotency-Key`；同 key 重送回傳第一次結果，不重複新增 |
| 原則 | 只要畫面真的用到的欄位；除姓名外不要身分證、電話、地址。**院方既有輸出格式優先沿用**（如現有檢驗 JSON），由我方轉換。HIS 能直接給的判斷（參考區間、異常旗標、eGFR）不由平台推算 |

欄位標示：★ ＝ 11/16 綠框明列（必備）　◇ ＝ 11/17 HIS 表單可取得（參考、選配）　❓ ＝ 值域／來源需院方核對　未標示＝平台既有需求。優先：P0 衛教中心、P1 營養門診、P2 住院與統計（但 ★ 欄位在住院 demo 為必備）。

### 3.2 API 總覽

**讀取（HIS → 平台）**

| # | 方法與路徑 | 用途 | 優先 |
|---|---|---|---|
| R1 | `GET /patients/{chartNo}` | 基本資料 | P0 |
| R2 | `GET /patients/{chartNo}/encounters` | 看診列表（判斷已看診／預做） | P0 |
| R3 | `GET /patients/{chartNo}/lab-results` | 檢驗結果 ★A10 | P0 |
| R4 | `GET /patients/{chartNo}/vitals` | 身高、體重、血壓 | P0 |
| R5 | `GET /patients/{chartNo}/diagnoses` | 診斷（ICD-10） | P0 |
| R6 | `GET /patients/{chartNo}/case-management-visits` | i 知了個管既有衛教紀錄 | P0 |
| R7 | `GET /patients/{chartNo}/medications` | 用藥（含住院生效中）★A6 | P1 |
| R14 | `GET /reference/education-items` | 衛教 23 項、認知評估 10 項代碼 | P0 |
| R8 | `GET /patients/{chartNo}/nutrition-records` | 既有營養紀錄（帶入上次、歷史） | P1 |
| R9 | `GET /worklists/outpatient-nutrition` | 門診營養名單 | P1 |
| R10 | `GET /reference/nutrition-supplements` | 營養品清單與成分 | P1 |
| R11 | `GET /reference/ncp-terms` | 營養診斷／介入措施選單 | P1 |
| R12 | `GET /reference/dialysate-products` | 腹膜透析藥水 | P1 |
| R13 | `GET /reference/lab-panels` | 各門診種類優先顯示的檢驗項目 | P1 |
| R15 | `GET /worklists/inpatient-nutrition` | 住院營養名單 | P2 |
| R16 | `GET /admissions/{admissionId}/header` | 住院基本資料 ★A1 | P2 |
| R20 | `GET /admissions/{admissionId}/impression` | 入院診斷 ★A2 | P2 |
| R21 | `GET /admissions/{admissionId}/past-history` | 過去病史 ★A3 | P2 |
| R17 | `GET /admissions/{admissionId}/diet-orders` | 飲食醫囑、管灌處置 ★A4 | P2 |
| R22 | `GET /admissions/{admissionId}/meal-orders` | 伙食作業 ★A5 | P2 |
| R23 | `GET /admissions/{admissionId}/tpr-table` | TPR 表格數值 ★A7 | P2 |
| R18 | `GET /admissions/{admissionId}/nursing-records` | 護理記錄 DART ★A8、A9 | P2 |
| R24 | `GET /reference/diet-order-codes` | 飲食醫囑代碼表 | P2 |
| R25 | `GET /reference/meal-diet-types` | 飲食種類代碼表（22 種） | P2 |
| R26 | `GET /reference/meal-restrictions` | 飲食限制代碼表（28 類） | P2 |
| R19 | `GET /statistics/dm-encounters` | 衛教率分母 | P2 |

**寫入（平台 → HIS）**

| # | 方法與路徑 | 用途 | 優先 |
|---|---|---|---|
| W1 | `POST /education-records` | 衛教中心衛教紀錄 | P0 |
| W2 | `PUT /education-records/{recordId}` | 更新（審核通過、退回） | P0 |
| W3 | `POST /attachments` | 上傳簽名圖檔、衛教單張 PDF | P0 |
| W4 | `POST /nutrition-records` | 營養紀錄（門診／住院，含暫存） | P1 |
| W5 | `PUT /nutrition-records/{recordId}` | 暫存→完成、補做／預做變更 | P1 |

### 3.3 讀取 API 欄位

#### 11/16 住院必備（R16、R20、R21、R17、R22、R7、R23、R18、R3）

**R16 住院基本資料（A1）**　來源：IDRS1001 表頭

| 鍵 | 型別 | 說明 |
|---|---|---|
| `admissionId` | string | 住院序號 |
| `chartNo` | string | 病歷號 |
| `bed` ★ | string | 床號（例 `AJ03`） |
| `age` ★ | integer | 年齡 |
| `sex` ★ | `M`／`F` | 性別 |
| `admitDate` ★ | date | 住院日 |
| `csNo` | string | 住院號 CSNO |
| `ward`、`department` | string | 護理站、科別 |
| `insuranceType` | string | 健保／一般 |
| `lengthOfStay`、`standardLengthOfStay` | integer | 住院天數、標準天數（畫面「2／9」） |
| `drgCode` | string／null | DRG 碼 |
| `attendingDoctor`、`ordersDoctor` | `{id,name}` | 主治醫師、醫囑醫師 |
| `allergySummary` | string／null | 過敏卡摘要 |

**R20 入院診斷（A2）**　來源：IDRS1002 Impression。HIS 為自由文字：`Active problem` ＋ 編號列 ＋ `Inactive problem` ＋ 編號列

| 鍵 | 型別 | 說明 |
|---|---|---|
| `activeProblems` ★ ❓ | `[{seq,text,icd10}]` | Active problem＝入院診斷；`icd10` 無則 `null` |
| `inactiveProblems` ★ ❓ | `[{seq,text,icd10}]` | Inactive problem＝既有慢性病 |
| `rawText` | string | Impression 原文（若院方只能給原文，平台依標題與編號自行解析，錯誤率較高） |
| `authoredAt` | datetime／null | 病摘撰寫時間 |

**R21 過去病史（A3）**　來源：IDRS1002 Past History

| 鍵 | 型別 | 說明 |
|---|---|---|
| `systemicDisease` ★ ❓ | `[{category,status,note}]` | `category`：`DM`／`HTN`／`Heart`／`Pulmonary`／`Renal`／`Liver`／`Others`；`status`：`with-medication`／`denied`／`other` |
| `surgicalHistory` ★ | string／null | 手術史（例 `denied`） |
| `allergy` ★ | `{food,drug,text}` | 過敏史 |
| `medicationHistory` | `[{orderDate,drugCode,drugName,perDose,unit,frequency,route,days,totalQuantity}]` | 病摘列出的用藥史（選配） |
| `rawText` | string | Past History 原文 |

**R17 飲食醫囑與管灌處置（A4）**　`?activeOnly=true`；來源：IDRS1001 護理指示；只回飲食與管灌類，代碼見 R24

| 鍵 | 型別 | 說明 |
|---|---|---|
| `orderId`、`orderNo` | string | 識別碼、單號 |
| `orderCode` ★ | string | 醫令代碼（`DIET4`、`47018C`…） |
| `orderName` ★ | string | 名稱（`特殊飲食`、`N-G feeding ---天`） |
| `category` | `diet`／`tube-feeding` | |
| `description` | string／null | 說明欄（例 `NG`） |
| `route` ★ ❓ | string／null | 途徑（例 `NG`；HIS 畫面顯示於「說明」，是否有獨立欄位待確認） |
| `frequency`、`unit`、`perDose` | string／string／number | 頻率、單位、次劑量 |
| `orderedAt` ★ | datetime | 開立時間 |
| `startAt` | datetime／null | 開始時間 |
| `discontinuedAt` ★ | datetime／null | 停止（DC）時間；`null`＝仍有效 |
| `orderedBy` | `{id,name}` | 開立人員 |

**R22 伙食作業（A5）**　來源：INPS3001

| 鍵 | 型別 | 說明 |
|---|---|---|
| `mealSlots` | string[] | 搭餐時段（早／午／晚餐） |
| `dietType` ★ ❓ | `{code,name}` | 飲食種類 `00`–`21`（R25） |
| `restrictions` ★ ❓ | `[{code,name}]` | 飲食限制類別，可複選 `01`–`28`（R26） |
| `tube.hasNg` ★ | boolean | 有 NG／無 NG |
| `tube.ngInsurance` | `健保`／`自費`／null | NG 費別 |
| `tube.jejunostomy` | boolean | 空腸造口 |
| `tube.kcal` ★ | number／null | 設定熱量 kcal |
| `tube.proteinG` ★ | number／null | 蛋白質 g／天（0＝未設定或設 0？請說明） |
| `tube.saltG` ★ | number／null | 加鹽量 g／天（同上） |
| `familyMeals`、`patientNotes`、`tubeInstruction` | — | 家屬餐、患者注意事項、管灌指示（選配） |
| `updatedAt` | datetime | 異動時間 |

**R7 用藥（A6）**　`?activeOnly=true&admissionId=`（門診 `admissionId` 為 `null`）

| 鍵 | 型別 | 說明 |
|---|---|---|
| `drugCode`、`name`、`genericName` | string | 藥碼、藥名、學名 |
| `atcCode`、`category` | string／null | ATC 碼、院方自訂分類 |
| `drugClass` ★ ❓ | `insulin`／`antidiabetic`／`vasopressor`／`corticosteroid`／`antibiotic`／`diuretic`／`laxative`／`other`／null | 7 類重點藥物；分類規則院方未定義，無則 `null`，平台以藥名關鍵字暫判並標「推測」 |
| `dose` ★、`frequency` ★、`route` | string | 劑量、頻率、途徑 |
| `quantityPerDose` ◇ | string／null | 每次量（`1#`、`300 IU`） |
| `timing` ◇ | string／null | 服藥時機 `AC`／`PC`／`HS`… |
| `startDate`、`endDate`、`prescribedAt`、`totalQuantity` | — | 起訖、處方時間、總量 |
| `status` | `active`／`stopped` | |
| `dcAt` ★ | datetime／null | 停藥時間；A6 只要 `null` 者 |
| `isSelfSupplied` ★ | boolean | 自備藥 |
| `isHighAlert` ★ | boolean | 高警訊藥品（HIS 以 ★ 標示） |

**R23 TPR 表格數值（A7）**　`?fromDay=&toDay=`；只要下方表格，**不要折線圖**，不要體溫脈搏呼吸

| 鍵 | 型別 | 說明 |
|---|---|---|
| `hospitalDay` ★ | integer | 住院日數 |
| `date` | date | 對應日期 |
| `heightCm` ★、`weightKg` ★ | number／null | H/W |
| `intakeMl` ★ | number／null | 每日攝入量 |
| `outputMl` ★ | number／null | 每日排出量合計 |
| `urineMl` ★、`stoolCount` ★ | number／integer／null | 小便量、排便次數（大小便） |
| `drainageMl` | number／null | 引流量（畫面有，院方未要求） |
| `fingerStickGlucose` ★ | `[{measuredAt,valueMgDl}]` | 指尖血糖，一天可多筆 |

**R18 護理記錄 DART（A8、A9）**　參數：`focus`（A8 用 `轉入護理摘要`）、`latest`（A9 取最新 N 筆）、`from`、`to`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `recordId` | string | |
| `recordedAt` ★ | datetime | 記錄時間 |
| `focus` ★ ❓ | string | Focus 標題（`轉入護理摘要`、`消化差`、`約束護理`…；值域待確認） |
| `text` ★ | string | **純文字全文**（含 D／A／R 段落）。A8 的核心段落擷取由平台處理 |
| `bed`、`department` | string | 記錄時床位、科別 |
| `author` | `{id,name}`／null | 記錄人員 |

**R3 檢驗結果（A10）**　一列一個檢驗項目

| 參數 | 說明 |
|---|---|
| `from`、`to` | 區間，預設近 12 個月；趨勢圖最長回溯 **36 個月** |
| `itemCodes` | 逗號分隔檢驗碼；不給＝全部 |
| `latestOnly` | `true`＝每項只回最新一筆 |
| `setting` ★ | `inpatient`／`outpatient`；A10 要「住院期間及近期門診」，需能分開或合併 |
| `admissionId`／`encounterId` | 指定某次住院／就診 |
| `reportCategory` ❓ | 生化、血液常規、HbA1C、尿液、凝血、血中氣體、血液其他 |

| 回傳鍵 | 型別 | 說明 |
|---|---|---|
| `collectedAt` | datetime | 採檢時間 |
| `itemCode`、`itemName` | string | 檢驗碼（平台以此對應）、名稱 |
| `valueText` ★、`valueNumeric` | string／number／null | 原字串、數值 |
| `unit` ★ | string／null | 單位（同碼請固定一種寫法） |
| `referenceText` ★、`referenceLow`、`referenceHigh` | string／number | 參考區間原文與結構化上下限；**需回傳該病人適用者**（區間隨性別年齡而異） |
| `flag` ★ | `N`／`H`／`L`／null | 正常黑、偏高紅、偏低藍（顏色與勾選為前端行為） |
| `orderDate`、`reportCategory`、`reportId` ❓ | — | HIS 檢驗按「醫令日期＋報告類別」分組 |

檢驗碼對照（取自院方 3 份檢驗 JSON）：

| 項目 | 碼 | 項目 | 碼 |
|---|---|---|---|
| AST/GOT | 2010001 | HbA1c | 3010031 |
| ALT/GPT | 2010002 | Cholesterol | 2010011 |
| BUN | 2010009 | Triglyceride | 2010012 |
| Cr | 2010010 | HDL-C | 2010029 |
| eGFR | 2010189 | LDL-C | 2010069 |
| Glucose 飯前／飯後／隨機 | 2010013／2010014／2010162 | UACR（DM 用） | 2010183 |

❓ **A10 指定但目前沒有檢驗碼，請院方補：Albumin、Na、K、Cl、CRP、Hgb、WBC。**

**R24–R26 代碼表**　回傳 `[{code,name,category?}]`；內容見附錄。

**R15 住院名單**：欄位同 R9，加 `admissionId`、`ward`、`bed`、`admitDate`。

#### 共用與衛教中心（R1、R2、R4、R5、R6、R14）

| API | 回傳鍵 |
|---|---|
| R1 | `chartNo`、`name`、`sex`（`M`／`F`）、`birthDate`、`age` |
| R2 | `encounterId`、`type`（`OPD`／`IPD`／`ER`）、`visitDate`、`department`、`doctor{id,name}`、`status`（`registered`／`seen`／`cancelled`；用來判斷「已看診」或「預做」） |
| R4 | `measuredAt`、`source`（門診護理／個管師／營養師）、`heightCm`、`weightKg`、`bmi`、`systolic`、`diastolic`、`heartRate`。`measuredAt` 與 `source` 必要：同一病人身高曾出現 148 與 154 兩種值，需知哪筆較新 |
| R5 | `icd10`、`name`、`isPrimary`、`diagnosedDate`、`source`（`outpatient`／`inpatient`／`problem-list`）。參數 `activeOnly` |
| R6 | `visitId`、`visitDate`、`labDate`、`heightCm`、`weightKg`、`systolic`、`diastolic`、`labs{ac,hba1c,cr,egfr}`、`ckdStage`、`comorbidities[]`、`medicationHistory[]`、`usesInsulin`、`educationItemCodes[]`、`assessments{}`、`lifestyle{smoking,drinking,betelNut,exercise…}`、`nextFocus`、`remarks`、`educator{id,name}`、`signedAt` |
| R14 | `educationItems[{code,internalKey,label}]`（23 項）、`assessmentFields[{code,internalKey,label,options[]}]`（10 項）。`internalKey` 平台已固定，**請院方補 `code`** |

#### 營養門診（R8、R9、R10–R13）與統計（R19）

**R9 門診名單**　`?date=`；◇ 參數：`siteCode`（彰秀／濱秀／竹秀）、`chartNo`、`clinicType`、`listType`（`follow-up`／`pre-registered`）

| 鍵 | 說明 |
|---|---|
| `chartNo`、`name`、`sex`、`age`、`encounterId` | |
| `scheduledTime`、`clinicType`、`referralReasons[]` | 預約時段、門診種類、轉介原因 |
| `recordStatus` | `null`（未填寫）／`DRAFT`／`COMPLETED`（比照 HIS，暫存查詢依據） |
| `formNo` ◇、`csNo` ◇、`caseDoctor{id,name}` ◇、`orderCode` ◇ | 單號、住院號、收案醫師、醫令代號（LDM1…） |

`clinicType` 值域：`DM` 糖尿病、`CKD` 慢性腎臟病、`PRIVATE` 自費、`CHECKUP` 高級健檢、`PARKINSON` 帕金森氏症（分期待確認）、`HD` 血液透析、`PD` 腹膜透析、`ONCOLOGY` 癌症營養、`METS` 代謝症候群、`OTHER`。❓ CKD、METS 在 HIS 下拉選單尚未出現，需確認是否已建。

**R8 既有營養紀錄**　`?from=&to=&latestOnly=true`：欄位與 W4 內容相同，另加 `recordId`、`formNo`、`status`（`DRAFT`／`COMPLETED`）、`completedAt`、稽核四欄。

| API | 回傳鍵 |
|---|---|
| R10 營養品 | `code`、`name`、`category`、`servingUnit`、`servingSize`、`kcalPerServing`、`proteinGPerServing`、`carbGPerServing`、`fatGPerServing`、`sodiumMg`、`potassiumMg`、`phosphorusMg`、`active`。目前平台只有 4 個示意品項，**請院方提供臨床使用清單與成分** |
| R11 NCP 選單 | `code`（`NI-5.8.2`）、`type`（`diagnosis`／`intervention`）、`domain`（NI／NC／NB…）、`term`、`defaultEtiology`、`clinicTypes[]`、`active`。維護權限在 HIS，平台只讀；P 的措辭以 HIS 清單為準（HIS：「醣類攝取過量」） |
| R12 PD 藥水 | `code`、`name`、`kind`（`glucose`／`icodextrin`）、`glucosePercent`、`volumeOptionsMl[]`、`isGlucose`。愛多尼爾（Extraneal）熱量換算待院方 |
| R13 優先檢驗 | `[{clinicType, itemCodes[]}]`。排序屬臨床判斷，請院方定義 |
| R19 衛教率分母 | `from`、`to`、`eligibleEncounters`、`eligibleDefinition`。「應衛教」條件由院方定義 |

### 3.4 寫入 API

#### W1／W2 衛教中心衛教紀錄

`POST /education-records`（Header `Idempotency-Key`）；`PUT /education-records/{recordId}` 送完整內容，用於 `pending-review → completed`（加 `reviewer{id,name}`）或退回；`completed` 後再 PUT 一律 `409`。

| 鍵 | 型別 | 必要 | 說明 |
|---|---|---|---|
| `chartNo` | string | ✔ | |
| `encounterId` | string／null | | 預做時為 `null` |
| `mode` | `post-visit`／`pre-visit` | ✔ | 已看診／預做 |
| `educationDate`、`educationTime` | date、`HH:mm` | ✔ | |
| `educator` | `{id,name}` | ✔ | 取自登入者 |
| `educationItemCodes` | string[] | ✔ | 勾選的衛教項目（R14） |
| `assessments` | object | | `{ "<internalKey>": "選項值" }`，只送有填的 |
| `nextFocus`、`remarks` | string | | `remarks` 含平台自動產生的勾選依據 |
| `status` | `draft`／`pending-review`／`completed` | ✔ | 暫存／待護理審核／正式存檔 |
| `signatures` | `{educator,patient}` | | W3 回傳的 `attachmentId` |
| `source` | `"cs-platform"` | ✔ | 固定值 |

回應 `201`：`{ recordId, status, createdAt }`。

```json
{ "chartNo": "10010882", "encounterId": "OPD-20260612-0031", "mode": "post-visit",
  "educationDate": "2026-06-12", "educationTime": "10:20",
  "educator": { "id": "E0045", "name": "陳美倫 衛教師" },
  "educationItemCodes": ["EDU01", "EDU02", "EDU04"],
  "assessments": { "dm_awareness": "了解", "oral_med_adherence": "良好" },
  "nextFocus": "飲食代換份量", "remarks": "高血糖衛教：HbA1c 8.8% 高於目標值",
  "status": "pending-review", "signatures": { "educator": "ATT-0001", "patient": "ATT-0002" },
  "source": "cs-platform" }
```

#### W3 附件

`POST /attachments`（multipart）：`file`、`kind`（`signature` PNG／`flyer` PDF）、`chartNo`、`role`（`educator`／`patient`／`reviewer`，signature 才需要）。回應 `{ attachmentId, contentType, sizeBytes }`。❓ 若 HIS 要求 **PDF/A 歸檔**，`flyer` 需指定規格（歸檔對象是單張還是整份紀錄待確認）；若 HIS 不收附件，改由平台自存，`signatures` 放平台檔案網址。

#### W4／W5 營養照護紀錄

`POST /nutrition-records`（Header `Idempotency-Key`）；暫存＝`status:"DRAFT"`（必填可空）；完成＝`PUT /nutrition-records/{recordId}` 帶 `status:"COMPLETED"`，HIS 端驗證必填，完成後不可再改。

**共通欄位（門診＋住院）**

| 鍵 | 型別 | 說明 |
|---|---|---|
| `chartNo`、`encounterId` | string | 關聯 |
| `csNo` ◇、`formNo` ◇ | string | 住院號；單號（HIS 紀錄主鍵，更新時帶） |
| `setting` | `outpatient`／`inpatient` | |
| `clinicType` | string | 值域同 R9 |
| `dmMode` | `normal`／`make-up`／`pre-visit`／null | 糖尿病門診才有（人工勾選） |
| `status` | `DRAFT`／`COMPLETED` | 比照 HIS |
| `dietitian`、`doctor` ◇ | `{id,name}` | 營養師、看診醫師 |
| `recordDate` | date | 看診／訪視日期 |
| `anthropometrics` | `{heightCm,weightKg,bmi,systolic,diastolic,edema◇}` | `edema`：boolean；血壓拆兩欄 |
| `weightBasis`、`referenceWeightKg` | `IBW`／`ADJ`／`ACT`、number | 計算基準體重（調整體重公式待院方確認） |
| `lifestyle` | `{smoking,drinking,betelNut,exerciseNote}` ◇ | 抽菸、飲酒、檳榔：`戒`／`無`／`有`；運動為單一文字 |
| `dietRecall` | `{text◇,pattern,problem}` | `text`：24 小時飲食自由文字 |
| `targets` | `{calcMode◇,kcalPerKg,kcal,proteinGPerKg,proteinG,mealCount}` | `calcMode` 如「簡易法」 |
| `foodGroups` ◇ ❓ | `[{groupCode,recommendedServings,actualServings,actualPercent,achievementRate}]` | 六大類份數；類別代碼表待院方定義（新制五類或舊制，見 Q-S） |
| `mealPlan` | `{ "<餐別>": { "<groupCode>": 份數 } }` | 逐餐建議份數（選配） |
| `supplements` | `[{code,servings,mealSlot,kcal,proteinG}]` | `kcal`、`proteinG` 為平台算出，供 HIS 核對 |
| `diagnoses` | `[{domain◇,ncpCode,problem,etiology,signs}]` | NCP 的 P／E／S；`domain` 如 NI／NC |
| `interventions` | `[{ncpCode,text}]` | |
| `education` | `[{item,score}]` | 營養教育項目與評分 |
| `learningAssessment` | `{willingness,comprehension,postEducationCognition,behaviorChange}` ◇ | 值域見 §2.3 |
| `followUp`、`medicationNotes` | string | 追蹤重點；病人自費藥自填（HIS 不需開寫入用藥 API） |
| `customRemark` ◇ | string | 自費／健檢空白備註 |
| `flyer` | `{attachmentId,qrUrl,aiGeneratedContent◇,reviewedContent◇,regenerateCount◇}` | 保存 AI 原稿與營養師修改版，供稽核 |
| `patientSignatureAttachmentId` | string／null | |
| `clinicExtra` | object | 見下表 |

**回應** `201`：`{ recordId, formNo, status, createdBy◇, createdAt◇, updatedBy◇, updatedAt◇ }`。

**`clinicExtra`（依 `clinicType`）**

| clinicType | 欄位 |
|---|---|
| `HD` | `preWeightKg`、`postWeightKg`、`preDehydrationKg`。預脫水重量＝透析前 − 透析後（唯讀，平台算好送出，HIS 可重算核對）。**HIS 沒有乾體重欄位** |
| `PD` | `totalVolumeMl`、`avgGlucosePercent`、`absorbedGlucoseG`、`absorbedKcal`、`rows[{productCode,volumeMl}]`（選配）。算法：含糖量 g＝mL × % ÷ 100 → × **65%** 吸收 → × **3.4 kcal/g**（8000 mL × 1.5% ＝ 120 g → 78.0 g → 265.2 kcal）；吸收熱量加算入全日熱量 |
| `ONCOLOGY` | `cancerTypes[]` ◇ ❓、`treatments[]`（電療 RT／化療 CT／標靶）、`referralReasons[]`、`referralOtherText`、`pgsga{weight,intake,symptoms,activity,totalScore}`（第 1–4 項；第 3 項有「無」選項＝0 分並清除其他症狀） |
| `PARKINSON` | `{stageSystem,stage}`；院方 11/09 回覆傾向去除，確認前不送 |
| 其他（`PRIVATE`／`CHECKUP`／`DM`／`CKD`／`METS`／`OTHER`） | 用 `customRemark` |

**住院額外欄位**：`admissionId`、`visitNote`（回寫 HIS「腸道靜脈營養 › 備註」）、`ncp`（診斷／介入，是否採用待確認）。❓ 若平台要取代整份 HIS「住院營養照護記錄」，另需 `patientSources[]`（病人來源多選：篩選、Tube Feeding、會診、治療餐、癌症、HCC、出院轉介、SICU、MICU…）、`caseType`（新收案／追蹤）、監測項目（見 Q-O）。

```json
{ "chartNo": "10010881", "encounterId": "OPD-20261120-0004", "setting": "outpatient",
  "clinicType": "DM", "dmMode": "normal", "status": "DRAFT",
  "dietitian": { "id": "6904", "name": "洪可紜" }, "recordDate": "2026-11-20",
  "anthropometrics": { "heightCm": 158, "weightKg": 60, "bmi": 24.0, "systolic": 138, "diastolic": 86, "edema": false },
  "lifestyle": { "smoking": "無", "drinking": "無", "betelNut": "戒", "exerciseNote": "每週散步 3 次，每次 30 分" },
  "dietRecall": { "text": "早餐：燒餅半個、無糖豆漿 1 杯…", "pattern": "定時定量" },
  "targets": { "calcMode": "簡易法", "kcalPerKg": 30, "kcal": 1800, "proteinGPerKg": 0.8, "proteinG": 48, "mealCount": 3 },
  "diagnoses": [ { "domain": "NI", "ncpCode": "NI-5.8.2", "problem": "醣類攝取過量",
                   "etiology": "精緻澱粉與水果攝取過量", "signs": "HbA1c 8.8%" } ],
  "learningAssessment": { "willingness": "佳", "comprehension": "可",
                          "postEducationCognition": "普通了解", "behaviorChange": "嘗試改變" },
  "flyer": { "attachmentId": "ATT-0010", "reviewedContent": "…", "regenerateCount": 1 } }
```

---

## 4. 請院方回覆／決定

| 編號 | 問題 | 影響 |
|---|---|---|
| Q-A | 衛教與營養紀錄最終存在 HIS 還是平台資料庫？HIS 願不願接收簽名圖檔與單張 PDF？ | R6／R8 要不要查得到平台新寫的資料；W3 要不要開 |
| Q-P | Impression、Past History 是自由文字，能否另給結構化欄位（problem list 有 ICD 與編號）？ | R20、R21；否則平台自行解析，錯誤率較高 |
| Q-Y | 伙食作業 INPS3001 是否有可呼叫的介面？管灌蛋白質、加鹽量為 0 是未設定還是設 0？ | R22 |
| Q-X | NISQ1015 TPR 下方表格有無可直接查詢的資料來源？欄位名稱與單位？ | R23 |
| Q-M | 重點 7 類藥物（胰島素、降血糖藥、升壓劑、類固醇、抗生素、利尿劑、軟便劑）的分類依據：ATC、院內藥理分類或名單？ | R7 `drugClass`；沒有規則就無法自動標示 |
| Q-C | 缺檢驗碼：Albumin、Na、K、Cl、CRP、Hgb、WBC（及門診優先顯示的其他項目） | R3、R13 |
| Q-W | DART 的 `focus` 值域；入院護理摘要是否固定為「轉入護理摘要」？ | R18 |
| Q-F | `COMPLETED` 後如需修正的流程？暫存如何在 HIS 查詢、名單是否顯示？補做／預做是否為 HIS 既有欄位？ | W4／W5、R9 |
| Q-S／T／U | 六大類名稱採新制還是舊制、每份營養素換算以誰為準？熱量簡易法預設係數（30？）、PD 吸收 65% 是否為院內標準？HD 是否保留乾體重？ | 營養計算數字 |
| Q-V | 癌別實際清單（畫面稱 14 大癌別，門診原型 8 項、住院表單 15 項） | `cancerTypes` |
| Q-N | 「回寫 EMR（PDF/A 歸檔）」歸檔的是單張還是整份營養紀錄？ | W3、W4 |
| Q-O | 平台是否完全取代現行「住院營養照護記錄」HIS 表單（病人來源、案別、監測項目），還是只取代營養評估／診斷／介入？ | W4 住院欄位範圍 |
| Q-Q／R | 是否跨院區？病患手機能否連到本平台（院內 Wi-Fi、對外網址）？ | 所有 API 加 `siteCode`；手機掃碼簽署可行性 |
| Q8 | 護理人員審核關卡是否在本專案範圍？ | F11、W1／W2 的 `pending-review` |
| Q4／5／7 | HIS 串接方式、Token 簽章（HMAC 或 RSA）、是否防重放 | 所有 API 認證；F17 |
| Q-L | 有無測試環境與測試病歷號？ | 目前只能用虛構病歷號（`10010881`–`10010883`） |

---

## 附錄：HIS 代碼表（取自 11/16 截圖辨識，請院方核對後放入 R24–R26）

**R24 飲食醫囑代碼（IDRS1001 批價代碼）**

| code | name | category |
|---|---|---|
| `DIET` | 營養門診諮詢（請先批價繳費，三天內至營養門診） | fee |
| `DIET1` | 一般飲食 | diet |
| `DIET2` | 一般灌食 Diet≤2500 卡（天） | tube-feeding |
| `DIET3` | 一般灌食 Diet>2500 卡（天） | tube-feeding |
| `DIET4` | 特殊飲食 | diet |
| `DIET5` | 複合式飲食 | diet |
| `03001C` | 膳食費（Diet Fee-GL） | fee |
| `47018C` | N-G feeding | tube-feeding |

**R25 飲食種類（INPS3001，22 種）**：`00` 不搭餐　`01` 普通餐　`02` 元氣餐　`03` 稀飯軟食　`04` 一般灌食≤2500卡　`05` 一般灌食>2500卡　`06` 全流飲食（自費）　`07` 營養調整灌食≤2500卡　`08` 營養調整灌食>2500卡　`09` 預解元素灌食≤1000卡　`10` 預解元素灌食1001–2000卡　`11` 預解元素灌食>2000卡　`12` 半流飲食（Bland-2）　`13` 月子餐　`14` 治療餐（Cure）　`15` 清流配方　`16` 溫和一期　`17` 禁食　`18` 免疫調節灌食≤1000卡　`19` 免疫調節灌食1001–2000卡　`20` 免疫調節灌食>2000卡　`21` 不搭餐加點

**R26 飲食限制類別（28 類）**：`01` 早餐❓　`02` 全素　`03` 糖尿病飲食　`04` 低油飲食　`05` 低普林飲食　`06` 低蛋白　`07` 低鹽飲食　`08` 低膽固醇　`09` 低渣飲食　`10` 高蛋白飲食　`11` 高纖飲食　`12` 黃豆飲食　`13` 肺阻塞（COPD）　`14` 限水飲食　`15` 未洗腎低蛋白　`16` 洗腎飲食　`17` 肝性低蛋白飲食　`18` 肝性高蛋白飲食　`19` 牛奶過敏飲食　`20` 敗血症元素飲食　`21` 腹瀉飲食　`22` 初一十五素　`23` 小兒管灌飲食　`24` 肝性無蛋白飲食　`25` 活力飲食　`26` 低碘飲食　`27` 清流質　`28` 連續管灌

> `01`「早餐」疑為畫面欄位而非限制類別；院方 A5 所稱「普通、軟食、灌食、NPO」是類別概念，NPO 約對應 `17` 禁食，需確認。

**本文件的限制**：11/16 PDF 的畫面截圖為辨識所得（代碼表、欄位名稱需院方核對）；PDF 內含真實病患資料，**本文未複製任何病患識別資料**，範例皆為虛構。`reference/` 原始檔請維持不外傳。
