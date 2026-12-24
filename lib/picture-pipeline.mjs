import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { validatePictureWorksData } from './validate-house-data.mjs';
import buildLabHouseV7 from '../src/_data/labHouseV7.js';
import pictureWorker from '../workers/pictures/src/index.mjs';

export const SUPPORTED_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.heic',
  '.heif',
  '.webp',
  '.tif',
  '.tiff',
]);

const ORIGINAL_MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.heic': 'image/heic',
  '.heif': 'image/heif',
  '.webp': 'image/webp',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
};

const SERIES_SIDECAR_NAMES = new Set(['series.txt', 'works.txt', 'meta.txt', 'series.json', 'meta.json']);
const ROOT_SIDECAR_NAMES = new Set(['works.txt', 'series.txt', 'works.json', 'series.json']);
const IGNORED_OS_FILES = new Set(['.ds_store', 'thumbs.db', 'icon\r']);
const PUBLIC_LONG_SIDES = [640, 1600, 2560];

export class PicturePipelineError extends Error {
  constructor(sentence) {
    super(String(sentence).replace(/\s+/g, ' ').trim());
    this.name = 'PicturePipelineError';
  }
}

function sha256Hex(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

// Native macOS ImageIO + CoreGraphics + ColorSync helper:
// - Decodes JPEG, PNG, HEIC/HEIF, WebP, TIFF
// - Applies EXIF orientation transforms (1..8)
// - Color-manages Display P3 / Adobe RGB / embedded ICC profiles into standard sRGB
// - Resizes without ever enlarging and writes clean pixel-only PNG frames (no EXIF/GPS/XMP/ICC)
const SWIFT_DECODER_SOURCE = `
import Foundation
import ImageIO
import CoreGraphics
import UniformTypeIdentifiers

struct OutputSpec: Codable {
    let width: Int
    let height: Int
    let sizes: [SizeOut]
}

struct SizeOut: Codable {
    let w: Int
    let h: Int
    let pngPath: String
}

let args = CommandLine.arguments
guard args.count >= 4 else {
    fputs("ERR:BAD_ARGS\\n", stderr)
    exit(2)
}

let inputPath = args[1]
let outDir = args[2]
let targets = args[3].split(separator: ",").compactMap { Int($0) }

let inputUrl = URL(fileURLWithPath: inputPath)
guard let src = CGImageSourceCreateWithURL(inputUrl as CFURL, [kCGImageSourceShouldCache: false] as CFDictionary),
      CGImageSourceGetCount(src) >= 1,
      let baseImg = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
    fputs("ERR:UNREADABLE_IMAGE\\n", stderr)
    exit(3)
}

let props = (CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any]) ?? [:]
let rawW = (props[kCGImagePropertyPixelWidth] as? Int) ?? baseImg.width
let rawH = (props[kCGImagePropertyPixelHeight] as? Int) ?? baseImg.height
let orient = (props[kCGImagePropertyOrientation] as? Int) ?? 1

let swapAxes = (orient >= 5 && orient <= 8)
let uprightW = swapAxes ? rawH : rawW
let uprightH = swapAxes ? rawW : rawH

guard uprightW > 0 && uprightH > 0 else {
    fputs("ERR:INVALID_DIMENSIONS\\n", stderr)
    exit(3)
}

guard let srgb = CGColorSpace(name: CGColorSpace.sRGB) else {
    fputs("ERR:NO_SRGB\\n", stderr)
    exit(4)
}

let origLong = max(uprightW, uprightH)
var effectiveTargets: [Int] = []
for t in targets {
    let clamped = min(t, origLong)
    if !effectiveTargets.contains(clamped) {
        effectiveTargets.append(clamped)
    }
}
effectiveTargets.sort()

var writtenSizes: [SizeOut] = []

for maxSide in effectiveTargets {
    let thumbOpts: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceCreateThumbnailWithTransform: true,
        kCGImageSourceShouldCacheImmediately: true,
        kCGImageSourceThumbnailMaxPixelSize: maxSide
    ]
    guard let oriented = CGImageSourceCreateThumbnailAtIndex(src, 0, thumbOpts as CFDictionary) else {
        fputs("ERR:THUMB_FAILED\\n", stderr)
        exit(5)
    }
    let w = oriented.width
    let h = oriented.height
    let alphaInfo = oriented.alphaInfo
    let hasAlpha = (alphaInfo == .premultipliedFirst || alphaInfo == .premultipliedLast || alphaInfo == .first || alphaInfo == .last)
    let bitmapInfo: UInt32 = hasAlpha
        ? CGImageAlphaInfo.premultipliedLast.rawValue
        : CGImageAlphaInfo.noneSkipLast.rawValue

    guard let ctx = CGContext(
        data: nil,
        width: w,
        height: h,
        bitsPerComponent: 8,
        bytesPerRow: 0,
        space: srgb,
        bitmapInfo: bitmapInfo
    ) else {
        fputs("ERR:CONTEXT_FAILED\\n", stderr)
        exit(5)
    }
    ctx.interpolationQuality = .high
    ctx.draw(oriented, in: CGRect(x: 0, y: 0, width: w, height: h))
    guard let srgbImg = ctx.makeImage() else {
        fputs("ERR:RENDER_FAILED\\n", stderr)
        exit(5)
    }

    let outPng = (outDir as NSString).appendingPathComponent("tier-\\(maxSide).png")
    let outUrl = URL(fileURLWithPath: outPng)
    guard let dest = CGImageDestinationCreateWithURL(outUrl as CFURL, UTType.png.identifier as CFString, 1, nil) else {
        fputs("ERR:DEST_FAILED\\n", stderr)
        exit(5)
    }
    CGImageDestinationAddImage(dest, srgbImg, nil)
    guard CGImageDestinationFinalize(dest) else {
        fputs("ERR:WRITE_FAILED\\n", stderr)
        exit(5)
    }
    writtenSizes.append(SizeOut(w: w, h: h, pngPath: outPng))
}

let spec = OutputSpec(width: uprightW, height: uprightH, sizes: writtenSizes)
let data = try JSONEncoder().encode(spec)
FileHandle.standardOutput.write(data)
`;

let compiledDecoderByCacheDir = new Map();

async function ensureCompiledSwiftDecoder(cacheDir) {
  if (process.platform !== 'darwin' || process.env.PICTURE_PIPELINE_FORCE_BROWSER_DECODER === '1') {
    return null;
  }
  const binDir = path.join(cacheDir, 'bin');
  const srcHash = sha256Hex(SWIFT_DECODER_SOURCE).slice(0, 12);
  const binPath = path.join(binDir, `picture-decode-${srcHash}`);
  if (compiledDecoderByCacheDir.get(binPath)) {
    try {
      await fs.access(binPath);
      return binPath;
    } catch {
      compiledDecoderByCacheDir.delete(binPath);
    }
  }
  await fs.mkdir(binDir, { recursive: true });
  try {
    await fs.access(binPath);
    compiledDecoderByCacheDir.set(binPath, true);
    return binPath;
  } catch {
    const swiftPath = path.join(binDir, `picture-decode-${srcHash}.swift`);
    await fs.writeFile(swiftPath, SWIFT_DECODER_SOURCE, 'utf8');
    try {
      execFileSync('/usr/bin/swiftc', ['-O', swiftPath, '-o', binPath], { stdio: 'pipe' });
    } finally {
      await fs.rm(swiftPath, { force: true }).catch(() => {});
    }
    compiledDecoderByCacheDir.set(binPath, true);
    return binPath;
  }
}

// Byte-level RIFF WebP sanitizer & verifier:
// Retains ONLY pure image bitstream chunks (VP8 , VP8L, VP8X with metadata flags cleared, ALPH)
// and strips any EXIF, XMP , ICCP, or unknown chunks so zero metadata can ever survive.
export function stripWebpMetadataChunks(webpBuf) {
  if (!Buffer.isBuffer(webpBuf) || webpBuf.length < 20) {
    throw new PicturePipelineError('Encoded WebP buffer is truncated or invalid.');
  }
  if (webpBuf.toString('ascii', 0, 4) !== 'RIFF' || webpBuf.toString('ascii', 8, 12) !== 'WEBP') {
    throw new PicturePipelineError('Encoded output is not a valid RIFF WEBP container.');
  }

  const keptChunks = [];
  let offset = 12;
  while (offset + 8 <= webpBuf.length) {
    const fourCC = webpBuf.toString('ascii', offset, offset + 4);
    const chunkSize = webpBuf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + chunkSize;
    if (dataEnd > webpBuf.length) {
      throw new PicturePipelineError('Corrupt RIFF chunk length in encoded WebP output.');
    }
    const paddedEnd = dataEnd + (chunkSize % 2);

    if (fourCC === 'VP8 ' || fourCC === 'VP8L' || fourCC === 'ALPH') {
      keptChunks.push(Buffer.from(webpBuf.subarray(offset, Math.min(paddedEnd, webpBuf.length))));
    } else if (fourCC === 'VP8X') {
      const copy = Buffer.from(webpBuf.subarray(offset, Math.min(paddedEnd, webpBuf.length)));
      // Clear ICC (0x20), EXIF (0x08), and XMP (0x04) bits in VP8X flags byte at offset 8
      if (copy.length >= 12) {
        copy[8] = copy[8] & ~(0x20 | 0x08 | 0x04);
      }
      keptChunks.push(copy);
    }
    // Any EXIF, XMP , ICCP, or custom chunk is dropped completely.
    offset = paddedEnd;
  }

  if (keptChunks.length === 0) {
    throw new PicturePipelineError('Encoded WebP contained no image bitstream chunk.');
  }

  const bodyLen = 4 + keptChunks.reduce((s, c) => s + c.length, 0);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(bodyLen, 4);
  header.write('WEBP', 8, 'ascii');
  return Buffer.concat([header, ...keptChunks]);
}

function toStableAsciiSlug(candidate, rawFallback, prefix) {
  const ascii = String(candidate || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (ascii) return ascii;
  const digest = sha256Hex(String(rawFallback || prefix).normalize('NFC')).slice(0, 8);
  return `${prefix}-${digest}`;
}

function makeBilingualOrSingle(zhOrPrimary, enOptional) {
  const p = String(zhOrPrimary ?? '').trim();
  const e = String(enOptional ?? '').trim();
  if (!p && !e) return null;
  if (p && e && p !== e) {
    return { en: e, 'zh-CN': p };
  }
  return p || e;
}

export function parseTextSidecar(rawText, labelForError = 'series.txt') {
  const result = {
    id: null,
    name: null,
    en: null,
    order: [],
    works: new Map(),
  };

  let currentWorkKey = null;
  const lines = String(rawText || '').split(/\r?\n/);
  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) return;

    const sectionMatch = /^\[(.+)\]$/.exec(trimmed);
    if (sectionMatch) {
      currentWorkKey = sectionMatch[1].trim();
      if (!result.works.has(currentWorkKey)) {
        result.works.set(currentWorkKey, {});
      }
      return;
    }

    const colonIdx = trimmed.indexOf(':');
    if (colonIdx <= 0) {
      throw new PicturePipelineError(
        `Cannot read "${labelForError}" at line ${idx + 1}: expected "key: value" or "[filename]".`
      );
    }

    const key = trimmed.slice(0, colonIdx).trim().toLowerCase().replace(/-/g, '_');
    const val = trimmed.slice(colonIdx + 1).trim();

    if (!currentWorkKey) {
      if (key === 'id') result.id = val;
      else if (key === 'name' || key === 'zh') result.name = val;
      else if (key === 'en' || key === 'name_en') result.en = val;
      else if (key === 'order') {
        result.order = val.split(',').map((s) => s.trim()).filter(Boolean);
      } else {
        throw new PicturePipelineError(
          `Cannot read "${labelForError}" at line ${idx + 1}: unknown series field "${key}".`
        );
      }
    } else {
      const entry = result.works.get(currentWorkKey);
      if (key === 'id') entry.id = val;
      else if (key === 'title' || key === 'zh') {
        entry.title = /^(?:none|null|~|-)$/i.test(val) || val === '' ? null : val;
        entry.titleExplicit = true;
      } else if (key === 'en' || key === 'title_en') {
        entry.titleEn = /^(?:none|null|~|-)$/i.test(val) || val === '' ? null : val;
      } else if (key === 'year') {
        entry.year = val || null;
      } else if (key === 'text' || key === 'note') {
        entry.text = val || null;
      } else if (key === 'text_en' || key === 'note_en') {
        entry.textEn = val || null;
      } else if (key === 'alt' || key === 'alt_zh') {
        entry.alt = val || null;
      } else if (key === 'alt_en') {
        entry.altEn = val || null;
      } else {
        throw new PicturePipelineError(
          `Cannot read "${labelForError}" at line ${idx + 1}: unknown work field "${key}".`
        );
      }
    }
  });

  return result;
}

