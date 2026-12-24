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

export const MEMORY_FILE_NAME = '.pictures-memory.json';
export const SUPPORTED_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.heic', '.heif', '.webp', '.tif', '.tiff',
]);

const ORIGINAL_MIME_BY_EXT = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.heic': 'image/heic', '.heif': 'image/heif', '.webp': 'image/webp',
  '.tif': 'image/tiff', '.tiff': 'image/tiff',
};

const PUBLIC_LONG_SIDES = [640, 1600, 2560];
const UPLOAD_CONCURRENCY = 4;
const SITE_LIST = path.resolve('src/_data/pictureWorks.json');
const LIVE_LIST_URL = process.env.PICTURES_LIVE_LIST_URL || 'https://houx15.github.io/lab/house-v7-data.json';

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

function mintImmutableId(rawName, hashHex, prefix, usedSet, forceHash = false) {
  const norm = String(rawName || '').normalize('NFC');
  const slug = asciiSlug(norm);
  const hasNonAscii = !/^[\x00-\x7f]+$/.test(norm);
  const h6 = hashHex.slice(0, 6);
  let id = !slug ? `${prefix}-${h6}` : ((hasNonAscii || forceHash) ? `${slug}-${h6}` : slug);
  if (usedSet.has(id)) id = `${slug || prefix}-${h6}`;
  if (usedSet.has(id)) id = `${slug || prefix}-${sha256Hex(`${norm}:${hashHex}`).slice(0, 8)}`;
  usedSet.add(id);
  return id;
}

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

