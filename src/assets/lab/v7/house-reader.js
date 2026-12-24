// In-House Study Writing Desk Article Reader Controller
// - Synchronizes UI chrome language (en / zh) with the House homepage (houx15_lab_lang)
// - Controls the Evening Desk Lamp toggle (houx15-house-lamp + prefers-color-scheme)
// - Tracks current reading section in the margin Contents slip and closes mobile Contents on tap
// - Connects Return-to-Desk navigation cleanly back to #desk?line=<slug> when coming from or entering the House

const LANG_STORAGE_KEY = 'houx15_lab_lang';
const LAMP_STORAGE_KEY = 'houx15-house-lamp';

function readStored(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key, val) {
  try {
    window.localStorage.setItem(key, val);
  } catch {}
}

function resolveInitialUiLang() {
  const params = new URLSearchParams(window.location.search);
  const qLang = params.get('ui');
  if (qLang === 'en' || qLang === 'zh') return qLang;
  if (document.body?.dataset?.hasLocalePair === 'true') {
    return window.location.pathname.startsWith('/zh/') ? 'zh' : 'en';
  }
  const saved = readStored(LANG_STORAGE_KEY);
  if (saved === 'en' || saved === 'zh') return saved;
  try {
    if (document.referrer) {
      const refUrl = new URL(document.referrer);
      if (refUrl.origin === window.location.origin) {
        return refUrl.pathname.startsWith('/zh/') ? 'zh' : 'en';
      }
    }
  } catch {}
  return (window.location.pathname.startsWith('/zh/') || document.documentElement.lang === 'zh-CN') ? 'zh' : 'en';
}

function resolveInitialLampState() {
  const params = new URLSearchParams(window.location.search);
  const qLamp = params.get('lamp');
  if (qLamp === '1' || qLamp === 'dark') return true;
  if (qLamp === '0' || qLamp === 'light') return false;
  const saved = readStored(LAMP_STORAGE_KEY);
  if (saved === 'dark') return true;
  if (saved === 'light') return false;
  return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
}

