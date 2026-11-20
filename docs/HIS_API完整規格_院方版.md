# 秀傳智慧衛教與營養照護平台 — HIS 介接 API 規格（院方版）

> 版本：v1.0 草案（2026-11-20）
> 對象：秀傳紀念醫院資訊室、昕力資訊
> 目的：說明平台要完整運作，**需要院方／HIS 提供哪些讀取 API、接收哪些寫入 API**，以及每支 API 的鍵、型別與欄位意義。
> 涵蓋依據：《糖尿病衛教系統規格書》全部需求（病歷檢索、看診情境、護理審核、簽核、歷史查詢、唯讀頁／PDF、同意書備援、身份交接、保存清除）＋ 11/16《營養師訪視病人流程》（住院訪視前資料查詢）＋ 11/17 門診營養表單欄位。
> 文中所有資料為**虛構示範**，病歷號、姓名、數值都不是真實病患。路徑與欄位是我方提案，**院方若已有既有介面，以院方為準，我方做轉換**。
> 標示：❓ ＝ 需院方評估（值域、來源、可行性或決策），彙整於 §7。

---

## 1. 整合範圍與情境

### 1.1 三條業務線與資料流

| 業務線 | 平台向 HIS 讀取 | 平台回寫 HIS |
|---|---|---|
| 衛教中心（糖尿病） | 病患、看診、檢驗、生理量測、診斷、用藥、個管既有紀錄、衛教項目代碼 | 衛教紀錄（含簽名、審核狀態）、簽名圖檔、單張 PDF、同意書備援 |
| 營養門診 | 上列＋門診名單、既有營養紀錄、營養品、NCP 選單、透析液、優先檢驗項目、食物份數換算 | 營養紀錄（含暫存）、簽名、衛教單張 |
| 營養住院 | 住院名單、住院基本資料、入院診斷、過去病史、飲食醫囑、伙食作業、用藥、TPR、護理記錄、檢驗、代碼表 | 住院營養紀錄 |

平台內部的 API（AI 判讀、紀錄儲存、PDF 即時組出、登入 session 等）屬平台自身，**不需院方開發，不在本文件範圍**。

**名詞**：HIS＝院內資訊系統（含 i 知了個管系統）；平台＝本專案開發的衛教／營養平台；讀取＝平台向 HIS 要資料；寫入＝平台把結果送回 HIS。「對應需求」欄中，「規格書 ①–⑤」指《糖尿病衛教系統規格書》§3 功能地圖的五個模組（①病歷檢索 ②AI 判讀與衛教 ③評估與簽核 ④紀錄產出與存取 ⑤系統層）；「11/16 A1–A10」指《營養師訪視病人流程》文件中 10 個【系統抓取重點】的編號（A1 住院基本資料、A2 入院診斷、A3 過去病史、A4 飲食醫囑與管灌、A5 伙食作業、A6 目前用藥、A7 TPR 表格、A8 轉入護理摘要、A9 最新護理記錄、A10 檢驗報告）。

### 1.2 紀錄存放情境（影響必開的 API）❓

此項（Q-A）尚未定案，兩種情境需開的 API 不同：

| 情境 | 說明 | 院方至少要開 |
|---|---|---|
| 一、平台自存 | 衛教／營養紀錄與簽名圖檔存在平台資料庫，HIS 只收「完成」的結構化欄位 | R01–R07、R11–R18 等讀取；W01、W02、W04、W05（結構化欄位） |
| 二、HIS 為準 | 紀錄、簽名、PDF 最終存在 HIS，平台歷史查詢與唯讀頁從 HIS 取 | 情境一全部＋R08、R09、R10、R13（須查得到平台寫入的資料）、W03、W07 |

### 1.3 入口與身份

- HIS 以網址開啟平台：`https://<平台>/?patientId=<病歷號>&token=<HIS 簽發的身份 Token>`；選用 `?viewSummary=<sessionId>` 直連唯讀檢視頁。
- Token 內容與驗證方式見附錄 B。此為連結約定，不是 REST API。
- 每次 API 呼叫都須能辨識「是哪位使用者操作」（稽核）。

---

## 2. 通則

| 項目 | 約定 |
|---|---|
| 位置與傳輸 | `https://<院方 API 主機>/api/v1`；僅限 HTTPS；僅限院內網路或 VPN，不對外網開放 |
| 格式 | JSON、UTF-8；欄位名稱英文 camelCase，中文只放在值裡 |
| 認證 | `Authorization: Bearer <token>`，由 HIS 簽發、平台驗證（HMAC 或 RSA，見 Q-K） |
| 病歷號 | **字串**，保留前導零（`"0000012"`），不可當數字處理 |
| 日期時間 | 建議 `YYYY-MM-DD`、`YYYY-MM-DDTHH:mm:ss+08:00`。HIS 各模組格式不同：住院醫囑 IDRS、門診營養表單為民國七碼（`1151004`），住院營養照護記錄為西元（`20261112`、`2026/11/12 14:09`），稽核欄為 `115/10/04`。❓ **請院方逐支 API 標註實際格式**，由我方轉換 |
| 數值 | 檢驗值同時給 `valueText`（原字串）與 `valueNumeric`（可轉才給，否則 `null`），因實際資料有 `(-)`、`N/A` |
| 空值 | 沒有就給 `null`，不要省略欄位、不要用空字串 |
| 成功回應 | `{ "data": …, "meta": { "requestId", "generatedAt", "total"（列表才有） } }` |
| 失敗回應 | `{ "error": { "code", "message", "requestId", "details"（選） } }` |
| 狀態碼 | 200＋空陣列＝查得到病患但沒資料；404 `PATIENT_NOT_FOUND` 僅用於病歷號不存在；400 `INVALID_PARAMETER`；401 `UNAUTHORIZED`；403 `FORBIDDEN`（角色無權限，如個管師不能做護理審核）；409 `CONFLICT`（紀錄已鎖定或已存在）；422 `VALIDATION_FAILED`（`details` 列欄位）；503 `HIS_UNAVAILABLE` |
| 重送保護 | 寫入類 POST（W01、W04、W06）須帶 `Idempotency-Key`；HIS 看到相同 key 回傳第一次結果，不重複新增 |
| 效能 | 單次查詢 5 秒內回應為佳 |
| 設計原則 | 只要畫面用到的欄位；除姓名外不需身分證、電話、地址。院方既有輸出格式優先沿用。HIS 能直接給的判斷（參考區間、異常旗標、eGFR）不由平台推算 |

優先順序：**P0** 衛教中心上線必要；**P1** 營養門診上線必要；**P2** 住院、統計與選配。

---

## 3. API 總覽

### 3.1 讀取（HIS → 平台）

