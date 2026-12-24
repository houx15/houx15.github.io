#!/usr/bin/env node
import path from 'node:path';
import readline from 'node:readline/promises';
import {
  PicturePipelineError,
  previewPictures,
  publishPictures,
  startLocalPreviewServer,
} from '../lib/picture-pipeline.mjs';

function parseCliArgs(argv) {
  const positionals = [];
  const flags = {
    noServe: false,
    port: 8082,
    cacheDir: path.resolve('.cache/picture-works'),
    publicUrl: process.env.PICTURES_PUBLIC_URL || '',
    manifest: path.resolve('src/_data/pictureWorks.json'),
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--no-serve') flags.noServe = true;
    else if (a === '--port' && argv[i + 1]) flags.port = Number(argv[++i]) || 8082;
    else if (a === '--cache-dir' && argv[i + 1]) flags.cacheDir = path.resolve(argv[++i]);
    else if (a === '--public-url' && argv[i + 1]) flags.publicUrl = argv[++i];
    else if (a === '--manifest' && argv[i + 1]) flags.manifest = path.resolve(argv[++i]);
    else if (a === '-h' || a === '--help') flags.help = true;
    else if (a.startsWith('-')) throw new PicturePipelineError(`Unknown option "${a}".`);
    else positionals.push(a);
  }
  return { positionals, flags };
}

function printUsage() {
  console.log([
    'Usage:',
    '  bun run pictures preview <folder> [--port 8082] [--no-serve]',
    '  bun run pictures publish <folder> --public-url <https://...workers.dev>',
  ].join('\n'));
}

async function confirmYes(promptText) {
  if (!process.stdin.isTTY) {
    const chunks = [];
    for await (const c of process.stdin) chunks.push(c);
    const line = Buffer.concat(chunks).toString('utf8').trim().toLowerCase();
    return line === 'yes';
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const ans = (await rl.question(promptText)).trim().toLowerCase();
    return ans === 'yes';
  } finally {
    rl.close();
  }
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
    });
    const total = res.manifest.series.reduce((s, x) => s + x.works.length, 0);
    console.log(`Preview ready: ${total} work(s) across ${res.manifest.series.length} series (${res.processedCount} encoded, ${res.reusedCount} reused).`);
    if (res.worksMissingExplicitAlt.length > 0) {
      console.log(`Missing alt text in series.txt (required before publish): ${res.worksMissingExplicitAlt.join(', ')}`);
    }
    if (flags.noServe) return;

    const srv = await startLocalPreviewServer({
      manifestPath: res.manifestPath,
      publicDir: res.publicDir,
      port: flags.port,
    });
    console.log(`Local Studio preview (nothing leaves this Mac): ${srv.url}`);
    const stop = async () => { await srv.close(); process.exit(0); };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
    return;
  }

  const pub = await publishPictures({
    folderPath: folderArg,
    publicBaseUrl: flags.publicUrl,
    cacheDir: flags.cacheDir,
    siteManifestPath: flags.manifest,
    confirm: async ({ added, changed, gone }) => {
      for (const [title, names] of [['New', added], ['Changed', changed], ['Will disappear from the site', gone]]) {
        if (names.length > 0) console.log(`${title} (${names.length}):\n${names.map((n) => `  - ${n}`).join('\n')}`);
      }
      if (added.length + changed.length + gone.length === 0) console.log('The list stays as it is.');
      return changed.length + gone.length === 0 || confirmYes('Go on? Type "yes" to confirm: ');
    },
  });
  if (!pub.published) {
    console.log('Cancelled; nothing uploaded, the site list was not changed.');
    return;
  }
  console.log(`Published (${pub.uploadedOriginalsCount} original(s), ${pub.uploadedPublicCount} public size(s) uploaded) -> ${path.basename(pub.siteManifestPath)}.`);
  if (pub.leftovers.length > 0) {
    console.log(`No longer used, but still in the storage (whoever has the exact address can still open the w/ files):\n${pub.leftovers.map((k) => `  - ${k}${k.startsWith('originals/') ? '.*' : ''}`).join('\n')}`);
  }
}

main().catch((err) => {
  console.error(err instanceof PicturePipelineError ? err.message : String(err?.message || err).replace(/\s+/g, ' ').trim());
  process.exit(1);
});
