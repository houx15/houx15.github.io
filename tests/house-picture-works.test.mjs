import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import buildLabHouseV7 from '../src/_data/labHouseV7.js';
import { validatePictureWorksData } from '../lib/validate-house-data.mjs';
import { acquireSharedTestSite } from './helpers/site-build.mjs';

const ROOT = path.resolve('.');

// Minimal valid 1x1 lossless WebP image bytes (served purely from memory, zero temp files on disk)
const TINY_WEBP = Buffer.from(
  'UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=',
  'base64'
);

let builtSiteLeasePromise = null;
function ensureBuiltSite() {
  if (!builtSiteLeasePromise) {
    builtSiteLeasePromise = acquireSharedTestSite(ROOT);
  }
  return builtSiteLeasePromise.then((l) => l.siteDir);
}

let sharedBrowserPromise = null;
function ensureSharedBrowser() {
  if (!sharedBrowserPromise) {
    sharedBrowserPromise = chromium.launch({ headless: true });
  }
  return sharedBrowserPromise;
}
after(async () => {
  if (sharedBrowserPromise) {
    const b = await sharedBrowserPromise;
    await b.close().catch(() => {});
  }
  if (builtSiteLeasePromise) {
    const l = await builtSiteLeasePromise.catch(() => null);
    await l?.release();
  }
});

test('validatePictureWorksData enforces public-repo privacy, rejects private paths/metadata/originals, and forbids enlarging sizes', () => {
  // Valid empty manifest
  assert.doesNotThrow(() => validatePictureWorksData({ baseUrl: '', series: [] }));

  // Valid populated manifest with optional title/year/note omitted
  assert.doesNotThrow(() =>
    validatePictureWorksData({
      baseUrl: 'https://pictures.example.workers.dev',
      series: [
        {
          id: 'sketches',
          name: { en: 'Sketches', 'zh-CN': '速写' },
          works: [
            {
              id: 'w1',
              width: 1200,
              height: 800,
              alt: { en: 'Ink sketch of a bridge', 'zh-CN': '石桥速写' },
              sizes: [
                { w: 640, h: 427, path: 'w/a1b2c3d4-640.webp' },
                { w: 1200, h: 800, path: 'w/e5f6a7b8-1200.webp' },
              ],
            },
          ],
        },
      ],
    })
  );

  // Reject local Mac path in baseUrl or size path
  assert.throws(
    () => validatePictureWorksData({ baseUrl: '/Users/monkey/Pictures', series: [] }),
    /private filesystem/i
  );
  assert.throws(
    () =>
      validatePictureWorksData({
        baseUrl: '',
        series: [
          {
            id: 's1',
            name: 'S1',
            works: [
              {
                id: 'w1',
                width: 1000,
                height: 800,
                alt: 'alt',
                sizes: [{ w: 640, h: 512, path: 'originals/secret.jpg' }],
              },
            ],
          },
        ],
      }),
    /safe relative public object key/i
  );

  // Reject GPS/EXIF/accountId/originalPath fields
  for (const badField of ['gps', 'exif', 'location', 'latitude', 'longitude', 'originalPath', 'accountId']) {
    assert.throws(
      () =>
        validatePictureWorksData({
          baseUrl: '',
          series: [
            {
              id: 's1',
              name: 'S1',
              works: [
                {
                  id: 'w1',
                  width: 1000,
                  height: 800,
                  [badField]: 'leaked',
                  alt: 'alt',
                  sizes: [{ w: 640, h: 512, path: 'w/hash-640.webp' }],
                },
              ],
            },
          ],
        }),
      new RegExp(`forbidden private field "${badField}"`, 'i')
    );
  }

  // Reject enlarged public size
  assert.throws(
    () =>
      validatePictureWorksData({
        baseUrl: '',
        series: [
          {
            id: 's1',
            name: 'S1',
            works: [
              {
                id: 'w1',
                width: 520,
                height: 390,
                alt: 'Small work',
                sizes: [{ w: 640, h: 480, path: 'w/enlarged-640.webp' }],
              },
            ],
          },
        ],
      }),
    /never enlarge/i
  );
});

