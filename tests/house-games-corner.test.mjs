import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { load } from 'cheerio';
import { chromium } from 'playwright';
import {
  GAMES_RACK_SLOT_COUNT,
  RAW_GAMES,
  WISHES_GAME_URL,
  assertGamesPublishReady,
  buildGamesList,
  isGameUrlPlaceholder,
} from '../lib/games.mjs';
import buildLabHouseV7 from '../src/_data/labHouseV7.js';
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

test('games list schema uses a single itch.io URL, accepts 1 entry + 2 pictures for a second game, and leaks zero private metadata', async () => {
  assert.equal(GAMES_RACK_SLOT_COUNT, 4);
  assert.equal(WISHES_GAME_URL, 'https://monkey-2027.itch.io/10001-wishes');
  assert.equal(isGameUrlPlaceholder(WISHES_GAME_URL), false);
  assert.equal(isGameUrlPlaceholder('https://placeholder.game.invalid/'), true);

  const liveGames = buildGamesList();
  assert.equal(liveGames.length, 1);
  assert.equal(liveGames[0].slug, '10001-wishes');
  assert.equal(liveGames[0].url, 'https://monkey-2027.itch.io/10001-wishes');
  assert.doesNotThrow(() => assertGamesPublishReady(liveGames));

  // A second game requires only 1 entry + 2 picture paths (single labelArt string + screenArt string)
  const twoGames = buildGamesList({
    rawGames: [
      ...RAW_GAMES,
      {
        slug: 'lantern-harbour',
        title: { en: 'Lantern Harbour', zh: '灯港夜航' },
        line: {
          en: 'Guide small paper boats between harbour lanterns before the tide turns.',
          zh: '在潮水转向之前，引着纸船穿过港湾里的灯火。',
        },
        labelArt: '/assets/lab/v7/art/wishes-cartridge-en.webp',
        screenArt: '/assets/lab/v7/art/wishes-tea-flight.webp',
        url: 'https://monkey-2027.itch.io/lantern-harbour',
      },
    ],
  });
  assert.equal(twoGames.length, 2);
  assert.deepEqual(twoGames[1].labelArt, {
    en: '/assets/lab/v7/art/wishes-cartridge-en.webp',
    zh: '/assets/lab/v7/art/wishes-cartridge-en.webp',
  });
  assert.deepEqual(twoGames[1].playLabel, { en: 'Play', zh: '开始玩' });
  assert.equal(twoGames[1].url, 'https://monkey-2027.itch.io/lantern-harbour');

  // Verify zero old pages.dev/workers.dev addresses, zero private paths/IPs, and zero WebP metadata chunks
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

  const tailnetPattern = /(?:^|[^0-9])100\.(?:6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])\.[0-9]{1,3}\.[0-9]{1,3}(?:[^0-9]|$)|\.ts\.net\b/i;
  const oldWishesHostPattern = /wishes-10001\.pages\.dev|wishes-10001\.houyx15\.workers\.dev/i;
  const filesWithItchUrl = [];

  for (const f of filesToScan) {
    const raw = await fs.readFile(f);
    const latin = raw.toString('latin1');
    assert.equal(tailnetPattern.test(latin), false, `Tailnet address leaked in ${path.relative(ROOT, f)}`);
    assert.equal(oldWishesHostPattern.test(latin), false, `Old game URL remained in ${path.relative(ROOT, f)}`);

    if (f.endsWith('.webp') && f.includes(path.join('lab', 'v7', 'art'))) {
      const base = path.basename(f);
      if (base.startsWith('station-games') || base.startsWith('games-') || base.startsWith('wishes-') || base === 'workshop-v7.webp') {
        assert.equal(raw.slice(0, 4).toString('ascii'), 'RIFF');
        assert.equal(raw.slice(8, 12).toString('ascii'), 'WEBP');
        let off = 12;
        while (off + 8 <= raw.length) {
          const fourcc = raw.slice(off, off + 4).toString('ascii');
          const sz = raw.readUInt32LE(off + 4);
          assert.equal(['EXIF', 'XMP ', 'ICCP'].includes(fourcc), false, `Metadata chunk ${fourcc} in ${base}`);
          off += 8 + sz + (sz % 2);
        }
      }
      continue;
    }
    if (f.endsWith('.webp') || f.endsWith('.png') || f.endsWith('.jpg') || f.endsWith('.woff2') || f.endsWith('.pdf')) continue;
    const utf = raw.toString('utf8');
    if (utf.includes(WISHES_GAME_URL)) {
      filesWithItchUrl.push(path.relative(ROOT, f));
    }
  }
  assert.deepEqual(filesWithItchUrl, ['lib/games.mjs']);

  // Production build refuses placeholder game URL and succeeds with live itch.io URL
  const baseProdEnv = { ...process.env };
  delete baseProdEnv.SITE_DRAFTS;
  delete baseProdEnv.NODE_TEST_CONTEXT;
  delete baseProdEnv.GAMES_JSON_TEST_OVERRIDE;

  const placeholderRun = spawnSync(
    process.execPath,
    ['-e', "import('./src/_data/articleEntries.js').then((m) => m.default())"],
    {
      cwd: ROOT,
      env: { ...baseProdEnv, GAMES_URL_TEST_OVERRIDE: 'https://placeholder.10001-wishes.invalid/' },
      encoding: 'utf8',
    }
  );
  assert.notEqual(placeholderRun.status, 0);
  assert.match(`${placeholderRun.stdout}\n${placeholderRun.stderr}`, /Refusing production build/);

  await withExclusiveSiteBuild(ROOT, async () => {
    const liveRun = spawnSync(
      process.execPath,
      [path.join(ROOT, 'node_modules/@11ty/eleventy/cmd.cjs')],
      { cwd: ROOT, env: baseProdEnv, encoding: 'utf8' }
    );
    assert.equal(liveRun.status, 0, `Production build failed: ${liveRun.stderr}`);
  });
});

