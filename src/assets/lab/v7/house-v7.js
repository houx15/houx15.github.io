// Homepage Spatial World Engine (v7/v8)
// - Still paintings with local hover light and one separately animated Study dog.
// - Door signs and floor plan names stay visible. Objects keep accessible names.
// - Universal Sideways Scroll (S1-3): whenever the 16:9 painting at viewport height is wider than the window,
//   native sideways scroll + mouse-wheel / drag / keyboard panning is active so all doors are always reachable.
// - Full Browser History & URL Addresses (S1-1): every room, floorplan, and opened view/item/page has its own
//   #hash address; Back closes what was opened last, Forward reopens it, Reload & shared links restore it.

import { escapeHtml, getLabLang } from '../lab-common.js';
import { createStudyDog } from './study-dog.js';
import { createHouseV7Sfx } from './sfx.js';

const IMG_W = 1280;
const IMG_H = 720;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

const preloadedAssets = new Map();
const loadedImageObjects = new Map();
function preloadImageAsset(url) {
  if (!url) return Promise.resolve(null);
  if (preloadedAssets.has(url)) return preloadedAssets.get(url);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      loadedImageObjects.set(url, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
  preloadedAssets.set(url, p);
  return p;
}

const doorSpriteCache = new Map();
function getDoorLeafSprite(roomImg, door) {
  const key = `${roomImg.src}:${door.id}`;
  if (doorSpriteCache.has(key)) return doorSpriteCache.get(key);

  const iw = roomImg.naturalWidth || IMG_W;
  const ih = roomImg.naturalHeight || IMG_H;
  const lf = door.leaf;
  const px0 = lf.x0 * iw;
  const px1 = lf.x1 * iw;
  const pyTop0 = lf.yTop0 * ih;
  const pyTop1 = lf.yTop1 * ih;
  const pyBot0 = lf.yBot0 * ih;
  const pyBot1 = lf.yBot1 * ih;
  const archPad = lf.arched ? (pyBot0 - pyTop0) * 0.14 : 0;

  const minY = Math.min(pyTop0, pyTop1) - archPad;
  const maxY = Math.max(pyBot0, pyBot1);
  const cw = Math.max(16, Math.round(px1 - px0));
  const ch = Math.max(32, Math.round(maxY - minY));

  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d');
  if (!g) return null;

  const lx0 = 0;
  const lx1 = cw;
  const lyTop0 = pyTop0 - minY;
  const lyTop1 = pyTop1 - minY;
  const lyBot0 = pyBot0 - minY;
  const lyBot1 = pyBot1 - minY;

  g.beginPath();
  g.moveTo(lx0, lyTop0);
  if (lf.arched) {
    g.quadraticCurveTo(cw * 0.5, Math.min(lyTop0, lyTop1) - archPad * 1.15, lx1, lyTop1);
  } else {
    g.lineTo(lx1, lyTop1);
  }
  g.lineTo(lx1, lyBot1);
  g.lineTo(lx0, lyBot0);
  g.closePath();
  g.clip();
  g.drawImage(roomImg, px0, minY, px1 - px0, maxY - minY, 0, 0, cw, ch);

  const sprite = { canvas: c, cw, ch, lyTop0, lyTop1, lyBot0, lyBot1, archPad };
  doorSpriteCache.set(key, sprite);
  return sprite;
}

// ---------------------------------------------------------------------------
// Canonical URL Hash Router (#study, #workshop, #studio, #plan, #desk/<slug>,
// #papers/<drawer>/<id>/p/<n>, #badge, #notes/<slug>/p/<n>, #projects/<grp>/<slug>,
// #podcast, #sport/p/<n>, #places/<pinId>)
// ---------------------------------------------------------------------------
const VIEW_TO_STATION = {
  desk: 'study-desk-articles',
  journal: 'study-journal',
  badge: 'study-badge',
  album: 'study-badge',
  papers: 'study-papers-cabinet',
  notes: 'study-bookshelf',
  projects: 'workshop-computer',
  games: 'workshop-games',
  wishes: 'workshop-games',
  works: 'studio-portfolio',
  podcast: 'studio-podcast',
};

const STATION_TO_VIEW = {
  'study-desk-articles': 'desk',
  'study-journal': 'journal',
  'study-badge': 'badge',
  'study-papers-cabinet': 'papers',
  'study-bookshelf': 'notes',
  'workshop-computer': 'projects',
  'workshop-games': 'games',
  'studio-portfolio': 'works',
  'studio-podcast': 'podcast',
};

const PORTAL_TO_ROOM = {
  mountains: 'workshop',
  galaxy: 'studio',
};

function isPhoneDefaultToPlan() {
  return typeof window !== 'undefined' && (window.innerWidth || 1440) <= 560;
}

function parseRouteHash(rawHash) {
  const clean = String(rawHash || '').replace(/^#/, '').trim();
  if (!clean || clean === 'v7-stage') {
    return isPhoneDefaultToPlan() ? { kind: 'floorplan' } : { kind: 'room', room: 'study' };
  }
  if (clean === 'classic-view' || clean === 'house-text-fallback') {
    return { kind: 'directory' };
  }

  const [pathPart, queryPart = ''] = clean.split('?');
  const params = new URLSearchParams(queryPart);
  const segs = pathPart.split('/').filter(Boolean).map((s) => {
    try { return decodeURIComponent(s); } catch { return s; }
  });
  const head = segs[0] || 'study';

  if (head === 'plan' || head === 'floorplan') {
    return { kind: 'floorplan' };
  }
  if (head === 'study' || head === 'workshop' || head === 'studio') {
    return { kind: 'room', room: head };
  }
  if (head === 'desk' || head === 'journal') {
    const viewName = head === 'journal' ? 'journal' : 'desk';
    const stId = VIEW_TO_STATION[viewName];
    const lineSlug = params.get('line') || null;
    if (segs[1] === 'p' && segs[2]) {
      return { kind: 'station', view: viewName, stationId: stId, page: Number(segs[2]) || 1, lineSlug };
    }
    if (segs[1]) {
      const leaf = (segs[2] === 'p' && segs[3]) ? (Number(segs[3]) || 1) : 1;
      return { kind: 'station', view: viewName, stationId: stId, slug: segs[1], leaf };
    }
    return { kind: 'station', view: viewName, stationId: stId, page: 1, lineSlug };
  }
  if (head === 'badge' || head === 'about' || head === 'album') {
    const pPos = segs.indexOf('p');
    const page = (pPos >= 1 && segs[pPos + 1])
      ? (Number(segs[pPos + 1]) || 1)
      : (segs[1] && segs[1] !== 'back' ? (Number(segs[1]) || 1) : 1);
    const flipped = segs[1] === 'back' || params.get('back') === '1' || (head === 'album' && page > 1);
    return { kind: 'station', view: 'badge', stationId: VIEW_TO_STATION.badge, flipped, page };
  }
  if (head === 'papers') {
    const drawer = segs[1] === 'working' ? 'working' : 'published';
    const paperId = (segs[2] && segs[2] !== 'p') ? segs[2] : null;
    let page = 1;
    const pPos = segs.indexOf('p');
    if (pPos >= 1 && segs[pPos + 1]) page = Number(segs[pPos + 1]) || 1;
    return { kind: 'station', view: 'papers', stationId: VIEW_TO_STATION.papers, drawer, paperId, page };
  }
  if (head === 'notes') {
    const slug = (segs[1] && segs[1] !== 'p') ? segs[1] : null;
    let page = 1;
    const pPos = segs.indexOf('p');
    if (pPos >= 1 && segs[pPos + 1]) page = Number(segs[pPos + 1]) || 1;
    return { kind: 'station', view: 'notes', stationId: VIEW_TO_STATION.notes, slug, page };
  }
  if (head === 'projects') {
    return {
      kind: 'station',
      view: 'projects',
      stationId: VIEW_TO_STATION.projects,
      groupId: segs[1] || null,
      slug: segs[2] || null,
    };
  }
  if (head === 'games' || head === 'wishes' || head === 'game') {
    return {
      kind: 'station',
      view: 'games',
      stationId: VIEW_TO_STATION.games,
      slug: segs[1] || null,
      legacyAlias: head !== 'games',
    };
  }
  if (head === 'works') {
    if (segs[1] === 'p' && segs[2]) {
      return {
        kind: 'station',
        view: 'works',
        stationId: VIEW_TO_STATION.works,
        seriesId: null,
        workId: null,
        page: Number(segs[2]) || 1,
      };
    }
    const seriesId = segs[1] || null;
    if (seriesId && segs[2] === 'p' && segs[3]) {
      return {
        kind: 'station',
        view: 'works',
        stationId: VIEW_TO_STATION.works,
        seriesId,
        workId: null,
        page: Number(segs[3]) || 1,
      };
    }
    const workId = (seriesId && segs[2]) ? segs[2] : null;
    return {
      kind: 'station',
      view: 'works',
      stationId: VIEW_TO_STATION.works,
      seriesId,
      workId,
      page: 1,
    };
  }
  if (head === 'podcast') {
    return { kind: 'station', view: 'podcast', stationId: VIEW_TO_STATION.podcast };
  }
  if (head === 'sport' || head === 'mountains') {
    if (segs[1] === 'p' && segs[2]) {
      return { kind: 'portal', view: 'sport', portalId: 'mountains', page: Number(segs[2]) || 1 };
    }
    return { kind: 'portal', view: 'sport', portalId: 'mountains', raceId: segs[1] || null, page: 1 };
  }
  if (head === 'places' || head === 'galaxy') {
    const pinId = (segs[1] && segs[1] !== 'p') ? segs[1] : null;
    const pPos = segs.indexOf('p');
    const page = (pPos >= 1 && segs[pPos + 1]) ? (Number(segs[pPos + 1]) || 1) : 1;
    const flipped = pPos >= 1 || params.get('back') === '1';
    return { kind: 'portal', view: 'places', portalId: 'galaxy', pinId, page, flipped };
  }
  return { kind: 'room', room: 'study' };
}

function formatRouteHash(rt) {
  if (!rt || rt.kind === 'room') {
    const rm = rt?.room || 'study';
    return rm === 'study' ? '#study' : `#${rm}`;
  }
  if (rt.kind === 'floorplan') return '#plan';

  const view = rt.view || STATION_TO_VIEW[rt.stationId] || (rt.portalId === 'mountains' ? 'sport' : 'places');
  const enc = (s) => encodeURIComponent(String(s));

  if (view === 'desk' || view === 'journal') {
    if (rt.slug) {
      return (rt.leaf && rt.leaf > 1) ? `#${view}/${enc(rt.slug)}/p/${rt.leaf}` : `#${view}/${enc(rt.slug)}`;
    }
    if (rt.lineSlug) return `#${view}?line=${enc(rt.lineSlug)}`;
    return (rt.page && rt.page > 1) ? `#${view}/p/${rt.page}` : `#${view}`;
  }
  if (view === 'badge' || view === 'album') {
    if (rt.flipped) {
      return (rt.page && rt.page > 1) ? `#badge/back/p/${rt.page}` : '#badge?back=1';
    }
    return '#badge';
  }
  if (view === 'papers') {
    const dr = rt.drawer === 'working' ? 'working' : 'published';
    const base = rt.paperId ? `#papers/${dr}/${enc(rt.paperId)}` : `#papers/${dr}`;
    return (rt.page && rt.page > 1) ? `${base}/p/${rt.page}` : base;
  }
  if (view === 'notes') {
    const base = rt.slug ? `#notes/${enc(rt.slug)}` : '#notes';
    return (rt.page && rt.page > 1) ? `${base}/p/${rt.page}` : base;
  }
  if (view === 'projects') {
    if (rt.groupId && rt.slug) return `#projects/${enc(rt.groupId)}/${enc(rt.slug)}`;
    if (rt.groupId) return `#projects/${enc(rt.groupId)}`;
    return '#projects';
  }
  if (view === 'games' || view === 'wishes') {
    return rt.slug ? `#games/${enc(rt.slug)}` : '#games';
  }
  if (view === 'works') {
    if (rt.seriesId && rt.workId) return `#works/${enc(rt.seriesId)}/${enc(rt.workId)}`;
    if (rt.seriesId) {
      return (rt.page && rt.page > 1) ? `#works/${enc(rt.seriesId)}/p/${rt.page}` : `#works/${enc(rt.seriesId)}`;
    }
    return (rt.page && rt.page > 1) ? `#works/p/${rt.page}` : '#works';
  }
  if (view === 'podcast') return '#podcast';
  if (view === 'sport') {
    if (rt.raceId) return `#sport/${enc(rt.raceId)}`;
    return (rt.page && rt.page > 1) ? `#sport/p/${rt.page}` : '#sport';
  }
  if (view === 'places') {
    const base = rt.pinId ? `#places/${enc(rt.pinId)}` : '#places';
    if (rt.page && rt.page > 1) return `${base}/p/${rt.page}`;
    if (rt.flipped) return `${base}?back=1`;
    return base;
  }
  return '#study';
}

function revealFallbackDirectoryOnFailure() {
  const stageEl = document.getElementById('v7-stage');
  const dirEl = document.getElementById('classic-view');
  if (stageEl) stageEl.hidden = true;
  if (dirEl) {
    dirEl.style.position = 'static';
    dirEl.style.width = 'auto';
    dirEl.style.height = 'auto';
    dirEl.style.margin = '0 auto';
    dirEl.style.maxWidth = '920px';
    dirEl.style.padding = '32px 20px 56px';
    dirEl.style.overflow = 'visible';
    dirEl.style.clip = 'auto';
    dirEl.style.clipPath = 'none';
    dirEl.style.whiteSpace = 'normal';
  }
}

async function initHouseV7() {
  const stageEl = document.getElementById('v7-stage');
  const scrollViewport = document.getElementById('v7-scroll-viewport') || stageEl;
  const sceneTrack = document.getElementById('v7-scene-track') || stageEl;
  const canvas = document.getElementById('v7-canvas');
  const hotspotLayer = document.getElementById('v7-hotspot-layer');
  const closeupStage = document.getElementById('v7-closeup-stage');
  const closeupMount = document.getElementById('v7-closeup-mount');
  const mapTokenBtn = document.getElementById('v7-map-token');
  const langSwitchEl = document.getElementById('language-switch');
  const soundBtn = document.getElementById('v7-sound-btn');
  const soundLabel = document.getElementById('v7-sound-label');
  const roomPanLeftBtn = document.getElementById('v7-room-pan-left');
  const roomPanRightBtn = document.getElementById('v7-room-pan-right');
  const enterHouseBtn = document.getElementById('v7-enter-house-btn');
  if (!stageEl || !canvas || !hotspotLayer || !closeupStage || !closeupMount) return;

  let compactTextOverride = false;
  function getCanonicalLocalePath() {
    if (document.documentElement.dataset.houseRoot === '1') {
      return getLabLang() === 'zh' ? '/zh/' : '/';
    }
    return window.location.pathname;
  }

  function syncCompactTextMode() {
    const vpW = window.innerWidth || 1440;
    const vpH = window.innerHeight || 900;
    const tooSmall = vpW < 360 || vpH < 360;
    if (!tooSmall) {
      compactTextOverride = false;
    }
    const h = (window.location.hash || '').replace(/^#/, '').trim();
    const explicitDir = h === 'classic-view' || h === 'house-text-fallback';
    const showText = explicitDir || (tooSmall && !compactTextOverride);
    const wasCompact = document.body.classList.contains('is-compact-text-mode');
    document.body.classList.toggle('is-compact-text-mode', showText);
    if (!showText) {
      delete document.documentElement.dataset.v7CompactText;
    }
    return { showText, exitedCompact: wasCompact && !showText };
  }

  syncCompactTextMode();

  let data = null;
  try {
    const inlineJsonEl = document.getElementById('v7-inline-data');
    data = inlineJsonEl
      ? JSON.parse(inlineJsonEl.textContent)
      : await fetch('/lab/house-v7-data.json').then((r) => {
          if (!r.ok) throw new Error(`Failed to load house-v7-data.json (${r.status})`);
          return r.json();
        });
  } catch (err) {
    console.error('House data unavailable, revealing accessible directory:', err);
    revealFallbackDirectoryOnFailure();
    return;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    revealFallbackDirectoryOnFailure();
    return;
  }
  const sfx = createHouseV7Sfx();
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const roomsById = new Map(data.rooms.map((r) => [r.id, r]));
  const stationsById = new Map(data.stations.map((s) => [s.id, s]));

  let rafId = 0;
  function requestRender() {
    if (!rafId) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  const roomImages = new Map();
  let initialWarmDone = false;
  function markSharpReady(onAfterFirstSharp) {
    stageEl.classList.add('is-sharp-ready');
    if (onAfterFirstSharp) {
      setTimeout(onAfterFirstSharp, 180);
    }
  }

  function ensureArtRecord(key, url, onReadyWarm = null) {
    if (!url) return null;
    const rec = roomImages.get(key);
    if (rec) {
      if (rec.ready && onReadyWarm && !rec.warmed) {
        rec.warmed = true;
        markSharpReady(onReadyWarm);
      }
      return rec.ready ? rec : (rec.failed ? rec : null);
    }
    const img = new Image();
    const entry = { img, ready: false, failed: false, warmed: false };
    img.onload = () => {
      entry.ready = true;
      state.hotspotsDirty = true;
      const isCurrentView =
        (state.mode === 'floorplan' && (key === '__floorplan__' || key === '__floorplan_portrait__')) ||
        (state.mode === 'room' && key === state.room);
      if (isCurrentView) {
        entry.warmed = true;
        markSharpReady(onReadyWarm);
      }
      syncTrackAndHotspots(true, false);
      requestRender();
    };
    img.onerror = () => {
      entry.failed = true;
      requestRender();
    };
    img.src = url;
    roomImages.set(key, entry);
    return null;
  }

  function ensureRoomArt(roomId, warmNeighborsAfter = false) {
    const room = roomsById.get(roomId);
    if (!room) return null;
    return ensureArtRecord(
      roomId,
      room.art,
      warmNeighborsAfter ? () => preloadRoomDoorDestinations(roomId) : null
    );
  }

  function ensureFloorplanArt(usePortrait = false, warmStudyAfter = false) {
    const key = usePortrait ? '__floorplan_portrait__' : '__floorplan__';
    const url = usePortrait
      ? (data.floorplanPortraitArt || '/assets/lab/v7/art/floorplan-v7-portrait.webp')
      : (data.floorplanArt || '/assets/lab/v7/art/floorplan-v7.webp');
    return ensureArtRecord(
      key,
      url,
      warmStudyAfter && !initialWarmDone
        ? () => {
            initialWarmDone = true;
            ensureRoomArt('study', false);
          }
        : null
    );
  }

  function getViewportSize() {
    const rect = stageEl.getBoundingClientRect();
    return {
      vpW: Math.round(rect.width || window.innerWidth || 1440),
      vpH: Math.round(rect.height || window.innerHeight || 900),
    };
  }

  function isPortraitFloorplanView(vpW, vpH) {
    return state.mode === 'floorplan' && vpW < vpH;
  }

  // S1-3 & B2: On portrait viewports the floorplan fits cleanly to the window width (non-scrolling)
  // on the painted drawing desk; rooms always allow sideways movement whenever wider than the window!
  function computeTrackLayout(vpW, vpH) {
    if (isPortraitFloorplanView(vpW, vpH)) {
      return { scrollable: false, trackW: vpW, trackH: vpH };
    }
    const naturalW = Math.round(vpH * (IMG_W / IMG_H));
    if (naturalW > vpW + 2) {
      return { scrollable: true, trackW: naturalW, trackH: vpH };
    }
    return { scrollable: false, trackW: vpW, trackH: vpH };
  }

  function computePortraitFloorplanRects(vpW, vpH) {
    const PW = 756;
    const PH = 1344;
    const HOUSE_SPAN_W = 582;
    const HOUSE_SPAN_H = 420;
    const desiredHouseW = Math.min(
      Math.max(200, vpW - 24),
      Math.max(200, vpH - 136) * (HOUSE_SPAN_W / HOUSE_SPAN_H)
    );
    const scale = Math.max(vpW / PW, vpH / PH, desiredHouseW / HOUSE_SPAN_W);
    const dw = PW * scale;
    const dh = PH * scale;
    const dx = (vpW - dw) * 0.5;
    const dy = (vpH - dh) * 0.5;
    const houseDw = (768 / PW) * dw;
    const houseDh = (432 / PH) * dh;
    const houseDx = dx + (-6 / PW) * dw;
    const houseDy = dy + (456 / PH) * dh;
    return {
      bgDr: { dx, dy, dw, dh, scale },
      houseDr: { dx: houseDx, dy: houseDy, dw: houseDw, dh: houseDh, scale: houseDw / IMG_W },
    };
  }

  function computeCoverDrawRect(cw, ch) {
    const scale = Math.max(cw / IMG_W, ch / IMG_H);
    const dw = IMG_W * scale;
    const dh = IMG_H * scale;
    const dx = (cw - dw) * 0.5;
    // Keep a strip of floor in very wide Study windows.
    const dy = state.mode === 'room' && state.room === 'study'
      ? Math.min((ch - dh) * .5, ch - dh * .916) : (ch - dh) * .5;
    return { dx, dy, dw, dh, scale };
  }

  const state = {
    mode: 'room', // 'floorplan' | 'room' | 'station' | 'portal'
    room: 'study',
    hoveredId: null,
    focusedId: null,
    lastInputWasKeyboard: false,
    activeStationId: null,
    activePortalId: null,
    lastFocusedHotspotId: null,
    reducedMotion: motionQuery.matches,
    doorSwing: null,
    mountedView: null,
    overlayAbort: null,
    openSeq: 0,
    stationFullyOpaque: false,
    hotspotsDirty: true,
    needsInitialScroll: true,
    roomHasCustomPan: false,
    roomAnchorCenterFrac: null,
  };

  const studyDog = createStudyDog(hotspotLayer, state, sfx, openStation, getLabLang);

  // In-session navigation stack so UI Back/Escape pops browser history cleanly when possible
  // without ever throwing a direct-link visitor out of their tab!
  const navStack = [];
  let navIdx = 0;
  let suppressPopState = false;
  let pendingSubViewBackTarget = null;

  function syncLanguageSwitchHash() {
    if (!langSwitchEl) return;
    const base = getLabLang() === 'zh' ? '/' : '/zh/';
    const h = window.location.hash;
    langSwitchEl.setAttribute('href', h && h !== '#study' ? `${base}${h}` : base);
  }

  function normalizeHashEquiv(h) {
    if (!h || h === '#' || h === '#v7-stage') {
      return isPhoneDefaultToPlan() ? '#plan' : '#study';
    }
    return h;
  }

  function recordHistoryRoute(rt, { push = true } = {}) {
    const nextHash = formatRouteHash(rt);
    const curNorm = normalizeHashEquiv(window.location.hash);
    const nextNorm = normalizeHashEquiv(nextHash);
    const urlBase = getCanonicalLocalePath() + window.location.search;
    const defaultNorm = isPhoneDefaultToPlan() ? '#plan' : '#study';

    if (!push || curNorm === nextNorm) {
      const targetUrl = (nextNorm === defaultNorm && !window.location.hash) ? urlBase : `${urlBase}${nextHash}`;
      navStack[navIdx] = nextNorm;
      window.history.replaceState({ v7Idx: navIdx }, '', targetUrl);
      lastAppliedHash = window.location.hash || '';
    } else {
      navIdx++;
      navStack.length = navIdx;
      navStack[navIdx] = nextNorm;
      window.history.pushState({ v7Idx: navIdx }, '', `${urlBase}${nextHash}`);
      lastAppliedHash = window.location.hash || '';
    }
    syncLanguageSwitchHash();
  }

  window.addEventListener('pointerdown', () => {
    state.lastInputWasKeyboard = false;
  }, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' || e.key.startsWith('Arrow') || e.key === 'Enter' || e.key === ' ') {
      state.lastInputWasKeyboard = true;
    }
  }, { passive: true });

  motionQuery.addEventListener('change', (e) => {
    state.reducedMotion = e.matches;
    requestRender();
  });

  function getDoorDestUrl(door) {
    if (!door) return null;
    if (door.to === 'mountains') return '/assets/lab/v7/art/mountains-v7.webp';
    if (door.to === 'galaxy') return '/assets/lab/v7/art/galaxy-bg.webp';
    if (roomsById.has(door.to)) return roomsById.get(door.to).art;
    return null;
  }

  function preloadRoomDoorDestinations(roomId) {
    const rm = roomsById.get(roomId);
    if (!rm) return;
    for (const d of rm.doors) {
      const u = getDoorDestUrl(d);
      if (u) preloadImageAsset(u);
    }
  }

  function updateRoomTabsUI() {
    if (mapTokenBtn) {
      const inMap = state.mode === 'floorplan';
      mapTokenBtn.classList.toggle('is-active', inMap);
      mapTokenBtn.setAttribute('aria-pressed', inMap ? 'true' : 'false');
    }
  }

  function computeInitialLeftFrac(vpW, trackW, scrollable) {
    if (!scrollable || trackW <= vpW + 2) return 0;
    const visFrac = vpW / trackW;

    // Wide windows (visFrac >= 0.80, e.g. 1440x900, 1180x820):
    // both doors show wide wooden panel spans beside their handles so both door plates sit whole!
    if (visFrac >= 0.80) {
      const frac = state.mode === 'room' && (state.room === 'study' || state.room === 'studio')
        ? 0.54
        : 0.50;
      return clamp((1 - visFrac) * frac, 0, 1 - visFrac);
    }

    let leftFrac = (1 - visFrac) * 0.5;
    if (state.mode === 'floorplan') {
      leftFrac = visFrac >= 0.42 ? 0.13 : 0.152;
    } else if (visFrac >= 0.42) {
      // Sideways tablet & half-screen windows (e.g. 1024x768, 960x990, 768x1024):
      // frame main room objects + whole right door & panel sign (never splitting both doors across handles!).
      if (state.room === 'study') leftFrac = 0.940 - visFrac;
      else if (state.room === 'workshop') leftFrac = 0.945 - visFrac;
      else if (state.room === 'studio') leftFrac = 0.942 - visFrac;
    } else {
      // B2 Portrait phones (390x844, 390x664, 360x740, 360x640):
      // Main object stands whole (a little right of the middle), while the adjacent object
      // on the left (Study: oak filing cabinet; Workshop: end of workbench; Studio: plant / canvases) is cut by the left edge!
      if (state.room === 'study') {
        leftFrac = clamp(0.465, 0, 1 - visFrac);
      } else if (state.room === 'workshop') {
        leftFrac = clamp(0.574 - 0.58 * visFrac, 0, 1 - visFrac);
      } else if (state.room === 'studio') {
        leftFrac = clamp(0.584 - 0.58 * visFrac, 0, 1 - visFrac);
      }
    }
    return clamp(leftFrac, 0, 1 - visFrac);
  }

  function getRoomInteractiveSpan(roomId) {
    const room = roomsById.get(roomId);
    if (!room) return { minX0: 0.05, maxX1: 0.95 };
    let minX0 = 1;
    let maxX1 = 0;
    for (const st of data.stations) {
      if (st.room !== roomId || !st.box) continue;
      minX0 = Math.min(minX0, st.box.x);
      maxX1 = Math.max(maxX1, st.box.x + st.box.w);
    }
    for (const d of room.doors) {
      const x0 = d.leaf ? d.leaf.x0 : d.box.x;
      const x1 = d.leaf ? d.leaf.x1 : (d.box.x + d.box.w);
      minX0 = Math.min(minX0, x0);
      maxX1 = Math.max(maxX1, x1);
    }
    return minX0 < maxX1 ? { minX0, maxX1 } : { minX0: 0.05, maxX1: 0.95 };
  }

  function getRoomPanStops(roomId, vpW, trackW) {
    if (!(trackW > vpW + 2)) return [0];
    const visFrac = vpW / trackW;
    const maxLeft = Math.max(0, 1 - visFrac);
    const initLeft = computeInitialLeftFrac(vpW, trackW, true);
    const raw = [initLeft];

    if (roomId === 'study') {
      const leftEnd = clamp(visFrac < 0.30 ? 0.053 : 0.030, 0, maxLeft);
      raw.push(leftEnd);
      if (visFrac < 0.30) {
        raw.push(clamp(0.237, 0, maxLeft));
      } else if (visFrac < 0.52) {
        raw.push(clamp(0.188, 0, maxLeft));
      } else if (initLeft - leftEnd > visFrac * 0.85) {
        raw.push(clamp((leftEnd + initLeft) * 0.5, 0, maxLeft));
      }
      raw.push(clamp(Math.max(initLeft, 0.966 - visFrac), 0, maxLeft));
    } else if (roomId === 'workshop') {
      const leftEnd = clamp(0.045, 0, maxLeft);
      raw.push(leftEnd);
      if (initLeft - leftEnd > visFrac * 0.92) {
        raw.push(clamp((leftEnd + initLeft) * 0.5, 0, maxLeft));
      }
      if (visFrac < 0.30 && stationsById.has('workshop-games')) {
        raw.push(clamp(0.605, 0, maxLeft));
      }
      raw.push(clamp(Math.max(initLeft, 0.964 - visFrac), 0, maxLeft));
    } else if (roomId === 'studio') {
      const leftEnd = clamp(0.022, 0, maxLeft);
      raw.push(leftEnd);
      if (initLeft - leftEnd > visFrac * 0.92) {
        raw.push(clamp((leftEnd + initLeft) * 0.5, 0, maxLeft));
      }
      raw.push(clamp(Math.max(initLeft, 0.962 - visFrac), 0, maxLeft));
    }

    const sortedPx = raw
      .map((f) => Math.round(clamp(f * trackW, 0, trackW - vpW)))
      .sort((a, b) => a - b);
    const deduped = [];
    for (const px of sortedPx) {
      if (deduped.length === 0 || px - deduped[deduped.length - 1] >= 18) {
        deduped.push(px);
      }
    }
    return deduped.length > 0 ? deduped : [0];
  }

  let activePanTargetPx = null;
  let activePanTimer = 0;
  let programmaticScrollDepth = 0;
  let programmaticScrollRaf = 0;
  let lastViewportForScroll = { vpW: 0, vpH: 0 };

  function markProgrammaticScrollWindow() {
    programmaticScrollDepth++;
    if (programmaticScrollRaf) cancelAnimationFrame(programmaticScrollRaf);
    programmaticScrollRaf = requestAnimationFrame(() => {
      programmaticScrollRaf = requestAnimationFrame(() => {
        programmaticScrollRaf = 0;
        programmaticScrollDepth = 0;
      });
    });
  }

  function syncRoomPanButtons() {
    if (!roomPanLeftBtn || !roomPanRightBtn) return;
    if (state.mode !== 'room' || !scrollViewport || scrollViewport === stageEl || document.body.classList.contains('is-compact-text-mode')) {
      roomPanLeftBtn.hidden = true;
      roomPanRightBtn.hidden = true;
      return;
    }
    const { vpW, vpH } = getViewportSize();
    const { scrollable, trackW } = computeTrackLayout(vpW, vpH);
    const maxScroll = Math.max(0, trackW - vpW);
    const visFrac = trackW > 0 ? vpW / trackW : 1;
    if (!scrollable || maxScroll <= 6 || visFrac >= 0.80) {
      roomPanLeftBtn.hidden = true;
      roomPanRightBtn.hidden = true;
      return;
    }
    const sl = activePanTargetPx !== null ? activePanTargetPx : scrollViewport.scrollLeft;
    const visL = sl / trackW;
    const visR = (sl + vpW) / trackW;
    const { minX0, maxX1 } = getRoomInteractiveSpan(state.room);
    const hasMoreLeft = sl > 6 && minX0 < visL - 0.016;
    const hasMoreRight = sl < maxScroll - 6 && maxX1 > visR + 0.016;
    const activeEl = document.activeElement;
    const leftWasFocused = Boolean(activeEl && (activeEl === roomPanLeftBtn || roomPanLeftBtn.contains(activeEl)));
    const rightWasFocused = Boolean(activeEl && (activeEl === roomPanRightBtn || roomPanRightBtn.contains(activeEl)));
    roomPanLeftBtn.hidden = !hasMoreLeft;
    roomPanRightBtn.hidden = !hasMoreRight;
    if (!hasMoreLeft && leftWasFocused && hasMoreRight) {
      roomPanRightBtn.focus({ preventScroll: true });
    } else if (!hasMoreRight && rightWasFocused && hasMoreLeft) {
      roomPanLeftBtn.focus({ preventScroll: true });
    }
  }

  function stepRoomPan(dir) {
    if (state.mode !== 'room' || !scrollViewport || scrollViewport === stageEl) return;
    const { vpW, vpH } = getViewportSize();
    const { scrollable, trackW } = computeTrackLayout(vpW, vpH);
    if (!scrollable || trackW <= vpW + 2) return;
    const maxScroll = Math.max(0, trackW - vpW);
    yieldRoomView();
    const curPx = activePanTargetPx !== null ? activePanTargetPx : scrollViewport.scrollLeft;
    const stops = getRoomPanStops(state.room, vpW, trackW);
    let targetPx = null;
    if (dir < 0) {
      for (let i = stops.length - 1; i >= 0; i--) {
        if (stops[i] < curPx - 16) {
          targetPx = stops[i];
          break;
        }
      }
      if (targetPx === null) targetPx = 0;
    } else {
      for (let i = 0; i < stops.length; i++) {
        if (stops[i] > curPx + 16) {
          targetPx = stops[i];
          break;
        }
      }
      if (targetPx === null) targetPx = maxScroll;
    }
    targetPx = clamp(targetPx, 0, maxScroll);
    state.roomHasCustomPan = true;
    state.roomAnchorCenterFrac = clamp((targetPx + vpW * 0.5) / trackW, 0, 1);
    sfx.playSwitchSnap();
    if (activePanTimer) {
      clearTimeout(activePanTimer);
      activePanTimer = 0;
    }
    if (state.reducedMotion) {
      activePanTargetPx = null;
      markProgrammaticScrollWindow();
      scrollViewport.scrollLeft = targetPx;
      syncRoomPanButtons();
    } else {
      activePanTargetPx = targetPx;
      syncRoomPanButtons();
      scrollViewport.scrollTo({ left: targetPx, behavior: 'smooth' });
      activePanTimer = window.setTimeout(() => {
        activePanTargetPx = null;
        activePanTimer = 0;
        syncRoomPanButtons();
      }, 420);
    }
  }

  let defaultScrollRaf = 0;

  // The first layout may need a second frame after entering from the plan.
  // A visitor's pan or focus move takes precedence over that pending write.
  function yieldRoomView() {
    if (defaultScrollRaf) {
      cancelAnimationFrame(defaultScrollRaf);
      defaultScrollRaf = 0;
    }
    studyDog.yieldView();
  }

  function applyScrollForCurrentView(vpW, vpH, trackW, scrollable, { resetCustomPan = false } = {}) {
    if (resetCustomPan) {
      state.roomHasCustomPan = false;
      state.roomAnchorCenterFrac = null;
    }
    lastViewportForScroll = { vpW, vpH };
    markProgrammaticScrollWindow();
    activePanTargetPx = null;
    if (activePanTimer) {
      clearTimeout(activePanTimer);
      activePanTimer = 0;
    }
    if (defaultScrollRaf) {
      cancelAnimationFrame(defaultScrollRaf);
      defaultScrollRaf = 0;
    }
    if (!scrollViewport || scrollViewport === stageEl) return;
    if (!scrollable || trackW <= vpW + 2) {
      scrollViewport.scrollLeft = 0;
      syncRoomPanButtons();
      return;
    }
    const maxScroll = Math.max(0, trackW - vpW);
    const targetPx = (state.mode === 'room' && state.roomHasCustomPan && typeof state.roomAnchorCenterFrac === 'number')
      ? Math.round(clamp(state.roomAnchorCenterFrac * trackW - vpW * 0.5, 0, maxScroll))
      : Math.round(clamp(computeInitialLeftFrac(vpW, trackW, scrollable) * trackW, 0, maxScroll));
    void scrollViewport.offsetWidth;
    scrollViewport.scrollLeft = targetPx;
    syncRoomPanButtons();
    defaultScrollRaf = requestAnimationFrame(() => {
      defaultScrollRaf = 0;
      if (activePanTargetPx === null && scrollViewport) {
        markProgrammaticScrollWindow();
        scrollViewport.scrollLeft = targetPx;
        syncRoomPanButtons();
      }
    });
  }

  function enterFloorPlan({ pushHistory = true } = {}) {
    closeActiveOverlay(false);
    stageEl.classList.remove('is-focusing-object');
    state.hoveredId = null;
    state.focusedId = null;
    state.mode = 'floorplan';
    const { vpW, vpH } = getViewportSize();
    ensureFloorplanArt(vpW < vpH, true);
    updateRoomTabsUI();
    syncTrackAndHotspots(true, true);
    requestRender();
    if (pushHistory) {
      recordHistoryRoute({ kind: 'floorplan' }, { push: true });
    }
  }

  function enterRoom(roomId, { pushHistory = true, focusFirst = false } = {}) {
    if (!roomsById.has(roomId)) return;
    const roomChanged = state.room !== roomId || state.mode === 'floorplan';
    closeActiveOverlay(false);
    stageEl.classList.remove('is-focusing-object');
    state.hoveredId = null;
    state.focusedId = null;
    state.mode = 'room';
    state.room = roomId;
    ensureRoomArt(roomId, true);
    updateRoomTabsUI();
    syncTrackAndHotspots(true, roomChanged);
    requestRender();
    if (pushHistory) {
      recordHistoryRoute({ kind: 'room', room: roomId }, { push: true });
    }
    if (focusFirst && state.lastInputWasKeyboard) {
      requestAnimationFrame(() => {
        const allBtns = [...hotspotLayer.querySelectorAll('.v7-hotspot')];
        const visBtn = allBtns.find((el) => {
          const r = el.getBoundingClientRect();
          return r.left >= -2 && r.right <= (window.innerWidth || 1440) + 2;
        });
        (visBtn || allBtns[0])?.focus({ preventScroll: true });
      });
    }
  }

  async function activateDoor(door) {
    if (state.doorSwing) return;
    state.lastFocusedHotspotId = door.id;
    sfx.playDoorOpen(door.kind);

    let destUrl = null;
    if (door.to === 'mountains') destUrl = '/assets/lab/v7/art/mountains-v7.webp';
    else if (door.to === 'galaxy') destUrl = '/assets/lab/v7/art/galaxy-bg.webp';
    else if (roomsById.has(door.to)) {
      ensureRoomArt(door.to);
      destUrl = roomsById.get(door.to).art;
    }

    if (door.to === 'galaxy') {
      preloadImageAsset('/assets/lab/v7/art/galaxy-globe-tex.webp');
      preloadImageAsset('/assets/lab/v7/art/globe-stand.webp');
    }

    const finishDoor = () => {
      state.doorSwing = null;
      if (door.to === 'mountains' || door.to === 'galaxy') {
        openPortal(door.to, { pushHistory: true });
      } else {
        enterRoom(door.to, { pushHistory: true, focusFirst: true });
      }
    };

    if (state.reducedMotion || !door.leaf) {
      finishDoor();
      return;
    }

    const destImg = await preloadImageAsset(destUrl);
    if (state.mode !== 'room') return;

    state.doorSwing = {
      door,
      destImg,
      start: performance.now(),
      duration: 480,
      onDone: finishDoor,
    };
    requestRender();
  }

  function drawTexturedTri(img, u0, v0, u1, v1, u2, v2, x0, y0, x1, y1, x2, y2) {
    const du1 = u1 - u0;
    const dv1 = v1 - v0;
    const du2 = u2 - u0;
    const dv2 = v2 - v0;
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-5) return;

    const dx1 = x1 - x0;
    const dy1 = y1 - y0;
    const dx2 = x2 - x0;
    const dy2 = y2 - y0;

    const m11 = (dx1 * dv2 - dx2 * dv1) / det;
    const m12 = (dx2 * du1 - dx1 * du2) / det;
    const m21 = (dy1 * dv2 - dy2 * dv1) / det;
    const m22 = (dy2 * du1 - dy1 * du2) / det;
    const tx = x0 - m11 * u0 - m12 * v0;
    const ty = y0 - m21 * u0 - m22 * v0;

    const cx = (x0 + x1 + x2) / 3;
    const cy = (y0 + y1 + y2) / 3;
    const padPt = (px, py) => {
      const dx = px - cx;
      const dy = py - cy;
      return [
        px + (Math.abs(dx) < 1e-4 ? 0 : (dx > 0 ? 0.9 : -0.9)),
        py + (Math.abs(dy) < 1e-4 ? 0 : (dy > 0 ? 0.9 : -0.9)),
      ];
    };
    const [p0x, p0y] = padPt(x0, y0);
    const [p1x, p1y] = padPt(x1, y1);
    const [p2x, p2y] = padPt(x2, y2);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p0x, p0y);
    ctx.lineTo(p1x, p1y);
    ctx.lineTo(p2x, p2y);
    ctx.closePath();
    ctx.clip();
    ctx.transform(m11, m21, m12, m22, tx, ty);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  }

  function computeSwungDoorQuad(dr, lf, angleRad) {
    const ax0 = dr.dx + lf.x0 * dr.dw;
    const ax1 = dr.dx + lf.x1 * dr.dw;
    const ayTop0 = dr.dy + lf.yTop0 * dr.dh;
    const ayTop1 = dr.dy + lf.yTop1 * dr.dh;
    const ayBot0 = dr.dy + lf.yBot0 * dr.dh;
    const ayBot1 = dr.dy + lf.yBot1 * dr.dh;

    const hingeLeft = lf.hinge === 'left';
    const hx = hingeLeft ? ax0 : ax1;
    const hTop = hingeLeft ? ayTop0 : ayTop1;
    const hBot = hingeLeft ? ayBot0 : ayBot1;
    const fx0 = hingeLeft ? ax1 : ax0;
    const fTop0 = hingeLeft ? ayTop1 : ayTop0;
    const fBot0 = hingeLeft ? ayBot1 : ayBot0;

    const cosA = Math.cos(angleRad);
    const sinA = Math.sin(angleRad);
    const fx = hx + (fx0 - hx) * cosA;
    const yH = lerp(hTop, hBot, 0.42);
    const zGrow = 1 + 0.13 * sinA;
    const blend = clamp(sinA * 1.35, 0, 1);
    const fTop = lerp(fTop0, yH + (hTop - yH) * zGrow, blend);
    const fBot = lerp(fBot0, yH + (hBot - yH) * zGrow, blend);

    return {
      ax0, ax1, ayTop0, ayTop1, ayBot0, ayBot1,
      hingeLeft, hx, hTop, hBot, fx0, fTop0, fBot0, fx, fTop, fBot, cosA, sinA,
    };
  }

  function renderHeavyWoodenDoor(roomImg, dr, door, destImg, angleRad) {
    const lf = door.leaf;
    if (!lf || angleRad < 0.004) return;
    const sprite = getDoorLeafSprite(roomImg, door);
    const q = computeSwungDoorQuad(dr, lf, angleRad);
    const archScreenPad = lf.arched ? (q.ayBot0 - q.ayTop0) * 0.14 : 0;
    const openMinY = Math.min(q.ayTop0, q.ayTop1) - archScreenPad;
    const openMaxY = Math.max(q.ayBot0, q.ayBot1);
    const openW = Math.max(12, q.ax1 - q.ax0);
    const openH = Math.max(24, openMaxY - openMinY);

    const gapLeft = q.hingeLeft ? Math.min(q.ax1, q.fx - 2) : q.ax0;
    const gapRight = q.hingeLeft ? q.ax1 : Math.max(q.ax0, q.fx + 2);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(q.ax0, q.ayTop0);
    if (lf.arched) {
      ctx.quadraticCurveTo((q.ax0 + q.ax1) * 0.5, Math.min(q.ayTop0, q.ayTop1) - archScreenPad * 1.15, q.ax1, q.ayTop1);
    } else {
      ctx.lineTo(q.ax1, q.ayTop1);
    }
    ctx.lineTo(q.ax1, q.ayBot1);
    ctx.lineTo(q.ax0, q.ayBot0);
    ctx.closePath();
    ctx.clip();

    ctx.beginPath();
    ctx.rect(gapLeft - 1, openMinY - 4, Math.max(1, gapRight - gapLeft + 2), openH + 8);
    ctx.clip();

    ctx.fillStyle = '#1b1008';
    ctx.fillRect(q.ax0 - 2, openMinY - 2, openW + 4, openH + 4);

    const jambW = clamp(openW * 0.11, 6, 15);
    const lintelH = clamp(openW * 0.075, 4, 10);
    const innerX0 = q.hingeLeft ? q.ax0 : q.ax0 + jambW;
    const innerW = Math.max(6, openW - jambW);
    const innerY0 = openMinY + lintelH;
    const innerH = Math.max(16, openH - lintelH);

    const resolvedDest = destImg || loadedImageObjects.get(getDoorDestUrl(door)) || null;
    if (resolvedDest) {
      const iw = resolvedDest.naturalWidth || 1280;
      const ih = resolvedDest.naturalHeight || 720;
      const crop = { x: 0.28, y: 0.20, w: 0.36, h: 0.62 };
      const sx = iw * crop.x;
      const sy = ih * crop.y;
      const sw = iw * crop.w;
      const sh = ih * crop.h;
      const cover = Math.max(innerW / sw, innerH / sh) * 1.06;
      const bw = sw * cover;
      const bh = sh * cover;
      ctx.drawImage(resolvedDest, sx, sy, sw, sh, innerX0 + (innerW - bw) * 0.5, innerY0 + (innerH - bh) * 0.48, bw, bh);
    }
    ctx.restore();

    if (Math.abs(q.fx - q.hx) >= 1.5) {
      const leftX = q.hingeLeft ? q.hx : q.fx;
      const rightX = q.hingeLeft ? q.fx : q.hx;
      const leftTop = q.hingeLeft ? q.hTop : q.fTop;
      const rightTop = q.hingeLeft ? q.fTop : q.hTop;
      const leftBot = q.hingeLeft ? q.hBot : q.fBot;
      const rightBot = q.hingeLeft ? q.fBot : q.hBot;
      const doorArchPad = lf.arched ? ((leftBot - leftTop) * 0.14) : 0;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(leftX, leftTop);
      if (lf.arched) {
        ctx.quadraticCurveTo((leftX + rightX) * 0.5, Math.min(leftTop, rightTop) - doorArchPad * 1.15, rightX, rightTop);
      } else {
        ctx.lineTo(rightX, rightTop);
      }
      ctx.lineTo(rightX, rightBot);
      ctx.lineTo(leftX, leftBot);
      ctx.closePath();
      ctx.clip();

      const NX = 8;
      const NY = 6;
      const srcTopL = sprite.lyTop0 - (lf.arched ? sprite.archPad : 0);
      const srcTopR = sprite.lyTop1 - (lf.arched ? sprite.archPad : 0);
      const dstTopL = leftTop - doorArchPad;
      const dstTopR = rightTop - doorArchPad;

      for (let ix = 0; ix < NX; ix++) {
        const ax = ix / NX;
        const bx = (ix + 1) / NX;
        const uL = ax * sprite.cw;
        const uR = bx * sprite.cw;
        const sTL = lerp(srcTopL, srcTopR, ax);
        const sTR = lerp(srcTopL, srcTopR, bx);
        const sBL = lerp(sprite.lyBot0, sprite.lyBot1, ax);
        const sBR = lerp(sprite.lyBot0, sprite.lyBot1, bx);
        const dXL = lerp(leftX, rightX, ax);
        const dXR = lerp(leftX, rightX, bx);
        const dTL = lerp(dstTopL, dstTopR, ax);
        const dTR = lerp(dstTopL, dstTopR, bx);
        const dBL = lerp(leftBot, rightBot, ax);
        const dBR = lerp(leftBot, rightBot, bx);
        for (let iy = 0; iy < NY; iy++) {
          const ay = iy / NY;
          const by = (iy + 1) / NY;
          drawTexturedTri(sprite.canvas, uL, lerp(sTL, sBL, ay), uR, lerp(sTR, sBR, ay), uR, lerp(sTR, sBR, by), dXL, lerp(dTL, dBL, ay), dXR, lerp(dTR, dBR, ay), dXR, lerp(dTR, dBR, by));
          drawTexturedTri(sprite.canvas, uL, lerp(sTL, sBL, ay), uR, lerp(sTR, sBR, by), uL, lerp(sTL, sBL, by), dXL, lerp(dTL, dBL, ay), dXR, lerp(dTR, dBR, by), dXL, lerp(dTL, dBL, by));
        }
      }
      ctx.restore();
    }
  }

  function drawIsometricHingedDoor(roomImg, dr, door, destImg, progress) {
    const lf = door.leaf;
    if (!lf) return;
    const swingEase = 1 - Math.pow(1 - Math.min(1, progress * 1.12), 2.5);
    const maxAngle = lf.maxAngle || 1.18;
    renderHeavyWoodenDoor(roomImg, dr, door, destImg, swingEase * maxAngle);
  }

  function getHotspotScreenRect(box, dr) {
    const rawW = box.w * dr.dw;
    const rawH = box.h * dr.dh;
    const cx = dr.dx + (box.x + box.w * 0.5) * dr.dw;
    const cy = dr.dy + (box.y + box.h * 0.5) * dr.dh;
    const lw = Math.max(44, rawW);
    const lh = Math.max(44, rawH);
    return { x: cx - lw * 0.5, y: cy - lh * 0.5, w: lw, h: lh, cx, cy };
  }

  function hashSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function traceOrganicPlatePath(g, x, y, w, h, r, seedNum) {
    const rr = Math.min(r, w * 0.45, h * 0.45);
    const wob = (k) => Math.sin(seedNum * 0.017 + k * 2.399) * 0.36;
    g.beginPath();
    g.moveTo(x + rr, y + wob(1));
    g.quadraticCurveTo(x + w * 0.5, y + wob(2), x + w - rr, y + wob(3));
    g.quadraticCurveTo(x + w + wob(4) * 0.5, y, x + w + wob(4), y + rr);
    g.lineTo(x + w + wob(5), y + h - rr);
    g.quadraticCurveTo(x + w, y + h + wob(6) * 0.5, x + w - rr, y + h + wob(6));
    g.quadraticCurveTo(x + w * 0.5, y + h + wob(7), x + rr, y + h + wob(8));
    g.quadraticCurveTo(x + wob(9) * 0.5, y + h, x + wob(9), y + h - rr);
    g.lineTo(x + wob(10), y + rr);
    g.quadraticCurveTo(x, y + wob(1) * 0.5, x + rr, y + wob(1));
    g.closePath();
  }

  function drawSinglePhysicalPlate(plate, dr, isZh, visRange = null) {
    if (!plate?.text) return;
    const label = (plate.text[isZh ? 'zh' : 'en'] || '').trim();
    if (!label) return;

    const { vpW } = getViewportSize();
    const angleRad = ((plate.angle || 0) * Math.PI) / 180;
    const mat = plate.material || 'brass';
    const seed = hashSeed(`${plate.text.en}:${mat}`);
    const fontFamily = '"Newsreader", Georgia, "Songti SC", "STSong", serif';
    const sx = typeof plate.scaleX === 'number' && plate.scaleX > 0 ? plate.scaleX : 1;

    // Keep room brass plates delicate and identical to 5635aee (11.2-13.6px) across phones, tablets,
    // half-screens, and 1440x900, while scaling up naturally on 1920/2560 large screens (C2).
    const isCompact = Boolean(plate.compact);
    const wideScale = Math.min(dr.scale, Math.max(1.14, (vpW / IMG_W) * 1.07));
    const minPlateFont = dr.scale < 0.78 ? 10.0 : 11.2;
    const rawPlateFont = isCompact ? (10.7 * wideScale) : (11.4 * wideScale);
    const baseFontPx = mat === 'wall-plaque'
      ? clamp(12.2 * dr.scale, 11.8, 22.0)
      : clamp(rawPlateFont, minPlateFont, isCompact ? 17.6 : 18.8);

    ctx.save();
    ctx.font = `700 ${baseFontPx.toFixed(1)}px ${fontFamily}`;
    const textW = ctx.measureText(label).width;
    const screwOff = mat === 'wall-plaque' ? 5.8 : (isCompact ? 3.3 : 5.0);
    const screwReserve = (screwOff + 1.4) * 2;
    const minOuterW = mat === 'wall-plaque' ? 58 : (isCompact ? 42 : 52);
    const padAdd = mat === 'wall-plaque' ? 27 : (isCompact ? 12.5 : 23);
    const w = Math.max(minOuterW, textW + padAdd, Math.ceil(textW / 0.88 + screwReserve));
    // Only scale plates down slightly on ultra-short sideways phone viewports (dr.scale < 0.78, e.g. 844x390)
    const fitScale = (mat !== 'wall-plaque' && dr.scale < 0.78) ? clamp(dr.scale / 0.78, 0.85, 1) : 1;
    const effSx = sx * fitScale;
    const effSy = fitScale;
    const outerScreenW = w * effSx;

    let effX = plate.x;
    if (Array.isArray(plate.panelSpan) && visRange && dr.dw > 0) {
      const [p0, p1] = plate.panelSpan;
      const [visL, visR] = visRange;
      const halfFrac = (outerScreenW * 0.5 + 3) / dr.dw;
      const visPanelL = Math.max(p0, visL);
      const visPanelR = Math.min(p1, visR);
      if (
        (effX - halfFrac < visL || effX + halfFrac > visR) &&
        visPanelR - visPanelL >= halfFrac * 2
      ) {
        effX = clamp((visPanelL + visPanelR) * 0.5, visPanelL + halfFrac, visPanelR - halfFrac);
      }
    }

    const px = dr.dx + effX * dr.dw;
    const py = dr.dy + plate.y * dr.dh;

    if (typeof plate.skewY === 'number' && plate.skewY !== 0) {
      ctx.translate(px, py);
      ctx.transform(effSx, plate.skewY * effSx, 0, effSy, 0, 0);
    } else {
      ctx.translate(px, py);
      if (effSx !== 1 || effSy !== 1) ctx.scale(effSx, effSy);
      if (angleRad) ctx.rotate(angleRad);
    }

    if (Array.isArray(window.__v7PlateMetrics)) {
      const innerClearW = w - screwReserve;
      window.__v7PlateMetrics.push({
        label,
        mat,
        fontPx: baseFontPx * fitScale,
        baseFontPx,
        fitScale,
        textW,
        plateInnerW: innerClearW,
        outerW: outerScreenW,
        cx: px,
        cy: py,
      });
    }
    const h = Math.round(baseFontPx + (mat === 'wall-plaque' ? 9 : (isCompact ? 6.8 : 8.0)));
    const x0 = -w * 0.5;
    const y0 = -h * 0.5;

    ctx.save();
    ctx.fillStyle = 'rgba(34, 19, 7, 0.19)';
    traceOrganicPlatePath(ctx, x0 + 1.8, y0 + 2.7, w, h, 2.4, seed);
    ctx.fill();
    ctx.fillStyle = 'rgba(30, 16, 6, 0.30)';
    traceOrganicPlatePath(ctx, x0 + 0.8, y0 + 1.4, w, h, 2.4, seed);
    ctx.fill();
    ctx.restore();

    ctx.save();
    traceOrganicPlatePath(ctx, x0, y0, w, h, 2.3, seed);
    ctx.clip();

    if (mat === 'wall-plaque') {
      const wg = ctx.createLinearGradient(x0, y0, x0 + w * 0.8, y0 + h);
      wg.addColorStop(0, '#efe1c2');
      wg.addColorStop(0.55, '#d9c093');
      wg.addColorStop(1, '#bfa06d');
      ctx.fillStyle = wg;
      ctx.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
    } else if (mat === 'enamel') {
      const eg = ctx.createLinearGradient(x0, y0, x0 + w * 0.5, y0 + h);
      eg.addColorStop(0, '#eee2c8');
      eg.addColorStop(0.6, '#dac7a2');
      eg.addColorStop(1, '#c2ab82');
      ctx.fillStyle = eg;
      ctx.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
    } else {
      const sunShift = ((seed % 7) - 3) * 0.04;
      const bg = ctx.createLinearGradient(x0 + w * (0.15 + sunShift), y0, x0 + w * 0.85, y0 + h);
      bg.addColorStop(0, '#d8b772');
      bg.addColorStop(0.45, '#ba934d');
      bg.addColorStop(0.82, '#9c7536');
      bg.addColorStop(1, '#846029');
      ctx.fillStyle = bg;
      ctx.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);

      const sheenX = x0 + w * (0.28 + ((seed % 5) * 0.06));
      const sheen = ctx.createRadialGradient(sheenX, y0 + h * 0.30, 1, sheenX, y0 + h * 0.35, w * 0.46);
      sheen.addColorStop(0, 'rgba(248, 226, 168, 0.38)');
      sheen.addColorStop(1, 'rgba(248, 226, 168, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
    }

    for (let k = 0; k < 4; k++) {
      const bx = k % 2 === 0 ? x0 + ((seed >> k) % 7) : x0 + w - ((seed >> (k + 2)) % 8);
      const by = k < 2 ? y0 + h - 2 : y0 + 2;
      const pr = 7 + ((seed >> (k * 3)) % 6);
      const pat = ctx.createRadialGradient(bx, by, 0.5, bx, by, pr);
      pat.addColorStop(0, 'rgba(78, 51, 22, 0.26)');
      pat.addColorStop(1, 'rgba(78, 51, 22, 0)');
      ctx.fillStyle = pat;
      ctx.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
    }

    ctx.strokeStyle = 'rgba(252, 239, 204, 0.40)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x0 + 2.5, y0 + 1.4);
    ctx.lineTo(x0 + w - 3.5, y0 + 1.4);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(64, 40, 18, 0.34)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(x0 + 2.0, y0 + h - 1.3);
    ctx.lineTo(x0 + w - 2.0, y0 + h - 1.3);
    ctx.stroke();

    if (mat === 'enamel' || mat === 'wall-plaque') {
      ctx.strokeStyle = mat === 'enamel' ? 'rgba(54, 70, 50, 0.46)' : 'rgba(104, 72, 38, 0.42)';
      ctx.lineWidth = 0.75;
      traceOrganicPlatePath(ctx, x0 + 2.3, y0 + 2.3, w - 4.6, h - 4.6, 1.4, seed + 7);
      ctx.stroke();
    }
    ctx.restore();

    ctx.lineWidth = 1.15;
    ctx.strokeStyle = '#3b2514';
    traceOrganicPlatePath(ctx, x0, y0, w, h, 2.3, seed);
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 - 2, y0 + h * 0.35, w + 4, h * 0.8);
    ctx.clip();
    ctx.lineWidth = 1.35;
    ctx.strokeStyle = '#24150a';
    traceOrganicPlatePath(ctx, x0, y0, w, h, 2.3, seed);
    ctx.stroke();
    ctx.restore();

    [-w * 0.5 + screwOff, w * 0.5 - screwOff].forEach((rx, idx) => {
      ctx.beginPath();
      ctx.arc(rx, 0, 1.45, 0, Math.PI * 2);
      ctx.fillStyle = mat === 'brass' ? '#6c4c24' : '#584126';
      ctx.fill();
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = '#27170b';
      ctx.stroke();

      const slotAng = ((seed % 11) * 0.22) + idx * 0.95;
      ctx.beginPath();
      ctx.moveTo(rx - Math.cos(slotAng) * 1.1, -Math.sin(slotAng) * 1.1);
      ctx.lineTo(rx + Math.cos(slotAng) * 1.1, Math.sin(slotAng) * 1.1);
      ctx.strokeStyle = '#231409';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    });

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(248, 228, 178, 0.34)';
    ctx.fillText(label, 0.4, 1.0);
    ctx.fillStyle = mat === 'enamel' ? '#232a20' : '#24150a';
    ctx.fillText(label, 0, 0.5);

    ctx.restore();
  }

  function drawPhysicalRoomPlates(dr, isFloorplan) {
    window.__v7PlateMetrics = [];
    const isZh = getLabLang() === 'zh';
    if (isFloorplan) {
      for (const r of data.rooms) {
        if (r.floorplanPlate) {
          drawSinglePhysicalPlate(r.floorplanPlate, dr, isZh, null);
        }
      }
      return;
    }

    const { vpW, vpH } = getViewportSize();
    const { scrollable, trackW } = computeTrackLayout(vpW, vpH);
    const visFrac = trackW > 0 ? Math.min(1, vpW / trackW) : 1;
    const initL = computeInitialLeftFrac(vpW, trackW, scrollable);
    const visRange = [initL, Math.min(1, initL + visFrac)];

    const room = roomsById.get(state.room);
    if (!room) return;
    for (const d of room.doors) {
      if (d.plate && (!state.doorSwing || state.doorSwing.door.id !== d.id)) {
        drawSinglePhysicalPlate(d.plate, dr, isZh, visRange);
      }
    }
  }

  function drawInPlaceActiveLight(dr, isFloorplan) {
    const activeId = state.hoveredId || state.focusedId;
    if (!activeId) return;

    let targetBox = null;
    if (isFloorplan) {
      const wing = roomsById.get(activeId);
      if (wing) targetBox = wing.floorplanBox;
    } else {
      const room = roomsById.get(state.room);
      const st = stationsById.get(activeId);
      if (st && st.room === state.room) {
        targetBox = st.box;
      } else if (room) {
        const d = room.doors.find((x) => x.id === activeId);
        if (d) targetBox = d.box;
      }
    }
    if (!targetBox) return;

    const hr = getHotspotScreenRect(targetBox, dr);
    ctx.save();
    ctx.beginPath();
    ctx.rect(hr.x, hr.y, hr.w, hr.h);
    ctx.clip();

    ctx.globalCompositeOperation = 'screen';
    const r = Math.max(hr.w, hr.h) * 0.62;
    const glow = ctx.createRadialGradient(hr.cx, hr.cy, 3, hr.cx, hr.cy, r);
    glow.addColorStop(0, 'rgba(255, 242, 188, 0.28)');
    glow.addColorStop(0.55, 'rgba(255, 222, 134, 0.14)');
    glow.addColorStop(1, 'rgba(255, 222, 134, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(hr.x, hr.y, hr.w, hr.h);
    ctx.restore();
  }

  function handleSubViewBackViaHistory(targetTocRoute) {
    const expectedView = targetTocRoute?.view === 'games'
      ? 'games'
      : (targetTocRoute?.view === 'journal' ? 'journal' : 'desk');
    const re = expectedView === 'games'
      ? /^#games$/
      : expectedView === 'journal'
        ? /^#journal(\/p\/\d+|\?line=.*)?$/
        : /^#desk(\/p\/\d+|\?line=.*)?$/;
    if (navIdx > 0 && re.test(navStack[navIdx - 1] || '')) {
      pendingSubViewBackTarget = targetTocRoute;
      window.history.back();
      return true;
    }
    return false;
  }

  async function openStation(stationId, { pushHistory = true, initialRoute = null } = {}) {
    const station = stationsById.get(stationId);
    if (!station || station.href) return;

    if (station.room && roomsById.has(station.room) && state.room !== station.room) {
      state.room = station.room;
    }

    closeActiveOverlay(false);

    const seq = ++state.openSeq;
    const abortCtrl = new AbortController();
    state.overlayAbort = abortCtrl;

    state.lastFocusedHotspotId = stationId;
    state.hoveredId = null;
    state.mode = 'station';
    state.activeStationId = stationId;
    state.stationFullyOpaque = false;
    stageEl.classList.add('is-focusing-object');
    syncTrackAndHotspots(true, false);
    requestRender();

    if (pushHistory) {
      const routePayload = initialRoute || { kind: 'station', stationId, view: STATION_TO_VIEW[stationId] };
      recordHistoryRoute(routePayload, { push: true });
    }

    const ratio = window.innerWidth / Math.max(1, window.innerHeight);
    const isPhonePort = window.innerHeight >= 521 && ratio <= 0.72;
    const isSquareWin = window.innerHeight >= 521 && ratio > 0.72 && ratio <= 1.15;
    const primaryArt = (isPhonePort && station.artPortrait)
      ? station.artPortrait
      : (isSquareWin && station.artSquare)
        ? station.artSquare
        : station.art;
    let altArt = (isPhonePort && station.artAltPortrait)
      ? station.artAltPortrait
      : (isSquareWin && station.artAltSquare)
        ? station.artAltSquare
        : station.artAlt;
    if (isPhonePort && station.id === 'studio-portfolio' && initialRoute?.seriesId && initialRoute?.workId && station.artAltPortraitMid) {
      const ser = (data.pictureWorks?.series || []).find((s) => s.id === initialRoute.seriesId);
      const wk = ser?.works?.find((w) => w.id === initialRoute.workId);
      if (wk && (wk.width / Math.max(1, wk.height)) > 1.15) {
        altArt = station.artAltPortraitMid;
      }
    }
    // B3: Papers loads ONLY the open drawer's painting first; Works loads easel painting first when opening a work directly!
    const wantAltFirst = (
      (station.id === 'study-papers-cabinet' && initialRoute?.drawer === 'working')
      || (station.id === 'studio-portfolio' && Boolean(initialRoute?.workId))
    ) && Boolean(altArt);
    const preloads = [preloadImageAsset(wantAltFirst ? altArt : primaryArt)];
    if (station.id === 'studio-portfolio' && initialRoute?.workId && station.labelArt) {
      preloads.push(preloadImageAsset(station.labelArt));
    }
    if (station.id === 'workshop-games') {
      const litArt = (isPhonePort && station.artPortraitLit)
        ? station.artPortraitLit
        : (isSquareWin && station.artSquareLit)
          ? station.artSquareLit
          : station.artLit;
      if (litArt) preloads.push(preloadImageAsset(litArt));
      if (station.cartridgeArt) preloads.push(preloadImageAsset(station.cartridgeArt));
      const langKey = getLabLang() === 'zh' ? 'zh' : 'en';
      for (const gm of (data.games || [])) {
        if (gm.labelArt?.[langKey]) preloads.push(preloadImageAsset(gm.labelArt[langKey]));
        if (initialRoute?.slug === gm.slug && gm.screenArt) {
          preloads.push(preloadImageAsset(gm.screenArt));
        }
      }
    }
    const modPromise = (station.room === 'study' || station.room === 'workshop')
      ? import('./stations-study-workshop.js')
      : import('./stations-studio-factory.js');

    const [, mod] = await Promise.all([Promise.all(preloads), modPromise]);
    if (abortCtrl.signal.aborted || state.openSeq !== seq || state.mode !== 'station') return;

    closeupStage.classList.remove('is-closing');
    closeupMount.innerHTML = '';
    closeupStage.hidden = false;
    closeupStage.classList.add('is-open');
    state.stationFullyOpaque = true;
    markSharpReady(() => {
      if (station.room) ensureRoomArt(station.room, false);
    });

    const commonOpts = {
      station,
      data,
      getLang: getLabLang,
      sfx,
      signal: abortCtrl.signal,
      reducedMotion: state.reducedMotion,
      initialRoute,
      onRouteChange: (subRoute, { push = true } = {}) => {
        if (!suppressPopState) {
          recordHistoryRoute({ kind: 'station', stationId, ...subRoute }, { push });
        }
      },
      onStepBackSubView: handleSubViewBackViaHistory,
      onExit: () => stepBackToRoom({ viaUi: true }),
    };

    if (station.room === 'study' || station.room === 'workshop') {
      state.mountedView = mod.mountStudyOrWorkshopStation(closeupMount, commonOpts);
    } else {
      state.mountedView = mod.mountStudioOrFactoryStation(closeupMount, commonOpts);
    }

    if (!initialRoute?.lineSlug) {
      const targetFocus = station.id === 'workshop-games'
        ? (closeupMount.querySelector(initialRoute?.slug ? '#v7-games-play-link' : '.v7-games-cartridge-btn')
            || closeupMount.querySelector('#v7-station-back'))
        : closeupMount.querySelector('button:not(#v7-station-back), [href], input, [tabindex="0"], #v7-station-back');
      targetFocus?.focus({ preventScroll: true });
    }
  }

  async function openPortal(portalId, { pushHistory = true, initialRoute = null } = {}) {
    const parentRoom = PORTAL_TO_ROOM[portalId];
    if (parentRoom && state.room !== parentRoom) {
      state.room = parentRoom;
    }

    closeActiveOverlay(false);

    const seq = ++state.openSeq;
    const abortCtrl = new AbortController();
    state.overlayAbort = abortCtrl;

    state.hoveredId = null;
    state.mode = 'portal';
    state.activePortalId = portalId;
    state.lastFocusedHotspotId = portalId === 'mountains' ? 'door-mountains' : 'door-galaxy';
    state.stationFullyOpaque = false;
    stageEl.classList.add('is-focusing-object');
    syncTrackAndHotspots(true, false);

    if (pushHistory) {
      const routePayload = initialRoute || { kind: 'portal', portalId, view: portalId === 'mountains' ? 'sport' : 'places' };
      recordHistoryRoute(routePayload, { push: true });
    }

    if (portalId === 'mountains') {
      const isPhonePort = window.innerHeight >= 521 && (window.innerWidth / Math.max(1, window.innerHeight)) <= 0.72;
      const [, mod] = await Promise.all([
        preloadImageAsset(isPhonePort ? '/assets/lab/v7/art/mountains-v7-portrait.webp' : '/assets/lab/v7/art/mountains-v7.webp'),
        import('./mountain-portal.js'),
      ]);
      if (abortCtrl.signal.aborted || state.openSeq !== seq) return;
      closeupStage.classList.remove('is-closing');
      closeupStage.hidden = false;
      closeupStage.classList.add('is-open');
      state.mountedView = mod.mountMountainPortal(closeupMount, {
        data,
        getLang: getLabLang,
        sfx,
        signal: abortCtrl.signal,
        reducedMotion: state.reducedMotion,
        initialRoute,
        onRouteChange: (subRoute, { push = true } = {}) => {
          if (!suppressPopState) {
            recordHistoryRoute({ kind: 'portal', portalId, ...subRoute }, { push });
          }
        },
        onExit: () => stepBackToRoom({ viaUi: true }),
      });
    } else if (portalId === 'galaxy') {
      const mod = await import('./globe-portal.js');
      if (abortCtrl.signal.aborted || state.openSeq !== seq) return;
      closeupStage.classList.remove('is-closing');
      closeupStage.hidden = false;
      closeupStage.classList.add('is-open');
      state.mountedView = await mod.mountGalaxyGlobePortal(closeupMount, {
        data,
        getLang: getLabLang,
        sfx,
        signal: abortCtrl.signal,
        reducedMotion: state.reducedMotion,
        initialRoute,
        onRouteChange: (subRoute, { push = true } = {}) => {
          if (!suppressPopState) {
            recordHistoryRoute({ kind: 'portal', portalId, ...subRoute }, { push });
          }
        },
        onExit: () => stepBackToRoom({ viaUi: true }),
      });
    }

    if (abortCtrl.signal.aborted || state.openSeq !== seq) return;
    state.stationFullyOpaque = true;
    markSharpReady(() => {
      if (parentRoom) ensureRoomArt(parentRoom, false);
    });
    closeupMount.querySelector('button:not(#v7-mountain-back):not(#v7-galaxy-back), [tabindex="0"], button')?.focus({ preventScroll: true });
  }

  function closeActiveOverlay(restoreFocus = true) {
    state.openSeq++;
    state.stationFullyOpaque = false;
    if (state.overlayAbort) {
      state.overlayAbort.abort();
      state.overlayAbort = null;
    }
    if (state.mountedView) {
      state.mountedView.destroy?.();
      state.mountedView = null;
    }
    state.activeStationId = null;
    state.activePortalId = null;

    closeupStage.classList.remove('is-open', 'is-closing');
    closeupStage.hidden = true;
    closeupMount.innerHTML = '';

    if (restoreFocus && state.lastFocusedHotspotId) {
      const focusId = state.lastFocusedHotspotId;
      requestAnimationFrame(() => {
        hotspotLayer.querySelector(`[data-hotspot-id="${focusId}"]`)?.focus({ preventScroll: true });
      });
    } else if (state.focusedId) {
      state.focusedId = null;
    }
  }

  function stepBackToRoom({ viaUi = false, pushHistory = true } = {}) {
    if (viaUi && navIdx > 0) {
      const prevNorm = navStack[navIdx - 1];
      const expectedRoomNorm = normalizeHashEquiv(formatRouteHash({ kind: 'room', room: state.room }));
      if (prevNorm === expectedRoomNorm) {
        window.history.back();
        return;
      }
    }
    stageEl.classList.remove('is-focusing-object');
    closeActiveOverlay(true);
    state.mode = 'room';
    ensureRoomArt(state.room, true);
    updateRoomTabsUI();
    const { vpW, vpH } = getViewportSize();
    const sizeChangedWhileOverlay = vpW !== lastViewportForScroll.vpW || vpH !== lastViewportForScroll.vpH;
    syncTrackAndHotspots(true, false, { preserveScrollOnResize: sizeChangedWhileOverlay });
    requestRender();
    if (pushHistory) {
      recordHistoryRoute({ kind: 'room', room: state.room }, { push: true });
    }
  }

  const personalJournalSlugSet = new Set((data.personalJournal?.items || []).map((it) => it.slug));

  let lastAppliedHash = null;
  function applyLocationRoute({ isInitial = false, force = false } = {}) {
    syncLanguageSwitchHash();
    const { showText } = syncCompactTextMode();
    if (showText) {
      if (isInitial) {
        navIdx = 0;
        navStack.length = 0;
        navStack[0] = normalizeHashEquiv(window.location.hash);
      }
      return;
    }
    const curHash = window.location.hash || '';
    if (!isInitial && !force && curHash === lastAppliedHash && !pendingSubViewBackTarget) {
      return;
    }
    lastAppliedHash = curHash;
    let parsed = parseRouteHash(curHash);
    if (parsed.kind === 'directory') return;

    // If a conditional station (such as #works when no series exist yet) is absent, land quietly in its room
    if (parsed.kind === 'station' && !stationsById.has(parsed.stationId)) {
      parsed = { kind: 'room', room: parsed.view === 'works' ? 'studio' : 'study' };
    }

    // Legacy #wishes / #game links still work and open the Games corner under canonical #games
    if (parsed.kind === 'station' && parsed.view === 'games' && parsed.legacyAlias) {
      const canonicalHash = formatRouteHash(parsed);
      lastAppliedHash = canonicalHash;
      window.history.replaceState(window.history.state, '', getCanonicalLocalePath() + window.location.search + canonicalHash);
      syncLanguageSwitchHash();
    }
    if (parsed.kind === 'station' && parsed.view === 'desk') {
      const candidateSlug = parsed.slug || parsed.lineSlug || null;
      if (candidateSlug && personalJournalSlugSet.has(candidateSlug)) {
        parsed = {
          kind: 'station',
          view: 'journal',
          stationId: VIEW_TO_STATION.journal,
          slug: candidateSlug,
          leaf: parsed.leaf || 1,
        };
        const redirectedHash = formatRouteHash(parsed);
        lastAppliedHash = redirectedHash;
        window.history.replaceState(window.history.state, '', getCanonicalLocalePath() + window.location.search + redirectedHash);
      }
    }

    if (pendingSubViewBackTarget && parsed.kind === 'station' && (parsed.view === 'desk' || parsed.view === 'journal') && !parsed.slug) {
      parsed.lineSlug = parsed.lineSlug || pendingSubViewBackTarget.lineSlug || null;
    }
    pendingSubViewBackTarget = null;

    suppressPopState = true;
    try {
      if (parsed.kind === 'floorplan') {
        enterFloorPlan({ pushHistory: false });
      } else if (parsed.kind === 'room') {
        if ((state.mode === 'station' || state.mode === 'portal') && state.room === parsed.room) {
          stepBackToRoom({ viaUi: false, pushHistory: false });
        } else {
          enterRoom(parsed.room, { pushHistory: false });
        }
      } else if (parsed.kind === 'station') {
        if (state.mode === 'station' && state.activeStationId === parsed.stationId && state.mountedView?.applyRoute) {
          state.mountedView.applyRoute(parsed);
        } else {
          openStation(parsed.stationId, { pushHistory: false, initialRoute: parsed });
        }
      } else if (parsed.kind === 'portal') {
        if (state.mode === 'portal' && state.activePortalId === parsed.portalId && state.mountedView?.applyRoute) {
          state.mountedView.applyRoute(parsed);
        } else {
          openPortal(parsed.portalId, { pushHistory: false, initialRoute: parsed });
        }
      }
    } finally {
      suppressPopState = false;
    }

    if (isInitial) {
      navIdx = 0;
      navStack.length = 0;
      navStack[0] = normalizeHashEquiv(window.location.hash);
      window.history.replaceState({ v7Idx: 0 }, '', getCanonicalLocalePath() + window.location.search + window.location.hash);
    }
  }

  enterHouseBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    compactTextOverride = true;
    if (window.location.hash === '#classic-view' || window.location.hash === '#house-text-fallback') {
      window.history.replaceState(window.history.state, '', getCanonicalLocalePath() + window.location.search);
    }
    syncCompactTextMode();
    applyLocationRoute({ isInitial: false, force: true });
    syncTrackAndHotspots(true, true);
    requestRender();
  });

  window.addEventListener('popstate', (e) => {
    const wantPath = getCanonicalLocalePath();
    if (window.location.pathname !== wantPath) {
      window.history.replaceState(e.state, '', wantPath + window.location.search + window.location.hash);
    }
    if (typeof e.state?.v7Idx === 'number') {
      navIdx = e.state.v7Idx;
    }
    applyLocationRoute({ isInitial: false });
  });

  window.addEventListener('hashchange', () => {
    applyLocationRoute({ isInitial: false });
  });

  // WebKit / Safari bfcache restoration after navigating to a full article and pressing Back!
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      applyLocationRoute({ isInitial: false, force: true });
    }
  });

  function syncTrackAndHotspots(rebuildDom = false, resetScroll = false, { preserveScrollOnResize = false } = {}) {
    const { vpW, vpH } = getViewportSize();
    if (!vpW || !vpH) return;
    const isFloorplan = state.mode === 'floorplan';
    const { scrollable, trackW, trackH } = computeTrackLayout(vpW, vpH);

    if (state.mode !== 'room' || state.room !== 'study') studyDog.stop();
    if (sceneTrack !== stageEl) {
      sceneTrack.style.width = `${trackW}px`;
      sceneTrack.style.height = `${trackH}px`;
    }
    if (scrollViewport !== stageEl) {
      scrollViewport.classList.toggle('is-native-x-scroll', scrollable && (state.mode === 'room' || state.mode === 'floorplan'));
    }

    if (resetScroll || state.needsInitialScroll) {
      state.needsInitialScroll = false;
      applyScrollForCurrentView(vpW, vpH, trackW, scrollable, { resetCustomPan: true });
    } else if (preserveScrollOnResize && (state.mode === 'room' || state.mode === 'floorplan')) {
      applyScrollForCurrentView(vpW, vpH, trackW, scrollable, { resetCustomPan: false });
    } else if (state.mode === 'room' || state.mode === 'floorplan') {
      lastViewportForScroll = { vpW, vpH };
    }

    const isZh = getLabLang() === 'zh';

    if (state.mode === 'station' || state.mode === 'portal') {
      hotspotLayer.innerHTML = '';
      hotspotLayer.dataset.mode = 'overlay';
      syncRoomPanButtons();
      return;
    }

    const dr = computeCoverDrawRect(trackW, trackH);

    if (isFloorplan) {
      const fpCoordsDr = isPortraitFloorplanView(vpW, vpH)
        ? computePortraitFloorplanRects(vpW, vpH).houseDr
        : dr;
      const fpSig = `floorplan:${isZh ? 'zh' : 'en'}`;
      if (rebuildDom || hotspotLayer.dataset.mode !== fpSig) {
        hotspotLayer.dataset.mode = fpSig;
        hotspotLayer.innerHTML = data.rooms.map((r) => `
          <button type="button" class="v7-hotspot is-floorplan-wing" data-wing-id="${escapeHtml(r.id)}"
            aria-label="${escapeHtml(`${r.name[isZh ? 'zh' : 'en']}: ${r.subtitle[isZh ? 'zh' : 'en']}`)}"></button>
        `).join('');
        hotspotLayer.querySelectorAll('[data-wing-id]').forEach((btn) => {
          const wid = btn.dataset.wingId;
          btn.addEventListener('click', () => enterRoom(wid, { pushHistory: true, focusFirst: true }));
          btn.addEventListener('mouseenter', () => {
            state.hoveredId = wid;
            requestRender();
          });
          btn.addEventListener('mouseleave', () => {
            if (state.hoveredId === wid) {
              state.hoveredId = null;
              requestRender();
            }
          });
          btn.addEventListener('focus', () => {
            state.focusedId = wid;
            btn.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
            requestRender();
          });
          btn.addEventListener('blur', () => {
            if (state.focusedId === wid) {
              state.focusedId = null;
              requestRender();
            }
          });
        });
      }
      for (const r of data.rooms) {
        const el = hotspotLayer.querySelector(`[data-wing-id="${r.id}"]`);
        if (!el) continue;
        const fb = r.floorplanBox;
        el.style.left = `${(fpCoordsDr.dx + fb.x * fpCoordsDr.dw).toFixed(1)}px`;
        el.style.top = `${(fpCoordsDr.dy + fb.y * fpCoordsDr.dh).toFixed(1)}px`;
        el.style.width = `${Math.max(44, fb.w * fpCoordsDr.dw).toFixed(1)}px`;
        el.style.height = `${Math.max(44, fb.h * fpCoordsDr.dh).toFixed(1)}px`;
      }
      syncRoomPanButtons();
      return;
    }

    const room = roomsById.get(state.room);
    if (!room) return;
    const roomStations = data.stations.filter((s) => s.room === state.room);
    const items = [
      ...roomStations.map((s) => ({ kind: s.href ? 'link' : 'station', id: s.id, box: s.box, item: s })),
      ...room.doors.map((d) => ({ kind: 'door', id: d.id, box: d.box, item: d })),
    ];

    const keySig = `${state.room}:${isZh ? 'zh' : 'en'}`;
    if (rebuildDom || hotspotLayer.dataset.mode !== keySig) {
      hotspotLayer.dataset.mode = keySig;
      hotspotLayer.innerHTML = items.map((it) => {
        const aria = it.item.title
          ? it.item.title[isZh ? 'zh' : 'en']
          : it.item.label[isZh ? 'zh' : 'en'];
        if (it.kind === 'link') {
          return `<a class="v7-hotspot is-link" href="${escapeHtml(it.item.href)}"${it.item.external ? ' target="_blank" rel="noopener noreferrer"' : ''} data-hotspot-id="${escapeHtml(it.id)}" data-hotspot-kind="link" aria-label="${escapeHtml(aria)}"></a>`;
        }
        return `<button type="button" class="v7-hotspot is-${it.kind}" data-hotspot-id="${escapeHtml(it.id)}" data-hotspot-kind="${it.kind}" aria-label="${escapeHtml(aria)}"></button>`;
      }).join('');

      hotspotLayer.querySelectorAll('[data-hotspot-id]').forEach((el) => {
        const id = el.dataset.hotspotId;
        const kind = el.dataset.hotspotKind;
        const found = items.find((x) => x.id === id);
        el.addEventListener('mouseenter', () => {
          if (state.focusedId && state.focusedId !== id && !state.lastInputWasKeyboard) {
            if (document.activeElement instanceof HTMLElement && document.activeElement.classList.contains('v7-hotspot')) {
              document.activeElement.blur();
            }
            state.focusedId = null;
          }
          state.hoveredId = id;
          if (found?.item.art) preloadImageAsset(found.item.art);
          requestRender();
        });
        el.addEventListener('mouseleave', () => {
          if (state.hoveredId === id) {
            state.hoveredId = null;
            requestRender();
          }
        });
        el.addEventListener('focus', () => {
          if (state.lastInputWasKeyboard || el.matches(':focus-visible')) {
            state.focusedId = id;
            el.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
          }
          if (found?.item.art) preloadImageAsset(found.item.art);
          requestRender();
        });
        el.addEventListener('blur', () => {
          if (state.focusedId === id) {
            state.focusedId = null;
            requestRender();
          }
        });
        if (kind !== 'link') {
          el.addEventListener('click', () => {
            if (state.doorSwing) return;
            if (kind === 'station') {
              if (!studyDog.tidy(id)) openStation(id, { pushHistory: true });
            } else if (found) activateDoor(found.item);
          });
        }
      });
    }

    for (const it of items) {
      const el = hotspotLayer.querySelector(`[data-hotspot-id="${it.id}"]`);
      if (!el) continue;
      const hr = getHotspotScreenRect(it.box, dr);
      el.style.left = `${hr.x.toFixed(1)}px`;
      el.style.top = `${hr.y.toFixed(1)}px`;
      el.style.width = `${hr.w.toFixed(1)}px`;
      el.style.height = `${hr.h.toFixed(1)}px`;
    }
    syncRoomPanButtons();
  }

  scrollViewport?.addEventListener('scroll', () => {
    if (activePanTargetPx !== null && Math.abs(scrollViewport.scrollLeft - activePanTargetPx) <= 2) {
      activePanTargetPx = null;
      if (activePanTimer) {
        clearTimeout(activePanTimer);
        activePanTimer = 0;
      }
    }
    if (
      state.mode === 'room'
      && programmaticScrollDepth === 0
      && activePanTargetPx === null
    ) {
      const { vpW, vpH } = getViewportSize();
      if (vpW === lastViewportForScroll.vpW && vpH === lastViewportForScroll.vpH) {
        const { scrollable, trackW } = computeTrackLayout(vpW, vpH);
        if (scrollable && trackW > vpW + 2) {
          state.roomHasCustomPan = true;
          state.roomAnchorCenterFrac = clamp((scrollViewport.scrollLeft + vpW * 0.5) / trackW, 0, 1);
        }
      }
    }
    if (activePanTargetPx === null) {
      syncRoomPanButtons();
    }
  }, { passive: true });

  roomPanLeftBtn?.addEventListener('click', () => stepRoomPan(-1));
  roomPanRightBtn?.addEventListener('click', () => stepRoomPan(1));

  // Desktop mouse wheel & drag-pan ergonomics whenever the room painting is wider than the window (S1-3)
  scrollViewport?.addEventListener('wheel', (e) => {
    if (state.mode !== 'room' && state.mode !== 'floorplan') return;
    if (scrollViewport.scrollWidth <= scrollViewport.clientWidth + 2) return;
    yieldRoomView();
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaX === 0) {
      scrollViewport.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  }, { passive: false });

  scrollViewport?.addEventListener('touchmove', yieldRoomView, { passive: true });
  let panStart = null;
  scrollViewport?.addEventListener('pointerdown', (e) => {
    if (state.mode !== 'room' && state.mode !== 'floorplan') return;
    if (e.pointerType === 'touch') return; // native touch scroll handles touch
    if (e.button !== 0 || e.target.closest('button, a')) return;
    if (scrollViewport.scrollWidth <= scrollViewport.clientWidth + 2) return;
    panStart = { x: e.clientX, sl: scrollViewport.scrollLeft, id: e.pointerId };
  });
  window.addEventListener('pointermove', (e) => {
    if (!panStart || e.pointerId !== panStart.id) return;
    const dx = e.clientX - panStart.x;
    if (Math.abs(dx) > 4) {
      yieldRoomView();
      scrollViewport.scrollLeft = panStart.sl - dx;
    }
  });
  window.addEventListener('pointerup', () => { panStart = null; });
  window.addEventListener('pointercancel', () => { panStart = null; });

  mapTokenBtn?.addEventListener('click', () => {
    sfx.playSwitchSnap();
    if (state.mode === 'floorplan') {
      enterRoom(state.room, { pushHistory: true });
    } else {
      enterFloorPlan({ pushHistory: true });
    }
  });

  window.__v7Debug = {
    enterRoom: (id) => enterRoom(id, { pushHistory: true }),
    enterFloorPlan: () => enterFloorPlan({ pushHistory: true }),
    openStation: (id) => openStation(id, { pushHistory: true }),
    openPortal: (id) => openPortal(id, { pushHistory: true }),
    stepBackToRoom: () => stepBackToRoom({ viaUi: true }),
    setScrollLeft: (px) => {
      if (scrollViewport) {
        yieldRoomView();
        scrollViewport.scrollLeft = px;
        const { vpW, vpH } = getViewportSize();
        const { scrollable, trackW } = computeTrackLayout(vpW, vpH);
        if (state.mode === 'room' && scrollable && trackW > vpW + 2) {
          state.roomHasCustomPan = true;
          state.roomAnchorCenterFrac = clamp((scrollViewport.scrollLeft + vpW * 0.5) / trackW, 0, 1);
        }
        syncRoomPanButtons();
      }
    },
    getScrollInfo: () => ({
      scrollLeft: scrollViewport?.scrollLeft || 0,
      scrollWidth: scrollViewport?.scrollWidth || 0,
      clientWidth: scrollViewport?.clientWidth || 0,
    }),
    getState: () => ({
      mode: state.mode,
      room: state.room,
      activeStationId: state.activeStationId,
      activePortalId: state.activePortalId,
      hash: window.location.hash,
      scrollLeft: scrollViewport?.scrollLeft || 0,
      scrollWidth: scrollViewport?.scrollWidth || 0,
      clientWidth: scrollViewport?.clientWidth || 0,
    }),
  };

  function syncSoundButton() {
    if (!soundBtn) return;
    const on = sfx.isEnabled();
    const isZh = getLabLang() === 'zh';
    soundBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (soundLabel) {
      soundLabel.textContent = on
        ? (isZh ? '音效：开启' : 'Sound: On')
        : (isZh ? '音效：静音' : 'Sound: Muted');
    }
  }

  soundBtn?.addEventListener('click', () => {
    sfx.setEnabled(!sfx.isEnabled());
    syncSoundButton();
  });

  window.addEventListener('keydown', (e) => {
    const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
    if (e.key === 'Escape') {
      if (state.mode === 'station') {
        e.preventDefault();
        if (state.mountedView?.handleBack?.()) return;
        stepBackToRoom({ viaUi: true });
      } else if (state.mode === 'portal') {
        e.preventDefault();
        stepBackToRoom({ viaUi: true });
      } else if (state.mode === 'floorplan') {
        e.preventDefault();
        enterRoom(state.room, { pushHistory: true });
      }
      return;
    }
    if (inField || state.mode === 'station' || state.mode === 'portal') return;
    if (['Tab', 'ArrowLeft', 'ArrowRight'].includes(e.key)) yieldRoomView();
    if (e.key === 'ArrowLeft' && scrollViewport && scrollViewport.scrollWidth > scrollViewport.clientWidth + 2) {
      e.preventDefault();
      scrollViewport.scrollLeft -= 160;
    } else if (e.key === 'ArrowRight' && scrollViewport && scrollViewport.scrollWidth > scrollViewport.clientWidth + 2) {
      e.preventDefault();
      scrollViewport.scrollLeft += 160;
    } else if (e.key === '0' || e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      enterFloorPlan({ pushHistory: true });
    } else if (e.key === '1') {
      e.preventDefault();
      enterRoom('study', { pushHistory: true });
    } else if (e.key === '2') {
      e.preventDefault();
      enterRoom('workshop', { pushHistory: true });
    } else if (e.key === '3') {
      e.preventDefault();
      enterRoom('studio', { pushHistory: true });
    }
  });

  window.addEventListener('lab:langchange', () => {
    syncSoundButton();
    syncLanguageSwitchHash();
    syncTrackAndHotspots(true, false);
    if (state.mountedView?.refreshLang) state.mountedView.refreshLang();
    requestRender();
  });

  function renderFrame(now) {
    rafId = 0;

    if (document.body.classList.contains('is-compact-text-mode')) {
      return;
    }
    if ((state.mode === 'station' || state.mode === 'portal') && state.stationFullyOpaque) {
      return;
    }

    const { vpW, vpH } = getViewportSize();
    if (!vpW || !vpH) return;
    const isFloorplan = state.mode === 'floorplan';
    const { trackW, trackH } = computeTrackLayout(vpW, vpH);
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    if (canvas.width !== Math.round(trackW * dpr) || canvas.height !== Math.round(trackH * dpr)) {
      canvas.width = Math.round(trackW * dpr);
      canvas.height = Math.round(trackH * dpr);
      state.hotspotsDirty = true;
    }

    if (state.hotspotsDirty) {
      state.hotspotsDirty = false;
      syncTrackAndHotspots(false, false);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#24170d';
    ctx.fillRect(0, 0, trackW, trackH);

    let animActive = false;
    const dr = computeCoverDrawRect(trackW, trackH);

    if (isFloorplan) {
      const usePortFp = isPortraitFloorplanView(vpW, vpH);
      const fpRec = ensureFloorplanArt(usePortFp, true);
      const rects = usePortFp ? computePortraitFloorplanRects(vpW, vpH) : { bgDr: dr, houseDr: dr };
      if (fpRec?.ready) {
        ctx.drawImage(fpRec.img, rects.bgDr.dx, rects.bgDr.dy, rects.bgDr.dw, rects.bgDr.dh);
      }
      if (fpRec?.ready || fpRec?.failed) {
        drawPhysicalRoomPlates(rects.houseDr, true);
        drawInPlaceActiveLight(rects.houseDr, true);
      } else {
        animActive = true;
      }
    } else {
      const rec = ensureRoomArt(state.room, true);
      if (rec?.ready) {
        ctx.drawImage(rec.img, dr.dx, dr.dy, dr.dw, dr.dh);
        if (state.room === 'study') studyDog.sync(dr, trackH, rec.img);
      }
      if (rec?.ready || rec?.failed) {
        drawPhysicalRoomPlates(dr, false);
        if (!state.doorSwing) {
          drawInPlaceActiveLight(dr, false);
        }
      } else {
        animActive = true;
      }

      if (state.doorSwing && rec?.img) {
        const prog = clamp((now - state.doorSwing.start) / state.doorSwing.duration, 0, 1);
        drawIsometricHingedDoor(rec.img, dr, state.doorSwing.door, state.doorSwing.destImg, prog);
        if (prog >= 1) {
          const done = state.doorSwing.onDone;
          state.doorSwing = null;
          done();
          return;
        }
        animActive = true;
      }
    }

    if (animActive) {
      requestRender();
    }
  }

  window.addEventListener('resize', () => {
    const { showText, exitedCompact } = syncCompactTextMode();
    if (showText) return;
    if (exitedCompact) {
      applyLocationRoute({ isInitial: false, force: true });
    }
    state.hotspotsDirty = true;
    syncTrackAndHotspots(exitedCompact, false, { preserveScrollOnResize: true });
    requestRender();
  });

  syncSoundButton();
  applyLocationRoute({ isInitial: true });
  updateRoomTabsUI();
  if (!document.body.classList.contains('is-compact-text-mode')) {
    syncTrackAndHotspots(true, true);
    requestRender();
  }
}

initHouseV7().catch((err) => {
  console.error('Failed to initialize House v7:', err);
  revealFallbackDirectoryOnFailure();
});