| # | 方法與路徑 | 用途 | 對應需求 | 優先 |
|---|---|---|---|---|
| **A. 病患與就診** | | | | |
| R01 | `GET /patients/{chartNo}` | 病患基本資料 | 規格書 ①病歷檢索 | P0 |
| R02 | `GET /patients/{chartNo}/encounters` | 看診列表（判斷已看診／預做） | 規格書 ①看診情境切換 | P0 |
| R03 | `GET /patients/{chartNo}/vitals` | 身高、體重、血壓 | 規格書 ①基本資料 | P0 |
| R04 | `GET /patients/{chartNo}/diagnoses` | 診斷（ICD-10） | 規格書 ①臨床初診斷、衛教主題建議 | P0 |
| R05 | `GET /patients/{chartNo}/lab-results` | 檢驗結果 | 規格書 ②臨床指標判讀；11/16 A10 | P0 |
| R06 | `GET /patients/{chartNo}/medications` | 用藥（門診；住院生效中） | 營養門診用藥；11/16 A6 | P1 |
| **B. 衛教中心** | | | | |
| R07 | `GET /patients/{chartNo}/case-management-visits` | i 知了個管既有衛教紀錄 | 規格書 ④歷史、帶入上次 | P0 |
| R08 | `GET /education-records` | 衛教紀錄列表 ❓（情境二） | 規格書 ④歷史紀錄查詢 | P0 |
| R09 | `GET /education-records/{recordId}` | 單筆衛教紀錄 ❓（情境二） | 規格書 ④唯讀檢視頁、PDF | P0 |
| R10 | `GET /attachments/{attachmentId}` | 下載簽名圖檔／單張 PDF ❓（情境二） | 規格書 ④唯讀頁、PDF 即時組出 | P0 |
| R11 | `GET /reference/education-items` | 衛教 23 項、認知評估 10 項代碼 | 規格書 ③評估與簽核 | P0 |
| **C. 營養門診** | | | | |
| R12 | `GET /worklists/outpatient-nutrition` | 門診營養名單 | 11/17 清單 | P1 |
| R13 | `GET /patients/{chartNo}/nutrition-records` | 既有營養紀錄（帶入上次、歷史） | 11/09 帶入上次紀錄 | P1 |
| R14 | `GET /reference/nutrition-supplements` | 營養品清單與成分 | 營養品自動算熱量 | P1 |
| R15 | `GET /reference/ncp-terms` | 營養診斷（PES）／介入措施選單 | 11/17 NCP | P1 |
| R16 | `GET /reference/dialysate-products` | 腹膜透析藥水 | 腹膜透析門診 | P1 |
| R17 | `GET /reference/lab-panels` | 各門診種類優先顯示的檢驗項目 | 11/09 生化值排序 | P1 |
| R18 | `GET /reference/food-groups` | 食物類別與每份營養素換算 | 六大類份數計算 | P1 |
| **D. 住院（11/16 訪視前資料查詢）** | | | | |
| R19 | `GET /worklists/inpatient-nutrition` | 住院營養名單 | 11/16 訪視流程 | P2 |
| R20 | `GET /admissions/{admissionId}/header` | 住院基本資料 | 11/16 A1（IDRS1001） | P2 |
| R21 | `GET /admissions/{admissionId}/impression` | 入院診斷 Active／Inactive problem | 11/16 A2（IDRS1002） | P2 |
| R22 | `GET /admissions/{admissionId}/past-history` | 過去病史、手術史、過敏史 | 11/16 A3（IDRS1002） | P2 |
| R23 | `GET /admissions/{admissionId}/diet-orders` | 飲食醫囑與管灌處置 | 11/16 A4（IDRS1001） | P2 |
| R24 | `GET /admissions/{admissionId}/meal-orders` | 伙食作業（實際訂餐） | 11/16 A5（INPS3001） | P2 |
| R25 | `GET /admissions/{admissionId}/tpr-table` | TPR 表格數值 | 11/16 A7（NISQ1015） | P2 |
| R26 | `GET /admissions/{admissionId}/nursing-records` | 護理記錄 DART | 11/16 A8、A9 | P2 |
| **E. 代碼表** | | | | |
| R27 | `GET /reference/diet-order-codes` | 飲食醫囑／管灌處置代碼 | 11/16 A4 | P2 |
| R28 | `GET /reference/meal-diet-types` | 飲食種類（22 種） | 11/16 A5 | P2 |
| R29 | `GET /reference/meal-restrictions` | 飲食限制類別（28 類） | 11/16 A5 | P2 |
| **F. 統計** | | | | |
| R30 | `GET /statistics/dm-encounters` | 衛教率分母 | 11/09 匯出算衛教率 | P2 |

11/16 十項與 API 對應：A1→R20、A2→R21、A3→R22、A4→R23＋R27、A5→R24＋R28＋R29、A6→R06、A7→R25、A8／A9→R26、A10→R05。

### 3.2 寫入（平台 → HIS）

| # | 方法與路徑 | 用途 | 對應需求 | 優先 |
|---|---|---|---|---|
| W01 | `POST /education-records` | 衛教中心衛教紀錄（草稿、待審核、完成） | 規格書 ③回寫、護理審核關卡 | P0 |
| W02 | `PUT /education-records/{recordId}` | 更新同一筆：護理審核通過／退回 | 規格書 ③護理人員審核關卡 | P0 |
| W03 | `POST /attachments` | 上傳簽名圖檔、單張 PDF ❓（情境二） | 規格書 ③電子簽章、④PDF | P0 |
| W04 | `POST /nutrition-records` | 營養紀錄（門診／住院，含暫存） | 營養紀錄、11/09 暫存 | P1 |
| W05 | `PUT /nutrition-records/{recordId}` | 暫存→完成、補做／預做變更 | 11/09 暫存定義 | P1 |
| W06 | `POST /consent-exports` | 同意書備援：匯出衛教主題至院內同意書系統 ❓ | 規格書 ④同意書程式備援 | P0 |
| W07 | `DELETE /education-records/{recordId}`<br>`DELETE /attachments/{attachmentId}` | 保存期限屆滿清除 ❓（情境二） | 規格書 ④5 年逐筆清除 | P2 |

---

## 4. API 細項 — 讀取

### A. 病患與就診

#### R01　病患基本資料

查詢單一病患的姓名、性別、生日，供病患資訊卡顯示。平台自行以 `birthDate` 算年齡。

`GET /patients/{chartNo}`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `chartNo` | string | 病歷號 |
| `name` | string | 姓名（畫面顯示用） |
| `sex` | `M`／`F` | 性別 |
| `birthDate` | date | 出生日期 |
| `age` | integer | 年齡（HIS 已有現成值可給；與 `birthDate` 擇一也可） |

```json
{ "data": { "chartNo": "10010882", "name": "陳彰秀", "sex": "M", "birthDate": "1978-05-12", "age": 48 } }
```

#### R02　看診紀錄

取得病患看診日期列表。平台據 `status` 判斷「已看診（選看診日帶入當次資料）」或「尚未看診（預做）」情境。

`GET /patients/{chartNo}/encounters?from=&to=&type=`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `encounterId` | string | 就診序號（寫回時關聯用） |
| `type` | `OPD`／`IPD`／`ER` | 門診／住院／急診 |
| `visitDate` | date | 看診日期 |
| `department` | string | 科別 |
| `doctor` | `{id,name}` | 看診醫師（碼＋姓名，例 `M313 黃忠詠`） |
| `status` | `registered`／`seen`／`cancelled` | 掛號未看診／已看診／取消 |

#### R03　生理量測

`GET /patients/{chartNo}/vitals?from=&to=&latestOnly=true`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `measuredAt` | datetime | 量測時間 |
| `source` | string | 來源（門診護理、個管師、營養師…）。需要此欄是因同一病人身高曾出現 148 與 154 cm 兩種值，平台要知道哪筆較新、誰量的 |
| `heightCm`、`weightKg` | number／null | 身高、體重 |
| `bmi` | number／null | HIS 有算就給，否則平台自算 |
| `systolic`、`diastolic` | integer／null | 收縮壓、舒張壓（mmHg，兩欄分開）❓ 血壓在 HIS 的實際格式（Q-AB） |
| `heartRate` | integer／null | 心跳（住院） |

#### R04　診斷

`GET /patients/{chartNo}/diagnoses?activeOnly=true`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `icd10` | string | ICD-10-CM 碼（例 `E11.65`） |
| `name` | string | 診斷中文名稱 |
| `isPrimary` | boolean | 是否主診斷 |
| `diagnosedDate` | date／null | 診斷日期 |
| `source` | `outpatient`／`inpatient`／`problem-list` | 來源 |

平台依診斷建議衛教主題（`N18.*` → 腎病變；`E78.*` → 高血脂）。❓ CKD 分期是否有專屬診斷碼（N18.30–N18.5）或另有欄位；否則平台只能用 eGFR 推。

#### R05　檢驗結果

取回病患檢驗，**一列一個檢驗項目**。門診與住院共用；住院訪視需「住院期間及近期門診」可分開或合併查詢。顏色（正常黑、偏低藍、偏高紅）與項目勾選為前端行為，API 只需提供 `flag` 與完整項目。

`GET /patients/{chartNo}/lab-results`

