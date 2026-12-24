import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chromium } from 'playwright';
import buildLabHouseV7 from '../src/_data/labHouseV7.js';
import { acquireSharedTestSite } from './helpers/site-build.mjs';

const ROOT = path.resolve('.');
const CLI = path.join(ROOT, 'scripts/pictures.mjs');

// Minimal pure-Node valid PNG generator (zero external dependencies, distinct RGB creates distinct content hashes)
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function makeSolidPng(width, height, [r, g, b]) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 2; // RGB
  const rowLen = 1 + width * 3;
  const raw = Buffer.alloc(rowLen * height);
  for (let y = 0; y < height; y++) {
    const off = y * rowLen;
    raw[off] = 0;
    for (let x = 0; x < width; x++) {
      raw[off + 1 + x * 3] = r;
      raw[off + 2 + x * 3] = g;
      raw[off + 3 + x * 3] = b;
    }
  }
  const idat = zlib.deflateSync(raw, { level: 1 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

// A small stand-in for the live site, in its own process because runCli blocks this one. It serves tmpRoot/live.json, or 404.
async function startLiveStandIn(t, tmpRoot) {
  const file = path.join(tmpRoot, 'live.json');
  const child = spawn(process.execPath, ['-e', `
    const srv = require('http').createServer((q, r) => require('fs').readFile(${JSON.stringify(file)}, (e, b) => r.writeHead(e ? 404 : 200).end(b)));
    srv.listen(0, '127.0.0.1', () => console.log(srv.address().port));`], { stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(() => child.kill());
  const port = await new Promise((resolve) => child.stdout.once('data', (d) => resolve(String(d).trim())));
  process.env.PICTURES_LIVE_LIST_URL = `http://127.0.0.1:${port}/`;
  return {
    // What a visitor sees after the site list went live, in the shape the site really serves.
    show: async (listPath) => {
      const { pictureWorks } = await buildLabHouseV7({ pictureWorks: JSON.parse(await fs.readFile(listPath, 'utf8')) });
      await fs.writeFile(file, JSON.stringify({ pictureWorks }));
    },
    raw: (text) => fs.writeFile(file, text),
    gone: () => fs.rm(file, { force: true }),
  };
}

async function setupPretendedWranglerEnv(tmpRoot) {
  const binDir = path.join(tmpRoot, 'fake-bin');
  const bucketsDir = path.join(tmpRoot, 'fake-buckets');
  const cacheDir = path.join(tmpRoot, 'cache');
  await fs.mkdir(binDir, { recursive: true });
  await fs.mkdir(bucketsDir, { recursive: true });

  // Pretended wrangler matching review-27.md's bin/wrangler (atomic counter safe under parallel uploads)
  const fakeWranglerJs = `#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const B = process.env.FAKE_BUCKETS;
const args = process.argv.slice(2);
fs.appendFileSync(path.join(B, 'calls.log'), args.join(' ') + '\\n');
if (args[0] === '--version') { console.log('4.0.0'); process.exit(0); }
if (args[0] === 'whoami') { console.log('You are logged in'); process.exit(0); }

// args: ['r2', 'object', 'put'|'delete', '<bucket>/<key>', ...]
const action = args[2];
const target = args[3];
const fileIdx = args.indexOf('--file');
const srcFile = fileIdx >= 0 ? args[fileIdx + 1] : '';

// Atomic counter dir entries so parallel puts increment reliably
const cntDir = path.join(B, '.counter');
fs.mkdirSync(cntDir, { recursive: true });
const seqFile = path.join(cntDir, \`\${Date.now()}-\${process.pid}-\${Math.random().toString(16).slice(2)}\`);
fs.writeFileSync(seqFile, '1');
const n = fs.readdirSync(cntDir).length;

const failAt = process.env.FAIL_AT ? Number(process.env.FAIL_AT) : 0;
if (failAt > 0 && n >= failAt) {
  process.stderr.write(\`network gone for account 0123456789abcdef0123456789abcdef \${srcFile || target}\\n\`);
  process.exit(1);
}

const dest = path.join(B, target);
if (action === 'put') {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(srcFile, dest);
} else if (action === 'delete') {
  if (!fs.existsSync(dest)) {
    process.stderr.write(\`NoSuchKey for account 0123456789abcdef0123456789abcdef \${dest}\\n\`);
    process.exit(1);
  }
  fs.unlinkSync(dest);
}
`;
  const wranglerPath = path.join(binDir, 'wrangler');
  await fs.writeFile(wranglerPath, fakeWranglerJs, { mode: 0o755 });

  // On non-macOS CI (ubuntu-latest), provide a tiny PNG decoder helper via PICTURE_DECODER_BIN
  let linuxDecoderPath = '';
  if (process.platform !== 'darwin') {
    linuxDecoderPath = path.join(binDir, 'png-decode-stub');
    const stubJs = `#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
const [inputPath, outDir, targetsRaw] = process.argv.slice(2);
const buf = fs.readFileSync(inputPath);
if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') {
  process.stderr.write('ERR:UNREADABLE_IMAGE\\n');
  process.exit(3);
}
const w = buf.readUInt32BE(16);
const h = buf.readUInt32BE(20);
const origLong = Math.max(w, h);
const targets = [...new Set(targetsRaw.split(',').map((x) => Math.min(Number(x), origLong)))].sort((a, b) => a - b);
const sizes = targets.map((maxSide) => {
  const scale = maxSide / origLong;
  const tw = Math.max(1, Math.round(w * scale));
  const th = Math.max(1, Math.round(h * scale));
  const pngPath = path.join(outDir, \`tier-\${maxSide}.png\`);
  fs.copyFileSync(inputPath, pngPath);
  return { w: tw, h: th, pngPath };
});
process.stdout.write(JSON.stringify({ width: w, height: h, sizes }));
`;
    await fs.writeFile(linuxDecoderPath, stubJs, { mode: 0o755 });
  }

  const runCli = (cliArgs, { failAt = 0, input = '' } = {}) => {
    fs.rm(path.join(bucketsDir, '.counter'), { recursive: true, force: true }).catch(() => {});
    try { execFileSync('rm', ['-rf', path.join(bucketsDir, '.counter')]); } catch {}
    const env = {
      ...process.env,
      PATH: `${binDir}:${process.env.PATH}`,
      FAKE_BUCKETS: bucketsDir,
      ...(failAt > 0 ? { FAIL_AT: String(failAt) } : {}),
      ...(linuxDecoderPath ? { PICTURE_DECODER_BIN: linuxDecoderPath } : {}),
    };
    if (!failAt) delete env.FAIL_AT;
    return spawnSync(process.execPath, [CLI, ...cliArgs], {
      cwd: ROOT,
      env,
      input,
      encoding: 'utf8',
    });
  };

  const listBucketFiles = async (bucketName) => {
    const dir = path.join(bucketsDir, bucketName);
    const out = [];
    async function walk(d) {
      let ents = [];
      try { ents = await fs.readdir(d, { withFileTypes: true }); } catch { return; }
      for (const e of ents) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) await walk(p);
        else out.push(path.relative(dir, p).replace(/\\/g, '/'));
      }
    }
    await walk(dir);
    return out.sort();
  };

  return { bucketsDir, cacheDir, runCli, listBucketFiles };
}

test('Review #27 Hold 1 & Point 3: preview before publish --remove, replaced picture, clean command with confirmation & scrubbed errors', async (t) => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'rev27-h1-'));
  t.after(() => fs.rm(tmp, { recursive: true, force: true }));
  const { cacheDir, runCli, listBucketFiles } = await setupPretendedWranglerEnv(tmp);
  const live = await startLiveStandIn(t, tmp);
  const inDir = path.join(tmp, 'in');
  const listPath = path.join(tmp, 'list.json');

  await fs.mkdir(path.join(inDir, 'Sea'), { recursive: true });
  await fs.writeFile(path.join(inDir, 'Sea', 'one.png'), makeSolidPng(800, 600, [40, 110, 180]));
  await fs.writeFile(path.join(inDir, 'Sea', 'two.png'), makeSolidPng(800, 600, [180, 90, 50]));
  await fs.writeFile(
    path.join(inDir, 'Sea', 'series.txt'),
    ['[one.png]', 'alt: First sea study', '[two.png]', 'alt: Second sea study'].join('\n'),
    'utf8'
  );

  let r = runCli(['preview', inDir, '--no-serve', '--cache-dir', cacheDir]);
  assert.equal(r.status, 0, r.stderr);
  r = runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal((await listBucketFiles('houx15-pictures-public')).length, 4);
  assert.equal((await listBucketFiles('houx15-pictures-originals')).length, 2);

  // Take out two.png, run preview --remove sea/two, then publish --remove sea/two
  await fs.rm(path.join(inDir, 'Sea', 'two.png'));
  r = runCli(['preview', inDir, '--no-serve', '--cache-dir', cacheDir, '--remove', 'sea/two']);
  assert.equal(r.status, 0, r.stderr);
  r = runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath, '--remove', 'sea/two']);
  assert.equal(r.status, 0, r.stderr);
  const manifestAfterRemove = JSON.parse(await fs.readFile(listPath, 'utf8'));
  assert.deepEqual(manifestAfterRemove.series[0].works.map((w) => w.id), ['one']);

  // Also replace one.png in place with corrected pixels
  await fs.writeFile(path.join(inDir, 'Sea', 'one.png'), makeSolidPng(800, 600, [20, 160, 130]));
  r = runCli(['preview', inDir, '--no-serve', '--cache-dir', cacheDir]);
  assert.equal(r.status, 0, r.stderr);
  r = runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /sea\/one/, 'Publish must name changed work sea/one');

  // Before `clean`, old files of two.png AND old replaced files of one.png are still in buckets (3 originals, 6 public)
  assert.equal((await listBucketFiles('houx15-pictures-public')).length, 6);
  assert.equal((await listBucketFiles('houx15-pictures-originals')).length, 3);

  await live.show(listPath);

  // `clean` without "yes" deletes nothing
  r = runCli(['clean', inDir, '--manifest', listPath], { input: 'no\n' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal((await listBucketFiles('houx15-pictures-public')).length, 6);

  // `clean` interrupted halfway (FAIL_AT=2) scrubs account ID from error and notes the 1st deletion
  r = runCli(['clean', inDir, '--manifest', listPath], { input: 'yes\n', failAt: 2 });
  assert.notEqual(r.status, 0);
  assert.doesNotMatch(r.stderr, /0123456789abcdef0123456789abcdef/, 'Failed deletion must scrub account ID');

  // Running `clean` again finishes deleting all unused files of both removed `two` and replaced `one`, mentioning browser caching
  r = runCli(['clean', inDir, '--manifest', listPath], { input: 'yes\n' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /browser|缓存|cache/i, 'clean must warn that browsers may cache seen images');

  const finalManifest = JSON.parse(await fs.readFile(listPath, 'utf8'));
  const activePubKeys = finalManifest.series[0].works[0].sizes.map((s) => s.path).sort();
  assert.deepEqual(await listBucketFiles('houx15-pictures-public'), activePubKeys);
  assert.equal((await listBucketFiles('houx15-pictures-originals')).length, 1);
});

test('Review #27 Hold 2 & Point 1: IDs are given once and kept (Chinese shared digits, two series with shared year, wave.jpg+wave.png, adding English names, renaming file)', async (t) => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'rev27-h2-'));
  t.after(() => fs.rm(tmp, { recursive: true, force: true }));
  const { cacheDir, runCli } = await setupPretendedWranglerEnv(tmp);
  const inDir = path.join(tmp, 'in');
  const listPath = path.join(tmp, 'list.json');

  const shDir = path.join(inDir, '上海 2024');
  const bjDir = path.join(inDir, '北京 2024');
  await fs.mkdir(shDir, { recursive: true });
  await fs.mkdir(bjDir, { recursive: true });

  await fs.writeFile(path.join(shDir, '春 1.png'), makeSolidPng(700, 500, [200, 80, 90]));
  await fs.writeFile(path.join(shDir, '秋 1.png'), makeSolidPng(700, 500, [210, 150, 40]));
  await fs.writeFile(path.join(shDir, 'wave.png'), makeSolidPng(700, 500, [40, 120, 200]));
  await fs.writeFile(path.join(shDir, 'wave.jpg'), makeSolidPng(700, 500, [60, 180, 190]));
  await fs.writeFile(
    path.join(shDir, 'series.txt'),
    [
      '[春 1.png]', 'alt: Spring 1',
      '[秋 1.png]', 'alt: Autumn 1',
      '[wave.png]', 'alt: Wave PNG',
      '[wave.jpg]', 'alt: Wave two',
    ].join('\n'),
    'utf8'
  );

  await fs.writeFile(path.join(bjDir, '胡同.png'), makeSolidPng(700, 500, [130, 130, 130]));
  await fs.writeFile(path.join(bjDir, 'series.txt'), ['[胡同.png]', 'alt: Hutong alley'].join('\n'), 'utf8');

  assert.equal(runCli(['preview', inDir, '--no-serve', '--cache-dir', cacheDir]).status, 0);
  assert.equal(runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath]).status, 0);

  const m1 = JSON.parse(await fs.readFile(listPath, 'utf8'));
  assert.equal(m1.series.length, 2, 'Two series with shared year 2024 must stay separate');
  const sh1 = m1.series.find((s) => s.name === '上海 2024');
  const bj1 = m1.series.find((s) => s.name === '北京 2024');
  assert.notEqual(sh1.id, bj1.id);
  assert.equal(sh1.works.length, 4);
  assert.equal(bj1.works.length, 1);

  const springId = sh1.works.find((w) => w.title === '春 1').id;
  const autumnId = sh1.works.find((w) => w.title === '秋 1').id;
  const hutongId = bj1.works[0].id;

  // Take out 春 1.png without --remove: 春 1 must stay in the list (reported missing), 秋 1 must NOT be duplicated!
  await fs.rm(path.join(shDir, '春 1.png'));
  assert.equal(runCli(['preview', inDir, '--no-serve', '--cache-dir', cacheDir]).status, 0);
  const pubAfterTakeout = runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath]);
  assert.equal(pubAfterTakeout.status, 0, pubAfterTakeout.stderr);
  assert.match(pubAfterTakeout.stdout, new RegExp(`${sh1.id}/${springId}`));

  const m2 = JSON.parse(await fs.readFile(listPath, 'utf8'));
  const sh2 = m2.series.find((s) => s.id === sh1.id);
  assert.equal(sh2.works.filter((w) => w.id === autumnId).length, 1, '秋 1 must appear once');
  assert.equal(sh2.works.some((w) => w.id === springId), true, '春 1 must remain until explicitly --remove-d');

  // Add English names to series and works, and rename 胡同.png -> 老胡同.png (unchanged content!)
  await fs.writeFile(
    path.join(shDir, 'series.txt'),
    [
      'en: Shanghai 2024',
      '[秋 1.png]', 'en: Autumn One', 'alt: Autumn 1',
      '[wave.png]', 'alt: Wave PNG',
      '[wave.jpg]', 'alt: Wave two',
    ].join('\n'),
    'utf8'
  );
  await fs.rename(path.join(bjDir, '胡同.png'), path.join(bjDir, '老胡同.png'));
  await fs.writeFile(path.join(bjDir, 'series.txt'), ['[老胡同.png]', 'alt: Hutong alley'].join('\n'), 'utf8');

  assert.equal(runCli(['preview', inDir, '--no-serve', '--cache-dir', cacheDir]).status, 0);
  assert.equal(runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath]).status, 0);

  const m3 = JSON.parse(await fs.readFile(listPath, 'utf8'));
  assert.equal(m3.series.length, 2, 'Adding English series name must not duplicate the series');
  const sh3 = m3.series.find((s) => s.id === sh1.id);
  assert.equal(sh3.works.length, 4, 'Adding English work title must not duplicate the work');
  const bj3 = m3.series.find((s) => s.id === bj1.id);
  assert.equal(bj3.works.length, 1, 'Renamed file with unchanged content must keep its single work entry');
  assert.equal(bj3.works[0].id, hutongId, 'Renamed file must keep its original work id');
  assert.equal(bj3.works[0].title, '老胡同');
});

