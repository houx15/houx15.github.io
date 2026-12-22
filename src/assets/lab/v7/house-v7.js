// Homepage v7 Spatial World Engine (/lab/house/)
// Unified 4-Room Cutaway House Floor Plan (floorplan-v7.webp) + 4 Connected Room Paintings + 2 Exterior Portals,
// True Isometric Hinged Door Swings Revealing Painted Scenes Beyond, Symmetric Continuous Optical Zoom,
// Demand-Driven Idle-Zero Render Loop, Centralized AbortController Lifecycle, Full-Width Mobile Switcher & Portrait Fit.

import { getLabLang } from '../lab-common.js';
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

// Cache exact 4-corner isometric door-leaf cutouts so zero wall or floor triangles ever move with the door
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

  const sprite = {
    canvas: c,
    cw,
    ch,
    lyTop0,
    lyTop1,
    lyBot0,
    lyBot1,
    archPad,
  };
  doorSpriteCache.set(key, sprite);
  return sprite;
}

// Cache cosine-feathered elliptical gouache patches of furniture stations so focused objects lift smoothly without rectangular edges
const stationPatchCache = new Map();
function getStationPatch(roomImg, station) {
  const key = `${roomImg.src}:${station.id}`;
  if (stationPatchCache.has(key)) return stationPatchCache.get(key);

  const iw = roomImg.naturalWidth || IMG_W;
  const ih = roomImg.naturalHeight || IMG_H;
  const padX = station.box.w * 0.14;
  const padY = station.box.h * 0.12;
  const ux = clamp(station.box.x - padX, 0, 1);
  const uy = clamp(station.box.y - padY, 0, 1);
  const uw = clamp(station.box.x + station.box.w + padX, 0, 1) - ux;
  const uh = clamp(station.box.y + station.box.h + padY, 0, 1) - uy;

  const cw = Math.max(24, Math.round(uw * iw));
  const ch = Math.max(24, Math.round(uh * ih));
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const g = c.getContext('2d');
  g.drawImage(roomImg, ux * iw, uy * ih, uw * iw, uh * ih, 0, 0, cw, ch);

  const imgData = g.getImageData(0, 0, cw, ch);
  const px = imgData.data;
  for (let y = 0; y < ch; y++) {
    const ny = (y + 0.5) / ch * 2 - 1;
    for (let x = 0; x < cw; x++) {
      const nx = (x + 0.5) / cw * 2 - 1;
      // Super-ellipse norm (p=2.6) preserves furniture silhouette while softly feathering outer margin
      const r = Math.pow(Math.pow(Math.abs(nx), 2.6) + Math.pow(Math.abs(ny), 2.6), 1 / 2.6);
      const t = clamp((1.02 - r) / 0.36, 0, 1);
      const alpha = 0.5 - 0.5 * Math.cos(Math.PI * t);
      px[(y * cw + x) * 4 + 3] = Math.round(px[(y * cw + x) * 4 + 3] * alpha);
    }
  }
  g.putImageData(imgData, 0, 0);

  const patch = { canvas: c, ux, uy, uw, uh };
  stationPatchCache.set(key, patch);
  return patch;
}

