#!/usr/bin/env node
import path from 'node:path';
import {
  PicturePipelineError,
  previewPictures,
  publishPictures,
  startLocalPreviewServer,
} from '../lib/picture-pipeline.mjs';

function parseCliArgs(argv) {
  const positionals = [];
  const flags = {
    remove: [],
    noServe: false,
    port: 8082,
    cacheDir: path.resolve('.cache/picture-works'),
    publicUrl: process.env.PICTURES_PUBLIC_URL || '',
    manifest: null,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--no-serve') {
      flags.noServe = true;
    } else if (a === '--port' && argv[i + 1]) {
      flags.port = Number(argv[++i]) || 8082;
    } else if (a === '--cache-dir' && argv[i + 1]) {
      flags.cacheDir = path.resolve(argv[++i]);
    } else if (a === '--public-url' && argv[i + 1]) {
      flags.publicUrl = argv[++i];
    } else if (a === '--manifest' && argv[i + 1]) {
      flags.manifest = path.resolve(argv[++i]);
    } else if (a === '--remove' && argv[i + 1]) {
      flags.remove.push(argv[++i]);
    } else if (a === '-h' || a === '--help') {
      flags.help = true;
    } else if (a.startsWith('-')) {
      throw new PicturePipelineError(`Unknown option "${a}" (expected preview or publish options).`);
    } else {
      positionals.push(a);
    }
  }

  return { positionals, flags };
}

function printUsage() {
  console.log(
    [
      'Usage:',
      '  bun run pictures preview <folder> [--port 8082] [--no-serve] [--remove <series/work>]',
      '  bun run pictures publish <folder> --public-url <https://...workers.dev> [--remove <series/work>]',
    ].join('\n')
  );
}

async function main() {
  const { positionals, flags } = parseCliArgs(process.argv.slice(2));
  if (flags.help || positionals.length === 0) {
    printUsage();
    process.exit(flags.help ? 0 : 1);
  }

  const [subcmd, folderArg] = positionals;
  if (subcmd !== 'preview' && subcmd !== 'publish') {
    throw new PicturePipelineError(`Unknown subcommand "${subcmd}" (expected "preview" or "publish").`);
  }
  if (!folderArg) {
    throw new PicturePipelineError(`Please provide the local pictures folder path for "${subcmd}".`);
  }

  if (subcmd === 'preview') {
    const res = await previewPictures({
      folderPath: folderArg,
      cacheDir: flags.cacheDir,
      manifestOutPath: flags.manifest,
      remove: flags.remove,
    });

    const totalWorks = res.manifest.series.reduce((sum, s) => sum + s.works.length, 0);
    console.log(
      `Prepared ${totalWorks} work(s) across ${res.manifest.series.length} series (${res.processedCount} processed, ${res.reusedCount} unchanged).`
    );
    for (const missing of res.missingReported) {
      console.log(`Reported missing from folder (kept until --remove ${missing}): ${missing}`);
    }
    if (res.worksMissingExplicitAlt.length > 0) {
      console.log(
        `Alt text still needed in series.txt before publish for ${res.worksMissingExplicitAlt.length} work(s): ${res.worksMissingExplicitAlt.join(', ')}`
      );
    }

    if (flags.noServe) return;

    const srv = await startLocalPreviewServer({
      manifestPath: res.manifestPath,
      publicDir: res.publicDir,
      port: flags.port,
    });
    console.log(`Local Studio preview ready (nothing leaves this Mac): ${srv.url}`);
    const shutdown = async () => {
      await srv.close();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
    return;
  }

  const pub = await publishPictures({
    folderPath: folderArg,
    publicBaseUrl: flags.publicUrl,
    cacheDir: flags.cacheDir,
    siteManifestPath: flags.manifest || path.resolve('src/_data/pictureWorks.json'),
    remove: flags.remove,
  });

  console.log(
    `Published incremental R2 changes: ${pub.uploadedOriginalsCount} original(s), ${pub.uploadedPublicCount} public size(s) uploaded, ${pub.deletedObjectsCount} removed; manifest written to src/_data/pictureWorks.json.`
  );
  for (const missing of pub.missingReported) {
    console.log(`Reported missing from folder (kept until --remove ${missing}): ${missing}`);
  }
}

main().catch((err) => {
  if (err instanceof PicturePipelineError) {
    console.error(err.message);
    process.exit(1);
  }
  console.error(String(err?.message || err).replace(/\s+/g, ' ').trim());
  process.exit(1);
});
