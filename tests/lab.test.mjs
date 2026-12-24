import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { load } from 'cheerio';
import buildLabCatalog from '../src/_data/labCatalog.js';

test('labCatalog excludes drafts and exposes Selected, Latest, and 4 prototype briefs', async () => {
  const catalog = await buildLabCatalog();
  assert.equal(catalog.prototypes.length, 4);
  assert.ok(catalog.items.length >= 16);
  assert.ok(catalog.selectedItems.length >= 5);
  assert.ok(catalog.latestItems.length >= 5);

  const ids = new Set(catalog.items.map((item) => item.id));
  assert.ok(!ids.has('ai-attitudes'));
  assert.ok(!ids.has('ssdata-agent'));
  assert.ok(!ids.has('evaluation-and-information-access'));
  assert.ok(ids.has('mind-imprint'));
  assert.ok(ids.has('opinion-structures'));
  assert.ok(ids.has('dailynuts'));
  assert.ok(ids.has('lingloom'));
  assert.ok(ids.has('llm-as-reviewer'));

  for (const proto of catalog.prototypes) {
    assert.ok(proto.concept.en && proto.concept.zh);
    assert.ok(proto.whyFits.en && proto.whyFits.zh);
    assert.ok(proto.makeItReal.effort.en && proto.makeItReal.upkeep.en);
    assert.ok(proto.makeItReal.risks.en && proto.makeItReal.fallback.en);
  }
});

