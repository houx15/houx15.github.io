import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { chromium } from 'playwright';
import {
  previewPictures,
  publishPictures,
  startLocalPreviewServer,
  startLocalWorkerServer,
} from '../lib/picture-pipeline.mjs';

const ROOT = path.resolve('.');

// Independent Swift tool #1: generates the 12 test images (including real HEIC with GPS + EXIF Orientation 6,
// Display P3 wide-gamut TIFF & PNG, 4200x2800 large JPEG, 2800x760 panorama, 500x360 small WebP, etc.)
// AND acts as an independent metadata + pixel inspector (`inspect <path>`).
const SWIFT_TEST_FIXTURE_TOOL = `
import Foundation
import ImageIO
import CoreGraphics
import UniformTypeIdentifiers

func makeSolidOrSplitImage(width: Int, height: Int, colorSpace: CGColorSpace, topRGBA: (CGFloat, CGFloat, CGFloat, CGFloat), bottomRGBA: (CGFloat, CGFloat, CGFloat, CGFloat)) -> CGImage {
    let ctx = CGContext(
        data: nil,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: 0,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
    )!
    // Note: CoreGraphics origin (0,0) is bottom-left!
    ctx.setFillColor(CGColor(colorSpace: colorSpace, components: [bottomRGBA.0, bottomRGBA.1, bottomRGBA.2, bottomRGBA.3])!)
    ctx.fill(CGRect(x: 0, y: 0, width: width, height: height / 2))
    ctx.setFillColor(CGColor(colorSpace: colorSpace, components: [topRGBA.0, topRGBA.1, topRGBA.2, topRGBA.3])!)
    ctx.fill(CGRect(x: 0, y: height / 2, width: width, height: height - height / 2))
    return ctx.makeImage()!
}

func writeImage(_ img: CGImage, to path: String, uti: CFString, props: [CFString: Any]) throws {
    let url = URL(fileURLWithPath: path)
    guard let dest = CGImageDestinationCreateWithURL(url as CFURL, uti, 1, nil) else {
        throw NSError(domain: "Fixture", code: 1, userInfo: [NSLocalizedDescriptionKey: "Cannot create destination for \\(path)"])
    }
    CGImageDestinationAddImage(dest, img, props as CFDictionary)
    if !CGImageDestinationFinalize(dest) {
        throw NSError(domain: "Fixture", code: 2, userInfo: [NSLocalizedDescriptionKey: "Cannot finalize \\(path)"])
    }
}

let gpsProps: [CFString: Any] = [
    kCGImagePropertyGPSLatitude: 40.3431,
    kCGImagePropertyGPSLatitudeRef: "N",
    kCGImagePropertyGPSLongitude: 74.6551,
    kCGImagePropertyGPSLongitudeRef: "W",
    kCGImagePropertyGPSAltitude: 62.0
]

let exifProps: [CFString: Any] = [
    kCGImagePropertyExifDateTimeOriginal: "2026:10:15 14:30:00",
    kCGImagePropertyExifLensModel: "35mm f/1.4",
    kCGImagePropertyExifBodySerialNumber: "SN-SECRET-998877"
]

let tiffProps: [CFString: Any] = [
    kCGImagePropertyTIFFMake: "TestCamera",
    kCGImagePropertyTIFFModel: "MiniPro"
]

let args = CommandLine.arguments
let mode = args.count > 1 ? args[1] : ""

if mode == "generate" {
    let root = args[2]
    let srgb = CGColorSpace(name: CGColorSpace.sRGB)!
    let p3 = CGColorSpace(name: CGColorSpace.displayP3)!

    let s1 = (root as NSString).appendingPathComponent("水彩与速写")
    let s2 = (root as NSString).appendingPathComponent("旅途胶片")
    let s3 = (root as NSString).appendingPathComponent("静物习作")
    try FileManager.default.createDirectory(atPath: s1, withIntermediateDirectories: true)
    try FileManager.default.createDirectory(atPath: s2, withIntermediateDirectories: true)
    try FileManager.default.createDirectory(atPath: s3, withIntermediateDirectories: true)

    let richMeta: [CFString: Any] = [
        kCGImagePropertyGPSDictionary: gpsProps,
        kCGImagePropertyExifDictionary: exifProps,
        kCGImagePropertyTIFFDictionary: tiffProps
    ]

    // 1. HEIC with GPS location + EXIF Orientation 6 (90 deg CW: raw 1200x900 -> upright 900x1200 portrait!)
    // For EXIF Orientation 6 (90° CW display rotation = right-top), raw left becomes upright top, raw right becomes upright bottom.
    // Let's draw raw left = red, raw right = blue, so after Orientation 6 is applied, upright top is red and upright bottom is blue!
    do {
        let ctx = CGContext(data: nil, width: 1200, height: 900, bitsPerComponent: 8, bytesPerRow: 0, space: srgb, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        ctx.setFillColor(CGColor(colorSpace: srgb, components: [0.85, 0.15, 0.15, 1.0])!)
        ctx.fill(CGRect(x: 0, y: 0, width: 600, height: 900)) // raw left -> upright top under orientation 6
        ctx.setFillColor(CGColor(colorSpace: srgb, components: [0.12, 0.35, 0.78, 1.0])!)
        ctx.fill(CGRect(x: 600, y: 0, width: 600, height: 900)) // raw right -> upright bottom under orientation 6
        let img = ctx.makeImage()!
        var m = richMeta
        m[kCGImagePropertyOrientation] = 6
        try writeImage(img, to: (s1 as NSString).appendingPathComponent("林间小径.heic"), uti: UTType.heic.identifier as CFString, props: m)
    }

    // 2. Landscape JPEG with GPS (1800x1200)
    try writeImage(
        makeSolidOrSplitImage(width: 1800, height: 1200, colorSpace: srgb, topRGBA: (0.82, 0.56, 0.32, 1), bottomRGBA: (0.36, 0.52, 0.58, 1)),
        to: (s1 as NSString).appendingPathComponent("石桥秋色.jpg"),
        uti: UTType.jpeg.identifier as CFString,
        props: richMeta
    )

    // 3. Square PNG (1600x1600)
    try writeImage(
        makeSolidOrSplitImage(width: 1600, height: 1600, colorSpace: srgb, topRGBA: (0.90, 0.84, 0.72, 1), bottomRGBA: (0.64, 0.54, 0.42, 1)),
        to: (s1 as NSString).appendingPathComponent("庭院窗影.png"),
        uti: UTType.png.identifier as CFString,
        props: richMeta
    )

    // 4. Very wide panoramic PNG (2800x760)
    try writeImage(
        makeSolidOrSplitImage(width: 2800, height: 760, colorSpace: srgb, topRGBA: (0.88, 0.80, 0.66, 1), bottomRGBA: (0.28, 0.40, 0.52, 1)),
        to: (s1 as NSString).appendingPathComponent("远山长卷.png"),
        uti: UTType.png.identifier as CFString,
        props: [:]
    )

    // 5. Untitled HEIC with GPS (1000x1400)
    try writeImage(
        makeSolidOrSplitImage(width: 1000, height: 1400, colorSpace: srgb, topRGBA: (0.76, 0.80, 0.74, 1), bottomRGBA: (0.48, 0.54, 0.46, 1)),
        to: (s1 as NSString).appendingPathComponent("study-05.heic"),
        uti: UTType.heic.identifier as CFString,
        props: richMeta
    )

    // 6. Very large JPEG with GPS (4200x2800)
    try writeImage(
        makeSolidOrSplitImage(width: 4200, height: 2800, colorSpace: srgb, topRGBA: (0.86, 0.58, 0.34, 1), bottomRGBA: (0.18, 0.32, 0.44, 1)),
        to: (s2 as NSString).appendingPathComponent("海港暮色.jpg"),
        uti: UTType.jpeg.identifier as CFString,
        props: richMeta
    )

    // 7. Wide-gamut Display P3 TIFF with GPS (1800x1200): P3 (0.92, 0.20, 0.14) -> sRGB R clamps near 255 (~254-255), whereas raw channel byte is 235
    try writeImage(
        makeSolidOrSplitImage(width: 1800, height: 1200, colorSpace: p3, topRGBA: (0.92, 0.20, 0.14, 1), bottomRGBA: (0.92, 0.20, 0.14, 1)),
        to: (s2 as NSString).appendingPathComponent("红叶宽色域.tiff"),
        uti: UTType.tiff.identifier as CFString,
        props: richMeta
    )

    // 8. Portrait JPEG (1400x2100)
    try writeImage(
        makeSolidOrSplitImage(width: 1400, height: 2100, colorSpace: srgb, topRGBA: (0.78, 0.70, 0.58, 1), bottomRGBA: (0.40, 0.32, 0.24, 1)),
        to: (s2 as NSString).appendingPathComponent("石拱门下.jpg"),
        uti: UTType.jpeg.identifier as CFString,
        props: richMeta
    )

    // 9. Medium landscape JPEG (2000x1500)
    try writeImage(
        makeSolidOrSplitImage(width: 2000, height: 1500, colorSpace: srgb, topRGBA: (0.52, 0.60, 0.64, 1), bottomRGBA: (0.30, 0.36, 0.40, 1)),
        to: (s2 as NSString).appendingPathComponent("雨日屋檐.jpeg"),
        uti: UTType.jpeg.identifier as CFString,
        props: richMeta
    )

    // 10. Wide-gamut Display P3 PNG (1600x1200)
    try writeImage(
        makeSolidOrSplitImage(width: 1600, height: 1200, colorSpace: p3, topRGBA: (0.94, 0.42, 0.12, 1), bottomRGBA: (0.86, 0.76, 0.62, 1)),
        to: (s3 as NSString).appendingPathComponent("柿子与白瓷盘.png"),
        uti: UTType.png.identifier as CFString,
        props: [:]
    )

    // 11. Tall narrow TIFF (900x2000)
    try writeImage(
        makeSolidOrSplitImage(width: 900, height: 2000, colorSpace: srgb, topRGBA: (0.80, 0.68, 0.42, 1), bottomRGBA: (0.46, 0.36, 0.22, 1)),
        to: (s3 as NSString).appendingPathComponent("黄铜水壶.tif"),
        uti: UTType.tiff.identifier as CFString,
        props: richMeta
    )

    // 12. Square HEIC with GPS (1200x1200) - small enough to test removal later, wait: let's make #12 a 500x360 small PNG/WebP to test non-enlargement AND WebP input!
    // We will write #12 as a 500x360 PNG first and convert or also test WebP input!
    try writeImage(
        makeSolidOrSplitImage(width: 500, height: 360, colorSpace: srgb, topRGBA: (0.66, 0.76, 0.82, 1), bottomRGBA: (0.44, 0.56, 0.64, 1)),
        to: (s3 as NSString).appendingPathComponent("掌心海岸.png"),
        uti: UTType.png.identifier as CFString,
        props: richMeta
    )
    exit(0)
}

if mode == "inspect" {
    let filePath = args[2]
    let url = URL(fileURLWithPath: filePath)
    guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
          let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [String: Any],
          let img = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
        fputs("ERR:INSPECT_FAILED\\n", stderr)
        exit(2)
    }

    // Sample top-center pixel and bottom-center pixel in sRGB
    let srgb = CGColorSpace(name: CGColorSpace.sRGB)!
    var pixels = [UInt8](repeating: 0, count: img.width * img.height * 4)
    let ctx = CGContext(data: &pixels, width: img.width, height: img.height, bitsPerComponent: 8, bytesPerRow: img.width * 4, space: srgb, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.draw(img, in: CGRect(x: 0, y: 0, width: img.width, height: img.height))
    let midX = img.width / 2
    let topOff = (20 * img.width + midX) * 4
    let botOff = ((img.height - 21) * img.width + midX) * 4

    let summary: [String: Any] = [
        "width": img.width,
        "height": img.height,
        "hasGPS": props[kCGImagePropertyGPSDictionary as String] != nil,
        "hasExif": props[kCGImagePropertyExifDictionary as String] != nil,
        "hasTIFF": props[kCGImagePropertyTIFFDictionary as String] != nil,
        "hasIPTC": props[kCGImagePropertyIPTCDictionary as String] != nil,
        "keys": Array(props.keys).sorted(),
        "topRGB": [Int(pixels[topOff]), Int(pixels[topOff + 1]), Int(pixels[topOff + 2])],
        "botRGB": [Int(pixels[botOff]), Int(pixels[botOff + 1]), Int(pixels[botOff + 2])]
    ]
    let json = try JSONSerialization.data(withJSONObject: summary)
    FileHandle.standardOutput.write(json)
    exit(0)
}
`;

