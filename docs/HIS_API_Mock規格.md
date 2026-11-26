# 彰秀醫院 智慧衛教與營養照護平台 — HIS 介接 Mock API 規格

> 給院方資訊室與昕力資訊參考。目的：讓院方知道「平台需要從 HIS 拿哪些資料、鍵名叫什麼、長什麼樣子」，並知道「平台會寫回 HIS 什麼」。
> 文中所有資料皆為**虛構示範**，病歷號、姓名、數值都不是真實病患。
> 版本：v0.2 草案（2026-11-20）。路徑與欄位是我們的提案，院方若已有既有介面，**以院方為準，我們這端做轉換**（見 §2）。
> v0.2 修訂重點：依 11/16〈營養師訪視病人流程〉的 10 個綠框【系統抓取重點】，**補齊住院端所有院方要求抓取的欄位**（§3.3、R3、R7、R15–R18、R20–R26）；11/17〈門診營養表單〉28 項**不要求全部納入**，只修正與 HIS 實際不一致的部分（見 §10 修訂紀錄）。

**狀態標記（本文件各表中出現的 🟡❌⚠️；沒有標記＝欄位與來源都已明確）**

| 標記 | 意義 | 院方要做什麼 |
|---|---|---|
| 🟡 | 欄位已納入，但**值域、格式或代碼是從 HIS 畫面截圖辨識出來的**，需院方核對 | 核對後回覆 |
| ❌ | 院方畫面或文件看得到這個欄位，但**目前缺少檢驗碼、代碼表、分類規則或結構化來源**，Mock 先以空值或示意值呈現 | **補資料**（代碼表、規則、欄位來源） |
| ⚠️ | 與 HIS 實際畫面、或與目前 MVP 的做法**不一致**，本版已改為 HIS 的定義，MVP 需對齊 | 確認以 HIS 為準 |

---

## 1. 這份文件怎麼讀

| 你是誰 | 建議讀哪裡 |
|---|---|
| 院方主管、想知道要開幾支 API | §3 總覽表（一頁看完） |
| 院方資訊室、要實際開 API | §4 通則 → §5 讀取類 → §6 寫回類 |
| 衛教中心、營養部 | §7 院方需要提供／決定的清單（代碼、選單、優先順序） |
| 要自己模擬測試 | §9 附錄的測試病歷號與 curl 範例 |

名詞：**HIS** = 院內資訊系統（含 i 知了個管系統）；**本平台** = 我們開發的衛教／營養平台；**讀取** = 平台向 HIS 要資料；**寫回** = 平台把結果送回 HIS。

---

## 2. 設計原則

1. **只要平台畫面真的用到的欄位**，不多要。病患姓名之外的個資（身分證、電話、地址）一律不需要。
2. **一個病歷號查得到所有東西**。平台入口是 HIS 以 `?patientId=病歷號` 開啟網頁（規格書 §2），之後所有資料都靠病歷號查。
3. **貴院已經有的輸出格式優先沿用**。例如院方給我們的檢驗 JSON（欄位：`病歷號、檢驗日期、檢驗時間、檢驗項目、檢驗碼、檢驗名稱、檢驗值、單位、參考區間`）可以直接當 §5.3 的回傳，我們這端轉換；對照表見 §5.3。不需要為了我們改欄位名稱。
4. **HIS 能直接給的判斷就不要我們推算**（例如參考區間、異常旗標、CKD 分期），推算結果可能和院內臨床判斷不同。
5. **選單與代碼由院方定義**（衛教項目代碼、營養品、診斷用語…），平台只讀取，不自己發明（呼應院方 11/09 回覆：「資料維護權限在 HIS」）。

---

## 3. API 總覽

優先順序：**P0** = 衛教中心（糖尿病）上線必要；**P1** = 營養門診上線必要；**P2** = 住院、統計等第二階段。

### 3.1 讀取類（HIS → 本平台）

| # | 方法與路徑 | 用途 | 畫面用途 | 優先 |
|---|---|---|---|---|
| R1 | `GET /patients/{chartNo}` | 病患基本資料 | 病患資訊卡：姓名、性別、年齡 | P0 |
| R2 | `GET /patients/{chartNo}/encounters` | 看診紀錄列表 | 選看診日期、判斷已看診／預做 | P0 |
| R3 | `GET /patients/{chartNo}/lab-results` | 檢驗結果（可指定區間、項目、就診） | 檢驗趨勢圖、最新檢驗、AI 判讀依據；**11/16 A10** 🟡❌ | P0 |
| R4 | `GET /patients/{chartNo}/vitals` | 身高、體重、血壓 | 資訊卡、BMI、理想體重 | P0 |
| R5 | `GET /patients/{chartNo}/diagnoses` | 診斷（ICD-10） | 主診斷、共病、衛教主題建議 | P0 |
| R6 | `GET /patients/{chartNo}/case-management-visits` | i 知了個管系統既有衛教紀錄 | 衛教歷史、帶入上次紀錄、生活習慣 | P0 |
| R7 | `GET /patients/{chartNo}/medications` | 用藥（含胰島素、腹膜透析液；住院生效中用藥） | 營養門診用藥欄；**11/16 A6** ❌🟡 | P1 |
| R8 | `GET /patients/{chartNo}/nutrition-records` | 既有營養照護紀錄 | 「帶入上次紀錄」、歷史查詢 | P1 |
| R9 | `GET /worklists/outpatient-nutrition?date=` | 今日營養門診名單 | 門診左側名單 | P1 |
| R10 | `GET /reference/nutrition-supplements` | 營養品清單與成分 | 營養品下拉選單、自動算熱量／蛋白質 | P1 |
| R11 | `GET /reference/ncp-terms` | 營養診斷（PES）／介入措施選單 | 營養診斷、介入措施下拉 | P1 |
| R12 | `GET /reference/dialysate-products` | 腹膜透析藥水清單 | 腹膜透析門診藥水選單 | P1 |
| R13 | `GET /reference/lab-panels` | 各門診種類優先顯示的檢驗項目 | 生化數值排序 | P1 |
| R14 | `GET /reference/education-items` | 衛教項目（23 項）與認知評估（10 項）代碼 | 衛教勾選、回寫對應 | P0 |
| R15 | `GET /worklists/inpatient-nutrition?date=` | 今日營養照護（住院）名單 | 住院左側名單 | P2 |
| R16 | `GET /admissions/{admissionId}/header` | 住院基本資料（床號、年齡、性別、住院日…）⚠️（取代 v0.1 的 `/summary`） | **11/16 A1** 🟡 | P2 |
| R17 | `GET /admissions/{admissionId}/diet-orders` | 飲食醫囑與管灌處置（含開立／停止時間） | **11/16 A4** 🟡 | P2 |
| R18 | `GET /admissions/{admissionId}/nursing-records` | 護理記錄 DART（可依 Focus 篩選、取最新 N 筆）⚠️（v0.1 的 `tpr` 已移除） | **11/16 A8、A9** 🟡 | P2 |
| R20 | `GET /admissions/{admissionId}/impression` | 入院診斷：Active／Inactive problem（入院病摘 Impression） | **11/16 A2** 🟡❌ | P2 |
| R21 | `GET /admissions/{admissionId}/past-history` | 過去病史：系統性疾病、手術史、過敏史（入院病摘 Past History） | **11/16 A3** 🟡❌ | P2 |
| R22 | `GET /admissions/{admissionId}/meal-orders` | 伙食作業：實際訂餐（飲食種類、飲食限制、管灌設定） | **11/16 A5** 🟡❌ | P2 |
| R23 | `GET /admissions/{admissionId}/tpr-table` | TPR 表格數值：身高體重、攝入、排出、指尖血糖 | **11/16 A7** 🟡 | P2 |
| R24 | `GET /reference/diet-order-codes` | 飲食醫囑／管灌處置代碼表（DIET1–DIET5、47018C…） | **11/16 A4** 🟡 | P2 |
| R25 | `GET /reference/meal-diet-types` | 伙食作業「飲食種類」代碼表（22 種） | **11/16 A5** 🟡 | P2 |
| R26 | `GET /reference/meal-restrictions` | 伙食作業「飲食限制類別」代碼表（28 類） | **11/16 A5** 🟡 | P2 |
| R19 | `GET /statistics/dm-encounters?from=&to=` | 期間內符合衛教條件的就診人次（分母） | 衛教率計算 | P2 |

### 3.2 寫回類（本平台 → HIS）

| # | 方法與路徑 | 用途 | 優先 |
|---|---|---|---|
| W1 | `POST /education-records` | 衛教中心衛教紀錄（勾選項目＋評估＋簽名） | P0 |
| W2 | `PUT /education-records/{recordId}` | 更新同一筆（例如護理人員審核後狀態變更） | P0 |
| W3 | `POST /attachments` | 上傳簽名圖檔、衛教單張 PDF | P0 |
| W4 | `POST /nutrition-records` | 營養門診／住院營養紀錄（含暫存） | P1 |
| W5 | `PUT /nutrition-records/{recordId}` | 暫存→完成、補做／預做狀態變更 | P1 |

> **歷史查詢要不要由 HIS 提供？** 規格書 Q1 尚未定案：若衛教紀錄存在**本平台自己的資料庫**，R6／R8 只需提供「HIS 既有的歷史」，本平台新產生的紀錄由我們自己查；若紀錄最終**以 HIS 為準**，則 W1／W4 寫回後，R6／R8 必須能查到。這點請院方回覆（§7 Q-A）。

---

### 3.3 11/16〈營養師訪視病人流程〉10 個【系統抓取重點】對照（**本版必須全部涵蓋**）

PDF 定義三階段：①訪視前資料查詢 → ②床邊訪視 → ③回電腦完成營養記錄；「臨床營養訪視以住院醫囑作業為主要查詢系統」。下表逐項列出院方要求抓取的內容與本規格的對應位置。每個欄位的完整定義見括號內 API。