test('Review #27 Hold 3, Hold 4, Point 1, Point 2 & Point 5: publish requires matching preview & alt text, hidden memory in folder survives .cache deletion, missing memory stops publish, and broken upload resumes', async (t) => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'rev27-h34-'));
  t.after(() => fs.rm(tmp, { recursive: true, force: true }));
  const { bucketsDir, cacheDir, runCli } = await setupPretendedWranglerEnv(tmp);
  const inDir = path.join(tmp, 'in');
  const listPath = path.join(tmp, 'list.json');

  await fs.mkdir(path.join(inDir, 'Sea'), { recursive: true });
  await fs.writeFile(path.join(inDir, 'Sea', 'one.png'), makeSolidPng(700, 500, [50, 90, 140]));

  // 1) Publish without any preview stops
  let r = runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath]);
  assert.notEqual(r.status, 0, 'Publish without preview must stop');

  // 2) Preview without alt text succeeds, then publish stops and names the work missing alt text
  r = runCli(['preview', inDir, '--no-serve', '--cache-dir', cacheDir]);
  assert.equal(r.status, 0, r.stderr);
  r = runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath]);
  assert.notEqual(r.status, 0, 'Publish with missing alt text must stop');
  assert.match(r.stderr, /one\.png|sea\/one/i);

  // 3) Add alt text, preview, then slip unpreviewed `private draft.png` into folder -> publish stops and names difference
  await fs.writeFile(path.join(inDir, 'Sea', 'series.txt'), ['[one.png]', 'alt: Sea horizon'].join('\n'), 'utf8');
  assert.equal(runCli(['preview', inDir, '--no-serve', '--cache-dir', cacheDir]).status, 0);
  await fs.writeFile(path.join(inDir, 'Sea', 'private draft.png'), makeSolidPng(700, 500, [99, 10, 10]));
  r = runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath]);
  assert.notEqual(r.status, 0, 'Publish must refuse unpreviewed files');
  assert.match(r.stderr, /private draft\.png/);
  await fs.rm(path.join(inDir, 'Sea', 'private draft.png'));

  // 4) Publish succeeds; memory lives in `<inDir>/.pictures-memory.json` (not only in `.cache`)
  r = runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath]);
  assert.equal(r.status, 0, r.stderr);
  const memFiles = (await fs.readdir(inDir)).filter((f) => f.startsWith('.'));
  assert.equal(memFiles.length, 1, 'Exactly one hidden memory file must live inside the pictures folder');

  // 5) Misspelt --remove, bare --remove without series/, and --remove while file still exists all stop clearly
  assert.notEqual(runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath, '--remove', 'sea/misspelt']).status, 0);
  assert.notEqual(runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath, '--remove', 'one']).status, 0);
  assert.notEqual(runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath, '--remove', 'sea/one']).status, 0);

  // 6) Delete `.cache` completely, add `Land/hill.png` + `Land/ridge.png`, break upload halfway (`FAIL_AT=3`), then resume
  await fs.rm(cacheDir, { recursive: true, force: true });
  await fs.mkdir(path.join(inDir, 'Land'), { recursive: true });
  await fs.writeFile(path.join(inDir, 'Land', 'hill.png'), makeSolidPng(700, 500, [80, 140, 70]));
  await fs.writeFile(path.join(inDir, 'Land', 'ridge.png'), makeSolidPng(700, 500, [110, 130, 90]));
  await fs.writeFile(path.join(inDir, 'Land', 'series.txt'), ['[hill.png]', 'alt: Green hill', '[ridge.png]', 'alt: Far ridge'].join('\n'), 'utf8');

  assert.equal(runCli(['preview', inDir, '--no-serve', '--cache-dir', cacheDir]).status, 0);
  await fs.writeFile(path.join(bucketsDir, 'calls.log'), '', 'utf8');
  r = runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath], { failAt: 4 });
  assert.notEqual(r.status, 0);
  const callsFirstTry = (await fs.readFile(path.join(bucketsDir, 'calls.log'), 'utf8')).split('\n').filter((l) => l.startsWith('r2 object put '));
  assert.ok(callsFirstTry.length >= 2, 'At least 1 upload succeeded before failure');

  await fs.writeFile(path.join(bucketsDir, 'calls.log'), '', 'utf8');
  r = runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath]);
  assert.equal(r.status, 0, r.stderr);
  const callsResume = (await fs.readFile(path.join(bucketsDir, 'calls.log'), 'utf8')).split('\n').filter((l) => l.startsWith('r2 object put '));
  // Land has 2 works * (1 orig + 2 sizes) = 6 objects total; Sea's 3 objects were remembered in .pictures-memory.json AND first try saved >=1 upload!
  assert.ok(callsResume.length < 6, `Resumed publish must skip already-uploaded objects (ran ${callsResume.length} puts instead of 6+)`);

  const mAfterCacheGone = JSON.parse(await fs.readFile(listPath, 'utf8'));
  assert.equal(mAfterCacheGone.series.some((s) => s.id === 'sea'), true, 'Deleting .cache must not drop earlier published works');

  // 7) If the hidden memory file is missing while the site list has works, publish says so and stops!
  await fs.rm(path.join(inDir, memFiles[0]));
  r = runCli(['publish', inDir, '--public-url', 'https://x.example.workers.dev', '--cache-dir', cacheDir, '--manifest', listPath]);
  assert.notEqual(r.status, 0, 'Missing memory file while site has works must stop publish');
});

