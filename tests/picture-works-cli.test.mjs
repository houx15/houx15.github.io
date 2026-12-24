import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  cleanUnusedPictures,
  parseTextSidecar,
  previewPictures,
  publishPictures,
  startLocalPreviewServer,
  stripWebpMetadataChunks,
} from '../lib/picture-pipeline.mjs';
import workerModule from '../workers/pictures/src/index.mjs';
import { withExclusiveSiteBuild } from './helpers/site-build.mjs';

const ROOT = path.resolve('.');

async function startLocalWorkerServer({ publicDir }) {
  const absPub = path.resolve(publicDir);
  const resolveObj = async (key) => {
    const clean = String(key || '');
    if (!clean || clean.includes('..') || path.isAbsolute(clean)) return null;
    const fp = path.resolve(absPub, clean);
    if (!fp.startsWith(absPub + path.sep)) return null;
    try {
      const buf = await fs.readFile(fp);
      const etag = `"${crypto.createHash('sha1').update(buf).digest('hex')}"`;
      return {
        size: buf.length,
        httpEtag: etag,
        body: buf,
        writeHttpMetadata(headers) {
          headers.set('Content-Type', 'image/webp');
          headers.set('Cache-Control', 'public, max-age=31536000, immutable');
        },
      };
    } catch {
      return null;
    }
  };
  const env = {
    PUBLIC_PICTURES: {
      head: (key) => resolveObj(key),
      get: (key) => resolveObj(key),
    },
  };
  const server = http.createServer(async (req, res) => {
    const origin = `http://127.0.0.1:${server.address().port}`;
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = chunks.length > 0 && req.method !== 'GET' && req.method !== 'HEAD' ? Buffer.concat(chunks) : undefined;
    const cfResp = await workerModule.fetch(new Request(`${origin}${req.url}`, { method: req.method, headers: req.headers, body }), env);
    const respHeaders = {};
    cfResp.headers.forEach((v, k) => { respHeaders[k] = v; });
    res.writeHead(cfResp.status, respHeaders);
    res.end(req.method === 'HEAD' ? undefined : Buffer.from(await cfResp.arrayBuffer()));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((r) => server.close(r)),
  };
}

// Independent Swift tool #1: generates 12 diverse test images (HEIC with GPS + EXIF Orientation 6,
// Display P3 wide-gamut TIFF & PNG, 4200x2800 large JPEG, 2800x760 panorama, 500x360 small image)
// AND acts as an independent metadata + pixel inspector (`inspect <path>`).
const SWIFT_TEST_FIXTURE_TOOL = `
import Foundation
import ImageIO
import CoreGraphics
import UniformTypeIdentifiers

func makeSplitImage(width: Int, height: Int, space: CGColorSpace, top: (CGFloat, CGFloat, CGFloat, CGFloat), bot: (CGFloat, CGFloat, CGFloat, CGFloat)) -> CGImage {
    let ctx = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0, space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.setFillColor(CGColor(colorSpace: space, components: [bot.0, bot.1, bot.2, bot.3])!)
    ctx.fill(CGRect(x: 0, y: 0, width: width, height: height / 2))
    ctx.setFillColor(CGColor(colorSpace: space, components: [top.0, top.1, top.2, top.3])!)
    ctx.fill(CGRect(x: 0, y: height / 2, width: width, height: height - height / 2))
    return ctx.makeImage()!
}

func writeImg(_ img: CGImage, to path: String, uti: CFString, props: [CFString: Any]) throws {
    guard let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: path) as CFURL, uti, 1, nil) else { exit(2) }
    CGImageDestinationAddImage(dest, img, props as CFDictionary)
    if !CGImageDestinationFinalize(dest) { exit(2) }
}

let richMeta: [CFString: Any] = [
    kCGImagePropertyGPSDictionary: [
        kCGImagePropertyGPSLatitude: 40.3431, kCGImagePropertyGPSLatitudeRef: "N",
        kCGImagePropertyGPSLongitude: 74.6551, kCGImagePropertyGPSLongitudeRef: "W"
    ],
    kCGImagePropertyExifDictionary: [
        kCGImagePropertyExifDateTimeOriginal: "2026:10:15 14:30:00",
        kCGImagePropertyExifBodySerialNumber: "SN-SECRET-998877"
    ],
    kCGImagePropertyTIFFDictionary: [
        kCGImagePropertyTIFFMake: "TestCamera", kCGImagePropertyTIFFModel: "MiniPro"
    ]
]

let args = CommandLine.arguments
if args[1] == "generate" {
    let root = args[2]
    let srgb = CGColorSpace(name: CGColorSpace.sRGB)!
    let p3 = CGColorSpace(name: CGColorSpace.displayP3)!
    let s1 = (root as NSString).appendingPathComponent("水彩与速写")
    let s2 = (root as NSString).appendingPathComponent("旅途胶片")
    let s3 = (root as NSString).appendingPathComponent("静物习作")
    try FileManager.default.createDirectory(atPath: s1, withIntermediateDirectories: true)
    try FileManager.default.createDirectory(atPath: s2, withIntermediateDirectories: true)
    try FileManager.default.createDirectory(atPath: s3, withIntermediateDirectories: true)

    // 1. HEIC with GPS + EXIF Orientation 6 (raw 1200x900 -> upright 900x1200, raw left=red -> upright top=red, raw right=blue -> upright bottom=blue)
    do {
        let ctx = CGContext(data: nil, width: 1200, height: 900, bitsPerComponent: 8, bytesPerRow: 0, space: srgb, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        ctx.setFillColor(CGColor(colorSpace: srgb, components: [0.85, 0.15, 0.15, 1.0])!)
        ctx.fill(CGRect(x: 0, y: 0, width: 600, height: 900))
        ctx.setFillColor(CGColor(colorSpace: srgb, components: [0.12, 0.35, 0.78, 1.0])!)
        ctx.fill(CGRect(x: 600, y: 0, width: 600, height: 900))
        var m = richMeta; m[kCGImagePropertyOrientation] = 6
        try writeImg(ctx.makeImage()!, to: (s1 as NSString).appendingPathComponent("林间小径.heic"), uti: UTType.heic.identifier as CFString, props: m)
    }
    try writeImg(makeSplitImage(width: 1800, height: 1200, space: srgb, top: (0.82, 0.56, 0.32, 1), bot: (0.36, 0.52, 0.58, 1)), to: (s1 as NSString).appendingPathComponent("石桥秋色.jpg"), uti: UTType.jpeg.identifier as CFString, props: richMeta)
    try writeImg(makeSplitImage(width: 1600, height: 1600, space: srgb, top: (0.90, 0.84, 0.72, 1), bot: (0.64, 0.54, 0.42, 1)), to: (s1 as NSString).appendingPathComponent("庭院窗影.png"), uti: UTType.png.identifier as CFString, props: richMeta)
    try writeImg(makeSplitImage(width: 2800, height: 760, space: srgb, top: (0.88, 0.80, 0.66, 1), bot: (0.28, 0.40, 0.52, 1)), to: (s1 as NSString).appendingPathComponent("远山长卷.png"), uti: UTType.png.identifier as CFString, props: [:])
    try writeImg(makeSplitImage(width: 1000, height: 1400, space: srgb, top: (0.76, 0.80, 0.74, 1), bot: (0.48, 0.54, 0.46, 1)), to: (s1 as NSString).appendingPathComponent("study-05.heic"), uti: UTType.heic.identifier as CFString, props: richMeta)

    try writeImg(makeSplitImage(width: 4200, height: 2800, space: srgb, top: (0.86, 0.58, 0.34, 1), bot: (0.18, 0.32, 0.44, 1)), to: (s2 as NSString).appendingPathComponent("海港暮色.jpg"), uti: UTType.jpeg.identifier as CFString, props: richMeta)
    try writeImg(makeSplitImage(width: 1800, height: 1200, space: p3, top: (0.92, 0.20, 0.14, 1), bot: (0.92, 0.20, 0.14, 1)), to: (s2 as NSString).appendingPathComponent("红叶宽色域.tiff"), uti: UTType.tiff.identifier as CFString, props: richMeta)
    try writeImg(makeSplitImage(width: 1400, height: 2100, space: srgb, top: (0.78, 0.70, 0.58, 1), bot: (0.40, 0.32, 0.24, 1)), to: (s2 as NSString).appendingPathComponent("石拱门下.jpg"), uti: UTType.jpeg.identifier as CFString, props: richMeta)
    try writeImg(makeSplitImage(width: 2000, height: 1500, space: srgb, top: (0.52, 0.60, 0.64, 1), bot: (0.30, 0.36, 0.40, 1)), to: (s2 as NSString).appendingPathComponent("雨日屋檐.jpeg"), uti: UTType.jpeg.identifier as CFString, props: richMeta)

    try writeImg(makeSplitImage(width: 1600, height: 1200, space: p3, top: (0.94, 0.42, 0.12, 1), bot: (0.86, 0.76, 0.62, 1)), to: (s3 as NSString).appendingPathComponent("柿子与白瓷盘.png"), uti: UTType.png.identifier as CFString, props: [:])
    try writeImg(makeSplitImage(width: 900, height: 2000, space: srgb, top: (0.80, 0.68, 0.42, 1), bot: (0.46, 0.36, 0.22, 1)), to: (s3 as NSString).appendingPathComponent("黄铜水壶.tif"), uti: UTType.tiff.identifier as CFString, props: richMeta)
    try writeImg(makeSplitImage(width: 500, height: 360, space: srgb, top: (0.66, 0.76, 0.82, 1), bot: (0.44, 0.56, 0.64, 1)), to: (s3 as NSString).appendingPathComponent("掌心海岸.png"), uti: UTType.png.identifier as CFString, props: richMeta)
    exit(0)
}

if args[1] == "inspect" {
    let url = URL(fileURLWithPath: args[2])
    guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
          let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [String: Any],
          let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else { exit(2) }
    let srgb = CGColorSpace(name: CGColorSpace.sRGB)!
    var pixels = [UInt8](repeating: 0, count: img.width * img.height * 4)
    let ctx = CGContext(data: &pixels, width: img.width, height: img.height, bitsPerComponent: 8, bytesPerRow: img.width * 4, space: srgb, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.draw(img, in: CGRect(x: 0, y: 0, width: img.width, height: img.height))
    let midX = img.width / 2
    let topOff = (20 * img.width + midX) * 4
    let botOff = ((img.height - 21) * img.width + midX) * 4
    let summary: [String: Any] = [
        "width": img.width, "height": img.height,
        "hasGPS": props[kCGImagePropertyGPSDictionary as String] != nil,
        "hasExif": props[kCGImagePropertyExifDictionary as String] != nil,
        "hasTIFF": props[kCGImagePropertyTIFFDictionary as String] != nil,
        "hasIPTC": props[kCGImagePropertyIPTCDictionary as String] != nil,
        "topRGB": [Int(pixels[topOff]), Int(pixels[topOff + 1]), Int(pixels[topOff + 2])],
        "botRGB": [Int(pixels[botOff]), Int(pixels[botOff + 1]), Int(pixels[botOff + 2])]
    ]
    FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: summary))
    exit(0)
}
`;

test('Cross-platform RIFF WebP metadata scrubber, series.txt parser, and read-only Cloudflare Worker HTTP semantics', async (t) => {
  // 1. Construct a valid RIFF WEBP with VP8X metadata flags + planted EXIF, XMP , ICCP chunks & GPS/serial bytes
  const baseWebp = Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=', 'base64');
  const vp8Chunk = baseWebp.subarray(12);
  const makeChunk = (cc, payload) => {
    const b = Buffer.from(payload);
    const pad = b.length % 2 ? Buffer.from([0]) : Buffer.alloc(0);
    const h = Buffer.alloc(8);
    h.write(cc, 0, 'ascii');
    h.writeUInt32LE(b.length, 4);
    return Buffer.concat([h, b, pad]);
  };
  const vp8xPayload = Buffer.alloc(10, 0);
  vp8xPayload[0] = 0x20 | 0x08 | 0x04; // ICC + EXIF + XMP flags ON
  const dirtyBody = Buffer.concat([
    makeChunk('VP8X', vp8xPayload),
    makeChunk('ICCP', 'DisplayP3Profile'),
    vp8Chunk,
    makeChunk('EXIF', 'GPS 40.3431 N 74.6551 W SN-SECRET-998877 TestCamera'),
    makeChunk('XMP ', '<x:xmpmeta>Princeton NJ</x:xmpmeta>'),
  ]);
  const dirtyHeader = Buffer.alloc(12);
  dirtyHeader.write('RIFF', 0, 'ascii');
  dirtyHeader.writeUInt32LE(4 + dirtyBody.length, 4);
  dirtyHeader.write('WEBP', 8, 'ascii');
  const cleaned = stripWebpMetadataChunks(Buffer.concat([dirtyHeader, dirtyBody]));

  const latin = cleaned.toString('latin1');
  assert.equal(latin.includes('EXIF') || latin.includes('XMP ') || latin.includes('ICCP'), false);
  assert.equal(latin.includes('SN-SECRET') || latin.includes('40.3431') || latin.includes('Princeton'), false);
  assert.equal(cleaned[20] & (0x20 | 0x08 | 0x04), 0, 'VP8X metadata flags must be cleared');

  // 2. series.txt single-format parser & clear 1-sentence error on unknown keys
  const parsed = parseTextSidecar([
    'en: Watercolors',
    'order: a.jpg, b.png',
    '[a.jpg]',
    'title: none',
    'year: 2026',
    'alt: Bridge sketch',
  ].join('\n'));
  assert.equal(parsed.en, 'Watercolors');
  assert.deepEqual(parsed.order, ['a.jpg', 'b.png']);
  assert.equal(parsed.works.get('a.jpg').title, null);
  assert.equal(parsed.works.get('a.jpg').titleExplicit, true);
  assert.throws(() => parseTextSidecar('[a.jpg]\nunknown_key: foo'), /unknown work field/i);

  // 3. Local HTTP run of Cloudflare Worker (GET, HEAD, 304 ETag, 405 non-read methods, 404 everything else)
  const tmpPub = await fs.mkdtemp(path.join(os.tmpdir(), 'houx15-worker-test-'));
  t.after(() => fs.rm(tmpPub, { recursive: true, force: true }));
  const validKey = 'w/0123456789abcdef01234567-640.webp';
  await fs.mkdir(path.join(tmpPub, 'w'), { recursive: true });
  await fs.writeFile(path.join(tmpPub, validKey), cleaned);

  const workerSrv = await startLocalWorkerServer({ publicDir: tmpPub });
  t.after(() => workerSrv.close());

  const getRes = await fetch(`${workerSrv.origin}/${validKey}`);
  assert.equal(getRes.status, 200);
  assert.equal(getRes.headers.get('content-type'), 'image/webp');
  assert.equal(getRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(getRes.headers.get('x-content-type-options'), 'nosniff');
  const etag = getRes.headers.get('etag');
  assert.ok(etag);
  assert.equal(Buffer.from(await getRes.arrayBuffer()).equals(cleaned), true);

  const condRes = await fetch(`${workerSrv.origin}/${validKey}`, { headers: { 'If-None-Match': etag } });
  assert.equal(condRes.status, 304);

  const headRes = await fetch(`${workerSrv.origin}/${validKey}`, { method: 'HEAD' });
  assert.equal(headRes.status, 200);
  assert.equal((await headRes.arrayBuffer()).byteLength, 0);

  for (const method of ['PUT', 'POST', 'DELETE', 'PATCH']) {
    const mRes = await fetch(`${workerSrv.origin}/${validKey}`, { method, body: method === 'DELETE' ? undefined : 'x' });
    assert.equal(mRes.status, 405);
    assert.equal(mRes.headers.get('allow'), 'GET, HEAD');
  }

  for (const badPath of ['/', '/w/ffffffffffffffffffffffff-640.webp', '/originals/secret.heic', '/w/../state.json', '/favicon.ico']) {
    const r404 = await fetch(`${workerSrv.origin}${badPath}`);
    assert.equal(r404.status, 404, `Worker must return 404 for ${badPath}`);
  }
});

test('macOS native 12-picture Stage 2 pipeline: HEIC+GPS+rotation, wide-gamut Display P3 TIFF/PNG, 4200px, small, WebP, dual macOS tools (ImageIO + sips), preview server, publish & clean', { skip: process.platform !== 'darwin' }, async (t) => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'houx15-pic-stage2-'));
  t.after(() => fs.rm(tmpRoot, { recursive: true, force: true }));

  const toolSrc = path.join(tmpRoot, 'fixture-tool.swift');
  const toolBin = path.join(tmpRoot, 'fixture-tool');
  await fs.writeFile(toolSrc, SWIFT_TEST_FIXTURE_TOOL, 'utf8');
  execFileSync('/usr/bin/swiftc', ['-O', toolSrc, '-o', toolBin], { stdio: 'pipe' });

  const picturesFolder = path.join(tmpRoot, 'OwnerPortfolio');
  const cacheDir = path.join(tmpRoot, 'cache');
  const siteManifestPath = path.join(tmpRoot, 'pictureWorks.json');
  execFileSync(toolBin, ['generate', picturesFolder], { stdio: 'pipe' });

  // Verify source HEIC has real embedded GPS & EXIF metadata in both independent tools before stripping
  const heicSourcePath = path.join(picturesFolder, '水彩与速写', '林间小径.heic');
  const srcInspect = JSON.parse(execFileSync(toolBin, ['inspect', heicSourcePath], { stdio: 'pipe' }).toString('utf8'));
  assert.equal(srcInspect.hasGPS, true);
  assert.equal(srcInspect.hasExif, true);
  assert.match(execFileSync('/usr/bin/sips', ['-g', 'all', heicSourcePath], { stdio: 'pipe' }).toString('utf8'), /TestCamera/);

  await fs.writeFile(
    path.join(picturesFolder, '水彩与速写', 'series.txt'),
    [
      'en: Watercolors & Sketches',
      'order: 石桥秋色.jpg, 林间小径.heic, 庭院窗影.png, 远山长卷.png, study-05.heic',
      '[石桥秋色.jpg]', 'en: Stone Bridge in Autumn', 'year: 2026', 'text: 午后河岸石桥边的水彩写生。', 'text_en: Afternoon watercolor wash.', 'alt: 秋日石拱桥倒影水彩。', 'alt_en: Watercolor stone arch bridge.',
      '[林间小径.heic]', 'en: Cypress Alley', 'year: 2025', 'alt: 竖幅水彩小径。', 'alt_en: Vertical footpath study.',
      '[庭院窗影.png]', 'alt: 庭院方形窗影。',
      '[远山长卷.png]', 'alt: 远山横幅长卷。',
      '[study-05.heic]', 'title: none', 'alt: 湖畔芦苇竖幅速写。', 'alt_en: Vertical ink wash of lakeside reeds.',
    ].join('\n'),
    'utf8'
  );
  await fs.writeFile(
    path.join(picturesFolder, '旅途胶片', 'series.txt'),
    [
      '[海港暮色.jpg]', 'alt: 海港暮色大图。',
      '[红叶宽色域.tiff]', 'alt: 红叶宽色域习作。',
      '[石拱门下.jpg]', 'alt: 石拱门下光影。',
      '[雨日屋檐.jpeg]', 'alt: 雨日屋檐街景。',
    ].join('\n'),
    'utf8'
  );
  await fs.writeFile(
    path.join(picturesFolder, '静物习作', 'series.txt'),
    [
      'en: Still Life Studies',
      '[柿子与白瓷盘.png]', 'alt: 柿子与白瓷盘静物。',
      '[黄铜水壶.tif]', 'alt: 黄铜水壶竖幅静物。',
      '[掌心海岸.png]', 'en: Pocket Coast', 'year: 2024', 'alt: 小幅海岸小品。', 'alt_en: Small coastal study.',
    ].join('\n'),
    'utf8'
  );

  // 1. Unsupported format and corrupt image each stop with ONE clear sentence
  for (const [badRel, content] of [['invoice.pdf', '%PDF-1.7 fake'], ['corrupt.jpg', 'not-a-valid-jpeg']]) {
    const badPath = path.join(picturesFolder, '旅途胶片', badRel);
    await fs.writeFile(badPath, content);
    const badRun = spawnSync(process.execPath, [path.join(ROOT, 'scripts/pictures.mjs'), 'preview', picturesFolder, '--cache-dir', cacheDir, '--no-serve'], { cwd: ROOT, encoding: 'utf8' });
    assert.notEqual(badRun.status, 0);
    const lines = badRun.stderr.trim().split(/\r?\n/).filter(Boolean);
    assert.equal(lines.length, 1, `Expected 1-sentence error for ${badRel}, got:\n${badRun.stderr}`);
    await fs.rm(badPath);
  }

  // 2. Preview 12 works: orientation 6 rotation, Display P3 -> sRGB conversion, 4200px cap, 500x360 non-enlargement, untitled work
  const prevRes = await previewPictures({ folderPath: picturesFolder, cacheDir });
  assert.equal(prevRes.manifest.series.length, 3);
  assert.equal(prevRes.manifest.series.flatMap((s) => s.works).length, 12);

  const s1 = prevRes.manifest.series.find((s) => s.name?.en === 'Watercolors & Sketches');
  assert.equal(s1.works[0].title?.en, 'Stone Bridge in Autumn', 'series.txt order respected');
  const cypressWork = s1.works.find((w) => w.title?.en === 'Cypress Alley');
  assert.equal(cypressWork.width, 900);
  assert.equal(cypressWork.height, 1200);
  const cypressPixels = JSON.parse(execFileSync(toolBin, ['inspect', path.join(prevRes.publicDir, cypressWork.sizes[cypressWork.sizes.length - 1].path)], { stdio: 'pipe' }).toString('utf8'));
  assert.ok(cypressPixels.topRGB[0] > 170 && cypressPixels.topRGB[2] < 90);
  assert.ok(cypressPixels.botRGB[2] > 150 && cypressPixels.botRGB[0] < 90);

  const travelSeries = prevRes.manifest.series.find((s) => s.name === '旅途胶片');
  const p3Work = travelSeries.works.find((w) => w.title === '红叶宽色域');
  const p3Pixels = JSON.parse(execFileSync(toolBin, ['inspect', path.join(prevRes.publicDir, p3Work.sizes[0].path)], { stdio: 'pipe' }).toString('utf8'));
  assert.ok(p3Pixels.topRGB[0] >= 248, `Display P3 must convert to saturated sRGB R>=248 (got ${p3Pixels.topRGB.join(',')})`);

  const harborWork = travelSeries.works.find((w) => w.title === '海港暮色');
  assert.deepEqual(harborWork.sizes.map((z) => Math.max(z.w, z.h)), [640, 1600, 2560]);

  const stillSeries = prevRes.manifest.series.find((s) => s.name?.en === 'Still Life Studies');
  const pocketWork = stillSeries.works.find((w) => w.title?.en === 'Pocket Coast');
  assert.deepEqual(pocketWork.sizes.map((z) => [z.w, z.h]), [[500, 360]]);

  const untitledWork = s1.works.find((w) => w.id === 'study-05');
  assert.equal(untitledWork.title, undefined);
  assert.equal(untitledWork.year, undefined);
  assert.equal(untitledWork.note, undefined);

  // 3. ZERO metadata left in ANY public WebP (verified by ImageIO + /usr/bin/sips + byte scan), originals absent from manifest
  assert.doesNotMatch(JSON.stringify(prevRes.manifest), /originals|\.heic|\.jpg|\.jpeg|\.png|\.tif|TestCamera|SN-SECRET|40\.3431|74\.6551|\/Users\/|\/tmp\//i);
  const publicFiles = (await fs.readdir(path.join(prevRes.publicDir, 'w'))).filter((f) => f.endsWith('.webp'));
  assert.ok(publicFiles.length >= 28);

  for (const fname of publicFiles) {
    assert.match(fname, /^[a-f0-9]{24}-\d+\.webp$/);
    const fp = path.join(prevRes.publicDir, 'w', fname);
    const meta1 = JSON.parse(execFileSync(toolBin, ['inspect', fp], { stdio: 'pipe' }).toString('utf8'));
    assert.equal(meta1.hasGPS || meta1.hasExif || meta1.hasTIFF || meta1.hasIPTC, false);
    const sipsOut = execFileSync('/usr/bin/sips', ['-g', 'all', fp], { stdio: 'pipe' }).toString('utf8');
    assert.doesNotMatch(sipsOut, /TestCamera|MiniPro|SN-SECRET|latitude|longitude|gps|creation|make:|model:/i);
  }

  // Also test .webp input format + preview server building fresh site output
  await fs.copyFile(path.join(prevRes.publicDir, 'w', publicFiles[0]), path.join(picturesFolder, '静物习作', '玻璃花瓶.webp'));
  await fs.appendFile(path.join(picturesFolder, '静物习作', 'series.txt'), '\n[玻璃花瓶.webp]\nalt: 玻璃花瓶静物。\n', 'utf8');
  const prev13 = await previewPictures({ folderPath: picturesFolder, cacheDir });

  await withExclusiveSiteBuild(ROOT, async () => {
    const previewSrv = await startLocalPreviewServer({
      manifestPath: prev13.manifestPath,
      publicDir: prev13.publicDir,
      port: 0,
    });
    try {
      const houseJson = await (await fetch(`http://127.0.0.1:${previewSrv.port}/lab/house-v7-data.json`)).json();
      assert.equal(houseJson.pictureWorks.totalWorks, 13);
      const imgRes = await fetch(`http://127.0.0.1:${previewSrv.port}/__local-pictures/${cypressWork.sizes[0].path}`);
      assert.equal(imgRes.status, 200);
    } finally {
      await previewSrv.close();
      execFileSync(process.execPath, [path.join(ROOT, 'node_modules/@11ty/eleventy/cmd.cjs')], { cwd: ROOT, stdio: 'pipe' });
    }
  });

  // 4. Incremental publish -> second run uploads 0 -> takeout reported -> explicit --remove -> clean deletes unused storage objects
  const r2Calls = { originals: [], public: [], deletedOriginals: [], deletedPublic: [] };
  const mockUploader = {
    async putOriginal(arg) { r2Calls.originals.push(arg); },
    async putPublic(arg) { r2Calls.public.push(arg); },
    async deleteOriginal(arg) { r2Calls.deletedOriginals.push(arg); },
    async deletePublic(arg) { r2Calls.deletedPublic.push(arg); },
  };

  const pub1 = await publishPictures({
    folderPath: picturesFolder,
    publicBaseUrl: 'https://houx15-pictures.example.workers.dev',
    cacheDir,
    siteManifestPath,
    uploader: mockUploader,
  });
  assert.equal(pub1.uploadedOriginalsCount, 13);
  assert.ok(pub1.uploadedPublicCount >= 29);

  const pub2 = await publishPictures({
    folderPath: picturesFolder,
    publicBaseUrl: 'https://houx15-pictures.example.workers.dev',
    cacheDir,
    siteManifestPath,
    uploader: mockUploader,
  });
  assert.equal(pub2.uploadedOriginalsCount, 0);
  assert.equal(pub2.uploadedPublicCount, 0);

  const pocketRef = `${stillSeries.id}/${pocketWork.id}`;
  await fs.rm(path.join(picturesFolder, '静物习作', '掌心海岸.png'));
  await previewPictures({ folderPath: picturesFolder, cacheDir, siteManifestPath });
  const pub3 = await publishPictures({
    folderPath: picturesFolder,
    publicBaseUrl: 'https://houx15-pictures.example.workers.dev',
    cacheDir,
    siteManifestPath,
    uploader: mockUploader,
  });
  assert.deepEqual(pub3.missingReported, [pocketRef]);
  assert.equal(r2Calls.deletedOriginals.length, 0);

  const pub4 = await publishPictures({
    folderPath: picturesFolder,
    publicBaseUrl: 'https://houx15-pictures.example.workers.dev',
    cacheDir,
    siteManifestPath,
    remove: [pocketRef],
    uploader: mockUploader,
  });
  assert.deepEqual(pub4.removedWorks, [pocketRef]);
  assert.equal(r2Calls.deletedOriginals.length, 0, 'publish changes the list only; clean deletes from storage');

  const liveSrv = http.createServer(async (_, res) => res.end(`{"pictureWorks":${await fs.readFile(siteManifestPath, 'utf8')}}`));
  await new Promise((r) => liveSrv.listen(0, '127.0.0.1', r));
  t.after(() => new Promise((r) => { liveSrv.closeAllConnections(); liveSrv.close(r); }));
  const cleaned = await cleanUnusedPictures({
    folderPath: picturesFolder,
    siteManifestPath,
    liveListUrl: `http://127.0.0.1:${liveSrv.address().port}/`,
    uploader: mockUploader,
  });
  assert.equal(cleaned.deletedCount, 2);
  assert.equal(r2Calls.deletedOriginals.length, 1);
  assert.equal(r2Calls.deletedPublic.length, 1);
});
