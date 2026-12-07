# 彰秀智慧衛教與營養照護平台 — HIS 介接 API 規格（v2 草案）

> 版本：v2 草案（2026-12-07）
> 讀者：彰化秀傳紀念醫院資訊室、營養部、衛教中心；昕力資訊專案成員
> 依據：2026-11-24 會議紀錄（以下稱「1124 會議紀錄」）為架構基礎；2026-11-24 需求架構簡報 v4（以下稱「v4」）的 API 範例僅作參考；11/16《營養師訪視病人流程》（以下稱「1116 流程」）為住院資料來源依據。
> 所有範例資料均為**虛構**，病歷號、姓名、數值都不是真實病患。
> 標示 ❓ 者表示需院方確認或決定，彙整於第 8 章。

---

## 0. 本文件的用途與閱讀方式

本文件說明平台要完整運作，**需要院方提供哪些查詢 API**，以及**平台開放哪些 API 供 HIS 主動呼叫**，並說明每支 API 的請求與回應欄位。

- 院方只需開出**資源式的查詢 API**（第 3 章，共 16 支，其中 2 支為代碼與主檔類、2 支為既有紀錄類），依 HIS 既有的資料資源劃分（病人、就診、檢驗、用藥…），與平台內部如何使用這些資料無關。
- 平台開放的 API（第 4 章）供 HIS 在使用者完成操作時主動呼叫，取回結果與衛教單張的檢視網址。
- 路徑、欄位名稱是我方提案；**院方若已有既有介面規則，以院方為準，由我方轉換**。
- 與 v4 的對照見第 7 章。

### 0.1 名詞

| 名詞 | 說明 |
|---|---|
| HIS | 院內資訊系統，含護理資訊、LIS、伙食作業、個管系統等 |
| 平台 | 本專案的衛教與營養照護平台（昕力開發，部署於院內 AI 伺服器） |
| 就診 | 一次住院或一次門診，以 `encounterId` 識別 |
| 紀錄 | 平台產出的衛教或營養照護紀錄，以 `recordId` 識別 |
| DC | Discontinue，醫師開立停藥醫囑，藥物停止使用；未 DC 即處方有效、使用中 |

---

## 1. 整合概觀

### 1.1 兩個方向

| 方向 | 說明 | 誰開發 | 章節 |
|---|---|---|---|
| 讀取：平台 → HIS | 平台向 HIS 查詢病人與臨床資料，供 AI 判讀與畫面顯示 | **院方**開發 | 第 3 章 |
| 取回：HIS → 平台 | 使用者在平台完成操作後，HIS 主動呼叫平台取回結果；平台不直接寫入 HIS | **昕力**開發 | 第 4 章 |

### 1.2 資料流（以住院營養師訪視為例）

1. 營養師在 HIS 選定病人，按鍵開啟平台（啟動方式見 4.1），帶入病歷號與住院序號。
2. 平台呼叫第 3 章的查詢 API，取得病人、診斷、醫囑、用藥、護理紀錄、檢驗等資料。
3. 平台 AI 產生訪視紀錄初稿，營養師依實際訪視補充，並產生衛教單張。
4. 營養師完成後，HIS 呼叫 `POST /records/query`（PLT-02，`recordTypes` 填 `NUTRITION_INPATIENT`）取回結果。訪視紀錄確認後即可取回 `hisNoteText`；營養師審視完衛教單張後，結果才內含**衛教單張網址**（兩段式，見 4.2）。
5. 院方把該網址存入 HIS。之後 HIS 使用者點擊網址，平台即時從保存的紀錄動態產生 PDF 顯示，**平台不保存 PDF 檔**。

### 1.3 資料保存

- 衛教與營養照護紀錄保存於 AI 伺服器內的 Elasticsearch，**保存 5 年**。
- PDF 於平台收到請求時動態組成，不以完整 PDF 檔作為保存方式。
- 平台暫存（未完成的草稿）存於平台，不屬於 HIS 的紀錄，詳見 4.2。

### 1.4 平台不需院方開發的部分

AI 判讀與生成、紀錄儲存與歷史查詢、PDF 組成、簽名圖檔保存、登入 session 與權限，都在平台內，**不在本文件的院方開發範圍**。

---

## 2. 通則

### 2.1 協定與位置

| 項目 | 約定 |
|---|---|
| 傳輸 | HTTPS；僅限院內網路或 VPN，不對外網開放 |
| 格式 | JSON、UTF-8；請求標頭 `Content-Type: application/json` |
| 基底路徑 | 院方 API：`https://<院方 API 主機>/api/v1`；平台 API：`https://<平台>/api/v1` |
| 版本 | 路徑含 `/v1`；欄位只增不改，破壞性變更升版 |
| 欄位命名 | 英文 camelCase；中文只放在值裡；列舉值用大寫底線（例 `ACTIVE`、`TUBE_FEEDING`）；檢驗標準代碼沿用檢驗室慣用寫法，可含連字號（例 `U-GLU`） |

### 2.2 為何查詢 API 用 POST

院方資訊室規定病歷號不得出現在 URL（避免進入 WAF／APIM 的存取日誌）。因此院方提供的查詢 API 一律：

- 使用 `POST`，路徑為 `/{資源名稱}/query`，**路徑內不含任何病人識別**。
- 病歷號、就診序號、期間等**全放在 JSON 請求本文**。
- 這些 API 只做查詢，不改變 HIS 資料（可重複呼叫，結果相同）。

### 2.3 認證與稽核 ❓

| 項目 | 提案 |
|---|---|
| 認證 | `Authorization: Bearer <token>`，由院方簽發、院方 API 驗證。簽發方式（OAuth 2.0 client credentials、API Key 或其他）以院方既有機制為準 ❓ |
| 操作者稽核 | 平台在每次請求帶 `X-Operator-Id`（操作的院內員工代號，來自 SSO）與 `X-Request-Id`（平台產生的請求代碼，院方可記入日誌，雙方對帳用） |
| 權限 | 院方 API 應依 token 的角色限制可查詢的資料範圍；我方只呼叫第 3 章列出的資源 |

### 2.4 資料格式

| 項目 | 約定 |
|---|---|
| 病歷號 | **字串**，保留前導零（`"0123456"`），不可當數字處理 |
| 日期 | `YYYY-MM-DD`（西元）。HIS 內部若為民國曆，由院方 API 轉換後再回傳 |
| 日期時間 | ISO 8601，含時區：`2026-11-18T09:20:00+08:00` |
| 數值 | 檢驗值同時提供 `valueText`（原字串）與 `valueNumeric`（可轉才給，否則 `null`），因實際資料有 `(-)`、`4+`、`N/A` 等定性結果 |
| 空值 | 沒有資料就給 `null`，不要省略欄位、不要用空字串 |
| 單位與值域 | 以院方現行單位字串為準；同一檢驗項目請固定同一種寫法（例如 eGFR 統一為 `mL/min/1.73m2`）；途徑（`route`）、頻次等值域也請全院統一寫法 |
| 文字 | 護理摘要、DART、入院病摘等以文字原文為主（1124 會議紀錄：護理摘要及護理紀錄可提供文字內容，DART 內容可拆為各項欄位）。HIS 若已有分欄，可選填 `sections`；沒有分欄就給原文，由平台自行判讀 |

### 2.5 回應格式

**成功**：HTTP 200，本文為

```json
{
  "data": [],
  "meta": { "requestId": "req-20261202-000123", "total": 0, "nextCursor": null }
}
```

- `data` 為各 API 回應欄位表所述的物件陣列（上例僅示意結構，內容為空）。
- 單一物件類資源（例如病人基本資料）`data` 也是陣列，查到一筆就一個元素。
- **查詢成功但沒有符合資料**：HTTP 200，`"data": []`。

**失敗**：HTTP 狀態碼對應錯誤類型，本文為 `application/problem+json`（RFC 9457）：

```json
{
  "type": "about:blank",
  "title": "Patient not found",
  "status": 404,
  "code": "PATIENT_NOT_FOUND",
  "detail": "查無此病歷號",
  "requestId": "req-20261202-000124"
}
```

| HTTP | `code` | 時機 |
|---|---|---|
| 400 | `INVALID_PARAMETER` | 欄位缺漏、格式錯誤、日期區間顛倒（回應另含 `details` 陣列，列出有問題的欄位名稱與原因） |
| 401 | `UNAUTHORIZED` | token 缺漏或失效 |
| 403 | `FORBIDDEN` | 呼叫者無權查詢此資源 |
| 404 | `PATIENT_NOT_FOUND`／`ENCOUNTER_NOT_FOUND` | **病歷號或就診序號不存在**（有此病人但沒資料是 200 加空陣列，不是 404）。平台 PLT-02 另有 `LAUNCH_NOT_FOUND`（`launchId` 不存在）。PLT-01 的 `ticket` 逾時或已使用為 410 `TICKET_EXPIRED` |
| 422 | `VALIDATION_FAILED` | 欄位合法但組合不合理（例如就診序號不屬於該病人） |
| 503 | `HIS_UNAVAILABLE` | HIS 暫時無法服務 |

### 2.6 分頁

多數資源資料量小，預設一次回傳全部。檢驗與護理紀錄可能量大，請求可帶 `limit`（預設 500，上限 2000）與 `cursor`；回應 `meta.nextCursor` 非 `null` 表示還有下一頁。

### 2.7 效能

單次查詢建議 5 秒內回應。

---

## 3. 院方提供的查詢 API（平台 → HIS）

### 3.1 總覽

| 編號 | 資源 | 路徑（POST） | 範圍 | 平台用途 |
|---|---|---|---|---|
| HIS-01 | 病人基本資料 | `/patients/query` | 病人 | 辨識病人（姓名、性別、年齡） |
| HIS-02 | 就診（住院／門診） | `/encounters/query` | 病人 | 取得就診序號、病房床號、科別、醫師 |
| HIS-03 | 身體量測（身高、體重、血壓） | `/body-measurements/query` | 病人 | 營養評估與體位計算 |
| HIS-04 | 護理觀察（攝入、排出、指尖血糖） | `/nursing-observations/query` | 就診 | 住院期間進食與排泄狀況 |
| HIS-05 | 檢驗結果 | `/lab-results/query` | 病人 | 檢驗數值與趨勢 |
| HIS-06 | 診斷與 Problem List | `/diagnoses/query` | 病人 | 診斷與共病 |
| HIS-07 | 疾病史、手術史、過敏史 | `/medical-histories/query` | 病人 | 慢性病營養評估依據 |
| HIS-08 | 住院用藥 | `/medications/query` | 病人 | 住院目前用藥頁籤的全部藥品（含已 DC，以 `status` 判斷是否生效中） |
| HIS-09 | 醫令（飲食醫囑、管灌處置、營養相關醫令） | `/orders/query` | 就診 | 飲食醫囑與管灌處置 |
| HIS-10 | 伙食作業（實際供餐與管灌設定） | `/meal-services/query` | 就診 | 實際訂餐與管灌設定 |
| HIS-11 | 文字型護理與病摘紀錄 | `/clinical-notes/query` | 就診 | 入院病摘、轉入護理摘要、DART |
| HIS-12 | 代碼表（飲食種類、飲食限制、醫令代碼、衛教項目…） | `/code-sets/query` | 主檔 | 取得院方現行代碼與名稱 |
| HIS-13 | 檢驗項目主檔（含參考範圍） | `/lab-items/query` | 主檔 | 檢驗項目、單位、院內標準的偏高偏低判定 |
| HIS-14 | 既有衛教紀錄 | `/education-histories/query` | 病人 | 前次衛教項目、上次需加強內容 |
| HIS-15 | 既有營養紀錄 | `/nutrition-histories/query` | 病人 | 前次訪視紀錄、帶入上次紀錄 |
| HIS-16 | 門診用藥 | `/opd-medications/query` | 病人 | 該次門診或最近一筆有效門診處方的藥品 |