// Independent pure-JS binary container & EXIF/GPS/XMP/ICC metadata reader (runs on both macOS and Linux CI)
function buildJpegApp1ExifWithGpsAndOrientation6() {
  // Builds a valid little-endian TIFF header inside JPEG APP1 ("Exif\0\0") with:
  // - IFD0 tag 0x010F (Make) = "TestCamera\0"
  // - IFD0 tag 0x0112 (Orientation) = 6 (90° CW)
  // - IFD0 tag 0x8769 (ExifIFDPointer) -> ExifIFD with 0xA431 (BodySerialNumber) = "SN-SECRET-998877\0"
  // - IFD0 tag 0x8825 (GPSInfoIFDPointer) -> GPS IFD with GPSLatitudeRef="N\0", GPSLatitude=40/1,20/1,35/1
  const tiff = Buffer.alloc(220, 0);
  tiff.write('II', 0, 'ascii');
  tiff.writeUInt16LE(0x002a, 2);
  tiff.writeUInt32LE(8, 4); // IFD0 at offset 8

  // IFD0: 4 entries (8 + 2 + 4*12 + 4 = 62)
  tiff.writeUInt16LE(4, 8);
  const writeEntry = (pos, tag, type, count, valOrOff) => {
    tiff.writeUInt16LE(tag, pos);
    tiff.writeUInt16LE(type, pos + 2);
    tiff.writeUInt32LE(count, pos + 4);
    tiff.writeUInt32LE(valOrOff, pos + 8);
  };
  const makeStr = 'TestCamera\0';
  tiff.write(makeStr, 64, 'ascii');
  writeEntry(10, 0x010f, 2, makeStr.length, 64); // Make
  writeEntry(22, 0x0112, 3, 1, 6); // Orientation = 6 (SHORT)
  writeEntry(34, 0x8769, 4, 1, 80); // ExifIFD at 80
  writeEntry(46, 0x8825, 4, 1, 130); // GPSIFD at 130
  tiff.writeUInt32LE(0, 58); // next IFD = 0

  // ExifIFD at 80: 1 entry (80 + 2 + 12 + 4 = 98)
  const serialStr = 'SN-SECRET-998877\0';
  tiff.writeUInt16LE(1, 80);
  writeEntry(82, 0xa431, 2, serialStr.length, 100);
  tiff.writeUInt32LE(0, 94);
  tiff.write(serialStr, 100, 'ascii');

  // GPS IFD at 130: 2 entries (130 + 2 + 24 + 4 = 160)
  tiff.writeUInt16LE(2, 130);
  // 0x0001 GPSLatitudeRef = "N\0" inline
  tiff.writeUInt16LE(0x0001, 132);
  tiff.writeUInt16LE(2, 134);
  tiff.writeUInt32LE(2, 136);
  tiff.write('N\0\0\0', 140, 'ascii');
  // 0x0002 GPSLatitude = 3 RATIONALs at offset 164 (24 bytes: 164..188)
  writeEntry(144, 0x0002, 5, 3, 164);
  tiff.writeUInt32LE(0, 156);
  tiff.writeUInt32LE(40, 164); tiff.writeUInt32LE(1, 168);
  tiff.writeUInt32LE(20, 172); tiff.writeUInt32LE(1, 176);
  tiff.writeUInt32LE(35, 180); tiff.writeUInt32LE(1, 184);

  const exifHeader = Buffer.from('Exif\0\0', 'ascii');
  const payload = Buffer.concat([exifHeader, tiff]);
  const app1 = Buffer.alloc(4 + payload.length);
  app1[0] = 0xff;
  app1[1] = 0xe1; // APP1
  app1.writeUInt16BE(2 + payload.length, 2);
  payload.copy(app1, 4);
  return app1;
}

