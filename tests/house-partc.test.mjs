import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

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

async function buildIsolatedSite(t) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'house-partc-'));
  t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));
  for (const name of ['src', 'lib', 'content', 'eleventy.config.js', 'package.json']) {
    await fs.cp(path.join(ROOT, name), path.join(tmpDir, name), { recursive: true });
  }
  await fs.symlink(path.join(ROOT, 'node_modules'), path.join(tmpDir, 'node_modules'), 'dir');
  execFileSync(process.execPath, [path.join(ROOT, 'node_modules/@11ty/eleventy/cmd.cjs')], {
    cwd: tmpDir,
    stdio: 'pipe',
  });
  return path.join(tmpDir, '_site');
}

test(
  'Unified sheet-fill rule across all 12 window sizes and both languages: every non-final sheet fills down to the footer (at most 2 free lines), Papers 844x390 links sit on 1 row, Reading Note covers 100% of window, and Computer buttons sit on 1 row with full/pageable summary',
  { timeout: 240000 },
  async (t) => {
    const siteDir = await buildIsolatedSite(t);
    const { server, port } = await serveDir(siteDir);
    t.after(() => server.close());

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());

    const measureContainerFreeLines = async (page, bodySelector, proseSelector) => {
      return page.evaluate(({ bodySelector, proseSelector }) => {
        const bodyEl = document.querySelector(bodySelector);
        if (!bodyEl) return null;
        const bodyRect = bodyEl.getBoundingClientRect();
        const sampleEl = bodyEl.querySelector(proseSelector) || bodyEl;
        const cs = window.getComputedStyle(sampleEl);
        const fsPx = parseFloat(cs.fontSize) || 14;
        const lhPx = parseFloat(cs.lineHeight) || (fsPx * 1.5);

        let maxBot = bodyRect.top;
        const walker = document.createTreeWalker(bodyEl, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = walker.nextNode())) {
          if (!n.nodeValue || !n.nodeValue.trim()) continue;
          const rng = document.createRange();
          rng.selectNodeContents(n);
          for (const r of rng.getClientRects()) {
            if (r.width > 0.5 && r.height > 0.5 && r.bottom > maxBot) {
              maxBot = r.bottom;
            }
          }
        }
        for (const el of bodyEl.querySelectorAll('img, figure, li, a, dt, dd, h2, h3, p')) {
          const r = el.getBoundingClientRect();
          if (r.width > 0.5 && r.height > 0.5 && r.bottom > maxBot) {
            maxBot = r.bottom;
          }
        }
        const freePx = Math.max(0, bodyRect.bottom - maxBot);
        return { freePx, lhPx, freeLines: freePx / lhPx, bodyH: bodyRect.height };
      }, { bodySelector, proseSelector });
    };

    const page = await browser.newPage();
    for (const { width, height } of ALL_12_SIZES) {
      await page.setViewportSize({ width, height });
      const sizeTag = `${width}x${height}`;

      for (const prefix of ['', '/zh']) {
        const langTag = prefix ? 'zh' : 'en';

        // 1. PAPERS: Page 1 must include abstract lines, footer must be 1 row, and every non-final page <= 2 free lines
        await page.goto(`http://127.0.0.1:${port}${prefix}/#papers/published/trust-imputation`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#v7-offprint-flow');
        const p1Check = await page.evaluate(() => {
          const prose = document.querySelector('#v7-offprint-flow .v7-offprint-prose');
          const foot = document.querySelector('#v7-offprint-foot');
          const footItems = [...document.querySelectorAll('#v7-offprint-foot .v7-ink-link, #v7-offprint-foot .v7-folio-num, #v7-offprint-foot button')];
          const mids = footItems.map((el) => {
            const r = el.getBoundingClientRect();
            return (r.top + r.bottom) * 0.5;
          });
          const rowSpread = mids.length > 1 ? Math.max(...mids) - Math.min(...mids) : 0;
          return {
            proseLen: (prose?.textContent || '').trim().length,
            footH: foot?.getBoundingClientRect().height || 0,
            rowSpread,
          };
        });
        assert.ok(p1Check.proseLen > 12, `Papers ${langTag} ${sizeTag}: Page 1 must contain abstract lines (got len=${p1Check.proseLen})`);
        assert.ok(p1Check.rowSpread <= 10, `Papers ${langTag} ${sizeTag}: footer links and page count must sit on 1 single row (rowSpread=${p1Check.rowSpread.toFixed(1)}px)`);

        for (let step = 0; step < 20; step++) {
          const hasNext = await page.locator('#v7-offprint-next').count();
          if (!hasNext) break;
          const m = await measureContainerFreeLines(page, '#v7-offprint-flow', '.v7-offprint-prose');
          assert.ok(
            m && m.freeLines <= 2.75,
            `Papers ${langTag} ${sizeTag} leaf ${step + 1}: non-final sheet has ${m?.freeLines.toFixed(2)} free lines (> 2.75 line tolerance, freePx=${m?.freePx.toFixed(1)}, lh=${m?.lhPx.toFixed(1)})`
          );
          await page.click('#v7-offprint-next');
        }

        // 2. ARTICLES EXCERPT (prose article): every non-final sheet <= 2 free lines
        await page.goto(`http://127.0.0.1:${port}${prefix}/#desk/ai-software-entry-level-evidence`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#v7-excerpt-prose');
        for (let step = 0; step < 20; step++) {
          const hasNext = await page.locator('#v7-art-leaf-next').count();
          if (!hasNext) break;
          const m = await measureContainerFreeLines(page, '#v7-excerpt-prose', 'p');
          assert.ok(
            m && m.freeLines <= 2.75,
            `Article ${langTag} ${sizeTag} leaf ${step + 1}: non-final sheet has ${m?.freeLines.toFixed(2)} free lines (> 2.75 line tolerance, freePx=${m?.freePx.toFixed(1)}, lh=${m?.lhPx.toFixed(1)})`
          );
          await page.click('#v7-art-leaf-next');
        }

        // 3. PERSONAL ALBUM:
        //    - The 3 intro CV links (CV EN, CV ZH, Full About) must ALWAYS stay together on the same leaf
        //    - No heading (h2/h3) or job/education title (dt) may EVER stand alone at the foot of a leaf without its first line
        //    - Every non-final leaf fills down to <= 2 free lines (or right up to the height of an unbreakable keep-together starter on the next leaf)
        await page.goto(`http://127.0.0.1:${port}${prefix}/#album`, { waitUntil: 'networkidle' });
        await page.waitForSelector('.v7-album-leaf-body');
        const measureAlbumLeaf = async (sel) => {
          return page.evaluate((sel) => {
            const bodyEl = document.querySelector(sel);
            if (!bodyEl || !bodyEl.children.length) return null;
            const bodyRect = bodyEl.getBoundingClientRect();
            const sampleEl = bodyEl.querySelector('.v7-album-prose, dd') || bodyEl;
            const cs = window.getComputedStyle(sampleEl);
            const fsPx = parseFloat(cs.fontSize) || 14;
            const lhPx = parseFloat(cs.lineHeight) || (fsPx * 1.5);

            let maxBot = bodyRect.top;
            const walker = document.createTreeWalker(bodyEl, NodeFilter.SHOW_TEXT);
            let n;
            while ((n = walker.nextNode())) {
              if (!n.nodeValue || !n.nodeValue.trim()) continue;
              const rng = document.createRange();
              rng.selectNodeContents(n);
              for (const r of rng.getClientRects()) {
                if (r.width > 0.5 && r.height > 0.5 && r.bottom > maxBot) maxBot = r.bottom;
              }
            }
            for (const el of bodyEl.querySelectorAll('img, figure, li, a, dt, dd, h2, h3, p')) {
              const r = el.getBoundingClientRect();
              if (r.width > 0.5 && r.height > 0.5 && r.bottom > maxBot) maxBot = r.bottom;
            }
            const freePx = Math.max(0, bodyRect.bottom - maxBot);

            // Check no orphan heading (h2/h3) or orphan job/degree title (dt without dd) at the foot of the leaf
            const lastChild = bodyEl.lastElementChild;
            const orphanHeading = Boolean(lastChild && (lastChild.tagName === 'H2' || lastChild.tagName === 'H3'));
            const dts = [...bodyEl.querySelectorAll('.v7-album-record-item')];
            const lastRecord = dts[dts.length - 1];
            const orphanDt = Boolean(
              lastChild &&
              lastChild.tagName === 'DL' &&
              lastRecord &&
              lastRecord.querySelector('dt') &&
              (!lastRecord.querySelector('dd') || !(lastRecord.querySelector('dd').textContent || '').trim())
            );

            // Check how many of the 3 intro links appear on this leaf
            const hrefs = [...bodyEl.querySelectorAll('a.v7-album-ink-link')].map((a) => a.getAttribute('href') || '');
            const introCount = hrefs.filter((h) =>
              h.includes('Yuxin_Hou_Resume_EN.pdf') ||
              h.includes('Hou_Yuxin_Resume_CN.pdf') ||
              h === '/about/' ||
              h === '/zh/about/'
            ).length;

            // Measure the unbreakable keep-together starter height at the top of THIS leaf (if it starts with h3, dt+first-line, or the 3-link intro ul)
            const firstChild = bodyEl.firstElementChild;
            let starterPx = 0;
            if (firstChild) {
              if (firstChild.tagName === 'H3') {
                const second = firstChild.nextElementSibling;
                let bot = firstChild.getBoundingClientRect().bottom;
                if (second) {
                  const firstItem = second.querySelector('.v7-album-record-item, li') || second;
                  const dd = firstItem.querySelector?.('dd');
                  if (dd) {
                    const ddRect = dd.getBoundingClientRect();
                    const ddLh = parseFloat(window.getComputedStyle(dd).lineHeight) || lhPx;
                    bot = Math.min(ddRect.bottom, ddRect.top + ddLh + 2);
                  } else {
                    bot = Math.min(firstItem.getBoundingClientRect().bottom, firstItem.getBoundingClientRect().top + lhPx * 2.2);
                  }
                }
                starterPx = Math.max(0, bot - firstChild.getBoundingClientRect().top) + 16;
              } else if (firstChild.tagName === 'DL') {
                const firstRec = firstChild.querySelector('.v7-album-record-item');
                if (firstRec && firstRec.querySelector('dt')) {
                  const dtTop = firstRec.getBoundingClientRect().top;
                  const dd = firstRec.querySelector('dd');
                  let bot = firstRec.getBoundingClientRect().bottom;
                  if (dd) {
                    const ddRect = dd.getBoundingClientRect();
                    const ddLh = parseFloat(window.getComputedStyle(dd).lineHeight) || lhPx;
                    bot = Math.min(ddRect.bottom, ddRect.top + ddLh + 2);
                  }
                  starterPx = Math.max(0, bot - dtTop) + 14;
                }
              } else if (firstChild.tagName === 'UL' && introCount === 3) {
                starterPx = firstChild.getBoundingClientRect().height + 14;
              }
            }

            return {
              freePx,
              lhPx,
              freeLines: freePx / lhPx,
              orphanHeading,
              orphanDt,
              introCount,
              starterPx,
            };
          }, sel);
        };

        const collectedLeaves = [];
        for (let step = 0; step < 20; step++) {
          const isSingle = (await page.locator('#v7-alb-measure-body').count()) > 0;
          const hasNext = (await page.locator('#v7-alb-next').count()) > 0;
          if (isSingle) {
            const m = await measureAlbumLeaf('#v7-alb-measure-body');
            if (m) collectedLeaves.push({ label: `page ${step + 1}`, m });
          } else {
            const ml = await measureAlbumLeaf('#v7-alb-left-body');
            const mr = await measureAlbumLeaf('#v7-alb-right-body');
            if (ml) collectedLeaves.push({ label: `spread ${step + 1} left leaf`, m: ml });
            if (mr) collectedLeaves.push({ label: `spread ${step + 1} right leaf`, m: mr });
          }
          if (!hasNext) break;
          await page.click('#v7-alb-next');
        }

        let sawIntroGroup = false;
        for (let idx = 0; idx < collectedLeaves.length; idx++) {
          const { label, m } = collectedLeaves[idx];
          assert.equal(m.orphanHeading, false, `Album ${langTag} ${sizeTag} ${label}: heading stood alone at the foot of the page`);
          assert.equal(m.orphanDt, false, `Album ${langTag} ${sizeTag} ${label}: job/education title stood alone at the foot of the page without its first line`);
          assert.ok(
            m.introCount === 0 || m.introCount === 3,
            `Album ${langTag} ${sizeTag} ${label}: the 3 intro links (CV EN, CV ZH, Full About) must stay together on 1 page (got ${m.introCount} on this leaf)`
          );
          if (m.introCount === 3) sawIntroGroup = true;

          if (idx < collectedLeaves.length - 1) {
            const nextStarterPx = collectedLeaves[idx + 1].m.starterPx || 0;
            const maxAllowedFreePx = Math.max(2.75 * m.lhPx, nextStarterPx);
            assert.ok(
              m.freePx <= maxAllowedFreePx,
              `Album ${langTag} ${sizeTag} ${label}: non-final leaf has ${m.freeLines.toFixed(2)} free lines (freePx=${m.freePx.toFixed(1)} > allowed=${maxAllowedFreePx.toFixed(1)}, nextStarterPx=${nextStarterPx.toFixed(1)})`
            );
          }
        }
        assert.equal(sawIntroGroup, true, `Album ${langTag} ${sizeTag}: missing the 3 intro links page`);

        // 4. READING NOTE: full-bleed window coverage (zero brown bars at 844x390 or any size) + <= 2 free lines on non-final pages
        await page.goto(`http://127.0.0.1:${port}${prefix}/#notes`, { waitUntil: 'networkidle' });
        await page.waitForSelector('.v7-bookshelf-scene');
        const noteCover = await page.evaluate(() => {
          const fr = document.querySelector('.v7-bookshelf-art-frame, .v7-bookshelf-portrait-frame');
          const r = fr.getBoundingClientRect();
          const stage = document.querySelector('[data-canvas-book]');
          return {
            left: r.left,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
            vw: window.innerWidth,
            vh: window.innerHeight,
            isCanvas: Boolean(stage),
            canvasMaxFree: stage ? Number(stage.dataset.nonFinalMaxFreeLines || '0') : 0,
          };
        });
        assert.ok(
          noteCover.left <= 0.6 && noteCover.right >= noteCover.vw - 0.6 && noteCover.top <= 0.6 && noteCover.bottom >= noteCover.vh - 0.6,
          `Reading note ${langTag} ${sizeTag}: painting must cover window edge-to-edge without bars (got ${JSON.stringify(noteCover)})`
        );
        if (noteCover.isCanvas) {
          assert.ok(
            noteCover.canvasMaxFree <= 2.75,
            `Reading note canvas spread ${langTag} ${sizeTag}: non-final page has ${noteCover.canvasMaxFree} free lines (> 2.75 line tolerance)`
          );
        } else {
          for (let step = 0; step < 20; step++) {
            const hasNext = await page.locator('#v7-note-next').count();
            if (!hasNext) break;
            const m = await measureContainerFreeLines(page, '#v7-note-measure-body', '.v7-note-single-prose');
            assert.ok(
              m && m.freeLines <= 2.75,
              `Reading note portrait ${langTag} ${sizeTag} page ${step + 1}: non-final page has ${m?.freeLines.toFixed(2)} free lines`
            );
            await page.click('#v7-note-next');
          }
        }

        // 5. COMPUTER: 1 single row of action buttons (never wrapping "App" to row 2) + full or pageable summary
        await page.goto(`http://127.0.0.1:${port}${prefix}/#projects/learning-apps/mind-imprint`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#v7-os-links');
        const crtCheck = await page.evaluate(() => {
          const bezel = document.querySelector('.v7-crt-screen-bezel').getBoundingClientRect();
          const btns = [...document.querySelectorAll('#v7-os-links a')].map((a) => a.getBoundingClientRect());
          const tops = btns.map((b) => b.top);
          const maxRight = Math.max(...btns.map((b) => b.right));
          const sumText = (document.querySelector('#v7-os-proj-summary')?.textContent || '').trim();
          const hasSumNext = Boolean(document.querySelector('#v7-os-sum-next'));
          return {
            btnCount: btns.length,
            topSpread: tops.length > 1 ? Math.max(...tops) - Math.min(...tops) : 0,
            fitsBezel: maxRight <= bezel.right - 1,
            sumText,
            hasSumNext,
          };
        });
        assert.equal(crtCheck.btnCount, 4, `Computer ${langTag} ${sizeTag}: Mind Imprint must show all 4 buttons`);
        assert.ok(crtCheck.topSpread <= 3, `Computer ${langTag} ${sizeTag}: buttons wrapped onto 2 rows (topSpread=${crtCheck.topSpread.toFixed(1)}px)`);
        assert.ok(crtCheck.fitsBezel, `Computer ${langTag} ${sizeTag}: single-row buttons exceeded CRT screen bezel`);
        if (!crtCheck.hasSumNext) {
          assert.ok(
            /[。.!?]$/.test(crtCheck.sumText),
            `Computer ${langTag} ${sizeTag}: unpaged summary stopped mid-sentence without a pager: "${crtCheck.sumText}"`
          );
        } else {
          let combined = crtCheck.sumText;
          for (let k = 0; k < 12; k++) {
            if (!(await page.locator('#v7-os-sum-next').count())) break;
            await page.click('#v7-os-sum-next');
            const part = await page.locator('#v7-os-proj-summary').textContent();
            combined += part.trim();
          }
          assert.ok(/[。.!?]$/.test(combined), `Computer ${langTag} ${sizeTag}: paged summary must reach end of full description (got "${combined}")`);
        }
      }
    }
    await page.close();
  }
);

test(
  'Painted plate, tab, brass frame, album page outline, and race-card pin clearance tests across all 12 window sizes and both languages',
  { timeout: 240000 },
  async (t) => {
    const siteDir = await buildIsolatedSite(t);
    const { server, port } = await serveDir(siteDir);
    t.after(() => server.close());

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());

    const probePage = await browser.newPage();

    // 1. Trace true painted outlines of Album pages (16:9, 3:4, 9:16), Papers brass frames & folder ears, and Sport pins!
    async function loadArtRgba(relPath) {
      const buf = await fs.readFile(path.join(siteDir, relPath));
      const b64 = `data:image/webp;base64,${buf.toString('base64')}`;
      return probePage.evaluate(async (url) => {
        const img = new Image();
        img.src = url;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const g = c.getContext('2d');
        g.drawImage(img, 0, 0);
        return { w: c.width, h: c.height, rgba: Array.from(g.getImageData(0, 0, c.width, c.height).data) };
      }, b64);
    }

    const albumOutlines = {};
    for (const [mode, rel, lProbe, rProbe] of [
      ['desktop', 'assets/lab/v7/art/station-album.webp', 0.34, 0.66],
      ['square', 'assets/lab/v7/art/station-album-square.webp', 0.30, 0.70],
      ['portrait', 'assets/lab/v7/art/station-album-portrait.webp', null, 0.45],
    ]) {
      const im = await loadArtRgba(rel);
      const rows = {};
      for (let yp = 14; yp <= 86; yp++) {
        const y = Math.round((yp / 100) * im.h);
        const walk = (startPct) => {
          if (startPct == null) return null;
          let xl = Math.round(startPct * im.w);
          let xr = xl;
          while (xl > 0 && (im.rgba[(y * im.w + xl) * 4] + im.rgba[(y * im.w + xl) * 4 + 1] + im.rgba[(y * im.w + xl) * 4 + 2]) / 3 >= 172) xl--;
          while (xr < im.w - 1 && (im.rgba[(y * im.w + xr) * 4] + im.rgba[(y * im.w + xr) * 4 + 1] + im.rgba[(y * im.w + xr) * 4 + 2]) / 3 >= 172) xr++;
          return [xl / im.w, xr / im.w];
        };
        rows[yp] = { left: walk(lProbe), right: walk(rProbe) };
      }
      albumOutlines[mode] = rows;
    }

    // Trace true brass pin circles & cream card boxes on mountains-v7.webp and mountains-v7-portrait.webp
    const sportGeo = {};
    for (const [mode, rel, cols, rows, cw, ch] of [
      ['desktop', 'assets/lab/v7/art/mountains-v7.webp', [21.55, 32.48, 43.40], [61.75, 70.35, 78.95], 9.75, 6.95],
      ['portrait', 'assets/lab/v7/art/mountains-v7-portrait.webp', [11.60, 38.15, 64.65], [45.60, 61.60, 77.60], 23.55, 13.70],
    ]) {
      const im = await loadArtRgba(rel);
      const cards = [];
      for (let ri = 0; ri < 3; ri++) {
        for (let ci = 0; ci < 3; ci++) {
          const x0 = Math.round(((cols[ci] - 0.6) / 100) * im.w);
          const x1 = Math.round(((cols[ci] + cw + 0.6) / 100) * im.w);
          const y0 = Math.round(((rows[ri] - 0.8) / 100) * im.h);
          const y1 = Math.round(((rows[ri] + ch + 0.8) / 100) * im.h);
          let cL = 9999, cR = -1, cT = 9999, cB = -1;
          for (let y = y0; y <= y1; y++) {
            for (let x = x0; x <= x1; x++) {
              const i = (y * im.w + x) * 4;
              if ((im.rgba[i] + im.rgba[i + 1] + im.rgba[i + 2]) / 3 > 205) {
                if (x < cL) cL = x;
                if (x > cR) cR = x;
                if (y < cT) cT = y;
                if (y > cB) cB = y;
              }
            }
          }
          const px0 = Math.round(cL + (cR - cL) * 0.34);
          const px1 = Math.round(cL + (cR - cL) * 0.66);
          const py0 = cT + 2;
          const py1 = Math.round(cT + (cB - cT) * 0.32);
          let pL = 9999, pR = -1, pT = 9999, pB = -1;
          for (let y = py0; y <= py1; y++) {
            for (let x = px0; x <= px1; x++) {
              const i = (y * im.w + x) * 4;
              if ((im.rgba[i] + im.rgba[i + 1] + im.rgba[i + 2]) / 3 < 194) {
                if (x < pL) pL = x;
                if (x > pR) pR = x;
                if (y < pT) pT = y;
                if (y > pB) pB = y;
              }
            }
          }
          cards.push({
            card: [cL / im.w, cT / im.h, cR / im.w, cB / im.h],
            pin: [pL / im.w, pT / im.h, pR / im.w, pB / im.h],
          });
        }
      }
      sportGeo[mode] = cards;
    }

    await probePage.close();

    const page = await browser.newPage();
    for (const { width, height } of ALL_12_SIZES) {
      await page.setViewportSize({ width, height });
      const sizeTag = `${width}x${height}`;

      for (const prefix of ['', '/zh']) {
        const langTag = prefix ? 'zh' : 'en';

        // A. Study room plates: every textW strictly inside painted plateInnerW, and primary study plates ("Articles", "About Me") whole on screen
        await page.goto(`http://127.0.0.1:${port}${prefix}/#study`, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => Array.isArray(window.__v7PlateMetrics) && window.__v7PlateMetrics.length >= 4);
        const studyPlates = await page.evaluate(() => {
          const canvasRect = document.querySelector('#v7-canvas').getBoundingClientRect();
          return {
            vw: window.innerWidth,
            canvasLeft: canvasRect.left,
            plates: window.__v7PlateMetrics,
          };
        });
        for (const pm of studyPlates.plates) {
          assert.equal(pm.mat, 'brass', `Study plate "${pm.label}" (${langTag} ${sizeTag}) must use the uniform small brass plate`);
          assert.ok(
            pm.textW <= pm.plateInnerW * 0.90,
            `Study plate "${pm.label}" (${langTag} ${sizeTag}) overflows/touches painted plate: textW=${pm.textW.toFixed(1)} vs innerW=${pm.plateInnerW.toFixed(1)}`
          );
          if (pm.label === 'Articles' || pm.label === '文章') {
            const halfW = (pm.outerW || pm.plateInnerW) * 0.5;
            const screenCx = studyPlates.canvasLeft + pm.cx;
            assert.ok(
              screenCx - halfW >= 0 && screenCx + halfW <= studyPlates.vw,
              `Study primary plate "${pm.label}" (${langTag} ${sizeTag}) cut off at viewport edge: screenCx=${screenCx.toFixed(1)}, vw=${studyPlates.vw}`
            );
          }
          if ((pm.label === 'About Me' || pm.label === '关于我') && width === 390 && height === 664) {
            const halfW = (pm.outerW || pm.plateInnerW) * 0.5;
            const screenCx = studyPlates.canvasLeft + pm.cx;
            assert.ok(
              screenCx - halfW >= 0 && screenCx + halfW <= studyPlates.vw,
              `Study plate "${pm.label}" (${langTag} 390x664) cut off at right edge: [${(screenCx - halfW).toFixed(1)}..${(screenCx + halfW).toFixed(1)}] vs ${studyPlates.vw}`
            );
          }
        }
        // B2: On portrait phones in Study, the oak filing cabinet must be visibly cut by the left screen edge so continuation is unmistakable
        if (width < height && width <= 440) {
          const cabCut = await page.evaluate(() => {
            const cab = document.querySelector('[data-hotspot-id="study-papers-cabinet"]');
            if (!cab) return null;
            const r = cab.getBoundingClientRect();
            const visW = Math.min(window.innerWidth, r.right) - Math.max(0, r.left);
            return { left: r.left, right: r.right, visFrac: visW / Math.max(1, r.width) };
          });
          assert.ok(
            cabCut && cabCut.visFrac >= 0.25 && cabCut.visFrac <= 0.92,
            `Study (${langTag} ${sizeTag}): filing cabinet must show cut at left edge (got ${JSON.stringify(cabCut)})`
          );
        }

        // B. Papers brass drawer frames ("Published", "Working") and all 5 folder tabs ("Governance", etc.) inside painted plates/ears
        for (const drawerRoute of ['#papers/published/trust-imputation', '#papers/working/opinion-structures']) {
          await page.goto(`http://127.0.0.1:${port}${prefix}/${drawerRoute}`, { waitUntil: 'networkidle' });
          await page.waitForSelector('#v7-drawer-pub-btn');
          const plateFit = await page.evaluate(() => {
            const scene = document.querySelector('.v7-papers-scene');
            const mode = scene.classList.contains('is-portrait-art')
              ? 'portrait'
              : scene.classList.contains('is-square-art')
                ? 'square'
                : 'desktop';
            const drawer = scene.dataset.drawerOpen;
            const frame = document.querySelector('.v7-art-lock-frame, .v7-square-lock-frame, .v7-portrait-lock-frame').getBoundingClientRect();
            const pubEl = document.querySelector('#v7-drawer-pub-btn .v7-drawer-card-ink');
            const workEl = document.querySelector('#v7-drawer-work-btn .v7-drawer-card-ink');
            const pubCs = getComputedStyle(pubEl);
            const workCs = getComputedStyle(workEl);
            const pubInk = pubEl.getBoundingClientRect();
            const workInk = workEl.getBoundingClientRect();
            const cardWidths = {
              desktop: { published: [0.0595, 0.0461], working: [0.0536, 0.0595] },
              square: { published: [0.0822, 0.0613], working: [0.0741, 0.0810] },
              portrait: { published: [0.1190, 0.0880], working: [0.1085, 0.1190] },
            }[mode][drawer];
            const tabs = [...document.querySelectorAll('.v7-painted-folder-tab')].map((btn) => {
              const ink = btn.querySelector('.v7-painted-folder-ink');
              const r = ink.getBoundingClientRect();
              const earW = Number(btn.dataset.earW) || 0.09;
              const yT = Number(btn.dataset.earYt) || 0;
              const yB = Number(btn.dataset.earYb) || 100;
              const xL = Number(btn.dataset.earXl) || 0;
              const earTopPx = frame.top + (yT / 100) * frame.height;
              const earBotPx = frame.top + (yB / 100) * frame.height;
              const earLeftPx = frame.left + (xL / 100) * frame.width;
              const earRightPx = earLeftPx + frame.width * earW;
              return {
                text: ink.textContent.trim(),
                inkW: r.width,
                inkH: r.height,
                earPx: frame.width * earW,
                fs: parseFloat(getComputedStyle(ink).fontSize),
                topMargin: r.top - earTopPx,
                botMargin: earBotPx - r.bottom,
                leftMargin: r.left - earLeftPx,
                rightMargin: earRightPx - r.right,
              };
            });
            return {
              pubText: pubEl.textContent.trim(),
              pubW: pubInk.width,
              pubFs: parseFloat(pubCs.fontSize),
              pubHasBox: pubCs.backgroundImage !== 'none' || (pubCs.backgroundColor !== 'rgba(0, 0, 0, 0)' && pubCs.backgroundColor !== 'transparent'),
              pubMax: frame.width * cardWidths[0],
              workText: workEl.textContent.trim(),
              workW: workInk.width,
              workFs: parseFloat(workCs.fontSize),
              workHasBox: workCs.backgroundImage !== 'none' || (workCs.backgroundColor !== 'rgba(0, 0, 0, 0)' && workCs.backgroundColor !== 'transparent'),
              workMax: frame.width * cardWidths[1],
              tabs,
            };
          });
          assert.equal(plateFit.pubHasBox, false, `Papers "${plateFit.pubText}" must not draw a white box over the brass frame`);
          assert.equal(plateFit.workHasBox, false, `Papers "${plateFit.workText}" must not draw a white box over the brass frame`);
          assert.ok(
            plateFit.pubFs >= 7.5 && plateFit.pubW <= plateFit.pubMax * 0.86,
            `Papers "${plateFit.pubText}" (${drawerRoute} ${langTag} ${sizeTag}) must stay inside brass frame with painted paper visible around it: fs=${plateFit.pubFs}px, w=${plateFit.pubW.toFixed(1)}px vs framePaper=${plateFit.pubMax.toFixed(1)}px`
          );
          assert.ok(
            plateFit.workFs >= 7.5 && plateFit.workW <= plateFit.workMax * 0.86,
            `Papers "${plateFit.workText}" (${drawerRoute} ${langTag} ${sizeTag}) must stay inside brass frame with painted paper visible around it: fs=${plateFit.workFs}px, w=${plateFit.workW.toFixed(1)}px vs framePaper=${plateFit.workMax.toFixed(1)}px`
          );
          for (const tb of plateFit.tabs) {
            assert.ok(
              tb.fs >= 9.0 &&
              tb.inkW <= tb.earPx * 0.94 &&
              tb.topMargin >= 0.4 &&
              tb.botMargin >= 0.4 &&
              tb.leftMargin >= 0.5 &&
              tb.rightMargin >= 0.5,
              `Papers folder tab "${tb.text}" (${drawerRoute} ${langTag} ${sizeTag}) touched/crossed its tab outline: fs=${tb.fs}px, w=${tb.inkW.toFixed(1)}/${tb.earPx.toFixed(1)}px, margins=[T:${tb.topMargin.toFixed(1)}, B:${tb.botMargin.toFixed(1)}, L:${tb.leftMargin.toFixed(1)}, R:${tb.rightMargin.toFixed(1)}]`
            );
          }
        }

        // C. Album left & right page text margins strictly inside painted paper outlines
        await page.goto(`http://127.0.0.1:${port}${prefix}/#album`, { waitUntil: 'networkidle' });
        await page.waitForSelector('.v7-album-leaf-body');
        const albCheck = await page.evaluate((outlines) => {
          const scene = document.querySelector('.v7-album-scene');
          const mode = scene.classList.contains('is-portrait-art')
            ? 'portrait'
            : scene.classList.contains('is-square-art')
              ? 'square'
              : 'desktop';
          const frame = document.querySelector('.v7-art-lock-frame, .v7-square-lock-frame, .v7-portrait-lock-frame').getBoundingClientRect();
          const issues = [];
          const checkSide = (sel, sideKey) => {
            const root = document.querySelector(sel);
            if (!root) return;
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            let n;
            while ((n = walker.nextNode())) {
              if (!n.nodeValue || !n.nodeValue.trim()) continue;
              const rng = document.createRange();
              rng.selectNodeContents(n);
              for (const r of rng.getClientRects()) {
                if (r.width < 1 || r.height < 1) continue;
                const midYPct = Math.max(14, Math.min(86, Math.round(((r.top + r.bottom) * 0.5 - frame.top) / frame.height * 100)));
                const span = outlines[mode]?.[midYPct]?.[sideKey];
                if (!span) continue;
                const pL = frame.left + span[0] * frame.width;
                const pR = frame.left + span[1] * frame.width;
                if (r.left < pL + 6 || r.right > pR - 6) {
                  issues.push(`${sideKey} "${n.nodeValue.trim().slice(0, 24)}" [${r.left.toFixed(1)}..${r.right.toFixed(1)}] vs paper [${pL.toFixed(1)}..${pR.toFixed(1)}]`);
                }
              }
            }
          };
          if (mode === 'portrait') {
            checkSide('#v7-alb-measure-body', 'right');
          } else {
            checkSide('#v7-alb-left-body', 'left');
            checkSide('#v7-alb-right-body', 'right');
          }
          return issues;
        }, albumOutlines);
        assert.deepEqual(albCheck, [], `Album ${langTag} ${sizeTag} text too close to painted page edge: ${albCheck.join('; ')}`);

        // D. Sport race cards: every rendered text rect strictly clear of the painted brass pin AND inside card borders
        await page.goto(`http://127.0.0.1:${port}${prefix}/#sport`, { waitUntil: 'networkidle' });
        await page.waitForSelector('.v7-bib-card');
        const pinIssues = await page.evaluate((geoMap) => {
          const scene = document.querySelector('.v7-mountain-scene');
          const mode = scene.classList.contains('is-portrait-art') ? 'portrait' : 'desktop';
          const frame = document.querySelector('.v7-art-lock-frame, .v7-portrait-lock-frame').getBoundingClientRect();
          const geo = geoMap[mode];
          const cards = [...document.querySelectorAll('.v7-bib-card')];
          const problems = [];

          cards.forEach((cardEl, idx) => {
            const g = geo[idx];
            if (!g) return;
            const cL = frame.left + g.card[0] * frame.width;
            const cT = frame.top + g.card[1] * frame.height;
            const cR = frame.left + g.card[2] * frame.width;
            const cB = frame.top + g.card[3] * frame.height;
            const pL = frame.left + g.pin[0] * frame.width;
            const pT = frame.top + g.pin[1] * frame.height;
            const pR = frame.left + g.pin[2] * frame.width;
            const pB = frame.top + g.pin[3] * frame.height;

            const walker = document.createTreeWalker(cardEl, NodeFilter.SHOW_TEXT);
            let n;
            while ((n = walker.nextNode())) {
              if (!n.nodeValue || !n.nodeValue.trim()) continue;
              const rng = document.createRange();
              rng.selectNodeContents(n);
              for (const r of rng.getClientRects()) {
                if (r.width < 1 || r.height < 1) continue;
                const hitsPin = !(r.right < pL - 1 || r.left > pR + 1 || r.bottom < pT - 1 || r.top > pB + 0.5);
                if (hitsPin) {
                  problems.push(`Card ${idx + 1} "${n.nodeValue.trim()}" [${r.left.toFixed(1)},${r.top.toFixed(1)}..${r.right.toFixed(1)},${r.bottom.toFixed(1)}] overlaps pin [${pL.toFixed(1)},${pT.toFixed(1)}..${pR.toFixed(1)},${pB.toFixed(1)}]`);
                }
                if (r.left < cL - 1 || r.right > cR + 1 || r.bottom > cB + 0.5) {
                  problems.push(`Card ${idx + 1} "${n.nodeValue.trim()}" [${r.left.toFixed(1)},${r.top.toFixed(1)}..${r.right.toFixed(1)},${r.bottom.toFixed(1)}] crosses card [${cL.toFixed(1)},${cT.toFixed(1)}..${cR.toFixed(1)},${cB.toFixed(1)}]`);
                }
              }
            }
          });
          return problems;
        }, sportGeo);
        assert.deepEqual(pinIssues, [], `Sport ${langTag} ${sizeTag} pin/card issues: ${pinIssues.join('; ')}`);

        // A1: Click card 1 to flip to its back -> discipline & link must lie strictly inside card borders,
        // whole back is a >= 44px link target, and neither date nor distance is repeated!
        const frontMetaText = await page.locator('.v7-bib-card:first-child .v7-painted-card-date').textContent();
        const frontDistText = await page.locator('.v7-bib-card:first-child .v7-painted-card-dist').textContent();
        await page.click('.v7-bib-card:first-child [data-bib-id]');
        await page.waitForSelector('.v7-bib-card:first-child.is-flipped .v7-painted-card-hit');
        const backIssues = await page.evaluate(({ geoMap, fDate, fDist }) => {
          const scene = document.querySelector('.v7-mountain-scene');
          const mode = scene.classList.contains('is-portrait-art') ? 'portrait' : 'desktop';
          const frame = document.querySelector('.v7-art-lock-frame, .v7-portrait-lock-frame').getBoundingClientRect();
          const g = geoMap[mode][0];
          const cL = frame.left + g.card[0] * frame.width;
          const cT = frame.top + g.card[1] * frame.height;
          const cR = frame.left + g.card[2] * frame.width;
          const cB = frame.top + g.card[3] * frame.height;
          const pL = frame.left + g.pin[0] * frame.width;
          const pT = frame.top + g.pin[1] * frame.height;
          const pR = frame.left + g.pin[2] * frame.width;
          const pB = frame.top + g.pin[3] * frame.height;

          const backHit = document.querySelector('.v7-bib-card:first-child.is-flipped .v7-painted-card-hit');
          const probs = [];
          if (!backHit) return ['Missing flipped back control'];
          const br = backHit.getBoundingClientRect();
          if (br.width < 44 || br.height < 44) {
            probs.push(`Back target too small: ${br.width.toFixed(1)}x${br.height.toFixed(1)}`);
          }
          const txt = (backHit.textContent || '').trim();
          if ((fDate && txt.includes(fDate.trim())) || (fDist && txt.includes(fDist.trim()))) {
            probs.push(`Back of race card repeated date or distance: "${txt}"`);
          }
          const walker = document.createTreeWalker(backHit, NodeFilter.SHOW_TEXT);
          let n;
          while ((n = walker.nextNode())) {
            if (!n.nodeValue || !n.nodeValue.trim()) continue;
            const rng = document.createRange();
            rng.selectNodeContents(n);
            for (const r of rng.getClientRects()) {
              if (r.width < 1 || r.height < 1) continue;
              const hitsPin = !(r.right < pL - 1 || r.left > pR + 1 || r.bottom < pT - 1 || r.top > pB + 0.5);
              if (hitsPin) probs.push(`Back "${n.nodeValue.trim()}" overlaps pin`);
              if (r.left < cL - 1 || r.right > cR + 1 || r.bottom > cB + 0.5 || r.top < cT - 1) {
                probs.push(`Back "${n.nodeValue.trim()}" [${r.left.toFixed(1)},${r.top.toFixed(1)}..${r.right.toFixed(1)},${r.bottom.toFixed(1)}] falls outside card [${cL.toFixed(1)},${cT.toFixed(1)}..${cR.toFixed(1)},${cB.toFixed(1)}]`);
              }
            }
          }
          return probs;
        }, { geoMap: sportGeo, fDate: frontMetaText, fDist: frontDistText });
        assert.deepEqual(backIssues, [], `Sport A1 back-of-card (${langTag} ${sizeTag}) issues: ${backIssues.join('; ')}`);
      }
    }
    await page.close();
  }
);