test('Empty state: default pictureWorks.json leaves Studio portfolio box quiet without a plate or coming-soon copy', async (t) => {
  const houseEmpty = await buildLabHouseV7();
  assert.equal(houseEmpty.pictureWorks.series.length, 0);
  assert.equal(
    houseEmpty.stations.some((s) => s.id === 'studio-portfolio'),
    false,
    'When no series exist yet, studio-portfolio must be omitted so the wooden box has no plate or hotspot'
  );

  const siteDir = await ensureBuiltSite();
  for (const rel of ['index.html', 'zh/index.html']) {
    const html = await fs.readFile(path.join(siteDir, rel), 'utf8');
    assert.doesNotMatch(html, /coming soon|即将推出|敬请期待/i);
    assert.doesNotMatch(html, /Picture Works \(Studio Portfolio Box\)|图片作品（画室画匣）/);
  }

  const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
  };
  const srv = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(u.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const fp = path.resolve(siteDir, '.' + rel);
      if (!fp.startsWith(siteDir)) { res.writeHead(403).end(); return; }
      const buf = await fs.readFile(fp);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }).end(buf);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => srv.close());

  const browser = await ensureSharedBrowser();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // Direct link to /#works when empty lands quietly in #studio without errors
  await page.goto(`http://127.0.0.1:${srv.address().port}/#works`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-hotspot-id="studio-podcast"]');
  assert.equal(await page.locator('[data-hotspot-id="studio-portfolio"]').count(), 0);
  const state = await page.evaluate(() => window.__v7Debug.getState());
  assert.equal(state.mode, 'room');
  assert.equal(state.room, 'studio');
  assert.deepEqual(errors, []);
});