// One pictures folder with short helpers for the tests below. A colour is a picture.
async function setupRound(t, name) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), name));
  t.after(() => fs.rm(tmp, { recursive: true, force: true }));
  const env = await setupPretendedWranglerEnv(tmp);
  const live = await startLiveStandIn(t, tmp);
  const inDir = path.join(tmp, 'in');
  const listPath = path.join(tmp, 'list.json');
  const memPath = path.join(inDir, '.pictures-memory.json');
  const run = (cmd, ...rest) => env.runCli([cmd, inDir, '--manifest', listPath, '--cache-dir', env.cacheDir,
    ...(cmd === 'preview' ? ['--no-serve'] : []), ...(cmd === 'publish' ? ['--public-url', 'https://x.example.workers.dev'] : []),
    ...rest.filter((x) => typeof x === 'string')], rest.find((x) => typeof x === 'object'));
  const ok = (...args) => { const r = run(...args); assert.equal(r.status, 0, r.stderr); return r.stdout; };
  return {
    ...env, live, inDir, listPath, memPath, run, ok,
    put: async (rel, rgb) => {
      await fs.mkdir(path.dirname(path.join(inDir, rel)), { recursive: true });
      await fs.writeFile(path.join(inDir, rel), makeSolidPng(300, 200, rgb));
      const dir = path.dirname(path.join(inDir, rel));
      const names = (await fs.readdir(dir)).filter((f) => f.endsWith('.png'));
      await fs.writeFile(path.join(dir, 'series.txt'), names.map((f) => `[${f}]\nalt: Picture ${f}`).join('\n'));
    },
    move: async (from, to) => {
      const text = `\n[${path.basename(to)}]\nalt: Picture ${path.basename(from)}\n`;
      await fs.mkdir(path.dirname(path.join(inDir, to)), { recursive: true });
      await fs.rename(path.join(inDir, from), path.join(inDir, to));
      await fs.appendFile(path.join(inDir, path.dirname(to), 'series.txt'), text);
    },
    both: (...args) => { ok('preview', ...args); return ok('publish', ...args); },
    refs: async () => JSON.parse(await fs.readFile(listPath, 'utf8')).series.flatMap((s) => s.works.map((w) => `${s.id}/${w.id}`)).sort(),
    paths: async () => JSON.parse(await fs.readFile(listPath, 'utf8')).series.flatMap((s) => s.works.flatMap((w) => w.sizes.map((z) => z.path))).sort(),
    cloud: async () => [...await env.listBucketFiles('houx15-pictures-originals'), ...await env.listBucketFiles('houx15-pictures-public')],
  };
}

