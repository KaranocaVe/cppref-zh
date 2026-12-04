#!/usr/bin/env node
/**
 * Build pipeline for C++Ref 中文 (cppreference 2026.05 Chinese archive).
 *
 * Downloads (if needed) and parses all ~6,734 HTML pages from
 * `html-book-20260502.tar.xz` into:
 *   - public/data/pages/<ascii-safe-slug>.json (per-page semantic HTML + TOC + breadcrumbs)
 *   - public/data/search-index.json (compact full-site search index)
 *   - public/data/nav-menus.json (deduplicated context navigation menus)
 *   - public/data/analytics.json (real C++11..26 standard growth & compiler support metrics)
 *   - public/data/glossary.json (bilingual C++ terminology dictionary)
 *   - public/data/headers.json (structured C++ & C standard header catalog)
 *   - public/common/images/* (original SVG/PNG diagrams)
 */

import fs from 'node:fs/promises';
import fssync from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import * as cheerio from 'cheerio';
import { attachGlossaryLinks } from './glossary-links.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE_DIR = path.join(ROOT, '.cache', 'cppreference');
const DEFAULT_ARCHIVE_URL =
  process.env.CPPREF_ARCHIVE_URL ||
  'https://github.com/myfreeer/cppreference2mshelp/releases/download/2026.05/html-book-20260502.tar.xz';
const ARCHIVE_DATE = process.env.CPPREF_ARCHIVE_DATE || '2026-05-02';

const OUT_PUBLIC = path.join(ROOT, 'public');
const OUT_DATA = path.join(OUT_PUBLIC, 'data');
const OUT_PAGES = path.join(OUT_DATA, 'pages');
const OUT_IMAGES = path.join(OUT_PUBLIC, 'common', 'images');

const encoder = new TextEncoder();

function normalizeSlug(raw) {
  let s = String(raw || '').trim();
  const hashIdx = s.indexOf('#');
  if (hashIdx !== -1) s = s.slice(0, hashIdx);
  const queryIdx = s.indexOf('?');
  if (queryIdx !== -1) s = s.slice(0, queryIdx);
  try {
    s = decodeURIComponent(s);
  } catch {
    // keep as-is
  }
  s = s.replace(/^\/+/, '').replace(/\/+$/, '').replace(/\.html$/i, '');
  if (!s || s === 'index' || s === 'Main_Page') return 'cpp';
  return s;
}

function slugToAssetPath(slug) {
  const clean = normalizeSlug(slug);
  return (
    clean
      .split('/')
      .map((seg) =>
        seg.replace(/[^a-zA-Z0-9._-]/g, (ch) => {
          const bytes = encoder.encode(ch);
          let hex = '';
          for (let i = 0; i < bytes.length; i++) {
            hex += bytes[i].toString(16).padStart(2, '0');
          }
          return `_u${hex}_`;
        }),
      )
      .join('/') + '.json'
  );
}

function slugToRoute(slug, hash) {
  const clean = normalizeSlug(slug);
  const encoded = clean
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return hash ? `/doc/${encoded}#${hash}` : `/doc/${encoded}`;
}

async function ensureSourceReferenceDir() {
  if (process.env.CPPREF_SOURCE_DIR) {
    const refDir = path.join(process.env.CPPREF_SOURCE_DIR, 'reference');
    if (fssync.existsSync(refDir)) return refDir;
    if (fssync.existsSync(path.join(process.env.CPPREF_SOURCE_DIR, 'zh'))) {
      return process.env.CPPREF_SOURCE_DIR;
    }
  }

  const cachedRef = path.join(CACHE_DIR, 'reference');
  if (fssync.existsSync(path.join(cachedRef, 'zh'))) {
    return cachedRef;
  }

  await fs.mkdir(CACHE_DIR, { recursive: true });
  const archivePath = path.join(CACHE_DIR, 'html-book.tar.xz');
  if (!fssync.existsSync(archivePath)) {
    console.log(`[build-data] Downloading archive from ${DEFAULT_ARCHIVE_URL} ...`);
    execFileSync('curl', ['-fL', '--retry', '3', '-o', archivePath, DEFAULT_ARCHIVE_URL], {
      stdio: 'inherit',
    });
  }
  console.log('[build-data] Extracting archive ...');
  execFileSync('tar', ['-xJf', archivePath, '-C', CACHE_DIR], { stdio: 'inherit' });
  return cachedRef;
}

async function walkHtmlFiles(dir, baseDir = dir, out = []) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await walkHtmlFiles(full, baseDir, out);
    } else if (entry.isFile() && entry.name.endsWith('.html')) {
      out.push({
        fullPath: full,
        relPath: path.relative(baseDir, full).split(path.sep).join('/'),
      });
    }
  }
  return out;
}

