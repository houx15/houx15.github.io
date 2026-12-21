// Homepage v7 Spatial World Engine (/lab/house/)
// Unified 4-Room Cutaway House Floor Plan (floorplan-v7.webp) + 4 Connected Room Paintings + 2 Exterior Portals,
// True Isometric Hinged Door Swings Revealing Painted Scenes Beyond, Symmetric Continuous Optical Zoom,
// Demand-Driven Idle-Zero Render Loop, Centralized AbortController Lifecycle, Full-Width Mobile Switcher & Portrait Fit.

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

function buildFeatheredCutaway(img) {
  const w = img.naturalWidth || IMG_W;
  const h = img.naturalHeight || IMG_H;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0, w, h);

  const rx = Math.round(w * 0.075);
  const ry = Math.round(h * 0.058);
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

  const topbarEl = document.querySelector('.lab-topbar');
  function syncHeaderHeight() {
    if (!topbarEl) return;
    const h = Math.ceil(topbarEl.getBoundingClientRect().height || 44);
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
    const entry = { img, feathered: null, ready: false };
    img.onload = () => {
      entry.feathered = buildFeatheredCutaway(img);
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
    activeStationId: null,
    activePortalId: null,
    lastFocusedHotspotId: null,
    reducedMotion: motionQuery.matches,
    doorSwing: null, // { door, destImg, start, duration, onDone }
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
          ? '全屋立体剖面 (0.5x) · 点击任意房间或滚轮/双指放大进入'
          : 'Unified Cutaway House (0.5x) · Tap or zoom into any room to step inside';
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

  // On portrait phones, scale the cutaway past its outer parchment margins so the isometric walls span edge-to-edge across 390px!
  function computeRoomDrawRect(vw, vh, zoomVal, px, py, isFloorplan = false) {
    const isNarrowPortrait = vw < 640 && vh > vw;
    let fitScale;
    if (isFloorplan) {
      fitScale = isNarrowPortrait
        ? Math.min((vw * 1.16) / IMG_W, (vh * 0.86) / IMG_H)
        : Math.min((vw * 0.94) / IMG_W, (vh * 0.93) / IMG_H);
    } else {
      fitScale = isNarrowPortrait
        ? Math.min((vw * 1.29) / IMG_W, (vh * 0.88) / IMG_H)
        : Math.min((vw * 0.96) / IMG_W, (vh * 0.94) / IMG_H);
    }
    const scale = fitScale * zoomVal;
    const dw = IMG_W * scale;
    const dh = IMG_H * scale;
    const centerY = isNarrowPortrait ? vh * 0.475 : vh * 0.515;
    const dx = vw * 0.5 - px * dw;
    const dy = centerY - py * dh;
    return { dx, dy, dw, dh, scale };
  }

  function triggerAffordanceSweep() {
    if (state.reducedMotion) return;
    requestAnimationFrame(() => {
      hotspotLayer.classList.remove('is-affordance-sweep');
      void hotspotLayer.offsetWidth;
      hotspotLayer.classList.add('is-affordance-sweep');
    });
  }

  function enterFloorPlan() {
    closeActiveOverlay(false);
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
    closeActiveOverlay(false);
    ensureRoomArt(roomId);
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
      duration: 520,
      onDone: finishDoor,
    };
    requestRender();
  }

  function drawIsometricHingedDoor(roomImg, dr, door, destImg, progress) {
    const lf = door.leaf;
    if (!lf) return;
    const sprite = getDoorLeafSprite(roomImg, door);

    const ax0 = dr.dx + lf.x0 * dr.dw;
    const ax1 = dr.dx + lf.x1 * dr.dw;
    const ayTop0 = dr.dy + lf.yTop0 * dr.dh;
    const ayTop1 = dr.dy + lf.yTop1 * dr.dh;
    const ayBot0 = dr.dy + lf.yBot0 * dr.dh;
    const ayBot1 = dr.dy + lf.yBot1 * dr.dh;
    const archScreenPad = lf.arched ? (ayBot0 - ayTop0) * 0.14 : 0;

    // 1. Reveal the REAL painted destination room / snowy mountains / Milky Way inside the doorway opening!
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(ax0, ayTop0);
    if (lf.arched) {
      ctx.quadraticCurveTo((ax0 + ax1) * 0.5, Math.min(ayTop0, ayTop1) - archScreenPad * 1.15, ax1, ayTop1);
    } else {
      ctx.lineTo(ax1, ayTop1);
    }
    ctx.lineTo(ax1, ayBot1);
    ctx.lineTo(ax0, ayBot0);
    ctx.closePath();
    ctx.clip();

    const openMinY = Math.min(ayTop0, ayTop1) - archScreenPad;
    const openMaxY = Math.max(ayBot0, ayBot1);
    const openW = ax1 - ax0;
    const openH = openMaxY - openMinY;

    if (destImg) {
      const iw = destImg.naturalWidth || 1280;
      const ih = destImg.naturalHeight || 720;
      // Frame an interior/vista slice of the painted destination (never the cutaway exterior roof border)
      const DOOR_PEEK_CROPS = {
        study: { x: 0.29, y: 0.31, w: 0.24, h: 0.43 },
        workshop: { x: 0.31, y: 0.34, w: 0.24, h: 0.42 },
        studio: { x: 0.42, y: 0.30, w: 0.20, h: 0.42 },
        factory: { x: 0.33, y: 0.31, w: 0.24, h: 0.43 },
        mountains: { x: 0.32, y: 0.14, w: 0.36, h: 0.56 },
        galaxy: { x: 0.25, y: 0.16, w: 0.50, h: 0.66 },
      };
      const crop = DOOR_PEEK_CROPS[door.to] || { x: 0.30, y: 0.30, w: 0.30, h: 0.42 };
      const sx = iw * crop.x;
      const sy = ih * crop.y;
      const sw = iw * crop.w;
      const sh = ih * crop.h;
      const cover = Math.max(openW / sw, openH / sh) * 1.06;
      const bw = sw * cover;
      const bh = sh * cover;
      ctx.drawImage(destImg, sx, sy, sw, sh, ax0 + (openW - bw) * 0.5, openMinY + (openH - bh) * 0.48, bw, bh);
    }

    // Subtle oak jamb thickness & lintel depth shadow inside doorway frame
    ctx.strokeStyle = 'rgba(43, 25, 13, 0.55)';
    ctx.lineWidth = Math.max(3, openW * 0.08);
    ctx.stroke();
    ctx.restore();

    // 2. Swing the exact cut-out wooden door leaf around its vertical hinge edge!
    const swingEase = 1 - Math.pow(1 - Math.min(1, progress * 1.15), 2.6);
    const hingeLeft = lf.hinge === 'left';
    const hx = hingeLeft ? ax0 : ax1;
    const hTop = hingeLeft ? ayTop0 : ayTop1;
    const hBot = hingeLeft ? ayBot0 : ayBot1;
    const fx0 = hingeLeft ? ax1 : ax0;
    const fTop0 = hingeLeft ? ayTop1 : ayTop0;
    const fBot0 = hingeLeft ? ayBot1 : ayBot0;

    const vx0 = fx0 - hx;
    const vy0 = fTop0 - hTop;
    const isoScaleY = 0.58;
    const radius = Math.hypot(vx0, vy0 / isoScaleY);
    const theta0 = Math.atan2(vy0 / isoScaleY, vx0);

    // Swing inward into the room along the oak floor plane
    const swingSign = lf.wall === 'left' ? 1 : (hingeLeft ? 1 : -1);
    const maxAngle = lf.maxAngle || 1.22;
    const theta = theta0 + swingSign * swingEase * maxAngle;
    const vx = radius * Math.cos(theta);
    const vy = radius * Math.sin(theta) * isoScaleY;

    // Soft cast shadow on the floorboards under the swinging door leaf
    ctx.save();
    ctx.fillStyle = `rgba(38, 22, 10, ${(0.18 * swingEase).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(hx, hBot);
    ctx.lineTo(fx0, fBot0);
    ctx.lineTo(hx + vx, hBot + vy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Affine mapping from sprite coordinates -> swung isometric door leaf
    // Hinge vertical line in sprite: x_s = hingeLeft ? 0 : cw, y_s in [lyHingeTop, lyHingeBot]
    // Free vertical line in sprite:  x_s = hingeLeft ? cw : 0, y_s in [lyFreeTop, lyFreeBot]
    const lyHTop = hingeLeft ? sprite.lyTop0 : sprite.lyTop1;
    const lyHBot = hingeLeft ? sprite.lyBot0 : sprite.lyBot1;
    const lyFTop = hingeLeft ? sprite.lyTop1 : sprite.lyTop0;
    const vScale = (hBot - hTop) / Math.max(1, lyHBot - lyHTop);

    // Solve 2D affine transform mapping:
    // (xH, lyHTop) -> (hx, hTop)
    // (xH, lyHBot) -> (hx, hBot)  => column 2 = (0, vScale)
    // (xF, lyFTop) -> (hx + vx, hTop + vy)
    const dxS = hingeLeft ? sprite.cw : -sprite.cw;
    const dyS = lyFTop - lyHTop;
    const m11 = vx / dxS;
    const m21 = (vy - dyS * vScale) / dxS;
    const m12 = 0;
    const m22 = vScale;
    const xH = hingeLeft ? 0 : sprite.cw;
    const tx = hx - m11 * xH;
    const ty = hTop - (m21 * xH + m22 * lyHTop);

    // Draw 3.5px solid walnut wood-stile thickness on the swinging latch edge
    const edgeShift = hingeLeft ? -3.2 * swingEase : 3.2 * swingEase;
    ctx.save();
    ctx.fillStyle = '#56341d';
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(hx + vx, hTop + vy);
    ctx.lineTo(hx + vx + edgeShift, hTop + vy);
    ctx.lineTo(hx + vx + edgeShift, hBot + vy);
    ctx.lineTo(hx + vx, hBot + vy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.transform(m11, m21, m12, m22, tx, ty);
    ctx.drawImage(sprite.canvas, 0, 0);
    // Subtle shading as the door panel turns at an angle to the window light
    if (swingEase > 0.05) {
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = `rgba(34, 20, 10, ${(0.16 * swingEase).toFixed(3)})`;
      ctx.fillRect(0, 0, sprite.cw, sprite.ch);
    }
    ctx.restore();
  }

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

    const preloads = [preloadImageAsset(station.art)];
    if (station.artAlt) preloads.push(preloadImageAsset(station.artAlt));
    const modPromise = (station.room === 'study' || station.room === 'workshop')
      ? import('./stations-study-workshop.js')
      : import('./stations-studio-factory.js');
    const dollyWait = state.reducedMotion
      ? Promise.resolve()
      : new Promise((r) => setTimeout(r, 210));

    const [, mod] = await Promise.all([Promise.all(preloads), modPromise, dollyWait]);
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
      state.zoom = 1.68;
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
          btn.addEventListener('click', () => enterRoom(btn.dataset.wingId));
          btn.addEventListener('mouseenter', () => setCaption({ label: roomsById.get(btn.dataset.wingId)?.name }));
          btn.addEventListener('focus', () => setCaption({ label: roomsById.get(btn.dataset.wingId)?.name }));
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
    }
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
  canvas.addEventListener('pointerdown', (e) => {
    if (state.mode !== 'room' || state.zoom <= 1.03) return;
    panDrag = { x: e.clientX, y: e.clientY, px: state.targetPanX, py: state.targetPanY };
  });
  window.addEventListener('pointermove', (e) => {
    if (!panDrag || state.mode !== 'room') return;
    const rect = canvas.getBoundingClientRect();
    const dr = computeRoomDrawRect(rect.width, rect.height, state.zoom, state.panX, state.panY, false);
    const nx = panDrag.px - (e.clientX - panDrag.x) / dr.dw;
    const ny = panDrag.py - (e.clientY - panDrag.y) / dr.dh;
    const clamped = clampPanForZoom(nx, ny, state.targetZoom);
    state.targetPanX = clamped.x;
    state.targetPanY = clamped.y;
    requestRender();
  });
  window.addEventListener('pointerup', () => { panDrag = null; });
  window.addEventListener('pointercancel', () => { panDrag = null; });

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
      const fpRec = ensureFloorplanArt();
      const dr = computeRoomDrawRect(vw, vh, state.zoom, state.panX, state.panY, true);
      if (fpRec?.feathered) {
        ctx.drawImage(fpRec.feathered, dr.dx, dr.dy, dr.dw, dr.dh);
      } else {
        animActive = true;
      }
    } else {
      const rec = ensureRoomArt(state.room);
      const dr = computeRoomDrawRect(vw, vh, state.zoom, state.panX, state.panY, false);
      if (rec?.feathered) {
        ctx.drawImage(rec.feathered, dr.dx, dr.dy, dr.dw, dr.dh);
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
  triggerAffordanceSweep();
  requestRender();
}

initHouseV7().catch((err) => {
  console.error('Failed to initialize House v7:', err);
});