function initHouseDeskReader() {
  const root = document.documentElement;
  const slug = document.body?.dataset?.entrySlug || '';
  const objectHash = document.body?.dataset?.objectHash || (slug ? `#desk?line=${encodeURIComponent(slug)}` : '#desk');
  const houseHash = document.body?.dataset?.houseHash || '#study';
  const hasLocalePair = document.body?.dataset?.hasLocalePair === 'true';

  // Sync body.house-companion-open whenever the non-modal desk note-pad companion opens or closes
  const companionDialog = document.getElementById('companion-dialog');
  if (companionDialog) {
    const syncCompanionClass = () => {
      document.body.classList.toggle('house-companion-open', Boolean(companionDialog.open));
    };
    syncCompanionClass();
    const obs = new MutationObserver(syncCompanionClass);
    obs.observe(companionDialog, { attributes: true, attributeFilter: ['open'] });
    companionDialog.addEventListener('close', syncCompanionClass);
  }

  // Pair standalone "查看图 X 原图" paragraphs cleanly under their preceding <figure>
  document.querySelectorAll('.prose figure + p').forEach((p) => {
    const kids = [...p.childNodes].filter((n) => !(n.nodeType === 3 && !n.textContent.trim()));
    if (kids.length === 1 && kids[0].nodeName === 'A' && /^(?:查看图|View Figure)/i.test(kids[0].textContent.trim())) {
      p.classList.add('house-figure-raw-link');
    }
  });

  // 1. Reveal JS-only desk controls (lamp & AI companion) and initialize Evening Desk Lamp state
  const lampBtn = document.getElementById('house-lamp-btn');
  const companionBtn = document.getElementById('house-companion-btn');
  if (lampBtn) lampBtn.hidden = false;
  if (companionBtn) companionBtn.hidden = false;
  let isDarkLamp = resolveInitialLampState();

  function applyLamp(dark) {
    isDarkLamp = Boolean(dark);
    root.dataset.houseLamp = isDarkLamp ? 'dark' : 'light';
    if (lampBtn) {
      lampBtn.setAttribute('aria-pressed', isDarkLamp ? 'true' : 'false');
    }
  }
  applyLamp(isDarkLamp);

  lampBtn?.addEventListener('click', () => {
    applyLamp(!isDarkLamp);
    writeStored(LAMP_STORAGE_KEY, isDarkLamp ? 'dark' : 'light');
  });

  // 2. UI Chrome Language (EN / 中) in-place switch
  let uiLang = resolveInitialUiLang();
  const langBtn = document.getElementById('language-switch');

  function applyUiLang(lang) {
    uiLang = lang === 'en' ? 'en' : 'zh';
    root.dataset.houseUiLang = uiLang;
    const isZh = uiLang === 'zh';
    const prefix = isZh ? '/zh' : '';
    const deskHref = `${prefix}/${objectHash}`;
    const studyHref = `${prefix}/${houseHash}`;
    const writingHref = `${prefix}/writing/`;

    document.querySelectorAll('[data-i18n-en][data-i18n-zh]').forEach((el) => {
      el.textContent = isZh ? el.dataset.i18nZh : el.dataset.i18nEn;
    });
    document.querySelectorAll('[data-aria-en][data-aria-zh]').forEach((el) => {
      el.setAttribute('aria-label', isZh ? el.dataset.ariaZh : el.dataset.ariaEn);
    });
    document.querySelectorAll('[data-desk-link]').forEach((a) => {
      a.setAttribute('href', deskHref);
    });
    document.querySelectorAll('[data-house-link]').forEach((a) => {
      a.setAttribute('href', studyHref);
    });
    document.querySelectorAll('[data-house-root-link]').forEach((a) => {
      a.setAttribute('href', `${prefix}/`);
    });
    document.querySelectorAll('[data-writing-link]').forEach((a) => {
      a.setAttribute('href', writingHref);
    });
    document.querySelectorAll('[data-href-en][data-href-zh]').forEach((a) => {
      a.setAttribute('href', isZh ? a.dataset.hrefZh : a.dataset.hrefEn);
    });
    document.querySelectorAll('[data-tag-href-en][data-tag-href-zh]').forEach((a) => {
      a.setAttribute('href', isZh ? a.dataset.tagHrefZh : a.dataset.tagHrefEn);
    });

    if (langBtn && !hasLocalePair) {
      langBtn.textContent = isZh ? 'EN' : '中';
      langBtn.setAttribute('lang', isZh ? 'en' : 'zh-CN');
      langBtn.setAttribute('hreflang', isZh ? 'en' : 'zh-CN');
      langBtn.setAttribute('aria-label', isZh ? 'Switch UI to English' : '切换界面为中文');
    }

    const transSec = document.querySelector('[data-article-translation]');
    if (transSec) {
      transSec.dataset.uiLanguage = isZh ? 'zh-CN' : 'en';
    }
  }
  applyUiLang(uiLang);

  langBtn?.addEventListener('click', (e) => {
    const next = uiLang === 'zh' ? 'en' : 'zh';
    writeStored(LANG_STORAGE_KEY, next);
    if (hasLocalePair) {
      // Pages with their own English and Chinese version navigate directly to the other version
      return;
    }
    e.preventDefault();
    applyUiLang(next);
  });

  // If the reader arrived directly from the House homepage in this tab, Return-to-Desk pops history cleanly
  document.querySelectorAll('[data-desk-link]').forEach((a) => {
    a.addEventListener('click', (e) => {
      try {
        if (document.referrer) {
          const ref = new URL(document.referrer);
          if (ref.origin === window.location.origin && (ref.pathname === '/' || ref.pathname === '/zh/') && window.history.length > 1) {
            e.preventDefault();
            window.history.back();
          }
        }
      } catch {}
    });
  });

  // 3. Margin Contents Slip active-heading tracker & Mobile Contents auto-close
  const mobileDetails = document.getElementById('house-mobile-toc');
  document.querySelectorAll('.house-desk-toc-mobile a[href^="#"]').forEach((a) => {
    a.addEventListener('click', () => {
      if (mobileDetails) mobileDetails.open = false;
    });
  });

  const tocLinks = [...document.querySelectorAll('.house-toc-list a[href^="#"]')];
  const headingEls = [];
  const seenIds = new Set();
  for (const lk of tocLinks) {
    const id = decodeURIComponent((lk.getAttribute('href') || '').slice(1));
    if (id && !seenIds.has(id)) {
      seenIds.add(id);
      const h = document.getElementById(id);
      if (h) headingEls.push(h);
    }
  }

  if (headingEls.length > 0) {
    const setActiveId = (activeId) => {
      for (const lk of tocLinks) {
        const id = decodeURIComponent((lk.getAttribute('href') || '').slice(1));
        if (id === activeId) {
          lk.setAttribute('aria-current', 'location');
        } else {
          lk.removeAttribute('aria-current');
        }
      }
    };

    const updateOnScroll = () => {
      let currentId = headingEls[0].id;
      const threshold = 110;
      for (const h of headingEls) {
        if (h.getBoundingClientRect().top <= threshold) {
          currentId = h.id;
        } else {
          break;
        }
      }
      setActiveId(currentId);
    };

    updateOnScroll();
    window.addEventListener('scroll', updateOnScroll, { passive: true });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initHouseDeskReader, { once: true });
} else {
  initHouseDeskReader();
}
