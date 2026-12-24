#!/usr/bin/env node
import path from 'node:path';
import readline from 'node:readline/promises';
import {
  PicturePipelineError,
  cleanUnusedPictures,
  previewPictures,
  publishPictures,
  startLocalPreviewServer,
} from '../lib/picture-pipeline.mjs';

function parseCliArgs(argv) {
  const positionals = [];
  const flags = {
    remove: [],
    noServe: false,
    yes: false,
    port: 8082,
    cacheDir: path.resolve('.cache/picture-works'),
    publicUrl: process.env.PICTURES_PUBLIC_URL || '',
    manifest: path.resolve('src/_data/pictureWorks.json'),
    rebuildMemory: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--no-serve') flags.noServe = true;
    else if (a === '--yes') flags.yes = true;
    else if (a === '--rebuild-memory') flags.rebuildMemory = true;
    else if (a === '--port' && argv[i + 1]) flags.port = Number(argv[++i]) || 8082;
    else if (a === '--cache-dir' && argv[i + 1]) flags.cacheDir = path.resolve(argv[++i]);
    else if (a === '--public-url' && argv[i + 1]) flags.publicUrl = argv[++i];
    else if (a === '--manifest' && argv[i + 1]) flags.manifest = path.resolve(argv[++i]);
    else if (a === '--remove' && argv[i + 1]) flags.remove.push(argv[++i]);
    else if (a === '-h' || a === '--help') flags.help = true;
    else if (a.startsWith('-')) throw new PicturePipelineError(`Unknown option "${a}".`);
    else positionals.push(a);
  }
  return { positionals, flags };
}

function printUsage() {
  console.log([
    'Usage:',
    '  bun run pictures preview <folder> [--port 8082] [--no-serve] [--remove <series/work>]',
    '  bun run pictures publish <folder> --public-url <https://...workers.dev> [--remove <series/work>] [--rebuild-memory]',
    '  bun run pictures clean <folder> [--yes]',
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

const printNotListed = (refs) => {
  for (const ref of refs) {
    console.log(`Published before but not on the site list, not added: ${ref} (to bring it back, put its picture into the folder and run preview and publish again; to forget it, publish --remove ${ref})`);
  }
};

async function main() {
  const { positionals, flags } = parseCliArgs(process.argv.slice(2));
  if (flags.help || positionals.length === 0) {
    printUsage();
    process.exit(flags.help ? 0 : 1);
  }

  const [subcmd, folderArg] = positionals;
  if (subcmd !== 'preview' && subcmd !== 'publish' && subcmd !== 'clean') {
    throw new PicturePipelineError(`Unknown subcommand "${subcmd}" (expected "preview", "publish", or "clean").`);
  }
  if (!folderArg) {
    throw new PicturePipelineError(`Please provide the local pictures folder path for "${subcmd}".`);
  }

  if (subcmd === 'preview') {
    const res = await previewPictures({
      folderPath: folderArg,
      cacheDir: flags.cacheDir,
      siteManifestPath: flags.manifest,
      remove: flags.remove,
    });
    const total = res.manifest.series.reduce((s, x) => s + x.works.length, 0);
    console.log(`Preview ready: ${total} work(s) across ${res.manifest.series.length} series (${res.processedCount} encoded, ${res.reusedCount} reused).`);
    for (const m of res.missingReported) {
      console.log(`No longer in folder (kept until publish --remove ${m}): ${m}`);
    }
    printNotListed(res.notListed);
    if (res.unknown.length > 0) {
      console.log(`On the site list but missing in .pictures-memory.json: ${res.unknown.join(', ')}. Publish will stop and say what to do.`);
    }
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

  if (subcmd === 'publish') {
    const pub = await publishPictures({
      folderPath: folderArg,
      publicBaseUrl: flags.publicUrl,
      cacheDir: flags.cacheDir,
      siteManifestPath: flags.manifest,
      remove: flags.remove,
      rebuildMemory: flags.rebuildMemory,
    });
    console.log(`Published (${pub.uploadedOriginalsCount} original(s), ${pub.uploadedPublicCount} public size(s) uploaded) -> ${path.basename(pub.siteManifestPath)}.`);
    if (pub.newWorks.length > 0) console.log(`New works: ${pub.newWorks.join(', ')}`);
    if (pub.changedWorks.length > 0) console.log(`Changed works: ${pub.changedWorks.join(', ')}`);
    if (pub.movedWorks.length > 0) console.log(`Moved to another series: ${pub.movedWorks.join(', ')}`);
    if (pub.removedWorks.length > 0) console.log(`Removed from list: ${pub.removedWorks.join(', ')} (run "bun run pictures clean" after the site update is live)`);
    if (pub.missingReported.length > 0) console.log(`No longer in folder (kept until --remove <series/work>): ${pub.missingReported.join(', ')}`);
    printNotListed(pub.notListed);
    return;
  }

  // subcmd === 'clean'
  const cleaned = await cleanUnusedPictures({
    folderPath: folderArg,
    siteManifestPath: flags.manifest,
    confirm: async ({ plan, stillLive }) => {
      if (stillLive.length > 0) console.log(`Still shown on the live site, kept: ${stillLive.join(', ')}`);
      if (plan.length === 0) {
        console.log('No unused picture files in storage.');
        return false;
      }
      console.log('Unused files in storage:');
      for (const item of plan) {
        console.log(`  - ${item.refKey} (${item.reason}): ${item.originals.length} original(s), ${item.public.length} public size(s)`);
      }
      console.log('Note: a browser that already saw a deleted picture may still keep it in browser cache for up to a year.');
      if (flags.yes || await confirmYes('Delete these unused files from storage? Type "yes" to confirm: ')) return true;
      console.log('Cancelled; nothing deleted.');
      return false;
    },
    onDeleted: ({ refKey, kind, key }) => console.log(`Deleted ${kind} for ${refKey}: ${key}`),
  });
  if (cleaned.deletedCount > 0) console.log(`Cleaned ${cleaned.deletedCount} unused storage object(s).`);
}

main().catch((err) => {
  console.error(err instanceof PicturePipelineError ? err.message : String(err?.message || err).replace(/\s+/g, ' ').trim());
  process.exit(1);
});
