import { loadContent } from '../../lib/content.mjs';
import { resolveEntryReaderConfig } from './houseReader.js';
import {
  WISHES_GAME_META,
  assertWishesGameUrlPublishReady,
  buildWishesGameUrls,
} from '../../lib/wishes-game.mjs';

// Legacy locale URLs remain valid, but every article displays the author's original.
export default async () => (await loadContent()).flatMap((raw) => {
  const isWishesProject = raw.type === 'projects' && raw.slug === WISHES_GAME_META.slug;
  if (isWishesProject && process.env.SITE_DRAFTS !== '1' && !process.env.NODE_TEST_CONTEXT) {
    assertWishesGameUrlPublishReady();
  }
  const readerConfig = resolveEntryReaderConfig(raw);
  const gameUrls = isWishesProject ? buildWishesGameUrls() : null;
  const baseLinks = Array.isArray(raw.links) ? raw.links : [];
  const entry = {
    ...raw,
    ...(isWishesProject
      ? { links: [{ label: WISHES_GAME_META.playLabel.en, url: gameUrls.en }, ...baseLinks] }
      : {}),
    houseDeskReader: Boolean(readerConfig),
    readerConfig,
  };
  if (!entry.zh) return [entry];
  const zhEntry = {
    ...entry,
    url: entry.zh.url,
    ...(isWishesProject
      ? { links: [{ label: WISHES_GAME_META.playLabel.zh, url: gameUrls.zh }, ...baseLinks] }
      : {}),
  };
  return [entry, zhEntry];
});
