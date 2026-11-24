// 營養師訪視紀錄 AI：組 prompt、挑範例、呼叫內網 vLLM（OpenAI 相容）並串流回傳。
// 規則來源：docs/營養師訪視紀錄撰寫規範.md（§6 禁止事項、§7 兩階段、§10 prompt 樣板）。
// 只在 Vite dev／preview 伺服器端執行；prompt 與範例不進前端頁面（nutrition.html 會部署到公開站台）。
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';

export type Stage = 'draft' | 'merge';

/** 前端與範例共用的結構化輸入；欄位沒有就不給 */
export interface VisitInput {
  type: '首次' | '追蹤' | '再轉入';
  date: string;
  unit: string;
  route?: '管灌' | '口進食' | 'NPO';
  course?: string;
  history?: string;
  previous?: string;
  events?: string;
  prescription?: string;
  records?: string;
  labs?: string;
  orders?: string;
  metrics?: string;
  // 階段②（訪視後整合）才有
  draft?: string;
  seen?: string;
  advice?: string;
  dietRecall?: string;
  target?: string;
}

interface Example {
  id: string;
  input: VisitInput;
  visit: { seen?: string; advice?: string };
  draft: string;
  final: string;
  /** 接在草稿後面的訪視後補充段（由 final 摘出）；整合階段的範例答案 */
  tail: string;
}

export interface LlmConfig {
  baseUrl: string;
  /** 沒給就問 GET /v1/models，用目前載入的模型（換模型時不必改 .env） */
  model?: string;
  apiKey?: string;
  examplesFile: string;
  /** 有給才會錄製：前端帶 record 的請求，成功產生後寫進這個檔（供 GitHub Pages 的示範模式回放） */
  replayFile?: string;
}

const authHeaders = (cfg: LlmConfig): Record<string, string> => (cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {});

/** vLLM 一次只載一個模型；結果快取 60 秒，GB10 換模型後最晚一分鐘跟上 */
let modelCache: { baseUrl: string; id: string; at: number } | null = null;
export async function resolveModel(cfg: LlmConfig): Promise<string> {
  if (cfg.model) return cfg.model;
  if (modelCache && modelCache.baseUrl === cfg.baseUrl && Date.now() - modelCache.at < 60_000) return modelCache.id;
  const r = await fetch(`${cfg.baseUrl.replace(/\/$/, '')}/models`, { headers: authHeaders(cfg), signal: AbortSignal.timeout(5_000) });
  if (!r.ok) throw new Error(`GET /models ${r.status}`);
  const id = ((await r.json()) as { data?: { id?: string }[] }).data?.[0]?.id;
  if (!id) throw new Error('GET /models 沒有回傳任何模型');
  modelCache = { baseUrl: cfg.baseUrl, id, at: Date.now() };
  return id;
}

interface ReplayItem { case: string; stage: Stage; input: VisitInput; text: string; model: string; at: string }
/** 每個個案每個階段只留最新一筆：示範流程是固定的（帶入示範的訪視所見與建議） */
function saveReplay(file: string, item: ReplayItem) {
  const items: ReplayItem[] = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf-8')) as { items: ReplayItem[] }).items : [];
  const next = [...items.filter((x) => !(x.case === item.case && x.stage === item.stage)), item];
  writeFileSync(file, JSON.stringify({ items: next }, null, 2) + '\n', 'utf-8');
}

// 標籤刻意簡短中性：實測時「熱量蛋白質：」曾被照抄成「熱量蛋白質為」
const LABELS: [keyof VisitInput, string][] = [
  ['course', '入院經過'], ['history', '病史'], ['previous', '前次紀錄'], ['events', '期間事件'],
  ['prescription', '營養處方'], ['records', '紀錄攝取'], ['labs', '相關檢驗'], ['orders', '營養相關醫囑與用藥'],
  ['metrics', '評估數值'], ['dietRecall', '飲食回顧'], ['target', '建議目標'],
  ['draft', '訪視前草稿'], ['seen', '營養師訪視所見'], ['advice', '營養師建議'],
];

export function formatInput(i: VisitInput): string {
  const head = `類型：${i.type}｜日期：${i.date}｜單位：${i.unit}${i.route ? `｜途徑：${i.route}` : ''}`;
  const lines = LABELS.filter(([k]) => typeof i[k] === 'string' && (i[k] as string).trim())
    .map(([k, l]) => `${l}：${(i[k] as string).trim()}`);
  return [head, ...lines].join('\n');
}