| 參數 | 說明 |
|---|---|
| `from`、`to` | 檢驗日期區間，預設近 12 個月；趨勢圖最長回溯 **36 個月** |
| `itemCodes` | 逗號分隔檢驗碼；不給＝全部 |
| `latestOnly` | `true`＝每項只回最新一筆 |
| `setting` | `inpatient`／`outpatient`；不給＝全部 |
| `admissionId`／`encounterId` | 指定某次住院／就診 |
| `reportCategory` | 報告類別：生化、血液常規、HbA1C、尿液、凝血、血中氣體、血液其他 ❓ |

| 回傳鍵 | 型別 | 說明 |
|---|---|---|
| `collectedAt` | datetime | 採檢／檢驗時間 |
| `itemCode` | string | 檢驗碼（平台以此對應項目） |
| `itemName` | string | 檢驗名稱 |
| `valueText` | string | 原始結果字串 |
| `valueNumeric` | number／null | 可轉數字時的數值 |
| `unit` | string／null | 單位。同一檢驗碼請固定一種寫法（現有資料 `mg/gm` 與 `mg/g{creat}` 並存） |
| `referenceText` | string／null | 參考區間原文（`≦32`、`6~20`、`<5.7`） |
| `referenceLow`、`referenceHigh` | number／null | 參考上下限（結構化）。**請回傳該病人適用的區間**（Creatinine、HDL-C 隨性別年齡而異） |
| `flag` | `N`／`H`／`L`／null | 院方判定正常／偏高／偏低 |
| `orderDate` | date | 醫令日期（HIS 檢驗報告按「醫令日期＋報告類別」分組）❓ |
| `reportCategory` | string | 報告類別 ❓ |
| `reportId` | string | 同一份報告識別 ❓ |

**eGFR 由 HIS 提供**（HIS 自 1150130 起以 CKD-EPI 計算），平台不補算。

檢驗碼對照（取自院方 3 份檢驗 JSON）：

| 項目 | 碼 | 項目 | 碼 |
|---|---|---|---|
| HbA1c | 3010031 | 總膽固醇 | 2010011 |
| 葡萄糖 飯前／飯後／隨機 | 2010013／2010014／2010162 | 三酸甘油脂 | 2010012 |
| Cr（血） | 2010010 | HDL-C／LDL-C | 2010029／2010069 |
| eGFR | 2010189 | AST/GOT／ALT/GPT | 2010001／2010002 |
| UACR | 2010183 | BUN | 2010009 |

❓ **目前沒有檢驗碼，請院方補：Albumin、Na、K、Cl、CRP、Hgb、WBC**（11/16 指定重點項目）；另門診優先顯示可能用到 Ca、P、Mg、尿酸、胰島素、γ-GT、Ferritin、Hct、PTH、TSAT、PLT 等。

```json
{ "data": [ { "collectedAt": "2026-06-12T07:31:34+08:00", "itemCode": "3010031", "itemName": "醣化血色素",
  "valueText": "8.8", "valueNumeric": 8.8, "unit": "%", "referenceText": "<5.7",
  "referenceLow": null, "referenceHigh": 5.7, "flag": "H" } ], "meta": { "total": 1 } }
```

#### R06　用藥（門診＋住院）

門診：目前開立用藥（畫面格式 `1. Metformin 500mg 1# PO BID AC`）。住院：帶 `admissionId` 與 `activeOnly=true`，只回**生效中（未 DC）**的藥品，營養師重點看影響代謝與腸胃的 7 類。

`GET /patients/{chartNo}/medications?status=active&admissionId=&activeOnly=true`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `drugCode` | string | 院內藥碼 |
| `name`、`genericName` | string／string\|null | 藥名、學名 |
| `atcCode`、`category` | string／null | ATC 碼、院方自訂分類（沒有 ATC 時替代） |
| `drugClass` | `insulin`／`antidiabetic`／`vasopressor`／`corticosteroid`／`antibiotic`／`diuretic`／`laxative`／`other`／null | 7 類重點藥物 ❓ 分類依據（ATC、院內藥理分類或名單）院方未定義；無則給 `null`，平台以藥名關鍵字暫判並標示「推測」 |
| `dose` | string | 劑量（`500 mg`） |
| `quantityPerDose` | string／null | 每次量（`1#`、`300 IU`） |
| `frequency` | string | 頻次（`BID`、`HS`） |
| `timing` | string／null | 服藥時機 `AC`／`PC`／`HS`… |
| `route` | string | 途徑（`PO`、`SC`、`IP`、`NG`…） |
| `startDate`、`endDate` | date／null | 起訖 |
| `prescribedAt` | datetime／null | 處方時間 |
| `totalQuantity` | number／null | 總量 |
| `status` | `active`／`stopped` | 目前是否使用 |
| `admissionId` | string／null | 住院用藥所屬住院序號；門診為 `null` |
| `dcAt` | datetime／null | 停藥（DC）時間；住院只要 `null` 者 |
| `isSelfSupplied` | boolean | 自備藥（HIS 住院用藥有「自備藥」品項，如 `IPTSELF`） |
| `isHighAlert` | boolean | 高警訊藥品（HIS 以 ★ 標示） |

營養紀錄另有病人自費藥（如自費鈣片）由營養師在 W04 `medicationNotes` 自填，不需 HIS 開寫入用藥 API。

### B. 衛教中心

#### R07　個管系統既有衛教紀錄

讀取 i 知了個管系統中該病人過去的衛教紀錄，供歷史、帶入上次、生活習慣預填。

`GET /patients/{chartNo}/case-management-visits?from=&to=`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `visitId` | string | 個管紀錄編號 |
| `visitDate`、`labDate` | date／date\|null | 看診日期、基本檢驗日期 |
| `heightCm`、`weightKg` | number／null | 當次身高體重 |
| `systolic`、`diastolic` | integer／null | 當次血壓 |
| `labs` | object | `{ ac, hba1c, cr, egfr }`（個管表單上的數值） |
| `ckdStage` | string／null | 個管表單的 CKD 階段（`Stage3a`） |
| `comorbidities` | string[] | 勾選的相關疾病 |
| `medicationHistory` | string[] | 勾選的藥物史 |
| `usesInsulin` | boolean | 是否使用胰島素 |
| `educationItemCodes` | string[] | 當次勾選的衛教項目代碼（R11，共 23 項） |
| `assessments` | object | 10 項認知與遵從度評估 `{ internalKey: 選項值 }` |
| `lifestyle` | object | `{ smoking, drinking, betelNut, exercise }`；選項值請院方提供清單 ❓ |
| `nextFocus`、`remarks` | string／null | 下次加強項目、備註 |
| `educator` | `{id,name}` | 衛教人員 |
| `signedAt` | datetime／null | 完成時間 |

#### R08　衛教紀錄列表 ❓（情境二）

平台歷史紀錄查詢頁使用。若紀錄存在平台自己的資料庫（情境一）則不需此 API。

`GET /education-records?chartNo=&from=&to=&status=`

回傳為陣列，每筆為 R09 的摘要（`recordId`、`chartNo`、`educationDate`、`educationTime`、`educator`、`status`、`mode`、`completedAt`）。`meta.total` 帶筆數。

#### R09　單筆衛教紀錄 ❓（情境二）

唯讀檢視頁（QR 掃碼、歷史點選、HIS 深連結）與 PDF 即時組出使用。

`GET /education-records/{recordId}`

回傳內容＝W01 全部欄位，另加：

| 鍵 | 型別 | 說明 |
|---|---|---|
| `recordId` | string | HIS 紀錄編號 |
| `status` | `draft`／`pending-review`／`completed` | 狀態 |
| `reviewer` | `{id,name}`／null | 護理審核人員 |
| `reviewedAt` | datetime／null | 審核時間 |
| `rejectReason` | string／null | 退回原因 |
| `createdAt`、`completedAt` | datetime／datetime\|null | 建立時間、完成時間（保存期限以 `completedAt` 計） |

#### R10　下載附件 ❓（情境二）

`GET /attachments/{attachmentId}`：回應本體為檔案，`Content-Type` 為 `image/png`（簽名）或 `application/pdf`（單張）。供唯讀頁與 PDF 即時組出使用；平台不長期保存 PDF。