**範圍說明**
- 「病人」範圍：必帶 `patientId`；`encounterId` 與期間為選填篩選。
- 「就診」範圍：必帶 `patientId` 與 `encounterId`，資料只屬於該次住院或門診。例外：HIS-09 門診查詢無就醫序號時可改帶 `visitDate`，見 HIS-09。

**代碼與主檔**：院方的代碼表與檢驗參考範圍由 HIS-12、HIS-13 提供（藥理分類由 HIS-08、HIS-16 的 `drugClassCode` 與 HIS-12 `DRUG_CLASS` 提供），平台不自行維護院方的代碼。

**平台自有的參考資料**（食物代換表、營養品清單、熱量與蛋白質係數等）屬平台內部，依 1124 會議紀錄以設定檔維護，不需院方開 API。

### 3.2 共通請求欄位

| 欄位 | 型別 | 說明 |
|---|---|---|
| `patientId` | string | 病歷號，必填 |
| `encounterId` | string | 就診序號（住院序號或門診就醫序號）。就診範圍的 API 必填（HIS-09 門診例外，見 HIS-09）；病人範圍的 API 選填 |
| `from`／`to` | string（`YYYY-MM-DD`） | 期間，含起迄兩日。依各 API 說明為必填或選填；`from` 不得晚於 `to` |
| `limit`／`cursor` | integer／string | 分頁，見 2.6 |

### 3.3 如何取得 `encounterId`

住院序號由 HIS 開啟平台時一併帶入（1124 會議紀錄：院方確認每次住院有對應住院號）。若啟動時未帶，平台以 HIS-02 依病歷號查詢就診清單後取得。❓ 門診是否有可唯一識別一次看診的就醫序號，見第 8 章；門診無就醫序號時，HIS-09、HIS-16 以病歷號＋看診日期（`visitDate`）查詢。

---

### HIS-01 病人基本資料

`POST /patients/query`

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `patientId` | string | 是 | 病歷號 |

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `patientId` | string | 病歷號 |
| `name` | string | 姓名 |
| `gender` | string | `M`、`F`、`U`（未知） |
| `birthDate` | string\|null | `YYYY-MM-DD` |
| `age` | integer | 實足年齡（由 HIS 計算） |

不需要地址、電話等本流程用不到的個資。

---

### HIS-02 就診

`POST /encounters/query`　查詢病人的住院或門診就診清單，亦用於以日期查出就診序號。

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `patientId` | string | 是 | |
| `encounterId` | string | 否 | 指定時只回該筆 |
| `encounterType` | string | 否 | `INPATIENT`、`OUTPATIENT`；不填兩者都回 |
| `from`／`to` | string | 否 | 以住院日或看診日篩選 |
| `status` | string | 否 | `ADMITTED`（住院中）、`DISCHARGED`（已出院）、`VISITED`（門診已看診） |

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `encounterId` | string | 就診序號 |
| `encounterType` | string | `INPATIENT`／`OUTPATIENT` |
| `status` | string | 見上 |
| `startDateTime` | string | 住院：入院時間；門診：看診時間 |
| `endDateTime` | string\|null | 出院時間；門診為 `null` |
| `campus` | string\|null | 院區（彰秀、濱秀、竹秀…） |
| `department` | object | `{ "code": "...", "name": "..." }` 科別 |
| `doctor` | object\|null | `{ "code": "...", "name": "..." }`；住院為主治醫師，門診為看診醫師 |
| `inpatient` | object\|null | 僅住院：`wardName`、`bedNo`、`insuranceType`、`lengthOfStayDays`（已住天數） |
| `outpatient` | object\|null | 僅門診：`clinicCode`、`clinicName`（門診別） |

**範例**

```json
{
  "data": [
    {
      "encounterId": "IPD202611180007",
      "encounterType": "INPATIENT",
      "status": "ADMITTED",
      "startDateTime": "2026-11-18T09:20:00+08:00",
      "endDateTime": null,
      "campus": "彰秀",
      "department": { "code": "CHEST", "name": "胸腔內科" },
      "doctor": { "code": "D0123", "name": "陳大文" },
      "inpatient": {
        "wardName": "MICU",
        "bedNo": "MICU-07",
        "insuranceType": "健保",
        "lengthOfStayDays": 6
      },
      "outpatient": null
    }
  ],
  "meta": { "requestId": "req-20261124-000201", "total": 1, "nextCursor": null }
}
```

---

### HIS-03 身體量測

`POST /body-measurements/query`

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `patientId` | string | 是 | |
| `encounterId` | string | 否 | 限定某次就診 |
| `types` | string[] | 否 | `HEIGHT`、`WEIGHT`、`SBP`（收縮壓）、`DBP`（舒張壓）；不填回全部 |
| `from`／`to` | string | 否 | 期間；不填則不限 |
| `latestOnly` | boolean | 否 | `true`＝每個 `type` 只回最近一筆（預設 `false`） |

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `type` | string | 同請求列舉 |
| `valueNumeric` | number | 數值 |
| `unit` | string | `cm`、`kg`、`mmHg` |
| `measuredAt` | string | 量測時間 |
| `encounterId` | string\|null | 該量測所屬就診，無則 `null` |

BMI、理想體重由平台自行計算，**不需院方提供**。住院每日體重（1116 流程的 TPR 表格）以 `WEIGHT` 取得，帶 `encounterId` 與期間即可。血壓 `SBP`／`DBP` 供衛教中心個管紀錄使用（出處：v4 p.4、p.29、p.36；1124 會議紀錄 p.3）。

**範例（請求與回應）**

```json
{ "patientId": "9000001", "encounterId": "IPD202611180007", "types": ["WEIGHT"], "from": "2026-11-18", "to": "2026-11-23" }
```

```json
{
  "data": [
    { "type": "WEIGHT", "valueNumeric": 70.2, "unit": "kg", "measuredAt": "2026-11-18T06:30:00+08:00", "encounterId": "IPD202611180007" },
    { "type": "WEIGHT", "valueNumeric": 68.8, "unit": "kg", "measuredAt": "2026-11-23T06:30:00+08:00", "encounterId": "IPD202611180007" }
  ],
  "meta": { "requestId": "req-20261124-000202", "total": 2, "nextCursor": null }
}
```

---

### HIS-04 護理觀察

`POST /nursing-observations/query`　對應 1116 流程的 TPR 表格（NISQ1015）下方每日數值。**不需要折線圖。**

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `patientId` | string | 是 | |
| `encounterId` | string | 是 | |
| `from`／`to` | string | 是 | 期間 |
| `types` | string[] | 否 | `INTAKE`（攝入量 mL）、`OUTPUT_TOTAL`（排出總量 mL）、`OUTPUT_URINE`（尿量 mL）、`STOOL_COUNT`（排便次數）、`OUTPUT_STOOL`（排便量 mL，與 `STOOL_COUNT` 擇一）、`CAPILLARY_GLUCOSE`（指尖血糖 mg/dL）；不填回全部 |

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `type` | string | 同上 |
| `valueNumeric` | number | |
| `unit` | string | `mL`、`times`、`mg/dL` |
| `recordedAt` | string | 紀錄時間（每日合計類以該日結算時間） |
| `aggregation` | string | `DAILY_TOTAL`（每日合計）或 `POINT`（單次，例如指尖血糖） |

> 體溫、脈搏、呼吸不在 1116 流程的抓取範圍，不列；1116 流程的 TPR 分頁也不抓血壓（血壓由 HIS-03 的 `SBP`、`DBP` 提供，供衛教中心個管紀錄）。1116 流程的「排出（含大小便）」：HIS 有排便次數就提供 `STOOL_COUNT`；只有排便量則改以 `OUTPUT_STOOL`（mL）提供，兩者擇一即可。

**範例**

```json
{
  "data": [
    { "type": "INTAKE", "valueNumeric": 1650, "unit": "mL", "recordedAt": "2026-11-18T23:59:00+08:00", "aggregation": "DAILY_TOTAL" },
    { "type": "OUTPUT_TOTAL", "valueNumeric": 1200, "unit": "mL", "recordedAt": "2026-11-18T23:59:00+08:00", "aggregation": "DAILY_TOTAL" },
    { "type": "CAPILLARY_GLUCOSE", "valueNumeric": 212, "unit": "mg/dL", "recordedAt": "2026-11-18T07:00:00+08:00", "aggregation": "POINT" }
  ],
  "meta": { "requestId": "req-20261124-000203", "total": 3, "nextCursor": null }
}
```

---

### HIS-05 檢驗結果

`POST /lab-results/query`

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `patientId` | string | 是 | |
| `from`／`to` | string | 是 | 以採檢日篩選。平台預設往前 9 個月，亦可能指定更長期間（例如近 3 年） |
| `encounterId` | string | 否 | 只取某次就診期間的檢驗 |
| `standardCodes` | string[] | 否 | 限定項目（見 6.3）；不填回全部 |
| `limit`／`cursor` | | 否 | 見 2.6 |

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `standardCode` | string\|null | 平台標準代碼（見 6.3），HIS 無對應則 `null` |
| `itemCode` | string | 院方原始檢驗代碼 |
| `nameZh` | string | 檢驗名稱 |
| `valueText` | string | 結果原字串 |
| `valueNumeric` | number\|null | 可轉數值才給 |
| `unit` | string\|null | |
| `referenceRangeText` | string\|null | 參考範圍原字串，例 `0.70-1.20`、`<5.7` |
| `referenceLow`／`referenceHigh` | number\|null | 參考下限／上限 |
| `abnormalFlag` | string\|null | `HIGH`、`LOW`、`NORMAL`；無法判定 `null` |
| `specimenDateTime` | string | 採檢時間 |
| `reportedAt` | string\|null | 報告時間 |
| `sourceEncounterType` | string | `INPATIENT`、`OUTPATIENT`、`OTHER` |
| `encounterId` | string\|null | |
| `remark` | string\|null | 備註、提示訊息 |

> ❓ `referenceRangeText`、`abnormalFlag` 請盡量提供：1116 流程要求顯示院內標準的顏色（正常黑、偏低藍、偏高紅）。若 HIS 無法逐筆提供，請由 HIS-13 提供參考範圍（含性別、年齡差異），平台自行判定。

**範例**

```json
{
  "data": [
    {
      "standardCode": "HBA1C", "itemCode": "LIS-HBA1C", "nameZh": "糖化血色素",
      "valueText": "6.5", "valueNumeric": 6.5, "unit": "%",
      "referenceRangeText": "<5.7", "referenceLow": null, "referenceHigh": 5.7, "abnormalFlag": "HIGH",
      "specimenDateTime": "2026-06-02T07:40:00+08:00", "reportedAt": "2026-06-02T11:15:00+08:00",
      "sourceEncounterType": "OUTPATIENT", "encounterId": "OPD202606020045", "remark": null
    },
    {
      "standardCode": "U-GLU", "itemCode": "LIS-UGLU", "nameZh": "尿糖",
      "valueText": "4+", "valueNumeric": null, "unit": null,
      "referenceRangeText": "(-)", "referenceLow": null, "referenceHigh": null, "abnormalFlag": "HIGH",
      "specimenDateTime": "2026-06-02T07:40:00+08:00", "reportedAt": null,
      "sourceEncounterType": "OUTPATIENT", "encounterId": "OPD202606020045", "remark": null
    }
  ],
  "meta": { "requestId": "req-20261124-000204", "total": 2, "nextCursor": null }
}
```

---

### HIS-06 診斷

`POST /diagnoses/query`

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `patientId` | string | 是 | |
| `encounterId` | string | 否 | 限定某次就診 |
| `diagnosisTypes` | string[] | 否 | `ADMISSION`（入院診斷）、`PROBLEM_LIST`、`OUTPATIENT_MAIN`（門診主診斷）、`COMORBIDITY`（共病）；不填回全部 |
| `status` | string | 否 | `ACTIVE`、`INACTIVE`；不填回全部 |

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `diagnosisType` | string | 同上 |
| `status` | string | `ACTIVE`／`INACTIVE`（1116 流程：入院病摘 IDRS1002 的 Active problem、Inactive problem） |
| `icdCode` | string\|null | |
| `nameZh` | string\|null | |
| `nameEn` | string\|null | |
| `isPrimary` | boolean | 是否主診斷 |
| `recordedAt` | string\|null | |
| `encounterId` | string\|null | |

