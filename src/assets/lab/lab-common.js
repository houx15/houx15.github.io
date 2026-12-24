const STORAGE_KEY = 'houx15_lab_lang';

function isHouseRootPage() {
  return document.documentElement.dataset.houseRoot === '1';
}

function detectInitialLang() {
  const params = new URLSearchParams(window.location.search);
  const query = params.get('lang');
  if (query === 'zh' || query === 'zh-CN') return 'zh';
  if (query === 'en') return 'en';

  // On the live root homepage (/ and /zh/), respect the canonical route language
  if (isHouseRootPage()) {
    if (window.location.pathname.startsWith('/zh/') || document.documentElement.lang === 'zh-CN') {
      return 'zh';
    }
    return 'en';
  }

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
  } catch {
    // ignore storage errors
  }
  return 'en';
}

export function getLabLang() {
  return document.documentElement.dataset.labLang === 'zh' ? 'zh' : 'en';
}

export function applyLabLang(lang, { syncUrl = false } = {}) {
  const normalized = lang === 'zh' ? 'zh' : 'en';
  document.documentElement.dataset.labLang = normalized;
  document.documentElement.lang = normalized === 'zh' ? 'zh-CN' : 'en';
  try {
    window.localStorage.setItem(STORAGE_KEY, normalized);
  } catch {
    // ignore storage errors
  }

  document.querySelectorAll('[data-i18n-en]').forEach((el) => {
    const text = normalized === 'zh' ? el.getAttribute('data-i18n-zh') : el.getAttribute('data-i18n-en');
    if (text !== null) el.textContent = text;
  });

  document.querySelectorAll('[data-placeholder-en]').forEach((el) => {
    const text = normalized === 'zh' ? el.getAttribute('data-placeholder-zh') : el.getAttribute('data-placeholder-en');
    if (text !== null) el.setAttribute('placeholder', text);
  });

  document.querySelectorAll('[data-aria-en]').forEach((el) => {
    const text = normalized === 'zh' ? el.getAttribute('data-aria-zh') : el.getAttribute('data-aria-en');
    if (text !== null) el.setAttribute('aria-label', text);
  });

  document.querySelectorAll('[data-href-en]').forEach((el) => {
    const href = normalized === 'zh' ? el.getAttribute('data-href-zh') : el.getAttribute('data-href-en');
    if (href !== null) el.setAttribute('href', href);
  });

  const langSwitch = document.getElementById('language-switch');
  if (langSwitch && isHouseRootPage()) {
    langSwitch.setAttribute('href', normalized === 'zh' ? '/' : '/zh/');
    langSwitch.setAttribute('hreflang', normalized === 'zh' ? 'en' : 'zh-CN');
  }

  if (syncUrl && isHouseRootPage()) {
    const targetPath = normalized === 'zh' ? '/zh/' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.replaceState(window.history.state, '', targetPath + window.location.search + window.location.hash);
    }
    document.title = normalized === 'zh'
      ? '侯煜欣 · 计算社会学与 AI 产品构建'
      : 'Yuxin Hou · Computational Sociology & AI Builder';
  }

  window.dispatchEvent(new CustomEvent('lab:langchange', { detail: { lang: normalized } }));
}

export async function loadLabCatalog() {
  const res = await fetch('/lab/catalog.json');
  if (!res.ok) throw new Error(`Failed to load catalog (${res.status})`);
  return res.json();
}

export function createTuanziSVG(mood = 'calm', className = 'tuanzi-svg') {
  const eyes = mood === 'happy'
    ? '<path d="M94 122q11-12 22 0M137 121q11-12 22 0" stroke="currentColor" stroke-width="5.5" stroke-linecap="round" fill="none"/>'
    : mood === 'surprised'
    ? '<circle cx="105" cy="121" r="9.5" fill="currentColor"/><circle cx="148" cy="120" r="9.5" fill="currentColor"/><circle cx="126" cy="144" r="6" fill="none" stroke="currentColor" stroke-width="4"/>'
    : mood === 'thinking'
    ? '<ellipse cx="105" cy="121" rx="7" ry="10" fill="currentColor"/><ellipse cx="148" cy="118" rx="7" ry="8" fill="currentColor"/><path d="M116 146q10-4 20 1" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" fill="none"/>'
    : '<ellipse cx="105" cy="121" rx="7.4" ry="11.3" fill="currentColor"/><ellipse cx="148" cy="120" rx="7" ry="10.8" fill="currentColor"/>';

  return `<svg class="${className}" viewBox="0 0 260 230" fill="none" aria-hidden="true">
    <path d="M203 56C221 77 228 111 217 143C207 180 179 196 144 198C111 204 74 194 52 170C29 148 28 112 40 83C51 51 79 32 111 30C148 25 183 32 203 56Z" fill="var(--tuanzi-fill, #ffffff)" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    ${eyes}
  </svg>`;
}

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initCommon() {
  const initial = detectInitialLang();
  applyLabLang(initial);

  const btn = document.getElementById('language-switch') || document.getElementById('lab-lang-toggle');
  if (btn) {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      applyLabLang(getLabLang() === 'en' ? 'zh' : 'en', { syncUrl: true });
    });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCommon);
} else {
  initCommon();
}
