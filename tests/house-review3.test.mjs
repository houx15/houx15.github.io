import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { load } from 'cheerio';
import { chromium } from 'playwright';
import { loadContent } from '../lib/content.mjs';
import buildLabHouseV7 from '../src/_data/labHouseV7.js';
const { blockAnnouncesUnshownContent } = buildLabHouseV7;
import { computeBookPageMetrics } from '../src/assets/lab/v7/text-layout.js';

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

function serveDir(rootDir) {
  const srv = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(u.pathname);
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

async function buildIsolatedSite(t, mutateFn = null) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'house-review3-'));
  t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));
  for (const name of ['src', 'lib', 'content', 'eleventy.config.js', 'package.json']) {
    await fs.cp(path.join(ROOT, name), path.join(tmpDir, name), { recursive: true });
  }
  await fs.symlink(path.join(ROOT, 'node_modules'), path.join(tmpDir, 'node_modules'), 'dir');
  if (mutateFn) await mutateFn(tmpDir);
  execFileSync(process.execPath, [path.join(ROOT, 'node_modules/@11ty/eleventy/cmd.cjs')], {
    cwd: tmpDir,
    stdio: 'pipe',
  });
  return path.join(tmpDir, '_site');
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
  'Item 1 & Item 4: every reading note in both languages at 390, 844, 960, 1366, 1440, 1512, 1920, and 2560 draws 100% of its words in exact order with no line wider than its page, and 在线全文 · PDF are real links (or omitted if unlinked)',
  { timeout: 180000 },
  async (t) => {
    const siteDir = await buildIsolatedSite(t, async (tmpDir) => {
      // Also add a second note that has plain unlinked "· 在线全文 · PDF" to verify unlinked words are omitted
      // AND every note in content/notes is tested!
      const secondNoteDir = path.join(tmpDir, 'content/notes/unlinked-tail-check');
      await fs.mkdir(secondNoteDir, { recursive: true });
      await fs.writeFile(
        path.join(secondNoteDir, 'index.md'),
        [
          '---',
          'title: 第二篇测试笔记：无链接尾标清理与跨页完整性',
          'summary: 验证多篇读书笔记在所有窗口宽度下一字不漏且未附地址的尾标不会伪装成文字链接。',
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
        'utf8'
      );
    });

    const houseData = JSON.parse(await fs.readFile(path.join(siteDir, 'lab/house-v7-data.json'), 'utf8'));
    assert.ok(houseData.bookshelfBooks.length >= 2, 'Expected both real and synthetic notes in bookshelfBooks');

    const unlinkedNote = houseData.bookshelfBooks.find((b) => b.slug === 'unlinked-tail-check');
    assert.ok(unlinkedNote, 'Synthetic unlinked note must exist');
    assert.equal(unlinkedNote.pages[0].sourceLinks.zh.length, 0);
    assert.ok(!unlinkedNote.pages[0].body.zh.includes('在线全文'), 'Unlinked 在线全文 · PDF must be omitted');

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

    const { server, port } = await serveDir(siteDir);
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
    const siteDir = await buildIsolatedSite(t);
    const houseData = JSON.parse(await fs.readFile(path.join(siteDir, 'lab/house-v7-data.json'), 'utf8'));

    // Provenance check: Higgz Technology & UNICEF must not appear on the Beijing postcard
    const beijingPin = houseData.travelPins.find((p) => p.id === 'pin-beijing');
    assert.ok(beijingPin, 'pin-beijing must exist');
    for (const bad of ['Higgz', '悉之', 'UNICEF', '儿童基金会']) {
      assert.ok(!beijingPin.note.en.includes(bad), `Beijing EN postcard must not claim unsourced "${bad}"`);
      assert.ok(!beijingPin.note.zh.includes(bad), `Beijing ZH postcard must not claim unsourced "${bad}"`);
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
    const siteDir = await buildIsolatedSite(t);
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
    const siteDir = await buildIsolatedSite(t);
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
// to verify Must-hold #5 and Review-4 items 1–6: shown blocks equal the exact first N blocks of the source
// (or a whole-sentence prefix of block 0 when block 0 alone exceeds the 1440x900 page/sheet upper limit).
function independentConvertMathMl($, katexEl) {
  const $k = $(katexEl);
  if ($k.closest('.katex-display').length > 0 || $k.hasClass('katex-error')) return null;
  const math = $k.find('.katex-mathml math').first();
  if (!math.length || math.attr('display') === 'block') return null;
  const sem = math.children('semantics').first();
  const roots = sem.length ? sem.children().not('annotation, annotation-xml').toArray() : math.children().toArray();
  if (!roots.length) return null;

  const supMap = {
    '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
    '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
    a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ', i: 'ⁱ', j: 'ʲ', k: 'ᵏ', l: 'ˡ', m: 'ᵐ',
    n: 'ⁿ', o: 'ᵒ', p: 'ᵖ', r: 'ʳ', s: 'ˢ', t: 'ᵗ', u: 'ᵘ', v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ',
    A: 'ᴬ', B: 'ᴮ', D: 'ᴰ', E: 'ᴱ', G: 'ᴳ', H: 'ᴴ', I: 'ᴵ', J: 'ᴶ', K: 'ᴷ', L: 'ᴸ', M: 'ᴹ', N: 'ᴺ',
    O: 'ᴼ', P: 'ᴾ', R: 'ᴿ', T: 'ᵀ', U: 'ᵁ', V: 'ⱽ', W: 'ᵂ',
  };
  const subMap = {
    '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
    '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎',
    a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ',
  };
  const accMap = { '^': '\u0302', 'ˆ': '\u0302', '¯': '\u0304', 'ˉ': '\u0304', '‾': '\u0304', '~': '\u0303', '˜': '\u0303', '˙': '\u0307', '¨': '\u0308', '→': '\u20d7', '⃗': '\u20d7' };
  const namedOps = new Set(['log', 'ln', 'exp', 'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'lim', 'sup', 'inf', 'max', 'min', 'arg', 'det', 'dim', 'ker', 'deg', 'gcd', 'Pr', 'Var', 'Cov']);
  const bigOps = new Set(['∑', '∏', '∐', '∫', '∬', '∭', '∮', '⋃', '⋂', '⨁', '⨂', '⋁', '⋀', 'lim', 'sup', 'inf', 'max', 'min']);

  const mapScript = (sn, mp, isSub) => {
    const $s = $(sn);
    if ($s.find('msup, msub, msubsup, mfrac, msqrt, mroot, mtable, mover, munder, munderover').length > 0) return null;
    const raw = $s.text().replace(/[\s\u2061-\u2063]+/g, '');
    if (!raw || Array.from(raw).length > 4 || (isSub && /[A-Za-z]{3,}/.test(raw))) return null;
    let res = '';
    for (const ch of Array.from(raw)) {
      if (!mp[ch]) return null;
      res += mp[ch];
    }
    return res;
  };

  const walkRow = (nodes) => {
    const list = [];
    for (const nd of nodes) {
      const p = walkNode(nd);
      if (!p) return null;
      if (p.kind !== 'empty') list.push(p);
    }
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
    if (!nd) return { kind: 'empty', text: '' };
    if (nd.type === 'text') {
      const t = String(nd.data || '').replace(/\s+/g, ' ').trim();
      return t ? { kind: 'atom', text: t } : { kind: 'empty', text: '' };
    }
    if (nd.type !== 'tag') return { kind: 'empty', text: '' };
    const tg = (nd.tagName || '').toLowerCase();
    const $n = $(nd);
    if (tg === 'mrow' || tg === 'mstyle' || tg === 'mpadded') return walkRow($n.contents().toArray());
    if (tg === 'mi' || tg === 'mn') {
      const t = $n.text().trim();
      if (!t) return { kind: 'empty', text: '' };
      if (t.includes('\\')) return null;
      if (bigOps.has(t) && t.length === 1) return { kind: 'prefix', text: t };
      if (namedOps.has(t)) return { kind: 'namedOp', text: t };
      return { kind: 'atom', text: t };
    }
    if (tg === 'mtext') {
      const r = $n.text();
      if (!r) return { kind: 'empty', text: '' };
      if (/^[\s\u00a0\u2000-\u200b\u202f\u205f]+$/.test(r)) return { kind: 'space', text: ' ' };
      return r.includes('\\') ? null : { kind: 'atom', text: r.replace(/\s+/g, ' ') };
    }
    if (tg === 'mspace') return { kind: 'space', text: ' ' };
    if (tg === 'mo') {
      const op = $n.text().trim();
      if (!op) return { kind: 'empty', text: '' };
      if (op === '\u2061' || op === '\u2062' || op === '\u2063') return { kind: 'funcApp', text: '' };
      if (op.includes('\\')) return null;
      if (/^[(\[{⟨⌈⌊]$/.test(op)) return { kind: 'open', text: op };
      if (/^[)\]}⟩⌉⌋]$/.test(op)) return { kind: 'close', text: op };
      if (op === ',' || op === ';' || op === ':') return { kind: 'sep', text: op };
      if (/^[!%'′″°]$/.test(op)) return { kind: 'postfix', text: op };
      if (/^[=≠<>≤≥≪≫≈∼≃≅≡∝∈∉⊂⊆⊃⊇→←↔↦⇒⇐⇔⊢⊨⊥∥]$/.test(op)) return { kind: 'rel', text: op };
      if (/^[+−\-±∓]$/.test(op)) return { kind: 'pm', text: op === '-' ? '−' : op };
      if (/^[×·⋅∗÷/∪∩⊕⊗∧∨∖∘]$/.test(op)) return { kind: 'bin', text: op };
      if (/^[¬∀∃∂∇]$/.test(op) || bigOps.has(op)) return { kind: 'prefix', text: op };
      return op.length <= 3 ? { kind: 'atom', text: op } : null;
    }
    if (tg === 'msup') {
      const k = $n.children().toArray();
      if (k.length !== 2 || bigOps.has($(k[0]).text().trim())) return null;
      const b = walkNode(k[0]);
      if (!b?.text) return null;
      const rawSup = $(k[1]).text().trim();
      const pr = /^(?:['′]+|″)$/.test(rawSup) ? rawSup.replace(/''/g, '″').replace(/'/g, '′') : null;
      const sup = pr || mapScript(k[1], supMap, false);
      return sup ? { kind: 'atom', text: b.text + sup } : null;
    }
    if (tg === 'msub') {
      const k = $n.children().toArray();
      if (k.length !== 2 || bigOps.has($(k[0]).text().trim())) return null;
      const b = walkNode(k[0]);
      const sub = mapScript(k[1], subMap, true);
      return (b?.text && sub) ? { kind: 'atom', text: b.text + sub } : null;
    }
    if (tg === 'msubsup') {
      const k = $n.children().toArray();
      if (k.length !== 3 || bigOps.has($(k[0]).text().trim())) return null;
      const b = walkNode(k[0]);
      const sub = mapScript(k[1], subMap, true);
      const rawSup = $(k[2]).text().trim();
      const pr = /^(?:['′]+|″)$/.test(rawSup) ? rawSup.replace(/''/g, '″').replace(/'/g, '′') : null;
      const sup = pr || mapScript(k[2], supMap, false);
      return (b?.text && sub && sup) ? { kind: 'atom', text: b.text + sub + sup } : null;
    }
    if (tg === 'mover') {
      const k = $n.children().toArray();
      if (k.length !== 2) return null;
      const b = walkNode(k[0]);
      const acc = accMap[$(k[1]).text().trim()];
      return (b && Array.from(b.text).length === 1 && acc) ? { kind: 'atom', text: (b.text + acc).normalize('NFC') } : null;
    }
    if (tg === 'msqrt') {
      const r = walkRow($n.contents().toArray());
      if (!r?.text || /[\s+=−\-<>≤≥≈×÷/]/.test(r.text) || Array.from(r.text).length > 4) return null;
      return { kind: 'atom', text: `√${r.text}` };
    }
    return null;
  };

  const out = walkRow(roots);
  return out?.text || null;
}

function independentExtractSourceBlocks(rawHtml) {
  const $ = load(rawHtml || '');
  $('style, script, link, noscript, nav, section.footnotes, a.footnote-backref, hr.footnotes-sep').remove();
  $('sup').each((_, sup) => {
    const $s = $(sup);
    if ($s.hasClass('footnote-ref') || $s.find('a[href^="#fn"], a[role="doc-noteref"]').length > 0) {
      $s.remove();
    }
  });

  // Both notes and articles strip leading/trailing action links ("在线全文 · PDF") from the opening paragraph
  let firstP = $();
  for (const el of $('body').children().toArray()) {
    const tg = (el.tagName || '').toLowerCase();
    if (tg === 'hr' || ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tg)) continue;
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
        const href = ($(n).attr('href') || '').trim();
        const label = $(n).text().replace(/\s+/g, ' ').trim();
        let pIdx = idx - 1;
        while (pIdx >= 0 && nodes[pIdx].type === 'text' && !String(nodes[pIdx].data || '').trim()) pIdx--;
        const prev = pIdx >= 0 ? nodes[pIdx] : null;
        const prevTxt = prev?.type === 'text' ? String(prev.data || '') : '';
        const hasSep = /[·|/｜]\s*$/.test(prevTxt);
        const isLeadBar = pIdx < 0 && (extractedCount > 0 || /^(?:在线全文|全文|PDF|HTML|Online full text|Full text|Preprint|ArXiv|Paper|Code|源码|代码)$/i.test(label));
        if ((hasSep || isLeadBar) && label && label.length <= 24 && (/^https?:\/\//i.test(href) || href.startsWith('/'))) {
          extractedCount++;
          $(n).remove();
          if (hasSep && prev?.type === 'text') prev.data = prevTxt.replace(/\s*[·|/｜]\s*$/, '');
          idx = pIdx;
          continue;
        }
      }
      break;
    }
    const rawTxt = firstP.text().trim();
    const cleaned = rawTxt.replace(/(?:\s*[·|/｜]\s*(?:在线全文|PDF|HTML|Online full text))+\s*$/i, '').trim();
    if (!cleaned || /^(?:在线全文|PDF|HTML|Online full text)(?:\s*[·|/｜]\s*(?:在线全文|PDF|HTML|Online full text))*$/i.test(cleaned)) {
      firstP.remove();
    } else if (extractedCount === 0 && cleaned !== rawTxt) {
      firstP.text(cleaned);
    }
  }

  const prepInline = ($el) => {
    const c = $el.clone();
    if (c.find('.katex-display, .katex-error, table, figure, pre, canvas, iframe, video, audio, fieldset, form').length > 0) {
      return { bad: true, clone: c };
    }
    let bad = false;
    c.find('.katex').each((__, k) => {
      if (bad) return;
      const plain = independentConvertMathMl($, k);
      if (!plain) { bad = true; return; }
      $(k).replaceWith(plain);
    });
    if (bad || c.find('math').length > 0) return { bad: true, clone: c };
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
      if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) {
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
              if (pr.bad || pr.clone.find('svg, img').length > 0) { badList = true; return; }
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
        const hasMedia = pr.clone.find('img, svg').length > 0;
        const stripped = pr.clone.clone();
        stripped.find('img, svg').remove();
        if (hasMedia && !stripped.text().trim()) {
          blocks.push({ kind: 'unsettable', tag: 'figure' });
          return;
        }
        pr.clone.find('img, svg').remove();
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

test('Block-equality test: shown blocks equal the unbroken first N blocks of the source for every note and post in en and zh, stopping cleanly without colons, headings, cut sentences, or unshown announcements', async (t) => {
  const [entries, house] = await Promise.all([
    loadContent(ROOT, { drafts: false }),
    buildLabHouseV7({ root: ROOT, drafts: false }),
  ]);

  const verifyEntryBlocks = (entry, shownByLang, isNote) => {
    for (const lang of ['en', 'zh']) {
      const srcHtml = (lang === 'zh' && entry.zh?.html) ? entry.zh.html : entry.html;
      const sourceBlocks = independentExtractSourceBlocks(srcHtml, { isNote });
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
    }
  };

  const publishedNotes = entries.filter((e) => e.type === 'notes');
  assert.equal(house.bookshelfBooks.length, publishedNotes.length);
  for (const book of house.bookshelfBooks) {
    const entry = publishedNotes.find((e) => e.slug === book.slug);
    assert.ok(entry, `Missing note source for ${book.slug}`);
    verifyEntryBlocks(entry, book.pages[0].blocks, true);
  }

  const publishedPosts = entries.filter((e) => e.type === 'blog' || e.type === 'reports');
  const shownPosts = house.articlesStack.items.filter((a) => !a.directUrl);
  assert.equal(shownPosts.length, publishedPosts.length);
  for (const art of shownPosts) {
    const entry = publishedPosts.find((e) => e.slug === art.slug && e.type === art.type);
    assert.ok(entry, `Missing post source for ${art.slug}`);
    verifyEntryBlocks(entry, art.openingBlocks, false);
  }

  // Also test synthetic bilingual posts & notes containing ul/ol lists, nav, footnotes, and colon intros before tables/code
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'house-blocks-eq-'));
  t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));
  for (const rel of ['content', 'src/_data']) {
    await fs.cp(path.join(ROOT, rel), path.join(tmpDir, rel), { recursive: true });
  }

  const listPostDir = path.join(tmpDir, 'content/blog/synthetic-list-colon-table');
  await fs.mkdir(listPostDir, { recursive: true });
  await fs.writeFile(
    path.join(listPostDir, 'index.md'),
    [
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
    'utf8'
  );
  await fs.writeFile(
    path.join(listPostDir, 'index.zh.md'),
    [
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
    'utf8'
  );

  const [synEntries, synHouse] = await Promise.all([
    loadContent(tmpDir, { drafts: false }),
    buildLabHouseV7({ root: tmpDir, drafts: false }),
  ]);
  const synEntry = synEntries.find((e) => e.slug === 'synthetic-list-colon-table');
  const synArt = synHouse.articlesStack.items.find((a) => a.slug === 'synthetic-list-colon-table');
  assert.ok(synEntry && synArt);
  verifyEntryBlocks(synEntry, synArt.openingBlocks, false);
  assert.deepEqual(
    synArt.openingBlocks.en.map((b) => b.kind),
    ['p', 'ol'],
    'English synthetic post must include opening paragraph + ordered list and stop before colon+table'
  );
  assert.deepEqual(
    synArt.openingBlocks.zh.map((b) => b.kind),
    ['p', 'ul'],
    'Chinese synthetic post must include opening paragraph + bullet list and stop before colon+code'
  );

  // Also verify independent block-equality on synthetic bilingual future-content entries (nested lists, formulas, h4-h6, article source links)
  const synNoteDir = path.join(tmpDir, 'content/notes/synthetic-bilingual-future-eq');
  await fs.mkdir(synNoteDir, { recursive: true });
  await fs.writeFile(
    path.join(synNoteDir, 'index.md'),
    [
      '---',
      'title: "Synthetic Bilingual Equality Note"',
      'summary: "Checks block equality for nested lists, inline math, and h5 headings."',
      'date: "2026-11-26"',
      'draft: false',
      'lang: en',
      '---',
      '',
      '**Paper:** Citation · [Online full text](https://example.org/en) · [PDF](https://example.org/en.pdf)',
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
    'utf8'
  );
  await fs.writeFile(
    path.join(synNoteDir, 'index.zh.md'),
    [
      '---',
      'title: "双语块相等核查笔记"',
      'summary: "核对嵌套列表、行内公式与五级标题的块相等性。"',
      'date: "2026-11-26"',
      'draft: false',
      'lang: zh-CN',
      '---',
      '',
      '**论文：** 引文 · [在线全文](https://example.org/zh) · [PDF](https://example.org/zh.pdf)',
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
    'utf8'
  );

  const [eqEntries2, eqHouse2] = await Promise.all([
    loadContent(tmpDir, { drafts: false }),
    buildLabHouseV7({ root: tmpDir, drafts: false }),
  ]);
  const eqNoteEntry = eqEntries2.find((e) => e.slug === 'synthetic-bilingual-future-eq');
  const eqNoteBook = eqHouse2.bookshelfBooks.find((b) => b.slug === 'synthetic-bilingual-future-eq');
  assert.ok(eqNoteEntry && eqNoteBook);
  verifyEntryBlocks(eqNoteEntry, eqNoteBook.pages[0].blocks, true);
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

    const siteDir = await buildIsolatedSite(t, async (tmpDir) => {
      // 1, 2, 3, 4: Bilingual note with index.md + index.zh.md, nested lists, inline formula ($E=mc^2$ + $\alpha + \beta \le 1$),
      // h4/h5/h6 headings, followed by a paragraph with an unsettable stacked fraction ($\frac{a+b}{c+d}$) where the excerpt must stop!
      const biNoteDir = path.join(tmpDir, 'content/notes/future-bilingual-structured-note');
      await fs.mkdir(biNoteDir, { recursive: true });
      await fs.writeFile(
        path.join(biNoteDir, 'index.md'),
        [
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
        'utf8'
      );
      await fs.writeFile(
        path.join(biNoteDir, 'index.zh.md'),
        [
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
        'utf8'
      );

      // 6 (Note): Bilingual note whose first paragraph has 90 sentences -> must cut after a whole sentence at <= 6 book pages at 1440x900
      const longNoteDir = path.join(tmpDir, 'content/notes/future-ninety-sentence-note');
      await fs.mkdir(longNoteDir, { recursive: true });
      await fs.writeFile(
        path.join(longNoteDir, 'index.md'),
        [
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
        'utf8'
      );
      await fs.writeFile(
        path.join(longNoteDir, 'index.zh.md'),
        [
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
        'utf8'
      );

      // 6 (Note multi-block): Bilingual note with 62 short paragraphs (< 760 chars total!) -> must stop on a WHOLE block at <= 6 pages at 1440x900
      const manyBlocksNoteDir = path.join(tmpDir, 'content/notes/future-many-short-blocks-note');
      await fs.mkdir(manyBlocksNoteDir, { recursive: true });
      await fs.writeFile(
        path.join(manyBlocksNoteDir, 'index.md'),
        [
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
        'utf8'
      );
      await fs.writeFile(
        path.join(manyBlocksNoteDir, 'index.zh.md'),
        [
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
        'utf8'
      );

      // 2, 3, 4, 5 (Article): Bilingual article starting with "在线全文 · PDF" / "Online full text · PDF",
      // nested list, h4 and h6 headings, readable inline formula $x_1 + x_2 = y_0$, stopping before unsettable $\sum_{i=1}^n x_i$
      const linksArtDir = path.join(tmpDir, 'content/blog/future-article-links-nested-formula');
      await fs.mkdir(linksArtDir, { recursive: true });
      await fs.writeFile(
        path.join(linksArtDir, 'index.md'),
        [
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
        'utf8'
      );
      await fs.writeFile(
        path.join(linksArtDir, 'index.zh.md'),
        [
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
        'utf8'
      );

      // 6 (Article): Bilingual article with 90-sentence first paragraph -> must cut after a whole sentence at <= 4 sheets at 1440x900
      const longArtDir = path.join(tmpDir, 'content/blog/future-ninety-sentence-article');
      await fs.mkdir(longArtDir, { recursive: true });
      await fs.writeFile(
        path.join(longArtDir, 'index.md'),
        [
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
        'utf8'
      );
      await fs.writeFile(
        path.join(longArtDir, 'index.zh.md'),
        [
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
        'utf8'
      );

      // 6 (Article multi-block): Bilingual article with 44 short paragraphs (< 580 chars total!) -> must stop on a WHOLE block at <= 4 sheets at 1440x900
      const manyBlocksArtDir = path.join(tmpDir, 'content/blog/future-many-short-blocks-article');
      await fs.mkdir(manyBlocksArtDir, { recursive: true });
      await fs.writeFile(
        path.join(manyBlocksArtDir, 'index.md'),
        [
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
        'utf8'
      );
      await fs.writeFile(
        path.join(manyBlocksArtDir, 'index.zh.md'),
        [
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
        'utf8'
      );
    });

    const houseData = JSON.parse(await fs.readFile(path.join(siteDir, 'lab/house-v7-data.json'), 'utf8'));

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

      // Multi-block short paragraphs: every kept block must be a whole unclipped block, strictly < 62 / < 44 blocks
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
    const { server, port } = await serveDir(siteDir);
    t.after(() => server.close());

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());
    const page = await browser.newPage();

    // Verify Items 1–6 in live browser at 1440x900 (Canvas book & desktop article sheet) and 390x844 (Portrait DOM book & phone sheet)
    for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(vp);
      for (const [langKey, prefix] of [['en', ''], ['zh', '/zh']]) {
        const expectedNoteHref = langKey === 'zh'
          ? '/zh/notes/future-bilingual-structured-note/'
          : '/notes/future-bilingual-structured-note/';

        // Item 1, 2, 3, 4 on Bilingual Note
        await page.goto(`http://127.0.0.1:${port}${prefix}/#notes/future-bilingual-structured-note`, { waitUntil: 'networkidle' });
        await page.waitForSelector('.v7-bookshelf-scene');

        if (vp.width === 1440) {
          const insp = await page.evaluate(() => document.querySelector('[data-canvas-book]')?.__v7BookInspection);
          assert.ok(insp);
          const allLines = insp.pages.flatMap((p) => p.drawnLines);
          const outerLi = allLines.find((l) => l.type === 'listItem' && l.depth === 0);
          const innerLi = allLines.find((l) => l.type === 'listItem' && l.depth === 1);
          assert.ok(outerLi && innerLi, `Missing outer/inner list items on canvas (${langKey})`);
          assert.ok(
            innerLi.xStart - outerLi.xStart >= 15,
            `Canvas inner list item must be indented one step (${innerLi.xStart} vs ${outerLi.xStart})`
          );
          assert.ok(
            allLines.some((l) => l.type === 'h3' && l.text.includes(langKey === 'zh' ? '五级小标题' : 'Level-five note heading')),
            `Canvas must draw h5 heading as h3 (${langKey})`
          );
          // Navigate to last spread and verify colophon link href opens the Chinese page for zh and English page for en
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
          let sawNestedIndent = false;
          let sawH5 = false;
          let colophonHref = null;
          for (let step = 0; step < 15; step++) {
            const snap = await page.evaluate(() => {
              const body = document.getElementById('v7-note-measure-body');
              const outer = body.querySelector('.v7-ink-li:not(.is-nested)');
              const inner = body.querySelector('.v7-ink-li.is-nested');
              const h3 = body.querySelector('.v7-flow-h3');
              const col = body.querySelector('.v7-note-single-colophon a');
              return {
                indentDiff: (outer && inner) ? (inner.getBoundingClientRect().left - outer.getBoundingClientRect().left) : null,
                h3Text: h3 ? h3.textContent.trim() : '',
                colHref: col ? col.getAttribute('href') : null,
              };
            });
            if (snap.indentDiff !== null && snap.indentDiff >= 14) sawNestedIndent = true;
            if (snap.h3Text.includes(langKey === 'zh' ? '五级小标题' : 'Level-five note heading')) sawH5 = true;
            if (snap.colHref) colophonHref = snap.colHref;
            if ((await page.locator('#v7-note-next').count()) === 0) break;
            await page.click('#v7-note-next');
          }
          assert.equal(sawNestedIndent, true, `Portrait note inner list item must be indented one step (${langKey})`);
          assert.equal(sawH5, true, `Portrait note must render h5 heading (${langKey})`);
          assert.equal(colophonHref, expectedNoteHref, `Portrait note colophon link mismatch for ${langKey}`);
        }

        // Item 2, 3, 4, 5 on Article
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

        let sawArtNested = false;
        const seenArtHeadings = [];
        const artAllText = [];
        for (let step = 0; step < 12; step++) {
          const snap = await page.evaluate(() => {
            const el = document.getElementById('v7-excerpt-prose');
            const outer = el.querySelector('.v7-ink-li:not(.is-nested)');
            const inner = el.querySelector('.v7-ink-li.is-nested');
            return {
              indentDiff: (outer && inner) ? (inner.getBoundingClientRect().left - outer.getBoundingClientRect().left) : null,
              headings: [...el.querySelectorAll('.v7-flow-h3')].map((h) => h.textContent.trim()),
              text: el.textContent,
            };
          });
          if (snap.indentDiff !== null && snap.indentDiff >= 14) sawArtNested = true;
          seenArtHeadings.push(...snap.headings);
          artAllText.push(snap.text);
          if ((await page.locator('#v7-art-leaf-next').count()) === 0) break;
          await page.click('#v7-art-leaf-next');
        }
        assert.equal(sawArtNested, true, `Article nested list must be indented one step (${langKey} ${vp.width}x${vp.height})`);
        assert.ok(seenArtHeadings.some((h) => h.includes(langKey === 'zh' ? '四级文章标题' : 'Level-four article heading')));
        assert.ok(seenArtHeadings.some((h) => h.includes(langKey === 'zh' ? '六级文章标题' : 'Level-six article heading')));
        assert.ok(artAllText.join(' ').includes('x₁ + x₂ = y₀'));

        // Item 6 at 1440x900: <= 6 book pages and <= 4 article sheets, with full-text links present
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

    // Item 7: Room arrows focus handoff when an arrow disappears + room keeps its place after growing & shrinking window (both languages)
    for (const [langKey, prefix] of [['en', ''], ['zh', '/zh']]) {
      const ctxRoom = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
      try {
        const rp = await ctxRoom.newPage();
        await rp.goto(`http://127.0.0.1:${port}${prefix}/#study`, { waitUntil: 'networkidle' });
        await rp.waitForSelector('[data-hotspot-id]');
        await rp.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

        // Focus right pan arrow and press Enter until it disappears -> focus must move to left pan arrow!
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

        // Grow window to 1440x900, then 2560x1300, then shrink back to 390x844 -> room must keep its right-end place!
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

        // Now focus left pan arrow and press Space until it disappears -> focus must move to right pan arrow!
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

        // Grow to 1440x900 and 844x390 and shrink back to 390x844 -> room must keep its left-end place!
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