function parseJsonSidecar(rawText, labelForError) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new PicturePipelineError(`Cannot read "${labelForError}": invalid JSON syntax.`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new PicturePipelineError(`Cannot read "${labelForError}": top-level value must be an object.`);
  }
  const worksMap = new Map();
  if (parsed.works && typeof parsed.works === 'object' && !Array.isArray(parsed.works)) {
    for (const [k, v] of Object.entries(parsed.works)) {
      if (!v || typeof v !== 'object') continue;
      worksMap.set(k.trim(), {
        id: v.id || null,
        title: v.title === null || v.title === '' ? null : v.title,
        titleExplicit: Object.prototype.hasOwnProperty.call(v, 'title'),
        titleEn: v.en ?? v.titleEn ?? null,
        year: v.year !== undefined && v.year !== null && String(v.year).trim() !== '' ? String(v.year).trim() : null,
        text: v.text ?? v.note ?? null,
        textEn: v.textEn ?? v.noteEn ?? null,
        alt: typeof v.alt === 'object' && v.alt !== null ? (v.alt['zh-CN'] ?? v.alt.zh ?? v.alt.en) : (v.alt ?? null),
        altEn: typeof v.alt === 'object' && v.alt !== null ? (v.alt.en ?? null) : (v.altEn ?? null),
      });
    }
  }
  return {
    id: parsed.id || null,
    name: parsed.name || null,
    en: parsed.en ?? parsed.nameEn ?? null,
    order: Array.isArray(parsed.order) ? parsed.order.map((x) => String(x).trim()).filter(Boolean) : [],
    works: worksMap,
  };
}