// The memory says which file belongs to which published work, and which objects were uploaded:
//   works["series/work"] = { id, seriesId, folder, fileName, origSha256, originalKey }  (written by publish only)
//   uploads[objectKey]   = { ref, original, published }
// What the site shows is always taken from the site list, never from here.
async function readMemory(folderPath) {
  const memPath = path.join(folderPath, MEMORY_FILE_NAME);
  const isObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  let raw;
  try {
    raw = await fs.readFile(memPath, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return { existed: false, path: memPath, data: { version: 2, series: {}, works: {}, uploads: {}, lastPreview: null } };
  }
  try {
    const data = JSON.parse(raw);
    if (data.version === 2 && [data.series, data.works, data.uploads].every(isObject)
      && (data.lastPreview === null || isObject(data.lastPreview?.works))) return { existed: true, path: memPath, data };
  } catch { /* reported below */ }
  throw new PicturePipelineError(`Cannot read "${MEMORY_FILE_NAME}" in "${path.basename(folderPath)}"; nothing was changed. Put this file back from a backup of the folder; without a backup, move it out of the folder and run preview, then publish.`);
}

async function saveMemory(memPath, data) {
  const tmp = `${memPath}.tmp-${process.pid}-${Date.now()}`;
  await fs.writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  await fs.rename(tmp, memPath);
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

async function readSiteList(siteManifestPath) {
  let site = { baseUrl: '', series: [] };
  try {
    site = JSON.parse(await fs.readFile(siteManifestPath, 'utf8'));
    validatePictureWorksData(site);
  } catch (err) {
    if (err.code !== 'ENOENT') throw new PicturePipelineError(`Cannot read the site list "${path.basename(siteManifestPath)}"; nothing was changed.`);
  }
  return new Map(site.series.flatMap((s) => s.works.map((w) => [`${s.id}/${w.id}`, { seriesId: s.id, seriesName: s.name, work: w }])));
}

// Reads the owner's folder and finds the series and work each file belongs to (changes nothing).
async function scanFolderWithMemory(absFolder, memory) {
  const st = await fs.stat(absFolder).catch(() => null);
  if (!st?.isDirectory()) {
    throw new PicturePipelineError(`Pictures folder does not exist: "${path.basename(absFolder)}".`);
  }
  const nfc = (v) => v.normalize('NFC');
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
  const folders = [];
  for (const folderName of sortByOrder(folderNames, rootOrder, (d) => [d])) {
    const seriesDir = path.join(absFolder, folderName);
    let sidecar = { en: null, order: [], works: new Map() };
    const names = [];

    for (const ent of await fs.readdir(seriesDir, { withFileTypes: true })) {
      if (ent.name.startsWith('.')) continue;
      if (ent.isDirectory()) throw new PicturePipelineError(`Cannot process "${folderName}/${ent.name}": nested subfolders are not supported.`);
      if (!ent.isFile()) continue;
      if (ent.name.toLowerCase() === 'series.txt') {
        sidecar = parseTextSidecar(await fs.readFile(path.join(seriesDir, ent.name), 'utf8'), `${folderName}/series.txt`);
        continue;
      }
      const ext = path.extname(ent.name).toLowerCase();
      if (!SUPPORTED_EXTENSIONS.has(ext)) {
        throw new PicturePipelineError(`Cannot process "${folderName}/${ent.name}": unsupported format "${ext || 'none'}" (expected jpg, png, heic, webp, or tiff).`);
      }
      names.push(ent.name);
    }
    if (names.length === 0) continue;

    names.sort((a, b) => collator.compare(a, b));
    const files = [];
    for (const fileName of sortByOrder(names, sidecar.order, (f) => [f, path.basename(f, path.extname(f))])) {
      const absPath = path.join(seriesDir, fileName);
      files.push({ fileName, absPath, origSha256: sha256Hex(await fs.readFile(absPath)) });
    }
    folders.push({ folderName, sidecar, files });
  }

  // Series: same folder name; else a series whose folder is gone and whose pictures (at least half) are in this new folder.
  const knownWorks = Object.entries(memory.works).map(([ref, w]) => ({ ref, ...w }));
  const usedSeriesIds = new Set(Object.keys(memory.series));
  const free = new Map(Object.values(memory.series).map((s) => [nfc(s.folder), s]));
  for (const f of folders) {
    f.seriesId = free.get(nfc(f.folderName))?.id;
    free.delete(nfc(f.folderName));
  }
  for (const f of folders.filter((x) => !x.seriesId)) {
    const gone = [...free.values()].find((s) => {
      const known = knownWorks.filter((w) => w.seriesId === s.id);
      const same = known.filter((w) => f.files.some((x) => x.origSha256 === w.origSha256));
      const found = known.filter((w) => same.includes(w) || f.files.some((x) => nfc(x.fileName) === nfc(w.fileName)));
      return same.length > 0 && found.length * 2 >= known.length;
    });
    if (gone) free.delete(nfc(gone.folder));
    f.seriesId = gone?.id || mintImmutableId(nfc(f.folderName), sha256Hex(nfc(f.folderName)), 's', usedSeriesIds);
  }

  // Works: a file still in its old place first; then an unchanged picture under a new name, in its own series before others (moved).
  const matched = new Set();
  const match = (test) => {
    for (const f of folders) {
      for (const x of f.files) {
        const hit = x.known ? null : knownWorks.find((w) => !matched.has(w.ref) && test(w, x, f));
        if (hit) { matched.add(hit.ref); x.known = hit; }
      }
    }
  };
  match((w, x, f) => w.seriesId === f.seriesId && nfc(w.fileName) === nfc(x.fileName));
  match((w, x, f) => w.seriesId === f.seriesId && w.origSha256 === x.origSha256);
  match((w, x) => w.origSha256 === x.origSha256);

  return folders.map(({ folderName, sidecar, files, seriesId }) => {
    const usedWorkIds = new Set(knownWorks.filter((w) => w.seriesId === seriesId).map((w) => w.id));
    const stemOf = (x) => path.basename(x.fileName, path.extname(x.fileName));
    const isNew = (x) => x.known?.seriesId !== seriesId;
    const works = files.map((x) => {
      const ext = path.extname(x.fileName).toLowerCase();
      const stem = stemOf(x);
      const sharedStem = files.filter((y) => isNew(y) && asciiSlug(stemOf(y)) === asciiSlug(stem)).length > 1;
      const meta = sidecar.works.get(x.fileName) || sidecar.works.get(stem)
        || [...sidecar.works.entries()].find(([k]) => k.toLowerCase() === x.fileName.toLowerCase() || k.toLowerCase() === stem.toLowerCase())?.[1] || {};
      const primaryTitle = meta.titleExplicit ? meta.title : stem;
      const explicitAlt = makeBilingual(meta.alt, meta.altEn);
      const normExt = ext === '.jpeg' ? '.jpg' : (ext === '.tiff' ? '.tif' : ext);
      return {
        id: isNew(x) ? mintImmutableId(stem, x.origSha256, 'w', usedWorkIds, sharedStem) : x.known.id,
        seriesId,
        movedFrom: x.known && isNew(x) ? x.known.ref : null,
        folder: folderName,
        fileName: x.fileName,
        absPath: x.absPath,
        origSha256: x.origSha256,
        originalKey: `originals/${x.origSha256.slice(0, 32)}${normExt}`,
        originalExt: normExt,
        title: makeBilingual(primaryTitle, meta.en),
        year: meta.year || null,
        note: makeBilingual(meta.text, meta.textEn),
        alt: explicitAlt || makeBilingual(primaryTitle || meta.en || `${folderName} — ${stem}`, meta.en),
        hasExplicitAlt: Boolean(explicitAlt),
      };
    });
    return { id: seriesId, folder: folderName, name: makeBilingual(folderName, sidecar.en) || folderName, works };
  });
}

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

// Puts folder, memory and site list side by side. Works listed on the site stay listed, in or out of the folder, until --remove.
function compareWithSite({ previewState, memory, site, remove }) {
  const active = previewState.works;
  const moved = new Map(Object.entries(active).filter(([, w]) => w.movedFrom).map(([ref, w]) => [w.movedFrom, ref]));

  // Site works the memory does not know (file lost or older): the same picture, or else the same id, in the folder is that work.
  const unknown = [...site.keys()].filter((ref) => !memory.works[ref]);
  const hasPicture = (ref, w) => site.get(ref).work.sizes.some((a) => w.sizes.some((b) => a.path === b.path));
  const found = new Set();
  for (const [ref, w] of Object.entries(active)) {
    if (memory.works[ref] || w.movedFrom) continue;
    const same = unknown.filter((u) => !found.has(u) && hasPicture(u, w));
    found.add(same.includes(ref) ? ref : (same[0] || ref));
  }
  const notFound = unknown.filter((ref) => !found.has(ref));

  const removed = new Set();
  for (const raw of remove || []) {
    const ref = String(raw || '').trim();
    if (!/^[^/]+\/[^/]+$/.test(ref)) throw new PicturePipelineError(`Invalid --remove "${ref}": use exact "series/work" format.`);
    if (!site.has(ref) && !memory.works[ref]) throw new PicturePipelineError(`Cannot remove "${ref}": no published work has that id (check spelling).`);
    const still = notFound.includes(ref) ? null : active[ref] || active[moved.get(ref)];
    if (still || found.has(ref)) {
      throw new PicturePipelineError(`Cannot remove "${ref}" while ${still ? `"${still.folder}/${still.fileName}"` : 'its picture'} is still in the folder; move the file out first.`);
    }
    removed.add(ref);
  }

  const gone = (ref) => !active[ref] && !moved.has(ref) && !removed.has(ref);
  return {
    unknown,
    notFound: notFound.filter((ref) => !removed.has(ref)),
    removed,
    retained: [...site.keys()].filter((ref) => gone(ref) && !found.has(ref)),
    notListed: Object.keys(memory.works).filter((ref) => gone(ref) && !site.has(ref)),
  };
}

function buildManifest({ baseUrl, previewState, site, retained }) {
  const series = new Map(previewState.seriesOrder.map((sid) => {
    const { name, workOrder } = previewState.series[sid];
    return [sid, { id: sid, name, works: workOrder.map((wid) => formatManifestWork(wid, previewState.works[`${sid}/${wid}`])) }];
  }));
  for (const ref of retained) {
    const { seriesId, seriesName, work } = site.get(ref);
    if (!series.has(seriesId)) series.set(seriesId, { id: seriesId, name: seriesName, works: [] });
    series.get(seriesId).works.push(work);
  }
  const manifest = { baseUrl: String(baseUrl || '').replace(/\/+$/, ''), series: [...series.values()] };
  validatePictureWorksData(manifest);
  return manifest;
}

export async function previewPictures({
  folderPath,
  cacheDir = path.resolve('.cache/picture-works'),
  siteManifestPath = SITE_LIST,
  remove = [],
} = {}) {
  const absFolder = path.resolve(folderPath);
  const absCache = path.resolve(cacheDir);
  const publicDir = path.join(absCache, 'public');
  const { path: memPath, data: memory } = await readMemory(absFolder);
  const site = await readSiteList(path.resolve(siteManifestPath));
  const scanned = await scanFolderWithMemory(absFolder, memory);
  await fs.mkdir(path.join(publicDir, 'w'), { recursive: true });

  // Pictures already encoded once (published or previewed), by content.
  const encodedBySha = new Map(Object.values(memory.lastPreview?.works || {}).map((w) => [w.origSha256, w]));
  for (const [ref, w] of Object.entries(memory.works)) if (site.has(ref)) encodedBySha.set(w.origSha256, site.get(ref).work);

  const cachedBySha = new Map();
  let needsEncode = false;
  for (const { origSha256 } of scanned.flatMap((s) => s.works)) {
    const cand = encodedBySha.get(origSha256);
    const there = cand && (await Promise.all(cand.sizes.map((sz) => fs.access(path.join(publicDir, sz.path)).then(() => true, () => false)))).every(Boolean);
    if (there) cachedBySha.set(origSha256, cand);
    else needsEncode = true;
  }

  const decoderBin = needsEncode ? await ensureCompiledSwiftDecoder(absCache) : null;
  const encoder = needsEncode ? await createWebpEncoder() : null;
  let processedCount = 0;
  let reusedCount = 0;
  const previewWorks = {};
  const previewSeries = {};
  const worksMissingExplicitAlt = [];

  try {
    for (const ser of scanned) {
      previewSeries[ser.id] = { id: ser.id, folder: ser.folder, name: ser.name, workOrder: ser.works.map((w) => w.id) };

      for (const wk of ser.works) {
        const refKey = `${ser.id}/${wk.id}`;
        if (!wk.hasExplicitAlt) worksMissingExplicitAlt.push(`${refKey} (${wk.folder}/${wk.fileName})`);
        const hit = cachedBySha.get(wk.origSha256);
        let width;
        let height;
        let sizes;
        if (hit) {
          reusedCount++;
          ({ width, height, sizes } = hit);
        } else {
          const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'houx15-tier-'));
          try {
            let out;
            try {
              out = execFileSync(decoderBin, [wk.absPath, tmpDir, PUBLIC_LONG_SIDES.join(',')], { stdio: ['ignore', 'pipe', 'pipe'] });
            } catch {
              throw new PicturePipelineError(`Cannot process "${wk.folder}/${wk.fileName}": file is corrupt or not a readable image.`);
            }
            const dec = JSON.parse(out.toString('utf8'));
            width = dec.width;
            height = dec.height;
            // Keep the names of pictures that are already in the cloud, also when a newer browser encodes them differently.
            const prev = encodedBySha.get(wk.origSha256);
            const pubEntry = prev?.sizes.length === dec.sizes.length && prev.sizes.every((s) => memory.uploads[s.path]) ? prev : null;
            sizes = [];
            for (let i = 0; i < dec.sizes.length; i++) {
              const tier = dec.sizes[i];
              const webp = await encoder.encodePngToWebp(tier.pngPath, 0.88);
              const relKey = pubEntry ? pubEntry.sizes[i].path : `w/${sha256Hex(webp).slice(0, 24)}-${Math.max(tier.w, tier.h)}.webp`;
              await fs.writeFile(path.join(publicDir, relKey), webp);
              sizes.push({ w: tier.w, h: tier.h, path: relKey });
            }
            sizes.sort((a, b) => Math.max(a.w, a.h) - Math.max(b.w, b.h));
            processedCount++;
          } finally {
            await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
          }
        }

        previewWorks[refKey] = {
          id: wk.id, seriesId: ser.id, movedFrom: wk.movedFrom, folder: wk.folder, fileName: wk.fileName,
          origSha256: wk.origSha256, originalKey: wk.originalKey, originalExt: wk.originalExt,
          width, height, title: wk.title, year: wk.year, note: wk.note,
          alt: wk.alt, hasExplicitAlt: wk.hasExplicitAlt, sizes,
        };
      }
    }
  } finally {
    if (encoder) await encoder.close();
  }

  const previewState = { seriesOrder: scanned.map((s) => s.id), series: previewSeries, works: previewWorks };
  const cmp = compareWithSite({ previewState, memory, site, remove });
  const manifest = buildManifest({ baseUrl: '/__local-pictures', previewState, site, retained: cmp.retained });
  memory.lastPreview = previewState;
  await saveMemory(memPath, memory);

  const manifestPath = path.join(absCache, 'pictureWorks.preview.json');
  await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return {
    manifest, manifestPath, publicDir, processedCount, reusedCount, worksMissingExplicitAlt,
    missingReported: cmp.retained, notListed: cmp.notListed, unknown: cmp.unknown,
  };
}

