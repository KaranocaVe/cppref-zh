#!/usr/bin/env node
/**
 * Bilingual Pack-Sharded Build Pipeline for C++Ref (ZH 2026.05 + EN 2025.02).
 *
 * Downloads (if needed) and parses both Chinese and English cppreference HTML books into:
 *   - public/data/zh/packs/<pack>.json      (sharded { [slug]: DocPage } bundles)
 *   - public/data/zh/search-index.json      (compact full-site ZH search index)
 *   - public/data/zh/nav-menus.json         (deduplicated ZH context nav menus)
 *   - public/data/zh/analytics.json         (ZH C++11..26 standard growth & compiler support)
 *   - public/data/zh/headers.json           (ZH C++ & C standard header catalog)
 *   - public/data/en/packs/<pack>.json      (sharded { [slug]: DocPage } bundles)
 *   - public/data/en/search-index.json      (compact full-site EN search index)
 *   - public/data/en/nav-menus.json         (deduplicated EN context nav menus)
 *   - public/data/en/analytics.json         (EN C++11..26 standard growth & compiler support)
 *   - public/data/en/headers.json           (EN C++ & C standard header catalog)
 *   - public/data/glossary.json             (shared bilingual C++ terminology dictionary)
 *   - public/common/images/*                (deduplicated SVG/PNG diagrams from both archives)
 *
 * Pack sharding compresses ~13,370 pages across both locales into ~1,700 static JSON files,
 * staying >10x below Cloudflare Workers Static Assets' 20,000-file free-tier limit while
 * providing instant sibling-page cache locality.
 */

import fs from 'node:fs/promises';
import fssync from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import * as cheerio from 'cheerio';
import { attachGlossaryLinks } from './glossary-links.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const CACHE_ROOT = path.join(ROOT, '.cache');

const LOCALE_SOURCES = {
  zh: {
    locale: 'zh',
    cacheDir: path.join(CACHE_ROOT, 'cppreference-zh'),
    legacyCacheDir: path.join(CACHE_ROOT, 'cppreference'),
    envSourceDir: process.env.CPPREF_ZH_SOURCE_DIR || process.env.CPPREF_SOURCE_DIR || '',
    archiveUrl:
      process.env.CPPREF_ZH_ARCHIVE_URL ||
      process.env.CPPREF_ARCHIVE_URL ||
      'https://github.com/myfreeer/cppreference2mshelp/releases/download/2026.05/html-book-20260502.tar.xz',
    archiveDate: process.env.CPPREF_ZH_ARCHIVE_DATE || process.env.CPPREF_ARCHIVE_DATE || '2026-05-02',
    siteOrigin: 'https://zh.cppreference.com',
  },
  en: {
    locale: 'en',
    cacheDir: path.join(CACHE_ROOT, 'cppreference-en'),
    legacyCacheDir: '',
    envSourceDir: process.env.CPPREF_EN_SOURCE_DIR || '',
    archiveUrl:
      process.env.CPPREF_EN_ARCHIVE_URL ||
      'https://github.com/PeterFeicht/cppreference-doc/releases/download/v20250209/html-book-20250209.tar.xz',
    archiveDate: process.env.CPPREF_EN_ARCHIVE_DATE || '2025-02-09',
    siteOrigin: 'https://en.cppreference.com',
  },
};

const OUT_PUBLIC = path.join(ROOT, 'public');
const OUT_DATA = path.join(OUT_PUBLIC, 'data');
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

function encodeSegment(seg) {
  return seg.replace(/[^a-zA-Z0-9._-]/g, (ch) => {
    const bytes = encoder.encode(ch);
    let hex = '';
    for (let i = 0; i < bytes.length; i++) {
      hex += bytes[i].toString(16).padStart(2, '0');
    }
    return `_u${hex}_`;
  });
}