test('Second look #27, 1: clean keeps what the live site shows, deletes nothing when it cannot read it, and names a broken upload as such', async (t) => {
  const f = await setupRound(t, 'rev27b-clean-');
  await f.put('Sea/one.png', [40, 110, 180]);
  await f.put('Sea/two.png', [180, 90, 50]);
  f.both();
  await f.live.show(f.listPath);
  await fs.rm(path.join(f.inDir, 'Sea/two.png'));
  await f.put('Sea/one.png', [20, 160, 130]);
  f.both('--remove', 'sea/two');
  const before = await f.cloud();
  assert.equal(before.length, 6);

  // The live site still has the old list: old pictures and their originals stay
  assert.match(f.ok('clean', '--yes'), /live site, kept: .*sea\//);
  assert.deepEqual(await f.cloud(), before);

  // Not reachable, not JSON, without pictureWorks, or with a damaged list
  for (const text of [null, '<html>', '{"version":7}', '{"pictureWorks":{"series":[{"id":"sea"}]}}']) {
    await (text === null ? f.live.gone() : f.live.raw(text));
    const r = f.run('clean', '--yes');
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Nothing deleted: cannot read the picture list of the live site/);
    assert.deepEqual(await f.cloud(), before);
  }

  // An upload that broke off is kept while it is the last preview, and is never called removed
  await f.live.show(f.listPath);
  await f.put('Sea/three.png', [5, 5, 90]);
  f.ok('preview');
  assert.notEqual(f.run('publish', { failAt: 2 }).status, 0);
  assert.doesNotMatch(f.ok('clean', { input: 'no\n' }), /three/);
  await fs.rm(path.join(f.inDir, 'Sea/three.png'));
  f.ok('preview');
  const out = f.ok('clean', '--yes');
  assert.match(out, /sea\/one \(replaced\)/);
  assert.match(out, /sea\/two \(removed\)/);
  assert.match(out, /sea\/three \(unfinished upload\)/);
  assert.equal((await f.cloud()).length, 2);
  assert.deepEqual(await f.listBucketFiles('houx15-pictures-public'), await f.paths());
});

