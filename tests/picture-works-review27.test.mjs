import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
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
} else {
  process.stderr.write('only put is expected');
  process.exit(1);
}
`;
  const wranglerPath = path.join(binDir, 'wrangler');
  await fs.writeFile(wranglerPath, fakeWranglerJs, { mode: 0o755 });

  // Stand-in for the public address: the real Worker, reading the pretended public bucket. No request leaves this process.
  const publicStub = path.join(binDir, 'public-address.mjs');
  await fs.writeFile(publicStub, `
import fs from 'node:fs';
import worker from ${JSON.stringify(pathToFileURL(path.join(ROOT, 'workers/pictures/src/index.mjs')).href)};
const head = async (key) => fs.statSync(process.env.FAKE_BUCKETS + '/houx15-pictures-public/' + key, { throwIfNoEntry: false }) || null;
globalThis.fetch = async (url, init) => {
  const mode = process.env.PUBLIC_ADDRESS;
  if (mode === 'down' || !String(url).startsWith('https://x.example.workers.dev/')) throw new TypeError('fetch failed');
  if (mode?.startsWith('edit:')) fs.appendFileSync(mode.slice(5), '\\n'); // somebody else saves the site list meanwhile
  if (mode === 'error') return new Response(null, { status: 503 });
  if (mode === 'html') return new Response(null, { status: 200, headers: { 'content-type': 'text/html' } });
  if (mode === 'other') return new Response(null, { status: 404 });
  return worker.fetch(new Request(url, init), { PUBLIC_PICTURES: { head } });
};
`);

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

  const runCli = (cliArgs, { failAt = 0, input = '', address = '' } = {}) => {
    rmSync(path.join(bucketsDir, '.counter'), { recursive: true, force: true });
    return spawnSync(process.execPath, ['--import', pathToFileURL(publicStub).href, CLI, ...cliArgs], {
      cwd: ROOT,
      env: {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH}`,
        FAKE_BUCKETS: bucketsDir,
        FAIL_AT: String(failAt),
        PUBLIC_ADDRESS: address,
        ...(linuxDecoderPath ? { PICTURE_DECODER_BIN: linuxDecoderPath } : {}),
      },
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

// One pictures folder with short helpers. A colour is a picture; every publish ends with the same two questions:
// does the list show exactly the folder (each file with its own picture), and is every file on the list in the storage?
const EMPTY_LIST = '{"baseUrl":"","series":[]}';

async function setupRound(t, name) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), name));
  t.after(() => fs.rm(tmp, { recursive: true, force: true }));
  const env = await setupPretendedWranglerEnv(tmp);
  const inDir = path.join(tmp, 'in');
  const listPath = path.join(tmp, 'list.json');
  const at = (rel) => path.join(inDir, rel);
  await fs.mkdir(inDir);
  await fs.writeFile(listPath, EMPTY_LIST);
  const pictureOf = new Map(); // file content -> public paths, over the whole test

  const describe = async (dir) => {
    const names = (await fs.readdir(dir)).filter((f) => f.endsWith('.png'));
    await fs.writeFile(path.join(dir, 'series.txt'), names.map((f) => `[${f}]\nalt: Picture ${f}`).join('\n'));
  };
  const f = {
    ...env, tmp, inDir, listPath, at,
    run: (cmd, opts) => env.runCli([cmd, inDir, '--manifest', listPath, '--cache-dir', env.cacheDir,
      ...(cmd === 'preview' ? ['--no-serve'] : ['--public-url', 'https://x.example.workers.dev'])], opts),
    ok: (cmd, opts) => { const r = f.run(cmd, opts); assert.equal(r.status, 0, r.stderr); return r.stdout; },
    put: async (rel, rgb, size = [300, 200]) => {
      await fs.mkdir(path.dirname(at(rel)), { recursive: true });
      await fs.writeFile(at(rel), makeSolidPng(...size, rgb));
      await describe(path.dirname(at(rel)));
    },
    move: async (from, to) => {
      await fs.mkdir(path.dirname(at(to)), { recursive: true });
      await fs.rename(at(from), at(to));
      await describe(path.dirname(at(from)));
      await describe(path.dirname(at(to)));
    },
    list: async () => JSON.parse(await fs.readFile(listPath, 'utf8')),
    check: async () => {
      const inFolder = [];
      for (const dir of (await fs.readdir(inDir)).filter((x) => !x.startsWith('.'))) {
        for (const file of (await fs.readdir(at(dir))).filter((x) => x.endsWith('.png'))) {
          inFolder.push({ name: `${dir}/${file.slice(0, -4)}`, content: (await fs.readFile(at(`${dir}/${file}`))).toString('base64') });
        }
      }
      const works = (await f.list()).series.flatMap((s) => s.works.map((w) => ({ name: `${s.name}/${w.title}`, paths: w.sizes.map((z) => z.path) })));
      assert.deepEqual(works.map((w) => w.name).sort(), inFolder.map((x) => x.name).sort());
      const pub = await env.listBucketFiles('houx15-pictures-public');
      const originals = await env.listBucketFiles('houx15-pictures-originals');
      for (const { name: n, content } of inFolder) {
        const { paths } = works.find((w) => w.name === n);
        if (!pictureOf.has(content)) {
          assert.ok(![...pictureOf.values()].some((p) => p.includes(paths[0])), `${n} shows another picture`);
          pictureOf.set(content, paths);
        }
        assert.deepEqual(paths, pictureOf.get(content), `${n} shows its own picture`);
        assert.ok(paths.every((p) => pub.includes(p)), `${n} is in the storage`);
        const original = originals.find((o) => o.startsWith(`originals/${paths.at(-1).slice(2, 26)}.`));
        assert.equal((await fs.readFile(path.join(env.bucketsDir, 'houx15-pictures-originals', original))).toString('base64'), content);
      }
    },
    round: async () => {
      f.ok('preview');
      const out = f.ok('publish', { input: 'yes\n' });
      await f.check();
      return out;
    },
  };
  return f;
}