---

### HIS-07 疾病史、手術史、過敏史

`POST /medical-histories/query`　對應 1116 流程的入院病摘 Past History。

**請求**：`patientId`（必填）、`encounterId`（選填）

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `historyType` | string | `SYSTEMIC_DISEASE`（系統性疾病史）、`SURGERY`（手術史）、`ALLERGY`（過敏史） |
| `code` | string\|null | 疾病、術式或過敏原代碼（ICD 或 HIS 自有碼），無則 `null` |
| `nameZh` | string\|null | 疾病、術式或過敏原名稱 |
| `status` | string\|null | 疾病史狀態：`PRESENT`、`DENIED`（否認）、`ON_MEDICATION`（用藥控制）、`UNKNOWN` |
| `detail` | string\|null | 備註，例如 `CKD 3b`；過敏者可放反應描述 |
| `surgeryDate` | string\|null | 手術日期 |
| `rawText` | string\|null | HIS 若只有自由文字，請回一筆該 `historyType` 的原文於此，其餘欄位 `null`（平台自行判讀） |

---

### HIS-08 住院用藥

`POST /medications/query`　僅負責住院用藥（對應 v4 IPD-06）。對應 1116 流程住院醫囑作業 IDRS1001「目前用藥」頁籤：請回該頁籤的**所有**藥品，並以 `status` 標示 DC 狀態（頁籤的「DC」欄未勾＝生效中），平台據此判斷。門診用藥見 HIS-16。

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `patientId` | string | 是 | |
| `encounterId` | string | 否 | 建議帶該次住院的就診序號；不帶則回最近一次住院的用藥 |
| `status` | string | 否 | `ACTIVE`、`DISCONTINUED`、`EXPIRED`；**不填回全部**（含已 DC），平台依回應的 `status` 判斷是否生效中 |

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `drugCode` | string | 藥品代碼 |
| `drugName` | string | 藥名 |
| `genericName` | string\|null | 學名 |
| `dose` | number\|null | 次劑量 |
| `doseUnit` | string\|null | |
| `route` | string\|null | 途徑，例 `PO`、`SC`、`IV`、`NG`（請全院統一寫法） |
| `frequency` | string\|null | 頻次，例 `BID`、`Q6H`、`BID AC` |
| `totalQuantity` | number\|null | 總量（單位同 `doseUnit`） |
| `instructionText` | string\|null | 醫囑指示（頁籤「指示」欄，例如 Hold 指示） |
| `prescribedAt` | string\|null | 處方時間 |
| `startDateTime` | string\|null | 起始時間 |
| `endDateTime` | string\|null | 處方到期時間（頁籤「到期日」）；與 DC 時間不同 |
| `discontinuedAt` | string\|null | DC 時間（頁籤「DC時間」）；未 DC 為 `null` |
| `changedBy` | object\|null | 異動者：`{ "employeeId": "...", "name": "..." }` |
| `status` | string | `ACTIVE`（未 DC、處方有效）、`DISCONTINUED`（已 DC）、`EXPIRED`（已到期，無 DC 醫囑） |
| `isHighAlert` | boolean\|null | 高警訊藥品；HIS 有就給，沒有給 `null` |
| `isStarMarked` | boolean\|null | 頁籤中以黃底「★」標示的藥品；HIS 有就給，沒有給 `null`。標示含意由院方判斷 |
| `isSelfSupplied` | boolean\|null | 自備藥；HIS 有就給，沒有給 `null` |
| `isCrushed` | boolean\|null | 磨粉（頁籤「粉」欄）；HIS 有就給，沒有給 `null` |
| `drugClassCode` | string\|null | 院方現行的藥理分類代碼，代碼與名稱見 HIS-12 `DRUG_CLASS`；不限於 1116 流程的 7 類 |

> ❓ 1116 流程以舉例方式（「如：…」）列出胰島素、降血糖藥、升壓劑、類固醇、抗生素、利尿劑、軟便劑，要求特別呈現，但未說明分類依據；本規格暫以這 7 類處理。請院方在 HIS-12 `DRUG_CLASS` 的 `attributes.highlightGroup` 標示哪些分類屬於這 7 類（`INSULIN`、`ANTIDIABETIC`、`VASOPRESSOR`、`STEROID`、`ANTIBIOTIC`、`DIURETIC`、`LAXATIVE`）；無法標示則由雙方對照。

---

### HIS-09 醫令

`POST /orders/query`　飲食醫囑、管灌處置與營養相關醫令。對應 1116 流程住院醫囑作業 IDRS1001 的「護理處置」頁籤（1116 第 6 頁標題寫「護理指示」，截圖為護理處置，以截圖為準）。

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `patientId` | string | 是 | |
| `encounterId` | string | 否 | 住院必帶住院序號；門診有就醫序號時帶入 |
| `visitDate` | string（`YYYY-MM-DD`） | 否 | 門診無就醫序號時以病歷號＋看診日期查詢 |
| `orderCategories` | string[] | 否 | `DIET`（飲食醫囑）、`TUBE_FEEDING`（管灌處置）、`NUTRITION_SERVICE`（營養相關醫令，例如糖尿病營養衛教 LDM1～LDM5）；不填回全部 |
| `status` | string | 否 | `ACTIVE`、`DISCONTINUED`；不填回全部 |
| `from`／`to` | string | 否 | 以開立日篩選 |

住院查詢必帶 `encounterId`；門診查詢須帶 `encounterId` 或 `visitDate` 其中之一。

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `orderCategory` | string | 同上 |
| `orderCode` | string | 醫令代碼，例 `DIET2`、`47018C`、`LDM2` |
| `orderName` | string | 醫令名稱 |
| `instructionText` | string\|null | 說明或指示 |
| `route` | string\|null | 管灌途徑，例 `NG` |
| `orderedAt` | string | 開立時間 |
| `startDateTime` | string\|null | 開始時間 |
| `endDateTime` | string\|null | 停止時間；`null` 表示生效中 |
| `status` | string | `ACTIVE`／`DISCONTINUED` |

飲食醫囑代碼表由 HIS-12 提供（`DIET_ORDER`、`TUBE_FEEDING_ORDER`、`NUTRITION_ORDER`），飲食與管灌的已知值見 6.6。❓ 糖尿病門診的營養醫令 LDM1～LDM5 的名稱與意義，見 8.2 #8。完整處方歷程請回該就診下**所有**飲食與管灌醫囑（含已停止），平台依 `status` 與時間自行判斷最新一筆。

---

### HIS-10 伙食作業

`POST /meal-services/query`　對應 1116 流程伙食作業 INPS3001（管灌飲食）的實際訂餐資料。

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `patientId` | string | 是 | |
| `encounterId` | string | 是 | |
| `from`／`to` | string | 否 | 期間 |
| `latestOnly` | boolean | 否 | 預設 `true`，只回最近一筆設定 |

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `dietType` | object | `{ "code": "07", "name": "營養調整灌食≤2500卡" }`，代碼 00～21，完整清單由 HIS-12 `DIET_TYPE` 提供（已知值見 6.7） |
| `restrictions` | object[] | `[{ "code": "03", "name": "糖尿病飲食" }]`，代碼 01～28，完整清單由 HIS-12 `MEAL_RESTRICTION` 提供（已知值見 6.8），可多項 |
| `ngStatus` | string\|null | 對應 1116 畫面的 NG 單選：`NG_NHI`（有 NG（健保））、`NO_NG_SELF_PAID`（無 NG（自費））；畫面未選時為 `null` |
| `jejunostomy` | boolean\|null | 空腸造口 |
| `formulaName` | string\|null | 灌食配方名稱（選填） |
| `calorieKcal` | number\|null | 設定熱量（kcal／天） |
| `proteinG` | number\|null | 設定蛋白質（g／天） |
| `saltG` | number\|null | 加鹽量（g／天） |
| `mealSchedule` | string[]\|null | 搭餐時段（例：早、午、晚餐） |
| `stapleType` | string\|null | 主食種類 |
| `mainDishType` | string\|null | 主菜種類 |
| `extraOrders` | string[]\|null | 病患加點 |
| `specialTubeBlend` | string\|null | 管灌特調 |
| `otherMealInfo` | string\|null | 其他餐點資訊 |
| `updatedAt` | string | 最後異動時間 |

> ❓ `mealSchedule` 起至 `otherMealInfo` 對應 1116 第 7 頁伙食作業畫面紅框內的資訊，欄位名稱與格式為我方提案，請院方依 HIS 現有欄位調整。

**範例**

```json
{
  "data": [
    {
      "dietType": { "code": "07", "name": "營養調整灌食≤2500卡" },
      "restrictions": [ { "code": "03", "name": "糖尿病飲食" }, { "code": "07", "name": "低鹽飲食" } ],
      "ngStatus": "NG_NHI", "jejunostomy": false,
      "calorieKcal": 1400, "proteinG": 56, "saltG": 3,
      "updatedAt": "2026-11-21T09:12:00+08:00"
    }
  ],
  "meta": { "requestId": "req-20261124-000205", "total": 1, "nextCursor": null }
}
```

---

### HIS-11 文字型護理與病摘紀錄

`POST /clinical-notes/query`　入院病摘、轉入護理摘要與 DART 護理紀錄，都是**純文字**，直接給原文即可。

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `patientId` | string | 是 | |
| `encounterId` | string | 是 | |
| `noteTypes` | string[] | 否 | `ADMISSION_SUMMARY`（入院病摘）、`NURSING_TRANSFER_SUMMARY`（轉入護理摘要）、`NURSING_NOTE`（DART 護理紀錄）；不填回全部 |
| `from`／`to` | string | 否 | 以紀錄日篩選 |
| `latestN` | integer | 否 | 只取最近 N 筆，依 `recordedAt` 由新到舊。DART 要取「最新幾筆」時使用；平台預設 5 筆 |

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `noteType` | string | 同上 |
| `recordedAt` | string | 紀錄時間 |
| `shift` | string\|null | 班別 `DAY`、`EVENING`、`NIGHT` |
| `focus` | string\|null | DART 的 Focus（例如「消化差」） |
| `text` | string | 原文全文（不過濾交班冗長文字，由平台擷取核心段落） |
| `sections` | object[]\|null | 選填，HIS 已有分段或分欄時提供：`[{ "name": "...", "text": "..." }]`。入院病摘的 `name` 為 `PRESENT_ILLNESS`、`IMPRESSION`、`PLAN`；DART 的 `name` 為 `DATA`、`ACTION`、`RESPONSE`、`TEACHING`。入院病摘的 `PRESENT_ILLNESS`、`PLAN` 取自 v4 IPD-02，1116 流程只要求 `IMPRESSION` |

**範例**

```json
{
  "data": [
    {
      "noteType": "NURSING_NOTE", "recordedAt": "2026-11-22T14:00:00+08:00",
      "shift": "DAY", "focus": "消化差",
      "text": "灌食前反抽 80 mL，予暫停 1 小時後續灌；無嘔吐，今日排便 1 次。",
      "sections": null
    }
  ],
  "meta": { "requestId": "req-20261124-000206", "total": 1, "nextCursor": null }
}
```

---

### HIS-12 代碼表

`POST /code-sets/query`　院方現行的代碼與名稱清單。**平台不寫死院方的代碼與名稱**，一律依此 API 回傳的內容顯示與判斷。

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `codeSets` | string[] | 是 | 要取得的代碼表，見下表 |
| `activeOnly` | boolean | 否 | 預設 `true`，只回目前使用中的代碼 |