function injectExifIntoJpeg(jpegBuf) {
  assert.equal(jpegBuf[0], 0xff);
  assert.equal(jpegBuf[1], 0xd8);
  const app1 = buildJpegApp1ExifWithGpsAndOrientation6();
  return Buffer.concat([jpegBuf.subarray(0, 2), app1, jpegBuf.subarray(2)]);
}

// Independent binary metadata inspector for JPEG & RIFF WebP containers
function inspectBinaryMetadata(buf) {
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let off = 2;
    let hasExif = false;
    let hasGps = false;
    let hasXmp = false;
    while (off + 4 <= buf.length && buf[off] === 0xff) {
      const marker = buf[off + 1];
      if (marker === 0xda || marker === 0xd9) break;
      const segLen = buf.readUInt16BE(off + 2);
      const seg = buf.subarray(off + 4, off + 2 + segLen);
      if (marker === 0xe1) {
        if (seg.subarray(0, 6).equals(Buffer.from('Exif\0\0'))) {
          hasExif = true;
          // Parse IFD0 tags inside little-endian TIFF
          const tiff = seg.subarray(6);
          if (tiff.toString('ascii', 0, 2) === 'II') {
            const ifdOff = tiff.readUInt32LE(4);
            const count = tiff.readUInt16LE(ifdOff);
            for (let i = 0; i < count; i++) {
              const tag = tiff.readUInt16LE(ifdOff + 2 + i * 12);
              if (tag === 0x8825) hasGps = true;
            }
          }
        }
        if (seg.toString('latin1').includes('http://ns.adobe.com/xap/')) hasXmp = true;
      }
      off += 2 + segLen;
    }
    const latin = buf.toString('latin1');
    return {
      container: 'jpeg',
      chunks: [],
      hasExif,
      hasGps,
      hasXmp,
      hasIcc: false,
      hasSecretStrings: latin.includes('SN-SECRET') || latin.includes('TestCamera'),
    };
  }

  // RIFF WEBP
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const chunks = [];
    let off = 12;
    let vp8xFlags = 0;
    while (off + 8 <= buf.length) {
      const cc = buf.toString('ascii', off, off + 4);
      const sz = buf.readUInt32LE(off + 4);
      chunks.push(cc);
      if (cc === 'VP8X' && off + 12 <= buf.length) {
        vp8xFlags = buf[off + 8];
      }
      off += 8 + sz + (sz % 2);
    }
    const latin = buf.toString('latin1');
    return {
      container: 'webp',
      chunks,
      hasExif: chunks.includes('EXIF') || Boolean(vp8xFlags & 0x08),
      hasXmp: chunks.includes('XMP ') || Boolean(vp8xFlags & 0x04),
      hasIcc: chunks.includes('ICCP') || Boolean(vp8xFlags & 0x20),
      hasGps: latin.includes('GPS') || chunks.includes('EXIF'),
      hasSecretStrings: latin.includes('SN-SECRET') || latin.includes('TestCamera'),
    };
  }

  throw new Error('Unknown container format');
}