test('Second look #27, 2: a renamed folder is the same series, a moved picture leaves its old series, a copy leaves the old one in place', async (t) => {
  const f = await setupRound(t, 'rev27b-move-');
  for (const [i, n] of ['one', 'two', 'three'].entries()) await f.put(`Sea/${n}.png`, [40 + i * 60, 110, 180]);
  await f.put('Land/hill.png', [80, 140, 70]);
  f.both();
  const refs = await f.refs();

  // Renamed, with one picture replaced and one taken out at the same time
  await fs.rename(path.join(f.inDir, 'Sea'), path.join(f.inDir, 'Ocean'));
  await f.put('Ocean/two.png', [1, 2, 3]);
  await fs.rm(path.join(f.inDir, 'Ocean/three.png'));
  assert.match(f.both(), /sea\/three/);
  assert.deepEqual(await f.refs(), refs);
  const list = JSON.parse(await fs.readFile(f.listPath, 'utf8'));
  assert.equal(list.series.find((s) => s.id === 'sea').name, 'Ocean');

  // Moved to another series; also when the upload breaks off in between
  await f.move('Ocean/one.png', 'Land/first.png');
  await f.put('Land/dale.png', [9, 99, 9]);
  f.ok('preview');
  assert.notEqual(f.run('publish', { failAt: 1 }).status, 0);
  assert.match(f.ok('publish'), /Moved to another series: sea\/one -> land\/first/);
  assert.deepEqual(await f.refs(), ['land/dale', 'land/first', 'land/hill', 'sea/three', 'sea/two']);

  // The same picture in both folders: the one in the old place stays, the copy is a new work
  await f.put('Air/copy.png', [80, 140, 70]);
  f.both();
  assert.deepEqual(await f.refs(), ['air/copy', 'land/dale', 'land/first', 'land/hill', 'sea/three', 'sea/two']);

  // Only one of three pictures is found in a new folder while the old folder is gone: it moved, the others stay listed
  await f.move('Land/dale.png', 'Field/dale.png');
  await fs.rename(path.join(f.inDir, 'Land'), path.join(path.dirname(f.inDir), 'put-away'));
  f.both();
  assert.deepEqual(await f.refs(), ['air/copy', 'field/dale', 'land/first', 'land/hill', 'sea/three', 'sea/two']);
});