#### R11　衛教項目與認知評估代碼

`GET /reference/education-items`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `educationItems[].code` | string | 個管系統實際代碼 ❓ **請院方補**（目前以 `EDU01…` 暫代） |
| `educationItems[].internalKey` | string | 平台內部鍵（已固定，見附錄 A.4） |
| `educationItems[].label` | string | 項目名稱（共 23 項，順序與個管「衛教作業」頁籤一致） |
| `assessmentFields[].code` | string | 評估項目代碼 ❓ 請院方補（暫代 `ASM01…`） |
| `assessmentFields[].internalKey`、`label` | string | 內部鍵、名稱（共 10 項） |
| `assessmentFields[].options` | string[] | 選項（如 `了解`／`加強`／`不了解`）。這 10 項是個管師主觀填寫，無預設值，未填就不送 |

### C. 營養門診

#### R12　門診營養名單

`GET /worklists/outpatient-nutrition?date=`；選用參數：`siteCode`（彰秀／濱秀／竹秀 ❓ 是否跨院區）、`chartNo`、`clinicType`、`listType`（`follow-up` 追蹤名單／`pre-registered` 預掛名單）

| 鍵 | 型別 | 說明 |
|---|---|---|
| `chartNo`、`name`、`sex`、`age` | — | 病患 |
| `encounterId` | string | 就診序號 |
| `formNo` | string／null | 營養表單單號（HIS 紀錄主鍵） |
| `csNo` | string／null | 住院號 |
| `scheduledTime` | string | 預約時段 |
| `clinicType` | string | 門診種類，值域見附錄 A.5 |
| `caseDoctor` | `{id,name}` | 收案醫師 |
| `orderCode` | string／null | 醫令代號（LDM1…） |
| `referralReasons` | string[] | 轉介原因（癌症營養門診） |
| `recordStatus` | `null`／`DRAFT`／`COMPLETED` | 該病人當日紀錄狀態（`null`＝未填寫）。值域比照 HIS 評估狀態；暫存查詢依據 |

#### R13　既有營養紀錄

供「帶入上次紀錄」與歷史查詢。

`GET /patients/{chartNo}/nutrition-records?from=&to=&latestOnly=true`

欄位與 W04 寫入內容相同，另加：

| 鍵 | 型別 | 說明 |
|---|---|---|
| `recordId`、`formNo` | string | HIS 紀錄編號、單號 |
| `status` | `DRAFT`／`COMPLETED` | 暫存／已完成病歷 |
| `completedAt` | datetime／null | 完成時間 |
| `createdBy`、`updatedBy` | `{id,name}` | 稽核（建立人 CREID、修改人 UPDID） |
| `createdAt`、`updatedAt` | datetime | 稽核（建立日期 CREDATE、修改日期 UPDATE；HIS 格式 `115/10/04`） |

#### R14　營養品清單與成分

`GET /reference/nutrition-supplements?active=true`。目前平台只有 4 個示意品項；❓ 院方 11/09 已承諾提供臨床使用清單與成分表。

| 鍵 | 型別 | 說明 |
|---|---|---|
| `code`、`name` | string | 品項代碼、品名（含品牌） |
| `category` | string | 一般／糖尿病／腎臟病／高蛋白／其他 |
| `servingUnit`、`servingSize` | string | 份量單位（罐、匙、包）、每份容量（`237 mL`） |
| `kcalPerServing`、`proteinGPerServing` | number | 每份熱量、蛋白質 g |
| `carbGPerServing`、`fatGPerServing` | number／null | 每份醣類、脂質 g |
| `sodiumMg`、`potassiumMg`、`phosphorusMg` | number／null | 腎臟病人用 |
| `active` | boolean | 是否仍使用（停用不刪） |

#### R15　NCP 營養診斷與介入措施選單

`GET /reference/ncp-terms?type=diagnosis|intervention`。院方 11/09 回覆維護權限在 HIS，平台只讀。

| 鍵 | 型別 | 說明 |
|---|---|---|
| `code` | string | NCP 代碼（`NI-5.8.2`） |
| `type` | `diagnosis`／`intervention` | 營養診斷／介入措施 |
| `domain` | string | 領域（NI 攝入、NC 臨床、NB 行為環境） |
| `term` | string | 用語，以 HIS 清單為準（HIS 為「醣類攝取過量」） |
| `defaultEtiology` | string／null | 常用病因（PES 的 E） |
| `clinicTypes` | string[] | 適用門診種類；空陣列＝全部 |
| `active` | boolean | 是否啟用 |

#### R16　腹膜透析藥水

`GET /reference/dialysate-products`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `code`、`name` | string | 例 `PD-2.5`、`葡萄糖 2.5%` |
| `kind` | `glucose`／`icodextrin` | 葡萄糖／愛多尼爾 |
| `glucosePercent` | number／null | 葡萄糖濃度（icodextrin 為 `null`） |
| `volumeOptionsMl` | integer[] | 常用容量（mL） |
| `isGlucose` | boolean | 是否葡萄糖透析液 |

❓ 愛多尼爾（Extraneal，非葡萄糖）的熱量換算請院方提供。

#### R17　各門診種類優先顯示的檢驗項目

`GET /reference/lab-panels`：回傳 `[{ clinicType, itemCodes[] }]`。排序屬臨床判斷 ❓ 請院方定義，平台照順序顯示。

#### R18　食物類別與每份營養素

`GET /reference/food-groups`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `groupCode` | string | 類別代碼 |
| `name` | string | 類別名稱。HIS 表單為新制：全穀雜糧類、豆魚蛋肉類、蔬菜類、水果類、油脂堅果類；❓ 採新制或舊制（五穀根莖、豆魚肉中脂、奶類全脂…）請院方確認 |
| `kcalPerServing`、`proteinGPerServing`、`fatGPerServing`、`carbGPerServing` | number | 每份營養素（影響所有份數換算）❓ 以院方為準 |

### D. 住院（11/16 訪視前資料查詢）

訪視三階段：①訪視前資料查詢 → ②床邊訪視 → ③回電腦完成營養記錄。臨床營養訪視以住院醫囑作業為主要查詢系統，R19–R26 即①所需資料。

#### R19　住院營養名單

`GET /worklists/inpatient-nutrition?date=`：欄位同 R12，另加 `admissionId`、`ward`（護理站）、`bed`（床號）、`admitDate`（住院日）。

#### R20　住院基本資料（11/16 A1）

來源：住院醫囑作業 IDRS1001 表頭。

`GET /admissions/{admissionId}/header`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `admissionId`、`chartNo` | string | 住院序號、病歷號 |
| `csNo` | string | 住院號 CSNO |
| `bed` | string | 床號（例 `AJ03`） |
| `age`、`sex` | integer、`M`／`F` | 年齡、性別 |
| `admitDate` | date | 住院日 |
| `ward`、`department` | string | 護理站、科別 |
| `insuranceType` | string | 保險身份（健保／一般） |
| `lengthOfStay`、`standardLengthOfStay` | integer／integer\|null | 住院天數、標準天數（畫面「2／9」） |
| `drgCode` | string／null | DRG 碼 |
| `attendingDoctor`、`ordersDoctor` | `{id,name}` | 主治醫師、醫囑醫師 |
| `allergySummary` | string／null | 過敏卡摘要 |

```json
{ "data": { "admissionId": "ADM-20261112-003", "chartNo": "10010883", "csNo": "L000001", "bed": "AJ03",
  "age": 79, "sex": "F", "admitDate": "2026-11-12", "ward": "AJ", "department": "心臟內科",
  "insuranceType": "健保", "lengthOfStay": 2, "standardLengthOfStay": 9, "drgCode": null,
  "attendingDoctor": { "id": "D0456", "name": "陳醫師" }, "ordersDoctor": { "id": "D0123", "name": "林醫師" },
  "allergySummary": "無藥物、食物過敏記錄" } }
```

#### R21　入院診斷（11/16 A2）

來源：入院病摘 IDRS1002 左側 Impression。院方說明：舊系統「入院診斷」來自此欄位；新系統取 Active problem（入院診斷）與 Inactive problem（既有慢性病）。HIS 為自由文字，格式如下：