async function copyDirRecursive(src, dst) {
  if (!fssync.existsSync(src)) return 0;
  await fs.mkdir(dst, { recursive: true });
  let count = 0;
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      count += await copyDirRecursive(s, d);
    } else if (entry.isFile()) {
      await fs.copyFile(s, d);
      count++;
    }
  }
  return count;
}

function resolveRelativeHref(currentRelDir, href) {
  if (!href) return null;
  if (href.startsWith('#')) return { hashOnly: href.slice(1) };
  if (/^(https?:|mailto:|javascript:|data:)/i.test(href)) return { external: href };

  const [rawPath, hashPart] = href.split('#');
  const hash = hashPart ? decodeSafe(hashPart) : undefined;
  if (!rawPath) return { hashOnly: hash || '' };

  // Resolve posix path relative to zh/
  const joined = path.posix.normalize(path.posix.join(currentRelDir || '.', rawPath));
  if (joined.startsWith('..')) {
    return { external: `https://zh.cppreference.com/w/${rawPath}` };
  }
  const slug = normalizeSlug(joined);
  return { slug, hash };
}

function decodeSafe(str) {
  try {
    return decodeURIComponent(str);
  } catch {
    return str;
  }
}

function extractStandardFromClasses(classStr) {
  if (!classStr) return { since: undefined, until: undefined };
  const sinceMatch = classStr.match(/t-since-(cxx\d+|c\d+)/);
  const untilMatch = classStr.match(/t-until-(cxx\d+|c\d+)/);
  const formatStd = (code) => {
    if (!code) return undefined;
    if (code.startsWith('cxx')) return `C++${code.slice(3)}`;
    if (code.startsWith('c')) return `C${code.slice(1)}`;
    return code;
  };
  return {
    since: sinceMatch ? formatStd(sinceMatch[1]) : undefined,
    until: untilMatch ? formatStd(untilMatch[1]) : undefined,
  };
}

