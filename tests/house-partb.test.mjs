import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import buildLabHouseV7 from '../src/_data/labHouseV7.js';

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

const ALL_12_SIZES = [
  { width: 390, height: 664 },
  { width: 360, height: 740 },
  { width: 360, height: 640 },
  { width: 844, height: 390 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1180, height: 820 },
  { width: 960, height: 990 },
  { width: 1366, height: 650 },
  { width: 1440, height: 790 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];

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
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'house-partb-'));
  t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));
  for (const name of ['src', 'lib', 'content', 'eleventy.config.js', 'package.json']) {
    await fs.cp(path.join(ROOT, name), path.join(tmpDir, name), { recursive: true });
  }
  await fs.symlink(path.join(ROOT, 'node_modules'), path.join(tmpDir, 'node_modules'), 'dir');
  if (mutateFn) {
    await mutateFn(tmpDir);
  }
  execFileSync(process.execPath, [path.join(ROOT, 'node_modules/@11ty/eleventy/cmd.cjs')], {
    cwd: tmpDir,
    stdio: 'pipe',
  });
  return path.join(tmpDir, '_site');
}

test('Part B data checks: Desk Badge front/back & preserved press links, Personal writing in TOC, imputation reading list, Dalian link, picture-only article fallback, and SITE_DRAFTS=1', async (t) => {
  const house = await buildLabHouseV7({ root: ROOT });

  // 1. Personal writing separated into its own Window-Bench Journal object (no longer a trailing row of articlesStack)
  assert.equal(house.articlesStack.items.some((x) => x.slug === 'personal-writing' || x.category === 'personal'), false);
  assert.ok(house.personalJournal.items.length >= 2);
  assert.ok(house.stations.some((s) => s.id === 'study-journal'));

  // 2. Desk Badge front & back + all 5 press links preserved in directoryLinks (and on /about/)
  assert.equal(house.personalBadge.portrait, '/assets/portrait.jpg');
  assert.ok(house.personalBadge.front.name.en.includes('Yuxin Hou'));
  assert.ok(house.personalBadge.front.now.en.includes('Princeton'));
  assert.ok(house.personalBadge.back.links.some((l) => l.url === '/about/'));
  const pressInDir = house.personalBadge.directoryLinks.filter((l) => /^https:\/\/(mp\.weixin\.qq\.com|www\.sohu\.com)/.test(l.url));
  assert.equal(pressInDir.length, 5, 'All 5 press/talk links must remain reachable in directoryLinks');

  // 3. data-imputation-reading-list linked on trust-imputation paper
  const trustPaper = house.publishedPapers.find((p) => p.id === 'trust-imputation');
  assert.equal(trustPaper?.readingListUrl, 'https://github.com/houx15/data-imputation-reading-list');

  // 4. Dalian race and Knoweia carry no broken external links (race.leiut.cn / knoweia.com removed)
  const dalianPin = house.travelPins.find((p) => p.id === 'pin-dalian');
  assert.ok(dalianPin, 'Dalian travel pin must exist');
  assert.equal(dalianPin.url, null, 'Dalian travel pin must not link to race.leiut.cn');
  const dalianRace = house.races.find((r) => r.date === '2025-05');
  assert.ok(dalianRace && dalianRace.url === null, 'Dalian race card must not link to race.leiut.cn');
  const knoweiaProj = house.projectsDirectory.items.find((p) => p.slug === 'knoweia');
  assert.ok(knoweiaProj, 'Knoweia project must remain in projectsDirectory');
  assert.equal(
    knoweiaProj.externalLinks.some((l) => /knoweia\.com/i.test(l.url)),
    false,
    'Knoweia project must not link to knoweia.com'
  );

  // 5. No invented podcast sentence when none exists in repository content files (S3-5)
  assert.equal(house.podcastDeck.sentence, null);

  // 6. Picture-only article opens with caption/alt/summary fallback instead of empty sheet, and SITE_DRAFTS=1 includes drafts (S3-10)
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'house-pic-draft-'));
  t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));
  for (const rel of ['content', 'src/_data']) {
    await fs.cp(path.join(ROOT, rel), path.join(tmpDir, rel), { recursive: true });
  }
  const picDir = path.join(tmpDir, 'content/blog/synthetic-picture-only-post');
  await fs.mkdir(picDir, { recursive: true });
  await fs.writeFile(
    path.join(picDir, 'index.md'),
    [
      '---',
      'title: "Picture-Only Sketchbook Entry"',
      'summary: "A field sketch from the ridge trail."',
      'date: "2026-11-20"',
      'draft: false',
      '---',
      '',
      '![Watercolor ridge sketch at dawn](/assets/house-social.jpg)',
      '',
    ].join('\n'),
    'utf8'
  );
  const draftDir = path.join(tmpDir, 'content/blog/synthetic-preview-draft-post');
  await fs.mkdir(draftDir, { recursive: true });
  await fs.writeFile(
    path.join(draftDir, 'index.md'),
    [
      '---',
      'title: "Draft Preview Verification Post"',
      'summary: "Visible only during draft preview."',
      'date: "2026-11-21"',
      'draft: true',
      '---',
      '',
      'Draft preview body sentence.',
      '',
    ].join('\n'),
    'utf8'
  );

  const prodHouse = await buildLabHouseV7({ root: tmpDir, drafts: false });
  const picItem = prodHouse.articlesStack.items.find((x) => x.slug === 'synthetic-picture-only-post');
  assert.ok(picItem && picItem.opening.en.length > 0 && picItem.opening.en[0].length > 0, 'Picture-only article must have non-empty opening fallback');
  assert.equal(prodHouse.articlesStack.items.some((x) => x.slug === 'synthetic-preview-draft-post'), false);

  const previewHouse = await buildLabHouseV7({ root: tmpDir, drafts: true });
  assert.equal(previewHouse.articlesStack.items.some((x) => x.slug === 'synthetic-preview-draft-post'), true, 'Draft must appear when drafts=true (bun run preview)');
});