| `codeSets` 值 | 內容 | 對應的資料 |
|---|---|---|
| `DIET_TYPE` | 飲食種類（伙食作業，00～21） | HIS-10 `dietType` |
| `MEAL_RESTRICTION` | 飲食限制類別（伙食作業，01～28） | HIS-10 `restrictions` |
| `DIET_ORDER` | 飲食醫囑代碼（DIET1～DIET5…） | HIS-09 |
| `TUBE_FEEDING_ORDER` | 管灌處置代碼（47018C…） | HIS-09 |
| `NUTRITION_ORDER` | 營養相關醫令（LDM1～LDM5…） | HIS-09 |
| `OUTPATIENT_CLINIC` | 門診別 | HIS-02 `outpatient.clinicCode` |
| `DRUG_CLASS` | 藥理分類 | HIS-08、HIS-16 `drugClassCode` |
| `EDUCATION_TOPIC` | 個管系統的衛教項目（核取方塊） | 平台回傳衛教項目時對照用，見 6.9 |

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `codeSet` | string | 同請求 |
| `code` | string | 代碼，保留前導零（`"07"`） |
| `name` | string | 名稱 |
| `isActive` | boolean | 是否使用中 |
| `sortOrder` | integer\|null | HIS 畫面的顯示順序 |
| `attributes` | object\|null | 選填的附加屬性。例如 `DIET_TYPE` 可標示 `{ "isTubeFeeding": true }`，供平台判斷是管灌或口進食 ❓ |

**範例**

```json
{
  "data": [
    { "codeSet": "DIET_TYPE", "code": "07", "name": "營養調整灌食≤2500卡", "isActive": true, "sortOrder": 7, "attributes": { "isTubeFeeding": true } },
    { "codeSet": "MEAL_RESTRICTION", "code": "03", "name": "糖尿病飲食", "isActive": true, "sortOrder": 3, "attributes": null }
  ],
  "meta": { "requestId": "req-20261124-000207", "total": 2, "nextCursor": null }
}
```

---

### HIS-13 檢驗項目主檔

`POST /lab-items/query`　院方的檢驗項目、單位與參考範圍。平台用它決定要抓哪些項目，以及用院內標準判定偏高、偏低（正常黑、偏低藍、偏高紅）。

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `itemCodes` | string[] | 否 | 限定項目；不填回全部使用中的項目 |
| `activeOnly` | boolean | 否 | 預設 `true` |

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `itemCode` | string | 院方檢驗代碼，與 HIS-05 的 `itemCode` 一致 |
| `nameZh`／`nameEn` | string\|null | 名稱 |
| `standardCode` | string\|null | 若院方已有對應平台標準代碼（見 6.3）則提供，否則 `null`，由雙方對照 |
| `unit` | string\|null | 預設單位 |
| `referenceRanges` | object[] | 參考範圍，可依性別、年齡不同：`{ "sex": "M\|F\|ALL", "ageFromYears": 0, "ageToYears": 120, "low": 0.7, "high": 1.2, "text": "0.70-1.20" }` |
| `sortOrder` | integer\|null | HIS 顯示順序 |

---

### HIS-14 既有衛教紀錄

`POST /education-histories/query`　個管系統或 HIS 中，平台上線前已存在的衛教紀錄。用於顯示前次衛教項目與上次需加強的內容。

> 本支表示平台需要這類資料。以下欄位是我方依平台畫面推導出的建議，供院方參考；實際提供哪些欄位、格式為何，由院方依 HIS 既有資料自行判斷，無法提供的部分請告知。

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `patientId` | string | 是 | |
| `from`／`to` | string | 否 | 以衛教日期篩選 |
| `latestN` | integer | 否 | 只取最近 N 筆（依衛教日期由新到舊） |

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `historyId` | string | 紀錄識別 |
| `educationDate`／`educationTime` | string | 衛教日期、時間（時間可為 `null`），與 5.4 相同 |
| `educator` | object\|null | `{ "employeeId": "...", "name": "..." }` |
| `topics` | string[] | 衛教項目代碼，與 5.4 相同（代碼同 HIS-12 `EDUCATION_TOPIC`，見 6.9） |
| `assessments` | object | 認知與遵從度評估，與 5.4 相同：鍵為 6.10 的 10 題、值為該題選項文字，例 `{ "dmAwareness": "了解" }`；沒有的題目省略 |
| `nextFocus` | string\|null | 下次需加強的內容 |
| `lifestyle` | object\|null | `{ smoking, alcohol, betelNut, exercise }`，值域同 5.3 |
| `remarks` | string\|null | 備註全文 |

---

### HIS-15 既有營養紀錄

`POST /nutrition-histories/query`　HIS 中，平台上線前已存在的營養紀錄（營養評估單、營養師訪視紀錄）。用於住院追蹤個案顯示前次訪視紀錄，以及門診帶入上次紀錄。

> 本支表示平台需要這類資料。以下欄位是我方依平台畫面推導出的建議，供院方參考；實際提供哪些欄位、格式為何，由院方依 HIS 既有資料自行判斷，無法提供的部分請告知。

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `patientId` | string | 是 | |
| `encounterType` | string | 否 | `INPATIENT`、`OUTPATIENT` |
| `from`／`to` | string | 否 | 以紀錄日期篩選 |
| `latestN` | integer | 否 | 只取最近 N 筆 |

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `historyId` | string | 紀錄識別 |
| `visitDate` | string | 紀錄日期（訪視日或看診日），與 5.2／5.3 同名 |
| `encounterType` | string | `INPATIENT`／`OUTPATIENT` |
| `encounterId` | string\|null | |
| `dietitian` | object\|null | `{ "employeeId": "...", "name": "..." }` |
| `noteText` | string | 營養紀錄原文（HIS 備註欄或營養評估單的文字） |
| `clinicType` | string\|null | 門診種類 |
| `recall24hText` | string\|null | 24 小時飲食紀錄 |
| `actualIntake` | object\|null | `{ kcal, proteinG, carbPercent, fatPercent }` |
| `target` | object\|null | 建議攝取量，與 5.2／5.3 同名，只取其中 `{ kcal, proteinG, mealsPerDay }` |
| `nutritionDiagnoses` | object[]\|null | `{ category, problem, etiology, signsSymptoms }` |
| `interventions` | string[]\|null | 營養教育與介入措施 |
| `followUpText` | string\|null | 追蹤事項 |

HIS 若只有 `noteText`（自由文字），其餘欄位可為 `null`，平台自行判讀。

---

### HIS-16 門診用藥

`POST /opd-medications/query`　對應 v4 OPD-04：回傳該次門診的處方藥品；該次門診無處方時，回傳最近一筆有效門診處方。依 v4，本支**不與住院用藥（HIS-08）共用**。

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `patientId` | string | 是 | |
| `visitDate` | string（`YYYY-MM-DD`） | 是 | 看診日期 |
| `encounterId` | string | 否 | 門診就醫序號；帶了以此指定該次看診（門診就醫序號見 8.2 #4） |

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `drugCode` | string | 藥品代碼 |
| `drugName` | string | 藥名 |
| `genericName` | string\|null | 學名 |
| `dose` | number\|null | 劑量 |
| `doseUnit` | string\|null | 劑量單位 |
| `route` | string\|null | 途徑，例 `PO`、`SC`（寫法同 HIS-08） |
| `frequency` | string\|null | 頻次，例 `BID AC`、`QD PC` |
| `drugClassCode` | string\|null | 藥理分類代碼，代碼與名稱見 HIS-12 `DRUG_CLASS`（比照 HIS-08；門診也會用到降血壓、降血脂等分類） |
| `prescribedAt` | string\|null | 處方時間（比照 HIS-08）；平台據此判斷回傳的是否為該次門診的處方 |
| `encounterId` | string\|null | 該處方所屬的門診就醫序號，無則 `null` |

**範例**

```json
{
  "data": [
    {
      "drugCode": "MET500",
      "drugName": "Metformin 500mg",
      "genericName": "Metformin",
      "dose": 500,
      "doseUnit": "mg",
      "route": "PO",
      "frequency": "BID AC",
      "drugClassCode": "A10B",
      "prescribedAt": "2026-11-22T10:15:00+08:00",
      "encounterId": "OPD202611220001"
    },
    {
      "drugCode": "GLI2",
      "drugName": "Glimepiride 2mg",
      "genericName": "Glimepiride",
      "dose": 2,
      "doseUnit": "mg",
      "route": "PO",
      "frequency": "QD PC",
      "drugClassCode": "A10B",
      "prescribedAt": "2026-11-22T10:15:00+08:00",
      "encounterId": "OPD202611220001"
    }
  ],
  "meta": { "requestId": "req-20261124-000208", "total": 2, "nextCursor": null }
}
```

---

## 4. 平台提供的 API（HIS → 平台）

使用者在平台完成操作後，**由 HIS 主動呼叫**取回結果（1124 會議紀錄）。平台不直接寫入 HIS。

### 4.1 總覽

| 編號 | 名稱 | 方法與路徑 | 呼叫者 |
|---|---|---|---|
| PLT-01 | 開啟平台（建立啟動、取得 ticket） | `POST /launches`，HIS 以回傳的 `ticket` 組成啟動網址，再以瀏覽器開啟 | HIS 畫面按鍵：HIS 後端先呼叫，再開瀏覽器 |
| PLT-02 | 取回紀錄 | `POST /records/query` | HIS 後端 |
| PLT-03 | 紀錄文件（PDF）檢視網址 | `GET /records/{recordId}/pdf` | HIS 使用者在瀏覽器點擊（網址存於 HIS） |
| PLT-04 | 病人下載文件（去識別化 PDF） | `GET /shared-documents/{shareToken}/pdf` | 病人掃描 QR Code，經院方對外入口轉接 |

PLT-02 的路徑只有一支，以請求欄位 `recordTypes` 區分紀錄種類；HIS 不需要針對不同作業呼叫不同介面。HIS 可在使用者完成後立即呼叫，也可定時輪詢，兩種方式平台都支援。

**認證**：HIS 後端呼叫 PLT-01、PLT-02 時，使用 `Authorization: Bearer <token>`，token 由平台簽發給 HIS 的服務帳號，簽發方式待確認（見 8.1 #1）。PLT-03 由使用者瀏覽器開啟，走院內網路與 SSO；PLT-04 不需登入或身分核對，憑 `shareToken` 下載去識別化 PDF。

### 4.2 紀錄狀態

| `status` | 意義 | 回應內容 |
|---|---|---|
| `IN_PROGRESS` | 平台仍在生成、編輯、簽名，或使用者暫存尚未完成 | 只回識別與狀態，`content`、`documentUrl`、`hisNoteText` 皆為 `null`。HIS 應稍後再取（即 1124 會議紀錄的「處理中」） |
| `NOTE_COMPLETED` | 僅住院：營養師已確認訪視紀錄，但尚未審視完成衛教單張 | 回 `hisNoteText` 與 `content`（其中 `educationFlyer` 為 `null`），`documentUrl` 為 `null`。HIS 可先取回訪視紀錄 |
| `COMPLETED` | 使用者已確認完成（門診與衛教紀錄一次完成；住院為單張審視完成） | 回完整內容、`documentUrl` |

使用者的**暫存草稿不會對外提供內容**，HIS 只會看到 `IN_PROGRESS`。

住院營養師只完成訪視紀錄、沒有走到衛教單張時，紀錄停在 `NOTE_COMPLETED`，**平台不會自動產生單張**（單張是發給病人的文件，須經營養師審視）。營養師日後補完單張，狀態變 `COMPLETED`，`recordId` 不變，`documentUrl` 才會出現。

**住院各狀態的欄位規則**

| 欄位 | `IN_PROGRESS` | `NOTE_COMPLETED` | `COMPLETED` |
|---|---|---|---|
| `revision` | 0 | 1 | 與 `NOTE_COMPLETED` 相同（單張審視完成不遞增） |
| `author` | `null` | 確認訪視紀錄的營養師 | 審視完成單張的營養師 |
| `noteCompletedAt` | `null` | 訪視紀錄確認時間 | 保留 `NOTE_COMPLETED` 時的值 |
| `completedAt` | `null` | `null` | 單張審視完成時間 |
| `hisNoteText` | `null` | 有 | 與 `NOTE_COMPLETED` 相同 |
| `content.educationFlyer` | `null` | `null` | 有 |
| `documentUrl` | `null` | `null` | 有 |

