// Homepage v7 Spatial World Engine (/lab/house/)
// 4-Room Cutaway House + 2 Exterior Portals, Continuous 3-Scale Optical Zoom (0.52x <-> 1.0-1.65x <-> 2.6x),
// Hinged Door Physics, Lazy-Loaded Per-Room Artwork & Modules, Synchronized Keyboard Hotspots, Zero Modals, Zero Bottom Bar.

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

// Softly feather outer 5% parchment rim so 4:3 room cutaways sit seamlessly on any viewport aspect ratio
function buildFeatheredCutaway(img) {
  const w = img.naturalWidth || IMG_W;
  const h = img.naturalHeight || IMG_H;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0, w, h);

  const rx = Math.round(w * 0.065);
  const ry = Math.round(h * 0.055);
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

async function initHouseV7() {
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
  if (!canvas || !hotspotLayer || !closeupStage || !closeupMount) return;

  const data = await fetch('/lab/house-v7-data.json').then((r) => {
    if (!r.ok) throw new Error(`Failed to load house-v7-data.json (${r.status})`);
    return r.json();
  });

  const ctx = canvas.getContext('2d');
  const sfx = createHouseV7Sfx();
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const roomsById = new Map(data.rooms.map((r) => [r.id, r]));
  const stationsById = new Map(data.stations.map((s) => [s.id, s]));

  // Lazy-loaded room image cache (only study-v7.webp loads at startup!)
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
      syncHotspots(true);
    };
    img.src = room.art;
    roomImages.set(roomId, entry);
    return null;
  }

  const state = {
    mode: 'room', // 'floorplan' | 'room' | 'station' | 'portal'
    room: 'study',
    zoom: 1.0,
    targetZoom: 1.0,
    // Normalized camera anchor inside the 1152x864 room painting (0.5, 0.5 = centered)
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
    // Hinged door opening animation state
    doorAnim: null, // { door, progress: 0..1, start: ts, onDone }
    // Factory pneumatic capsule pulse in room view
    pipePulse: 0,
    mountedView: null,
    hotspotsDirty: true,
  };

  motionQuery.addEventListener('change', (e) => {
    state.reducedMotion = e.matches;
  });

  // Start fetching ONLY the initial Study room cutaway
  ensureRoomArt('study');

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
          ? '全屋剖面总览 (0.52x) · 点击任意房间或放大镜进入探索'
          : 'Whole-House Cutaway (0.52x) · Click or zoom into any wing to enter';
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

  // Compute where the current 1152x864 room painting lands on the viewport canvas
  function computeRoomDrawRect(vw, vh, zoomVal, px, py) {
    const pad = vw < 640 ? 0.98 : 0.93;
    const fitScale = Math.min((vw * pad) / IMG_W, (vh * pad) / IMG_H);
    const scale = fitScale * zoomVal;
    const dw = IMG_W * scale;
    const dh = IMG_H * scale;
    const dx = vw * 0.5 - px * dw;
    const dy = vh * 0.52 - py * dh;
    return { dx, dy, dw, dh, scale };
  }

  // Compute 2x2 Floor Plan cards when zoomed out to 0.52x
  function computeFloorplanRects(vw, vh) {
    const isPortrait = vw < 700;
    const topSafe = isPortrait ? 104 : 78;
    const availW = vw - (isPortrait ? 20 : 72);
    const availH = vh - topSafe - 20;
    const gap = isPortrait ? 8 : 18;
    const cellW = (availW - gap) / 2;
    const cellH = (availH - gap) / 2;
    const scale = Math.min(cellW / IMG_W, cellH / IMG_H);
    const rw = IMG_W * scale;
    const rh = IMG_H * scale;
    const totalW = rw * 2 + gap;
    const totalH = rh * 2 + gap;
    const startX = (vw - totalW) * 0.5;
    const startY = topSafe + (availH - totalH) * 0.5;

    return data.rooms.map((r) => ({
      room: r,
      x: startX + r.grid.col * (rw + gap),
      y: startY + r.grid.row * (rh + gap),
      w: rw,
      h: rh,
    }));
  }

  // Switch to Whole-House Floor Plan (0.52x zoom-out)
  function enterFloorPlan() {
    closeActiveOverlay(false);
    state.mode = 'floorplan';
    state.targetZoom = 0.52;
    state.targetPanX = 0.5;
    state.targetPanY = 0.5;
    if (state.reducedMotion) state.zoom = 0.52;
    // Lazy-load all 4 room cutaways when viewing the 2x2 blueprint
    for (const r of data.rooms) ensureRoomArt(r.id);
    updateRoomTabsUI();
    setCaption(null);
    syncHotspots(true);
  }

  // Switch to a specific Room at 1.0x
  function enterRoom(roomId, { viaDoor = false } = {}) {
    if (!roomsById.has(roomId)) return;
    closeActiveOverlay(false);
    ensureRoomArt(roomId);
    state.mode = 'room';
    state.room = roomId;
    state.targetZoom = 1.0;
    state.targetPanX = 0.5;
    state.targetPanY = 0.5;
    if (state.reducedMotion || !viaDoor) {
      state.zoom = state.reducedMotion ? 1.0 : Math.min(state.zoom, 0.88);
      state.panX = 0.5;
      state.panY = 0.5;
    }
    if (roomId === 'factory') state.pipePulse = 0.01;
    updateRoomTabsUI();
    setCaption(null);
    syncHotspots(true);
  }

  // Animate a hinged door leaf swinging open in-world before crossing its threshold
  function activateDoor(door) {
    state.lastFocusedHotspotId = door.id;
    sfx.playDoorOpen(door.kind);

    const finishDoor = () => {
      state.doorAnim = null;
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

    // Smoothly dolly toward the doorway while its wooden leaf swings open on hinges
    state.targetPanX = door.box.x + door.box.w * 0.5;
    state.targetPanY = door.box.y + door.box.h * 0.5;
    state.targetZoom = 1.65;
    state.doorAnim = {
      door,
      start: performance.now(),
      duration: 420,
      onDone: finishDoor,
    };
  }

  // Open an in-world close-up station at 2.6x optical zoom
  async function openStation(stationId) {
    const station = stationsById.get(stationId);
    if (!station) return;
    state.lastFocusedHotspotId = stationId;
    state.mode = 'station';
    state.activeStationId = stationId;
    state.targetPanX = station.box.x + station.box.w * 0.5;
    state.targetPanY = station.box.y + station.box.h * 0.5;
    state.targetZoom = 2.6;
    if (state.reducedMotion) {
      state.panX = state.targetPanX;
      state.panY = state.targetPanY;
      state.zoom = 2.6;
    }
    syncHotspots(true);

    if (state.mountedView) {
      state.mountedView.destroy();
      state.mountedView = null;
    }

    const delayMs = state.reducedMotion ? 0 : 210;
    setTimeout(async () => {
      if (state.mode !== 'station' || state.activeStationId !== stationId) return;
      closeupStage.hidden = false;
      closeupStage.classList.add('is-open');

      const commonOpts = {
        station,
        data,
        getLang: getLabLang,
        sfx,
        reducedMotion: state.reducedMotion,
        onExit: () => stepBackToRoom(),
        onSwitchStation: (nextId) => {
          const nextSt = stationsById.get(nextId);
          if (nextSt) {
            state.activeStationId = nextId;
            state.panX = nextSt.box.x + nextSt.box.w * 0.5;
            state.panY = nextSt.box.y + nextSt.box.h * 0.5;
            state.targetPanX = state.panX;
            state.targetPanY = state.panY;
          }
        },
      };

      if (station.room === 'study' || station.room === 'workshop') {
        const mod = await import('./stations-study-workshop.js');
        state.mountedView = mod.mountStudyOrWorkshopStation(closeupMount, commonOpts);
      } else {
        const mod = await import('./stations-studio-factory.js');
        state.mountedView = mod.mountStudioOrFactoryStation(closeupMount, commonOpts);
      }
      closeupMount.querySelector('button, [href], input, [tabindex="0"]')?.focus({ preventScroll: true });
    }, delayMs);
  }

  // Open Portal A (Snowy Mountains) or Portal B (Milky Way & Travel Globe)
  async function openPortal(portalId) {
    state.mode = 'portal';
    state.activePortalId = portalId;
    state.targetZoom = 2.6;
    syncHotspots(true);

    if (state.mountedView) {
      state.mountedView.destroy();
      state.mountedView = null;
    }

    closeupStage.hidden = false;
    closeupStage.classList.add('is-open');

    if (portalId === 'mountains') {
      const mod = await import('./mountain-portal.js');
      state.mountedView = mod.mountMountainPortal(closeupMount, {
        data,
        getLang: getLabLang,
        sfx,
        reducedMotion: state.reducedMotion,
        onExit: () => stepBackToRoom(),
      });
    } else if (portalId === 'galaxy') {
      const mod = await import('./globe-portal.js');
      state.mountedView = await mod.mountGalaxyGlobePortal(closeupMount, {
        data,
        getLang: getLabLang,
        sfx,
        reducedMotion: state.reducedMotion,
        onExit: () => stepBackToRoom(),
      });
    }
    closeupMount.querySelector('button, [tabindex="0"]')?.focus({ preventScroll: true });
  }

  function closeActiveOverlay(restoreFocus = true) {
    if (state.mountedView) {
      state.mountedView.destroy();
      state.mountedView = null;
    }
    closeupStage.classList.remove('is-open');
    closeupStage.hidden = true;
    closeupMount.innerHTML = '';
    state.activeStationId = null;
    state.activePortalId = null;
    if (restoreFocus && state.lastFocusedHotspotId) {
      requestAnimationFrame(() => {
        hotspotLayer.querySelector(`[data-hotspot-id="${state.lastFocusedHotspotId}"]`)?.focus({ preventScroll: true });
      });
    }
  }

  function stepBackToRoom() {
    const wasInOverlay = state.mode === 'station' || state.mode === 'portal';
    closeActiveOverlay(true);
    state.mode = 'room';
    if (wasInOverlay && !state.reducedMotion) {
      state.zoom = 1.95;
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
  }

  // Build semantic keyboard/pointer hotspot buttons aligned over the live canvas
  function syncHotspots(rebuildDom = false) {
    const rect = canvas.getBoundingClientRect();
    const vw = rect.width;
    const vh = rect.height;
    if (!vw || !vh) return;
    const isZh = getLabLang() === 'zh';

    if (state.mode === 'station' || state.mode === 'portal') {
      hotspotLayer.innerHTML = '';
      return;
    }

    if (state.mode === 'floorplan') {
      const cells = computeFloorplanRects(vw, vh);
      if (rebuildDom || hotspotLayer.dataset.mode !== 'floorplan') {
        hotspotLayer.dataset.mode = 'floorplan';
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
          el.style.left = `${c.x.toFixed(1)}px`;
          el.style.top = `${c.y.toFixed(1)}px`;
          el.style.width = `${c.w.toFixed(1)}px`;
          el.style.height = `${c.h.toFixed(1)}px`;
        }
      });
      return;
    }

    // Room mode hotspots: stations + hinged doors
    const room = roomsById.get(state.room);
    if (!room) return;
    const roomStations = data.stations.filter((s) => s.room === state.room);
    const items = [
      ...roomStations.map((s) => ({ kind: 'station', id: s.id, box: s.box, secret: Boolean(s.secret), item: s })),
      ...room.doors.map((d) => ({ kind: 'door', id: d.id, box: d.box, secret: false, item: d })),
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
          if (found && !found.secret) setCaption(found.item);
          else if (found && found.secret) setCaption({ label: { en: 'A faint seam in the oak wainscot...', zh: '护墙板接缝处似乎藏着一枚暗扣…' } });
        });
        btn.addEventListener('mouseleave', () => {
          if (state.hoveredId === id) {
            state.hoveredId = null;
            setCaption(null);
          }
        });
        btn.addEventListener('focus', () => {
          state.focusedId = id;
          if (found) setCaption(found.item);
        });
        btn.addEventListener('blur', () => {
          if (state.focusedId === id) {
            state.focusedId = null;
            setCaption(null);
          }
        });
        btn.addEventListener('click', () => {
          if (state.doorAnim) return;
          if (kind === 'station') openStation(id);
          else if (found) activateDoor(found.item);
        });
      });
    }

    const dr = computeRoomDrawRect(vw, vh, state.zoom, state.panX, state.panY);
    for (const it of items) {
      const el = hotspotLayer.querySelector(`[data-hotspot-id="${it.id}"]`);
      if (!el) continue;
      const lx = dr.dx + it.box.x * dr.dw;
      const ly = dr.dy + it.box.y * dr.dh;
      const lw = it.box.w * dr.dw;
      const lh = it.box.h * dr.dh;
      el.style.left = `${lx.toFixed(1)}px`;
      el.style.top = `${ly.toFixed(1)}px`;
      el.style.width = `${lw.toFixed(1)}px`;
      el.style.height = `${lh.toFixed(1)}px`;
    }
  }

  // Optical Zoom controls (Wheel, Trackpad Pinch, Touch Pinch, Top-Left +/- Buttons, Keyboard)
  function adjustOpticalZoom(deltaFactor, clientX = null, clientY = null) {
    if (state.doorAnim) return;
    if (state.mode === 'station' || state.mode === 'portal') {
      if (deltaFactor < 0.92) stepBackToRoom();
      return;
    }

    if (state.mode === 'floorplan') {
      if (deltaFactor > 1.05) {
        // Zoom into whichever room wing is under the pointer (or current active room)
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

    const nextZoom = clamp(state.targetZoom * deltaFactor, 0.68, 2.05);
    if (nextZoom < 0.76) {
      enterFloorPlan();
      return;
    }

    // Focal-point zoom toward pointer
    const rect = canvas.getBoundingClientRect();
    if (clientX !== null && clientY !== null && rect.width > 0) {
      const dr = computeRoomDrawRect(rect.width, rect.height, state.zoom, state.panX, state.panY);
      const u = clamp((clientX - rect.left - dr.dx) / dr.dw, 0.12, 0.88);
      const v = clamp((clientY - rect.top - dr.dy) / dr.dh, 0.12, 0.88);
      const weight = deltaFactor > 1 ? 0.28 : 0.18;
      state.targetPanX = clamp(lerp(state.targetPanX, u, weight), 0.22, 0.78);
      state.targetPanY = clamp(lerp(state.targetPanY, v, weight), 0.22, 0.78);

      // If zooming deeply (>1.82x) directly onto a station, enter that station!
      if (nextZoom > 1.82) {
        const hitSt = data.stations.find(
          (s) => s.room === state.room && u >= s.box.x && u <= s.box.x + s.box.w && v >= s.box.y && v <= s.box.y + s.box.h
        );
        if (hitSt) {
          openStation(hitSt.id);
          return;
        }
      }
    }

    state.targetZoom = Math.min(1.68, nextZoom);
    if (state.targetZoom <= 1.03) {
      state.targetPanX = 0.5;
      state.targetPanY = 0.5;
    }
    if (state.reducedMotion) {
      state.zoom = state.targetZoom;
      state.panX = state.targetPanX;
      state.panY = state.targetPanY;
    }
  }

  // Wheel & trackpad pinch listener on the stage
  const stageEl = document.getElementById('v7-stage');
  stageEl.addEventListener('wheel', (e) => {
    if (state.mode === 'station' || state.mode === 'portal') {
      if (e.ctrlKey && e.deltaY > 18) {
        e.preventDefault();
        stepBackToRoom();
      }
      return;
    }
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    adjustOpticalZoom(factor, e.clientX, e.clientY);
  }, { passive: false });

  // Drag-pan when zoomed in (zoom > 1.04) & two-finger touch pinch-to-zoom on mobile
  let panDrag = null;
  let pinchDist = null;

  stageEl.addEventListener('touchstart', (e) => {
    if (state.mode !== 'room' && state.mode !== 'floorplan') return;
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchDist = Math.hypot(dx, dy);
    }
  }, { passive: true });

  stageEl.addEventListener('touchmove', (e) => {
    if (state.mode !== 'room' && state.mode !== 'floorplan') return;
    if (e.touches.length === 2 && pinchDist) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const nextDist = Math.hypot(dx, dy);
      if (Math.abs(nextDist - pinchDist) > 8) {
        const cx = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
        const cy = (e.touches[0].clientY + e.touches[1].clientY) * 0.5;
        adjustOpticalZoom(nextDist > pinchDist ? 1.08 : 0.92, cx, cy);
        pinchDist = nextDist;
      }
    }
  }, { passive: false });

  stageEl.addEventListener('touchend', () => { pinchDist = null; });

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
    state.targetPanX = clamp(nx, 0.22, 0.78);
    state.targetPanY = clamp(ny, 0.22, 0.78);
  });
  window.addEventListener('pointerup', () => { panDrag = null; });

  // Top-bar room switcher, zoom buttons, and sound toggle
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
      if (pickId && stationsById.has(pickId) && state.targetZoom >= 1.3) {
        openStation(pickId);
      } else {
        adjustOpticalZoom(1.25);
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
    soundBtn.setAttribute(
      'aria-label',
      on
        ? (isZh ? '关闭环境与器物音效（当前已开启）' : 'Mute physical sound effects (currently on)')
        : (isZh ? '开启环境与器物音效（默认静音）' : 'Enable physical sound effects (muted by default)')
    );
    if (soundLabel) {
      soundLabel.textContent = on ? (isZh ? '音效：开' : 'Sound On') : (isZh ? '静音' : 'Muted');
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
      }
      return;
    }
    if (inField) return;
    if (e.key === '=' || e.key === '+') { e.preventDefault(); zoomInBtn?.click(); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomOutBtn?.click(); }
    else if (e.key === '0') { e.preventDefault(); enterFloorPlan(); }
    else if (e.key === '1') { e.preventDefault(); enterRoom('study'); }
    else if (e.key === '2') { e.preventDefault(); enterRoom('workshop'); }
    else if (e.key === '3') { e.preventDefault(); enterRoom('studio'); }
    else if (e.key === '4') { e.preventDefault(); enterRoom('factory'); }
  });

  // Language switch synchronization
  window.addEventListener('lab:langchange', () => {
    syncSoundButton();
    setCaption(null);
    syncHotspots(true);
    if (state.mountedView?.refreshLang) state.mountedView.refreshLang();
  });

  // Draw hinged door leaf physically pivoting open around its wall hinge
  function drawHingedDoorSwing(rawImg, dr, door, progress) {
    const sx = door.box.x * (rawImg.naturalWidth || IMG_W);
    const sy = door.box.y * (rawImg.naturalHeight || IMG_H);
    const sw = door.box.w * (rawImg.naturalWidth || IMG_W);
    const sh = door.box.h * (rawImg.naturalHeight || IMG_H);

    const dx = dr.dx + door.box.x * dr.dw;
    const dy = dr.dy + door.box.y * dr.dh;
    const dw = door.box.w * dr.dw;
    const dh = door.box.h * dr.dh;

    // 1. Paint what lies BEYOND the opening doorway threshold
    ctx.save();
    ctx.beginPath();
    ctx.rect(dx + dw * 0.08, dy + dh * 0.05, dw * 0.84, dh * 0.91);
    ctx.clip();

    if (door.kind === 'portal-galaxy') {
      const g = ctx.createLinearGradient(dx, dy, dx + dw, dy + dh);
      g.addColorStop(0, '#0d152b');
      g.addColorStop(0.55, '#1d284c');
      g.addColorStop(1, '#3b2c52');
      ctx.fillStyle = g;
      ctx.fillRect(dx, dy, dw, dh);
      // Tiny gleaming stars visible through the opening astrolabe doorway
      ctx.fillStyle = '#fff5d6';
      for (let i = 0; i < 14; i++) {
        const px = dx + ((i * 37 + 11) % 82 + 9) * 0.01 * dw;
        const py = dy + ((i * 53 + 17) % 84 + 8) * 0.01 * dh;
        ctx.beginPath();
        ctx.arc(px, py, (i % 2) + 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (door.kind === 'portal-mountain') {
      const g = ctx.createLinearGradient(dx, dy, dx, dy + dh);
      g.addColorStop(0, '#9fc4df');
      g.addColorStop(0.55, '#eef4f8');
      g.addColorStop(1, '#cfa97e');
      ctx.fillStyle = g;
      ctx.fillRect(dx, dy, dw, dh);
    } else {
      const g = ctx.createLinearGradient(dx, dy, dx, dy + dh);
      g.addColorStop(0, '#f8e6c2');
      g.addColorStop(1, '#c9965c');
      ctx.fillStyle = g;
      ctx.fillRect(dx, dy, dw, dh);
    }
    ctx.restore();

    // 2. Foreshorten & shear the painted door leaf around its left or right hinge
    const swing = Math.sin(progress * Math.PI * 0.5);
    const widthFactor = Math.max(0.14, 1 - swing * 0.82);
    const skewY = (door.hinge === 'right' ? 1 : -1) * swing * 0.28;

    ctx.save();
    if (door.hinge === 'right') {
      ctx.translate(dx + dw * 0.92, dy);
      ctx.transform(-widthFactor, skewY, 0, 1, 0, 0);
      ctx.drawImage(rawImg, sx, sy, sw, sh, 0, 0, dw * 0.86, dh);
    } else {
      ctx.translate(dx + dw * 0.08, dy);
      ctx.transform(widthFactor, skewY, 0, 1, 0, 0);
      ctx.drawImage(rawImg, sx, sy, sw, sh, 0, 0, dw * 0.86, dh);
    }
    ctx.restore();
  }

  // Main render loop
  let lastW = 0;
  let lastH = 0;

  function renderFrame(now) {
    const rect = canvas.getBoundingClientRect();
    const vw = Math.round(rect.width);
    const vh = Math.round(rect.height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    if (vw > 0 && vh > 0 && (canvas.width !== Math.round(vw * dpr) || canvas.height !== Math.round(vh * dpr))) {
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      lastW = vw;
      lastH = vh;
      state.hotspotsDirty = true;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Warm cold-press cotton parchment background (#EFE4CE)
    ctx.fillStyle = '#efe4ce';
    ctx.fillRect(0, 0, vw, vh);

    // Smooth camera interpolation
    const damp = state.reducedMotion ? 1 : 0.14;
    const prevZoom = state.zoom;
    const prevPanX = state.panX;
    const prevPanY = state.panY;
    state.zoom = lerp(state.zoom, state.targetZoom, damp);
    state.panX = lerp(state.panX, state.targetPanX, damp);
    state.panY = lerp(state.panY, state.targetPanY, damp);

    if (Math.abs(state.zoom - prevZoom) > 0.0008 || Math.abs(state.panX - prevPanX) > 0.0005 || Math.abs(state.panY - prevPanY) > 0.0005 || state.hotspotsDirty) {
      state.hotspotsDirty = false;
      syncHotspots(false);
    }

    if (zoomReadout) {
      const disp = state.mode === 'floorplan' ? '0.5x' : (state.mode === 'station' || state.mode === 'portal' ? '2.6x' : `${state.zoom.toFixed(1)}x`);
      if (zoomReadout.textContent !== disp) zoomReadout.textContent = disp;
    }

    if (state.mode === 'floorplan') {
      const cells = computeFloorplanRects(vw, vh);

      // Architectural dashed brass threshold lines linking the 4 cutaway wings
      if (cells.length === 4) {
        ctx.save();
        ctx.strokeStyle = 'rgba(124, 77, 43, 0.34)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 5]);
        // Horizontal Study <-> Workshop and Studio <-> Factory
        ctx.beginPath();
        ctx.moveTo(cells[0].x + cells[0].w * 0.84, cells[0].y + cells[0].h * 0.52);
        ctx.lineTo(cells[1].x + cells[1].w * 0.18, cells[1].y + cells[1].h * 0.52);
        ctx.moveTo(cells[2].x + cells[2].w * 0.84, cells[2].y + cells[2].h * 0.52);
        ctx.lineTo(cells[3].x + cells[3].w * 0.18, cells[3].y + cells[3].h * 0.52);
        // Vertical Study <-> Studio and Workshop <-> Factory
        ctx.moveTo(cells[0].x + cells[0].w * 0.50, cells[0].y + cells[0].h * 0.88);
        ctx.lineTo(cells[2].x + cells[2].w * 0.50, cells[2].y + cells[2].h * 0.14);
        ctx.moveTo(cells[1].x + cells[1].w * 0.50, cells[1].y + cells[1].h * 0.88);
        ctx.lineTo(cells[3].x + cells[3].w * 0.50, cells[3].y + cells[3].h * 0.14);
        ctx.stroke();
        ctx.restore();
      }

      for (const c of cells) {
        const rec = ensureRoomArt(c.room.id);
        if (rec?.feathered) {
          ctx.drawImage(rec.feathered, c.x, c.y, c.w, c.h);
        }
      }
    } else {
      const rec = ensureRoomArt(state.room);
      const dr = computeRoomDrawRect(vw, vh, state.zoom, state.panX, state.panY);
      if (rec?.feathered) {
        ctx.drawImage(rec.feathered, dr.dx, dr.dy, dr.dw, dr.dh);

        // Cause-driven physical ambient detail: subtle brass capsule traveling along Factory overhead pipe on arrival
        if (state.room === 'factory' && state.pipePulse > 0 && state.pipePulse < 1 && !state.reducedMotion) {
          state.pipePulse = Math.min(1, state.pipePulse + 0.012);
          const p = state.pipePulse;
          const pathPts = [
            [0.355, 0.255],
            [0.355, 0.205],
            [0.498, 0.130],
            [0.655, 0.220],
            [0.655, 0.268],
          ];
          const segF = p * (pathPts.length - 1);
          const idx = Math.min(pathPts.length - 2, Math.floor(segF));
          const frac = segF - idx;
          const ux = lerp(pathPts[idx][0], pathPts[idx + 1][0], frac);
          const uy = lerp(pathPts[idx][1], pathPts[idx + 1][1], frac);
          ctx.save();
          ctx.fillStyle = '#e7b85c';
          ctx.strokeStyle = '#2b1d14';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(dr.dx + ux * dr.dw, dr.dy + uy * dr.dh, Math.max(4, 5 * state.zoom), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        // Active hinged door animation
        if (state.doorAnim) {
          const prog = clamp((now - state.doorAnim.start) / state.doorAnim.duration, 0, 1);
          drawHingedDoorSwing(rec.img, dr, state.doorAnim.door, prog);
          if (prog >= 1) {
            const done = state.doorAnim.onDone;
            state.doorAnim = null;
            done();
          }
        }
      }
    }

    requestAnimationFrame(renderFrame);
  }

  window.addEventListener('resize', () => {
    state.hotspotsDirty = true;
    syncHotspots(false);
  });

  syncSoundButton();
  updateRoomTabsUI();
  setCaption(null);
  syncHotspots(true);
  requestAnimationFrame(renderFrame);
}

initHouseV7().catch((err) => {
  console.error('Failed to initialize House v7:', err);
});