| 編號 | HIS 畫面（代碼） | 院方要求抓取的內容 | 對應 API | 本規格已有的欄位 | 標記 |
|---|---|---|---|---|---|
| A1 | 住院醫囑作業 IDRS1001 | 病人基本資料：**床號、年齡、性別、住院日** | R16 | `bed`、`age`、`sex`、`admitDate`（另含 `csNo`、`insuranceType`、`ward`、`department`、`lengthOfStay`、`standardLengthOfStay`、`drgCode`、`attendingDoctor`、`ordersDoctor`、`allergySummary`） | 🟡 |
| A2 | 入院病摘 IDRS1002（左側 **Impression**） | **入院診斷**（Active problem）與**既有慢性病**（Inactive problem）。舊系統的「入院診斷」就是來自此欄位 | R20 | `activeProblems[]`、`inactiveProblems[]`、`rawText` | 🟡❌ |
| A3 | 入院病摘 IDRS1002（左側 **Past History**） | **系統性疾病史**（糖尿病、高血壓、腎臟病等）、**手術史**、**過敏史** | R21 | `systemicDisease[]`、`surgicalHistory`、`allergy`、`medicationHistory[]`、`rawText` | 🟡❌ |
| A4 | 住院醫囑作業 IDRS1001 →「護理指示」頁籤 | 醫師開立的**飲食醫囑**（如 `DIET4` 特殊飲食）、**管灌處置**（如 `47018C N-G feeding`、途徑 NG）、**開立／停止時間**；飲食醫囑相關代碼 | R17、R24 | `orderCode`、`orderName`、`description`、`route`、`orderedAt`、`discontinuedAt`；代碼表 R24 | 🟡 |
| A5 | 伙食作業 INPS3001 | 病患**實際訂餐資料**：**飲食種類**（普通、軟食、灌食、NPO…）、**飲食限制類別**（糖尿病、低蛋白、限水…）、**管灌設定**（是否有 NG、設定熱量 kcal、蛋白質 g、加鹽量） | R22、R25、R26 | `dietType`、`restrictions[]`、`tube.hasNg`、`tube.kcal`、`tube.proteinG`、`tube.saltG` | 🟡❌ |
| A6 | 住院醫囑作業 IDRS1001 →「目前用藥」頁籤 | **生效中（未 DC）**的藥品；特別是影響代謝與腸胃的藥物（**胰島素、降血糖藥、升壓劑、類固醇、抗生素、利尿劑、軟便劑**）的**藥名、劑量、頻率** | R7（`admissionId`、`activeOnly`） | `name`、`dose`、`frequency`、`dcAt`、`drugClass` | ❌🟡 |
| A7 | 護理資訊系統 NISQ1015 TPR（**只抓下方表格，不抓折線圖**） | **身高／體重（H/W）**、**每日攝入量（Intake）**、**每日排出量（Output，含大小便）**、**指尖血糖** | R23 | `heightCm`、`weightKg`、`intakeMl`、`outputMl`、`urineMl`、`stoolCount`、`fingerStickGlucose[]` | 🟡 |
| A8 | 護理記錄 DART —「轉入護理摘要」 | 自動過濾冗長交班文字，**只擷取入院護理摘要的核心病情段落**：入院主訴與症狀、緊急醫療處置、已執行之檢查 | R18（`focus=轉入護理摘要`） | `focus`、`recordedAt`、`text`；**「擷取核心段落」由平台端處理，不是 API 的責任** | 🟡 |
| A9 | 護理記錄 DART | 純文字，呈現**最新幾筆**；營養師找：實際進食量、管灌消化狀況（反抽量）、腸胃道症狀（噁心嘔吐腹瀉便秘）、意識與活動力、呼吸器使用狀態（如 PCV 40%） | R18（`latest=N`） | `recordedAt`、`bed`、`department`、`author`、`focus`、`text` | 🟡 |
| A10 | 檢驗報告查詢 | 住院期間（及近期門診）的生化與血液檢驗：**數值、單位、參考值範圍、異常**。重點：Albumin、AST/ALT、BUN、Cr、eGFR、Na、K、Cl、CRP、Glucose、HbA1c、Cholesterol、Triglyceride、HDL、LDL、Hgb、WBC；**開放可點選自由選取**；顏色：正常黑、偏低（L）藍、偏高（H）紅 | R3 | `valueText`／`valueNumeric`、`unit`、`referenceText`／`referenceLow`／`referenceHigh`、`flag`；`encounterId`／`setting` 篩選 | 🟡❌ |

說明：
- **A10 的「自由選取」與「紅藍黑顏色」是前端行為**：API 只需提供 `flag`（H／L／N）與完整項目清單，由前端決定顯示與勾選。⚠️ 目前 MVP 營養頁尚未實作紅藍色與勾選。
- **A10 的 ❌**：白蛋白（Albumin）、Na、K、Cl、CRP、Hgb、WBC 目前沒有檢驗碼（見 R3 檢驗碼表）。
- **A2、A3 的 ❌**：HIS 的 Impression、Past History 是**自由文字**（見 R20、R21 的 `rawText`），結構化欄位院方是否能提供，見 §7 Q-P。
- **A5 的 ❌**：伙食作業是否有可呼叫的介面，院方尚未確認（§7 Q-Y）。
- **A6 的 ❌**：7 類藥物的分類規則院方尚未定義（§7 Q-M）。

---

## 4. 通則

### 4.1 基本約定

| 項目 | 約定 |
|---|---|
| 位置 | `https://<院方 API 主機>/api/v1`（正式網址由院方決定，文中以 `{base}` 表示） |
| 傳輸 | 僅限 HTTPS；僅限院內網路或 VPN，不對外網開放 |
| 格式 | JSON，UTF-8，欄位名稱為英文 camelCase（中文只放在值裡） |
| 認證 | 請求帶 `Authorization: Bearer <token>`；token 由 HIS 簽發、本平台驗證，方式依規格書 Q5（HMAC 或 RSA）決定。**每次請求都要能辨識是哪位使用者操作**（稽核用） |
| 病歷號 | 字串，保留前導零（例 `"0000012"`），**不可當數字處理** |
| 日期 | `YYYY-MM-DD`（例 `2026-07-22`）；時間 `YYYY-MM-DDTHH:mm:ss+08:00`。若 HIS 現有輸出是民國七碼（如 `1150722`），可維持，請在回覆時註明，我們這端轉換。⚠️ **HIS 各模組格式不一**：住院醫囑（IDRS）、門診營養表單用民國七碼，「住院營養照護記錄」表單用西元（`20261112`、`2026/11/12 14:09`）；請院方逐支 API 標註實際格式 |
| 數值 | 檢驗值**同時**給 `valueText`（原始字串）與 `valueNumeric`（可轉數字才給，否則 `null`），因為實際資料有 `(-)`、`N/A` 這類非數字結果 |
| 空值 | 沒有就給 `null`，**不要省略欄位**，也不要用空字串代替 |
| 逾時 | 單次查詢 5 秒內回應為佳 |

### 4.2 回應格式

成功：

```json
{
  "data": { },
  "meta": { "requestId": "a1b2c3", "generatedAt": "2026-11-20T09:30:00+08:00" }
}
```

列表類的 `data` 是陣列，`meta` 另帶 `total`。

失敗：

```json
{
  "error": {
    "code": "PATIENT_NOT_FOUND",
    "message": "查無此病歷號",
    "requestId": "a1b2c3"
  }
}
```

| HTTP | `error.code` | 時機 |
|---|---|---|
| 400 | `INVALID_PARAMETER` | 參數格式錯（日期、項目代碼） |
| 401 | `UNAUTHORIZED` | token 無效或過期 |
| 403 | `FORBIDDEN` | 此角色無權限（例如個管師不能做護理審核） |
| 404 | `PATIENT_NOT_FOUND` | 查無病歷號 |
| 409 | `CONFLICT` | 寫回時紀錄已被鎖定或已存在 |
| 422 | `VALIDATION_FAILED` | 寫回內容欄位不合規則，`error.details` 列出欄位 |
| 503 | `HIS_UNAVAILABLE` | HIS 暫時無法服務 |

> **HTTP 200 + 空陣列** 代表「查得到病患但沒有資料」（例如沒有檢驗）；**404** 只用於病歷號不存在。畫面兩者的處理不同，請務必區分。

### 4.3 寫回的重送保護

寫回請求（W1、W4）必須帶 header `Idempotency-Key: <本平台產生的唯一碼>`。網路中斷後我們會重送同一筆，HIS 看到相同 key 時**回傳第一次的結果，不要重複新增**。

---

## 5. 讀取類 API 詳細規格

以下範例病患為虛構的 `10010882`（陳彰秀，48 歲男性）。

### R1. 病患基本資料

`GET {base}/patients/{chartNo}`

| 欄位 | 型別 | 必要 | 說明 |
|---|---|---|---|
| `chartNo` | string | ✔ | 病歷號 |
| `name` | string | ✔ | 姓名（畫面顯示用） |
| `sex` | `"M"` \| `"F"` | ✔ | 性別 |
| `birthDate` | date | ✔ | 出生日期；平台自行算年齡，避免年齡過期 |
| `age` | integer | 選 | 若 HIS 已有現成年齡可給，與 birthDate 擇一也可 |

```json
{
  "data": {
    "chartNo": "10010882",
    "name": "陳彰秀",
    "sex": "M",
    "birthDate": "1978-05-12",
    "age": 48
  }
}
```

### R2. 看診紀錄

`GET {base}/patients/{chartNo}/encounters?from=2025-01-01&to=2026-12-31&type=OPD`

| 欄位 | 型別 | 說明 |
|---|---|---|
| `encounterId` | string | 就診序號（寫回時關聯用） |
| `type` | `"OPD"`\|`"IPD"`\|`"ER"` | 門診／住院／急診 |
| `visitDate` | date | 看診日期 |
| `department` | string | 科別（例 `新陳代謝科`） |
| `doctor` | `{ id, name }` | 開單醫師 |
| `status` | `"registered"`\|`"seen"`\|`"cancelled"` | 掛號未看診／已看診／取消。**用來判斷「已看診」或「預做」情境（規格書 §3）** |

```json
{
  "data": [
    { "encounterId": "OPD-20260612-0031", "type": "OPD", "visitDate": "2026-06-12",
      "department": "新陳代謝科", "doctor": { "id": "D0123", "name": "林醫師" }, "status": "seen" },
    { "encounterId": "OPD-20260911-0017", "type": "OPD", "visitDate": "2026-09-11",
      "department": "新陳代謝科", "doctor": { "id": "D0123", "name": "林醫師" }, "status": "registered" }
  ],
  "meta": { "total": 2 }
}
```

### R3. 檢驗結果

`GET {base}/patients/{chartNo}/lab-results`

| 參數 | 說明 |
|---|---|
| `from`, `to` | 檢驗日期區間，預設近 12 個月；趨勢圖最長需回溯 **36 個月** |
| `itemCodes` | 逗號分隔的檢驗碼，例 `3010031,2010013`；不給＝全部 |
| `latestOnly` | `true` 時每個項目只回最新一筆（資訊卡用，量小很多） |
| `encounterId` | 只取某次就診（住院用 `admissionId`）的檢驗；**11/16 A10 要求「住院期間及近期門診」，兩者需能分開或合併查詢** |
| `setting` | `inpatient`／`outpatient`／不給＝全部 |
| `reportCategory` | 報告類別：`生化`、`血液常規`、`HbA1C`、`尿液`、`凝血`、`血中氣體`、`血液其他` 🟡（取自 HIS 檢驗報告查詢畫面） |

回傳為**一列一個檢驗項目**（與院方既有 JSON 同型）：

| 欄位 | 型別 | 說明 | 院方既有欄位 |
|---|---|---|---|
| `collectedAt` | datetime | 採檢／檢驗時間 | `檢驗日期` + `檢驗時間` |
| `itemCode` | string | 檢驗碼（唯一識別，**平台以此對應項目**） | `檢驗碼` |
| `itemName` | string | 檢驗名稱（畫面顯示） | `檢驗名稱` |
| `itemKey` | string | 英文項目名（可選，除錯用） | `檢驗項目` |
| `valueText` | string | 原始結果字串 | `檢驗值` |
| `valueNumeric` | number \| null | 可轉數字時的數值 | — |
| `unit` | string \| null | 單位 | `單位` |
| `referenceText` | string \| null | 參考區間原文 | `參考區間` |
| `referenceLow` | number \| null | 參考下限（結構化） | — |
| `referenceHigh` | number \| null | 參考上限（結構化） | — |
| `flag` | `"N"`\|`"H"`\|`"L"`\|`null` | 院方判定的正常／偏高／偏低（HIS 以黑／紅／藍字顯示：正常黑、偏高紅、偏低藍） | — |
| `orderDate` | date | 醫令日期（HIS 檢驗報告按「醫令日期＋報告類別」分組）🟡 | — |
| `reportCategory` | string | 報告類別（同上）🟡 | — |
| `reportId` | string | 同一份報告的識別（同一醫令日期＋類別的檢驗項目共用）🟡 | — |

