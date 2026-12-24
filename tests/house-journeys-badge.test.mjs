import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import buildLabHouseV7 from '../src/_data/labHouseV7.js';
import { CHINA_PROVINCE_RINGS } from '../src/assets/lab/v7/china-provinces-geo.js';

const ROOT = path.resolve('.');

let sharedIsolatedSitePromise = null;
function getSharedIsolatedSiteDir() {
  if (!sharedIsolatedSitePromise) {
    sharedIsolatedSitePromise = (async () => {
      const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'house-jb-site-'));
      process.on('exit', () => {
        try { fsSync.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
      });
      for (const name of ['src', 'lib', 'content', 'eleventy.config.js', 'package.json']) {
        await fs.cp(path.join(ROOT, name), path.join(tmpDir, name), { recursive: true });
      }
      await fs.symlink(path.join(ROOT, 'node_modules'), path.join(tmpDir, 'node_modules'), 'dir');
      execFileSync(process.execPath, [path.join(ROOT, 'node_modules/@11ty/eleventy/cmd.cjs')], {
        cwd: tmpDir,
        stdio: 'pipe',
      });
      return path.join(tmpDir, '_site');
    })();
  }
  return sharedIsolatedSitePromise;
}

test('places.json contains every owner-named place and province exactly once, in exact journey order, with correct spellings and zero duplicate regional cards', async () => {
  const rawPlaces = JSON.parse(await fs.readFile(path.join(ROOT, 'src/_data/places.json'), 'utf8'));
  assert.equal(rawPlaces.now, 'pin-princeton', '"now" must be a single top-level field set to pin-princeton');
  assert.ok(Array.isArray(rawPlaces.cards));

  // Collect every named travel stop and Chinese province across places.json
  const stopAndProvinceOccurrences = [];
  for (const card of rawPlaces.cards) {
    if (Array.isArray(card.stops)) {
      for (const st of card.stops) {
        stopAndProvinceOccurrences.push({
          id: st.id,
          en: st.name.en,
          zh: st.name['zh-CN'],
          cardId: card.id,
        });
      }
    }
    if (Array.isArray(card.provinces)) {
      for (const pr of card.provinces) {
        stopAndProvinceOccurrences.push({
          id: pr.id,
          en: pr.name.en,
          zh: pr.name['zh-CN'],
          role: pr.role || null,
          cardId: card.id,
        });
      }
    }
  }

  // Expected 50 owner-named travel places & Chinese provinces:
  const expectedDohaUrumqi = [
    ['doha', 'Doha', '多哈'],
    ['baku', 'Baku', '巴库'],
    ['sheki', 'Sheki', '舍基'],
    ['sighnaghi', 'Sighnaghi', '西格纳季'],
    ['tbilisi', 'Tbilisi', '第比利斯'],
    ['kazbegi', 'Kazbegi', '卡兹别克'],
    ['batumi', 'Batumi', '巴统'],
    ['trabzon', 'Trabzon', '特拉布宗'],
    ['ankara', 'Ankara', '安卡拉'],
    ['goreme', 'Göreme', '格雷梅'],
    ['antalya', 'Antalya', '安塔利亚'],
    ['fethiye', 'Fethiye', '费特希耶'],
    ['istanbul', 'Istanbul', '伊斯坦布尔'],
    ['astana', 'Astana', '阿斯塔纳'],
    ['ili', 'Ili', '伊犁'],
    ['urumqi', 'Urumqi', '乌鲁木齐'],
  ];
  const expectedSingaporeLangkawi = [
    ['singapore', 'Singapore', '新加坡'],
    ['johor-bahru', 'Johor Bahru', '新山'],
    ['malacca', 'Malacca', '马六甲'],
    ['kuala-lumpur', 'Kuala Lumpur', '吉隆坡'],
    ['penang', 'Penang', '槟城'],
    ['langkawi', 'Langkawi', '兰卡威'],
  ];
  const expectedBritain = [
    ['oxford', 'Oxford', '牛津'],
    ['london', 'London', '伦敦'],
    ['yorkshire', 'Yorkshire', '约克郡'],
    ['windsor', 'Windsor', '温莎'],
    ['bath', 'Bath', '巴斯'],
    ['cambridge', 'Cambridge', '剑桥'],
  ];
  const expectedJeju = [
    ['jeju', 'Jeju Island', '济州岛'],
  ];
  const expectedChinaProvinces = [
    ['guizhou', 'Guizhou', '贵州', 'home'],
    ['yunnan', 'Yunnan', '云南', 'favourite'],
    ['beijing', 'Beijing', '北京', 'study-work'],
    ['guangxi', 'Guangxi', '广西', null],
    ['chongqing', 'Chongqing', '重庆', null],
    ['sichuan', 'Sichuan', '四川', null],
    ['guangdong', 'Guangdong', '广东', null],
    ['fujian', 'Fujian', '福建', null],
    ['zhejiang', 'Zhejiang', '浙江', null],
    ['shanghai', 'Shanghai', '上海', null],
    ['jiangsu', 'Jiangsu', '江苏', null],
    ['shandong', 'Shandong', '山东', null],
    ['liaoning', 'Liaoning', '辽宁', null],
    ['xinjiang', 'Xinjiang', '新疆', null],
    ['shanxi', 'Shanxi', '山西', null],
    ['shaanxi', 'Shaanxi', '陕西', null],
    ['qinghai', 'Qinghai', '青海', null],
    ['hebei', 'Hebei', '河北', null],
    ['henan', 'Henan', '河南', null],
    ['hubei', 'Hubei', '湖北', null],
    ['hunan', 'Hunan', '湖南', null],
  ];

  // 1. Verify exact total count (50) and exact-once occurrence for every named place/province
  assert.equal(stopAndProvinceOccurrences.length, 50, 'Must have exactly 50 named travel places + China provinces');
  const allExpected = [
    ...expectedDohaUrumqi,
    ...expectedSingaporeLangkawi,
    ...expectedBritain,
    ...expectedJeju,
    ...expectedChinaProvinces,
  ];
  for (const [id, en, zh] of allExpected) {
    const matches = stopAndProvinceOccurrences.filter((x) => x.id === id);
    assert.equal(matches.length, 1, `Place "${id}" (${en} / ${zh}) must appear exactly once, got ${matches.length}`);
    assert.equal(matches[0].en, en, `Exact English spelling required for "${id}"`);
    assert.equal(matches[0].zh, zh, `Exact Chinese name required for "${id}"`);
  }

  // 2. Verify exact required spellings explicitly highlighted in task
  const allEnNames = new Set(stopAndProvinceOccurrences.map((x) => x.en));
  for (const requiredSpelling of ['Tbilisi', 'Antalya', 'Fethiye', 'Sighnaghi', 'Kazbegi', 'Astana']) {
    assert.equal(allEnNames.has(requiredSpelling), true, `Required spelling "${requiredSpelling}" missing`);
  }

  // 3. Verify exact order along each journey and presence of China GeoJSON polygon rings
  const byCard = new Map(rawPlaces.cards.map((c) => [c.id, c]));
  assert.deepEqual(
    byCard.get('journey-doha-urumqi').stops.map((s) => s.id),
    expectedDohaUrumqi.map((x) => x[0]),
    'Doha to Urumqi stops must follow exact owner-written order'
  );
  assert.deepEqual(
    byCard.get('journey-singapore-malaysia').stops.map((s) => s.id),
    expectedSingaporeLangkawi.map((x) => x[0]),
    'Singapore to Langkawi stops must follow exact owner-written order'
  );
  assert.deepEqual(
    byCard.get('journey-britain').stops.map((s) => s.id),
    expectedBritain.map((x) => x[0]),
    'Britain stops must follow exact owner-written order'
  );
  assert.deepEqual(
    byCard.get('journey-jeju').stops.map((s) => s.id),
    expectedJeju.map((x) => x[0]),
    'Jeju stop must match'
  );
  for (const [pid, , , expectedRole] of expectedChinaProvinces) {
    const found = byCard.get('place-china').provinces.find((p) => p.id === pid);
    assert.equal(found.role || null, expectedRole, `Role mismatch for China province ${pid}`);
    assert.ok(Array.isArray(CHINA_PROVINCE_RINGS[pid]) && CHINA_PROVINCE_RINGS[pid].length > 0, `Missing GeoJSON polygon for ${pid}`);
  }

  // 4. Verify built house data: opens on Princeton, zero duplicate regional cards, zero invented dates on journeys
  const house = await buildLabHouseV7({ root: ROOT });
  assert.equal(house.travelPins[0].id, 'pin-princeton');
  assert.equal(house.travelPins[0].isNow, true);
  assert.equal(house.globeNow.cardId, 'pin-princeton');
  assert.equal(house.chinaWashProvinces.length, 21);

  const cardIds = house.travelPins.map((p) => p.id);
  assert.equal(cardIds.includes('pin-oxford'), false, 'Oxford must not get a second card alongside Britain');
  assert.equal(cardIds.includes('pin-beijing'), false, 'Beijing must not get a second card alongside China');
  assert.equal(cardIds.includes('pin-zunyi'), false, 'Zunyi must not get a second card alongside China');
  assert.equal(house.globeStudyPins.some((p) => p.id === 'pin-oxford' && p.cardId === 'journey-britain'), true);
  assert.equal(house.globeStudyPins.some((p) => p.id === 'pin-beijing' && p.cardId === 'place-china'), true);
  assert.equal(house.globeStudyPins.some((p) => p.id === 'pin-zunyi' && p.cardId === 'place-china'), true);

  for (const jId of ['place-china', 'journey-doha-urumqi', 'journey-singapore-malaysia', 'journey-britain', 'journey-jeju']) {
    const card = house.travelPins.find((p) => p.id === jId);
    assert.ok(card, `Card ${jId} must exist`);
    assert.equal(card.period, '', `Card ${jId} must have no invented travel date`);
  }
});

