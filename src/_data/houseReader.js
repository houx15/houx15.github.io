// Unified Table-of-Kinds rule for the hand-painted House reader.
// Maps every content type and page route to its painted surface, typography kind,
// and exact way-back object hash in the House — zero pages hardcoded by slug.
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const houseReaderVersion = createHash('sha256')
  .update(fs.readFileSync(new URL('../assets/lab/v7/house-reader.css', import.meta.url), 'utf8'))
  .update('\0')
  .update(fs.readFileSync(new URL('../assets/lab/v7/house-reader.js', import.meta.url), 'utf8'))
  .digest('hex')
  .slice(0, 12);

export function classifyProjectGroup(slug) {
  if (['zrobot', 'supernono', 'podcast-cutter-skills'].includes(slug)) return 'voice-hardware';
  if (['10001-wishes', 'mind-imprint', 'knoweia', 'epub-reader-tauri', 'edadreams', 'career-pal', 'cybersiliconvalley'].includes(slug)) return 'learning-apps';
  if (['superpaper', 'lit-flow', 'writeright'].includes(slug)) return 'research-writing';
  return 'agent-systems';
}

export const HOUSE_READER_KINDS = Object.freeze({
  desk: {
    kind: 'desk',
    art: '/assets/lab/v7/art/station-articles-desk.webp',
    artPortrait: '/assets/lab/v7/art/station-articles-desk-portrait.webp',
    objectLabel: { en: 'Study Writing Desk', zh: '书房书桌' },
    returnLabel: { en: 'Return to Study Writing Desk', zh: '返回书房书桌' },
    backAria: { en: 'Back to Study Writing Desk', zh: '返回书房书桌' },
    staticHash: '#desk',
    houseHash: '#study',
  },
  journal: {
    kind: 'journal',
    art: '/assets/lab/v7/art/journal-bench-backdrop.webp',
    artPortrait: '/assets/lab/v7/art/journal-bench-backdrop-portrait.webp',
    objectLabel: { en: 'Personal Journal', zh: '窗边随笔本' },
    returnLabel: { en: 'Return to Personal Journal', zh: '返回窗边随笔本' },
    backAria: { en: 'Back to Personal Journal', zh: '返回窗边随笔本' },
    staticHash: '#journal',
    houseHash: '#study',
  },
  notes: {
    kind: 'notes',
    art: '/assets/lab/v7/art/station-bookshelf.webp',
    artPortrait: '/assets/lab/v7/art/station-bookshelf-portrait.webp',
    objectLabel: { en: 'Walnut Bookshelf', zh: '胡桃木书架' },
    returnLabel: { en: 'Return to Walnut Bookshelf', zh: '返回胡桃木书架' },
    backAria: { en: 'Back to Walnut Bookshelf', zh: '返回胡桃木书架' },
    staticHash: '#notes',
    houseHash: '#study',
  },
  papers: {
    kind: 'papers',
    art: '/assets/lab/v7/art/station-papers-cabinet.webp',
    artPortrait: '/assets/lab/v7/art/station-papers-cabinet-portrait.webp',
    objectLabel: { en: 'Oak Filing Cabinet', zh: '橡木档案柜' },
    returnLabel: { en: 'Return to Oak Filing Cabinet', zh: '返回橡木档案柜' },
    backAria: { en: 'Back to Oak Filing Cabinet', zh: '返回橡木档案柜' },
    staticHash: '#papers',
    houseHash: '#study',
  },
  projects: {
    kind: 'projects',
    art: '/assets/lab/v7/art/station-workshop-bench.webp',
    artPortrait: '/assets/lab/v7/art/station-workshop-bench-portrait.webp',
    objectLabel: { en: 'Workshop Projects', zh: '工坊项目' },
    returnLabel: { en: 'Return to Workshop Projects', zh: '返回工坊项目' },
    backAria: { en: 'Back to Workshop Projects', zh: '返回工坊项目' },
    staticHash: '#projects',
    houseHash: '#workshop',
  },
  badge: {
    kind: 'desk',
    art: '/assets/lab/v7/art/station-articles-desk.webp',
    artPortrait: '/assets/lab/v7/art/station-articles-desk-portrait.webp',
    objectLabel: { en: 'Desk Badge', zh: '书桌工牌' },
    returnLabel: { en: 'Return to Desk Badge', zh: '返回书桌工牌' },
    backAria: { en: 'Back to Desk Badge', zh: '返回书桌工牌' },
    staticHash: '#badge',
    houseHash: '#study',
  },
  chat: {
    kind: 'chat',
    art: '/assets/lab/v7/art/station-articles-desk.webp',
    artPortrait: '/assets/lab/v7/art/station-articles-desk-portrait.webp',
    objectLabel: { en: 'The Study', zh: '书房' },
    returnLabel: { en: 'Return to The Study', zh: '返回书房' },
    backAria: { en: 'Back to The Study', zh: '返回书房' },
    staticHash: '#study',
    houseHash: '#study',
  },
});

