import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import buildLabHouseV7 from '../src/_data/labHouseV7.js';
import { CHINA_PROVINCE_RINGS } from '../src/assets/lab/v7/china-provinces-geo.js';

const ROOT = path.resolve('.');

let sharedBuiltSitePromise = null;
function getBuiltSiteDir() {
  if (!sharedBuiltSitePromise) {
    sharedBuiltSitePromise = (async () => {
      execFileSync(process.execPath, [path.join(ROOT, 'node_modules/@11ty/eleventy/cmd.cjs')], {
        cwd: ROOT,
        stdio: 'pipe',
      });
      return path.join(ROOT, '_site');
    })();
  }
  return sharedBuiltSitePromise;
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

test('changing "now" in one line in places.json moves the opening card, globeNow marker, and study-pin set', async () => {
  const raw = await fs.readFile(path.join(ROOT, 'src/_data/places.json'), 'utf8');
  const updated = raw.replace('"now": "pin-princeton"', '"now": "oxford"');
  assert.notEqual(updated, raw);

  const house = await buildLabHouseV7({ root: ROOT, places: JSON.parse(updated) });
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

  const siteDir = await getBuiltSiteDir();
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

  const siteDir = await getBuiltSiteDir();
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
        hasDumpling: [...document.querySelectorAll('.dumpling, .reading-sprites, .companion-launcher')]
          .some((el) => !el.closest('#companion-dialog')),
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

  const siteDir = await getBuiltSiteDir();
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

test('Repair 1: china-provinces-geo.js uses Natural Earth Public Domain Admin-1 outlines with explicit source and licence notes and zero DataV points', async () => {
  const geoFilePath = path.join(ROOT, 'src/assets/lab/v7/china-provinces-geo.js');
  const geoRaw = await fs.readFile(geoFilePath, 'utf8');
  const houseDocRaw = await fs.readFile(path.join(ROOT, 'docs/house-v7.md'), 'utf8');
  const neLicenseRaw = await fs.readFile(path.join(ROOT, 'docs/natural-earth-license.txt'), 'utf8');

  assert.match(geoRaw, /Natural Earth/i, 'china-provinces-geo.js must name Natural Earth as its source');
  assert.match(geoRaw, /Public Domain/i, 'china-provinces-geo.js must state its Public Domain licence');
  assert.match(geoRaw, /naturalearthdata\.com/i, 'china-provinces-geo.js must cite naturalearthdata.com');
  assert.match(houseDocRaw, /Natural Earth/i, 'docs/house-v7.md must record the Natural Earth source and Public Domain licence');
  assert.match(houseDocRaw, /Public Domain/i);
  assert.match(neLicenseRaw, /Natural Earth/i);
  assert.match(neLicenseRaw, /Public Domain/i);

  // Confirm none of the old DataV/AMap vertex sequences remain in the file
  assert.equal(
    geoRaw.includes('[117.35,40.58],[117.47,40.65],[117.34,40.67]'),
    false,
    'Old Alibaba DataV / AMap vertices must be completely absent from china-provinces-geo.js'
  );

  const mod = await import(`../src/assets/lab/v7/china-provinces-geo.js?v=${Date.now()}`);
  assert.ok(mod.CHINA_PROVINCE_GEO_SOURCE, 'Must export CHINA_PROVINCE_GEO_SOURCE metadata');
  assert.match(mod.CHINA_PROVINCE_GEO_SOURCE.license, /Public Domain/i);

  const requiredProvinces = [
    ['guizhou', 106.71, 26.57],
    ['yunnan', 102.71, 25.04],
    ['beijing', 116.40, 39.90],
    ['guangxi', 108.32, 22.82],
    ['chongqing', 106.55, 29.56],
    ['sichuan', 104.06, 30.67],
    ['guangdong', 113.26, 23.13],
    ['fujian', 119.30, 26.08],
    ['zhejiang', 120.15, 30.28],
    ['shanghai', 121.47, 31.23],
    ['jiangsu', 118.78, 32.06],
    ['shandong', 117.00, 36.67],
    ['liaoning', 123.43, 41.80],
    ['xinjiang', 87.62, 43.79],
    ['shanxi', 112.55, 37.87],
    ['shaanxi', 108.94, 34.26],
    ['qinghai', 101.78, 36.62],
    ['hebei', 114.51, 38.04],
    ['henan', 113.65, 34.76],
    ['hubei', 114.30, 30.59],
    ['hunan', 112.98, 28.19],
  ];

  const pointInRing = (lon, lat, ring) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1];
      const xj = ring[j][0], yj = ring[j][1];
      if (((yi > lat) !== (yj > lat)) && (lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-9) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  };

  for (const [pid, capLon, capLat] of requiredProvinces) {
    const rings = mod.CHINA_PROVINCE_RINGS[pid];
    assert.ok(Array.isArray(rings) && rings.length > 0, `Missing Natural Earth rings for ${pid}`);
    for (const ring of rings) {
      assert.ok(ring.length >= 4, `Ring for ${pid} must have >= 4 vertices`);
    }
    const containsCapital = rings.reduce((acc, ring) => (pointInRing(capLon, capLat, ring) ? !acc : acc), false);
    assert.equal(containsCapital, true, `Natural Earth polygon for ${pid} must contain its capital (${capLon}, ${capLat})`);
  }
});

test('Shared reader rule: every entry kind and page route resolves through one Table of Kinds without hardcoded page slugs in templates', async () => {
  const baseRaw = await fs.readFile(path.join(ROOT, 'src/_includes/base.njk'), 'utf8');
  const entryRaw = await fs.readFile(path.join(ROOT, 'src/entry.njk'), 'utf8');
  assert.equal(baseRaw.includes('review-hub'), false, 'base.njk must not hardcode review-hub');
  assert.equal(entryRaw.includes('review-hub'), false, 'entry.njk must not hardcode review-hub');

  const readerMod = await import('../src/_data/houseReader.js');
  assert.equal(readerMod.resolveEntryReaderConfig({ type: 'blog', slug: 'review-hub' })?.kind, 'desk');
  assert.equal(readerMod.resolveEntryReaderConfig({ type: 'blog', slug: 'time', category: 'personal' })?.kind, 'journal');
  assert.equal(readerMod.resolveEntryReaderConfig({ type: 'notes', slug: 'note-a' })?.kind, 'notes');
  assert.equal(readerMod.resolveEntryReaderConfig({ type: 'projects', slug: 'mind-imprint' })?.kind, 'projects');
  assert.equal(readerMod.resolvePageReaderConfig({ pageUrl: '/research/', section: 'research' })?.kind, 'papers');
  assert.equal(readerMod.resolvePageReaderConfig({ pageUrl: '/about/', section: 'about' })?.backHash, '#badge?back=1');
  assert.equal(readerMod.resolvePageReaderConfig({ pageUrl: '/chat/', pageClass: 'chat-page' })?.kind, 'chat');
});

test('Repair 2: article translation button on /blog/review-hub/ translates title, summary, prose, and both TOCs, and handles original, cancel, and error', { timeout: 90000 }, async (t) => {
  const http = await import('node:http');
  const { chromium } = await import('playwright');

  const siteDir = await getBuiltSiteDir();
  const corpus = JSON.parse(await fs.readFile(path.join(siteDir, 'assets/agent-corpus.json'), 'utf8'));
  const doc = corpus.documents.find((d) => d.id === 'blog/review-hub/zh-CN');
  assert.ok(doc && Array.isArray(doc.translationNodes) && doc.translationNodes.length > 10);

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

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  t.after(() => ctx.close());

  await ctx.addInitScript(() => {
    window.turnstile = {
      render(_container, opts) {
        setTimeout(() => opts.callback('mock-turnstile-token'), 5);
        return 'mock-widget';
      },
      remove() {},
    };
  });

  let mode = 'hang';
  let releaseHang = null;
  const corsHeaders = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
  };
  await ctx.route('https://agent.kookat.icu/**', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    const u = new URL(route.request().url());
    if (u.pathname === '/v2/sessions') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: corsHeaders,
        body: JSON.stringify({ sessionToken: 'mock-session-token', expiresAt: Date.now() + 300_000 }),
      });
      return;
    }
    if (u.pathname === '/v2/translate') {
      if (mode === 'error') {
        await route.fulfill({
          status: 503,
          contentType: 'application/json',
          headers: corsHeaders,
          body: JSON.stringify({ error: 'unavailable' }),
        });
        return;
      }
      if (mode === 'hang') {
        await new Promise((res) => { releaseHang = res; });
        try { await route.abort(); } catch {}
        return;
      }
      const events = [
        { type: 'translation_start', documentId: doc.id, targetLanguage: 'en', revision: corpus.revision, nodes: doc.translationNodes },
        ...doc.translationNodes.map((n) => ({
          type: 'translation_node',
          nodeId: n.id,
          text: n.id === 'title'
            ? 'review-hub: Human-AI Collaborative Review for Open Outputs'
            : n.id === 'summary'
              ? 'Translated summary of review-hub.'
              : `EN[${n.id}] ${n.text.slice(0, 18)}`,
          cached: false,
        })),
        { type: 'done', outcome: 'complete' },
      ];
      const sseBody = events
        .map((ev, i) => {
          const payload = { version: 2, id: `tr:${i}`, requestId: 'tr', ...ev };
          return `id: ${payload.id}\nevent: ${payload.type}\ndata: ${JSON.stringify(payload)}\n\n`;
        })
        .join('');
      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream; charset=utf-8',
        headers: corsHeaders,
        body: sseBody,
      });
    }
  });

  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.goto(`http://127.0.0.1:${port}/blog/review-hub/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-article-translation]:not([hidden])');

  const origTitle = (await page.textContent('.house-article-header h1')).trim();
  const origSummary = (await page.textContent('.house-article-summary')).trim();
  const origFirstToc = (await page.textContent('.house-desk-toc-rail .house-toc-list a')).trim();
  const origFirstMobileToc = (await page.textContent('#house-mobile-toc .house-toc-list a')).trim();

  // 1. Cancel mid-request
  mode = 'hang';
  await page.click('[data-translate]');
  await page.waitForSelector('[data-translation-cancel]:not([hidden])');
  await page.click('[data-translation-cancel]');
  if (releaseHang) releaseHang();
  await page.waitForFunction(() => document.querySelector('[data-translation-cancel]')?.hidden === true);
  assert.match(await page.textContent('[data-translation-status]'), /已取消翻译|Translation cancelled/);
  assert.equal((await page.textContent('.house-article-header h1')).trim(), origTitle);

  // 2. Server error leaves original unchanged
  mode = 'error';
  await page.click('[data-translate]');
  await page.waitForFunction(() => /翻译未完成|Translation did not finish/.test(document.querySelector('[data-translation-status]')?.textContent || ''));
  assert.equal((await page.textContent('.house-article-header h1')).trim(), origTitle);
  assert.equal((await page.textContent('.house-article-summary')).trim(), origSummary);

  // 3. Complete translation updates title, summary, prose, and BOTH desktop and mobile TOCs
  mode = 'success';
  await page.click('[data-translate]');
  await page.waitForFunction(() => document.querySelector('[data-article-translation]')?.dataset.translated === 'true');
  assert.equal(pageErrors.length, 0, `Unexpected page errors: ${pageErrors.join('; ')}`);
  assert.equal((await page.textContent('.house-article-header h1')).trim(), 'review-hub: Human-AI Collaborative Review for Open Outputs');
  assert.equal((await page.textContent('.house-article-summary')).trim(), 'Translated summary of review-hub.');
  assert.equal(await page.getAttribute('.house-article-header h1', 'lang'), 'en');
  assert.equal(await page.getAttribute('.prose', 'lang'), 'en');
  assert.equal(await page.$eval('[data-original]', (el) => !el.hidden), true);
  assert.equal(await page.$eval('[data-translation-notice]', (el) => !el.hidden), true);

  const transFirstToc = (await page.textContent('.house-desk-toc-rail .house-toc-list a')).trim();
  const transFirstMobileToc = (await page.textContent('#house-mobile-toc .house-toc-list a')).trim();
  assert.match(transFirstToc, /^EN\[t\d+\]/, 'Desktop contents rail must show translated section headings');
  assert.equal(transFirstMobileToc, transFirstToc, 'Mobile contents list must also show translated section headings');

  // 4. Back to original restores title, summary, prose, and both TOCs
  await page.click('[data-original]');
  assert.equal((await page.textContent('.house-article-header h1')).trim(), origTitle);
  assert.equal((await page.textContent('.house-article-summary')).trim(), origSummary);
  assert.equal((await page.textContent('.house-desk-toc-rail .house-toc-list a')).trim(), origFirstToc);
  assert.equal((await page.textContent('#house-mobile-toc .house-toc-list a')).trim(), origFirstMobileToc);
  assert.equal(await page.getAttribute('.prose', 'lang'), 'zh-CN');
});

test('Repair 3: AI companion opens from a still brass desk button with full article context, section tracking, and selection prefill (no floating figure)', { timeout: 90000 }, async (t) => {
  const http = await import('node:http');
  const { chromium } = await import('playwright');

  const siteDir = await getBuiltSiteDir();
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

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  t.after(() => ctx.close());

  await ctx.addInitScript(() => {
    window.turnstile = {
      render(_container, opts) {
        setTimeout(() => opts.callback('mock-turnstile-token'), 5);
        return 'mock-widget';
      },
      remove() {},
    };
  });

  let lastAskBody = null;
  const chatCors = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
  };
  await ctx.route('https://agent.kookat.icu/**', async (route) => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: chatCors });
      return;
    }
    const u = new URL(route.request().url());
    if (u.pathname === '/v2/sessions') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: chatCors,
        body: JSON.stringify({ sessionToken: 'mock-session-token', expiresAt: Date.now() + 300_000 }),
      });
      return;
    }
    if (u.pathname === '/v2/agent') {
      lastAskBody = JSON.parse(route.request().postData() || '{}');
      const events = [
        {
          type: 'source',
          source: { id: 'blog/review-hub/zh-CN:0', label: 'review-hub', url: '/blog/review-hub/' },
        },
        {
          type: 'answer',
          text: '这篇文章讨论面向开放产出的人机协同审阅系统。',
          sourceIds: ['blog/review-hub/zh-CN:0'],
          revision: 'rev1',
        },
        { type: 'done', outcome: 'complete' },
      ];
      const sse = events
        .map((ev, i) => {
          const payload = { version: 2, id: `ch:${i}`, requestId: 'ch', ...ev };
          return `id: ${payload.id}\nevent: ${payload.type}\ndata: ${JSON.stringify(payload)}\n\n`;
        })
        .join('');
      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream; charset=utf-8',
        headers: chatCors,
        body: sse,
      });
    }
  });

  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${port}/blog/review-hub/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#house-companion-btn:not([hidden])');

  const closedCheck = await page.evaluate(() => {
    const btn = document.getElementById('house-companion-btn');
    const dialog = document.getElementById('companion-dialog');
    return {
      hasFloatingLauncher: Boolean(document.querySelector('.companion-launcher')),
      hasReadingProgress: Boolean(document.querySelector('.reading-progress')),
      hasOldHeader: Boolean(document.querySelector('body > header.site-header')),
      hasOldFooter: Boolean(document.querySelector('body > footer.site-footer')),
      inHudRight: Boolean(btn?.closest('.house-desk-hud-right')),
      isBrassMedallion: Boolean(btn?.classList.contains('house-brass-medallion')),
      hasDumplingInBtn: Boolean(btn?.querySelector('.dumpling')),
      dialogOpenInitially: Boolean(dialog?.open),
      rectBeforeDrag: btn?.getBoundingClientRect(),
    };
  });
  assert.equal(closedCheck.hasFloatingLauncher, false, 'No floating .companion-launcher figure may appear');
  assert.equal(closedCheck.hasReadingProgress, false, 'Progress line stays away');
  assert.equal(closedCheck.hasOldHeader, false, 'Old header stays away');
  assert.equal(closedCheck.hasOldFooter, false, 'Old footer stays away');
  assert.equal(closedCheck.inHudRight, true, 'Companion button must sit beside the two other brass buttons in .house-desk-hud-right');
  assert.equal(closedCheck.isBrassMedallion, true);
  assert.equal(closedCheck.hasDumplingInBtn, false, 'Desk companion button must be a still brass medallion, not a figure');
  assert.equal(closedCheck.dialogOpenInitially, false);

  // Attempting to drag the brass HUD button must NOT detach or float it over the text
  const box0 = closedCheck.rectBeforeDrag;
  await page.mouse.move(box0.left + box0.width / 2, box0.top + box0.height / 2);
  await page.mouse.down();
  await page.mouse.move(box0.left - 140, box0.top + 180, { steps: 5 });
  await page.mouse.up();
  const boxAfterDrag = await page.$eval('#house-companion-btn', (el) => el.getBoundingClientRect());
  assert.ok(Math.abs(boxAfterDrag.left - box0.left) <= 1 && Math.abs(boxAfterDrag.top - box0.top) <= 1, 'Brass HUD companion button must remain still');

  // Close if mouseup opened it, then test prose selection -> clicking brass button prefills passage question
  if (await page.$eval('#companion-dialog', (d) => d.open)) {
    await page.click('[data-companion-close]');
  }
  await page.evaluate(() => {
    const h2 = document.querySelector('main article .prose h2[id]');
    h2.scrollIntoView({ block: 'start' });
    const p = h2.nextElementSibling;
    const range = document.createRange();
    range.selectNodeContents(p);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  // Even with text selected, no floating speech bubble covers the article
  const srOnlyBubble = await page.$eval('#house-companion-btn span', (el) => {
    const cs = getComputedStyle(el);
    return cs.clip === 'rect(0px, 0px, 0px, 0px)' || cs.width === '1px';
  });
  assert.equal(srOnlyBubble, true, 'Selection must not pop a floating bubble over the article');

  await page.click('#house-companion-btn');
  await page.waitForSelector('#companion-dialog[open]');

  const openCheck = await page.evaluate(() => {
    const root = document.querySelector('[data-companion]');
    const input = root.querySelector('textarea');
    const actionBtns = [...root.querySelectorAll('.comic-reading-actions button')].map((b) => b.textContent.trim());
    return {
      docId: root.dataset.documentId,
      isArticle: root.dataset.article,
      draftValue: input.value,
      invitation: root.querySelector('[data-invitation]')?.textContent?.trim(),
      actionBtns,
    };
  });
  assert.equal(openCheck.docId, 'blog/review-hub/zh-CN');
  assert.equal(openCheck.isArticle, 'true');
  assert.match(openCheck.draftValue, /^请结合原文解释这段话：/);
  assert.deepEqual(openCheck.actionBtns, ['这篇讲了什么', '相关内容']);

  // Submit question and confirm article pageContext (documentId + sectionAnchor) is sent to the AI backend
  await page.click('[data-companion-form] button[type="submit"]');
  await page.waitForFunction(() => document.querySelector('[data-companion-log]')?.textContent?.includes('面向开放产出的人机协同审阅系统'));
  assert.equal(lastAskBody?.pageContext?.documentId, 'blog/review-hub/zh-CN');
  assert.ok(lastAskBody?.pageContext?.sectionAnchor, 'Live companion request must include current sectionAnchor');
});

test('Repair 4 & Also: dark-lamp print is dark on white, rem text follows 200% browser text size, no-JS hides buttons, no-canvas globe has zero errors, China back & Doha-Urumqi align cleanly', { timeout: 90000 }, async (t) => {
  const http = await import('node:http');
  const { chromium } = await import('playwright');

  const siteDir = await getBuiltSiteDir();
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

  // 1. Dark lamp + print media -> dark ink on white paper; 200% browser text size -> prose grows proportionally
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const page = await ctx.newPage();
      await page.goto(`http://127.0.0.1:${port}/blog/review-hub/?lamp=dark`, { waitUntil: 'networkidle' });
      assert.equal(await page.getAttribute('html', 'data-house-lamp'), 'dark');

      await page.emulateMedia({ media: 'print' });
      const printColors = await page.evaluate(() => {
        const parseRgb = (s) => (s.match(/\d+/g) || []).slice(0, 3).map(Number);
        return {
          h1: parseRgb(getComputedStyle(document.querySelector('.house-article-header h1')).color),
          summary: parseRgb(getComputedStyle(document.querySelector('.house-article-summary')).color),
          proseP: parseRgb(getComputedStyle(document.querySelector('.prose p')).color),
          tableTd: parseRgb(getComputedStyle(document.querySelector('.prose table td')).color),
          tableThBg: parseRgb(getComputedStyle(document.querySelector('.prose table th')).backgroundColor),
          manuscriptBg: parseRgb(getComputedStyle(document.querySelector('.house-desk-manuscript')).backgroundColor),
        };
      });
      for (const [key, rgb] of [['h1', printColors.h1], ['summary', printColors.summary], ['proseP', printColors.proseP], ['tableTd', printColors.tableTd]]) {
        assert.ok(rgb.length === 3 && Math.max(...rgb) <= 85, `Dark-lamp print ${key} must be dark ink, got rgb(${rgb.join(',')})`);
      }
      assert.deepEqual(printColors.manuscriptBg, [255, 255, 255], 'Dark-lamp print manuscript background must be white');
      assert.ok(Math.min(...printColors.tableThBg) >= 235, `Dark-lamp print table header background must be light, got rgb(${printColors.tableThBg.join(',')})`);

      await page.emulateMedia({ media: 'screen' });

      // Simulate 200% browser text size (html font-size = 200% -> 32px)
      await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
      const scaled = await page.evaluate(() => ({
        prosePx: parseFloat(getComputedStyle(document.querySelector('.prose')).fontSize),
        h2Px: parseFloat(getComputedStyle(document.querySelector('.prose h2')).fontSize),
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
      }));
      assert.ok(scaled.prosePx >= 32, `At 200% browser text size, prose font-size must grow to >= 32px (got ${scaled.prosePx}px)`);
      assert.ok(scaled.h2Px >= 40, `At 200% browser text size, h2 font-size must grow proportionally (got ${scaled.h2Px}px)`);
      assert.ok(scaled.overflowX <= 1, `At 200% browser text size, page must not overflow horizontally (got +${scaled.overflowX}px)`);
    } finally {
      await ctx.close();
    }
  }

  // 2. Without JavaScript: lamp button and companion button are hidden
  {
    const noJsCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
    try {
      const page = await noJsCtx.newPage();
      await page.goto(`http://127.0.0.1:${port}/blog/review-hub/`, { waitUntil: 'domcontentloaded' });
      const lampVisible = await page.locator('#house-lamp-btn').isVisible();
      const compCount = await page.locator('#house-companion-btn').count();
      const compVisible = compCount > 0 ? await page.locator('#house-companion-btn').isVisible() : false;
      assert.equal(lampVisible, false, 'Lamp button must be hidden when JavaScript is disabled');
      assert.equal(compVisible, false, 'Companion button must be hidden when JavaScript is disabled');
    } finally {
      await noJsCtx.close();
    }
  }

  // 3. Globe without 2D canvas: zero script errors and nothing broken
  {
    const noCanvasCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      await noCanvasCtx.addInitScript(() => {
        HTMLCanvasElement.prototype.getContext = () => null;
      });
      const page = await noCanvasCtx.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));
      await page.goto(`http://127.0.0.1:${port}/#places`, { waitUntil: 'networkidle' });
      assert.deepEqual(errors, [], `Globe without 2D canvas must throw zero script errors, got: ${errors.join('; ')}`);
      const readableContent = await page.evaluate(() => {
        const cardTitle = document.querySelector('.v7-postcard-title')?.textContent?.trim();
        const dirVisible = !document.getElementById('v7-stage') || document.getElementById('v7-stage').hidden;
        const classicHeading = document.querySelector('#classic-view h1, #classic-view h2')?.textContent?.trim();
        return Boolean(cardTitle || (dirVisible && classicHeading));
      });
      assert.equal(readableContent, true, 'Without 2D canvas, either the globe postcard or accessible directory must render cleanly');
    } finally {
      await noCanvasCtx.close();
    }
  }

  // 4. China card back says "Mechanical Engineering" once & Doha—Urumqi aligns all 6 country place columns
  {
    const cardCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    try {
      const page = await cardCtx.newPage();
      await page.goto(`http://127.0.0.1:${port}/#places/place-china?back=1`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#v7-postcard-body');
      const chinaBackEn = await page.textContent('#v7-postcard-body');
      assert.equal(
        (chinaBackEn.match(/Mechanical Engineering/g) || []).length,
        1,
        `China back EN must say "Mechanical Engineering" once, got: ${chinaBackEn}`
      );

      await page.goto(`http://127.0.0.1:${port}/zh/#places/place-china?back=1`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#v7-postcard-body');
      const chinaBackZh = await page.textContent('#v7-postcard-body');
      assert.equal(
        (chinaBackZh.match(/机械工程/g) || []).length,
        1,
        `China back ZH must say "机械工程" once, got: ${chinaBackZh}`
      );

      for (const prefix of ['', '/zh']) {
        for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
          await page.setViewportSize(vp);
          await page.goto(`http://127.0.0.1:${port}${prefix}/#places/journey-doha-urumqi`, { waitUntil: 'networkidle' });
          await page.waitForSelector('.v7-country-stops');
          const offsets = await page.$$eval('.v7-country-stops', (els) => els.map((el) => el.offsetLeft));
          assert.equal(offsets.length, 6);
          const spread = Math.max(...offsets) - Math.min(...offsets);
          assert.ok(
            spread <= 1,
            `${vp.width}x${vp.height} ${prefix || '/en'} Doha—Urumqi country stop columns must share one left edge, got offsetLefts=${JSON.stringify(offsets)}`
          );
        }
      }
    } finally {
      await cardCtx.close();
    }
  }
});