test('Pictures: an ordinary round (add, replace, rename a file and a series, move, copy, take out, put an old folder back)', async (t) => {
  const f = await setupRound(t, 'pic-round-');
  await f.put('Sea/one.png', [40, 110, 180]);
  await f.put('Sea/two.png', [180, 90, 50]);
  await f.put('上海 2024/春 1.png', [200, 80, 90]);
  await f.put('上海 2024/秋 1.png', [210, 150, 40]);
  await f.put('北京 2024/胡同.png', [130, 130, 130]);
  assert.match(await f.round(), /New \(5\):[\s\S]*Sea \/ one[\s\S]*5 original\(s\), 5 public/);
  const first = await f.list();
  assert.equal(new Set(first.series.map((s) => s.id)).size, 3);
  const backup = path.join(f.tmp, 'backup');
  await fs.cp(f.inDir, backup, { recursive: true });

  // Nothing new: nothing asked, nothing sent
  const same = f.ok('publish');
  assert.match(same, /stays as it is[\s\S]*0 original\(s\), 0 public/);
  assert.deepEqual(await f.list(), first);

  // Replace: asks; anything but yes leaves everything as it was
  await f.put('Sea/one.png', [20, 160, 130]);
  f.ok('preview');
  assert.match(f.ok('publish', { input: '\n' }), /Changed \(1\):\n {2}- Sea \/ one[\s\S]*Cancelled/);
  assert.deepEqual(await f.list(), first);
  const oldOne = first.series.find((s) => s.name === 'Sea').works[0].sizes[0].path;
  const replaced = f.ok('publish', { input: 'yes\n' });
  assert.match(replaced, /1 original\(s\), 1 public/);
  assert.ok(replaced.includes(`- ${oldOne}`) && replaced.includes(`- originals/${oldOne.slice(2, 26)}.*`), 'names the files no longer used');
  await f.check();

  // Rename a file, rename a series, move, copy: never a second upload, and nothing is called unused
  await f.move('Sea/two.png', 'Sea/second.png');
  assert.match(await f.round(), /New \(1\):\n {2}- Sea \/ second\nWill disappear from the site \(1\):\n {2}- Sea \/ two\n/);
  await fs.rename(f.at('Sea'), f.at('Ocean'));
  await f.move('上海 2024/春 1.png', '北京 2024/春 1.png');
  await fs.mkdir(f.at('Copies'));
  await fs.copyFile(f.at('北京 2024/胡同.png'), f.at('Copies/again.png'));
  await f.move('Copies/again.png', 'Copies/copy.png');
  const moved = await f.round();
  assert.match(moved, /0 original\(s\), 0 public/);
  assert.doesNotMatch(moved, /No longer used/);

  // Take out; its files are named and stay in the storage
  await fs.rm(f.at('Ocean/second.png'));
  assert.match(await f.round(), /disappear from the site \(1\):\n {2}- Ocean \/ second\n[\s\S]*No longer used[\s\S]*- w\//);

  // Put the old folder back, with a cold and a warm cache: the first list again, and nothing to send
  await fs.rm(f.inDir, { recursive: true });
  await fs.cp(backup, f.inDir, { recursive: true });
  await fs.rm(f.cacheDir, { recursive: true });
  assert.match(await f.round(), /0 original\(s\), 0 public/);
  assert.deepEqual(await f.list(), first);

  // A file deleted by hand in the storage comes back by itself with the next publish
  await fs.rm(path.join(f.bucketsDir, 'houx15-pictures-public', oldOne));
  assert.match(await f.round(), /1 original\(s\), 1 public/);

  // An empty folder shows itself before anything happens
  await fs.rm(f.inDir, { recursive: true });
  await fs.mkdir(f.inDir);
  f.ok('preview');
  assert.match(f.ok('publish', { input: 'no\n' }), /disappear from the site \(5\)[\s\S]*Cancelled/);
  assert.deepEqual(await f.list(), first);
});

test('Pictures: an upload that breaks off goes on, and a silent or wrong public address stops before the list changes', async (t) => {
  const f = await setupRound(t, 'pic-broken-');
  await f.put('Land/hill.png', [80, 140, 70], [800, 600]);
  await f.put('Land/ridge.png', [110, 130, 90], [800, 600]);
  f.ok('preview');
  for (const address of ['down', 'error', 'html']) {
    const r = f.run('publish', { address });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /public address .* does not answer as expected/);
    assert.equal(await fs.readFile(f.listPath, 'utf8'), EMPTY_LIST);
    assert.equal((await f.listBucketFiles('houx15-pictures-originals')).length, 0);
  }

  // An original always comes before its sizes, so sizes in the storage never lack their original
  for (const failAt of [1, 2, 3, 4, 5, 6]) {
    const r = f.run('publish', { failAt });
    if (r.status === 0) break;
    assert.doesNotMatch(r.stderr, /0123456789abcdef0123456789abcdef|\/var\/|\/tmp\//, 'error text is cleaned');
    assert.equal(await fs.readFile(f.listPath, 'utf8'), EMPTY_LIST);
    const originals = await f.listBucketFiles('houx15-pictures-originals');
    const largest = JSON.parse(await fs.readFile(path.join(f.cacheDir, 'pictureWorks.preview.json'), 'utf8')).series[0].works.map((w) => w.sizes.map((z) => z.path));
    for (const key of await f.listBucketFiles('houx15-pictures-public')) {
      const own = largest.find((sizes) => sizes.includes(key)).at(-1);
      assert.ok(originals.some((o) => o.includes(own.slice(2, 26))));
    }
  }
  f.ok('publish');
  await f.check();
  assert.match(f.ok('publish'), /0 original\(s\), 0 public/);

  // Uploaded, but the address belongs to something else: the list stays
  const before = await f.list();
  await f.put('Land/dale.png', [9, 99, 9]);
  f.ok('preview');
  const r = f.run('publish', { address: 'other' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /does not show it/);
  assert.deepEqual(await f.list(), before);
});

test('Pictures: only what was previewed, with alt text, is published', async (t) => {
  const f = await setupRound(t, 'pic-preview-');
  await f.put('Sea/one.png', [50, 90, 140]);
  assert.match(f.run('publish').stderr, /before preview/);
  await fs.rm(f.at('Sea/series.txt'));
  f.ok('preview');
  assert.match(f.run('publish').stderr, /missing alt text \(Sea\/one\.png\)/);
  await f.put('Sea/one.png', [50, 90, 140]);
  assert.match(f.run('publish').stderr, /changed "Sea\/one\.png"/);
  f.ok('preview');
  await f.put('Sea/private draft.png', [99, 10, 10]);
  assert.match(f.run('publish').stderr, /added "Sea\/private draft\.png"/);
  await f.move('Sea/private draft.png', '../draft.png');
  await fs.appendFile(f.at('Sea/series.txt'), '\n');
  f.ok('publish');
  await fs.writeFile(f.at('Sea/series.txt'), `en: The Sea\n${await fs.readFile(f.at('Sea/series.txt'), 'utf8')}`);
  assert.match(f.run('publish').stderr, /changed order or series name/);
  f.ok('preview');
  assert.match(f.ok('publish', { input: 'yes\n' }), /Changed \(1\):\n {2}- Sea \(series name\)/);

  // A damaged site list stops and stays as it is; a damaged cached picture is never sent
  await fs.writeFile(f.listPath, '{"series":[');
  assert.match(f.run('publish', { input: 'yes\n' }).stderr, /Cannot read "list\.json"; nothing was changed/);
  assert.equal(await fs.readFile(f.listPath, 'utf8'), '{"series":[');
  await fs.writeFile(f.listPath, EMPTY_LIST);
  await f.put('Sea/two.png', [1, 60, 9]);
  f.ok('preview');
  const dir = path.join(f.cacheDir, 'public/w');
  for (const x of await fs.readdir(dir)) await fs.truncate(path.join(dir, x), 40);
  assert.match(f.run('publish').stderr, /damaged in the local cache/);
  f.ok('preview');
  f.ok('publish');
});

test('Pictures: a missing site list is never read as an empty one', async (t) => {
  const f = await setupRound(t, 'pic-list-missing-');
  await f.put('Sea/one.png', [50, 90, 140]);
  f.ok('preview');
  await fs.rm(f.listPath);
  const r = f.run('publish', { input: 'yes\n' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /site list "list\.json" is missing.*git restore/);
  await assert.rejects(fs.access(f.listPath));
  assert.deepEqual(await f.listBucketFiles('houx15-pictures-originals'), []);
});

test('Pictures: a site list that changed since it was compared is left alone, and the next run goes on', async (t) => {
  const f = await setupRound(t, 'pic-list-changed-');
  await f.put('Sea/one.png', [50, 90, 140]);
  f.ok('preview');
  const r = f.run('publish', { address: `edit:${f.listPath}` });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /changed by something else.*run publish again/);
  assert.equal((await fs.readFile(f.listPath, 'utf8')).trimEnd(), EMPTY_LIST);
  await assert.rejects(fs.access(`${f.listPath}.new`));
  assert.match(f.ok('publish'), /0 original\(s\), 0 public/);
  await f.check();
});

test('Pictures: the new site list is written beside the old one and renamed over it', async (t) => {
  const f = await setupRound(t, 'pic-list-rename-');
  await f.put('Sea/one.png', [50, 90, 140]);
  f.ok('preview');
  const oldFile = path.join(f.tmp, 'old-list'); // a second name of the old file: it would change too if publish wrote into it
  await fs.link(f.listPath, oldFile);
  f.ok('publish');
  await f.check();
  assert.equal(await fs.readFile(oldFile, 'utf8'), EMPTY_LIST);
  await assert.rejects(fs.access(`${f.listPath}.new`));
});

test('Pictures: the ways of losing or mixing up a picture found in the reviews of #27', async (t) => {
  // Third look 1 and second look 1: no command deletes, so versions A, B and C all stay for a live page or a waiting PR
  const f = await setupRound(t, 'pic-reviews-');
  const versions = [];
  for (const rgb of [[200, 0, 0], [0, 0, 200], [0, 200, 0]]) {
    await f.put('Sea/one.png', rgb);
    await f.round();
    versions.push((await f.list()).series[0].works[0].sizes[0].path);
  }
  assert.deepEqual(await f.listBucketFiles('houx15-pictures-public'), [...versions].sort());
  assert.match(f.runCli(['clean', f.inDir]).stderr, /Unknown subcommand/);

  // Third look 2: blue is put away, red becomes Bay/two while Sea goes away
  await f.put('Sea/one.png', [200, 0, 0]);
  await f.put('Sea/two.png', [0, 0, 200]);
  await f.round();
  const saved = path.join(f.tmp, 'saved');
  await fs.cp(f.inDir, saved, { recursive: true });
  await fs.rm(f.at('Sea/two.png'));
  await f.move('Sea/one.png', 'Bay/two.png');
  await fs.rm(f.at('Sea'), { recursive: true });
  assert.match(await f.round(), /disappear from the site \(2\):\n {2}- Sea \/ one\n {2}- Sea \/ two\n/);

  // Third look 3 and 4: an older folder comes back, with a warm cache, also after its files were deleted by hand
  const restore = async () => { await fs.rm(f.inDir, { recursive: true }); await fs.cp(saved, f.inDir, { recursive: true }); };
  await restore();
  await f.round();
  await f.put('Sea/one.png', [0, 0, 200]);
  await f.round();
  await restore();
  await f.round();
  await fs.rm(f.at('Sea/one.png'));
  await f.round();
  await fs.rm(path.join(f.bucketsDir, 'houx15-pictures-public', versions[0]));
  await restore();
  assert.match(await f.round(), /1 original\(s\), 1 public/);

  // Second look 3: a memory file left from an earlier version, readable or not, plays no part
  await fs.writeFile(f.at('.pictures-memory.json'), '{"version":2,"works":');
  await fs.rm(f.at('Sea/two.png'));
  await f.round();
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
