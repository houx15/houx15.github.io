import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import buildLabHouseV7 from '../src/_data/labHouseV7.js';
import { validatePictureWorksData } from '../lib/validate-house-data.mjs';

const ROOT = path.resolve('.');

// Minimal valid 1x1 lossless WebP image bytes (served purely from memory, zero temp files on disk)
const TINY_WEBP = Buffer.from(
  'UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=',
  'base64'
);

let builtSitePromise = null;
function ensureBuiltSite() {
  if (!builtSitePromise) {
    builtSitePromise = (async () => {
      execFileSync(process.execPath, [path.join(ROOT, 'node_modules/@11ty/eleventy/cmd.cjs')], {
        cwd: ROOT,
        stdio: 'pipe',
      });
      return path.join(ROOT, '_site');
    })();
  }
  return builtSitePromise;
}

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

  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());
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
    const count = sIdx === 0 ? 44 : (sIdx === 7 ? 3 : 36); // series-1 has 44, series-8 has 3, total = 44 + 6*36 + 3 = 263 -> pad series-1 to 81 for exact 300!
    const exactCount = sIdx === 0 ? 81 : (sIdx === 7 ? 3 : 36);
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

  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  t.after(() => ctx.close());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // 1. Visiting Studio room (#studio) requests ZERO work images
  await page.goto(`http://127.0.0.1:${port}/zh/#studio`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-hotspot-id="studio-portfolio"]');
  assert.equal(requestedMediaPaths.length, 0, 'Closed portfolio box in Studio must request 0 work pictures');

  // 2. Opening Portfolio Box (#works) shows paginated series (6 of 8 on page 1, zero scrollbars) and requests ZERO work images
  await page.click('[data-hotspot-id="studio-portfolio"]');
  await page.waitForSelector('[data-works-mode="box"]');
  assert.equal(requestedMediaPaths.length, 0, 'Open portfolio box (#works) must request 0 work pictures');
  const boxMetrics = await page.evaluate(() => {
    const sheet = document.querySelector('.v7-portfolio-sheet');
    return {
      rows: document.querySelectorAll('.v7-portfolio-series-btn').length,
      folio: document.querySelector('.v7-folio-num')?.textContent.trim(),
      overflowY: sheet.scrollHeight - sheet.clientHeight,
    };
  });
  assert.equal(boxMetrics.rows, 6);
  assert.equal(boxMetrics.folio, '1 / 2');
  assert.ok(boxMetrics.overflowY <= 2, `Open box with 300 works must not overflow vertically (+${boxMetrics.overflowY}px)`);

  // 3. Opening Series 1 (81 works) requests ONLY page 1's 6 thumbnails (640w tier, zero 1600/2400/2560 files!)
  await page.click('[data-series-id="series-1"]');
  await page.waitForSelector('[data-works-mode="series"]');
  await page.waitForTimeout(100);
  assert.equal(requestedMediaPaths.length, 6, `Series page 1 must fetch only its 6 visible thumbnails (got ${requestedMediaPaths.length}: ${requestedMediaPaths.join(', ')})`);
  assert.equal(
    requestedMediaPaths.every((p) => /-640\.webp$|-520\.webp$/.test(p)),
    true,
    `Series contact sheet must only request thumbnail tiers, got ${requestedMediaPaths.join(', ')}`
  );

  // 4. Opening Landscape work on the Easel requests ONLY that open work's easel size, uncropped & resting on ledge
  requestedMediaPaths.length = 0;
  await page.click('[data-work-id="w-landscape"]');
  await page.waitForSelector('[data-works-mode="easel"]');
  await page.waitForTimeout(100);
  assert.equal(requestedMediaPaths.length, 1, `Opening one work on easel must request only that work (got ${requestedMediaPaths.join(', ')})`);
  assert.match(requestedMediaPaths[0], /w-landscape-(?:1600|2400)\.webp$/);

  // Check uncropped aspect ratio + non-enlargement + untitled nothing-invented across viewports
  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 2560, height: 1300 }]) {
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
        const plaque = document.getElementById('v7-easel-plaque').getBoundingClientRect();
        const overlaps = (a, b) => a && b && !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
        return {
          imgW: img.width,
          imgH: img.height,
          ratio: img.width / img.height,
          matTop: mat.top,
          plaqueBottom: plaque.bottom,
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
      assert.ok(m.matTop >= 50, `${wid} at ${vp.width}x${vp.height} must stay clear of top HUD buttons (matTop=${m.matTop})`);
      assert.ok(m.plaqueBottom <= m.vh + 1, `Plaque at ${vp.width}x${vp.height} must stay inside viewport`);
      assert.equal(m.overlapsPrev, false, `${wid} at ${vp.width}x${vp.height} overlapped prev button`);
      assert.equal(m.overlapsNext, false, `${wid} at ${vp.width}x${vp.height} overlapped next button`);
      assert.equal(m.plaqueOverlapsPrev, false, `Plaque at ${vp.width}x${vp.height} overlapped prev button`);
      assert.equal(m.plaqueOverlapsNext, false, `Plaque at ${vp.width}x${vp.height} overlapped next button`);
    }
  }

  // 5. Nothing invented on untitled/no-year/no-note work
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`http://127.0.0.1:${port}/#works/series-1/w-untitled`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#v7-easel-plaque');
  const untitledCheck = await page.evaluate(() => ({
    titleCount: document.querySelectorAll('.v7-easel-title').length,
    yearCount: document.querySelectorAll('.v7-easel-year').length,
    noteCount: document.querySelectorAll('.v7-easel-note').length,
    plaqueText: document.getElementById('v7-easel-plaque').textContent.trim(),
  }));
  assert.equal(untitledCheck.titleCount, 0);
  assert.equal(untitledCheck.yearCount, 0);
  assert.equal(untitledCheck.noteCount, 0);
  assert.doesNotMatch(untitledCheck.plaqueText, /untitled|未命名|无题/i);

  // 6. Phone navigation: Next work -> Prev work -> Back to Series -> Back to Box -> Back to Studio
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${port}/zh/#works/series-8/series-8-w1`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#v7-easel-next');
  await page.click('#v7-easel-next');
  assert.match(page.url(), /#works\/series-8\/series-8-w2$/);
  await page.click('#v7-easel-to-series');
  await page.waitForSelector('[data-works-mode="series"]');
  assert.equal(await page.locator('.v7-portfolio-work-tile').count(), 3, '3-work series shows 3 tidy tiles without pager');
  assert.equal(await page.locator('.v7-portfolio-foot').count(), 0);
  await page.click('#v7-portfolio-to-box');
  await page.waitForSelector('[data-works-mode="box"]');
  await page.click('#v7-station-back');
  await page.waitForSelector('[data-hotspot-id="studio-podcast"]');
  assert.equal((await page.evaluate(() => window.__v7Debug.getState())).mode, 'room');

  assert.deepEqual(errors, []);
});