```json
{
  "data": [
    { "collectedAt": "2026-06-12T07:31:34+08:00", "itemCode": "3010031", "itemName": "醣化血色素",
      "itemKey": "HbA1C", "valueText": "8.8", "valueNumeric": 8.8, "unit": "%",
      "referenceText": "<5.7", "referenceLow": null, "referenceHigh": 5.7, "flag": "H" },
    { "collectedAt": "2026-06-12T07:31:34+08:00", "itemCode": "2010013", "itemName": "葡萄糖(飯前)",
      "itemKey": "Glucose(AC)", "valueText": "198", "valueNumeric": 198, "unit": "mg/dL",
      "referenceText": "70-100", "referenceLow": 70, "referenceHigh": 100, "flag": "H" },
    { "collectedAt": "2026-06-12T07:31:34+08:00", "itemCode": "103101112", "itemName": "尿蛋白",
      "itemKey": "Protein", "valueText": "(-)", "valueNumeric": null, "unit": null,
      "referenceText": "(-)", "referenceLow": null, "referenceHigh": null, "flag": "N" }
  ],
  "meta": { "total": 3 }
}
```

**院方既有資料中，我們看到需要請院方一併處理的地方：**

| 觀察到的現象 | 為什麼是問題 | 建議 |
|---|---|---|
| 同一檢驗碼的單位寫法不同（`mg/gm` 與 `mg/g{creat}`；`mL/min/1.73m2` 與 `mL/min/{1.73_m2}`） | 趨勢圖把不同寫法當成不同項目 | 同一檢驗碼固定一種單位；或回傳 `unit` 與 `unitNormalized` |
| 參考區間因性別／年齡而異（Creatinine `0.50-0.90` vs `0.70-1.20`；HDL-C `>50` vs `>40`） | 畫面要判斷偏高偏低，不能用固定區間 | 回傳**該病人適用**的區間，與 `flag` |
| 參考區間是文字（`≦32`、`6~20`、`<5.7`） | 程式難以可靠解析 | 另給 `referenceLow`／`referenceHigh` |
| 檢驗值是字串、偶有 `(-)`、`N/A` | 直接轉數字會出錯 | 給 `valueNumeric`（見上） |
| ⚠️ eGFR | v0.1 曾假設 eGFR 可能缺 | **更正：** HIS 檢驗報告畫面提示「1150130 起 eGFR 估算公式調整為 CKD-EPI」，表示 **eGFR 由 HIS 計算並提供**。平台**不自行補算**（§7 Q-D 結案） |

**本平台目前用到的檢驗項目與檢驗碼**（取自院方提供的 3 份檢驗 JSON）：

| 平台內部鍵 | 檢驗碼 | 項目 | 單位 | 用在哪裡 |
|---|---|---|---|---|
| `HbA1C` | 3010031 | 醣化血色素 | % | 趨勢圖、判讀 |
| `AC` | 2010013 | 葡萄糖(飯前) | mg/dL | 趨勢圖、判讀 |
| `PC` | 2010014 | 葡萄糖(飯後) | mg/dL | 營養門診 |
| `Random` | 2010162 | 葡萄糖(隨機) | mg/dL | 備用 |
| `Cr` | 2010010 | 肌酐（血） | mg/dL | 趨勢圖、CKD 分期 |
| `eGFR` | 2010189 | 腎絲球過濾率 | mL/min/1.73m² | 趨勢圖、CKD 分期 |
| `UACR` | 2010183 | ACR (MA/Cr) | mg/g | 趨勢圖、腎病變衛教判斷 |
| `Microalb` | 2010182 | 微白蛋白 | mg/dL | 備用 |
| `CHOL` | 2010011 | 總膽固醇 | mg/dL | 趨勢圖、高血脂判斷 |
| `TG` | 2010012 | 三酸甘油脂 | mg/dL | 趨勢圖、高血脂判斷 |
| `HDL-C` | 2010029 | 高密度脂蛋白膽固醇 | mg/dL | 營養門診 |
| `LDL-C` | 2010069 | 低密度脂蛋白膽固醇 | mg/dL | 營養門診 |
| `GOT` | 2010001 | AST/GOT | U/L | 營養門診 |
| `GPT` | 2010002 | ALT/GPT | U/L | 營養門診 |
| `BUN` | 2010009 | 血中尿素氮 | mg/dL | 腎臟門診 |
| `U-Prot` | 103101112 | 尿蛋白 | — | 備用 |
| `U-Glu` | 103101113 | 尿糖 | — | 備用 |

**院方要求但目前沒有檢驗碼的項目（❌ 請院方補）：**

| 來源 | 項目 | 標記 |
|---|---|---|
| **11/16 A10 指定重點項目** | 白蛋白 Albumin、Na、K、Cl、CRP、Hgb（血色素）、WBC（白血球） | ❌ |
| 11/16 檢驗報告截圖另見（不在指定重點內，可選） | Bilirubin total、CPK、Lipase、NT-proBNP、CK-MB | ❌ |
| 9/24 簡報：營養門診各門診種類優先顯示（詳見 R13） | Ca、P、Mg、尿酸、胰島素、HOMA-IR、γ-GT、總蛋白、維生素 D、Ferritin、Hct、PTH、TSAT、ANC、PLT、鐵、B12、葉酸、直接膽紅素 | ❌ |

**A10 其餘重點項目均已有檢驗碼：** AST/GOT（2010001）、ALT/GPT（2010002）、BUN（2010009）、Cr（2010010）、eGFR（2010189）、Glucose（2010013 飯前、2010014 飯後、2010162 隨機）、HbA1c（3010031）、Cholesterol（2010011）、Triglyceride（2010012）、HDL（2010029）、LDL（2010069）。

### R4. 生理量測（身高、體重、血壓）

`GET {base}/patients/{chartNo}/vitals?from=&to=&latestOnly=true`

| 欄位 | 型別 | 說明 |
|---|---|---|
| `measuredAt` | datetime | 量測時間 |
| `source` | string | 來源（`門診護理`、`個管師`、`營養師`…） |
| `heightCm` | number \| null | 身高 |
| `weightKg` | number \| null | 體重 |
| `bmi` | number \| null | HIS 有算就給；沒有的話平台以身高體重自算 |
| `systolic`, `diastolic` | integer \| null | 收縮壓／舒張壓 mmHg |
| `heartRate` | integer \| null | 心跳（住院） |

```json
{
  "data": [
    { "measuredAt": "2026-06-12T08:05:00+08:00", "source": "門診護理", "heightCm": 175.0,
      "weightKg": 92.0, "bmi": 30.0, "systolic": 138, "diastolic": 86, "heartRate": 78 }
  ]
}
```

> **為什麼要 `measuredAt` 與 `source`：** 院方個管紀錄中同一病人的身高曾出現 148 與 154 cm 兩種值，平台需要知道哪一筆比較新、來源是誰，才能提醒使用者確認。

### R5. 診斷

`GET {base}/patients/{chartNo}/diagnoses?activeOnly=true`

| 欄位 | 型別 | 說明 |
|---|---|---|
| `icd10` | string | ICD-10-CM 碼，例 `E11.65` |
| `name` | string | 診斷中文名稱 |
| `isPrimary` | boolean | 是否主診斷 |
| `diagnosedDate` | date \| null | 診斷日期 |
| `source` | `"outpatient"`\|`"inpatient"`\|`"problem-list"` | 來源 |

```json
{
  "data": [
    { "icd10": "E11.65", "name": "第 2 型糖尿病併高血糖", "isPrimary": true,
      "diagnosedDate": "2025-09-03", "source": "outpatient" },
    { "icd10": "E78.5", "name": "高血脂症", "isPrimary": false,
      "diagnosedDate": "2025-09-03", "source": "outpatient" },
    { "icd10": "K76.0", "name": "脂肪肝", "isPrimary": false,
      "diagnosedDate": "2025-12-10", "source": "outpatient" }
  ]
}
```

> 平台依診斷建議衛教主題（例：有 `N18.*` 腎臟病碼 → 建議腎病變衛教；`E78.*` → 高血脂）。**請院方確認 CKD 分期要不要有專屬診斷碼（N18.30–N18.5）或另有欄位**，否則平台只能用 eGFR 推。

### R6. i 知了個管系統既有衛教紀錄

`GET {base}/patients/{chartNo}/case-management-visits?from=&to=`

對應現有「個案資料」PDF 的欄位（基本檢驗、相關疾病、藥物史、衛教作業、認知評估、生活習慣、備註）。

| 欄位 | 型別 | 說明 |
|---|---|---|
| `visitId` | string | 個管系統紀錄編號 |
| `visitDate` | date | 看診日期 |
| `labDate` | date \| null | 基本檢驗日期 |
| `heightCm`, `weightKg` | number \| null | 當次身高體重 |
| `systolic`, `diastolic` | integer \| null | 當次血壓 |
| `labs` | object | `{ "ac": 98, "hba1c": 6.5, "cr": 1.2, "egfr": 60 }`（個管表單上的數值） |
| `ckdStage` | string \| null | 個管表單上的 CKD 階段（例 `Stage3a`） |
| `comorbidities` | string[] | 勾選的相關疾病 |
| `medicationHistory` | string[] | 勾選的藥物史 |
| `usesInsulin` | boolean | 是否使用胰島素 |
| `educationItemCodes` | string[] | 當次勾選的衛教項目代碼（見 R14，共 23 項） |
| `assessments` | object | 認知與遵從度評估，鍵名見 R14 的 10 項 |
| `lifestyle` | object | 見下 |
| `nextFocus` | string \| null | 下次加強項目 |
| `remarks` | string \| null | 備註 |
| `educator` | `{ id, name }` | 衛教人員 |
| `signedAt` | datetime \| null | 完成時間 |

`lifestyle` 結構：

```json
{
  "smoking": "無",
  "drinking": "偶爾",
  "betelNut": "無",
  "exercise": { "timesPerWeek": 3, "minutesPerTime": 30, "types": ["有氧運動", "伸展運動"], "otherTypeText": null }
}
```

> `smoking`／`drinking`／`betelNut` 的選項值請院方提供清單（目前 PDF 為單選圈選，如 `無`／`偶爾`／`每天`）。`exercise.otherTypeText` 是院方 11/09 要求新增的「運動其他種類」自由輸入欄。

```json
{
  "data": [
    {
      "visitId": "CM-20260312-0008", "visitDate": "2026-03-12", "labDate": "2026-03-12",
      "heightCm": 175.0, "weightKg": 93.2, "systolic": 136, "diastolic": 84,
      "labs": { "ac": 142, "hba1c": 7.2, "cr": 0.90, "egfr": 88 }, "ckdStage": null,
      "comorbidities": ["高血脂", "脂肪肝"], "medicationHistory": ["口服降血糖藥", "降血脂藥"],
      "usesInsulin": false,
      "educationItemCodes": ["EDU01", "EDU02", "EDU05", "EDU08"],
      "assessments": { "dm_awareness": "了解", "family_social_support": "良好" },
      "lifestyle": { "smoking": "無", "drinking": "偶爾", "betelNut": "無",
        "exercise": { "timesPerWeek": 2, "minutesPerTime": 20, "types": ["有氧運動"], "otherTypeText": null } },
      "nextFocus": "運動頻率", "remarks": "高血脂：總膽固醇、三酸甘油酯超出參考值。",
      "educator": { "id": "E0045", "name": "陳美倫 衛教師" }, "signedAt": "2026-03-12T09:55:00+08:00"
    }
  ]
}
```

### R7. 用藥（含 11/16 A6 住院「目前用藥」）

`GET {base}/patients/{chartNo}/medications?status=active&admissionId=`

住院時帶 `admissionId`＋`activeOnly=true`，只回**生效中（未 DC）**的藥品。

