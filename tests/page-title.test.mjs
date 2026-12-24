import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { load } from 'cheerio';

const root = path.resolve('.');
const cli = path.join(root, 'node_modules/@11ty/eleventy/cmd.cjs');

test('titles and summaries with \' " & < are escaped exactly once on every page', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'page-title-test-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  for (const item of ['src', 'lib', 'eleventy.config.js', 'package.json']) await fs.cp(path.join(root, item), path.join(dir, item), { recursive: true });
  await fs.symlink(path.join(root, 'node_modules'), path.join(dir, 'node_modules'), 'dir');

  const title = `Won't "Q&A" <b>Bold`;
  const summary = `It's "R&D" when a <i>b`;
  const routes = [];
  for (const [type, extra] of [['blog', 'category: ideas'], ['blog', 'category: personal'], ['notes', ''], ['reports', ''], ['projects', '']]) {
    const slug = `signs-${type}${extra.includes('personal') ? '-personal' : ''}`;
    await fs.mkdir(path.join(dir, 'content', type, slug), { recursive: true });
    await fs.writeFile(path.join(dir, 'content', type, slug, 'index.md'),
      `---\ntitle: ${JSON.stringify(title)}\nsummary: ${JSON.stringify(summary)}\ndate: "2026-10-07"\ndraft: false\nlang: en\nauthor: Yuxin\n${extra}\n---\n\n## Method\n\nText.\n`);
    routes.push(`${type}/${slug}`);
  }
  // The titles and texts of the fixed pages come from the locales and take the same way.
  await fs.writeFile(path.join(dir, 'src/_data/locales.js'), `import { locales } from '../assets/ui.js';
const [en, ...others] = locales;
const title = ${JSON.stringify(title)};
export default [{ ...en, about: title, writing: title, research: title, projects: title, chat: title, heroText: ${JSON.stringify(summary)} }, ...others];
`);

  execFileSync(process.execPath, [cli], { cwd: dir, env: { ...process.env, SITE_DRAFTS: '' }, stdio: 'pipe' });

  const read = route => fs.readFile(path.join(dir, '_site', route, 'index.html'), 'utf8');
  for (const route of [...routes, 'about', 'writing', 'blog', 'notes', 'reports', 'research', 'projects', 'chat']) {
    const html = await read(route);
    const $ = load(html);
    assert.equal($('head title').text().split(' · ')[0], title, `${route}: title`);
    assert.equal($('meta[property="og:title"]').attr('content'), title, `${route}: og:title`);
    const room = $('[data-page-title]');
    if (room.length) assert.equal(room.attr('data-page-title'), title, `${route}: data-page-title`);
    assert.match(html, /<title>[^<]*&lt;b&gt;Bold[^<]*<\/title>/, `${route}: a real < stays escaped`);
    if (routes.includes(route)) {
      assert.equal($('h1').first().text(), title, `${route}: h1`);
      assert.equal($('meta[name="description"]').attr('content'), summary, `${route}: description`);
      assert.equal($('meta[property="og:description"]').attr('content'), summary, `${route}: og:description`);
    }
  }
  assert.equal(load(await read('classic'))('meta[name="description"]').attr('content'), summary);
  for (const file of await fs.readdir(path.join(dir, '_site'), { recursive: true })) {
    if (!/\.(html|xml)$/.test(file)) continue;
    assert.doesNotMatch(await fs.readFile(path.join(dir, '_site', file), 'utf8'), /&amp;(?:#39|quot|amp|lt|gt);/, `${file}: escaped twice`);
  }
});