test('changing "now" in one line in places.json moves the opening card, globeNow marker, and study-pin set', async (t) => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'house-now-line-'));
  t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));
  for (const rel of ['content', 'src/_data']) {
    await fs.cp(path.join(ROOT, rel), path.join(tmpDir, rel), { recursive: true });
  }

  const placesPath = path.join(tmpDir, 'src/_data/places.json');
  const raw = await fs.readFile(placesPath, 'utf8');
  const updated = raw.replace('"now": "pin-princeton"', '"now": "oxford"');
  assert.notEqual(updated, raw);
  await fs.writeFile(placesPath, updated);

  const house = await buildLabHouseV7({ root: tmpDir });
  assert.equal(house.travelPins[0].id, 'journey-britain', 'Opening card must switch to journey-britain');
  assert.equal(house.travelPins[0].isNow, true);
  assert.equal(house.globeNow.id, 'oxford');
  assert.ok(Math.abs(house.globeNow.lat - 51.7519) < 0.01 && Math.abs(house.globeNow.lon - (-1.2578)) < 0.01);
  // Princeton becomes a regular study pin when no longer "now"
  assert.equal(house.globeStudyPins.some((p) => p.id === 'pin-princeton'), true);
});

test('PR #24 excerpt sentence splitter & limit handle unpaired brackets, half-open intervals, >300-char brackets, abbreviations, and numbered steps', () => {
  const split = (s) => buildLabHouseV7.splitBlockTextIntoWholeSentences(s).map((u) => u.text);

  // Later 3: abbreviations & bare numbered steps
  assert.deepEqual(split('See Thm. 2 and App. B. Next.'), ['See Thm. 2 and App. B.', 'Next.']);
  assert.deepEqual(split('Models, resp. tasks, differ. Next.'), ['Models, resp. tasks, differ.', 'Next.']);
  assert.deepEqual(
    split('See Alg. 1, Def. 3, Tab. 2, Ref. 4, Eqn. 5. Next.'),
    ['See Alg. 1, Def. 3, Tab. 2, Ref. 4, Eqn. 5.', 'Next.']
  );
  assert.deepEqual(
    split('Steps: 1. Collect data. 2. Train it. Done.'),
    ['Steps: 1. Collect data.', '2. Train it.', 'Done.']
  );

  // Valid short nested / parenthetical periods still stay unbroken
  assert.deepEqual(
    split('We test this (e.g. BERT. And GPT.) well. Next one.'),
    ['We test this (e.g. BERT. And GPT.) well.', 'Next one.']
  );

  // Later 1: half-open interval [0, 1) followed later by [1], unpaired :(, and Chinese unpaired （
  assert.deepEqual(
    split('The interval [0, 1) is open. It holds. See [1]. More text.'),
    ['The interval [0, 1) is open.', 'It holds.', 'See [1].', 'More text.']
  );
  assert.deepEqual(
    split('An unpaired ( here. Then more (2023) text. Third.'),
    ['An unpaired ( here.', 'Then more (2023) text.', 'Third.']
  );
  assert.deepEqual(
    split('笑脸:( 出现。第二句。第三句（见图）。'),
    ['笑脸:( 出现。', '第二句。', '第三句（见图）。']
  );

  // Long (>13,000 char) opening paragraphs with unpaired or >300-char brackets must never bypass the 6-page / 4-sheet limit
  const makeLong = (lead, unit, count) =>
    lead + Array.from({ length: count }, (_, i) => unit.replace(/#/g, String(i + 1))).join(' ');
  const EN = 'Case # compares the small and the large model on (Smith 2023) data and finds nothing new.';
  const ZH = '第#例比较了大小两个模型（见Smith的数据），没有发现新的差别。';

  const longCases = [
    ['unpaired ( first', makeLong('A smiley :( opens it. ', EN, 150)],
    ['half-open [0,1) first', makeLong('Take [0, 1) here. See [1]. ', `${EN} See [#].`, 150)],
    ['long >300-char bracket', makeLong('Start ( ', EN.replace(/[()]/g, ''), 150) + ' ) end. Next.'],
    ['zh unpaired （', makeLong('开头（没有配对。', ZH, 150).replace(/ /g, '')],
  ];

  for (const [label, text] of longCases) {
    assert.ok(text.length > 5000, `${label} must be an over-limit paragraph`);
    const noteSel = buildLabHouseV7.selectUnbrokenOpeningBlocks([{ kind: 'p', text }], { mode: 'note', title: 'T' });
    const notePages = buildLabHouseV7.estimateBookPagesAt1440({ blocks: noteSel.blocks, title: 'T' });
    assert.ok(notePages <= 6, `${label}: note excerpt exceeded 6 book pages (got ${notePages})`);

    const artSel = buildLabHouseV7.selectUnbrokenOpeningBlocks([{ kind: 'p', text }], { mode: 'article', title: 'T' });
    const artSheets = buildLabHouseV7.estimateArticleSheetsAt1440({ blocks: artSel.blocks, title: 'T' });
    assert.ok(artSheets <= 4, `${label}: article excerpt exceeded 4 sheets (got ${artSheets})`);
  }
});

test('Refined desk badge & phone globe reachability meet layout, typography, link-order, and brass flip button requirements', { timeout: 90000 }, async (t) => {
  const http = await import('node:http');
  const { chromium } = await import('playwright');

  const siteDir = await getSharedIsolatedSiteDir();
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
  const srv = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(u.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const fp = path.resolve(siteDir, '.' + rel);
      if (!fp.startsWith(siteDir)) { res.writeHead(403).end(); return; }
      const buf = await fs.readFile(fp);
      res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
      res.end(buf);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  t.after(() => srv.close());

  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());

  for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 2560, height: 1300 }]) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    try {
      const page = await ctx.newPage();

      // 1. Check English badge front
      await page.goto(`http://127.0.0.1:${port}/#badge`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.v7-badge-card-mount.is-front');
      const frontEn = await page.evaluate(() => {
        const card = document.querySelector('.v7-badge-card-mount').getBoundingClientRect();
        const holder = document.querySelector('.v7-badge-holder-hit').getBoundingClientRect();
        const frame = document.querySelector('.v7-badge-passepartout').getBoundingClientRect();
        const img = document.querySelector('.v7-badge-passepartout img').getBoundingClientRect();
        const role = (document.querySelector('.v7-badge-role')?.innerText || '').trim();
        const visibleCardText = document.querySelector('.v7-badge-card-mount')?.innerText || '';
        const clauseBRects = [...document.querySelectorAll('.v7-dot-clause-b')].map((el) => el.getClientRects().length);
        const visibleLines = visibleCardText.split('\n').map((s) => s.trim()).filter(Boolean);
        const flipBtn = document.getElementById('v7-badge-to-back');
        const flipClone = flipBtn.cloneNode(true);
        flipClone.querySelectorAll('.v7-sr-only').forEach((n) => n.remove());
        return {
          widthRatio: frame.width / card.width,
          imgWidth: img.width,
          role,
          hasNowLabel: /\bNOW\b/.test(visibleCardText),
          clauseBRects,
          visibleLines,
          holderRect: holder,
          flipRect: flipBtn.getBoundingClientRect(),
          flipVisibleWords: flipClone.textContent.trim(),
        };
      });
      assert.ok(
        frontEn.widthRatio >= 0.52 && frontEn.widthRatio <= 0.72,
        `${vp.width}x${vp.height}: portrait passe-partout should be ~55–60% of painted card width, got ${(frontEn.widthRatio * 100).toFixed(1)}% of inner mount`
      );
      assert.ok(frontEn.imgWidth <= 460, `portrait.jpg must not be enlarged past 460px (got ${frontEn.imgWidth})`);
      assert.match(frontEn.role, /^PhD student in Sociology(?:\s*·\s*|\n)Peking University$/);
      assert.equal(frontEn.hasNowLabel, false, 'Badge front must not display a web-style "NOW" heading');
      assert.ok(frontEn.clauseBRects.every((n) => n === 1), `${vp.width}x${vp.height}: "Peking University" and "2026–2027" must never tear across lines`);
      assert.ok(
        frontEn.visibleLines.every((ln) => !ln.startsWith('·') && !ln.endsWith('·')),
        `${vp.width}x${vp.height}: No visible badge line may start or end with "·", got ${JSON.stringify(frontEn.visibleLines)}`
      );
      // Brass turn button must stay anchored right at the lower-right corner of the holder in every window size
      const btnCx = frontEn.flipRect.left + frontEn.flipRect.width * 0.5;
      const btnCy = frontEn.flipRect.top + frontEn.flipRect.height * 0.5;
      assert.ok(
        Math.abs(btnCx - frontEn.holderRect.right) <= 72 && Math.abs(btnCy - frontEn.holderRect.bottom) <= 110,
        `${vp.width}x${vp.height}: Brass flip button (${btnCx.toFixed(0)},${btnCy.toFixed(0)}) must sit at corner of holder (${frontEn.holderRect.right.toFixed(0)},${frontEn.holderRect.bottom.toFixed(0)})`
      );
      assert.equal(frontEn.flipVisibleWords, '', 'Brass flip button must have zero visible words');
      assert.ok(frontEn.flipRect.width >= 44 && frontEn.flipRect.height >= 44);

      // Clicking the badge card itself (outside links/buttons) turns it over to the back
      await page.click('.v7-badge-name');
      await page.waitForSelector('.v7-badge-card-mount.is-back');
      const backEn = await page.evaluate(() => {
        const links = [...document.querySelectorAll('.v7-badge-ink-link')];
        return {
          hrefs: links.map((a) => a.getAttribute('href')),
          styles: links.map((a) => getComputedStyle(a).fontStyle),
          decorations: links.map((a) => getComputedStyle(a).textDecorationLine),
        };
      });
      assert.deepEqual(backEn.hrefs, [
        '/about/',
        '/assets/resumes/Yuxin_Hou_Resume_EN.pdf',
        '/assets/resumes/Hou_Yuxin_Resume_CN.pdf',
        'https://scholar.google.com/citations?user=NX7qkNAAAAAJ',
        'https://github.com/houx15',
        'mailto:houyx15@gmail.com',
        '/chat/',
      ]);
      assert.ok(backEn.styles.every((st) => st === 'normal'), 'Badge back links must use calm upright roman face, not italic');
      assert.ok(backEn.decorations.every((d) => d.includes('underline')), 'Badge back links must carry a quiet thin underline');

      // 2. Check Chinese badge back ("完整履历" exact wording on desktop, phone, and wide screen!)
      await page.goto(`http://127.0.0.1:${port}/zh/#badge?back=1`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.v7-badge-card-mount.is-back');
      const firstLinkZh = await page.$eval('.v7-badge-ink-link', (a) => a.textContent.trim());
      assert.equal(firstLinkZh, '完整履历', `${vp.width}x${vp.height}: First Chinese link must be "完整履历"`);

      // 3. On 390x844 phone, verify every primary globe journey card is reachable
      if (vp.width === 390 && vp.height === 844) {
        await page.goto(`http://127.0.0.1:${port}/#places`, { waitUntil: 'networkidle' });
        await page.waitForSelector('.v7-postcard-title');
        const reached = [];
        for (let step = 0; step < 6; step++) {
          reached.push((await page.textContent('.v7-postcard-title')).trim());
          await page.click('#v7-place-next');
        }
        assert.deepEqual(reached, [
          'Princeton, New Jersey · USA',
          'China',
          'Doha — Urumqi',
          'Singapore — Langkawi',
          'United Kingdom',
          'Jeju Island · South Korea',
        ]);
      }
    } finally {
      await ctx.close();
    }
  }
});