test(
  'Group 1 B3 loading: inline 1-2 KB blurred painting and owner name stand there from the first moment, sharp painting replaces it, other rooms wait until first is usable, and Papers loads open drawer first',
  { timeout: 120000 },
  async (t) => {
    const siteDir = await buildIsolatedSite(t);
    const { server, port } = await serveDir(siteDir);
    t.after(() => server.close());

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());

    for (const [vp, prefix, expectedName, expectedFirstArt] of [
      [{ width: 1440, height: 900 }, '', 'Yuxin Hou', 'study-v7.webp'],
      [{ width: 390, height: 844 }, '/zh', '侯煜欣', 'floorplan-v7-portrait.webp'],
    ]) {
      const ctx = await browser.newContext({ viewport: vp });
      try {
        const page = await ctx.newPage();
        let releaseGate;
        const gate = new Promise((r) => { releaseGate = r; });
        let gated = true;
        const requestedWebpBeforeSharp = [];
        await page.route('**/*.webp', async (route) => {
          const url = route.request().url();
          if (gated) {
            requestedWebpBeforeSharp.push(path.basename(new URL(url).pathname));
            await gate;
          }
          await route.continue();
        });

        await page.goto(`http://127.0.0.1:${port}${prefix}/`, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(80);

        const firstMoment = await page.evaluate(() => {
          const veil = document.querySelector('#v7-first-moment-veil');
          const nameEl = document.querySelector('.v7-first-moment-name');
          const veilCs = veil ? window.getComputedStyle(veil) : null;
          const beforeBg = veil ? window.getComputedStyle(veil, '::before').backgroundImage : '';
          return {
            visible: Boolean(veil && veilCs && veilCs.display !== 'none' && veilCs.visibility !== 'hidden'),
            name: (nameEl?.textContent || '').trim(),
            hasInlineWebp: beforeBg.includes('data:image/webp;base64,'),
            inlineBytesApprox: Math.round((beforeBg.length * 3) / 4),
          };
        });
        assert.equal(firstMoment.visible, true, `First-moment veil must be visible while painting loads (${prefix || '/'})`);
        assert.equal(firstMoment.name, expectedName, `Owner name must stand there from first moment`);
        assert.equal(firstMoment.hasInlineWebp, true, `First-moment veil must have inline blurred WebP`);
        assert.ok(firstMoment.inlineBytesApprox >= 700 && firstMoment.inlineBytesApprox <= 2600, `Inline LQIP should be ~1-2 KB (got ${firstMoment.inlineBytesApprox}B)`);

        // Before the first painting finishes loading, NO other room paintings may be requested!
        const uniqueBefore = [...new Set(requestedWebpBeforeSharp)];
        assert.deepEqual(uniqueBefore, [expectedFirstArt], `Only ${expectedFirstArt} should load before first view is usable (got ${uniqueBefore.join(', ')})`);

        // Release held requests and verify sharp painting replaces the first-moment veil
        gated = false;
        releaseGate();
        await page.waitForFunction(() => document.querySelector('#v7-stage')?.classList.contains('is-sharp-ready'));
        const veilAfter = await page.evaluate(() => window.getComputedStyle(document.querySelector('#v7-first-moment-veil')).display);
        assert.equal(veilAfter, 'none', 'Sharp painting must replace first-moment veil once ready');
      } finally {
        await ctx.close();
      }
    }

    // Papers loads ONLY the open drawer first (not both drawers simultaneously!)
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      try {
        const page = await ctx.newPage();
        const seenAtMount = [];
        page.on('request', (req) => {
          if (req.url().endsWith('.webp')) seenAtMount.push(path.basename(new URL(req.url()).pathname));
        });
        await page.goto(`http://127.0.0.1:${port}/#papers/published/trust-imputation`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#v7-papers-offprint');
        const initialWebps = [...new Set(seenAtMount)];
        assert.ok(initialWebps.includes('station-papers-cabinet.webp'), 'Open upper drawer must load first');
        assert.equal(initialWebps.includes('station-papers-lower.webp'), false, `Closed lower drawer must not block or load simultaneously with open drawer (saw ${initialWebps.join(', ')})`);
      } finally {
        await ctx.close();
      }
    }
  }
);