test('Second look #27, 3: an unreadable memory stops every command untouched, an old one brings nothing back, a missing one neither loses nor doubles', async (t) => {
  const f = await setupRound(t, 'rev27b-memory-');
  await f.put('Sea/one.png', [40, 110, 180]);
  await f.put('Sea/two.png', [180, 90, 50]);
  await f.put('Sea/three.png', [90, 20, 150]);
  f.both();
  await f.live.show(f.listPath);
  const old = await fs.readFile(f.memPath, 'utf8');
  const oldList = await fs.readFile(f.listPath, 'utf8');
  await fs.rm(path.join(f.inDir, 'Sea/two.png'));
  f.both('--remove', 'sea/two');
  const good = await fs.readFile(f.memPath, 'utf8');
  const list = await fs.readFile(f.listPath, 'utf8');

  for (const bad of [good.slice(0, good.length / 2), '', '{}', '[]']) {
    await fs.writeFile(f.memPath, bad);
    for (const cmd of ['preview', 'publish', 'clean']) {
      const r = f.run(cmd, { input: 'yes\n' });
      assert.notEqual(r.status, 0, cmd);
      assert.match(r.stderr, /Cannot read "\.pictures-memory\.json".*backup/, cmd);
      assert.equal(await fs.readFile(f.memPath, 'utf8'), bad, cmd);
    }
  }
  assert.equal(await fs.readFile(f.listPath, 'utf8'), list);

  // An older memory: sea/two is named, not added; its files stay; putting the picture back brings it back
  await fs.writeFile(f.memPath, old);
  assert.match(f.ok('preview'), /not added: sea\/two .*put its picture into the folder/);
  assert.match(f.ok('publish'), /not added: sea\/two/);
  assert.deepEqual(await f.refs(), ['sea/one', 'sea/three']);
  await f.live.show(f.listPath);
  assert.doesNotMatch(f.ok('clean', { input: 'no\n' }), /two/);
  await f.put('Sea/two.png', [180, 90, 50]);
  f.both();
  assert.deepEqual(await f.refs(), ['sea/one', 'sea/three', 'sea/two']);
  assert.deepEqual(JSON.parse(await fs.readFile(f.listPath, 'utf8')).series[0].works.map((w) => w.sizes[0].path).sort(),
    JSON.parse(oldList).series[0].works.map((w) => w.sizes[0].path).sort());

  // No memory and no backup, one file renamed and one away meanwhile: stops with the way out, then recognises the pictures
  await fs.rm(f.memPath);
  await f.move('Sea/one.png', 'Sea/first.png');
  await fs.rename(path.join(f.inDir, 'Sea/two.png'), path.join(path.dirname(f.inDir), 'two.png'));
  assert.match(f.run('publish').stderr, /git pull.*--rebuild-memory/);
  assert.match(f.ok('preview'), /missing in \.pictures-memory\.json/);
  assert.match(f.run('publish').stderr, /--rebuild-memory/);
  const r = f.run('publish', '--rebuild-memory');
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /recognised for sea\/two\./);
  await fs.rename(path.join(path.dirname(f.inDir), 'two.png'), path.join(f.inDir, 'Sea/two.png'));
  f.ok('preview');
  f.ok('publish', '--rebuild-memory');
  assert.deepEqual(await f.refs(), ['sea/first', 'sea/three', 'sea/two']);
  f.both();
  assert.equal((await f.refs()).length, 3);
});