const BASE_RULES = `你是醫院營養師，替同仁撰寫「營養師訪視紀錄」，以繁體中文書寫。

【結構】依序：開頭（日期 單位訪視／追蹤，）→ 入院經過（首次或再轉入才寫）→ 期間變化（追蹤才寫，事件要帶日期）→ 營養途徑與處方 → 攝取與耐受 → 評估（有資料才寫）→ 建議與衛教（有資料才寫）→ 結語（續觀／續追…／預轉出…）。
首次訪視分兩段：第一段入院經過，第二段營養現況。追蹤寫一段。

【規則】
1. 只用輸入裡的資料。沒有的資料寫 [待補]，不得推測數字、日期、配方、檢驗或處置。
2. 攝取資訊前要寫來源：紀錄寫「依紀錄顯示」或「由記錄知」；只有在「營養師訪視所見」裡出現時，才可以寫「主護表示」「家屬表示」「看護代訴」「病人表示」。
3. 營養師沒有提供建議時，不要自行提出建議或衛教。
4. 輸入的欄位名稱不要寫進紀錄。首次訪視寫「訪視」，不寫「首次訪視」。
5. 不用條列、小標題、粗體、Markdown。縮寫照臨床習慣（NG、NPO、PPN、CXR、SpO2…），醫囑照原文。
6. 模仿範例的語氣、長度與句型。只輸出紀錄本文，不要任何說明。`;

const STAGE_RULES: Record<Stage, string> = {
  draft: `【本次任務：訪視前草稿】
營養師還沒去看病人。只寫輸入中的紀錄資料；不寫任何口述（主護表示、家屬表示…），不寫建議與衛教，也不寫結語（續觀、續追…）。
寫到紀錄資料為止，以「。」結束。`,
  merge: `【本次任務：訪視後補充段】
營養師訪視完了。「訪視前草稿」會原封不動保留，你只寫要接在草稿最後面的補充段。
- 不要重複草稿已有的內容，也不要改寫草稿。
- 依序寫：訪視所見 → 飲食回顧與建議目標（有才寫）→ 營養師建議（有才寫）→ 結語（續觀／續追…）。
- 訪視所見裡的口述依來源寫成「主護表示」「家屬表示」「病人表示」等；訪視所見沒寫是誰說的，就不要自己指定來源。
- 營養師建議照原意寫入，不增加、不刪減。
- 「飲食回顧」「建議目標」簡短帶到即可（例：目前攝取約1245大卡，建議1600大卡），不要逐項列出。
- 只輸出補充段本文，開頭不要加標點。`,
};

let cache: { file: string; mtime: number; list: Example[] } | null = null;
function loadExamples(file: string): Example[] {
  if (!existsSync(file)) return [];
  const mtime = statSync(file).mtimeMs; // 改了範例檔不必重開 dev server
  if (cache && cache.file === file && cache.mtime === mtime) return cache.list;
  const list = (JSON.parse(readFileSync(file, 'utf-8')) as { examples: Example[] }).examples;
  cache = { file, mtime, list };
  return list;
}

/** 撰寫規範 §10.2：類型與途徑相同者優先，取 3 筆 */
export function pickExamples(all: Example[], input: VisitInput, n = 3): Example[] {
  const score = (e: Example) => (e.input.type === input.type ? 2 : 0) + (e.input.route === input.route ? 2 : 0);
  return all.map((e, i) => ({ e, i, s: score(e) })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, n).map((x) => x.e);
}

/** 範例檔（院方原文）的草稿結尾帶「[待訪視補充]」；現行流程不用這個標記，送進模型前去掉，句尾補「。」 */
export function stripPending(s: string): string {
  const t = s.replace(/\[待訪視補充\]/g, '').replace(/[，,、；;。\s]+$/, '');
  return t ? `${t}。` : '';
}

/** 整合階段只產生「補充段」，由前端接在草稿後面（site.template.html joinTail）；草稿一個字都不經過模型。
 *  只給草稿（當上下文，避免重複）與營養師輸入，不給 HIS 原始欄位：2026-11-24 實測整段重寫時，
 *  原始欄位會讓模型把營養師在草稿改的數字改回去；整段重寫在保住修改後又只是照抄草稿，故改為只寫補充段。
 *  前端 checkNote 用同一組欄位比對（site.template.html MERGE_KEYS） */
