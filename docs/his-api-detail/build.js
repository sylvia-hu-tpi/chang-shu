#!/usr/bin/env node
// Build docs/his-api-detail/index.html from docs/HIS介接API規格_v2.md.
// Usage:  node build.js [path/to/spec.md]
// 忠實轉檔：V2 文字一字不改，只加視覺樣式（色帶標題、chip、膠囊、提示卡）。
// 封面標題、版本日期列、附件說明、目錄、API 標題旁的 chip 為本腳本加上的版面元素（HTML 中標 x-added）。
'use strict';

const fs = require('fs');
const path = require('path');
const MarkdownIt = require('markdown-it');

const HERE = __dirname;
const SRC = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(HERE, '..', 'HIS介接API規格_v2.md'); // HIS介接API規格_v2.md
const OUT = path.join(HERE, 'index.html');
const TEMPLATE = path.join(HERE, 'template', 'template.html');
const CSS = path.join(HERE, 'template', 'style.css');

const TITLE = 'HIS 介接 API 規格（詳細版）';
// 簡明版稱本文件為「詳細規格」（附件）；用語與簡明版一致。
const ANNEX = '本文件為簡明版之附件';

// 使用情境 chip：V2 總覽表沒有這一欄，沿用簡明版 his-api-brief/index.html 的標示。
const USAGE = {
  'HIS-01': ['ipd', 'opd', 'ec'], 'HIS-02': ['ipd', 'opd', 'ec'], 'HIS-03': ['ipd', 'opd', 'ec'],
  'HIS-04': ['ipd'], 'HIS-05': ['ipd', 'opd', 'ec'], 'HIS-06': ['ipd', 'opd'], 'HIS-07': ['ipd'],
  'HIS-08': ['ipd'], 'HIS-09': ['ipd', 'opd'], 'HIS-10': ['ipd'], 'HIS-11': ['ipd'],
  'HIS-12': ['all'], 'HIS-13': ['all'], 'HIS-14': ['ec'], 'HIS-15': ['ipd', 'opd'], 'HIS-16': ['opd'],
};
const USAGE_LABEL = { ipd: '住院', opd: '門診', ec: '衛教', all: '共用' };
// PLT 的呼叫者：V2 4.1 總覽表「呼叫者」欄的簡稱（同簡明版）。
const PLT_CALLER = {
  'PLT-01': 'HIS 後端', 'PLT-02': 'HIS 後端',
  'PLT-03': 'HIS 使用者的瀏覽器', 'PLT-04': '病人手機（經院方對外入口）',
};

const md = new MarkdownIt({ html: false, linkify: false, typographer: false, breaks: true });
const esc = md.utils.escapeHtml;
const Token = md.parse('x', {})[0].constructor; // markdown-it 的 Token 類別
const markQ = (html) => html.replace(/❓/g, '<span class="q">❓</span>');

// ---------- 1. 讀檔與前處理 ----------
const raw = fs.readFileSync(SRC, 'utf8').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
const warnings = [];

// 與 markdown-it 相同的切格規則（未跳脫的 | 才分隔，含 code span 內）
function splitCells(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = []; let cur = ''; let bs = 0;
  for (const ch of s) {
    if (ch === '|' && bs % 2 === 0) { cells.push(cur); cur = ''; } else cur += ch;
    bs = ch === '\\' ? bs + 1 : 0;
  }
  cells.push(cur);
  return cells;
}