async function loadOptionalSidecar(dirPath, allowedSet, relPrefix = '') {
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  const matches = entries.filter((e) => e.isFile() && allowedSet.has(e.name.toLowerCase()));
  if (matches.length === 0) {
    return { id: null, name: null, en: null, order: [], works: new Map() };
  }
  matches.sort((a, b) => a.name.localeCompare(b.name));
  const chosen = matches[0];
  const label = relPrefix ? `${relPrefix}/${chosen.name}` : chosen.name;
  const raw = await fs.readFile(path.join(dirPath, chosen.name), 'utf8');
  if (chosen.name.toLowerCase().endsWith('.json')) {
    return parseJsonSidecar(raw, label);
  }
  return parseTextSidecar(raw, label);
}

function lookupSidecarWork(worksMap, fileName, stem) {
  if (worksMap.has(fileName)) return worksMap.get(fileName);
  if (worksMap.has(stem)) return worksMap.get(stem);
  const lowerFile = fileName.toLowerCase();
  const lowerStem = stem.toLowerCase();
  for (const [k, v] of worksMap.entries()) {
    const kl = k.toLowerCase();
    if (kl === lowerFile || kl === lowerStem) return v;
  }
  return null;
}

function sortByOptionalOrder(items, orderList, getKeys) {
  if (!orderList || orderList.length === 0) return items;
  const rankMap = new Map();
  orderList.forEach((name, idx) => {
    rankMap.set(name.toLowerCase(), idx);
  });
  return [...items].sort((a, b) => {
    const aRank = getKeys(a).map((k) => rankMap.get(k.toLowerCase())).find((r) => r !== undefined);
    const bRank = getKeys(b).map((k) => rankMap.get(k.toLowerCase())).find((r) => r !== undefined);
    if (aRank !== undefined && bRank !== undefined) return aRank - bRank;
    if (aRank !== undefined) return -1;
    if (bRank !== undefined) return 1;
    return 0;
  });
}