| 欄位 | 型別 | 說明 |
|---|---|---|
| `drugCode` | string | 院內藥碼 |
| `name` | string | 藥名 |
| `genericName` | string \| null | 學名 |
| `atcCode` | string \| null | ATC 分類碼（有的話平台可自動分「降血糖藥／降血壓藥／降血脂藥／胰島素」） |
| `category` | string \| null | 院方自訂分類（沒有 ATC 時替代） |
| `dose` | string | 劑量（例 `500 mg`） |
| `frequency` | string | 頻次（例 `BID`、`HS`） |
| `route` | string | 途徑（`PO`、`SC`、`IP`…） |
| `startDate`, `endDate` | date \| null | 起訖 |
| `status` | `"active"`\|`"stopped"` | 目前是否使用 |
| `admissionId` | string \| null | 住院用藥所屬住院序號；門診為 `null` |
| `dcAt` | datetime \| null | 停藥（DC）時間；**A6 只要 `null` 的** |
| `drugClass` | `"insulin"`\|`"antidiabetic"`\|`"vasopressor"`\|`"corticosteroid"`\|`"antibiotic"`\|`"diuretic"`\|`"laxative"`\|`"other"` | ❌ **11/16 A6 指定的 7 類重點藥物**。分類依據（ATC、院內藥理分類或名單）院方尚未定義（§7 Q-M）；沒有時給 `null`，由平台以藥名關鍵字暫時判斷並標示「推測」 |
| `quantityPerDose` | string \| null | 每次劑量（含單位，例 `1 tab`、`300 IU`）🟡 |
| `timing` | string \| null | 服藥時機（`AC`／`PC`／`HS`…）🟡 |
| `prescribedAt` | datetime \| null | 處方時間 🟡 |
| `totalQuantity` | number \| null | 總量 🟡 |
| `isSelfSupplied` | boolean | **自備藥**（HIS 住院用藥有「自備藥」品項）🟡 |
| `isHighAlert` | boolean | **高警訊藥品**（HIS 以 ★ 標示）🟡 |

```json
{
  "data": [
    { "drugCode": "MET500", "name": "Metformin 500mg", "genericName": "metformin", "atcCode": "A10BA02",
      "category": "口服降血糖藥", "dose": "500 mg", "frequency": "BID", "route": "PO",
      "startDate": "2025-09-03", "endDate": null, "status": "active" },
    { "drugCode": "LAN100", "name": "Lantus 100U/mL", "genericName": "insulin glargine", "atcCode": "A10AE04",
      "category": "胰島素", "dose": "10 U", "frequency": "HS", "route": "SC",
      "startDate": "2026-06-12", "endDate": null, "status": "active" }
  ]
}
```

> 用藥由 HIS 唯讀帶入。院方 11/09 另要求營養紀錄可自填 HIS 沒有的藥（例：病人自費鈣片），這部分由平台在營養紀錄的 `medicationNotes` 自填，屬寫回內容（見 §6.2），不需要 HIS 開寫入用藥的 API。

### R8. 既有營養照護紀錄

`GET {base}/patients/{chartNo}/nutrition-records?from=&to=&latestOnly=true`

欄位結構**與 W4 寫回的內容相同**（見 §6.2），再加：

| 欄位 | 說明 |
|---|---|
| `recordId` | HIS 紀錄編號 |
| `status` | `"DRAFT"`（暫存）／`"COMPLETED"`（已完成病歷）⚠️ 值域比照 HIS |
| `completedAt` | 完成時間 |

平台用途：①「帶入上次紀錄」按鈕（院方 11/09 需求）②歷史查詢頁。

### R9. 今日營養門診名單

`GET {base}/worklists/outpatient-nutrition?date=2026-11-20`

| 欄位 | 說明 |
|---|---|
| `chartNo`, `name`, `sex`, `age` | 病患 |
| `encounterId` | 就診序號 |
| `scheduledTime` | 預約時段 |
| `clinicType` | 門診種類，值域見 §8.1 |
| `referralReasons` | 轉介原因（癌症營養門診用）字串陣列 |
| `recordStatus` | `null`\|`"DRAFT"`\|`"COMPLETED"` — 該病人今日紀錄狀態（暫存功能的查詢依據）。⚠️ v0.1 曾寫小寫 `draft`／`completed`，已改為 HIS 門診營養表單的 `DRAFT`／`COMPLETED`；`null`＝未填寫 |

```json
{
  "data": [
    { "chartNo": "10010881", "name": "林彰美", "sex": "F", "age": 62, "encounterId": "OPD-20261120-0004",
      "scheduledTime": "09:30", "clinicType": "DM", "referralReasons": [], "recordStatus": "DRAFT" }
  ],
  "meta": { "total": 1 }
}
```

### R10. 營養品清單與成分

`GET {base}/reference/nutrition-supplements?active=true`

**目前平台只放 4 個示意品項，成分為假設值。院方 11/09 已承諾提供「臨床使用的營養品清單及成分表」，請依下表填寫。**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `code` | string | 品項代碼 |
| `name` | string | 品名（含品牌） |
| `category` | string | 一般／糖尿病／腎臟病／高蛋白／其他 |
| `servingUnit` | string | 份量單位（例 `罐`、`匙`、`包`） |
| `servingSize` | string | 每份容量（例 `237 mL`） |
| `kcalPerServing` | number | 每份熱量 |
| `proteinGPerServing` | number | 每份蛋白質（g） |
| `carbGPerServing` | number \| null | 每份醣類（g） |
| `fatGPerServing` | number \| null | 每份脂質（g） |
| `sodiumMg`, `potassiumMg`, `phosphorusMg` | number \| null | 腎臟病人用得到 |
| `active` | boolean | 是否仍使用（停用不刪） |

```json
{
  "data": [
    { "code": "SUP-DM01", "name": "（示意）糖尿病配方", "category": "糖尿病", "servingUnit": "罐",
      "servingSize": "237 mL", "kcalPerServing": 220, "proteinGPerServing": 10,
      "carbGPerServing": 26, "fatGPerServing": 8, "sodiumMg": 180, "potassiumMg": 300, "phosphorusMg": 180,
      "active": true }
  ]
}
```

### R11. 營養診斷（PES）與介入措施選單

`GET {base}/reference/ncp-terms?type=diagnosis|intervention`

院方 11/09 回覆「**目前維護權限在 HIS 營養照護記錄**」，所以平台只讀。

| 欄位 | 說明 |
|---|---|
| `code` | NCP 代碼，例 `NI-5.8.2` |
| `type` | `"diagnosis"`（營養診斷）／`"intervention"`（介入措施） |
| `domain` | 領域（攝取 Intake／臨床 Clinical／行為環境 Behavioral） |
| `term` | 用語（例 `醣類食物攝取不當`） |
| `defaultEtiology` | 常用病因（PES 的 E，可空） |
| `clinicTypes` | 適用門診種類陣列，空陣列＝全部 |
| `active` | 是否啟用 |

### R12. 腹膜透析藥水清單

`GET {base}/reference/dialysate-products`

| 欄位 | 說明 |
|---|---|
| `code`, `name` | 例 `PD-2.5`，`葡萄糖 2.5%` |
| `kind` | `"glucose"`\|`"icodextrin"` |
| `glucosePercent` | 葡萄糖濃度（icodextrin 為 `null`） |
| `volumeOptionsMl` | 常用容量（**mL**）陣列，如 `[1500, 2000, 2500]`。⚠️ 單位改 mL，與 HIS 表單一致 |
| `isGlucose` | 是否為葡萄糖透析液。⚠️ **v0.1 的 `absorbedKcalPerL` 已移除**：HIS 的算法為「容量 mL × 葡萄糖濃度 % ＝ 含糖量 g → 吸收 **65%** → × **3.4 kcal/g**」，不是每公升固定熱量（見 W4 `clinicExtra.PD`）。愛多尼爾（Extraneal，非葡萄糖）的熱量換算 ❌ 仍待院方提供 |

### R13. 各門診種類優先顯示的檢驗項目

`GET {base}/reference/lab-panels`

院方 11/09 要求「不同疾病優先呈現該疾病重要的生化數值」。**排序屬臨床判斷，請院方定義**，平台只照順序顯示。

```json
{
  "data": [
    { "clinicType": "DM",  "itemCodes": ["3010031", "2010013", "2010014", "2010010", "2010189", "2010183"] },
    { "clinicType": "CKD", "itemCodes": ["2010189", "2010010", "2010009", "2010183"] }
  ]
}
```

### R14. 衛教項目與認知評估代碼

`GET {base}/reference/education-items`

回傳 `educationItems`（23 項）與 `assessmentFields`（10 項）。**平台內部鍵（`internalKey`）已固定；請院方在 `code` 欄補上個管系統實際使用的代碼**（見 §8.2、§8.3 完整對照表）。

```json
{
  "data": {
    "educationItems": [
      { "code": "EDU01", "internalKey": "dm_awareness", "label": "認識糖尿病" },
      { "code": "EDU02", "internalKey": "diet", "label": "飲食衛教" }
    ],
    "assessmentFields": [
      { "code": "ASM01", "internalKey": "dm_awareness", "label": "認識糖尿病", "options": ["了解", "加強", "不了解"] }
    ]
  }
}
```

### R15 今日營養照護名單（住院，P2）

`GET {base}/worklists/inpatient-nutrition?date=`：欄位同 R9，加上 `admissionId`、`ward`（護理站）、`bed`（床號）、`admitDate`（住院日）。

### R16 住院基本資料（11/16 A1）🟡

`GET {base}/admissions/{admissionId}/header`　⚠️ 取代 v0.1 的 `/admissions/{id}/summary`（`presentIllness`／`plan` 不是院方這次要的，已刪除）

來源畫面：住院醫囑作業 IDRS1001 表頭。

| 欄位 | 型別 | 說明 | 標記 |
|---|---|---|---|
| `admissionId` | string | 住院序號 | |
| `chartNo` | string | 病歷號 | |
| `csNo` | string | 住院號（CSNO） | 🟡 |
| `bed` | string | **床號**（例 `AJ03`） | |
| `age` | integer | **年齡** | |
| `sex` | `"M"`\|`"F"` | **性別** | |
| `admitDate` | date | **住院日** | |
| `ward` | string | 護理站 | 🟡 |
| `department` | string | 科別 | 🟡 |
| `insuranceType` | string | 保險身份（`健保`／`一般`） | 🟡 |
| `lengthOfStay` | integer | 住院天數 | 🟡 |
| `standardLengthOfStay` | integer \| null | 標準天數（畫面為「住院／標準天數」） | 🟡 |
| `drgCode` | string \| null | DRG 碼 | 🟡 |
| `attendingDoctor` | `{ id, name }` | 主治醫師 | 🟡 |
| `ordersDoctor` | `{ id, name }` | 醫囑醫師 | 🟡 |
| `allergySummary` | string \| null | 過敏卡摘要（畫面左側「過敏」區） | 🟡 |

```json
{
  "data": {
    "admissionId": "ADM-20261112-003", "chartNo": "10010883", "csNo": "L000001",
    "bed": "AJ03", "age": 79, "sex": "F", "admitDate": "2026-11-12",
    "ward": "AJ", "department": "心臟內科", "insuranceType": "健保",
    "lengthOfStay": 2, "standardLengthOfStay": 9, "drgCode": null,
    "attendingDoctor": { "id": "D0456", "name": "陳醫師" }, "ordersDoctor": { "id": "D0123", "name": "林醫師" },
    "allergySummary": "無藥物、食物過敏記錄"
  }
}
```

### R20 入院診斷（11/16 A2）🟡❌

`GET {base}/admissions/{admissionId}/impression`

來源畫面：入院病摘 IDRS1002 左側 **Impression**。院方說明：舊系統「入院診斷」即來自此欄位；新系統取 Active problem（入院診斷）與 Inactive problem（既有慢性病）。

