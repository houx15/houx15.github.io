// Homepage v7 Spatial World Engine (/lab/house/)
// 4-Room Connected Cutaway House + 2 Exterior Portals, Symmetric Continuous Optical Zoom (0.5x <-> 1.0-1.75x <-> 2.5x),
// Preloaded Object Dolly Transitions, Demand-Driven Idle-Zero Render Loop, Centralized AbortController Lifecycle,
// Zero Modals, Zero Card Overlays, Zero Bottom Bar.

import { getLabLang } from '../lab-common.js';
import { createHouseV7Sfx } from './sfx.js';

const IMG_W = 1152;
const IMG_H = 864;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Softly feather outer parchment rim so 4:3 room cutaways blend seamlessly into #efe4ce cold-press cotton background
function buildFeatheredCutaway(img) {
  const w = img.naturalWidth || IMG_W;
  const h = img.naturalHeight || IMG_H;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0, w, h);

  const rx = Math.round(w * 0.085);
  const ry = Math.round(h * 0.065);
  g.globalCompositeOperation = 'destination-out';

  const lg = g.createLinearGradient(0, 0, rx, 0);
  lg.addColorStop(0, 'rgba(0,0,0,1)');
  lg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = lg;
  g.fillRect(0, 0, rx, h);

  const rg = g.createLinearGradient(w, 0, w - rx, 0);
  rg.addColorStop(0, 'rgba(0,0,0,1)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg;
  g.fillRect(w - rx, 0, rx, h);

  const tg = g.createLinearGradient(0, 0, 0, ry);
  tg.addColorStop(0, 'rgba(0,0,0,1)');
  tg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = tg;
  g.fillRect(0, 0, w, ry);

  const bg = g.createLinearGradient(0, h, 0, h - ry);
  bg.addColorStop(0, 'rgba(0,0,0,1)');
  bg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = bg;
  g.fillRect(0, h - ry, w, ry);

  return c;
}

const preloadedAssets = new Map();
function preloadImageAsset(url) {
  if (!url) return Promise.resolve(null);
  if (preloadedAssets.has(url)) return preloadedAssets.get(url);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  preloadedAssets.set(url, p);
  return p;
}