function alphaBucket(seg, buckets) {
  const ch = (seg || '').toLowerCase().charAt(0);
  if (buckets === 2) {
    return ch >= 'a' && ch <= 'l' ? '_a' : '_b';
  }
  if (ch >= 'a' && ch <= 'e') return '_q1';
  if (ch >= 'f' && ch <= 'l') return '_q2';
  if (ch >= 'm' && ch <= 'r') return '_q3';
  return '_q4';
}

/**
 * Deterministic, pure-ASCII pack path under /data/<locale>/packs/ for any slug.
 * Must stay byte-for-byte identical to src/lib/slug.ts!
 */
function slugToPackPath(slug) {
  const clean = normalizeSlug(slug);
  const segs = clean.split('/').map(encodeSegment);
  if (segs.length === 1) {
    return `_root/${segs[0]}.json`;
  }
  if (segs.length === 2) {
    return `_root/${segs[0]}/${alphaBucket(segs[1], 2)}.json`;
  }
  if (segs.length === 3) {
    return `${segs[0]}/${segs[1]}/${alphaBucket(segs[2], 4)}.json`;
  }
  if (segs.length === 4) {
    return `${segs[0]}/${segs[1]}/${segs[2]}/${alphaBucket(segs[3], 2)}.json`;
  }
  return `${segs.slice(0, 4).join('/')}.json`;
}

function slugToRoute(slug, locale, hash) {
  const clean = normalizeSlug(slug);
  const encoded = clean
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  return hash ? `/${locale}/doc/${encoded}#${hash}` : `/${locale}/doc/${encoded}`;
}

async function ensureLocaleReferenceDir(cfg) {
  const sub = cfg.locale;
  if (cfg.envSourceDir) {
    const refDir = path.join(cfg.envSourceDir, 'reference');
    if (fssync.existsSync(path.join(refDir, sub))) return refDir;
    if (fssync.existsSync(path.join(cfg.envSourceDir, sub))) return cfg.envSourceDir;
  }

  for (const dir of [cfg.cacheDir, cfg.legacyCacheDir].filter(Boolean)) {
    const cachedRef = path.join(dir, 'reference');
    if (fssync.existsSync(path.join(cachedRef, sub))) {
      return cachedRef;
    }
  }

  await fs.mkdir(cfg.cacheDir, { recursive: true });
  const archivePath = path.join(cfg.cacheDir, `html-book-${sub}.tar.xz`);
  if (!fssync.existsSync(archivePath)) {
    console.log(`[build-data:${sub}] Downloading archive from ${cfg.archiveUrl} ...`);
    execFileSync('curl', ['-fL', '--retry', '3', '-o', archivePath, cfg.archiveUrl], {
      stdio: 'inherit',
    });
  }
  console.log(`[build-data:${sub}] Extracting archive ...`);
  execFileSync('tar', ['-xJf', archivePath, '-C', cfg.cacheDir], { stdio: 'inherit' });
  return path.join(cfg.cacheDir, 'reference');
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

async function copyDirRecursive(src, dst, overwrite = true) {
  if (!fssync.existsSync(src)) return 0;
  await fs.mkdir(dst, { recursive: true });
  let count = 0;
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (entry.isDirectory()) {
      count += await copyDirRecursive(s, d, overwrite);
    } else if (entry.isFile()) {
      if (!overwrite && fssync.existsSync(d)) continue;
      await fs.copyFile(s, d);
      count++;
    }
  }
  return count;
}

function decodeSafe(str) {
  try {
    return decodeURIComponent(str);
  } catch {
    return str;
  }
}

