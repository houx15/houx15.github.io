import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import { load } from 'cheerio';
import { chromium } from 'playwright';
import { loadContent } from '../lib/content.mjs';
import { markdown } from '../lib/markdown.mjs';
import buildLabHouseV7 from '../src/_data/labHouseV7.js';
const { blockAnnouncesUnshownContent } = buildLabHouseV7;
import { computeBookPageMetrics } from '../src/assets/lab/v7/text-layout.js';
import { acquireSharedTestSite } from './helpers/site-build.mjs';

const ROOT = path.resolve('.');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

let builtSiteLeasePromise = null;
function ensureInPlaceSiteBuild() {
  if (!builtSiteLeasePromise) {
    builtSiteLeasePromise = acquireSharedTestSite(ROOT);
  }
  return builtSiteLeasePromise.then((l) => l.siteDir);
}
after(async () => {
  if (builtSiteLeasePromise) {
    const l = await builtSiteLeasePromise.catch(() => null);
    await l?.release();
  }
});

function makeSyntheticEntry({ type, slug, mdEn, mdZh = null }) {
  const parsedEn = matter(mdEn);
  const html = markdown.render(parsedEn.content);
  let zh;
  if (mdZh) {
    const parsedZh = matter(mdZh);
    const metaZh = { ...parsedEn.data, ...parsedZh.data, lang: 'zh-CN' };
    zh = {
      ...metaZh,
      type,
      slug,
      directory: path.join(ROOT, 'content', type, slug),
      html: markdown.render(parsedZh.content),
      isTranslation: true,
      headings: [],
      url: `/zh/${type}/${slug}/`,
      readingTime: 2,
    };
  }
  return {
    ...parsedEn.data,
    zh,
    type,
    slug,
    directory: path.join(ROOT, 'content', type, slug),
    html,
    headings: [],
    lang: parsedEn.data.lang || 'en',
    url: `/${type}/${slug}/`,
    readingTime: 2,
  };
}

function serveDir(rootDir, houseDataOverride = null) {
  const overrideJson = houseDataOverride ? Buffer.from(JSON.stringify(houseDataOverride), 'utf8') : null;
  const srv = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(u.pathname);
      if (overrideJson && rel === '/lab/house-v7-data.json') {
        res.writeHead(200, { 'content-type': MIME['.json'] });
        res.end(overrideJson);
        return;
      }
      if (rel.endsWith('/')) rel += 'index.html';
      const fp = path.resolve(rootDir, '.' + rel);
      if (!fp.startsWith(rootDir)) {
        res.writeHead(403).end();
        return;
      }
      const buf = await fs.readFile(fp);
      res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
      res.end(buf);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });
  return new Promise((resolve) => {
    srv.listen(0, '127.0.0.1', () => resolve({ server: srv, port: srv.address().port }));
  });
}

function normalizeTextStream(str) {
  return String(str || '').replace(/\s+/g, '');
}

