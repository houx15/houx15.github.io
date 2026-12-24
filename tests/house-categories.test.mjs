import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadContent } from '../lib/content.mjs';
import buildLabHouseV7 from '../src/_data/labHouseV7.js';
import { wrapTextLines, paginateFullSentences } from '../src/assets/lab/v7/text-layout.js';

const ROOT = path.resolve('.');

test('every published article, note, paper, and project belongs to exactly one category object (zero duplicates, drafts excluded)', async () => {
  const [entries, papersRaw, house] = await Promise.all([
    loadContent(ROOT, { drafts: false }),
    fs.readFile(path.join(ROOT, 'src/_data/papers.json'), 'utf8'),
    buildLabHouseV7({ root: ROOT }),
  ]);
  const papers = JSON.parse(papersRaw);

  // Verify no Daily Nuts server/build content files remain; newspaper is a direct link to /today
  await assert.rejects(fs.access(path.join(ROOT, 'lib/daily-nuts.mjs')));
  await assert.rejects(fs.access(path.join(ROOT, 'src/_data/dailyNutsSnapshot.json')));
  const newsObj = house.stations.find((s) => s.id === 'study-newspapers');
  assert.ok(newsObj, 'Tea-table newspaper object must exist in Study');
  assert.equal(newsObj.href, 'https://dailynuts.houyx15.workers.dev/today');
  assert.equal(newsObj.art, undefined, 'Tea-table newspaper must not open an intermediate station view');
  assert.equal(house.dailyNuts, undefined, 'No Daily Nuts content payload on our site');

  // Scenery & closed AI team room must not appear as interactive stations or rooms
  const roomIds = house.rooms.map((r) => r.id);
  assert.deepEqual(roomIds, ['study', 'workshop', 'studio']);
  const stationIds = new Set(house.stations.map((s) => s.id));
  for (const sceneryId of ['study-hidden-diary', 'workshop-bench', 'studio-easel', 'factory-code', 'factory-schedule']) {
    assert.equal(stationIds.has(sceneryId), false, `${sceneryId} must be non-interactive scenery`);
  }

  // Build URL/ID sets per category object to verify 1-to-1 partition and zero cross-object duplication
  const expectedArticles = entries.filter((e) => (e.type === 'blog' || e.type === 'reports') && e.category !== 'personal');
  const expectedPersonal = entries.filter((e) => (e.type === 'blog' || e.type === 'reports') && e.category === 'personal');
  const expectedNotes = entries.filter((e) => e.type === 'notes');
  const expectedProjects = entries.filter((e) => e.type === 'projects');

  // 1A. Articles -> Writing Desk stack (all published non-personal blog + reports newest first; zero personal essays or personal-writing row)
  const articleRows = house.articlesStack.items;
  assert.equal(articleRows.some((a) => a.slug === 'personal-writing'), false, 'Personal writing archive link no longer lives in articlesStack');
  assert.equal(articleRows.some((a) => a.category === 'personal'), false, 'Personal essays must live in personalJournal, not articlesStack');

  assert.equal(articleRows.length, expectedArticles.length);
  const articleUrls = articleRows.map((a) => a.url.en);
  assert.equal(new Set(articleUrls).size, expectedArticles.length, 'No duplicate articles in stack');
  for (const e of expectedArticles) {
    assert.ok(articleUrls.includes(e.url), `Missing article ${e.url} in writing desk stack`);
  }

  // 1B. Personal writing -> Window-Bench Journal (strictly category === 'personal', newest first)
  const journalRows = house.personalJournal.items;
  assert.equal(journalRows.length, expectedPersonal.length);
  const personalUrls = journalRows.map((a) => a.url.en);
  assert.equal(new Set(personalUrls).size, expectedPersonal.length, 'No duplicate essays in personal journal');
  for (const e of expectedPersonal) {
    assert.ok(personalUrls.includes(e.url), `Missing personal essay ${e.url} in personal journal`);
  }
  // Verify descending date order on TOC
  for (let i = 1; i < articleRows.length; i++) {
    assert.ok(
      articleRows[i - 1].date >= articleRows[i].date,
      'Articles TOC must be sorted newest first'
    );
  }
  // Draft folders must never appear in production mode
  for (const draftSlug of ['ai-software-entry-level-evidence-revision', 'ai-software-work-evidence-draft']) {
    assert.equal(house.articlesStack.items.some((a) => a.slug === draftSlug), false, `Draft ${draftSlug} must not appear`);
  }

  // 2. Reading Notes -> Bookshelf (strictly 1 book per note in content/notes, zero blank/invented books)
  assert.equal(house.bookshelfBooks.length, expectedNotes.length);
  const noteUrls = house.bookshelfBooks.map((b) => b.url);
  assert.equal(new Set(noteUrls).size, expectedNotes.length);
  for (const n of expectedNotes) {
    assert.ok(noteUrls.includes(n.url), `Missing reading note ${n.url} on bookshelf`);
  }

  // 3. Research Papers -> Oak Cabinet (published in upper drawer, working in lower drawer)
  assert.equal(house.publishedPapers.length, papers.published.length);
  assert.equal(house.workingPapers.length, papers.working.length);
  assert.deepEqual(house.publishedPapers.map((p) => p.id), papers.published.map((p) => p.id));
  assert.deepEqual(house.workingPapers.map((p) => p.id), papers.working.map((p) => p.id));

  // 4. Projects -> Workshop Computer (all published projects, hardware included, nowhere else)
  assert.equal(house.projectsDirectory.items.length, expectedProjects.length);
  const projectUrls = house.projectsDirectory.items.map((p) => p.url);
  assert.equal(new Set(projectUrls).size, expectedProjects.length);
  for (const p of expectedProjects) {
    assert.ok(projectUrls.includes(p.url), `Missing project ${p.url} in workshop computer`);
  }
  const groupedCount = house.projectsDirectory.groups.reduce((acc, g) => acc + g.items.length, 0);
  assert.equal(groupedCount, expectedProjects.length, 'Every project must appear in exactly one computer group');

  // 5. Cross-category disjointness: no URL or slug appears in two different category objects
  const bucketUrlSets = [
    ['articles', new Set(articleUrls)],
    ['personal-journal', new Set(personalUrls)],
    ['notes', new Set(noteUrls)],
    ['projects', new Set(projectUrls)],
    ['news', new Set([house.dailyNutsUrl])],
    ['podcast', new Set([house.podcastDeck.podcastUrl])],
  ];
  for (let i = 0; i < bucketUrlSets.length; i++) {
    for (let j = i + 1; j < bucketUrlSets.length; j++) {
      const [nameA, setA] = bucketUrlSets[i];
      const [nameB, setB] = bucketUrlSets[j];
      for (const u of setA) {
        assert.equal(setB.has(u), false, `URL ${u} duplicated between ${nameA} and ${nameB}`);
      }
    }
  }

  // Verify Podcast, Sport, and Places do not embed blog/project URLs
  const podcastJson = JSON.stringify(house.podcastDeck);
  const sportJson = JSON.stringify(house.races);
  const placesJson = JSON.stringify(house.travelPins);
  for (const u of [...articleUrls, ...noteUrls, ...projectUrls]) {
    assert.equal(podcastJson.includes(u), false, `Podcast object must not repeat ${u}`);
    assert.equal(sportJson.includes(u), false, `Sport object must not repeat ${u}`);
    assert.equal(placesJson.includes(u), false, `Places object must not repeat ${u}`);
  }
});