```
Active problem
1) Acute respiratory failure with intubation on 2026/11/12
Inactive problem
1) Hypertension
2) Type 2 DM
```

`GET /admissions/{admissionId}/impression`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `activeProblems` | `[{seq,text,icd10}]` | Active problem＝入院診斷；`icd10` 無則 `null` ❓ |
| `inactiveProblems` | `[{seq,text,icd10}]` | Inactive problem＝既有慢性病 ❓ |
| `rawText` | string | Impression 原文 |
| `authoredAt` | datetime／null | 病摘撰寫時間 |

❓ 若院方只能提供 `rawText`，平台依標題與編號自行解析（錯誤率較高）；HIS 若另有結構化 problem list（ICD／ProblemList 畫面有編號與英文名稱），請改由該來源提供。

#### R22　過去病史（11/16 A3）

來源：入院病摘 IDRS1002 左側 Past History。

`GET /admissions/{admissionId}/past-history`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `systemicDisease` | `[{category,status,note}]` | 系統性疾病史。`category`：`DM`／`HTN`／`Heart`／`Pulmonary`／`Renal`／`Liver`／`Others`；`status`：`with-medication`（with medication control）／`denied`／`other`；`note` 例 `with medication control at 彰秀醫院` ❓ |
| `surgicalHistory` | string／null | 手術史（例 `denied`） |
| `allergy` | `{food,drug,text}` | 過敏史（例 `denied food or drug allergy`） |
| `medicationHistory` | `[{orderDate,drugCode,drugName,perDose,unit,frequency,route,days,totalQuantity}]` | 病摘列出的用藥史（選配） |
| `rawText` | string | Past History 原文 |

❓ 同 R21：HIS 為自由文字，結構化來源請院方評估。

#### R23　飲食醫囑與管灌處置（11/16 A4）

來源：IDRS1001「護理指示」頁籤。只回飲食醫囑與管灌處置（代碼見 R27），不回其他護理處置。

`GET /admissions/{admissionId}/diet-orders?activeOnly=true`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `orderId`、`orderNo` | string | 識別碼、單號 |
| `orderCode` | string | 醫令代碼（`DIET4`、`47018C`） |
| `orderName` | string | 醫令名稱（`特殊飲食`、`N-G feeding ---天`） |
| `category` | `diet`／`tube-feeding` | 飲食醫囑／管灌處置 |
| `description` | string／null | 說明欄（例 `NG`） |
| `route` | string／null | 途徑（例 `NG`）❓ HIS 畫面顯示於「說明」，是否有獨立欄位待確認 |
| `frequency`、`unit` | string／null | 頻率（`QD`）、單位（`次`） |
| `perDose` | number／null | 次劑量（例 `222`，管灌處置列） |
| `orderedAt` | datetime | 開立時間 |
| `startAt` | datetime／null | 開始時間 |
| `discontinuedAt` | datetime／null | 停止（DC）時間；`null`＝仍有效 |
| `orderedBy` | `{id,name}` | 開立人員 |

#### R24　伙食作業：實際訂餐（11/16 A5）

來源：伙食作業 INPS3001。營養師需知病人**實際吃什麼**，而非醫囑開什麼。

`GET /admissions/{admissionId}/meal-orders`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `mealSlots` | string[] | 搭餐時段（早餐／午餐／晚餐） |
| `dietType` | `{code,name}` | 飲食種類 `00`–`21`（R28）❓ |
| `restrictions` | `[{code,name}]` | 飲食限制類別，可複選 `01`–`28`（R29）❓ |
| `tube.hasNg` | boolean | 有 NG／無 NG |
| `tube.ngInsurance` | `健保`／`自費`／null | NG 費別 |
| `tube.jejunostomy` | boolean | 空腸造口 |
| `tube.kcal` | number／null | 設定熱量（kcal）（畫面「熱量 1400 克/卡」） |
| `tube.proteinG` | number／null | 蛋白質（g／天） |
| `tube.saltG` | number／null | 加鹽量（g／天） |
| `familyMeals` | `[{name,code,mealSlots,remark}]` | 家屬餐（家屬一、家屬二、其他餐）（選配） |
| `patientNotes`、`tubeInstruction` | string／null | 患者注意事項、管灌指示（選配） |
| `updatedAt` | datetime | 異動時間 |

❓ 伙食作業是否有可呼叫的介面？`tube.proteinG`／`saltG` 為 0 代表「未設定」還是「設 0」？

```json
{ "data": { "mealSlots": ["早餐","午餐","晚餐"], "dietType": { "code": "07", "name": "營養調整灌食<=2500卡" },
  "restrictions": [ { "code": "03", "name": "糖尿病飲食" } ],
  "tube": { "hasNg": true, "ngInsurance": "健保", "jejunostomy": false, "kcal": 1400, "proteinG": 0, "saltG": 0 },
  "familyMeals": [], "patientNotes": null, "tubeInstruction": null, "updatedAt": "2026-11-12T10:22:00+08:00" } }
```

#### R25　TPR 表格數值（11/16 A7）

來源：護理資訊系統 NISQ1015 TPR 的**下方表格**。院方明說不需上方折線圖，也不需體溫、脈搏、呼吸。以「住院日數」為欄；畫面「IO 差異（1 日／3 日）」由平台以 `intakeMl − outputMl` 計算。

`GET /admissions/{admissionId}/tpr-table?fromDay=&toDay=`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `hospitalDay` | integer | 住院日數（第幾天） |
| `date` | date | 對應日期 |
| `heightCm`、`weightKg` | number／null | 身高、體重（H/W） |
| `intakeMl` | number／null | 每日攝入量（Intake） |
| `outputMl` | number／null | 每日排出量合計（Output） |
| `urineMl` | number／null | 排出：尿量（大小便之小便） |
| `stoolCount` | integer／null | 排出：排便次數（大小便之大便） |
| `drainageMl` | number／null | 引流量（畫面有，選配） |
| `fingerStickGlucose` | `[{measuredAt,valueMgDl}]` | 指尖血糖，一天可多筆 |

❓ 表格是否有可直接查詢的資料來源（不經畫面）、欄位名稱與單位。

#### R26　護理記錄 DART（11/16 A8、A9）

來源：護理記錄，DART 格式（D＝Data、A＝Action、R＝Response）。兩種用法：

- A8：`focus=轉入護理摘要`，取入院護理摘要全文。平台端再「過濾冗長交班文字、只擷取核心病情段落」（入院主訴與症狀、緊急醫療處置、已執行檢查）；**擷取由平台處理，不是 API 的責任**。該記錄的 D 段常把生命徵象、血氣、生化數值整串貼入，內容很長。
- A9：`latest=N` 取最新幾筆純文字。營養師要在文字中找：實際進食量、管灌消化（反抽量）、腸胃道症狀（噁心嘔吐腹瀉便秘）、意識與活動力、呼吸器使用（如 PCV 40%）。

`GET /admissions/{admissionId}/nursing-records?focus=&latest=&from=&to=`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `recordId` | string | 記錄編號 |
| `recordedAt` | datetime | 記錄時間（例 `2026-11-12 09:55`） |
| `focus` | string | Focus 標題（`轉入護理摘要`、`消化差`、`約束護理`、`抽血檢驗異常`…）❓ 值域；入院護理摘要是否固定為「轉入護理摘要」 |
| `text` | string | 記錄**純文字全文**（含 D／A／R 段落） |
| `bed` | string | 記錄時所在床位 |
| `department` | string | 科別（記錄抬頭） |
| `author` | `{id,name}`／null | 記錄人員 |

### E. 代碼表

#### R27　飲食醫囑／管灌處置代碼

`GET /reference/diet-order-codes`：`[{ code, name, category }]`，`category` 為 `diet`／`tube-feeding`／`fee`。內容見附錄 A.1。

#### R28　飲食種類（伙食作業，22 種）

`GET /reference/meal-diet-types`：`[{ code, name }]`，`00`–`21`。內容見附錄 A.2。