async function scanSourceFolder(folderPath) {
  let st;
  try {
    st = await fs.stat(folderPath);
  } catch {
    throw new PicturePipelineError(`Folder does not exist: "${path.basename(folderPath)}".`);
  }
  if (!st.isDirectory()) {
    throw new PicturePipelineError(`Expected a folder of series subfolders, not a file: "${path.basename(folderPath)}".`);
  }

  const collator = new Intl.Collator('zh-Hans-u-kn-true', { numeric: true, sensitivity: 'base' });
  const rootEntries = await fs.readdir(folderPath, { withFileTypes: true });
  const rootSidecar = await loadOptionalSidecar(folderPath, ROOT_SIDECAR_NAMES);

  const seriesDirs = [];
  for (const ent of rootEntries) {
    if (ent.name.startsWith('.') && IGNORED_OS_FILES.has(ent.name.toLowerCase())) continue;
    if (ent.name.startsWith('.')) continue;
    if (ent.isFile()) {
      if (ROOT_SIDECAR_NAMES.has(ent.name.toLowerCase())) continue;
      throw new PicturePipelineError(
        `Place "${ent.name}" inside a series subfolder rather than at the top of the pictures folder.`
      );
    }
    if (ent.isDirectory()) {
      seriesDirs.push(ent.name);
    }
  }

  seriesDirs.sort((a, b) => collator.compare(a, b));
  const orderedSeriesDirs = sortByOptionalOrder(seriesDirs, rootSidecar.order, (d) => [d]);

  const seriesSpecs = [];
  const usedSeriesIds = new Set();

  for (const folderName of orderedSeriesDirs) {
    const seriesDir = path.join(folderPath, folderName);
    const sidecar = await loadOptionalSidecar(seriesDir, SERIES_SIDECAR_NAMES, folderName);
    const entries = await fs.readdir(seriesDir, { withFileTypes: true });

    const imageFiles = [];
    for (const ent of entries) {
      if (IGNORED_OS_FILES.has(ent.name.toLowerCase()) || ent.name.startsWith('.')) continue;
      if (ent.isDirectory()) {
        throw new PicturePipelineError(
          `Cannot process "${folderName}/${ent.name}": nested subfolders inside a series are not supported.`
        );
      }
      if (!ent.isFile()) continue;
      if (SERIES_SIDECAR_NAMES.has(ent.name.toLowerCase())) continue;

      const ext = path.extname(ent.name).toLowerCase();
      if (!SUPPORTED_EXTENSIONS.has(ext)) {
        throw new PicturePipelineError(
          `Cannot process "${folderName}/${ent.name}": unsupported file format "${ext || 'none'}" (expected jpg, png, heic, webp, or tiff).`
        );
      }
      imageFiles.push(ent.name);
    }

    if (imageFiles.length === 0) continue;

    imageFiles.sort((a, b) => collator.compare(a, b));
    const orderedFiles = sortByOptionalOrder(imageFiles, sidecar.order, (f) => [
      f,
      path.basename(f, path.extname(f)),
    ]);

    let baseSeriesId = toStableAsciiSlug(sidecar.id || sidecar.en || folderName, folderName, 'series');
    let seriesId = baseSeriesId;
    let dup = 2;
    while (usedSeriesIds.has(seriesId)) {
      seriesId = `${baseSeriesId}-${dup++}`;
    }
    usedSeriesIds.add(seriesId);

    const seriesDisplayName = makeBilingualOrSingle(sidecar.name || folderName, sidecar.en) || folderName;
    const usedWorkIds = new Set();
    const works = [];

    for (const fileName of orderedFiles) {
      const ext = path.extname(fileName).toLowerCase();
      const stem = path.basename(fileName, path.extname(fileName));
      const meta = lookupSidecarWork(sidecar.works, fileName, stem) || {};

      let baseWorkId = toStableAsciiSlug(meta.id || meta.titleEn || stem, `${folderName}/${stem}`, 'work');
      let workId = baseWorkId;
      let wDup = 2;
      while (usedWorkIds.has(workId)) {
        workId = `${baseWorkId}-${wDup++}`;
      }
      usedWorkIds.add(workId);

      const primaryTitle = meta.titleExplicit ? meta.title : stem;
      const titleVal = makeBilingualOrSingle(primaryTitle, meta.titleEn);
      const noteVal = makeBilingualOrSingle(meta.text, meta.textEn);
      const explicitAlt = makeBilingualOrSingle(meta.alt, meta.altEn);
      const fallbackAltText = primaryTitle || meta.titleEn || `${folderName} — ${stem}`;
      const altVal = explicitAlt || makeBilingualOrSingle(fallbackAltText, meta.titleEn || null);

      works.push({
        workId,
        fileName,
        relLabel: `${folderName}/${fileName}`,
        absPath: path.join(seriesDir, fileName),
        ext,
        title: titleVal,
        year: meta.year || null,
        note: noteVal,
        alt: altVal,
        hasExplicitAlt: Boolean(explicitAlt),
      });
    }

    seriesSpecs.push({
      seriesId,
      folderName,
      name: seriesDisplayName,
      works,
    });
  }

  return seriesSpecs;
}

async function createWebpEncoder() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.setContent('<!doctype html><meta charset="utf-8"><canvas id="c"></canvas>');

  return {
    async encodePngToWebp(pngPath, quality = 0.88) {
      const pngBytes = await fs.readFile(pngPath);
      const pngB64 = pngBytes.toString('base64');
      const webpB64 = await page.evaluate(async ({ b64, q }) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = () => reject(new Error('Canvas decode failed'));
        });
        const canvas = document.getElementById('c');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d', { colorSpace: 'srgb' });
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        const dataUrl = canvas.toDataURL('image/webp', q);
        return dataUrl.slice(dataUrl.indexOf(',') + 1);
      }, { b64: pngB64, q: quality });
      const rawWebp = Buffer.from(webpB64, 'base64');
      return stripWebpMetadataChunks(rawWebp);
    },
    async decodeAndEncodeAllTiers(inputPath, mimeType, targetLongSides, quality = 0.88) {
      const srcBytes = await fs.readFile(inputPath);
      const srcB64 = srcBytes.toString('base64');
      let out;
      try {
        out = await page.evaluate(async ({ b64, mime, targets, q }) => {
          const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
          const blob = new Blob([bin], { type: mime });
          const bmp = await createImageBitmap(blob, {
            imageOrientation: 'from-image',
            colorSpaceConversion: 'default',
          });
          const uprightW = bmp.width;
          const uprightH = bmp.height;
          if (!uprightW || !uprightH) {
            bmp.close();
            throw new Error('Zero dimensions');
          }
          const origLong = Math.max(uprightW, uprightH);
          const effective = [...new Set(targets.map((t) => Math.min(t, origLong)))].sort((a, b) => a - b);
          const canvas = document.getElementById('c');
          const ctx = canvas.getContext('2d', { colorSpace: 'srgb' });
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          const tiers = [];
          for (const maxSide of effective) {
            const scale = maxSide / origLong;
            const w = Math.max(1, Math.round(uprightW * scale));
            const h = Math.max(1, Math.round(uprightH * scale));
            canvas.width = w;
            canvas.height = h;
            ctx.clearRect(0, 0, w, h);
            ctx.drawImage(bmp, 0, 0, w, h);
            const dataUrl = canvas.toDataURL('image/webp', q);
            tiers.push({
              w,
              h,
              webpB64: dataUrl.slice(dataUrl.indexOf(',') + 1),
            });
          }
          bmp.close();
          return { width: uprightW, height: uprightH, tiers };
        }, { b64: srcB64, mime: mimeType, targets: targetLongSides, q: quality });
      } catch {
        return null;
      }
      return {
        width: out.width,
        height: out.height,
        tiers: out.tiers.map((t) => ({
          w: t.w,
          h: t.h,
          webpBytes: stripWebpMetadataChunks(Buffer.from(t.webpB64, 'base64')),
        })),
      };
    },
    async close() {
      await context.close().catch(() => {});
      await browser.close().catch(() => {});
    },
  };
}

