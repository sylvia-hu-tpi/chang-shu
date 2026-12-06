#!/usr/bin/env node
// Render index.html to the detailed PDF with headless Edge via puppeteer-core.
// Usage:  node render.js [--out <pdf path>] [--edge <msedge.exe path>]
// 先跑 build.js 產生 index.html（render.ps1 會依序執行兩者）。
// 頁首、頁尾與頁碼用 page.pdf 的 displayHeaderFooter；目錄頁碼以兩階段產生：
//   第 1 次輸出 PDF → 讀取 Chromium 為目錄連結寫入的具名目的地（named destinations）得到各標題頁碼
//   → 填入目錄 → 第 2 次輸出；若頁碼仍有變動再重做一次（最多 3 次）。讀不到目的地時目錄只留連結。
// 封面不顯示頁首頁尾：內文（目錄起）與封面分開輸出，再用 pdf-lib 把封面插到內文 PDF 的第 1 頁之前。
//   頁尾頁碼與目錄頁碼都從目錄頁起算為第 1 頁（封面不編頁碼），「共 N 頁」也不含封面。
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const puppeteer = require('puppeteer-core');
const { PDFDocument, PDFName, PDFDict, PDFArray, PDFRef } = require('pdf-lib');

const HERE = __dirname;
function arg(name) { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; }
const HTML = path.join(HERE, 'index.html');
const OUT = path.resolve(arg('--out') || path.join(HERE, '..', 'HIS\u4ecb\u63a5API\u898f\u683c_\u8a73\u7d30\u7248.pdf')); // HIS介接API規格_詳細版.pdf
const EDGE = arg('--edge') || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const FONT = `font-family:'Microsoft JhengHei','Noto Sans TC',sans-serif;`;
function headerTemplate(title) {
  return `<div style="${FONT}font-size:7.5pt;color:#5A6572;width:100%;padding:0 14mm;margin-top:5mm;display:flex;justify-content:space-between;-webkit-print-color-adjust:exact;">
  <span style="color:#1F3D62;font-weight:700;">${title}</span></div>`;
}
const footerTemplate = `<div style="${FONT}font-size:7.5pt;color:#5A6572;width:100%;padding:0 14mm;margin-bottom:6mm;display:flex;justify-content:space-between;">
  <span>彰秀智慧衛教與營養照護平台</span><span>第 <span class="pageNumber"></span> 頁／共 <span class="totalPages"></span> 頁</span></div>`;

const escHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// 讀 PDF 的具名目的地：catalog /Dests 字典或 /Names /Dests 名稱樹 → { name: pageNumber(1-based) }
async function readDestinations(bytes) {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const ctx = doc.context;
  const pageIndex = new Map(doc.getPages().map((p, i) => [p.ref.toString(), i + 1]));
  const result = {};
  const put = (name, val) => {
    let v = val instanceof PDFRef ? ctx.lookup(val) : val;
    if (v instanceof PDFDict) v = v.lookup(PDFName.of('D'));
    if (!(v instanceof PDFArray) || v.size() < 1) return;
    const pg = v.get(0);
    const n = pg instanceof PDFRef ? pageIndex.get(pg.toString()) : null;
    if (n) result[name] = n;
  };
  const cat = doc.catalog;
  const dests = cat.lookup(PDFName.of('Dests'));
  if (dests instanceof PDFDict) for (const [k, v] of dests.entries()) put(k.decodeText(), v);
  const names = cat.lookup(PDFName.of('Names'));
  const tree = names instanceof PDFDict ? names.lookup(PDFName.of('Dests')) : null;
  const walk = (node) => {
    if (!(node instanceof PDFDict)) return;
    const arr = node.lookup(PDFName.of('Names'));
    if (arr instanceof PDFArray) for (let i = 0; i + 1 < arr.size(); i += 2) put(arr.lookup(i).decodeText(), arr.get(i + 1));
    const kids = node.lookup(PDFName.of('Kids'));
    if (kids instanceof PDFArray) for (let i = 0; i < kids.size(); i++) walk(kids.lookup(i));
  };
  walk(tree);
  return { map: result, pages: doc.getPageCount() };
}