test('Part C: /blog/review-hub/ stays in the house on the Study Writing Desk across viewports, languages, footnotes, figures, table, keyboard, and lamp state', { timeout: 90000 }, async (t) => {
  const http = await import('node:http');
  const { chromium } = await import('playwright');

  const siteDir = await getSharedIsolatedSiteDir();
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
  const srv = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(u.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const fp = path.resolve(siteDir, '.' + rel);
      if (!fp.startsWith(siteDir)) { res.writeHead(403).end(); return; }
      const buf = await fs.readFile(fp);
      res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
      res.end(buf);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  t.after(() => srv.close());

  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());

  // 1. Navigating from /#desk/review-hub (EN) via "Read full article" preserves English UI chrome & same paper/font
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
    try {
      const page = await ctx.newPage();
      await page.goto(`http://127.0.0.1:${port}/#desk/review-hub`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#v7-read-full-article');
      await Promise.all([
        page.waitForURL(`http://127.0.0.1:${port}/blog/review-hub/`),
        page.click('#v7-read-full-article'),
      ]);
      await page.waitForSelector('.house-desk-manuscript');
      // Scroll through lazy-loaded figures so each decodes cleanly
      await page.evaluate(async () => {
        for (const img of document.querySelectorAll('.prose figure img')) {
          img.scrollIntoView({ block: 'center' });
          if (!img.complete) {
            await new Promise((res) => {
              img.addEventListener('load', res, { once: true });
              img.addEventListener('error', res, { once: true });
            });
          }
        }
        window.scrollTo(0, 0);
      });
      const stateEn = await page.evaluate(() => ({
        hasOldHeader: Boolean(document.querySelector('.site-header')),
        hasDumpling: Boolean(document.querySelector('.dumpling, .reading-sprites, .companion-launcher')),
        uiLang: document.documentElement.dataset.houseUiLang,
        crumbText: document.querySelector('.house-folio-crumb[data-desk-link]')?.textContent?.trim(),
        tocTitle: document.querySelector('.house-toc-rail-title')?.textContent?.trim(),
        canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
        h1Count: document.querySelectorAll('h1').length,
        figsLoaded: [...document.querySelectorAll('.prose figure img')].every((img) => img.complete && img.naturalWidth > 0),
        figCount: document.querySelectorAll('.prose figure img').length,
        proseFont: getComputedStyle(document.querySelector('.prose')).fontFamily,
      }));
      assert.equal(stateEn.hasOldHeader, false, 'Old site-header must not render on in-house reader');
      assert.equal(stateEn.hasDumpling, false, 'Old dumpling mascot must not render on in-house reader');
      assert.equal(stateEn.uiLang, 'en', 'Coming from English house must preserve English UI chrome');
      assert.equal(stateEn.crumbText, 'Study Writing Desk');
      assert.equal(stateEn.tocTitle, 'Contents');
      assert.equal(stateEn.canonical, 'https://houx15.github.io/blog/review-hub/');
      assert.equal(stateEn.h1Count, 1);
      assert.equal(stateEn.figCount, 4);
      assert.equal(stateEn.figsLoaded, true, 'All 4 figures in review-hub must load cleanly');
      assert.match(stateEn.proseFont, /Georgia/i);

      // Test Evening Desk Lamp toggle
      assert.equal(await page.getAttribute('html', 'data-house-lamp'), 'light');
      await page.click('#house-lamp-btn');
      assert.equal(await page.getAttribute('html', 'data-house-lamp'), 'dark');
      assert.equal(await page.getAttribute('#house-lamp-btn', 'aria-pressed'), 'true');
      await page.click('#house-lamp-btn');
      assert.equal(await page.getAttribute('html', 'data-house-lamp'), 'light');

      // Test footnote jump and backref
      const firstFnHref = await page.getAttribute('.prose sup.footnote-ref a', 'href');
      assert.ok(firstFnHref?.startsWith('#fn'));
      await page.click('.prose sup.footnote-ref a');
      assert.ok(page.url().endsWith(firstFnHref));
      await page.click(`${firstFnHref} a.footnote-backref`);
      assert.ok(page.url().includes('#fnref'));
    } finally {
      await ctx.close();
    }
  }

  // 2. Phone 390x844 direct arrival in Chinese UI: zero horizontal overflow, mobile Contents details works, way into house present
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: 'light' });
    try {
      const page = await ctx.newPage();
      await page.goto(`http://127.0.0.1:${port}/blog/review-hub/?ui=zh`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.house-desk-manuscript');
      const phoneCheck = await page.evaluate(() => ({
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
        crumbText: document.querySelector('.house-folio-crumb[data-desk-link]')?.textContent?.trim(),
        deskHref: document.querySelector('#house-back-desk')?.getAttribute('href'),
        mobileTocVisible: getComputedStyle(document.getElementById('house-mobile-toc')).display !== 'none',
        desktopTocHidden: getComputedStyle(document.querySelector('.house-desk-toc-rail')).display === 'none',
      }));
      assert.ok(phoneCheck.overflowX <= 1, `Phone 390x844 must not overflow horizontally (got +${phoneCheck.overflowX}px)`);
      assert.equal(phoneCheck.crumbText, '书房书桌');
      assert.equal(phoneCheck.deskHref, '/zh/#desk?line=review-hub');
      assert.equal(phoneCheck.mobileTocVisible, true);
      assert.equal(phoneCheck.desktopTocHidden, true);

      //Opening mobile contents and clicking a section closes the details panel and jumps to heading
      await page.click('#house-mobile-toc summary');
      assert.equal(await page.$eval('#house-mobile-toc', (el) => el.open), true);
      await page.click('#house-mobile-toc .house-toc-list a >> nth=3');
      assert.equal(await page.$eval('#house-mobile-toc', (el) => el.open), false);
    } finally {
      await ctx.close();
    }
  }
});

