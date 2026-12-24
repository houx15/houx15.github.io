import { loadContent } from '../../lib/content.mjs';
import { resolveEntryReaderConfig } from './houseReader.js';

// Legacy locale URLs remain valid, but every article displays the author's original.
export default async () => (await loadContent()).flatMap((raw) => {
  const readerConfig = resolveEntryReaderConfig(raw);
  const entry = {
    ...raw,
    houseDeskReader: Boolean(readerConfig),
    readerConfig,
  };
  return entry.zh ? [entry, { ...entry, url: entry.zh.url }] : [entry];
});