(async () => {
  if (!fs.existsSync(EDGE)) throw new Error(`Edge not found: ${EDGE}`);
  if (!fs.existsSync(HTML)) throw new Error(`index.html not found (run build.js first): ${HTML}`);

  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-pdf-'));
  const browser = await puppeteer.launch({
    executablePath: EDGE,
    headless: true,
    userDataDir: profile,
    args: ['--no-first-run', '--no-default-browser-check', '--disable-gpu', '--disable-extensions'],
  });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(HTML).href, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({ content: [
      'html[data-mode="rest"] .cover{display:none !important}',
      'html[data-mode="cover"] .toc, html[data-mode="cover"] main.doc{display:none !important}',
    ].join(' ') });
    const setMode = (m) => page.evaluate((v) => { if (v) document.documentElement.dataset.mode = v; else delete document.documentElement.dataset.mode; }, m);
    await setMode('rest');
    const meta = await page.evaluate(() => ({
      title: document.title,
      version: (document.querySelector('meta[name="doc-version"]') || {}).content || '',
      date: (document.querySelector('meta[name="doc-date"]') || {}).content || '',
      ids: [...document.querySelectorAll('.toc .pg[data-for]')].map((e) => e.dataset.for),
    }));
    const pdfOpts = {
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: headerTemplate(escHtml(meta.title)),
      footerTemplate,
      tagged: true,
      outline: true,
    };

    let bytes = await page.pdf(pdfOpts);
    let prev = null; let ok = false;
    for (let pass = 1; pass <= 3; pass++) {
      const { map } = await readDestinations(bytes);
      const found = meta.ids.filter((id) => map[id]).length;
      if (!found) { console.warn('注意：PDF 中讀不到具名目的地，目錄不加頁碼（連結仍可點擊）'); break; }
      if (found < meta.ids.length) console.warn(`注意：目錄 ${meta.ids.length} 項中有 ${meta.ids.length - found} 項找不到頁碼：${meta.ids.filter((id) => !map[id]).join(', ')}`);
      const key = JSON.stringify(meta.ids.map((id) => map[id] || 0));
      if (key === prev) { ok = true; break; }
      prev = key;
      await page.evaluate((m) => {
        for (const el of document.querySelectorAll('.toc .pg[data-for]')) el.textContent = m[el.dataset.for] ? String(m[el.dataset.for]) : '';
      }, map);
      bytes = await page.pdf(pdfOpts);
      console.log(`目錄頁碼第 ${pass} 輪已填入（${found}/${meta.ids.length} 項）`);
    }
    if (prev && !ok) console.warn('注意：目錄頁碼經 3 輪仍未穩定，請人工核對');

    // 封面：不含頁首頁尾，單獨輸出 1 頁後插到最前面（保留內文 PDF 的目的地、書籤與連結）
    try {
      await setMode('cover');
      const coverBytes = await page.pdf({ printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false, pageRanges: '1' });
      const restDoc = await PDFDocument.load(bytes, { updateMetadata: false });
      const coverDoc = await PDFDocument.load(coverBytes);
      const [coverPage] = await restDoc.copyPages(coverDoc, [0]);
      restDoc.insertPage(0, coverPage);
      bytes = await restDoc.save();
    } catch (e) {
      console.warn('注意：封面合併失敗，改為整份一起輸出（封面會有頁首頁尾、頁碼從封面起算）：' + e.message);
      await setMode(null);
      bytes = await page.pdf(pdfOpts);
    }

    fs.writeFileSync(OUT, bytes);
    const { pages } = await readDestinations(bytes).catch(() => ({ pages: '?' }));
    console.log(`PDF written: ${OUT} (${bytes.length} bytes, ${pages} pages)`);
  } finally {
    await browser.close();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  }
})().catch((e) => { console.error(e); process.exit(1); });
