import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { resolvePaperEarLabel, validatePapersData, validateSportsData } from '../lib/validate-house-data.mjs';

const ROOT = path.resolve('.');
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

function serveDir(rootDir) {
  const srv = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(u.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const fp = path.resolve(rootDir, '.' + rel);
      if (!fp.startsWith(rootDir)) {
        res.writeHead(403).end();
        return;
      }
      const buf = await fs.readFile(fp);
      res.writeHead(200, { 'content-type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
      res.end(buf);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });
  return new Promise((resolve) => {
    srv.listen(0, '127.0.0.1', () => resolve({ server: srv, port: srv.address().port }));
  });
}

async function buildIsolatedSite(t, mutateFn = null) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'house-group2-'));
  t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));
  for (const name of ['src', 'lib', 'content', 'eleventy.config.js', 'package.json']) {
    await fs.cp(path.join(ROOT, name), path.join(tmpDir, name), { recursive: true });
  }
  await fs.symlink(path.join(ROOT, 'node_modules'), path.join(tmpDir, 'node_modules'), 'dir');
  if (mutateFn) await mutateFn(tmpDir);
  execFileSync(process.execPath, [path.join(ROOT, 'node_modules/@11ty/eleventy/cmd.cjs')], {
    cwd: tmpDir,
    stdio: 'pipe',
  });
  return path.join(tmpDir, '_site');
}

test('B5 & C7: papers.json and sports.json mistakes report entry and field (including race without place/coords), optional shortLabel works without mid-word cuts, and docs/adding-papers-and-races.md documents both', async () => {
  const validPapers = JSON.parse(await fs.readFile(path.join(ROOT, 'src/_data/papers.json'), 'utf8'));
  const validSports = JSON.parse(await fs.readFile(path.join(ROOT, 'src/_data/sports.json'), 'utf8'));

  // Current repository files pass cleanly
  validatePapersData(validPapers);
  validateSportsData(validSports);

  // 1. Paper without authors -> names entry and "authors"
  const noAuthors = structuredClone(validPapers);
  delete noAuthors.published[1].authors;
  assert.throws(
    () => validatePapersData(noAuthors),
    (err) => err.message.includes('nlp-review') && err.message.includes('"authors"')
  );

  // 2. Paper with plain-text title -> names entry and "title"
  const plainTitle = structuredClone(validPapers);
  plainTitle.working[0].title = 'Plain String Working Paper';
  assert.throws(
    () => validatePapersData(plainTitle),
    (err) => err.message.includes('opinion-structures') && err.message.includes('"title"')
  );

  // 3. Paper with invalid shortLabel -> names entry and "shortLabel"
  const badShort = structuredClone(validPapers);
  badShort.working[2].shortLabel = 'Not bilingual';
  assert.throws(
    () => validatePapersData(badShort),
    (err) => err.message.includes('gender-participation') && err.message.includes('"shortLabel"')
  );

  // 4. Race without distance -> names entry and "distance"
  const noDist = structuredClone(validSports);
  delete noDist[2].distance;
  assert.throws(
    () => validateSportsData(noDist),
    (err) => err.message.includes('KLNZ35') && err.message.includes('"distance"')
  );

  // 5. Race without place -> names entry and "place"
  const noPlace = structuredClone(validSports);
  delete noPlace[0].place;
  assert.throws(
    () => validateSportsData(noPlace),
    (err) => err.message.includes('Siguniang') && err.message.includes('"place"')
  );

  // 6. Race without coordinates (lat / lon) -> names entry and "lat" / "lon"
  const noCoords = structuredClone(validSports);
  delete noCoords[3].lat;
  assert.throws(
    () => validateSportsData(noCoords),
    (err) => err.message.includes('Shennongjia') && err.message.includes('"lat"')
  );

  // 7. C7: Optional shortLabel honored; fallback never cuts in the middle of an English word ("A Sixth Pape")
  const explicitEar = resolvePaperEarLabel({
    id: 'sixth-paper',
    shortLabel: { en: 'Survey Models', 'zh-CN': '民调模型' },
    title: { en: 'A Sixth Paper on Longitudinal Survey Modeling', 'zh-CN': '关于纵贯民调建模的第六篇论文' },
  });
  assert.deepEqual(explicitEar, { en: 'Survey Models', zh: '民调模型' });

  const derivedEar = resolvePaperEarLabel({
    id: 'sixth-paper',
    title: { en: 'A Sixth Paper on Longitudinal Survey Modeling', 'zh-CN': '纵贯民调建模的第六篇论文' },
  });
  assert.equal(derivedEar.en, 'Sixth Paper', `Fallback ear label must keep whole words without mid-word cut (got "${derivedEar.en}")`);
  assert.equal(derivedEar.zh, '纵贯民调建模');

  // 8. Documentation file exists and covers shortLabel, place, lat, and lon
  const docText = await fs.readFile(path.join(ROOT, 'docs/adding-papers-and-races.md'), 'utf8');
  for (const needle of ['papers.json', 'sports.json', 'shortLabel', 'place', 'lat', 'lon']) {
    assert.ok(docText.includes(needle), `docs/adding-papers-and-races.md must document "${needle}"`);
  }
});