async function loadState(statePath) {
  try {
    const raw = await fs.readFile(statePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return {
        items: parsed.items && typeof parsed.items === 'object' ? parsed.items : {},
        seriesMeta: parsed.seriesMeta && typeof parsed.seriesMeta === 'object' ? parsed.seriesMeta : {},
        uploadedOriginals: Array.isArray(parsed.uploadedOriginals) ? parsed.uploadedOriginals : [],
        uploadedPublic: Array.isArray(parsed.uploadedPublic) ? parsed.uploadedPublic : [],
      };
    }
  } catch {
    // Fresh state
  }
  return { items: {}, seriesMeta: {}, uploadedOriginals: [], uploadedPublic: [] };
}

function matchesRemoveToken(refKey, workId, removeList) {
  if (!Array.isArray(removeList) || removeList.length === 0) return false;
  const lowerRef = refKey.toLowerCase();
  const lowerWork = workId.toLowerCase();
  return removeList.some((tok) => {
    const t = String(tok || '').trim().toLowerCase();
    return t === lowerRef || t === lowerWork;
  });
}

export async function processPicturesFolder({
  folderPath,
  cacheDir = path.resolve('.cache/picture-works'),
  baseUrl = '/__local-pictures',
  remove = [],
} = {}) {
  const absFolder = path.resolve(folderPath);
  const absCache = path.resolve(cacheDir);
  const publicDir = path.join(absCache, 'public');
  const statePath = path.join(absCache, 'state.json');

  // Scan and validate every file BEFORE creating/modifying public output so a wrong file stops cleanly
  const scannedSeries = await scanSourceFolder(absFolder);
  await fs.mkdir(path.join(publicDir, 'w'), { recursive: true });

  const prevState = await loadState(statePath);
  const decoderBin = await ensureCompiledSwiftDecoder(absCache);

  // Pre-hash all source files and check whether any new/changed image needs encoding
  const preparedWorks = new Map();
  let needsEncoding = false;
  for (const ser of scannedSeries) {
    for (const wk of ser.works) {
      const origBytes = await fs.readFile(wk.absPath);
      const origSha256 = sha256Hex(origBytes);
      const refKey = `${ser.seriesId}/${wk.workId}`;
      const prev = prevState.items[refKey];
      let canReuse = Boolean(prev && prev.origSha256 === origSha256 && Array.isArray(prev.sizes) && prev.sizes.length > 0);
      if (canReuse) {
        for (const sz of prev.sizes) {
          try {
            await fs.access(path.join(publicDir, sz.path));
          } catch {
            canReuse = false;
            break;
          }
        }
      }
      if (!canReuse) needsEncoding = true;
      preparedWorks.set(refKey, { wk, ser, origSha256, canReuse, prev });
    }
  }

  const encoder = needsEncoding ? await createWebpEncoder() : null;
  let processedCount = 0;
  let reusedCount = 0;
  const worksMissingExplicitAlt = [];
  const nextItems = {};
  const nextSeriesMeta = { ...prevState.seriesMeta };

  try {
    for (const ser of scannedSeries) {
      nextSeriesMeta[ser.seriesId] = { id: ser.seriesId, name: ser.name };
      for (const wk of ser.works) {
        if (!wk.hasExplicitAlt) {
          worksMissingExplicitAlt.push(`${ser.seriesId}/${wk.workId} (${wk.relLabel})`);
        }
        const refKey = `${ser.seriesId}/${wk.workId}`;
        const prep = preparedWorks.get(refKey);
        const normalizedExt = wk.ext === '.jpeg' ? '.jpg' : (wk.ext === '.tiff' ? '.tif' : wk.ext);
        const originalKey = `originals/${prep.origSha256.slice(0, 32)}${normalizedExt}`;

        if (prep.canReuse) {
          reusedCount++;
          nextItems[refKey] = {
            seriesId: ser.seriesId,
            workId: wk.workId,
            origSha256: prep.origSha256,
            originalKey,
            originalExt: normalizedExt,
            localSourcePath: wk.absPath,
            width: prep.prev.width,
            height: prep.prev.height,
            sizes: prep.prev.sizes,
            title: wk.title,
            year: wk.year,
            note: wk.note,
            alt: wk.alt,
          };
          continue;
        }

        if (decoderBin) {
          const tmpWorkDir = await fs.mkdtemp(path.join(os.tmpdir(), 'houx15-pic-tier-'));
          try {
            let stdoutBuf;
            try {
              stdoutBuf = execFileSync(
                decoderBin,
                [wk.absPath, tmpWorkDir, PUBLIC_LONG_SIDES.join(',')],
                { stdio: ['ignore', 'pipe', 'pipe'] }
              );
            } catch {
              throw new PicturePipelineError(
                `Cannot process "${wk.relLabel}": file is corrupt or not a readable image.`
              );
            }

            const decoded = JSON.parse(stdoutBuf.toString('utf8'));
            const sizes = [];
            for (const tier of decoded.sizes) {
              const webpBytes = await encoder.encodePngToWebp(tier.pngPath, 0.88);
              const longSide = Math.max(tier.w, tier.h);
              const contentHash = sha256Hex(webpBytes).slice(0, 24);
              const relKey = `w/${contentHash}-${longSide}.webp`;
              await fs.writeFile(path.join(publicDir, relKey), webpBytes);
              sizes.push({ w: tier.w, h: tier.h, path: relKey });
            }
            sizes.sort((a, b) => Math.max(a.w, a.h) - Math.max(b.w, b.h));

            processedCount++;
            nextItems[refKey] = {
              seriesId: ser.seriesId,
              workId: wk.workId,
              origSha256: prep.origSha256,
              originalKey,
              originalExt: normalizedExt,
              localSourcePath: wk.absPath,
              width: decoded.width,
              height: decoded.height,
              sizes,
              title: wk.title,
              year: wk.year,
              note: wk.note,
              alt: wk.alt,
            };
          } finally {
            await fs.rm(tmpWorkDir, { recursive: true, force: true }).catch(() => {});
          }
        } else {
          const mime = ORIGINAL_MIME_BY_EXT[wk.ext] || 'application/octet-stream';
          const decoded = await encoder.decodeAndEncodeAllTiers(wk.absPath, mime, PUBLIC_LONG_SIDES, 0.88);
          if (!decoded) {
            throw new PicturePipelineError(
              `Cannot process "${wk.relLabel}": file is corrupt or not a readable image.`
            );
          }
          const sizes = [];
          for (const tier of decoded.tiers) {
            const longSide = Math.max(tier.w, tier.h);
            const contentHash = sha256Hex(tier.webpBytes).slice(0, 24);
            const relKey = `w/${contentHash}-${longSide}.webp`;
            await fs.writeFile(path.join(publicDir, relKey), tier.webpBytes);
            sizes.push({ w: tier.w, h: tier.h, path: relKey });
          }
          sizes.sort((a, b) => Math.max(a.w, a.h) - Math.max(b.w, b.h));

          processedCount++;
          nextItems[refKey] = {
            seriesId: ser.seriesId,
            workId: wk.workId,
            origSha256: prep.origSha256,
            originalKey,
            originalExt: normalizedExt,
            localSourcePath: wk.absPath,
            width: decoded.width,
            height: decoded.height,
            sizes,
            title: wk.title,
            year: wk.year,
            note: wk.note,
            alt: wk.alt,
          };
        }
      }
    }
  } finally {
    if (encoder) await encoder.close();
  }

  // Reconcile works previously known in state.json that are no longer in the folder:
  // Report them and keep them unless explicitly named in `remove`.
  const missingReported = [];
  const removedExplicitly = [];

  for (const [prevRefKey, prevItem] of Object.entries(prevState.items)) {
    if (nextItems[prevRefKey]) continue;
    if (matchesRemoveToken(prevRefKey, prevItem.workId, remove)) {
      removedExplicitly.push({ refKey: prevRefKey, item: prevItem });
    } else {
      missingReported.push(prevRefKey);
      nextItems[prevRefKey] = {
        ...prevItem,
        localSourcePath: null,
      };
    }
  }

  // Assemble public manifest series list (preserving folder order first, then any retained series)
  const seriesOrder = scannedSeries.map((s) => s.seriesId);
  for (const item of Object.values(nextItems)) {
    if (!seriesOrder.includes(item.seriesId)) {
      seriesOrder.push(item.seriesId);
    }
  }

  const publicSeries = [];
  for (const sid of seriesOrder) {
    const meta = nextSeriesMeta[sid] || { id: sid, name: sid };
    const workItems = Object.values(nextItems).filter((it) => it.seriesId === sid);
    if (workItems.length === 0) continue;

    const works = workItems.map((it) => {
      const entry = {
        id: it.workId,
        width: it.width,
        height: it.height,
        ...(it.title ? { title: it.title } : {}),
        ...(it.year ? { year: String(it.year) } : {}),
        ...(it.note ? { note: it.note } : {}),
        alt: it.alt,
        sizes: it.sizes.map((sz) => ({ w: sz.w, h: sz.h, path: sz.path })),
      };
      return entry;
    });

    publicSeries.push({
      id: sid,
      name: meta.name,
      works,
    });
  }

  const manifest = {
    baseUrl: String(baseUrl || '').replace(/\/+$/, ''),
    series: publicSeries,
  };

  // Enforce public-repository safety invariants (no private paths, no originals, no GPS/EXIF, no enlargement)
  validatePictureWorksData(manifest);

  const nextState = {
    items: nextItems,
    seriesMeta: nextSeriesMeta,
    uploadedOriginals: prevState.uploadedOriginals,
    uploadedPublic: prevState.uploadedPublic,
  };
  await fs.writeFile(statePath, `${JSON.stringify(nextState, null, 2)}\n`, 'utf8');

  return {
    manifest,
    publicDir,
    statePath,
    state: nextState,
    processedCount,
    reusedCount,
    missingReported,
    removedExplicitly,
    worksMissingExplicitAlt,
  };
}