test('Cross-platform Stage 2 pipeline & Cloudflare Worker: EXIF+GPS+Orientation stripping, incremental publish, removal by name, 1-sentence errors, local preview server, and Worker HTTP semantics', async (t) => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'houx15-pic-xplat-'));
  t.after(async () => {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  const picturesFolder = path.join(tmpRoot, 'Portfolio');
  const cacheDir = path.join(tmpRoot, 'cache');
  const siteManifestPath = path.join(tmpRoot, 'pictureWorks.json');
  const s1Dir = path.join(picturesFolder, '水彩与速写');
  const s2Dir = path.join(picturesFolder, '静物习作');
  await fs.mkdir(s1Dir, { recursive: true });
  await fs.mkdir(s2Dir, { recursive: true });

  // Generate real JPEG, PNG, and WebP test images using Chromium canvas + binary EXIF/GPS+Orientation6 injector
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent('<!doctype html><canvas id="c"></canvas>');
  const renderTestAsset = async (w, h, mime, drawKind) => {
    const b64 = await page.evaluate(({ width, height, mimeType, kind }) => {
      const c = document.getElementById('c');
      c.width = width;
      c.height = height;
      const g = c.getContext('2d');
      if (kind === 'left-red-right-blue') {
        g.fillStyle = '#d92626';
        g.fillRect(0, 0, width / 2, height);
        g.fillStyle = '#1f59c7';
        g.fillRect(width / 2, 0, width / 2, height);
      } else {
        g.fillStyle = '#d89658';
        g.fillRect(0, 0, width, height / 2);
        g.fillStyle = '#4b6e7d';
        g.fillRect(0, height / 2, width, height / 2);
      }
      const u = c.toDataURL(mimeType, 0.92);
      return u.slice(u.indexOf(',') + 1);
    }, { width: w, height: h, mimeType: mime, kind: drawKind });
    return Buffer.from(b64, 'base64');
  };

  // 1) Rotated JPEG (1200x900 raw with Orientation=6 -> 900x1200 upright, top red / bottom blue) + GPS + Camera serial
  const rawRotJpg = await renderTestAsset(1200, 900, 'image/jpeg', 'left-red-right-blue');
  const gpsRotJpg = injectExifIntoJpeg(rawRotJpg);
  const srcMetaCheck = inspectBinaryMetadata(gpsRotJpg);
  assert.equal(srcMetaCheck.hasExif, true, 'Independent binary inspector must detect EXIF on source JPEG');
  assert.equal(srcMetaCheck.hasGps, true, 'Independent binary inspector must detect GPS IFD on source JPEG');
  assert.equal(srcMetaCheck.hasSecretStrings, true, 'Independent binary inspector must detect camera/serial on source JPEG');
  await fs.writeFile(path.join(s1Dir, '林间小径.jpg'), gpsRotJpg);

  // 2) Very large 4200x2800 JPEG with GPS
  await fs.writeFile(path.join(s1Dir, '海港暮色.jpg'), injectExifIntoJpeg(await renderTestAsset(4200, 2800, 'image/jpeg', 'bands')));
  // 3) Very wide 2800x760 panoramic PNG
  await fs.writeFile(path.join(s1Dir, '远山长卷.png'), await renderTestAsset(2800, 760, 'image/png', 'bands'));
  // 4) Square 1600x1600 PNG
  await fs.writeFile(path.join(s1Dir, '庭院窗影.png'), await renderTestAsset(1600, 1600, 'image/png', 'bands'));
  // 5) Untitled portrait 1000x1400 JPEG with GPS
  await fs.writeFile(path.join(s2Dir, 'study-05.jpg'), injectExifIntoJpeg(await renderTestAsset(1000, 1400, 'image/jpeg', 'bands')));
  // 6) Small 500x360 WebP (must never enlarge)
  await fs.writeFile(path.join(s2Dir, '掌心海岸.webp'), await renderTestAsset(500, 360, 'image/webp', 'bands'));
  await browser.close();

  await fs.writeFile(
    path.join(s1Dir, 'series.txt'),
    [
      'en: Watercolors & Sketches',
      'order: 海港暮色.jpg, 林间小径.jpg, 庭院窗影.png, 远山长卷.png',
      '[林间小径.jpg]',
      'en: Cypress Alley',
      'year: 2025',
      'alt: 竖幅小径。',
      'alt_en: Vertical alley.',
    ].join('\n'),
    'utf8'
  );
  await fs.writeFile(
    path.join(s2Dir, 'series.txt'),
    [
      'en: Still Life Studies',
      '[study-05.jpg]',
      'title: none',
      'alt: 无题习作。',
      'alt_en: Untitled study.',
      '[掌心海岸.webp]',
      'en: Pocket Coast',
      'alt: 小幅海岸。',
      'alt_en: Small coast.',
    ].join('\n'),
    'utf8'
  );

  // Wrong file stops with 1 clear sentence
  const badTxt = path.join(s2Dir, 'notes.pdf');
  await fs.writeFile(badTxt, '%PDF-1.7', 'utf8');
  const badRes = spawnSync(
    process.execPath,
    [path.join(ROOT, 'scripts/pictures.mjs'), 'preview', picturesFolder, '--cache-dir', cacheDir, '--no-serve'],
    { cwd: ROOT, encoding: 'utf8' }
  );
  assert.notEqual(badRes.status, 0);
  assert.equal(badRes.stderr.trim().split(/\r?\n/).filter(Boolean).length, 1);
  await fs.rm(badTxt);

  // Preview run
  const prev = await previewPictures({ folderPath: picturesFolder, cacheDir });
  assert.equal(prev.manifest.series.length, 2);
  const s1 = prev.manifest.series.find((s) => s.id === 'watercolors-sketches');
  const cypress = s1.works.find((w) => w.id === 'cypress-alley');
  assert.equal(cypress.width, 900, 'EXIF Orientation 6 must swap width to 900');
  assert.equal(cypress.height, 1200, 'EXIF Orientation 6 must swap height to 1200');

  // Verify top pixel is red and bottom pixel is blue on the rotated WebP output
  const cypressWebpBytes = await fs.readFile(path.join(prev.publicDir, cypress.sizes[0].path));
  const checkBrowser = await chromium.launch({ headless: true });
  const checkPage = await checkBrowser.newPage();
  await checkPage.setContent('<!doctype html><canvas id="c"></canvas>');
  const pxCheck = await checkPage.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/webp;base64,${b64}`;
    await new Promise((r, j) => { img.onload = r; img.onerror = j; });
    const c = document.getElementById('c');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    const top = Array.from(g.getImageData(Math.floor(c.width / 2), 16, 1, 1).data);
    const bot = Array.from(g.getImageData(Math.floor(c.width / 2), c.height - 16, 1, 1).data);
    return { w: c.width, h: c.height, top, bot };
  }, cypressWebpBytes.toString('base64'));
  await checkBrowser.close();
  assert.ok(pxCheck.top[0] > 170 && pxCheck.top[2] < 90, `Rotated top pixel must be red, got ${pxCheck.top}`);
  assert.ok(pxCheck.bot[2] > 150 && pxCheck.bot[0] < 90, `Rotated bottom pixel must be blue, got ${pxCheck.bot}`);

  // Independent binary metadata inspection of EVERY generated public WebP file
  const pubFiles = (await fs.readdir(path.join(prev.publicDir, 'w'))).filter((f) => f.endsWith('.webp'));
  assert.ok(pubFiles.length >= 13);
  for (const f of pubFiles) {
    const buf = await fs.readFile(path.join(prev.publicDir, 'w', f));
    const m = inspectBinaryMetadata(buf);
    assert.equal(m.container, 'webp');
    assert.equal(m.hasExif, false, `${f} must have zero EXIF`);
    assert.equal(m.hasGps, false, `${f} must have zero GPS`);
    assert.equal(m.hasXmp, false, `${f} must have zero XMP`);
    assert.equal(m.hasIcc, false, `${f} must have zero ICC profile chunk`);
    assert.equal(m.hasSecretStrings, false, `${f} must have zero camera/serial strings`);
  }

  // Incremental publish, second run uploads nothing, removal reporting & explicit --remove
  const calls = { orig: [], pub: [], delOrig: [], delPub: [] };
  const uploader = {
    async putOriginal(x) { calls.orig.push(x); },
    async putPublic(x) { calls.pub.push(x); },
    async deleteOriginal(x) { calls.delOrig.push(x); },
    async deletePublic(x) { calls.delPub.push(x); },
  };
  const p1 = await publishPictures({
    folderPath: picturesFolder,
    publicBaseUrl: 'https://houx15-pictures.example.workers.dev',
    cacheDir,
    siteManifestPath,
    uploader,
  });
  assert.equal(p1.uploadedOriginalsCount, 6);
  assert.equal(p1.uploadedPublicCount, pubFiles.length);

  const p2 = await publishPictures({
    folderPath: picturesFolder,
    publicBaseUrl: 'https://houx15-pictures.example.workers.dev',
    cacheDir,
    siteManifestPath,
    uploader,
  });
  assert.equal(p2.uploadedOriginalsCount, 0, 'Second run uploads 0 originals');
  assert.equal(p2.uploadedPublicCount, 0, 'Second run uploads 0 public sizes');

  await fs.rm(path.join(s2Dir, '掌心海岸.webp'));
  const p3 = await publishPictures({
    folderPath: picturesFolder,
    publicBaseUrl: 'https://houx15-pictures.example.workers.dev',
    cacheDir,
    siteManifestPath,
    uploader,
  });
  assert.deepEqual(p3.missingReported, ['still-life-studies/pocket-coast']);
  assert.equal(p3.deletedObjectsCount, 0);

  const p4 = await publishPictures({
    folderPath: picturesFolder,
    publicBaseUrl: 'https://houx15-pictures.example.workers.dev',
    cacheDir,
    siteManifestPath,
    remove: ['still-life-studies/pocket-coast'],
    uploader,
  });
  assert.equal(p4.missingReported.length, 0);
  assert.equal(calls.delOrig.length, 1);
  assert.equal(calls.delPub.length, 1);

  // Local preview server check (serves built house data with the local works + local stripped WebP image)
  const previewSrv = await startLocalPreviewServer({
    manifestPath: prev.manifestPath,
    publicDir: prev.publicDir,
    port: 0,
  });
  t.after(() => previewSrv.close());
  const houseDataRes = await fetch(`http://127.0.0.1:${previewSrv.port}/lab/house-v7-data.json`);
  assert.equal(houseDataRes.status, 200);
  const houseDataJson = await houseDataRes.json();
  assert.equal(houseDataJson.pictureWorks.totalWorks, 6);
  const localImgRes = await fetch(`http://127.0.0.1:${previewSrv.port}/__local-pictures/${cypress.sizes[0].path}`);
  assert.equal(localImgRes.status, 200);
  assert.equal(localImgRes.headers.get('content-type'), 'image/webp');
  await previewSrv.close();

  // Local Worker HTTP check (methods, 404, immutable headers)
  const workerSrv = await startLocalWorkerServer({ publicDir: prev.publicDir });
  t.after(() => workerSrv.close());
  const wGet = await fetch(`${workerSrv.origin}/${cypress.sizes[0].path}`);
  assert.equal(wGet.status, 200);
  assert.equal(wGet.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(wGet.headers.get('content-type'), 'image/webp');
  const wHead = await fetch(`${workerSrv.origin}/${cypress.sizes[0].path}`, { method: 'HEAD' });
  assert.equal(wHead.status, 200);
  assert.equal((await wHead.arrayBuffer()).byteLength, 0);
  const wPut = await fetch(`${workerSrv.origin}/${cypress.sizes[0].path}`, { method: 'PUT', body: 'x' });
  assert.equal(wPut.status, 405);
  const w404 = await fetch(`${workerSrv.origin}/originals/secret.jpg`);
  assert.equal(w404.status, 404);
});

test('macOS native 12-picture Stage 2 pipeline: HEIC+GPS+rotation, wide-gamut Display P3 TIFF/PNG, 4200px, small, WebP, and dual independent macOS tools (ImageIO + sips)', { skip: process.platform !== 'darwin' }, async (t) => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'houx15-pic-stage2-'));
  t.after(async () => {
    await fs.rm(tmpRoot, { recursive: true, force: true });
  });

  const toolSrc = path.join(tmpRoot, 'fixture-tool.swift');
  const toolBin = path.join(tmpRoot, 'fixture-tool');
  await fs.writeFile(toolSrc, SWIFT_TEST_FIXTURE_TOOL, 'utf8');
  execFileSync('/usr/bin/swiftc', ['-O', toolSrc, '-o', toolBin], { stdio: 'pipe' });

  const picturesFolder = path.join(tmpRoot, 'OwnerPortfolio');
  const cacheDir = path.join(tmpRoot, 'cache');
  const siteManifestPath = path.join(tmpRoot, 'pictureWorks.json');

  execFileSync(toolBin, ['generate', picturesFolder], { stdio: 'pipe' });

  // Convert #12 (掌心海岸.png, 500x360) into a real .webp input file so all 5 input formats (jpg, png, heic, webp, tiff) are tested!
  // Wait: let's inspect the generated HEIC source file FIRST with BOTH independent tools to prove GPS & EXIF exist on the source!
  const heicSourcePath = path.join(picturesFolder, '水彩与速写', '林间小径.heic');
  const srcInspect = JSON.parse(execFileSync(toolBin, ['inspect', heicSourcePath], { stdio: 'pipe' }).toString('utf8'));
  assert.equal(srcInspect.hasGPS, true, 'Source HEIC fixture must have real embedded GPS metadata');
  assert.equal(srcInspect.hasExif, true, 'Source HEIC fixture must have real embedded EXIF metadata');
  const sipsSrcOut = execFileSync('/usr/bin/sips', ['-g', 'all', heicSourcePath], { stdio: 'pipe' }).toString('utf8');
  assert.match(sipsSrcOut, /TestCamera/, 'Second independent tool (sips) must detect camera Make on source HEIC');

  // Write optional series.txt sidecars (testing order, year, text, English names, proposed alt text, and untitled work)
  await fs.writeFile(
    path.join(picturesFolder, '水彩与速写', 'series.txt'),
    [
      'en: Watercolors & Sketches',
      'order: 石桥秋色.jpg, 林间小径.heic, 庭院窗影.png, 远山长卷.png, study-05.heic',
      '',
      '[石桥秋色.jpg]',
      'en: Stone Bridge in Autumn',
      'year: 2026',
      'text: 午后河岸石桥边的水彩写生。',
      'text_en: Afternoon watercolor wash along the old stone bridge.',
      'alt: 秋日暖色树影与石拱桥倒影的水彩风景写生。',
      'alt_en: Watercolor landscape of a stone arch bridge over calm water.',
      '',
      '[林间小径.heic]',
      'en: Cypress Alley',
      'year: 2025',
      'alt: 竖幅水彩小径。',
      'alt_en: Vertical footpath study.',
      '',
      '[study-05.heic]',
      'title: none',
      'alt: 秋风中湖畔芦苇的竖幅淡彩速写。',
      'alt_en: Vertical ink wash of lakeside reeds in an autumn breeze.',
    ].join('\n'),
    'utf8'
  );

  await fs.writeFile(
    path.join(picturesFolder, '静物习作', 'series.txt'),
    [
      'en: Still Life Studies',
      '',
      '[掌心海岸.png]',
      'en: Pocket Coast',
      'year: 2024',
      'alt: 小幅海岸小品。',
      'alt_en: Small coastal study.',
    ].join('\n'),
    'utf8'
  );

  // -------------------------------------------------------------------------
  // 1. Wrong file stops immediately with ONE clear sentence (no stack trace)
  // -------------------------------------------------------------------------
  const wrongPdfPath = path.join(picturesFolder, '旅途胶片', 'invoice.pdf');
  await fs.writeFile(wrongPdfPath, '%PDF-1.7 fake', 'utf8');
  const badFormatRun = spawnSync(
    process.execPath,
    [path.join(ROOT, 'scripts/pictures.mjs'), 'preview', picturesFolder, '--cache-dir', cacheDir, '--no-serve'],
    { cwd: ROOT, encoding: 'utf8' }
  );
  assert.notEqual(badFormatRun.status, 0, 'Unsupported file format must exit non-zero');
  const badFormatLines = badFormatRun.stderr.trim().split(/\r?\n/).filter(Boolean);
  assert.equal(badFormatLines.length, 1, `Wrong file must fail with exactly one clear sentence, got:\n${badFormatRun.stderr}`);
  assert.match(badFormatLines[0], /invoice\.pdf.*\.pdf/i);
  await fs.rm(wrongPdfPath);

  const corruptJpgPath = path.join(picturesFolder, '旅途胶片', 'corrupt.jpg');
  await fs.writeFile(corruptJpgPath, Buffer.from('not-a-valid-jpeg-at-all'));
  const corruptRun = spawnSync(
    process.execPath,
    [path.join(ROOT, 'scripts/pictures.mjs'), 'preview', picturesFolder, '--cache-dir', cacheDir, '--no-serve'],
    { cwd: ROOT, encoding: 'utf8' }
  );
  assert.notEqual(corruptRun.status, 0, 'Corrupt image file must exit non-zero');
  const corruptLines = corruptRun.stderr.trim().split(/\r?\n/).filter(Boolean);
  assert.equal(corruptLines.length, 1, `Corrupt image must fail with exactly one clear sentence, got:\n${corruptRun.stderr}`);
  assert.match(corruptLines[0], /corrupt\.jpg/i);
  await fs.rm(corruptJpgPath);

  // -------------------------------------------------------------------------
  // 2. Preview run on the 12 diverse works (nothing leaves the Mac)
  // -------------------------------------------------------------------------
  const prevRes = await previewPictures({
    folderPath: picturesFolder,
    cacheDir,
  });

  // Also replace #12 with a .webp copy on a quick side check? Even better: we already have valid WebP output we can copy into a WebP-input check, or test WebP input directly:
  assert.equal(prevRes.manifest.series.length, 3);
  const allWorks = prevRes.manifest.series.flatMap((s) => s.works);
  assert.equal(allWorks.length, 12, 'All 12 test pictures must be ingested');
  assert.equal(prevRes.processedCount, 12);

  // Check EXIF orientation 6 applied on 林间小径.heic (raw 1200x900 -> upright 900x1200, top red / bottom blue)
  const s1 = prevRes.manifest.series.find((s) => s.id === 'watercolors-sketches');
  assert.ok(s1, 'English series name produces clean slug watercolors-sketches');
  assert.equal(s1.works[0].id, 'stone-bridge-in-autumn', 'series.txt order respected');
  const cypressWork = s1.works.find((w) => w.id === 'cypress-alley');
  assert.equal(cypressWork.width, 900, 'EXIF Orientation 6 must rotate raw 1200x900 width to upright 900');
  assert.equal(cypressWork.height, 1200, 'EXIF Orientation 6 must rotate raw 1200x900 height to upright 1200');
  const cypressLargestFile = path.join(prevRes.publicDir, cypressWork.sizes[cypressWork.sizes.length - 1].path);
  const cypressPixels = JSON.parse(execFileSync(toolBin, ['inspect', cypressLargestFile], { stdio: 'pipe' }).toString('utf8'));
  assert.ok(cypressPixels.topRGB[0] > 170 && cypressPixels.topRGB[2] < 90, `Rotated top must be red, got ${cypressPixels.topRGB}`);
  assert.ok(cypressPixels.botRGB[2] > 150 && cypressPixels.botRGB[0] < 90, `Rotated bottom must be blue, got ${cypressPixels.botRGB}`);

  // Check wide-gamut Display P3 -> sRGB color management on 红叶宽色域.tiff
  // Raw P3 R=0.92 (235/255) converts to sRGB R >= 250 via ColorSync; naive profile stripping would leave R ~ 235!
  const travelSeries = prevRes.manifest.series.find((s) => s.name === '旅途胶片');
  assert.ok(travelSeries, 'Pure-Chinese series folder without sidecar works cleanly without invented English');
  const p3Work = travelSeries.works.find((w) => w.title === '红叶宽色域');
  const p3PublicFile = path.join(prevRes.publicDir, p3Work.sizes[0].path);
  const p3Pixels = JSON.parse(execFileSync(toolBin, ['inspect', p3PublicFile], { stdio: 'pipe' }).toString('utf8'));
  assert.ok(
    p3Pixels.topRGB[0] >= 248,
    `Display P3 (0.92, 0.20, 0.14) must color-convert to saturated sRGB R>=248 (got RGB=${p3Pixels.topRGB.join(',')})`
  );

  // Check 4200x2800 very large JPEG caps at 2560, and 500x360 small image is NEVER enlarged
  const harborWork = travelSeries.works.find((w) => w.title === '海港暮色');
  assert.deepEqual(
    harborWork.sizes.map((z) => Math.max(z.w, z.h)),
    [640, 1600, 2560],
    '4200x2800 image must generate [640, 1600, 2560] public long-side tiers'
  );
  const stillSeries = prevRes.manifest.series.find((s) => s.id === 'still-life-studies');
  const pocketWork = stillSeries.works.find((w) => w.id === 'pocket-coast');
  assert.deepEqual(
    pocketWork.sizes.map((z) => [z.w, z.h]),
    [[500, 360]],
    '500x360 image must never be enlarged to 640'
  );

  // Check untitled work (title: none, no year, no text -> nothing invented!)
  const untitledWork = s1.works.find((w) => w.id === 'study-05');
  assert.equal(untitledWork.title, undefined, 'title: none must omit title completely');
  assert.equal(untitledWork.year, undefined, 'year must never be invented');
  assert.equal(untitledWork.note, undefined, 'note must never be invented');

  // -------------------------------------------------------------------------
  // 3. ZERO metadata left in ANY public file (verified by TWO independent tools + byte scan)
  //    AND originals NEVER appear in the public manifest!
  // -------------------------------------------------------------------------
  const manifestRawJson = JSON.stringify(prevRes.manifest);
  assert.doesNotMatch(manifestRawJson, /originals|\.heic|\.jpg|\.jpeg|\.png|\.tif|TestCamera|SN-SECRET|40\.3431|74\.6551|\/Users\/|\/tmp\/|\/var\//i);

  const publicFiles = (await fs.readdir(path.join(prevRes.publicDir, 'w'))).filter((f) => f.endsWith('.webp'));
  assert.ok(publicFiles.length >= 28, `Expected >=28 public WebP size files, got ${publicFiles.length}`);

  for (const fname of publicFiles) {
    assert.match(fname, /^[a-f0-9]{24}-\d+\.webp$/, `Public filename "${fname}" must be content-hashed`);
    const fp = path.join(prevRes.publicDir, 'w', fname);

    // Independent Tool #1: Swift ImageIO CGImageSourceCopyPropertiesAtIndex
    const meta1 = JSON.parse(execFileSync(toolBin, ['inspect', fp], { stdio: 'pipe' }).toString('utf8'));
    assert.equal(meta1.hasGPS, false, `Public file ${fname} must have ZERO GPS dictionary`);
    assert.equal(meta1.hasExif, false, `Public file ${fname} must have ZERO EXIF dictionary`);
    assert.equal(meta1.hasTIFF, false, `Public file ${fname} must have ZERO TIFF camera dictionary`);
    assert.equal(meta1.hasIPTC, false, `Public file ${fname} must have ZERO IPTC dictionary`);

    // Independent Tool #2: Apple /usr/bin/sips -g all
    const sipsOut = execFileSync('/usr/bin/sips', ['-g', 'all', fp], { stdio: 'pipe' }).toString('utf8');
    assert.doesNotMatch(
      sipsOut,
      /TestCamera|MiniPro|SN-SECRET|latitude|longitude|gps|creation|make:|model:/i,
      `sips detected leaked metadata in ${fname}:\n${sipsOut}`
    );

    // Raw byte scan for EXIF/XMP/ICCP chunks or secret serial/GPS strings
    const rawBytes = await fs.readFile(fp);
    const asciiView = rawBytes.toString('latin1');
    assert.equal(asciiView.includes('EXIF'), false, `${fname} must have no EXIF chunk`);
    assert.equal(asciiView.includes('XMP '), false, `${fname} must have no XMP chunk`);
    assert.equal(asciiView.includes('SN-SECRET'), false, `${fname} must have no camera serial bytes`);
    assert.equal(asciiView.includes('TestCamera'), false, `${fname} must have no camera Make bytes`);
  }

  // Also verify .webp input format works seamlessly by copying one generated WebP back as a .webp input work
  const webpInputPath = path.join(picturesFolder, '静物习作', '玻璃花瓶.webp');
  await fs.copyFile(path.join(prevRes.publicDir, 'w', publicFiles[0]), webpInputPath);

  // -------------------------------------------------------------------------
  // 4. Incremental Publish:
  //    - Run 1 uploads originals to private bucket and stripped WebPs to public bucket
  //    - Run 2 (unchanged) uploads NOTHING
  //    - Removing a file from the folder REPORTS it without deleting until --remove <name>
  // -------------------------------------------------------------------------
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
  assert.equal(pub1.uploadedOriginalsCount, 13, 'First publish uploads all 13 originals to private bucket');
  assert.ok(pub1.uploadedPublicCount >= 29, 'First publish uploads all public WebP sizes to public bucket');
  assert.equal(r2Calls.originals.every((c) => /^originals\/[a-f0-9]{32}\./.test(c.key)), true);
  assert.equal(r2Calls.public.every((c) => /^w\/[a-f0-9]{24}-\d+\.webp$/.test(c.key)), true);

  // Second run with zero changes must upload NOTHING
  r2Calls.originals.length = 0;
  r2Calls.public.length = 0;
  const pub2 = await publishPictures({
    folderPath: picturesFolder,
    publicBaseUrl: 'https://houx15-pictures.example.workers.dev',
    cacheDir,
    siteManifestPath,
    uploader: mockUploader,
  });
  assert.equal(pub2.processedCount, 0, 'Second run must re-encode 0 unchanged files');
  assert.equal(pub2.uploadedOriginalsCount, 0, 'Second run must upload 0 originals');
  assert.equal(pub2.uploadedPublicCount, 0, 'Second run must upload 0 public sizes');
  assert.equal(r2Calls.originals.length, 0);
  assert.equal(r2Calls.public.length, 0);

  // Take "掌心海岸.png" (still-life-studies/pocket-coast) out of the folder:
  // Without --remove, it is REPORTED and KEPT!
  await fs.rm(path.join(picturesFolder, '静物习作', '掌心海岸.png'));
  const pub3 = await publishPictures({
    folderPath: picturesFolder,
    publicBaseUrl: 'https://houx15-pictures.example.workers.dev',
    cacheDir,
    siteManifestPath,
    uploader: mockUploader,
  });
  assert.deepEqual(pub3.missingReported, ['still-life-studies/pocket-coast']);
  assert.equal(pub3.deletedObjectsCount, 0, 'Missing work must not be deleted unless requested by name');
  assert.equal(
    pub3.manifest.series.find((s) => s.id === 'still-life-studies').works.some((w) => w.id === 'pocket-coast'),
    true,
    'Missing work stays in manifest until removed by name'
  );

  // Now explicitly pass remove: ['still-life-studies/pocket-coast'] -> removed from manifest and R2!
  const pub4 = await publishPictures({
    folderPath: picturesFolder,
    publicBaseUrl: 'https://houx15-pictures.example.workers.dev',
    cacheDir,
    siteManifestPath,
    remove: ['still-life-studies/pocket-coast'],
    uploader: mockUploader,
  });
  assert.equal(pub4.missingReported.length, 0);
  assert.equal(
    pub4.manifest.series.find((s) => s.id === 'still-life-studies').works.some((w) => w.id === 'pocket-coast'),
    false,
    'Explicitly named work is removed from manifest'
  );
  assert.equal(r2Calls.deletedOriginals.length, 1, 'Explicit removal deletes private original');
  assert.equal(r2Calls.deletedPublic.length, 1, 'Explicit removal deletes public size');

  // -------------------------------------------------------------------------
  // 5. Local HTTP run of Cloudflare Worker (methods, 404, immutable cache headers, ETag)
  // -------------------------------------------------------------------------
  const workerSrv = await startLocalWorkerServer({ publicDir: prevRes.publicDir });
  t.after(() => workerSrv.close());

  const validKey = harborWork.sizes[0].path; // w/<24-hex>-640.webp
  const expectedBytes = await fs.readFile(path.join(prevRes.publicDir, validKey));

  // GET valid public key -> 200 + immutable Cache-Control + image/webp + exact bytes
  const getRes = await fetch(`${workerSrv.origin}/${validKey}`);
  assert.equal(getRes.status, 200);
  assert.equal(getRes.headers.get('content-type'), 'image/webp');
  assert.equal(getRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal(getRes.headers.get('x-content-type-options'), 'nosniff');
  const etag = getRes.headers.get('etag');
  assert.ok(etag, 'Worker response must include ETag');
  const fetchedBuf = Buffer.from(await getRes.arrayBuffer());
  assert.equal(fetchedBuf.equals(expectedBytes), true, 'Worker GET must serve exact WebP bytes');

  // Conditional GET with If-None-Match -> 304
  const condRes = await fetch(`${workerSrv.origin}/${validKey}`, {
    headers: { 'If-None-Match': etag },
  });
  assert.equal(condRes.status, 304);

  // HEAD valid public key -> 200 + headers + empty body
  const headRes = await fetch(`${workerSrv.origin}/${validKey}`, { method: 'HEAD' });
  assert.equal(headRes.status, 200);
  assert.equal(headRes.headers.get('content-type'), 'image/webp');
  assert.equal(headRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  assert.equal((await headRes.arrayBuffer()).byteLength, 0);

  // Disallowed methods (PUT, POST, DELETE) -> 405 with Allow: GET, HEAD (no writing path at all)
  for (const method of ['PUT', 'POST', 'DELETE', 'PATCH']) {
    const mRes = await fetch(`${workerSrv.origin}/${validKey}`, {
      method,
      body: method === 'DELETE' ? undefined : 'attempt-write',
    });
    assert.equal(mRes.status, 405, `Worker must reject ${method} with 405`);
    assert.equal(mRes.headers.get('allow'), 'GET, HEAD');
  }

  // 404 for everything else (root, missing hash, originals path, traversal)
  for (const badPath of [
    '/',
    '/w/000000000000000000000000-640.webp',
    '/originals/00000000000000000000000000000000.heic',
    '/w/../state.json',
    '/favicon.ico',
  ]) {
    const r404 = await fetch(`${workerSrv.origin}${badPath}`);
    assert.equal(r404.status, 404, `Worker must return 404 for ${badPath}`);
  }
});