export const MERGE_KEYS = ['type', 'date', 'unit', 'route', 'draft', 'seen', 'advice', 'dietRecall', 'target'] as const;
export const mergeView = (i: VisitInput): VisitInput =>
  Object.fromEntries(MERGE_KEYS.filter((k) => i[k] !== undefined).map((k) => [k, i[k]])) as unknown as VisitInput;

export function buildMessages(stage: Stage, input: VisitInput, examples: Example[]) {
  const msgs: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
    { role: 'system', content: `${BASE_RULES}\n\n${STAGE_RULES[stage]}` },
  ];
  for (const ex of pickExamples(examples, input)) {
    const draft = stripPending(ex.draft);
    if (stage === 'draft') {
      msgs.push({ role: 'user', content: formatInput(ex.input) }, { role: 'assistant', content: draft });
    } else {
      msgs.push({ role: 'user', content: formatInput(mergeView({ ...ex.input, draft, ...ex.visit })) },
        { role: 'assistant', content: ex.tail });
    }
  }
  msgs.push({ role: 'user', content: formatInput(stage === 'merge' ? mergeView(input) : input) });
  return msgs;
}

function readBody(req: IncomingMessage, limit = 200_000): Promise<string> {
  return new Promise((ok, fail) => {
    let size = 0; const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => { size += c.length; if (size > limit) { fail(new Error('BODY_TOO_LARGE')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => ok(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', fail);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

/** POST {stage, input} → text/plain 串流（只有模型產生的文字） */
export async function handleVisitNote(req: IncomingMessage, res: ServerResponse, cfg: LlmConfig | null) {
  if (req.method !== 'POST') return sendJson(res, 405, { error: 'METHOD_NOT_ALLOWED' });
  if (!cfg) return sendJson(res, 503, { error: 'LLM_NOT_CONFIGURED', message: '未設定 LLM_BASE_URL' });

  let stage: Stage, input: VisitInput, recordCase: string | null;
  try {
    const body = JSON.parse(await readBody(req));
    stage = body.stage; input = body.input;
    recordCase = cfg.replayFile && typeof body.record?.case === 'string' ? body.record.case : null;
    if ((stage !== 'draft' && stage !== 'merge') || !input?.type || !input?.date || !input?.unit) throw new Error();
  } catch {
    return sendJson(res, 400, { error: 'INVALID_PARAMETER' });
  }

  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 180_000);
  res.on('close', () => ac.abort()); // 使用者離開或重新產生時，不讓 GB10 白跑

  let upstream: Response, model: string;
  try {
    model = await resolveModel(cfg);
    upstream = await fetch(`${cfg.baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      signal: ac.signal,
      headers: { 'Content-Type': 'application/json', ...authHeaders(cfg) },
      body: JSON.stringify({
        model, stream: true, temperature: 0.3, max_tokens: 600,
        messages: buildMessages(stage, input, loadExamples(cfg.examplesFile)),
      }),
    });
  } catch (e) {
    clearTimeout(timer);
    return sendJson(res, 502, { error: 'LLM_UNREACHABLE', message: String((e as Error).message) });
  }
  if (!upstream.ok || !upstream.body) {
    clearTimeout(timer);
    return sendJson(res, 502, { error: 'LLM_ERROR', status: upstream.status, message: (await upstream.text().catch(() => '')).slice(0, 500) });
  }

  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('X-LLM-Model', model);
  const reader = upstream.body.getReader();
  const dec = new TextDecoder();
  let buf = '', text = '', finished = false;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl: number;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') continue;
        try {
          const delta = JSON.parse(data).choices?.[0]?.delta?.content;
          if (delta) { res.write(delta); text += delta; }
        } catch { /* 不完整的行，略過 */ }
      }
    }
    finished = !ac.signal.aborted;
  } catch { /* 中途中斷：已送出的文字照樣交給前端 */ } finally {
    clearTimeout(timer);
    res.end();
  }
  // 只錄完整產生完的結果；中途中斷的不錄，免得示範時播出半截
  if (finished && recordCase && text.trim()) {
    try {
      saveReplay(cfg.replayFile!, { case: recordCase, stage, input, text: text.trim(), model, at: new Date().toISOString() });
      console.log(`[visit-note] 已錄製 ${recordCase}/${stage} → ${cfg.replayFile}（重跑 build.py 才會進 nutrition.html）`);
    } catch (e) { console.warn('[visit-note] 錄製失敗', e); }
  }
}
