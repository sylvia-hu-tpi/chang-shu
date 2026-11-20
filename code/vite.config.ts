import { defineConfig, type Plugin } from 'vite';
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

export default defineConfig({
  base: BASE,
  plugins: [react(), nutritionPage()],
});