test('adding a made-up article to content/blog adds one TOC line and zero scene objects', async (t) => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'house-cat-test-'));
  t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));

  for (const rel of ['content', 'src/_data']) {
    await fs.cp(path.join(ROOT, rel), path.join(tmpDir, rel), { recursive: true });
  }

  const before = await buildLabHouseV7({ root: tmpDir });
  const maxExistingYear = Math.max(
    2026,
    ...before.articlesStack.items
      .map((it) => Number(String(it.date || '').slice(0, 4)))
      .filter((yr) => Number.isFinite(yr) && yr > 0)
  );
  const syntheticDate = `${maxExistingYear + 1}-12-01`;

  const syntheticDir = path.join(tmpDir, 'content/blog/synthetic-quiet-order-check');
  await fs.mkdir(syntheticDir, { recursive: true });
  await fs.writeFile(
    path.join(syntheticDir, 'index.md'),
    [
      '---',
      'title: "Synthetic Category Order Verification Essay"',
      'summary: "A synthetic published article verifying dynamic table-of-contents insertion."',
      `date: "${syntheticDate}"`,
      'draft: false',
      'tags:',
      '  - Verification',
      '---',
      '',
      'Opening paragraph of the synthetic verification article confirming real text extraction onto the desk paper stack.',
      '',
      'Second paragraph with concrete body prose.',
      '',
    ].join('\n'),
    'utf8'
  );

  const after = await buildLabHouseV7({ root: tmpDir });

  assert.equal(after.rooms.length, before.rooms.length, 'Adding an article must not add a room');
  assert.equal(after.stations.length, before.stations.length, 'Adding an article must add zero scene objects');
  assert.equal(after.bookshelfBooks.length, before.bookshelfBooks.length, 'Bookshelf count must not change');
  assert.equal(after.projectsDirectory.items.length, before.projectsDirectory.items.length, 'Projects count must not change');
  assert.equal(after.articlesStack.items.length, before.articlesStack.items.length + 1, 'Articles stack must gain exactly one line');

  const topItem = after.articlesStack.items[0];
  assert.equal(topItem.slug, 'synthetic-quiet-order-check');
  assert.equal(topItem.title.en, 'Synthetic Category Order Verification Essay');
  assert.ok(topItem.opening.en[0].includes('Opening paragraph of the synthetic verification article'));
});