#### R29　飲食限制類別（伙食作業，28 類）

`GET /reference/meal-restrictions`：`[{ code, name }]`，`01`–`28`。內容見附錄 A.3。

### F. 統計

#### R30　衛教率分母

衛教率＝「有衛教的人次」÷「應衛教的人次」。前者平台自有，**後者只有 HIS 知道**。

`GET /statistics/dm-encounters?from=&to=&department=`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `from`、`to` | date | 區間 |
| `eligibleEncounters` | integer | 應衛教人次 |
| `eligibleDefinition` | string | 「應衛教」條件的文字說明 ❓ 條件由院方定義（例：ICD-10 E10–E14 為主診斷、已收案、`status=seen`） |

---

## 5. API 細項 — 寫入

### W01　衛教中心衛教紀錄（新增）

衛教完成後回寫。個管師簽名後狀態為 `pending-review`，等護理人員審核（W02）。

`POST /education-records`　Header：`Idempotency-Key`

| 鍵 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `chartNo` | string | ✔ | 病歷號 |
| `encounterId` | string／null | | 關聯就診序號；預做時為 `null` |
| `mode` | `post-visit`／`pre-visit` | ✔ | 已看診／預做（尚未看診） |
| `educationDate` | date | ✔ | 衛教日期（預做為手動輸入） |
| `educationTime` | `HH:mm` | ✔ | 衛教時間 |
| `educator` | `{id,name}` | ✔ | 衛教人員（取自身份 Token，不由畫面輸入） |
| `educationItemCodes` | string[] | ✔ | 勾選的衛教項目代碼（R11） |
| `assessments` | object | | `{ "<internalKey>": "選項值" }`，只送有填的 |
| `nextFocus` | string | | 下次加強項目 |
| `remarks` | string | | 備註（平台會把「勾選依據」自動寫入，因 23 項勾選沒有地方放原因） |
| `status` | `draft`／`pending-review`／`completed` | ✔ | 暫存／個管師已簽名待護理審核／護理通過正式存檔 |
| `signatures` | `{educator,patient}` | | 簽名圖檔 `attachmentId`（先用 W03 上傳；情境一為平台檔案網址） |
| `source` | `"cs-platform"` | ✔ | 固定值，方便 HIS 區分來源 |

回應 `201`：`{ "data": { "recordId", "status", "createdAt" } }`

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

### W02　衛教紀錄更新／護理審核

`PUT /education-records/{recordId}`：送完整內容（同 W01），另加下列欄位。

| 鍵 | 型別 | 說明 |
|---|---|---|
| `status` | string | `pending-review → completed`（通過，正式存檔回寫）；`pending-review → draft`（退回個管師） |
| `reviewer` | `{id,name}` | 護理審核人員（通過或退回時必填；僅護理人員角色可，否則 `403`） |
| `reviewedAt` | datetime | 審核時間 |
| `rejectReason` | string／null | 退回原因 |

已是 `completed` 再 PUT 一律回 `409 CONFLICT`（之後不可修改）。❓ 若 HIS 個管系統既有「護理人員審視後存檔」機制，平台只負責正確回寫欄位；若 HIS 沒有此機制，是否由本專案協助開發，或由平台提供審核狀態（Q-Z）。

### W03　附件上傳 ❓（情境二）

上傳電子簽名圖檔（PNG，每張約 30–50 KB）與單張 PDF。

`POST /attachments`（`multipart/form-data`）

| 鍵 | 型別 | 說明 |
|---|---|---|
| `file` | binary | 檔案本體 |
| `kind` | `signature`／`flyer` | 簽名 PNG／衛教單張 PDF |
| `chartNo` | string | 病歷號 |
| `role` | `educator`／`patient`／`reviewer` | 簽名者角色（`kind=signature` 才需要） |

回應：`{ "data": { "attachmentId", "contentType", "sizeBytes" } }`。五年容量估算約 2.3 GB（年 6,000 人次暫定值）。❓ 單張歸檔格式：HIS 表單要求「確認存檔並回寫 EMR（PDF/A 歸檔）」，歸檔的是單張還是整份營養紀錄、PDF/A 版本請院方說明。

### W04　營養照護紀錄（新增，含暫存）

門診與住院共用。暫存＝`status:"DRAFT"`，必填可空；定義（院方 11/09）：衛教完、簽完名但紀錄未完成，之後回來再按完成。

`POST /nutrition-records`　Header：`Idempotency-Key`

**共通欄位**

| 鍵 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `chartNo` | string | ✔ | 病歷號 |
| `encounterId` | string | | 關聯就診序號 |
| `csNo`、`formNo` | string | | 住院號；單號（HIS 紀錄主鍵，更新時帶） |
| `setting` | `outpatient`／`inpatient` | ✔ | 門診／住院 |
| `clinicType` | string | 門診必填 | 門診種類，值域見附錄 A.5 |
| `dmMode` | `normal`／`make-up`／`pre-visit`／null | | 糖尿病門診才有：一般／補做／預做（人工勾選）❓ 補做、預做是否為 HIS 既有欄位 |
| `status` | `DRAFT`／`COMPLETED` | ✔ | 比照 HIS 評估狀態 |
| `dietitian` | `{id,name}` | ✔ | 營養師（碼＋姓名，如 `6904 洪可紜`） |
| `doctor` | `{id,name}` | | 看診醫師 |
| `recordDate` | date | ✔ | 看診／訪視日期 |
| `anthropometrics` | object | | `{ heightCm, weightKg, bmi, systolic, diastolic, edema }`；`edema` 為 boolean（水腫是／否） |
| `weightBasis` | `IBW`／`ADJ`／`ACT` | | 目標計算的體重基準：理想／調整／現有 |
| `referenceWeightKg` | number | | 依上欄算出的基準體重 ❓ 調整體重公式請院方確認 |
| `lifestyle` | object | | `{ smoking, drinking, betelNut, exerciseNote }`。抽菸、飲酒、檳榔：`戒`／`無`／`有`；`exerciseNote` 為單一文字（例「每週社區公園散步3次，每次30分」） |
| `dietRecall` | object | | `{ text, pattern, problem }`：`text` 為 24 小時飲食自由文字；`pattern` 飲食型態（如 定時定量）；`problem` 飲食問題 |
| `targets` | object | | `{ calcMode, kcalPerKg, kcal, proteinGPerKg, proteinG, mealCount }`；`calcMode` 為熱量模式（如「簡易法」）❓ 預設係數請院方確認（HIS 示例 30 kcal/kg） |
| `foodGroups` | array | | `[{ groupCode, recommendedServings, actualServings, actualPercent, achievementRate }]`：六大類建議份數／實際攝取／實際佔比／達成率；`groupCode` 見 R18 |
| `mealPlan` | object | | `{ "<餐別>": { "<groupCode>": 份數 } }`，逐餐建議份數（早餐、早點、午餐、午點、晚餐、晚點） |
| `supplements` | array | | `[{ code, servings, mealSlot, kcal, proteinG }]`；`kcal`、`proteinG` 為平台算出，供 HIS 核對 |
| `diagnoses` | array | | `[{ domain, ncpCode, problem, etiology, signs }]`：NCP 的類別（NI／NC…）、P、E、S；可多筆 |
| `interventions` | array | | `[{ ncpCode, text }]` |
| `education` | array | | `[{ item, score }]` 營養教育項目與評分 |
| `learningAssessment` | object | | `{ willingness, comprehension, postEducationCognition, behaviorChange }`：學習意願、理解力＝`佳`／`可`／`差`；衛教後認知＝`完全了解`／`普通了解`；行為改變＝`執行力佳`／`執行力可`／`嘗試改變` |
| `followUp`、`medicationNotes` | string | | 追蹤重點；病人自費藥自填 |
| `customRemark` | string | | 自費諮詢／高級健檢的自由文字備註 |
| `flyer` | object | | `{ attachmentId, qrUrl, aiGeneratedContent, reviewedContent, regenerateCount }`：保存 AI 原稿與營養師修改版（稽核改了什麼）、重新生成次數 |
| `patientSignatureAttachmentId` | string／null | | 病患簽名 |
| `clinicExtra` | object | | 各門診種類專屬欄位，見下表 |

