import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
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

async function readMemory(folderPath) {
  const memPath = path.join(folderPath, MEMORY_FILE_NAME);
  try {
    const p = JSON.parse(await fs.readFile(memPath, 'utf8'));
    return {
      existed: true,
      path: memPath,
      data: {
        version: 1,
        hasPublishedHistory: Boolean(p.hasPublishedHistory),
        series: p.series && typeof p.series === 'object' ? p.series : {},
        works: p.works && typeof p.works === 'object' ? p.works : {},
        lastPreview: p.lastPreview || null,
      },
    };
  } catch {
    return { existed: false, path: memPath, data: { version: 1, hasPublishedHistory: false, series: {}, works: {}, lastPreview: null } };
  }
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

// Scans the owner's folder and matches every series & work against memory (without mutating published state).
async function scanFolderWithMemory(absFolder, memory) {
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
  const orderedFolders = sortByOrder(folderNames, rootOrder, (d) => [d]);
  const usedSeriesIds = new Set(Object.keys(memory.series));
  const seriesByFolder = new Map(Object.values(memory.series).map((s) => [s.folder.normalize('NFC'), s]));

  const scannedSeries = [];
  for (const folderName of orderedFolders) {
    const normFolder = folderName.normalize('NFC');
    const seriesDir = path.join(absFolder, folderName);
    let sidecar = { en: null, order: [], works: new Map() };
    const files = [];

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
      files.push(ent.name);
    }
    if (files.length === 0) continue;

    files.sort((a, b) => collator.compare(a, b));
    const orderedFiles = sortByOrder(files, sidecar.order, (f) => [f, path.basename(f, path.extname(f))]);
    const seriesId = seriesByFolder.get(normFolder)?.id || mintImmutableId(normFolder, sha256Hex(normFolder), 's', usedSeriesIds);

    const diskFileSet = new Set(orderedFiles.map((f) => f.normalize('NFC')));
    const knownInSeries = Object.values(memory.works).filter((w) => w.seriesId === seriesId);
    const usedWorkIds = new Set(knownInSeries.map((w) => w.id));
    const matchedIds = new Set();

    const rawFiles = [];
    for (const fileName of orderedFiles) {
      const absPath = path.join(seriesDir, fileName);
      rawFiles.push({ fileName, normFile: fileName.normalize('NFC'), absPath, origSha256: sha256Hex(await fs.readFile(absPath)) });
    }

    // Pass 1: exact (folder, fileName); Pass 2: renamed file with unchanged content; Pass 3: mint new immutable ID
    const assignedId = new Map();
    for (const rf of rawFiles) {
      const hit = knownInSeries.find((w) => !matchedIds.has(w.id) && w.fileName?.normalize('NFC') === rf.normFile);
      if (hit) { matchedIds.add(hit.id); assignedId.set(rf.fileName, hit.id); }
    }
    for (const rf of rawFiles) {
      if (assignedId.has(rf.fileName)) continue;
      const hit = knownInSeries.find((w) => !matchedIds.has(w.id) && !diskFileSet.has((w.fileName || '').normalize('NFC')) && w.origSha256 === rf.origSha256);
      if (hit) { matchedIds.add(hit.id); assignedId.set(rf.fileName, hit.id); }
    }
    const newStemCounts = new Map();
    for (const rf of rawFiles) {
      if (assignedId.has(rf.fileName)) continue;
      const sk = asciiSlug(path.basename(rf.fileName, path.extname(rf.fileName)));
      newStemCounts.set(sk, (newStemCounts.get(sk) || 0) + 1);
    }
    for (const rf of rawFiles) {
      if (assignedId.has(rf.fileName)) continue;
      const stem = path.basename(rf.fileName, path.extname(rf.fileName));
      assignedId.set(rf.fileName, mintImmutableId(stem, rf.origSha256, 'w', usedWorkIds, (newStemCounts.get(asciiSlug(stem)) || 0) > 1));
    }

    const works = rawFiles.map((rf) => {
      const ext = path.extname(rf.fileName).toLowerCase();
      const stem = path.basename(rf.fileName, path.extname(rf.fileName));
      const meta = sidecar.works.get(rf.fileName) || sidecar.works.get(stem)
        || [...sidecar.works.entries()].find(([k]) => k.toLowerCase() === rf.fileName.toLowerCase() || k.toLowerCase() === stem.toLowerCase())?.[1] || {};
      const primaryTitle = meta.titleExplicit ? meta.title : stem;
      const explicitAlt = makeBilingual(meta.alt, meta.altEn);
      const normExt = ext === '.jpeg' ? '.jpg' : (ext === '.tiff' ? '.tif' : ext);
      return {
        id: assignedId.get(rf.fileName),
        seriesId,
        folder: folderName,
        fileName: rf.fileName,
        absPath: rf.absPath,
        origSha256: rf.origSha256,
        originalKey: `originals/${rf.origSha256.slice(0, 32)}${normExt}`,
        originalExt: normExt,
        title: makeBilingual(primaryTitle, meta.en),
        year: meta.year || null,
        note: makeBilingual(meta.text, meta.textEn),
        alt: explicitAlt || makeBilingual(primaryTitle || meta.en || `${folderName} — ${stem}`, meta.en),
        hasExplicitAlt: Boolean(explicitAlt),
      };
    });

    scannedSeries.push({ id: seriesId, folder: folderName, name: makeBilingual(folderName, sidecar.en) || folderName, works });
  }
  return scannedSeries;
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

function validateRemoveTargets(remove, memory, activeRefKeys) {
  const out = new Set();
  for (const raw of remove || []) {
    const tok = String(raw || '').trim();
    if (!/^[^/]+\/[^/]+$/.test(tok)) throw new PicturePipelineError(`Invalid --remove "${tok}": use exact "series/work" format.`);
    const rec = memory.works[tok];
    if (!rec?.publishedEntry) throw new PicturePipelineError(`Cannot remove "${tok}": no published work has that id (check spelling).`);
    if (activeRefKeys.has(tok)) {
      throw new PicturePipelineError(`Cannot remove "${tok}" while "${rec.folder}/${rec.fileName}" is still in the folder; move the file out first.`);
    }
    out.add(tok);
  }
  return out;
}

function buildManifestWithRetained({ baseUrl, previewState, memory, entryForActiveRef, excludedRefs = new Set() }) {
  const activeRefs = new Set(Object.keys(previewState.works));
  const seriesOrder = [...previewState.seriesOrder];
  const seriesNames = new Map(Object.entries(previewState.series).map(([sid, s]) => [sid, s.name]));
  const worksBySeries = new Map();

  for (const sid of seriesOrder) {
    const order = previewState.series[sid].workOrder;
    worksBySeries.set(sid, order.map((wid) => formatManifestWork(wid, entryForActiveRef(`${sid}/${wid}`))));
  }

  const missingReported = [];
  for (const [refKey, rec] of Object.entries(memory.works)) {
    if (!rec.publishedEntry || activeRefs.has(refKey) || excludedRefs.has(refKey)) continue;
    missingReported.push(refKey);
    if (!seriesOrder.includes(rec.seriesId)) seriesOrder.push(rec.seriesId);
    if (!seriesNames.has(rec.seriesId)) seriesNames.set(rec.seriesId, memory.series[rec.seriesId]?.name || rec.seriesId);
    const list = worksBySeries.get(rec.seriesId) || [];
    list.push(formatManifestWork(rec.id, rec.publishedEntry));
    worksBySeries.set(rec.seriesId, list);
  }

  const series = [];
  for (const sid of seriesOrder) {
    const works = worksBySeries.get(sid) || [];
    if (works.length > 0) series.push({ id: sid, name: seriesNames.get(sid) || sid, works });
  }
  const manifest = { baseUrl: String(baseUrl || '').replace(/\/+$/, ''), series };
  validatePictureWorksData(manifest);
  return { manifest, missingReported };
}

export async function previewPictures({
  folderPath,
  cacheDir = path.resolve('.cache/picture-works'),
  manifestOutPath = null,
  remove = [],
} = {}) {
  const absFolder = path.resolve(folderPath);
  const absCache = path.resolve(cacheDir);
  const publicDir = path.join(absCache, 'public');
  await fs.mkdir(path.join(publicDir, 'w'), { recursive: true });

  const { path: memPath, data: memory } = await readMemory(absFolder);
  const scanned = await scanFolderWithMemory(absFolder, memory);
  const activeRefKeys = new Set(scanned.flatMap((s) => s.works.map((w) => `${s.id}/${w.id}`)));
  const previewRemoved = validateRemoveTargets(remove, memory, activeRefKeys);

  const cachedByRef = new Map();
  let needsEncode = false;
  for (const ser of scanned) {
    for (const wk of ser.works) {
      const refKey = `${ser.id}/${wk.id}`;
      const prevP = memory.lastPreview?.works?.[refKey];
      const prevPub = memory.works[refKey]?.origSha256 === wk.origSha256 ? memory.works[refKey]?.publishedEntry : null;
      const cand = (prevP?.origSha256 === wk.origSha256 ? prevP : null) || prevPub;
      let ok = Boolean(cand?.sizes?.length);
      if (ok) {
        for (const sz of cand.sizes) {
          if (!(await fs.access(path.join(publicDir, sz.path)).then(() => true, () => false))) { ok = false; break; }
        }
      }
      if (ok) cachedByRef.set(refKey, cand);
      else needsEncode = true;
    }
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
      if (!memory.series[ser.id]) memory.series[ser.id] = { id: ser.id, folder: ser.folder, name: ser.name };
      previewSeries[ser.id] = { id: ser.id, folder: ser.folder, name: ser.name, workOrder: ser.works.map((w) => w.id) };

      for (const wk of ser.works) {
        const refKey = `${ser.id}/${wk.id}`;
        if (!wk.hasExplicitAlt) worksMissingExplicitAlt.push(`${refKey} (${wk.folder}/${wk.fileName})`);
        if (!memory.works[refKey]) {
          memory.works[refKey] = {
            id: wk.id, seriesId: ser.id, folder: wk.folder, fileName: wk.fileName,
            origSha256: wk.origSha256, publishedEntry: null, uploadedOriginals: [], uploadedPublic: [],
          };
        }

        const hit = cachedByRef.get(refKey);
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
            const rec = memory.works[refKey];
            const pubEntry = (rec?.origSha256 === wk.origSha256 && rec?.publishedEntry?.sizes?.length === dec.sizes.length
              && rec.publishedEntry.sizes.every((s) => rec.uploadedPublic?.includes(s.path))) ? rec.publishedEntry : null;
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
          id: wk.id, seriesId: ser.id, folder: wk.folder, fileName: wk.fileName,
          origSha256: wk.origSha256, originalKey: wk.originalKey, originalExt: wk.originalExt,
          width, height, title: wk.title, year: wk.year, note: wk.note,
          alt: wk.alt, hasExplicitAlt: wk.hasExplicitAlt, sizes,
        };
      }
    }
  } finally {
    if (encoder) await encoder.close();
  }

  memory.lastPreview = { seriesOrder: scanned.map((s) => s.id), series: previewSeries, works: previewWorks };
  await saveMemory(memPath, memory);

  const { manifest, missingReported } = buildManifestWithRetained({
    baseUrl: '/__local-pictures',
    previewState: memory.lastPreview,
    memory,
    entryForActiveRef: (ref) => previewWorks[ref],
    excludedRefs: previewRemoved,
  });

  const manifestPath = manifestOutPath ? path.resolve(manifestOutPath) : path.join(absCache, 'pictureWorks.preview.json');
  await fs.mkdir(path.dirname(manifestPath), { recursive: true });
  await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return { manifest, manifestPath, publicDir, processedCount, reusedCount, missingReported, worksMissingExplicitAlt };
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

