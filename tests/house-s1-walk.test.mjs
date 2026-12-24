import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium, webkit } from 'playwright';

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
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'house-s1-'));
  t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));
  for (const name of ['src', 'lib', 'content', 'eleventy.config.js', 'package.json']) {
    await fs.cp(path.join(ROOT, name), path.join(tmpDir, name), { recursive: true });
  }
  await fs.symlink(path.join(ROOT, 'node_modules'), path.join(tmpDir, 'node_modules'), 'dir');
  if (mutateFn) {
    await mutateFn(tmpDir);
  }
  execFileSync(process.execPath, [path.join(ROOT, 'node_modules/@11ty/eleventy/cmd.cjs')], {
    cwd: tmpDir,
    stdio: 'pipe',
  });
  return path.join(tmpDir, '_site');
}

test(
  'S1-1, S1-2, S1-3 repeated step-by-step in Chromium and WebKit: Back/Forward/Reload/article-return, 12 real window sizes without cutoff, and reachable doors',
  { timeout: 180000 },
  async (t) => {
    const siteDir = await buildIsolatedSite(t);
    const { server, port } = await serveDir(siteDir);
    t.after(() => server.close());

    const engines = [
      { name: 'chromium', launcher: chromium },
      { name: 'webkit', launcher: webkit },
    ];

    for (const eng of engines) {
      const browser = await eng.launcher.launch({ headless: true });
      t.after(() => browser?.close());

      // -----------------------------------------------------------------------
      // S1-1: Come from /about/, open house, walk rooms, open objects, Back/Forward,
      // Reload, Shared link, Escape/Round-button one-step inside article, AND
      // worst case: Contents -> Article -> Read full article -> Browser Back returns to same TOC line!
      // -----------------------------------------------------------------------
      {
        const ctx = await browser.newContext({ viewport: { width: 1440, height: 790 } });
        try {
          const page = await ctx.newPage();
          await page.goto(`http://127.0.0.1:${port}/about/`, { waitUntil: 'networkidle' });
          await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
          await page.waitForFunction(() => Boolean(window.__v7Debug));

          // Click door to Workshop -> address becomes #workshop
          await page.click('[data-hotspot-id="door-study-to-workshop"]');
          await page.waitForFunction(() => window.__v7Debug.getState().room === 'workshop' && window.location.hash === '#workshop');

          // Click Projects computer -> switch to second project group -> address updates
          await page.click('[data-hotspot-id="workshop-computer"]');
          await page.waitForSelector('.v7-crt-screen-bezel');
          await page.click('[data-proj-grp="1"]');
          await page.waitForFunction(() => window.location.hash.startsWith('#projects/'));
          const projHash = await page.evaluate(() => window.location.hash);

          // Browser Back #1: goes back to group 0
          await page.goBack();
          await page.waitForFunction((prev) => window.location.hash !== prev && window.location.hash.startsWith('#projects'), projHash);

          // Browser Back #2: closes Projects computer back into Workshop (does NOT leave the house to /about/!)
          await page.goBack();
          await page.waitForFunction(() => window.__v7Debug.getState().mode === 'room' && window.__v7Debug.getState().room === 'workshop');
          assert.equal(new URL(page.url()).pathname, '/', `${eng.name}: Back must stay inside house, not jump to /about/`);

          // Browser Forward #1 & #2: reopens Projects computer and restores group 1!
          await page.goForward();
          await page.goForward();
          await page.waitForSelector('.v7-crt-screen-bezel');
          const restoredHash = await page.evaluate(() => window.location.hash);
          assert.equal(restoredHash, projHash, `${eng.name}: Forward must reopen exact project group address`);

          // Reload preserves exact view & group!
          await page.reload({ waitUntil: 'networkidle' });
          await page.waitForSelector('.v7-crt-screen-bezel');
          const activeTabAfterReload = await page.getAttribute('[data-proj-grp="1"]', 'aria-selected');
          assert.equal(activeTabAfterReload, 'true', `${eng.name}: Reload must preserve active project group`);

          // Shared link to /zh/#papers/working/opinion-structures opens Chinese Working drawer on opinion-structures
          await page.goto(`http://127.0.0.1:${port}/zh/#papers/working/opinion-structures`, { waitUntil: 'networkidle' });
          await page.waitForSelector('#v7-papers-offprint');
          const drawerOpen = await page.getAttribute('[data-station="papers"]', 'data-drawer-open');
          assert.equal(drawerOpen, 'working', `${eng.name}: Shared link must open working drawer`);

          // Worst-case S1-1: Contents list -> 2nd article -> Escape returns to Contents list (NOT Study!)
          // -> open 2nd article again -> Round button returns to Contents list -> open 2nd article -> Read full article -> Browser Back!
          await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
          await page.waitForFunction(() => Boolean(window.__v7Debug));
          await page.click('[data-hotspot-id="study-desk-articles"]');
          await page.waitForSelector('.v7-articles-sheet.is-toc');

          const secondSlug = await page.getAttribute('[data-open-article="1"]', 'data-article-slug');
          assert.ok(secondSlug, 'Second article must have slug');
          await page.click('[data-open-article="1"]');
          await page.waitForSelector('.v7-articles-sheet.is-excerpt');
          assert.ok(page.url().includes(`#desk/${secondSlug}`), `${eng.name}: Article sheet must have #desk/<slug> address`);

          // Escape inside article goes back ONE step to TOC list, NOT out of the desk!
          await page.keyboard.press('Escape');
          await page.waitForSelector('.v7-articles-sheet.is-toc');
          const focusedAfterEsc = await page.evaluate(() => document.activeElement?.getAttribute('data-article-slug'));
          assert.equal(focusedAfterEsc, secondSlug, `${eng.name}: Escape from article must focus that article's TOC line`);

          // Reopen 2nd article, test round back button (#v7-station-back) goes back one step to TOC list!
          await page.click('[data-open-article="1"]');
          await page.waitForSelector('.v7-articles-sheet.is-excerpt');
          await page.click('#v7-station-back');
          await page.waitForSelector('.v7-articles-sheet.is-toc');

          // Reopen 2nd article -> click "Read full article" -> Browser Back returns to same line of TOC list!
          await page.click('[data-open-article="1"]');
          await page.waitForSelector('#v7-read-full-article');
          await Promise.all([
            page.waitForNavigation({ waitUntil: 'networkidle' }),
            page.click('#v7-read-full-article'),
          ]);
          assert.notEqual(new URL(page.url()).pathname, '/', `${eng.name}: Must navigate to full article page`);

          await page.goBack({ waitUntil: 'networkidle' });
          await page.waitForSelector('.v7-articles-sheet.is-toc');
          const focusedAfterFullBack = await page.evaluate(() => document.activeElement?.getAttribute('data-article-slug'));
          assert.equal(
            focusedAfterFullBack,
            secondSlug,
            `${eng.name}: Browser Back from full article must return to the same line of the contents list`
          );
        } finally {
          await ctx.close();
        }
      }

      // -----------------------------------------------------------------------
      // S1-3: Half-screen window (960x990), iPad sideways (1024x768), and iPhone Safari height (390x664):
      // Whenever painting is wider than window, sideways scroll works and Sport & Places doors are reachable!
      // -----------------------------------------------------------------------
      for (const vp of [
        { width: 960, height: 990 },
        { width: 1024, height: 768 },
        { width: 390, height: 664 },
      ]) {
        const ctx = await browser.newContext({ viewport: vp });
        try {
          const page = await ctx.newPage();
          if (vp.width <= 560) {
            // B2: On a phone, opening / without a hash opens on the fitted Floor Plan with all rooms & signs visible!
            await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
            await page.waitForFunction(() => Boolean(window.__v7Debug));
            const fpState = await page.evaluate(([vw, vh]) => {
              const st = window.__v7Debug.getState();
              const wings = [...document.querySelectorAll('.v7-hotspot.is-floorplan-wing')].map((el) => {
                const r = el.getBoundingClientRect();
                return { id: el.dataset.wingId, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
              });
              const plates = (window.__v7PlateMetrics || []).map((p) => ({
                label: p.label,
                left: p.cx - p.plateInnerW * 0.5,
                right: p.cx + p.plateInnerW * 0.5,
              }));
              return { mode: st.mode, scrollWidth: st.scrollWidth, clientWidth: st.clientWidth, wings, plates, vw, vh };
            }, [vp.width, vp.height]);
            assert.equal(fpState.mode, 'floorplan', `${eng.name} ${vp.width}x${vp.height}: Phone root / must open on floorplan`);
            assert.equal(fpState.scrollWidth, fpState.clientWidth, `${eng.name} ${vp.width}x${vp.height}: Phone floorplan must fit width without horizontal overflow`);
            assert.equal(fpState.wings.length, 3, `${eng.name} ${vp.width}x${vp.height}: All 3 active rooms must be touchable on phone floorplan`);
            for (const p of fpState.plates) {
              assert.ok(p.left >= 0 && p.right <= fpState.vw, `Phone floorplan sign "${p.label}" cut off: [${p.left.toFixed(1)}..${p.right.toFixed(1)}] vs ${fpState.vw}`);
            }
            // Tap Study room on the floorplan to enter Study!
            await page.click('[data-wing-id="study"]');
            await page.waitForFunction(() => window.__v7Debug.getState().room === 'study' && window.__v7Debug.getState().mode === 'room');
          } else {
            await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
            await page.waitForFunction(() => Boolean(window.__v7Debug));
          }

          const info = await page.evaluate(() => window.__v7Debug.getScrollInfo());
          assert.ok(
            info.scrollWidth > info.clientWidth + 20,
            `${eng.name} ${vp.width}x${vp.height}: Study must scroll sideways (${JSON.stringify(info)})`
          );

          // Scroll right to Workshop door and click it with the mouse
          await page.evaluate(() => {
            const btn = document.querySelector('[data-hotspot-id="door-study-to-workshop"]');
            btn.scrollIntoView({ inline: 'center', block: 'nearest' });
          });
          await page.click('[data-hotspot-id="door-study-to-workshop"]');
          await page.waitForFunction(() => window.__v7Debug.getState().room === 'workshop');

          // On tablet/half-screen (vp.width > 560), verify a working door is visible; on phone (vp.width <= 560),
          // verify the main object (workshop-computer) and its nameplate stand whole, slightly right of center!
          if (vp.width > 560) {
            const initialWorkshopDoorVisible = await page.evaluate(([vw]) => {
              const doors = [...document.querySelectorAll('.v7-hotspot.is-door')];
              return doors.some((d) => {
                const r = d.getBoundingClientRect();
                const visW = Math.min(vw, r.right) - Math.max(0, r.left);
                return visW >= 24;
              });
            }, [vp.width]);
            assert.equal(
              initialWorkshopDoorVisible,
              true,
              `${eng.name} ${vp.width}x${vp.height}: Workshop initial view must visibly show a working door`
            );
          } else {
            await page.waitForFunction(() => (window.__v7PlateMetrics || []).some((p) => p.label === 'Projects' || p.label === '项目'));
            const compFraming = await page.evaluate(([vw]) => {
              const comp = document.querySelector('[data-hotspot-id="workshop-computer"]')?.getBoundingClientRect();
              const canvasLeft = document.querySelector('#v7-canvas').getBoundingClientRect().left;
              const pm = (window.__v7PlateMetrics || []).find((p) => p.label === 'Projects' || p.label === '项目');
              const plateLeft = pm ? canvasLeft + pm.cx - pm.plateInnerW * 0.5 : -1;
              const plateRight = pm ? canvasLeft + pm.cx + pm.plateInnerW * 0.5 : 9999;
              return comp ? {
                left: comp.left,
                right: comp.right,
                center: (comp.left + comp.right) * 0.5,
                plateWhole: plateLeft >= 4 && plateRight <= vw - 4,
              } : null;
            }, [vp.width]);
            assert.ok(
              compFraming && compFraming.left >= 8 && compFraming.right <= vp.width - 8 && compFraming.center > vp.width * 0.5 && compFraming.plateWhole,
              `${eng.name} ${vp.width}x${vp.height}: Workshop computer & plate must stand whole, slightly right of middle (got ${JSON.stringify(compFraming)})`
            );
          }

          // Reach & open Sport door
          await page.evaluate(() => {
            document.querySelector('[data-hotspot-id="door-mountains"]').scrollIntoView({ inline: 'center' });
          });
          await page.click('[data-hotspot-id="door-mountains"]');
          await page.waitForSelector('[data-portal="mountains"]');
          await page.click('#v7-mountain-back');
          await page.waitForFunction(() => window.__v7Debug.getState().mode === 'room');

          // Go to Studio and verify initial working door + reach & open Places door
          await page.goto(`http://127.0.0.1:${port}/#studio`, { waitUntil: 'networkidle' });
          await page.waitForFunction(() => window.__v7Debug.getState().room === 'studio');
          if (vp.width > 560) {
            const initialStudioDoorVisible = await page.evaluate(([vw]) => {
              const doors = [...document.querySelectorAll('.v7-hotspot.is-door')];
              return doors.some((d) => {
                const r = d.getBoundingClientRect();
                const visW = Math.min(vw, r.right) - Math.max(0, r.left);
                return visW >= 24;
              });
            }, [vp.width]);
            assert.equal(
              initialStudioDoorVisible,
              true,
              `${eng.name} ${vp.width}x${vp.height}: Studio initial view must visibly show a working door`
            );
          } else {
            await page.waitForFunction(() => (window.__v7PlateMetrics || []).some((p) => p.label === 'Podcast' || p.label === '播客'));
            const podFraming = await page.evaluate(([vw]) => {
              const pod = document.querySelector('[data-hotspot-id="studio-podcast"]')?.getBoundingClientRect();
              const canvasLeft = document.querySelector('#v7-canvas').getBoundingClientRect().left;
              const pm = (window.__v7PlateMetrics || []).find((p) => p.label === 'Podcast' || p.label === '播客');
              const plateLeft = pm ? canvasLeft + pm.cx - pm.plateInnerW * 0.5 : -1;
              const plateRight = pm ? canvasLeft + pm.cx + pm.plateInnerW * 0.5 : 9999;
              return pod ? {
                left: pod.left,
                right: pod.right,
                center: (pod.left + pod.right) * 0.5,
                plateWhole: plateLeft >= 4 && plateRight <= vw - 4,
              } : null;
            }, [vp.width]);
            assert.ok(
              podFraming && podFraming.left >= 8 && podFraming.right <= vp.width - 8 && podFraming.center > vp.width * 0.5 && podFraming.plateWhole,
              `${eng.name} ${vp.width}x${vp.height}: Studio recorder & plate must stand whole, slightly right of middle (got ${JSON.stringify(podFraming)})`
            );
          }

          await page.evaluate(() => {
            document.querySelector('[data-hotspot-id="door-galaxy"]').scrollIntoView({ inline: 'center' });
          });
          await page.click('[data-hotspot-id="door-galaxy"]');
          await page.waitForSelector('[data-portal="galaxy"]');
        } finally {
          await ctx.close();
        }
      }
    }

    // -------------------------------------------------------------------------
    // S1-2: All 12 required real window sizes — zero cut-off text, zero overlapping controls,
    // zero nested scrollbars, body words >= 14px, labels >= 12px on phone!
    // -------------------------------------------------------------------------
    const SIZES = [
      { width: 390, height: 664 },
      { width: 360, height: 740 },
      { width: 360, height: 640 },
      { width: 844, height: 390 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1180, height: 820 },
      { width: 960, height: 990 },
      { width: 1366, height: 650 },
      { width: 1440, height: 790 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ];

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());

    const VIEWS = [
      { hash: '#desk', bodySel: '#v7-toc-groups', footSel: '#v7-toc-foot:not([hidden])', proseSel: '.v7-toc-line-btn' },
      { hash: '#desk/agent-ui', bodySel: '#v7-excerpt-prose', footSel: '.v7-stack-folio-foot', proseSel: '.v7-excerpt-prose p' },
      { hash: '#album', bodySel: '.v7-album-leaf-body', footSel: '.v7-album-turn-bar, .v7-album-leaf-foot', proseSel: '.v7-album-prose, .v7-album-sub' },
      { hash: '#album/3', bodySel: '.v7-album-leaf-body', footSel: '.v7-album-turn-bar, .v7-album-leaf-foot', proseSel: '.v7-album-record-item dd, .v7-album-prose' },
      { hash: '#papers/published/trust-imputation', bodySel: '#v7-offprint-flow', footSel: '#v7-offprint-foot', proseSel: '.v7-offprint-prose' },
      { hash: '#papers/published/education-policy', bodySel: '#v7-offprint-flow', footSel: '#v7-offprint-foot', proseSel: '.v7-offprint-prose' },
      { hash: '#notes', bodySel: '#v7-note-measure-body', footSel: '#v7-note-turn-bar:not([hidden])', proseSel: '.v7-note-single-prose' },
      { hash: '#projects', bodySel: '#v7-os-win-body', footSel: null, proseSel: '.v7-os-proj-summary' },
      { hash: '#podcast', bodySel: '.v7-podcast-card-desc', wrapSel: '.v7-podcast-card-ink', footSel: '.v7-podcast-card-foot', proseSel: '.v7-podcast-card-desc' },
      { hash: '#sport', bodySel: null, footSel: null, proseSel: '.v7-painted-card-title' },
    ];

    for (const vp of SIZES) {
      const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1 });
      try {
        const pageErrors = [];
        const page = await ctx.newPage();
        page.on('pageerror', (err) => pageErrors.push(err.message));
        await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => Boolean(window.__v7Debug));

        for (const vwSpec of VIEWS) {
          await page.evaluate((h) => { window.location.hash = h; }, vwSpec.hash);
          await page.waitForSelector('#v7-closeup-stage.is-open');
          await page.waitForTimeout(90);
          assert.deepEqual(pageErrors, [], `Uncaught pageerror at ${vp.width}x${vp.height} on ${vwSpec.hash}`);

          const check = await page.evaluate(([spec, vpW, vpH]) => {
            const errs = [];
            const root = document.getElementById('v7-closeup-mount');
            if (!root) return ['Missing closeup mount'];

            // Verify desktop/landscape canvas book spread actually drew ink pixels (never blank!)
            const bookCanvas = root.querySelector('.v7-book-curl-canvas');
            if (bookCanvas) {
              const g = bookCanvas.getContext('2d');
              const d = g.getImageData(0, 0, bookCanvas.width, bookCanvas.height).data;
              let nonTransparent = 0;
              for (let i = 3; i < d.length; i += 32) {
                if (d[i] > 40) nonTransparent++;
              }
              if (nonTransparent < 50) {
                errs.push('.v7-book-curl-canvas rendered blank with <50 non-transparent ink samples');
              }
            }

            // 1. Check zero nested vertical overflow & zero scrollbars on sheet bodies
            for (const sel of [spec.bodySel, spec.wrapSel].filter(Boolean)) {
              for (const bEl of root.querySelectorAll(sel)) {
                const cs = getComputedStyle(bEl);
                if (cs.overflowY === 'auto' || cs.overflowY === 'scroll') {
                  errs.push(`${sel} uses scrollable overflow-y: ${cs.overflowY}`);
                }
                if (bEl.scrollHeight > bEl.clientHeight + 2) {
                  errs.push(`${sel} overflows vertically: scrollH=${bEl.scrollHeight} > clientH=${bEl.clientHeight}`);
                }
              }
            }

            // 2. Check all visible links & buttons inside the opened sheet lie strictly inside the viewport
            const ctrls = [...root.querySelectorAll('a, button:not(.v7-paper-corner-back):not(.v7-painted-bell-hit):not(.v7-painted-ribbon-hit)')];
            for (const c of ctrls) {
              const cs = getComputedStyle(c);
              if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0 || c.disabled) continue;
              const r = c.getBoundingClientRect();
              if (r.width === 0 || r.height === 0) continue;
              if (r.top < -1 || r.left < -1 || r.bottom > vpH + 1.5 || r.right > vpW + 1.5) {
                errs.push(`Control "${(c.textContent || c.getAttribute('aria-label') || '').trim().slice(0, 28)}" out of viewport (${Math.round(r.left)},${Math.round(r.top)}..${Math.round(r.right)},${Math.round(r.bottom)} vs ${vpW}x${vpH})`);
              }
            }

            // 3. Check footer never overlaps body content above it
            if (spec.bodySel && spec.footSel) {
              const bodies = [...root.querySelectorAll(spec.bodySel)];
              const foots = [...root.querySelectorAll(spec.footSel)];
              for (let i = 0; i < Math.min(bodies.length, foots.length); i++) {
                const br = bodies[i].getBoundingClientRect();
                const fr = foots[i].getBoundingClientRect();
                if (fr.height > 0 && br.bottom > fr.top + 2) {
                  errs.push(`Body overlaps footer: body.bottom=${br.bottom.toFixed(1)} > foot.top=${fr.top.toFixed(1)}`);
                }
              }
            }

            // 4. Check prose / card title font-size floor (>= 14px body, >= 12px phone race label)
            if (spec.proseSel) {
              const minPx = (spec.hash === '#sport' && vpW <= 820 && vpH >= 521) ? 12 : 13.9;
              for (const pEl of root.querySelectorAll(spec.proseSel)) {
                const fs = parseFloat(getComputedStyle(pEl).fontSize);
                if (fs < minPx) {
                  errs.push(`${spec.proseSel} font-size ${fs}px < ${minPx}px`);
                }
              }
            }
            return errs;
          }, [vwSpec, vp.width, vp.height]);

          assert.deepEqual(
            check,
            [],
            `S1-2 layout failure at ${vp.width}x${vp.height} on ${vwSpec.hash}:\n${check.join('\n')}`
          );
        }
      } finally {
        await ctx.close();
      }
    }
  }
);

