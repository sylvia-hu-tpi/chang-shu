# 彰秀醫院 智慧衛教與營養照護平台 — HIS 介接 Mock API 規格

> 給院方資訊室與昕力資訊參考。目的：讓院方知道「平台需要從 HIS 拿哪些資料、鍵名叫什麼、長什麼樣子」，並知道「平台會寫回 HIS 什麼」。
> 文中所有資料皆為**虛構示範**，病歷號、姓名、數值都不是真實病患。
> 版本：v0.1 草案（2026-11-20）。路徑與欄位是我們的提案，院方若已有既有介面，**以院方為準，我們這端做轉換**（見 §2）。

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
| R3 | `GET /patients/{chartNo}/lab-results` | 檢驗結果（可指定區間、項目） | 檢驗趨勢圖、最新檢驗、AI 判讀依據 | P0 |
| R4 | `GET /patients/{chartNo}/vitals` | 身高、體重、血壓 | 資訊卡、BMI、理想體重 | P0 |
| R5 | `GET /patients/{chartNo}/diagnoses` | 診斷（ICD-10） | 主診斷、共病、衛教主題建議 | P0 |
| R6 | `GET /patients/{chartNo}/case-management-visits` | i 知了個管系統既有衛教紀錄 | 衛教歷史、帶入上次紀錄、生活習慣 | P0 |
| R7 | `GET /patients/{chartNo}/medications` | 用藥（含胰島素、腹膜透析液） | 營養門診的病人用藥欄 | P1 |
| R8 | `GET /patients/{chartNo}/nutrition-records` | 既有營養照護紀錄 | 「帶入上次紀錄」、歷史查詢 | P1 |
| R9 | `GET /worklists/outpatient-nutrition?date=` | 今日營養門診名單 | 門診左側名單 | P1 |
| R10 | `GET /reference/nutrition-supplements` | 營養品清單與成分 | 營養品下拉選單、自動算熱量／蛋白質 | P1 |
| R11 | `GET /reference/ncp-terms` | 營養診斷（PES）／介入措施選單 | 營養診斷、介入措施下拉 | P1 |
| R12 | `GET /reference/dialysate-products` | 腹膜透析藥水清單 | 腹膜透析門診藥水選單 | P1 |
| R13 | `GET /reference/lab-panels` | 各門診種類優先顯示的檢驗項目 | 生化數值排序 | P1 |
| R14 | `GET /reference/education-items` | 衛教項目（23 項）與認知評估（10 項）代碼 | 衛教勾選、回寫對應 | P0 |
| R15 | `GET /worklists/inpatient-nutrition?date=` | 今日營養照護（住院）名單 | 住院左側名單 | P2 |
| R16 | `GET /admissions/{admissionId}/summary` | 入院病摘 | 住院 AI 訪視草稿依據 | P2 |
| R17 | `GET /admissions/{admissionId}/diet-orders` | 飲食醫囑／管灌 | 住院 AI 訪視草稿依據 | P2 |
| R18 | `GET /admissions/{admissionId}/nursing-records` | 護理紀錄（TPR、I/O、排便） | 住院 AI 訪視草稿依據 | P2 |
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

## 4. 通則

### 4.1 基本約定

| 項目 | 約定 |
|---|---|
| 位置 | `https://<院方 API 主機>/api/v1`（正式網址由院方決定，文中以 `{base}` 表示） |
| 傳輸 | 僅限 HTTPS；僅限院內網路或 VPN，不對外網開放 |
| 格式 | JSON，UTF-8，欄位名稱為英文 camelCase（中文只放在值裡） |
| 認證 | 請求帶 `Authorization: Bearer <token>`；token 由 HIS 簽發、本平台驗證，方式依規格書 Q5（HMAC 或 RSA）決定。**每次請求都要能辨識是哪位使用者操作**（稽核用） |
| 病歷號 | 字串，保留前導零（例 `"0000012"`），**不可當數字處理** |
| 日期 | `YYYY-MM-DD`（例 `2026-07-22`）；時間 `YYYY-MM-DDTHH:mm:ss+08:00`。若 HIS 現有輸出是民國七碼（如 `1150722`），可維持，請在回覆時註明，我們這端轉換 |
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
| `flag` | `"N"`\|`"H"`\|`"L"`\|`null` | 院方判定的正常／偏高／偏低 | — |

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
| 部分項目（如 eGFR）不一定每次都有 | 腎功能趨勢會斷掉 | 沒有就不回該列；平台**不會**自行假造。若貴院希望由平台以 Cr、年齡、性別用 CKD-EPI 2021 公式補算，請明確回覆（§7 Q-D） |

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