test(
  'Papers sheet outline test across all 12 window sizes in both languages: every rendered text line box lies strictly inside the painted trapezoid paper sheet with inner margin',
  { timeout: 150000 },
  async (t) => {
    const siteDir = await buildIsolatedSite(t);
    const { server, port } = await serveDir(siteDir);
    t.after(() => server.close());

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());

    // Measure true pixel trapezoid outlines directly from the 3 Papers paintings
    const measurePage = await browser.newPage();
    const outlines = {};
    for (const [mode, relArt, cxPct, yLo, yHi] of [
      ['desktop', 'assets/lab/v7/art/station-papers-cabinet.webp', 72, 0.16, 0.80],
      ['square', 'assets/lab/v7/art/station-papers-cabinet-square.webp', 50, 0.61, 0.87],
      ['portrait', 'assets/lab/v7/art/station-papers-cabinet-portrait.webp', 50, 0.56, 0.91],
    ]) {
      const b64 = 'data:image/webp;base64,' + (await fs.readFile(path.join(siteDir, relArt))).toString('base64');
      outlines[mode] = await measurePage.evaluate(async ({ b64, cxPct, yLo, yHi }) => {
        const img = new Image();
        img.src = b64;
        await new Promise((r) => { img.onload = r; });
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, w, h).data;
        const isPaper = (x, y) => {
          const i = (y * w + x) * 4;
          return d[i] > 205 && d[i + 1] > 188 && d[i + 2] > 150 && (d[i] - d[i + 2]) < 74;
        };
        const cx = Math.round((w * cxPct) / 100);
        const rows = [];
        for (let y = Math.round(h * yLo); y <= Math.round(h * yHi); y += 2) {
          if (!isPaper(cx, y)) continue;
          let lx = cx;
          let rx = cx;
          while (lx > 0 && isPaper(lx - 1, y)) lx--;
          while (rx < w - 1 && isPaper(rx + 1, y)) rx++;
          if (rx - lx > w * 0.22) {
            rows.push({ yNorm: y / h, lNorm: lx / w, rNorm: rx / w });
          }
        }
        return {
          topNorm: rows[0].yNorm,
          botNorm: rows[rows.length - 1].yNorm,
          rows,
        };
      }, { b64, cxPct, yLo, yHi });
    }
    await measurePage.close();

    for (const vp of ALL_12_SIZES) {
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
      try {
        const page = await ctx.newPage();
        for (const basePath of ['/', '/zh/']) {
          for (const hash of ['#papers/published/trust-imputation', '#papers/working/opinion-structures']) {
            await page.goto(`http://127.0.0.1:${port}${basePath}${hash}`, { waitUntil: 'networkidle' });
            await page.waitForSelector('#v7-papers-offprint');
            await page.evaluate(() => document.fonts?.ready);
            await page.waitForTimeout(60);

            const errs = await page.evaluate(({ outlinesMap }) => {
              const scene = document.querySelector('.v7-papers-scene');
              const mode = scene.classList.contains('is-portrait-art')
                ? 'portrait'
                : scene.classList.contains('is-square-art')
                  ? 'square'
                  : 'desktop';
              const frame = scene.querySelector('.v7-art-lock-frame, .v7-square-lock-frame, .v7-portrait-lock-frame');
              const fr = frame.getBoundingClientRect();
              const outline = outlinesMap[mode];
              const offprint = document.getElementById('v7-papers-offprint');

              function sheetBoundsAtY(screenY) {
                const yNorm = (screenY - fr.top) / fr.height;
                let best = outline.rows[0];
                let bestDist = Infinity;
                for (const r of outline.rows) {
                  const d = Math.abs(r.yNorm - yNorm);
                  if (d < bestDist) {
                    bestDist = d;
                    best = r;
                  }
                }
                return {
                  yNorm,
                  sheetLeft: fr.left + best.lNorm * fr.width,
                  sheetRight: fr.left + best.rNorm * fr.width,
                  sheetTop: fr.top + outline.topNorm * fr.height,
                  sheetBot: fr.top + outline.botNorm * fr.height,
                };
              }

              const problems = [];
              const walker = document.createTreeWalker(offprint, NodeFilter.SHOW_TEXT);
              let node;
              let checkedLines = 0;
              while ((node = walker.nextNode())) {
                if (!node.nodeValue || !node.nodeValue.trim()) continue;
                const parentEl = node.parentElement;
                if (!parentEl || parentEl.classList.contains('v7-sr-only')) continue;
                const cs = getComputedStyle(parentEl);
                if (cs.display === 'none' || cs.visibility === 'hidden') continue;

                const range = document.createRange();
                range.selectNodeContents(node);
                for (const lr of range.getClientRects()) {
                  if (lr.width < 1 || lr.height < 1) continue;
                  checkedLines++;
                  const yMid = (lr.top + lr.bottom) * 0.5;
                  const b = sheetBoundsAtY(yMid);
                  const minMargin = 4;
                  if (lr.left < b.sheetLeft + minMargin) {
                    problems.push(`Line "${node.nodeValue.trim().slice(0, 24)}" left=${lr.left.toFixed(1)} < sheetLeft+margin=${(b.sheetLeft + minMargin).toFixed(1)} (mode=${mode})`);
                  }
                  if (lr.right > b.sheetRight - minMargin) {
                    problems.push(`Line "${node.nodeValue.trim().slice(0, 24)}" right=${lr.right.toFixed(1)} > sheetRight-margin=${(b.sheetRight - minMargin).toFixed(1)} (mode=${mode})`);
                  }
                  if (lr.top < b.sheetTop + 2 || lr.bottom > b.sheetBot - 2) {
                    problems.push(`Line "${node.nodeValue.trim().slice(0, 24)}" vertical=${lr.top.toFixed(1)}..${lr.bottom.toFixed(1)} outside sheet=${b.sheetTop.toFixed(1)}..${b.sheetBot.toFixed(1)}`);
                  }
                }
              }
              if (checkedLines < 3) problems.push(`Too few rendered text lines checked (${checkedLines})`);
              return problems;
            }, { outlinesMap: outlines });

            assert.deepEqual(
              errs,
              [],
              `Sheet outline violation at ${vp.width}x${vp.height} ${basePath}${hash}:\n${errs.join('\n')}`
            );
          }
        }
      } finally {
        await ctx.close();
      }
    }
  }
);