**`clinicExtra`（依 `clinicType`）**

| clinicType | 欄位與規則 |
|---|---|
| `HD` 血液透析 | `preWeightKg`（透析前體重）、`postWeightKg`（透析後體重）、`preDehydrationKg`（預脫水重量）。預脫水重量＝透析前 − 透析後，唯讀，平台算好隨紀錄送出，HIS 可重算核對。HIS 沒有乾體重欄位 ❓ |
| `PD` 腹膜透析 | `totalVolumeMl`（每日總容量 mL）、`avgGlucosePercent`（平均葡萄糖濃度 %）、`absorbedGlucoseG`（估算吸收葡萄糖 g）、`absorbedKcal`（透析吸收熱量）、`rows[{productCode,volumeMl}]`（選配，可 2 種以上藥水）。算法：含糖量 g＝mL × % ÷ 100 → × **65%** 吸收 → × **3.4 kcal/g**（例：8000 mL × 1.5% ＝ 120 g → 78.0 g → 265.2 kcal）；吸收熱量加算入全日熱量，並於建議份數折抵主食份數（HIS 示例 1.8 份）。❓ 65% 是否為院內標準 |
| `ONCOLOGY` 癌症營養 | `cancerTypes[]`（癌別 ❓ 清單：畫面稱 14 大癌別，門診原型列 8 項、住院表單列 15 項）、`treatments[]`（電療 RT／化療 CT／標靶）、`referralReasons[]`（體重下降、攝食不足…）、`referralOtherText`、`pgsga`（Scored PG-SGA：`weight`、`intake`、`symptoms`、`activity`、`totalScore`；第 3 項新增「無」選項＝0 分並清除其他症狀）。❓ 完整 PG-SGA 量表（第 5 項以後）尚未提供，是否需要請評估 |
| `PARKINSON` 帕金森氏症 | `{ stageSystem, stage }` ❓ 院方 11/09 回覆傾向去除分期，確認前不送 |
| 其他 | 使用 `customRemark` |

**住院額外欄位（`setting:"inpatient"`）**：`admissionId`、`visitNote`（訪視紀錄備註，回寫 HIS「腸道靜脈營養 › 備註」）、`ncp`（診斷／介入，沿用上列結構）。❓ 若平台要取代整份 HIS「住院營養照護記錄」表單，另需 `patientSources[]`（病人來源多選：篩選、Tube Feeding、會診、治療餐、癌症、HCC、出院轉介、SICU、MICU、NICU、NCU、CCU、RCC、護理轉介、其它）、`caseType`（新收案／追蹤）、監測項目。

回應 `201`：

| 鍵 | 型別 | 說明 |
|---|---|---|
| `recordId`、`formNo` | string | HIS 紀錄編號、單號 |
| `status` | `DRAFT`／`COMPLETED` | |
| `createdBy`、`updatedBy` | `{id,name}` | 稽核：建立人 CREID、修改人 UPDID |
| `createdAt`、`updatedAt` | datetime | 稽核：建立日期 CREDATE、修改日期 UPDATE |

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

### W05　營養紀錄更新

`PUT /nutrition-records/{recordId}`：送完整內容（同 W04）。

- 暫存 → 完成：`status:"COMPLETED"`，HIS 端驗證必填；**完成後不可再改**，需修正由 HIS 端開修訂流程 ❓（Q-F）。
- 補做／預做狀態變更：更新 `dmMode`。
- 平台回頭完成暫存的流程：先 `GET /patients/{chartNo}/nutrition-records?latestOnly=true`（R13）取得 `DRAFT`，補完後 `PUT`。

### W06　同意書備援匯出 ❓

線上電子簽名無法使用時，平台把當次衛教主題同步匯出至院內同意書系統（衛教說明書）。❓ 院內同意書系統的介接方式（API、檔案、列印）目前沒有任何文件，請院方評估。

`POST /consent-exports`　Header：`Idempotency-Key`

| 鍵 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `chartNo` | string | ✔ | 病歷號 |
| `recordId` | string／null | | 對應的衛教紀錄 |
| `educationDate` | date | ✔ | 衛教日期 |
| `educator` | `{id,name}` | ✔ | 衛教人員 |
| `items` | `[{code,label}]` | ✔ | 衛教主題（代碼見 R11 與名稱） |
| `reason` | `"e-signature-unavailable"` | ✔ | 匯出原因 |

回應 `201`：`{ "data": { "exportId", "status" } }`。

### W07　保存期限屆滿清除 ❓（情境二）

規格書要求每筆紀錄在「滿 5 年的那一刻」逐筆銷毀（以 `completedAt` 判斷）。僅當紀錄與附件存在 HIS 時需要；情境一由平台自行清除。

`DELETE /education-records/{recordId}`、`DELETE /attachments/{attachmentId}`

| 鍵 | 型別 | 說明 |
|---|---|---|
| `reason` | `"retention-expired"` | 刪除原因（query 或 body） |

執行順序為：先刪附件並確認成功 → 寫入刪除日誌（誰、何時、哪些 id、原因）→ 再刪紀錄；順序不可顛倒。❓ 5 年是否為法規下限、刪除前是否需通知或更長封存期（Q-AC）。

---

## 6. 與平台既有部分的銜接

| 規格書項目 | HIS 端要做的事 |
|---|---|
| 看診情境（已看診／預做） | R02 提供 `status`；W01 `mode` 區分 |
| 護理人員審核關卡 | W01／W02 狀態流轉；角色由 Token 帶入 |
| 唯讀 URL／QR／PDF | 情境二時開 R08、R09、R10；情境一無 HIS 端工作 |
| 同意書備援 | W06 |
| 身份交接、角色權限 | 附錄 B 的 Token；`role` 欄位格式見 Q6 |
| 歷史查詢 | 情境一：R07、R13 提供 HIS 既有歷史；情境二：另加 R08 |
| 5 年清除 | 情境二：W07 |

---

## 7. 需院方評估事項（❓ 彙整）

| 編號 | 事項 | 影響的 API |
|---|---|---|
| Q-A | 衛教與營養紀錄最終存在 HIS 還是平台資料庫？HIS 是否接收簽名圖檔與單張 PDF？（決定 §1.2 情境） | R08–R10、R13、W03、W07 |
| Q-B | 衛教 23 項、認知評估 10 項在個管系統的實際代碼 | R11、W01 |
| Q-C | 缺檢驗碼項目：Albumin、Na、K、Cl、CRP、Hgb、WBC 及其他門診優先項目 | R05、R17 |
| Q-D | 各門診種類優先顯示的檢驗項目與順序 | R17 |
| Q-E | 暫存如何在 HIS 查詢、名單是否顯示；補做／預做是否為 HIS 既有欄位 | R12、W04 |
| Q-F | `COMPLETED` 後如需修正的流程；是否允許撤銷完成 | W02、W05 |
| Q-G | 營養品清單與成分、愛多尼爾熱量換算、調整體重公式 | R14、R16、W04 |
| Q-H | NCP 診斷與介入措施選單內容與維護方式 | R15 |
| Q-I | 帕金森氏症分期是否需要 | W04 |
| Q-J | 「應衛教」人次的定義 | R30 |
| Q-K | 身份 Token 簽章（HMAC 或 RSA）、是否防重放；HIS 以導頁或嵌入方式開啟平台 | 全部 |
| Q-L | 是否有測試環境與測試病歷號 | 全部 |
| Q-M | 住院重點 7 類藥物的分類依據（ATC、院內藥理分類或名單） | R06 |
| Q-N | PDF/A 歸檔對象（單張或整份）與版本 | W03、W04 |
| Q-O | 平台是否完全取代現行「住院營養照護記錄」表單（病人來源、案別、監測項目） | W04 住院欄位 |
| Q-P | Impression、Past History 能否提供結構化欄位（problem list 的 ICD 與編號） | R21、R22 |
| Q-Q | 是否跨院區（彰秀、濱秀、竹秀）；若是，所有 API 加 `siteCode` | 全部 |
| Q-R | 病患手機能否連到平台（院內 Wi-Fi、對外網址），以支援手機掃碼簽署 | W01、W04 |
| Q-S | 六大類食物名稱採新制或舊制、每份營養素換算以誰為準 | R18、W04 |
| Q-T | 熱量簡易法預設係數（HIS 示例 30）、PD 吸收率 65% 是否為院內標準 | W04 |
| Q-U | 血液透析是否保留乾體重 | W04 |
| Q-V | 癌別實際清單 | W04 |
| Q-W | DART `focus` 值域；入院護理摘要是否固定為「轉入護理摘要」 | R26 |
| Q-X | NISQ1015 TPR 表格是否有可直接查詢的資料來源 | R25 |
| Q-Y | 伙食作業 INPS3001 是否有可呼叫介面；管灌蛋白質、加鹽 0 的意義 | R24 |
| Q-Z | 護理人員審核關卡歸誰（HIS 既有、本專案協助開發、或平台提供） | W01、W02 |
| Q-AA | 院內同意書系統的介接方式 | W06 |
| Q-AB | 血壓、看診日期、角色欄位在 HIS 的實際格式；各 API 的日期格式（民國七碼或西元） | R02、R03、全部 |
| Q-AC | 保存年限 5 年是否為法規下限、刪除前通知流程 | W07 |