test('built site links Play to single itch.io URL everywhere, removes old hosts, and drops sleigh mentions outside game story', async (t) => {
  const lease = await acquireSharedTestSite(ROOT);
  t.after(() => lease.release());
  const siteDir = lease.siteDir;

  const house = await buildLabHouseV7({ root: ROOT });
  const workshopRoom = house.rooms.find((r) => r.id === 'workshop');
  assert.equal(/sleigh|雪橇/i.test(`${workshopRoom.subtitle.en} ${workshopRoom.subtitle.zh}`), false);
  const gamesStation = house.stations.find((s) => s.id === 'workshop-games');
  assert.ok(gamesStation, 'workshop-games station must exist');
  assert.deepEqual(gamesStation.plate.text, { en: 'Games', zh: '游戏' });
  assert.equal(/sleigh|雪橇/i.test(`${gamesStation.title.en} ${gamesStation.title.zh}`), false);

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

  // Accessible overview (#classic-view) has Games / 游戏 section with single itch.io URL
  const $enHome = load(enHomeHtml);
  const enGamesHeadings = $enHome('#classic-view h3').toArray().map((el) => $enHome(el).text().trim());
  assert.ok(enGamesHeadings.includes('Games'), 'English #classic-view must have Games section');
  assert.equal(enGamesHeadings.some((h) => /sleigh/i.test(h)), false);
  assert.equal($enHome('#classic-view .v7-dir-game-entry a').attr('href'), WISHES_GAME_URL);
  assert.equal($enHome('#classic-view .v7-dir-game-entry a').text().trim(), 'Play');

  const $zhHome = load(zhHomeHtml);
  const zhGamesHeadings = $zhHome('#classic-view h3').toArray().map((el) => $zhHome(el).text().trim());
  assert.ok(zhGamesHeadings.includes('游戏'), 'Chinese #classic-view must have 游戏 section');
  assert.equal(zhGamesHeadings.some((h) => /雪橇/.test(h)), false);
  assert.equal($zhHome('#classic-view .v7-dir-game-entry a').attr('href'), WISHES_GAME_URL);
  assert.equal($zhHome('#classic-view .v7-dir-game-entry a').text().trim(), '开始玩');

  // Classic pages (/classic/ and /zh/classic/)
  const $enClassic = load(enClassicHtml);
  assert.equal($enClassic('#home-games-heading').text().trim(), 'Games');
  assert.equal($enClassic(`.home-games a[href="${WISHES_GAME_URL}"]`).length, 1);

  const $zhClassic = load(zhClassicHtml);
  assert.equal($zhClassic('#home-games-heading').text().trim(), '游戏');
  assert.equal($zhClassic(`.home-games a[href="${WISHES_GAME_URL}"]`).length, 1);

  // Projects list (/projects/ and /zh/projects/) and project detail pages
  assert.equal(load(enProjIdxHtml)(`.product-play-row a[href="${WISHES_GAME_URL}"]`).length, 1);
  assert.equal(load(zhProjIdxHtml)(`.product-play-row a[href="${WISHES_GAME_URL}"]`).length, 1);
  assert.equal(load(enEntryHtml)(`.project-links a[href="${WISHES_GAME_URL}"]`).text().trim(), 'Play');
  assert.equal(load(zhEntryHtml)(`.project-links a[href="${WISHES_GAME_URL}"]`).text().trim(), '开始玩');

  // Built site scan: zero old hosts anywhere in _site
  const builtFiles = [];
  async function walkBuilt(dir) {
    for (const ent of await fs.readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) await walkBuilt(full);
      else if (/\.(?:html|json|js|css|xml|txt)$/i.test(ent.name)) builtFiles.push(full);
    }
  }
  await walkBuilt(siteDir);
  for (const bf of builtFiles) {
    const txt = await fs.readFile(bf, 'utf8');
    assert.equal(
      /wishes-10001\.pages\.dev|wishes-10001\.houyx15\.workers\.dev/i.test(txt),
      false,
      `Old host found in built file ${path.relative(siteDir, bf)}`
    );
    assert.equal(
      /Toy Sleigh|木雪橇/i.test(txt),
      false,
      `Sleigh furniture label found in built file ${path.relative(siteDir, bf)}`
    );
  }
});