export async function previewPictures({
  folderPath,
  cacheDir = path.resolve('.cache/picture-works'),
  manifestOutPath = null,
  remove = [],
} = {}) {
  const absCache = path.resolve(cacheDir);
  const res = await processPicturesFolder({
    folderPath,
    cacheDir: absCache,
    baseUrl: '/__local-pictures',
    remove,
  });
  const targetManifestPath = manifestOutPath
    ? path.resolve(manifestOutPath)
    : path.join(absCache, 'pictureWorks.preview.json');
  await fs.mkdir(path.dirname(targetManifestPath), { recursive: true });
  await fs.writeFile(targetManifestPath, `${JSON.stringify(res.manifest, null, 2)}\n`, 'utf8');
  return {
    ...res,
    manifestPath: targetManifestPath,
  };
}

function scrubSecretsFromCliMessage(raw) {
  return String(raw || '')
    .replace(/\b[a-f0-9]{32,64}\b/gi, '<redacted-id>')
    .replace(/\/Users\/[^\s"']+/g, '<local-path>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function createWranglerR2Adapter({
  privateBucket = process.env.PICTURES_PRIVATE_BUCKET || 'houx15-pictures-originals',
  publicBucket = process.env.PICTURES_PUBLIC_BUCKET || 'houx15-pictures-public',
} = {}) {
  const resolveWranglerCmd = () => {
    try {
      execFileSync('wrangler', ['--version'], { stdio: 'pipe' });
      return { bin: 'wrangler', prefixArgs: [] };
    } catch {
      try {
        execFileSync('npx', ['--no-install', 'wrangler', '--version'], { stdio: 'pipe' });
        return { bin: 'npx', prefixArgs: ['--no-install', 'wrangler'] };
      } catch {
        throw new PicturePipelineError(
          'Wrangler CLI is not installed on this Mac; install wrangler and sign in with "wrangler login" after enabling R2.'
        );
      }
    }
  };

  let cachedCmd = null;
  let verifiedLogin = false;

  const ensureReady = () => {
    if (!cachedCmd) cachedCmd = resolveWranglerCmd();
    if (!verifiedLogin) {
      try {
        const out = execFileSync(cachedCmd.bin, [...cachedCmd.prefixArgs, 'whoami'], { stdio: 'pipe' }).toString('utf8');
        if (/not authenticated|run `wrangler login`/i.test(out)) {
          throw new Error('not logged in');
        }
        verifiedLogin = true;
      } catch {
        throw new PicturePipelineError(
          'Wrangler is not signed in on this Mac; run "wrangler login" after turning Cloudflare R2 on.'
        );
      }
    }
    return cachedCmd;
  };

  return {
    async putOriginal({ key, filePath, contentType }) {
      const cmd = ensureReady();
      try {
        execFileSync(
          cmd.bin,
          [
            ...cmd.prefixArgs,
            'r2',
            'object',
            'put',
            `${privateBucket}/${key}`,
            '--file',
            filePath,
            '--content-type',
            contentType,
            '--remote',
          ],
          { stdio: 'pipe' }
        );
      } catch (err) {
        throw new PicturePipelineError(
          `Failed to upload original "${key}" to private R2 bucket: ${scrubSecretsFromCliMessage(err.stderr || err.message)}.`
        );
      }
    },
    async putPublic({ key, filePath, contentType, cacheControl }) {
      const cmd = ensureReady();
      try {
        execFileSync(
          cmd.bin,
          [
            ...cmd.prefixArgs,
            'r2',
            'object',
            'put',
            `${publicBucket}/${key}`,
            '--file',
            filePath,
            '--content-type',
            contentType,
            '--cache-control',
            cacheControl,
            '--remote',
          ],
          { stdio: 'pipe' }
        );
      } catch (err) {
        throw new PicturePipelineError(
          `Failed to upload public image "${key}" to R2 bucket: ${scrubSecretsFromCliMessage(err.stderr || err.message)}.`
        );
      }
    },
    async deleteOriginal({ key }) {
      const cmd = ensureReady();
      execFileSync(
        cmd.bin,
        [...cmd.prefixArgs, 'r2', 'object', 'delete', `${privateBucket}/${key}`, '--remote'],
        { stdio: 'pipe' }
      );
    },
    async deletePublic({ key }) {
      const cmd = ensureReady();
      execFileSync(
        cmd.bin,
        [...cmd.prefixArgs, 'r2', 'object', 'delete', `${publicBucket}/${key}`, '--remote'],
        { stdio: 'pipe' }
      );
    },
  };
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
    throw new PicturePipelineError(
      'Publish requires the public Worker origin (--public-url https://<worker>.<subdomain>.workers.dev or PICTURES_PUBLIC_URL).'
    );
  }

  const r2 = uploader || createWranglerR2Adapter();
  const res = await processPicturesFolder({
    folderPath,
    cacheDir,
    baseUrl: cleanUrl,
    remove,
  });

  const uploadedOriginalsSet = new Set(res.state.uploadedOriginals || []);
  const uploadedPublicSet = new Set(res.state.uploadedPublic || []);

  let uploadedOriginalsCount = 0;
  let uploadedPublicCount = 0;
  let deletedObjectsCount = 0;

  // Upload only new or changed originals (to private bucket) and public WebP sizes (to public bucket)
  for (const item of Object.values(res.state.items)) {
    if (item.localSourcePath && item.originalKey && !uploadedOriginalsSet.has(item.originalKey)) {
      const mime = ORIGINAL_MIME_BY_EXT[item.originalExt] || 'application/octet-stream';
      await r2.putOriginal({
        key: item.originalKey,
        filePath: item.localSourcePath,
        contentType: mime,
      });
      uploadedOriginalsSet.add(item.originalKey);
      uploadedOriginalsCount++;
    }

    for (const sz of item.sizes) {
      if (!uploadedPublicSet.has(sz.path)) {
        await r2.putPublic({
          key: sz.path,
          filePath: path.join(res.publicDir, sz.path),
          contentType: 'image/webp',
          cacheControl: 'public, max-age=31536000, immutable',
        });
        uploadedPublicSet.add(sz.path);
        uploadedPublicCount++;
      }
    }
  }

  // Delete from R2 ONLY works explicitly named via --remove (when no other retained work references that content hash)
  const activeOriginalKeys = new Set(Object.values(res.state.items).map((it) => it.originalKey).filter(Boolean));
  const activePublicKeys = new Set(
    Object.values(res.state.items).flatMap((it) => it.sizes.map((s) => s.path))
  );

  for (const rem of res.removedExplicitly) {
    const origKey = rem.item?.originalKey;
    if (origKey && !activeOriginalKeys.has(origKey) && uploadedOriginalsSet.has(origKey) && r2.deleteOriginal) {
      await r2.deleteOriginal({ key: origKey });
      uploadedOriginalsSet.delete(origKey);
      deletedObjectsCount++;
    }
    for (const sz of rem.item?.sizes || []) {
      if (!activePublicKeys.has(sz.path) && uploadedPublicSet.has(sz.path) && r2.deletePublic) {
        await r2.deletePublic({ key: sz.path });
        uploadedPublicSet.delete(sz.path);
        deletedObjectsCount++;
      }
    }
  }

  res.state.uploadedOriginals = [...uploadedOriginalsSet];
  res.state.uploadedPublic = [...uploadedPublicSet];
  await fs.writeFile(res.statePath, `${JSON.stringify(res.state, null, 2)}\n`, 'utf8');

  validatePictureWorksData(res.manifest);
  const absSiteManifest = path.resolve(siteManifestPath);
  await fs.mkdir(path.dirname(absSiteManifest), { recursive: true });
  await fs.writeFile(absSiteManifest, `${JSON.stringify(res.manifest, null, 2)}\n`, 'utf8');

  return {
    ...res,
    siteManifestPath: absSiteManifest,
    uploadedOriginalsCount,
    uploadedPublicCount,
    deletedObjectsCount,
  };
}