// 表格中有列的欄數多於表頭時，markdown-it 會丟掉多出的格子（例如 V2 5.3 的 learningAssessment 值域表）。
// 為了不漏字，補空白表頭欄，讓所有格子都保留。
function padTables(text) {
  const lines = text.split('\n');
  const delim = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
  let inFence = false;
  for (let i = 0; i < lines.length - 1; i++) {
    if (/^\s*(```|~~~)/.test(lines[i])) { inFence = !inFence; continue; }
    if (inFence) continue;
    if (!lines[i].trim().startsWith('|') || !delim.test(lines[i + 1])) continue;
    const headN = splitCells(lines[i]).length;
    let maxN = headN; let j = i + 2; const wide = [];
    while (j < lines.length && lines[j].trim().startsWith('|')) {
      const n = splitCells(lines[j]).length;
      if (n > headN) wide.push(j + 1);
      maxN = Math.max(maxN, n); j++;
    }
    if (maxN > headN) {
      const d = maxN - headN;
      lines[i] = lines[i].replace(/\s*$/, '') + ' |'.repeat(d);
      lines[i + 1] = lines[i + 1].replace(/\s*$/, '') + '---|'.repeat(d);
      warnings.push(`表格（第 ${i + 1} 行起）有 ${wide.length} 列欄數多於表頭（第 ${wide.join('、')} 行），已補 ${d} 個空白表頭欄以保留全部文字`);
    }
    i = j - 1;
  }
  return lines.join('\n');
}
const src = padTables(raw);

// 版本與日期：取自 V2 開頭「版本：v2 草案（2026-12-03）」
let VERSION = 'v2', DATE = new Date().toISOString().slice(0, 10);
{
  const m = /版本：\s*([^（\n]+?)\s*（(\d{4}-\d{2}-\d{2})）/.exec(src);
  if (m) { VERSION = m[1].trim(); DATE = m[2]; } else warnings.push('找不到「版本：…（YYYY-MM-DD）」，封面版本日期改用預設值');
}

// ---------- 2. 解析 ----------
const env = {};
let tokens = md.parse(src, env);

// 封面：V2 的 H1 與緊接的引言移到封面，不重複放在內文。
// 依使用者裁決，封面刻意省略：H1 結尾的版本括號（例「（v2 草案）」）、引言中的「版本：」「讀者：」兩行。
// 省略的文字記在 OMITTED，自檢時扣除並列出字數。
const OMITTED = [];
const OMIT_FRONT_LINE = /^>\s*(版本|讀者)：/;
let SOURCE_H1 = '', FRONT_NOTE = '';
if (tokens[0] && tokens[0].type === 'heading_open' && tokens[0].tag === 'h1') {
  const h1 = tokens[1];
  const suffix = /\s*（[^（）]*）\s*$/.exec(h1.content);
  if (suffix && h1.children.length === 1 && h1.children[0].type === 'text') {
    OMITTED.push(suffix[0].trim());
    SOURCE_H1 = markQ(esc(h1.content.slice(0, suffix.index)));
  } else {
    SOURCE_H1 = markQ(md.renderer.renderInline(h1.children, md.options, env));
    warnings.push('H1 結尾沒有可省略的版本括號，封面照原文顯示');
  }
  let cut = 3;
  if (tokens[3] && tokens[3].type === 'blockquote_open') {
    let depth = 0, k = 3;
    for (; k < tokens.length; k++) {
      if (tokens[k].type === 'blockquote_open') depth++;
      if (tokens[k].type === 'blockquote_close' && --depth === 0) break;
    }
    const [from, to] = tokens[3].map;
    const kept = [];
    for (const line of src.split('\n').slice(from, to)) {
      if (OMIT_FRONT_LINE.test(line)) OMITTED.push(line.replace(/^>\s*/, ''));
      else kept.push(line);
    }
    FRONT_NOTE = markQ(md.render(kept.join('\n')));
    cut = k + 1;
  }
  tokens = tokens.slice(cut);
} else warnings.push('V2 第一個區塊不是 H1，封面未放原標題');

// 從總覽表取「範圍」（HIS-xx）
const scopeOf = {};
for (let i = 0; i < tokens.length; i++) {
  if (tokens[i].type !== 'table_open') continue;
  const rows = []; let row = null;
  for (let k = i + 1; k < tokens.length && tokens[k].type !== 'table_close'; k++) {
    const t = tokens[k];
    if (t.type === 'tr_open') row = [];
    else if (t.type === 'inline' && row) row.push(t.content.trim());
    else if (t.type === 'tr_close') { rows.push(row); row = null; }
  }
  if (!rows.length) continue;
  const hdr = rows[0];
  const iId = hdr.indexOf('編號'), iScope = hdr.indexOf('範圍');
  if (iId < 0 || iScope < 0) continue;
  for (const r of rows.slice(1)) if (/^HIS-\d+$/.test(r[iId])) scopeOf[r[iId]] = r[iScope];
}

// ---------- 3. 標記：標題 id、API 色帶、提示卡、標籤段落、表格欄寬 ----------
const toc = [];
const usedIds = new Set();
let autoId = 0;
function slug(text) {
  let id;
  const api = /^(HIS|PLT)-(\d+)/.exec(text);
  const num = /^(\d+(?:\.\d+)*)\.?\s/.exec(text);
  if (api) id = `${api[1].toLowerCase()}-${api[2]}`;
  else if (num) id = 'sec-' + num[1].replace(/\./g, '-');
  else id = 'h-' + (++autoId);
  let u = id, n = 2;
  while (usedIds.has(u)) u = `${id}-${n++}`;
  usedIds.add(u);
  return u;
}
function html(content) { const t = new Token('html_inline', '', 0); t.content = content; return t; }
function text(content) { const t = new Token('text', '', 0); t.content = content; return t; }

function colClass(h) {
  h = h.replace(/`/g, '').trim();
  if (h === '型別') return 'c-type';
  if (h === '必填') return 'c-req';
  if (h === 'HTTP') return 'c-http';
  if (['範圍', '誰開發', '章節'].includes(h)) return 'c-short';
  if (h === '編號' || h === 'v4 編號') return 'c-id';
  if (['欄位', 'code', '代碼', '標準代碼', '鍵', 'foodGroup', 'codeSets 值', 'status', 'clinicType', '名詞', '項目', '題目'].includes(h)) return 'c-key';
  return '';
}

for (let i = 0; i < tokens.length; i++) {
  const t = tokens[i];

  if (t.type === 'heading_open' && (t.tag === 'h2' || t.tag === 'h3')) {
    const inline = tokens[i + 1];
    const id = slug(inline.content);
    t.attrSet('id', id);
    const m = t.tag === 'h3' && /^((?:HIS|PLT)-\d+)\s+/.exec(inline.content);
    if (m && inline.children[0] && inline.children[0].type === 'text' && inline.children[0].content.startsWith(m[0])) {
      const apiId = m[1];
      const kind = apiId.startsWith('PLT') ? 'plt' : 'his';
      const first = inline.children[0];
      const rest = first.content.slice(apiId.length); // 保留原本的空白
      const tail = inline.children.slice(1);
      toc.push({ level: 3, id, api: apiId, kind,
        html: `<span class="id">${esc(apiId)}</span>${markQ(esc(rest.trimStart()))}${markQ(md.renderer.renderInline(tail, md.options, env))}` });
      let chips = '';
      if (kind === 'his') {
        if (scopeOf[apiId]) chips += `<span class="scope">範圍：${esc(scopeOf[apiId])}</span>`;
        else warnings.push(`${apiId} 在 3.1 總覽表找不到「範圍」`);
        for (const u of USAGE[apiId] || []) chips += `<span class="chip u-${u}">${USAGE_LABEL[u]}</span>`;
        if (!USAGE[apiId]) warnings.push(`${apiId} 沒有使用情境設定（build.js 的 USAGE）`);
      } else if (PLT_CALLER[apiId]) {
        chips += `<span class="scope">呼叫者：${esc(PLT_CALLER[apiId])}</span>`;
      }
      t.attrJoin('class', 'api-h');
      t.meta = { api: apiId, kind };
      inline.children = [
        html('<span class="id">'), text(apiId), html('</span><span class="nm">'),
        text(rest), ...tail,
        html(`</span><span class="sp"></span><!--x--><span class="chips x-added">${chips}</span><!--/x-->`),
      ];
    } else {
      toc.push({ level: t.tag === 'h2' ? 2 : 3, id,
        html: markQ(md.renderer.renderInline(inline.children, md.options, env)) });
    }
  }

  if (t.type === 'blockquote_open') {
    let depth = 0, ask = false, len = 0, items = 0;
    for (let k = i; k < tokens.length; k++) {
      if (tokens[k].type === 'blockquote_open') depth++;
      if (tokens[k].type === 'blockquote_close' && --depth === 0) break;
      if (tokens[k].type === 'inline') { len += tokens[k].content.length; if (tokens[k].content.includes('❓')) ask = true; }
      if (tokens[k].type === 'list_item_open') items++;
    }
    // 短卡不拆分；長卡（約 6 行以上）允許跨頁
    t.attrJoin('class', (ask ? 'note ask' : 'note') + (len > 360 || items > 3 ? ' long' : ''));
  }

  if (t.type === 'paragraph_open') {
    const inl = tokens[i + 1];
    const ch = (inl.children || []).filter((c) => !(c.type === 'text' && c.content === '')); // markdown-it 在粗體前後留空 text token
    if (/^\*\*[^\n]*\*\*$/.test(inl.content) && ch.length && ch[0].type === 'strong_open' && ch[ch.length - 1].type === 'strong_close'
        && ch.filter((c) => c.type === 'strong_open').length === 1) {
      t.attrJoin('class', 'lbl');
    }
    if (/^\*[^*\n]+\*$/.test(inl.content) && i + 3 >= tokens.length - 1) t.attrJoin('class', 'doc-end');
  }

  if (t.type === 'table_open') {
    const classes = []; let col = 0; let inHead = false;
    for (let k = i + 1; k < tokens.length && tokens[k].type !== 'table_close'; k++) {
      const x = tokens[k];
      if (x.type === 'thead_open') inHead = true;
      if (x.type === 'thead_close') inHead = false;
      if (x.type === 'tr_open') col = 0;
      if (x.type === 'th_open' && inHead) { classes[col] = colClass(tokens[k + 1].content); if (classes[col]) x.attrJoin('class', classes[col]); col++; }
      if (x.type === 'td_open') { const c = classes[col]; if (c) x.attrJoin('class', c); col++; }
    }
  }
}

// 引導段落黏住後面的表格／JSON：Chromium 對「段落接表格」的 break-after: avoid 無效，改用結構處理。
//   引導段落＝粗體標籤段落（p.lbl）、以「：」結尾的短段落，或以粗體開頭的短段落，且緊接表格或程式碼區塊。
//   短表格（≤ KEEP_ROWS 列）／短程式碼（≤ KEEP_LINES 行）：段落＋區塊包進 div.keep，整組不拆頁。
//   長的：包進 div.keep-head，引導段落帶一段透明的下方留白（約表頭＋前 3 列高度）並以負邊距抵銷，
//         段落本身不拆頁，所以頁底剩餘空間不足時，段落會和表格開頭一起移到下一頁；表格其餘部分照常跨頁。
const KEEP_ROWS = 12, KEEP_LINES = 24;
const keepStats = { keep: 0, head: 0 };
{
  const out = [];
  const block = (content) => { const b = new Token('html_block', '', 0); b.content = content; return b; };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const next = tokens[i + 3];
    if (t.type === 'paragraph_open' && !t.hidden && next && next.level === t.level && (next.type === 'table_open' || next.type === 'fence')) {
      const content = tokens[i + 1].content.trim();
      const isLead = (t.attrGet('class') || '').includes('lbl')
        || (content.length <= 80 && (/[：:]$/.test(content) || content.startsWith('**')));
      if (isLead) {
        let end = i + 3, short;
        if (next.type === 'fence') {
          short = next.content.split('\n').length <= KEEP_LINES;
        } else {
          let rows = 0, inBody = false;
          for (end = i + 4; tokens[end].type !== 'table_close'; end++) {
            if (tokens[end].type === 'tbody_open') inBody = true;
            if (tokens[end].type === 'tr_open' && inBody) rows++;
          }
          short = rows <= KEEP_ROWS;
        }
        if (!short) t.attrJoin('class', 'keep-lead');
        out.push(block(`<div class="${short ? 'keep' : 'keep-head'}">\n`));
        for (let k = i; k <= end; k++) out.push(tokens[k]);
        out.push(block('</div>\n'));
        keepStats[short ? 'keep' : 'head']++;
        i = end;
        continue;
      }
    }
    out.push(t);
  }
  tokens = out;
}

// API 區段包成 <section class="api">，到下一個 h2／h3 為止
{
  const out = []; let open = false;
  const block = (content) => { const b = new Token('html_block', '', 0); b.content = content; return b; };
  for (const t of tokens) {
    if (t.type === 'heading_open' && (t.tag === 'h2' || t.tag === 'h3')) {
      if (open) { out.push(block('</section>\n')); open = false; }
      if (t.meta && t.meta.api) { out.push(block(`<section class="api ${t.meta.kind}">\n`)); open = true; }
    }
    out.push(t);
  }
  if (open) out.push(block('</section>\n'));
  tokens = out;
}

// ---------- 4. 輸出規則 ----------
md.renderer.rules.text = (tk, idx) => markQ(esc(tk[idx].content));
md.renderer.rules.code_inline = (tk, idx) => {
  const c = tk[idx].content;
  const m = /^(GET|POST|PUT|PATCH|DELETE) (\/.*)$/.exec(c);
  if (m) return `<code class="mp mp-${m[1].toLowerCase()}"><span class="m">${m[1]}</span> <span class="p">${esc(m[2])}</span></code>`;
  return `<code>${markQ(esc(c))}</code>`;
};

// 圖片：以 V2 所在目錄解析相對路徑。SVG 直接嵌入（HTML 與 PDF 不依賴外部檔案），
// 嵌入內容以 <!--x--> 標記，忠實度自檢時扣除；替代文字作為圖說輸出，與原文字數一致。
md.renderer.rules.image = (tk, idx) => {
  const t = tk[idx];
  const src = t.attrGet('src') || '';
  const alt = t.children ? md.renderer.renderInlineAsText(t.children, md.options, env) : t.content;
  const file = path.resolve(path.dirname(SRC), decodeURIComponent(src));
  if (!/\.svg$/i.test(file) || !fs.existsSync(file)) {
    warnings.push(`圖片無法嵌入（只支援存在的 SVG）：${src}`);
    return `<img src="${esc(src)}" alt="${esc(alt)}">`;
  }
  const svg = fs.readFileSync(file, 'utf8')
    .replace(/<\?xml[^>]*>\s*/, '')
    .replace(/<svg\b([^>]*?)\s(?:width|height)="[^"]*"/g, '<svg$1')
    .replace(/<svg\b([^>]*?)\s(?:width|height)="[^"]*"/g, '<svg$1')
    .replace(/<svg\b/, '<svg role="img" aria-label="' + esc(alt) + '" style="width:100%;height:auto;display:block"');
  return `<span class="fig"><!--x-->${svg}<!--/x--><span class="fig-cap">${markQ(esc(alt))}</span></span>`;
};

const BODY = md.renderer.render(tokens, md.options, env);

const TOC = toc.map((e) => {
  const cls = e.level === 2 ? 'l2' : `l3${e.api ? ` api ${e.kind}` : ''}`;
  return `    <li class="${cls}"><a href="#${e.id}"><span class="t">${e.html}</span><span class="dots"></span><span class="pg" data-for="${e.id}"></span></a></li>`;
}).join('\n');

// ---------- 5. 忠實度自檢：V2 的中文字與 ❓ 逐字計數，必須與輸出內容（扣除加上的版面元素）相同 ----------
function counts(s) {
  const m = new Map();
  for (const ch of s) if (/[　-〿㐀-鿿豈-﫿＀-￯❓]/u.test(ch)) m.set(ch, (m.get(ch) || 0) + 1);
  return m;
}
{
  const outText = (SOURCE_H1 + FRONT_NOTE + BODY)
    .replace(/<!--x-->[\s\S]*?<!--\/x-->/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const omittedText = OMITTED.join('');
  const omittedN = [...counts(omittedText).values()].reduce((x, y) => x + y, 0);
  console.log(`封面刻意省略 ${OMITTED.length} 段、中文字 ${omittedN} 字（自檢時扣除）：${OMITTED.map((o) => `「${o}」`).join('')}`);
  const a = counts(raw), b = counts(outText + omittedText);
  const diffs = [];
  for (const k of new Set([...a.keys(), ...b.keys()])) if ((a.get(k) || 0) !== (b.get(k) || 0)) diffs.push(`${k}: 原文 ${a.get(k) || 0} / 輸出 ${b.get(k) || 0}`);
  if (diffs.length) warnings.push('忠實度自檢不符：' + diffs.slice(0, 30).join('；'));
  else console.log(`忠實度自檢通過：中文字與 ❓ 共 ${[...a.values()].reduce((x, y) => x + y, 0)} 字，逐字計數一致（❓ ${a.get('❓') || 0} 個）`);
}

// ---------- 6. 套模板 ----------
const fill = (tpl, map) => Object.keys(map).reduce((s, k) => s.split(`{{${k}}}`).join(map[k]), tpl);
const page = fill(fs.readFileSync(TEMPLATE, 'utf8'), {
  CSS: fs.readFileSync(CSS, 'utf8'),
  TITLE: esc(TITLE), VERSION: esc(VERSION), DATE: esc(DATE), ANNEX: esc(ANNEX),
  SOURCE_H1, FRONT_NOTE, TOC, BODY,
});
fs.writeFileSync(OUT, page, 'utf8');

console.log(`已產出 ${OUT}`);
console.log(`來源 ${SRC}；版本 ${VERSION}（${DATE}）；目錄 ${toc.length} 項；API 色帶 ${toc.filter((e) => e.api).length} 支`);
console.log(`引導段落黏住表格／JSON：整組不拆 ${keepStats.keep} 處、長區塊黏住開頭 ${keepStats.head} 處`);
for (const w of warnings) console.warn('注意：' + w);
if (warnings.some((w) => w.startsWith('忠實度自檢不符'))) process.exitCode = 2;
