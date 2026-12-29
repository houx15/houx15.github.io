import { loadContent } from '../../lib/content.mjs';
import { resolveEntryReaderConfig } from './houseReader.js';
import {
  assertGamesPublishReady,
  buildGamesList,
} from '../../lib/games.mjs';

// Legacy locale URLs remain valid, but every article displays the author's original.
export default async () => {
  const games = buildGamesList();
  if (process.env.SITE_DRAFTS !== '1' && !process.env.NODE_TEST_CONTEXT) {
    assertGamesPublishReady(games);
  }
  const gamesBySlug = new Map(games.map((g) => [g.slug, g]));

  return (await loadContent()).flatMap((raw) => {
    const matchedGame = raw.type === 'projects' ? (gamesBySlug.get(raw.slug) || null) : null;
    const readerConfig = resolveEntryReaderConfig(raw);
    const baseLinks = Array.isArray(raw.links) ? raw.links : [];
    const entry = {
      ...raw,
      ...(matchedGame
        ? { links: [{ label: matchedGame.playLabel.en, url: matchedGame.url }, ...baseLinks] }
        : {}),
      houseDeskReader: Boolean(readerConfig),
      readerConfig,
    };
    if (!entry.zh) return [entry];
    const zhEntry = {
      ...entry,
      url: entry.zh.url,
      ...(matchedGame
        ? { links: [{ label: matchedGame.playLabel.zh, url: matchedGame.url }, ...baseLinks] }
        : {}),
    };
    return [entry, zhEntry];
  });
};
