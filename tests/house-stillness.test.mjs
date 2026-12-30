import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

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

test(
  'every room (Study with reduced motion) and open object stands pixel-by-pixel still across 3 far pointer corners and 10s without input',
  { timeout: 120000 },
  async (t) => {
    // Build a clean isolated _site if needed
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'house-stillness-'));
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

    const { server, port } = await serveDir(siteDir);
    t.after(() => server.close());

    const browser = await chromium.launch({ headless: true });
    t.after(() => browser.close());

    // Dedicated pixel comparator page using HTML5 Canvas for exact RGBA pixel-by-pixel comparison
    const cmpPage = await browser.newPage();
    async function countDiffPixelsOutsideBoxes(bufA, bufB, maskBoxesCss, dpr) {
      return cmpPage.evaluate(
        async ({ b64A, b64B, boxes, scale }) => {
          async function decode(b64) {
            const bin = atob(b64);
            const arr = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
            const bmp = await createImageBitmap(new Blob([arr], { type: 'image/png' }));
            const c = new OffscreenCanvas(bmp.width, bmp.height);
            const g = c.getContext('2d');
            g.drawImage(bmp, 0, 0);
            return { w: bmp.width, h: bmp.height, data: g.getImageData(0, 0, bmp.width, bmp.height).data };
          }
          const a = await decode(b64A);
          const b = await decode(b64B);
          if (a.w !== b.w || a.h !== b.h) return -1;

          const scaledBoxes = boxes.filter(Boolean).map((r) => ({
            x0: Math.max(0, Math.floor((r.x - 6) * scale)),
            y0: Math.max(0, Math.floor((r.y - 6) * scale)),
            x1: Math.min(a.w, Math.ceil((r.x + r.width + 6) * scale)),
            y1: Math.min(a.h, Math.ceil((r.y + r.height + 6) * scale)),
          }));

          function inMaskedBox(px, py) {
            for (const bx of scaledBoxes) {
              if (px >= bx.x0 && px <= bx.x1 && py >= bx.y0 && py <= bx.y1) return true;
            }
            return false;
          }

          let diff = 0;
          const dA = a.data;
          const dB = b.data;
          for (let y = 0; y < a.h; y++) {
            const rowOff = y * a.w;
            for (let x = 0; x < a.w; x++) {
              const i = (rowOff + x) * 4;
              if (dA[i] !== dB[i] || dA[i + 1] !== dB[i + 1] || dA[i + 2] !== dB[i + 2] || dA[i + 3] !== dB[i + 3]) {
                if (!inMaskedBox(x, y)) diff++;
              }
            }
          }
          return diff;
        },
        {
          b64A: bufA.toString('base64'),
          b64B: bufB.toString('base64'),
          boxes: maskBoxesCss,
          scale: dpr,
        }
      );
    }

    const STATES = [
      { id: 'room-floorplan', enter: async (p) => p.evaluate(() => window.__v7Debug.enterFloorPlan()) },
      { id: 'room-study', enter: async (p) => p.evaluate(() => window.__v7Debug.enterRoom('study')) },
      { id: 'room-workshop', enter: async (p) => p.evaluate(() => window.__v7Debug.enterRoom('workshop')) },
      { id: 'room-studio', enter: async (p) => p.evaluate(() => window.__v7Debug.enterRoom('studio')) },
      { id: 'open-articles-toc', enter: async (p) => { await p.evaluate(() => window.__v7Debug.openStation('study-desk-articles')); await p.waitForSelector('.v7-articles-sheet.is-toc'); } },
      { id: 'open-badge', enter: async (p) => { await p.evaluate(() => window.__v7Debug.openStation('study-badge')); await p.waitForSelector('.v7-badge-card-mount'); } },
      { id: 'open-papers-cabinet', enter: async (p) => { await p.evaluate(() => window.__v7Debug.openStation('study-papers-cabinet')); await p.waitForSelector('#v7-papers-offprint'); } },
      { id: 'open-bookshelf-note', enter: async (p) => { await p.evaluate(() => window.__v7Debug.openStation('study-bookshelf')); await p.waitForSelector('#v7-active-book'); } },
      { id: 'open-projects-computer', enter: async (p) => { await p.evaluate(() => window.__v7Debug.openStation('workshop-computer')); await p.waitForSelector('.v7-crt-screen-bezel'); } },
      { id: 'open-games-corner-rack', enter: async (p) => { await p.evaluate(() => window.__v7Debug.openStation('workshop-games')); await p.waitForSelector('.v7-games-cartridge-btn'); } },
      { id: 'open-games-corner-lit', enter: async (p) => { await p.evaluate(() => window.__v7Debug.openStation('workshop-games')); await p.waitForSelector('.v7-games-cartridge-btn'); await p.click('.v7-games-cartridge-btn'); await p.waitForSelector('.v7-games-screen-stage.is-lit'); await p.waitForTimeout(720); } },
      { id: 'open-podcast-deck', enter: async (p) => { await p.evaluate(() => window.__v7Debug.openStation('studio-podcast')); await p.waitForSelector('.v7-podcast-card-ink'); } },
      { id: 'open-sport-mountains', enter: async (p) => { await p.evaluate(() => window.__v7Debug.openPortal('mountains')); await p.waitForSelector('[data-portal="mountains"]'); } },
      { id: 'open-places-globe', enter: async (p) => { await p.evaluate(() => window.__v7Debug.openPortal('galaxy')); await p.waitForSelector('[data-portal="galaxy"]'); } },
    ];

    const VP = { width: 1440, height: 900 };
    const DPR = 1;
    const CORNERS = [
      [4, VP.height - 4],          // bottom-left corner
      [VP.width - 4, VP.height - 4], // bottom-right corner
      [VP.width - 4, 4],           // top-right corner
    ];

    async function verifyOneState(st) {
      const ctx = await browser.newContext({ viewport: VP, deviceScaleFactor: DPR, reducedMotion: st.id === 'room-study' ? 'reduce' : 'no-preference' });
      try {
        const page = await ctx.newPage();
        await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
        await page.waitForFunction(() => Boolean(window.__v7Debug));
        await st.enter(page);
        await page.evaluate(() => document.activeElement?.blur?.());
        await page.waitForTimeout(450);

        const shots = [];
        for (const [cx, cy] of CORNERS) {
          await page.mouse.move(cx, cy);
          await page.waitForTimeout(140);
          const hitBox = await page.evaluate(([x, y]) => {
            const el = document.elementFromPoint(x, y)?.closest('button, a, [tabindex="0"]');
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: r.x, y: r.y, width: r.width, height: r.height };
          }, [cx, cy]);
          const buf = await page.screenshot();
          shots.push({ buf, hitBox });
        }

        // Wait 10 full seconds with zero input!
        await page.waitForTimeout(10050);
        const bufAfter10s = await page.screenshot();

        const diff12 = await countDiffPixelsOutsideBoxes(shots[0].buf, shots[1].buf, [shots[0].hitBox, shots[1].hitBox], DPR);
        const diff13 = await countDiffPixelsOutsideBoxes(shots[0].buf, shots[2].buf, [shots[0].hitBox, shots[2].hitBox], DPR);
        const diffIdle10s = await countDiffPixelsOutsideBoxes(shots[2].buf, bufAfter10s, [], DPR);

        assert.equal(diff12, 0, `${st.id}: ${diff12} pixels moved between corner 1 and corner 2`);
        assert.equal(diff13, 0, `${st.id}: ${diff13} pixels moved between corner 1 and corner 3`);
        assert.equal(diffIdle10s, 0, `${st.id}: ${diffIdle10s} pixels drifted during 10 seconds without input`);
      } finally {
        await ctx.close();
      }
    }

    // Run at most two tabs at a time
    const CONCURRENCY = 2;
    for (let i = 0; i < STATES.length; i += CONCURRENCY) {
      await Promise.all(STATES.slice(i, i + CONCURRENCY).map((st) => verifyOneState(st)));
    }
  }
);