test('Painted globe map registration holds 35+ coastal control points within ~0.5 deg, keeps every city on land/coast, and formats journey/China cards without mid-name breaks or edge separators', { timeout: 90000 }, async (t) => {
  const http = await import('node:http');
  const { chromium } = await import('playwright');

  const siteDir = await getSharedIsolatedSiteDir();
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
  const srv = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(u.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const fp = path.resolve(siteDir, '.' + rel);
      if (!fp.startsWith(siteDir)) { res.writeHead(403).end(); return; }
      const buf = await fs.readFile(fp);
      res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
      res.end(buf);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  t.after(() => srv.close());

  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());

  const rawPlaces = JSON.parse(await fs.readFile(path.join(ROOT, 'src/_data/places.json'), 'utf8'));
  const rawSports = JSON.parse(await fs.readFile(path.join(ROOT, 'src/_data/sports.json'), 'utf8'));

  // 36 authoritative WGS84 coastal/peninsula/strait/lake control points across the globe
  const COASTAL_CONTROL_POINTS = [
    { id: 'lands-end', lon: -5.716, lat: 50.066 },
    { id: 'kent-dover', lon: 1.380, lat: 51.130 },
    { id: 'east-anglia', lon: 1.750, lat: 52.480 },
    { id: 'flamborough', lon: -0.080, lat: 54.116 },
    { id: 'duncansby', lon: -3.025, lat: 58.644 },
    { id: 'jutland-skagen', lon: 10.660, lat: 57.740 },
    { id: 'gibraltar', lon: -5.600, lat: 36.010 },
    { id: 'sicily-messina', lon: 15.650, lat: 38.250 },
    { id: 'bosporus', lon: 28.980, lat: 41.020 },
    { id: 'crimea-south', lon: 33.750, lat: 44.390 },
    { id: 'trabzon-coast', lon: 39.723, lat: 41.005 },
    { id: 'batumi-corner', lon: 41.635, lat: 41.646 },
    { id: 'fethiye-coast', lon: 29.115, lat: 36.651 },
    { id: 'antalya-gulf', lon: 30.703, lat: 36.887 },
    { id: 'baku-absheron', lon: 50.000, lat: 40.380 },
    { id: 'doha-qatar', lon: 51.220, lat: 26.150 },
    { id: 'hormuz', lon: 56.380, lat: 26.380 },
    { id: 'balkhash-east', lon: 79.150, lat: 46.550 },
    { id: 'bohai-west', lon: 117.750, lat: 39.000 },
    { id: 'yellow-river-delta', lon: 119.150, lat: 37.800 },
    { id: 'liaodong-dalian', lon: 121.150, lat: 38.730 },
    { id: 'yalu-mouth', lon: 124.150, lat: 39.850 },
    { id: 'shandong-tip', lon: 122.700, lat: 37.400 },
    { id: 'haizhou-jiangsu', lon: 119.450, lat: 34.750 },
    { id: 'central-jiangsu', lon: 120.850, lat: 33.150 },
    { id: 'yangtze-shanghai', lon: 121.900, lat: 31.000 },
    { id: 'zhejiang-wenling', lon: 121.600, lat: 28.380 },
    { id: 'fujian-amoy', lon: 118.600, lat: 24.800 },
    { id: 'leizhou-tip', lon: 110.150, lat: 20.250 },
    { id: 'hainan-south', lon: 109.550, lat: 18.230 },
    { id: 'jeju', lon: 126.530, lat: 33.380 },
    { id: 'langkawi-coast', lon: 99.800, lat: 6.350 },
    { id: 'port-klang-malay', lon: 101.380, lat: 3.000 },
    { id: 'singapore', lon: 103.833, lat: 1.283 },
    { id: 'long-island', lon: -71.860, lat: 41.070 },
    { id: 'florida-tip', lon: -80.850, lat: 25.130 },
    { id: 'yucatan-ne', lon: -86.800, lat: 21.550 },
    { id: 'cape-good-hope', lon: 18.480, lat: -34.350 },
    { id: 'cape-guardafui', lon: 51.280, lat: 11.830 },
    { id: 'cape-york', lon: 142.530, lat: -10.690 },
  ];

  // Collect every actual place pin (Princeton, all journey stops, study pins, race pins)
  const ALL_PLACE_PINS = [];
  for (const c of rawPlaces.cards) {
    if (c.id === 'pin-princeton') ALL_PLACE_PINS.push({ id: c.id, lon: c.lon, lat: c.lat });
    if (Array.isArray(c.stops)) {
      for (const s of c.stops) ALL_PLACE_PINS.push({ id: s.id, lon: s.lon, lat: s.lat });
    }
    if (Array.isArray(c.provinces)) {
      for (const pr of c.provinces) {
        if (pr.pin) ALL_PLACE_PINS.push({ id: pr.pin.id, lon: pr.pin.lon, lat: pr.pin.lat });
      }
    }
  }
  for (const r of rawSports) {
    if (typeof r.lat === 'number' && typeof r.lon === 'number') {
      ALL_PLACE_PINS.push({ id: r.place?.en || r.name.en, lon: r.lon, lat: r.lat });
    }
  }

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  try {
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${port}/zh/#places`, { waitUntil: 'networkidle' });

    // 1. Verify directly on the painted globe texture that every one of the 40 coastal control points
    //    meets the painted land/coastline boundary within ~0.55° (<= 2.2 pixels at 1440x720),
    //    and every city/study/race pin sits on painted land or coastline (never out at sea)!
    const regCheck = await page.evaluate(async ({ COASTAL_CONTROL_POINTS, ALL_PLACE_PINS }) => {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = '/assets/lab/v7/art/galaxy-globe-tex.webp'; });
      const W = img.naturalWidth; // 1440 (4 px/deg)
      const H = img.naturalHeight; // 720 (4 px/deg)
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, W, H);
      const px = g.getImageData(0, 0, W, H).data;

      const lumAt = (u, v) => {
        const uu = ((u % W) + W) % W;
        const vv = Math.max(0, Math.min(H - 1, v));
        const i = (vv * W + uu) * 4;
        return (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255;
      };

      const isCoastContourPixel = (u, v) => {
        const cLum = lumAt(u, v);
        // Painted sepia coastline stroke or sharp land/water luminance/chroma edge
        const gx = lumAt(u + 1, v) - lumAt(u - 1, v);
        const gy = lumAt(u, v + 1) - lumAt(u, v - 1);
        const grad = Math.hypot(gx, gy);
        const uu = ((u % W) + W) % W;
        const vv = Math.max(0, Math.min(H - 1, v));
        const i = (vv * W + uu) * 4;
        const iL = (vv * W + (((u - 1) % W + W) % W)) * 4;
        const iR = (vv * W + (((u + 1) % W + W) % W)) * 4;
        const iU = (Math.max(0, vv - 1) * W + uu) * 4;
        const iD = (Math.min(H - 1, vv + 1) * W + uu) * 4;
        const rbDiff = Math.max(
          Math.abs((px[iR] - px[iR + 2]) - (px[iL] - px[iL + 2])),
          Math.abs((px[iD] - px[iD + 2]) - (px[iU] - px[iU + 2]))
        );
        return cLum < 0.64 || grad >= 0.055 || rbDiff >= 12;
      };

      const isLandOrCoastPixel = (u, v) => {
        const uu = ((u % W) + W) % W;
        const vv = Math.max(0, Math.min(H - 1, v));
        const i = (vv * W + uu) * 4;
        const r = px[i], gr = px[i + 1], b = px[i + 2];
        const lum = (r * 0.3 + gr * 0.59 + b * 0.11) / 255;
        return lum < 0.62 || (r - b) >= 14 || (gr - b) >= 18;
      };

      const minDegToPaintedCoast = (lon, lat) => {
        const uCenter = ((lon + 180) / 360) * W - 0.5;
        const vCenter = ((90 - lat) / 180) * H - 0.5;
        let minDeg = Infinity;
        for (let dv = -5; dv <= 5; dv++) {
          for (let du = -5; du <= 5; du++) {
            const u = Math.round(uCenter) + du;
            const v = Math.round(vCenter) + dv;
            if (!isCoastContourPixel(u, v)) continue;
            // Measure distance to nearest point inside this 0.25° x 0.25° pixel square
            const pxLon0 = (u / W) * 360 - 180;
            const pxLon1 = ((u + 1) / W) * 360 - 180;
            const pxLat1 = 90 - (v / H) * 180;
            const pxLat0 = 90 - ((v + 1) / H) * 180;
            const nearLon = Math.max(pxLon0, Math.min(pxLon1, lon));
            const nearLat = Math.max(pxLat0, Math.min(pxLat1, lat));
            const deg = Math.hypot(nearLon - lon, nearLat - lat);
            if (deg < minDeg) minDeg = deg;
          }
        }
        return minDeg;
      };

      const minDegToLand = (lon, lat) => {
        const uCenter = ((lon + 180) / 360) * W - 0.5;
        const vCenter = ((90 - lat) / 180) * H - 0.5;
        let minLandDeg = Infinity;
        for (let dv = -4; dv <= 4; dv++) {
          for (let du = -4; du <= 4; du++) {
            const u = Math.round(uCenter) + du;
            const v = Math.round(vCenter) + dv;
            if (!isLandOrCoastPixel(u, v)) continue;
            const pxLon0 = (u / W) * 360 - 180;
            const pxLon1 = ((u + 1) / W) * 360 - 180;
            const pxLat1 = 90 - (v / H) * 180;
            const pxLat0 = 90 - ((v + 1) / H) * 180;
            const nearLon = Math.max(pxLon0, Math.min(pxLon1, lon));
            const nearLat = Math.max(pxLat0, Math.min(pxLat1, lat));
            const deg = Math.hypot(nearLon - lon, nearLat - lat);
            if (deg < minLandDeg) minLandDeg = deg;
          }
        }
        return minLandDeg;
      };

      const controlFailures = [];
      for (const cp of COASTAL_CONTROL_POINTS) {
        const d = minDegToPaintedCoast(cp.lon, cp.lat);
        if (d > 0.50) controlFailures.push(`${cp.id}: ${d.toFixed(2)}°`);
      }

      const seaFailures = [];
      for (const pp of ALL_PLACE_PINS) {
        const d = minDegToLand(pp.lon, pp.lat);
        if (d > 0.35) seaFailures.push(`${pp.id}: ${d.toFixed(2)}° off land`);
      }
      return { controlCount: COASTAL_CONTROL_POINTS.length, controlFailures, seaFailures };
    }, { COASTAL_CONTROL_POINTS, ALL_PLACE_PINS });

    assert.ok(regCheck.controlCount >= 35);
    assert.deepEqual(regCheck.controlFailures, [], `Control points drifted > ~0.5° from painted coast: ${regCheck.controlFailures.join(', ')}`);
    assert.deepEqual(regCheck.seaFailures, [], `Places fell into open sea instead of painted land/coast: ${regCheck.seaFailures.join(', ')}`);

    // 2. Verify globe card typography across zh & en and desktop (1440x900) & phone (390x844):
    //    - Never break inside a place/country name
    //    - Never leave a separator at the start or end of a line
    //    - Doha—Urumqi has 6 country rows (one per country)
    //    - China back has 4 separate station lines and zero double-nested "（2024–2028（预计））"
    for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(vp);
      for (const prefix of ['', '/zh']) {
        for (const cardId of ['place-china', 'journey-doha-urumqi', 'journey-singapore-malaysia', 'journey-britain']) {
          await page.goto(`http://127.0.0.1:${port}${prefix}/#places/${cardId}`, { waitUntil: 'networkidle' });
          await page.waitForSelector('.v7-postcard-title');
          const cardCheck = await page.evaluate(() => {
            const brokenChips = [...document.querySelectorAll('.v7-postcard-places .v7-place-chip')]
              .filter((el) => el.getClientRects().length > 1)
              .map((el) => el.textContent.trim());
            const packedLines = [...document.querySelectorAll('.v7-packed-place-line')].map((el) => el.innerText.trim());
            const badSepLines = packedLines.filter((ln) => /^[·—\-]|([·—\-])$/.test(ln));
            const countryRowCount = document.querySelectorAll('.v7-country-row').length;
            const hasRouteSvg = Boolean(document.querySelector('.v7-postcard-route-svg'));
            const svgLabelCount = document.querySelectorAll('.v7-route-svg-label').length;
            const faceRect = document.querySelector('.v7-postcard-front')?.getBoundingClientRect();
            const lineRightOverflow = [...document.querySelectorAll('.v7-packed-place-line')]
              .some((el) => el.scrollWidth > el.clientWidth + 1);
            const cardOutsideViewport = faceRect
              ? (faceRect.left < -1 || faceRect.right > window.innerWidth + 1)
              : false;
            return { brokenChips, badSepLines, countryRowCount, hasRouteSvg, svgLabelCount, lineRightOverflow, cardOutsideViewport };
          });
          assert.deepEqual(
            cardCheck.brokenChips,
            [],
            `${vp.width}x${vp.height} ${prefix || '/en'} ${cardId}: place/country names broken across lines`
          );
          assert.deepEqual(
            cardCheck.badSepLines,
            [],
            `${vp.width}x${vp.height} ${prefix || '/en'} ${cardId}: separator at line start/end`
          );
          assert.equal(cardCheck.lineRightOverflow, false, `${vp.width}x${vp.height} ${prefix || '/en'} ${cardId}: packed line overflowed postcard right edge`);
          assert.equal(cardCheck.cardOutsideViewport, false, `${vp.width}x${vp.height} ${prefix || '/en'} ${cardId}: postcard overflowed viewport`);
          if (cardId === 'journey-doha-urumqi') {
            assert.equal(cardCheck.countryRowCount, 6, 'Doha—Urumqi must display 6 country rows');
          }
          if (cardId === 'journey-britain' || cardId === 'journey-singapore-malaysia') {
            assert.equal(cardCheck.hasRouteSvg, true, `${cardId} must display a sharp true-coordinate route drawing on the card`);
            assert.equal(cardCheck.svgLabelCount, 6, `${cardId} route drawing must label all 6 stops once`);
          }
        }

        // Check China card back: separate station lines, zero nested double bracket
        await page.goto(`http://127.0.0.1:${port}${prefix}/#places/place-china?back=1`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#v7-postcard-body');
        const chinaBack = await page.evaluate(() => ({
          lineCount: document.querySelectorAll('#v7-postcard-body .v7-postcard-station-line').length,
          text: document.getElementById('v7-postcard-body')?.innerText || '',
        }));
        assert.ok(chinaBack.lineCount >= 2, 'China back must render distinct station lines, not one run-on block');
        assert.equal(/（[^）]*（|\([^)]*\(/.test(chinaBack.text), false, `China back must have no nested double brackets: ${chinaBack.text}`);
      }
    }
  } finally {
    await ctx.close();
  }
});