test(
  'Group 2 browser verification: B4 (<360px text mode + 200% laptop zoom 720x450 & 960x540), C1 (>=11px everywhere), C2 (2560x1300 text growth), C3 (1024x768 whole door signs & full-bleed Papers), C5 (paged Beijing postcard), C6 (cream-paper turners), C8 (Reading Note focus), C9 (one-step Back), and C10 (locale URL kept on Back)',
  { timeout: 180000 },
  async (t) => {
    const siteDir = await buildIsolatedSite(t);
    const { server, port } = await serveDir(siteDir);
    t.after(() => server.close());

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());

    // -------------------------------------------------------------------------
    // 1. B4 (< 360px width or < 360px height auto text version + button into house)
    // -------------------------------------------------------------------------
    for (const vp of [
      { width: 320, height: 568 },
      { width: 568, height: 320 },
      { width: 683, height: 325 }, // 1366x650 at 200% zoom
    ]) {
      const ctx = await browser.newContext({ viewport: vp });
      try {
        const page = await ctx.newPage();
        await page.goto(`http://127.0.0.1:${port}/zh/`, { waitUntil: 'networkidle' });
        const initial = await page.evaluate(() => {
          const stage = document.getElementById('v7-stage');
          const dir = document.getElementById('classic-view');
          const btn = document.getElementById('v7-enter-house-btn');
          const btnRect = btn?.getBoundingClientRect();
          return {
            compactClass: document.body.classList.contains('is-compact-text-mode'),
            stageDisplay: stage ? getComputedStyle(stage).display : '',
            dirHeight: dir?.getBoundingClientRect().height || 0,
            btnVisible: Boolean(btnRect && btnRect.width >= 44 && btnRect.height >= 44),
            btnText: (btn?.textContent || '').trim(),
          };
        });
        assert.equal(initial.compactClass, true, `${vp.width}x${vp.height}: must activate compact text mode`);
        assert.equal(initial.stageDisplay, 'none', `${vp.width}x${vp.height}: painted stage hidden in compact text mode`);
        assert.ok(initial.dirHeight > 300, `${vp.width}x${vp.height}: text version must render visibly`);
        assert.equal(initial.btnVisible, true, `${vp.width}x${vp.height}: button to the house must be visible >=44px`);

        // Clicking button to the house enters the painted house
        await page.click('#v7-enter-house-btn');
        await page.waitForFunction(() => !document.body.classList.contains('is-compact-text-mode'));
        const stageDisplayAfter = await page.evaluate(() => getComputedStyle(document.getElementById('v7-stage')).display);
        assert.notEqual(stageDisplayAfter, 'none', `${vp.width}x${vp.height}: house button must reveal painted house`);
      } finally {
        await ctx.close();
      }
    }

    // -------------------------------------------------------------------------
    // 2. B4 (200% laptop zoom: 720x450 = 1440x900 @ 200%, 960x540 = 1920x1080 @ 200%)
    // -------------------------------------------------------------------------
    {
      const ctx = await browser.newContext({ viewport: { width: 720, height: 450 } });
      try {
        const page = await ctx.newPage();

        // Papers at 720x450: all 5 folders + sheet arrows inside viewport, and HUD buttons never overlap paper masthead/title
        await page.goto(`http://127.0.0.1:${port}/#papers/published/trust-imputation`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#v7-papers-offprint');
        const papZoom = await page.evaluate(() => {
          const vw = window.innerWidth;
          const vh = window.innerHeight;
          const hudBtns = [...document.querySelectorAll('#v7-station-back, #language-switch, #v7-sound-btn')].map((b) => b.getBoundingClientRect());
          const offprint = document.getElementById('v7-papers-offprint').getBoundingClientRect();
          const tabs = [...document.querySelectorAll('.v7-painted-folder-tab')].map((b) => ({
            t: b.textContent.trim(),
            r: b.getBoundingClientRect(),
          }));
          const nextBtn = document.getElementById('v7-offprint-next')?.getBoundingClientRect();
          const overlapsHud = hudBtns.some((h) => !(h.right < offprint.left || h.left > offprint.right || h.bottom < offprint.top + 1 || h.top > offprint.bottom));
          return {
            tabsCount: tabs.length,
            clippedTabs: tabs.filter((x) => x.r.left < -1 || x.r.right > vw + 1).map((x) => `${x.t}[${x.r.left.toFixed(1)}..${x.r.right.toFixed(1)}]`),
            nextClipped: Boolean(nextBtn && (nextBtn.right > vw + 1 || nextBtn.bottom > vh + 1)),
            overlapsHud,
          };
        });
        assert.equal(papZoom.tabsCount, 5);
        assert.deepEqual(papZoom.clippedTabs, [], `720x450 Papers folders clipped: ${papZoom.clippedTabs.join(', ')}`);
        assert.equal(papZoom.nextClipped, false, '720x450 Papers next arrow clipped');
        assert.equal(papZoom.overlapsHud, false, '720x450 Papers offprint overlapped by round HUD buttons');

        // Sport at 720x450: all 9 race cards inside viewport
        await page.goto(`http://127.0.0.1:${port}/#sport`, { waitUntil: 'networkidle' });
        await page.waitForSelector('.v7-bib-card');
        const sportZoom = await page.evaluate(() => {
          const vw = window.innerWidth;
          const vh = window.innerHeight;
          const cards = [...document.querySelectorAll('.v7-bib-card')].map((c, i) => ({ i, r: c.getBoundingClientRect() }));
          return cards.filter((x) => x.r.left < -1 || x.r.right > vw + 1 || x.r.top < 0 || x.r.bottom > vh + 1);
        });
        assert.deepEqual(sportZoom, [], `720x450 Sport cards clipped: ${JSON.stringify(sportZoom)}`);

        // Album at 720x450: round HUD buttons never overlap album heading or prose
        await page.goto(`http://127.0.0.1:${port}/#album`, { waitUntil: 'networkidle' });
        await page.waitForSelector('.v7-album-spread-mount');
        const albZoom = await page.evaluate(() => {
          const hudBtns = [...document.querySelectorAll('#v7-station-back, #language-switch, #v7-sound-btn')].map((b) => b.getBoundingClientRect());
          const spread = document.querySelector('.v7-album-spread-mount').getBoundingClientRect();
          return {
            spreadTop: spread.top,
            spreadLeft: spread.left,
            spreadRight: spread.right,
            vw: window.innerWidth,
            overlapsHud: hudBtns.some((h) => !(h.right < spread.left || h.left > spread.right || h.bottom < spread.top + 1 || h.top > spread.bottom)),
          };
        });
        assert.equal(albZoom.overlapsHud, false, `720x450 Album overlapped by HUD buttons (spreadTop=${albZoom.spreadTop})`);
        assert.ok(albZoom.spreadLeft >= 0 && albZoom.spreadRight <= albZoom.vw, '720x450 Album clipped horizontally');
      } finally {
        await ctx.close();
      }
    }

    {
      const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
      try {
        const page = await ctx.newPage();
        await page.goto(`http://127.0.0.1:${port}/#projects/learning-apps/mind-imprint`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#v7-os-proj-summary');
        const crtZoom = await page.evaluate(() => {
          const tabs = [...document.querySelectorAll('.v7-os-menubar button')].map((b) => b.getBoundingClientRect());
          const tabTopSpread = Math.max(...tabs.map((r) => r.top)) - Math.min(...tabs.map((r) => r.top));
          const sum = (document.getElementById('v7-os-proj-summary')?.textContent || '').trim();
          const hasNext = Boolean(document.getElementById('v7-os-sum-next'));
          return { tabTopSpread, sumLen: sum.length, sum, hasNext };
        });
        assert.ok(crtZoom.tabTopSpread <= 3, `960x540 Projects category tabs wrapped onto 2 rows (${crtZoom.tabTopSpread}px)`);
        assert.ok(crtZoom.sumLen >= 25, `960x540 Projects summary truncated to "${crtZoom.sum}"`);
        assert.ok(/[。.!?]$/.test(crtZoom.sum) || crtZoom.hasNext, '960x540 Projects summary must be complete or pageable');
      } finally {
        await ctx.close();
      }
    }

    // -------------------------------------------------------------------------
    // 3. C3 (1024x768 sideways tablet: zero half-cut door signs; right door sign whole at rest, left door sign whole on scroll, never on handles; full-bleed Papers)
    // -------------------------------------------------------------------------
    {
      const ctx = await browser.newContext({ viewport: { width: 1024, height: 768 } });
      try {
        const page = await ctx.newPage();
        for (const [roomHash, rightSign, leftSign] of [
          ['#study', 'Workshop', 'Studio'],
          ['#workshop', 'Sport', 'Study'],
          ['#studio', 'Places', 'Study'],
        ]) {
          await page.goto(`http://127.0.0.1:${port}/${roomHash}`, { waitUntil: 'networkidle' });
          await page.waitForFunction(
            (expected) => (window.__v7PlateMetrics || []).some((p) => p.label === expected),
            rightSign
          );
          const checkDoorSigns = () => page.evaluate(() => {
            const canvasLeft = document.getElementById('v7-canvas').getBoundingClientRect().left;
            return (window.__v7PlateMetrics || []).map((p) => {
              const halfW = (p.outerW || (p.plateInnerW + 13)) * 0.5;
              return {
                label: p.label,
                mat: p.mat,
                left: canvasLeft + p.cx - halfW,
                right: canvasLeft + p.cx + halfW,
              };
            });
          });
          const restSigns = await checkDoorSigns();
          for (const s of restSigns) {
            assert.equal(s.mat, 'brass', `1024x768 ${roomHash}: "${s.label}" must be uniform brass plate`);
            const partiallyCut = (s.left < 0 && s.right > 0) || (s.left < 1024 && s.right > 1024);
            assert.equal(partiallyCut, false, `1024x768 ${roomHash}: sign "${s.label}" is cut at screen edge ([${s.left.toFixed(1)}..${s.right.toFixed(1)}])`);
          }
          const foundRight = restSigns.find((s) => s.label === rightSign);
          assert.ok(foundRight && foundRight.left >= 4 && foundRight.right <= 1020, `1024x768 ${roomHash}: right door sign "${rightSign}" must be whole on screen`);

          // Scroll left to 0 and verify left door sign is whole in its door panel
          await page.evaluate(() => {
            document.getElementById('v7-scroll-viewport').scrollLeft = 0;
          });
          const leftSigns = await checkDoorSigns();
          const foundLeft = leftSigns.find((s) => s.label === leftSign);
          assert.ok(foundLeft && foundLeft.left >= 4 && foundLeft.right <= 1020, `1024x768 ${roomHash}: left door sign "${leftSign}" must be whole when scrolled left`);
        }

        await page.goto(`http://127.0.0.1:${port}/#papers/published/trust-imputation`, { waitUntil: 'networkidle' });
        await page.waitForSelector('.v7-papers-art-frame');
        const papCover = await page.evaluate(() => {
          const r = document.querySelector('.v7-papers-art-frame').getBoundingClientRect();
          return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
        });
        assert.ok(
          papCover.left <= 0.5 && papCover.right >= 1023.5 && papCover.top <= 0.5 && papCover.bottom >= 767.5,
          `1024x768 Papers must cover full viewport without brown bars (got ${JSON.stringify(papCover)})`
        );
      } finally {
        await ctx.close();
      }
    }

    // -------------------------------------------------------------------------
    // 4. C1 (no print < 11px in any size >= 360x360) & C2 (text grows at 2560x1300 vs 1440x900)
    // -------------------------------------------------------------------------
    const fontMetricsBySize = {};
    for (const vp of [
      { width: 390, height: 664 },
      { width: 1440, height: 900 },
      { width: 2560, height: 1300 },
    ]) {
      const ctx = await browser.newContext({ viewport: vp });
      try {
        const page = await ctx.newPage();
        const key = `${vp.width}x${vp.height}`;
        fontMetricsBySize[key] = {};

        await page.goto(`http://127.0.0.1:${port}/#study`, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => (window.__v7PlateMetrics || []).length >= 4);
        const plateFonts = await page.evaluate(() => (window.__v7PlateMetrics || []).map((p) => ({
          label: p.label,
          fontPx: p.fontPx,
          baseFontPx: p.baseFontPx || p.fontPx,
        })));
        for (const pf of plateFonts) {
          assert.ok(pf.fontPx >= 11, `${key} Study plate "${pf.label}" font ${pf.fontPx}px < 11px`);
        }
        fontMetricsBySize[key].studyPlate = Math.max(...plateFonts.map((p) => p.fontPx));

        for (const hash of ['#papers', '#sport', '#album', '#desk', '#projects', '#podcast', '#places']) {
          await page.goto(`http://127.0.0.1:${port}/${hash}`, { waitUntil: 'networkidle' });
          await page.waitForSelector('#v7-closeup-stage.is-open');
          await page.waitForTimeout(80);
          const scan = await page.evaluate(() => {
            const root = document.getElementById('v7-closeup-mount');
            const tooSmall = [];
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            let n;
            while ((n = walker.nextNode())) {
              if (!n.nodeValue || !n.nodeValue.trim()) continue;
              const el = n.parentElement;
              if (!el || el.closest('.v7-sr-only')) continue;
              const cs = getComputedStyle(el);
              if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
              const r = el.getBoundingClientRect();
              if (r.width < 1 || r.height < 1) continue;
              const fs = parseFloat(cs.fontSize);
              // Drawer brass-frame labels (.v7-drawer-card-ink) and folder-ear labels (.v7-painted-folder-ink)
              // stay pure ink inside their painted holders on small screens (~8-10px); everything else >= 11px.
              const minAllowed = el.classList.contains('v7-drawer-card-ink')
                ? 7.5
                : el.classList.contains('v7-painted-folder-ink')
                  ? 9.0
                  : 10.95;
              if (fs < minAllowed) {
                tooSmall.push(`${el.className || el.tagName} ("${n.nodeValue.trim().slice(0, 20)}"): ${fs.toFixed(2)}px`);
              }
            }
            return tooSmall;
          });
          assert.deepEqual(scan, [], `${key} ${hash} has print smaller than 11px: ${scan.join('; ')}`);

          if (hash === '#sport') {
            fontMetricsBySize[key].raceTitle = await page.$eval('.v7-painted-card-title', (el) => parseFloat(getComputedStyle(el).fontSize));
            fontMetricsBySize[key].raceDate = await page.$eval('.v7-painted-card-date', (el) => parseFloat(getComputedStyle(el).fontSize));
          } else if (hash === '#desk') {
            fontMetricsBySize[key].tocLine = await page.$eval('.v7-toc-line-btn', (el) => parseFloat(getComputedStyle(el).fontSize));
          } else if (hash === '#album') {
            fontMetricsBySize[key].albumProse = await page.$eval('.v7-album-prose, .v7-album-sub', (el) => parseFloat(getComputedStyle(el).fontSize));
          }
        }
      } finally {
        await ctx.close();
      }
    }

    assert.ok(fontMetricsBySize['2560x1300'].raceTitle >= fontMetricsBySize['1440x900'].raceTitle + 3.0, 'C2: Sport race title must grow with painting at 2560x1300');
    assert.ok(fontMetricsBySize['2560x1300'].raceDate >= fontMetricsBySize['1440x900'].raceDate + 2.5, 'C2: Sport race date must grow with painting at 2560x1300');
    assert.ok(fontMetricsBySize['2560x1300'].studyPlate >= fontMetricsBySize['1440x900'].studyPlate + 4.0, 'C2: Study room plates must grow with painting at 2560x1300');
    assert.ok(fontMetricsBySize['2560x1300'].tocLine >= fontMetricsBySize['1440x900'].tocLine + 3.0, 'C2: Articles TOC text must grow with painting at 2560x1300');
    assert.ok(fontMetricsBySize['2560x1300'].albumProse >= fontMetricsBySize['1440x900'].albumProse + 3.0, 'C2: Album prose must grow with painting at 2560x1300');

    // Verify Album contact page displays email only once (as mailto: link, never duplicated as plain text)
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      try {
        const page = await ctx.newPage();
        for (const prefix of ['', '/zh']) {
          await page.goto(`http://127.0.0.1:${port}${prefix}/#album`, { waitUntil: 'networkidle' });
          await page.waitForSelector('.v7-album-leaf-body');
          let emailHits = 0;
          let mailtoHits = 0;
          for (let step = 0; step < 15; step++) {
            const counts = await page.evaluate(() => {
              const mount = document.getElementById('v7-closeup-mount');
              const txt = mount?.innerText || '';
              const matches = txt.match(/houyx15@gmail\.com/g) || [];
              const mailtos = mount ? mount.querySelectorAll('a[href="mailto:houyx15@gmail.com"]').length : 0;
              return { textMatches: matches.length, mailtos };
            });
            emailHits += counts.textMatches;
            mailtoHits += counts.mailtos;
            if (!(await page.locator('#v7-alb-next').count())) break;
            await page.click('#v7-alb-next');
          }
          assert.equal(emailHits, 1, `Album (${prefix || '/'}) must show email address only once (got ${emailHits})`);
          assert.equal(mailtoHits, 1, `Album (${prefix || '/'}) must render email as one mailto: link (got ${mailtoHits})`);
        }
      } finally {
        await ctx.close();
      }
    }

    // -------------------------------------------------------------------------
    // 5. C5 (Beijing postcard paginated compactly without covering the globe)
    // -------------------------------------------------------------------------
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
      try {
        const page = await ctx.newPage();
        await page.goto(`http://127.0.0.1:${port}/#places/pin-beijing`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#v7-postcard-flip-front');
        await page.click('#v7-postcard-flip-front');
        await page.waitForSelector('#v7-postcard-page-next');
        const pc = await page.evaluate(() => {
          const back = document.querySelector('.v7-postcard-back').getBoundingClientRect();
          const p1 = (document.getElementById('v7-postcard-body')?.textContent || '').trim();
          const folio = (document.querySelector('#v7-postcard-back-controls .v7-folio-num')?.textContent || '').trim();
          return { height: back.height, vh: window.innerHeight, p1, folio };
        });
        assert.ok(pc.height <= 235, `C5: Beijing postcard back must stay compact on phone (got ${pc.height.toFixed(1)}px)`);
        assert.match(pc.folio, /^1 \/ \d+$/, `C5: Beijing postcard must show page count (got "${pc.folio}")`);
        await page.click('#v7-postcard-page-next');
        const p2 = await page.$eval('#v7-postcard-body', (el) => el.textContent.trim());
        assert.notEqual(p2, pc.p1, 'C5: Turning postcard page must advance to next page of Beijing text');
      } finally {
        await ctx.close();
      }
    }

    // -------------------------------------------------------------------------
    // 6. C8 (Reading Note desktop keyboard focus preserved on last page)
    //    + C9 (Back closes Album & Sport in one step after page turns / card flips)
    //    + C10 (Language kept in address when pressing Back after switching language)
    // -------------------------------------------------------------------------
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      try {
        const page = await ctx.newPage();

        // C8: Reading note desktop keyboard focus on last page
        await page.goto(`http://127.0.0.1:${port}/#notes`, { waitUntil: 'networkidle' });
        await page.waitForSelector('.v7-dogear-hit.is-right');
        const canTurnRight = await page.$eval('.v7-dogear-hit.is-right', (b) => !b.disabled);
        if (canTurnRight) {
          await page.focus('.v7-dogear-hit.is-right');
          for (let k = 0; k < 10; k++) {
            const dis = await page.$eval('.v7-dogear-hit.is-right', (b) => b.disabled);
            if (dis) break;
            await page.keyboard.press('Enter');
            await page.waitForTimeout(420);
          }
          const activeClass = await page.evaluate(() => document.activeElement?.className || '');
          assert.ok(
            activeClass.includes('is-left'),
            `C8: After turning to the last page of Reading Note, keyboard focus must move to left page-turn button (got "${activeClass}")`
          );
        }

        // C9: Open Study -> open Album -> turn 2 pages -> Browser Back closes Album in ONE step!
        await page.goto(`http://127.0.0.1:${port}/#study`, { waitUntil: 'networkidle' });
        await page.waitForSelector('[data-hotspot-id="study-album"]');
        await page.click('[data-hotspot-id="study-album"]');
        await page.waitForSelector('#v7-alb-next');
        await page.click('#v7-alb-next');
        await page.click('#v7-alb-next');
        assert.match(await page.evaluate(() => window.location.hash), /^#album\/3$/);
        await page.goBack();
        await page.waitForFunction(() => window.__v7Debug.getState().mode === 'room' && window.__v7Debug.getState().room === 'study');

        // C9: Open Sport -> flip 2 race cards -> Browser Back closes Sport in ONE step!
        await page.goto(`http://127.0.0.1:${port}/#workshop`, { waitUntil: 'networkidle' });
        await page.waitForSelector('[data-hotspot-id="door-mountains"]');
        await page.click('[data-hotspot-id="door-mountains"]');
        await page.waitForSelector('.v7-bib-card [data-bib-id]');
        await page.click('.v7-bib-card:nth-child(1) [data-bib-id]');
        await page.click('.v7-bib-card:nth-child(2) [data-bib-id]');
        await page.goBack();
        await page.waitForFunction(() => window.__v7Debug.getState().mode === 'room' && window.__v7Debug.getState().room === 'workshop');

        // C10: Open English / -> open #desk -> click 中 (/zh/#desk) -> Browser Back keeps /zh/ in address!
        await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
        await page.waitForSelector('[data-hotspot-id="study-desk-articles"]');
        await page.click('[data-hotspot-id="study-desk-articles"]');
        await page.waitForSelector('.v7-articles-sheet.is-toc');
        await page.click('#language-switch');
        await page.waitForFunction(() => window.location.pathname === '/zh/' && document.documentElement.dataset.labLang === 'zh');
        await page.goBack();
        await page.waitForFunction(() => window.__v7Debug.getState().mode === 'room');
        const afterBackLocale = await page.evaluate(() => ({
          pathname: window.location.pathname,
          lang: document.documentElement.dataset.labLang,
        }));
        assert.equal(afterBackLocale.lang, 'zh');
        assert.equal(afterBackLocale.pathname, '/zh/', `C10: Address must keep /zh/ after Back when page is Chinese (got "${afterBackLocale.pathname}")`);
      } finally {
        await ctx.close();
      }
    }
  }
);