export async function ensureBuiltSiteDir(rootDir = process.cwd()) {
  const absRoot = path.resolve(rootDir);
  const siteDir = path.join(absRoot, '_site');
  const lockDir = path.join(absRoot, '.cache', 'eleventy-build.lock');
  await fs.mkdir(path.join(absRoot, '.cache'), { recursive: true });

  const isSiteFresh = async (ignoreLock = false) => {
    try {
      if (!ignoreLock) {
        const lockExists = await fs.stat(lockDir).then(() => true, () => false);
        if (lockExists) return false;
      }
      const [idxSt, zhIdxSt, houseDataSt, corpusSt, jsSt, cssSt, siteJsSt, siteCssSt] = await Promise.all([
        fs.stat(path.join(siteDir, 'index.html')),
        fs.stat(path.join(siteDir, 'zh/index.html')),
        fs.stat(path.join(siteDir, 'lab/house-v7-data.json')),
        fs.stat(path.join(siteDir, 'assets/agent-corpus.json')),
        fs.stat(path.join(absRoot, 'src/assets/lab/v7/stations-studio-factory.js')),
        fs.stat(path.join(absRoot, 'src/assets/lab/v7/house-v7.css')),
        fs.stat(path.join(siteDir, 'assets/lab/v7/stations-studio-factory.js')),
        fs.stat(path.join(siteDir, 'assets/lab/v7/house-v7.css')),
      ]);
      return (
        idxSt.size > 0
        && zhIdxSt.size > 0
        && houseDataSt.size > 1000
        && corpusSt.size > 0
        && siteJsSt.mtimeMs >= jsSt.mtimeMs
        && siteCssSt.mtimeMs >= cssSt.mtimeMs
      );
    } catch {
      return false;
    }
  };

  if (await isSiteFresh(false)) return siteDir;

  let acquired = false;
  for (let i = 0; i < 600; i++) {
    try {
      await fs.mkdir(lockDir);
      acquired = true;
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
      if (await isSiteFresh(false)) return siteDir;
    }
  }

  try {
    if (!(await isSiteFresh(true))) {
      execFileSync(
        process.execPath,
        [path.join(absRoot, 'node_modules/@11ty/eleventy/cmd.cjs')],
        {
          cwd: absRoot,
          stdio: 'pipe',
        }
      );
    }
    return siteDir;
  } finally {
    if (acquired) {
      await fs.rm(lockDir, { recursive: true, force: true }).catch(() => {});
    }
  }
}

