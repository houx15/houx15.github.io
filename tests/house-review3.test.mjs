import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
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
    const body = (pg.body?.[langKey] || '').trim();
    const srcLinks = Array.isArray(pg.sourceLinks?.[langKey]) ? pg.sourceLinks[langKey] : [];

    if (kicker) parts.push(kicker.toUpperCase());
    if (heading) parts.push(heading);
    if (sub) parts.push(sub);
    if (body) {
      const paras = body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
      paras.forEach((p, idx) => {
        parts.push(p);
        if (idx === 0 && srcLinks.length > 0) {
          parts.push(srcLinks.map((l) => l.label).join(' · '));
        }
      });
    } else if (srcLinks.length > 0) {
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
            for (let guard = 0; guard < 24; guard++) {
              const snap = await page.evaluate(() => {
                const body = document.getElementById('v7-note-measure-body');
                const parts = [];
                for (const ch of body.children) {
                  if (ch.classList.contains('v7-note-single-kicker')) {
                    parts.push(ch.textContent.trim().toUpperCase());
                  } else if (ch.classList.contains('v7-note-source-links')) {
                    const labels = [...ch.querySelectorAll('a')].map((a) => a.textContent.trim());
                    parts.push(labels.join(' · '));
                  } else {
                    parts.push(ch.textContent.trim());
                  }
                }
                const links = [...body.querySelectorAll('.v7-note-source-link')].map((a) => {
                  const r = a.getBoundingClientRect();
                  return { href: a.getAttribute('href'), text: a.textContent.trim(), w: r.width, h: r.height, left: r.left, right: r.right };
                });
                const lineOverflow = [...body.children].some((el) => el.scrollWidth > body.clientWidth + 1);
                return {
                  parts,
                  links,
                  overflowY: body.scrollHeight > body.clientHeight + 1,
                  lineOverflow,
                };
              });
              assert.equal(snap.overflowY, false, `[${note.slug} ${langKey} ${vp.width}x${vp.height}] Portrait note page overflowed vertically`);
              assert.equal(snap.lineOverflow, false, `[${note.slug} ${langKey} ${vp.width}x${vp.height}] Portrait note line wider than page`);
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

              const nextBtn = page.locator('#v7-note-next');
              if ((await nextBtn.count()) === 0) break;
              await nextBtn.click();
            }

            const actualWords = extractOrderedWords(collected.join(' '));
            assert.deepEqual(
              actualWords,
              expectedWords,
              `[${note.slug} ${langKey} ${vp.width}x${vp.height}] Portrait drawn words mismatch expected note words`
            );
            if (note.slug === 'mass-multi-agent-self-supervision') {
              assert.ok(sawHtmlLink && sawPdfLink, 'Portrait MASS note must render real 在线全文 and PDF links');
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
              text: [...el.querySelectorAll('p')].map((p) => p.textContent).join('\n\n'),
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