| 欄位 | 型別 | 說明 | 標記 |
|---|---|---|---|
| `activeProblems` | `[{ seq, text, icd10 }]` | **Active problem（入院診斷）**；`icd10` 沒有就 `null` | 🟡 |
| `inactiveProblems` | `[{ seq, text, icd10 }]` | **Inactive problem（既有慢性病）** | 🟡 |
| `rawText` | string | Impression 欄位**原文**（HIS 為自由文字，格式見下） | |
| `authoredAt` | datetime \| null | 病摘撰寫時間 | 🟡 |

HIS 原文格式（自由文字）：

```
Active problem
1) Acute respiratory failure with intubation on 2026/11/12
2) Acute pulmonary edema
Inactive problem
1) Hypertension
2) Type 2 DM
```

> ❌ 若院方**只能提供 `rawText`**，`activeProblems`／`inactiveProblems` 由平台依 `Active problem`／`Inactive problem` 標題與編號解析（錯誤率較高）；若 HIS 另有結構化 problem list（ICD／ProblemList 畫面有編號與英文名稱），請改由該來源提供。見 §7 Q-P。

### R21 過去病史（11/16 A3）🟡❌

`GET {base}/admissions/{admissionId}/past-history`

來源畫面：入院病摘 IDRS1002 左側 **Past History**（及 Allergy History）。

| 欄位 | 型別 | 說明 | 標記 |
|---|---|---|---|
| `systemicDisease` | `[{ category, status, note }]` | **系統性疾病史**。`category`：`DM`／`HTN`／`Heart`／`Pulmonary`／`Renal`／`Liver`／`Others`；`status`：`"with-medication"`（有用藥控制）／`"denied"`（否認）／`"other"`；`note` 例 `with medication control at 彰秀醫院` | 🟡 |
| `surgicalHistory` | string \| null | **手術史**（例 `denied`） | 🟡 |
| `allergy` | `{ food, drug, text }` | **過敏史**（例 `denied food or drug allergy`） | 🟡 |
| `medicationHistory` | `[{ orderDate, drugCode, drugName, perDose, unit, frequency, route, days, totalQuantity }]` | 用藥史（病摘中列出，非 A3 必要，可省略） | 🟡 |
| `rawText` | string | Past History 欄位原文 | |

> ❌ 與 R20 同：HIS 為自由文字，結構化來源待院方回覆（Q-P）。

### R17 飲食醫囑與管灌處置（11/16 A4）🟡

`GET {base}/admissions/{admissionId}/diet-orders?activeOnly=true`

來源畫面：住院醫囑作業 IDRS1001 →「護理指示」頁籤（護理處置清單）。**只回飲食醫囑與管灌處置**（代碼見 R24），不回其他護理處置。

| 欄位 | 型別 | 說明 | 標記 |
|---|---|---|---|
| `orderId` | string | 識別碼 | 🟡 |
| `orderNo` | string | 單號 | 🟡 |
| `orderCode` | string | **醫令代碼**（例 `DIET4`、`47018C`） | |
| `orderName` | string | **醫令名稱**（例 `特殊飲食`、`N-G feeding ---天`） | |
| `category` | `"diet"`\|`"tube-feeding"` | 飲食醫囑／管灌處置 | |
| `description` | string \| null | 說明欄（例 `NG`） | 🟡 |
| `route` | string \| null | **途徑**（例 `NG`）。HIS 畫面顯示於「說明」欄，是否有獨立欄位待確認 | 🟡 |
| `frequency` | string | 頻率（例 `QD`） | |
| `unit` | string \| null | 單位（例 `次`） | 🟡 |
| `perDose` | number \| null | 次劑量（例 `222`，管灌處置列） | 🟡 |
| `orderedAt` | datetime | **開立時間** | |
| `startAt` | datetime \| null | 開始時間 | |
| `discontinuedAt` | datetime \| null | **停止時間**（DC）；`null`＝仍有效 | |
| `orderedBy` | `{ id, name }` | 開立人員 | 🟡 |

```json
{
  "data": [
    { "orderId": "41670444", "orderNo": "BA0291", "orderCode": "DIET4", "orderName": "特殊飲食", "category": "diet",
      "description": "NG", "route": "NG", "frequency": "QD", "unit": null, "perDose": 0,
      "orderedAt": "2026-11-12T09:59:00+08:00", "startAt": "2026-11-12T09:59:00+08:00", "discontinuedAt": null,
      "orderedBy": { "id": "M625", "name": "洪醫師" } },
    { "orderId": "41670442", "orderNo": "BA0291", "orderCode": "47018C", "orderName": "N-G feeding ---天", "category": "tube-feeding",
      "description": null, "route": "NG", "frequency": "QD", "unit": "次", "perDose": 222,
      "orderedAt": "2026-11-12T09:59:00+08:00", "startAt": "2026-11-12T09:59:00+08:00", "discontinuedAt": null,
      "orderedBy": { "id": "M625", "name": "洪醫師" } }
  ]
}
```

> v0.1 的 `tubeFormula`（管灌配方）已移除：管灌熱量、蛋白質、加鹽量院方要的是**伙食作業 INPS3001** 的設定值，見 R22。

### R22 伙食作業：實際訂餐資料（11/16 A5）🟡❌

`GET {base}/admissions/{admissionId}/meal-orders`

來源畫面：伙食作業 INPS3001。院方要求抓取：飲食種類（普通、軟食、灌食、NPO…）、飲食限制類別（糖尿病、低蛋白、限水…）、管灌設定（是否有 NG、設定熱量 kcal、蛋白質 g、加鹽量）。

| 欄位 | 型別 | 說明 | 標記 |
|---|---|---|---|
| `mealSlots` | string[] | 搭餐時段：`早餐`／`午餐`／`晚餐` | 🟡 |
| `dietType` | `{ code, name }` | **飲食種類**（`00`–`21`，代碼表 R25） | 🟡 |
| `restrictions` | `[{ code, name }]` | **飲食限制類別**（可複選，`01`–`28`，代碼表 R26） | 🟡 |
| `tube.hasNg` | boolean | **是否有 NG**（畫面：有 NG／無 NG） | |
| `tube.ngInsurance` | `"健保"`\|`"自費"`\|`null` | NG 費別 | 🟡 |
| `tube.jejunostomy` | boolean | 空腸造口 | 🟡 |
| `tube.kcal` | number \| null | **設定熱量（kcal）**（畫面「熱量 1400 克/卡」） | |
| `tube.proteinG` | number \| null | **蛋白質（g／天）** | |
| `tube.saltG` | number \| null | **加鹽量（g／天）** | |
| `familyMeals` | `[{ name, code, mealSlots, remark }]` | 家屬餐（家屬一、家屬二、其他餐） | 🟡 |
| `patientNotes` | string \| null | 患者注意事項 | 🟡 |
| `tubeInstruction` | string \| null | 管灌指示 | 🟡 |
| `updatedAt` | datetime | 異動時間 | 🟡 |

```json
{
  "data": {
    "mealSlots": ["早餐", "午餐", "晚餐"],
    "dietType": { "code": "07", "name": "營養調整灌食<=2500卡" },
    "restrictions": [ { "code": "03", "name": "糖尿病飲食" } ],
    "tube": { "hasNg": true, "ngInsurance": "健保", "jejunostomy": false, "kcal": 1400, "proteinG": 0, "saltG": 0 },
    "familyMeals": [], "patientNotes": null, "tubeInstruction": null,
    "updatedAt": "2026-11-12T10:22:00+08:00"
  }
}
```

> ❌ 伙食作業是否有可呼叫的介面、`tube.proteinG`／`saltG` 為 0 時代表「未設定」還是「設 0」，請院方說明（Q-Y）。

### R23 TPR 表格數值（11/16 A7）🟡

`GET {base}/admissions/{admissionId}/tpr-table?fromDay=&toDay=`

來源畫面：護理資訊系統 NISQ1015 TPR 的**下方表格**。**不需要上方折線圖的資料**（院方明說）；⚠️ v0.1 的體溫、脈搏、呼吸（`tpr`）已移除。表格以「住院日數」為欄。

| 欄位 | 型別 | 說明 | 標記 |
|---|---|---|---|
| `hospitalDay` | integer | 住院日數（第幾天） | |
| `date` | date | 對應日期 | 🟡 |
| `heightCm` | number \| null | **身高（H/W 之 H）** | |
| `weightKg` | number \| null | **體重（H/W 之 W）** | |
| `intakeMl` | number \| null | **每日攝入量（Intake）**（病人進食量） | |
| `outputMl` | number \| null | **每日排出量（Output）**合計 | |
| `urineMl` | number \| null | 排出：尿量（**大小便之小便**） | 🟡 |
| `stoolCount` | integer \| null | 排出：排便次數（**大小便之大便**） | 🟡 |
| `drainageMl` | number \| null | 引流量（畫面另有此列，A7 未要求） | 🟡 |
| `fingerStickGlucose` | `[{ measuredAt, valueMgDl }]` | **指尖血糖**（一天可多筆） | |

```json
{
  "data": [
    { "hospitalDay": 1, "date": "2026-11-12", "heightCm": 162, "weightKg": 62.4, "intakeMl": 300, "outputMl": 2806,
      "urineMl": 2806, "stoolCount": 0, "drainageMl": null,
      "fingerStickGlucose": [ { "measuredAt": "2026-11-12T11:30:00+08:00", "valueMgDl": 250 } ] },
    { "hospitalDay": 2, "date": "2026-11-13", "heightCm": null, "weightKg": null, "intakeMl": 1500, "outputMl": 1704,
      "urineMl": 1704, "stoolCount": 1, "drainageMl": null, "fingerStickGlucose": [] }
  ]
}
```

> 畫面另有「IO 差異（1 日／3 日）」，可由平台以 `intakeMl − outputMl` 計算，不需 API 提供。

### R18 護理記錄 DART（11/16 A8、A9）🟡

`GET {base}/admissions/{admissionId}/nursing-records?focus=&latest=&from=&to=`

來源畫面：護理記錄（DART 格式：D＝Data、A＝Action、R＝Response）。⚠️ v0.1 的 `tpr`、`intakeOutput`、`bowel` 已移除（改由 R23 提供）。

| 參數 | 說明 |
|---|---|
| `focus` | 依 Focus 篩選。**A8 用 `focus=轉入護理摘要`**取入院護理摘要 |
| `latest` | 取最新 N 筆（**A9 要「最新幾筆」**） |
| `from`, `to` | 時間區間 |

| 欄位 | 型別 | 說明 | 標記 |
|---|---|---|---|
| `recordId` | string | 記錄編號 | 🟡 |
| `recordedAt` | datetime | 記錄時間（例 `2026-11-12 09:55`） | |
| `bed` | string | 床號（記錄時所在床位，如 `AJ03`、`AJ08`） | 🟡 |
| `department` | string | 科別（記錄抬頭，如 `心臟內科`） | 🟡 |
| `author` | `{ id, name }` \| null | 記錄人員 | 🟡 |
| `focus` | string | **Focus 標題**（例 `轉入護理摘要`、`消化差`、`約束護理`、`潛在危險性成人跌倒`、`抽血檢驗異常`） | |
| `text` | string | 記錄**純文字全文**（含 D／A／R 段落）。A9 營養師要在文字中找：實際進食量、管灌消化（反抽量）、腸胃症狀、意識與活動力、呼吸器使用（如 `PCV 40%`） | |