- **HIS 覆寫備註欄的判斷**：`revision` 比 HIS 已存的大，才用新的 `hisNoteText` 覆寫備註欄；`revision` 相同就不動。因此單張審視完成（`NOTE_COMPLETED` → `COMPLETED`）時，備註欄不會被重寫，HIS 只需要補存 `documentUrl`。
- **單張審視前再改訪視紀錄**：營養師可直接修改，不算「撤回更正」，`status` 維持 `NOTE_COMPLETED`、內容維持上一次確認的版本，重新確認後 `revision` 加 1、`noteCompletedAt` 更新。
- 門診與衛教紀錄一次完成，沒有 `NOTE_COMPLETED`，`noteCompletedAt` 為 `null`。
- **撤回更正**：已 `COMPLETED` 的紀錄，使用者在平台重新開啟修改內容。更正期間 `pendingRevision` 為 `true`，`status`、`revision`、`documentUrl` 維持最後完成的版本；更正完成後 `revision` 加 1，`documentUrl` 不變（同一網址顯示最新版）。

---

### PLT-01 開啟平台（建立啟動並取得 ticket）

使用者在 HIS 按鍵開啟平台時，分兩步：**HIS 後端先 POST 到平台建立這次啟動，平台回傳 `launchId` 與 `ticket`；HIS 以 `ticket` 組成啟動網址，再用瀏覽器開啟。** 病歷號只出現在 HIS 後端對平台的 POST 本文，**網址只含一次性的 `ticket`，不含病歷號與任何識別資訊**（院方要求：網址參數須依規範編碼或加密；院方規定病歷號不得出現在 URL）。

![PLT-01 啟動流程](images/plt-01-launch-flow.svg)

**步驟 1：建立啟動（HIS 後端 → 平台）**

`POST /launches`　認證同 PLT-02（服務 token，見 4.1）。

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `classId` | string | 是 | 作業情境代碼：`"1"`＝衛教、`"2"`＝營養－住院、`"3"`＝營養－門診（出處：v4 p.44） |
| `patientId` | string | 是 | 病歷號 |
| `encounterId` | string\|null | 否 | 住院序號或門診序號 |
| `operatorId` | string | 是 | 操作的院內員工代號（來自 SSO） |

**回應 `data[]`**（單一元素）

| 欄位 | 型別 | 說明 |
|---|---|---|
| `launchId` | string | 本次作業識別，由平台產生的隨機值（不含病人資訊、猜不到）。用來串聯本次作業與其產生的紀錄，HIS 之後以此值呼叫 PLT-02。**與該次作業產生的紀錄同保存期限（5 年）**；超過後紀錄刪除，以此值呼叫 PLT-02 回 404 `LAUNCH_NOT_FOUND`。`launchId` 本身打不開任何畫面，只有帶服務 token 呼叫 PLT-02 才查得到紀錄。產生與沿用規則見下方「launchId 的產生與沿用」 |
| `ticket` | string | 一次性啟動票，由平台產生的隨機值（URL-safe 字元：英數、`-`、`_`），**5 分鐘內有效、只能使用一次**。與 `launchId` 是不同的值。HIS 以它組成啟動網址，用法見步驟 2 |
| `ticketExpiresAt` | string | `ticket` 失效時間 |

**步驟 2：組成啟動網址並開啟（瀏覽器）**

HIS 依所在環境，把 `ticket` 接在平台主機的啟動路徑後面，組成啟動網址，再以瀏覽器開啟：

```
https://<平台主機>/launch?ticket=<ticket>
```

| 環境 | 啟動網址範例 |
|---|---|
| SIT | `https://<平台 SIT 主機>/launch?ticket=q7Z2mK9xR4vT0bN8LwYc3sHd` |
| UAT | `https://<平台 UAT 主機>/launch?ticket=q7Z2mK9xR4vT0bN8LwYc3sHd` |
| 正式 | `https://<平台正式主機>/launch?ticket=q7Z2mK9xR4vT0bN8LwYc3sHd` |

- 平台主機依環境不同，於部署時由雙方約定；路徑 `/launch` 與參數名稱 `ticket` 各環境相同。
- `ticket` 只含 URL-safe 字元，直接接在網址後即可，不需再編碼。
- 每個環境的平台只認得自己簽發的 `ticket`：在 SIT 呼叫步驟 1 取得的 `ticket`，只能接在 SIT 的平台主機上使用。

平台要求 SSO 登入，且登入者必須等於步驟 1 的 `operatorId`，驗證通過後才開啟該病人的作業畫面，`ticket` 隨即作廢。`ticket` 逾時或已使用時，平台顯示「連結已失效，請從 HIS 重新開啟」（HTTP 410 `TICKET_EXPIRED`）；使用者回 HIS 再按一次按鍵，HIS 重新呼叫步驟 1 即可取得新的 `ticket`（`launchId` 依下方規則沿用）。

**平台暫時無法服務時**：步驟 1 失敗（逾時或 5xx）時，HIS 顯示「AI 平台暫時無法使用，請稍後再試」，不開啟瀏覽器；使用者可再按一次按鍵重試，HIS 不需自動重試。

**launchId 的產生與沿用**

平台每次收到步驟 1，依下列規則決定回傳原來的 `launchId` 還是產生新的：

| 情境 | `launchId` |
|---|---|
| 同一病人、同一次就診、同一個 `classId`，且該次作業尚未完成（紀錄還不是 `COMPLETED`，含住院停在 `NOTE_COMPLETED`） | 沿用原來的 |
| 該次作業已完成（紀錄為 `COMPLETED`） | 產生新的 |
| 換了一次就診（`encounterId` 不同，例如門診換了新的看診）或換了 `classId` | 產生新的 |
| 作業中重新產生衛教內容 | 沿用（仍是同一次作業） |
| 已完成的紀錄撤回更正 | 更正後的紀錄仍歸在原來的 `launchId`；即使更正是在之後另一次啟動中操作，也不會改掛到新的 `launchId`。HIS 以原來的 `launchId` 呼叫 PLT-02，就會取得最新修訂版（與 PLT-03 同一網址顯示最新修訂版一致） |
| 只按鍵進入平台檢視歷史紀錄，沒有產生任何紀錄 | 平台在按鍵當下無法得知使用者只是檢視，仍依上列規則回傳 `launchId`。這次沒有產生紀錄時，以該 `launchId` 呼叫 PLT-02 回空陣列；下次按鍵時作業仍未完成，沿用同一個 |

「同一次就診」以 `encounterId` 判斷；步驟 1 未帶 `encounterId` 時，以病歷號＋按鍵當日視為同一次就診。

使用者也可以不經 HIS，直接在平台輸入病歷號查詢（1124 會議紀錄：衛教中心的第二個入口）；此時平台以 HIS-01、HIS-02 查詢病人與就診，不需要啟動連結。

平台會保存每次啟動紀錄，保存期限與紀錄相同（5 年）。

---

### PLT-02 取回紀錄

`POST /records/query`

**請求**

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `launchId` | string | 擇一 | 以啟動時的 `launchId` 取回該次作業產生的紀錄（建議） |
| `patientId`＋`encounterId` | string | 擇一 | 無 `launchId` 時，以病人與就診取回；`encounterId` 可省略 |
| `recordTypes` | string[] | 否 | `NUTRITION_INPATIENT`、`NUTRITION_OUTPATIENT`、`EDUCATION`；不填回全部 |
| `includeContent` | boolean | 否 | 預設 `true`；`false` 時只回狀態與網址，不回 `content` |

**回應 `data[]`**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `recordId` | string | 紀錄識別，不可猜測的隨機值（非病歷號、非流水號） |
| `recordType` | string | 同上 |
| `status` | string | `IN_PROGRESS`／`NOTE_COMPLETED`／`COMPLETED`，見 4.2 |
| `launchId` | string\|null | |
| `patientId` | string | |
| `encounterId` | string\|null | |
| `revision` | integer | 修訂序號。未完成（`IN_PROGRESS`）為 0；住院訪視紀錄確認（`NOTE_COMPLETED`）、門診與衛教初次完成為 1；之後每次內容更正完成加 1；住院單張審視完成（`NOTE_COMPLETED` → `COMPLETED`）不遞增。`recordId` 不變。HIS 以此判斷是否覆寫備註欄，規則見 4.2 |
| `pendingRevision` | boolean | 已完成的紀錄正被撤回更正中為 `true`。此時 `status` 仍為 `COMPLETED`、`revision` 與 `documentUrl` 維持最後完成的版本，更正完成後 `revision` 加 1 |
| `createdAt`／`updatedAt`／`completedAt` | string\|null | `completedAt` 只有 `COMPLETED` 才有值 |
| `noteCompletedAt` | string\|null | 僅住院：訪視紀錄確認時間（`NOTE_COMPLETED` 起有值）；門診、衛教為 `null` |
| `author` | object\|null | `{ "employeeId": "...", "name": "..." }` 最近一次完成該階段的營養師或衛教師（`NOTE_COMPLETED` 為確認訪視紀錄者，`COMPLETED` 為審視完成者）；`IN_PROGRESS` 為 `null` |
| `documentUrl` | string\|null | **HIS 應保存此網址**（`IN_PROGRESS`、`NOTE_COMPLETED` 時為 `null`）；使用者點擊時由平台動態產生 PDF（見 PLT-03） |
| `hisNoteText` | string\|null | 可直接存入 HIS 備註欄的純文字，內容規則見 5.1 |
| `content` | object\|null | 結構化內容，依 `recordType` 見第 5 章 |

**範例（已完成）**

```json
{
  "data": [
    {
      "recordId": "rec_7f3c9a1e4b2d4c8f",
      "recordType": "NUTRITION_INPATIENT",
      "status": "COMPLETED",
      "launchId": "L-20261124-0001",
      "patientId": "9000001",
      "encounterId": "IPD202611180007",
      "revision": 1,
      "createdAt": "2026-11-23T09:05:00+08:00",
      "updatedAt": "2026-11-23T10:12:00+08:00",
      "noteCompletedAt": "2026-11-23T09:50:00+08:00",
      "completedAt": "2026-11-23T10:12:00+08:00",
      "author": { "employeeId": "N0456", "name": "林營養師" },
      "documentUrl": "https://platform.example.local/api/v1/records/rec_7f3c9a1e4b2d4c8f/pdf",
      "hisNoteText": "（見 5.1）",
      "content": { "…": "見第 5 章" }
    }
  ],
  "meta": { "requestId": "req-20261124-000301", "total": 1, "nextCursor": null }
}
```

**`content` 範例（`NUTRITION_INPATIENT`，管灌個案）**

```json
{
  "visitDate": "2026-11-23",
  "anthropometrics": { "heightCm": 168.0, "weightKg": 68.8, "bmi": 24.4, "idealBodyWeightKg": 62 },
  "visitNoteText": "72 歲男性，吸入性肺炎併急性呼吸衰竭，插管中，NG 灌食。灌食前反抽 80 mL，今日排便 1 次……（營養師審視後全文）",
  "intake": {
    "route": "TUBE_FEEDING",
    "tubeFeeding": { "volumeMl": 1050, "kcal": 1050, "proteinG": 42 },
    "recall24h": [],
    "supplements": [],
    "totals": { "kcal": 1050, "proteinG": 42, "fatG": null, "carbG": null }
  },
  "target": {
    "weightBasis": "IBW",
    "kcal": 1600,
    "proteinG": 75,
    "mealsPerDay": 4,
    "includeMilk": false,
    "portionPlan": [],
    "supplementsPlan": []
  },
  "nutritionDiagnoses": [
    { "category": "NI", "problem": "NI-1.2 熱量攝取不足", "etiology": "灌食耐受不佳（反抽量多、腹瀉）", "signsSymptoms": "攝取 1050 大卡，約建議量 66%" }
  ],
  "labsReferenced": [
    { "standardCode": "ALB", "valueText": "2.6", "unit": "g/dL", "specimenDateTime": "2026-11-23T06:10:00+08:00" }
  ],
  "educationFlyer": {
    "educationGoals": [ "飲食攝取量達75%建議量", "改善營養相關生理問題" ],
    "sections": [
      { "key": "KEY_REMINDERS", "title": "給您的重點提醒", "visible": true, "text": "灌食時請抬高床頭 30 度以上……" },
      { "key": "WEIGHT", "title": "體重控制", "visible": false, "text": "" }
    ],
    "generatedAt": "2026-11-23T10:05:00+08:00"
  },
  "templateVersion": "flyer-2026.12.1"
}
```

