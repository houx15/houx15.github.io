import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const pidAlive = (pid) => {
  try { process.kill(pid, 0); return true; } catch { return false; }
};

function coordPaths(rootDir) {
  const absRoot = path.resolve(rootDir);
  const h = crypto.createHash('sha1').update(absRoot).digest('hex').slice(0, 10);
  return {
    absRoot,
    exclDir: path.join(os.tmpdir(), `houx15-site-excl-${h}`),
    readDir: path.join(os.tmpdir(), `houx15-site-read-${h}`),
  };
}

async function acquireLockDir(dir) {
  const deadline = Date.now() + 120_000;
  while (true) {
    try { await fs.mkdir(dir); return; } catch {
      if (Date.now() > deadline) await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
      await new Promise((r) => setTimeout(r, 80));
    }
  }
}

export async function acquireSharedTestSite(rootDir = path.resolve('.')) {
  const { absRoot, exclDir, readDir } = coordPaths(rootDir);
  await acquireLockDir(exclDir);
  let readerFile = null;
  try {
    await fs.mkdir(readDir, { recursive: true });
    readerFile = path.join(readDir, `${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}`);
    await fs.writeFile(readerFile, String(process.pid), 'utf8');

    const siteDir = path.join(absRoot, '_site');
    const dataPath = path.join(siteDir, 'lab/house-v7-data.json');
    let fresh = false;
    try {
      const st = await fs.stat(dataPath);
      if (Date.now() - st.mtimeMs < 25_000) {
        const parsed = JSON.parse(await fs.readFile(dataPath, 'utf8'));
        fresh = (parsed?.pictureWorks?.totalWorks || 0) === 0;
      }
    } catch {}
    if (!fresh) {
      execFileSync(process.execPath, [path.join(absRoot, 'node_modules/@11ty/eleventy/cmd.cjs')], { cwd: absRoot, stdio: 'pipe' });
    }
    return {
      siteDir,
      async release() {
        if (readerFile) await fs.rm(readerFile, { force: true }).catch(() => {});
        try {
          const left = await fs.readdir(readDir);
          if (left.length === 0) await fs.rm(readDir, { recursive: true, force: true }).catch(() => {});
        } catch {}
      },
    };
  } finally {
    await fs.rm(exclDir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function withExclusiveSiteBuild(rootDir, fn) {
  const { absRoot, exclDir, readDir } = coordPaths(rootDir);
  while (true) {
    await acquireLockDir(exclDir);
    let liveReaders = 0;
    try {
      for (const f of await fs.readdir(readDir)) {
        const pid = Number(f.split('-')[0]);
        if (pid && pid !== process.pid && pidAlive(pid)) liveReaders++;
        else if (pid && !pidAlive(pid)) await fs.rm(path.join(readDir, f), { force: true }).catch(() => {});
      }
    } catch {}
    if (liveReaders === 0) break;
    await fs.rm(exclDir, { recursive: true, force: true }).catch(() => {});
    await new Promise((r) => setTimeout(r, 120));
  }
  try {
    return await fn(absRoot);
  } finally {
    await fs.rm(readDir, { recursive: true, force: true }).catch(() => {});
    await fs.rm(exclDir, { recursive: true, force: true }).catch(() => {});
  }
}