async function initHouseV7() {
  const stageEl = document.getElementById('v7-stage');
  const canvas = document.getElementById('v7-canvas');
  const hotspotLayer = document.getElementById('v7-hotspot-layer');
  const closeupStage = document.getElementById('v7-closeup-stage');
  const closeupMount = document.getElementById('v7-closeup-mount');
  const captionPlaque = document.getElementById('v7-caption-plaque');
  const zoomReadout = document.getElementById('v7-zoom-readout');
  const zoomInBtn = document.getElementById('v7-zoom-in');
  const zoomOutBtn = document.getElementById('v7-zoom-out');
  const soundBtn = document.getElementById('v7-sound-btn');
  const soundLabel = document.getElementById('v7-sound-label');
  if (!stageEl || !canvas || !hotspotLayer || !closeupStage || !closeupMount) return;

  // Dynamically size #v7-stage from the actual .lab-topbar height so portrait mobile has zero unexpected overflow
  const topbarEl = document.querySelector('.lab-topbar');
  function syncHeaderHeight() {
    if (!topbarEl) return;
    const h = Math.ceil(topbarEl.getBoundingClientRect().height || 46);
    document.documentElement.style.setProperty('--v7-header-h', `${h}px`);
  }
  syncHeaderHeight();
  if (topbarEl && typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(syncHeaderHeight).observe(topbarEl);
  }

  const data = await fetch('/lab/house-v7-data.json').then((r) => {
    if (!r.ok) throw new Error(`Failed to load house-v7-data.json (${r.status})`);
    return r.json();
  });

  const ctx = canvas.getContext('2d');
  const sfx = createHouseV7Sfx();
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const roomsById = new Map(data.rooms.map((r) => [r.id, r]));
  const stationsById = new Map(data.stations.map((s) => [s.id, s]));

  // Demand-driven render scheduler (0 rAF ticks when camera & transitions settle!)
  let rafId = 0;
  function requestRender() {
    if (!rafId) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  // Lazy-loaded room image cache (only study-v7.webp loads at startup)
  const roomImages = new Map();
  function ensureRoomArt(roomId) {
    const room = roomsById.get(roomId);
    if (!room) return null;
    const rec = roomImages.get(roomId);
    if (rec) return rec.ready ? rec : null;
    const img = new Image();
    const entry = { img, feathered: null, ready: false };
    img.onload = () => {
      entry.feathered = buildFeatheredCutaway(img);
      entry.ready = true;
      state.hotspotsDirty = true;
      syncHotspots(true);
      requestRender();
    };
    img.src = room.art;
    roomImages.set(roomId, entry);
    return null;
  }

  const visitedRooms = new Set();

  const state = {
    mode: 'room', // 'floorplan' | 'room' | 'station' | 'portal'
    room: 'study',
    zoom: 1.0,
    targetZoom: 1.0,
    panX: 0.5,
    panY: 0.5,
    targetPanX: 0.5,
    targetPanY: 0.5,
    hoveredId: null,
    focusedId: null,
    activeStationId: null,
    activePortalId: null,
    lastFocusedHotspotId: null,
    reducedMotion: motionQuery.matches,
    doorTransition: null, // { door, start, duration, onDone }
    roomCrossfade: null,  // { prevRoomId, start, duration }
    mountedView: null,
    overlayAbort: null,
    openSeq: 0,
    stationFullyOpaque: false,
    hotspotsDirty: true,
  };

  motionQuery.addEventListener('change', (e) => {
    state.reducedMotion = e.matches;
    requestRender();
  });

  ensureRoomArt('study');

  // Keep camera pan strictly inside the painted isometric cutaway bounds so edges never drift into empty space
  function clampPanForZoom(px, py, z) {
    if (z <= 1.02) return { x: 0.5, y: 0.5 };
    const maxOffsetX = Math.min(0.24, (z - 1.0) * 0.24);
    const maxOffsetY = Math.min(0.22, (z - 1.0) * 0.22);
    return {
      x: clamp(px, 0.5 - maxOffsetX, 0.5 + maxOffsetX),
      y: clamp(py, 0.5 - maxOffsetY, 0.5 + maxOffsetY),
    };
  }

  function updateRoomTabsUI() {
    document.querySelectorAll('[data-v7-room]').forEach((btn) => {
      const target = btn.dataset.v7Room;
      const isAct = (state.mode === 'floorplan' && target === 'floorplan')
        || (state.mode !== 'floorplan' && target === state.room);
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
    });
  }

  function setCaption(item) {
    if (!captionPlaque) return;
    const isZh = getLabLang() === 'zh';
    if (!item) {
      const rm = roomsById.get(state.room);
      if (state.mode === 'floorplan') {
        captionPlaque.textContent = isZh
          ? '全屋剖面总览 (0.5x) · 点击任意房间或双指/滚轮放大进入'
          : 'Whole-House Cutaway (0.5x) · Click or zoom into any wing to enter';
      } else if (rm) {
        captionPlaque.textContent = `${rm.name[isZh ? 'zh' : 'en']} — ${rm.subtitle[isZh ? 'zh' : 'en']}`;
      }
      return;
    }
    if (item.verb) {
      captionPlaque.textContent = `${item.title[isZh ? 'zh' : 'en']} · ${item.verb[isZh ? 'zh' : 'en']}`;
    } else if (item.label) {
      captionPlaque.textContent = item.label[isZh ? 'zh' : 'en'];
    }
  }

  // Compute where the 1152x864 room painting lands on the viewport canvas.
  // On portrait phones, expand slightly past the outer parchment margins so the isometric room fills the screen width cleanly.
  function computeRoomDrawRect(vw, vh, zoomVal, px, py) {
    const isNarrowPortrait = vw < 640 && vh > vw;
    const fitScale = isNarrowPortrait
      ? Math.min((vw * 1.18) / IMG_W, (vh * 0.88) / IMG_H)
      : Math.min((vw * 0.96) / IMG_W, (vh * 0.94) / IMG_H);
    const scale = fitScale * zoomVal;
    const dw = IMG_W * scale;
    const dh = IMG_H * scale;
    const centerY = isNarrowPortrait ? vh * 0.49 : vh * 0.515;
    const dx = vw * 0.5 - px * dw;
    const dy = centerY - py * dh;
    return { dx, dy, dw, dh, scale };
  }

  // Compute 2x2 Architectural Cutaway Floor Plan without card borders or dashed lines
  function computeFloorplanRects(vw, vh) {
    const isPortrait = vw < 700;
    const topSafe = isPortrait ? 58 : 66;
    const botSafe = isPortrait ? 38 : 26;
    const availW = vw - (isPortrait ? 8 : 44);
    const availH = vh - topSafe - botSafe;
    // Slight overlap of outer feathered parchment rims makes the 4 wings read as one cohesive multi-wing house
    const cellW = availW * 0.53;
    const cellH = availH * 0.53;
    const scale = Math.min(cellW / IMG_W, cellH / IMG_H);
    const rw = IMG_W * scale;
    const rh = IMG_H * scale;
    const stepX = rw * 0.88;
    const stepY = rh * 0.90;
    const totalW = stepX + rw;
    const totalH = stepY + rh;
    const startX = (vw - totalW) * 0.5;
    const startY = topSafe + (availH - totalH) * 0.5;

    return data.rooms.map((r) => ({
      room: r,
      x: startX + r.grid.col * stepX,
      y: startY + r.grid.row * stepY,
      w: rw,
      h: rh,
    }));
  }

  function triggerFirstVisitSweep(roomId) {
    if (state.reducedMotion || visitedRooms.has(roomId)) return;
    visitedRooms.add(roomId);
    requestAnimationFrame(() => {
      hotspotLayer.classList.remove('is-first-sweep');
      void hotspotLayer.offsetWidth;
      hotspotLayer.classList.add('is-first-sweep');
    });
  }

  function enterFloorPlan() {
    closeActiveOverlay(false);
    state.mode = 'floorplan';
    state.targetZoom = 0.52;
    state.targetPanX = 0.5;
    state.targetPanY = 0.5;
    if (state.reducedMotion) state.zoom = 0.52;
    for (const r of data.rooms) ensureRoomArt(r.id);
    updateRoomTabsUI();
    setCaption(null);
    syncHotspots(true);
    requestRender();
  }

  function enterRoom(roomId, { viaDoor = false } = {}) {
    if (!roomsById.has(roomId)) return;
    const prevRoom = state.room;
    const wasRoom = state.mode === 'room';
    closeActiveOverlay(false);
    ensureRoomArt(roomId);
    state.mode = 'room';
    state.room = roomId;
    state.targetZoom = 1.0;
    state.targetPanX = 0.5;
    state.targetPanY = 0.5;

    if (viaDoor && wasRoom && prevRoom !== roomId && !state.reducedMotion) {
      state.roomCrossfade = { prevRoomId: prevRoom, start: performance.now(), duration: 280 };
      state.zoom = 1.06;
      state.panX = 0.5;
      state.panY = 0.5;
    } else {
      state.zoom = state.reducedMotion ? 1.0 : Math.min(state.zoom, 0.92);
      state.panX = 0.5;
      state.panY = 0.5;
    }

    updateRoomTabsUI();
    setCaption(null);
    syncHotspots(true);
    triggerFirstVisitSweep(roomId);
    requestRender();
  }

  // Painted doorway transition: warm threshold illumination + gentle camera approach (zero flat code-drawn rectangles)
  function activateDoor(door) {
    if (state.doorTransition) return;
    state.lastFocusedHotspotId = door.id;
    sfx.playDoorOpen(door.kind);

    // Preload destination artwork immediately during approach
    if (door.to === 'mountains') {
      preloadImageAsset('/assets/lab/v7/art/mountains-v7.webp');
    } else if (door.to === 'galaxy') {
      preloadImageAsset('/assets/lab/v7/art/galaxy-bg.webp');
      preloadImageAsset('/assets/lab/v7/art/galaxy-globe-tex.webp');
    } else if (roomsById.has(door.to)) {
      ensureRoomArt(door.to);
    }

    const finishDoor = () => {
      state.doorTransition = null;
      if (door.to === 'mountains' || door.to === 'galaxy') {
        openPortal(door.to);
      } else {
        enterRoom(door.to, { viaDoor: true });
      }
    };

    if (state.reducedMotion) {
      finishDoor();
      return;
    }

    const clamped = clampPanForZoom(
      door.box.x + door.box.w * 0.5,
      door.box.y + door.box.h * 0.5,
      1.36
    );
    state.targetPanX = clamped.x;
    state.targetPanY = clamped.y;
    state.targetZoom = 1.36;
    state.doorTransition = {
      door,
      start: performance.now(),
      duration: 300,
      onDone: finishDoor,
    };
    requestRender();
  }

  // Open an in-world close-up object view at 2.5x optical zoom with centralized AbortController cleanup
  async function openStation(stationId) {
    const station = stationsById.get(stationId);
    if (!station) return;
    closeActiveOverlay(false);

    const seq = ++state.openSeq;
    const abortCtrl = new AbortController();
    state.overlayAbort = abortCtrl;

    state.lastFocusedHotspotId = stationId;
    state.mode = 'station';
    state.activeStationId = stationId;
    state.stationFullyOpaque = false;

    const clamped = clampPanForZoom(
      station.box.x + station.box.w * 0.5,
      station.box.y + station.box.h * 0.5,
      2.15
    );
    state.targetPanX = clamped.x;
    state.targetPanY = clamped.y;
    state.targetZoom = 2.45;
    if (state.reducedMotion) {
      state.panX = state.targetPanX;
      state.panY = state.targetPanY;
      state.zoom = 2.45;
    }
    syncHotspots(true);
    requestRender();

    // Load close-up artwork & module in parallel while camera dollies into the object
    const artPromise = preloadImageAsset(station.art);
    const modPromise = (station.room === 'study' || station.room === 'workshop')
      ? import('./stations-study-workshop.js')
      : import('./stations-studio-factory.js');
    const dollyWait = state.reducedMotion
      ? Promise.resolve()
      : new Promise((r) => setTimeout(r, 220));

    const [, mod] = await Promise.all([artPromise, modPromise, dollyWait]);
    if (abortCtrl.signal.aborted || state.openSeq !== seq || state.mode !== 'station') return;

    closeupMount.innerHTML = '';
    closeupStage.hidden = false;
    void closeupStage.offsetWidth;
    closeupStage.classList.add('is-open');

    const commonOpts = {
      station,
      data,
      getLang: getLabLang,
      sfx,
      signal: abortCtrl.signal,
      reducedMotion: state.reducedMotion,
      onExit: () => stepBackToRoom(),
      onSwitchStation: (nextId) => {
        const nextSt = stationsById.get(nextId);
        if (nextSt) {
          state.activeStationId = nextId;
          state.lastFocusedHotspotId = nextId;
        }
      },
    };

    if (station.room === 'study' || station.room === 'workshop') {
      state.mountedView = mod.mountStudyOrWorkshopStation(closeupMount, commonOpts);
    } else {
      state.mountedView = mod.mountStudioOrFactoryStation(closeupMount, commonOpts);
    }

    setTimeout(() => {
      if (!abortCtrl.signal.aborted && state.mode === 'station') {
        state.stationFullyOpaque = true;
      }
    }, state.reducedMotion ? 0 : 220);

    if (zoomReadout) zoomReadout.textContent = '2.5x';
    closeupMount.querySelector('button, [href], input, [tabindex="0"]')?.focus({ preventScroll: true });
  }

  // Open Portal A (Snowy Mountains) or Portal B (Milky Way & Travel Globe)
  async function openPortal(portalId) {
    closeActiveOverlay(false);

    const seq = ++state.openSeq;
    const abortCtrl = new AbortController();
    state.overlayAbort = abortCtrl;

    state.mode = 'portal';
    state.activePortalId = portalId;
    state.stationFullyOpaque = false;
    state.targetZoom = 2.5;
    syncHotspots(true);

    if (portalId === 'mountains') {
      const [, mod] = await Promise.all([
        preloadImageAsset('/assets/lab/v7/art/mountains-v7.webp'),
        import('./mountain-portal.js'),
      ]);
      if (abortCtrl.signal.aborted || state.openSeq !== seq) return;
      closeupStage.hidden = false;
      void closeupStage.offsetWidth;
      closeupStage.classList.add('is-open');
      state.mountedView = mod.mountMountainPortal(closeupMount, {
        data,
        getLang: getLabLang,
        sfx,
        signal: abortCtrl.signal,
        reducedMotion: state.reducedMotion,
        onExit: () => stepBackToRoom(),
      });
    } else if (portalId === 'galaxy') {
      const mod = await import('./globe-portal.js');
      if (abortCtrl.signal.aborted || state.openSeq !== seq) return;
      closeupStage.hidden = false;
      void closeupStage.offsetWidth;
      closeupStage.classList.add('is-open');
      state.mountedView = await mod.mountGalaxyGlobePortal(closeupMount, {
        data,
        getLang: getLabLang,
        sfx,
        signal: abortCtrl.signal,
        reducedMotion: state.reducedMotion,
        onExit: () => stepBackToRoom(),
      });
    }

    if (abortCtrl.signal.aborted || state.openSeq !== seq) return;
    setTimeout(() => {
      if (!abortCtrl.signal.aborted && state.mode === 'portal') {
        state.stationFullyOpaque = true;
      }
    }, state.reducedMotion ? 0 : 220);

    if (zoomReadout) zoomReadout.textContent = '2.5x';
    closeupMount.querySelector('button, [tabindex="0"]')?.focus({ preventScroll: true });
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
    closeupStage.classList.remove('is-open');
    closeupStage.hidden = true;
    closeupMount.innerHTML = '';
    state.activeStationId = null;
    state.activePortalId = null;
    if (restoreFocus && state.lastFocusedHotspotId) {
      const focusId = state.lastFocusedHotspotId;
      requestAnimationFrame(() => {
        hotspotLayer.querySelector(`[data-hotspot-id="${focusId}"]`)?.focus({ preventScroll: true });
      });
    }
  }

  function stepBackToRoom() {
    const wasInOverlay = state.mode === 'station' || state.mode === 'portal';
    closeActiveOverlay(true);
    state.mode = 'room';
    if (wasInOverlay && !state.reducedMotion) {
      state.zoom = 1.72;
    }
    state.targetZoom = 1.0;
    state.targetPanX = 0.5;
    state.targetPanY = 0.5;
    if (state.reducedMotion) {
      state.zoom = 1.0;
      state.panX = 0.5;
      state.panY = 0.5;
    }
    updateRoomTabsUI();
    setCaption(null);
    syncHotspots(true);
    requestRender();
  }

  // Build semantic keyboard/pointer hotspot buttons aligned over the live canvas (enforcing >= 44x44px touch targets!)
  function syncHotspots(rebuildDom = false) {
    const rect = canvas.getBoundingClientRect();
    const vw = rect.width;
    const vh = rect.height;
    if (!vw || !vh) return;
    const isZh = getLabLang() === 'zh';

    if (state.mode === 'station' || state.mode === 'portal') {
      hotspotLayer.innerHTML = '';
      hotspotLayer.dataset.mode = 'overlay';
      return;
    }

    if (state.mode === 'floorplan') {
      const cells = computeFloorplanRects(vw, vh);
      const fpSig = `floorplan:${isZh ? 'zh' : 'en'}`;
      if (rebuildDom || hotspotLayer.dataset.mode !== fpSig) {
        hotspotLayer.dataset.mode = fpSig;
        hotspotLayer.innerHTML = cells.map((c) => `
          <button type="button" class="v7-hotspot is-floorplan-wing" data-wing-id="${c.room.id}"
            aria-label="${c.room.name[isZh ? 'zh' : 'en']}: ${c.room.subtitle[isZh ? 'zh' : 'en']}">
            <span class="v7-wing-plaque">${c.room.name[isZh ? 'zh' : 'en']}</span>
          </button>
        `).join('');
        hotspotLayer.querySelectorAll('[data-wing-id]').forEach((btn) => {
          btn.addEventListener('click', () => enterRoom(btn.dataset.wingId));
          btn.addEventListener('mouseenter', () => setCaption({ label: roomsById.get(btn.dataset.wingId)?.name }));
          btn.addEventListener('focus', () => setCaption({ label: roomsById.get(btn.dataset.wingId)?.name }));
        });
      }
      cells.forEach((c) => {
        const el = hotspotLayer.querySelector(`[data-wing-id="${c.room.id}"]`);
        if (el) {
          el.style.left = `${(c.x + c.w * 0.08).toFixed(1)}px`;
          el.style.top = `${(c.y + c.h * 0.06).toFixed(1)}px`;
          el.style.width = `${Math.max(44, c.w * 0.84).toFixed(1)}px`;
          el.style.height = `${Math.max(44, c.h * 0.88).toFixed(1)}px`;
        }
      });
      return;
    }

    const room = roomsById.get(state.room);
    if (!room) return;
    const roomStations = data.stations.filter((s) => s.room === state.room);
    // Keep non-secret furniture & doors first, and any secret discovery hotspot last in Tab order!
    const publicStations = roomStations.filter((s) => !s.secret);
    const secretStations = roomStations.filter((s) => s.secret);
    const items = [
      ...publicStations.map((s) => ({ kind: 'station', id: s.id, box: s.box, secret: false, item: s })),
      ...room.doors.map((d) => ({ kind: 'door', id: d.id, box: d.box, secret: false, item: d })),
      ...secretStations.map((s) => ({ kind: 'station', id: s.id, box: s.box, secret: true, item: s })),
    ];

    const keySig = `${state.room}:${isZh ? 'zh' : 'en'}`;
    if (rebuildDom || hotspotLayer.dataset.mode !== keySig) {
      hotspotLayer.dataset.mode = keySig;
      hotspotLayer.innerHTML = items.map((it) => {
        const aria = it.kind === 'station'
          ? `${it.item.title[isZh ? 'zh' : 'en']} — ${it.item.verb[isZh ? 'zh' : 'en']}`
          : it.item.label[isZh ? 'zh' : 'en'];
        const cls = `v7-hotspot is-${it.kind}${it.secret ? ' is-secret' : ''}`;
        const tagText = it.kind === 'station' ? it.item.title[isZh ? 'zh' : 'en'] : it.item.label[isZh ? 'zh' : 'en'];
        return `
          <button type="button" class="${cls}" data-hotspot-id="${it.id}" data-hotspot-kind="${it.kind}" aria-label="${aria}">
            <span class="v7-hotspot-tag">${tagText}</span>
          </button>
        `;
      }).join('');

      hotspotLayer.querySelectorAll('[data-hotspot-id]').forEach((btn) => {
        const id = btn.dataset.hotspotId;
        const kind = btn.dataset.hotspotKind;
        const found = items.find((x) => x.id === id);
        btn.addEventListener('mouseenter', () => {
          state.hoveredId = id;
          if (found?.item.art) preloadImageAsset(found.item.art);
          if (found && !found.secret) setCaption(found.item);
          else if (found && found.secret) setCaption({ label: { en: 'A faint seam in the oak wainscot...', zh: '护墙木板接缝处似乎可以推开…' } });
        });
        btn.addEventListener('mouseleave', () => {
          if (state.hoveredId === id) {
            state.hoveredId = null;
            setCaption(null);
          }
        });
        btn.addEventListener('focus', () => {
          state.focusedId = id;
          if (found?.item.art) preloadImageAsset(found.item.art);
          if (found) setCaption(found.item);
        });
        btn.addEventListener('blur', () => {
          if (state.focusedId === id) {
            state.focusedId = null;
            setCaption(null);
          }
        });
        btn.addEventListener('click', () => {
          if (state.doorTransition) return;
          if (kind === 'station') openStation(id);
          else if (found) activateDoor(found.item);
        });
      });
    }

    const dr = computeRoomDrawRect(vw, vh, state.zoom, state.panX, state.panY);
    for (const it of items) {
      const el = hotspotLayer.querySelector(`[data-hotspot-id="${it.id}"]`);
      if (!el) continue;
      const rawW = it.box.w * dr.dw;
      const rawH = it.box.h * dr.dh;
      const cx = dr.dx + (it.box.x + it.box.w * 0.5) * dr.dw;
      const cy = dr.dy + (it.box.y + it.box.h * 0.5) * dr.dh;
      const lw = Math.max(44, rawW);
      const lh = Math.max(44, rawH);
      const lx = cx - lw * 0.5;
      const ly = cy - lh * 0.5;
      el.style.left = `${lx.toFixed(1)}px`;
      el.style.top = `${ly.toFixed(1)}px`;
      el.style.width = `${lw.toFixed(1)}px`;
      el.style.height = `${lh.toFixed(1)}px`;
    }
  }

  // Find station under normalized room coordinates (u, v), or nearest non-secret station when zooming deeply
  function pickStationForFocalPoint(u, v) {
    const roomStations = data.stations.filter((s) => s.room === state.room);
    const direct = roomStations.find(
      (s) => u >= s.box.x && u <= s.box.x + s.box.w && v >= s.box.y && v <= s.box.y + s.box.h
    );
    if (direct) return direct;

    const activeId = state.hoveredId || state.focusedId;
    if (activeId && stationsById.has(activeId)) {
      const st = stationsById.get(activeId);
      if (st.room === state.room) return st;
    }

    let best = null;
    let bestD = 0.34;
    for (const s of roomStations) {
      if (s.secret) continue;
      const sx = s.box.x + s.box.w * 0.5;
      const sy = s.box.y + s.box.h * 0.5;
      const d = Math.hypot(u - sx, v - sy);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  // Symmetric Optical Zoom (Wheel, Trackpad Pinch, 2-Finger Touch Pinch, +/- Lens Buttons, Keyboard)
  function setRoomOpticalZoom(nextZoomRaw, clientX = null, clientY = null) {
    if (state.doorTransition) return;

    if (state.mode === 'station' || state.mode === 'portal') {
      if (nextZoomRaw < 2.15) stepBackToRoom();
      return;
    }

    if (state.mode === 'floorplan') {
      if (nextZoomRaw > 0.62) {
        const rect = canvas.getBoundingClientRect();
        let picked = state.room;
        if (clientX !== null && clientY !== null) {
          const mx = clientX - rect.left;
          const my = clientY - rect.top;
          const hit = computeFloorplanRects(rect.width, rect.height).find(
            (c) => mx >= c.x && mx <= c.x + c.w && my >= c.y && my <= c.y + c.h
          );
          if (hit) picked = hit.room.id;
        }
        enterRoom(picked);
      }
      return;
    }

    const nextZoom = clamp(nextZoomRaw, 0.68, 2.05);
    if (nextZoom < 0.78) {
      enterFloorPlan();
      return;
    }

    const rect = canvas.getBoundingClientRect();
    let u = 0.5;
    let v = 0.5;
    if (clientX !== null && clientY !== null && rect.width > 0) {
      const dr = computeRoomDrawRect(rect.width, rect.height, state.zoom, state.panX, state.panY);
      u = clamp((clientX - rect.left - dr.dx) / dr.dw, 0.10, 0.90);
      v = clamp((clientY - rect.top - dr.dy) / dr.dh, 0.10, 0.90);
    }

    // Zooming deeply (>= 1.72x) enters the focal or nearest object station seamlessly!
    if (nextZoom >= 1.72) {
      const targetSt = pickStationForFocalPoint(u, v);
      if (targetSt) {
        openStation(targetSt.id);
        return;
      }
    }

    state.targetZoom = Math.min(1.68, nextZoom);
    const weight = nextZoom > state.zoom ? 0.34 : 0.22;
    const rawPanX = lerp(state.targetPanX, u, weight);
    const rawPanY = lerp(state.targetPanY, v, weight);
    const clamped = clampPanForZoom(rawPanX, rawPanY, state.targetZoom);
    state.targetPanX = clamped.x;
    state.targetPanY = clamped.y;

    if (state.reducedMotion) {
      state.zoom = state.targetZoom;
      state.panX = state.targetPanX;
      state.panY = state.targetPanY;
      syncHotspots(false);
    }
    requestRender();
  }

  function adjustOpticalZoom(deltaFactor, clientX = null, clientY = null) {
    if (state.mode === 'station' || state.mode === 'portal') {
      if (deltaFactor < 0.94) stepBackToRoom();
      return;
    }
    if (state.mode === 'floorplan') {
      if (deltaFactor > 1.04) setRoomOpticalZoom(1.0, clientX, clientY);
      return;
    }
    setRoomOpticalZoom(state.targetZoom * deltaFactor, clientX, clientY);
  }

  // Helper: check whether wheel event is scrolling an inner scrollable element inside a station
  function canScrollVertically(target, deltaY) {
    let el = target instanceof Element ? target : null;
    while (el && el !== closeupStage && el !== stageEl) {
      if (el.dataset && el.dataset.consumeWheel === 'true') return true;
      const style = window.getComputedStyle(el);
      if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 4) {
        if (deltaY > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 2) return true;
        if (deltaY < 0 && el.scrollTop > 2) return true;
      }
      el = el.parentElement;
    }
    return false;
  }

  // Symmetric wheel & trackpad pinch zoom (works BOTH into stations AND out of stations!)
  let wheelExitAccum = 0;
  let wheelExitTimer = 0;

  stageEl.addEventListener('wheel', (e) => {
    if (state.mode === 'station' || state.mode === 'portal') {
      if (e.ctrlKey && e.deltaY > 4) {
        e.preventDefault();
        wheelExitAccum = 0;
        stepBackToRoom();
        return;
      }
      if (!e.ctrlKey && e.deltaY > 0 && !canScrollVertically(e.target, e.deltaY)) {
        e.preventDefault();
        wheelExitAccum += e.deltaY;
        clearTimeout(wheelExitTimer);
        wheelExitTimer = setTimeout(() => { wheelExitAccum = 0; }, 320);
        if (wheelExitAccum >= 85) {
          wheelExitAccum = 0;
          stepBackToRoom();
        }
      }
      return;
    }
    e.preventDefault();
    const mag = Math.min(0.24, Math.max(0.08, Math.abs(e.deltaY) * 0.0014));
    const factor = e.deltaY < 0 ? 1 + mag : 1 / (1 + mag);
    adjustOpticalZoom(factor, e.clientX, e.clientY);
  }, { passive: false });

  // Continuous 2-finger touch pinch-to-zoom (works in floorplan, room, AND inside stations/portals!)
  let pinchSession = null;

  stageEl.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const startDist = Math.max(12, Math.hypot(dx, dy));
      pinchSession = {
        startDist,
        startMode: state.mode,
        startZoom: state.mode === 'floorplan' ? 0.52 : (state.mode === 'room' ? state.targetZoom : 2.45),
      };
    }
  }, { passive: true, capture: true });

  stageEl.addEventListener('touchmove', (e) => {
    if (e.touches.length === 2 && pinchSession) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const curDist = Math.max(8, Math.hypot(dx, dy));
      const ratio = curDist / pinchSession.startDist;
      const cx = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
      const cy = (e.touches[0].clientY + e.touches[1].clientY) * 0.5;

      if (pinchSession.startMode === 'station' || pinchSession.startMode === 'portal') {
        if (ratio < 0.78) {
          pinchSession = null;
          stepBackToRoom();
        }
        return;
      }

      if (pinchSession.startMode === 'floorplan') {
        if (ratio > 1.24) {
          pinchSession = null;
          setRoomOpticalZoom(1.0, cx, cy);
        }
        return;
      }

      setRoomOpticalZoom(pinchSession.startZoom * ratio, cx, cy);
    }
  }, { passive: false, capture: true });

  stageEl.addEventListener('touchend', (e) => {
    if (e.touches.length < 2) pinchSession = null;
  }, { passive: true, capture: true });

  // Drag-pan when zoomed in inside a room
  let panDrag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (state.mode !== 'room' || state.zoom <= 1.03) return;
    panDrag = { x: e.clientX, y: e.clientY, px: state.targetPanX, py: state.targetPanY };
  });
  window.addEventListener('pointermove', (e) => {
    if (!panDrag || state.mode !== 'room') return;
    const rect = canvas.getBoundingClientRect();
    const dr = computeRoomDrawRect(rect.width, rect.height, state.zoom, state.panX, state.panY);
    const nx = panDrag.px - (e.clientX - panDrag.x) / dr.dw;
    const ny = panDrag.py - (e.clientY - panDrag.y) / dr.dh;
    const clamped = clampPanForZoom(nx, ny, state.targetZoom);
    state.targetPanX = clamped.x;
    state.targetPanY = clamped.y;
    requestRender();
  });
  window.addEventListener('pointerup', () => { panDrag = null; });

  // Top-bar room switcher, zoom buttons, and accessible sound toggle
  document.querySelectorAll('[data-v7-room]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.v7Room;
      if (target === 'floorplan') enterFloorPlan();
      else enterRoom(target);
    });
  });

  zoomInBtn?.addEventListener('click', () => {
    if (state.mode === 'floorplan') {
      enterRoom(state.room);
    } else if (state.mode === 'room') {
      const pickId = state.focusedId || state.hoveredId;
      if (pickId && stationsById.has(pickId) && state.targetZoom >= 1.25) {
        openStation(pickId);
      } else if (state.targetZoom >= 1.48) {
        const st = pickStationForFocalPoint(state.targetPanX, state.targetPanY);
        if (st) openStation(st.id);
      } else {
        adjustOpticalZoom(1.26);
      }
    }
  });

  zoomOutBtn?.addEventListener('click', () => {
    if (state.mode === 'station' || state.mode === 'portal') {
      stepBackToRoom();
    } else if (state.mode === 'room') {
      if (state.targetZoom > 1.08) {
        state.targetZoom = 1.0;
        state.targetPanX = 0.5;
        state.targetPanY = 0.5;
        requestRender();
      } else {
        enterFloorPlan();
      }
    }
  });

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

  // Global keyboard navigation: Escape steps out, +/-/0 zooms, 1-4 switches wings
  window.addEventListener('keydown', (e) => {
    const inField = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
    if (e.key === 'Escape') {
      if (state.mode === 'station' || state.mode === 'portal') {
        e.preventDefault();
        stepBackToRoom();
      } else if (state.mode === 'room' && state.targetZoom > 1.05) {
        e.preventDefault();
        state.targetZoom = 1.0;
        state.targetPanX = 0.5;
        state.targetPanY = 0.5;
        requestRender();
      }
      return;
    }
    if (inField || state.mode === 'station' || state.mode === 'portal') return;
    if (e.key === '=' || e.key === '+') { e.preventDefault(); zoomInBtn?.click(); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomOutBtn?.click(); }
    else if (e.key === '0') { e.preventDefault(); enterFloorPlan(); }
    else if (e.key === '1') { e.preventDefault(); enterRoom('study'); }
    else if (e.key === '2') { e.preventDefault(); enterRoom('workshop'); }
    else if (e.key === '3') { e.preventDefault(); enterRoom('studio'); }
    else if (e.key === '4') { e.preventDefault(); enterRoom('factory'); }
  });

  window.addEventListener('lab:langchange', () => {
    syncSoundButton();
    setCaption(null);
    syncHotspots(true);
    if (state.mountedView?.refreshLang) state.mountedView.refreshLang();
    requestRender();
  });

  // Demand-driven render frame
  function renderFrame(now) {
    rafId = 0;

    // Pause room canvas redraws completely once an in-world close-up station/portal is opaque
    if ((state.mode === 'station' || state.mode === 'portal') && state.stationFullyOpaque) {
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const vw = Math.round(rect.width);
    const vh = Math.round(rect.height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    if (vw > 0 && vh > 0 && (canvas.width !== Math.round(vw * dpr) || canvas.height !== Math.round(vh * dpr))) {
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      state.hotspotsDirty = true;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#efe4ce';
    ctx.fillRect(0, 0, vw, vh);

    const damp = state.reducedMotion ? 1 : 0.17;
    const prevZoom = state.zoom;
    const prevPanX = state.panX;
    const prevPanY = state.panY;

    state.zoom = Math.abs(state.targetZoom - state.zoom) < 0.0012
      ? state.targetZoom
      : lerp(state.zoom, state.targetZoom, damp);
    state.panX = Math.abs(state.targetPanX - state.panX) < 0.0006
      ? state.targetPanX
      : lerp(state.panX, state.targetPanX, damp);
    state.panY = Math.abs(state.targetPanY - state.panY) < 0.0006
      ? state.targetPanY
      : lerp(state.panY, state.targetPanY, damp);

    const cameraMoving = Math.abs(state.targetZoom - state.zoom) > 0.001
      || Math.abs(state.targetPanX - state.panX) > 0.0005
      || Math.abs(state.targetPanY - state.panY) > 0.0005;

    if (
      Math.abs(state.zoom - prevZoom) > 0.0006
      || Math.abs(state.panX - prevPanX) > 0.0004
      || Math.abs(state.panY - prevPanY) > 0.0004
      || state.hotspotsDirty
    ) {
      state.hotspotsDirty = false;
      syncHotspots(false);
    }

    if (zoomReadout) {
      const disp = state.mode === 'floorplan'
        ? '0.5x'
        : (state.mode === 'station' || state.mode === 'portal' ? '2.5x' : `${state.zoom.toFixed(1)}x`);
      if (zoomReadout.textContent !== disp) zoomReadout.textContent = disp;
    }

    let animActive = false;

    if (state.mode === 'floorplan') {
      const cells = computeFloorplanRects(vw, vh);
      for (const c of cells) {
        const rec = ensureRoomArt(c.room.id);
        if (rec?.feathered) {
          ctx.drawImage(rec.feathered, c.x, c.y, c.w, c.h);
        } else {
          animActive = true;
        }
      }
    } else {
      const rec = ensureRoomArt(state.room);
      const dr = computeRoomDrawRect(vw, vh, state.zoom, state.panX, state.panY);

      if (state.roomCrossfade) {
        const p = clamp((now - state.roomCrossfade.start) / state.roomCrossfade.duration, 0, 1);
        const prevRec = ensureRoomArt(state.roomCrossfade.prevRoomId);
        if (prevRec?.feathered && p < 1) {
          ctx.save();
          ctx.globalAlpha = 1 - p;
          ctx.drawImage(prevRec.feathered, dr.dx, dr.dy, dr.dw, dr.dh);
          ctx.restore();
        }
        if (rec?.feathered) {
          ctx.save();
          ctx.globalAlpha = p;
          ctx.drawImage(rec.feathered, dr.dx, dr.dy, dr.dw, dr.dh);
          ctx.restore();
        }
        if (p >= 1) state.roomCrossfade = null;
        else animActive = true;
      } else if (rec?.feathered) {
        ctx.drawImage(rec.feathered, dr.dx, dr.dy, dr.dw, dr.dh);
      } else {
        animActive = true;
      }

      // Soft warm doorway threshold glow when stepping through a painted door (zero flat geometric blocks)
      if (state.doorTransition && rec?.feathered) {
        const prog = clamp((now - state.doorTransition.start) / state.doorTransition.duration, 0, 1);
        const door = state.doorTransition.door;
        const cx = dr.dx + (door.box.x + door.box.w * 0.5) * dr.dw;
        const cy = dr.dy + (door.box.y + door.box.h * 0.5) * dr.dh;
        const rad = Math.max(door.box.w * dr.dw, door.box.h * dr.dh) * 0.72;
        const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad);
        const tint = door.kind === 'portal-galaxy'
          ? `rgba(182, 206, 255, ${(0.42 * Math.sin(prog * Math.PI)).toFixed(3)})`
          : door.kind === 'portal-mountain'
            ? `rgba(232, 245, 255, ${(0.46 * Math.sin(prog * Math.PI)).toFixed(3)})`
            : `rgba(255, 234, 184, ${(0.44 * Math.sin(prog * Math.PI)).toFixed(3)})`;
        glow.addColorStop(0, tint);
        glow.addColorStop(1, 'rgba(255, 234, 184, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();

        if (prog >= 1) {
          const done = state.doorTransition.onDone;
          state.doorTransition = null;
          done();
          return;
        }
        animActive = true;
      }
    }

    if (cameraMoving || animActive) {
      requestRender();
    }
  }

  window.addEventListener('resize', () => {
    syncHeaderHeight();
    state.hotspotsDirty = true;
    syncHotspots(false);
    requestRender();
  });

  syncSoundButton();
  updateRoomTabsUI();
  setCaption(null);
  syncHotspots(true);
  triggerFirstVisitSweep('study');
  requestRender();
}

initHouseV7().catch((err) => {
  console.error('Failed to initialize House v7:', err);
});