function resolveRelativeHref(currentRelDir, href, siteOrigin) {
  if (!href) return null;
  if (href.startsWith('#')) return { hashOnly: href.slice(1) };
  if (/^(https?:|mailto:|javascript:|data:)/i.test(href)) return { external: href };

  const [rawPath, hashPart] = href.split('#');
  const hash = hashPart ? decodeSafe(hashPart) : undefined;
  if (!rawPath) return { hashOnly: hash || '' };

  const joined = path.posix.normalize(path.posix.join(currentRelDir || '.', rawPath));
  if (joined.startsWith('..')) {
    return { external: `${siteOrigin}/w/${rawPath}` };
  }
  const slug = normalizeSlug(joined);
  return { slug, hash };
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

function parseNavMenu($, menuEl, currentRelDir, currentSlug, siteOrigin) {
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
          const resolved = resolveRelativeHref(currentRelDir, $node.attr('href'), siteOrigin);
          if (!resolved || !resolved.slug) return;
          slug = resolved.slug;
        }

        const $parent = $node.closest('td, div');
        const $mark = $parent.find('.t-mark-rev').first();
        const { since, until } = extractStandardFromClasses($mark.attr('class') || '');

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

function parseCompilerSupport(localeDir, locale, siteOrigin) {
  const standards = [
    { key: 'C++11', file: '11.html', year: 2011 },
    { key: 'C++14', file: '14.html', year: 2014 },
    { key: 'C++17', file: '17.html', year: 2017 },
    { key: 'C++20', file: '20.html', year: 2020 },
    { key: 'C++23', file: '23.html', year: 2023 },
    { key: 'C++26', file: '26.html', year: 2026 },
  ];

  const trackedCompilers = ['GCC', 'Clang', 'MSVC', 'Apple Clang', 'EDG eccp', 'Intel C++'];
  const unsupportedLabel = locale === 'zh' ? '未支持' : 'No';
  const compilerSupportByStandard = {};
  const growthMap = {};
  const featuredProposals = [];

  for (const std of standards) {
    const fp = path.join(localeDir, 'cpp', 'compiler_support', std.file);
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

        let docSlug;
        const firstDocLink = nameCell.find('a[href]').first().attr('href');
        if (firstDocLink && !firstDocLink.startsWith('http')) {
          const resolved = resolveRelativeHref('cpp/compiler_support', firstDocLink, siteOrigin);
          if (resolved?.slug) docSlug = resolved.slug;
        }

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
            if (cellCls.includes('table-no')) cellValues[compilerName] = unsupportedLabel;
            else if (cellText) cellValues[compilerName] = cellText.slice(0, 28);
          }
        });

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

