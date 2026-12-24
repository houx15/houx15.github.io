# Picture Works Workflow

Picture works live in the Studio room of the homepage (`/#works` and `/zh/#works`): series in the wooden portfolio box, and the active work on the easel in its original proportions. Originals stay in a private Cloudflare R2 bucket, metadata-free public WebP sizes live in a public R2 bucket served by a read-only Cloudflare Worker (`workers/pictures/`), and `src/_data/pictureWorks.json` holds the public manifest.

## 1. Local Folder Layout

Prepare one folder on the Mac with one subfolder per series:

```text
MyPictures/
  水彩与速写/
    series.txt          # optional
    石桥秋色.jpg
    林间小径.heic
    study-05.png
  旅途胶片/
    海港暮色.tiff
```

- Subfolder name = series name.
- File name (without extension) = work title (`jpg`, `png`, `heic`, `webp`, `tiff`).
- Nothing is invented: year and note appear only when supplied in the optional `series.txt` (or `series.json`) sidecar inside that series folder.

Example optional `series.txt`:

```text
en: Watercolors & Sketches
order: 石桥秋色.jpg, 林间小径.heic, study-05.png

[石桥秋色.jpg]
en: Stone Bridge in Autumn
year: 2026
text: 午后河岸石桥边的水彩写生。
text_en: Afternoon watercolor wash along the old stone bridge.
alt: 秋日暖色树影与石拱桥倒影的水彩风景写生。
alt_en: Watercolor landscape of a stone arch bridge over calm water.

[study-05.png]
title: none
alt: 秋风中湖畔芦苇的竖幅淡彩速写。
alt_en: Vertical ink wash of lakeside reeds in an autumn breeze.
```

## 2. Local Preview (Nothing Leaves the Mac)

```bash
bun run pictures preview /path/to/MyPictures
```

- Applies EXIF orientation, color-manages wide-gamut (`Display P3`, `Adobe RGB`) images to `sRGB`, generates public WebP sizes up to `640`, `1600`, and `2560` on the long side without enlarging smaller works, and strips all EXIF, GPS/location, XMP, and ICC metadata.
- Names public objects by content hash (`w/<sha256-24>-<size>.webp`) inside `.cache/picture-works/` (gitignored) and opens a local preview server at `http://127.0.0.1:8082/zh/#works`.

## 3. One-Time Cloudflare R2 & Read-Only Worker Setup

After turning on R2 in the Cloudflare account and signing in once on the Mac:

```bash
wrangler login
wrangler r2 bucket create houx15-pictures-originals
wrangler r2 bucket create houx15-pictures-public
cd workers/pictures && wrangler deploy
```

No API keys, account IDs, or private paths are stored in the repository.

## 4. Incremental Publish After Approval

```bash
bun run pictures publish /path/to/MyPictures --public-url https://houx15-pictures.<subdomain>.workers.dev
```

- Uploads originals (`originals/<sha256-32>.<ext>`) to `houx15-pictures-originals` and stripped public WebP sizes (`w/<sha256-24>-<size>.webp`) to `houx15-pictures-public` with `Cache-Control: public, max-age=31536000, immutable`.
- Re-running uploads only new or changed files. Works removed from the local folder are reported and kept until explicitly removed by name (`--remove <series/work>`).
- Updates `src/_data/pictureWorks.json` so the list enters the site through a normal pull request.