test('Personal writing journal & desk note-pad companion: category-driven split, 2-and-20-essay pagination, legacy #desk redirect, journal essay reader, and side-by-side companion note pad', { timeout: 120000 }, async (t) => {
  const http = await import('node:http');
  const { chromium } = await import('playwright');

  const labMod = await import('../src/_data/labHouseV7.js');
  const labData = await labMod.default();
  assert.equal(labData.articlesStack.items.some((it) => it.category === 'personal' || it.id === 'personal-writing'), false, 'articlesStack must hold zero personal essays and no personal-writing row');
  assert.deepEqual(
    labData.personalJournal.items.map((it) => it.slug).sort(),
    ['this-is-how-i-learn-about-time', 'to-garden-this-world-from-a-wasteland'],
    'personalJournal must hold the personal-category essays'
  );
  // Category-only rule check with synthetic new personal essay
  const withNewPersonal = await labMod.default({
    extraEntries: [
      {
        type: 'blog',
        slug: 'synthetic-new-essay',
        url: '/blog/synthetic-new-essay/',
        title: 'A New Morning Essay',
        summary: 'Category-only routing check.',
        category: 'personal',
        date: '2026-12-01',
        lang: 'en',
        readingTime: 4,
        html: '<p>Quiet morning light on the bench.</p>',
        text: 'Quiet morning light on the bench.',
      },
    ],
  });
  assert.equal(withNewPersonal.personalJournal.items.some((it) => it.slug === 'synthetic-new-essay'), true, 'New category: personal essay must route automatically to personalJournal');
  assert.equal(withNewPersonal.articlesStack.items.some((it) => it.slug === 'synthetic-new-essay'), false, 'New category: personal essay must stay out of articlesStack');

  const siteDir = await getBuiltSiteDir();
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

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  t.after(() => ctx.close());

  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  // 1. Legacy #desk?line=this-is-how-i-learn-about-time opens #journal at that essay
  await page.goto(`http://127.0.0.1:${port}/#desk?line=this-is-how-i-learn-about-time`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.v7-journal-sheet.is-excerpt');
  const legacyState = await page.evaluate(() => ({
    hash: location.hash,
    title: document.querySelector('#v7-excerpt-title')?.textContent?.replace(/\s+/g, ' ').trim(),
  }));
  assert.match(legacyState.hash, /^#journal/);
  assert.equal(legacyState.title, 'This Is How I Learn About Time');

  // 2. #journal TOC looks right with 2 essays AND with 20 essays (live pagination, zero overflow)
  await page.goto(`http://127.0.0.1:${port}/#journal`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.v7-journal-sheet.is-toc .v7-toc-line-btn');
  const twoCount = await page.locator('.v7-journal-sheet.is-toc .v7-toc-line-btn').count();
  assert.equal(twoCount, 2);

  // Inject 20 essays into /lab/house-v7-data.json in a dedicated page to verify 20-essay pagination
  const twentyPage = await ctx.newPage();
  try {
    const rawHouseJson = await fs.readFile(path.join(siteDir, 'lab/house-v7-data.json'), 'utf8');
    await twentyPage.route(`http://127.0.0.1:${port}/lab/house-v7-data.json`, async (route) => {
      const parsed = JSON.parse(rawHouseJson);
      const seed = parsed.personalJournal.items[0];
      parsed.personalJournal.items = Array.from({ length: 20 }, (_, i) => {
        const year = i < 12 ? '2026' : '2025';
        const month = String(12 - (i % 12)).padStart(2, '0');
        return {
          ...seed,
          id: `essay-${i + 1}`,
          slug: `essay-${i + 1}`,
          title: {
            en: `Window-Bench Journal Entry ${20 - i}: Notes on Time and Light`,
            zh: `窗边随笔第 ${20 - i} 篇：关于时间与光线的手记`,
          },
          year,
          date: `${year}-${month}-15`,
          monthDay: `${month}·15`,
        };
      });
      parsed.personalJournal.total = 20;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(parsed) });
    });
    await twentyPage.goto(`http://127.0.0.1:${port}/#journal`, { waitUntil: 'networkidle' });
    await twentyPage.waitForSelector('.v7-journal-sheet.is-toc .v7-toc-line-btn');
    const twentyCheck = await twentyPage.evaluate(() => {
      const sheet = document.querySelector('.v7-journal-sheet.is-toc');
      const lines = [...sheet.querySelectorAll('.v7-toc-line-btn')];
      const dates = [...sheet.querySelectorAll('.v7-toc-date')].map((el) => el.getAttribute('datetime') || '');
      const pager = sheet.querySelector('#v7-toc-foot .v7-folio-num')?.textContent?.trim() || '';
      const sheetRect = sheet.getBoundingClientRect();
      const allInside = lines.every((el) => {
        const r = el.getBoundingClientRect();
        return r.bottom <= sheetRect.bottom + 1 && r.top >= sheetRect.top - 1;
      });
      return { page1Count: lines.length, dates, pager, allInside };
    });
    assert.ok(twentyCheck.page1Count >= 4 && twentyCheck.page1Count < 20, `20 essays must paginate cleanly across multiple journal pages (got ${twentyCheck.page1Count} on page 1)`);
    assert.deepEqual(twentyCheck.dates, [...twentyCheck.dates].sort((a, b) => b.localeCompare(a)), '20-essay journal TOC must list newest first');
    assert.match(twentyCheck.pager, /^1 \/ [2-9]/, `20 essays must show page indicator 1 / N, got "${twentyCheck.pager}"`);
    assert.equal(twentyCheck.allInside, true, 'Every TOC row on page 1 of 20 essays must fit inside the painted journal page');
  } finally {
    await twentyPage.close();
  }

  // 3. Full personal essay reads inside the 3-slice painted journal page (zero card box, zero blank journal behind,
  //    single head link back to journal, tags omitted visually, Chinese UI head when ?ui=zh)
  await page.goto(`http://127.0.0.1:${port}/blog/this-is-how-i-learn-about-time/?ui=zh`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-article-translation]:not([hidden])');
  const essayReader = await page.evaluate(() => {
    const ms = document.querySelector('.house-journal-manuscript');
    const cs = getComputedStyle(ms);
    return {
      kind: document.body.dataset.houseKind,
      backHref: document.getElementById('house-back-desk')?.getAttribute('href'),
      crumbs: [...document.querySelectorAll('.house-folio-crumbs .house-folio-crumb')].map((a) => ({
        text: a.textContent.trim(),
        href: a.getAttribute('href'),
      })),
      hasTopCap: Boolean(document.querySelector('.house-journal-cap--top')),
      hasMidBand: Boolean(document.querySelector('.house-journal-mid')),
      hasBottomCap: Boolean(document.querySelector('.house-journal-cap--bottom')),
      manuscriptBorderTop: cs.borderTopWidth,
      manuscriptBg: cs.backgroundColor,
      headTagsCount: document.querySelectorAll('.house-article-header .article-tags').length,
      endTagsVisible: [...document.querySelectorAll('.house-essay-end-tags .article-tags')].some((el) => !el.hidden && el.offsetParent !== null),
      translateText: document.querySelector('[data-translate]')?.textContent?.trim(),
      bylineText: document.querySelector('.house-article-byline')?.textContent?.replace(/\s+/g, ' ').trim(),
      proseLang: document.querySelector('.prose')?.getAttribute('lang'),
      backdropStyle: document.body.getAttribute('style') || '',
      h1Font: getComputedStyle(document.querySelector('.house-article-header h1')).fontFamily,
      proseFont: getComputedStyle(document.querySelector('.prose')).fontFamily,
    };
  });
  assert.equal(essayReader.kind, 'journal');
  assert.equal(essayReader.backHref, '/zh/#journal?line=this-is-how-i-learn-about-time');
  assert.deepEqual(essayReader.crumbs, [{ text: '随笔', href: '/zh/#journal?line=this-is-how-i-learn-about-time' }]);
  assert.equal(essayReader.hasTopCap && essayReader.hasMidBand && essayReader.hasBottomCap, true, 'Journal essay must render inside top + repeating-mid + bottom painted journal slices');
  assert.equal(essayReader.manuscriptBorderTop, '0px', 'Journal essay must have zero CSS box border');
  assert.equal(essayReader.manuscriptBg, 'rgba(0, 0, 0, 0)', 'Journal essay manuscript must be transparent over painted journal paper');
  assert.equal(essayReader.headTagsCount, 0, 'Tags must stay out of the head of personal essays');
  assert.equal(essayReader.endTagsVisible, true, 'Tag links under personal essays must be visible at the foot as on live');
  assert.equal(essayReader.translateText, '全文翻译 · 中文', 'Chinese UI on English essay must show Chinese translate button label');
  assert.match(essayReader.bylineText, /2026年11月17日.*4 分钟阅读/, 'Chinese UI must localize date and reading minutes');
  assert.equal(essayReader.proseLang, 'en', 'Essay body stays in its original language');
  assert.match(essayReader.backdropStyle, /journal-bench-backdrop\.webp/);
  assert.match(essayReader.h1Font, /Instrument Serif/);
  assert.match(essayReader.proseFont, /Spectral/);

  // 4. Evening lamp mode (?lamp=dark): page and companion note pad stay dimmed warm paper with dark ink (>= 4.5:1 contrast, NOT a black panel),
  //    and companion lies beside the sheet on 1440 & 2560 covering zero text
  for (const vp of [{ width: 1440, height: 900 }, { width: 2560, height: 1300 }]) {
    await page.setViewportSize(vp);
    await page.goto(`http://127.0.0.1:${port}/blog/review-hub/?lamp=dark`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#house-companion-btn:not([hidden])');
    await page.click('#house-companion-btn');
    await page.waitForSelector('#companion-dialog[open]');
    const layout = await page.evaluate(() => {
      const toLin = (c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      };
      const lum = (rgb) => 0.2126 * toLin(rgb[0]) + 0.7152 * toLin(rgb[1]) + 0.0722 * toLin(rgb[2]);
      const parseFirstRgb = (str) => {
        const m = str.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/);
        return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
      };
      const sheetEl = document.querySelector('.house-desk-manuscript');
      const padEl = document.getElementById('companion-dialog');
      const sheet = sheetEl.getBoundingClientRect();
      const pad = padEl.getBoundingClientRect();
      const paperRgb = parseFirstRgb(getComputedStyle(sheetEl).backgroundImage) || [221, 208, 182];
      const inkRgb = parseFirstRgb(getComputedStyle(document.querySelector('.prose')).color);
      const padPaperRgb = parseFirstRgb(getComputedStyle(padEl).backgroundImage) || [221, 208, 182];
      const padInkRgb = parseFirstRgb(getComputedStyle(padEl).color);
      const lBg = lum(paperRgb), lFg = lum(inkRgb);
      const contrast = (Math.max(lBg, lFg) + 0.05) / (Math.min(lBg, lFg) + 0.05);
      const lPadBg = lum(padPaperRgb), lPadFg = lum(padInkRgb);
      const padContrast = (Math.max(lPadBg, lPadFg) + 0.05) / (Math.min(lPadBg, lPadFg) + 0.05);
      return { sheetRight: sheet.right, padLeft: pad.left, padRight: pad.right, vw: window.innerWidth, lBg, contrast, lPadBg, padContrast };
    });
    assert.ok(
      layout.padLeft >= layout.sheetRight - 2,
      `At ${vp.width}x${vp.height}, companion note pad (left=${layout.padLeft.toFixed(1)}) must sit beside manuscript sheet (right=${layout.sheetRight.toFixed(1)}) without covering text`
    );
    assert.ok(layout.padRight <= layout.vw, `Companion note pad must fit inside ${vp.width} viewport`);
    assert.ok(layout.lBg >= 0.35 && layout.lBg <= 0.78, `Evening lamp sheet must be dimmed warm paper (not a black panel), got luminance ${layout.lBg.toFixed(3)}`);
    assert.ok(layout.contrast >= 4.5, `Evening lamp prose contrast must be >= 4.5:1, got ${layout.contrast.toFixed(2)}:1`);
    assert.ok(layout.lPadBg >= 0.35 && layout.padContrast >= 4.5, `Evening lamp companion note pad must also be warm paper with >= 4.5:1 contrast`);
  }

  assert.deepEqual(errors, []);
});

test('Part D: All site pages resolve through Table of Kinds with single-object colophon, zero cards on lists, paired locale switches, and clean mobile byline wrapping', async (t) => {
  const http = await import('node:http');
  const { chromium } = await import('playwright');
  const siteDir = await getBuiltSiteDir();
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
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await ctx.route('https://**', (route) => route.abort());
  t.after(() => ctx.close());

  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  // 1. All 6 reader kinds render their painted surface, single-object bottom colophon, and exact way-back hash
  const kindExpectations = [
    ['/blog/review-hub/?ui=en', 'desk', 'station-articles-desk.webp', '/#desk?line=review-hub', 2],
    ['/blog/this-is-how-i-learn-about-time/?ui=en', 'journal', 'journal-bench-backdrop.webp', '/#journal?line=this-is-how-i-learn-about-time', 2],
    ['/notes/mass-multi-agent-self-supervision/?ui=en', 'notes', 'station-bookshelf.webp', '/#notes/mass-multi-agent-self-supervision', 2],
    ['/research/', 'papers', 'station-papers-cabinet.webp', '/#papers', 2],
    ['/projects/mind-imprint/', 'projects', 'station-workshop-bench.webp', '/#projects/learning-apps/mind-imprint', 2],
    ['/about/', 'desk', 'station-articles-desk.webp', '/#badge?back=1', 2],
    ['/404.html', 'desk', 'station-articles-desk.webp', '/#study', 2],
  ];

  for (const [route, expectedKind, expectedArt, expectedBackHref, expectedColophonLinks] of kindExpectations) {
    await page.goto(`http://127.0.0.1:${port}${route}`, { waitUntil: 'load' });
    const info = await page.evaluate(() => ({
      isReader: document.body.classList.contains('house-desk-reader'),
      kind: document.body.dataset.houseKind,
      style: document.body.getAttribute('style') || '',
      backHref: document.getElementById('house-back-desk')?.getAttribute('href'),
      colophonLinks: [...document.querySelectorAll('.house-manuscript-colophon .house-colophon-nav a')].map((a) => a.getAttribute('href')),
      hasLegacyHeader: Boolean(document.querySelector('body > header.site-header')),
    }));
    assert.equal(info.isReader, true, `${route} must render inside house-desk-reader`);
    assert.equal(info.hasLegacyHeader, false, `${route} must never render the old outer site-header`);
    assert.equal(info.kind, expectedKind, `${route} kind mismatch`);
    assert.ok(info.style.includes(expectedArt), `${route} must use painted backdrop ${expectedArt}`);
    assert.equal(info.backHref, expectedBackHref, `${route} back button must target ${expectedBackHref}`);
    assert.equal(info.colophonLinks.length, expectedColophonLinks, `${route} colophon must keep only object way-back + privacy link (got ${JSON.stringify(info.colophonLinks)})`);
    assert.equal(info.colophonLinks[0], expectedBackHref, `${route} colophon way-back must match object hash`);
  }

  // 2. Bilingual paired project entries switch cleanly between /projects/<slug>/ and /zh/projects/<slug>/
  await page.goto(`http://127.0.0.1:${port}/projects/mind-imprint/`, { waitUntil: 'load' });
  const enPair = await page.evaluate(() => {
    const sw = document.getElementById('language-switch');
    return { text: sw?.textContent?.trim(), href: sw?.getAttribute('href'), hreflang: sw?.getAttribute('hreflang') };
  });
  assert.deepEqual(enPair, { text: '中', href: '/zh/projects/mind-imprint/', hreflang: 'zh-CN' });

  await page.click('#language-switch');
  await page.waitForURL(`**/zh/projects/mind-imprint/`);
  const zhPair = await page.evaluate(() => {
    const sw = document.getElementById('language-switch');
    return { text: sw?.textContent?.trim(), href: sw?.getAttribute('href'), hreflang: sw?.getAttribute('hreflang') };
  });
  assert.deepEqual(zhPair, { text: 'EN', href: '/projects/mind-imprint/', hreflang: 'en' });

  // 3. List pages show zero visual cards while keeping search and tag filters live
  for (const listRoute of ['/projects/', '/writing/', '/writing/personal/', '/notes/', '/research/']) {
    await page.goto(`http://127.0.0.1:${port}${listRoute}`, { waitUntil: 'load' });
    const visibleCards = await page.evaluate(() => {
      const thumbs = [...document.querySelectorAll('.product-cover, .essay-list-image')];
      return thumbs.filter((el) => getComputedStyle(el).display !== 'none').length;
    });
    assert.equal(visibleCards, 0, `${listRoute} must display zero card thumbnails`);
  }

  // 4. /about/ omits badge-repeated identity and heroText lines while keeping CV PDFs and timeline; /chat/ omits redundant companion dialog trigger
  const locales = (await import('../src/_data/locales.js')).default;
  await page.goto(`http://127.0.0.1:${port}/about/`, { waitUntil: 'load' });
  const aboutCheck = await page.evaluate((enLocale) => ({
    hasProfileIdentity: Boolean(document.querySelector('.profile-identity')),
    mainText: document.querySelector('main')?.textContent || '',
    hasHeroText: (document.querySelector('main')?.textContent || '').includes(enLocale.heroText),
    pdfLinks: document.querySelectorAll('.resume-links a[href$=".pdf"]').length,
    groups: document.querySelectorAll('.biography-group').length,
  }), locales[0]);
  assert.equal(aboutCheck.hasProfileIdentity, false, '/about/ must not repeat the badge front identity line');
  assert.equal(aboutCheck.hasHeroText, false, '/about/ must not repeat the badge back heroText paragraph');
  assert.equal(aboutCheck.pdfLinks, 2);
  assert.equal(aboutCheck.groups, 3);

  await page.goto(`http://127.0.0.1:${port}/chat/`, { waitUntil: 'load' });
  assert.equal(await page.locator('#house-companion-btn').count(), 0, '/chat/ must not render a duplicate companion dialog button');
  assert.equal(await page.locator('[data-companion-form]').count(), 1, '/chat/ must preserve full companion chat form');

  // 5. Wrapped .house-article-byline at 390x844 and 320x800 never begins a new row with "·" and never overflows horizontally
  for (const [w, h] of [[390, 844], [320, 800]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const r of ['/zh/projects/mind-imprint/', '/blog/ai-software-entry-level-evidence/?ui=zh']) {
      await page.goto(`http://127.0.0.1:${port}${r}`, { waitUntil: 'load' });
      const check = await page.evaluate(() => {
        const overflow = document.documentElement.scrollWidth - window.innerWidth;
        const byline = document.querySelector('.house-article-byline');
        const items = byline ? [...byline.children].filter((el) => el.offsetParent !== null) : [];
        let prevTop = null;
        const bad = [];
        for (const el of items) {
          const top = Math.round(el.getBoundingClientRect().top);
          const isRowStart = prevTop === null || top > prevTop + 4;
          const before = getComputedStyle(el, '::before').content;
          if (isRowStart && before && before !== 'none' && before !== 'normal') {
            bad.push({ text: el.textContent.trim(), before });
          }
          prevTop = top;
        }
        return { overflow, bad };
      });
      assert.ok(check.overflow <= 1, `No horizontal overflow allowed on ${r} at ${w}x${h} (got +${check.overflow}px)`);
      assert.deepEqual(check.bad, [], `No wrapped byline row may start with middot on ${r} at ${w}x${h}`);
    }
  }

  // 6. Second Review & Final Polish (A1-A4 & B1-B7)
  // A1: Come from the House, click once in Contents and once on a footnote, then back link returns to the desk in ONE step (desktop & phone)
  for (const [vw, vh, isPhone] of [[1440, 900, false], [390, 844, true]]) {
    await page.setViewportSize({ width: vw, height: vh });
    await page.goto(`http://127.0.0.1:${port}/#desk/review-hub`, { waitUntil: 'load' });
    await page.waitForSelector('#v7-read-full-article');
    await Promise.all([
      page.waitForURL('**/blog/review-hub/'),
      page.click('#v7-read-full-article'),
    ]);
    if (isPhone) {
      await page.click('#house-mobile-toc summary');
      await page.click('#house-mobile-toc .house-toc-list a >> nth=1');
    } else {
      await page.click('.house-desk-toc-rail .house-toc-list a >> nth=1');
    }
    assert.notEqual(new URL(page.url()).hash, '', 'Contents click must set fragment hash');
    await page.click('.prose sup.footnote-ref a >> nth=0');
    assert.match(new URL(page.url()).hash, /^#fn/, 'Footnote click must set #fn hash');
    await Promise.all([
      page.waitForURL((u) => u.pathname === '/' || u.pathname === '/zh/'),
      page.click('#house-back-desk'),
    ]);
    assert.match(new URL(page.url()).hash, /^#desk/, `Back button must reach #desk in one step at ${vw}x${vh}`);
  }

  // A2: Printing a personal essay disables painted journal caps, cords, and dark filters by day and by lamp
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const lamp of ['light', 'dark']) {
    await page.goto(`http://127.0.0.1:${port}/blog/this-is-how-i-learn-about-time/?lamp=${lamp}`, { waitUntil: 'load' });
    await page.emulateMedia({ media: 'print' });
    const printState = await page.evaluate(() => {
      const topCap = getComputedStyle(document.querySelector('.house-journal-cap--top'));
      const botCap = getComputedStyle(document.querySelector('.house-journal-cap--bottom'));
      const midBefore = getComputedStyle(document.querySelector('.house-journal-mid'), '::before');
      const book = getComputedStyle(document.querySelector('.house-journal-book'));
      const ms = getComputedStyle(document.querySelector('.house-journal-manuscript'));
      return {
        topDisplay: topCap.display,
        botDisplay: botCap.display,
        midBeforeDisplay: midBefore.display,
        midBeforeBg: midBefore.backgroundImage,
        bookFilter: book.filter,
        bookBg: book.backgroundColor,
        msBg: ms.backgroundColor,
        msColor: ms.color,
        msPadLeft: ms.paddingLeft,
      };
    });
    assert.equal(printState.topDisplay, 'none', `Journal top cap must be off in print (lamp=${lamp})`);
    assert.equal(printState.botDisplay, 'none', `Journal bottom cap must be off in print (lamp=${lamp})`);
    assert.equal(printState.midBeforeBg, 'none', `Journal cords middle slice must be off in print (lamp=${lamp})`);
    assert.equal(printState.bookFilter, 'none', `Journal drop-shadow/dark filter must be off in print (lamp=${lamp})`);
    assert.equal(printState.msBg, 'rgb(255, 255, 255)', `Journal manuscript must print on white (lamp=${lamp})`);
    assert.equal(printState.msColor, 'rgb(17, 17, 17)', `Journal manuscript ink must print dark (lamp=${lamp})`);
    assert.equal(printState.msPadLeft, '0px', `Journal cord left indent must reset to 0 in print (lamp=${lamp})`);
    await page.emulateMedia({ media: 'screen' });
  }

  // A3: Browser titles of /projects/knoweia/, /projects/mind-imprint/, /projects/orgclaw/ end in "· 侯煜欣" as on live
  for (const slug of ['knoweia', 'mind-imprint', 'orgclaw']) {
    const html = await fs.readFile(path.join(siteDir, 'projects', slug, 'index.html'), 'utf8');
    assert.match(html, /<title>[^<]+ · 侯煜欣<\/title>/, `/projects/${slug}/ browser title must end in "· 侯煜欣"`);
  }

  // A4: /about/ and /zh/about/ at 320 px with 200% text do not scroll sideways
  await page.setViewportSize({ width: 320, height: 800 });
  for (const r of ['/about/', '/zh/about/']) {
    await page.goto(`http://127.0.0.1:${port}${r}`, { waitUntil: 'load' });
    const overflow200 = await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
      return document.documentElement.scrollWidth - window.innerWidth;
    });
    assert.ok(overflow200 <= 0, `${r} at 320px with 200% text must not scroll sideways (got +${overflow200}px)`);
  }

  // B1 & B2: Single back link on lists/about/privacy/404; /notes/ lies on Study Writing Desk; single reading note says 读书笔记 / Reading notes
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const r of ['/writing/', '/writing/personal/', '/notes/', '/projects/', '/research/', '/about/', '/privacy/', '/404.html']) {
    await page.goto(`http://127.0.0.1:${port}${r}`, { waitUntil: 'load' });
    const crumbCount = await page.locator('.house-folio-crumbs .house-folio-crumb').count();
    assert.equal(crumbCount, 1, `${r} top folio line must show one way back only`);
  }
  await page.goto(`http://127.0.0.1:${port}/notes/`, { waitUntil: 'load' });
  const notesListInfo = await page.evaluate(() => ({
    kind: document.body.dataset.houseKind,
    style: document.body.getAttribute('style') || '',
    backHref: document.getElementById('house-back-desk')?.getAttribute('href'),
  }));
  assert.equal(notesListInfo.kind, 'desk', '/notes/ shows all articles so it belongs on the writing desk');
  assert.ok(notesListInfo.style.includes('station-articles-desk.webp'));
  assert.equal(notesListInfo.backHref, '/#desk');

  await page.goto(`http://127.0.0.1:${port}/notes/mass-multi-agent-self-supervision/?ui=zh`, { waitUntil: 'load' });
  assert.deepEqual(
    await page.locator('.house-folio-crumbs .house-folio-crumb').allTextContents(),
    ['胡桃木书架', '读书笔记']
  );
  await page.goto(`http://127.0.0.1:${port}/notes/mass-multi-agent-self-supervision/?ui=en`, { waitUntil: 'load' });
  assert.deepEqual(
    await page.locator('.house-folio-crumbs .house-folio-crumb').allTextContents(),
    ['Walnut Bookshelf', 'Reading notes']
  );

  // B3 & B4: Project started date is one statement without intermediate dot; phone contents uses a single rotating arrow SVG
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${port}/zh/projects/mind-imprint/`, { waitUntil: 'load' });
  const projPhone = await page.evaluate(() => {
    const byline = document.querySelector('.house-article-byline')?.textContent?.replace(/\s+/g, ' ').trim() || '';
    const chev = document.querySelector('#house-mobile-toc .house-toc-mobile-chevron');
    const closedTf = getComputedStyle(chev).transform;
    document.getElementById('house-mobile-toc').open = true;
    const openTf = getComputedStyle(chev).transform;
    return {
      byline,
      chevText: chev.textContent.trim(),
      hasSvg: Boolean(chev.querySelector('svg')),
      closedTf,
      openTf,
    };
  });
  assert.match(projPhone.byline, /项目始于 2026年6月20日/, 'Project origin must read as one statement without dot');
  assert.equal(projPhone.chevText, '', 'Phone contents chevron must have no "+ / −" text');
  assert.equal(projPhone.hasSvg, true, 'Phone contents chevron must render single arrow SVG');
  assert.notEqual(projPhone.closedTf, projPhone.openTf, 'Phone contents arrow must turn when opened');

  // B5: Warm paper tones on #ai-paper charts/boxes by day & lamp (text >= 4.5:1, data lines >= 3:1) and MASS note .mn-panel by day & lamp
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const lamp of ['light', 'dark']) {
    await page.goto(`http://127.0.0.1:${port}/blog/ai-software-entry-level-evidence/?lamp=${lamp}`, { waitUntil: 'load' });
    const chartColors = await page.evaluate(() => {
      const toLin = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
      const lum = (rgb) => 0.2126 * toLin(rgb[0]) + 0.7152 * toLin(rgb[1]) + 0.0722 * toLin(rgb[2]);
      const parseRgb = (s) => { const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; };
      const cr = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
      const panelBg = parseRgb(getComputedStyle(document.querySelector('#ai-paper .panel')).backgroundColor);
      const timeBg = parseRgb(getComputedStyle(document.querySelector('#ai-paper .time')).backgroundColor);
      const textFg = parseRgb(getComputedStyle(document.querySelector('#ai-paper svg text')).fill);
      const lineStrokes = [...new Set([...document.querySelectorAll('#ai-paper svg polyline')].map((el) => getComputedStyle(el).stroke))];
      const minLineCr = Math.min(...lineStrokes.map((s) => cr(parseRgb(s), panelBg)));
      return {
        panelBgStr: panelBg.join(','),
        timeBgStr: timeBg.join(','),
        textCr: cr(textFg, panelBg),
        minLineCr,
      };
    });
    assert.notEqual(chartColors.panelBgStr, '255,255,255', `#ai-paper .panel must not be pure white (lamp=${lamp})`);
    assert.notEqual(chartColors.timeBgStr, '237,241,236', `#ai-paper .time must not be mint green (lamp=${lamp})`);
    assert.ok(chartColors.textCr >= 4.5, `#ai-paper SVG text contrast must be >= 4.5:1 (got ${chartColors.textCr.toFixed(2)}, lamp=${lamp})`);
    assert.ok(chartColors.minLineCr >= 3.0, `#ai-paper data lines contrast must be >= 3.0:1 (got ${chartColors.minLineCr.toFixed(2)}, lamp=${lamp})`);

    await page.goto(`http://127.0.0.1:${port}/notes/mass-multi-agent-self-supervision/?lamp=${lamp}`, { waitUntil: 'load' });
    const massBox = await page.evaluate(() => {
      const toLin = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
      const lum = (rgb) => 0.2126 * toLin(rgb[0]) + 0.7152 * toLin(rgb[1]) + 0.0722 * toLin(rgb[2]);
      const parseRgb = (s) => { const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; };
      const el = document.querySelector('.mn-panel');
      const bg = parseRgb(getComputedStyle(el).backgroundColor);
      const fg = parseRgb(getComputedStyle(el).color);
      const lBg = lum(bg), lFg = lum(fg);
      return { bgLum: lBg, contrast: (Math.max(lBg, lFg) + 0.05) / (Math.min(lBg, lFg) + 0.05) };
    });
    if (lamp === 'dark') {
      assert.ok(massBox.bgLum < 0.65, `MASS .mn-panel must darken to warm lamplit paper by lamp (got lum ${massBox.bgLum.toFixed(3)})`);
    }
    assert.ok(massBox.contrast >= 4.5, `MASS .mn-panel text contrast must be >= 4.5:1 (lamp=${lamp})`);
  }

  // B6: Personal writing "搜索与筛选" appears only from 8 essays on
  await page.goto(`http://127.0.0.1:${port}/zh/writing/personal/`, { waitUntil: 'load' });
  assert.equal(await page.locator('[data-note-filters]').evaluate((el) => el.hidden), true, 'With < 8 essays, 搜索与筛选 must stay hidden');

  // B7: /chat/ at 2560x1300 starts as a normal ~860px note pad on the stack and grows with conversation up to the window
  await page.setViewportSize({ width: 2560, height: 1300 });
  await page.goto(`http://127.0.0.1:${port}/chat/`, { waitUntil: 'load' });
  const chatInitialH = await page.locator('.comic-page').evaluate((el) => Math.round(el.getBoundingClientRect().height));
  assert.ok(chatInitialH >= 840 && chatInitialH <= 880, `/chat/ at 2560x1300 must start ~860px tall (got ${chatInitialH}px)`);
  await page.evaluate(() => {
    const room = document.querySelector('.comic-room');
    const log = document.querySelector('[data-companion-log]');
    room.classList.add('has-conversation');
    for (let i = 0; i < 6; i++) {
      const div = document.createElement('div');
      div.className = 'comic-message';
      div.style.height = '180px';
      div.textContent = `Turn ${i + 1}`;
      log.appendChild(div);
    }
  });
  const chatGrownH = await page.locator('.comic-page').evaluate((el) => Math.round(el.getBoundingClientRect().height));
  assert.ok(chatGrownH > chatInitialH + 150 && chatGrownH <= 1220, `/chat/ at 2560x1300 must grow with conversation up to window (got ${chatGrownH}px)`);

  assert.deepEqual(errors, []);
});

