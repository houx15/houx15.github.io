// Homepage Spatial World Engine (v7/v8)
// - Complete Painting Stillness (Rule A): zero parallax, zero hover lift/scale/tilt, zero door ajar hover,
//   zero arrival pulse or zoom drift, zero glowing pulse dots, zero idle rAF ticks.
//   Hover/focus changes only warm light/colour in place inside that object's own bounds;
//   movement happens exclusively on click or tap (a drawer slides, a page turns, a door swings).
// - Strict 1-to-1 Category Objects (Rule B): each category object carries a physical in-room name
//   (engraved brass plate, drawer paper card, bookmark slip, or painted newsprint masthead) with zero floating labels.
// - Native Browser Sideways Scroll on Portrait Phones: #v7-scroll-viewport uses native overflow-x scrolling,
//   with default scroll stops framed so adjacent interactive objects visibly enter at the screen edges.

import { escapeHtml, getLabLang } from '../lab-common.js';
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

function roundedRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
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
  const soundBtn = document.getElementById('v7-sound-btn');
  const soundLabel = document.getElementById('v7-sound-label');
  if (!stageEl || !canvas || !hotspotLayer || !closeupStage || !closeupMount) return;

  const inlineJsonEl = document.getElementById('v7-inline-data');
  const data = inlineJsonEl
    ? JSON.parse(inlineJsonEl.textContent)
    : await fetch('/lab/house-v7-data.json').then((r) => {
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
      syncTrackAndHotspots(true, false);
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

  function getViewportSize() {
    const rect = stageEl.getBoundingClientRect();
    return {
      vpW: Math.round(rect.width || window.innerWidth || 1440),
      vpH: Math.round(rect.height || window.innerHeight || 900),
    };
  }

  function isPortraitPhoneSize(vpW, vpH) {
    return vpW < vpH * 0.82;
  }

  function computeTrackLayout(vpW, vpH, isFloorplan) {
    const portrait = isPortraitPhoneSize(vpW, vpH);
    if (portrait) {
      const trackH = vpH;
      const trackW = isFloorplan
        ? Math.round(vpH * (IMG_W / IMG_H))
        : Math.round(vpH * (IMG_W / IMG_H));
      return { portrait: true, trackW, trackH };
    }
    return { portrait: false, trackW: vpW, trackH: vpH };
  }

  function computeCoverDrawRect(cw, ch) {
    const scale = Math.max(cw / IMG_W, ch / IMG_H);
    const dw = IMG_W * scale;
    const dh = IMG_H * scale;
    const dx = (cw - dw) * 0.5;
    const dy = (ch - dh) * 0.5;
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
  };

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

  ensureRoomArt('study');
  preloadRoomDoorDestinations('study');

  function updateRoomTabsUI() {
    if (mapTokenBtn) {
      const inMap = state.mode === 'floorplan';
      mapTokenBtn.classList.toggle('is-active', inMap);
      mapTokenBtn.setAttribute('aria-pressed', inMap ? 'true' : 'false');
    }
  }

  function applyDefaultScrollForCurrentView(vpW, trackW, portrait) {
    if (!scrollViewport || scrollViewport === stageEl) return;
    if (!portrait || trackW <= vpW + 2) {
      scrollViewport.scrollLeft = 0;
      return;
    }
    const maxScroll = Math.max(0, trackW - vpW);
    let frac = 0.5;
    if (state.mode === 'floorplan') {
      frac = 0.205;
    } else {
      const rm = roomsById.get(state.room);
      if (typeof rm?.defaultMobileScrollFrac === 'number') {
        frac = rm.defaultMobileScrollFrac;
      }
    }
    scrollViewport.scrollLeft = Math.round(clamp(frac, 0, 1) * maxScroll);
  }

  function enterFloorPlan() {
    closeActiveOverlay(false);
    stageEl.classList.remove('is-focusing-object');
    state.hoveredId = null;
    state.focusedId = null;
    ensureFloorplanArt();
    state.mode = 'floorplan';
    updateRoomTabsUI();
    syncTrackAndHotspots(true, true);
    requestRender();
  }

  function enterRoom(roomId) {
    if (!roomsById.has(roomId)) return;
    closeActiveOverlay(false);
    stageEl.classList.remove('is-focusing-object');
    state.hoveredId = null;
    state.focusedId = null;
    ensureRoomArt(roomId);
    preloadRoomDoorDestinations(roomId);
    state.mode = 'room';
    state.room = roomId;
    updateRoomTabsUI();
    syncTrackAndHotspots(true, true);
    requestRender();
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
        openPortal(door.to);
      } else {
        enterRoom(door.to);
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

  // Hand-painted in-world physical category plates with organic gouache wear, tarnish, directional window light,
  // variable-weight sepia ink outlines, oxidized slotted screws, and grounded shadows matching the brass desk lamp.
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

  function drawSinglePhysicalPlate(plate, dr, isZh) {
    if (!plate?.text) return;
    const label = (plate.text[isZh ? 'zh' : 'en'] || '').trim();
    if (!label) return;

    const px = dr.dx + plate.x * dr.dw;
    const py = dr.dy + plate.y * dr.dh;
    const angleRad = ((plate.angle || 0) * Math.PI) / 180;
    const mat = plate.material || 'brass';
    const seed = hashSeed(`${plate.text.en}:${mat}`);
    const fontFamily = '"Newsreader", Georgia, "Songti SC", "STSong", serif';

    ctx.save();
    ctx.translate(px, py);
    if (typeof plate.skewY === 'number' && plate.skewY !== 0) {
      ctx.transform(1, plate.skewY, 0, 1, 0, 0);
    } else if (angleRad) {
      ctx.rotate(angleRad);
    }

    // 1. Direct letterpress ink onto already-painted upper drawer brass card holder in study-v7.webp
    if (mat === 'paper-drawer-ink') {
      const fPx = clamp((isZh ? 8.6 : 9.4) * dr.scale, 8.8, 11.2);
      ctx.font = `700 ${fPx.toFixed(1)}px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 248, 232, 0.36)';
      ctx.fillText(label, 0.4, 0.9);
      ctx.fillStyle = '#2d1c10';
      ctx.fillText(label, 0, 0.4);
      ctx.restore();
      return;
    }

    // 2. Direct sepia ink onto already-painted cream cotton bookmark slip coming out of the album in study-v7.webp
    if (mat === 'bookmark-ink') {
      const fPx = clamp((isZh ? 9.0 : 8.6) * dr.scale, 8.8, 11.0);
      ctx.font = `${isZh ? '' : 'italic '}700 ${fPx.toFixed(1)}px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 248, 232, 0.38)';
      ctx.fillText(label, 0.4, 0.9);
      ctx.fillStyle = '#2b1a0e';
      ctx.fillText(label, 0, 0.4);
      ctx.restore();
      return;
    }

    const baseFontPx = mat === 'wall-plaque'
      ? clamp(12.2 * dr.scale, 11.8, 14.2)
      : clamp(11.8 * dr.scale, 11.4, 13.6);

    ctx.font = `700 ${baseFontPx.toFixed(1)}px ${fontFamily}`;
    const textW = ctx.measureText(label).width;
    const w = mat === 'wall-plaque' ? Math.max(58, textW + 22) : Math.max(52, textW + 21);
    const h = Math.round(baseFontPx + (mat === 'wall-plaque' ? 9 : 8.5));
    const x0 = -w * 0.5;
    const y0 = -h * 0.5;

    // Grounded two-stage warm umber shadow (soft ambient + tight contact crease, matching the brass lamp base)
    ctx.save();
    ctx.fillStyle = 'rgba(34, 19, 7, 0.19)';
    traceOrganicPlatePath(ctx, x0 + 1.8, y0 + 2.7, w, h, 2.4, seed);
    ctx.fill();
    ctx.fillStyle = 'rgba(30, 16, 6, 0.30)';
    traceOrganicPlatePath(ctx, x0 + 0.8, y0 + 1.4, w, h, 2.4, seed);
    ctx.fill();
    ctx.restore();

    // Clip interior gouache brushwork & patina blotches to the organic hand-drawn plate contour
    ctx.save();
    traceOrganicPlatePath(ctx, x0, y0, w, h, 2.3, seed);
    ctx.clip();

    if (mat === 'wall-plaque') {
      // Aged warm limewash-and-ochre wall nameplate with rubbed brass bevel
      const wg = ctx.createLinearGradient(x0, y0, x0 + w * 0.8, y0 + h);
      wg.addColorStop(0, '#efe1c2');
      wg.addColorStop(0.55, '#d9c093');
      wg.addColorStop(1, '#bfa06d');
      ctx.fillStyle = wg;
      ctx.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
    } else if (mat === 'enamel') {
      // Weathered stone-cream trailhead enamel plaque with aged edge patina
      const eg = ctx.createLinearGradient(x0, y0, x0 + w * 0.5, y0 + h);
      eg.addColorStop(0, '#eee2c8');
      eg.addColorStop(0.6, '#dac7a2');
      eg.addColorStop(1, '#c2ab82');
      ctx.fillStyle = eg;
      ctx.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
    } else {
      // Worn antique gouache brass (exact warm olive-ochre-umber palette of the Study's painted brass desk lamp!)
      const sunShift = ((seed % 7) - 3) * 0.04;
      const bg = ctx.createLinearGradient(x0 + w * (0.15 + sunShift), y0, x0 + w * 0.85, y0 + h);
      bg.addColorStop(0, '#d8b772');
      bg.addColorStop(0.45, '#ba934d');
      bg.addColorStop(0.82, '#9c7536');
      bg.addColorStop(1, '#846029');
      ctx.fillStyle = bg;
      ctx.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);

      // Soft off-center window-light sheen patch (worn rubbed metal, never a uniform shiny rectangle!)
      const sheenX = x0 + w * (0.28 + ((seed % 5) * 0.06));
      const sheen = ctx.createRadialGradient(sheenX, y0 + h * 0.30, 1, sheenX, y0 + h * 0.35, w * 0.46);
      sheen.addColorStop(0, 'rgba(248, 226, 168, 0.38)');
      sheen.addColorStop(1, 'rgba(248, 226, 168, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(x0 - 2, y0 - 2, w + 4, h + 4);
    }

    // Deterministic organic tarnish & wear mottling around corners and lower rim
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

    // Subtle upper sunlit bevel hairline & lower inner tarnish crease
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

    // Variable-weight hand-inked sepia outline (lighter warm sepia top-left, deeper umber bottom-right)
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

    // Two tiny oxidized slotted mounting screws (each rotated slightly differently like real hand-driven brass screws!)
    const screwOff = mat === 'wall-plaque' ? 5.8 : 5.2;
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

    // Etched / stamped engraving ink with subtle lower catchlight
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(248, 228, 178, 0.34)';
    ctx.fillText(label, 0.4, 1.0);
    ctx.fillStyle = mat === 'enamel' ? '#232a20' : '#24150a';
    ctx.fillText(label, 0, 0.5);

    ctx.restore();
  }

  function drawPhysicalRoomPlates(dr, isFloorplan) {
    const isZh = getLabLang() === 'zh';
    if (isFloorplan) {
      for (const r of data.rooms) {
        if (r.floorplanPlate) {
          drawSinglePhysicalPlate(r.floorplanPlate, dr, isZh);
        }
      }
      return;
    }

    const room = roomsById.get(state.room);
    if (!room) return;
    const roomStations = data.stations.filter((s) => s.room === state.room);
    for (const s of roomStations) {
      if (s.plate) drawSinglePhysicalPlate(s.plate, dr, isZh);
    }
    for (const d of room.doors) {
      if (d.plate && (!state.doorSwing || state.doorSwing.door.id !== d.id)) {
        drawSinglePhysicalPlate(d.plate, dr, isZh);
      }
    }
  }

  // Strictly in-place light/colour reaction when pointer is on an object (Rule A):
  // - Clipped strictly to the active object's hotspot bounds so ZERO pixels outside that object ever change!
  // - Zero lift, zero scale, zero rotation, zero offset.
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

  async function openStation(stationId) {
    const station = stationsById.get(stationId);
    if (!station || station.href) return;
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

    const isPortrait = window.innerWidth <= 820;
    const primaryArt = (isPortrait && station.artPortrait) ? station.artPortrait : station.art;
    const preloads = [preloadImageAsset(primaryArt)];
    if (station.artAlt) preloads.push(preloadImageAsset(station.artAlt));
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

    const commonOpts = {
      station,
      data,
      getLang: getLabLang,
      sfx,
      signal: abortCtrl.signal,
      reducedMotion: state.reducedMotion,
      onExit: () => stepBackToRoom(),
    };

    if (station.room === 'study' || station.room === 'workshop') {
      state.mountedView = mod.mountStudyOrWorkshopStation(closeupMount, commonOpts);
    } else {
      state.mountedView = mod.mountStudioOrFactoryStation(closeupMount, commonOpts);
    }

    closeupMount.querySelector('button, [href], input, [tabindex="0"]')?.focus({ preventScroll: true });
  }

  async function openPortal(portalId) {
    closeActiveOverlay(false);

    const seq = ++state.openSeq;
    const abortCtrl = new AbortController();
    state.overlayAbort = abortCtrl;

    state.hoveredId = null;
    state.mode = 'portal';
    state.activePortalId = portalId;
    state.stationFullyOpaque = false;
    stageEl.classList.add('is-focusing-object');
    syncTrackAndHotspots(true, false);

    if (portalId === 'mountains') {
      const [, mod] = await Promise.all([
        preloadImageAsset('/assets/lab/v7/art/mountains-v7.webp'),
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
        onExit: () => stepBackToRoom(),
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
        onExit: () => stepBackToRoom(),
      });
    }

    if (abortCtrl.signal.aborted || state.openSeq !== seq) return;
    state.stationFullyOpaque = true;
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
    state.activeStationId = null;
    state.activePortalId = null;

    closeupStage.classList.remove('is-open', 'is-closing');
    closeupStage.hidden = true;
    closeupMount.innerHTML = '';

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
    stageEl.classList.remove('is-focusing-object');
    closeActiveOverlay(true);
    state.mode = 'room';
    updateRoomTabsUI();
    // Preserve current scroll position when returning from an object close-up!
    syncTrackAndHotspots(true, false);
    requestRender();
  }

  function syncTrackAndHotspots(rebuildDom = false, resetScroll = false) {
    const { vpW, vpH } = getViewportSize();
    if (!vpW || !vpH) return;
    const isFloorplan = state.mode === 'floorplan';
    const { portrait, trackW, trackH } = computeTrackLayout(vpW, vpH, isFloorplan);

    if (sceneTrack !== stageEl) {
      sceneTrack.style.width = `${trackW}px`;
      sceneTrack.style.height = `${trackH}px`;
    }
    if (scrollViewport !== stageEl) {
      scrollViewport.classList.toggle('is-native-x-scroll', portrait && (state.mode === 'room' || state.mode === 'floorplan'));
    }

    if (resetScroll || state.needsInitialScroll) {
      state.needsInitialScroll = false;
      applyDefaultScrollForCurrentView(vpW, trackW, portrait);
    }

    const isZh = getLabLang() === 'zh';

    if (state.mode === 'station' || state.mode === 'portal') {
      hotspotLayer.innerHTML = '';
      hotspotLayer.dataset.mode = 'overlay';
      return;
    }

    const dr = computeCoverDrawRect(trackW, trackH);

    if (isFloorplan) {
      const fpSig = `floorplan:${isZh ? 'zh' : 'en'}`;
      if (rebuildDom || hotspotLayer.dataset.mode !== fpSig) {
        hotspotLayer.dataset.mode = fpSig;
        hotspotLayer.innerHTML = data.rooms.map((r) => `
          <button type="button" class="v7-hotspot is-floorplan-wing" data-wing-id="${escapeHtml(r.id)}"
            aria-label="${escapeHtml(`${r.name[isZh ? 'zh' : 'en']}: ${r.subtitle[isZh ? 'zh' : 'en']}`)}"></button>
        `).join('');
        hotspotLayer.querySelectorAll('[data-wing-id]').forEach((btn) => {
          const wid = btn.dataset.wingId;
          btn.addEventListener('click', () => enterRoom(wid));
          btn.addEventListener('mouseenter', () => {
            state.hoveredId = wid;
            sfx.playHoverBrush();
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
          sfx.playHoverBrush();
          requestRender();
        });
        el.addEventListener('mouseleave', () => {
          if (state.hoveredId === id) {
            state.hoveredId = null;
            requestRender();
          }
        });
        el.addEventListener('focus', () => {
          state.focusedId = id;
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
            if (kind === 'station') openStation(id);
            else if (found) activateDoor(found.item);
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
  }

  mapTokenBtn?.addEventListener('click', () => {
    sfx.playSwitchSnap();
    if (state.mode === 'floorplan') {
      enterRoom(state.room);
    } else {
      enterFloorPlan();
    }
  });

  window.__v7Debug = {
    enterRoom: (id) => enterRoom(id),
    enterFloorPlan: () => enterFloorPlan(),
    openStation: (id) => openStation(id),
    openPortal: (id) => openPortal(id),
    stepBackToRoom: () => stepBackToRoom(),
    setScrollLeft: (px) => {
      if (scrollViewport) scrollViewport.scrollLeft = px;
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
      if (state.mode === 'station' || state.mode === 'portal') {
        e.preventDefault();
        stepBackToRoom();
      } else if (state.mode === 'floorplan') {
        e.preventDefault();
        enterRoom(state.room);
      }
      return;
    }
    if (inField || state.mode === 'station' || state.mode === 'portal') return;
    if (e.key === '0' || e.key === 'm' || e.key === 'M') { e.preventDefault(); enterFloorPlan(); }
    else if (e.key === '1') { e.preventDefault(); enterRoom('study'); }
    else if (e.key === '2') { e.preventDefault(); enterRoom('workshop'); }
    else if (e.key === '3') { e.preventDefault(); enterRoom('studio'); }
  });

  window.addEventListener('lab:langchange', () => {
    syncSoundButton();
    syncTrackAndHotspots(true, false);
    if (state.mountedView?.refreshLang) state.mountedView.refreshLang();
    requestRender();
  });

  function renderFrame(now) {
    rafId = 0;

    if ((state.mode === 'station' || state.mode === 'portal') && state.stationFullyOpaque) {
      return;
    }

    const { vpW, vpH } = getViewportSize();
    if (!vpW || !vpH) return;
    const isFloorplan = state.mode === 'floorplan';
    const { trackW, trackH } = computeTrackLayout(vpW, vpH, isFloorplan);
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
      const fpRec = ensureFloorplanArt();
      if (fpRec?.ready) {
        ctx.drawImage(fpRec.img, dr.dx, dr.dy, dr.dw, dr.dh);
        drawPhysicalRoomPlates(dr, true);
        drawInPlaceActiveLight(dr, true);
      } else {
        animActive = true;
      }
    } else {
      const rec = ensureRoomArt(state.room);
      if (rec?.ready) {
        ctx.drawImage(rec.img, dr.dx, dr.dy, dr.dw, dr.dh);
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

  let prevPortraitMode = null;
  window.addEventListener('resize', () => {
    const { vpW, vpH } = getViewportSize();
    const nowPortrait = isPortraitPhoneSize(vpW, vpH);
    const modeChanged = prevPortraitMode !== null && prevPortraitMode !== nowPortrait;
    prevPortraitMode = nowPortrait;
    state.hotspotsDirty = true;
    syncTrackAndHotspots(false, modeChanged);
    if (state.mountedView?.refreshLang) state.mountedView.refreshLang();
    requestRender();
  });

  syncSoundButton();
  updateRoomTabsUI();
  syncTrackAndHotspots(true, true);
  requestRender();
}

initHouseV7().catch((err) => {
  console.error('Failed to initialize House v7:', err);
});