**範例（未完成）**

```json
{
  "data": [
    {
      "recordId": "rec_7f3c9a1e4b2d4c8f",
      "recordType": "NUTRITION_INPATIENT",
      "status": "IN_PROGRESS",
      "launchId": "L-20261124-0001",
      "patientId": "9000001",
      "encounterId": "IPD202611180007",
      "revision": 0,
      "createdAt": "2026-11-23T09:05:00+08:00",
      "updatedAt": "2026-11-23T09:40:00+08:00",
      "noteCompletedAt": null,
      "completedAt": null,
      "author": null,
      "documentUrl": null,
      "hisNoteText": null,
      "content": null
    }
  ],
  "meta": { "requestId": "req-20261124-000302", "total": 1, "nextCursor": null }
}
```

**錯誤**：`launchId` 不存在或已超過保存期限（5 年）→ 404 `LAUNCH_NOT_FOUND`；同時缺少 `launchId` 與 `patientId` → 400 `INVALID_PARAMETER`。

---

### PLT-03 紀錄文件（PDF）檢視網址

`GET /records/{recordId}/pdf`

**這個網址由 PLT-02 的 `documentUrl` 提供，HIS 把它存入病歷；日後使用者在 HIS 內點擊即可開啟。**

- 平台依 `recordId` 從保存的紀錄**即時組成 PDF**，不保存 PDF 檔。
- 網址只含不可猜測的 `recordId`，**不含病歷號**，也不夾帶會過期的憑證，因此可長期保存（紀錄保存 5 年）。
- 身份驗證：僅限院內網路；使用者瀏覽器未登入時導向院方 SSO。平台不接受匿名存取。

| HTTP | 時機 |
|---|---|
| 200 | `Content-Type: application/pdf`，`Content-Disposition: inline`，`Cache-Control: no-store` |
| 202 | 紀錄尚在生成中，本文 `{ "status": "PROCESSING" }`，使用者稍後重新整理 |
| 401／403 | 未登入／無權限 |
| 404 | `recordId` 不存在 |
| 410 | 超過保存期限（5 年），已刪除 |

**文件內容**：營養照護紀錄對應「個人化營養衛教單」；衛教紀錄對應「衛教紀錄單」。

**修改與範本版本**
- 紀錄經撤回更正後，**同一網址顯示最新修訂版**；舊版本內容保留在平台、不對外。
- PDF 範本改版時，已完成的舊紀錄**仍以完成當時的範本版本呈現**（紀錄內存 `templateVersion`），確保內容與當時一致。

---

### PLT-04 病人下載文件

`GET /shared-documents/{shareToken}/pdf`

病人掃描文件上的 QR Code，直接下載**去識別化版本**的 PDF，不需登入、也不需輸入身分證字號（院方考量住院長者操作不便，不設身分核對）。個人化營養衛教單與衛教紀錄單上都印有 QR Code。流程依 1124 會議紀錄：

> 病人手機 → 院方對外入口 → 反向代理／WAF → APIM（或院方網頁程式轉呼叫）→ 平台

| 項目 | 約定 |
|---|---|
| `shareToken` | 與 `recordId` 不同的隨機值，專供病人下載，可個別撤銷。**每份紀錄一個固定的 `shareToken`**，PDF 上的 QR Code 每次組成都是同一個。下載不經身分核對，`shareToken` 是唯一的保護：平台以密碼學安全亂數產生，長度至少 128 位元，無法由 `recordId`、病歷號或時間推得 |
| 回應 | 200 `Content-Type: application/pdf`，`Cache-Control: no-store`；未就緒 202 `{ "status": "PROCESSING" }`；`shareToken` 不存在 404；已撤銷或超過保存期限 410 |
| 有效期 | 與紀錄保存期限相同（5 年），可個別撤銷；院方有不同要求可調整 |
| 不開放 | AI 平台入口不直接對外網開放 |

**去識別化**：平台從紀錄即時組成 PDF 時，先移除可直接識別病人的資料，再產出。病人拿到的 PDF 只提供衛教資訊，沒有可對應到特定病人的個資。

| 處理 | 項目 |
|---|---|
| 移除 | 姓名、病歷號、出生日期、就診序號（住院序號、門診序號）、床號、簽名 |
| 保留 | 性別、年齡、身高、體重、BMI、診斷、檢驗值、衛教日期，以及建議與衛教內容 |

保留的項目是個人化建議（例如每日建議熱量）的計算依據，病人回家才看得懂建議從何而來；沒有姓名與病歷號，他人拿到也無法對應到是哪位病人。

**與 PLT-03 的差別**

| | PLT-03 | PLT-04 |
|---|---|---|
| 使用者 | HIS 使用者 | 病人 |
| 驗證 | 院內網路＋院方 SSO | 不需登入，憑 QR Code 中的 `shareToken` |
| PDF 內容 | 完整版（含病人識別資料） | 去識別化版 |

兩者來自同一份紀錄，平台每次即時組成，不保存 PDF 檔；紀錄撤回更正後，兩者都顯示最新修訂版。

正式網域、路徑與轉接方式，待部署與整合測試時確認。

---

## 5. 紀錄內容（PLT-02 的 `hisNoteText` 與 `content`）

### 5.1 `hisNoteText`

供 HIS 直接存入既有備註欄的純文字，由平台把結構化內容組成：

- **營養照護紀錄（住院）**：整合後的營養師訪視紀錄全文，後接一行「營養診斷：問題，病因（病徵）」（有幾組列幾組），並視情況附飲食攝取與建議攝取量一行。
- **營養照護紀錄（門診）**：依序為「24 小時飲食紀錄」文字、一行「營養診斷：問題，病因（病徵）」（有幾組列幾組）、「營養教育及諮詢介入措施」，並附飲食攝取與建議攝取量一行。❓ 門診的組法為我方提案，尚待營養部對照現行 HIS 備註欄的寫法確認（見 8.3 #10）。
- **衛教紀錄**：依序為「【衛教項目】」「【認知與遵從度評估】」「【下次需加強】」「【區間內異常值提醒】」及衛教師手寫備註。

HIS 若有結構化欄位可使用，請改取 `content`。

### 5.2 `content`：營養照護紀錄（住院，`NUTRITION_INPATIENT`）

| 欄位 | 型別 | 說明 |
|---|---|---|
| `visitDate` | string | 訪視日期 |
| `visitType` | string | 訪視類型：`INITIAL`（首次）、`FOLLOW_UP`（追蹤；平台依該住院是否已有前次營養紀錄判定） |
| `anthropometrics` | object | `{ heightCm, weightKg, bmi, idealBodyWeightKg }` |
| `visitNoteText` | string | 整合後的營養師訪視紀錄全文（營養師審視後），已包含訪視所見與建議、衛教內容，不另提供分段欄位 |
| `intake` | object | 實際攝取，見下表 |
| `target` | object | 建議攝取量，見下表 |
| `nutritionDiagnoses` | object[] | 最多 2 組：`{ category, problem, etiology, signsSymptoms }`。`category`：`NI`（攝取）、`NC`（臨床）、`NB`（行為與環境）；`problem` 為診斷全文，例 `"NI-1.2 熱量攝取不足"` |
| `labsReferenced` | object[] | 營養師勾選供判讀的檢驗：`{ standardCode, valueText, unit, specimenDateTime }` |
| `educationFlyer` | object\|null | 衛教單張，見下表；`NOTE_COMPLETED` 時為 `null` |
| `templateVersion` | string | PDF 範本版本 |

`intake`：

| 欄位 | 型別 | 說明 |
|---|---|---|
| `route` | string | `TUBE_FEEDING`／`ORAL` |
| `tubeFeeding` | object\|null | 管灌：`{ volumeMl, kcal, proteinG }`（實際灌食量） |
| `recall24h` | object[] | 口進食：`{ mealSlot, foodGroup, servings }` |
| `supplements` | object[] | 營養品：`{ code, name, servings, kcal, proteinG }` |
| `totals` | object | `{ kcal, proteinG, fatG, carbG }`，含營養品 |

`target`：

| 欄位 | 型別 | 說明 |
|---|---|---|
| `weightBasis` | string | `IBW`（理想）、`ADJ`（調整）、`ACT`（現有） |
| `kcal`／`proteinG` | number | 建議熱量、蛋白質 |
| `mealsPerDay` | integer | 餐次 3～6 |
| `includeMilk` | boolean | 是否含奶製品 |
| `portionPlan` | object[] | 口進食者的六大類建議份數：`{ mealSlot, foodGroup, servings }` |
| `supplementsPlan` | object[] | 計畫使用的營養品 |

`educationFlyer`：

| 欄位 | 型別 | 說明 |
|---|---|---|
| `educationGoals` | string[] | 營養教育目標（複選，最多 6 項文字） |
| `sections` | object[] | 單張各區塊：`{ key, title, visible, text }`，`visible=false` 表示營養師隱藏、不列印 |
| `generatedAt` | string | |

### 5.3 `content`：營養照護紀錄（門診，`NUTRITION_OUTPATIENT`）

包含 5.2 的 `anthropometrics`、`intake`（口進食）、`target`、`nutritionDiagnoses`、`labsReferenced`、`educationFlyer`、`templateVersion`，另加：

| 欄位 | 型別 | 說明 |
|---|---|---|
| `visitDate` | string | 看診日期 |
| `selectedLabDate` | string\|null | 營養師選用的檢驗日期 |
| `clinicType` | string | 門診種類：`DIABETES`、`CKD`、`SELF_PAID`、`HEALTH_CHECK`、`PARKINSON`、`HEMODIALYSIS`、`PERITONEAL_DIALYSIS`、`CANCER`、`METABOLIC_SYNDROME`、`OTHER` |
| `makeupOrAdvance` | string\|null | 糖尿病門診：`MAKEUP`（補做）、`ADVANCE`（預做） |
| `nutritionOrderCode` | string\|null | 對應營養醫令，例 `LDM2` |
| `selfPaidSupplementsText` | string\|null | 病人自費藥品、鈣片（文字） |
| `lifestyle` | object | `{ smoking, alcohol, betelNut, exercise }`；`smoking`、`alcohol`、`betelNut`：`NONE`、`YES`、`QUIT`；`exercise`：`{ timesPerWeek, durationBand, types[], otherText, text }`，`text` 為平台依前四欄組成的一句話（例：「每週 3 次，每次 15-30 分，有氧、快走」），HIS 的「運動習慣說明」直接取用 |
| `recall24hText` | string | 24 小時飲食紀錄（自由文字） |
| `learningAssessment` | object | `{ willingness, comprehension, postEducationUnderstanding, behaviorChange }`，值為下表代碼（可為 `null` 表示未填）。❓ 院方新表單的選項較少（無「不適用」，「衛教後認知」只有 2 項），請院方自行對應或擴充 |
| `interventions` | string[] | 營養教育及諮詢介入措施（複選，文字） |
| `specialty` | object\|null | 依 `clinicType`：見下 |
| `signatures` | object | `{ "patient": { "signed": true, "signedAt": "..." } }` |

`learningAssessment` 值域：