test('Same lamp across house and pages: dark system with nothing stored stays day (house -> page -> back), and lamp turned down holds everywhere', async (t) => {
  const http = await import('node:http');
  const { chromium } = await import('playwright');
  const siteDir = await getBuiltSiteDir();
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
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }).end(buf);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  t.after(() => srv.close());

  const browser = await chromium.launch({ headless: true });
  t.after(() => browser.close());

  // 1. Dark system (prefers-color-scheme: dark), nothing stored: house -> page -> back stays day everywhere
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  });
  t.after(() => ctx.close());

  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#v7-hotspot-layer [data-hotspot-id="study-desk-articles"]');
  assert.equal(await page.evaluate(() => window.matchMedia('(prefers-color-scheme: dark)').matches), true);
  assert.equal(await page.evaluate(() => localStorage.getItem('houx15-house-lamp')), null);
  assert.equal(await page.getAttribute('html', 'data-house-lamp'), 'light', 'House must open by day when nothing is stored, even on a dark-mode system');
  assert.equal(await page.locator('#house-lamp-btn').isVisible(), true, 'House lamp button must be visible when JS is active');
  assert.equal(await page.getAttribute('#house-lamp-btn', 'aria-pressed'), 'false');

  // Open Writing Desk stack -> select first article -> open full article page
  await page.click('[data-hotspot-id="study-desk-articles"]');
  await page.waitForSelector('.v7-toc-line-btn');
  await page.locator('.v7-toc-line-btn').first().click();
  await page.waitForSelector('.v7-excerpt-full-link');
  await Promise.all([
    page.waitForURL((u) => u.pathname !== '/'),
    page.click('.v7-excerpt-full-link'),
  ]);
  await page.waitForSelector('#house-lamp-btn');
  assert.equal(await page.getAttribute('html', 'data-house-lamp'), 'light', 'Page opened from house with nothing stored on dark system must open by day');
  assert.equal(await page.getAttribute('#house-lamp-btn', 'aria-pressed'), 'false');

  // Return to the house via the back medallion (#desk?line=<slug> shows the stack TOC)
  await Promise.all([
    page.waitForURL((u) => u.pathname === '/'),
    page.click('#house-back-desk'),
  ]);
  await page.waitForSelector('.v7-toc-line-btn');
  assert.equal(await page.getAttribute('html', 'data-house-lamp'), 'light', 'Returning to house with nothing stored must remain by day');
  assert.equal(await page.getAttribute('#house-lamp-btn', 'aria-pressed'), 'false');

  // 2. Turn the lamp down in the house -> house -> page -> back stays dark everywhere
  await page.click('#house-lamp-btn');
  assert.equal(await page.evaluate(() => localStorage.getItem('houx15-house-lamp')), 'dark');
  assert.equal(await page.getAttribute('html', 'data-house-lamp'), 'dark', 'Turning lamp down in house sets dark lamp');
  assert.equal(await page.getAttribute('#house-lamp-btn', 'aria-pressed'), 'true');
  const houseDarkFilter = await page.evaluate(() => ({
    canvasFilter: getComputedStyle(document.getElementById('v7-canvas')).filter,
    frameFilter: getComputedStyle(document.querySelector('#v7-closeup-mount .v7-object-scene > :not(.v7-paper-corner-back)')).filter,
    backBtnFilter: getComputedStyle(document.getElementById('v7-station-back')).filter,
  }));
  assert.notEqual(houseDarkFilter.canvasFilter, 'none', 'House room canvas must dim under evening lamp');
  assert.notEqual(houseDarkFilter.frameFilter, 'none', 'House closeup frame must dim under evening lamp');
  assert.equal(houseDarkFilter.backBtnFilter, 'none', 'Top-left brass back medallion must remain crisp and unfiltered');

  await page.locator('.v7-toc-line-btn').first().click();
  await page.waitForSelector('.v7-excerpt-full-link');
  await Promise.all([
    page.waitForURL((u) => u.pathname !== '/'),
    page.click('.v7-excerpt-full-link'),
  ]);
  await page.waitForSelector('#house-lamp-btn');
  assert.equal(await page.getAttribute('html', 'data-house-lamp'), 'dark', 'Page must open under evening lamp when lamp was turned down');
  assert.equal(await page.getAttribute('#house-lamp-btn', 'aria-pressed'), 'true');

  await Promise.all([
    page.waitForURL((u) => u.pathname === '/'),
    page.click('#house-back-desk'),
  ]);
  await page.waitForSelector('.v7-toc-line-btn');
  assert.equal(await page.getAttribute('html', 'data-house-lamp'), 'dark', 'Returning to house keeps evening lamp on');
  assert.equal(await page.getAttribute('#house-lamp-btn', 'aria-pressed'), 'true');

  // Also verify turning the lamp back up on a page carries back to the house (both via back link and browser Back)
  await page.locator('.v7-toc-line-btn').first().click();
  await page.waitForSelector('.v7-excerpt-full-link');
  await Promise.all([
    page.waitForURL((u) => u.pathname !== '/'),
    page.click('.v7-excerpt-full-link'),
  ]);
  await page.waitForSelector('#house-lamp-btn');
  await page.click('#house-lamp-btn');
  assert.equal(await page.getAttribute('html', 'data-house-lamp'), 'light');
  await page.goBack({ waitUntil: 'load' });
  await page.waitForSelector('#house-lamp-btn');
  assert.equal(await page.getAttribute('html', 'data-house-lamp'), 'light', 'Turning lamp up on page restores day in the house on Back');
  assert.equal(await page.getAttribute('#house-lamp-btn', 'aria-pressed'), 'false');

  // 3. Without JavaScript, house lamp button stays hidden
  const noJsCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
  try {
    const noJsPage = await noJsCtx.newPage();
    await noJsPage.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded' });
    assert.equal(await noJsPage.locator('#house-lamp-btn').isVisible(), false, 'House lamp button must stay hidden without JS');
  } finally {
    await noJsCtx.close();
  }

  assert.deepEqual(errors, []);
});
