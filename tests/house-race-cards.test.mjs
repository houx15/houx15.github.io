import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import buildLabHouseV7 from '../src/_data/labHouseV7.js';
import { acquireSharedTestSite } from './helpers/site-build.mjs';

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

async function walkAllSiteFiles(dir, out = []) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      await walkAllSiteFiles(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

test(
  'built site has zero 待刊 / WP-0 / knoweia.com / race.leiut.cn hits, clean link-free fallbacks, and Sport race cards meet >=14px (1440) / >=12px (390) with zero cut-off text in both languages and sizes',
  { timeout: 90000 },
  async (t) => {
    const house = await buildLabHouseV7({ root: ROOT });
    const dalianPin = house.travelPins.find((p) => p.id === 'pin-dalian');
    assert.ok(dalianPin && dalianPin.url === null, 'Dalian travel pin must have url === null');
    const dalianRace = house.races.find((r) => r.date === '2025-05');
    assert.ok(dalianRace && dalianRace.url === null, 'Dalian race must have url === null');
    const knoweiaProj = house.projectsDirectory.items.find((p) => p.slug === 'knoweia');
    assert.ok(knoweiaProj, 'Knoweia project must remain');
    assert.deepEqual(
      knoweiaProj.externalLinks,
      [{ label: 'GitHub', url: 'https://github.com/houx15/llm-course-desktop' }],
      'Knoweia must keep only GitHub in externalLinks'
    );

    const lease = await acquireSharedTestSite(ROOT);
    t.after(() => lease.release());
    const siteDir = lease.siteDir;

    // 1. Search EVERY file in built _site for knoweia.com and race.leiut.cn (and text files for 待刊 / WP-0): strictly zero hits!
    const allFiles = await walkAllSiteFiles(siteDir);
    assert.ok(allFiles.length > 50, 'Built _site must contain output files');
    for (const fp of allFiles) {
      const buf = await fs.readFile(fp);
      const latin = buf.toString('latin1');
      const rel = path.relative(siteDir, fp);
      assert.equal(/knoweia\.com/i.test(latin), false, `Removed external domain knoweia.com found in built file ${rel}`);
      assert.equal(/race\.leiut\.cn|leiut\.cn/i.test(latin), false, `Removed external domain race.leiut.cn found in built file ${rel}`);
      if (/\.(html|js|json|css|xml|txt|svg)$/i.test(fp)) {
        const content = buf.toString('utf8');
        assert.equal(content.includes('待刊'), false, `Forbidden 待刊 found in built file ${rel}`);
        assert.equal(content.includes('WP-0'), false, `Forbidden WP-0 found in built file ${rel}`);
      }
    }

    // 2. Measure race cards in real Chromium across both languages (/ and /zh/) and both sizes (1440x900 and 390x844)
    const { server, port } = await serveDir(siteDir);
    t.after(() => server.close());

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());

    const CASES = [
      { label: 'en-1440', urlPath: '/', vp: { width: 1440, height: 900 }, minPx: 14 },
      { label: 'zh-1440', urlPath: '/zh/', vp: { width: 1440, height: 900 }, minPx: 14 },
      { label: 'en-390', urlPath: '/', vp: { width: 390, height: 844 }, minPx: 12 },
      { label: 'zh-390', urlPath: '/zh/', vp: { width: 390, height: 844 }, minPx: 12 },
    ];

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    ctx.setDefaultTimeout(60000);
    t.after(() => ctx.close());
    const page = await ctx.newPage();

    for (const c of CASES) {
      await page.setViewportSize(c.vp);
      {
        await page.goto(`http://127.0.0.1:${port}${c.urlPath}`, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => Boolean(window.__v7Debug));
        await page.evaluate(() => window.__v7Debug.openPortal('mountains'));
        await page.waitForSelector('[data-portal="mountains"] .v7-bib-card');
        await page.evaluate(() => document.fonts?.ready);
        await page.waitForTimeout(150);

        const metrics = await page.evaluate(() => {
          const cards = Array.from(document.querySelectorAll('[data-portal="mountains"] .v7-bib-card'));
          return cards.map((card, idx) => {
            const cardRect = card.getBoundingClientRect();
            const titleEl = card.querySelector('.v7-painted-card-title');
            const dateEl = card.querySelector('.v7-painted-card-date');
            const distEl = card.querySelector('.v7-painted-card-dist');
            const titleCs = getComputedStyle(titleEl);

            function inspectNode(el) {
              const r = el.getBoundingClientRect();
              const range = document.createRange();
              range.selectNodeContents(el);
              const tr = range.getBoundingClientRect();
              const cs = getComputedStyle(el);
              return {
                text: el.textContent.trim(),
                fontSize: parseFloat(cs.fontSize),
                textOverflow: cs.textOverflow,
                scrollW: el.scrollWidth,
                clientW: el.clientWidth,
                scrollH: el.scrollHeight,
                clientH: el.clientHeight,
                rectRight: r.right,
                rectBottom: r.bottom,
                textLeft: tr.left,
                textRight: tr.right,
                textTop: tr.top,
                textBottom: tr.bottom,
              };
            }

            return {
              idx,
              cardRect: {
                left: cardRect.left,
                right: cardRect.right,
                top: cardRect.top,
                bottom: cardRect.bottom,
                width: cardRect.width,
                height: cardRect.height,
              },
              fontSize: parseFloat(titleCs.fontSize),
              title: inspectNode(titleEl),
              date: inspectNode(dateEl),
              dist: inspectNode(distEl),
            };
          });
        });

        assert.ok(metrics.length >= 9, `${c.label}: expected at least 9 race cards, got ${metrics.length}`);
        for (const m of metrics) {
          assert.ok(
            m.fontSize >= c.minPx,
            `${c.label} card ${m.idx + 1} ("${m.title.text}"): computed font-size ${m.fontSize}px < required ${c.minPx}px`
          );
          for (const partName of ['title', 'date', 'dist']) {
            const p = m[partName];
            assert.equal(
              /…|\.\.\./.test(p.text),
              false,
              `${c.label} card ${m.idx + 1} ${partName} contains ellipsis: "${p.text}"`
            );
            assert.ok(
              p.scrollW <= p.clientW + 1,
              `${c.label} card ${m.idx + 1} ${partName} ("${p.text}") overflows horizontally: scrollWidth=${p.scrollW} > clientWidth=${p.clientW}`
            );
            assert.ok(
              p.scrollH <= p.clientH + 1,
              `${c.label} card ${m.idx + 1} ${partName} ("${p.text}") overflows vertically: scrollHeight=${p.scrollH} > clientHeight=${p.clientH}`
            );
            assert.ok(
              p.textRight <= m.cardRect.right + 1.5 && p.textLeft >= m.cardRect.left - 1.5,
              `${c.label} card ${m.idx + 1} ${partName} ("${p.text}") spills outside card horizontal bounds (${p.textLeft.toFixed(1)}..${p.textRight.toFixed(1)} vs ${m.cardRect.left.toFixed(1)}..${m.cardRect.right.toFixed(1)})`
            );
            assert.ok(
              p.textBottom <= m.cardRect.bottom + 2.0 && p.textTop >= m.cardRect.top - 1.5,
              `${c.label} card ${m.idx + 1} ${partName} ("${p.text}") spills outside card vertical bounds (${p.textTop.toFixed(1)}..${p.textBottom.toFixed(1)} vs ${m.cardRect.top.toFixed(1)}..${m.cardRect.bottom.toFixed(1)})`
            );
          }
        }

        // 3. Verify Dalian card back, Dalian postcard back, Knoweia computer view, Knoweia project page, and About sport row
        //    have zero empty "visit"/"record" buttons and zero lone separators in both languages and sizes.
        await page.click('[data-bib-id="race-7"]');
        await page.waitForSelector('.v7-bib-card.is-flipped .v7-painted-card-hit.is-back-plain');
        const dalianBack = await page.$eval('.v7-bib-card.is-flipped', (el) => ({
          hasAnchor: Boolean(el.querySelector('a')),
          hasLinkLabel: Boolean(el.querySelector('.v7-painted-card-link-label')),
          disc: (el.querySelector('.v7-painted-card-disc')?.textContent || '').trim(),
        }));
        assert.equal(dalianBack.hasAnchor, false, `${c.label}: Dalian flipped race card must not render an anchor`);
        assert.equal(dalianBack.hasLinkLabel, false, `${c.label}: Dalian flipped race card must not render an empty link label`);
        assert.ok(dalianBack.disc.length > 0, `${c.label}: Dalian flipped race card must still show discipline`);

        const prefix = c.urlPath === '/zh/' ? '/zh' : '';
        await page.goto(`http://127.0.0.1:${port}${prefix}/#places/pin-dalian`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#v7-postcard-flip-front');
        await page.click('#v7-postcard-flip-front');
        await page.waitForSelector('#v7-postcard-flipper.is-flipped');
        const postcardLinks = await page.$$eval('#v7-postcard-back-foot a', (els) => els.map((a) => a.getAttribute('href')));
        assert.deepEqual(postcardLinks, [], `${c.label}: Dalian flipped postcard must have no external record link`);

        await page.goto(`http://127.0.0.1:${port}${prefix}/#projects/learning-apps/knoweia`, { waitUntil: 'networkidle' });
        await page.waitForSelector('#v7-os-links');
        const compLinks = await page.$$eval('#v7-os-links a', (els) =>
          els.map((a) => ({ text: a.textContent.trim(), href: a.getAttribute('href') }))
        );
        assert.equal(compLinks.length, 2, `${c.label}: Knoweia in Workshop Computer must show exactly Project Page + GitHub`);
        assert.ok(compLinks.every((l) => l.text.length > 0 && !/knoweia\.com/i.test(l.href || '')), `${c.label}: Knoweia computer links must be clean`);

        await page.goto(`http://127.0.0.1:${port}${prefix}/projects/knoweia/`, { waitUntil: 'networkidle' });
        const projLinks = await page.$$eval('.project-links a', (els) =>
          els.map((a) => ({ text: a.textContent.trim(), href: a.getAttribute('href') }))
        );
        assert.deepEqual(
          projLinks,
          [{ text: 'GitHub', href: 'https://github.com/houx15/llm-course-desktop' }],
          `${c.label}: Knoweia project page must list only GitHub in .project-links`
        );
        const proseKnoweiaAnchors = await page.$$eval('.prose a', (els) => els.map((a) => a.getAttribute('href') || ''));
        assert.equal(proseKnoweiaAnchors.some((h) => /knoweia\.com/i.test(h)), false);

        await page.goto(`http://127.0.0.1:${port}${prefix}/about/#sports`, { waitUntil: 'networkidle' });
        const dalianRowHasAnchor = await page.$eval('#sports', (sec) => {
          const row = [...sec.querySelectorAll('li')].find((li) => li.textContent.includes('2025-05'));
          return row ? Boolean(row.querySelector('a')) : true;
        });
        assert.equal(dalianRowHasAnchor, false, `${c.label}: About #sports 2025-05 Dalian row must be plain text with no anchor`);
      }
    }
  }
);