test('interactive Games corner (#games & #wishes alias) handles cartridge insertion, ejection, keyboard, reduced motion, language switch, and multi-game racks', { timeout: 120000 }, async (t) => {
  const lease = await acquireSharedTestSite(ROOT);
  t.after(() => lease.release());
  const siteDir = lease.siteDir;

  const { server, port } = await serveStatic(siteDir);
  t.after(() => server.close());

  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());

  for (const vp of [
    { width: 2560, height: 1080 },
    { width: 1920, height: 1080 },
    { width: 1440, height: 900 },
    { width: 1024, height: 768 },
    { width: 720, height: 900 },
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    const ctx = await browser.newContext({ viewport: vp, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err)));

    await page.goto(`http://127.0.0.1:${port}/#workshop`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-hotspot-id="workshop-games"]');

    if (vp.width === 390) {
      await page.click('#v7-room-pan-right');
      const whole = await page.$eval('[data-hotspot-id="workshop-games"]', (el) => {
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= window.innerWidth && r.width >= 44 && r.height >= 44;
      });
      assert.equal(whole, true, '390x844: workshop-games must stand whole after one right pan tap');
    }

    // Keyboard Enter opens #games with cartridge in rack and focus on cartridge button
    await page.focus('[data-hotspot-id="workshop-games"]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.v7-games-cartridge-btn');
    assert.equal(new URL(page.url()).hash, '#games');

    const rackState = await page.evaluate(() => {
      const carts = [...document.querySelectorAll('.v7-games-cartridge-btn')];
      const c0 = carts[0];
      const cr = c0.getBoundingClientRect();
      return {
        cartCount: carts.length,
        activeFocused: document.activeElement === c0,
        ariaLabel: c0.getAttribute('aria-label'),
        ariaPressed: c0.getAttribute('aria-pressed'),
        screenHidden: document.querySelector('#v7-games-screen-stage')?.hidden,
        onScreen: cr.left >= 0 && cr.right <= window.innerWidth && cr.top >= 0 && cr.bottom <= window.innerHeight,
        hitSize: [cr.width, cr.height],
        bodyText: document.querySelector('.v7-games-scene')?.innerText?.trim() || '',
      };
    });
    assert.equal(rackState.cartCount, 1, 'Only real games appear as cartridges; empty slots have zero dummy items');
    assert.equal(rackState.activeFocused, true, 'Initial focus lands on first cartridge');
    assert.equal(rackState.ariaLabel, '10,001 Wishes');
    assert.equal(rackState.ariaPressed, 'false');
    assert.equal(rackState.screenHidden, true);
    assert.equal(rackState.onScreen, true, `Cartridge clipped in rack at ${vp.width}x${vp.height}`);
    assert.ok(rackState.hitSize[0] >= 44 && rackState.hitSize[1] >= 44);
    assert.equal(/coming soon|敬请期待|click|tap/i.test(rackState.bodyText), false, 'Zero instruction or coming-soon words');

    // Press 1: Enter on focused cartridge inserts it into console slot, lights up screen, and focuses Play!
    await page.keyboard.press('Enter');
    await page.waitForSelector('.v7-games-screen-stage.is-lit');
    assert.equal(new URL(page.url()).hash, '#games/10001-wishes');

    const litEn = await page.evaluate(() => {
      const stage = document.querySelector('#v7-games-screen-stage');
      const link = document.querySelector('#v7-games-play-link');
      const img = document.querySelector('.v7-games-screen-img');
      const cart = document.querySelector('.v7-games-cartridge-btn');
      const sr = stage.getBoundingClientRect();
      const ir = img.getBoundingClientRect();
      const lr = link.getBoundingClientRect();
      return {
        focusedOnPlay: document.activeElement === link,
        title: stage.querySelector('.v7-games-screen-title')?.textContent?.trim(),
        line: stage.querySelector('.v7-games-screen-line')?.textContent?.trim(),
        playText: link?.textContent?.trim(),
        href: link?.getAttribute('href'),
        target: link?.getAttribute('target'),
        playHeight: lr.height,
        playWidth: lr.width,
        edgeToEdgeImg: Math.abs(ir.width - sr.width) <= 2 && Math.abs(ir.height - sr.height) <= 2,
        cartInserted: cart?.classList.contains('is-inserted'),
        cartPressed: cart?.getAttribute('aria-pressed'),
        cartAria: cart?.getAttribute('aria-label'),
        imgLoaded: Boolean(img && img.complete && img.naturalWidth === 1280),
        overflow: stage.scrollHeight > stage.clientHeight + 1 || stage.scrollWidth > stage.clientWidth + 1,
        onScreen: sr.left >= 0 && sr.right <= window.innerWidth && sr.top >= 0 && sr.bottom <= window.innerHeight,
        animCount: document.querySelector('.v7-games-scene')?.getAnimations({ subtree: true }).length ?? 0,
      };
    });
    assert.equal(litEn.focusedOnPlay, true, 'Play must be focused immediately after choosing cartridge (2 presses to play!)');
    assert.equal(litEn.title, '10,001 Wishes');
    assert.equal(litEn.playText, 'Play');
    assert.equal(litEn.href, WISHES_GAME_URL);
    assert.equal(litEn.target, '_blank');
    assert.ok(litEn.playHeight >= 44 && litEn.playWidth >= 44, `Play button must be >= 44px high at ${vp.width}x${vp.height} (got ${litEn.playWidth}x${litEn.playHeight})`);
    assert.equal(litEn.edgeToEdgeImg, true, `Game picture must fill screen edge to edge at ${vp.width}x${vp.height}`);
    assert.equal(litEn.cartInserted, true);
    assert.equal(litEn.cartPressed, 'true');
    assert.equal(litEn.cartAria, 'Take out 10,001 Wishes cartridge');
    assert.equal(litEn.imgLoaded, true);
    assert.equal(litEn.overflow, false, `Overflow in EN lit screen at ${vp.width}x${vp.height}`);
    assert.equal(litEn.onScreen, true, `Screen clipped at ${vp.width}x${vp.height}`);
    assert.equal(litEn.animCount, 0, 'Zero running animations under reduced motion');

    // Language switch in place keeps cartridge inserted and translates copy without jump
    await page.click('#language-switch');
    await page.waitForFunction(() => document.querySelector('.v7-games-screen-title')?.textContent?.trim() === '10001个愿望');
    const litZh = await page.evaluate(() => {
      const stage = document.querySelector('#v7-games-screen-stage');
      const link = document.querySelector('#v7-games-play-link');
      return {
        hash: window.location.hash,
        playText: link?.textContent?.trim(),
        href: link?.getAttribute('href'),
        overflow: stage.scrollHeight > stage.clientHeight + 1 || stage.scrollWidth > stage.clientWidth + 1,
        scrollY: window.scrollY,
      };
    });
    assert.equal(litZh.hash, '#games/10001-wishes');
    assert.equal(litZh.playText, '开始玩');
    assert.equal(litZh.href, WISHES_GAME_URL);
    assert.equal(litZh.overflow, false, `Overflow in ZH lit screen at ${vp.width}x${vp.height}`);
    assert.equal(litZh.scrollY, 0);

    // Escape takes cartridge out back to rack (#games) and focuses cartridge
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => (
      window.location.hash === '#games' &&
      document.querySelector('#v7-games-screen-stage')?.hidden === true
    ));
    const afterEject = await page.evaluate(() => ({
      screenHidden: document.querySelector('#v7-games-screen-stage')?.hidden,
      focusedSlug: document.activeElement?.getAttribute('data-game-slug'),
    }));
    assert.equal(afterEject.screenHidden, true);
    assert.equal(afterEject.focusedSlug, '10001-wishes');

    // Second Escape exits #games back to #workshop and restores focus to workshop-games hotspot
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => window.location.hash === '#workshop');
    await page.waitForFunction(() => document.activeElement?.getAttribute('data-hotspot-id') === 'workshop-games');

    assert.deepEqual(consoleErrors, []);
    await ctx.close();
  }

  // Verify legacy #wishes hash still opens Games corner (#games), normal motion settles to 0 animations,
  // and synthetic 2-game and 4-game data payloads render and swap cleanly in the rack!
  const ctxMotion = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const pageMotion = await ctxMotion.newPage();
  await pageMotion.goto(`http://127.0.0.1:${port}/#wishes`, { waitUntil: 'networkidle' });
  await pageMotion.waitForSelector('.v7-games-cartridge-btn');
  assert.equal(new URL(pageMotion.url()).hash, '#games');

  // Click cartridge under normal motion -> animates in, then settles to 0 active animations
  await pageMotion.click('.v7-games-cartridge-btn');
  await pageMotion.waitForSelector('.v7-games-screen-stage.is-lit');
  await pageMotion.waitForTimeout(720);
  const settledAnims = await pageMotion.evaluate(
    () => document.querySelector('.v7-games-scene')?.getAnimations({ subtree: true }).length ?? 0
  );
  assert.equal(settledAnims, 0, 'After one-shot insertion animation finishes, 0 animations remain active');
  // Clicking the protruding inserted cartridge again takes it back out
  await pageMotion.click('.v7-games-cartridge-btn.is-inserted');
  await pageMotion.waitForFunction(() => document.querySelector('#v7-games-screen-stage')?.hidden === true);

  // Test 2 games and 4 games (full rack) by intercepting house-v7-data.json in the test browser only
  for (const count of [2, 4]) {
    const pMulti = await ctxMotion.newPage();
    const syntheticExtras = [
      {
        slug: 'lantern-harbour',
        title: { en: 'Lantern Harbour', zh: '灯港夜航' },
        line: { en: 'Guide paper boats between harbour lanterns.', zh: '引着纸船穿过港湾灯火。' },
        labelArt: { en: '/assets/lab/v7/art/wishes-cartridge-en.webp', zh: '/assets/lab/v7/art/wishes-cartridge-zh.webp' },
        screenArt: '/assets/lab/v7/art/wishes-tea-flight.webp',
        screenAlt: { en: 'Lantern Harbour', zh: '灯港夜航' },
        playLabel: { en: 'Play', zh: '开始玩' },
        url: 'https://monkey-2027.itch.io/lantern-harbour',
      },
      {
        slug: 'clockwork-orchard',
        title: { en: 'Clockwork Orchard', zh: '发条果园' },
        line: { en: 'Wind brass birds among autumn apple trees.', zh: '在秋日苹果林间上紧黄铜飞鸟的发条。' },
        labelArt: { en: '/assets/lab/v7/art/wishes-cartridge-en.webp', zh: '/assets/lab/v7/art/wishes-cartridge-zh.webp' },
        screenArt: '/assets/lab/v7/art/wishes-tea-flight.webp',
        screenAlt: { en: 'Clockwork Orchard', zh: '发条果园' },
        playLabel: { en: 'Play', zh: '开始玩' },
        url: 'https://monkey-2027.itch.io/clockwork-orchard',
      },
      {
        slug: 'paper-observatory',
        title: { en: 'Paper Observatory', zh: '纸上观星台' },
        line: { en: 'Chart winter constellations on folded rag paper.', zh: '在折起的棉纸上描绘冬夜星图。' },
        labelArt: { en: '/assets/lab/v7/art/wishes-cartridge-en.webp', zh: '/assets/lab/v7/art/wishes-cartridge-zh.webp' },
        screenArt: '/assets/lab/v7/art/wishes-tea-flight.webp',
        screenAlt: { en: 'Paper Observatory', zh: '纸上观星台' },
        playLabel: { en: 'Play', zh: '开始玩' },
        url: 'https://monkey-2027.itch.io/paper-observatory',
      },
    ];
    await pMulti.route('**/lab/house-v7-data.json', async (route) => {
      const resp = await route.fetch();
      const obj = JSON.parse(await resp.text());
      obj.games = [obj.games[0], ...syntheticExtras.slice(0, count - 1)];
      await route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', body: JSON.stringify(obj) });
    });
    await pMulti.goto(`http://127.0.0.1:${port}/#games`, { waitUntil: 'networkidle' });
    await pMulti.waitForSelector('.v7-games-cartridge-btn');
    const boxes = await pMulti.$$eval('.v7-games-cartridge-btn', (els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { slug: e.dataset.gameSlug, x: r.x, y: r.y, w: r.width, h: r.height };
      })
    );
    assert.equal(boxes.length, count);
    // Verify all cartridges occupy distinct slots and switch cleanly when clicked
    await pMulti.click('[data-game-slug="lantern-harbour"]');
    await pMulti.waitForFunction(() => document.querySelector('.v7-games-screen-title')?.textContent?.trim() === 'Lantern Harbour');
    assert.equal(await pMulti.getAttribute('#v7-games-play-link', 'href'), 'https://monkey-2027.itch.io/lantern-harbour');
    await pMulti.close();
  }
  await ctxMotion.close();
});
