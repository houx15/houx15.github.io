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

test('launched House homepage at / and /zh/ includes SEO, classic overview, hidden data gaps, and zero emoji', async (t) => {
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
  assert.ok(!aboutHtml.includes('/assets/lab/house.js'), 'About page must not load house JS');

  // Standalone classic view exists at /classic/ and /zh/classic/
  await fs.access(path.join(siteDir, 'classic/index.html'));
  await fs.access(path.join(siteDir, 'zh/classic/index.html'));
  await fs.access(path.join(siteDir, 'assets/house-social.jpg'));

  const catalogJson = JSON.parse(await fs.readFile(path.join(siteDir, 'lab/catalog.json'), 'utf8'));
  const houseData = JSON.parse(await fs.readFile(path.join(siteDir, 'lab/house-data.json'), 'utf8'));

  // Verify live root homepage (/ and /zh/)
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
    assert.equal($h('.house-stage canvas#house-canvas').length, 1);
    assert.equal($h('dialog').length, 0, `${relPath} must have zero modal dialog popups`);
    assert.equal($h('.house-diegetic-sheet, .house-panel-bar, .house-placeholder-box').length, 0);
    assert.equal($h('#house-inworld-stage #house-medium-mount').length, 1);
    assert.equal($h('#house-collection #house-collection-mount').length, 1);
    assert.equal($h('.house-skip').attr('href'), '#classic-view');
    assert.equal($h('#language-switch').attr('href'), expectedSwitchHref);
    assert.equal($h('#classic-view .site-header nav a').length, 5);

    const fallbackLinks = new Set($h('#classic-view a').map((_, a) => $h(a).attr('href')).get());
    for (const item of catalogJson.items) {
      assert.ok(fallbackLinks.has(item.primaryLink.url), `${relPath} classic view must link ${item.id}`);
    }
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
  assert.equal($v7('dialog').length, 0, '/lab/house/ v7 must have zero modal dialogs');
  assert.equal($v7('.house-dock, .house-tuanzi-bubble, #house-bubble-avatar').length, 0, '/lab/house/ v7 must have zero bottom bar or bun mascot');
  assert.equal($v7('#v7-sound-btn').attr('aria-pressed'), 'false', '/lab/house/ v7 sound must be muted by default');
  assert.ok(labHouseHtml.includes('/assets/lab/v7/house-v7.js'));
  assert.ok(labHouseHtml.includes('/assets/lab/v7/house-v7.css'));

  const v7FallbackLinks = new Set($v7('#house-text-fallback a').map((_, a) => $v7(a).attr('href')).get());
  for (const item of catalogJson.items) {
    assert.ok(v7FallbackLinks.has(item.primaryLink.url), `/lab/house/ v7 text fallback must link ${item.id}`);
  }

  // Root homepage must remain untouched on v6 until owner approves switching root
  const rootIndexHtml = await fs.readFile(path.join(siteDir, 'index.html'), 'utf8');
  assert.equal(rootIndexHtml.includes('/assets/lab/v7/'), false, 'Launched root homepage must stay untouched while v7 lives on /lab/house/');

  const houseV7Data = JSON.parse(await fs.readFile(path.join(siteDir, 'lab/house-v7-data.json'), 'utf8'));
  assert.equal(houseV7Data.version, 7);
  assert.equal(houseV7Data.floorplanArt, '/assets/lab/v7/art/floorplan-v7.webp');
  await fs.access(path.join(siteDir, 'assets/lab/v7/art/floorplan-v7.webp'));
  await fs.access(path.join(siteDir, 'assets/lab/v7/art/station-papers-lower.webp'));
  assert.deepEqual(houseV7Data.rooms.map((r) => r.id), ['study', 'workshop', 'studio', 'factory']);
  for (const rm of houseV7Data.rooms) {
    assert.ok(rm.floorplanBox?.w > 0 && rm.floorplanBox?.h > 0, `Room ${rm.id} must define unified floorplanBox`);
    assert.ok(rm.doors.length >= 2, `Room ${rm.id} must have connecting interior/portal doors`);
    for (const door of rm.doors) {
      assert.ok(typeof door.leaf?.x0 === 'number' && typeof door.leaf?.x1 === 'number' && door.leaf?.hinge, `Door ${door.id} must define isometric hinged leaf coordinates`);
    }
  }
  // Every Study station must have its own 1-to-1 dedicated close-up illustration (no shared desk art)
  const studyStations = houseV7Data.stations.filter((s) => s.room === 'study');
  assert.equal(new Set(studyStations.map((s) => s.art)).size, studyStations.length, 'Every Study station must have unique artwork');
  const papersStation = studyStations.find((s) => s.id === 'study-papers-cabinet');
  assert.equal(papersStation?.artAlt, '/assets/lab/v7/art/station-papers-lower.webp', 'Papers cabinet must provide lower-open drawer artwork');
  assert.equal(studyStations.at(-1)?.id, 'study-hidden-diary', 'Secret diary must be last in Study station order');
  assert.equal(studyStations.at(-1)?.title.en, 'Window-Bench Wainscot Panel');
  for (const fsSt of houseV7Data.stations.filter((s) => s.room === 'factory')) {
    assert.equal(fsSt.art, '/assets/lab/v7/art/station-factory.webp', 'Factory stations must use dedicated factory scene');
  }
  // Sound button must not carry a mismatched aria-label that overrides visible text
  assert.equal($v7('#v7-sound-btn').attr('aria-label'), undefined);

  assert.equal(houseV7Data.publishedPapers.length, 5);
  assert.equal(houseV7Data.workingPapers.length, 5);
  assert.equal(houseV7Data.races.length, 9);
  assert.equal(houseV7Data.races.filter((r) => r.isTriathlon).length, 1, 'Only Caofeidian in sports.json is a triathlon');
  assert.equal(houseV7Data.travelPins.length, 12);
  assert.ok(houseV7Data.ownerSupplyChecklist.length >= 6);

  // Forbid invented races, gray-sea painting misattribution, invented podcast quotes, 6/7/3 schedule split, internal authoring notes, and checkmark dingbats in v7 visitor files
  const v7BundlePaths = [
    path.join(siteDir, 'lab/house/index.html'),
    path.join(siteDir, 'lab/house-v7-data.json'),
    path.join(siteDir, 'assets/lab/v7/house-v7.js'),
    path.join(siteDir, 'assets/lab/v7/mountain-portal.js'),
    path.join(siteDir, 'assets/lab/v7/globe-portal.js'),
    path.join(siteDir, 'assets/lab/v7/stations-study-workshop.js'),
    path.join(siteDir, 'assets/lab/v7/stations-studio-factory.js'),
  ];
  for (const vp of v7BundlePaths) {
    const vtxt = await fs.readFile(vp, 'utf8');
    assert.equal(/Beijing Changping|北京昌平|gray-sea\.webp|02:08\.6|Host intro \(monkey\)|Human 6 · Agent 7|✓/i.test(vtxt), false, `Forbidden non-source fact or dingbat in ${path.relative(siteDir, vp)}`);
    if (!vp.endsWith('house-v7-data.json')) {
      assert.equal(/sports\.json|papers\.json|owner checklist|Owner Supply|Owner Gap|awaiting owner|awaiting author|draft:\s*true|待作者/i.test(vtxt), false, `Forbidden internal/authoring note in visitor bundle ${path.relative(siteDir, vp)}`);
    }
    if (!vp.endsWith('house-v7-data.json') && !vp.endsWith('index.html')) {
      assert.equal(/Ninghai|Xiamen|Shenzhen/.test(vtxt), false, `Forbidden non-sports.json race in ${path.relative(siteDir, vp)}`);
    }
  }

  // Verify data gaps stay in data while UI renderers filter them out and never render broken/placeholder copy
  assert.deepEqual(houseData.rooms.map((r) => r.id), ['study', 'sports', 'fun']);
  assert.ok(houseData.secrets.length >= 6);
  assert.ok(houseData.photoPlaceholders.some((p) => !p.isGap && p.src));
  assert.ok(houseData.photoPlaceholders.some((p) => p.isGap === true));
  assert.ok(houseData.bookPlaceholders.some((b) => !b.isGap && b.title?.en));
  assert.ok(houseData.bookPlaceholders.some((b) => b.isGap === true));
  assert.ok(!houseData.capsules.some((c) => c.url === '/reports/evaluation-and-information-access/'));

  for (const entry of [...houseData.objects, ...houseData.secrets]) {
    assert.ok(
      entry.medium && entry.container && entry.surface && entry.returnLabel?.en && entry.clueLabel?.en && entry.clueLabel?.zh && entry.verb?.en,
      `Missing medium/container metadata on ${entry.id}`
    );
  }

  for (const uiFile of ['index.html', 'zh/index.html', 'lab/house/index.html', 'assets/lab/house-panels.js', 'assets/lab/house-media-devices.js', 'assets/lab/house-media-tactile.js']) {
    const txt = await fs.readFile(path.join(siteDir, uiFile), 'utf8');
    assert.equal(/\[PLACEHOLDER\]|Finish split: —|完赛分段时间：—|pending owner confirmation|公开边界待作者确认/i.test(txt), false, `Placeholder or gap leak forbidden in ${uiFile}`);
  }

  // Strictly forbid emoji codepoints anywhere in homepage or /lab/house/ files
  const emojiRe = /\p{Emoji_Presentation}|\uFE0F|[\u{1F1E6}-\u{1FAFF}]/u;
  const houseFilesToScan = [
    path.join(siteDir, 'index.html'),
    path.join(siteDir, 'zh/index.html'),
    path.join(siteDir, 'lab/house/index.html'),
    path.join(siteDir, 'lab/house-data.json'),
    path.join(siteDir, 'lab/catalog.json'),
    path.join(siteDir, 'assets/lab/house.css'),
    path.join(siteDir, 'assets/lab/house.js'),
    path.join(siteDir, 'assets/lab/house-panels.js'),
    path.join(siteDir, 'assets/lab/house-media-devices.js'),
    path.join(siteDir, 'assets/lab/house-media-tactile.js'),
    path.join(siteDir, 'assets/lab/house-renderer.js'),
    path.join(siteDir, 'assets/lab/house-icons.js'),
    path.join(siteDir, 'assets/lab/house-room-study.js'),
    path.join(siteDir, 'assets/lab/house-room-sports.js'),
    path.join(siteDir, 'assets/lab/house-room-fun.js'),
    path.join(siteDir, 'lab/house-v7-data.json'),
    path.join(siteDir, 'assets/lab/v7/house-v7.css'),
    path.join(siteDir, 'assets/lab/v7/house-v7.js'),
    path.join(siteDir, 'assets/lab/v7/sfx.js'),
    path.join(siteDir, 'assets/lab/v7/globe-portal.js'),
    path.join(siteDir, 'assets/lab/v7/mountain-portal.js'),
    path.join(siteDir, 'assets/lab/v7/stations-study-workshop.js'),
    path.join(siteDir, 'assets/lab/v7/stations-studio-factory.js'),
  ];
  for (const fp of houseFilesToScan) {
    const content = await fs.readFile(fp, 'utf8');
    assert.equal(emojiRe.test(content), false, `Emoji codepoint forbidden in ${path.relative(siteDir, fp)}`);
  }
});
