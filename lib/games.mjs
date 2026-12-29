// Single source of truth for the Games corner (#games) in the Workshop room.
// Adding a future game requires only one entry in RAW_GAMES plus two painted pictures (labelArt and screenArt).

export const GAMES_RACK_SLOT_COUNT = 4;
export const WISHES_GAME_URL = 'https://monkey-2027.itch.io/10001-wishes';

export const RAW_GAMES = Object.freeze([
  Object.freeze({
    slug: '10001-wishes',
    date: '2026-12-24',
    title: Object.freeze({
      en: '10,001 Wishes',
      zh: '10001个愿望',
    }),
    line: Object.freeze({
      en: 'On Christmas Eve a child dressed up as Santa flies over ten small towns and brings everyone the colour they wished for.',
      zh: '圣诞夜，一个孩子扮成圣诞老人，飞过十个小镇，把每个人想要的颜色送到。',
    }),
    labelArt: Object.freeze({
      en: '/assets/lab/v7/art/wishes-cartridge-en.webp',
      zh: '/assets/lab/v7/art/wishes-cartridge-zh.webp',
    }),
    screenArt: '/assets/lab/v7/art/wishes-tea-flight.webp',
    screenAlt: Object.freeze({
      en: 'Flight over the moonlit and lantern-lit terraced tea hills in 10,001 Wishes',
      zh: '《10001个愿望》画面：扮成圣诞老人的孩子驾着雪橇飞过亮起灯光的茶山梯田',
    }),
    url: WISHES_GAME_URL,
  }),
]);

export function isGameUrlPlaceholder(url) {
  if (typeof url !== 'string') return true;
  const trimmed = url.trim();
  if (!/^https:\/\/[^\s]+$/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'invalid' ||
      host.endsWith('.invalid') ||
      host === 'example.com' ||
      host.endsWith('.example.com') ||
      host.includes('placeholder') ||
      host.includes('todo')
    ) {
      return true;
    }
  } catch {
    return true;
  }
  return false;
}

function normalizeBilingualText(val, fieldRef) {
  if (typeof val === 'string' && val.trim()) {
    const clean = val.trim();
    return Object.freeze({ en: clean, zh: clean });
  }
  if (val && typeof val === 'object') {
    const en = String(val.en ?? '').trim();
    const zh = String(val.zh ?? val['zh-CN'] ?? '').trim();
    if (en && zh) {
      return Object.freeze({ en, zh });
    }
  }
  throw new Error(`${fieldRef} must provide non-empty en and zh strings.`);
}

function normalizeBilingualArt(val, fieldRef) {
  if (typeof val === 'string' && val.trim()) {
    const clean = val.trim();
    return Object.freeze({ en: clean, zh: clean });
  }
  if (val && typeof val === 'object') {
    const en = String(val.en ?? '').trim();
    const zh = String(val.zh ?? val['zh-CN'] ?? en).trim();
    if (en && zh) {
      return Object.freeze({ en, zh });
    }
  }
  throw new Error(`${fieldRef} must be a non-empty asset path or { en, zh } asset paths.`);
}

export function normalizeGameEntry(raw, idx = 0) {
  const ref = `games[${idx}]`;
  if (!raw || typeof raw !== 'object') {
    throw new Error(`${ref}: entry must be an object.`);
  }
  const slug = String(raw.slug ?? '').trim();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error(`${ref}: slug "${slug}" must be a lowercase ASCII slug.`);
  }
  const title = normalizeBilingualText(raw.title, `${ref} ("${slug}").title`);
  const line = normalizeBilingualText(raw.line ?? raw.sentence, `${ref} ("${slug}").line`);
  const labelArt = normalizeBilingualArt(raw.labelArt, `${ref} ("${slug}").labelArt`);
  const screenArt = String(raw.screenArt ?? raw.picture ?? '').trim();
  if (!screenArt) {
    throw new Error(`${ref} ("${slug}").screenArt must be a non-empty asset path.`);
  }
  const screenAlt = raw.screenAlt || raw.pictureAlt
    ? normalizeBilingualText(raw.screenAlt ?? raw.pictureAlt, `${ref} ("${slug}").screenAlt`)
    : title;
  const playLabel = raw.playLabel
    ? normalizeBilingualText(raw.playLabel, `${ref} ("${slug}").playLabel`)
    : Object.freeze({ en: 'Play', zh: '开始玩' });
  const rawAddress = raw.url ?? raw.address;
  const url = String(rawAddress ?? '').trim();
  if (!url) {
    throw new Error(`${ref} ("${slug}").url must be a non-empty https:// address.`);
  }
  const date = raw.date ? String(raw.date).trim() : '';

  return Object.freeze({
    slug,
    ...(date ? { date } : {}),
    title,
    line,
    sentence: line,
    labelArt,
    screenArt,
    screenAlt,
    playLabel,
    url,
    isPlaceholder: isGameUrlPlaceholder(url),
  });
}

function resolveRawGamesSource(explicitList) {
  if (Array.isArray(explicitList)) return explicitList;
  const testJson = process.env.GAMES_JSON_TEST_OVERRIDE;
  if (testJson && (process.env.NODE_TEST_CONTEXT || process.env.GAMES_ALLOW_TEST_OVERRIDE === '1')) {
    const parsed = JSON.parse(testJson);
    if (!Array.isArray(parsed)) {
      throw new Error('GAMES_JSON_TEST_OVERRIDE must be a JSON array of game entries.');
    }
    return parsed;
  }
  const urlOverride = process.env.GAMES_URL_TEST_OVERRIDE;
  if (urlOverride) {
    return RAW_GAMES.map((g, i) => (i === 0 ? { ...g, url: urlOverride } : g));
  }
  return RAW_GAMES;
}

export function buildGamesList({ rawGames } = {}) {
  const source = resolveRawGamesSource(rawGames);
  const seen = new Set();
  const normalized = source.map((entry, idx) => {
    const game = normalizeGameEntry(entry, idx);
    if (seen.has(game.slug)) {
      throw new Error(`games[${idx}]: duplicate game slug "${game.slug}".`);
    }
    seen.add(game.slug);
    return game;
  });
  return Object.freeze(normalized);
}

export function assertGamesPublishReady(games = buildGamesList()) {
  for (const g of games) {
    if (isGameUrlPlaceholder(g.url)) {
      throw new Error(
        `Refusing production build: game "${g.slug}" in lib/games.mjs has placeholder or invalid https:// address "${g.url}".`
      );
    }
  }
}