test('Second look #27: one ordinary round (publish, rename the series, replace one, take one out, publish, clean before and after the site is live)', async (t) => {
  const f = await setupRound(t, 'rev27b-round-');
  for (const [i, n] of ['one', 'two', 'three'].entries()) await f.put(`Sea/${n}.png`, [40 + i * 60, 110, 180]);
  f.both();
  await f.live.show(f.listPath);

  await fs.rename(path.join(f.inDir, 'Sea'), path.join(f.inDir, 'Ocean'));
  await f.put('Ocean/one.png', [7, 77, 7]);
  await fs.rm(path.join(f.inDir, 'Ocean/two.png'));
  assert.match(f.ok('preview'), /kept until publish --remove sea\/two/);
  const out = f.ok('publish', '--remove', 'sea/two');
  assert.match(out, /1 original\(s\), 1 public/);
  assert.match(out, /Removed from list: sea\/two/);
  assert.deepEqual(await f.refs(), ['sea/one', 'sea/three']);

  f.ok('clean', '--yes');
  assert.equal((await f.cloud()).length, 8, 'before the live list changes, nothing is deleted');
  await f.live.show(f.listPath);
  assert.match(f.ok('clean', '--yes'), /Cleaned 4 /);
  assert.deepEqual(await f.listBucketFiles('houx15-pictures-public'), await f.paths());
  assert.equal((await f.listBucketFiles('houx15-pictures-originals')).length, 2);
  assert.match(f.ok('clean', '--yes'), /No unused/);
  assert.match(f.both(), /0 original\(s\), 0 public/);
});