test('launched category-ordered House homepage at / and /zh/ includes SEO, accessible fallback, Daily Nuts link, and zero emoji', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lab-build-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  for (const name of ['src', 'lib', 'content', 'eleventy.config.js', 'package.json']) {
    await fs.cp(name, path.join(dir, name), { recursive: true });
  }
  await fs.symlink(path.resolve('node_modules'), path.join(dir, 'node_modules'), 'dir');
  execFileSync(process.execPath, [path.resolve('node_modules/@11ty/eleventy/cmd.cjs')], { cwd: dir });
  const siteDir = path.join(dir, '_site');

  // Content pages outside the homepage stay isolated from house assets
  const aboutHtml = await fs.readFile(path.join(siteDir, 'about/index.html'), 'utf8');
  assert.ok(!aboutHtml.includes('/assets/lab/v7/house-v7.js'), 'About page must not load house JS');

  // Standalone classic view stays intact at /classic/ and /zh/classic/
  await fs.access(path.join(siteDir, 'classic/index.html'));
  await fs.access(path.join(siteDir, 'zh/classic/index.html'));
  await fs.access(path.join(siteDir, 'assets/house-social.jpg'));

  const houseV7Data = JSON.parse(await fs.readFile(path.join(siteDir, 'lab/house-v7-data.json'), 'utf8'));

  // Verify live root homepage (/ and /zh/) runs the category-ordered painted house
  for (const [relPath, expectedLang, expectedSwitchHref] of [
    ['index.html', 'en', '/zh/'],
    ['zh/index.html', 'zh-CN', '/'],
  ]) {
    const html = await fs.readFile(path.join(siteDir, relPath), 'utf8');
    const $h = load(html);
    assert.equal($h('html').attr('lang'), expectedLang);
    assert.equal($h('h1').length, 1, `${relPath} must have exactly one h1`);
    assert.equal($h('meta[name="robots"]').length, 0, `${relPath} must be indexable in production`);
    assert.equal($h('meta[property="og:image"]').attr('content'), 'https://houx15.github.io/assets/house-social.jpg');
    assert.equal($h('meta[name="twitter:card"]').attr('content'), 'summary_large_image');
    assert.match($h('meta[name="viewport"]').attr('content'), /viewport-fit=cover/);
    assert.equal($h('.v7-stage canvas#v7-canvas').length, 1);
    assert.equal($h('#v7-scroll-viewport #v7-scene-track').length, 1);
    assert.equal($h('dialog').length, 0, `${relPath} must have zero modal dialog popups`);
    assert.equal($h('.house-skip').attr('href'), '#classic-view');
    assert.equal($h('#language-switch').attr('href'), expectedSwitchHref);
    assert.equal($h('#v7-sound-btn').attr('aria-pressed'), 'false');
    assert.equal($h('#classic-view .site-header nav a').length, 5);
    assert.ok(html.includes('https://dailynuts.houyx15.workers.dev/today'), `${relPath} must link Daily Nuts /today`);
  }

  // Verify /lab/1..4 and /lab/house/ remain accessible with noindex
  const expectedBundles = {
    1: 'p1-archipelago',
    2: 'p2-game',
    3: 'p3-workbench',
    4: 'p4-constellation',
  };
  for (const num of [1, 2, 3, 4]) {
    const html = await fs.readFile(path.join(siteDir, `lab/${num}/index.html`), 'utf8');
    const $ = load(html);
    assert.equal($('h1').length, 1);
    assert.equal($('meta[name="robots"]').attr('content'), 'noindex, nofollow');
    assert.ok(html.includes(`/assets/lab/${expectedBundles[num]}.js`));
  }

  const labHouseHtml = await fs.readFile(path.join(siteDir, 'lab/house/index.html'), 'utf8');
  const $v7 = load(labHouseHtml);
  assert.equal($v7('meta[name="robots"]').attr('content'), 'noindex, nofollow');
  assert.equal($v7('h1').length, 1);
  assert.equal($v7('canvas#v7-canvas').length, 1);
  assert.equal($v7('dialog').length, 0);

  assert.equal(houseV7Data.floorplanArt, '/assets/lab/v7/art/floorplan-v7.webp');
  await fs.access(path.join(siteDir, 'assets/lab/v7/art/floorplan-v7.webp'));
  await fs.access(path.join(siteDir, 'assets/lab/v7/art/study-v7.webp'));
  await fs.access(path.join(siteDir, 'assets/lab/v7/art/station-articles-desk.webp'));
  await fs.access(path.join(siteDir, 'assets/lab/v7/art/station-badge.webp'));
  await fs.access(path.join(siteDir, 'assets/lab/v7/art/station-badge-square.webp'));
  await fs.access(path.join(siteDir, 'assets/lab/v7/art/station-badge-portrait.webp'));
  await fs.access(path.join(siteDir, 'assets/lab/v7/art/station-papers-lower.webp'));
  assert.deepEqual(houseV7Data.rooms.map((r) => r.id), ['study', 'workshop', 'studio']);

  for (const rm of houseV7Data.rooms) {
    assert.ok(rm.floorplanBox?.w > 0 && rm.floorplanBox?.h > 0, `Room ${rm.id} must define floorplanBox`);
    assert.ok(rm.floorplanPlate?.text?.en && rm.floorplanPlate?.text?.zh, `Room ${rm.id} must define floorplanPlate`);
    assert.ok(rm.doors.length >= 2, `Room ${rm.id} must have connecting doors`);
    for (const door of rm.doors) {
      assert.ok(door.plate?.text?.en && door.plate?.text?.zh, `Door ${door.id} must have a physical room plate`);
      assert.ok(typeof door.leaf?.x0 === 'number' && typeof door.leaf?.x1 === 'number' && door.leaf?.hinge);
    }
  }

  // Every interactive station except the direct-link tea-table newspaper must have unique artwork and a physical plate
  const openableStudyStations = houseV7Data.stations.filter((s) => s.room === 'study' && !s.href);
  assert.equal(new Set(openableStudyStations.map((s) => s.art)).size, openableStudyStations.length);
  for (const st of houseV7Data.stations) {
    if (st.id === 'study-newspapers') {
      assert.equal(st.href, 'https://dailynuts.houyx15.workers.dev/today');
    } else {
      assert.ok(st.plate?.text?.en && st.plate?.text?.zh, `Station ${st.id} must carry a physical category plate`);
    }
  }

  const [papersJson, sportsJson, placesJson] = await Promise.all([
    fs.readFile(path.join(dir, 'src/_data/papers.json'), 'utf8').then(JSON.parse),
    fs.readFile(path.join(dir, 'src/_data/sports.json'), 'utf8').then(JSON.parse),
    fs.readFile(path.join(dir, 'src/_data/places.json'), 'utf8').then(JSON.parse),
  ]);

  assert.equal(houseV7Data.publishedPapers.length, papersJson.published.length);
  assert.equal(houseV7Data.workingPapers.length, papersJson.working.length);
  assert.equal(houseV7Data.races.length, sportsJson.length);
  assert.ok(houseV7Data.races.filter((r) => r.isTriathlon).length >= 1);
  const placesCardsCount = Array.isArray(placesJson) ? placesJson.length : placesJson.cards.length;
  assert.ok(houseV7Data.travelPins.length >= placesCardsCount);

  // Forbid invented facts, internal authoring notes, and emoji codepoints in House UI code, styles, and room/station plates
  const emojiRe = /\p{Emoji_Presentation}|\uFE0F|[\u{1F1E6}-\u{1FAFF}]/u;
  const uiMetadataJson = JSON.stringify({
    rooms: houseV7Data.rooms,
    stations: houseV7Data.stations,
    podcastDeck: houseV7Data.podcastDeck,
  });
  assert.equal(emojiRe.test(uiMetadataJson), false, 'Emoji codepoint forbidden in room/station UI metadata');

  const uiSourceAndAssetFiles = [
    path.join(dir, 'src/index.njk'),
    path.join(siteDir, 'assets/lab/v7/house-v7.css'),
    path.join(siteDir, 'assets/lab/v7/house-v7.js'),
    path.join(siteDir, 'assets/lab/v7/sfx.js'),
    path.join(siteDir, 'assets/lab/v7/china-provinces-geo.js'),
    path.join(siteDir, 'assets/lab/v7/globe-portal.js'),
    path.join(siteDir, 'assets/lab/v7/mountain-portal.js'),
    path.join(siteDir, 'assets/lab/v7/stations-study-workshop.js'),
    path.join(siteDir, 'assets/lab/v7/stations-studio-factory.js'),
    path.join(siteDir, 'assets/lab/v7/text-layout.js'),
    path.join(siteDir, 'assets/lab/v7/house-reader.css'),
    path.join(siteDir, 'assets/lab/v7/house-reader.js'),
  ];
  for (const vp of uiSourceAndAssetFiles) {
    const txt = await fs.readFile(vp, 'utf8');
    assert.equal(emojiRe.test(txt), false, `Emoji codepoint forbidden in ${path.basename(vp)}`);
  }

  const v7Files = [
    path.join(siteDir, 'index.html'),
    path.join(siteDir, 'zh/index.html'),
    path.join(siteDir, 'lab/house/index.html'),
    path.join(siteDir, 'lab/house-v7-data.json'),
    path.join(siteDir, 'assets/lab/v7/house-v7.css'),
    path.join(siteDir, 'assets/lab/v7/house-v7.js'),
    path.join(siteDir, 'assets/lab/v7/sfx.js'),
    path.join(siteDir, 'assets/lab/v7/china-provinces-geo.js'),
    path.join(siteDir, 'assets/lab/v7/globe-portal.js'),
    path.join(siteDir, 'assets/lab/v7/mountain-portal.js'),
    path.join(siteDir, 'assets/lab/v7/stations-study-workshop.js'),
    path.join(siteDir, 'assets/lab/v7/stations-studio-factory.js'),
    path.join(siteDir, 'assets/lab/v7/text-layout.js'),
    path.join(siteDir, 'assets/lab/v7/house-reader.css'),
    path.join(siteDir, 'assets/lab/v7/house-reader.js'),
  ];
  for (const vp of v7Files) {
    const txt = await fs.readFile(vp, 'utf8');
    assert.equal(/Beijing Changping|北京昌平|gray-sea\.webp|02:08\.6|Host intro \(monkey\)|Human 6 · Agent 7|✓/i.test(txt), false);
    if (!vp.endsWith('house-v7-data.json') && !vp.endsWith('.css')) {
      assert.equal(/sports\.json|papers\.json|owner checklist|Owner Supply|Owner Gap|awaiting owner|awaiting author|draft:\s*true|待作者/i.test(txt), false);
    }
  }
});