**院方簡報要求但目前沒有檢驗碼的項目**（營養門診依門診種類優先顯示，詳見 R13）：Na、K、Ca、P、Mg、尿酸、胰島素、HOMA-IR、γ-GT、白蛋白、總蛋白、維生素 D、Ferritin、Hb、Hct、PTH、TSAT、WBC、ANC、PLT、CRP、鐵、B12、葉酸、總／直接膽紅素。**請院方補上檢驗碼**（§7 Q-C）。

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

### R7. 用藥

`GET {base}/patients/{chartNo}/medications?status=active`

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
| `status` | `"draft"`（暫存）／`"completed"`（已完成病歷） |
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
| `recordStatus` | `"none"`\|`"draft"`\|`"completed"` — 該病人今日紀錄狀態（暫存功能的查詢依據） |

```json
{
  "data": [
    { "chartNo": "10010881", "name": "林彰美", "sex": "F", "age": 62, "encounterId": "OPD-20261120-0004",
      "scheduledTime": "09:30", "clinicType": "DM", "referralReasons": [], "recordStatus": "draft" }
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
| `volumeOptionsL` | 常用容量（L）陣列，如 `[1.5, 2.0, 2.5]` |
| `absorbedKcalPerL` | 每公升**院方認可的**吸收熱量換算值（愛多尼爾 Extraneal 7.5% 請院方提供；平台目前無此換算） |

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

### R15–R18（住院，P2）

**R15 今日營養照護名單** `GET /worklists/inpatient-nutrition?date=`：欄位同 R9，加上 `admissionId`、`ward`（病房）、`bed`（床號）、`admitDate`。

**R16 入院病摘** `GET /admissions/{admissionId}/summary`

```json
{
  "data": {
    "admissionId": "ADM-20261118-007", "admittedAt": "2026-11-18T14:20:00+08:00", "ward": "5A", "bed": "512-1",
    "presentIllness": "第 2 型糖尿病併慢性腎臟病，近日食慾下降、疲倦，入院評估腎功能與血糖控制。",
    "plan": "監測腎功能與電解質；調整降血糖藥；營養師會診，飲食衛教。",
    "attendingDoctor": { "id": "D0123", "name": "林醫師" }
  }
}
```

**R17 飲食醫囑／管灌** `GET /admissions/{admissionId}/diet-orders?latestOnly=true`

| 欄位 | 說明 |
|---|---|
| `orderCode` | 飲食醫囑代碼（院方簡報 p.14 要求「代碼＋文字」） |
| `orderText` | 文字說明（例 `糖尿病飲食 1600 大卡，低鈉`） |
| `orderedAt`, `startDate`, `endDate` | 時間 |
| `route` | `"oral"`\|`"tube"`\|`"parenteral"`（經口／管灌／靜脈） |
| `tubeFormula` | 管灌配方（`route` 為 tube 時），含 `name`、`mlPerDay`、`kcal`、`proteinG` |

**R18 護理紀錄** `GET /admissions/{admissionId}/nursing-records?from=&to=`

| 欄位 | 說明 |
|---|---|
| `recordedAt` | 時間 |
| `tpr` | `{ "temperatureC": 36.8, "pulse": 80, "respiration": 18 }` |
| `intakeOutput` | `{ "intakeMl": 1500, "outputMl": 1200 }` |
| `bowel` | `{ "frequency": 1, "character": "成形" }`（排便） |
| `nursingNote` | 護理紀錄文字 |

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
| `status` | `"draft"`\|`"completed"` | **暫存**＝衛教完、簽完名但紀錄未完成，之後回來再按完成（院方 11/09 定義） |
| `dietitian` | `{ id, name }` | 營養師 |
| `recordDate` | date | 看診／訪視日期 |
| `anthropometrics` | object | `{ "heightCm": 175, "weightKg": 92, "bmi": 30.0, "bp": "138/86" }` |
| `weightBasis` | `"IBW"`\|`"ADJ"`\|`"ACT"` | 計算目標用的體重基準（理想／調整／現有） |
| `referenceWeightKg` | number | 依上欄算出的基準體重（**調整體重公式請院方確認**，目前平台用示意公式） |
| `lifestyle` | object | 同 R6 的 `lifestyle`（抽菸、喝酒、檳榔、運動；運動含 `otherTypeText`） |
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
| `HD`（血液透析） | `{ "preWeightKg": 62.5, "postWeightKg": 60.8, "dryWeightKg": 60.0 }` |
| `PD`（腹膜透析） | `{ "rows": [ { "productCode": "PD-2.5", "volumeL": 6.0 }, { "productCode": "PD-ICO", "volumeL": 2.0 } ] }`（**可 2 種以上**；`volumeL` 為每日總量） |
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

- 暫存：`POST` 時 `status: "draft"`；允許必填欄位為空。
- 完成：`PUT /nutrition-records/{recordId}` 並 `status: "completed"`，HIS 端驗證必填；**完成後不可再改**，需修正請由 HIS 端開修訂流程（請院方確認，§7 Q-F）。
- 平台回頭完成時的流程：先 `GET /patients/{chartNo}/nutrition-records?latestOnly=true` 取得 `draft`，補完後 `PUT`。

回應 `201`：`{ "data": { "recordId": "NUT-20261120-0012", "status": "draft" } }`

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
| **Q-D** | eGFR 沒有時，可否由平台用 CKD-EPI 2021 公式補算？補算值是否要標示「估算」？ | 腎功能趨勢連續性、CKD 分期 | 不補算，顯示缺值 |
| **Q-E** | 「暫存」的狀態如何在 HIS 查詢？門診名單上要不要顯示？「補做」「預做」是否為 HIS 既有欄位？ | R9 `recordStatus`、W4 `dmMode` | 以文件定義為準 |
| **Q-F** | `completed` 後如需修正，流程為何？是否允許院方撤銷完成狀態？ | 簽名後鎖定與暫存流程的衝突點 | 完成後鎖定，不開修訂 |
| **Q-G** | 營養品清單與成分表、PD 藥水吸收熱量換算（含愛多尼爾）、調整體重公式 | R10、R12；目前全為示意值，AI 算份數會被臨床視為算錯 | 示意值並標示「示意」 |
| **Q-H** | NCP 營養診斷與介入措施選單內容與維護方式 | R11 | 平台只讀 HIS 清單 |
| **Q-I** | 帕金森氏症分期是否需要？採何種標準？ | 11/09 回覆為「去除」，需確認最終 | 不放分期欄位 |
| **Q-J** | 衛教率分母（「應衛教」人次）的定義 | R19 | 以 R19 範例定義暫代 |
| **Q-K** | 身分驗證（Token 簽章）、是否防重放（規格書 Q4–Q7） | 影響所有 API 的認證 | 依規格書 §7 待回覆 |
| **Q-L** | 是否有測試環境與測試病歷號？ | 無法用真實病患測試 | 先用附錄 9.1 的虛構病歷號 |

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
| `code/src/data/patientData.ts` 內 `Patient`、`LabRecord`（7 個檢驗：飯前血糖、HbA1c、Cr、eGFR、UACR、總膽固醇、TG） | R1＋R3＋R4＋R5 |
| `code/src/lib/educationHistory.ts` 的 `EducationRecord`（目前存 localStorage ＋5 筆種子資料） | W1／W2 與 R6 |
| `code/src/data/educationTopics.ts`、`assessmentFields.ts` | R14 |
| `code/src/lib/labReference.ts` 寫死的參考區間 | R3 的 `referenceLow`／`referenceHigh`／`flag` |
| `code/src/lib/recommendTopics.ts` 規則（HbA1c ≥ 7、eGFR < 90…） | 沿用，輸入改由 R3、R5 提供 |
| `code/demo/nutrition-pipeline/site.template.html` 的 `SUPPS`、`EX`、`LAB_PRI`、`CLINICS`、`PD_TYPES`、`ADM_SAMPLE` | R10、§8.4、R13、§8.1、R12、R16–R17 |
| `code/server.ts` 的 `/api/patient/:id`、`/api/session/save` | 轉為呼叫 R1–R5／W1 的後端轉接層（規格書 §6） |