function parseHeadersCatalog(localeDir, locale, siteOrigin) {
  const entries = [];
  const sources = [
    { file: 'cpp/header.html', lang: 'cpp', relDir: 'cpp' },
    { file: 'c/header.html', lang: 'c', relDir: 'c' },
  ];

  const skipHeadings = new Set([
    '参阅',
    '注解',
    'See also',
    'Notes',
    'References',
    'External links',
  ]);

  for (const src of sources) {
    const fp = path.join(localeDir, src.file);
    if (!fssync.existsSync(fp)) continue;
    const raw = fssync.readFileSync(fp, 'utf8');
    const a = raw.indexOf('<!-- bodycontent -->');
    const b = raw.indexOf('<!-- /bodycontent -->');
    const $ = cheerio.load(a !== -1 && b !== -1 ? raw.slice(a, b) : raw);
    $('.t-navbar').remove();

    let currentGroup =
      locale === 'zh'
        ? src.lang === 'cpp'
          ? '通用标头'
          : 'C 标准标头'
        : src.lang === 'cpp'
          ? 'General headers'
          : 'C standard headers';

    $('#mw-content-text, .mw-parser-output')
      .first()
      .find('h2, h3, tr.t-dsc')
      .each((_, el) => {
        const tag = el.tagName?.toLowerCase();
        if (tag === 'h2' || tag === 'h3') {
          const txt = cleanText($(el).find('.mw-headline').text() || $(el).text());
          if (txt && !skipHeadings.has(txt)) {
            currentGroup = txt;
          }
          return;
        }
        const $tr = $(el);
        const $link = $tr.find('a[href]').first();
        const headerName = cleanText($link.text());
        if (!headerName || !headerName.startsWith('<')) return;

        const resolved = resolveRelativeHref(src.relDir, $link.attr('href'), siteOrigin);
        if (!resolved?.slug) return;

        const $firstTd = $tr.find('td').first();
        const $secondTd = $tr.find('td').eq(1);
        const markCls = $firstTd.find('.t-mark-rev').attr('class') || '';
        const { since } = extractStandardFromClasses(markCls);
        const depMatch = $firstTd
          .text()
          .match(
            /\((C\+\+\d+ 起弃用|C\+\+\d+ 中移除|C\d+ 起弃用|deprecated in C\+\+\d+|removed in C\+\+\d+|deprecated in C\d+|removed in C\d+)\)/i,
          );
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

async function buildLocaleDataset(cfg, glossaryCount) {
  const { locale, archiveDate, siteOrigin } = cfg;
  const t0 = Date.now();
  const refDir = await ensureLocaleReferenceDir(cfg);
  const localeDir = path.join(refDir, locale);
  if (!fssync.existsSync(localeDir)) {
    throw new Error(`Could not find reference/${locale} directory at ${localeDir}`);
  }

  console.log(`[build-data:${locale}] Source: ${localeDir} (archive ${archiveDate})`);

  // Merge images into shared public/common/images (zh overwrites first, en fills any missing)
  const imgCount = await copyDirRecursive(
    path.join(refDir, 'common', 'images'),
    OUT_IMAGES,
    locale === 'zh',
  );
  console.log(`[build-data:${locale}] Synced ${imgCount} image assets`);

  const outLocaleDir = path.join(OUT_DATA, locale);
  const outPacksDir = path.join(outLocaleDir, 'packs');
  await fs.mkdir(outPacksDir, { recursive: true });

  // Structured metadata
  const { compilerSupportByStandard, growthMap, featuredProposals } = parseCompilerSupport(
    localeDir,
    locale,
    siteOrigin,
  );
  const headers = parseHeadersCatalog(localeDir, locale, siteOrigin);

  for (const h of headers) {
    if (h.lang === 'cpp' && h.since && growthMap[h.since]) {
      growthMap[h.since].headersAdded++;
    }
  }

  // Walk & parse all HTML pages
  const allHtml = await walkHtmlFiles(localeDir);
  console.log(`[build-data:${locale}] Found ${allHtml.length} HTML files`);

  const navMenus = {};
  const menuHashToId = new Map();
  let menuCounter = 0;

  const searchIndex = [];
  const seenSlugs = new Set();
  const packMap = new Map(); // packPath -> Record<slug, DocPage>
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

  const BATCH_SIZE = 150;
  for (let i = 0; i < allHtml.length; i += BATCH_SIZE) {
    const batch = allHtml.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async ({ fullPath, relPath }) => {
        const raw = await fs.readFile(fullPath, 'utf8');
        const slug = normalizeSlug(relPath);
        const relDir = path.posix.dirname(relPath) === '.' ? '' : path.posix.dirname(relPath);

        if (seenSlugs.has(slug)) {
          return;
        }
        seenSlugs.add(slug);

        const h1Match = raw.match(/<h1[^>]*id="firstHeading"[^>]*>([\s\S]*?)<\/h1>/);
        let title = h1Match ? cleanText(cheerio.load(h1Match[1]).text()) : slug;
        if (!title || slug === '首页') {
          title =
            slug === '首页'
              ? locale === 'zh'
                ? 'C++ 与 C 参考手册首页'
                : 'C++ and C Reference'
              : slug;
        }

        const startIdx = raw.indexOf('<!-- bodycontent -->');
        const endIdx = raw.indexOf('<!-- /bodycontent -->');
        const bodySlice =
          startIdx !== -1 && endIdx !== -1 ? raw.slice(startIdx + 20, endIdx) : raw;

        const $ = cheerio.load(bodySlice, null, false);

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
              const resolved = resolveRelativeHref(relDir, $link.attr('href'), siteOrigin);
              if (resolved?.slug) crumbSlug = resolved.slug;
            } else if ($clone.find('.selflink, .mw-selflink').length > 0) {
              crumbSlug = slug;
            }

            let menuId;
            const $menu = $head.find('> .t-navbar-menu').first();
            if ($menu.length > 0) {
              const sections = parseNavMenu($, $menu, relDir, slug, siteOrigin);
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

        $(
          'script, style, .printfooter, #catlinks, .mw-editsection, .coliru-btn, .t-example-live-link, #toc, .toc, .visualClear',
        ).remove();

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

        let header;
        const headerText = cleanText($('.t-dsc-header').first().text());
        const hdrMatch = headerText.match(/<[a-zA-Z0-9_./+-]+>/);
        if (hdrMatch) header = hdrMatch[0];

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

        $('td.table-yes, td.table-no, td.table-partial, td.table-na').each((_, td) => {
          $(td).removeAttr('style');
        });

        $('span.t-c > code, tt.t-c').each((_, el) => {
          $(el).removeAttr('style');
        });

        $('img[src]').each((_, img) => {
          const $img = $(img);
          const rewriteImgPath = (rawUrl) => {
            const url = String(rawUrl || '').trim();
            if (!url) return null;
            const commonIdx = url.indexOf('common/images/');
            if (commonIdx !== -1) return '/' + url.slice(commonIdx);
            const uploadIdx = url.indexOf('upload.cppreference.com/images/');
            if (uploadIdx !== -1) {
              return (
                '/common/images/' + url.slice(uploadIdx + 'upload.cppreference.com/images/'.length)
              );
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

        $('a[href]').each((_, aEl) => {
          const $a = $(aEl);
          const href = $a.attr('href');
          const resolved = resolveRelativeHref(relDir, href, siteOrigin);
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
            $a.attr('href', slugToRoute(resolved.slug, locale, resolved.hash));
            $a.attr('data-doc-slug', resolved.slug);
            if (resolved.hash) $a.attr('data-doc-hash', resolved.hash);
          }
        });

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

        let desc = '';
        $container.find('p').each((_, pEl) => {
          if (desc) return;
          const t = cleanText($(pEl).text());
          if (t.length >= 12 && !t.startsWith('定义于头文件') && !t.startsWith('Defined in header')) {
            desc = t.slice(0, 104);
          }
        });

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
          sourceUrl: `${siteOrigin}/w/${encodeURI(slug)}`,
          ...(prev ? { prev } : {}),
          ...(next ? { next } : {}),
        };

        const packPath = slugToPackPath(slug);
        let bucket = packMap.get(packPath);
        if (!bucket) {
          bucket = {};
          packMap.set(packPath, bucket);
        }
        bucket[slug] = pageObj;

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
        });
      }),
    );

    if ((i + BATCH_SIZE) % 2100 === 0 || i + BATCH_SIZE >= allHtml.length) {
      console.log(
        `[build-data:${locale}] Parsed ${Math.min(i + BATCH_SIZE, allHtml.length)}/${allHtml.length} pages...`,
      );
    }
  }

  // Write all sharded pack files in parallel batches
  const packEntries = Array.from(packMap.entries());
  let maxPackBytes = 0;
  let maxPackName = '';

  const WRITE_BATCH = 80;
  for (let i = 0; i < packEntries.length; i += WRITE_BATCH) {
    const slice = packEntries.slice(i, i + WRITE_BATCH);
    await Promise.all(
      slice.map(async ([packPath, pagesObj]) => {
        const outFile = path.join(outPacksDir, packPath);
        const payload = JSON.stringify(pagesObj);
        if (payload.length > maxPackBytes) {
          maxPackBytes = payload.length;
          maxPackName = packPath;
        }
        await fs.mkdir(path.dirname(outFile), { recursive: true });
        await fs.writeFile(outFile, payload);
      }),
    );
  }

  searchIndex.sort((a, b) => a.s.length - b.s.length || a.s.localeCompare(b.s));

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
    archiveDate,
    totals: {
      totalPages,
      cppPages,
      cPages,
      headersCount: headers.length,
      glossaryTerms: glossaryCount,
      totalFeaturesTracked,
    },
    standardGrowth: Object.values(growthMap).sort((a, b) => a.year - b.year),
    compilerSupportByStandard,
    domains: domains.slice(0, 14),
    corpusBreakdown: [
      {
        id: 'cpp-lib',
        label: locale === 'zh' ? 'C++ 标准库文档' : 'C++ Standard Library',
        count: cppPages - (domainCounts.get('language') || 0) - (domainCounts.get('header') || 0),
        pct:
          Math.round(
            ((cppPages - (domainCounts.get('language') || 0) - (domainCounts.get('header') || 0)) /
              Math.max(1, totalPages)) *
              1000,
          ) / 10,
      },
      {
        id: 'cpp-lang',
        label: locale === 'zh' ? 'C++ 核心语言规范' : 'C++ Core Language',
        count: domainCounts.get('language') || 0,
        pct: Math.round(((domainCounts.get('language') || 0) / Math.max(1, totalPages)) * 1000) / 10,
      },
      {
        id: 'c-ref',
        label: locale === 'zh' ? 'C 语言与标准库' : 'C Language & Library',
        count: cPages,
        pct: Math.round((cPages / Math.max(1, totalPages)) * 1000) / 10,
      },
      {
        id: 'headers',
        label: locale === 'zh' ? '标准库标头总览' : 'Standard Headers & Meta',
        count: (domainCounts.get('header') || 0) + metaPages,
        pct:
          Math.round(
            (((domainCounts.get('header') || 0) + metaPages) / Math.max(1, totalPages)) * 1000,
          ) / 10,
      },
    ],
    featuredProposals,
  };

  await Promise.all([
    fs.writeFile(path.join(outLocaleDir, 'search-index.json'), JSON.stringify(searchIndex)),
    fs.writeFile(path.join(outLocaleDir, 'nav-menus.json'), JSON.stringify(navMenus)),
    fs.writeFile(path.join(outLocaleDir, 'analytics.json'), JSON.stringify(analytics, null, 2)),
    fs.writeFile(path.join(outLocaleDir, 'headers.json'), JSON.stringify(headers)),
  ]);

  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(
    `[build-data:${locale}] Done in ${elapsed}s! Pages: ${totalPages}, Packs: ${packEntries.length} (max ${(maxPackBytes / 1024).toFixed(0)} KB @ ${maxPackName}), Menus: ${Object.keys(navMenus).length}, Headers: ${headers.length}, Proposals: ${featuredProposals.length}`,
  );

  return { refDir, localeDir, searchIndex };
}

async function main() {
  const t0 = Date.now();
  await fs.rm(OUT_DATA, { recursive: true, force: true });
  await fs.mkdir(OUT_DATA, { recursive: true });

  // Parse bilingual glossary first (lives inside zh archive) so both locales share total count
  const zhRefDir = await ensureLocaleReferenceDir(LOCALE_SOURCES.zh);
  const glossary = parseGlossary(path.join(zhRefDir, 'zh'));

  // Build ZH and EN datasets sequentially (keeps peak memory modest on CI runners)
  const zhResult = await buildLocaleDataset(LOCALE_SOURCES.zh, glossary.length);
  const enResult = await buildLocaleDataset(LOCALE_SOURCES.en, glossary.length);

  // Attach verified doc links with both ZH and EN labels to shared bilingual glossary
  const glossaryLinkedCount = attachGlossaryLinks(
    glossary,
    zhResult.searchIndex,
    enResult.searchIndex,
  );
  await fs.writeFile(path.join(OUT_DATA, 'glossary.json'), JSON.stringify(glossary));
  console.log(
    `[build-data] Linked ${glossaryLinkedCount}/${glossary.length} glossary terms (zh + en labels)`,
  );

  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(`[build-data] Bilingual build finished in ${elapsed}s!`);
}

main().catch((err) => {
  console.error('[build-data] FAILED:', err);
  process.exit(1);
});
