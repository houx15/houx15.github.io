import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { load } from 'cheerio';
import { chromium } from 'playwright';
import {
  WISHES_GAME_CHINESE_ONLY,
  WISHES_GAME_META,
  WISHES_GAME_URL,
  assertWishesGameUrlPublishReady,
  buildWishesGameData,
  buildWishesGameUrls,
  isWishesGameUrlPlaceholder,
} from '../lib/wishes-game.mjs';
import { acquireSharedTestSite, withExclusiveSiteBuild } from './helpers/site-build.mjs';

const ROOT = path.resolve('.');

async function serveStatic(rootDir) {
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webp': 'image/webp',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
  };
  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      let p = path.join(rootDir, decodeURIComponent(u.pathname));
      const st = await fs.stat(p).catch(() => null);
      if (st?.isDirectory()) p = path.join(p, 'index.html');
      const data = await fs.readFile(p);
      res.writeHead(200, { 'Content-Type': mime[path.extname(p).toLowerCase()] || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, port: server.address().port };
}

test('single-place game URL derives both /en/ and / links, chineseOnly is false, and zero private addresses are stored', async () => {
  assert.equal(WISHES_GAME_URL, 'https://wishes-10001.pages.dev');
  assert.equal(isWishesGameUrlPlaceholder(WISHES_GAME_URL), false, 'Committed WISHES_GAME_URL must be the live game URL');
  assert.equal(isWishesGameUrlPlaceholder('https://placeholder.10001-wishes.invalid/'), true);
  assert.throws(
    () => assertWishesGameUrlPublishReady('https://placeholder.10001-wishes.invalid/'),
    /Refusing production build/
  );
  assert.equal(WISHES_GAME_CHINESE_ONLY, false);
  assert.equal(buildWishesGameData().langMark.en, '');
  assert.equal(buildWishesGameData({ chineseOnly: true }).langMark.en, 'in Chinese');

  const liveUrls = buildWishesGameUrls();
  assert.deepEqual(liveUrls, {
    en: 'https://wishes-10001.pages.dev/en/',
    zh: 'https://wishes-10001.pages.dev/',
  });

  // Changing WISHES_GAME_URL in one place (with or without trailing slash or subpath) updates both /en/ and /
  for (const candidate of ['https://future.wishes.org', 'https://future.wishes.org/']) {
    assert.deepEqual(buildWishesGameUrls(candidate), {
      en: 'https://future.wishes.org/en/',
      zh: 'https://future.wishes.org/',
    });
  }
  assert.deepEqual(buildWishesGameUrls('https://future.wishes.org/game/'), {
    en: 'https://future.wishes.org/game/en/',
    zh: 'https://future.wishes.org/game/',
  });

  // Verify the game URL string exists in ONE source file only (lib/wishes-game.mjs)
  const filesToScan = [];
  async function walk(dir) {
    for (const ent of await fs.readdir(dir, { withFileTypes: true })) {
      if (['.git', 'node_modules', '_site', '_preview', 'generated_images', 'drafts'].includes(ent.name)) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) await walk(full);
      else filesToScan.push(full);
    }
  }
  await walk(path.join(ROOT, 'src'));
  await walk(path.join(ROOT, 'lib'));
  await walk(path.join(ROOT, 'content/projects/10001-wishes'));

  const tailnetOrLocalPattern = /(?:^|[^0-9])100\.(?:6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.[0-9]{1,3}\.[0-9]{1,3}(?:[^0-9]|$)|\.ts\.net\b/i;
  const filesWithGameUrl = [];
  for (const f of filesToScan) {
    const raw = await fs.readFile(f);
    const latin = raw.toString('latin1');
    assert.equal(
      tailnetOrLocalPattern.test(latin),
      false,
      `Tailnet address leaked in ${path.relative(ROOT, f)}`
    );
    if (f.endsWith('.webp')) continue;
    const utf = raw.toString('utf8');
    if (utf.includes(WISHES_GAME_URL)) {
      filesWithGameUrl.push(path.relative(ROOT, f));
    }
  }
  assert.deepEqual(filesWithGameUrl, ['lib/wishes-game.mjs']);

  // Verify overriding the single WISHES_GAME_URL moves both EN (/en/) and ZH (/) across labHouseV7 and articleEntries
  const overrideRun = spawnSync(
    process.execPath,
    [
      '-e',
      `
      import assert from 'node:assert/strict';
      import buildLabHouseV7 from './src/_data/labHouseV7.js';
      import buildEntries from './src/_data/articleEntries.js';
      const house = await buildLabHouseV7();
      assert.equal(house.wishesGame.urls.en, 'https://moved.wishes.org/en/');
      assert.equal(house.wishesGame.urls.zh, 'https://moved.wishes.org/');
      const crtItem = house.projectsDirectory.items.find((p) => p.slug === '10001-wishes');
      assert.equal(crtItem.externalLinks[0].url, 'https://moved.wishes.org/en/');
      assert.equal(crtItem.externalLinks[0].urlZh, 'https://moved.wishes.org/');
      const entries = await buildEntries();
      const enEntry = entries.find((e) => e.slug === '10001-wishes' && e.url === '/projects/10001-wishes/');
      const zhEntry = entries.find((e) => e.slug === '10001-wishes' && e.url === '/zh/projects/10001-wishes/');
      assert.equal(enEntry.links[0].url, 'https://moved.wishes.org/en/');
      assert.equal(zhEntry.links[0].url, 'https://moved.wishes.org/');
      `,
    ],
    {
      cwd: ROOT,
      env: { ...process.env, WISHES_GAME_URL_TEST_OVERRIDE: 'https://moved.wishes.org' },
      encoding: 'utf8',
    }
  );
  assert.equal(overrideRun.status, 0, `Single-URL override check failed: ${overrideRun.stderr}`);

  // Production build refuses placeholder override, and succeeds with the live WISHES_GAME_URL
  const baseProdEnv = { ...process.env };
  delete baseProdEnv.SITE_DRAFTS;
  delete baseProdEnv.NODE_TEST_CONTEXT;
  delete baseProdEnv.WISHES_GAME_URL_TEST_OVERRIDE;

  const placeholderRun = spawnSync(
    process.execPath,
    ['-e', "import('./src/_data/articleEntries.js').then((m) => m.default())"],
    {
      cwd: ROOT,
      env: { ...baseProdEnv, WISHES_GAME_URL_TEST_OVERRIDE: 'https://placeholder.10001-wishes.invalid/' },
      encoding: 'utf8',
    }
  );
  assert.notEqual(placeholderRun.status, 0, 'Production build must still fail if WISHES_GAME_URL is a placeholder');
  assert.match(
    `${placeholderRun.stdout}\n${placeholderRun.stderr}`,
    /Refusing production build: replace the placeholder WISHES_GAME_URL in lib\/wishes-game\.mjs/
  );

  await withExclusiveSiteBuild(ROOT, async () => {
    const liveRun = spawnSync(
      process.execPath,
      [path.join(ROOT, 'node_modules/@11ty/eleventy/cmd.cjs')],
      { cwd: ROOT, env: baseProdEnv, encoding: 'utf8' }
    );
    assert.equal(liveRun.status, 0, `Production build must succeed with live WISHES_GAME_URL: ${liveRun.stderr}`);
  });
});

