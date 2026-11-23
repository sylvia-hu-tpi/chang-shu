import { defineConfig, loadEnv, type Plugin } from 'vite';
import { handleVisitNote, type LlmConfig } from './llm/visitNote';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const BASE = '/Chang-Shu-H/';

// 營養照護紀錄頁是獨立的單檔頁面（由 demo/nutrition-pipeline/build.py 產生到 site/nutrition.html），
// 不在 Vite 的模組圖裡。沒有這個外掛時：
//   - npm run dev：/nutrition.html 會被 SPA fallback 吃掉，導覽列點了只看到衛教中心首頁
//   - npm run build：dist/ 沒有 nutrition.html（原本只有 CI 部署時才複製）
// 這裡讓 dev 伺服器直接提供該檔，build 時也輸出到 dist/。
function nutritionPage(): Plugin {
  const file = resolve(__dirname, 'site/nutrition.html');
  return {
    name: 'serve-nutrition-page',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        if (path === `${BASE}nutrition.html`) {
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(readFileSync(file));
          return;
        }
        next();
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'nutrition.html', source: readFileSync(file) });
    },
  };
}

// 營養師訪視紀錄 AI：POST /Chang-Shu-H/api/visit-note 轉送到內網 vLLM（GB10）。
// 只在 dev／preview 伺服器存在；GitHub Pages 沒有這支端點，頁面會退回模擬內容。
// 設定見 code/.env（LLM_BASE_URL、LLM_API_KEY；LLM_MODEL、LLM_EXAMPLES_FILE、LLM_RECORD 選填）。
// LLM_MODEL 不填就自動用 GB10 目前載入的模型（GET /v1/models）。
// LLM_RECORD=1 時，用 nutrition.html?record=1 跑一次示範流程，模型輸出會存到 REPLAY_FILE，
// 再跑 demo/nutrition-pipeline/build.py 寫進 nutrition.html，GitHub Pages 的示範模式就會播這份預錄。
// 預錄檔放在 demo/（不進 repo）；build.py 檢查只含虛構個案後才寫進公開的 nutrition.html
const REPLAY_FILE = resolve(__dirname, 'demo/nutrition-pipeline/visit-note-replay.json');
function visitNoteApi(env: Record<string, string>): Plugin {
  const cfg: LlmConfig | null = env.LLM_BASE_URL
    ? {
        baseUrl: env.LLM_BASE_URL,
        model: env.LLM_MODEL || undefined,
        apiKey: env.LLM_API_KEY || undefined,
        // 範例取自院方個案原文，放在 code/ 之外（docs/），不隨公開 repo 發布
        examplesFile: resolve(__dirname, env.LLM_EXAMPLES_FILE || '../docs/營養師訪視紀錄範例.json'),
        replayFile: env.LLM_RECORD === '1' ? REPLAY_FILE : undefined,
      }
    : null;
  const mount = (mw: { use: (path: string, fn: (req: any, res: any) => void) => void }) =>
    mw.use(`${BASE}api/visit-note`, (req, res) => { void handleVisitNote(req, res, cfg); });
  return {
    name: 'visit-note-api',
    configureServer(server) { mount(server.middlewares); },
    configurePreviewServer(server) { mount(server.middlewares); },
  };
}

export default defineConfig(({ mode }) => ({
  base: BASE,
  plugins: [react(), nutritionPage(), visitNoteApi(loadEnv(mode, __dirname, ''))],
}));