// All entry kinds and page routes on the site resolve through the unified Table of Kinds.
export const ENABLE_ALL_HOUSE_PAGES = true;

export const HOUSE_READER_ENTRIES = [
  'blog/review-hub',
];
const ENABLED_ENTRY_SET = new Set(HOUSE_READER_ENTRIES);

export function resolveEntryReaderConfig(entry) {
  if (!entry || !entry.type || !entry.slug) return null;
  const isPersonal = entry.category === 'personal' && entry.type !== 'projects';
  const enabled = ENABLE_ALL_HOUSE_PAGES || isPersonal || ENABLED_ENTRY_SET.has(`${entry.type}/${entry.slug}`);
  if (!enabled) return null;

  const enc = encodeURIComponent(entry.slug);
  if (isPersonal) {
    return {
      ...HOUSE_READER_KINDS.journal,
      backHash: `#journal?line=${enc}`,
      hasLocalePair: Boolean(entry.zh),
    };
  }
  if (entry.type === 'notes') {
    return {
      ...HOUSE_READER_KINDS.notes,
      backHash: `#notes/${enc}`,
      hasLocalePair: Boolean(entry.zh),
    };
  }
  if (entry.type === 'projects') {
    const grp = classifyProjectGroup(entry.slug);
    return {
      ...HOUSE_READER_KINDS.projects,
      backHash: `#projects/${encodeURIComponent(grp)}/${enc}`,
      hasLocalePair: Boolean(entry.zh),
    };
  }
  return {
    ...HOUSE_READER_KINDS.desk,
    backHash: `#desk?line=${enc}`,
    hasLocalePair: Boolean(entry.zh),
  };
}

export function isHouseReaderEntry(entry) {
  return Boolean(resolveEntryReaderConfig(entry));
}

export function resolvePageReaderConfig({ pageUrl = '', article = false, entry = null, section = '', pageClass = '', personalWriting = false } = {}) {
  if (article && entry) {
    return resolveEntryReaderConfig(entry);
  }
  if (!ENABLE_ALL_HOUSE_PAGES) return null;

  const cleanPath = String(pageUrl || '').replace(/^\/zh(?=\/|$)/, '') || '/';
  if (cleanPath === '/' || cleanPath.startsWith('/lab/')) return null;

  if (pageClass === 'chat-page' || cleanPath === '/chat/') {
    return { ...HOUSE_READER_KINDS.chat, backHash: '#study', hasLocalePair: true };
  }
  if (personalWriting || cleanPath === '/writing/personal/') {
    return { ...HOUSE_READER_KINDS.journal, backHash: '#journal', hasLocalePair: true };
  }
  if (section === 'research' || cleanPath === '/research/') {
    return { ...HOUSE_READER_KINDS.papers, backHash: '#papers', hasLocalePair: true };
  }
  if (section === 'projects' || cleanPath === '/projects/') {
    return { ...HOUSE_READER_KINDS.projects, backHash: '#projects', hasLocalePair: true };
  }
  if (section === 'about' || cleanPath === '/about/') {
    return { ...HOUSE_READER_KINDS.badge, backHash: '#badge?back=1', hasLocalePair: true };
  }
  if (section === 'writing' || cleanPath === '/writing/' || cleanPath === '/blog/' || cleanPath === '/reports/' || cleanPath === '/notes/') {
    return { ...HOUSE_READER_KINDS.desk, backHash: '#desk', hasLocalePair: true };
  }
  return {
    ...HOUSE_READER_KINDS.desk,
    backHash: '#study',
    staticHash: '#study',
    objectLabel: { en: 'The Study', zh: '书房' },
    returnLabel: { en: 'Return to The Study', zh: '返回书房' },
    backAria: { en: 'Back to The Study', zh: '返回书房' },
    hasLocalePair: true,
  };
}

export default {
  version: houseReaderVersion,
  kinds: HOUSE_READER_KINDS,
  entries: HOUSE_READER_ENTRIES,
  classifyProjectGroup,
  isHouseReaderEntry,
  resolveEntryReaderConfig,
  resolvePageReaderConfig,
};
