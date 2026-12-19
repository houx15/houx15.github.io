import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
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

test('built _site has isolated /lab/1..4 prototypes with zero leakage onto live homepage', async () => {
  const siteDir = path.resolve('_site');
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
    assert.ok($('.lab-brief-card').length === 1, `/lab/${num}/ must include prototype brief`);
  }
});