test('every article opening preserves author verse line breaks and never stops mid-word', async () => {
  const house = await buildLabHouseV7({ root: ROOT });
  const poem = house.personalJournal.items.find((a) => a.slug === 'this-is-how-i-learn-about-time');
  assert.ok(poem, 'Poem personal essay must exist in personalJournal');
  assert.ok(
    poem.opening.en[0].includes('then I write\nWrite in a way'),
    'Poem opening must preserve author <br> verse line breaks'
  );

  for (const art of [...house.articlesStack.items, ...house.personalJournal.items]) {
    if (art.directUrl) continue;
    for (const lang of ['en', 'zh']) {
      const paras = art.opening[lang];
      assert.ok(Array.isArray(paras) && paras.length > 0, `${art.slug} (${lang}) must have non-empty opening`);
      for (const p of paras) {
        assert.equal(/[A-Za-z]\.\.\.$|[A-Za-z]…$/.test(p), false, `${art.slug} (${lang}) opening must never stop mid-word: ${p}`);
      }
    }
  }
});

test('canvas reading-note text wrapper obeys Chinese kinsoku rules (no line starts with closing mark or ends with opening mark)', async () => {
  const house = await buildLabHouseV7({ root: ROOT });
  const mockCtx = {
    measureText(str) {
      let w = 0;
      for (const ch of Array.from(str)) {
        w += ch.charCodeAt(0) > 0x02ff ? 12 : 6.4;
      }
      return { width: w };
    },
  };

  const forbiddenStartRe = /^[，。、；：！？）》」』】”’〉》〕〗〙〛—…·,.;:!?)\]}%‰℃°]/;
  const forbiddenEndRe = /[（《「『【“‘〈《〔〖〘〚(\[{]$/;

  const samples = [
    '哪些工作可以并行，哪些必须等待前置结果。“生成性建模”（generative modeling），以及《涌现FM》：测试！',
  ];
  for (const book of house.bookshelfBooks) {
    for (const pg of book.pages) {
      if (pg.body?.zh) samples.push(pg.body.zh);
      if (pg.heading?.zh) samples.push(pg.heading.zh);
    }
  }

  for (const txt of samples) {
    for (let maxW = 120; maxW <= 340; maxW += 7) {
      const lines = wrapTextLines(mockCtx, txt, maxW);
      for (const ln of lines) {
        assert.equal(forbiddenStartRe.test(ln), false, `Line started with forbidden punctuation at width=${maxW}: "${ln}"`);
        assert.equal(forbiddenEndRe.test(ln), false, `Line ended with opening punctuation at width=${maxW}: "${ln}"`);
      }
    }
  }
});

test('every research paper abstract leaf ends strictly at a full sentence without mid-word truncation and zero unverified status codes', async () => {
  const house = await buildLabHouseV7({ root: ROOT });
  const serialized = JSON.stringify(house);
  assert.equal(serialized.includes('待刊'), false, 'House data must never contain 待刊');
  assert.equal(serialized.includes('WP-0'), false, 'House data must never contain WP-0');
  assert.equal(serialized.includes('hosted on Xiaoyuzhou'), false, 'English podcast must not repeat Xiaoyuzhou above Listen link');

  for (const paper of [...house.publishedPapers, ...house.workingPapers]) {
    assert.equal(paper.tabCode, undefined, `${paper.id} must not carry tabCode`);
    assert.equal(paper.tabCodeZh, undefined, `${paper.id} must not carry tabCodeZh`);
    for (const lang of ['en', 'zh']) {
      const full = (paper.abstract || paper.note)[lang];
      if (!full || !full.trim()) continue;
      for (const budget of [200, 310, 390, 520]) {
        const leaves = paginateFullSentences(full, budget);
        assert.ok(leaves.length >= 1);
        for (const leaf of leaves) {
          assert.equal(/…$|\.\.\.$/.test(leaf), false, `${paper.id} (${lang}) leaf must not end with ellipsis truncation: "${leaf}"`);
          assert.equal(/[。！？.!?]["'”’）)\]]?$/.test(leaf.trim()), true, `${paper.id} (${lang}) leaf must end at a full sentence: "${leaf}"`);
        }
      }
    }
  }
});