function diffCurrentScanAgainstPreview(scanned, lastPreview) {
  const diffs = [];
  const prevWorks = lastPreview.works || {};
  const seenRefs = new Set();
  for (const ser of scanned) {
    const prevSer = lastPreview.series?.[ser.id];
    if (!prevSer) { diffs.push(`added series "${ser.folder}"`); continue; }
    if (JSON.stringify(prevSer.name) !== JSON.stringify(ser.name)
        || JSON.stringify(prevSer.workOrder) !== JSON.stringify(ser.works.map((w) => w.id))) {
      diffs.push(`changed "${ser.folder}/series.txt"`);
    }
    for (const wk of ser.works) {
      const refKey = `${ser.id}/${wk.id}`;
      seenRefs.add(refKey);
      const pw = prevWorks[refKey];
      if (!pw) diffs.push(`added "${wk.folder}/${wk.fileName}"`);
      else if (pw.fileName !== wk.fileName || pw.origSha256 !== wk.origSha256) diffs.push(`changed "${wk.folder}/${wk.fileName}"`);
      else if (JSON.stringify([pw.title, pw.year, pw.note, pw.alt, pw.hasExplicitAlt])
               !== JSON.stringify([wk.title, wk.year, wk.note, wk.alt, wk.hasExplicitAlt])) {
        diffs.push(`changed text for "${wk.folder}/${wk.fileName}"`);
      }
    }
  }
  for (const [refKey, pw] of Object.entries(prevWorks)) {
    if (!seenRefs.has(refKey)) diffs.push(`removed "${pw.folder}/${pw.fileName}"`);
  }
  return diffs;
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
    deleteOriginal: ({ key }) =>
      run(['r2', 'object', 'delete', `${privateBucket}/${key}`, '--remote'], `Failed to delete original "${key}"`),
    deletePublic: ({ key }) =>
      run(['r2', 'object', 'delete', `${publicBucket}/${key}`, '--remote'], `Failed to delete public image "${key}"`),
  };
}