async function initHouseV7() {
  const stageEl = document.getElementById('v7-stage');
  const canvas = document.getElementById('v7-canvas');
  const hotspotLayer = document.getElementById('v7-hotspot-layer');
  const closeupStage = document.getElementById('v7-closeup-stage');
  const closeupMount = document.getElementById('v7-closeup-mount');
  const mapTokenBtn = document.getElementById('v7-map-token');
  const soundBtn = document.getElementById('v7-sound-btn');
  const soundLabel = document.getElementById('v7-sound-label');
  if (!stageEl || !canvas || !hotspotLayer || !closeupStage || !closeupMount) return;

  const data = await fetch('/lab/house-v7-data.json').then((r) => {
    if (!r.ok) throw new Error(`Failed to load house-v7-data.json (${r.status})`);
    return r.json();
  });

  const ctx = canvas.getContext('2d');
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

  // Lazy-loaded room & unified floorplan artwork cache (only study-v7.webp loads at startup)
  const roomImages = new Map();
  function ensureArtRecord(key, url) {
    if (!url) return null;
    const rec = roomImages.get(key);
    if (rec) return rec.ready ? rec : null;
    const img = new Image();
    const entry = { img, ready: false };
    img.onload = () => {
      entry.ready = true;
      state.hotspotsDirty = true;
      syncHotspots(true);
      requestRender();
    };
    img.src = url;
    roomImages.set(key, entry);
    return null;
  }

  function ensureRoomArt(roomId) {
    const room = roomsById.get(roomId);
    return room ? ensureArtRecord(roomId, room.art) : null;
  }

  function ensureFloorplanArt() {
    return ensureArtRecord('__floorplan__', data.floorplanArt || '/assets/lab/v7/art/floorplan-v7.webp');
  }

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
    pressedId: null,
    lastInputWasKeyboard: false,
    activeStationId: null,
    activePortalId: null,
    lastFocusedHotspotId: null,
    reducedMotion: motionQuery.matches,
    doorSwing: null, // { door, destImg, start, duration, onDone }
    mountedView: null,
    overlayAbort: null,
    openSeq: 0,
    closeTimer: 0,
    lastFrameAt: 0,
    stationFullyOpaque: false,
    hotspotsDirty: true,
  };

  // Damped per-object/door/wing focus & press intensities ({ focus: 0..1, press: 0..1 })
  const focusStates = new Map();
  function markFocusTargetNoSchedule(id) {
    if (id && !focusStates.has(id)) {
      focusStates.set(id, { focus: 0, press: 0 });
    }
  }
  function markFocusTarget(id) {
    markFocusTargetNoSchedule(id);
    requestRender();
  }

  window.addEventListener('pointerdown', () => {
    state.lastInputWasKeyboard = false;
  }, { passive: true });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' || e.key.startsWith('Arrow') || e.key === 'Enter' || e.key === ' ') {
      state.lastInputWasKeyboard = true;
    }
  }, { passive: true });
  window.addEventListener('pointerup', () => {
    if (state.pressedId) {
      state.pressedId = null;
      requestRender();
    }
  });
  window.addEventListener('pointercancel', () => {
    if (state.pressedId) {
      state.pressedId = null;
      requestRender();
    }
  });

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
      if (u) {
        preloadImageAsset(u).then(() => {
          if (state.hoveredId === d.id || state.pressedId === d.id) requestRender();
        });
      }
    }
  }

  ensureRoomArt('study');
  preloadRoomDoorDestinations('study');

  function computeBaseScale(vw, vh, isFloorplan = false) {
    const isPortraitPhone = vw < vh * 0.82;
    if (isFloorplan && isPortraitPhone) {
      // Keep all 4 connected rooms across x=0.175..0.825 fully visible across 390px phone width
      return (vw * 1.48) / IMG_W;
    }
    // 100% full-bleed edge-to-edge cover framing for all rooms on BOTH desktop (1440x900) AND phone (390x844)!
    // Zero top/bottom letterbox bars; portrait phones pan horizontally across u=0..1 with 1 finger.
    return Math.max(vw / IMG_W, vh / IMG_H);
  }

  function computeRoomDrawRect(vw, vh, zoomVal, px, py, isFloorplan = false) {
    const fitScale = computeBaseScale(vw, vh, isFloorplan);
    const scale = fitScale * zoomVal;
    const dw = IMG_W * scale;
    const dh = IMG_H * scale;
    const dx = vw * 0.5 - px * dw;
    const dy = vh * 0.5 - py * dh;
    return { dx, dy, dw, dh, scale };
  }

  function clampPanForZoom(px, py, z, isFloorplan = false) {
    const rect = canvas.getBoundingClientRect();
    const vw = rect.width || window.innerWidth || 1440;
    const vh = rect.height || window.innerHeight || 900;
    const fitScale = computeBaseScale(vw, vh, isFloorplan);
    const dw = IMG_W * fitScale * z;
    const dh = IMG_H * fitScale * z;
    const maxOffsetX = dw > vw + 1 ? (dw - vw) / (2 * dw) : 0;
    const maxOffsetY = dh > vh + 1 ? (dh - vh) / (2 * dh) : 0;
    return {
      x: clamp(px, 0.5 - maxOffsetX, 0.5 + maxOffsetX),
      y: clamp(py, 0.5 - maxOffsetY, 0.5 + maxOffsetY),
    };
  }

  function updateRoomTabsUI() {
    if (mapTokenBtn) {
      const inMap = state.mode === 'floorplan';
      mapTokenBtn.classList.toggle('is-active', inMap);
      mapTokenBtn.setAttribute('aria-pressed', inMap ? 'true' : 'false');
    }
  }

  function setCaption() {}

  function triggerAffordanceSweep() {
    if (state.reducedMotion) return;
    requestAnimationFrame(() => {
      hotspotLayer.classList.remove('is-affordance-sweep');
      void hotspotLayer.offsetWidth;
      hotspotLayer.classList.add('is-affordance-sweep');
    });
  }

  function enterFloorPlan() {
    closeActiveOverlay(false, { animate: false });
    stageEl.classList.remove('is-focusing-object');
    focusStates.clear();
    state.hoveredId = null;
    state.focusedId = null;
    state.pressedId = null;
    ensureFloorplanArt();
    state.mode = 'floorplan';
    state.zoom = state.reducedMotion ? 1.0 : Math.max(0.88, Math.min(1.12, state.zoom));
    state.targetZoom = 1.0;
    state.panX = 0.5;
    state.panY = 0.5;
    state.targetPanX = 0.5;
    state.targetPanY = 0.5;
    updateRoomTabsUI();
    setCaption(null);
    syncHotspots(true);
    requestRender();
  }

  function enterRoom(roomId, { viaDoor = false } = {}) {
    if (!roomsById.has(roomId)) return;
    closeActiveOverlay(false, { animate: false });
    stageEl.classList.remove('is-focusing-object');
    focusStates.clear();
    state.hoveredId = null;
    state.focusedId = null;
    state.pressedId = null;
    ensureRoomArt(roomId);
    preloadRoomDoorDestinations(roomId);
    state.mode = 'room';
    state.room = roomId;
    state.targetZoom = 1.0;
    state.targetPanX = 0.5;
    state.targetPanY = 0.5;
    state.zoom = state.reducedMotion ? 1.0 : (viaDoor ? 0.95 : 0.93);
    state.panX = 0.5;
    state.panY = 0.5;

    updateRoomTabsUI();
    setCaption(null);
    syncHotspots(true);
    triggerAffordanceSweep();
    requestRender();
  }

  // Real Hinged Isometric Wooden Door Opening: swings the painted wooden door leaf on its vertical hinge
  // to reveal the actual painted destination room or mountain/galaxy vista behind the doorway!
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
        openPortal(door.to);
      } else {
        enterRoom(door.to, { viaDoor: true });
      }
    };

    if (state.reducedMotion || !door.leaf) {
      finishDoor();
      return;
    }

    const destImg = await preloadImageAsset(destUrl);
    if (state.mode !== 'room') return;

    const clamped = clampPanForZoom(
      door.box.x + door.box.w * 0.5,
      door.box.y + door.box.h * 0.5,
      1.42
    );
    state.targetPanX = clamped.x;
    state.targetPanY = clamped.y;
    state.targetZoom = 1.42;
    state.doorSwing = {
      door,
      destImg,
      start: performance.now(),
      duration: 620,
      onDone: finishDoor,
    };
    requestRender();
  }

  // Perspective-correct subdivided triangle quad renderer (zero vertical-strip sawtooth on diagonal door straps!)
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

    // Expand triangle clip by a full 0.9px in BOTH X and Y (never radial-only, which starves narrow tall column triangles!)
    // so adjacent columns overlap cleanly by 1.8px with zero subpixel hairline seams!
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
  // - True 1-point interior perspective quad (latch edge expands vertically around eye-level horizon as it swings toward viewer)
  // - Recessed 3D oak doorframe rebate jambs + oak threshold sill + shaded real destination painting (zero hard white/blue sliver!)
  // - 3D painted walnut latch-stile thickness with mortise brass latch bolt + progressive turning shade + gouache ink contour
  // - Soft feathered floor daylight wash + blurred contact shadow (zero geometric triangle wedge or oval outline!)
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

    // Eye-level horizon (~42% down door height): as the latch swings inward toward the viewer,
    // its apparent vertical height expands smoothly by up to +13% in true 3D perspective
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

  function renderHeavyWoodenDoor(roomImg, dr, door, destImg, angleRad, spillIntensity) {
    const lf = door.leaf;
    if (!lf || angleRad < 0.004) return;
    const sprite = getDoorLeafSprite(roomImg, door);
    const q = computeSwungDoorQuad(dr, lf, angleRad);
    const archScreenPad = lf.arched ? (q.ayBot0 - q.ayTop0) * 0.14 : 0;
    const openMinY = Math.min(q.ayTop0, q.ayTop1) - archScreenPad;
    const openMaxY = Math.max(q.ayBot0, q.ayBot1);
    const openW = Math.max(12, q.ax1 - q.ax0);
    const openH = Math.max(24, openMaxY - openMinY);
    const openFrac = clamp(1 - q.cosA, 0, 1);

    // 1. Recessed 3D Oak Doorframe Opening + Shaded Destination Vista (clipped strictly to the uncovered doorway gap!)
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

    // Deep interior doorframe base
    ctx.fillStyle = '#1b1008';
    ctx.fillRect(q.ax0 - 2, openMinY - 2, openW + 4, openH + 4);

    // Thick recessed walnut latch-jamb & top-lintel rebate (gives the wall real architectural thickness!)
    const jambW = clamp(openW * 0.11, 6, 15);
    const lintelH = clamp(openW * 0.075, 4, 10);
    const innerX0 = q.hingeLeft ? q.ax0 : q.ax0 + jambW;
    const innerW = Math.max(6, openW - jambW);
    const innerY0 = openMinY + lintelH;
    const innerH = Math.max(16, openH - lintelH);

    // Painted destination vista recessed behind the wooden jamb
    const resolvedDest = destImg || loadedImageObjects.get(getDoorDestUrl(door)) || null;
    if (resolvedDest) {
      const iw = resolvedDest.naturalWidth || 1280;
      const ih = resolvedDest.naturalHeight || 720;
      const DOOR_PEEK_CROPS = {
        study: { x: 0.28, y: 0.20, w: 0.34, h: 0.62 },
        workshop: { x: 0.30, y: 0.22, w: 0.36, h: 0.62 },
        studio: { x: 0.28, y: 0.20, w: 0.36, h: 0.62 },
        factory: { x: 0.28, y: 0.22, w: 0.36, h: 0.62 },
        mountains: { x: 0.32, y: 0.12, w: 0.36, h: 0.60 },
        galaxy: { x: 0.24, y: 0.14, w: 0.52, h: 0.68 },
      };
      const crop = DOOR_PEEK_CROPS[door.to] || { x: 0.30, y: 0.22, w: 0.34, h: 0.60 };
      const sx = iw * crop.x;
      const sy = ih * crop.y;
      const sw = iw * crop.w;
      const sh = ih * crop.h;
      const cover = Math.max(innerW / sw, innerH / sh) * 1.06;
      const bw = sw * cover;
      const bh = sh * cover;
      ctx.drawImage(resolvedDest, sx, sy, sw, sh, innerX0 + (innerW - bw) * 0.5, innerY0 + (innerH - bh) * 0.48, bw, bh);
    } else {
      // Muted warm/starry interior depth tone while image finishes decoding (never bright white/cyan!)
      const fallbackG = ctx.createLinearGradient(q.ax0, openMinY, q.ax1, openMaxY);
      if (door.kind === 'portal-galaxy') {
        fallbackG.addColorStop(0, '#121931');
        fallbackG.addColorStop(1, '#26345c');
      } else if (door.kind === 'portal-mountain') {
        fallbackG.addColorStop(0, '#3e5463');
        fallbackG.addColorStop(1, '#7a949e');
      } else {
        fallbackG.addColorStop(0, '#332011');
        fallbackG.addColorStop(1, '#6e4928');
      }
      ctx.fillStyle = fallbackG;
      ctx.fillRect(innerX0, innerY0, innerW, innerH);
    }

    // Soft atmospheric doorway shadow cast across the vista (darker when barely cracked ajar, opening into clear light as it swings wide)
    const gapShadow = ctx.createLinearGradient(
      q.hingeLeft ? q.ax1 : q.ax0,
      openMinY,
      q.hingeLeft ? q.ax0 : q.ax1,
      openMinY
    );
    const edgeDark = clamp(0.68 - openFrac * 0.42, 0.22, 0.68);
    const midDark = clamp(0.38 - openFrac * 0.28, 0.06, 0.38);
    gapShadow.addColorStop(0, `rgba(20, 11, 5, ${edgeDark.toFixed(3)})`);
    gapShadow.addColorStop(0.45, `rgba(22, 12, 5, ${midDark.toFixed(3)})`);
    gapShadow.addColorStop(1, `rgba(22, 12, 5, ${(midDark * 0.85).toFixed(3)})`);
    ctx.fillStyle = gapShadow;
    ctx.fillRect(innerX0, innerY0, innerW, innerH);

    // Top lintel shadow under doorframe header
    const topSh = ctx.createLinearGradient(0, innerY0, 0, innerY0 + openH * 0.16);
    topSh.addColorStop(0, 'rgba(16, 9, 4, 0.62)');
    topSh.addColorStop(1, 'rgba(16, 9, 4, 0)');
    ctx.fillStyle = topSh;
    ctx.fillRect(innerX0, innerY0, innerW, openH * 0.16);

    // Paint 3D wooden latch-side jamb & top lintel soffit in gouache oak + ink rebate line
    const jambX = q.hingeLeft ? q.ax1 - jambW : q.ax0;
    const jGrad = ctx.createLinearGradient(jambX, 0, jambX + jambW, 0);
    jGrad.addColorStop(0, '#3a2211');
    jGrad.addColorStop(0.5, '#59361d');
    jGrad.addColorStop(1, '#2b180b');
    ctx.fillStyle = jGrad;
    ctx.fillRect(jambX, openMinY, jambW, openH);

    ctx.fillStyle = '#331d0e';
    ctx.fillRect(q.ax0, openMinY, openW, lintelH);

    // Oak threshold sill strip at bottom of doorway (no artificial black strokeRect outline!)
    ctx.strokeStyle = '#4a2c16';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(q.ax0, q.ayBot0 - 1);
    ctx.lineTo(q.ax1, q.ayBot1 - 1);
    ctx.stroke();
    ctx.restore();

    // 2. Soft Feathered Perspective Floor Daylight Wash (reaches exact 0.000 alpha in all directions — ZERO rectangular edge!)
    if (spillIntensity > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const inwardShift = q.hingeLeft ? openW * 0.25 : -openW * 0.25;
      const spX = lerp(q.fx0, q.fx, 0.45) + inwardShift;
      const spY = lerp(q.fBot0, q.fBot, 0.5) + 18;
      const spR = Math.max(78, openW * (1.35 + openFrac * 0.85));
      const rgb = door.kind === 'portal-galaxy'
        ? '168, 200, 255'
        : (door.kind === 'portal-mountain' ? '232, 242, 255' : '255, 224, 152');
      const peakA = clamp((0.15 + 0.14 * openFrac) * spillIntensity, 0, 0.26);
      ctx.translate(spX, spY);
      ctx.scale(1, 0.54);
      const spillG = ctx.createRadialGradient(0, 0, 3, 0, 0, spR);
      spillG.addColorStop(0, `rgba(${rgb}, ${peakA.toFixed(3)})`);
      spillG.addColorStop(0.38, `rgba(${rgb}, ${(peakA * 0.40).toFixed(3)})`);
      spillG.addColorStop(0.72, `rgba(${rgb}, ${(peakA * 0.08).toFixed(3)})`);
      spillG.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = spillG;
      ctx.fillRect(-spR, -spR, spR * 2, spR * 2);
      ctx.restore();
    }

    // Soft blurred contact shadow directly beneath the swinging door's bottom edge
    ctx.save();
    ctx.filter = 'blur(6px)';
    ctx.strokeStyle = `rgba(20, 11, 4, ${(0.34 * clamp(q.sinA * 1.4, 0.15, 1)).toFixed(3)})`;
    ctx.lineWidth = 8 + 5 * q.sinA;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(q.hx, q.hBot + 2);
    ctx.lineTo(q.fx, q.fBot + 3);
    ctx.stroke();
    ctx.restore();

    // 3. 3D Bevelled Walnut Door-Stile Thickness Edge + Mortise Brass Latch Plate along (fx, fTop)..(fx, fBot)
    const stileW = clamp(openW * 0.115 * q.sinA, 2.2, 15);
    const edgeOff = q.hingeLeft ? stileW : -stileW;
    ctx.save();
    const stileG = ctx.createLinearGradient(q.fx, q.fTop, q.fx + edgeOff, q.fTop);
    stileG.addColorStop(0, '#6a4122');
    stileG.addColorStop(0.55, '#84542f');
    stileG.addColorStop(1, '#442814');
    ctx.fillStyle = stileG;
    ctx.strokeStyle = '#241409';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(q.fx, q.fTop);
    ctx.lineTo(q.fx + edgeOff, q.fTop + 1.5);
    ctx.lineTo(q.fx + edgeOff, q.fBot - 1.5);
    ctx.lineTo(q.fx, q.fBot);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mortise brass latch faceplate & bolt on the door's thickness edge
    if (stileW >= 4.5) {
      const latchY = lerp(q.fTop, q.fBot, 0.54);
      const latchH = Math.max(12, (q.fBot - q.fTop) * 0.065);
      ctx.fillStyle = '#d7a84e';
      ctx.strokeStyle = '#241409';
      ctx.lineWidth = 1.1;
      const lx = Math.min(q.fx, q.fx + edgeOff) + stileW * 0.18;
      ctx.fillRect(lx, latchY - latchH * 0.5, stileW * 0.64, latchH);
      ctx.strokeRect(lx, latchY - latchH * 0.5, stileW * 0.64, latchH);
    }
    ctx.restore();

    // 4. Perspective-Correct Bilinear Triangle Mesh Door Face (8x6 grid inside smooth outer polygon clip — ZERO sawtooth!)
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

      // Solid opaque dark walnut backing inside door clip so no background pixel can ever bleed through mesh seams
      ctx.fillStyle = '#3b2312';
      ctx.fillRect(Math.min(leftX, rightX) - 2, Math.min(leftTop, rightTop) - doorArchPad - 4, Math.abs(rightX - leftX) + 4, Math.max(leftBot, rightBot) - Math.min(leftTop, rightTop) + doorArchPad + 8);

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

          const v00 = lerp(sTL, sBL, ay);
          const v10 = lerp(sTR, sBR, ay);
          const v01 = lerp(sTL, sBL, by);
          const v11 = lerp(sTR, sBR, by);

          const y00 = lerp(dTL, dBL, ay);
          const y10 = lerp(dTR, dBR, ay);
          const y01 = lerp(dTL, dBL, by);
          const y11 = lerp(dTR, dBR, by);

          drawTexturedTri(sprite.canvas, uL, v00, uR, v10, uR, v11, dXL, y00, dXR, y10, dXR, y11);
          drawTexturedTri(sprite.canvas, uL, v00, uR, v11, uL, v01, dXL, y00, dXR, y11, dXL, y01);
        }
      }

      // Progressive directional darkening across the door face as it turns away from the room light
      const turnShade = ctx.createLinearGradient(q.hx, 0, q.fx, 0);
      const hDark = clamp(0.42 * q.sinA, 0, 0.44);
      const fDark = clamp(0.22 * q.sinA, 0, 0.26);
      turnShade.addColorStop(0, `rgba(22, 12, 5, ${hDark.toFixed(3)})`);
      turnShade.addColorStop(0.85, `rgba(26, 15, 7, ${fDark.toFixed(3)})`);
      turnShade.addColorStop(1, `rgba(255, 234, 180, ${(0.08 * q.sinA).toFixed(3)})`);
      ctx.fillStyle = turnShade;
      ctx.fillRect(Math.min(leftX, rightX) - 2, Math.min(leftTop, rightTop) - doorArchPad - 4, Math.abs(rightX - leftX) + 4, Math.max(leftBot, rightBot) - Math.min(leftTop, rightTop) + doorArchPad + 8);
      ctx.restore();

      // Hand-inked gouache sepia contour along top, free swinging stile, and bottom ONLY (no line down hinge axis q.hx!)
      ctx.save();
      ctx.strokeStyle = `rgba(36, 20, 9, ${clamp(0.32 + 0.45 * q.sinA, 0.32, 0.76).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(q.hx, q.hTop);
      if (lf.arched) {
        ctx.quadraticCurveTo((leftX + rightX) * 0.5, Math.min(leftTop, rightTop) - doorArchPad * 1.15, q.fx, q.fTop);
      } else {
        ctx.lineTo(q.fx, q.fTop);
      }
      ctx.lineTo(q.fx, q.fBot);
      ctx.lineTo(q.hx, q.hBot);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawIsometricHingedDoor(roomImg, dr, door, destImg, progress) {
    const lf = door.leaf;
    if (!lf) return;
    const swingEase = 1 - Math.pow(1 - Math.min(1, progress * 1.12), 2.5);
    const maxAngle = lf.maxAngle || 1.18;
    renderHeavyWoodenDoor(roomImg, dr, door, destImg, swingEase * maxAngle, swingEase);
  }

  function drawDoorAjarPreview(roomImg, dr, door, focusVal, pressVal) {
    const lf = door.leaf;
    if (!lf) return;
    // Heavy door cracked clearly ajar (~24 deg on hover, ~34 deg on press) revealing recessed jamb, 3D stile edge & vista
    const ajarFrac = clamp(0.35 * focusVal + 0.16 * pressVal, 0, 0.52);
    const maxAngle = lf.maxAngle || 1.18;
    const destImg = loadedImageObjects.get(getDoorDestUrl(door)) || null;
    renderHeavyWoodenDoor(roomImg, dr, door, destImg, ajarFrac * maxAngle, clamp(0.78 * focusVal + 0.22 * pressVal, 0, 1));
  }

  function drawCanvasFocusEffects(rec, dr, vw, vh, isFloorplan) {
    if (focusStates.size === 0 || !rec?.img) return;

    if (isFloorplan) {
      let topWing = null;
      let topVal = 0;
      for (const r of data.rooms) {
        const fs = focusStates.get(r.id);
        if (fs && (fs.focus > topVal || fs.press > topVal)) {
          topVal = Math.max(fs.focus, fs.press);
          topWing = { room: r, focus: fs.focus, press: fs.press };
        }
      }
      if (!topWing || topVal < 0.005) return;
      const fb = topWing.room.floorplanBox;
      const cx = dr.dx + (fb.x + fb.w * 0.5) * dr.dw;
      const cy = dr.dy + (fb.y + fb.h * 0.5) * dr.dh;
      const rad = Math.max(fb.w * dr.dw, fb.h * dr.dh) * 0.72;

      ctx.save();
      const vig = ctx.createRadialGradient(cx, cy, rad * 0.55, cx, cy, Math.max(vw, vh) * 0.7);
      vig.addColorStop(0, 'rgba(34, 20, 10, 0)');
      vig.addColorStop(1, `rgba(34, 20, 10, ${(0.14 * topWing.focus).toFixed(3)})`);
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, vw, vh);

      ctx.globalCompositeOperation = 'screen';
      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      glow.addColorStop(0, `rgba(255, 238, 178, ${(0.24 * topWing.focus + 0.08 * topWing.press).toFixed(3)})`);
      glow.addColorStop(0.58, `rgba(255, 222, 138, ${(0.09 * topWing.focus).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(255, 222, 138, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
      ctx.restore();
      return;
    }

    const room = roomsById.get(state.room);
    if (!room) return;
    const roomStations = data.stations.filter((s) => s.room === state.room);

    // 1. Soft Depth-of-Field warm-umber iris centered on the active focal target
    let focalBox = null;
    let irisStrength = 0;
    for (const s of roomStations) {
      const fs = focusStates.get(s.id);
      if (!fs) continue;
      const eff = Math.max(fs.focus, fs.press) * (s.secret ? 0.28 : 1);
      if (eff > irisStrength) {
        irisStrength = eff;
        focalBox = s.box;
      }
    }
    for (const d of room.doors) {
      const fs = focusStates.get(d.id);
      if (!fs) continue;
      const eff = Math.max(fs.focus, fs.press);
      if (eff > irisStrength) {
        irisStrength = eff;
        focalBox = d.box;
      }
    }

    if (focalBox && irisStrength > 0.008) {
      const fcx = dr.dx + (focalBox.x + focalBox.w * 0.5) * dr.dw;
      const fcy = dr.dy + (focalBox.y + focalBox.h * 0.5) * dr.dh;
      const rIn = Math.max(focalBox.w * dr.dw, focalBox.h * dr.dh) * 0.54;
      const rOut = Math.max(vw, vh) * 0.68;
      ctx.save();
      const iris = ctx.createRadialGradient(fcx, fcy, rIn, fcx, fcy, rOut);
      iris.addColorStop(0, 'rgba(30, 17, 8, 0)');
      iris.addColorStop(0.42, `rgba(30, 17, 8, ${(0.095 * irisStrength).toFixed(3)})`);
      iris.addColorStop(1, `rgba(30, 17, 8, ${(0.235 * irisStrength).toFixed(3)})`);
      ctx.fillStyle = iris;
      ctx.fillRect(0, 0, vw, vh);
      ctx.restore();
    }

    // 2. Render per-station gouache lift + contact shadow + golden-hour rim light
    for (const s of roomStations) {
      const fs = focusStates.get(s.id);
      if (!fs || (fs.focus < 0.005 && fs.press < 0.005)) continue;
      const bx = dr.dx + s.box.x * dr.dw;
      const by = dr.dy + s.box.y * dr.dh;
      const bw = s.box.w * dr.dw;
      const bh = s.box.h * dr.dh;
      const cx = bx + bw * 0.5;
      const cy = by + bh * 0.5;

      if (s.secret) {
        // Whisper-subtle wood-seam catchlight for the secret wainscot panel
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        const sg = ctx.createRadialGradient(cx, cy, 2, cx, cy, Math.max(bw, bh) * 0.65);
        sg.addColorStop(0, `rgba(248, 214, 134, ${(0.13 * fs.focus + 0.08 * fs.press).toFixed(3)})`);
        sg.addColorStop(1, 'rgba(248, 214, 134, 0)');
        ctx.fillStyle = sg;
        ctx.fillRect(cx - bw, cy - bh, bw * 2, bh * 2);
        ctx.restore();
        continue;
      }

      const patch = getStationPatch(rec.img, s);
      const px = dr.dx + patch.ux * dr.dw;
      const py = dr.dy + patch.uy * dr.dh;
      const pw = patch.uw * dr.dw;
      const ph = patch.uh * dr.dh;

      const liftY = -6.2 * fs.focus + 8.4 * fs.press;
      const sc = 1 + 0.026 * fs.focus - 0.020 * fs.press;

      // Soft sepia contact shadow grounded beneath the lifted object
      ctx.save();
      const shAlpha = Math.max(0, 0.28 * fs.focus * (1 - 0.45 * fs.press));
      const shGrad = ctx.createRadialGradient(cx, by + bh * 0.92, 4, cx, by + bh * 0.92, bw * 0.68);
      shGrad.addColorStop(0, `rgba(26, 14, 5, ${shAlpha.toFixed(3)})`);
      shGrad.addColorStop(1, 'rgba(26, 14, 5, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(cx, by + bh * 0.94, bw * 0.65, Math.max(12, bh * 0.19), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Lifted feathered gouache object patch
      ctx.save();
      const pcx = px + pw * 0.5;
      const pcy = py + ph * 0.5 + liftY;
      ctx.translate(pcx, pcy);
      ctx.scale(sc, sc);
      ctx.drawImage(patch.canvas, -pw * 0.5, -ph * 0.5, pw, ph);
      ctx.restore();

      // Warm golden-hour gouache rim wash from upper-left sunlight
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const rimX = cx - bw * 0.14;
      const rimY = cy - bh * 0.18 + liftY;
      const rimR = Math.max(bw, bh) * 0.85;
      const rim = ctx.createRadialGradient(rimX, rimY, 4, cx, cy + liftY, rimR);
      rim.addColorStop(0, `rgba(255, 238, 178, ${(0.34 * fs.focus + 0.10 * fs.press).toFixed(3)})`);
      rim.addColorStop(0.52, `rgba(255, 220, 132, ${(0.14 * fs.focus).toFixed(3)})`);
      rim.addColorStop(1, 'rgba(255, 220, 132, 0)');
      ctx.fillStyle = rim;
      ctx.fillRect(cx - rimR, cy - rimR + liftY, rimR * 2, rimR * 2);
      ctx.restore();
    }

    // 3. Render physical ajar door crack & threshold spill on hovered/pressed doorways
    for (const d of room.doors) {
      const fs = focusStates.get(d.id);
      if (!fs || (fs.focus < 0.005 && fs.press < 0.005)) continue;
      drawDoorAjarPreview(rec.img, dr, d, fs.focus, fs.press);
    }
  }

  async function openStation(stationId) {
    const station = stationsById.get(stationId);
    if (!station) return;
    closeActiveOverlay(false, { animate: false });

    const seq = ++state.openSeq;
    const abortCtrl = new AbortController();
    state.overlayAbort = abortCtrl;

    state.lastFocusedHotspotId = stationId;
    state.hoveredId = null;
    state.pressedId = null;
    state.mode = 'station';
    state.activeStationId = stationId;
    state.stationFullyOpaque = false;
    stageEl.classList.add('is-focusing-object');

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

    const preloads = [preloadImageAsset(station.art)];
    if (station.artAlt) preloads.push(preloadImageAsset(station.artAlt));
    const modPromise = (station.room === 'study' || station.room === 'workshop')
      ? import('./stations-study-workshop.js')
      : import('./stations-studio-factory.js');
    const dollyWait = state.reducedMotion
      ? Promise.resolve()
      : new Promise((r) => setTimeout(r, 175));

    const [, mod] = await Promise.all([Promise.all(preloads), modPromise, dollyWait]);
    if (abortCtrl.signal.aborted || state.openSeq !== seq || state.mode !== 'station') return;

    closeupStage.classList.remove('is-closing');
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
    }, state.reducedMotion ? 0 : 340);

    closeupMount.querySelector('button, [href], input, [tabindex="0"]')?.focus({ preventScroll: true });
  }

  async function openPortal(portalId) {
    closeActiveOverlay(false, { animate: false });

    const seq = ++state.openSeq;
    const abortCtrl = new AbortController();
    state.overlayAbort = abortCtrl;

    state.hoveredId = null;
    state.pressedId = null;
    state.mode = 'portal';
    state.activePortalId = portalId;
    state.stationFullyOpaque = false;
    state.targetZoom = 2.5;
    stageEl.classList.add('is-focusing-object');
    syncHotspots(true);

    if (portalId === 'mountains') {
      const [, mod] = await Promise.all([
        preloadImageAsset('/assets/lab/v7/art/mountains-v7.webp'),
        import('./mountain-portal.js'),
      ]);
      if (abortCtrl.signal.aborted || state.openSeq !== seq) return;
      closeupStage.classList.remove('is-closing');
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
      closeupStage.classList.remove('is-closing');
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
    }, state.reducedMotion ? 0 : 340);

    closeupMount.querySelector('button, [tabindex="0"]')?.focus({ preventScroll: true });
  }

  function closeActiveOverlay(restoreFocus = true, { animate = false } = {}) {
    state.openSeq++;
    const closeSeq = state.openSeq;
    state.stationFullyOpaque = false;
    if (state.closeTimer) {
      clearTimeout(state.closeTimer);
      state.closeTimer = 0;
    }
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

    if (animate && !state.reducedMotion && !closeupStage.hidden) {
      closeupStage.classList.remove('is-open');
      closeupStage.classList.add('is-closing');
      state.closeTimer = setTimeout(() => {
        state.closeTimer = 0;
        if (state.openSeq !== closeSeq) return;
        closeupStage.classList.remove('is-closing');
        closeupStage.hidden = true;
        closeupMount.innerHTML = '';
      }, 240);
    } else {
      closeupStage.classList.remove('is-open', 'is-closing');
      closeupStage.hidden = true;
      closeupMount.innerHTML = '';
    }

    if (restoreFocus && state.lastInputWasKeyboard && state.lastFocusedHotspotId) {
      const focusId = state.lastFocusedHotspotId;
      requestAnimationFrame(() => {
        hotspotLayer.querySelector(`[data-hotspot-id="${focusId}"]`)?.focus({ preventScroll: true });
      });
    } else if (state.focusedId) {
      state.focusedId = null;
    }
  }

  function stepBackToRoom() {
    const wasInOverlay = state.mode === 'station' || state.mode === 'portal';
    stageEl.classList.remove('is-focusing-object');
    closeActiveOverlay(true, { animate: wasInOverlay });
    state.mode = 'room';
    if (wasInOverlay && !state.reducedMotion) {
      state.zoom = 1.74;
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

    // Unified 4-Room Cutaway House Floor Plan quadrants
    if (state.mode === 'floorplan') {
      const dr = computeRoomDrawRect(vw, vh, state.zoom, state.panX, state.panY, true);
      const fpSig = `floorplan:${isZh ? 'zh' : 'en'}`;
      if (rebuildDom || hotspotLayer.dataset.mode !== fpSig) {
        hotspotLayer.dataset.mode = fpSig;
        hotspotLayer.innerHTML = data.rooms.map((r) => `
          <button type="button" class="v7-hotspot is-floorplan-wing" data-wing-id="${r.id}"
            aria-label="${r.name[isZh ? 'zh' : 'en']}: ${r.subtitle[isZh ? 'zh' : 'en']}">
            <span class="v7-wing-plaque">${r.name[isZh ? 'zh' : 'en']}</span>
          </button>
        `).join('');
        hotspotLayer.querySelectorAll('[data-wing-id]').forEach((btn) => {
          const wid = btn.dataset.wingId;
          btn.addEventListener('click', () => enterRoom(wid));
          btn.addEventListener('mouseenter', () => {
            state.hoveredId = wid;
            sfx.playHoverBrush();
            setCaption({ label: roomsById.get(wid)?.name });
            markFocusTarget(wid);
          });
          btn.addEventListener('mouseleave', () => {
            if (state.hoveredId === wid) {
              state.hoveredId = null;
              setCaption(null);
              requestRender();
            }
          });
          btn.addEventListener('focus', () => {
            state.focusedId = wid;
            setCaption({ label: roomsById.get(wid)?.name });
            markFocusTarget(wid);
          });
          btn.addEventListener('blur', () => {
            if (state.focusedId === wid) {
              state.focusedId = null;
              setCaption(null);
              requestRender();
            }
          });
          btn.addEventListener('pointerdown', () => {
            state.pressedId = wid;
            sfx.playPressSettle();
            markFocusTarget(wid);
          });
        });
      }
      for (const r of data.rooms) {
        const el = hotspotLayer.querySelector(`[data-wing-id="${r.id}"]`);
        if (!el) continue;
        const fb = r.floorplanBox;
        el.style.left = `${(dr.dx + fb.x * dr.dw).toFixed(1)}px`;
        el.style.top = `${(dr.dy + fb.y * dr.dh).toFixed(1)}px`;
        el.style.width = `${Math.max(44, fb.w * dr.dw).toFixed(1)}px`;
        el.style.height = `${Math.max(44, fb.h * dr.dh).toFixed(1)}px`;
      }
      return;
    }

    const room = roomsById.get(state.room);
    if (!room) return;
    const roomStations = data.stations.filter((s) => s.room === state.room);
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
        const tagSrc = it.item.shortTitle || (it.kind === 'station' ? it.item.title : it.item.label);
        const tagText = tagSrc[isZh ? 'zh' : 'en'];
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
          if (state.focusedId && state.focusedId !== id && !state.lastInputWasKeyboard) {
            if (document.activeElement instanceof HTMLElement && document.activeElement.classList.contains('v7-hotspot')) {
              document.activeElement.blur();
            }
            state.focusedId = null;
          }
          state.hoveredId = id;
          if (found?.item.art) preloadImageAsset(found.item.art);
          if (found && !found.secret) {
            sfx.playHoverBrush();
          }
          syncActiveTagVisibility();
          markFocusTarget(id);
        });
        btn.addEventListener('mouseleave', () => {
          if (state.hoveredId === id) {
            state.hoveredId = null;
            syncActiveTagVisibility();
            requestRender();
          }
        });
        btn.addEventListener('focus', () => {
          state.focusedId = id;
          if (found?.item.art) preloadImageAsset(found.item.art);
          syncActiveTagVisibility();
          markFocusTarget(id);
        });
        btn.addEventListener('blur', () => {
          if (state.focusedId === id) {
            state.focusedId = null;
            syncActiveTagVisibility();
            requestRender();
          }
        });
        btn.addEventListener('pointerdown', () => {
          state.pressedId = id;
          sfx.playPressSettle();
          markFocusTarget(id);
        });
        btn.addEventListener('click', (e) => {
          state.pressedId = null;
          if (state.suppressNextClick) {
            state.suppressNextClick = false;
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          if (state.doorSwing) return;
          if (kind === 'station') openStation(id);
          else if (found) activateDoor(found.item);
        });
      });
    }

    const dr = computeRoomDrawRect(vw, vh, state.zoom, state.panX, state.panY, false);
    for (const it of items) {
      const el = hotspotLayer.querySelector(`[data-hotspot-id="${it.id}"]`);
      if (!el) continue;
      const rawW = it.box.w * dr.dw;
      const rawH = it.box.h * dr.dh;
      const cx = dr.dx + (it.box.x + it.box.w * 0.5) * dr.dw;
      const cy = dr.dy + (it.box.y + it.box.h * 0.5) * dr.dh;
      const lw = Math.max(44, rawW);
      const lh = Math.max(44, rawH);
      el.style.left = `${(cx - lw * 0.5).toFixed(1)}px`;
      el.style.top = `${(cy - lh * 0.5).toFixed(1)}px`;
      el.style.width = `${lw.toFixed(1)}px`;
      el.style.height = `${lh.toFixed(1)}px`;
      el.dataset.tagEdge = cx < 104 ? 'left' : (cx > vw - 104 ? 'right' : 'center');
    }
    syncActiveTagVisibility();
  }

  function syncActiveTagVisibility() {
    const activeTagId = state.hoveredId || (state.lastInputWasKeyboard ? state.focusedId : null);
    hotspotLayer.querySelectorAll('[data-hotspot-id]').forEach((el) => {
      const show = el.dataset.hotspotId === activeTagId && !el.classList.contains('is-secret');
      el.classList.toggle('is-tag-visible', show);
    });
  }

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

  function setRoomOpticalZoom(nextZoomRaw, clientX = null, clientY = null) {
    if (state.doorSwing) return;

    if (state.mode === 'station' || state.mode === 'portal') {
      if (nextZoomRaw < 2.15) stepBackToRoom();
      return;
    }

    if (state.mode === 'floorplan') {
      if (nextZoomRaw > 0.62) {
        const rect = canvas.getBoundingClientRect();
        let picked = state.room;
        if (clientX !== null && clientY !== null && rect.width > 0) {
          const dr = computeRoomDrawRect(rect.width, rect.height, state.zoom, state.panX, state.panY, true);
          const u = (clientX - rect.left - dr.dx) / dr.dw;
          const v = (clientY - rect.top - dr.dy) / dr.dh;
          const hit = data.rooms.find(
            (r) => u >= r.floorplanBox.x && u <= r.floorplanBox.x + r.floorplanBox.w
              && v >= r.floorplanBox.y && v <= r.floorplanBox.y + r.floorplanBox.h
          );
          if (hit) picked = hit.id;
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
      const dr = computeRoomDrawRect(rect.width, rect.height, state.zoom, state.panX, state.panY, false);
      u = clamp((clientX - rect.left - dr.dx) / dr.dw, 0.10, 0.90);
      v = clamp((clientY - rect.top - dr.dy) / dr.dh, 0.10, 0.90);
    }

    if (nextZoom >= 1.72) {
      const targetSt = pickStationForFocalPoint(u, v);
      if (targetSt) {
        openStation(targetSt.id);
        return;
      }
    }

    state.targetZoom = Math.min(1.68, nextZoom);
    const weight = nextZoom > state.zoom ? 0.34 : 0.22;
    const clamped = clampPanForZoom(
      lerp(state.targetPanX, u, weight),
      lerp(state.targetPanY, v, weight),
      state.targetZoom
    );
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

  let pinchSession = null;

  stageEl.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchSession = {
        startDist: Math.max(12, Math.hypot(dx, dy)),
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

  let panDrag = null;
  stageEl.addEventListener('pointerdown', (e) => {
    if (state.mode !== 'room' || state.doorSwing) return;
    if (e.target.closest('.v7-diegetic-hud, .v7-closeup-stage')) return;
    const rect = canvas.getBoundingClientRect();
    const fitScale = computeBaseScale(rect.width, rect.height, false);
    const dw = IMG_W * fitScale * state.targetZoom;
    const dh = IMG_H * fitScale * state.targetZoom;
    if (dw <= rect.width + 2 && dh <= rect.height + 2) return;
    panDrag = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      px: state.targetPanX,
      py: state.targetPanY,
      moved: false,
    };
  });
  window.addEventListener('pointermove', (e) => {
    if (!panDrag || state.mode !== 'room') return;
    if (e.pointerId !== undefined && panDrag.pointerId !== undefined && e.pointerId !== panDrag.pointerId) return;
    const dxPx = e.clientX - panDrag.x;
    const dyPx = e.clientY - panDrag.y;
    if (!panDrag.moved && Math.hypot(dxPx, dyPx) > 8) {
      panDrag.moved = true;
      state.pressedId = null;
    }
    if (!panDrag.moved) return;
    const rect = canvas.getBoundingClientRect();
    const dr = computeRoomDrawRect(rect.width, rect.height, state.zoom, state.panX, state.panY, false);
    const nx = panDrag.px - dxPx / dr.dw;
    const ny = panDrag.py - dyPx / dr.dh;
    const clamped = clampPanForZoom(nx, ny, state.targetZoom, false);
    state.targetPanX = clamped.x;
    state.targetPanY = clamped.y;
    requestRender();
  });
  window.addEventListener('pointerup', (e) => {
    if (panDrag && panDrag.moved && (e.pointerId === undefined || e.pointerId === panDrag.pointerId)) {
      state.suppressNextClick = true;
      setTimeout(() => { state.suppressNextClick = false; }, 60);
    }
    panDrag = null;
  });
  window.addEventListener('pointercancel', () => { panDrag = null; });

  function stepZoomIn() {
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
  }

  function stepZoomOut() {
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
  }

  mapTokenBtn?.addEventListener('click', () => {
    sfx.playSwitchSnap();
    if (state.mode === 'floorplan') {
      enterRoom(state.room);
    } else {
      enterFloorPlan();
    }
  });

  // Expose controlled camera & room hooks for deterministic visual regression harnesses
  window.__v7Debug = {
    enterRoom: (id) => enterRoom(id),
    enterFloorPlan: () => enterFloorPlan(),
    setPanX: (px) => {
      const c = clampPanForZoom(px, state.targetPanY, state.targetZoom, state.mode === 'floorplan');
      state.panX = c.x;
      state.targetPanX = c.x;
      state.hotspotsDirty = true;
      syncHotspots(false);
      requestRender();
    },
    getState: () => ({ mode: state.mode, room: state.room, zoom: state.zoom, panX: state.panX, panY: state.panY }),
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
    if (e.key === '=' || e.key === '+') { e.preventDefault(); stepZoomIn(); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); stepZoomOut(); }
    else if (e.key === '0' || e.key === 'm' || e.key === 'M') { e.preventDefault(); enterFloorPlan(); }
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

  function renderFrame(now) {
    rafId = 0;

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
    ctx.fillStyle = '#24170d';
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

    const dt = state.lastFrameAt > 0
      ? clamp((now - state.lastFrameAt) / 1000, 0.004, 0.05)
      : 0.016;
    state.lastFrameAt = now;

    // Step damped canvas focus & press intensities (strictly auto-pruning to 0 idle callbacks once settled!)
    let focusAnimating = false;
    if (state.hoveredId) markFocusTargetNoSchedule(state.hoveredId);
    if (state.focusedId) markFocusTargetNoSchedule(state.focusedId);
    if (state.pressedId) markFocusTargetNoSchedule(state.pressedId);

    const kFocus = state.reducedMotion ? 1 : (1 - Math.exp(-dt / 0.115));
    const kPress = state.reducedMotion ? 1 : (1 - Math.exp(-dt / 0.045));
    for (const [fid, cur] of focusStates.entries()) {
      const tFocus = (state.hoveredId === fid || state.focusedId === fid) ? 1 : 0;
      const tPress = state.pressedId === fid ? 1 : 0;
      cur.focus = Math.abs(tFocus - cur.focus) < 0.003 ? tFocus : cur.focus + (tFocus - cur.focus) * kFocus;
      cur.press = Math.abs(tPress - cur.press) < 0.003 ? tPress : cur.press + (tPress - cur.press) * kPress;
      if (tFocus === 0 && tPress === 0 && cur.focus < 0.004 && cur.press < 0.004) {
        focusStates.delete(fid);
      } else if (Math.abs(tFocus - cur.focus) >= 0.003 || Math.abs(tPress - cur.press) >= 0.003) {
        focusAnimating = true;
      }
    }

    let animActive = focusAnimating;

    // Helper: rooms fill 100% full-bleed (dr.dy <= 0); on tall portrait 0.5x floorplan where all 4 rooms fit across 390px,
    // paint warm sunlit gouache walnut drafting-table planks above & below (never stretching the house roof peak!)
    function drawPaintedSceneWithSurround(img, dr) {
      if (dr.dy > 1 || dr.dy + dr.dh < vh - 1) {
        const wg = ctx.createLinearGradient(0, 0, vw, vh);
        wg.addColorStop(0, '#6e4727');
        wg.addColorStop(0.35, '#865934');
        wg.addColorStop(0.65, '#7c502d');
        wg.addColorStop(1, '#59371d');
        ctx.fillStyle = wg;
        ctx.fillRect(0, 0, vw, vh);

        // Subtle hand-painted walnut plank grain lines & joints across the drafting table
        ctx.strokeStyle = 'rgba(42, 24, 10, 0.22)';
        ctx.lineWidth = 1.2;
        for (let py = 28; py < vh; py += 54) {
          ctx.beginPath();
          ctx.moveTo(0, py);
          ctx.bezierCurveTo(vw * 0.33, py + 3, vw * 0.66, py - 3, vw, py + 1);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(255, 224, 166, 0.08)';
        for (let py = 14; py < vh; py += 27) {
          ctx.beginPath();
          ctx.moveTo(0, py);
          ctx.quadraticCurveTo(vw * 0.5, py + 4, vw, py - 1);
          ctx.stroke();
        }
      }

      ctx.drawImage(img, dr.dx, dr.dy, dr.dw, dr.dh);

      // Soft feathered walnut-table blend over the top/bottom join on portrait 0.5x map
      if (dr.dy > 2) {
        const joinTop = ctx.createLinearGradient(0, dr.dy - 14, 0, dr.dy + 18);
        joinTop.addColorStop(0, '#7c512e');
        joinTop.addColorStop(0.45, 'rgba(124, 81, 46, 0.65)');
        joinTop.addColorStop(1, 'rgba(124, 81, 46, 0)');
        ctx.fillStyle = joinTop;
        ctx.fillRect(0, dr.dy - 14, vw, 32);

        const botEdge = dr.dy + dr.dh;
        const joinBot = ctx.createLinearGradient(0, botEdge - 18, 0, botEdge + 14);
        joinBot.addColorStop(0, 'rgba(116, 74, 42, 0)');
        joinBot.addColorStop(0.55, 'rgba(116, 74, 42, 0.65)');
        joinBot.addColorStop(1, '#6f4727');
        ctx.fillStyle = joinBot;
        ctx.fillRect(0, botEdge - 18, vw, 32);
      }

      const vig = ctx.createRadialGradient(vw * 0.5, vh * 0.5, Math.min(vw, vh) * 0.40, vw * 0.5, vh * 0.5, Math.hypot(vw, vh) * 0.58);
      vig.addColorStop(0, 'rgba(24, 14, 7, 0)');
      vig.addColorStop(1, 'rgba(24, 14, 7, 0.18)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, vw, vh);
    }

    if (state.mode === 'floorplan') {
      const fpRec = ensureFloorplanArt();
      const dr = computeRoomDrawRect(vw, vh, state.zoom, state.panX, state.panY, true);
      if (fpRec?.ready) {
        drawPaintedSceneWithSurround(fpRec.img, dr, true);
        drawCanvasFocusEffects(fpRec, dr, vw, vh, true);
      } else {
        animActive = true;
      }
    } else {
      const rec = ensureRoomArt(state.room);
      const dr = computeRoomDrawRect(vw, vh, state.zoom, state.panX, state.panY, false);
      if (rec?.ready) {
        drawPaintedSceneWithSurround(rec.img, dr, false);
        if (!state.doorSwing) {
          drawCanvasFocusEffects(rec, dr, vw, vh, false);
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
          state.lastFrameAt = 0;
          done();
          return;
        }
        animActive = true;
      }
    }

    if (cameraMoving || animActive) {
      requestRender();
    } else {
      state.lastFrameAt = 0;
    }
  }

  window.addEventListener('resize', () => {
    const c = clampPanForZoom(state.targetPanX, state.targetPanY, state.targetZoom, state.mode === 'floorplan');
    state.panX = c.x;
    state.targetPanX = c.x;
    state.panY = c.y;
    state.targetPanY = c.y;
    state.hotspotsDirty = true;
    syncHotspots(false);
    requestRender();
  });

  syncSoundButton();
  updateRoomTabsUI();
  setCaption(null);
  syncHotspots(true);
  triggerAffordanceSweep();
  requestRender();
}

initHouseV7().catch((err) => {
  console.error('Failed to initialize House v7:', err);
});
