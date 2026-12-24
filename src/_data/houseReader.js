// Shared rule for pages rendered inside the painted House reader.
// Phase 1 enables blog/review-hub; Phase 2 expands the table of kinds across the site.

export const HOUSE_READER_ENTRIES = [
  'blog/review-hub',
];

const ENABLED_ENTRIES = new Set(HOUSE_READER_ENTRIES);

export function isHouseReaderEntry(entry) {
  if (!entry || !entry.type || !entry.slug) return false;
  return ENABLED_ENTRIES.has(`${entry.type}/${entry.slug}`);
}

export default {
  entries: HOUSE_READER_ENTRIES,
  isHouseReaderEntry,
};