function cleanText(s) {
  return String(s || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const DOMAIN_META = {
  language: { label: '核心语言', enLabel: 'Language', color: '#097df6', slug: 'cpp/language' },
  container: { label: '容器库', enLabel: 'Containers', color: '#12aa4c', slug: 'cpp/container' },
  algorithm: { label: '算法库', enLabel: 'Algorithms', color: '#fa7319', slug: 'cpp/algorithm' },
  ranges: { label: '范围库', enLabel: 'Ranges', color: '#a22dff', slug: 'cpp/ranges' },
  memory: { label: '内存管理', enLabel: 'Memory', color: '#0ea5e9', slug: 'cpp/memory' },
  utility: { label: '通用工具', enLabel: 'Utilities', color: '#fabe3e', slug: 'cpp/utility' },
  io: { label: '输入输出', enLabel: 'I/O & Format', color: '#ec4899', slug: 'cpp/io' },
  string: { label: '字符串', enLabel: 'Strings', color: '#14b8a6', slug: 'cpp/string' },
  numeric: { label: '数值计算', enLabel: 'Numerics', color: '#f97316', slug: 'cpp/numeric' },
  thread: { label: '并发线程', enLabel: 'Concurrency', color: '#6366f1', slug: 'cpp/thread' },
  chrono: { label: '日期时间', enLabel: 'Chrono', color: '#8b5cf6', slug: 'cpp/chrono' },
  iterator: { label: '迭代器', enLabel: 'Iterators', color: '#06b6d4', slug: 'cpp/iterator' },
  locale: { label: '本地化', enLabel: 'Locale', color: '#84cc16', slug: 'cpp/locale' },
  types: { label: '类型支持', enLabel: 'Type Support', color: '#3b82f6', slug: 'cpp/types' },
  header: { label: '标准标头', enLabel: 'Headers', color: '#10b981', slug: 'cpp/header' },
  experimental: { label: '实验特性', enLabel: 'Experimental', color: '#94a3b8', slug: 'cpp/experimental' },
  named_req: { label: '具名要求', enLabel: 'Named Reqs', color: '#d946ef', slug: 'cpp/named_req' },
  filesystem: { label: '文件系统', enLabel: 'Filesystem', color: '#22c55e', slug: 'cpp/filesystem' },
  regex: { label: '正则表达', enLabel: 'Regex', color: '#eab308', slug: 'cpp/regex' },
  atomic: { label: '原子操作', enLabel: 'Atomics', color: '#ef4444', slug: 'cpp/atomic' },
  concepts: { label: '概念库', enLabel: 'Concepts', color: '#7c3aed', slug: 'cpp/concepts' },
  coroutine: { label: '协程库', enLabel: 'Coroutines', color: '#2563eb', slug: 'cpp/coroutine' },
  error: { label: '错误处理', enLabel: 'Diagnostics', color: '#f43f5e', slug: 'cpp/error' },
  text: { label: '文本处理', enLabel: 'Text & Format', color: '#0891b2', slug: 'cpp/text' },
  execution: { label: '执行策略', enLabel: 'Execution', color: '#4f46e5', slug: 'cpp/execution' },
};

function parseNavMenu($, menuEl, currentRelDir, currentSlug) {
  const sections = [];
  let currentSection = { heading: undefined, items: [] };

  const pushSection = () => {
    if (currentSection.items.length > 0) {
      sections.push(currentSection);
    }
    currentSection = { heading: undefined, items: [] };
  };

  $(menuEl)
    .find('tr')
    .each((_, tr) => {
      const $tr = $(tr);
      const cls = $tr.attr('class') || '';
      if (cls.includes('t-nv-h1') || cls.includes('t-nv-h2')) {
        pushSection();
        const headingText = cleanText($tr.text());
        if (headingText) {
          currentSection = { heading: headingText, items: [] };
        }
        return;
      }
      if (!cls.includes('t-nv')) return;

      // Each row may contain multiple columns or links
      $tr.find('a, strong.selflink, span.selflink').each((__, node) => {
        const $node = $(node);
        const isSelf = $node.hasClass('selflink') || $node.hasClass('mw-selflink');
        const lineSpans = $node.find('.t-lines > span');
        const label =
          lineSpans.length > 1
            ? lineSpans
                .toArray()
                .map((sp) => cleanText($(sp).text()))
                .filter(Boolean)
                .join(' / ')
            : cleanText($node.text());
        if (!label) return;

        let slug = currentSlug;
        if (!isSelf) {
          const resolved = resolveRelativeHref(currentRelDir, $node.attr('href'));
          if (!resolved || !resolved.slug) return;
          slug = resolved.slug;
        }

        // Check nearby standard mark
        const $parent = $node.closest('td, div');
        const $mark = $parent.find('.t-mark-rev').first();
        const { since, until } = extractStandardFromClasses($mark.attr('class') || '');

        // Avoid duplicate consecutive slug inside same section
        if (!currentSection.items.some((it) => it.slug === slug && it.label === label)) {
          currentSection.items.push({
            label,
            slug,
            ...(since ? { since } : {}),
            ...(until ? { until } : {}),
          });
        }
      });
    });

  pushSection();
  return sections;
}

function parseCompilerSupport(zhDir) {
  const standards = [
    { key: 'C++11', file: '11.html', year: 2011 },
    { key: 'C++14', file: '14.html', year: 2014 },
    { key: 'C++17', file: '17.html', year: 2017 },
    { key: 'C++20', file: '20.html', year: 2020 },
    { key: 'C++23', file: '23.html', year: 2023 },
    { key: 'C++26', file: '26.html', year: 2026 },
  ];

  const trackedCompilers = ['GCC', 'Clang', 'MSVC', 'Apple Clang', 'EDG eccp', 'Intel C++'];
  const compilerSupportByStandard = {};
  const growthMap = {};
  const featuredProposals = [];

  for (const std of standards) {
    const fp = path.join(zhDir, 'cpp', 'compiler_support', std.file);
    if (!fssync.existsSync(fp)) continue;
    const raw = fssync.readFileSync(fp, 'utf8');
    const a = raw.indexOf('<!-- bodycontent -->');
    const b = raw.indexOf('<!-- /bodycontent -->');
    const $ = cheerio.load(a !== -1 && b !== -1 ? raw.slice(a, b) : raw);

    let coreTotal = 0;
    let libTotal = 0;
    const statsByCompiler = new Map(
      trackedCompilers.map((name) => [name, { supported: 0, partial: 0, total: 0 }]),
    );

    $('table.wikitable').each((_, tbl) => {
      const $tbl = $(tbl);
      const cls = $tbl.attr('class') || '';
      const isCore = cls.includes('t-compiler-support-top');
      const isLib = cls.includes('t-standard-library-support-top');
      if (!isCore && !isLib) return;

      const kind = isCore ? 'core' : 'lib';
      const rows = $tbl.find('tr').toArray();
      if (rows.length < 2) return;

      // Parse column headers
      const headerCells = $(rows[0]).find('th').toArray();
      const colToCompiler = new Map();
      headerCells.forEach((th, idx) => {
        const text = cleanText($(th).text());
        for (const tc of trackedCompilers) {
          if (
            (tc === 'GCC' && /^GCC\b/i.test(text)) ||
            (tc === 'Clang' && /^Clang\b/i.test(text) && !/Apple/i.test(text)) ||
            (tc === 'MSVC' && /^MSVC\b/i.test(text)) ||
            (tc === 'Apple Clang' && /Apple Clang/i.test(text)) ||
            (tc === 'EDG eccp' && /EDG/i.test(text)) ||
            (tc === 'Intel C++' && /Intel/i.test(text))
          ) {
            colToCompiler.set(idx, tc);
          }
        }
      });

      for (let r = 1; r < rows.length; r++) {
        const tds = $(rows[r]).find('td').toArray();
        if (tds.length < 3) continue;

        const nameCell = $(tds[0]);
        const nameText = cleanText(nameCell.text()).replace(/\s*\(FTM\)\*?/g, '').trim();
        if (!nameText) continue;

        if (isCore) coreTotal++;
        else libTotal++;

        // Doc link if present
        let docSlug;
        const firstDocLink = nameCell.find('a[href]').first().attr('href');
        if (firstDocLink && !firstDocLink.startsWith('http')) {
          const resolved = resolveRelativeHref('cpp/compiler_support', firstDocLink);
          if (resolved?.slug) docSlug = resolved.slug;
        }

        // Paper link
        const paperCell = $(tds[1]);
        const paper = cleanText(paperCell.text());
        const paperUrl = paperCell.find('a[href^="http"]').first().attr('href');

        const cellValues = { GCC: '—', Clang: '—', MSVC: '—', 'Apple Clang': '—' };

        colToCompiler.forEach((compilerName, colIdx) => {
          const cell = tds[colIdx];
          if (!cell) return;
          const $cell = $(cell);
          const cellCls = $cell.attr('class') || '';
          const cellText = cleanText($cell.text());
          const st = statsByCompiler.get(compilerName);
          if (!st) return;

          if (cellCls.includes('table-yes') || /^\d/.test(cellText) || cellText.includes('✓')) {
            st.supported++;
            st.total++;
          } else if (cellCls.includes('table-partial') || /partial|部分/i.test(cellText)) {
            st.partial++;
            st.total++;
          } else if (cellCls.includes('table-no') || cellText === 'N/A' || cellText === '') {
            if (cellCls.includes('table-no')) st.total++;
          }

          if (compilerName in cellValues) {
            if (cellCls.includes('table-no')) cellValues[compilerName] = '未支持';
            else if (cellText) cellValues[compilerName] = cellText.slice(0, 24);
          }
        });

        // Include C++20, C++23, C++26 features in searchable proposals matrix
        if (std.year >= 2020) {
          featuredProposals.push({
            standard: std.key,
            kind,
            name: nameText.slice(0, 120),
            ...(docSlug ? { docSlug } : {}),
            ...(paper ? { paper: paper.slice(0, 32) } : {}),
            ...(paperUrl ? { paperUrl } : {}),
            gcc: cellValues.GCC,
            clang: cellValues.Clang,
            msvc: cellValues.MSVC,
            appleClang: cellValues['Apple Clang'],
          });
        }
      }
    });

    const compilers = trackedCompilers
      .map((name) => {
        const st = statsByCompiler.get(name);
        if (!st || st.total === 0) return null;
        return {
          compiler: name,
          supported: st.supported,
          partial: st.partial,
          total: st.total,
          pct: Math.round(((st.supported + st.partial * 0.5) / st.total) * 1000) / 10,
        };
      })
      .filter(Boolean);

    compilerSupportByStandard[std.key] = {
      coreTotal,
      libTotal,
      compilers,
    };
    growthMap[std.key] = {
      standard: std.key,
      year: std.year,
      coreFeatures: coreTotal,
      libFeatures: libTotal,
      docPages: 0,
      headersAdded: 0,
    };
  }

  return { compilerSupportByStandard, growthMap, featuredProposals };
}

function parseGlossary(zhDir) {
  const fp = path.join(zhDir, 'bilingual_glossary.html');
  if (!fssync.existsSync(fp)) return [];
  const raw = fssync.readFileSync(fp, 'utf8');
  const a = raw.indexOf('<!-- bodycontent -->');
  const b = raw.indexOf('<!-- /bodycontent -->');
  const $ = cheerio.load(a !== -1 && b !== -1 ? raw.slice(a, b) : raw);
  const terms = [];

  $('table.wikitable tr').each((_, tr) => {
    const tds = $(tr).find('td').toArray();
    if (tds.length < 3) return;
    const en = cleanText($(tds[0]).text());
    const zh = cleanText($(tds[1]).text());
    const explanation = cleanText($(tds[2]).text());
    const usage = tds[3] ? cleanText($(tds[3]).text()) : '';
    const reference = tds[4] ? cleanText($(tds[4]).text()) : '';
    if (!en && !zh) return;
    terms.push({
      en,
      zh,
      explanation,
      ...(usage ? { usage } : {}),
      ...(reference ? { reference } : {}),
    });
  });

  return terms;
}

function parseHeadersCatalog(zhDir) {
  const entries = [];
  const sources = [
    { file: 'cpp/header.html', lang: 'cpp', relDir: 'cpp' },
    { file: 'c/header.html', lang: 'c', relDir: 'c' },
  ];

  for (const src of sources) {
    const fp = path.join(zhDir, src.file);
    if (!fssync.existsSync(fp)) continue;
    const raw = fssync.readFileSync(fp, 'utf8');
    const a = raw.indexOf('<!-- bodycontent -->');
    const b = raw.indexOf('<!-- /bodycontent -->');
    const $ = cheerio.load(a !== -1 && b !== -1 ? raw.slice(a, b) : raw);
    $('.t-navbar').remove();

    let currentGroup = src.lang === 'cpp' ? '通用标头' : 'C 标准标头';

    $('#mw-content-text, .mw-parser-output')
      .first()
      .find('h2, h3, tr.t-dsc')
      .each((_, el) => {
        const tag = el.tagName?.toLowerCase();
        if (tag === 'h2' || tag === 'h3') {
          const txt = cleanText($(el).find('.mw-headline').text() || $(el).text());
          if (txt && !['参阅', '注解', 'C 兼容性标头'].includes(txt)) {
            currentGroup = txt;
          } else if (txt === 'C 兼容性标头') {
            currentGroup = txt;
          }
          return;
        }
        const $tr = $(el);
        const $link = $tr.find('a[href]').first();
        const headerName = cleanText($link.text());
        if (!headerName || !headerName.startsWith('<')) return;

        const resolved = resolveRelativeHref(src.relDir, $link.attr('href'));
        if (!resolved?.slug) return;

        const $firstTd = $tr.find('td').first();
        const $secondTd = $tr.find('td').eq(1);
        const markCls = $firstTd.find('.t-mark-rev').attr('class') || '';
        const { since } = extractStandardFromClasses(markCls);
        const depMatch = $firstTd.text().match(/\((C\+\+\d+ 起弃用|C\+\+\d+ 中移除|C\d+ 起弃用)\)/);
        const description = cleanText($secondTd.text());

        if (!entries.some((e) => e.slug === resolved.slug)) {
          entries.push({
            name: headerName,
            slug: resolved.slug,
            lang: src.lang,
            group: currentGroup,
            ...(since ? { since } : {}),
            ...(depMatch ? { deprecated: depMatch[1] } : {}),
            description,
          });
        }
      });
  }

  return entries;
}

async function main() {
  const t0 = Date.now();
  const refDir = await ensureSourceReferenceDir();
  const zhDir = path.join(refDir, 'zh');
  if (!fssync.existsSync(zhDir)) {
    throw new Error(`Could not find reference/zh directory at ${zhDir}`);
  }

  console.log(`[build-data] Source: ${refDir}`);
  await fs.rm(OUT_DATA, { recursive: true, force: true });
  await fs.mkdir(OUT_PAGES, { recursive: true });

  // 1. Copy common images
  const imgCount = await copyDirRecursive(path.join(refDir, 'common', 'images'), OUT_IMAGES);
  console.log(`[build-data] Copied ${imgCount} image assets to public/common/images`);

  // 2. Parse structured metadata (compiler support, glossary, headers)
  const { compilerSupportByStandard, growthMap, featuredProposals } = parseCompilerSupport(zhDir);
  const glossary = parseGlossary(zhDir);
  const headers = parseHeadersCatalog(zhDir);

  for (const h of headers) {
    if (h.lang === 'cpp' && h.since && growthMap[h.since]) {
      growthMap[h.since].headersAdded++;
    }
  }

  // 3. Walk and process all HTML pages
  const allHtml = await walkHtmlFiles(zhDir);
  console.log(`[build-data] Found ${allHtml.length} HTML files under reference/zh`);

  const navMenus = {}; // menuId -> NavMenu
  const menuHashToId = new Map();
  let menuCounter = 0;

  const searchIndex = [];
  const usedAssetPaths = new Set();
  const domainCounts = new Map();
  const sincePageCounts = {
    'C++11': 0,
    'C++14': 0,
    'C++17': 0,
    'C++20': 0,
    'C++23': 0,
    'C++26': 0,
  };
  let cppPages = 0;
  let cPages = 0;

  // Batch parallel writes for blazing speed
  const BATCH_SIZE = 150;
  for (let i = 0; i < allHtml.length; i += BATCH_SIZE) {
    const batch = allHtml.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async ({ fullPath, relPath }) => {
        const raw = await fs.readFile(fullPath, 'utf8');
        const slug = normalizeSlug(relPath);
        const relDir = path.posix.dirname(relPath) === '.' ? '' : path.posix.dirname(relPath);
        const assetPath = slugToAssetPath(slug);

        if (usedAssetPaths.has(assetPath)) {
          // Skip exact duplicate if any
          return;
        }
        usedAssetPaths.add(assetPath);

        // Extract H1 title
        const h1Match = raw.match(/<h1[^>]*id="firstHeading"[^>]*>([\s\S]*?)<\/h1>/);
        let title = h1Match ? cleanText(cheerio.load(h1Match[1]).text()) : slug;
        if (!title || slug === '首页') {
          title = slug === '首页' ? 'C++ 与 C 参考手册首页' : slug;
        }

        // Extract bodycontent slice
        const startIdx = raw.indexOf('<!-- bodycontent -->');
        const endIdx = raw.indexOf('<!-- /bodycontent -->');
        const bodySlice =
          startIdx !== -1 && endIdx !== -1 ? raw.slice(startIdx + 20, endIdx) : raw;

        const $ = cheerio.load(bodySlice, null, false);

        // Parse & extract t-navbar
        const breadcrumbs = [];
        let activeMenuId;
        const $navbar = $('.t-navbar').first();
        if ($navbar.length > 0) {
          $navbar.find('> .t-navbar-head').each((_, headEl) => {
            const $head = $(headEl);
            const $clone = $head.clone();
            $clone.find('.t-navbar-menu').remove();
            const label = cleanText($clone.text());
            const $link = $clone.find('a[href]').first();
            let crumbSlug;
            if ($link.length > 0) {
              const resolved = resolveRelativeHref(relDir, $link.attr('href'));
              if (resolved?.slug) crumbSlug = resolved.slug;
            } else if ($clone.find('.selflink, .mw-selflink').length > 0) {
              crumbSlug = slug;
            }

            let menuId;
            const $menu = $head.find('> .t-navbar-menu').first();
            if ($menu.length > 0) {
              const sections = parseNavMenu($, $menu, relDir, slug);
              if (sections.length > 0) {
                const hash = crypto
                  .createHash('sha1')
                  .update(JSON.stringify({ label, sections }))
                  .digest('hex')
                  .slice(0, 10);
                if (menuHashToId.has(hash)) {
                  menuId = menuHashToId.get(hash);
                } else {
                  menuId = `m${++menuCounter}`;
                  menuHashToId.set(hash, menuId);
                  navMenus[menuId] = { id: menuId, title: label || title, sections };
                }
              }
            }

            if (label) {
              breadcrumbs.push({
                label,
                ...(crumbSlug ? { slug: crumbSlug } : {}),
                ...(menuId ? { menuId } : {}),
              });
              if (menuId) activeMenuId = menuId;
            }
          });
          $navbar.remove();
        }

        // Remove legacy chrome & scripts
        $(
          'script, style, .printfooter, #catlinks, .mw-editsection, .coliru-btn, .t-example-live-link, #toc, .toc, .visualClear',
        ).remove();

        // Remove leading spacer <p><br></p>
        const $output = $('.mw-parser-output').first();
        const $container = $output.length > 0 ? $output : $.root();
        const firstChild = $container.children().first();
        if (
          firstChild.is('p') &&
          cleanText(firstChild.text()) === '' &&
          firstChild.find('img, svg').length === 0
        ) {
          firstChild.remove();
        }

        // Extract defining header (e.g. "定义于头文件 <vector>")
        let header;
        const headerText = cleanText($('.t-dsc-header').first().text());
        const hdrMatch = headerText.match(/<[a-zA-Z0-9_./+-]+>/);
        if (hdrMatch) header = hdrMatch[0];

        // Extract standards present on page
        const stdSet = new Set();
        const stdClasses = [
          ['t-since-cxx11', 'C++11'],
          ['t-since-cxx14', 'C++14'],
          ['t-since-cxx17', 'C++17'],
          ['t-since-cxx20', 'C++20'],
          ['t-since-cxx23', 'C++23'],
          ['t-since-cxx26', 'C++26'],
          ['t-since-c99', 'C99'],
          ['t-since-c11', 'C11'],
          ['t-since-c17', 'C17'],
          ['t-since-c23', 'C23'],
        ];
        const htmlSnapshot = $container.html() || '';
        for (const [cls, label] of stdClasses) {
          if (htmlSnapshot.includes(cls)) {
            stdSet.add(label);
          }
        }
        const standards = Array.from(stdSet);

        // Track stats
        const segs = slug.split('/');
        const lang = segs[0] === 'cpp' ? 'cpp' : segs[0] === 'c' ? 'c' : 'meta';
        const category = segs[1] || (lang === 'meta' ? 'meta' : lang);
        if (lang === 'cpp') {
          cppPages++;
          domainCounts.set(category, (domainCounts.get(category) || 0) + 1);
          for (const st of standards) {
            if (st in sincePageCounts) sincePageCounts[st]++;
          }
        } else if (lang === 'c') {
          cPages++;
        }

        // Strip hardcoded light-mode background/color inline styles on table status cells so dark mode works cleanly
        $('td.table-yes, td.table-no, td.table-partial, td.table-na').each((_, td) => {
          $(td).removeAttr('style');
        });

        // Clean inline code spans that have ugly inline background/padding styles
        $('span.t-c > code, tt.t-c').each((_, el) => {
          $(el).removeAttr('style');
        });

        // Rewrite images (src AND high-DPI srcset) to /common/images/...
        $('img[src]').each((_, img) => {
          const $img = $(img);
          const rewriteImgPath = (rawUrl) => {
            const url = String(rawUrl || '').trim();
            if (!url) return null;
            const commonIdx = url.indexOf('common/images/');
            if (commonIdx !== -1) return '/' + url.slice(commonIdx);
            const uploadIdx = url.indexOf('upload.cppreference.com/images/');
            if (uploadIdx !== -1) {
              return '/common/images/' + url.slice(uploadIdx + 'upload.cppreference.com/images/'.length);
            }
            return null;
          };

          const rewrittenSrc = rewriteImgPath($img.attr('src'));
          if (rewrittenSrc) {
            $img.attr('src', rewrittenSrc);
            $img.attr('loading', 'lazy');
          }

          const srcset = $img.attr('srcset');
          if (srcset) {
            const rewrittenParts = srcset
              .split(',')
              .map((part) => {
                const tokens = part.trim().split(/\s+/);
                const mapped = rewriteImgPath(tokens[0]);
                if (!mapped) return null;
                return tokens[1] ? `${mapped} ${tokens[1]}` : mapped;
              })
              .filter(Boolean);
            if (rewrittenParts.length > 0) {
              $img.attr('srcset', rewrittenParts.join(', '));
            } else {
              $img.removeAttr('srcset');
            }
          }
        });

        // Rewrite internal links
        $('a[href]').each((_, aEl) => {
          const $a = $(aEl);
          const href = $a.attr('href');
          const resolved = resolveRelativeHref(relDir, href);
          if (!resolved) return;

          if (resolved.hashOnly !== undefined) {
            $a.attr('href', `#${resolved.hashOnly}`);
            return;
          }
          if (resolved.external) {
            $a.attr('href', resolved.external);
            $a.attr('target', '_blank');
            $a.attr('rel', 'noopener noreferrer');
            return;
          }
          if (resolved.slug) {
            $a.attr('href', slugToRoute(resolved.slug, resolved.hash));
            $a.attr('data-doc-slug', resolved.slug);
            if (resolved.hash) $a.attr('data-doc-hash', resolved.hash);
          }
        });

        // Extract headings for right-hand TOC
        const headings = [];
        const seenIds = new Set();
        $container.find('h2, h3, h4').each((_, hEl) => {
          const $h = $(hEl);
          const level = Number(hEl.tagName.slice(1));
          const $span = $h.find('.mw-headline').first();
          let id = $span.attr('id') || $h.attr('id') || '';
          const text = cleanText($span.length ? $span.text() : $h.text());
          if (!text) return;
          if (!id) {
            id = text
              .toLowerCase()
              .replace(/[^\p{L}\p{N}_-]+/gu, '-')
              .replace(/^-|-$/g, '');
          }
          if (!id) id = `section-${headings.length + 1}`;
          let uniqueId = id;
          let k = 2;
          while (seenIds.has(uniqueId)) {
            uniqueId = `${id}-${k++}`;
          }
          seenIds.add(uniqueId);
          $h.attr('id', uniqueId);
          headings.push({ id: uniqueId, text, level });
        });

        // Extract concise Chinese description for search results
        let desc = '';
        $container.find('p').each((_, pEl) => {
          if (desc) return;
          const t = cleanText($(pEl).text());
          if (t.length >= 12 && !t.startsWith('定义于头文件')) {
            desc = t.slice(0, 96);
          }
        });

        // Infer prev/next sibling links from activeMenuId
        let prev;
        let next;
        if (activeMenuId && navMenus[activeMenuId]) {
          const flat = navMenus[activeMenuId].sections.flatMap((sec) => sec.items);
          const idx = flat.findIndex((it) => it.slug === slug);
          if (idx > 0) prev = { label: flat[idx - 1].label, slug: flat[idx - 1].slug };
          if (idx !== -1 && idx < flat.length - 1) {
            next = { label: flat[idx + 1].label, slug: flat[idx + 1].slug };
          }
        }

        const pageObj = {
          slug,
          title,
          lang,
          category,
          ...(header ? { header } : {}),
          standards,
          breadcrumbs,
          ...(activeMenuId ? { activeMenuId } : {}),
          headings,
          html: $container.html() || '',
          sourceUrl: `https://zh.cppreference.com/w/${encodeURI(slug)}`,
          ...(prev ? { prev } : {}),
          ...(next ? { next } : {}),
        };

        const outFile = path.join(OUT_PAGES, assetPath);
        await fs.mkdir(path.dirname(outFile), { recursive: true });
        await fs.writeFile(outFile, JSON.stringify(pageObj));

        // Earliest C++ / C standard badge for search entry
        const titleStdMatch = title.match(/\((C\+\+\d+|C\d+)\)/);
        const primaryStd = titleStdMatch?.[1] || standards[0];

        searchIndex.push({
          s: slug,
          t: title,
          l: lang,
          c: category,
          ...(header ? { h: header } : {}),
          ...(primaryStd ? { v: primaryStd } : {}),
          ...(desc ? { d: desc } : {}),
          p: assetPath,
        });
      }),
    );

    if ((i + BATCH_SIZE) % 1500 === 0 || i + BATCH_SIZE >= allHtml.length) {
      console.log(
        `[build-data] Processed ${Math.min(i + BATCH_SIZE, allHtml.length)}/${allHtml.length} pages...`,
      );
    }
  }

  // Sort search index cleanly (shorter slugs & core pages first for better prefix hits)
  searchIndex.sort((a, b) => a.s.length - b.s.length || a.s.localeCompare(b.s));

  // Attach verified cppreference doc links to glossary entries
  const glossaryLinkedCount = attachGlossaryLinks(glossary, searchIndex);
  console.log(`[build-data] Linked ${glossaryLinkedCount}/${glossary.length} glossary terms to docs`);

  // Finalize analytics.json
  for (const [std, count] of Object.entries(sincePageCounts)) {
    if (growthMap[std]) {
      growthMap[std].docPages = count;
    }
  }

  const domains = Array.from(domainCounts.entries())
    .map(([id, pages]) => {
      const meta = DOMAIN_META[id] || {
        label: id,
        enLabel: id,
        color: '#64748b',
        slug: `cpp/${id}`,
      };
      return { id, ...meta, pages };
    })
    .sort((a, b) => b.pages - a.pages);

  const totalPages = searchIndex.length;
  const metaPages = totalPages - cppPages - cPages;
  const totalFeaturesTracked = Object.values(growthMap).reduce(
    (acc, g) => acc + g.coreFeatures + g.libFeatures,
    0,
  );

  const analytics = {
    generatedAt: new Date().toISOString(),
    archiveDate: ARCHIVE_DATE,
    totals: {
      totalPages,
      cppPages,
      cPages,
      headersCount: headers.length,
      glossaryTerms: glossary.length,
      totalFeaturesTracked,
    },
    standardGrowth: Object.values(growthMap).sort((a, b) => a.year - b.year),
    compilerSupportByStandard,
    domains: domains.slice(0, 14),
    corpusBreakdown: [
      {
        id: 'cpp-lib',
        label: 'C++ 标准库文档',
        count: cppPages - (domainCounts.get('language') || 0) - (domainCounts.get('header') || 0),
        pct: Math.round(
          ((cppPages - (domainCounts.get('language') || 0) - (domainCounts.get('header') || 0)) /
            totalPages) *
            1000,
        ) / 10,
      },
      {
        id: 'cpp-lang',
        label: 'C++ 核心语言规范',
        count: domainCounts.get('language') || 0,
        pct: Math.round(((domainCounts.get('language') || 0) / totalPages) * 1000) / 10,
      },
      {
        id: 'c-ref',
        label: 'C 语言与标准库',
        count: cPages,
        pct: Math.round((cPages / totalPages) * 1000) / 10,
      },
      {
        id: 'headers',
        label: '标准库标头总览',
        count: (domainCounts.get('header') || 0) + metaPages,
        pct:
          Math.round((((domainCounts.get('header') || 0) + metaPages) / totalPages) * 1000) / 10,
      },
    ],
    featuredProposals,
  };

  await Promise.all([
    fs.writeFile(path.join(OUT_DATA, 'search-index.json'), JSON.stringify(searchIndex)),
    fs.writeFile(path.join(OUT_DATA, 'nav-menus.json'), JSON.stringify(navMenus)),
    fs.writeFile(path.join(OUT_DATA, 'analytics.json'), JSON.stringify(analytics, null, 2)),
    fs.writeFile(path.join(OUT_DATA, 'glossary.json'), JSON.stringify(glossary)),
    fs.writeFile(path.join(OUT_DATA, 'headers.json'), JSON.stringify(headers)),
  ]);

  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(
    `[build-data] Done in ${elapsed}s! Pages: ${totalPages}, Unique Menus: ${Object.keys(navMenus).length}, Headers: ${headers.length}, Glossary: ${glossary.length}, Proposals: ${featuredProposals.length}`,
  );
}

main().catch((err) => {
  console.error('[build-data] FAILED:', err);
  process.exit(1);
});
