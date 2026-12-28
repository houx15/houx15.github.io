// Single source of truth for the 《10001个愿望》 / 10,001 Wishes game address, language-mark switch, and metadata.
// Replace WISHES_GAME_URL with the live https:// base address if the host changes; both / (ZH) and /en/ (EN) derive from it.
export const WISHES_GAME_URL = 'https://wishes-10001.pages.dev';
export const WISHES_GAME_CHINESE_ONLY = false;

export function getWishesGameUrl() {
  return process.env.WISHES_GAME_URL_TEST_OVERRIDE || WISHES_GAME_URL;
}

export function buildWishesGameUrls(rawUrl = getWishesGameUrl()) {
  const trimmed = String(rawUrl || '').trim();
  try {
    const parsed = new URL(trimmed);
    const cleanPath = parsed.pathname.replace(/\/+$/, '').replace(/\/en$/i, '');
    const zhUrl = new URL(parsed.toString());
    zhUrl.pathname = `${cleanPath}/`;
    const enUrl = new URL(parsed.toString());
    enUrl.pathname = `${cleanPath}/en/`;
    return Object.freeze({
      en: enUrl.toString(),
      zh: zhUrl.toString(),
    });
  } catch {
    const base = trimmed.replace(/\/+$/, '').replace(/\/en$/i, '');
    return Object.freeze({
      en: `${base}/en/`,
      zh: `${base}/`,
    });
  }
}

export function isWishesGameUrlPlaceholder(url = getWishesGameUrl()) {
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

export function assertWishesGameUrlPublishReady(url = getWishesGameUrl()) {
  if (isWishesGameUrlPlaceholder(url)) {
    throw new Error(
      'Refusing production build: replace the placeholder WISHES_GAME_URL in lib/wishes-game.mjs with the live https:// game URL before publishing.'
    );
  }
}

export const WISHES_GAME_META = Object.freeze({
  slug: '10001-wishes',
  date: '2026-12-24',
  title: Object.freeze({
    en: '10,001 Wishes',
    zh: '10001个愿望',
  }),
  sentence: Object.freeze({
    en: 'On Christmas Eve a child dressed up as Santa flies over ten small towns and brings everyone the colour they wished for.',
    zh: '圣诞夜，一个孩子扮成圣诞老人，飞过十个小镇，把每个人想要的颜色送到。',
  }),
  playLabel: Object.freeze({
    en: 'Play',
    zh: '开始玩',
  }),
  picture: '/assets/lab/v7/art/wishes-tea-flight.webp',
  pictureAlt: Object.freeze({
    en: 'Flight over the moonlit and lantern-lit terraced tea hills in 10,001 Wishes',
    zh: '《10001个愿望》画面：扮成圣诞老人的孩子驾着雪橇飞过亮起灯光的茶山梯田',
  }),
});

export function buildWishesGameData({
  url = getWishesGameUrl(),
  chineseOnly = WISHES_GAME_CHINESE_ONLY,
} = {}) {
  const urls = buildWishesGameUrls(url);
  const showChineseMark = Boolean(chineseOnly);
  return {
    ...WISHES_GAME_META,
    chineseOnly: showChineseMark,
    langMark: Object.freeze({
      en: showChineseMark ? 'in Chinese' : '',
      zh: '',
    }),
    url: urls.zh,
    urls,
    isPlaceholder: isWishesGameUrlPlaceholder(url),
  };
}