---

## 附錄

### A. 代碼表與值域

取自 11/16 HIS 截圖辨識，❓ 請院方核對後放入 R27–R29。

**A.1 飲食醫囑／管灌處置代碼（R27，IDRS1001 批價代碼）**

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

**A.2 飲食種類（R28，22 種）**：`00` 不搭餐　`01` 普通餐　`02` 元氣餐　`03` 稀飯軟食　`04` 一般灌食≤2500卡　`05` 一般灌食>2500卡　`06` 全流飲食（自費）　`07` 營養調整灌食≤2500卡　`08` 營養調整灌食>2500卡　`09` 預解元素灌食≤1000卡　`10` 預解元素灌食1001–2000卡　`11` 預解元素灌食>2000卡　`12` 半流飲食（Bland-2）　`13` 月子餐　`14` 治療餐（Cure）　`15` 清流配方　`16` 溫和一期　`17` 禁食　`18` 免疫調節灌食≤1000卡　`19` 免疫調節灌食1001–2000卡　`20` 免疫調節灌食>2000卡　`21` 不搭餐加點。院方 A5 所稱「普通、軟食、灌食、NPO」是類別概念，NPO 約對應 `17` 禁食 ❓。

**A.3 飲食限制類別（R29，28 類）**：`01` 早餐 ❓　`02` 全素　`03` 糖尿病飲食　`04` 低油飲食　`05` 低普林飲食　`06` 低蛋白　`07` 低鹽飲食　`08` 低膽固醇　`09` 低渣飲食　`10` 高蛋白飲食　`11` 高纖飲食　`12` 黃豆飲食　`13` 肺阻塞（COPD）　`14` 限水飲食　`15` 未洗腎低蛋白　`16` 洗腎飲食　`17` 肝性低蛋白飲食　`18` 肝性高蛋白飲食　`19` 牛奶過敏飲食　`20` 敗血症元素飲食　`21` 腹瀉飲食　`22` 初一十五素　`23` 小兒管灌飲食　`24` 肝性無蛋白飲食　`25` 活力飲食　`26` 低碘飲食　`27` 清流質　`28` 連續管灌。第 `01`「早餐」疑為畫面欄位而非限制類別 ❓。

**A.4 衛教項目 23 項與認知評估 10 項（R11 的 `internalKey`）**

| 衛教項目 `internalKey` | 項目 | 衛教項目 `internalKey` | 項目 |
|---|---|---|---|
| `dm_awareness` | 認識糖尿病 | `nephropathy` | 腎病變衛教 |
| `diet` | 飲食衛教 | `sick_day` | 生病日衛教 |
| `hypoglycemia_care` | 低血糖護理衛教 | `uti` | 泌尿道感染衛教 |
| `hyperglycemia` | 高血糖衛教 | `oral_care` | 口腔照護衛教 |
| `hyperlipidemia` | 高血脂 | `complications` | 合併症衛教 |
| `exercise` | 運動衛教 | `travel` | 旅行注意事項衛教 |
| `foot_care` | 足部護理衛教 | `psychosocial_support` | 社會及心理支持 |
| `self_monitoring` | 自我監測 | `smoking_cessation` | 戒菸衛教 |
| `self_glucose_adjustment` | 自我依血糖監測調整衛教 | `alcohol_cessation` | 戒酒衛教 |
| `retinopathy` | 視網膜病變衛教 | `betel_nut_cessation` | 戒檳衛教 |
| `oral_med_caution` | 口服降血糖藥注意事項 | `chronic_prescription` | 慢箋回院衛教 |
| `insulin_injection` | 胰島素注射衛教 | | |

| 認知評估 `internalKey` | 項目 | 選項 |
|---|---|---|
| `dm_awareness` | 認識糖尿病 | 了解／加強／不了解 |
| `oral_med_adherence` | 口服藥遵從性 | 良好／尚可／不佳／未用藥 |
| `hyperglycemia_knowledge` | 高血糖知識 | 了解／需加強 |
| `hypoglycemia_knowledge` | 低血糖知識 | 了解／需加強 |
| `chronic_complication_knowledge` | 慢性合併症 | 了解／需加強 |
| `sick_day_management` | 生病日處理 | 了解／需加強 |
| `travel_precaution_knowledge` | 旅行注意事項 | 了解／需加強 |
| `family_social_support` | 家庭／社會支持系統 | 良好／尚可／不佳 |
| `insulin_injection_status` | 注射胰島素 | 良好／尚可／不佳／無施打 |
| `foot_care_status` | 足部照護（穿著鞋襪） | 良好／尚可／不佳 |

**A.5 門診種類 `clinicType`**：`DM` 糖尿病門診（另有 `dmMode`）、`CKD` 慢性腎臟病門診 ❓、`PRIVATE` 自費門診、`CHECKUP` 高級健檢、`PARKINSON` 帕金森氏症 ❓、`HD` 血液透析、`PD` 腹膜透析、`ONCOLOGY` 癌症營養門診、`METS` 代謝症候群 ❓、`OTHER` 其他。❓ CKD、METS 在 HIS 門診種類下拉選單尚未出現，請確認是否已建。

**A.6 評估狀態**：HIS 為 `COMPLETED`／`DRAFT`／未填寫（`null`）。

### B. 身份交接 Token（輕量 SSO）

HIS 開啟平台網址時帶 `token`，平台驗證通過後建立本系統獨立 session。簽章方式 ❓（Q-K：共用密鑰 HMAC 或既有憑證 RSA）。

| claim | 型別 | 說明 |
|---|---|---|
| `sub` | string | 使用者代碼（員編） |
| `name` | string | 使用者姓名 |
| `role` | `educator`／`reviewer`／`dietitian` | 個管師／護理審核人員／營養師 ❓ 欄位格式（Q-AB） |
| `chartNo` | string | 要開啟的病歷號 |
| `iat`、`exp` | integer | 簽發、到期時間（建議短效，數分鐘） |
| `jti` | string | 一次性識別碼，供防重放使用 ❓（Q-K，視資安政策） |
| `sig` | string | 簽章 |

### C. 與先前 Mock 規格（v0.2）的編號對照（僅供已拿到 v0.2 的讀者；本文件獨立完整，不需參照）

R1→R01、R2→R02、R4→R03、R5→R04、R3→R05、R7→R06、R6→R07、R14→R11、R9→R12、R8→R13、R10→R14、R11→R15、R12→R16、R13→R17、R15→R19、R16→R20、R20→R21、R21→R22、R17→R23、R22→R24、R23→R25、R18→R26、R24→R27、R25→R28、R26→R29、R19→R30；W1–W5→W01–W05。新增：R08、R09、R10、R18、W06、W07。