test(
  'Part B visual & interaction invariants: unstretched paintings, full-bleed Sport edges, 844x390 postcard & aligned spread folios, article page counter meaning, >=44px non-overlapping touch targets, keyboard focus + 12 places, accessible names, language switch directory, and data failure fallback',
  { timeout: 150000 },
  async (t) => {
    const siteDir = await buildIsolatedSite(t);
    const { server, port } = await serveDir(siteDir);
    t.after(() => server.close());

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());

    // -------------------------------------------------------------------------
    // 1. Unstretched aspect ratios across 390x844, 844x390, 960x990, 1440x900
    //    + Sport full-bleed edge pixel check (zero white strips/borders!)
    //    + Album spread folio horizontal Y-alignment + Article page counter meaning
    // -------------------------------------------------------------------------
    for (const vp of [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
      { width: 960, height: 990 },
      { width: 1440, height: 900 },
    ]) {
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
      try {
        const page = await ctx.newPage();
        for (const h of ['#desk', '#badge', '#badge?back=1', '#papers', '#notes', '#projects', '#podcast', '#sport']) {
          await page.goto(`http://127.0.0.1:${port}/zh/${h}`, { waitUntil: 'networkidle' });
          await page.waitForSelector('#v7-closeup-stage.is-open');
          await page.waitForTimeout(80);

          const ratioCheck = await page.evaluate(() => {
            const f16 = document.querySelector('.v7-art-lock-frame');
            const f34 = document.querySelector('.v7-square-lock-frame');
            const f916 = document.querySelector('.v7-portrait-lock-frame');
            const el = f16 || f34 || f916;
            if (!el) return { ok: false, msg: 'No proportional lock frame found' };
            const r = el.getBoundingClientRect();
            const actual = r.width / r.height;
            const expected = f16 ? 16 / 9 : f34 ? 3 / 4 : 9 / 16;
            return {
              ok: Math.abs(actual - expected) < 0.015,
              msg: `actual=${actual.toFixed(4)} vs expected=${expected.toFixed(4)}`,
            };
          });
          assert.equal(ratioCheck.ok, true, `${vp.width}x${vp.height} ${h} stretched painting: ${ratioCheck.msg}`);

          // Check no single CJK character stands alone on the last line of any multi-line heading
          const orphanHeading = await page.evaluate(() => {
            const heads = [...document.querySelectorAll('h2, .v7-painted-card-title, .v7-os-proj-title')];
            for (const el of heads) {
              const txt = el.textContent.trim();
              if (!/[\u4e00-\u9fff]/.test(txt)) continue;
              const range = document.createRange();
              range.selectNodeContents(el);
              const rects = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5);
              if (rects.length < 2) continue;
              // Group rects by line top (within 4px)
              const lines = [];
              for (const r of rects) {
                const last = lines[lines.length - 1];
                if (!last || Math.abs(r.top - last.top) > 4) {
                  lines.push({ top: r.top, width: r.width });
                } else {
                  last.width += r.width;
                }
              }
              const fs = parseFloat(getComputedStyle(el).fontSize);
              if (lines.length >= 2 && lines[lines.length - 1].width < fs * 1.15) {
                return `Single-char orphan line in "${txt}" (lastLineW=${lines[lines.length - 1].width.toFixed(1)}, fs=${fs})`;
              }
            }
            return null;
          });
          assert.equal(orphanHeading, null, `${vp.width}x${vp.height} ${h}: ${orphanHeading}`);
        }

        // Sport full-bleed check: zero white strips at top/bottom/left/right edges of screenshot!
        if ((vp.width === 1440 && vp.height === 900) || (vp.width === 390 && vp.height === 844)) {
          await page.goto(`http://127.0.0.1:${port}/#sport`, { waitUntil: 'networkidle' });
          await page.waitForSelector('[data-portal="mountains"]');
          await page.waitForTimeout(120);
          const shotB64 = (await page.screenshot()).toString('base64');
          const edgeWhite = await page.evaluate(async (b64) => {
            const img = new Image();
            img.src = 'data:image/png;base64,' + b64;
            await new Promise((r) => { img.onload = r; });
            const w = img.naturalWidth;
            const h = img.naturalHeight;
            const c = document.createElement('canvas');
            c.width = w;
            c.height = h;
            const g = c.getContext('2d');
            g.drawImage(img, 0, 0);
            const d = g.getImageData(0, 0, w, h).data;
            const isNearWhite = (x, y) => {
              const i = (y * w + x) * 4;
              return d[i] > 238 && d[i + 1] > 235 && d[i + 2] > 228;
            };
            let topWhite = 0;
            let botWhite = 0;
            let leftWhite = 0;
            let rightWhite = 0;
            for (let x = 0; x < w; x++) {
              if (isNearWhite(x, 1)) topWhite++;
              if (isNearWhite(x, h - 2)) botWhite++;
            }
            for (let y = 0; y < h; y++) {
              if (isNearWhite(1, y)) leftWhite++;
              if (isNearWhite(w - 2, y)) rightWhite++;
            }
            return {
              topRatio: topWhite / w,
              botRatio: botWhite / w,
              leftRatio: leftWhite / h,
              rightRatio: rightWhite / h,
            };
          }, shotB64);
          assert.ok(edgeWhite.topRatio < 0.05 && edgeWhite.botRatio < 0.05, `${vp.width}x${vp.height} Sport white strip top/bottom: ${JSON.stringify(edgeWhite)}`);
          assert.ok(edgeWhite.leftRatio < 0.05 && edgeWhite.rightRatio < 0.05, `${vp.width}x${vp.height} Sport white border left/right: ${JSON.stringify(edgeWhite)}`);
        }

        // Desk badge front renders unchanged portrait.jpg and back renders links cleanly
        await page.goto(`http://127.0.0.1:${port}/zh/#badge`, { waitUntil: 'networkidle' });
        await page.waitForSelector('.v7-badge-card-mount.is-front');
        const portraitSrc = await page.$eval('.v7-badge-photo-frame img', (img) => img.getAttribute('src'));
        assert.equal(portraitSrc, '/assets/portrait.jpg');

        // Sideways phone 844x390 Places postcard & coordinates completely inside viewport
        if (vp.width === 844 && vp.height === 390) {
          await page.goto(`http://127.0.0.1:${port}/zh/#places`, { waitUntil: 'networkidle' });
          await page.waitForSelector('.v7-vintage-postcard');
          await page.waitForTimeout(100);
          const pcBounds = await page.evaluate(() => {
            const card = document.querySelector('.v7-postcard-front').getBoundingClientRect();
            const coords = document.querySelector('.v7-postcard-coords-line').getBoundingClientRect();
            return {
              cardTop: card.top,
              cardBottom: card.bottom,
              coordsBottom: coords.bottom,
              vh: window.innerHeight,
            };
          });
          assert.ok(
            pcBounds.cardTop >= 0 && pcBounds.cardBottom <= pcBounds.vh && pcBounds.coordsBottom <= pcBounds.vh - 4,
            `844x390 Places postcard out of viewport: ${JSON.stringify(pcBounds)}`
          );
        }

        // Article excerpt page counter strictly counts pages of THIS article (hidden if 1 page, never 1 / 12!)
        await page.goto(`http://127.0.0.1:${port}/#desk/this-is-how-i-learn-about-time`, { waitUntil: 'networkidle' });
        await page.waitForSelector('.v7-articles-sheet.is-excerpt');
        const counterCheck = await page.evaluate(() => {
          const pair = document.getElementById('v7-excerpt-turn-pair');
          if (!pair || pair.hidden || !pair.textContent.trim()) return { hidden: true };
          const txt = pair.textContent.trim();
          const hasArrow = Boolean(pair.querySelector('button'));
          return { hidden: false, txt, hasArrow };
        });
        if (!counterCheck.hidden) {
          assert.equal(counterCheck.hasArrow, true, 'Visible article page counter must accompany real multi-page article navigation');
          assert.notEqual(counterCheck.txt, '1 / 12', 'Article page counter must never show total article count 1 / 12');
        }
      } finally {
        await ctx.close();
      }
    }

    // -------------------------------------------------------------------------
    // 2. S2-5 Touch targets >= 44x44px without pairwise overlaps + S3-11 accessible names
    // -------------------------------------------------------------------------
    for (const vp of [{ width: 390, height: 844 }, { width: 390, height: 664 }, { width: 1440, height: 900 }]) {
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
      try {
        const page = await ctx.newPage();
        for (const h of ['#desk', '#desk/agent-ui', '#badge', '#badge?back=1', '#papers', '#notes', '#projects', '#podcast', '#sport', '#places']) {
          await page.goto(`http://127.0.0.1:${port}/${h}`, { waitUntil: 'networkidle' });
          await page.waitForSelector('#v7-closeup-stage.is-open');
          await page.waitForTimeout(80);

          const targetIssues = await page.evaluate(() => {
            const root = document.getElementById('v7-closeup-mount');
            const els = [...root.querySelectorAll('button, a[href]')].filter((el) => {
              if (el.disabled) return false;
              const cs = getComputedStyle(el);
              if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
              // Exclude hidden back/front face of 3D postcard
              if (el.closest('.v7-postcard-back') && !el.closest('.v7-vintage-postcard.is-flipped')) return false;
              if (el.closest('.v7-postcard-front') && el.closest('.v7-vintage-postcard.is-flipped')) return false;
              const r = el.getBoundingClientRect();
              return r.width > 0 && r.height > 0;
            });

            const errs = [];
            const rects = els.map((el) => ({
              el,
              desc: (el.textContent || el.getAttribute('aria-label') || el.id || el.className).trim().replace(/\s+/g, ' ').slice(0, 32),
              r: el.getBoundingClientRect(),
            }));

            for (const { el, desc, r } of rects) {
              if (r.width < 43.5 || r.height < 43.5) {
                errs.push(`Touch target < 44px: "${desc}" is ${r.width.toFixed(1)}x${r.height.toFixed(1)}`);
              }
              // S3-11: If control has aria-label AND visible non-sr-only text, aria-label must contain visible text
              const aria = (el.getAttribute('aria-label') || '').trim().toLowerCase();
              if (aria) {
                const clone = el.cloneNode(true);
                clone.querySelectorAll('.v7-sr-only, [aria-hidden="true"]').forEach((n) => n.remove());
                const vis = clone.textContent.trim().replace(/\s+/g, ' ').toLowerCase();
                if (vis && !aria.includes(vis)) {
                  errs.push(`Visible label "${vis}" missing from aria-label "${aria}"`);
                }
              }
            }

            for (let i = 0; i < rects.length; i++) {
              for (let j = i + 1; j < rects.length; j++) {
                const a = rects[i].r;
                const b = rects[j].r;
                const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
                const iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
                if (ix * iy > 4) {
                  errs.push(`Overlapping controls (${(ix * iy).toFixed(1)}px²): "${rects[i].desc}" vs "${rects[j].desc}"`);
                }
              }
            }
            return errs;
          });

          assert.deepEqual(
            targetIssues,
            [],
            `S2-5/S3-11 failure at ${vp.width}x${vp.height} ${h}:\n${targetIssues.join('\n')}`
          );
        }
      } finally {
        await ctx.close();
      }
    }

    // -------------------------------------------------------------------------
    // 3. S2-4 Keyboard focus retention, visible focus ring contrast, all Places by keyboard & directory,
    //    S3-4 in-place language switch updating .v7-accessible-directory, and S3-7 data failure fallback
    // -------------------------------------------------------------------------
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
      try {
        const page = await ctx.newPage();
        await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => Boolean(window.__v7Debug));

        // Measure visible :focus-visible outline pixel contrast on a room hotspot
        const beforeFocusBuf = await page.screenshot();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        const focusedTag = await page.evaluate(() => document.activeElement?.className || '');
        assert.ok(focusedTag.includes('v7-hotspot'), `Expected keyboard Tab to land on .v7-hotspot, got "${focusedTag}"`);
        const afterFocusBuf = await page.screenshot();
        const focusContrast = await page.evaluate(async ([b1, b2]) => {
          async function dec(b) {
            const img = new Image();
            img.src = 'data:image/png;base64,' + b;
            await new Promise((r) => { img.onload = r; });
            const c = document.createElement('canvas');
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            const g = c.getContext('2d');
            g.drawImage(img, 0, 0);
            return g.getImageData(0, 0, c.width, c.height).data;
          }
          const d1 = await dec(b1);
          const d2 = await dec(b2);
          let strongPixels = 0;
          for (let i = 0; i < d1.length; i += 4) {
            const delta = Math.max(Math.abs(d1[i] - d2[i]), Math.abs(d1[i + 1] - d2[i + 1]), Math.abs(d1[i + 2] - d2[i + 2]));
            if (delta >= 45) strongPixels++;
          }
          return strongPixels;
        }, [beforeFocusBuf.toString('base64'), afterFocusBuf.toString('base64')]);
        assert.ok(focusContrast >= 200, `Room :focus-visible mark must be clearly visible (>=200 high-contrast pixels, got ${focusContrast})`);

        // Walking through door by Enter focuses first control in Workshop
        await page.focus('[data-hotspot-id="door-study-to-workshop"]');
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => window.__v7Debug.getState().room === 'workshop');
        await page.waitForTimeout(600);
        const workshopFocused = await page.evaluate(() => document.activeElement?.classList.contains('v7-hotspot'));
        assert.equal(workshopFocused, true, 'Walking through door must focus first hotspot in destination room');

        // Choosing a project group by keyboard keeps focus on that project group tab!
        await page.goto(`http://127.0.0.1:${port}/#projects`, { waitUntil: 'networkidle' });
        await page.waitForSelector('[data-proj-grp="1"]');
        await page.focus('[data-proj-grp="1"]');
        await page.keyboard.press('Enter');
        await page.waitForTimeout(60);
        const activeGrpFocus = await page.evaluate(() => document.activeElement?.getAttribute('data-proj-grp'));
        assert.equal(activeGrpFocus, '1', 'Focus must remain on project group tab 1 after activation');

        // Places: all travelPins reachable by ArrowRight keyboard key, and all Places listed in #classic-view directory!
        const builtData = JSON.parse(await fs.readFile(path.join(siteDir, 'lab/house-v7-data.json'), 'utf8'));
        const expectedPinsCount = builtData.travelPins.length;
        await page.goto(`http://127.0.0.1:${port}/#places`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#v7-globe-kbd-target');
        const dirPlacesCount = await page.$$eval('#classic-view .v7-dir-places-list li', (els) => els.length);
        assert.equal(dirPlacesCount, expectedPinsCount, 'All travel pins must appear in the accessible text directory');

        await page.focus('#v7-globe-kbd-target');
        const visitedPlaces = new Set();
        for (let i = 0; i < expectedPinsCount + 1; i++) {
          const title = await page.textContent('.v7-postcard-title');
          visitedPlaces.add(title.trim());
          await page.keyboard.press('ArrowRight');
          await page.waitForTimeout(35);
        }
        assert.equal(visitedPlaces.size, expectedPinsCount, `All ${expectedPinsCount} places must be selectable by keyboard ArrowRight`);

        // S3-4: Clicking #language-switch updates .v7-accessible-directory section headings, race names, and place names in-place
        await page.click('#language-switch');
        await page.waitForTimeout(40);
        const dirHeadingsZh = await page.$$eval('#classic-view .v7-dir-section h2, #classic-view .v7-dir-section h3', (els) => els.map((e) => e.textContent.trim()));
        assert.ok(
          dirHeadingsZh.some((h) => h.includes('文章')) && dirHeadingsZh.some((h) => h.includes('运动')) && dirHeadingsZh.some((h) => h.includes('足迹')),
          `Directory headings must translate to Chinese: ${dirHeadingsZh.join(', ')}`
        );

        // S3-7: When house-v7-data.json fails to load (or inline JSON is broken), stage hides and accessible directory is revealed!
        const failPage = await ctx.newPage();
        await failPage.route('**/house-v7-data.json', (route) => route.fulfill({ status: 500, body: 'err' }));
        await failPage.route(`http://127.0.0.1:${port}/`, async (route) => {
          const resp = await route.fetch();
          let body = await resp.text();
          body = body.replace(/<script id="v7-inline-data"[^>]*>[\s\S]*?<\/script>/, '<script id="v7-inline-data" type="application/json">{broken</script>');
          await route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body });
        });
        await failPage.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
        const fallbackVisible = await failPage.evaluate(() => {
          const st = document.getElementById('v7-stage');
          const dir = document.getElementById('classic-view');
          const r = dir.getBoundingClientRect();
          return st.hidden === true && r.height > 200 && r.width > 200;
        });
        assert.equal(fallbackVisible, true, 'S3-7: Failed data load must hide empty canvas stage and reveal accessible directory');
      } finally {
        await ctx.close();
      }
    }
  }
);