test('Workshop wooden toy sleigh (#wishes), CRT (#projects), accessible overview, classic page, and projects entry link EN to /en/ and ZH to / without in Chinese mark', { timeout: 90000 }, async (t) => {
  const lease = await acquireSharedTestSite(ROOT);
  t.after(() => lease.release());
  const siteDir = lease.siteDir;
  const expectedUrls = buildWishesGameUrls();

  // 1. Static HTML checks across accessible overview, classic page, projects index, and project entry
  const [enHomeHtml, zhHomeHtml, enClassicHtml, zhClassicHtml, enProjIdxHtml, zhProjIdxHtml, enEntryHtml, zhEntryHtml] = await Promise.all([
    fs.readFile(path.join(siteDir, 'index.html'), 'utf8'),
    fs.readFile(path.join(siteDir, 'zh/index.html'), 'utf8'),
    fs.readFile(path.join(siteDir, 'classic/index.html'), 'utf8'),
    fs.readFile(path.join(siteDir, 'zh/classic/index.html'), 'utf8'),
    fs.readFile(path.join(siteDir, 'projects/index.html'), 'utf8'),
    fs.readFile(path.join(siteDir, 'zh/projects/index.html'), 'utf8'),
    fs.readFile(path.join(siteDir, 'projects/10001-wishes/index.html'), 'utf8'),
    fs.readFile(path.join(siteDir, 'zh/projects/10001-wishes/index.html'), 'utf8'),
  ]);

  const $enHome = load(enHomeHtml);
  assert.ok($enHome('#classic-view .v7-dir-wishes-entry').text().includes(WISHES_GAME_META.title.en));
  assert.equal($enHome('#classic-view .v7-dir-wishes-entry').text().includes('in Chinese'), false);
  assert.equal($enHome('#classic-view .v7-dir-wishes-entry .v7-wishes-lang-mark').length, 0);
  assert.ok($enHome('#classic-view .v7-dir-wishes-entry').text().includes(WISHES_GAME_META.sentence.en));
  assert.equal($enHome('#classic-view .v7-dir-wishes-entry a').attr('href'), expectedUrls.en);
  assert.equal($enHome('#classic-view .v7-dir-wishes-entry a').attr('data-href-en'), expectedUrls.en);
  assert.equal($enHome('#classic-view .v7-dir-wishes-entry a').attr('data-href-zh'), expectedUrls.zh);
  assert.equal($enHome('#classic-view .v7-dir-wishes-entry a').text().trim(), 'Play');

  const $zhHome = load(zhHomeHtml);
  assert.ok($zhHome('#classic-view .v7-dir-wishes-entry').text().includes(WISHES_GAME_META.title.zh));
  assert.equal($zhHome('#classic-view .v7-dir-wishes-entry').text().includes('in Chinese'), false);
  assert.ok($zhHome('#classic-view .v7-dir-wishes-entry').text().includes(WISHES_GAME_META.sentence.zh));
  assert.equal($zhHome('#classic-view .v7-dir-wishes-entry a').attr('href'), expectedUrls.zh);
  assert.equal($zhHome('#classic-view .v7-dir-wishes-entry a').text().trim(), '开始玩');

  const $enClassic = load(enClassicHtml);
  assert.ok($enClassic('.home-update-wishes h3').text().includes('10,001 Wishes'));
  assert.equal($enClassic('.home-update-wishes .wishes-lang-mark').length, 0);
  assert.equal($enClassic('.home-update-wishes').text().includes('in Chinese'), false);
  assert.ok($enClassic('.home-update-wishes').text().includes(WISHES_GAME_META.sentence.en));
  assert.equal($enClassic(`.home-update-wishes a[href="${expectedUrls.en}"]`).length, 1);

  const $zhClassic = load(zhClassicHtml);
  assert.ok($zhClassic('.home-update-wishes h3').text().includes('10001个愿望'));
  assert.equal($zhClassic('.home-update-wishes .wishes-lang-mark').length, 0);
  assert.ok($zhClassic('.home-update-wishes').text().includes(WISHES_GAME_META.sentence.zh));
  assert.equal($zhClassic(`.home-update-wishes a[href="${expectedUrls.zh}"]`).length, 1);

  assert.ok(load(enProjIdxHtml)('a[href="/projects/10001-wishes/"]').length >= 1);
  assert.ok(load(zhProjIdxHtml)('a[href="/projects/10001-wishes/"]').length >= 1);
  assert.equal(load(enEntryHtml)(`.project-links a[href="${expectedUrls.en}"]`).text().trim(), 'Play');
  assert.equal(load(zhEntryHtml)(`.project-links a[href="${expectedUrls.zh}"]`).text().trim(), '开始玩');

  // 2. Live browser check: #workshop -> #wishes and #projects CRT in EN (/en/) & ZH (/), keyboard & portrait 390x844
  const { server, port } = await serveStatic(siteDir);
  t.after(() => server.close());

  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());

  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const ctx = await browser.newContext({ viewport: vp, reducedMotion: 'reduce' });
    const page = await ctx.newPage();

    await page.goto(`http://127.0.0.1:${port}/#workshop`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-hotspot-id="workshop-wishes"]');

    // On 390x844, tap right brass pan button once so workshop-wishes stands centered & whole
    if (vp.width === 390) {
      await page.click('#v7-room-pan-right');
      const whole = await page.$eval('[data-hotspot-id="workshop-wishes"]', (el) => {
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= window.innerWidth && r.width >= 44 && r.height >= 44;
      });
      assert.equal(whole, true, '390x844: workshop-wishes must stand whole after one right pan tap');
    }

    // Keyboard activation opens #wishes in the room and moves focus inside
    await page.focus('[data-hotspot-id="workshop-wishes"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.v7-wishes-sheet');
    assert.equal(new URL(page.url()).hash, '#wishes');

    const enSnap = await page.evaluate(() => {
      const sheet = document.querySelector('.v7-wishes-sheet');
      const img = document.querySelector('.v7-wishes-photo-img');
      const link = document.querySelector('.v7-wishes-play-link');
      const dirLink = document.querySelector('#classic-view .v7-dir-wishes-entry a');
      const sr = sheet.getBoundingClientRect();
      const lr = link.getBoundingClientRect();
      return {
        title: sheet.querySelector('.v7-wishes-title')?.textContent?.trim(),
        hasMark: Boolean(sheet.querySelector('.v7-wishes-lang-mark')),
        sentence: sheet.querySelector('.v7-wishes-sentence')?.textContent?.trim(),
        linkText: link?.textContent?.trim(),
        href: link?.getAttribute('href'),
        dirHref: dirLink?.getAttribute('href'),
        imgLoaded: Boolean(img && img.complete && img.naturalWidth === 1280 && img.naturalHeight === 720),
        overflow: sheet.scrollHeight > sheet.clientHeight + 1 || sheet.scrollWidth > sheet.clientWidth + 1,
        onScreen: sr.left >= 0 && sr.right <= window.innerWidth && sr.top >= 0 && sr.bottom <= window.innerHeight,
        linkSize: [lr.width, lr.height],
        isPortraitArt: document.querySelector('.v7-wishes-scene')?.classList.contains('is-portrait-art'),
      };
    });
    assert.equal(enSnap.title, '10,001 Wishes');
    assert.equal(enSnap.hasMark, false, 'English view must no longer display "in Chinese" mark');
    assert.equal(enSnap.sentence, WISHES_GAME_META.sentence.en);
    assert.equal(enSnap.linkText, 'Play');
    assert.equal(enSnap.href, expectedUrls.en);
    assert.equal(enSnap.dirHref, expectedUrls.en);
    assert.equal(enSnap.imgLoaded, true);
    assert.equal(enSnap.overflow, false, `Overflow in EN #wishes at ${vp.width}x${vp.height}`);
    assert.equal(enSnap.onScreen, true, `Sheet clipped at ${vp.width}x${vp.height}`);
    assert.ok(enSnap.linkSize[0] >= 43.5 && enSnap.linkSize[1] >= 43.5);
    assert.equal(enSnap.isPortraitArt, vp.width === 390);

    // Switch language live inside #wishes -> Chinese view
    await page.click('#language-switch');
    await page.waitForFunction(() => document.querySelector('.v7-wishes-title')?.textContent?.trim() === '10001个愿望');
    const zhSnap = await page.evaluate(() => {
      const sheet = document.querySelector('.v7-wishes-sheet');
      const link = sheet.querySelector('.v7-wishes-play-link');
      const dirLink = document.querySelector('#classic-view .v7-dir-wishes-entry a');
      return {
        title: sheet.querySelector('.v7-wishes-title')?.textContent?.trim(),
        hasMark: Boolean(sheet.querySelector('.v7-wishes-lang-mark')),
        sentence: sheet.querySelector('.v7-wishes-sentence')?.textContent?.trim(),
        linkText: link?.textContent?.trim(),
        href: link?.getAttribute('href'),
        dirHref: dirLink?.getAttribute('href'),
        overflow: sheet.scrollHeight > sheet.clientHeight + 1 || sheet.scrollWidth > sheet.clientWidth + 1,
      };
    });
    assert.equal(zhSnap.title, '10001个愿望');
    assert.equal(zhSnap.hasMark, false);
    assert.equal(zhSnap.sentence, WISHES_GAME_META.sentence.zh);
    assert.equal(zhSnap.linkText, '开始玩');
    assert.equal(zhSnap.href, expectedUrls.zh);
    assert.equal(zhSnap.dirHref, expectedUrls.zh);
    assert.equal(zhSnap.overflow, false, `Overflow in ZH #wishes at ${vp.width}x${vp.height}`);

    // Escape closes #wishes back to #workshop and restores focus to workshop-wishes hotspot
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.location.hash === '#workshop');
    await page.waitForFunction(() => document.activeElement?.getAttribute('data-hotspot-id') === 'workshop-wishes');

    // Check Workshop Computer CRT (#projects/10001-wishes) in ZH and EN too
    if (vp.width === 1440) {
      await page.goto(`http://127.0.0.1:${port}/zh/#projects/10001-wishes`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#v7-os-links');
      const crtZh = await page.evaluate(() => ({
        title: document.querySelector('.v7-os-proj-title')?.textContent?.trim(),
        playHref: [...document.querySelectorAll('#v7-os-links a')].find((a) => a.target === '_blank')?.getAttribute('href'),
      }));
      assert.equal(crtZh.title, '10001个愿望');
      assert.equal(crtZh.playHref, expectedUrls.zh);

      await page.click('#language-switch');
      await page.waitForFunction(() => document.querySelector('.v7-os-proj-title')?.textContent?.trim() === '10,001 Wishes');
      const crtEn = await page.evaluate(() => ({
        title: document.querySelector('.v7-os-proj-title')?.textContent?.trim(),
        playHref: [...document.querySelectorAll('#v7-os-links a')].find((a) => a.target === '_blank')?.getAttribute('href'),
      }));
      assert.equal(crtEn.title, '10,001 Wishes');
      assert.equal(crtEn.playHref, expectedUrls.en);
    }

    await ctx.close();
  }
});