function extractOrderedWords(str) {
  return (String(str || '').match(/[A-Za-z0-9]+(?:[._/'’-][A-Za-z0-9]+)*|[^\s]/gu) || []);
}

function expectedNoteFullText(note, langKey) {
  const parts = [];
  for (const pg of (note.pages || [])) {
    const kicker = (pg.kicker ? pg.kicker[langKey] : (pg.date || '')).trim();
    const heading = ((pg.heading || pg.title)?.[langKey] || '').trim();
    const sub = (pg.sub?.[langKey] || '').trim();
    const blocks = Array.isArray(pg.blocks?.[langKey]) ? pg.blocks[langKey] : null;
    const body = (pg.body?.[langKey] || '').trim();
    const srcLinks = Array.isArray(pg.sourceLinks?.[langKey]) ? pg.sourceLinks[langKey] : [];
    const srcLinksLead = Boolean(
      typeof pg.sourceLinksLead === 'object' ? pg.sourceLinksLead?.[langKey] : pg.sourceLinksLead
    );

    if (kicker) parts.push(kicker.toUpperCase());
    if (heading) parts.push(heading);
    if (sub) parts.push(sub);
    if (srcLinksLead && srcLinks.length > 0) {
      parts.push(srcLinks.map((l) => l.label).join(' · '));
    }
    if (blocks && blocks.length > 0) {
      blocks.forEach((blk, idx) => {
        if (blk.kind === 'ul' || blk.kind === 'ol') {
          const startNum = Number(blk.start) || 1;
          let topIdx = 0;
          (blk.items || []).forEach((it) => {
            if (it && typeof it === 'object') {
              const lk = it.listKind || blk.kind;
              const marker = it.marker !== undefined
                ? String(it.marker)
                : (lk === 'ol' ? `${startNum + topIdx}.` : '•');
              if (!(Number(it.depth) > 0)) topIdx++;
              parts.push(lk === 'ol' && marker ? `${marker} ${it.text}` : it.text);
            } else {
              parts.push(blk.kind === 'ol' ? `${startNum + topIdx}. ${it}` : it);
              topIdx++;
            }
          });
        } else if (blk.text) {
          parts.push(blk.text);
        }
        if (idx === 0 && srcLinks.length > 0 && !srcLinksLead) {
          parts.push(srcLinks.map((l) => l.label).join(' · '));
        }
      });
    } else if (body) {
      const paras = body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
      paras.forEach((p, idx) => {
        parts.push(p);
        if (idx === 0 && srcLinks.length > 0 && !srcLinksLead) {
          parts.push(srcLinks.map((l) => l.label).join(' · '));
        }
      });
    } else if (srcLinks.length > 0 && !srcLinksLead) {
      parts.push(srcLinks.map((l) => l.label).join(' · '));
    }
  }
  return parts.join(' ');
}

test('Reading note pagination and drawing share one computeBookPageMetrics function without silent line-drop break', async () => {
  const src = await fs.readFile(path.join(ROOT, 'src/assets/lab/v7/book-curl-canvas.js'), 'utf8');
  const calls = src.match(/computeBookPageMetrics\(/g) || [];
  assert.ok(calls.length >= 2, `Expected computeBookPageMetrics to be called by both pagination and drawing (found ${calls.length})`);
  assert.ok(!src.includes('maxBodyBottom + 2) break'), 'renderBookPageOffscreen must never silently drop wrapped lines with break');

  const mLeft = computeBookPageMetrics(450, 420, 'left', true);
  const mRight = computeBookPageMetrics(450, 420, 'right', true);
  assert.equal(mLeft.textW, mRight.textW, 'Left and right book pages must share identical textW');
  assert.equal(mLeft.bodyFont, mRight.bodyFont, 'Left and right book pages must share identical bodyFont');
  assert.ok(mLeft.padRight >= Math.round(450 * 0.12), 'Left page inner margin must clear the center spine fold');
});

test(
  'Item 1 & Item 4: every reading note in both languages at 390, 844, 960, 1366, 1440, 1512, 1920, and 2560 draws 100% of its words in exact order with no line wider than its page, real links are extracted, and unlinked words are never removed',
  { timeout: 180000 },
  async (t) => {
    const siteDir = await ensureInPlaceSiteBuild();
    const houseData = await buildLabHouseV7({
      root: ROOT,
      drafts: false,
      extraEntries: [
        makeSyntheticEntry({
          type: 'notes',
          slug: 'unlinked-tail-check',
          mdEn: [
            '---',
            'title: 第二篇测试笔记：无链接尾标保留与跨页完整性',
            'summary: 验证多篇读书笔记在所有窗口宽度下一字不漏且未附链接的文字绝不被删去。',
            "date: '2026-09-18'",
            'draft: false',
            'category: notes',
            'lang: zh-CN',
            '---',
            '',
            '**论文：** Unlinked Citation Header · 2026 年 9 月 · 在线全文 · PDF',
            '',
            '第一段正文核对所有句子按原有顺序完整绘制在书页之内，不会在翻页处丢失任何一行文字，也不会越过书脊中缝。',
            '',
            '## 方法与检验',
            '',
            '第二段补充较长的中英文混合句子（Empirical Copula, Bootstrap 95% confidence intervals, and multi-agent trajectory filtering）以检验不同页宽下的折行宽度。',
            '',
          ].join('\n'),
        }),
      ],
    });
    assert.ok(houseData.bookshelfBooks.length >= 2, 'Expected both real and synthetic notes in bookshelfBooks');

    const unlinkedNote = houseData.bookshelfBooks.find((b) => b.slug === 'unlinked-tail-check');
    assert.ok(unlinkedNote, 'Synthetic unlinked note must exist');
    assert.equal(unlinkedNote.pages[0].sourceLinks.zh.length, 0);
    assert.ok(unlinkedNote.pages[0].body.zh.includes('在线全文 · PDF'), 'Unlinked 在线全文 · PDF words must never be removed');

    const massNote = houseData.bookshelfBooks.find((b) => b.slug === 'mass-multi-agent-self-supervision');
    assert.ok(massNote, 'MASS note must exist');
    assert.deepEqual(
      massNote.pages[0].sourceLinks.zh,
      [
        { label: '在线全文', url: 'https://arxiv.org/html/2610.12176v1' },
        { label: 'PDF', url: 'https://arxiv.org/pdf/2610.12176v1' },
      ],
      'MASS note must extract real arxiv HTML and PDF links'
    );

    const { server, port } = await serveDir(siteDir, houseData);
    t.after(() => server.close());

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());

    const VIEWPORTS = [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
      { width: 960, height: 990 },
      { width: 1366, height: 768 },
      { width: 1440, height: 900 },
      { width: 1512, height: 860 },
      { width: 1920, height: 1080 },
      { width: 2560, height: 1300 },
    ];

    const page = await browser.newPage();

    for (const vp of VIEWPORTS) {
      await page.setViewportSize(vp);
      for (const [langKey, prefix] of [['en', ''], ['zh', '/zh']]) {
        for (const note of houseData.bookshelfBooks) {
          await page.goto(`http://127.0.0.1:${port}${prefix}/#notes/${encodeURIComponent(note.slug)}`, {
            waitUntil: 'networkidle',
          });
          await page.waitForSelector('.v7-bookshelf-scene');

          const isCanvas = await page.evaluate(() => Boolean(document.querySelector('[data-canvas-book]')));
          const expectedFull = expectedNoteFullText(note, langKey);
          const expectedWords = extractOrderedWords(expectedFull);

          if (isCanvas) {
            const report = await page.evaluate(() => {
              const stage = document.querySelector('[data-canvas-book]');
              return stage?.__v7BookInspection || null;
            });
            assert.ok(report && report.pages.length >= 1, `Missing canvas book inspection at ${vp.width}x${vp.height} ${langKey}`);

            const drawnTexts = [];
            for (const pg of report.pages) {
              for (const ln of pg.drawnLines) {
                drawnTexts.push(ln.text);
                assert.ok(
                  ln.width <= ln.maxWidth + 0.75,
                  `[${note.slug} ${langKey} ${vp.width}x${vp.height} p.${pg.pageNumber}] Line wider than textW (${ln.width.toFixed(2)} > ${ln.maxWidth}): "${ln.text}"`
                );
                assert.ok(
                  ln.xStart >= pg.padLeft - 0.5 && ln.xEnd <= pg.pageWidth - pg.padRight + 0.75,
                  `[${note.slug} ${langKey} ${vp.width}x${vp.height} p.${pg.pageNumber} ${pg.side}] Line crosses margin/fold ([${ln.xStart.toFixed(1)}..${ln.xEnd.toFixed(1)}] vs [${pg.padLeft}..${pg.pageWidth - pg.padRight}]): "${ln.text}"`
                );
              }
            }

            const actualWords = extractOrderedWords(drawnTexts.join(' '));
            assert.deepEqual(
              actualWords,
              expectedWords,
              `[${note.slug} ${langKey} ${vp.width}x${vp.height}] Canvas drawn words mismatch expected note words`
            );
            assert.equal(
              normalizeTextStream(drawnTexts.join('')),
              normalizeTextStream(expectedFull),
              `[${note.slug} ${langKey} ${vp.width}x${vp.height}] Canvas drawn character stream lost or altered characters`
            );

            if (note.slug === 'mass-multi-agent-self-supervision') {
              if (vp.height >= 800) {
                assert.ok(
                  report.contentPageCount >= 2 && report.contentPageCount <= 6,
                  `[${vp.width}x${vp.height} ${langKey}] MASS note content pages must be 2..6 (got ${report.contentPageCount})`
                );
                assert.ok(
                  report.spreadCount >= 1 && report.spreadCount <= 2,
                  `[${vp.width}x${vp.height} ${langKey}] MASS note must fit within 2 spreads (got ${report.spreadCount})`
                );
              }
              const allDrawn = report.pages.flatMap((p) => p.drawnLines);
              const dotLines = allDrawn.filter((l) => l.type === 'listItem' && l.hasDot);
              assert.equal(dotLines.length, 3, `[${vp.width}x${vp.height} ${langKey}] MASS note must draw 3 painted-ink bullet dots`);
              assert.ok(
                allDrawn.some((l) => l.type === 'h2' && l.text.includes('第一部分')),
                `[${vp.width}x${vp.height} ${langKey}] MASS note must render h2 subheading on its own line`
              );
              assert.ok(
                allDrawn.some((l) => l.type === 'h3' && l.text.includes('1. 研究问题')),
                `[${vp.width}x${vp.height} ${langKey}] MASS note must render h3 subheading on its own line`
              );

              // Item 3: "查阅全文" stays strictly on the last content page and has >= 1 full line of air above it
              for (let pIdx = 0; pIdx < report.pages.length - 1; pIdx++) {
                assert.equal(
                  report.pages[pIdx].links.some((lk) => lk.isColophon),
                  false,
                  `[${vp.width}x${vp.height} ${langKey}] Colophon link must not appear before last page (found on p.${pIdx + 1})`
                );
              }
              const lastPg = report.pages[report.pages.length - 1];
              assert.equal(
                lastPg.links.some((lk) => lk.isColophon),
                true,
                `[${vp.width}x${vp.height} ${langKey}] Colophon link must appear on last content page`
              );
              assert.ok(
                lastPg.colophonAirPx !== null && lastPg.colophonAirPx >= lastPg.bodyLh - 1.5,
                `[${vp.width}x${vp.height} ${langKey}] "查阅全文" must have >= 1 line of air above it (got ${lastPg.colophonAirPx?.toFixed(1)}px vs bodyLh=${lastPg.bodyLh?.toFixed(1)}px)`
              );

              const domLinks = await page.evaluate(() =>
                [...document.querySelectorAll('.v7-canvas-book-link')].map((a) => {
                  const r = a.getBoundingClientRect();
                  return {
                    href: a.getAttribute('href'),
                    text: a.textContent.trim(),
                    w: r.width,
                    h: r.height,
                    left: r.left,
                    right: r.right,
                    top: r.top,
                    bottom: r.bottom,
                  };
                })
              );
              const htmlLink = domLinks.find((l) => l.text === '在线全文');
              const pdfLink = domLinks.find((l) => l.text === 'PDF');
              assert.ok(htmlLink && htmlLink.href === 'https://arxiv.org/html/2610.12176v1', `Missing 在线全文 link on canvas at ${vp.width}x${vp.height}`);
              assert.ok(pdfLink && pdfLink.href === 'https://arxiv.org/pdf/2610.12176v1', `Missing PDF link on canvas at ${vp.width}x${vp.height}`);
              assert.ok(htmlLink.w >= 43.5 && htmlLink.h >= 43.5 && pdfLink.w >= 43.5 && pdfLink.h >= 43.5, 'Canvas note links must be >= 44px');
              assert.ok(htmlLink.right <= pdfLink.left + 0.5, 'Canvas 在线全文 and PDF hit targets must not overlap');
            }
          } else {
            // Portrait DOM single-page book (e.g. 390x844)
            const collected = [];
            let sawHtmlLink = false;
            let sawPdfLink = false;
            let dotCount = 0;
            let portraitPages = 0;
            for (let guard = 0; guard < 24; guard++) {
              portraitPages++;
              const hasNextPage = (await page.locator('#v7-note-next').count()) > 0;
              const snap = await page.evaluate(() => {
                const body = document.getElementById('v7-note-measure-body');
                const parts = [];
                let pageDots = 0;
                for (const ch of body.children) {
                  if (ch.classList.contains('v7-note-single-colophon')) {
                    continue;
                  }
                  if (ch.classList.contains('v7-note-single-kicker')) {
                    parts.push(ch.textContent.trim().toUpperCase());
                  } else if (ch.classList.contains('v7-note-source-links')) {
                    const labels = [...ch.querySelectorAll('a')].map((a) => a.textContent.trim());
                    parts.push(labels.join(' · '));
                  } else if (ch.classList.contains('v7-ink-list')) {
                    for (const li of ch.querySelectorAll('li')) {
                      if (li.querySelector('.v7-ink-dot')) pageDots++;
                      parts.push(li.textContent.trim());
                    }
                  } else {
                    parts.push(ch.textContent.trim());
                  }
                }
                const links = [...body.querySelectorAll('.v7-note-source-link')].map((a) => {
                  const r = a.getBoundingClientRect();
                  return { href: a.getAttribute('href'), text: a.textContent.trim(), w: r.width, h: r.height, left: r.left, right: r.right };
                });
                const colophonEl = body.querySelector('.v7-note-single-colophon a');
                let colophonAir = null;
                let proseLh = 22;
                const sampleProse = body.querySelector('.v7-note-single-prose');
                if (sampleProse) {
                  proseLh = parseFloat(getComputedStyle(sampleProse).lineHeight) || 22;
                }
                if (colophonEl) {
                  const colWrap = body.querySelector('.v7-note-single-colophon');
                  const prev = colWrap.previousElementSibling;
                  if (prev) {
                    const rng = document.createRange();
                    rng.selectNodeContents(colophonEl);
                    const glyphRect = rng.getBoundingClientRect();
                    colophonAir = glyphRect.top - prev.getBoundingClientRect().bottom;
                  }
                }
                const lineOverflow = [...body.children].some((el) => el.scrollWidth > body.clientWidth + 1);
                return {
                  parts,
                  links,
                  pageDots,
                  hasColophon: Boolean(colophonEl),
                  colophonText: colophonEl ? colophonEl.textContent.trim() : '',
                  colophonAir,
                  proseLh,
                  overflowY: body.scrollHeight > body.clientHeight + 1,
                  lineOverflow,
                };
              });
              assert.equal(snap.overflowY, false, `[${note.slug} ${langKey} ${vp.width}x${vp.height}] Portrait note page overflowed vertically`);
              assert.equal(snap.lineOverflow, false, `[${note.slug} ${langKey} ${vp.width}x${vp.height}] Portrait note line wider than page`);
              if (hasNextPage) {
                assert.equal(snap.hasColophon, false, `[${note.slug} ${langKey} ${vp.width}x${vp.height}] Colophon must stay on the last page only`);
              } else {
                assert.equal(snap.hasColophon, true, `[${note.slug} ${langKey} ${vp.width}x${vp.height}] Last page must show colophon link`);
                assert.equal(snap.colophonText, langKey === 'zh' ? '查阅全文' : 'Read full note');
                if (snap.colophonAir !== null) {
                  assert.ok(
                    snap.colophonAir >= snap.proseLh * 0.95,
                    `[${note.slug} ${langKey} ${vp.width}x${vp.height}] Portrait colophon needs >= 1 line of air (got ${snap.colophonAir.toFixed(1)}px vs lh=${snap.proseLh.toFixed(1)}px)`
                  );
                }
              }
              dotCount += snap.pageDots;
              collected.push(...snap.parts);
              if (snap.links.some((l) => l.text === '在线全文' && l.href === 'https://arxiv.org/html/2610.12176v1' && l.w >= 43.5 && l.h >= 43.5)) {
                sawHtmlLink = true;
              }
              if (snap.links.some((l) => l.text === 'PDF' && l.href === 'https://arxiv.org/pdf/2610.12176v1' && l.w >= 43.5 && l.h >= 43.5)) {
                sawPdfLink = true;
              }
              if (snap.links.length === 2) {
                assert.ok(snap.links[0].right <= snap.links[1].left + 0.5, 'Portrait 在线全文 and PDF links must not overlap');
              }

              if (!hasNextPage) break;
              await page.locator('#v7-note-next').click();
            }

            const actualWords = extractOrderedWords(collected.join(' '));
            assert.deepEqual(
              actualWords,
              expectedWords,
              `[${note.slug} ${langKey} ${vp.width}x${vp.height}] Portrait drawn words mismatch expected note words`
            );
            if (note.slug === 'mass-multi-agent-self-supervision') {
              assert.ok(sawHtmlLink && sawPdfLink, 'Portrait MASS note must render real 在线全文 and PDF links');
              assert.equal(dotCount, 3, 'Portrait MASS note must render 3 painted-ink bullet dots');
              assert.ok(portraitPages >= 2 && portraitPages <= 6, `Portrait MASS note must take 2..6 pages (got ${portraitPages})`);
            }
          }
        }
      }
    }

    await page.close();
  }
);


test(
  'Audit of all other paged views (Articles excerpt, Papers offprint, Album, Projects summary, Places postcard) + Beijing postcard provenance',
  { timeout: 150000 },
  async (t) => {
    const siteDir = await ensureInPlaceSiteBuild();
    const houseData = JSON.parse(await fs.readFile(path.join(siteDir, 'lab/house-v7-data.json'), 'utf8'));

    // Provenance check: Higgz Technology & UNICEF must not appear on the China/Beijing postcard
    const beijingPin = houseData.travelPins.find((p) => p.id === 'place-china' || p.id === 'pin-beijing');
    assert.ok(beijingPin, 'place-china must exist');
    for (const bad of ['Higgz', '悉之', 'UNICEF', '儿童基金会']) {
      assert.ok(!beijingPin.note.en.includes(bad), `China/Beijing EN postcard must not claim unsourced "${bad}"`);
      assert.ok(!beijingPin.note.zh.includes(bad), `China/Beijing ZH postcard must not claim unsourced "${bad}"`);
      assert.ok(!(beijingPin.frontPlaces?.en || '').includes(bad), `China/Beijing EN front must not claim "${bad}"`);
      assert.ok(!(beijingPin.frontPlaces?.zh || '').includes(bad), `China/Beijing ZH front must not claim "${bad}"`);
    }
    assert.ok(beijingPin.note.en.includes('Tsinghua University') && beijingPin.note.en.includes('Peking University'));

    const { server, port } = await serveDir(siteDir);
    t.after(() => server.close());

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());
    const page = await browser.newPage();

    for (const vp of [{ width: 390, height: 664 }, { width: 960, height: 990 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
      await page.setViewportSize(vp);
      for (const [langKey, prefix] of [['en', ''], ['zh', '/zh']]) {
        // 1. Articles opening excerpt completeness
        const sampleArt = houseData.articlesStack.items.find((a) => !a.directUrl && (a.opening[langKey] || []).join('').length > 220);
        await page.goto(`http://127.0.0.1:${port}${prefix}/#desk/${encodeURIComponent(sampleArt.slug)}`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#v7-excerpt-prose');
        const artChunks = [];
        for (let k = 0; k < 20; k++) {
          const snap = await page.evaluate(() => {
            const el = document.getElementById('v7-excerpt-prose');
            return {
              text: [...el.children].map((c) => c.textContent).join('\n\n'),
              overW: el.scrollWidth > el.clientWidth + 1,
              overH: el.scrollHeight > el.clientHeight + 1,
            };
          });
          assert.ok(!snap.overW && !snap.overH, `Article excerpt overflow at ${vp.width}x${vp.height} ${langKey}`);
          artChunks.push(snap.text);
          if ((await page.locator('#v7-art-leaf-next').count()) === 0) break;
          await page.click('#v7-art-leaf-next');
        }
        assert.equal(
          normalizeTextStream(artChunks.join('')),
          normalizeTextStream(sampleArt.opening[langKey].join('\n\n')),
          `Article excerpt lost text across pages at ${vp.width}x${vp.height} ${langKey}`
        );

        // 2. Published Paper abstract completeness
        const pubPaper = houseData.publishedPapers[0];
        await page.goto(`http://127.0.0.1:${port}${prefix}/#papers/published/${encodeURIComponent(pubPaper.id)}`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#v7-offprint-flow');
        const paperChunks = [];
        for (let k = 0; k < 20; k++) {
          const snap = await page.evaluate(() => {
            const flow = document.getElementById('v7-offprint-flow');
            const p = flow.querySelector('.v7-offprint-prose');
            return {
              text: p ? p.textContent : '',
              overW: flow.scrollWidth > flow.clientWidth + 1,
              overH: flow.scrollHeight > flow.clientHeight + 1,
            };
          });
          assert.ok(!snap.overW && !snap.overH, `Paper offprint overflow at ${vp.width}x${vp.height} ${langKey}`);
          if (snap.text) paperChunks.push(snap.text);
          if ((await page.locator('#v7-offprint-next').count()) === 0) break;
          await page.click('#v7-offprint-next');
        }
        assert.equal(
          normalizeTextStream(paperChunks.join('')),
          normalizeTextStream(pubPaper.abstract[langKey]),
          `Paper offprint lost abstract words at ${vp.width}x${vp.height} ${langKey}`
        );

        // 3. Projects computer summary completeness
        const mindProj = houseData.projectsDirectory.items.find((p) => p.slug === 'mind-imprint');
        await page.goto(`http://127.0.0.1:${port}${prefix}/#projects/learning-apps/mind-imprint`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#v7-os-proj-summary');
        const projChunks = [];
        for (let k = 0; k < 12; k++) {
          const txt = await page.$eval('#v7-os-proj-summary', (el) => el.textContent);
          projChunks.push(txt);
          if ((await page.locator('#v7-os-sum-next').count()) === 0) break;
          await page.click('#v7-os-sum-next');
        }
        assert.equal(
          normalizeTextStream(projChunks.join('')),
          normalizeTextStream(mindProj.summary[langKey]),
          `Project summary lost words at ${vp.width}x${vp.height} ${langKey}`
        );

        // 4. Places Beijing postcard back completeness
        await page.goto(`http://127.0.0.1:${port}${prefix}/#places/pin-beijing?back=1`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#v7-postcard-body');
        const placeChunks = [];
        for (let k = 0; k < 12; k++) {
          const txt = await page.$eval('#v7-postcard-body', (el) => el.textContent);
          placeChunks.push(txt);
          if ((await page.locator('#v7-postcard-page-next').count()) === 0) break;
          await page.click('#v7-postcard-page-next');
        }
        assert.equal(
          normalizeTextStream(placeChunks.join('')),
          normalizeTextStream(beijingPin.note[langKey]),
          `Beijing postcard lost words at ${vp.width}x${vp.height} ${langKey}`
        );
      }
    }

    await page.close();
  }
);


test(
  'Item 2: phone 390x664 and 390x844 round brass edge arrow buttons show only where there is more, never cover objects/plates, have >=44px targets & SR labels with no visible words, bring every object/door whole, and honor reduced motion',
  { timeout: 120000 },
  async (t) => {
    const siteDir = await ensureInPlaceSiteBuild();
    const { server, port } = await serveDir(siteDir);
    t.after(() => server.close());

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());

    for (const vp of [{ width: 390, height: 664 }, { width: 390, height: 844 }]) {
      const ctx = await browser.newContext({ viewport: vp, reducedMotion: 'reduce' });
      try {
        const page = await ctx.newPage();

        // On floor plan (#plan), pan buttons must be hidden
        await page.goto(`http://127.0.0.1:${port}/#plan`, { waitUntil: 'networkidle' });
        await page.waitForSelector('.v7-hotspot.is-floorplan-wing');
        const onPlan = await page.evaluate(() => ({
          leftHidden: document.getElementById('v7-room-pan-left').hidden,
          rightHidden: document.getElementById('v7-room-pan-right').hidden,
        }));
        assert.equal(onPlan.leftHidden, true);
        assert.equal(onPlan.rightHidden, true);

        for (const roomId of ['study', 'workshop', 'studio']) {
          await page.goto(`http://127.0.0.1:${port}/#${roomId}`, { waitUntil: 'networkidle' });
          await page.waitForSelector('[data-hotspot-id]');
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));

          const inspectStop = () =>
            page.evaluate(() => {
              const vpEl = document.getElementById('v7-scroll-viewport');
              const lBtn = document.getElementById('v7-room-pan-left');
              const rBtn = document.getElementById('v7-room-pan-right');
              const visibleTextOf = (btn) => {
                const clone = btn.cloneNode(true);
                clone.querySelectorAll('.v7-sr-only').forEach((n) => n.remove());
                return clone.textContent.trim();
              };
              const hotspots = [...document.querySelectorAll('#v7-hotspot-layer .v7-hotspot')].map((el) => {
                const r = el.getBoundingClientRect();
                return {
                  id: el.dataset.hotspotId,
                  left: r.left,
                  right: r.right,
                  top: r.top,
                  bottom: r.bottom,
                  whole: r.left >= -2 && r.right <= window.innerWidth + 2,
                };
              });
              const plates = (window.__v7PlateMetrics || []).map((p) => ({
                label: p.label,
                left: p.cx - vpEl.scrollLeft - p.outerW * 0.5,
                right: p.cx - vpEl.scrollLeft + p.outerW * 0.5,
                top: p.cy - 12,
                bottom: p.cy + 12,
              }));
              const checkBtn = (btn) => {
                if (btn.hidden) return { visible: false };
                const r = btn.getBoundingClientRect();
                const overlapsHotspot = hotspots.filter(
                  (h) => !(r.right <= h.left + 1 || r.left >= h.right - 1 || r.bottom <= h.top + 1 || r.top >= h.bottom - 1)
                );
                const overlapsPlate = plates.filter(
                  (p) => !(r.right <= p.left + 1 || r.left >= p.right - 1 || r.bottom <= p.top + 1 || r.top >= p.bottom - 1)
                );
                return {
                  visible: true,
                  w: r.width,
                  h: r.height,
                  aria: btn.getAttribute('aria-label') || '',
                  visibleWords: visibleTextOf(btn),
                  animName: getComputedStyle(btn).animationName,
                  overlapsHotspot,
                  overlapsPlate,
                };
              };
              return {
                scrollLeft: vpEl.scrollLeft,
                left: checkBtn(lBtn),
                right: checkBtn(rBtn),
                wholeIds: hotspots.filter((h) => h.whole).map((h) => h.id),
                allIds: hotspots.map((h) => h.id),
              };
            });

          const startSnap = await inspectStop();
          assert.equal(startSnap.left.visible, true, `${roomId} ${vp.width}x${vp.height}: left brass arrow must show at start`);
          assert.equal(startSnap.right.visible, true, `${roomId} ${vp.width}x${vp.height}: right brass arrow must show at start`);
          for (const side of ['left', 'right']) {
            const b = startSnap[side];
            assert.ok(b.w >= 43.5 && b.h >= 43.5, `${roomId} ${side} button must be >= 44px`);
            assert.ok(b.aria.length >= 4, `${roomId} ${side} button must have aria-label`);
            assert.equal(b.visibleWords, '', `${roomId} ${side} button must have zero visible words`);
            assert.equal(b.animName, 'none', `${roomId} ${side} button must not animate`);
            assert.deepEqual(b.overlapsHotspot, [], `${roomId} ${side} button overlaps object hotspot at start`);
            assert.deepEqual(b.overlapsPlate, [], `${roomId} ${side} button overlaps plate at start`);
          }

          const seenWhole = new Set(startSnap.wholeIds);

          // Tap Right until right button disappears (reducedMotion: instant scroll on click!)
          for (let step = 0; step < 5; step++) {
            const cur = await inspectStop();
            if (!cur.right.visible) break;
            const prevSl = cur.scrollLeft;
            await page.click('#v7-room-pan-right');
            const after = await inspectStop();
            assert.ok(after.scrollLeft > prevSl, `${roomId}: tapping right arrow must advance scrollLeft immediately under reduced motion`);
            for (const id of after.wholeIds) seenWhole.add(id);
            if (after.left.visible) {
              assert.deepEqual(after.left.overlapsHotspot, []);
              assert.deepEqual(after.left.overlapsPlate, []);
            }
            if (after.right.visible) {
              assert.deepEqual(after.right.overlapsHotspot, []);
              assert.deepEqual(after.right.overlapsPlate, []);
            }
          }
          const rightEndSnap = await inspectStop();
          assert.equal(rightEndSnap.right.visible, false, `${roomId}: right button must hide when rightmost door stands whole`);
          assert.equal(rightEndSnap.left.visible, true, `${roomId}: left button must show at rightmost stop`);

          // Now tap Left all the way to the leftmost stop!
          for (let step = 0; step < 6; step++) {
            const cur = await inspectStop();
            if (!cur.left.visible) break;
            const prevSl = cur.scrollLeft;
            await page.click('#v7-room-pan-left');
            const after = await inspectStop();
            assert.ok(after.scrollLeft < prevSl, `${roomId}: tapping left arrow must decrease scrollLeft`);
            for (const id of after.wholeIds) seenWhole.add(id);
            if (after.left.visible) {
              assert.deepEqual(after.left.overlapsHotspot, []);
              assert.deepEqual(after.left.overlapsPlate, []);
            }
            if (after.right.visible) {
              assert.deepEqual(after.right.overlapsHotspot, []);
              assert.deepEqual(after.right.overlapsPlate, []);
            }
          }
          const leftEndSnap = await inspectStop();
          assert.equal(leftEndSnap.left.visible, false, `${roomId}: left button must hide when leftmost door stands whole`);
          assert.equal(leftEndSnap.right.visible, true, `${roomId}: right button must show at leftmost stop`);

          // Every single object & door in the room must stand whole on at least one stop!
          for (const id of startSnap.allIds) {
            assert.ok(
              seenWhole.has(id),
              `${roomId} ${vp.width}x${vp.height}: object/door "${id}" never stood whole on any tap stop (seen: ${[...seenWhole].join(', ')})`
            );
          }
        }

        // At 1440x900 where every object and door already stands whole, neither pan button should clutter the painting
        await page.setViewportSize({ width: 1440, height: 900 });
        for (const roomId of ['study', 'workshop', 'studio']) {
          await page.goto(`http://127.0.0.1:${port}/#${roomId}`, { waitUntil: 'networkidle' });
          await page.waitForSelector('[data-hotspot-id]');
          await page.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
          const wideCheck = await page.evaluate(() => ({
            leftHidden: document.getElementById('v7-room-pan-left').hidden,
            rightHidden: document.getElementById('v7-room-pan-right').hidden,
          }));
          assert.equal(wideCheck.leftHidden, true, `1440x900 ${roomId}: left pan button must be hidden`);
          assert.equal(wideCheck.rightHidden, true, `1440x900 ${roomId}: right pan button must be hidden`);
        }
      } finally {
        await ctx.close();
      }
    }
  }
);

test(
  'Item 3: English race names fit whole without touching or crossing lower card edges at 844x390 and 640x400',
  { timeout: 60000 },
  async (t) => {
    const siteDir = await ensureInPlaceSiteBuild();
    const { server, port } = await serveDir(siteDir);
    t.after(() => server.close());

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());
    const page = await browser.newPage();

    for (const vp of [{ width: 844, height: 390 }, { width: 640, height: 400 }, { width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(vp);
      await page.goto(`http://127.0.0.1:${port}/#sport`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.v7-bib-card');
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

      const cards = await page.evaluate(() =>
        [...document.querySelectorAll('.v7-bib-card')].map((card) => {
          const hit = card.querySelector('.v7-painted-card-hit');
          const title = card.querySelector('.v7-painted-card-title');
          const cr = card.getBoundingClientRect();
          const tr = title.getBoundingClientRect();
          return {
            name: title.textContent.trim(),
            fontPx: parseFloat(getComputedStyle(title).fontSize),
            scrollH: hit.scrollHeight,
            clientH: hit.clientHeight,
            bottomClearance: cr.bottom - tr.bottom,
            inViewport: cr.left >= 0 && cr.right <= window.innerWidth + 1 && cr.top >= 0 && cr.bottom <= window.innerHeight + 1,
          };
        })
      );

      assert.equal(cards.length, 9);
      for (const c of cards) {
        assert.ok(c.inViewport, `[${vp.width}x${vp.height}] Card "${c.name}" out of viewport`);
        assert.ok(
          c.scrollH <= c.clientH + 0.5 && c.bottomClearance >= 1.2,
          `[${vp.width}x${vp.height}] Race "${c.name}" touches or crosses bottom edge (clearance=${c.bottomClearance.toFixed(2)}px, scrollH=${c.scrollH} vs clientH=${c.clientH})`
        );
        const minExpected = vp.width >= 844 && vp.height <= 900 && vp.width > vp.height ? 13.9 : 11.5;
        assert.ok(c.fontPx >= minExpected, `[${vp.width}x${vp.height}] Race "${c.name}" font ${c.fontPx}px < ${minExpected}px`);
      }
    }

    await page.close();
  }
);

// Independent raw-HTML block parser (written in the test without calling labHouseV7's selector)
// to verify Must-hold #5, Review-4 items 1–6, and Review-5 items 1–4.
function independentConvertMathMl($, katexEl) {
  const $k = $(katexEl);
  if ($k.closest('.katex-display').length > 0 || $k.hasClass('katex-error')) return null;
  const math = $k.find('.katex-mathml math').first();
  if (!math.length || math.attr('display') === 'block') return null;
  const sem = math.children('semantics').first();
  const roots = sem.length ? sem.children().not('annotation, annotation-xml').toArray() : math.children().toArray();
  if (!roots.length) return null;

  const supSrc = '0123456789+-−()abcdefghijklmnoprstuvwxyzABDEGHIJKLMNOPRTUVW';
  const supDst = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁽⁾ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻᴬᴮᴰᴱᴳᴴᴵᴶᴷᴸᴹᴺᴼᴾᴿᵀᵁⱽᵂ';
  const subSrc = '0123456789+-−()aehijklmnoprstuvx';
  const subDst = '₀₁₂₃₄₅₆₇₈₉₊₋₋₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ';
  const supMap = Object.fromEntries(Array.from(supSrc).map((c, i) => [c, Array.from(supDst)[i]]));
  const subMap = Object.fromEntries(Array.from(subSrc).map((c, i) => [c, Array.from(subDst)[i]]));
  const letterRe = /^[A-Za-z\u0391-\u03A9\u03B1-\u03C9\u03D1\u03D5\u03D6\u03F1\u03F5]$/;
  const namedOps = new Set('log ln exp sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh lim sup inf max min arg det dim ker deg gcd Pr Var Cov'.split(' '));

  const tagOf = (n) => (n?.type === 'tag' ? (n.tagName || '').toLowerCase() : '');
  const okVar = ($el) => {
    const mv = ($el.attr('mathvariant') || '').trim();
    return !mv || mv === 'normal';
  };
  const leaf = ($el) => ($el.children().length === 0 && okVar($el) ? $el.text().trim() : null);

  const mapScript = (sn, mp, allowPrime) => {
    const $s = $(sn);
    if (!okVar($s)) return null;
    const toks = tagOf(sn) === 'mrow' ? $s.children().toArray() : [sn];
    if (!toks.length) return null;
    if (allowPrime && toks.length === 1 && tagOf(toks[0]) === 'mo') {
      const p = leaf($(toks[0]));
      if (p === '′' || p === "'" || p === '″') return p === "'" ? '′' : p;
    }
    let res = '';
    for (const tk of toks) {
      const tt = tagOf(tk);
      if (tt !== 'mi' && tt !== 'mn' && tt !== 'mo') return null;
      const v = leaf($(tk));
      if (!v) return null;
      if (tt === 'mi' && (v.length !== 1 || !/^[A-Za-z]$/.test(v))) return null;
      if (tt === 'mn' && !/^\d+$/.test(v)) return null;
      if (tt === 'mo' && !/^[+\-−()]$/.test(v)) return null;
      for (const ch of Array.from(v)) {
        if (!mp[ch]) return null;
        res += mp[ch];
      }
    }
    return res || null;
  };

  const walkRow = (nodes) => {
    const list = [];
    for (const nd of nodes) {
      if (nd.type === 'text') {
        if (String(nd.data || '').trim()) return null;
        continue;
      }
      const p = walkNode(nd);
      if (!p) return null;
      if (p.kind !== 'empty') list.push(p);
    }
    if (list.length === 1 || (list.length === 2 && list[1].kind === 'funcApp')) return list[0];
    let s = '';
    for (let i = 0; i < list.length; i++) {
      const cur = list[i];
      const prev = i > 0 ? list[i - 1] : null;
      const next = i + 1 < list.length ? list[i + 1] : null;
      if (cur.kind === 'funcApp') {
        if (prev && next && !['open', 'close', 'sep', 'postfix'].includes(next.kind) && !s.endsWith(' ')) s += ' ';
        continue;
      }
      if (cur.kind === 'space') {
        if (s && !s.endsWith(' ')) s += ' ';
        continue;
      }
      if (cur.kind === 'pm') {
        const unary = !prev || ['open', 'sep', 'rel', 'bin', 'pm', 'prefix'].includes(prev.kind);
        if (unary) {
          if (prev && ['rel', 'bin', 'sep'].includes(prev.kind) && !s.endsWith(' ')) s += ' ';
          s += cur.text;
        } else {
          if (s && !s.endsWith(' ')) s += ' ';
          s += cur.text;
          if (next && next.kind !== 'close' && next.kind !== 'sep') s += ' ';
        }
        continue;
      }
      if (cur.kind === 'rel' || cur.kind === 'bin') {
        if (s && !s.endsWith(' ')) s += ' ';
        s += cur.text;
        if (next && next.kind !== 'close' && next.kind !== 'sep') s += ' ';
        continue;
      }
      if (cur.kind === 'sep') {
        s = s.trimEnd() + cur.text;
        if (next && next.kind !== 'close') s += ' ';
        continue;
      }
      if (cur.kind === 'close' || cur.kind === 'postfix') {
        s = s.trimEnd() + cur.text;
        continue;
      }
      if (cur.kind === 'namedOp') {
        if (prev && ['atom', 'close', 'namedOp'].includes(prev.kind) && !s.endsWith(' ')) s += ' ';
        s += cur.text;
        if (next && ['atom', 'namedOp', 'prefix'].includes(next.kind)) s += ' ';
        continue;
      }
      if (prev && prev.kind === 'namedOp' && cur.kind !== 'open' && !s.endsWith(' ')) s += ' ';
      s += cur.text;
    }
    const clean = s.replace(/\s+/g, ' ').trim();
    return clean ? { kind: 'atom', text: clean } : { kind: 'empty', text: '' };
  };

  const walkNode = (nd) => {
    const tg = tagOf(nd);
    if (!tg) return null;
    const $n = $(nd);
    if (!okVar($n)) return null;
    if (tg === 'mrow') return walkRow($n.contents().toArray());
    if (tg === 'mspace') return $n.children().length === 0 ? { kind: 'space', text: ' ' } : null;
    if (tg === 'mn') {
      const t = leaf($n);
      return t && /^\d+(?:\.\d+)?$/.test(t) ? { kind: 'atom', text: t } : null;
    }
    if (tg === 'mi') {
      const t = leaf($n);
      if (t === null) return null;
      if (!t) return { kind: 'empty', text: '' };
      if (namedOps.has(t)) return { kind: 'namedOp', text: t };
      if (letterRe.test(t)) return { kind: 'atom', text: t };
      if (t === '∇') return { kind: 'prefix', text: '∇' };
      if (t === '∥' || t === '|' || t === '/') return { kind: 'atom', text: t };
      return null;
    }
    if (tg === 'mo') {
      const op = leaf($n);
      if (op === null) return null;
      if (!op) return { kind: 'empty', text: '' };
      if (op === '\u2061' || op === '\u2062' || op === '\u2063') return { kind: 'funcApp', text: '' };
      if (/^[(\[{⟨⌈⌊]$/.test(op)) return { kind: 'open', text: op };
      if (/^[)\]}⟩⌉⌋]$/.test(op)) return { kind: 'close', text: op };
      if (op === ',' || op === ';' || op === ':') return { kind: 'sep', text: op };
      if (/^[!%'′″°]$/.test(op)) return { kind: 'postfix', text: op };
      if (/^[=≠<>≤≥≪≫≈∼≃≅≡∝∈∉⊂⊆⊃⊇→←↔↦⇒⇐⇔⊥]$/.test(op)) return { kind: 'rel', text: op };
      if (/^[+−\-±∓]$/.test(op)) return { kind: 'pm', text: op === '-' ? '−' : op };
      if (/^[×·⋅∗÷/∪∩⊕⊗]$/.test(op)) return { kind: 'bin', text: op };
      if (/^[¬∀∃∂∇]$/.test(op)) return { kind: 'prefix', text: op };
      if (op === '|' || op === '‖' || op === '∥') return { kind: 'atom', text: op === '‖' ? '∥' : op };
      return null;
    }
    if (tg === 'msup' || tg === 'msub' || tg === 'msubsup') {
      const k = $n.children().toArray();
      if (k.length !== (tg === 'msubsup' ? 3 : 2)) return null;
      const $b = $(k[0]);
      if ($b.is('msup, msub, msubsup, msqrt') || $b.find('msup, msub, msubsup, msqrt').length > 0) return null;
      const b = walkNode(k[0]);
      if (!b?.text) return null;
      const outKind = b.kind === 'namedOp' ? 'namedOp' : 'atom';
      if (tg === 'msup') {
        const sup = mapScript(k[1], supMap, true);
        return sup ? { kind: outKind, text: b.text + sup } : null;
      }
      if (tg === 'msub') {
        const sub = mapScript(k[1], subMap, false);
        return sub ? { kind: outKind, text: b.text + sub } : null;
      }
      const sub = mapScript(k[1], subMap, false);
      const sup = mapScript(k[2], supMap, true);
      return sub && sup ? { kind: outKind, text: b.text + sub + sup } : null;
    }
    if (tg === 'mover') {
      const k = $n.children().toArray();
      if (k.length !== 2 || tagOf(k[0]) !== 'mi') return null;
      const ltr = leaf($(k[0]));
      const acc = leaf($(k[1]));
      return (ltr && letterRe.test(ltr) && (acc === '^' || acc === 'ˆ' || acc === '\u0302'))
        ? { kind: 'atom', text: `${ltr}\u0302`.normalize('NFC') }
        : null;
    }
    if (tg === 'msqrt') {
      let k = $n.children().toArray();
      if (k.length === 1 && tagOf(k[0]) === 'mrow' && okVar($(k[0]))) k = $(k[0]).children().toArray();
      if (k.length !== 1) return null;
      const kt = tagOf(k[0]);
      if (kt === 'mn') {
        const num = walkNode(k[0]);
        return num ? { kind: 'atom', text: `√${num.text}` } : null;
      }
      if (kt === 'mi') {
        const ltr = leaf($(k[0]));
        return ltr && letterRe.test(ltr) ? { kind: 'atom', text: `√${ltr}` } : null;
      }
      if (kt === 'msub') {
        const sk = $(k[0]).children().toArray();
        if (sk.length !== 2 || tagOf(sk[0]) !== 'mi') return null;
        const ltr = leaf($(sk[0]));
        const sub = mapScript(sk[1], subMap, false);
        return ltr && letterRe.test(ltr) && sub ? { kind: 'atom', text: `√${ltr}${sub}` } : null;
      }
      return null;
    }
    return null;
  };

  const out = walkRow(roots);
  return out?.text || null;
}

function independentExtractSourceBlocks(rawHtml, { entryUrl = '/' } = {}) {
  const $ = load(rawHtml || '');
  $('style, script, link, noscript, nav, section.footnotes, a.footnote-backref, hr.footnotes-sep').remove();
  $('sup').each((_, sup) => {
    const $s = $(sup);
    if ($s.hasClass('footnote-ref') || $s.find('a[href^="#fn"], a[role="doc-noteref"]').length > 0) {
      $s.remove();
    }
  });

  const resolveHref = (raw) => {
    const h = String(raw || '').trim();
    if (!h || h.startsWith('#') || /^(?:javascript|data|vbscript|mailto|tel):/i.test(h)) return null;
    if (/^https?:\/\//i.test(h) || h.startsWith('/')) return h;
    const base = entryUrl.startsWith('/') ? entryUrl : `/${entryUrl}`;
    const u = new URL(h, `https://houx15.local${base.endsWith('/') ? base : `${base}/`}`);
    return `${u.pathname}${u.search}${u.hash}`;
  };

  let firstP = $();
  for (const el of $('body').children().toArray()) {
    const tg = (el.tagName || '').toLowerCase();
    if (tg === 'hr' || /^h[1-6]$/.test(tg)) continue;
    if (tg === 'p') firstP = $(el);
    break;
  }
  if (firstP.length > 0) {
    const nodes = firstP.contents().toArray();
    let idx = nodes.length - 1;
    let extractedCount = 0;
    while (idx >= 0) {
      const n = nodes[idx];
      if (n.type === 'text' && !String(n.data || '').trim()) {
        idx--;
        continue;
      }
      if (n.type === 'tag' && n.tagName === 'a') {
        const resolved = resolveHref($(n).attr('href'));
        const label = $(n).text().replace(/\s+/g, ' ').trim();
        let pIdx = idx - 1;
        while (pIdx >= 0 && nodes[pIdx].type === 'text' && !String(nodes[pIdx].data || '').trim()) pIdx--;
        const prev = pIdx >= 0 ? nodes[pIdx] : null;
        const prevTxt = prev?.type === 'text' ? String(prev.data || '') : '';
        const hasSep = /[·|/｜]\s*$/.test(prevTxt);
        const isLeadBar = pIdx < 0 && (extractedCount > 0 || /^(?:在线全文|全文|PDF|HTML|Online full text|Full text|Preprint|ArXiv|Paper|Code|源码|代码)$/i.test(label));
        if ((hasSep || isLeadBar) && label && label.length <= 24 && resolved) {
          extractedCount++;
          $(n).remove();
          if (hasSep && prev?.type === 'text') prev.data = prevTxt.replace(/\s*[·|/｜]\s*$/, '');
          idx = pIdx;
          continue;
        }
      }
      break;
    }
    if (extractedCount > 0 && !firstP.text().trim()) {
      firstP.remove();
    }
  }

  const prepInline = ($el) => {
    const c = $el.clone();
    if (c.find('.katex-display, .katex-error, table, figure, pre, ul, ol, canvas, iframe, video, audio, fieldset, form').length > 0) {
      return { bad: true, clone: c };
    }
    let bad = false;
    c.find('.katex').each((__, k) => {
      if (bad) return;
      const plain = independentConvertMathMl($, k);
      if (!plain) { bad = true; return; }
      $(k).replaceWith(plain);
    });
    if (bad || c.find('math, img, svg').length > 0) return { bad: true, clone: c };
    return { bad: false, clone: c };
  };

  const blocks = [];
  const walk = (parent) => {
    parent.children().each((_, el) => {
      const tag = (el.tagName || '').toLowerCase();
      const cls = $(el).attr('class') || '';
      const hasChart = $(el).attr('data-chart') !== undefined;

      if (
        ['table', 'figure', 'pre', 'svg', 'canvas', 'aside', 'details', 'iframe', 'video', 'audio', 'math', 'fieldset', 'form'].includes(tag)
        || hasChart
        || /\b(table-scroll|table-wrap|figure|mn-figure|katex-display|katex-block|math-display|formula)\b/.test(cls)
      ) {
        blocks.push({ kind: 'unsettable', tag });
        return;
      }
      if (['div', 'section', 'article', 'main', 'header'].includes(tag)) {
        walk($(el));
        return;
      }
      if (tag === 'hr') return;
      if (/^h[1-6]$/.test(tag)) {
        const p = prepInline($(el));
        if (p.bad) { blocks.push({ kind: 'unsettable', tag }); return; }
        const text = p.clone.text().replace(/\s+/g, ' ').trim();
        if (text) blocks.push({ kind: (tag === 'h1' || tag === 'h2') ? 'h2' : 'h3', text });
        return;
      }
      if (tag === 'ul' || tag === 'ol') {
        const collected = [];
        let badList = false;
        const visit = (listNode, depth) => {
          if (depth >= 2) { badList = true; return; }
          const lk = (listNode.tagName || 'ul').toLowerCase() === 'ol' ? 'ol' : 'ul';
          const st = Number($(listNode).attr('start')) || 1;
          const effD = depth > 0 ? 1 : 0;
          $(listNode).children('li').each((liIdx, liEl) => {
            if (badList) return;
            const mk = lk === 'ol' ? `${st + liIdx}.` : '•';
            let emitted = false;
            let buf = [];
            const flush = () => {
              if (!buf.length || badList) return;
              const w = $('<div></div>');
              buf.forEach((n) => w.append($(n).clone()));
              buf = [];
              const pr = prepInline(w);
              if (pr.bad) { badList = true; return; }
              const txt = pr.clone.text().replace(/\s+/g, ' ').trim();
              if (txt) {
                collected.push({ text: txt, depth: effD, listKind: lk, marker: !emitted ? mk : '' });
                emitted = true;
              }
            };
            $(liEl).contents().each((__, ch) => {
              if (badList) return;
              const ct = ch.type === 'tag' ? (ch.tagName || '').toLowerCase() : '';
              if (ct === 'ul' || ct === 'ol') { flush(); visit(ch, depth + 1); }
              else buf.push(ch);
            });
            flush();
          });
        };
        visit(el, 0);
        if (badList) { blocks.push({ kind: 'unsettable', tag }); return; }
        if (collected.length > 0) {
          const hasNested = collected.some((x) => x.depth > 0);
          const start = Number($(el).attr('start')) || 1;
          const b = { kind: tag, items: hasNested ? collected : collected.map((x) => x.text) };
          if (tag === 'ol' && start !== 1) b.start = start;
          blocks.push(b);
        }
        return;
      }
      if (tag === 'p' || tag === 'blockquote') {
        const pr = prepInline($(el));
        if (pr.bad) { blocks.push({ kind: 'unsettable', tag: 'math-inline' }); return; }
        const c = pr.clone;
        c.find('br').replaceWith('\n');
        const innerPs = c.children('p');
        const text = (innerPs.length > 1
          ? innerPs.map((__, pEl) => $(pEl).text().split('\n').map((l) => l.replace(/[ \t\r\u00a0]+/g, ' ').trim()).filter(Boolean).join('\n')).get().filter(Boolean).join('\n')
          : c.text().split('\n').map((l) => l.replace(/[ \t\r\u00a0]+/g, ' ').trim()).filter(Boolean).join('\n')
        ).trim();
        if (text) blocks.push({ kind: tag, text });
      }
    });
  };
  walk($('body'));
  return blocks;
}

test('Block-equality test: shown blocks equal the unbroken first N blocks of the source for every note and post in en and zh, stopping cleanly without colons, headings, cut sentences, or unshown announcements', async () => {
  const [entries, house] = await Promise.all([
    loadContent(ROOT, { drafts: false }),
    buildLabHouseV7({ root: ROOT, drafts: false }),
  ]);

  const verifyEntryBlocks = (entry, shownByLang) => {
    for (const lang of ['en', 'zh']) {
      const hasZh = lang === 'zh' && Boolean(entry.zh?.html);
      const srcHtml = hasZh ? entry.zh.html : entry.html;
      const entryUrl = hasZh ? (entry.zh.url || entry.url) : entry.url;
      const sourceBlocks = independentExtractSourceBlocks(srcHtml, { entryUrl });
      const shown = shownByLang[lang];

      assert.ok(
        Array.isArray(shown) && shown.length >= 1,
        `[${entry.type}/${entry.slug} ${lang}] Must show at least 1 block`
      );
      assert.deepEqual(
        shown,
        sourceBlocks.slice(0, shown.length),
        `[${entry.type}/${entry.slug} ${lang}] Shown blocks must equal the exact unbroken first ${shown.length} blocks of the source`
      );

      for (let i = 0; i < shown.length; i++) {
        const blk = shown[i];
        assert.notEqual(blk.kind, 'unsettable', `[${entry.type}/${entry.slug} ${lang}] Unsettable block leaked at index ${i}`);
        assert.equal(
          blockAnnouncesUnshownContent(blk, shown.slice(i + 1)),
          false,
          `[${entry.type}/${entry.slug} ${lang}] Block ${i} announces content that is not shown: ${JSON.stringify(blk)}`
        );
      }

      const last = shown[shown.length - 1];
      assert.ok(
        last.kind !== 'h2' && last.kind !== 'h3',
        `[${entry.type}/${entry.slug} ${lang}] Must never end on a heading (${last.kind}: "${last.text}")`
      );
      if (last.text) {
        assert.equal(
          /[:：][”’"')\]]*$/.test(last.text.trim()),
          false,
          `[${entry.type}/${entry.slug} ${lang}] Must never end on a colon ("${last.text}")`
        );
      }
      if (Array.isArray(last.items) && last.items.length > 0) {
        const lastItem = last.items[last.items.length - 1];
        const lastTxt = typeof lastItem === 'string' ? lastItem : String(lastItem?.text || '');
        assert.equal(
          /[:：][”’"')\]]*$/.test(lastTxt.trim()),
          false,
          `[${entry.type}/${entry.slug} ${lang}] Must never end on a list item with a colon ("${lastTxt}")`
        );
      }
    }
  };

  const publishedNotes = entries.filter((e) => e.type === 'notes');
  assert.equal(house.bookshelfBooks.length, publishedNotes.length);
  for (const book of house.bookshelfBooks) {
    const entry = publishedNotes.find((e) => e.slug === book.slug);
    assert.ok(entry, `Missing note source for ${book.slug}`);
    verifyEntryBlocks(entry, book.pages[0].blocks);
  }

  const publishedPosts = entries.filter((e) => e.type === 'blog' || e.type === 'reports');
  const shownPosts = [
    ...house.articlesStack.items.filter((a) => !a.directUrl),
    ...(house.personalJournal?.items || []).filter((a) => !a.directUrl),
  ];
  assert.equal(shownPosts.length, publishedPosts.length);
  for (const art of shownPosts) {
    const entry = publishedPosts.find((e) => e.slug === art.slug && e.type === art.type);
    assert.ok(entry, `Missing post source for ${art.slug}`);
    verifyEntryBlocks(entry, art.openingBlocks);
  }

  const synEntry = makeSyntheticEntry({
    type: 'blog',
    slug: 'synthetic-list-colon-table',
    mdEn: [
      '---',
      'title: "Structured Evaluation Checklist"',
      'summary: "Verifies ordered and bullet lists in article excerpts."',
      'date: "2026-11-25"',
      'draft: false',
      'lang: en',
      '---',
      '',
      '<nav aria-label="Jump links"><a href="#s1">Jump</a></nav>',
      '',
      'Three questions guide our empirical audit[^1]:',
      '',
      '1. Does the workflow produce reusable trajectories across tasks?',
      '2. Does fine-tuning preserve calibration under distribution shift?',
      '3. Does the gain justify wall-clock compute cost?',
      '',
      'The results are summarized in the table below:',
      '',
      '| Metric | Score |',
      '| --- | --- |',
      '| Pass@1 | 0.74 |',
      '',
      '[^1]: Footnote text that must stay out of the opening sheet.',
      '',
    ].join('\n'),
    mdZh: [
      '---',
      'title: "结构化评估核对清单"',
      'summary: "验证文章摘录中的列表、导航剔除与冒号回退边界。"',
      'date: "2026-11-25"',
      'draft: false',
      'lang: zh-CN',
      '---',
      '',
      '<nav aria-label="阅读跳转"><a href="#s1">跳至结论</a></nav>',
      '',
      '经验核查围绕三个具体问题展开：',
      '',
      '- 工作流能否跨任务产生可复用的执行轨迹？',
      '- 微调后在分布偏移下能否保持校准？',
      '- 性能提升是否足以抵消计算成本？',
      '',
      '下面是一个说明性例子：',
      '',
      '```js',
      'console.log("example");',
      '```',
      '',
    ].join('\n'),
  });

  const eqNoteEntry = makeSyntheticEntry({
    type: 'notes',
    slug: 'synthetic-bilingual-future-eq',
    mdEn: [
      '---',
      'title: "Synthetic Bilingual Equality Note"',
      'summary: "Checks block equality for nested lists, inline math, and h5 headings."',
      'date: "2026-11-26"',
      'draft: false',
      'lang: en',
      '---',
      '',
      '**Paper:** Citation · [Online full text](https://example.org/en) · [PDF](en.pdf)',
      '',
      'Energy relation $E=mc^2$ holds across steps.',
      '',
      '- Outer bullet A',
      '  1. Inner step 1',
      '  2. Inner step 2',
      '- Outer bullet B',
      '',
      '##### Level five heading',
      '',
      'Paragraph after h5 before unsettable matrix.',
      '',
      'Matrix $\\begin{pmatrix}1 & 0\\\\0 & 1\\end{pmatrix}$ stops the excerpt before here.',
      '',
    ].join('\n'),
    mdZh: [
      '---',
      'title: "双语块相等核查笔记"',
      'summary: "核对嵌套列表、行内公式与五级标题的块相等性。"',
      'date: "2026-11-26"',
      'draft: false',
      'lang: zh-CN',
      '---',
      '',
      '**论文：** 引文 · [在线全文](https://example.org/zh) · [PDF](zh.pdf)',
      '',
      '质能关系 $E=mc^2$ 在各步保持可读。',
      '',
      '1. 外层步骤甲',
      '   - 内层说明一',
      '   - 内层说明二',
      '2. 外层步骤乙',
      '',
      '###### 六级标题同样保留',
      '',
      '六级标题后的完整段落。',
      '',
      '矩阵 $\\begin{pmatrix}1 & 0\\\\0 & 1\\end{pmatrix}$ 作为不可排块在此之前停下。',
      '',
    ].join('\n'),
  });

  const synHouse = await buildLabHouseV7({ root: ROOT, drafts: false, extraEntries: [synEntry, eqNoteEntry] });
  const synArt = synHouse.articlesStack.items.find((a) => a.slug === 'synthetic-list-colon-table');
  const eqNoteBook = synHouse.bookshelfBooks.find((b) => b.slug === 'synthetic-bilingual-future-eq');
  assert.ok(synArt && eqNoteBook);
  verifyEntryBlocks(synEntry, synArt.openingBlocks);
  verifyEntryBlocks(eqNoteEntry, eqNoteBook.pages[0].blocks);
  assert.deepEqual(synArt.openingBlocks.en.map((b) => b.kind), ['p', 'ol']);
  assert.deepEqual(synArt.openingBlocks.zh.map((b) => b.kind), ['p', 'ul']);
});

test(
  'Review-4 future-content safeguards (Items 1–7) in both English and Chinese with synthetic test-only contents',
  { timeout: 180000 },
  async (t) => {
    const en90Sentences = Array.from(
      { length: 90 },
      (_, i) => `Sentence ${i + 1} examines how long opening paragraphs behave when an author writes ninety uninterrupted sentences before the first section break.`
    ).join(' ');
    const zh90Sentences = Array.from(
      { length: 90 },
      (_, i) => `第${i + 1}句话检验当作者在首段连续写下九十句长文时，书页与桌面稿纸都只会保留到完整句号为止。`
    ).join('');

    const siteDir = await ensureInPlaceSiteBuild();
    const houseData = await buildLabHouseV7({
      root: ROOT,
      drafts: false,
      extraEntries: [
        makeSyntheticEntry({
          type: 'notes',
          slug: 'future-bilingual-structured-note',
          mdEn: [
            '---',
            'title: "Bilingual Note on Nested Lists and Formulas"',
            'summary: "Tests bilingual note colophon links, nested lists, readable inline formulas, and h4-h6 headings."',
            'date: "2026-12-18"',
            'draft: false',
            'category: notes',
            'lang: en',
            '---',
            '',
            '**Paper:** [Structured Trajectories](https://example.org/paper) · Dec 2026 · [Online full text](https://example.org/html) · [PDF](https://example.org/paper.pdf)',
            '',
            'Opening observation with inline code `loss.backward()` and formula $E=mc^2$ plus bound $\\alpha + \\beta \\le 1$ in one paragraph.',
            '',
            '1. Outer step one',
            '   - Inner bullet alpha',
            '   - Inner bullet beta',
            '2. Outer step two',
            '',
            '##### Level-five note heading',
            '',
            'Paragraph right under the level-five heading stays attached.',
            '',
            'Unsettable stacked fraction $\\frac{a + b}{c + d}$ stops the opening before this block.',
            '',
          ].join('\n'),
          mdZh: [
            '---',
            'title: "双语嵌套清单与公式读书笔记"',
            'summary: "检验双语读书笔记的中文查阅全文链接、嵌套清单缩进、行内公式单次可读印刷与五级标题。"',
            'date: "2026-12-18"',
            'draft: false',
            'category: notes',
            'lang: zh-CN',
            '---',
            '',
            '**论文：** [结构化轨迹学习](https://example.org/paper) · 2026 年 12 月 · [在线全文](https://example.org/zh-html) · [PDF](https://example.org/zh-paper.pdf)',
            '',
            '行内代码 `loss.backward()` 与公式 $E=mc^2$ 以及约束 $\\alpha + \\beta \\le 1$ 都在这一段可读地只印一次。',
            '',
            '- 外层一',
            '  - 内层一',
            '  - 内层二',
            '- 外层二',
            '',
            '##### 五级小标题',
            '',
            '五级标题后的段落完整保留。',
            '',
            '包含复杂分式 $\\frac{a + b}{c + d}$ 的段落视为不可排块，摘录在此之前停下。',
            '',
          ].join('\n'),
        }),
        makeSyntheticEntry({
          type: 'notes',
          slug: 'future-ninety-sentence-note',
          mdEn: [
            '---',
            'title: "Ninety-Sentence Opening Note"',
            'summary: "Tests the 6-page book upper limit on a 90-sentence first paragraph."',
            'date: "2026-12-19"',
            'draft: false',
            'category: notes',
            'lang: en',
            '---',
            '',
            en90Sentences,
            '',
            'Second paragraph after the ninety-sentence opening.',
            '',
          ].join('\n'),
          mdZh: [
            '---',
            'title: "九十句超长首段读书笔记"',
            'summary: "检验九十句超长首段在书页中的六页上限与整句截断。"',
            'date: "2026-12-19"',
            'draft: false',
            'category: notes',
            'lang: zh-CN',
            '---',
            '',
            zh90Sentences,
            '',
            '九十句首段之后的第二段正文。',
            '',
          ].join('\n'),
        }),
        makeSyntheticEntry({
          type: 'notes',
          slug: 'future-many-short-blocks-note',
          mdEn: [
            '---',
            'title: "Many Short Blocks Note"',
            'summary: "Tests whole-block upper limit when many short blocks would exceed six book pages."',
            'date: "2026-12-17"',
            'draft: false',
            'category: notes',
            'lang: en',
            '---',
            '',
            ...Array.from({ length: 62 }, (_, i) => `Block ${i + 1}.`),
            '',
          ].join('\n\n'),
          mdZh: [
            '---',
            'title: "多短段整块上限笔记"',
            'summary: "检验许多短段叠加超过六页时按整块停下。"',
            'date: "2026-12-17"',
            'draft: false',
            'category: notes',
            'lang: zh-CN',
            '---',
            '',
            ...Array.from({ length: 62 }, (_, i) => `第${i + 1}段。`),
            '',
          ].join('\n\n'),
        }),
        makeSyntheticEntry({
          type: 'blog',
          slug: 'future-article-links-nested-formula',
          mdEn: [
            '---',
            'title: "Article Starting With Source Links and Nested Items"',
            'summary: "Verifies real opening links, nested lists, h4/h6 headings, and inline formula boundaries in articles."',
            'date: "2026-12-20"',
            'draft: false',
            'lang: en',
            '---',
            '',
            '[Online full text](https://example.org/art-html) · [PDF](https://example.org/art.pdf)',
            '',
            'Linear conservation $x_1 + x_2 = y_0$ holds across all observed runs.',
            '',
            '#### Level-four article heading',
            '',
            '- Primary item A',
            '  1. Nested numbered one',
            '  2. Nested numbered two',
            '- Primary item B',
            '',
            '###### Level-six article heading',
            '',
            'Closing shown sentence under level-six heading.',
            '',
            'Series limit $\\sum_{i=1}^n x_i$ cannot be set inline well and stops the excerpt before here.',
            '',
          ].join('\n'),
          mdZh: [
            '---',
            'title: "以在线全文与 PDF 开头的双语文章"',
            'summary: "验证文章开头的真实链接、嵌套列表、四级与六级小标题以及行内公式边界。"',
            'date: "2026-12-20"',
            'draft: false',
            'lang: zh-CN',
            '---',
            '',
            '[在线全文](https://example.org/zh-art-html) · [PDF](https://example.org/zh-art.pdf)',
            '',
            '线性守恒关系 $x_1 + x_2 = y_0$ 在全部试验中成立。',
            '',
            '#### 四级文章标题',
            '',
            '1. 外层步骤一',
            '   - 内层要点甲',
            '   - 内层要点乙',
            '2. 外层步骤二',
            '',
            '###### 六级文章标题',
            '',
            '六级标题下的完整正文句子。',
            '',
            '带上下限的求和式 $\\sum_{i=1}^n x_i$ 计为不可排块，摘录在此之前结束。',
            '',
          ].join('\n'),
        }),
        makeSyntheticEntry({
          type: 'blog',
          slug: 'future-ninety-sentence-article',
          mdEn: [
            '---',
            'title: "Ninety-Sentence Opening Article"',
            'summary: "Tests the 4-sheet article upper limit on a 90-sentence first paragraph."',
            'date: "2026-12-21"',
            'draft: false',
            'lang: en',
            '---',
            '',
            en90Sentences,
            '',
            'Second paragraph after the ninety-sentence article opening.',
            '',
          ].join('\n'),
          mdZh: [
            '---',
            'title: "九十句超长首段文章"',
            'summary: "检验文章首段超长时在四页稿纸内按完整句子截断并保留阅读全文链接。"',
            'date: "2026-12-21"',
            'draft: false',
            'lang: zh-CN',
            '---',
            '',
            zh90Sentences,
            '',
            '九十句首段之后的第二段文章正文。',
            '',
          ].join('\n'),
        }),
        makeSyntheticEntry({
          type: 'blog',
          slug: 'future-many-short-blocks-article',
          mdEn: [
            '---',
            'title: "Many Short Blocks Article"',
            'summary: "Tests whole-block upper limit when many short blocks would exceed four article sheets."',
            'date: "2026-12-16"',
            'draft: false',
            'lang: en',
            '---',
            '',
            ...Array.from({ length: 44 }, (_, i) => `Line ${i + 1}.`),
            '',
          ].join('\n\n'),
          mdZh: [
            '---',
            'title: "多短段整块上限文章"',
            'summary: "检验多短段超过四张稿纸时只保留整块。"',
            'date: "2026-12-16"',
            'draft: false',
            'lang: zh-CN',
            '---',
            '',
            ...Array.from({ length: 44 }, (_, i) => `第${i + 1}行。`),
            '',
          ].join('\n\n'),
        }),
      ],
    });

    // --- Data-level & Block-equality checks for Items 1–6 in both languages ---
    const biNote = houseData.bookshelfBooks.find((b) => b.slug === 'future-bilingual-structured-note');
    assert.ok(biNote, 'Bilingual structured note must exist');
    assert.equal(biNote.url, '/notes/future-bilingual-structured-note/');
    assert.equal(biNote.urlZh, '/zh/notes/future-bilingual-structured-note/');
    assert.equal(biNote.pages[0].url, '/notes/future-bilingual-structured-note/');
    assert.equal(biNote.pages[0].urlZh, '/zh/notes/future-bilingual-structured-note/');

    // Item 3: Inline formula printed once, readable, and stops before unsettable \frac{a+b}{c+d}
    assert.ok(biNote.pages[0].body.en.includes('E = mc²'), `Expected readable "E = mc²" once in EN note: ${biNote.pages[0].body.en}`);
    assert.ok(biNote.pages[0].body.en.includes('α + β ≤ 1'), `Expected readable "α + β ≤ 1" once in EN note`);
    assert.equal(biNote.pages[0].body.en.includes('E=mc^2'), false, 'Raw TeX must not repeat alongside formula');
    assert.equal(biNote.pages[0].body.en.includes('Unsettable stacked fraction'), false, 'EN note must stop before unsettable fraction block');
    assert.ok(biNote.pages[0].body.zh.includes('E = mc²') && biNote.pages[0].body.zh.includes('α + β ≤ 1'));
    assert.equal(biNote.pages[0].body.zh.includes('复杂分式'), false, 'ZH note must stop before unsettable fraction block');

    // Item 2 & 4: Nested list items + h5 heading in EN and ZH
    assert.deepEqual(
      biNote.pages[0].blocks.en.map((b) => b.kind),
      ['p', 'p', 'ol', 'h3', 'p'],
      'EN bilingual note must keep citation p, formula p, nested ol, h5->h3, and closing p'
    );
    assert.deepEqual(
      biNote.pages[0].blocks.en[2].items,
      [
        { text: 'Outer step one', depth: 0, listKind: 'ol', marker: '1.' },
        { text: 'Inner bullet alpha', depth: 1, listKind: 'ul', marker: '•' },
        { text: 'Inner bullet beta', depth: 1, listKind: 'ul', marker: '•' },
        { text: 'Outer step two', depth: 0, listKind: 'ol', marker: '2.' },
      ]
    );
    assert.deepEqual(
      biNote.pages[0].blocks.zh[2].items,
      [
        { text: '外层一', depth: 0, listKind: 'ul', marker: '•' },
        { text: '内层一', depth: 1, listKind: 'ul', marker: '•' },
        { text: '内层二', depth: 1, listKind: 'ul', marker: '•' },
        { text: '外层二', depth: 0, listKind: 'ul', marker: '•' },
      ]
    );

    // Item 2, 3, 4, 5 on Article in EN and ZH
    const linksArt = houseData.articlesStack.items.find((a) => a.slug === 'future-article-links-nested-formula');
    assert.ok(linksArt, 'Synthetic article with opening links must exist');
    assert.deepEqual(linksArt.sourceLinks.en, [
      { label: 'Online full text', url: 'https://example.org/art-html' },
      { label: 'PDF', url: 'https://example.org/art.pdf' },
    ]);
    assert.deepEqual(linksArt.sourceLinks.zh, [
      { label: '在线全文', url: 'https://example.org/zh-art-html' },
      { label: 'PDF', url: 'https://example.org/zh-art.pdf' },
    ]);
    assert.equal(linksArt.sourceLinksLead.en, true);
    assert.equal(linksArt.sourceLinksLead.zh, true);
    assert.deepEqual(
      linksArt.openingBlocks.en.map((b) => b.kind),
      ['p', 'h3', 'ul', 'h3', 'p'],
      'EN article must keep formula p, h4->h3, nested ul, h6->h3, closing p, and stop before unsettable sum'
    );
    assert.deepEqual(
      linksArt.openingBlocks.zh.map((b) => b.kind),
      ['p', 'h3', 'ol', 'h3', 'p'],
      'ZH article must keep formula p, h4->h3, nested ol, h6->h3, closing p, and stop before unsettable sum'
    );
    assert.ok(linksArt.openingBlocks.en[0].text.includes('x₁ + x₂ = y₀'));
    assert.ok(linksArt.openingBlocks.zh[0].text.includes('x₁ + x₂ = y₀'));

    // Item 6 data checks: 90-sentence cut after a whole sentence & multi-block whole-block stop
    const longNote = houseData.bookshelfBooks.find((b) => b.slug === 'future-ninety-sentence-note');
    const longArt = houseData.articlesStack.items.find((a) => a.slug === 'future-ninety-sentence-article');
    const manyNote = houseData.bookshelfBooks.find((b) => b.slug === 'future-many-short-blocks-note');
    const manyArt = houseData.articlesStack.items.find((a) => a.slug === 'future-many-short-blocks-article');

    for (const [lang, full90] of [['en', en90Sentences], ['zh', zh90Sentences]]) {
      const noteText = longNote.pages[0].blocks[lang][0].text;
      assert.equal(longNote.pages[0].blocks[lang].length, 1);
      assert.ok(noteText.length < full90.length && full90.startsWith(noteText), `90-sentence ${lang} note must be a prefix of block 0`);
      assert.ok(/[.!?。！？]$/.test(noteText), `90-sentence ${lang} note must end cleanly after a whole sentence: "${noteText.slice(-30)}"`);

      const artText = longArt.openingBlocks[lang][0].text;
      assert.equal(longArt.openingBlocks[lang].length, 1);
      assert.ok(artText.length < full90.length && full90.startsWith(artText), `90-sentence ${lang} article must be a prefix of block 0`);
      assert.ok(/[.!?。！？]$/.test(artText), `90-sentence ${lang} article must end cleanly after a whole sentence: "${artText.slice(-30)}"`);

      assert.ok(
        manyNote.pages[0].blocks[lang].length >= 15 && manyNote.pages[0].blocks[lang].length < 62,
        `Expected multi-block ${lang} note to keep 15..61 whole blocks (got ${manyNote.pages[0].blocks[lang].length})`
      );
      manyNote.pages[0].blocks[lang].forEach((b, idx) => {
        assert.equal(b.text, lang === 'en' ? `Block ${idx + 1}.` : `第${idx + 1}段。`);
      });

      assert.ok(
        manyArt.openingBlocks[lang].length >= 12 && manyArt.openingBlocks[lang].length < 44,
        `Expected multi-block ${lang} article to keep 12..43 whole blocks (got ${manyArt.openingBlocks[lang].length})`
      );
      manyArt.openingBlocks[lang].forEach((b, idx) => {
        assert.equal(b.text, lang === 'en' ? `Line ${idx + 1}.` : `第${idx + 1}行。`);
      });
    }

    // --- Live Browser Verification across viewports and both languages ---
    const { server, port } = await serveDir(siteDir, houseData);
    t.after(() => server.close());

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());
    const page = await browser.newPage();

    for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(vp);
      for (const [langKey, prefix] of [['en', ''], ['zh', '/zh']]) {
        const expectedNoteHref = langKey === 'zh'
          ? '/zh/notes/future-bilingual-structured-note/'
          : '/notes/future-bilingual-structured-note/';

        await page.goto(`http://127.0.0.1:${port}${prefix}/#notes/future-bilingual-structured-note`, { waitUntil: 'networkidle' });
        await page.waitForSelector('.v7-bookshelf-scene');

        if (vp.width === 1440) {
          const insp = await page.evaluate(() => document.querySelector('[data-canvas-book]')?.__v7BookInspection);
          assert.ok(insp);
          const allLines = insp.pages.flatMap((p) => p.drawnLines.map((l) => ({ ...l, relIndent: l.xStart - p.padLeft })));
          const outerLi = allLines.find((l) => l.type === 'listItem' && l.depth === 0);
          const innerLi = allLines.find((l) => l.type === 'listItem' && l.depth === 1);
          assert.ok(outerLi && innerLi, `Missing outer/inner list items on canvas (${langKey})`);
          assert.ok(
            innerLi.relIndent - outerLi.relIndent >= 15,
            `Canvas inner list item must be indented one step (${innerLi.relIndent} vs ${outerLi.relIndent})`
          );
          assert.ok(
            allLines.some((l) => l.type === 'h3' && l.text.includes(langKey === 'zh' ? '五级小标题' : 'Level-five note heading')),
            `Canvas must draw h5 heading as h3 (${langKey})`
          );
          while (!(await page.$eval('[data-curl-dir="1"]', (b) => b.disabled))) {
            await page.click('[data-curl-dir="1"]');
            await page.waitForTimeout(480);
          }
          const colophonHref = await page.evaluate((wantLabel) => {
            const links = [...document.querySelectorAll('.v7-canvas-book-link')];
            const found = links.find((a) => (a.getAttribute('aria-label') || '').includes(wantLabel) || a.textContent.trim() === wantLabel);
            return found ? found.getAttribute('href') : null;
          }, langKey === 'zh' ? '查阅全文' : 'Read full note');
          assert.equal(colophonHref, expectedNoteHref, `Canvas note colophon link mismatch for ${langKey}`);
        } else {
          let outerRel = null;
          let innerRel = null;
          let sawH5 = false;
          let colophonHref = null;
          for (let step = 0; step < 15; step++) {
            const snap = await page.evaluate(() => {
              const body = document.getElementById('v7-note-measure-body');
              const baseLeft = body.getBoundingClientRect().left;
              const outer = body.querySelector('.v7-ink-li:not(.is-nested)');
              const inner = body.querySelector('.v7-ink-li.is-nested');
              const h3 = body.querySelector('.v7-flow-h3');
              const col = body.querySelector('.v7-note-single-colophon a');
              return {
                outerRel: outer ? outer.getBoundingClientRect().left - baseLeft : null,
                innerRel: inner ? inner.getBoundingClientRect().left - baseLeft : null,
                h3Text: h3 ? h3.textContent.trim() : '',
                colHref: col ? col.getAttribute('href') : null,
              };
            });
            if (snap.outerRel !== null) outerRel = snap.outerRel;
            if (snap.innerRel !== null) innerRel = snap.innerRel;
            if (snap.h3Text.includes(langKey === 'zh' ? '五级小标题' : 'Level-five note heading')) sawH5 = true;
            if (snap.colHref) colophonHref = snap.colHref;
            if ((await page.locator('#v7-note-next').count()) === 0) break;
            await page.click('#v7-note-next');
          }
          assert.ok(outerRel !== null && innerRel !== null && innerRel - outerRel >= 14, `Portrait note inner list item must be indented one step (${langKey})`);
          assert.equal(sawH5, true, `Portrait note must render h5 heading (${langKey})`);
          assert.equal(colophonHref, expectedNoteHref, `Portrait note colophon link mismatch for ${langKey}`);
        }

        await page.goto(`http://127.0.0.1:${port}${prefix}/#desk/future-article-links-nested-formula`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#v7-excerpt-prose');
        const artLinks = await page.evaluate(() =>
          [...document.querySelectorAll('#v7-excerpt-prose .v7-note-source-link')].map((a) => {
            const r = a.getBoundingClientRect();
            return { text: a.textContent.trim(), href: a.getAttribute('href'), w: r.width, h: r.height, left: r.left, right: r.right };
          })
        );
        assert.equal(artLinks.length, 2, `Article opening links must render as 2 real <a> links (${langKey} ${vp.width}x${vp.height})`);
        assert.equal(artLinks[0].text, langKey === 'zh' ? '在线全文' : 'Online full text');
        assert.equal(artLinks[1].text, 'PDF');
        assert.ok(artLinks[0].w >= 43.5 && artLinks[0].h >= 43.5 && artLinks[1].w >= 43.5 && artLinks[1].h >= 43.5);
        assert.ok(artLinks[0].right <= artLinks[1].left + 0.5);

        let artOuterRel = null;
        let artInnerRel = null;
        const seenArtHeadings = [];
        const artAllText = [];
        for (let step = 0; step < 12; step++) {
          const snap = await page.evaluate(() => {
            const el = document.getElementById('v7-excerpt-prose');
            const baseLeft = el.getBoundingClientRect().left;
            const outer = el.querySelector('.v7-ink-li:not(.is-nested)');
            const inner = el.querySelector('.v7-ink-li.is-nested');
            return {
              outerRel: outer ? outer.getBoundingClientRect().left - baseLeft : null,
              innerRel: inner ? inner.getBoundingClientRect().left - baseLeft : null,
              headings: [...el.querySelectorAll('.v7-flow-h3')].map((h) => h.textContent.trim()),
              text: el.textContent,
            };
          });
          if (snap.outerRel !== null) artOuterRel = snap.outerRel;
          if (snap.innerRel !== null) artInnerRel = snap.innerRel;
          seenArtHeadings.push(...snap.headings);
          artAllText.push(snap.text);
          if ((await page.locator('#v7-art-leaf-next').count()) === 0) break;
          await page.click('#v7-art-leaf-next');
        }
        assert.ok(artOuterRel !== null && artInnerRel !== null && artInnerRel - artOuterRel >= 14, `Article nested list must be indented one step (${langKey} ${vp.width}x${vp.height})`);
        assert.ok(seenArtHeadings.some((h) => h.includes(langKey === 'zh' ? '四级文章标题' : 'Level-four article heading')));
        assert.ok(seenArtHeadings.some((h) => h.includes(langKey === 'zh' ? '六级文章标题' : 'Level-six article heading')));
        assert.ok(artAllText.join(' ').includes('x₁ + x₂ = y₀'));

        if (vp.width === 1440) {
          for (const slug of ['future-ninety-sentence-note', 'future-many-short-blocks-note']) {
            await page.goto(`http://127.0.0.1:${port}${prefix}/#notes/${slug}`, { waitUntil: 'networkidle' });
            await page.waitForSelector('[data-canvas-book]');
            const bookCap = await page.evaluate(() => {
              const insp = document.querySelector('[data-canvas-book]')?.__v7BookInspection;
              const lastPg = insp.pages[insp.pages.length - 1];
              return {
                contentPageCount: insp.contentPageCount,
                spreadCount: insp.spreadCount,
                hasColophon: lastPg.links.some((l) => l.isColophon),
              };
            });
            assert.ok(
              bookCap.contentPageCount >= 4 && bookCap.contentPageCount <= 6,
              `[${slug} ${langKey} 1440x900] Book content pages must be <= 6 (got ${bookCap.contentPageCount})`
            );
            assert.ok(bookCap.spreadCount <= 3);
            assert.equal(bookCap.hasColophon, true, `[${slug} ${langKey}] Last book page must carry full-note link`);
          }

          for (const slug of ['future-ninety-sentence-article', 'future-many-short-blocks-article']) {
            await page.goto(`http://127.0.0.1:${port}${prefix}/#desk/${slug}`, { waitUntil: 'networkidle' });
            await page.waitForSelector('#v7-excerpt-prose');
            let sheetCount = 0;
            for (let s = 0; s < 10; s++) {
              sheetCount++;
              const check = await page.evaluate(() => {
                const prose = document.getElementById('v7-excerpt-prose');
                const fullLink = document.getElementById('v7-read-full-article');
                return {
                  overH: prose.scrollHeight > prose.clientHeight + 1,
                  fullHref: fullLink?.getAttribute('href') || '',
                };
              });
              assert.equal(check.overH, false);
              assert.ok(check.fullHref.endsWith(`/${slug}/`));
              if ((await page.locator('#v7-art-leaf-next').count()) === 0) break;
              await page.click('#v7-art-leaf-next');
            }
            assert.ok(
              sheetCount >= 3 && sheetCount <= 4,
              `[${slug} ${langKey} 1440x900] Article sheets must be <= 4 (got ${sheetCount})`
            );
          }
        }
      }
    }

    for (const [langKey, prefix] of [['en', ''], ['zh', '/zh']]) {
      const ctxRoom = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
      try {
        const rp = await ctxRoom.newPage();
        await rp.goto(`http://127.0.0.1:${port}${prefix}/#study`, { waitUntil: 'networkidle' });
        await rp.waitForSelector('[data-hotspot-id]');
        await rp.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

        await rp.focus('#v7-room-pan-right');
        for (let step = 0; step < 5; step++) {
          const rHidden = await rp.$eval('#v7-room-pan-right', (b) => b.hidden);
          if (rHidden) break;
          await rp.keyboard.press('Enter');
          await rp.waitForTimeout(460);
        }
        const atRightEnd = await rp.evaluate(() => ({
          rightHidden: document.getElementById('v7-room-pan-right').hidden,
          leftHidden: document.getElementById('v7-room-pan-left').hidden,
          activeId: document.activeElement?.id || '',
          scrollLeft: document.getElementById('v7-scroll-viewport').scrollLeft,
        }));
        assert.equal(atRightEnd.rightHidden, true, `[${langKey}] Right arrow must hide at far right end`);
        assert.equal(atRightEnd.leftHidden, false, `[${langKey}] Left arrow must remain visible at far right end`);
        assert.equal(atRightEnd.activeId, 'v7-room-pan-left', `[${langKey}] When right arrow disappears, focus must go to left arrow`);

        await rp.setViewportSize({ width: 1440, height: 900 });
        await rp.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        await rp.setViewportSize({ width: 2560, height: 1300 });
        await rp.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        await rp.setViewportSize({ width: 390, height: 844 });
        await rp.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

        const afterGrowShrinkRight = await rp.evaluate(() => ({
          scrollLeft: document.getElementById('v7-scroll-viewport').scrollLeft,
          rightHidden: document.getElementById('v7-room-pan-right').hidden,
          leftHidden: document.getElementById('v7-room-pan-left').hidden,
        }));
        assert.ok(
          Math.abs(afterGrowShrinkRight.scrollLeft - atRightEnd.scrollLeft) <= 2,
          `[${langKey}] Room lost right-end place after growing and shrinking (${afterGrowShrinkRight.scrollLeft} vs ${atRightEnd.scrollLeft})`
        );
        assert.equal(afterGrowShrinkRight.rightHidden, true);
        assert.equal(afterGrowShrinkRight.leftHidden, false);

        await rp.focus('#v7-room-pan-left');
        for (let step = 0; step < 6; step++) {
          const lHidden = await rp.$eval('#v7-room-pan-left', (b) => b.hidden);
          if (lHidden) break;
          await rp.keyboard.press(' ');
          await rp.waitForTimeout(460);
        }
        const atLeftEnd = await rp.evaluate(() => ({
          leftHidden: document.getElementById('v7-room-pan-left').hidden,
          rightHidden: document.getElementById('v7-room-pan-right').hidden,
          activeId: document.activeElement?.id || '',
          scrollLeft: document.getElementById('v7-scroll-viewport').scrollLeft,
        }));
        assert.equal(atLeftEnd.leftHidden, true, `[${langKey}] Left arrow must hide at far left end`);
        assert.equal(atLeftEnd.rightHidden, false, `[${langKey}] Right arrow must remain visible at far left end`);
        assert.equal(atLeftEnd.activeId, 'v7-room-pan-right', `[${langKey}] When left arrow disappears, focus must go to right arrow`);

        await rp.setViewportSize({ width: 1440, height: 900 });
        await rp.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        await rp.setViewportSize({ width: 844, height: 390 });
        await rp.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        await rp.setViewportSize({ width: 390, height: 844 });
        await rp.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

        const afterGrowShrinkLeft = await rp.evaluate(() => ({
          scrollLeft: document.getElementById('v7-scroll-viewport').scrollLeft,
          leftHidden: document.getElementById('v7-room-pan-left').hidden,
          rightHidden: document.getElementById('v7-room-pan-right').hidden,
        }));
        assert.ok(
          Math.abs(afterGrowShrinkLeft.scrollLeft - atLeftEnd.scrollLeft) <= 2,
          `[${langKey}] Room lost left-end place after growing and shrinking (${afterGrowShrinkLeft.scrollLeft} vs ${atLeftEnd.scrollLeft})`
        );
        assert.equal(afterGrowShrinkLeft.leftHidden, true);
        assert.equal(afterGrowShrinkLeft.rightHidden, false);
      } finally {
        await ctxRoom.close();
      }
    }

    await page.close();
  }
);

test(
  'Review-5 repairs (Points 1–4): strict formula allowlist (all 11 wrong rows + all 15 ML formulas), relative entry file links & unremoved words, abbreviation/open-bracket limits in EN & ZH, and four unsettable block rules',
  { timeout: 120000 },
  async (t) => {
    const evalInlineMath = (tex) => {
      const $ = load(markdown.render(tex));
      const k = $('.katex').first();
      assert.ok(k.length > 0, `Expected KaTeX output for ${tex}`);
      return buildLabHouseV7.renderInlineKatexToPlainText($, k[0]);
    };

    // 1A. All 11 wrong rows from review-5.md
    const wrongRows = [
      ['$e^{\\frac{1}{2}}$', null],
      ['$x^{\\frac{1}{n}}$', null],
      ['$x^{\\sqrt{2}}$', null],
      ['$e^{x^2}$', null],
      ['$2^{2^n}$', null],
      ['$10^{10^6}$', null],
      ['$x_{n_k}$', null],
      ['$\\sqrt{2x}$', null],
      ['$\\sqrt{2}x$', '√2x'],
      ['$X \\stackrel{d}{=} Y$', null],
      ['$\\underset{\\theta}{\\min} f$', null],
      ['$\\mathcal{L} = L + \\lambda R$', null],
      ['$\\mathbf{x} \\neq x$', null],
    ];
    for (const [tex, expected] of wrongRows) {
      assert.equal(evalInlineMath(tex), expected, `Review-5 wrong-row formula check failed for ${tex}`);
      if (expected === null) {
        for (const [langKey, lead, body] of [
          ['en', 'Safe first paragraph.', `Second paragraph contains ${tex} and must stop.`],
          ['zh', '安全首段。', `第二段包含 ${tex}，必须在此段前停下。`],
        ]) {
          const parsed = buildLabHouseV7.parseSourceBlockStream(markdown.render(`${lead}\n\n${body}`));
          const selNote = buildLabHouseV7.selectUnbrokenOpeningBlocks(parsed.stream, { mode: 'note', langKey });
          const selArt = buildLabHouseV7.selectUnbrokenOpeningBlocks(parsed.stream, { mode: 'article', langKey });
          assert.deepEqual(selNote.blocks, [{ kind: 'p', text: lead }], `Note (${langKey}) must stop before ${tex}`);
          assert.deepEqual(selArt.blocks, [{ kind: 'p', text: lead }], `Article (${langKey}) must stop before ${tex}`);
        }
      }
    }
    assert.notEqual(evalInlineMath('$\\sqrt{2x}$'), evalInlineMath('$\\sqrt{2}x$'));

    // 1B. All 15 machine-learning formulas from review-5.md with exact expected result
    const fifteenMlFormulas = [
      ['$\\theta_{t+1} = \\theta_t - \\eta \\nabla L(\\theta_t)$', 'θₜ₊₁ = θₜ − η∇L(θₜ)'],
      ['$x \\sim \\mathcal{N}(\\mu, \\sigma^2)$', null],
      ['$\\hat{y} = Wx + b$', 'ŷ = Wx + b'],
      ['$\\|w\\|_2^2$', '∥w∥₂²'],
      ['$O(n \\log n)$', 'O(n log n)'],
      ['$3 \\times 10^{-4}$', '3 × 10⁻⁴'],
      ['$\\beta_1 = 0.9$', 'β₁ = 0.9'],
      ['$Q K^T / \\sqrt{d_k}$', 'QKᵀ/√dₖ'],
      ['$W^{(l)}$', 'W⁽ˡ⁾'],
      ['$r_t + \\gamma \\max_{a} Q(s_{t+1}, a)$', 'rₜ + γ maxₐ Q(sₜ₊₁, a)'],
      ['$p_\\theta(x)$', null],
      ['$W \\in \\mathbb{R}^{m \\times n}$', null],
      ['$\\frac{1}{n}\\sum_{i=1}^n x_i$', null],
      ['$e^{x^2}$', null],
      ['$\\mathcal{L} = L + \\lambda R$', null],
    ];
    for (const [tex, expected] of fifteenMlFormulas) {
      assert.equal(evalInlineMath(tex), expected, `Review-5 15-ML-formula check failed for ${tex}`);
    }

    // 3. Abbreviations and open brackets at the length limit across 24 beginnings in both English and Chinese
    for (let p = 0; p < 24; p++) {
      const leadEn = `${Array.from({ length: p + 1 }, (_, k) => `word${k + 1}`).join(' ')}. `;
      const giantEn = leadEn + Array.from(
        { length: 65 },
        (_, i) => `Case ${i + 1} compares several systems (see e.g. Smith et al. in Fig. 3 and Sec. 2.4, i.e. baseline vs. Dr. J. Lee's run), "Results varied!" the authors noted; further analysis follows.`
      ).join(' ');
      for (const mode of ['article', 'note']) {
        const st = buildLabHouseV7.parseSourceBlockStream(markdown.render(giantEn));
        const sel = buildLabHouseV7.selectUnbrokenOpeningBlocks(st.stream, { mode, title: 'Abbreviation Boundary Test', langKey: 'en' });
        const txt = sel.blocks[0].text;
        assert.ok(txt.endsWith('further analysis follows.'), `[EN ${mode} prefix=${p}] Cut fell mid-sentence: "${txt.slice(-70)}"`);
        assert.equal((txt.match(/\(/g) || []).length, (txt.match(/\)/g) || []).length, `[EN ${mode} prefix=${p}] Unclosed parenthesis`);
      }

      const leadZh = `${'导言铺垫'.repeat(p + 1)}。`;
      const giantZh = leadZh + Array.from(
        { length: 65 },
        (_, i) => `第${i + 1}例比较了几个系统（见 Smith et al. 的第3.5节与 Fig. 3，i.e. 基线对照），“结果并不一致！”作者这样写道；其余部分留待以后讨论。`
      ).join('');
      for (const mode of ['article', 'note']) {
        const st = buildLabHouseV7.parseSourceBlockStream(markdown.render(giantZh));
        const sel = buildLabHouseV7.selectUnbrokenOpeningBlocks(st.stream, { mode, title: '缩写与括号上限测试', langKey: 'zh' });
        const txt = sel.blocks[0].text;
        assert.ok(txt.endsWith('其余部分留待以后讨论。'), `[ZH ${mode} prefix=${p}] Cut fell mid-sentence: "${txt.slice(-50)}"`);
        assert.equal((txt.match(/（/g) || []).length, (txt.match(/）/g) || []).length, `[ZH ${mode} prefix=${p}] Unclosed Chinese bracket`);
      }
    }

    // 4. Four unsettable block conditions in both languages (articles and notes)
    const unsettableCases = [
      {
        name: 'three-level list',
        en: 'Opening paragraph.\n\n- Outer item\n  - Sample prompts\n    1. Drop anything shorter than ten words\n    2. Normalize whitespace\n- Closing outer item',
        zh: '首段说明。\n\n- 外层条目\n  - 示例提示词\n    1. 去掉不足十字的短句\n    2. 统一空白字符\n- 外层结尾',
      },
      {
        name: 'list inside quotation',
        en: 'Opening paragraph.\n\n> Quoted context paragraph.\n>\n> - First quoted item\n> - Second quoted item',
        zh: '首段说明。\n\n> 引文第一段背景。\n>\n> - 引文内第一条\n> - 引文内第二条',
      },
      {
        name: 'picture inside sentence',
        en: 'Opening paragraph.\n\nPlease inspect ![inline chart](chart.png) before continuing.',
        zh: '首段说明。\n\n请看 ![行内示意图](chart.png) 然后继续。',
      },
      {
        name: 'list ending on colon before unshown code block',
        en: 'Opening paragraph.\n\n- Prepare environment\n- Run this:\n\n```sh\nbun run verify\n```',
        zh: '首段说明。\n\n- 准备运行环境\n- 执行如下命令：\n\n```sh\nbun run verify\n```',
      },
    ];
    for (const c of unsettableCases) {
      for (const [langKey, mdText, expectedLead] of [
        ['en', c.en, 'Opening paragraph.'],
        ['zh', c.zh, '首段说明。'],
      ]) {
        for (const mode of ['article', 'note']) {
          const st = buildLabHouseV7.parseSourceBlockStream(markdown.render(mdText));
          const sel = buildLabHouseV7.selectUnbrokenOpeningBlocks(st.stream, { mode, langKey });
          assert.deepEqual(
            sel.blocks,
            [{ kind: 'p', text: expectedLead }],
            `[${c.name} ${langKey} ${mode}] Must stop cleanly before unsettable block`
          );
        }
      }
    }

    // 2 + Browser check: Relative entry file links [PDF](p.pdf), unremoved unlinked words, and giant ZH bracketed paragraph
    const siteDir = await ensureInPlaceSiteBuild();
    const giantZhBody = Array.from(
      { length: 65 },
      (_, i) => `第${i + 1}例比较了几个系统（见 Smith et al. 的第3.5节），“结果并不一致！”作者这样写道；其余部分留待以后讨论。`
    ).join('');
    const houseData = await buildLabHouseV7({
      root: ROOT,
      drafts: false,
      extraEntries: [
        makeSyntheticEntry({
          type: 'blog',
          slug: 'r5-rel-links-article',
          mdEn: [
            '---',
            'title: "Relative PDF Link Article"',
            'summary: "Tests relative p.pdf resolution on articles."',
            'date: "2026-12-22"',
            'draft: false',
            'lang: en',
            '---',
            '',
            '[Online full text](https://example.org/a) · [PDF](p.pdf)',
            '',
            'First body paragraph after relative links.',
          ].join('\n'),
          mdZh: [
            '---',
            'title: "附带相对路径文件的双语文章"',
            'summary: "验证文章首行相对路径 p.pdf 正确解析为条目地址下链接。"',
            'date: "2026-12-22"',
            'draft: false',
            'lang: zh-CN',
            '---',
            '',
            '[在线全文](https://example.org/a) · [PDF](p.pdf)',
            '',
            '相对路径链接后的第一段正文。',
          ].join('\n'),
        }),
        makeSyntheticEntry({
          type: 'notes',
          slug: 'r5-rel-links-note',
          mdEn: [
            '---',
            'title: "Relative PDF Link Note"',
            'summary: "Tests relative appendix.pdf resolution on notes."',
            'date: "2026-12-22"',
            'draft: false',
            'category: notes',
            'lang: en',
            '---',
            '',
            '**Paper:** Citation · [Online full text](https://example.org/n) · [PDF](./appendix.pdf)',
            '',
            'First note paragraph after citation bar.',
          ].join('\n'),
          mdZh: [
            '---',
            'title: "附带相对路径附件的读书笔记"',
            'summary: "验证读书笔记相对路径附件链接解析。"',
            'date: "2026-12-22"',
            'draft: false',
            'category: notes',
            'lang: zh-CN',
            '---',
            '',
            '**论文：** 引文 · [在线全文](https://example.org/n) · [PDF](./appendix.pdf)',
            '',
            '引文栏后的第一段读书笔记正文。',
          ].join('\n'),
        }),
        makeSyntheticEntry({
          type: 'blog',
          slug: 'r5-unlinked-words-kept',
          mdEn: [
            '---',
            'title: "Unlinked Words Preserved Article"',
            'summary: "Unlinked words are never deleted."',
            'date: "2026-12-23"',
            'draft: false',
            'lang: en',
            '---',
            '',
            'Online full text · PDF',
            '',
            'Body paragraph after plain unlinked words.',
          ].join('\n'),
          mdZh: [
            '---',
            'title: "无链接文字完整保留文章"',
            'summary: "未提取出链接时绝不删除段落或末尾词语。"',
            'date: "2026-12-23"',
            'draft: false',
            'lang: zh-CN',
            '---',
            '',
            '[在线全文](https://example.org/a) · PDF',
            '',
            '末尾未加链接时整行文字原样保留。',
          ].join('\n'),
        }),
        makeSyntheticEntry({
          type: 'blog',
          slug: 'r5-giant-zh-bracket-article',
          mdEn: [
            '---',
            'title: "Giant Bracketed Citation Article"',
            'summary: "Checks whole-sentence cut around Smith et al."',
            'date: "2026-12-23"',
            'draft: false',
            'lang: en',
            '---',
            '',
            giantZhBody,
          ].join('\n'),
          mdZh: [
            '---',
            'title: "超长括号缩写截断测试文章"',
            'summary: "验证超长首段绝不在括号内或 et al. 处截断。"',
            'date: "2026-12-23"',
            'draft: false',
            'lang: zh-CN',
            '---',
            '',
            giantZhBody,
          ].join('\n'),
        }),
      ],
    });

    const relArt = houseData.articlesStack.items.find((a) => a.slug === 'r5-rel-links-article');
    assert.deepEqual(relArt.sourceLinks.en, [
      { label: 'Online full text', url: 'https://example.org/a' },
      { label: 'PDF', url: '/blog/r5-rel-links-article/p.pdf' },
    ]);
    assert.deepEqual(relArt.sourceLinks.zh, [
      { label: '在线全文', url: 'https://example.org/a' },
      { label: 'PDF', url: '/zh/blog/r5-rel-links-article/p.pdf' },
    ]);
    assert.equal(relArt.sourceLinksLead.en, true);
    assert.equal(relArt.sourceLinksLead.zh, true);

    const relNote = houseData.bookshelfBooks.find((b) => b.slug === 'r5-rel-links-note');
    assert.deepEqual(relNote.pages[0].sourceLinks.en, [
      { label: 'Online full text', url: 'https://example.org/n' },
      { label: 'PDF', url: '/notes/r5-rel-links-note/appendix.pdf' },
    ]);
    assert.deepEqual(relNote.pages[0].sourceLinks.zh, [
      { label: '在线全文', url: 'https://example.org/n' },
      { label: 'PDF', url: '/zh/notes/r5-rel-links-note/appendix.pdf' },
    ]);

    const unlinkedArt = houseData.articlesStack.items.find((a) => a.slug === 'r5-unlinked-words-kept');
    assert.equal(unlinkedArt.sourceLinks, undefined);
    assert.equal(unlinkedArt.openingBlocks.en[0].text, 'Online full text · PDF');
    assert.equal(unlinkedArt.openingBlocks.zh[0].text, '在线全文 · PDF');

    const { server, port } = await serveDir(siteDir, houseData);
    t.after(() => server.close());
    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());
    const page = await browser.newPage();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`http://127.0.0.1:${port}/zh/#desk/r5-rel-links-article`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#v7-excerpt-prose');
    const domRelLinks = await page.evaluate(() =>
      [...document.querySelectorAll('#v7-excerpt-prose .v7-note-source-link')].map((a) => ({
        text: a.textContent.trim(),
        href: a.getAttribute('href'),
        target: a.getAttribute('target'),
      }))
    );
    assert.deepEqual(domRelLinks, [
      { text: '在线全文', href: 'https://example.org/a', target: '_blank' },
      { text: 'PDF', href: '/zh/blog/r5-rel-links-article/p.pdf', target: '_blank' },
    ]);

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`http://127.0.0.1:${port}/zh/#desk/r5-giant-zh-bracket-article`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#v7-excerpt-prose');
    let sheets = 0;
    let lastSheetText = '';
    for (let s = 0; s < 8; s++) {
      sheets++;
      lastSheetText = await page.$eval('#v7-excerpt-prose', (el) => el.textContent.trim());
      if ((await page.locator('#v7-art-leaf-next').count()) === 0) break;
      await page.click('#v7-art-leaf-next');
    }
    assert.ok(sheets <= 4, `Expected <= 4 sheets at 1440x900, got ${sheets}`);
    assert.ok(lastSheetText.endsWith('其余部分留待以后讨论。'), `Last sheet ended mid-sentence: "${lastSheetText.slice(-40)}"`);

    await page.close();
  }
);

test('Study dog controls, tidying, reading history and reduced motion', { timeout: 90000 }, async t => {
  const { server, port } = await serveDir(await ensureInPlaceSiteBuild());
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 790 } });
  const root = 'http://127.0.0.1:' + port;
  await page.goto(root + '/#study');
  const dog = page.locator('[data-study="dog"]');
  await dog.waitFor();
  const books = page.locator('[data-study="books"]');
  const papers = page.locator('[data-study="papers"]');
  await books.waitFor();
  await papers.waitFor();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForSelector('[data-pose="sleep"]');
  assert.ok(await books.isVisible());
  assert.ok(await papers.isVisible());
  assert.ok(await page.locator('[data-study="drawer"]').isVisible());
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await books.focus();
  await page.keyboard.press('Enter');
  await page.waitForURL(/#notes$/);
  assert.equal(await dog.count(), 0);
  await page.goBack();
  await dog.waitFor();
  assert.equal(await books.isVisible(), false);
  await page.goForward();
  await page.waitForURL(/#notes$/);
  await page.goBack();
  await papers.click();
  await page.waitForURL(/#papers/);
  assert.equal(await dog.count(), 0);
  await page.goBack();
  await dog.waitFor();
  assert.equal(await papers.isVisible(), false);
  await page.reload();
  await dog.waitFor();
  assert.equal(await books.isVisible(), false);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(root + '/zh/#study');
  await page.waitForSelector('[data-pose="sleep"]');
  for (const [width, height] of [[390, 664], [844, 390], [960, 990], [1440, 790]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    for (const key of ['dog', 'food', 'water']) {
      const el = page.locator('[data-study="' + key + '"]');
      const rect = await el.boundingBox();
      assert.ok(rect.width >= 44 && rect.height >= 44, key + ' target at ' + width);
      assert.ok(await el.getAttribute('aria-label'));
    }
  }
  assert.equal(await books.isVisible(), false);
  await page.locator('[data-study="food"]').click();
  assert.equal(await dog.getAttribute('data-pose'), 'sleep');
  await page.locator('[data-hotspot-id="study-journal"]').click();
  await page.waitForURL(/#journal/);
  assert.equal(await dog.count(), 0);
});

test('The full Study puppy and active props fit through each action, including a roll at the water bowl', { timeout: 90000 }, async t => {
  const { server, port } = await serveDir(await ensureInPlaceSiteBuild());
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  for (const [width, height] of [[390, 664], [720, 790], [844, 390], [960, 990], [1440, 790]]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true });
    await page.goto('http://127.0.0.1:' + port + '/#study');
    await page.waitForSelector('[data-study=dog]');
    const seen = await page.evaluate(async () => {
      const view = document.querySelector('#v7-scroll-viewport');
      const prop = key => document.querySelector('[data-study=' + key + ']');
      const dog = prop('dog');
      // Keep the real layout and canvas renderer. Drive frames in 50 ms steps.
      const sync = window.requestAnimationFrame.bind(window);
      let queue = [];
      window.requestAnimationFrame = fn => queue.push(fn);
      let time = await new Promise(sync);
      const poses = new Set();
      function check(key) {
        const box = prop(key).firstElementChild.getBoundingClientRect();
        const margin = Math.min(box.left, innerWidth - box.right, box.top, innerHeight - box.bottom);
        if (margin < 6) throw Error([innerWidth, key, dog.dataset.pose, margin, view.scrollLeft].join(' '));
      }
      function step() {
        time += 50;
        const frames = queue;
        queue = [];
        for (const fn of frames) fn(time);
      }
      let contact;
      function run(seconds, rubAt) {
        let rubbed = false;
        for (let i = 0; i < seconds * 20; i++) {
          step();
          const pose = dog.dataset.pose;
          poses.add(pose);
          if (pose === rubAt && !rubbed) {
            dog.click();
            rubbed = true;
          }
          check('dog');
          if (pose === 'paw') contact = Number(dog.dataset.cell) < 44 ? 'books' : 'drawer';
          else if (pose === 'food' || pose === 'water') contact = pose;
          else if (!['caught', 'settle', 'scratch'].includes(pose)) contact = null;
          if (contact && !prop(contact).hidden) {
            check(contact);
            if (contact === 'drawer') check('papers');
          }
        }
        if (rubAt && !rubbed) throw Error('Missed scratch during ' + rubAt);
      }
      run(10, 'paw');
      run(105);
      prop('food').click();
      run(16, 'food');
      prop('water').click();
      run(19, 'water');
      for (const left of [430, 0, 1440]) {
        view.dispatchEvent(new PointerEvent('pointerdown'));
        view.scrollLeft = left * view.scrollWidth / 1440;
        view.dispatchEvent(new Event('scroll'));
        const held = view.scrollLeft;
        for (let i = 0; i < 20; i++) step();
        if (view.scrollLeft !== held) throw Error('Camera moved under a finger');
        window.dispatchEvent(new PointerEvent('pointerup'));
        // A visitor can intentionally pan away. Wait for the return walk.
        for (let i = 0; i < 180; i++) step();
        run(30, 'sleep');
      }
      return [...poses];
    });
    for (const pose of ['paw', 'caught', 'sniff', 'sit', 'down', 'sleep', 'rise', 'shake', 'food', 'water', 'settle', 'scratch']) {
      assert.ok(seen.includes(pose), width + ' ' + pose);
    }
    await page.close();
  }
});

test('A swipe, pan button or Tab keeps control through both meals until the next call', { timeout: 90000 }, async t => {
  const { server, port } = await serveDir(await ensureInPlaceSiteBuild());
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  await Promise.all(['swipe', 'button', 'Tab'].map(async method => {
    const page = await browser.newPage({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true });
    const door = page.locator('[data-hotspot-id=door-study-to-studio]');
    const water = page.locator('[data-study=water]');
    await page.goto('http://127.0.0.1:' + port + '/#study');
    await page.locator('[data-study=food]').tap();
    await water.tap();
    assert.equal(await page.locator('[data-study][aria-pressed=true]').count(), 2);

    if (method === 'swipe') {
      const touch = await page.context().newCDPSession(page);
      for (let i = 0; i < 3; i++) {
        for (let x = 25; x <= 355; x += 30) {
          await touch.send('Input.dispatchTouchEvent', {
            type: x === 25 ? 'touchStart' : 'touchMove', touchPoints: [{ x, y: 150 }],
          });
          await page.waitForTimeout(16);
        }
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
    } else if (method === 'button') {
      const left = page.locator('#v7-room-pan-left');
      for (let i = 0; i < 6 && await left.isVisible(); i++) {
        await left.tap();
        await page.waitForTimeout(550);
      }
    } else {
      await water.focus();
      for (let i = 0; i < 30 && !await door.evaluate(d => d === document.activeElement); i++) {
        await page.keyboard.press('Shift+Tab');
      }
    }

    await page.waitForTimeout(400);
    if (method !== 'Tab') await door.evaluate(d => d.focus({ preventScroll: true }));
    const held = await door.evaluate(async d => {
      const view = document.querySelector('#v7-scroll-viewport');
      const left = view.scrollLeft;
      const start = performance.now();
      while (performance.now() - start < 15000) {
        await new Promise(requestAnimationFrame);
        const box = d.getBoundingClientRect();
        if (document.activeElement !== d || view.scrollLeft !== left || box.left < -1 || box.right > innerWidth + 1) {
          return [left, view.scrollLeft, box.left, box.right, document.activeElement.id];
        }
      }
      return true;
    });
    assert.equal(held, true, method + ' lost the door: ' + JSON.stringify(held));
    assert.equal(await page.locator('[data-study][aria-pressed=true]').count(), 0);

    // Call from the original phone crop where the drinking pose needs more room.
    await page.locator('#v7-scroll-viewport').evaluate(v => { v.scrollLeft = Math.round(.465 * v.scrollWidth); });
    await water.tap();
    await page.waitForSelector('[data-study=dog][data-pose=water]');
    const box = await page.locator('[data-study=dog] canvas').boundingBox();
    assert.ok(box.x >= 6 && box.x + box.width <= 384 && box.y >= 6 && box.y + box.height <= 658, method);
    await page.close();
  }));
});

test('Each meal keeps one stationary bowl with an unchanged base and a lowering fill', { timeout: 60000 }, async t => {
  const { server, port } = await serveDir(await ensureInPlaceSiteBuild());
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto('http://127.0.0.1:' + port + '/#study');
  await page.waitForSelector('[data-study=dog]');
  const results = await page.evaluate(async () => {
    const prop = k => document.querySelector('[data-study=' + k + ']');
    const dog = prop('dog');
    const copies = [];
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (img, ...args) {
      if (img.src?.includes('study-puppy') && args.length === 8) {
        const cell = Math.floor(args[1] / (img.naturalHeight / 11)) * 10 + Math.floor(args[0] / (img.naturalWidth / 10));
        if (cell >= 101 && cell <= 104 && this.canvas.parentElement === dog) copies.push(cell);
      }
      return draw.call(this, img, ...args);
    };
    const sync = window.requestAnimationFrame.bind(window);
    let queue = [];
    window.requestAnimationFrame = fn => queue.push(fn);
    let time = await new Promise(sync);
    const results = [];
    for (const key of ['food', 'water']) {
      const el = prop(key), c = el.firstElementChild;
      const bases = new Set(), levels = new Set();
      let feeding = false;
      function sample() {
        const { x, y, width, height } = c.getBoundingClientRect();
        const base = c.getContext('2d').getImageData(0, c.height - 17, c.width, 17);
        bases.add([x, y, width, height, ...base.data].join(','));
        levels.add(el.dataset.level);
      }
      sample();
      el.click();
      sample();
      for (let i = 0; i < 400 && el.getAttribute('aria-pressed') === 'true'; i++) {
        time += 50;
        const frames = queue;
        queue = [];
        for (const fn of frames) fn(time);
        if (dog.dataset.pose === key) {
          feeding = true;
          sample();
        }
      }
      sample();
      results.push({ key, feeding, bases: bases.size, levels: [...levels], empty: el.getAttribute('aria-pressed') });
    }
    return { copies, results };
  });
  assert.deepEqual(results.copies, [], 'the dog canvas must never paint another bowl');
  for (const result of results.results) {
    assert.ok(result.feeding);
    assert.equal(result.bases, 1, result.key);
    assert.deepEqual(result.levels, ['0', '2', '1']);
    assert.equal(result.empty, 'false');
  }
});