async function readExistingSiteManifest(siteManifestPath) {
  try {
    const p = JSON.parse(await fs.readFile(siteManifestPath, 'utf8'));
    return Array.isArray(p?.series) ? p : { baseUrl: '', series: [] };
  } catch {
    return { baseUrl: '', series: [] };
  }
}

export async function publishPictures({
  folderPath,
  publicBaseUrl = process.env.PICTURES_PUBLIC_URL || '',
  cacheDir = path.resolve('.cache/picture-works'),
  siteManifestPath = path.resolve('src/_data/pictureWorks.json'),
  remove = [],
  uploader = null,
} = {}) {
  const cleanUrl = String(publicBaseUrl || '').trim().replace(/\/+$/, '');
  if (!cleanUrl || !/^https:\/\/[a-z0-9.-]+$/i.test(cleanUrl)) {
    throw new PicturePipelineError('Publish requires --public-url https://<worker>.<subdomain>.workers.dev (or PICTURES_PUBLIC_URL).');
  }

  const absFolder = path.resolve(folderPath);
  const absSiteManifest = path.resolve(siteManifestPath);
  const publicDir = path.join(path.resolve(cacheDir), 'public');

  const existingSite = await readExistingSiteManifest(absSiteManifest);
  const existingRefs = existingSite.series.flatMap((s) => (s.works || []).map((w) => `${s.id}/${w.id}`));
  const { existed: memExisted, path: memPath, data: memory } = await readMemory(absFolder);

  if (existingRefs.length > 0) {
    if (!memExisted || !memory.hasPublishedHistory) {
      throw new PicturePipelineError(`Cannot publish: "${MEMORY_FILE_NAME}" is missing in "${path.basename(absFolder)}" while the site list has ${existingRefs.length} published work(s).`);
    }
    const unknown = existingRefs.find((ref) => !memory.works[ref]?.publishedEntry);
    if (unknown) {
      throw new PicturePipelineError(`Cannot publish: site work "${unknown}" is missing from "${MEMORY_FILE_NAME}"; refusing to shorten the site list.`);
    }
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

  const toRemoveSet = validateRemoveTargets(remove, memory, new Set(Object.keys(previewWorks)));
  const r2 = uploader || createWranglerR2Adapter();
  const tasks = [];

  for (const [refKey, wk] of Object.entries(previewWorks)) {
    const rec = memory.works[refKey];
    if (!rec.uploadedOriginals.includes(wk.originalKey)) {
      tasks.push({ kind: 'original', rec, key: wk.originalKey, filePath: path.join(absFolder, wk.folder, wk.fileName), contentType: ORIGINAL_MIME_BY_EXT[wk.originalExt] || 'application/octet-stream' });
    }
    for (const sz of wk.sizes) {
      if (!rec.uploadedPublic.includes(sz.path)) {
        const localWebp = path.join(publicDir, sz.path);
        if (!(await fs.access(localWebp).then(() => true, () => false))) {
          throw new PicturePipelineError(`Preview image "${sz.path}" is missing from local cache; run "bun run pictures preview" again.`);
        }
        tasks.push({ kind: 'public', rec, key: sz.path, filePath: localWebp });
      }
    }
  }

  let uploadedOriginalsCount = 0;
  let uploadedPublicCount = 0;
  let saveQueue = Promise.resolve();
  const enqueueSave = () => { saveQueue = saveQueue.then(() => saveMemory(memPath, memory)); return saveQueue; };

  let nextIdx = 0;
  let firstErr = null;
  await Promise.all(Array.from({ length: Math.min(UPLOAD_CONCURRENCY, tasks.length) }, async () => {
    while (!firstErr) {
      const idx = nextIdx++;
      if (idx >= tasks.length) return;
      const t = tasks[idx];
      try {
        if (t.kind === 'original') {
          await r2.putOriginal({ key: t.key, filePath: t.filePath, contentType: t.contentType });
          if (!t.rec.uploadedOriginals.includes(t.key)) t.rec.uploadedOriginals.push(t.key);
          uploadedOriginalsCount++;
        } else {
          await r2.putPublic({ key: t.key, filePath: t.filePath, contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' });
          if (!t.rec.uploadedPublic.includes(t.key)) t.rec.uploadedPublic.push(t.key);
          uploadedPublicCount++;
        }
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
  for (const [sid, sInfo] of Object.entries(memory.lastPreview.series)) {
    memory.series[sid] = { id: sid, folder: sInfo.folder, name: sInfo.name };
  }
  for (const [refKey, wk] of Object.entries(previewWorks)) {
    const rec = memory.works[refKey];
    const prevPub = rec.publishedEntry;
    if (!prevPub) newWorks.push(refKey);
    else if (prevPub.activeOriginal !== wk.originalKey
      || JSON.stringify([prevPub.title, prevPub.year, prevPub.note, prevPub.alt]) !== JSON.stringify([wk.title, wk.year, wk.note, wk.alt])) {
      changedWorks.push(refKey);
    }
    rec.folder = wk.folder;
    rec.fileName = wk.fileName;
    rec.origSha256 = wk.origSha256;
    rec.publishedEntry = {
      width: wk.width, height: wk.height, title: wk.title, year: wk.year,
      note: wk.note, alt: wk.alt, sizes: wk.sizes, activeOriginal: wk.originalKey,
    };
  }
  for (const remRef of toRemoveSet) memory.works[remRef].publishedEntry = null;

  const { manifest, missingReported } = buildManifestWithRetained({
    baseUrl: cleanUrl,
    previewState: memory.lastPreview,
    memory,
    entryForActiveRef: (ref) => memory.works[ref].publishedEntry,
  });

  memory.hasPublishedHistory = true;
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
    removedWorks: [...toRemoveSet],
    missingReported,
  };
}

export async function findUnusedStorageWorks({
  folderPath,
  siteManifestPath = path.resolve('src/_data/pictureWorks.json'),
} = {}) {
  const absFolder = path.resolve(folderPath);
  const { existed, path: memPath, data: memory } = await readMemory(absFolder);
  if (!existed) throw new PicturePipelineError(`Memory file "${MEMORY_FILE_NAME}" was not found in "${path.basename(absFolder)}".`);
  const siteManifest = await readExistingSiteManifest(path.resolve(siteManifestPath));

  const usedOrig = new Set();
  const usedPub = new Set();
  for (const ser of siteManifest.series) {
    for (const wk of ser.works || []) {
      for (const sz of wk.sizes || []) usedPub.add(sz.path);
      const activeOrig = memory.works[`${ser.id}/${wk.id}`]?.publishedEntry?.activeOriginal;
      if (activeOrig) usedOrig.add(activeOrig);
    }
  }
  for (const rec of Object.values(memory.works)) {
    if (!rec.publishedEntry) continue;
    if (rec.publishedEntry.activeOriginal) usedOrig.add(rec.publishedEntry.activeOriginal);
    for (const sz of rec.publishedEntry.sizes || []) usedPub.add(sz.path);
  }

  const plan = [];
  for (const [refKey, rec] of Object.entries(memory.works)) {
    const originals = (rec.uploadedOriginals || []).filter((k) => !usedOrig.has(k));
    const pub = (rec.uploadedPublic || []).filter((k) => !usedPub.has(k));
    if (originals.length > 0 || pub.length > 0) {
      plan.push({ refKey, reason: rec.publishedEntry ? 'replaced' : 'removed', originals, public: pub });
    }
  }
  return { memPath, memory, plan };
}

export async function cleanUnusedPictures({
  folderPath,
  siteManifestPath = path.resolve('src/_data/pictureWorks.json'),
  uploader = null,
  onDeleted = null,
} = {}) {
  const { memPath, memory, plan } = await findUnusedStorageWorks({ folderPath, siteManifestPath });
  if (plan.length === 0) return { deletedCount: 0, plan };
  const r2 = uploader || createWranglerR2Adapter();
  let deletedCount = 0;

  for (const entry of plan) {
    const rec = memory.works[entry.refKey];
    for (const key of entry.originals) {
      await r2.deleteOriginal({ key });
      rec.uploadedOriginals = rec.uploadedOriginals.filter((k) => k !== key);
      await saveMemory(memPath, memory);
      deletedCount++;
      onDeleted?.({ refKey: entry.refKey, kind: 'original', key });
    }
    for (const key of entry.public) {
      await r2.deletePublic({ key });
      rec.uploadedPublic = rec.uploadedPublic.filter((k) => k !== key);
      await saveMemory(memPath, memory);
      deletedCount++;
      onDeleted?.({ refKey: entry.refKey, kind: 'public', key });
    }
  }
  return { deletedCount, plan };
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