let kbBrowserPromise = null;
after(async () => {
  if (kbBrowserPromise) {
    const b = await kbBrowserPromise;
    await b.close().catch(() => {});
  }
});

test('Review #27 Hold 5 & Point 4: keyboard paging keeps focus on the same arrow, or moves to the other arrow when at boundary (box, series, and easel)', async (t) => {
  const TINY_WEBP = Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=', 'base64');
  // 8 series (2 box pages), series-1 has 14 works (3 series pages of 6,6,2), series-2 has 3 works (easel boundary check)
  const series = Array.from({ length: 8 }, (_, sIdx) => {
    const sid = `series-${sIdx + 1}`;
    const count = sIdx === 0 ? 14 : 3;
    return {
      id: sid,
      name: { en: `Series ${sIdx + 1}`, 'zh-CN': `系列 ${sIdx + 1}` },
      works: Array.from({ length: count }, (__, wIdx) => ({
        id: `w${wIdx + 1}`,
        width: 1200,
        height: 800,
        title: { en: `Work ${wIdx + 1}`, 'zh-CN': `作品 ${wIdx + 1}` },
        alt: { en: `Work ${wIdx + 1}`, 'zh-CN': `作品 ${wIdx + 1}` },
        sizes: [{ w: 640, h: 427, path: `w/${sid}-w${wIdx + 1}-640.webp` }],
      })),
    };
  });

  const populatedHouse = await buildLabHouseV7({
    pictureWorks: { baseUrl: '/__test-media', series },
  });
  const houseBuf = Buffer.from(JSON.stringify(populatedHouse), 'utf8');

  const lease = await acquireSharedTestSite(ROOT);
  t.after(() => lease.release());
  const siteDir = lease.siteDir;
  const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

  const srv = http.createServer(async (req, res) => {
    try {
      const dec = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      if (dec.startsWith('/__test-media/')) return res.writeHead(200, { 'Content-Type': 'image/webp' }).end(TINY_WEBP);
      if (dec === '/lab/house-v7-data.json') return res.writeHead(200, { 'Content-Type': 'application/json' }).end(houseBuf);
      const rel = dec.endsWith('/') ? dec + 'index.html' : dec;
      const fp = path.resolve(siteDir, '.' + rel);
      if (!fp.startsWith(siteDir)) return res.writeHead(403).end();
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' }).end(await fs.readFile(fp));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => srv.close());
  const port = srv.address().port;

  if (!kbBrowserPromise) kbBrowserPromise = chromium.launch({ headless: true });
  const browser = await kbBrowserPromise;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  t.after(() => ctx.close());
  const page = await ctx.newPage();

  // 1) Box paging: page 1 -> Enter on #v7-box-next -> page 2 (last page, next gone) -> focus on #v7-box-prev!
  await page.goto(`http://127.0.0.1:${port}/zh/#works`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#v7-box-next');
  await page.focus('#v7-box-next');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'v7-box-prev');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'v7-box-next');

  // 2) Series paging: page 1 -> Enter on #v7-series-next -> page 2 (focus STAYS on #v7-series-next!) -> Enter -> page 3 (last page, focus moves to #v7-series-prev!)
  await page.goto(`http://127.0.0.1:${port}/zh/#works/series-1`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#v7-series-next');
  await page.focus('#v7-series-next');
  await page.keyboard.press('Enter');
  assert.match(page.url(), /#works\/series-1\/p\/2$/);
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'v7-series-next');
  await page.keyboard.press('Enter');
  assert.match(page.url(), /#works\/series-1\/p\/3$/);
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'v7-series-prev');

  // 3) Easel paging: work 1 -> Enter on #v7-easel-next -> work 2 (focus STAYS on #v7-easel-next!) -> Enter -> work 3 (last work, focus moves to #v7-easel-prev!)
  await page.goto(`http://127.0.0.1:${port}/zh/#works/series-2/w1`, { waitUntil: 'networkidle' });
  await page.waitForSelector('#v7-easel-next');
  await page.focus('#v7-easel-next');
  await page.keyboard.press('Enter');
  assert.match(page.url(), /#works\/series-2\/w2$/);
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'v7-easel-next');
  await page.keyboard.press('Enter');
  assert.match(page.url(), /#works\/series-2\/w3$/);
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'v7-easel-prev');
  await page.keyboard.press('ArrowLeft');
  assert.match(page.url(), /#works\/series-2\/w2$/);
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'v7-easel-prev');
  await page.keyboard.press('ArrowLeft');
  assert.match(page.url(), /#works\/series-2\/w1$/);
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'v7-easel-next');
});
