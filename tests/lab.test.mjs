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

test('built _site has isolated /lab/1..4 prototypes with zero leakage onto live homepage', async (t) => {
  // CI runs tests before the production build. Keep this build isolated.
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lab-build-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  for (const name of ['src', 'lib', 'content', 'eleventy.config.js', 'package.json']) {
    await fs.cp(name, path.join(dir, name), { recursive: true });
  }
  await fs.symlink(path.resolve('node_modules'), path.join(dir, 'node_modules'), 'dir');
  execFileSync(process.execPath, [path.resolve('node_modules/@11ty/eleventy/cmd.cjs')], { cwd: dir });
  const siteDir = path.join(dir, '_site');
  const homeHtml = await fs.readFile(path.join(siteDir, 'index.html'), 'utf8');
  assert.ok(!homeHtml.includes('/assets/lab/'), 'Live homepage must not load lab assets');

  const catalogJson = JSON.parse(await fs.readFile(path.join(siteDir, 'lab/catalog.json'), 'utf8'));
  assert.equal(catalogJson.prototypes.length, 4);

  const expectedBundles = {
    1: 'p1-archipelago',
    2: 'p2-game',
    3: 'p3-workbench',
    4: 'p4-constellation',
  };

  for (const num of [1, 2, 3, 4]) {
    const html = await fs.readFile(path.join(siteDir, `lab/${num}/index.html`), 'utf8');
    const $ = load(html);
    assert.equal($('h1').length, 1, `/lab/${num}/ must have exactly one h1`);
    assert.equal($('meta[name="robots"]').attr('content'), 'noindex, nofollow');
    assert.ok(html.includes(`/assets/lab/${expectedBundles[num]}.js`));
    assert.ok(html.includes(`/assets/lab/${expectedBundles[num]}.css`));
    assert.ok(!html.includes('/assets/portfolio.js'), `/lab/${num}/ should stay isolated from live site JS`);

    for (const [otherNum, otherBundle] of Object.entries(expectedBundles)) {
      if (Number(otherNum) !== num) {
        assert.ok(!html.includes(otherBundle), `/lab/${num}/ must not load ${otherBundle}`);
      }
    }
    if (num === 1) {
      assert.match($('meta[name="viewport"]').attr('content'), /viewport-fit=cover/);
      assert.equal($('.p1-world canvas').length, 1);
      assert.equal($('.p1-skip').attr('href'), '#p1-text-fallback');
      assert.equal($('dialog #p1-dossier').length, 1);
      const links = new Set($('#p1-text-fallback a').map((_, a) => $(a).attr('href')).get());
      for (const item of catalogJson.items) assert.ok(links.has(item.primaryLink.url), item.id);
    }
    assert.ok($('.lab-brief-card').length === 1, `/lab/${num}/ must include prototype brief`);
  }

  // Verify /lab/house/ maps every catalog item, has 3 rooms + >=6 secrets, and stays isolated
  const houseHtml = await fs.readFile(path.join(siteDir, 'lab/house/index.html'), 'utf8');
  const $h = load(houseHtml);
  assert.equal($h('h1').length, 1, '/lab/house/ must have exactly one h1');
  assert.equal($h('meta[name="robots"]').attr('content'), 'noindex, nofollow');
  assert.match($h('meta[name="viewport"]').attr('content'), /viewport-fit=cover/);
  assert.equal($h('.house-stage canvas#house-canvas').length, 1);
  assert.equal($h('dialog').length, 0, '/lab/house/ must use continuous in-world transitions with zero modal dialog popups');
  assert.equal($h('.house-diegetic-sheet, .house-panel-bar').length, 0, '/lab/house/ v5 must have zero overlay reading sheets or panel bars');
  assert.equal($h('.house-placeholder-box').length, 0, '/lab/house/ v6 must have zero visible placeholder banners in UI');
  assert.equal($h('#house-inworld-stage #house-medium-mount').length, 1);
  assert.equal($h('#house-collection #house-collection-mount').length, 1);
  assert.equal($h('.house-skip').attr('href'), '#house-text-fallback');
  assert.ok(houseHtml.includes('/assets/lab/house.js'));
  assert.ok(houseHtml.includes('/assets/lab/house.css'));
  assert.ok(!houseHtml.includes('/assets/portfolio.js'));

  const houseData = JSON.parse(await fs.readFile(path.join(siteDir, 'lab/house-data.json'), 'utf8'));
  assert.deepEqual(houseData.rooms.map((r) => r.id), ['study', 'sports', 'fun']);
  assert.ok(houseData.secrets.length >= 6, 'House must have at least 6 hidden secrets');
  const secretIds = new Set(houseData.secrets.map((s) => s.id));
  assert.ok(secretIds.has('secret-photo-album'));
  assert.ok(secretIds.has('secret-time-machine'));
  assert.ok(houseData.photoPlaceholders.some((p) => !p.isGap && p.src), 'Photo album must include real repo images');
  assert.ok(houseData.photoPlaceholders.some((p) => p.isGap === true), 'Unfilled photo album slots must be marked isGap: true in data');
  assert.ok(houseData.bookPlaceholders.some((b) => !b.isGap && b.title?.en), 'Secret bookshelf must include real mined books');
  assert.ok(houseData.bookPlaceholders.some((b) => b.isGap === true), 'Unfilled personal book list must be marked isGap: true in data');
  assert.ok(houseData.races.every((r) => r.isGap === true && r.gaps), 'Race split/story gaps must be marked in data');
  assert.ok(!houseData.capsules.some((c) => c.url === '/reports/evaluation-and-information-access/'), 'Draft report link must not appear in gashapon capsules');
  for (const uiFile of ['lab/house/index.html', 'assets/lab/house-panels.js', 'assets/lab/house-media-devices.js', 'assets/lab/house-media-tactile.js']) {
    const txt = await fs.readFile(path.join(siteDir, uiFile), 'utf8');
    assert.equal(/\[PLACEHOLDER\]/i.test(txt), false, `Visible [PLACEHOLDER] UI label forbidden in ${uiFile}`);
  }
  for (const entry of [...houseData.objects, ...houseData.secrets]) {
    assert.ok(
      entry.medium && entry.container && entry.surface && entry.returnLabel?.en && entry.clueLabel?.en && entry.clueLabel?.zh && entry.verb?.en,
      `Missing medium/container metadata on ${entry.id}`
    );
  }

  // Strictly forbid emoji codepoints anywhere in /lab/house/ HTML, data JSON, CSS, or JS modules
  const emojiRe = /\p{Emoji_Presentation}|\uFE0F|[\u{1F1E6}-\u{1FAFF}]/u;
  const houseFilesToScan = [
    path.join(siteDir, 'lab/house/index.html'),
    path.join(siteDir, 'lab/house-data.json'),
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
  ];
  for (const fp of houseFilesToScan) {
    const content = await fs.readFile(fp, 'utf8');
    assert.equal(emojiRe.test(content), false, `Emoji codepoint forbidden in ${path.relative(siteDir, fp)}`);
  }

  const mappedCatalogIds = new Set(houseData.objects.map((o) => o.catalogId));
  const fallbackLinks = new Set($h('#house-text-fallback a').map((_, a) => $h(a).attr('href')).get());
  for (const item of catalogJson.items) {
    assert.ok(mappedCatalogIds.has(item.id), `/lab/house/ must map catalog item ${item.id}`);
    assert.ok(fallbackLinks.has(item.primaryLink.url), `/lab/house/ text directory must link ${item.id}`);
  }
});