```json
{
  "data": [
    { "recordId": "NR-0001", "recordedAt": "2026-11-12T09:55:00+08:00", "bed": "AJ03", "department": "心臟內科",
      "author": null, "focus": "轉入護理摘要",
      "text": "D：病人由急診推床入，…此次因咳嗽、呼吸喘，無法躺平約3天，今由家屬陪伴入急診，【生命徵象】BT:36.4℃、HR:124次/分…" },
    { "recordId": "NR-0020", "recordedAt": "2026-11-16T01:00:00+08:00", "bed": "AJ08", "department": "心臟內科",
      "author": { "id": "N0123", "name": "陳護理師" }, "focus": "消化差",
      "text": "…反抽消化差>80cc，現Norepinephrine…幫浦滴注11 cc/hr，病人臥床休息中，續觀。" }
  ]
}
```

> **A8「過濾冗長交班文字、只擷取核心病情段落」是平台端的處理**（規則或 AI），不是 API 的責任；API 只需能依 `focus` 取回轉入護理摘要的全文。⚠️ 該記錄的 D 段會把生命徵象、血氣、生化數值整串貼入，內容很長。`focus` 的實際值域（是否固定為 `轉入護理摘要`）見 §7 Q-W。

### R24 飲食醫囑／管灌處置代碼表（11/16 A4）🟡

`GET {base}/reference/diet-order-codes`

| 欄位 | 說明 |
|---|---|
| `code` | 醫令代碼 |
| `name` | 名稱 |
| `category` | `"diet"`／`"tube-feeding"`／`"fee"` |

取自 HIS「批價代碼查詢」畫面（請院方核對）：

| `code` | `name` | `category` |
|---|---|---|
| `DIET` | 營養門診諮詢（請先批價繳費，三天內至營養門診） | `fee` |
| `DIET1` | 一般飲食 | `diet` |
| `DIET2` | 一般灌食 Diet≤2500 卡（天） | `tube-feeding` |
| `DIET3` | 一般灌食 Diet>2500 卡（天） | `tube-feeding` |
| `DIET4` | 特殊飲食 | `diet` |
| `DIET5` | 複合式飲食 | `diet` |
| `03001C` | 膳食費（Diet Fee-GL） | `fee` |
| `47018C` | N-G feeding | `tube-feeding` |

### R25 飲食種類代碼表（伙食作業 INPS3001，22 種）🟡

`GET {base}/reference/meal-diet-types`　取自畫面辨識，**請院方核對**：

`00` 不搭餐　`01` 普通餐　`02` 元氣餐　`03` 稀飯軟食　`04` 一般灌食≤2500卡　`05` 一般灌食>2500卡　`06` 全流飲食（自費）　`07` 營養調整灌食≤2500卡　`08` 營養調整灌食>2500卡　`09` 預解元素灌食≤1000卡　`10` 預解元素灌食1001–2000卡　`11` 預解元素灌食>2000卡　`12` 半流飲食（Bland-2）　`13` 月子餐　`14` 治療餐（Cure）　`15` 清流配方　`16` 溫和一期　`17` 禁食　`18` 免疫調節灌食≤1000卡　`19` 免疫調節灌食1001–2000卡　`20` 免疫調節灌食>2000卡　`21` 不搭餐加點

> 院方 A5 提到的「普通、軟食、灌食、NPO」是類別概念；HIS 實際代碼為上列 22 種（NPO 約對應 `17` 禁食，需確認）。

### R26 飲食限制類別代碼表（伙食作業 INPS3001，28 類）🟡

`GET {base}/reference/meal-restrictions`　取自畫面辨識，**請院方核對**：

`01` 早餐🟡　`02` 全素　`03` 糖尿病飲食　`04` 低油飲食　`05` 低普林飲食　`06` 低蛋白　`07` 低鹽飲食　`08` 低膽固醇　`09` 低渣飲食　`10` 高蛋白飲食　`11` 高纖飲食　`12` 黃豆飲食　`13` 肺阻塞（COPD）　`14` 限水飲食　`15` 未洗腎低蛋白　`16` 洗腎飲食　`17` 肝性低蛋白飲食　`18` 肝性高蛋白飲食　`19` 牛奶過敏飲食　`20` 敗血症元素飲食　`21` 腹瀉飲食　`22` 初一十五素　`23` 小兒管灌飲食　`24` 肝性無蛋白飲食　`25` 活力飲食　`26` 低碘飲食　`27` 清流質　`28` 連續管灌

> 🟡 第 `01`「早餐」疑為畫面欄位而非限制類別。

### R19. 衛教率分母

`GET {base}/statistics/dm-encounters?from=2026-11-01&to=2026-11-30&department=新陳代謝科`

衛教率＝「有衛教的人次」÷「應衛教的人次」。前者本平台自己有；**後者只有 HIS 知道**，請院方決定「應衛教」的條件（例如：糖尿病診斷、已收案、有看診）。

```json
{
  "data": {
    "from": "2026-11-01", "to": "2026-11-30",
    "eligibleEncounters": 412,
    "eligibleDefinition": "ICD-10 E10–E14 為主診斷、已收案、status=seen 之門診人次"
  }
}
```

---

## 6. 寫回類 API 詳細規格

### 6.1 W1／W2 衛教中心衛教紀錄

`POST {base}/education-records`　Header：`Idempotency-Key`

| 欄位 | 型別 | 必要 | 說明 |
|---|---|---|---|
| `chartNo` | string | ✔ | 病歷號 |
| `encounterId` | string \| null | | 關聯就診序號；**預做**（尚未看診）時為 `null` |
| `mode` | `"post-visit"`\|`"pre-visit"` | ✔ | 已看診／預做（規格書 §3） |
| `educationDate` | date | ✔ | 衛教日期 |
| `educationTime` | `HH:mm` | ✔ | 衛教時間 |
| `educator` | `{ id, name }` | ✔ | 衛教人員（取自登入者，不由畫面輸入） |
| `educationItemCodes` | string[] | ✔ | 勾選的衛教項目代碼（R14） |
| `assessments` | object | | `{ "<internalKey>": "選項值" }`，只送有填的 |
| `nextFocus` | string | | 下次加強項目 |
| `remarks` | string | | 備註（平台會自動把「勾選依據」寫在這裡，因為 23 項勾選沒有地方放原因） |
| `status` | `"draft"`\|`"pending-review"`\|`"completed"` | ✔ | 見下表 |
| `signatures` | `{ educator, patient }` | | 簽名圖檔的 `attachmentId`（先用 W3 上傳） |
| `source` | `"cs-platform"` | ✔ | 固定值，方便 HIS 區分來源 |

| `status` | 意義 |
|---|---|
| `draft` | 暫存 |
| `pending-review` | 個管師已簽名，等護理人員審視（規格書 §3「護理人員審核關卡」） |
| `completed` | 護理人員通過，正式存檔；**之後不可修改** |

```json
{
  "chartNo": "10010882",
  "encounterId": "OPD-20260612-0031",
  "mode": "post-visit",
  "educationDate": "2026-06-12",
  "educationTime": "10:20",
  "educator": { "id": "E0045", "name": "陳美倫 衛教師" },
  "educationItemCodes": ["EDU01", "EDU02", "EDU04", "EDU05", "EDU08"],
  "assessments": { "dm_awareness": "了解", "hyperglycemia_knowledge": "需加強", "oral_med_adherence": "良好" },
  "nextFocus": "飲食代換份量",
  "remarks": "• 高血糖衛教：HbA1c 8.8% / 飯前血糖 198 mg/dL 高於目標值",
  "status": "pending-review",
  "signatures": { "educator": "ATT-0001", "patient": "ATT-0002" },
  "source": "cs-platform"
}
```

回應 `201`：

```json
{ "data": { "recordId": "EDU-20260612-0099", "status": "pending-review", "createdAt": "2026-06-12T10:31:02+08:00" } }
```

`PUT {base}/education-records/{recordId}`：送完整內容（同上），用於 `pending-review → completed`（需 `reviewer: { id, name }`）或退回。已是 `completed` 再 PUT 一律回 `409 CONFLICT`。

### 6.2 W4／W5 營養照護紀錄（門診／住院）

`POST {base}/nutrition-records`　Header：`Idempotency-Key`

**門診共通欄位：**

| 欄位 | 型別 | 說明 |
|---|---|---|
| `chartNo`, `encounterId` | string | 關聯 |
| `setting` | `"outpatient"`\|`"inpatient"` | 門診／住院 |
| `clinicType` | string | 門診種類，值域見 §8.1 |
| `dmMode` | `"normal"`\|`"make-up"`\|`"pre-visit"`\|`null` | 糖尿病門診才有：一般／補做／預做（人工勾選，院方 11/09 回覆） |
| `status` | `"DRAFT"`\|`"COMPLETED"` | ⚠️ 值域比照 HIS 門診營養表單（v0.1 曾寫小寫）。**暫存**＝衛教完、簽完名但紀錄未完成，之後回來再按完成（院方 11/09 定義） |
| `dietitian` | `{ id, name }` | 營養師 |
| `recordDate` | date | 看診／訪視日期 |
| `anthropometrics` | object | `{ "heightCm": 175, "weightKg": 92, "bmi": 30.0, "bp": "138/86" }` |
| `weightBasis` | `"IBW"`\|`"ADJ"`\|`"ACT"` | 計算目標用的體重基準（理想／調整／現有） |
| `referenceWeightKg` | number | 依上欄算出的基準體重（**調整體重公式請院方確認**，目前平台用示意公式） |
| `lifestyle` | object | ⚠️ 比照 HIS：`{ "smoking": "無", "drinking": "有", "betelNut": "戒", "exerciseNote": "每週社區公園散步3次，每次30分" }`。抽菸、飲酒、檳榔選項為 **戒／無／有**；運動為**單一文字說明**（v0.1 曾定義為結構化，已取消） |
| `dietRecall` | object | 24 小時飲食回顧，見下 |
| `targets` | object | `{ "kcalPerKg": 28, "kcal": 1800, "proteinGPerKg": 0.8, "proteinG": 60, "mealCount": 4, "useMilk": false }` |
| `plan` | object | 建議攝取量，見下 |
| `supplements` | array | 營養品，見下 |
| `diagnoses` | array | 營養診斷 PES |
| `interventions` | array | 介入措施 |
| `education` | array | 營養教育項目與評分 |
| `followUp` | string | 追蹤重點 |
| `medicationNotes` | string | 病人自費藥（例 自費鈣片）自填 |
| `clinicExtra` | object | 各門診種類專屬欄位，見下 |
| `flyer` | object | `{ "attachmentId": "ATT-0010", "qrUrl": "https://..." }` 衛教單張 |
| `patientSignatureAttachmentId` | string \| null | 病人簽名 |

**`dietRecall`／`plan` 結構（六大類份數，逐餐）：**

食物類別鍵：`grain` 五穀根莖、`lowN` 低氮澱粉、`meat_m` 豆魚肉中脂、`milk_f` 奶類全脂、`veg` 蔬菜、`fruit` 水果、`oil` 油脂。餐別鍵：`早餐`、`早點`、`午餐`、`午點`、`晚餐`、`晚點`。

```json
{
  "dietRecall": {
    "pattern": "定時定量",
    "meals": {
      "早餐": { "grain": 2, "meat_m": 1, "veg": 1, "oil": 2 },
      "午餐": { "grain": 2, "meat_m": 1, "veg": 2, "fruit": 3, "oil": 2 },
      "晚餐": { "grain": 2, "meat_m": 1, "veg": 2, "oil": 2 }
    },
    "supplements": [ { "code": "SUP-DM01", "servings": 1 } ],
    "intakeKcal": 1245,
    "intakePercent": { "carb": 53, "protein": 12.5, "fat": 32.5 },
    "problem": "每日吃蛋，多吃水果"
  }
}
```

`plan` 結構同 `dietRecall.meals`，可逐餐調整（院方 11/09 要求「選取餐次後份量可自行調整」）。

**營養品／診斷／介入／教育：**

