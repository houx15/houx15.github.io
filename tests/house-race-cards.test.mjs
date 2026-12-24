import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

let chromium = null;
try {
  ({ chromium } = await import('playwright'));
} catch {
  try {
    const req = createRequire('/Users/monkey/.npm/_npx/e41f203b7505f1fb/node_modules/playwright/package.json');
    ({ chromium } = req('playwright'));
  } catch {
    chromium = null;
  }
}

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

async function walkTextFiles(dir, out = []) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      await walkTextFiles(full, out);
    } else if (/\.(html|js|json|css|xml|txt)$/i.test(ent.name)) {
      out.push(full);
    }
  }
  return out;
}

test(
  'built site has zero 待刊 / WP-0 hits and Sport race cards meet >=14px (1440) / >=12px (390) with zero cut-off text in both languages and sizes',
  { timeout: 90000, skip: !chromium ? 'Playwright Chromium not installed in this environment' : false },
  async (t) => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'house-races-'));
    t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));
    for (const name of ['src', 'lib', 'content', 'eleventy.config.js', 'package.json']) {
      await fs.cp(path.join(ROOT, name), path.join(tmpDir, name), { recursive: true });
    }
    await fs.symlink(path.join(ROOT, 'node_modules'), path.join(tmpDir, 'node_modules'), 'dir');
    execFileSync(process.execPath, [path.join(ROOT, 'node_modules/@11ty/eleventy/cmd.cjs')], {
      cwd: tmpDir,
      stdio: 'pipe',
    });
    const siteDir = path.join(tmpDir, '_site');

    // 1. Search entire built _site for 待刊 and WP-0: strictly zero hits!
    const textFiles = await walkTextFiles(siteDir);
    assert.ok(textFiles.length > 10, 'Built _site must contain output files');
    for (const fp of textFiles) {
      const content = await fs.readFile(fp, 'utf8');
      const rel = path.relative(siteDir, fp);
      assert.equal(content.includes('待刊'), false, `Forbidden 待刊 found in built file ${rel}`);
      assert.equal(content.includes('WP-0'), false, `Forbidden WP-0 found in built file ${rel}`);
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

    for (const c of CASES) {
      const ctx = await browser.newContext({ viewport: c.vp, deviceScaleFactor: 1 });
      try {
        const page = await ctx.newPage();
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
      } finally {
        await ctx.close();
      }
    }
  }
);