test('Populated Studio (3 works and 300 works): lazy image loading, uncropped easel across all aspect ratios, nothing invented, and desktop/phone navigation', async (t) => {
  // Build a 300-work manifest across 8 series (with series 1 testing portrait, landscape, square, panoramic, small, and untitled works)
  const specialWorks = [
    {
      id: 'w-landscape',
      width: 2400,
      height: 1600,
      title: { en: 'Stone Bridge', 'zh-CN': '石桥秋色' },
      year: '2026',
      note: { en: 'Afternoon light by the bridge.', 'zh-CN': '石桥畔的午后光线。' },
      alt: { en: 'Watercolor stone bridge', 'zh-CN': '石桥水彩' },
      sizes: [
        { w: 640, h: 427, path: 'w/w-landscape-640.webp' },
        { w: 1600, h: 1067, path: 'w/w-landscape-1600.webp' },
        { w: 2400, h: 1600, path: 'w/w-landscape-2400.webp' },
      ],
    },
    {
      id: 'w-portrait',
      width: 1600,
      height: 2400,
      title: { en: 'Cypress Alley', 'zh-CN': '林间小径' },
      year: '2025',
      alt: { en: 'Tall cypress trees', 'zh-CN': '高耸柏树' },
      sizes: [
        { w: 427, h: 640, path: 'w/w-portrait-640.webp' },
        { w: 1067, h: 1600, path: 'w/w-portrait-1600.webp' },
        { w: 1600, h: 2400, path: 'w/w-portrait-2400.webp' },
      ],
    },
    {
      id: 'w-panorama',
      width: 2560,
      height: 900,
      title: { en: 'Distant Ridge', 'zh-CN': '远山长卷' },
      alt: { en: 'Panoramic mountain ridge', 'zh-CN': '远山长卷' },
      sizes: [
        { w: 640, h: 225, path: 'w/w-panorama-640.webp' },
        { w: 1600, h: 563, path: 'w/w-panorama-1600.webp' },
        { w: 2560, h: 900, path: 'w/w-panorama-2560.webp' },
      ],
    },
    {
      id: 'w-small',
      width: 520,
      height: 390,
      title: { en: 'Pocket Sketch', 'zh-CN': '掌心小画' },
      alt: { en: 'Small coastal sketch', 'zh-CN': '海岸小品' },
      sizes: [{ w: 520, h: 390, path: 'w/w-small-520.webp' }],
    },
    {
      id: 'w-untitled',
      width: 1500,
      height: 2000,
      alt: { en: 'Lakeside reeds in wind', 'zh-CN': '湖畔芦苇' },
      sizes: [
        { w: 480, h: 640, path: 'w/w-untitled-640.webp' },
        { w: 1200, h: 1600, path: 'w/w-untitled-1600.webp' },
      ],
    },
  ];

  const series300 = Array.from({ length: 8 }, (_, sIdx) => {
    const sid = `series-${sIdx + 1}`;
    // Exact 300 works total: 112 + 5*36 + 5 + 3 = 300 (series-7 has 5 works, series-8 has 3 works)
    const exactCount = sIdx === 0 ? 112 : (sIdx === 6 ? 5 : (sIdx === 7 ? 3 : 36));
    const works = Array.from({ length: exactCount }, (__, wIdx) => {
      if (sIdx === 0 && wIdx < specialWorks.length) return specialWorks[wIdx];
      const id = `${sid}-w${wIdx + 1}`;
      return {
        id,
        width: 1800,
        height: 1200,
        title: { en: `Study ${wIdx + 1}`, 'zh-CN': `习作 ${wIdx + 1}` },
        alt: { en: `Study ${wIdx + 1}`, 'zh-CN': `习作 ${wIdx + 1}` },
        sizes: [
          { w: 640, h: 427, path: `w/${id}-640.webp` },
          { w: 1600, h: 1067, path: `w/${id}-1600.webp` },
        ],
      };
    });
    return {
      id: sid,
      name: { en: `Series ${sIdx + 1}`, 'zh-CN': `作品系列 ${sIdx + 1}` },
      works,
    };
  });

  const populatedHouse = await buildLabHouseV7({
    pictureWorks: {
      baseUrl: '/__test-media',
      series: series300,
    },
  });
  assert.equal(populatedHouse.pictureWorks.totalWorks, 300);
  assert.equal(populatedHouse.stations.some((s) => s.id === 'studio-portfolio'), true);

  const siteDir = await ensureBuiltSite();
  const requestedMediaPaths = [];
  const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
  };
  const houseJsonBuf = Buffer.from(JSON.stringify(populatedHouse), 'utf8');

  const srv = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      const dec = decodeURIComponent(u.pathname);
      if (dec.startsWith('/__test-media/')) {
        requestedMediaPaths.push(dec);
        res.writeHead(200, { 'Content-Type': 'image/webp' }).end(TINY_WEBP);
        return;
      }
      if (dec === '/lab/house-v7-data.json') {
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' }).end(houseJsonBuf);
        return;
      }
      let rel = dec;
      if (rel.endsWith('/')) rel += 'index.html';
      const fp = path.resolve(siteDir, '.' + rel);
      if (!fp.startsWith(siteDir)) { res.writeHead(403).end(); return; }
      const buf = await fs.readFile(fp);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }).end(buf);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => srv.close());
  const port = srv.address().port;

  const browser = await ensureSharedBrowser();

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  t.after(() => ctx.close());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // 1. Visiting Studio room (#studio) requests ZERO work images
  await page.goto(`http://127.0.0.1:${port}/zh/#studio`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-hotspot-id="studio-portfolio"]');
  assert.equal(requestedMediaPaths.length, 0, 'Closed portfolio box in Studio must request 0 work pictures');

  // 2. Opening Portfolio Box (#works) shows up to 6 series prints (first picture of each visible series, no 01/02, no totals headline, no left arrow on page 1)
  await page.click('[data-hotspot-id="studio-portfolio"]');
  await page.waitForSelector('[data-works-mode="box"]');
  await page.waitForTimeout(100);
  assert.equal(requestedMediaPaths.length, 6, `Open box page 1 of 8 series must fetch only the 6 visible lead prints (got ${requestedMediaPaths.length})`);
  assert.equal(requestedMediaPaths.every((p) => /-640\.webp$/.test(p)), true, 'Open box must only fetch 640w thumbnail prints');
  const boxMetrics = await page.evaluate(() => {
    const sheet = document.querySelector('.v7-portfolio-sheet');
    return {
      cards: document.querySelectorAll('.v7-portfolio-series-card').length,
      hasMasthead: Boolean(sheet.querySelector('.v7-portfolio-masthead')),
      hasPrevOnPage1: Boolean(document.getElementById('v7-box-prev')),
      hasNextOnPage1: Boolean(document.getElementById('v7-box-next')),
      folio: document.querySelector('.v7-folio-num')?.textContent.trim(),
      overflowY: sheet.scrollHeight - sheet.clientHeight,
      sheetText: sheet.textContent,
    };
  });
  assert.equal(boxMetrics.cards, 6);
  assert.equal(boxMetrics.hasMasthead, false, 'Opened box must have no headline with totals');
  assert.equal(boxMetrics.hasPrevOnPage1, false, 'On page 1, previous-page arrow must not be rendered');
  assert.equal(boxMetrics.hasNextOnPage1, true);
  assert.equal(boxMetrics.folio, '1 / 2');
  assert.doesNotMatch(boxMetrics.sheetText, /\b01\b|2025–2026/, 'Opened box must have no 01/02 numbers or year ranges');
  assert.ok(boxMetrics.overflowY <= 2, `Open box with 300 works must not overflow vertically (+${boxMetrics.overflowY}px)`);

  // 3. Opening Series 1 (81 works): no "← 作品匣" crumb (one way back only), no prev arrow on page 1, requests ONLY page 1's new thumbnails
  requestedMediaPaths.length = 0;
  await page.click('[data-series-id="series-1"]');
  await page.waitForSelector('[data-works-mode="series"]');
  await page.waitForTimeout(100);
  assert.ok(requestedMediaPaths.length <= 6, `Series page 1 must fetch only its visible thumbnails (got ${requestedMediaPaths.length})`);
  assert.equal(
    requestedMediaPaths.every((p) => /-640\.webp$|-520\.webp$/.test(p)),
    true,
    `Series contact sheet must only request thumbnail tiers, got ${requestedMediaPaths.join(', ')}`
  );
  assert.equal(await page.locator('#v7-portfolio-to-box').count(), 0, 'Series sheet must not duplicate back button');
  assert.equal(await page.locator('#v7-series-prev').count(), 0, 'First page of series must omit left arrow');
  assert.equal(await page.locator('#v7-series-next').count(), 1);

  // 4. Opening first work (w-landscape) on the Easel: requests ONLY that work's easel size, omits left arrow at work 1, has no counter and no series link
  requestedMediaPaths.length = 0;
  await page.click('[data-work-id="w-landscape"]');
  await page.waitForSelector('[data-works-mode="easel"]');
  await page.waitForTimeout(100);
  assert.equal(requestedMediaPaths.length, 1, `Opening one work on easel must request only that work (got ${requestedMediaPaths.join(', ')})`);
  assert.match(requestedMediaPaths[0], /w-landscape-(?:1600|2400)\.webp$/);
  assert.equal(await page.locator('#v7-easel-prev').count(), 0, 'First work in series must omit previous arrow instead of fading it');
  assert.equal(await page.locator('#v7-easel-next').count(), 1);
  assert.equal(await page.locator('#v7-easel-to-series').count(), 0, 'Easel must have no duplicate series link');
  assert.doesNotMatch(await page.locator('#v7-easel-plaque').textContent(), /1\s*\/\s*81/, 'Easel label must have no counter');

  // Check uncropped aspect ratio + non-enlargement + tablet/sideways dominance + phone raised tray + wide-screen label growth
  const labelMeasuresByVp = new Map();
  for (const vp of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 1024, height: 768 },
    { width: 2560, height: 1300 },
  ]) {
    await page.setViewportSize(vp);
    for (const [wid, expectedRatio, maxW] of [
      ['w-landscape', 2400 / 1600, Infinity],
      ['w-portrait', 1600 / 2400, Infinity],
      ['w-panorama', 2560 / 900, Infinity],
      ['w-small', 520 / 390, 520],
    ]) {
      await page.goto(`http://127.0.0.1:${port}/zh/#works/series-1/${wid}`, { waitUntil: 'networkidle' });
      await page.waitForSelector(`#v7-easel-work-img[data-easel-work="${wid}"]`);
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const m = await page.evaluate(() => {
        const img = document.getElementById('v7-easel-work-img').getBoundingClientRect();
        const mat = document.getElementById('v7-easel-work-mat').getBoundingClientRect();
        const prev = document.getElementById('v7-easel-prev')?.getBoundingClientRect();
        const next = document.getElementById('v7-easel-next')?.getBoundingClientRect();
        const plaqueEl = document.getElementById('v7-easel-plaque');
        const plaque = plaqueEl?.getBoundingClientRect();
        const plaqueCs = plaqueEl ? getComputedStyle(plaqueEl) : null;
        const overlaps = (a, b) => Boolean(a && b && !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom));
        return {
          imgW: img.width,
          imgH: img.height,
          ratio: img.width / img.height,
          matTop: mat.top,
          matBottom: mat.bottom,
          plaqueW: plaque ? plaque.width : 0,
          plaqueBottom: plaque ? plaque.bottom : mat.bottom,
          titleFontPx: parseFloat(getComputedStyle(document.querySelector('.v7-easel-title')).fontSize || '0'),
          plaqueBg: plaqueCs ? plaqueCs.backgroundImage : '',
          plaqueShadow: plaqueCs ? plaqueCs.boxShadow : 'none',
          isRaisedTray: Boolean(document.querySelector('.v7-easel-scene.is-raised-tray')),
          vh: window.innerHeight,
          vw: window.innerWidth,
          overlapsPrev: overlaps(mat, prev),
          overlapsNext: overlaps(mat, next),
          plaqueOverlapsPrev: overlaps(plaque, prev),
          plaqueOverlapsNext: overlaps(plaque, next),
        };
      });
      assert.ok(
        Math.abs(m.ratio - expectedRatio) < 0.02,
        `${wid} at ${vp.width}x${vp.height} must stay uncropped (expected ratio ${expectedRatio.toFixed(3)}, got ${m.ratio.toFixed(3)}, ${m.imgW}x${m.imgH})`
      );
      assert.ok(m.imgW <= maxW + 1, `${wid} at ${vp.width}x${vp.height} must never enlarge past ${maxW}px (got ${m.imgW}px)`);
      assert.ok(m.matTop >= 10, `${wid} at ${vp.width}x${vp.height} must stay inside viewport top (matTop=${m.matTop})`);
      assert.ok(m.plaqueBottom <= m.vh + 1, `Plaque at ${vp.width}x${vp.height} must stay inside viewport`);
      assert.match(m.plaqueBg, /easel-paper-label\.webp/, 'Easel label must use painted paper art');
      assert.equal(m.plaqueShadow, 'none', 'Easel label must not have a web card drop shadow');
      assert.equal(m.overlapsPrev, false, `${wid} at ${vp.width}x${vp.height} overlapped prev button`);
      assert.equal(m.overlapsNext, false, `${wid} at ${vp.width}x${vp.height} overlapped next button`);
      assert.equal(m.plaqueOverlapsPrev, false, `Plaque at ${vp.width}x${vp.height} overlapped prev button`);
      assert.equal(m.plaqueOverlapsNext, false, `Plaque at ${vp.width}x${vp.height} overlapped next button`);

      // On portrait phone (390x844), landscape & panoramic works use the raised tray so work + label sit around the middle
      if (vp.width === 390 && vp.height === 844 && (wid === 'w-landscape' || wid === 'w-panorama')) {
        assert.equal(m.isRaisedTray, true, `${wid} on 390x844 phone must use raised-tray easel`);
        const groupCenterY = (m.matTop + m.plaqueBottom) * 0.5;
        assert.ok(groupCenterY >= 320 && groupCenterY <= 490, `${wid} + label on 390x844 must sit around vertical middle (got centerY=${groupCenterY.toFixed(1)})`);
      }

      // On sideways phone (844x390) and tablet (1024x768), full-size works must dominate the screen
      if ((vp.width === 844 && vp.height === 390 || vp.width === 1024 && vp.height === 768) && wid === 'w-landscape') {
        assert.ok(m.imgH >= vp.height * 0.56, `w-landscape at ${vp.width}x${vp.height} must be the largest object (height=${m.imgH}px vs vh=${vp.height})`);
      }
      if (wid === 'w-landscape') {
        labelMeasuresByVp.set(`${vp.width}x${vp.height}`, { plaqueW: m.plaqueW, titleFontPx: m.titleFontPx });
      }
    }
  }

  // On very wide windows (2560x1300), the easel label and its text grow proportionally with the easel
  const lbl1440 = labelMeasuresByVp.get('1440x900');
  const lbl2560 = labelMeasuresByVp.get('2560x1300');
  assert.ok(lbl2560.plaqueW >= lbl1440.plaqueW * 1.45, `Easel label must grow with easel on 2560x1300 (${lbl2560.plaqueW}px vs ${lbl1440.plaqueW}px)`);
  assert.ok(lbl2560.titleFontPx >= lbl1440.titleFontPx * 1.45, `Easel label text must grow with easel on 2560x1300 (${lbl2560.titleFontPx}px vs ${lbl1440.titleFontPx}px)`);

  // Incomplete last rows (3 items and 5 items) stand centered in the middle of the sheet, not at the left
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`http://127.0.0.1:${port}/zh/#works/series-8`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-works-mode="series"] .v7-portfolio-grid[data-tile-count="3"]');
  const center3 = await page.evaluate(() => {
    const g = document.querySelector('.v7-portfolio-grid').getBoundingClientRect();
    const t3 = document.querySelectorAll('.v7-portfolio-work-tile')[2].getBoundingClientRect();
    return { diff: Math.abs((t3.left + t3.right) * 0.5 - (g.left + g.right) * 0.5) };
  });
  assert.ok(center3.diff <= 3, `3rd tile in 3-item grid must stand centered in the middle of the sheet (diff=${center3.diff}px)`);

  await page.goto(`http://127.0.0.1:${port}/zh/#works/series-7`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-works-mode="series"] .v7-portfolio-grid[data-tile-count="5"]');
  const center5 = await page.evaluate(() => {
    const g = document.querySelector('.v7-portfolio-grid').getBoundingClientRect();
    const tiles = document.querySelectorAll('.v7-portfolio-work-tile');
    const t4 = tiles[3].getBoundingClientRect();
    const t5 = tiles[4].getBoundingClientRect();
    return { diff: Math.abs((t4.left + t5.right) * 0.5 - (g.left + g.right) * 0.5) };
  });
  assert.ok(center5.diff <= 3, `Last row of 5-item grid must stand centered in the middle of the sheet (diff=${center5.diff}px)`);

  // 5. Work without title, year, and text has NO label at all (#v7-easel-plaque absent)
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`http://127.0.0.1:${port}/#works/series-1/w-untitled`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#v7-easel-work-img[data-easel-work="w-untitled"]');
  assert.equal(await page.locator('#v7-easel-plaque').count(), 0, 'Work without title, year, and text must have no label at all');

  // 6. Phone navigation via the single top-left back button (work -> series -> box -> room) and end-of-series arrow omission
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${port}/zh/#works/series-8/series-8-w2`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#v7-easel-next');
  await page.click('#v7-easel-next');
  assert.match(page.url(), /#works\/series-8\/series-8-w3$/);
  assert.equal(await page.locator('#v7-easel-next').count(), 0, 'Last work in series must omit next arrow');
  assert.equal(await page.locator('#v7-easel-prev').count(), 1);
  // Top-left round button steps: work -> series -> box -> Studio room
  await page.click('#v7-station-back');
  await page.waitForSelector('[data-works-mode="series"]');
  assert.equal(await page.locator('.v7-portfolio-work-tile').count(), 3, '3-work series shows 3 tidy tiles without pager');
  assert.equal(await page.locator('.v7-portfolio-foot').count(), 0);
  await page.click('#v7-station-back');
  await page.waitForSelector('[data-works-mode="box"]');
  await page.click('#v7-station-back');
  await page.waitForSelector('[data-hotspot-id="studio-podcast"]');
  assert.equal((await page.evaluate(() => window.__v7Debug.getState())).mode, 'room');

  assert.deepEqual(errors, []);
});