```json
{
  "supplements": [
    { "code": "SUP-CKD01", "servings": 2, "mealSlot": "晚點", "kcal": 850, "proteinG": 38 }
  ],
  "diagnoses": [
    { "ncpCode": "NI-5.8.2", "problem": "醣類食物攝取不當", "etiology": "平時喜食精緻中式米點及水果攝取過量",
      "signs": "HbA1c 8.8%" }
  ],
  "interventions": [
    { "ncpCode": "ND-1.1", "text": "每正餐白米飯限 2/3 碗，水果每日最多 2 份" }
  ],
  "education": [
    { "item": "簡易食物代換", "score": 3 }
  ]
}
```

> `kcal`／`proteinG` 為平台依營養品清單算出，**寫回時一併送出，方便 HIS 端核對**；院方若不需要可忽略。

**`clinicExtra`（各門診種類專屬欄位）：**

| `clinicType` | 欄位 |
|---|---|
| `PARKINSON` | `{ "stageSystem": "Hoehn-Yahr", "stage": "2.5" }`（**分期標準請院方確認**；11/09 回覆為「目前營養實證資料無分期、去除此項」，若確定不需要則整個物件省略） |
| `HD`（血液透析） | ⚠️ `{ "preWeightKg": 55.4, "postWeightKg": 53.0, "preDehydrationKg": 2.4 }`。比照 HIS：**預脫水重量＝透析前體重 − 透析後體重**（自動計算，唯讀）。v0.1 的 `dryWeightKg`（乾體重）**已取消**，HIS 沒有此欄位；`preDehydrationKg` 由平台算好隨紀錄送出，HIS 可自行重算核對 |
| `PD`（腹膜透析） | ⚠️ `{ "totalVolumeMl": 8000, "avgGlucosePercent": 1.5, "absorbedGlucoseG": 78.0, "absorbedKcal": 265.2, "rows": [ { "productCode": "PD-1.5", "volumeMl": 8000 } ] }`。**比照 HIS 的算法**：含糖量 g ＝ 每日總容量 mL × 平均葡萄糖濃度 % ；估算吸收葡萄糖 ＝ 含糖量 × **65%**；透析吸收熱量 ＝ 吸收葡萄糖 × **3.4 kcal/g**（8000 mL × 1.5% ＝ 120 g → 78.0 g → 265.2 kcal）；吸收熱量加算入全日熱量。`rows` 為選填的藥水明細（院方 11/09 要求可 2 種以上同時使用）：總容量為各列容量加總，平均濃度為各葡萄糖列的容量加權平均，Extraneal（非葡萄糖）不計入含糖量，換算 ❌ 待院方。v0.1 的 `volumeL`、60% 吸收率已取消 |
| `ONCOLOGY`（癌症營養） | `{ "treatments": ["化療"], "referralReasons": ["癌症飲食衛教", "其他"], "referralOtherText": "自行輸入原因", "pgsga": { ... } }` |
| `PRIVATE`／`CHECKUP`／`DM`／`CKD`／`METS`／`OTHER` | `{ "note": "自由文字" }`（自費、高檢等的空白備註欄） |

`pgsga` 結構（PG-SGA 第 1–4 項；院方 11/09 要求第 3 項新增「無」選項，選「無」＝0 分並清除其他症狀）：

```json
{
  "pgsga": {
    "weight": { "oneMonthAgoKg": 65.0, "twoWeekDown": true, "score": 3 },
    "intake": { "choice": "比平常少", "score": 1 },
    "symptoms": { "choices": ["食慾不佳", "噁心"], "none": false, "score": 6 },
    "activity": { "choice": "不如平常但可下床活動", "score": 1 },
    "totalScore": 11
  }
}
```

> 完整 PG-SGA 量表（含第 5 項以後的疾病與代謝需求）院方尚未提供，目前只有第 1–4 項；是否需要其餘項目請院方回覆。

**住院（`setting: "inpatient"`）額外欄位：** `admissionId`、`ncp`（診斷／介入，沿用上述結構，院方待確認是否採用 NCP）、`visitNote`（訪視紀錄備註，回寫 HIS「腸道靜脈營養 › 備註」）。

**暫存與完成：**

- 暫存：`POST` 時 `status: "DRAFT"`；允許必填欄位為空。
- 完成：`PUT /nutrition-records/{recordId}` 並 `status: "COMPLETED"`，HIS 端驗證必填；**完成後不可再改**，需修正請由 HIS 端開修訂流程（請院方確認，§7 Q-F）。
- 平台回頭完成時的流程：先 `GET /patients/{chartNo}/nutrition-records?latestOnly=true` 取得 `DRAFT`，補完後 `PUT`。

回應 `201`：`{ "data": { "recordId": "NUT-20261120-0012", "status": "DRAFT" } }`

### 6.3 W3 附件上傳

`POST {base}/attachments`（`multipart/form-data`）

| 欄位 | 說明 |
|---|---|
| `file` | 檔案本體 |
| `kind` | `"signature"`（簽名 PNG）\|`"flyer"`（衛教單張 PDF） |
| `chartNo` | 病歷號 |
| `role` | 簽名者角色：`"educator"`\|`"patient"`\|`"reviewer"`（kind=signature 才需要） |

回應：`{ "data": { "attachmentId": "ATT-0001", "contentType": "image/png", "sizeBytes": 38211 } }`

> 規格書 §5：簽名圖檔每張約 30–50 KB，五年約 2.3 GB。若院方 HIS 不開放接收附件，改由本平台自己存，則 W1／W4 的 `signatures` 欄位改放「本平台檔案網址」（§7 Q-A）。

---

## 7. 請院方回覆／決定的事項

| 編號 | 問題 | 為什麼需要 | 若院方沒意見，我們暫用 |
|---|---|---|---|
| **Q-A** | 衛教與營養紀錄最終存在 HIS 還是本平台資料庫？HIS 願不願意接收簽名圖檔與單張 PDF？ | 決定 R6／R8 要不要能查到平台新寫的資料、W3 要不要開 | 平台自己存，HIS 只存「完成」的結構化欄位 |
| **Q-B** | 衛教項目 23 項、認知評估 10 項在個管系統的**代碼**是什麼？ | 回寫時才對得上 HIS 既有欄位（§8.2／8.3） | 先用文件中 `EDU01…` 假代碼 |
| **Q-C** | 缺少檢驗碼的項目（Na、K、P、白蛋白、膽紅素等 25 項）檢驗碼；各門診種類的優先順序 | 營養門診生化數值顯示（R3、R13） | 該些項目顯示「無資料」 |
| **Q-D** | ✅ **結案**：11/16 檢驗報告畫面顯示 HIS 自 1150130 起以 CKD-EPI 計算 eGFR，平台直接使用 HIS 的 eGFR，不補算 | — | — |
| **Q-E** | 「暫存」的狀態如何在 HIS 查詢？門診名單上要不要顯示？「補做」「預做」是否為 HIS 既有欄位？ | R9 `recordStatus`、W4 `dmMode` | 以文件定義為準 |
| **Q-F** | `completed` 後如需修正，流程為何？是否允許院方撤銷完成狀態？ | 簽名後鎖定與暫存流程的衝突點 | 完成後鎖定，不開修訂 |
| **Q-G** | 營養品清單與成分表、PD 藥水吸收熱量換算（含愛多尼爾）、調整體重公式 | R10、R12；目前全為示意值，AI 算份數會被臨床視為算錯 | 示意值並標示「示意」 |
| **Q-H** | NCP 營養診斷與介入措施選單內容與維護方式 | R11 | 平台只讀 HIS 清單 |
| **Q-I** | 帕金森氏症分期是否需要？採何種標準？ | 11/09 回覆為「去除」，需確認最終 | 不放分期欄位 |
| **Q-J** | 衛教率分母（「應衛教」人次）的定義 | R19 | 以 R19 範例定義暫代 |
| **Q-K** | 身分驗證（Token 簽章）、是否防重放（規格書 Q4–Q7） | 影響所有 API 的認證 | 依規格書 §7 待回覆 |
| **Q-L** | 是否有測試環境與測試病歷號？ | 無法用真實病患測試 | 先用附錄 9.1 的虛構病歷號 |
| **Q-M** ❌ | 11/16 A6 指定 7 類重點藥物（胰島素、降血糖藥、升壓劑、類固醇、抗生素、利尿劑、軟便劑）的**分類依據**：ATC、院內藥理分類，還是名單？ | R7 `drugClass` | 平台以藥名關鍵字暫時判斷，標示「推測」 |
| **Q-P** ❌ | 入院病摘 Impression／Past History 為自由文字：能否另外提供**結構化欄位**（problem list 有 ICD 與編號）？ | R20、R21 | 平台自行解析 `rawText` |
| **Q-W** 🟡 | 護理記錄 DART 的 `focus` 值域；入院護理摘要是否固定為「轉入護理摘要」？ | R18（A8 篩選） | 以 `focus=轉入護理摘要` 篩選 |
| **Q-X** 🟡 | NISQ1015 TPR 下方表格是否有可直接查詢的資料來源（不經畫面）？欄位名稱與單位？ | R23 | 依 §R23 欄位 |
| **Q-Y** ❌ | 伙食作業 INPS3001 是否有可呼叫的介面？管灌蛋白質、加鹽量為 0 時代表未設定還是設 0？ | R22 | 依 §R22 欄位 |

---

## 8. 欄位對照附錄

### 8.1 門診種類 `clinicType` 值域

| 值 | 名稱 | 備註 |
|---|---|---|
| `DM` | 糖尿病門診 | 另有 `dmMode`（一般／補做／預做） |
| `CKD` | 慢性腎臟病門診 | 院方 11/09 新增 |
| `PRIVATE` | 自費門診 | |
| `CHECKUP` | 高檢 | |
| `PARKINSON` | 帕金森氏症 | 分期待確認（Q-I） |
| `HD` | 血液透析 | |
| `PD` | 腹膜透析 | |
| `ONCOLOGY` | 癌症營養門診 | |
| `METS` | 代謝症候群 | |
| `OTHER` | 其他 | |

### 8.2 衛教項目（23 項，順序與個管系統「衛教作業」頁籤一致）

| `internalKey`（平台已固定） | 項目 | HIS／個管代碼 |
|---|---|---|
| `dm_awareness` | 認識糖尿病 | ＿＿（Q-B） |
| `diet` | 飲食衛教 | ＿＿ |
| `hypoglycemia_care` | 低血糖護理衛教 | ＿＿ |
| `hyperglycemia` | 高血糖衛教 | ＿＿ |
| `hyperlipidemia` | 高血脂 | ＿＿ |
| `exercise` | 運動衛教 | ＿＿ |
| `foot_care` | 足部護理衛教 | ＿＿ |
| `self_monitoring` | 自我監測 | ＿＿ |
| `self_glucose_adjustment` | 自我依血糖監測調整衛教 | ＿＿ |
| `retinopathy` | 視網膜病變衛教 | ＿＿ |
| `oral_med_caution` | 口服降血糖藥注意事項 | ＿＿ |
| `insulin_injection` | 胰島素注射衛教 | ＿＿ |
| `chronic_prescription` | 慢箋回院衛教 | ＿＿ |
| `nephropathy` | 腎病變衛教 | ＿＿ |
| `sick_day` | 生病日衛教 | ＿＿ |
| `uti` | 泌尿道感染衛教 | ＿＿ |
| `oral_care` | 口腔照護衛教 | ＿＿ |
| `complications` | 合併症衛教 | ＿＿ |
| `travel` | 旅行注意事項衛教 | ＿＿ |
| `psychosocial_support` | 社會及心理支持 | ＿＿ |
| `smoking_cessation` | 戒菸衛教 | ＿＿ |
| `alcohol_cessation` | 戒酒衛教 | ＿＿ |
| `betel_nut_cessation` | 戒檳衛教 | ＿＿ |

