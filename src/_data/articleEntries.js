import { loadContent } from '../../lib/content.mjs';
import { isHouseReaderEntry } from './houseReader.js';

// Legacy locale URLs remain valid, but every article displays the author's original.
export default async () => (await loadContent()).flatMap((raw) => {
  const entry = { ...raw, houseDeskReader: isHouseReaderEntry(raw) };
  return entry.zh ? [entry, { ...entry, url: entry.zh.url }] : [entry];
});
