import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { isDeepStrictEqual, promisify } from 'node:util';
import { chromium } from 'playwright';
import { validatePictureWorksData } from './validate-house-data.mjs';

const execFileAsync = promisify(execFile);

export const SUPPORTED_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.heic', '.heif', '.webp', '.tif', '.tiff',
]);

const ORIGINAL_MIME_BY_EXT = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.heic': 'image/heic', '.heif': 'image/heif', '.webp': 'image/webp',
  '.tif': 'image/tiff', '.tiff': 'image/tiff',
};

const PUBLIC_LONG_SIDES = [640, 1600, 2560];
const PARALLEL = 4;
const SITE_LIST = path.resolve('src/_data/pictureWorks.json');
const PREVIEW_FILE = 'last-preview.json';

export class PicturePipelineError extends Error {
  constructor(sentence) {
    super(String(sentence).replace(/\s+/g, ' ').trim());
    this.name = 'PicturePipelineError';
  }
}

const sha256Hex = (input) => crypto.createHash('sha256').update(input).digest('hex');

export function scrubSecretsFromCliMessage(raw) {
  return String(raw || '')
    .replace(/\b[a-f0-9]{32,64}\b/gi, '<redacted-id>')
    .replace(/(?:\/private)?\/(?:Users|home|var\/folders|tmp)\/[^\s"']+/g, '<local-path>')
    .replace(/\s+/g, ' ')
    .trim();
}

// Native macOS ImageIO + CoreGraphics + ColorSync helper:
// Decodes JPEG, PNG, HEIC/HEIF, WebP, TIFF; applies EXIF orientation (1..8);
// converts Display P3 / Adobe RGB / CMYK / 16-bit into sRGB; writes pixel-only PNG tiers.
const SWIFT_DECODER_SOURCE = `
import Foundation
import ImageIO
import CoreGraphics
import UniformTypeIdentifiers

struct OutputSpec: Codable { let width: Int; let height: Int; let sizes: [SizeOut] }
struct SizeOut: Codable { let w: Int; let h: Int; let pngPath: String }

let args = CommandLine.arguments
guard args.count >= 4 else { fputs("ERR:BAD_ARGS\\n", stderr); exit(2) }
let inputUrl = URL(fileURLWithPath: args[1])
let outDir = args[2]
let targets = args[3].split(separator: ",").compactMap { Int($0) }

guard let src = CGImageSourceCreateWithURL(inputUrl as CFURL, [kCGImageSourceShouldCache: false] as CFDictionary),
      CGImageSourceGetCount(src) >= 1,
      let baseImg = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
    fputs("ERR:UNREADABLE_IMAGE\\n", stderr); exit(3)
}

let props = (CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any]) ?? [:]
let rawW = (props[kCGImagePropertyPixelWidth] as? Int) ?? baseImg.width
let rawH = (props[kCGImagePropertyPixelHeight] as? Int) ?? baseImg.height
let orient = (props[kCGImagePropertyOrientation] as? Int) ?? 1
let uprightW = (orient >= 5 && orient <= 8) ? rawH : rawW
let uprightH = (orient >= 5 && orient <= 8) ? rawW : rawH
guard uprightW > 0 && uprightH > 0, let srgb = CGColorSpace(name: CGColorSpace.sRGB) else {
    fputs("ERR:INVALID\\n", stderr); exit(3)
}

let origLong = max(uprightW, uprightH)
let effectiveTargets = Array(Set(targets.map { min($0, origLong) })).sorted()
var writtenSizes: [SizeOut] = []

for maxSide in effectiveTargets {
    let opts: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceShouldCacheImmediately: true,
        kCGImageSourceThumbnailMaxPixelSize: maxSide
    ]
    guard let oriented = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { exit(5) }
    let w = oriented.width, h = oriented.height
    let a = oriented.alphaInfo
    let hasAlpha = (a == .premultipliedFirst || a == .premultipliedLast || a == .first || a == .last)
    let info: UInt32 = hasAlpha ? CGImageAlphaInfo.premultipliedLast.rawValue : CGImageAlphaInfo.noneSkipLast.rawValue
    guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: srgb, bitmapInfo: info) else { exit(5) }
    ctx.interpolationQuality = .high
    ctx.draw(oriented, in: CGRect(x: 0, y: 0, width: w, height: h))
    let outPng = (outDir as NSString).appendingPathComponent("tier-\\(maxSide).png")
    guard let srgbImg = ctx.makeImage(),
          let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: outPng) as CFURL, UTType.png.identifier as CFString, 1, nil) else { exit(5) }
    CGImageDestinationAddImage(dest, srgbImg, nil)
    guard CGImageDestinationFinalize(dest) else { exit(5) }
    writtenSizes.append(SizeOut(w: w, h: h, pngPath: outPng))
}
FileHandle.standardOutput.write(try JSONEncoder().encode(OutputSpec(width: uprightW, height: uprightH, sizes: writtenSizes)))
`;

async function ensureCompiledSwiftDecoder(cacheDir) {
  if (process.env.PICTURE_DECODER_BIN) return process.env.PICTURE_DECODER_BIN;
  if (process.platform !== 'darwin') {
    throw new PicturePipelineError('Picture decoding requires macOS ImageIO (or PICTURE_DECODER_BIN in Linux tests).');
  }
  const binDir = path.join(cacheDir, 'bin');
  const binPath = path.join(binDir, `picture-decode-${sha256Hex(SWIFT_DECODER_SOURCE).slice(0, 12)}`);
  try {
    await fs.access(binPath);
    return binPath;
  } catch {
    await fs.mkdir(binDir, { recursive: true });
    const swiftPath = `${binPath}.swift`;
    await fs.writeFile(swiftPath, SWIFT_DECODER_SOURCE, 'utf8');
    try {
      execFileSync('/usr/bin/swiftc', ['-O', swiftPath, '-o', binPath], { stdio: 'pipe' });
    } finally {
      await fs.rm(swiftPath, { force: true }).catch(() => {});
    }
    return binPath;
  }
}

// Retains only VP8 / VP8L / ALPH / flag-cleared VP8X chunks; drops EXIF, XMP , ICCP, and unknown chunks.
export function stripWebpMetadataChunks(webpBuf) {
  if (!Buffer.isBuffer(webpBuf) || webpBuf.length < 20
      || webpBuf.toString('ascii', 0, 4) !== 'RIFF'
      || webpBuf.toString('ascii', 8, 12) !== 'WEBP') {
    throw new PicturePipelineError('Encoded output is not a valid RIFF WEBP container.');
  }
  const kept = [];
  let offset = 12;
  while (offset + 8 <= webpBuf.length) {
    const cc = webpBuf.toString('ascii', offset, offset + 4);
    const sz = webpBuf.readUInt32LE(offset + 4);
    const end = offset + 8 + sz;
    if (end > webpBuf.length) throw new PicturePipelineError('Corrupt RIFF chunk length in WebP output.');
    const padded = end + (sz % 2);
    if (cc === 'VP8 ' || cc === 'VP8L' || cc === 'ALPH') {
      kept.push(Buffer.from(webpBuf.subarray(offset, Math.min(padded, webpBuf.length))));
    } else if (cc === 'VP8X') {
      const copy = Buffer.from(webpBuf.subarray(offset, Math.min(padded, webpBuf.length)));
      if (copy.length >= 12) copy[8] &= ~(0x20 | 0x08 | 0x04);
      kept.push(copy);
    }
    offset = padded;
  }
  if (kept.length === 0) throw new PicturePipelineError('Encoded WebP contained no image bitstream.');
  const head = Buffer.alloc(12);
  head.write('RIFF', 0, 'ascii');
  head.writeUInt32LE(4 + kept.reduce((s, c) => s + c.length, 0), 4);
  head.write('WEBP', 8, 'ascii');
  return Buffer.concat([head, ...kept]);
}

const asciiSlug = (raw) => String(raw || '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

// An id depends on the folder or file name alone, never on neighbours, content or earlier runs.
const idFromName = (name, readable = name) => [asciiSlug(readable), sha256Hex(name.normalize('NFC')).slice(0, 6)].filter(Boolean).join('-');

function makeBilingual(primary, enOptional) {
  const p = String(primary ?? '').trim();
  const e = String(enOptional ?? '').trim();
  if (!p && !e) return null;
  return (p && e && p !== e) ? { en: e, 'zh-CN': p } : (p || e);
}

export function parseTextSidecar(rawText, label = 'series.txt') {
  const res = { en: null, order: [], works: new Map() };
  let cur = null;
  String(rawText || '').split(/\r?\n/).forEach((line, idx) => {
    const t = line.trim();
    if (!t || t.startsWith('#')) return;
    const sec = /^\[(.+)\]$/.exec(t);
    if (sec) {
      cur = sec[1].trim();
      if (!res.works.has(cur)) res.works.set(cur, {});
      return;
    }
    const colon = t.indexOf(':');
    if (colon <= 0) {
      throw new PicturePipelineError(`Cannot read "${label}" at line ${idx + 1}: expected "key: value" or "[filename]".`);
    }
    const k = t.slice(0, colon).trim().toLowerCase();
    const v = t.slice(colon + 1).trim();
    if (!cur) {
      if (k === 'en') res.en = v || null;
      else if (k === 'order') res.order = v.split(',').map((s) => s.trim()).filter(Boolean);
      else throw new PicturePipelineError(`Cannot read "${label}" at line ${idx + 1}: unknown series field "${k}".`);
      return;
    }
    const w = res.works.get(cur);
    if (k === 'title') { w.title = /^(?:none|null|-)$/i.test(v) || !v ? null : v; w.titleExplicit = true; }
    else if (k === 'en') w.en = /^(?:none|null|-)$/i.test(v) || !v ? null : v;
    else if (k === 'year') w.year = v || null;
    else if (k === 'text') w.text = v || null;
    else if (k === 'text_en') w.textEn = v || null;
    else if (k === 'alt') w.alt = v || null;
    else if (k === 'alt_en') w.altEn = v || null;
    else throw new PicturePipelineError(`Cannot read "${label}" at line ${idx + 1}: unknown work field "${k}".`);
  });
  return res;
}

function sortByOrder(items, orderList, keysFn) {
  if (!orderList?.length) return items;
  const rank = new Map(orderList.map((n, i) => [n.toLowerCase(), i]));
  return [...items].sort((a, b) => {
    const ra = keysFn(a).map((k) => rank.get(k.toLowerCase())).find((r) => r !== undefined);
    const rb = keysFn(b).map((k) => rank.get(k.toLowerCase())).find((r) => r !== undefined);
    return (ra ?? 1e9) - (rb ?? 1e9);
  });
}

const formatManifestWork = (id, e) => ({
  id,
  width: e.width,
  height: e.height,
  ...(e.title ? { title: e.title } : {}),
  ...(e.year ? { year: String(e.year) } : {}),
  ...(e.note ? { note: e.note } : {}),
  alt: e.alt,
  sizes: e.sizes.map((s) => ({ w: s.w, h: s.h, path: s.path })),
});

// The folder is the truth: series = subfolder, work = file.
async function scanFolder(folderPath) {
  const absFolder = path.resolve(folderPath);
  const st = await fs.stat(absFolder).catch(() => null);
  if (!st?.isDirectory()) {
    throw new PicturePipelineError(`Pictures folder does not exist: "${path.basename(absFolder)}".`);
  }
  const collator = new Intl.Collator('zh-Hans-u-kn-true', { numeric: true, sensitivity: 'base' });
  let rootOrder = [];
  const folderNames = [];
  for (const ent of await fs.readdir(absFolder, { withFileTypes: true })) {
    if (ent.name.startsWith('.')) continue;
    if (ent.isFile()) {
      if (ent.name.toLowerCase() === 'series.txt') {
        rootOrder = parseTextSidecar(await fs.readFile(path.join(absFolder, ent.name), 'utf8'), 'series.txt').order;
        continue;
      }
      throw new PicturePipelineError(`Place "${ent.name}" inside a series subfolder rather than at the top level.`);
    }
    if (ent.isDirectory()) folderNames.push(ent.name);
  }

  folderNames.sort((a, b) => collator.compare(a, b));
  const scanned = [];
  for (const folder of sortByOrder(folderNames, rootOrder, (d) => [d])) {
    const seriesDir = path.join(absFolder, folder);
    let sidecar = { en: null, order: [], works: new Map() };
    const files = [];

    for (const ent of await fs.readdir(seriesDir, { withFileTypes: true })) {
      if (ent.name.startsWith('.')) continue;
      if (ent.isDirectory()) throw new PicturePipelineError(`Cannot process "${folder}/${ent.name}": nested subfolders are not supported.`);
      if (!ent.isFile()) continue;
      if (ent.name.toLowerCase() === 'series.txt') {
        sidecar = parseTextSidecar(await fs.readFile(path.join(seriesDir, ent.name), 'utf8'), `${folder}/series.txt`);
        continue;
      }
      const ext = path.extname(ent.name).toLowerCase();
      if (!SUPPORTED_EXTENSIONS.has(ext)) {
        throw new PicturePipelineError(`Cannot process "${folder}/${ent.name}": unsupported format "${ext || 'none'}" (expected jpg, png, heic, webp, or tiff).`);
      }
      files.push(ent.name);
    }
    if (files.length === 0) continue;

    files.sort((a, b) => collator.compare(a, b));
    const works = [];
    for (const fileName of sortByOrder(files, sidecar.order, (f) => [f, path.basename(f, path.extname(f))])) {
      const stem = path.basename(fileName, path.extname(fileName));
      const meta = sidecar.works.get(fileName) || sidecar.works.get(stem)
        || [...sidecar.works.entries()].find(([k]) => k.toLowerCase() === fileName.toLowerCase() || k.toLowerCase() === stem.toLowerCase())?.[1] || {};
      const primaryTitle = meta.titleExplicit ? meta.title : stem;
      const explicitAlt = makeBilingual(meta.alt, meta.altEn);
      works.push({
        id: idFromName(fileName, stem),
        file: `${folder}/${fileName}`,
        origSha256: sha256Hex(await fs.readFile(path.join(seriesDir, fileName))),
        title: makeBilingual(primaryTitle, meta.en),
        year: meta.year || null,
        note: makeBilingual(meta.text, meta.textEn),
        alt: explicitAlt || makeBilingual(primaryTitle || meta.en || `${folder} — ${stem}`, meta.en),
        hasExplicitAlt: Boolean(explicitAlt),
      });
    }
    scanned.push({ id: idFromName(folder), name: makeBilingual(folder, sidecar.en) || folder, works });
  }
  return scanned;
}

// A public size carries the hash of its content in its name, so a cached file can be checked by itself.
const isCached = async (publicDir, key) => {
  const buf = await fs.readFile(path.join(publicDir, key)).catch(() => null);
  return buf !== null && path.basename(key).startsWith(`${sha256Hex(buf).slice(0, 24)}-`);
};

async function createWebpEncoder() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.setContent('<!doctype html><meta charset="utf-8"><canvas id="c"></canvas>');
  return {
    async encodePngToWebp(pngPath, quality = 0.88) {
      const src = (await fs.readFile(pngPath)).toString('base64');
      const webpB64 = await page.evaluate(async ({ s, q }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${s}`;
        await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
        const c = document.getElementById('c');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const ctx = c.getContext('2d', { colorSpace: 'srgb' });
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0);
        const u = c.toDataURL('image/webp', q);
        return u.slice(u.indexOf(',') + 1);
      }, { s: src, q: quality });
      return stripWebpMetadataChunks(Buffer.from(webpB64, 'base64'));
    },
    async close() {
      await context.close().catch(() => {});
      await browser.close().catch(() => {});
    },
  };
}

function buildManifest(baseUrl, series) {
  const manifest = { baseUrl, series: series.map((s) => ({ id: s.id, name: s.name, works: s.works.map((w) => formatManifestWork(w.id, w)) })) };
  validatePictureWorksData(manifest);
  return manifest;
}

const readJsonIfThere = async (file) => {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw new PicturePipelineError(`Cannot read "${path.basename(file)}"; nothing was changed.`);
  }
};

export async function previewPictures({
  folderPath,
  cacheDir = path.resolve('.cache/picture-works'),
} = {}) {
  const absCache = path.resolve(cacheDir);
  const publicDir = path.join(absCache, 'public');
  const series = await scanFolder(folderPath);
  const works = series.flatMap((s) => s.works);
  await fs.mkdir(path.join(publicDir, 'w'), { recursive: true });

  // Pictures of the last preview are reused by content while their sizes are still in the cache.
  const last = await readJsonIfThere(path.join(absCache, PREVIEW_FILE)).catch(() => null);
  const encoded = new Map();
  for (const w of (last || []).flatMap((s) => s.works)) {
    const there = await Promise.all(w.sizes.map((sz) => isCached(publicDir, sz.path)));
    if (there.every(Boolean)) encoded.set(w.origSha256, { width: w.width, height: w.height, sizes: w.sizes });
  }

  const needsEncode = works.some((w) => !encoded.has(w.origSha256));
  const decoderBin = needsEncode ? await ensureCompiledSwiftDecoder(absCache) : null;
  const encoder = needsEncode ? await createWebpEncoder() : null;
  let processedCount = 0;
  try {
    for (const wk of works) {
      if (!encoded.has(wk.origSha256)) {
        const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'houx15-tier-'));
        try {
          let out;
          try {
            out = execFileSync(decoderBin, [path.join(path.resolve(folderPath), wk.file), tmpDir, PUBLIC_LONG_SIDES.join(',')], { stdio: ['ignore', 'pipe', 'pipe'] });
          } catch {
            throw new PicturePipelineError(`Cannot process "${wk.file}": file is corrupt or not a readable image.`);
          }
          const dec = JSON.parse(out.toString('utf8'));
          const sizes = [];
          for (const tier of dec.sizes) {
            const webp = await encoder.encodePngToWebp(tier.pngPath, 0.88);
            const relKey = `w/${sha256Hex(webp).slice(0, 24)}-${Math.max(tier.w, tier.h)}.webp`;
            await fs.writeFile(path.join(publicDir, relKey), webp);
            sizes.push({ w: tier.w, h: tier.h, path: relKey });
          }
          sizes.sort((a, b) => Math.max(a.w, a.h) - Math.max(b.w, b.h));
          encoded.set(wk.origSha256, { width: dec.width, height: dec.height, sizes });
          processedCount++;
        } finally {
          await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
        }
      }
      Object.assign(wk, encoded.get(wk.origSha256));
    }
  } finally {
    if (encoder) await encoder.close();
  }

  const manifest = buildManifest('/__local-pictures', series);
  const manifestPath = path.join(absCache, 'pictureWorks.preview.json');
  await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  await fs.writeFile(path.join(absCache, PREVIEW_FILE), JSON.stringify(series), 'utf8');
  return {
    manifest, manifestPath, publicDir, processedCount, reusedCount: works.length - processedCount,
    worksMissingExplicitAlt: works.filter((w) => !w.hasExplicitAlt).map((w) => w.file),
  };
}

async function assertSameAsPreview(folderPath, preview) {
  const flat = (series) => new Map(series.flatMap((s) => s.works.map(({ width, height, sizes, ...w }) => [w.file, w])));
  const scanned = await scanFolder(folderPath);
  const [now, then] = [flat(scanned), flat(preview)];
  const diffs = [
    ...[...now.keys()].filter((f) => !isDeepStrictEqual(now.get(f), then.get(f))).map((f) => `${then.has(f) ? 'changed' : 'added'} "${f}"`),
    ...[...then.keys()].filter((f) => !now.has(f)).map((f) => `removed "${f}"`),
  ];
  const outline = (series) => JSON.stringify(series.map((s) => [s.name, s.works.map((w) => w.id)]));
  if (diffs.length === 0 && outline(scanned) !== outline(preview)) diffs.push('changed order or series name');
  if (diffs.length > 0) {
    throw new PicturePipelineError(`Folder differs from the last preview (${diffs.join('; ')}); run "bun run pictures preview" again.`);
  }
}

// What a visitor will notice, by name, and the files that nothing on the new list uses any more.
function compareLists(before, after) {
  const label = (v, id) => (typeof v === 'string' ? v : v?.['zh-CN'] || v?.en) || id;
  const flat = (m) => new Map(m.series.flatMap((s) => s.works.map((w) => [`${s.id}/${w.id}`, { name: `${label(s.name, s.id)} / ${label(w.title, w.id)}`, work: w }])));
  const [old, now] = [flat(before), flat(after)];
  const changed = [...now].filter(([ref, x]) => old.has(ref) && !isDeepStrictEqual(old.get(ref).work, x.work)).map(([, x]) => x.name);
  for (const s of after.series) {
    const prev = before.series.find((x) => x.id === s.id);
    if (prev && !isDeepStrictEqual(prev.name, s.name)) changed.push(`${label(s.name, s.id)} (series name)`);
  }
  const shared = (a, b) => JSON.stringify([...a.keys()].filter((ref) => b.has(ref)));
  if (shared(old, now) !== shared(now, old)) changed.push('order of the pictures');
  if (old.size > 0 && before.baseUrl !== after.baseUrl) changed.push(`public address of all pictures (${before.baseUrl} -> ${after.baseUrl})`);

  const files = (list) => new Set([...list.values()].flatMap(({ work: { sizes } }) => [...sizes.map((z) => z.path), originalStem(sizes.at(-1).path)]));
  const used = files(now);
  return {
    added: [...now].filter(([ref]) => !old.has(ref)).map(([, x]) => x.name),
    changed,
    gone: [...old].filter(([ref]) => !now.has(ref)).map(([, x]) => x.name),
    leftovers: [...files(old)].filter((key) => !used.has(key)),
  };
}

// An original is named after its largest public size, so its name can always be told from the site list.
const originalStem = (publicPath) => `originals/${path.basename(publicPath).replace(/-\d+\.webp$/, '')}`;

async function isStored(baseUrl, key) {
  let res;
  try { res = await fetch(`${baseUrl}/${key}`, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(15000) }); } catch { /* reported below */ }
  if (res?.status === 404) return false;
  if (res?.status === 200 && res.headers.get('content-type') === 'image/webp') return true;
  throw new PicturePipelineError(`The public address ${baseUrl} does not answer as expected (${res ? `status ${res.status}` : 'no answer'}); check --public-url and the network. The site list was not changed.`);
}

// Runs fn over all items, four at a time; stops at the first error.
async function forEachInParallel(items, fn) {
  let next = 0;
  let firstErr = null;
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    while (!firstErr && next < items.length) {
      const item = items[next++];
      try { await fn(item); } catch (err) { firstErr ||= err; }
    }
  }));
  if (firstErr) throw firstErr;
}

export function createWranglerR2Adapter({
  privateBucket = process.env.PICTURES_PRIVATE_BUCKET || 'houx15-pictures-originals',
  publicBucket = process.env.PICTURES_PUBLIC_BUCKET || 'houx15-pictures-public',
} = {}) {
  let cachedCmd = null;
  let verifiedLogin = false;

  const ensureReady = () => {
    if (!cachedCmd) {
      try { execFileSync('wrangler', ['--version'], { stdio: 'pipe' }); cachedCmd = { bin: 'wrangler', prefix: [] }; }
      catch {
        try { execFileSync('npx', ['--no-install', 'wrangler', '--version'], { stdio: 'pipe' }); cachedCmd = { bin: 'npx', prefix: ['--no-install', 'wrangler'] }; }
        catch { throw new PicturePipelineError('Wrangler CLI is not installed; install wrangler and run "wrangler login".'); }
      }
    }
    if (!verifiedLogin) {
      try {
        const out = execFileSync(cachedCmd.bin, [...cachedCmd.prefix, 'whoami'], { stdio: 'pipe' }).toString('utf8');
        if (/not authenticated|run `wrangler login`/i.test(out)) throw new Error('unauthenticated');
        verifiedLogin = true;
      } catch {
        throw new PicturePipelineError('Wrangler is not signed in; run "wrangler login" after enabling R2.');
      }
    }
    return cachedCmd;
  };

  const run = async (args, errPrefix) => {
    const cmd = ensureReady();
    try { await execFileAsync(cmd.bin, [...cmd.prefix, ...args]); }
    catch (err) { throw new PicturePipelineError(`${errPrefix}: ${scrubSecretsFromCliMessage(err.stderr || err.stdout || err.message)}.`); }
  };

  return {
    putOriginal: ({ key, filePath, contentType }) =>
      run(['r2', 'object', 'put', `${privateBucket}/${key}`, '--file', filePath, '--content-type', contentType, '--remote'], `Failed to upload original "${key}"`),
    putPublic: ({ key, filePath, contentType, cacheControl }) =>
      run(['r2', 'object', 'put', `${publicBucket}/${key}`, '--file', filePath, '--content-type', contentType, '--cache-control', cacheControl, '--remote'], `Failed to upload public image "${key}"`),
  };
}

export async function publishPictures({
  folderPath,
  publicBaseUrl = process.env.PICTURES_PUBLIC_URL || '',
  cacheDir = path.resolve('.cache/picture-works'),
  siteManifestPath = SITE_LIST,
  uploader = null,
  confirm = async () => true,
} = {}) {
  const cleanUrl = String(publicBaseUrl || '').trim().replace(/\/+$/, '');
  if (!cleanUrl || !/^https:\/\/[a-z0-9.-]+$/i.test(cleanUrl)) {
    throw new PicturePipelineError('Publish requires --public-url https://<worker>.<subdomain>.workers.dev (or PICTURES_PUBLIC_URL).');
  }
  const publicDir = path.join(path.resolve(cacheDir), 'public');
  const absSiteManifest = path.resolve(siteManifestPath);
  const listText = () => fs.readFile(absSiteManifest, 'utf8').catch(() => null);
  const textBefore = await listText();
  const before = await readJsonIfThere(absSiteManifest);
  if (!before) throw new PicturePipelineError(`The site list "${path.basename(absSiteManifest)}" is missing; bring it back with "git restore src/_data/pictureWorks.json" and run publish again. Nothing was changed.`);
  validatePictureWorksData(before);
  const preview = await readJsonIfThere(path.join(path.resolve(cacheDir), PREVIEW_FILE));
  if (!preview) throw new PicturePipelineError('Cannot publish before preview: run "bun run pictures preview" first.');
  await assertSameAsPreview(folderPath, preview);

  const works = preview.flatMap((s) => s.works);
  const missingAlt = works.filter((w) => !w.hasExplicitAlt).map((w) => w.file);
  if (missingAlt.length > 0) {
    throw new PicturePipelineError(`Cannot publish with missing alt text (${missingAlt.join(', ')}); add "alt:" in series.txt and run preview again.`);
  }

  // Ask the public address what is there already. A picture with any size missing is sent with its original first.
  const missing = new Set();
  const publicKeys = [...new Set(works.flatMap((w) => w.sizes.map((sz) => sz.path)))];
  await forEachInParallel(publicKeys, async (key) => { if (!(await isStored(cleanUrl, key))) missing.add(key); });
  for (const key of missing) {
    if (!(await isCached(publicDir, key))) {
      throw new PicturePipelineError(`Preview image "${key}" is missing or damaged in the local cache; run "bun run pictures preview" again.`);
    }
  }

  const manifest = buildManifest(cleanUrl, preview);
  const plan = compareLists(before, manifest);
  if (!(await confirm(plan))) return { ...plan, published: false };
  await assertSameAsPreview(folderPath, preview); // the question may have waited for a while

  const r2 = uploader || createWranglerR2Adapter();
  let uploadedOriginalsCount = 0;
  let uploadedPublicCount = 0;
  const toSend = new Map(works.filter((w) => w.sizes.some((sz) => missing.has(sz.path))).map((w) => [w.sizes.at(-1).path, w]));
  await forEachInParallel([...toSend.values()], async (w) => {
    const ext = path.extname(w.file).toLowerCase();
    await r2.putOriginal({ key: `${originalStem(w.sizes.at(-1).path)}${ext}`, filePath: path.join(path.resolve(folderPath), w.file), contentType: ORIGINAL_MIME_BY_EXT[ext] });
    uploadedOriginalsCount++;
    for (const { path: key } of w.sizes.filter((sz) => missing.has(sz.path))) {
      await r2.putPublic({ key, filePath: path.join(publicDir, key), contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' });
      uploadedPublicCount++;
    }
  });
  await forEachInParallel([...missing], async (key) => {
    if (!(await isStored(cleanUrl, key))) throw new PicturePipelineError(`"${key}" was uploaded but ${cleanUrl} does not show it; check that --public-url is the address of this storage. The site list was not changed.`);
  });

  const newList = `${absSiteManifest}.new`;
  await fs.writeFile(newList, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  if (await listText() !== textBefore) {
    await fs.rm(newList);
    throw new PicturePipelineError(`The site list "${path.basename(absSiteManifest)}" was changed by something else in the meantime and was left as it is; run publish again.`);
  }
  await fs.rename(newList, absSiteManifest);
  return { ...plan, published: true, manifest, siteManifestPath: absSiteManifest, uploadedOriginalsCount, uploadedPublicCount };
}

export async function startLocalPreviewServer({
  rootDir = process.cwd(),
  manifestPath,
  publicDir,
  port = 8082,
} = {}) {
  const absRoot = path.resolve(rootDir);
  const absPublic = path.resolve(publicDir);
  const siteDir = path.join(absRoot, '_site');

  execFileSync(process.execPath, [path.join(absRoot, 'node_modules/@11ty/eleventy/cmd.cjs')], {
    cwd: absRoot,
    env: { ...process.env, PICTURE_WORKS_MANIFEST: path.resolve(manifestPath) },
    stdio: 'pipe',
  });

  const MIME = {
    '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
    '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.xml': 'application/xml; charset=utf-8',
  };

  const server = http.createServer(async (req, res) => {
    try {
      const method = (req.method || 'GET').toUpperCase();
      if (method !== 'GET' && method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
      const dec = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      const isPic = dec.startsWith('/__local-pictures/');
      const baseDir = isPic ? absPublic : siteDir;
      let rel = isPic ? dec.slice('/__local-pictures/'.length) : dec.slice(1);
      if (!isPic && (!rel || rel.endsWith('/'))) rel += 'index.html';
      else if (!isPic && !path.extname(rel)) rel += '/index.html';
      const fp = path.resolve(baseDir, rel);
      if (!fp.startsWith(baseDir + path.sep)) { res.writeHead(404).end(); return; }
      const buf = await fs.readFile(fp);
      res.writeHead(200, {
        'Content-Type': isPic ? 'image/webp' : (MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream'),
        'Cache-Control': 'no-cache',
        'Content-Length': String(buf.length),
      });
      res.end(method === 'HEAD' ? undefined : buf);
    } catch {
      res.writeHead(404).end('Not found');
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  const actualPort = server.address().port;
  return {
    port: actualPort,
    url: `http://127.0.0.1:${actualPort}/zh/#works`,
    close: () => new Promise((r) => server.close(r)),
  };
}