export async function publishPictures({
  folderPath,
  publicBaseUrl = process.env.PICTURES_PUBLIC_URL || '',
  cacheDir = path.resolve('.cache/picture-works'),
  siteManifestPath = SITE_LIST,
  remove = [],
  rebuildMemory = false,
  uploader = null,
} = {}) {
  const cleanUrl = String(publicBaseUrl || '').trim().replace(/\/+$/, '');
  if (!cleanUrl || !/^https:\/\/[a-z0-9.-]+$/i.test(cleanUrl)) {
    throw new PicturePipelineError('Publish requires --public-url https://<worker>.<subdomain>.workers.dev (or PICTURES_PUBLIC_URL).');
  }

  const absFolder = path.resolve(folderPath);
  const absSiteManifest = path.resolve(siteManifestPath);
  const publicDir = path.join(path.resolve(cacheDir), 'public');

  const { path: memPath, data: memory } = await readMemory(absFolder);
  const site = await readSiteList(absSiteManifest);
  const unknown = [...site.keys()].filter((ref) => !memory.works[ref]);
  if (unknown.length > 0 && !rebuildMemory) {
    throw new PicturePipelineError(`Cannot publish: ${unknown.length} work(s) of the site list are missing in "${MEMORY_FILE_NAME}" of "${path.basename(absFolder)}" (${unknown.join(', ')}).
      Put that file back from a backup of the folder, or run "git pull" if the site list here is the older one.
      Without a backup, run preview and then publish with --rebuild-memory: it recognises the works by the pictures in the folder and stops if one is not there.`);
  }
  if (!memory.lastPreview) {
    throw new PicturePipelineError('Cannot publish before preview: run "bun run pictures preview" first.');
  }

  const diffs = diffCurrentScanAgainstPreview(await scanFolderWithMemory(absFolder, memory), memory.lastPreview);
  if (diffs.length > 0) {
    throw new PicturePipelineError(`Folder differs from the last preview (${diffs.join('; ')}); run "bun run pictures preview" again.`);
  }

  const previewWorks = memory.lastPreview.works;
  const missingAlt = Object.entries(previewWorks).filter(([, w]) => !w.hasExplicitAlt).map(([ref, w]) => `${ref} (${w.folder}/${w.fileName})`);
  if (missingAlt.length > 0) {
    throw new PicturePipelineError(`Cannot publish with missing alt text (${missingAlt.join(', ')}); add "alt:" in series.txt and run preview again.`);
  }

  const { removed, retained, notFound, notListed } = compareWithSite({ previewState: memory.lastPreview, memory, site, remove });
  if (notFound.length > 0) {
    throw new PicturePipelineError(`Cannot publish: no picture in the folder was recognised for ${notFound.join(', ')}. Put each picture back and preview again, or take the work off the site with --remove <series/work>.`);
  }
  const manifest = buildManifest({ baseUrl: cleanUrl, previewState: memory.lastPreview, site, retained });

  const r2 = uploader || createWranglerR2Adapter();
  const tasks = new Map();
  for (const [ref, wk] of Object.entries(previewWorks)) {
    if (!memory.uploads[wk.originalKey]) {
      tasks.set(wk.originalKey, { kind: 'original', ref, original: wk.originalKey, key: wk.originalKey, filePath: path.join(absFolder, wk.folder, wk.fileName), contentType: ORIGINAL_MIME_BY_EXT[wk.originalExt] || 'application/octet-stream' });
    }
    for (const sz of wk.sizes) {
      if (memory.uploads[sz.path]) continue;
      const localWebp = path.join(publicDir, sz.path);
      if (!(await fs.access(localWebp).then(() => true, () => false))) {
        throw new PicturePipelineError(`Preview image "${sz.path}" is missing from local cache; run "bun run pictures preview" again.`);
      }
      tasks.set(sz.path, { kind: 'public', ref, original: wk.originalKey, key: sz.path, filePath: localWebp });
    }
  }

  let uploadedOriginalsCount = 0;
  let uploadedPublicCount = 0;
  let saveQueue = Promise.resolve();
  const enqueueSave = () => { saveQueue = saveQueue.then(() => saveMemory(memPath, memory)); return saveQueue; };

  const queue = [...tasks.values()];
  let nextIdx = 0;
  let firstErr = null;
  await Promise.all(Array.from({ length: Math.min(UPLOAD_CONCURRENCY, queue.length) }, async () => {
    while (!firstErr) {
      const idx = nextIdx++;
      if (idx >= queue.length) return;
      const t = queue[idx];
      try {
        if (t.kind === 'original') {
          await r2.putOriginal({ key: t.key, filePath: t.filePath, contentType: t.contentType });
          uploadedOriginalsCount++;
        } else {
          await r2.putPublic({ key: t.key, filePath: t.filePath, contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' });
          uploadedPublicCount++;
        }
        memory.uploads[t.key] = { ref: t.ref, original: t.original, published: false };
        await enqueueSave();
      } catch (err) {
        if (!firstErr) firstErr = err;
      }
    }
  }));
  await saveQueue;
  if (firstErr) throw firstErr;

  const newWorks = [];
  const changedWorks = [];
  const movedWorks = [];
  for (const [ref, wk] of Object.entries(previewWorks)) {
    if (wk.movedFrom && memory.works[wk.movedFrom]) movedWorks.push(`${wk.movedFrom} -> ${ref}`);
    else if (!site.has(ref)) newWorks.push(ref);
    else if ((memory.works[ref] && memory.works[ref].originalKey !== wk.originalKey)
      || !isDeepStrictEqual(site.get(ref).work, formatManifestWork(wk.id, wk))) changedWorks.push(ref);
  }

  for (const ref of [...removed, ...Object.values(previewWorks).map((w) => w.movedFrom)]) delete memory.works[ref];
  for (const [ref, { id, seriesId, folder, fileName, origSha256, originalKey, sizes }] of Object.entries(previewWorks)) {
    memory.works[ref] = { id, seriesId, folder, fileName, origSha256, originalKey };
    for (const key of [originalKey, ...sizes.map((s) => s.path)]) memory.uploads[key] = { ref, original: originalKey, published: true };
  }
  const inUse = new Set(Object.values(memory.works).map((w) => w.seriesId));
  memory.series = Object.fromEntries([
    ...Object.entries(memory.series),
    ...Object.values(memory.lastPreview.series).map(({ id, folder, name }) => [id, { id, folder, name }]),
  ].filter(([sid]) => inUse.has(sid)));

  await saveMemory(memPath, memory);
  await fs.mkdir(path.dirname(absSiteManifest), { recursive: true });
  await fs.writeFile(absSiteManifest, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return {
    manifest,
    siteManifestPath: absSiteManifest,
    uploadedOriginalsCount,
    uploadedPublicCount,
    newWorks,
    changedWorks,
    movedWorks,
    removedWorks: [...removed],
    missingReported: retained,
    notListed,
  };
}

// Public paths the live site shows right now. Any doubt is an error, so that clean deletes nothing.
async function readLivePaths(url) {
  try {
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`it answered ${res.status}`);
    const live = (await res.json())?.pictureWorks;
    if (!Array.isArray(live?.series)) throw new Error('it has no list of picture works yet');
    validatePictureWorksData(live);
    return new Set(live.series.flatMap((s) => s.works.flatMap((w) => w.sizes.map((z) => z.path))));
  } catch (err) {
    throw new PicturePipelineError(`Nothing deleted: cannot read the picture list of the live site (${err.message}).`);
  }
}

// Deletes uploaded files that neither the live site, the site list, nor the last preview needs. "confirm" sees the plan first.
export async function cleanUnusedPictures({
  folderPath,
  siteManifestPath = SITE_LIST,
  liveListUrl = LIVE_LIST_URL,
  uploader = null,
  confirm = async () => true,
  onDeleted = null,
} = {}) {
  const absFolder = path.resolve(folderPath);
  const { existed, path: memPath, data: memory } = await readMemory(absFolder);
  if (!existed) throw new PicturePipelineError(`Nothing deleted: "${MEMORY_FILE_NAME}" is missing in "${path.basename(absFolder)}"; put it back from a backup of the folder. Without a backup, run preview and publish first.`);
  const site = await readSiteList(path.resolve(siteManifestPath));
  const live = await readLivePaths(liveListUrl);

  const planned = Object.values(memory.lastPreview?.works || {});
  const listed = new Set([...[...site.values()].map((x) => x.work), ...planned].flatMap((w) => w.sizes.map((z) => z.path)));
  const used = new Set([...live, ...listed]);
  for (const key of [...used]) if (memory.uploads[key]) used.add(memory.uploads[key].original);
  for (const w of [...Object.values(memory.works), ...planned]) used.add(w.originalKey);

  const byRef = new Map();
  for (const [key, up] of Object.entries(memory.uploads)) {
    // A work the memory knows but the site list does not have is still undecided: leave its files.
    if (used.has(key) || (memory.works[up.ref] && !site.has(up.ref))) continue;
    const reason = !up.published ? 'unfinished upload' : (memory.works[up.ref] ? 'replaced' : 'removed');
    const id = `${up.ref} (${reason})`;
    if (!byRef.has(id)) byRef.set(id, { refKey: up.ref, reason, originals: [], public: [] });
    byRef.get(id)[key.startsWith('originals/') ? 'originals' : 'public'].push(key);
  }
  const plan = [...byRef.values()];
  const stillLive = [...new Set([...live].filter((key) => !listed.has(key)).map((key) => memory.uploads[key]?.ref).filter(Boolean))];

  let deletedCount = 0;
  if (!(await confirm({ plan, stillLive })) || plan.length === 0) return { deletedCount, plan, stillLive };
  const r2 = uploader || createWranglerR2Adapter();
  for (const entry of plan) {
    for (const key of [...entry.originals, ...entry.public]) {
      const kind = entry.originals.includes(key) ? 'original' : 'public';
      await (kind === 'original' ? r2.deleteOriginal({ key }) : r2.deletePublic({ key }));
      delete memory.uploads[key];
      await saveMemory(memPath, memory);
      deletedCount++;
      onDeleted?.({ refKey: entry.refKey, kind, key });
    }
  }
  return { deletedCount, plan, stillLive };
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