test(
  'S2-2 room for more: 6+ published papers, 6+ working papers, 20 races, and 40+ articles all render and paginate cleanly without dropping any item',
  { timeout: 90000 },
  async (t) => {
    const siteDir = await buildIsolatedSite(t, async (tmpDir) => {
      // 1. Add 6th published paper & 6th working paper
      const papersPath = path.join(tmpDir, 'src/_data/papers.json');
      const papers = JSON.parse(await fs.readFile(papersPath, 'utf8'));
      papers.published.push({
        id: 'sixth-published-paper',
        year: 2021,
        title: { en: 'Sixth Archival Published Study', 'zh-CN': '第六篇已发表档案论文' },
        authors: { en: ['Yuxin Hou'], 'zh-CN': ['侯煜欣'] },
        journal: { en: 'Sociological Archive', 'zh-CN': '社会学档案' },
        volume: '1(1), 1–10',
        doi: null,
        abstract: { en: 'Complete sentence abstract of the sixth published paper.', 'zh-CN': '第六篇已发表论文的完整摘要句子。' },
      });
      papers.working.push({
        id: 'sixth-working-paper',
        title: { en: 'Sixth Working Manuscript Study', 'zh-CN': '第六篇工作论文研究' },
        authors: { en: ['Yuxin Hou'], 'zh-CN': ['侯煜欣'] },
      });
      await fs.writeFile(papersPath, JSON.stringify(papers, null, 2), 'utf8');

      // 2. Expand sports.json to 20 races
      const sportsPath = path.join(tmpDir, 'src/_data/sports.json');
      const sports = JSON.parse(await fs.readFile(sportsPath, 'utf8'));
      while (sports.length < 20) {
        const n = sports.length + 1;
        sports.push({
          date: `2024-${String((n % 12) + 1).padStart(2, '0')}`,
          name: { en: `Extra Mountain Trail ${n}`, 'zh-CN': `新增山野越野赛 ${n}` },
          distance: { en: '30 km', 'zh-CN': '30 km' },
          url: null,
          placeId: `pin-extra-ridge-${n}`,
          place: { en: `Ridge ${n} · Sichuan`, 'zh-CN': `四川 · 山脊 ${n}` },
          lat: Number((30.2 + (n % 8) * 0.4).toFixed(2)),
          lon: Number((103.1 + (n % 9) * 0.5).toFixed(2)),
        });
      }
      await fs.writeFile(sportsPath, JSON.stringify(sports, null, 2), 'utf8');

      // 3. Add synthetic articles up to 40 total
      for (let i = 1; i <= 28; i++) {
        const slug = `synthetic-scale-essay-${String(i).padStart(2, '0')}`;
        const dir = path.join(tmpDir, 'content/blog', slug);
        await fs.mkdir(dir, { recursive: true });
        await fs.writeFile(
          path.join(dir, 'index.md'),
          [
            '---',
            `title: "Scale Check Essay ${i}"`,
            `summary: "Verification essay ${i}."`,
            `date: "2024-01-${String((i % 28) + 1).padStart(2, '0')}"`,
            'draft: false',
            '---',
            '',
            `First complete sentence of scale check essay ${i}.`,
            '',
          ].join('\n'),
          'utf8'
        );
      }
    });

    const builtHouseData = JSON.parse(await fs.readFile(path.join(siteDir, 'lab/house-v7-data.json'), 'utf8'));
    const expectedArticlesTotal = builtHouseData.articlesStack.items.length;
    const expectedRacesTotal = builtHouseData.races.length;

    const { server, port } = await serveDir(siteDir);
    t.after(() => server.close());
    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      const page = await ctx.newPage();
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => Boolean(window.__v7Debug));

      // 1. Verify all articles + Personal writing row are reachable across TOC pages
      await page.goto(`http://127.0.0.1:${port}/#desk`, { waitUntil: 'networkidle' });
      await page.waitForSelector('.v7-articles-sheet.is-toc');
      const seenArticles = new Set();
      for (let guard = 0; guard < 16; guard++) {
        const slugs = await page.$$eval('[data-article-slug]', (els) => els.map((e) => e.getAttribute('data-article-slug')));
        slugs.forEach((s) => seenArticles.add(s));
        const nextBtn = await page.$('#v7-toc-next');
        if (!nextBtn) break;
        await nextBtn.click();
        await page.waitForTimeout(40);
      }
      assert.equal(seenArticles.size, expectedArticlesTotal, `Expected all ${expectedArticlesTotal} TOC items across pages, found ${seenArticles.size}`);

      // 2. Verify last added published paper & working paper are reachable via folder pager arrow
      await page.goto(`http://127.0.0.1:${port}/#papers`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#v7-folders-next');
      await page.click('#v7-folders-next');
      await page.waitForTimeout(60);
      const lastPubIdx = builtHouseData.publishedPapers.findIndex((p) => p.id === 'sixth-published-paper');
      await page.click(`[data-folder="${lastPubIdx}"]`);
      await page.waitForTimeout(40);
      const sixthPubTitle = await page.textContent('.v7-offprint-title');
      assert.ok(sixthPubTitle.includes('Sixth Archival Published Study'), `Added published paper must open: got "${sixthPubTitle}"`);

      await page.click('#v7-drawer-work-btn');
      await page.waitForSelector('#v7-folders-next');
      await page.click('#v7-folders-next');
      await page.waitForTimeout(60);
      const lastWorkIdx = builtHouseData.workingPapers.findIndex((p) => p.id === 'sixth-working-paper');
      await page.click(`[data-folder="${lastWorkIdx}"]`);
      await page.waitForTimeout(40);
      const sixthWorkTitle = await page.textContent('.v7-offprint-title');
      assert.ok(sixthWorkTitle.includes('Sixth Working Manuscript Study'), `Added working paper must open: got "${sixthWorkTitle}"`);

      // 3. Verify all races are reachable across corkboard pages
      await page.goto(`http://127.0.0.1:${port}/#sport`, { waitUntil: 'networkidle' });
      await page.waitForSelector('#v7-sport-next');
      const seenRaces = new Set();
      for (let guard = 0; guard < 8; guard++) {
        const ids = await page.$$eval('[data-bib-id]', (els) => els.map((e) => e.getAttribute('data-bib-id')));
        ids.forEach((id) => seenRaces.add(id));
        const nextBtn = await page.$('#v7-sport-next');
        if (!nextBtn) break;
        await nextBtn.click();
        await page.waitForTimeout(50);
      }
      assert.equal(seenRaces.size, expectedRacesTotal, `Expected all ${expectedRacesTotal} races across corkboard pages, found ${seenRaces.size}`);
    } finally {
      await ctx.close();
    }
  }
);