| 題目 | 代碼：平台顯示文字 |
|---|---|
| `willingness`（學習意願）、`comprehension`（理解力） | `GOOD`：佳；`FAIR`：可；`POOR`：差；`NOT_APPLICABLE`：不適用 |
| `postEducationUnderstanding`（衛教後認知） | `FULL`：完全了解；`PARTIAL`：普通了解；`NONE`：完全不了解；`NOT_APPLICABLE`：不適用 |
| `behaviorChange`（行為改變） | `GOOD_ACTION`：有意願執行力佳；`FAIR_ACTION`：有意願執行力可；`TRY_CHANGE`：有意願嘗試改變；`NOT_APPLICABLE`：不適用 |

`specialty`：

| `clinicType` | 欄位 |
|---|---|
| `PARKINSON` | `hoehnYahrStage`：`null`（未分期）、`"1"`、`"1.5"`、`"2"`、`"2.5"`、`"3"`、`"4"`、`"5"` |
| `HEMODIALYSIS` | `preWeightKg`、`postWeightKg`、`ultrafiltrationKg`（預脫水重量，前減後） |
| `PERITONEAL_DIALYSIS` | `solutions[]`：`{ solutionType, volumeMl, absorbedKcal }`（可同時多種藥水；`solutionType` 為葡萄糖 1.5%、葡萄糖 2.5%、葡萄糖 4.25%、愛多尼爾 Extraneal 7.5%；Extraneal 的 `absorbedKcal` 換算待院方提供，先為 `null`）；合計：`totalVolumeMl`、`avgGlucosePercent`、`absorbedGlucoseG`、`absorbedKcal` |
| `CANCER` | `cancerTypes[]`（癌別，複選，值為 HIS 代碼；清單見 8.2 #7）、`treatments[]`、`referralReasons[]`、`referralOtherText`（轉介原因選「其他」時的自行輸入文字）、`pgSga`：`{ weightOneMonthAgoKg, weightLossTwoWeeks, intakeScore, symptoms[], activityScore, totalScore, grade }` |
| `SELF_PAID`、`HEALTH_CHECK` | `note` |

❓ 帕金森分期以 Hoehn-Yahr 示意，請院方確認院內採用的分期標準（見 8.3 #11）。

❓ `pgSga` 由平台畫面填寫並記錄評估結果；是否需由 HIS 讀回既有分數、要對應 HIS 的哪些欄位，見 8.3 #11。

### 5.4 `content`：衛教紀錄（`EDUCATION`）

| 欄位 | 型別 | 說明 |
|---|---|---|
| `educationDate`／`educationTime` | string | 衛教日期、時間 |
| `isAdvance` | boolean\|null | 預做：病人尚未看診、先行衛教；為 `true` 時 `educationDate` 為使用者手動輸入的衛教日期 |
| `topics` | string[] | 衛教項目，值為 6.9 的代碼（共 23 項） |
| `assessments` | object | 認知與遵從度評估 10 題，鍵值見 6.10 |
| `nextFocus` | string\|null | 下次需加強的項目 |
| `remarks` | string\|null | 衛教師備註（含平台自動組成的判讀說明） |
| `signatures` | object | `{ "educator": { signed, signedAt }, "patient": { signed, signedAt } }` |
| `templateVersion` | string | PDF 範本版本 |

> 衛教單張上的病人資料（年齡、體重、BMI、診斷）與檢驗值，由平台保存完成當時的內容以重新產生 PDF，不在本 API 提供。HIS 要取回當時的衛教單張，請用 PLT-03。

---

## 6. 代碼表與參考資料

> 本章列出平台使用的標準代碼，以及目前已知的院方代碼值。**院方代碼與名稱以 HIS-12、HIS-13 回傳為準**；本章已知值取自 1116 流程截圖，只供開發與對照參考。

### 6.1 紀錄種類與狀態

見 4.2 與 PLT-02。

### 6.2 食物類別與餐次

| `foodGroup` | 中文 |
|---|---|
| `GRAIN` | 全穀雜糧類 |
| `LOW_PROTEIN_STARCH` | 低氮澱粉（慢性腎臟病用） |
| `MEAT_MEDIUM_FAT` | 豆魚蛋肉類（中脂） |
| `MILK_FULL_FAT` | 奶類（全脂） |
| `VEGETABLE` | 蔬菜類 |
| `FRUIT` | 水果類 |
| `OIL` | 油脂堅果類 |

`mealSlot`：`BREAKFAST`、`MORNING_SNACK`、`LUNCH`、`AFTERNOON_SNACK`、`DINNER`、`EVENING_SNACK`。

### 6.3 檢驗標準代碼

`standardCodes` 與回應的 `standardCode` 使用下表。HIS 的檢驗代碼與下表標準代碼的對應，由 HIS-13 的 `standardCode` 提供；院方尚未對應者由雙方對照。

| 標準代碼 | 檢驗 | 來源 |
|---|---|---|
| `ALB` | 白蛋白 Albumin | 1116、v4 |
| `GOT` | AST／GOT | 1116、v4 |
| `GPT` | ALT／GPT | 1116、v4 |
| `BUN` | 血中尿素氮 | 1116、v4 |
| `CR` | 肌酸酐 Creatinine | 1116、v4 |
| `EGFR` | 腎絲球過濾率估算 eGFR（一律取 HIS 檢驗值，平台不自行推算） | 1116、v4 |
| `NA`、`K`、`CL` | 鈉、鉀、氯 | 1116、v4 |
| `CRP` | C 反應蛋白 | 1116、v4 |
| `AC` | 空腹血糖（飯前） | v4 |
| `GLU_RANDOM` | 隨機血糖（1116 流程 p12 的 Glucose） | 1116、門診營養表單 |
| `PC` | 飯後血糖 | v4 |
| `HBA1C` | 糖化血色素 | 1116、v4 |
| `CHOL` | 總膽固醇 | 1116、v4 |
| `TG` | 三酸甘油酯 | 1116、v4 |
| `HDLC`、`LDLC` | 高密度、低密度脂蛋白膽固醇 | 1116、v4 |
| `HGB` | 血色素 | 1116、v4 |
| `WBC` | 白血球 | 1116、v4 |
| `UA` | 尿酸（血） | 1124 |
| `UACR` | 尿液白蛋白肌酸酐比值（v4 範例稱 `ACR`） | v4 |
| `MICROALB` | 微量白蛋白 | v4 |
| `UCR` | 尿液肌酸酐 | v4 |
| `U-GLU`、`U-PROT` | 尿糖、尿蛋白 | 門診營養表單 |
| `GA` | 糖化白蛋白 | v4 |
| `BILT`、`BILD` | 總膽紅素、直接膽紅素 | v4 |
| `HCT`、`TP`、`CA`、`P`、`MG`、`RGT`、`INS`、`HOMA`、`PTH`、`TSAT`、`FER`、`IRON`、`B12`、`FOL`、`VITD`、`ANC`、`PLT` | 各專科門診用檢驗 | 門診營養表單 |

> `UA` 為 1124 會議在原有六項檢驗之外新增的「血中尿酸」，與 HIS 常見的 `U-` 開頭尿液項目易混淆，各代碼的實際對應併入 8.2 #5 確認。

### 6.4 檢驗參考範圍

由 HIS-13 `/lab-items/query` 提供，不使用設定檔。

### 6.5 藥物 7 類分類

由 HIS-08 的 `drugClassCode` 提供，分類代碼見 HIS-12 `DRUG_CLASS`；不使用設定檔。

### 6.6 飲食醫囑與管灌處置代碼（已知值，以 HIS-12 為準）

| 代碼 | 名稱 |
|---|---|
| `DIET1` | 一般飲食 |
| `DIET2` | 一般灌食 Diet≤2500 卡（天） |
| `DIET3` | 一般灌食 Diet>2500 卡（天） |
| `DIET4` | 特殊飲食 |
| `DIET5` | 複合式飲食 |
| `47018C` | N-G feeding（管灌處置） |

1116 流程該代碼表下緣被遮，DIET5 之後是否還有代碼，由 HIS-12 提供完整清單即可確認。

### 6.7 飲食種類 00～21（已知值，以 HIS-12 `DIET_TYPE` 為準）

00 不搭餐、01 普通餐、02 元氣餐、03 稀飯軟食、04 一般灌食≤2500卡、05 一般灌食>2500卡、06 全流飲食（自費）、07 營養調整灌食≤2500卡、08 營養調整灌食>2500卡、09 預解元素灌食≤1000卡、10 預解元素灌食 1001–2000卡、11 預解元素灌食>2000卡、12 半流飲食（Bland-2）、13 月子餐、14 治療餐（Cure）、15 清流配方、16 溫和一期、17 禁食、18 免疫調節灌食≤1000卡、19 免疫調節灌食 1001–2000卡、20 免疫調節灌食>2000卡、21 不搭餐加點。

❓ 我方建議在 HIS-12 `DIET_TYPE` 的 `attributes.isTubeFeeding` 標為管灌的種類：04、05、07、08、09、10、11、18、19、20（名稱含「灌食」者）。請院方確認或修正；其餘（例如 06 全流飲食（自費）、17 禁食、清流配方）依院方判斷。

### 6.8 飲食限制類別 01～28（已知值，以 HIS-12 `MEAL_RESTRICTION` 為準）

01 早葷、02 全素、03 糖尿病飲食、04 低油飲食、05 低普林飲食、06 低蛋白、07 低鹽飲食、08 低膽固醇、09 低渣飲食、10 高蛋白飲食、11 高纖飲食、12 黃豆飲食、13 肺阻塞（COPD）、14 限水飲食、15 未洗腎低蛋白、16 洗腎飲食、17 肝性低蛋白飲食、18 肝性高蛋白飲食、19 牛奶過敏飲食、20 敗血症元素飲食、21 腹瀉飲食、22 初一十五素、23 小兒管灌食、24 肝性無蛋白飲食、25 活力飲食、26 低碘飲食、27 清流質、28 連續管灌。

### 6.9 衛教項目（`EDUCATION` 的 `topics`，共 23 項）

| 代碼 | 衛教項目 | 代碼 | 衛教項目 |
|---|---|---|---|
| `DM_AWARENESS` | 認識糖尿病 | `NEPHROPATHY` | 腎病變衛教 |
| `DIET` | 飲食衛教 | `SICK_DAY` | 生病日衛教 |
| `HYPOGLYCEMIA_CARE` | 低血糖護理衛教 | `UTI` | 泌尿道感染衛教 |
| `HYPERGLYCEMIA` | 高血糖衛教 | `ORAL_CARE` | 口腔照護衛教 |
| `HYPERLIPIDEMIA` | 高血脂 | `COMPLICATIONS` | 合併症衛教 |
| `EXERCISE` | 運動衛教 | `TRAVEL` | 旅行注意事項衛教 |
| `FOOT_CARE` | 足部護理衛教 | `PSYCHOSOCIAL_SUPPORT` | 社會及心理支持 |
| `SELF_MONITORING` | 自我監測 | `SMOKING_CESSATION` | 戒菸衛教 |
| `SELF_GLUCOSE_ADJUSTMENT` | 自我依血糖監測調整衛教 | `ALCOHOL_CESSATION` | 戒酒衛教 |
| `RETINOPATHY` | 視網膜病變衛教 | `BETEL_NUT_CESSATION` | 戒檳衛教 |
| `ORAL_MED_CAUTION` | 口服降血糖藥注意事項 | `INSULIN_INJECTION` | 胰島素注射衛教 |
| `CHRONIC_PRESCRIPTION` | 慢箋回院衛教 | | |

> 這 23 項與個管系統既有核取方塊對齊；個管系統的實際項目代碼由 HIS-12 `EDUCATION_TOPIC` 提供，平台據此對照。

### 6.10 認知與遵從度評估（10 題）