### 8.3 認知與遵從度評估（10 項）

| `internalKey` | 項目 | 選項 |
|---|---|---|
| `dm_awareness` | 認識糖尿病 | 了解／加強／不了解 |
| `oral_med_adherence` | 口服藥遵從性（種類／劑量／用法） | 良好／尚可／不佳／未用藥 |
| `hyperglycemia_knowledge` | 高血糖知識 | 了解／需加強 |
| `hypoglycemia_knowledge` | 低血糖知識 | 了解／需加強 |
| `chronic_complication_knowledge` | 慢性合併症 | 了解／需加強 |
| `sick_day_management` | 生病日處理 | 了解／需加強 |
| `travel_precaution_knowledge` | 旅行注意事項 | 了解／需加強 |
| `family_social_support` | 家庭／社會支持系統 | 良好／尚可／不佳 |
| `insulin_injection_status` | 注射胰島素 | 良好／尚可／不佳／無施打 |
| `foot_care_status` | 足部照護（穿著鞋襪） | 良好／尚可／不佳 |

> 這 10 項是個管師與病人對談後主觀填寫，**沒有預設值、不由系統判斷**；未填就不送該鍵。

### 8.4 食物類別（六大類＋低氮澱粉）每份營養素

平台目前使用的每份換算值（可由院方提供替換；若院方提供，增加 `GET /reference/food-exchanges`）：

| 鍵 | 類別 | kcal | 蛋白質 g | 脂質 g | 醣類 g |
|---|---|---|---|---|---|
| `grain` | 五穀根莖 | 70 | 2 | 0 | 15 |
| `lowN` | 低氮澱粉 | 70 | 0 | 0 | 17 |
| `meat_m` | 豆魚肉類中脂 | 75 | 7 | 5 | 0 |
| `milk_f` | 奶類全脂 | 150 | 8 | 8 | 12 |
| `veg` | 蔬菜 | 25 | 1 | 0 | 5 |
| `fruit` | 水果 | 60 | 0 | 0 | 15 |
| `oil` | 油脂 | 45 | 0 | 5 | 0 |

---

## 9. 附錄：測試與模擬

### 9.1 虛構測試病歷號（與前端 mock 一致，**非真實病患**）

| 病歷號 | 姓名 | 性別／年齡 | 情境 | 用途 |
|---|---|---|---|---|
| `10010881` | 林彰美 | F／62 | 第 2 型糖尿病併早期腎病變（eGFR 52、UACR 110） | 腎病變衛教、慢性腎臟病情境 |
| `10010882` | 陳彰秀 | M／48 | 新診斷糖尿病、嚴重高血脂、脂肪肝（HbA1c 8.8） | 高血糖、高血脂衛教 |
| `10010883` | 王彰和 | M／70 | 糖尿病 20 年、CKD 3b、高血壓（eGFR 31、UACR 410） | 腎臟病、低蛋白飲食情境 |

三位病患近四個季度的檢驗值（供院方照樣造資料）：

| 病歷號 | 日期 | 飯前血糖 | HbA1c | Cr | eGFR | UACR | 總膽固醇 | TG |
|---|---|---|---|---|---|---|---|---|
| 10010881 | 2025-09 | 165 | 8.2 | 0.95 | 65 | 45 | 210 | 165 |
| 10010881 | 2025-12 | 158 | 7.9 | 0.98 | 61 | 52 | 205 | 158 |
| 10010881 | 2026-03 | 145 | 7.6 | 1.05 | 58 | 68 | 198 | 150 |
| 10010881 | 2026-06 | 172 | 8.3 | 1.15 | 52 | 110 | 215 | 180 |
| 10010882 | 2025-09 | 110 | 6.2 | 0.85 | 92 | 12 | 245 | 220 |
| 10010882 | 2025-12 | 126 | 6.5 | 0.88 | 90 | 15 | 238 | 210 |
| 10010882 | 2026-03 | 142 | 7.2 | 0.90 | 88 | 22 | 252 | 235 |
| 10010882 | 2026-06 | 198 | 8.8 | 0.94 | 85 | 28 | 268 | 260 |
| 10010883 | 2025-09 | 132 | 7.1 | 1.45 | 42 | 240 | 175 | 140 |
| 10010883 | 2025-12 | 135 | 7.2 | 1.58 | 38 | 290 | 180 | 145 |
| 10010883 | 2026-03 | 125 | 6.9 | 1.68 | 35 | 320 | 172 | 138 |
| 10010883 | 2026-06 | 138 | 7.3 | 1.85 | 31 | 410 | 168 | 130 |

### 9.2 流程示例（衛教中心，P0）

```
HIS 開啟  https://<平台>/?patientId=10010882
 │
 ├─ R1  GET /patients/10010882                                  → 姓名、性別、年齡
 ├─ R4  GET /patients/10010882/vitals?latestOnly=true           → 身高體重血壓
 ├─ R5  GET /patients/10010882/diagnoses?activeOnly=true        → 診斷
 ├─ R3  GET /patients/10010882/lab-results?from=2025-09-01      → 趨勢圖與 AI 判讀
 ├─ R2  GET /patients/10010882/encounters?type=OPD              → 看診日／預做判斷
 ├─ R6  GET /patients/10010882/case-management-visits           → 上次衛教、生活習慣
 ├─ R14 GET /reference/education-items                          → 23 項與 10 項代碼
 │
 （個管師勾選、填評估、雙方簽名）
 │
 ├─ W3  POST /attachments  ×2（個管師簽名、病人簽名）
 ├─ W1  POST /education-records  status=pending-review
 └─ W2  PUT  /education-records/{id}  status=completed（護理人員審核後）
```

### 9.3 curl 範例

```bash
# 查檢驗（近 36 個月）
curl -H "Authorization: Bearer $TOKEN" \
  "https://{base}/api/v1/patients/10010882/lab-results?from=2023-11-01&itemCodes=3010031,2010013,2010189"

# 寫回衛教紀錄
curl -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -H "Idempotency-Key: 5f2c0a54-9f1d-4a77-8e4c-2c1e6d3b7a10" \
  -d @education-record.json "https://{base}/api/v1/education-records"
```

### 9.4 前端目前如何使用（給我們自己的開發者）

| 目前前端（mock／內嵌） | 之後改接 |
|---|---|
| `code/src/data/patientData.ts` 內 `Patient`、`LabRecord`（8 個檢驗：飯前血糖、HbA1c、Cr、eGFR、UACR、總膽固醇、TG、UA 尿酸） | R1＋R3＋R4＋R5 |
| `code/src/lib/educationHistory.ts` 的 `EducationRecord`（目前存 localStorage ＋5 筆種子資料） | W1／W2 與 R6 |
| `code/src/data/educationTopics.ts`、`assessmentFields.ts` | R14 |
| `code/src/lib/labReference.ts` 寫死的參考區間 | R3 的 `referenceLow`／`referenceHigh`／`flag` |
| `code/src/lib/aiAnalysis.ts` 的規則模擬（`simulateModel`，HbA1c ≥ 7、eGFR < 90…；取代已刪除的 `recommendTopics.ts`） | 沿用，輸入改由 R3、R5 提供 |
| `code/demo/nutrition-pipeline/site.template.html` 的 `SUPPS`、`EX`、`LAB_PRI`、`CLINICS`、`PD_TYPES`、`ADM_SAMPLE` | R10、§8.4、R13、§8.1、R12、R16–R23（`ADM_SAMPLE` 的 `pi`／`plan` 已不符院方要求，應改為 R20、R21 的結構） |
| ⚠️ MVP 腹膜透析、血液透析計算 | 已於 2026-11-20 對齊 HIS：PD 吸收率 65%、平均濃度、總容量 mL；HD 預脫水重量＝透析前 − 透析後（見 W4 `clinicExtra`） |
| `code/server.ts` 的 `/api/patient/:id`、`/api/session/save` | 轉為呼叫 R1–R5／W1 的後端轉接層（規格書 §6） |

---

## 10. 修訂紀錄

### v0.2（2026-11-20）

**範圍決議：** 11/16 的 10 個【系統抓取重點】所列欄位**必須全部涵蓋**；11/17 門診表單 28 項**不要求全部納入**，只修正與 HIS 實際不一致的項目。

**新增**

| 項目 | 內容 |
|---|---|
| §3.3 | 11/16 十項逐項對照表 |
| R20、R21 | 入院診斷（Impression）、過去病史（Past History） |
| R22 | 伙食作業（飲食種類、飲食限制、管灌設定） |
| R23 | TPR 表格（H/W、攝入、排出、指尖血糖） |
| R24–R26 | 飲食醫囑代碼表、飲食種類 22 種、飲食限制 28 類 |
| Q-M、Q-P、Q-W、Q-X、Q-Y | 對應上列的待院方確認事項 |

**修改（⚠️ 標示）**

| 項目 | v0.1 | v0.2 | 原因 |
|---|---|---|---|
| R16 | `/summary`：`presentIllness`、`plan` | `/header`：床號、年齡、性別、住院日等 | 11/16 A1；`presentIllness`／`plan` 非院方要求 |
| R17 | 含 `tubeFormula`；日期欄位 | 移除 `tubeFormula`；補開立／停止時間、說明、次劑量 | 11/16 A4；管灌設定改由 R22 提供 |
| R18 | 含 `tpr`、`intakeOutput`、`bowel` | DART：`focus`、`bed`、`department`、`author`、`text`；加 `focus`、`latest` 參數 | 11/16 A8、A9；院方明說不需 TPR 折線 |
| R7 | 門診用藥 | 加 `admissionId`、`dcAt`、`drugClass`、`isSelfSupplied`、`isHighAlert`… | 11/16 A6 |
| R3 | 假設 eGFR 可能缺 | eGFR 由 HIS 提供；加 `encounterId`／`setting`、`reportCategory`、`orderDate`、`reportId`；補檢驗碼缺口表 | 11/16 A10 |
| R12 | `absorbedKcalPerL`、`volumeOptionsL` | `isGlucose`、`volumeOptionsMl` | 對齊 HIS 腹膜透析算法 |
| W4 `clinicExtra.HD` | `dryWeightKg`（乾體重） | `preDehydrationKg`（預脫水重量＝前−後） | 11/17 HIS 定義 |
| W4 `clinicExtra.PD` | 逐藥水列、`volumeL`、`absorbedKcalPerL` | 總容量 mL、平均濃度、65% 吸收、3.4 kcal/g | 11/17 HIS 定義（算例 8000 mL × 1.5% → 78.0 g → 265.2 kcal） |
| R8、R9、W4 狀態值 | `draft`／`completed`／`none` | `DRAFT`／`COMPLETED`／`null` | 11/17 HIS 評估狀態 |
| W4 `lifestyle` | 無／偶爾／每天；運動結構化 | 戒／無／有；運動單一文字 | 11/17 HIS 畫面 |
| §4.1 日期 | 統一 ISO | 加註 HIS 各模組格式不一 | 11/16、11/17 實際畫面 |

**結案：** Q-D（eGFR 是否補算）。

**未納入（依範圍決議，11/17 的 28 項中不要求）：**
水腫、24 小時飲食日記自由文字、學習狀況評估、稽核欄位（CREID／UPDID）、院區、追蹤／預掛名單、單號 FormNo、癌別、病患手機掃碼簽署（動態 QR）、衛教單張復原範本、PDF/A 歸檔格式。詳見 `docs/HIS_API與MVP缺口盤點_1116-1117.md` §3、§4。