export async function startLocalPreviewServer({
  rootDir = process.cwd(),
  manifestPath,
  publicDir,
  port = 8082,
} = {}) {
  const absRoot = path.resolve(rootDir);
  const absPublic = path.resolve(publicDir);
  const siteDir = await ensureBuiltSiteDir(absRoot);

  const rawManifest = JSON.parse(await fs.readFile(path.resolve(manifestPath), 'utf8'));
  validatePictureWorksData(rawManifest);
  const previewHouseData = await buildLabHouseV7({
    root: absRoot,
    pictureWorks: rawManifest,
  });
  const houseDataBuf = Buffer.from(JSON.stringify(previewHouseData), 'utf8');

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
    '.xml': 'application/xml; charset=utf-8',
  };

  const server = http.createServer(async (req, res) => {
    try {
      const method = (req.method || 'GET').toUpperCase();
      if (method !== 'GET' && method !== 'HEAD') {
        res.writeHead(405, { Allow: 'GET, HEAD' }).end();
        return;
      }
      const u = new URL(req.url, 'http://127.0.0.1');
      const dec = decodeURIComponent(u.pathname);

      if (dec === '/lab/house-v7-data.json') {
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-cache',
          'Content-Length': String(houseDataBuf.length),
        });
        res.end(method === 'HEAD' ? undefined : houseDataBuf);
        return;
      }

      if (dec.startsWith('/__local-pictures/')) {
        const rel = dec.slice('/__local-pictures/'.length);
        const fp = path.resolve(absPublic, rel);
        if (!fp.startsWith(absPublic + path.sep)) {
          res.writeHead(404).end('Not found');
          return;
        }
        const buf = await fs.readFile(fp);
        res.writeHead(200, {
          'Content-Type': 'image/webp',
          'Cache-Control': 'no-cache',
          'Content-Length': String(buf.length),
        });
        res.end(method === 'HEAD' ? undefined : buf);
        return;
      }

      let rel = dec;
      if (rel.endsWith('/')) rel += 'index.html';
      else if (!path.extname(rel)) rel += '/index.html';

      const fp = path.resolve(siteDir, '.' + rel);
      if (!fp.startsWith(siteDir + path.sep)) {
        res.writeHead(404).end('Not found');
        return;
      }
      const buf = await fs.readFile(fp);
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream',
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

// Local HTTP runner for workers/pictures/src/index.mjs backed by a read-only local folder R2 binding
export async function startLocalWorkerServer({ publicDir, port = 0 } = {}) {
  const absPublic = path.resolve(publicDir);

  const readOnlyBucket = {
    async head(key) {
      const fp = path.resolve(absPublic, key);
      if (!fp.startsWith(absPublic + path.sep)) return null;
      try {
        const st = await fs.stat(fp);
        if (!st.isFile()) return null;
        return {
          key,
          size: st.size,
          httpEtag: `"${key}"`,
        };
      } catch {
        return null;
      }
    },
    async get(key) {
      const fp = path.resolve(absPublic, key);
      if (!fp.startsWith(absPublic + path.sep)) return null;
      try {
        const buf = await fs.readFile(fp);
        return {
          key,
          size: buf.length,
          httpEtag: `"${key}"`,
          body: buf,
        };
      } catch {
        return null;
      }
    },
  };

  const server = http.createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const bodyBuf = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
      const method = (req.method || 'GET').toUpperCase();
      const fullUrl = `http://${req.headers.host || '127.0.0.1'}${req.url}`;
      const cfReq = new Request(fullUrl, {
        method,
        headers: req.headers,
        body: method === 'GET' || method === 'HEAD' ? undefined : bodyBuf,
      });
      const cfRes = await pictureWorker.fetch(cfReq, { PUBLIC_PICTURES: readOnlyBucket });
      const resHeaders = {};
      cfRes.headers.forEach((v, k) => {
        resHeaders[k] = v;
      });
      const outBuf = Buffer.from(await cfRes.arrayBuffer());
      res.writeHead(cfRes.status, resHeaders);
      res.end(method === 'HEAD' ? undefined : outBuf);
    } catch {
      res.writeHead(500).end('Internal error');
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });

  const actualPort = server.address().port;
  return {
    port: actualPort,
    origin: `http://127.0.0.1:${actualPort}`,
    close: () => new Promise((r) => server.close(r)),
  };
}