| 鍵 | 題目 | 選項 |
|---|---|---|
| `dmAwareness` | 認識糖尿病 | 了解／加強／不了解 |
| `oralMedAdherence` | 口服藥遵從性（種類／劑量／用法） | 良好／尚可／不佳／未用藥 |
| `hyperglycemiaKnowledge` | 高血糖知識 | 了解／需加強 |
| `hypoglycemiaKnowledge` | 低血糖知識 | 了解／需加強 |
| `chronicComplications` | 慢性合併症 | 了解／需加強 |
| `sickDayManagement` | 生病日處理 | 了解／需加強 |
| `travelPrecautions` | 旅行注意事項 | 了解／需加強 |
| `familySocialSupport` | 家庭／社會支持系統 | 良好／尚可／不佳 |
| `insulinInjection` | 注射胰島素 | 良好／尚可／不佳／無施打 |
| `footCare` | 足部照護（穿著鞋襪） | 良好／尚可／不佳 |

---

## 7. 與 v4 的對照（對照用，開發可略過）

v4（2026-11-24 需求架構簡報）的路徑與欄位僅作參考。本版改為資源式設計，同一類資料只開一支（例外：門診用藥依 v4 獨立為 HIS-16，不與住院用藥 HIS-08 共用）。

### 7.1 院方提供的查詢 API

| v4 編號 | v4 名稱 | 本版對應 | 差異 |
|---|---|---|---|
| IPD-01 | 住院基本資料 | HIS-02 就診、HIS-03 身體量測 | 身高體重改由量測 API 提供 |
| IPD-02 | 入院診斷／Problem List／入院病摘 | HIS-06 診斷、HIS-11 `ADMISSION_SUMMARY` | 結構化診斷與病摘文字分開 |
| IPD-03 | 疾病史／手術史 | HIS-07 | 新增過敏史（1116 流程要求）；`status` 值域改為 `PRESENT`、`DENIED`、`ON_MEDICATION`、`UNKNOWN` |
| IPD-04 | 飲食／管灌醫囑 | HIS-09 | 加入停止時間與狀態 |
| IPD-05 | 實際供餐／營養設定 | HIS-10 | 新增加鹽量、NG 有無、代碼 00～21／01～28；`restrictions` 由字串陣列改為 `{ code, name }` |
| IPD-06 | 目前有效用藥 | HIS-08 | 新增 DC 狀態、藥物分類 |
| IPD-07 | 護理監測／TPR／I-O／血糖 | HIS-03（體重）、HIS-04 | 只留 1116 流程要抓的項目；v4 的體溫、脈搏、呼吸、SpO2 不列；血壓改供衛教個管（HIS-03） |
| IPD-08 | 轉入護理摘要 | HIS-11 `NURSING_TRANSFER_SUMMARY` | 純文字原文，不分項 |
| IPD-09 | DART 護理紀錄 | HIS-11 `NURSING_NOTE` | 新增 `focus` |
| IPD-10 | 檢驗歷程 | HIS-05 | 三條原有路徑合併為一支；條件統一為 `patientId`＋期間 |
| OPD-01 | 門診病人基本資料 | HIS-01 | 與住院、衛教共用 |
| OPD-02 | 門診就診內容 | HIS-02、HIS-03 | 看診資訊與量測分開 |
| OPD-03 | 門診診斷與醫令 | HIS-06、HIS-09 | 診斷與醫令分開 |
| OPD-04 | 門診用藥 | HIS-16 | 依 v4，門診用藥獨立一支 |
| EC-01 | 基本資料與身體量測 | HIS-01、HIS-03 | `latestOnly` 取最近一筆；**BMI 由平台計算，不需 HIS 提供** |
| EC-02 | 檢驗歷程 | HIS-05 | |
| EC-03 | 檢驗項目 mapping | HIS-13、6.3 | 改由檢驗項目主檔 API 提供，含參考範圍 |

### 7.2 設計差異摘要

- 住院查詢以 `encounterId` 取代 v4 的 `admissionDate`（1124 會議紀錄：院方確認每次住院有住院號，啟動時帶入）；期間欄位 `startDate`／`endDate` 統一改名為 `from`／`to`。
- v4 IPD-03 的 ICD 碼保留為 HIS-07 的 `code`；IPD-05 的 `serviceDate` 以 `updatedAt` 取代，`feedingRoute` 以 `ngStatus` 與 HIS-12 `DIET_TYPE` 的 `isTubeFeeding` 表達。
- 路徑去除 `/inpatients`、`/outpatients`、`/education-center` 等前綴與 `/query` 前的多餘階層，改為「資源名稱＋`/query`」。
- 回應不再用 `success` 欄位，成功與否由 HTTP 狀態碼表示；錯誤採 RFC 9457。
- 日期欄位命名統一：日期為 `xxxDate`、日期時間為 `xxxDateTime`／`xxxAt`。
- 途徑（route）、頻次等值域請全院統一寫法。

### 7.3 本版新增的院方 API

- HIS-12 代碼表、HIS-13 檢驗項目主檔：v4 沒有對應，原先以截圖或設定檔處理，本版改為由 HIS 提供，避免平台寫死院方代碼。
- HIS-14 既有衛教紀錄、HIS-15 既有營養紀錄：v4 沒有列。平台上線前已存在的紀錄只在 HIS 或個管系統內，需要讀取才能顯示前次紀錄。

### 7.4 平台提供的 API

v4 的啟動連結只列出參數構想（含 `admissionDate`、`visitDate`、`encounterId2`），QR 下載 PDF 無規格；本版啟動改為 HIS 後端先 POST 到平台，平台回傳 `launchId` 與短效的 `ticket`，由 HIS 依環境組成啟動網址，網址不含病歷號與任何識別資訊（見 PLT-01）。本版新增 PLT-02、PLT-03、PLT-04（原 PLT-04 簽名圖檔已取消，原 PLT-05 遞補為 PLT-04），並將 PDF 改為動態產生的檢視網址。

---

## 8. 待院方確認事項

### 8.1 認證與連線

1. **認證與 SSO**（2.3、4.1、PLT-01、PLT-03）：
   - 院方 API 的 Bearer token 如何簽發（OAuth 2.0 client credentials、API Key 或其他院方既有機制）。
   - HIS 後端呼叫平台 PLT-01、PLT-02 的服務 token 如何簽發與交付（由平台簽發 client credentials，或沿用院方既有機制）。
   - SSO 串接規格與測試資訊；HIS 使用者點擊 `documentUrl` 時，院內網路與 SSO 驗證流程能否達成。
2. **啟動連結**（PLT-01）：
   - HIS 按鍵時能否由 HIS 後端先呼叫平台 `POST /launches`，取得 `ticket` 後組成啟動網址再開啟瀏覽器。這是 PLT-01 做法的前提。
   - 網址只含一次性隨機的 `ticket`、不含任何識別資訊，是否符合院方「網址參數須依規範編碼或加密」的要求。
3. **院方 API 主機、VPN 與測試環境**：實際主機位置、VPN 申請、測試環境。

### 8.2 資料來源

4. **門診就醫序號**（3.3）：門診是否有可唯一識別一次看診的就醫序號；若無，HIS-02 如何提供。
5. **檢驗**（HIS-05、HIS-13、6.3）：建議 HIS-05 逐筆提供 `abnormalFlag` 與參考範圍；無法逐筆提供時，建議由 HIS-13 提供含性別、年齡差異的參考範圍。請院方視 HIS 有無資料自行評估，無法提供的部分請告知。各檢驗代碼（含 `UA` 與 `U-` 開頭尿液項目）對照 6.3。
6. **藥物 7 類分類依據**（HIS-08、HIS-16）：建議 HIS-08、HIS-16 逐筆提供藥理分類（`drugClassCode`），HIS-12 `DRUG_CLASS` 提供名稱，並於 `attributes.highlightGroup` 標示哪些屬於 7 類。請院方視 HIS 有無資料自行評估，無法提供的部分請告知，由雙方對照。
7. **代碼表**（HIS-12）：飲食醫囑、飲食種類、飲食限制、營養醫令、門診別、個管系統衛教項目，建議都由 HIS 以 API 提供；`DIET_TYPE` 建議標示是否為管灌（`isTubeFeeding`），我方預填的建議種類見 6.7，請院方確認或修正。門診癌別（5.3 `cancerTypes`）：新表單標題為「14 大癌別」，但範例畫面只列出 8 項（口腔癌、鼻咽癌、肝癌、胃癌、大腸直腸癌、乳癌、肺癌、非14癌），請提供完整 14 項清單與代碼。請院方視 HIS 有無資料自行評估，無法提供的部分請告知。

8. **糖尿病門診營養醫令 LDM1～LDM5**（HIS-09、HIS-12 `NUTRITION_ORDER`、5.3 `nutritionOrderCode`）：營養部流程表示糖尿病門診由醫令帶入 LDM1～LDM5（營養部資料亦見「階段別 LDM2」，來源為門診醫令查詢 M0511040），但各代碼的名稱與意義、完整代碼清單，目前沒有任何來源。請院方確認：
   - LDM1～LDM5 各代表什麼（名稱、是否為收案階段）；是否還有其他需要的營養相關醫令。
   - 這些代碼與名稱已列入 HIS-12 `NUTRITION_ORDER`，請院方視 HIS 有無資料、能否提供自行評估，無法提供的部分請告知。
   - 門診以 HIS-09 查詢這些醫令時，有就醫序號則帶 `encounterId`（與 #4 連動），無則以 `visitDate` 查詢；同一天有多筆時平台取哪一筆，請院方確認。

### 8.3 歷史資料

9. **既有紀錄欄位**（HIS-14、HIS-15）：兩支欄位為我方推導的建議，請院方依 HIS 既有紀錄自行決定提供哪些欄位與格式，並告知哪些無法提供；既有紀錄若只有自由文字（備註欄），請以 `noteText`、`remarks` 提供即可。

10. **門診營養紀錄的備註欄寫法**（5.1 `hisNoteText`）：平台提案門診備註欄依序為 24 小時飲食紀錄、營養診斷、營養教育及諮詢介入措施、飲食攝取與建議攝取量一行。請營養部對照現行 HIS 備註欄的寫法，提供門診範例或指出需調整的順序與格式。

11. **癌症營養門診的 PG-SGA 評估流程**（5.3 `specialty.CANCER`）：平台預期以自己的畫面取代目前的紙本「整體營養狀況評估表（Scored PG-SGA）」，營養師在平台填寫，平台自動算分，只負責記錄評估結果，HIS 透過 PLT-02 取回後自行對應 HIS 欄位；平台**不**從 HIS 讀取既有的 PG-SGA 分數再編輯。請院方確認流程是否如此，或是否必須先由 HIS 取得既有分數再修改（若是，需另開 HIS API 並調整本流程）。平台的欄位設計已經過營養部審閱（含 10/20 回饋的項目 3「無」選項），本版規格以平台欄位為準，院方只需決定要不要從 HIS 帶入既有資料，以及要對應 HIS 的哪些欄位回寫。另請確認帕金森分期（`hoehnYahrStage`）的院內分期標準是否為 Hoehn-Yahr（平台目前以 Hoehn-Yahr 1～5 期示意）。

12. **靜脈營養**（5.2 `intake.totals`）：HIS「腸道靜脈營養」頁的熱量總計含六大類、其他、管灌與靜脈營養；平台目前不處理靜脈營養，其熱量不計入 5.2 `intake.totals`。請院方確認：靜脈營養個案若由平台產生訪視紀錄，熱量數字與 HIS 總計不一致是否可接受，或需另外處理。

13. **衛教紀錄的護理人員審視**（5.4）：我方理解衛教紀錄交給 HIS 後，護理人員審視與壓存檔在 HIS 內完成，平台不提供審核流程，平台狀態 `COMPLETED` 代表個管師已簽名確認。請院方確認是否如此；若 HIS 沒有這段機制，是否需要平台提供審核狀態（例如個管師送審、護理人員通過或退回）。

### 8.4 病人下載

14. **QR 下載入口**（PLT-04）：正式網域與路徑，採院方網頁程式轉呼叫或 APIM 轉接。有效期與紀錄保存期限同為 5 年，院方有不同要求再調整。

---
*文件結束*
