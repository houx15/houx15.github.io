// Portal B: Milky Way Freefall -> Interactive 3D-Projected Hand-Painted Travel Globe — Round 2
// - Fixed 23.4-degree antique-brass meridian axle (longitude-only polar spin, dt exponential damping, idle-zero rAF)
// - East Asia 2.1x optical cluster zoom + riveted midnight-and-brass astronomical horizon cartouche (zero white web card, zero authoring notes)

import { escapeHtml } from '../lab-common.js';
import { paginateProseByDomMeasurement, renderNoOrphanTitleHtml } from './text-layout.js';

const AXLE_TILT = (25.2 * Math.PI) / 180;
const VIEW_PITCH = (26 * Math.PI) / 180;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function mountGalaxyGlobePortal(mountEl, { data, getLang, sfx, signal, reducedMotion, onExit, initialRoute, onRouteChange }) {
  const [bgImg, texImg, standImg] = await Promise.all([
    loadImage('/assets/lab/v7/art/galaxy-bg.webp'),
    loadImage('/assets/lab/v7/art/galaxy-globe-tex.webp'),
    loadImage('/assets/lab/v7/art/globe-stand.webp'),
  ]);
  if (signal?.aborted) return { refreshLang() {}, destroy() {} };

  const texW = 720;
  const texH = 360;
  const texCanvas = document.createElement('canvas');
  texCanvas.width = texW;
  texCanvas.height = texH;
  const texCtx = texCanvas.getContext('2d', { willReadFrequently: true });
  texCtx.drawImage(texImg, 0, 0, texW, texH);
  const texPixels = texCtx.getImageData(0, 0, texW, texH).data;

  let activeIdx = 0;
  if (initialRoute?.pinId) {
    const foundIdx = (data.travelPins || []).findIndex((p) => p.id === initialRoute.pinId);
    if (foundIdx >= 0) activeIdx = foundIdx;
  }
  let cardFlipped = Boolean(initialRoute?.flipped);
  let notePage = Math.max(0, (Number(initialRoute?.page) || 1) - 1);
  let notePagesCount = 1;
  const initPin = data.travelPins[activeIdx] || data.travelPins[0];
  let rotLon = ((initPin ? initPin.lon : 114) * Math.PI) / 180;
  let velLon = 0;
  let targetLon = null;
  let clusterZoom = false;
  let zoomScale = 1.0;
  let targetZoomScale = 1.0;
  let lastTickStep = Math.floor((rotLon * 180) / Math.PI / 15);

  const fallStart = performance.now() - 2000;
  const fallDuration = 1;
  let lastFrameTs = fallStart;
  let rafId = 0;

  mountEl.innerHTML = `
    <div class="v7-galaxy-shell" data-portal="galaxy">
      <canvas class="v7-galaxy-canvas" id="v7-galaxy-canvas"
        aria-label="Interactive 3D painted travel globe mounted on a 23.4-degree brass meridian axle in the Milky Way. Drag horizontally to spin."></canvas>

      <button type="button" class="v7-paper-corner-back" id="v7-galaxy-back" aria-keyshortcuts="Escape">
        <svg viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 6L7 11l6 5"/><path d="M8 11h8"/></svg>
        <span class="v7-sr-only" id="v7-galaxy-back-label">Return through Starlight Door</span>
      </button>

      <div class="v7-globe-kbd-target" id="v7-globe-kbd-target" tabindex="0" role="group"
        aria-label="Spin travel globe around its brass axle with Left and Right arrow keys"></div>

      <aside class="v7-globe-hud" aria-live="polite">
        <div class="v7-postcard-scene" id="v7-globe-postcard"></div>
      </aside>
    </div>
  `;

  const canvas = mountEl.querySelector('#v7-galaxy-canvas');
  const ctx = canvas.getContext('2d');
  const backBtn = mountEl.querySelector('#v7-galaxy-back');
  const backLabelEl = mountEl.querySelector('#v7-galaxy-back-label');
  const postcardEl = mountEl.querySelector('#v7-globe-postcard');
  const kbdTarget = mountEl.querySelector('#v7-globe-kbd-target');

  const SPH = 320;
  const sphCanvas = document.createElement('canvas');
  sphCanvas.width = SPH;
  sphCanvas.height = SPH;
  const sphCtx = sphCanvas.getContext('2d');
  const sphImgData = sphCtx.createImageData(SPH, SPH);
  const outPx = sphImgData.data;

  const half = SPH / 2;
  const rad = half - 2;
  const cosTilt = Math.cos(AXLE_TILT);
  const sinTilt = Math.sin(AXLE_TILT);
  const cosPitch = Math.cos(VIEW_PITCH);
  const sinPitch = Math.sin(VIEW_PITCH);

  const sphereMask = new Float32Array(SPH * SPH * 4);
  for (let py = 0; py < SPH; py++) {
    const syScreen = -(py - half + 0.5) / rad;
    for (let px = 0; px < SPH; px++) {
      const sxScreen = (px - half + 0.5) / rad;
      const r2 = sxScreen * sxScreen + syScreen * syScreen;
      const off = (py * SPH + px) * 4;
      if (r2 <= 1) {
        const szScreen = Math.sqrt(1 - r2);
        const cx = sxScreen * cosTilt - syScreen * sinTilt;
        const cy = sxScreen * sinTilt + syScreen * cosTilt;
        const cz = szScreen;
        const wy = Math.max(-1, Math.min(1, cy * cosPitch + cz * sinPitch));
        const wz0 = -cy * sinPitch + cz * cosPitch;
        const wx0 = cx;

        const dot = Math.max(0, sxScreen * -0.34 + syScreen * 0.38 + szScreen * 0.86);
        const limb = Math.pow(szScreen, 0.32);
        const shade = (0.48 + 0.56 * dot) * (0.72 + 0.28 * limb);

        sphereMask[off] = wx0;
        sphereMask[off + 1] = wy;
        sphereMask[off + 2] = wz0;
        sphereMask[off + 3] = shade;
      } else {
        sphereMask[off + 3] = -1;
      }
    }
  }

  const stars = Array.from({ length: 64 }, (_, i) => ({
    x: ((i * 73 + 19) % 100) / 100,
    y: ((i * 41 + 7) % 100) / 100,
    r: 0.8 + (i % 3) * 0.6,
    spd: 0.4 + (i % 5) * 0.25,
  }));

  function requestGlobeFrame() {
    if (!rafId && !signal?.aborted) {
      lastFrameTs = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  }

  function emitPostcardRoute(push = false) {
    const pin = data.travelPins[activeIdx] || data.travelPins[0];
    if (!pin) return;
    onRouteChange?.({
      view: 'places',
      pinId: pin.id,
      flipped: cardFlipped,
      page: cardFlipped && notePage > 0 ? notePage + 1 : 1,
    }, { push });
  }

  function selectPinByIndex(idx, spinTo = true, pushRoute = true, focusId = null) {
    const count = data.travelPins.length;
    activeIdx = ((idx % count) + count) % count;
    notePage = 0;
    const pin = data.travelPins[activeIdx];
    if (spinTo) {
      targetLon = (pin.lon * Math.PI) / 180;
      velLon = 0;
      if (pin.region !== 'china' && clusterZoom) {
        clusterZoom = false;
        targetZoomScale = 1.0;
        canvas.dataset.consumeWheel = 'false';
      }
      sfx.playPageTurn();
    }
    renderDomCopy(focusId);
    requestGlobeFrame();
    if (pushRoute && pin) {
      onRouteChange?.({ view: 'places', pinId: pin.id, flipped: false, page: 1 }, { push: true });
    }
  }

  function toggleClusterZoom(forceVal = null) {
    clusterZoom = forceVal !== null ? forceVal : !clusterZoom;
    targetZoomScale = clusterZoom ? 2.05 : 1.0;
    canvas.dataset.consumeWheel = clusterZoom ? 'true' : 'false';
    if (clusterZoom) {
      targetLon = (113.5 * Math.PI) / 180;
      velLon = 0;
    }
    if (reducedMotion) zoomScale = targetZoomScale;
    sfx.playGlobeTick(1.2);
    renderDomCopy();
    requestGlobeFrame();
  }

  function renderDomCopy(focusId = null) {
    const isZh = getLang() === 'zh';
    const pin = data.travelPins[activeIdx] || data.travelPins[0];
    if (backLabelEl) backLabelEl.textContent = isZh ? '返回画室' : 'Return through Starlight Door';
    canvas.setAttribute(
      'aria-label',
      isZh
        ? '银河系手绘旅行地球仪，左右拖动旋转查看足迹地点'
        : 'Interactive 3D painted travel globe mounted on a 23.4-degree brass meridian axle in the Milky Way. Drag horizontally to spin.'
    );
    kbdTarget.setAttribute(
      'aria-label',
      isZh
        ? '使用方向键切换与旋转旅行地球仪上的足迹地点'
        : 'Use Left, Right, Up, and Down arrow keys to choose places and spin the travel globe'
    );

    const kindLabel = pin.kind === 'campus'
      ? (isZh ? '求学与访学' : 'ACADEMIC')
      : pin.kind === 'community'
        ? (isZh ? '乡村支教' : 'FIELDWORK')
        : (isZh ? '山野赛道' : 'TRAIL / RACE');
    const coords = `${Math.abs(pin.lat).toFixed(1)}°${pin.lat >= 0 ? 'N' : 'S'} ${Math.abs(pin.lon).toFixed(1)}°${pin.lon >= 0 ? 'E' : 'W'}`;
    const stampNo = `${String(activeIdx + 1).padStart(2, '0')}/${data.travelPins.length}`;
    const placeName = pin.place[isZh ? 'zh' : 'en'];
    const placeTitleHtml = renderNoOrphanTitleHtml(placeName, escapeHtml);

    const renderPinArrow = (dir, id, label) => {
      const d = dir < 0
        ? 'M16.5 7H3.5M8 2.6L3.3 7 8 11.4'
        : 'M3.5 7h13M12 2.6L16.7 7 12 11.4';
      return `
        <button type="button" class="v7-folio-turn-link v7-ink-arrow-btn v7-place-step-btn" id="${escapeHtml(id)}" aria-label="${escapeHtml(label)}">
          <svg class="v7-ink-turn-svg" viewBox="0 0 20 14" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>
          <span class="v7-sr-only">${escapeHtml(label)}</span>
        </button>
      `;
    };

    postcardEl.innerHTML = `
      <div class="v7-vintage-postcard${cardFlipped ? ' is-flipped' : ''}" id="v7-postcard-flipper">
        <div class="v7-postcard-inner">
          <!-- Front: Brass-grommeted linen luggage postcard with circular cancellation postmark -->
          <div class="v7-postcard-face v7-postcard-front">
            <button type="button" class="v7-postcard-flip-btn" id="v7-postcard-flip-front" data-flip-postcard>
              <span class="v7-luggage-grommet" aria-hidden="true"></span>
              <span class="v7-postmark-row">
                <span class="v7-tag-kicker">${escapeHtml(kindLabel)} · ${escapeHtml(pin.period)}</span>
                <span class="v7-postmark-seal">${escapeHtml(stampNo)}</span>
              </span>
              <strong class="v7-postcard-title">${placeTitleHtml}</strong>
              <span class="v7-sr-only"> (${isZh ? '翻转查看详情' : 'Flip postcard'})</span>
            </button>
            <div class="v7-postcard-coords-line">
              <span>${escapeHtml(coords)}</span>
              <div class="v7-postcard-step-pair">
                ${renderPinArrow(-1, 'v7-place-prev', isZh ? '上一处足迹' : 'Previous place')}
                ${renderPinArrow(1, 'v7-place-next', isZh ? '下一处足迹' : 'Next place')}
              </div>
            </div>
          </div>

          <!-- Reverse: Divided vintage postcard back with postage stamp box & paged sepia handwriting -->
          <div class="v7-postcard-face v7-postcard-back">
            <button type="button" class="v7-postcard-flip-btn is-back-flip" id="v7-postcard-flip-back" data-flip-postcard>
              <span class="v7-postcard-back-top">
                <span class="v7-tag-kicker">${escapeHtml(coords)}</span>
                <span class="v7-postcard-stamp-box" aria-hidden="true">
                  <span>${escapeHtml(pin.period.slice(0, 4))}</span>
                </span>
              </span>
              <span class="v7-postcard-body" id="v7-postcard-body"></span>
              <span class="v7-sr-only"> (${isZh ? '翻回明信片正面' : 'Flip postcard to front'})</span>
            </button>
            <div class="v7-postcard-back-foot" id="v7-postcard-back-foot">
              ${pin.url ? `<a class="v7-postcard-ink-link" href="${escapeHtml(pin.url)}"${pin.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${isZh ? '查阅原始记录' : 'Archive record'}</a>` : '<span></span>'}
              <div class="v7-postcard-step-pair" id="v7-postcard-back-controls">
                ${renderPinArrow(-1, 'v7-place-back-prev', isZh ? '上一处足迹' : 'Previous place')}
                ${renderPinArrow(1, 'v7-place-back-next', isZh ? '下一处足迹' : 'Next place')}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const fullNote = (pin.note[isZh ? 'zh' : 'en'] || '').trim();
    const bodyEl = postcardEl.querySelector('#v7-postcard-body');
    const backControlsEl = postcardEl.querySelector('#v7-postcard-back-controls');
    if (bodyEl) {
      if (!cardFlipped) {
        bodyEl.textContent = fullNote;
        notePagesCount = 1;
      } else {
        const measuredPages = fullNote
          ? paginateProseByDomMeasurement(fullNote, (sample) => {
              bodyEl.textContent = sample;
              return bodyEl.scrollHeight <= bodyEl.clientHeight + 1;
            })
          : [''];
        notePagesCount = Math.max(1, measuredPages.length);
        if (notePage >= notePagesCount) notePage = notePagesCount - 1;
        if (notePage < 0) notePage = 0;
        bodyEl.textContent = measuredPages[notePage] || '';
        if (notePagesCount > 1 && backControlsEl) {
          backControlsEl.innerHTML = `
            ${notePage > 0 ? renderPinArrow(-1, 'v7-postcard-page-prev', isZh ? '上一页' : 'Previous page') : ''}
            <span class="v7-folio-num">${notePage + 1} / ${notePagesCount}</span>
            ${notePage < notePagesCount - 1 ? renderPinArrow(1, 'v7-postcard-page-next', isZh ? '下一页' : 'Next page') : ''}
          `;
        }
      }
    }

    postcardEl.querySelector('#v7-postcard-page-prev')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (notePage > 0) {
        notePage--;
        sfx.playPageTurn();
        renderDomCopy(notePage > 0 ? 'v7-postcard-page-prev' : 'v7-postcard-page-next');
        emitPostcardRoute(false);
      }
    }, { signal });

    postcardEl.querySelector('#v7-postcard-page-next')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (notePage < notePagesCount - 1) {
        notePage++;
        sfx.playPageTurn();
        renderDomCopy(notePage < notePagesCount - 1 ? 'v7-postcard-page-next' : 'v7-postcard-page-prev');
        emitPostcardRoute(false);
      }
    }, { signal });

    postcardEl.querySelectorAll('[data-flip-postcard]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        cardFlipped = !cardFlipped;
        if (!cardFlipped) notePage = 0;
        const nextFocusId = cardFlipped ? 'v7-postcard-flip-back' : 'v7-postcard-flip-front';
        sfx.playPageTurn(1.12);
        renderDomCopy(nextFocusId);
        emitPostcardRoute(false);
      }, { signal });
    });

    postcardEl.querySelectorAll('#v7-place-prev, #v7-place-back-prev').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        cardFlipped = false;
        selectPinByIndex(activeIdx - 1, true, true, 'v7-place-prev');
      }, { signal });
    });

    postcardEl.querySelectorAll('#v7-place-next, #v7-place-back-next').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        cardFlipped = false;
        selectPinByIndex(activeIdx + 1, true, true, 'v7-place-next');
      }, { signal });
    });

    if (focusId) {
      mountEl.querySelector(`#${CSS.escape(focusId)}`)?.focus({ preventScroll: true });
    }
  }

  backBtn.addEventListener('click', () => onExit(), { signal });

  let dragging = false;
  let dragMoved = false;
  let lastX = 0;
  let lastMoveTs = 0;
  let projectedPins = [];

  mountEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.v7-globe-hud, .v7-paper-corner-back')) return;
    dragging = true;
    dragMoved = false;
    lastX = e.clientX;
    lastMoveTs = performance.now();
    targetLon = null;
    velLon = 0;
    requestGlobeFrame();
  }, { signal });

  window.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const now = performance.now();
    const dt = Math.max(0.008, Math.min(0.06, (now - lastMoveTs) / 1000));
    const dx = e.clientX - lastX;
    if (Math.abs(dx) > 3) dragMoved = true;
    lastX = e.clientX;
    lastMoveTs = now;
    const sens = clusterZoom ? 0.0042 : 0.0075;
    rotLon -= dx * sens;
    velLon = clamp((-dx * sens) / dt, -5.5, 5.5) * 0.45;
    requestGlobeFrame();
  }, { signal });

  function finishGlobePointer(e, cancelled = false) {
    if (!dragging) return;
    dragging = false;
    if (!cancelled && !dragMoved && e) {
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const hits = projectedPins
        .filter((pp) => pp.visible && Math.hypot(cx - pp.sx, cy - pp.sy) < 26)
        .sort((a, b) => Math.hypot(cx - a.sx, cy - a.sy) - Math.hypot(cx - b.sx, cy - b.sy));
      if (hits.length > 0) {
        if (!clusterZoom && hits.length >= 2 && hits[0].pin.region === 'china') {
          toggleClusterZoom(true);
        }
        const idx = data.travelPins.findIndex((p) => p.id === hits[0].pin.id);
        if (idx >= 0) {
          cardFlipped = false;
          selectPinByIndex(idx, true);
        }
      } else {
        // Clicking empty outer starry margin outside the centered globe & stand steps back through the Starlight Door
        const vw = rect.width;
        const vh = rect.height;
        const isMob = vw < 780;
        const gx = vw * 0.5;
        const gy = isMob ? Math.min(vh * 0.30, 236) : vh * 0.43;
        const baseR = isMob
          ? Math.max(96, Math.min(136, vw * 0.31))
          : Math.max(152, Math.min(220, Math.min(vw * 0.23, vh * 0.31)));
        const inStand = Math.abs(cx - gx) < baseR * 0.72 && cy > gy && cy < gy + baseR * 1.62;
        if (!inStand && Math.hypot(cx - gx, cy - gy) > baseR * zoomScale * 1.30) {
          onExit();
          return;
        }
      }
    }
    requestGlobeFrame();
  }

  window.addEventListener('pointerup', (e) => finishGlobePointer(e, false), { signal });
  window.addEventListener('pointercancel', (e) => finishGlobePointer(e, true), { signal });

  canvas.addEventListener('dblclick', (e) => {
    e.preventDefault();
    toggleClusterZoom();
  }, { signal });

  canvas.addEventListener('wheel', (e) => {
    if (e.deltaY < -18 && !clusterZoom) {
      e.preventDefault();
      e.stopPropagation();
      toggleClusterZoom(true);
    } else if (e.deltaY > 18 && clusterZoom) {
      e.preventDefault();
      e.stopPropagation();
      toggleClusterZoom(false);
    }
  }, { passive: false, signal });

  function handlePlaceKeyStep(e, keepTargetId = null) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      cardFlipped = false;
      selectPinByIndex(activeIdx + 1, true, true, keepTargetId);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      cardFlipped = false;
      selectPinByIndex(activeIdx - 1, true, true, keepTargetId);
    }
  }

  kbdTarget.addEventListener('keydown', (e) => handlePlaceKeyStep(e, 'v7-globe-kbd-target'), { signal });
  window.addEventListener('keydown', (e) => {
    if (e.target === kbdTarget || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === '[' || e.key === ']') {
      e.preventDefault();
      const dir = (e.key === 'ArrowDown' || e.key === ']') ? 1 : -1;
      cardFlipped = false;
      const activeId = document.activeElement?.id || null;
      selectPinByIndex(activeIdx + dir, true, true, activeId);
    }
  }, { signal });

  window.addEventListener('resize', () => {
    renderDomCopy();
    requestGlobeFrame();
  }, { signal });

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function renderSphereBuffer() {
    const cosLon = Math.cos(rotLon);
    const sinLon = Math.sin(rotLon);

    for (let i = 0, p = 0; i < sphereMask.length; i += 4, p += 4) {
      const shade = sphereMask[i + 3];
      if (shade < 0) {
        outPx[p + 3] = 0;
        continue;
      }
      const wx0 = sphereMask[i];
      const wy = sphereMask[i + 1];
      const wz0 = sphereMask[i + 2];

      const wx = wx0 * cosLon + wz0 * sinLon;
      const wz = -wx0 * sinLon + wz0 * cosLon;

      const lon = Math.atan2(wx, wz);
      const lat = Math.asin(wy);

      let u = ((lon / (Math.PI * 2)) + 0.5) * texW;
      if (u < 0) u += texW;
      if (u >= texW) u -= texW;
      const v = Math.max(0, Math.min(texH - 1, (0.5 - lat / Math.PI) * texH));

      const ti = ((v | 0) * texW + (u | 0)) * 4;
      outPx[p] = Math.min(255, (texPixels[ti] * shade) | 0);
      outPx[p + 1] = Math.min(255, (texPixels[ti + 1] * shade) | 0);
      outPx[p + 2] = Math.min(255, (texPixels[ti + 2] * shade) | 0);
      outPx[p + 3] = 255;
    }
    sphCtx.putImageData(sphImgData, 0, 0);
  }

  function frame(now) {
    rafId = 0;
    if (signal?.aborted) return;

    const dt = Math.max(0.001, Math.min(0.05, (now - lastFrameTs) / 1000));
    lastFrameTs = now;

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(320, Math.round(rect.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const rawFall = Math.min(1, (now - fallStart) / fallDuration);
    const fallEase = 1 - Math.pow(1 - rawFall, 3);
    const fallRush = (1 - fallEase) * 250;

    if (reducedMotion) {
      zoomScale = targetZoomScale;
    } else {
      zoomScale += (targetZoomScale - zoomScale) * Math.min(1, dt * 9.5);
      if (Math.abs(targetZoomScale - zoomScale) < 0.002) zoomScale = targetZoomScale;
    }

    if (!dragging) {
      if (targetLon !== null) {
        let dLon = targetLon - rotLon;
        while (dLon > Math.PI) dLon -= Math.PI * 2;
        while (dLon < -Math.PI) dLon += Math.PI * 2;
        if (reducedMotion || Math.abs(dLon) < 0.0025) {
          rotLon += dLon;
          targetLon = null;
        } else {
          rotLon += dLon * Math.min(1, dt * 8.5);
        }
      } else if (Math.abs(velLon) > 0) {
        rotLon += velLon * dt;
        velLon *= Math.pow(0.08, dt);
        if (Math.abs(velLon) < 0.012) velLon = 0;
      }
    }

    const tickStep = Math.floor((rotLon * 180) / Math.PI / 15);
    if (tickStep !== lastTickStep) {
      if (Math.abs(velLon) > 0.12 || dragging) sfx.playGlobeTick(velLon);
      lastTickStep = tickStep;
    }

    const bgScale = Math.max(w / bgImg.width, (h + 250) / bgImg.height);
    const bw = bgImg.width * bgScale;
    const bh = bgImg.height * bgScale;
    ctx.drawImage(bgImg, (w - bw) * 0.5, (h - bh) * 0.5 - fallRush * 0.72, bw, bh);

    if (rawFall < 1) {
      ctx.save();
      for (const st of stars) {
        const sy = ((st.y * h - fallRush * st.spd * 2.4) % h + h) % h;
        const sx = st.x * w;
        const streak = (1 - fallEase) * 24 * st.spd;
        ctx.strokeStyle = 'rgba(255, 244, 214, 0.72)';
        ctx.lineWidth = st.r;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx, sy + Math.max(1.2, streak));
        ctx.stroke();
      }
      ctx.restore();
    }

    const isNarrow = w < 780;
    const gx = w * 0.50;
    const baseGy = isNarrow ? Math.min(h * 0.265, 224) : h * 0.388;
    const gy = baseGy + (1 - fallEase) * (h * 0.58);
    const baseRadius = isNarrow
      ? Math.max(88, Math.min(116, Math.min(w * 0.285, h * 0.135)))
      : Math.max(138, Math.min(186, Math.min(w * 0.20, h * 0.205)));
    const gRadius = baseRadius * zoomScale;

    renderSphereBuffer();

    // Soft starlight atmospheric halo behind the centered globe
    const halo = ctx.createRadialGradient(gx, gy, gRadius * 0.65, gx, gy, gRadius * 1.48);
    halo.addColorStop(0, 'rgba(238, 210, 148, 0.22)');
    halo.addColorStop(1, 'rgba(18, 25, 46, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(gx, gy, gRadius * 1.48, 0, Math.PI * 2);
    ctx.fill();

    // =========================================================================
    // SPHERE + HAND-PAINTED GOUACHE & INK TURNED WALNUT STAND & BRASS MERIDIAN
    // (globe-stand.webp: ring center at (0.5000, 0.3750), inner radius 0.2545, base foot at 0.9545)
    // =========================================================================
    const standRingInnerR = gRadius * 1.052;
    const standSize = standRingInnerR / 0.2545;
    const standX = gx - standSize * 0.50;
    const standY = gy - standSize * 0.375;
    const standFootY = standY + standSize * 0.9545;
    const footRx = gRadius * 0.82;
    const footRy = Math.max(12, gRadius * 0.13);

    // Soft cosmic ground shadow beneath the painted turned walnut base
    ctx.save();
    const baseShadow = ctx.createRadialGradient(gx, standFootY + 4, footRx * 0.15, gx, standFootY + 4, footRx * 1.25);
    baseShadow.addColorStop(0, 'rgba(4, 7, 16, 0.68)');
    baseShadow.addColorStop(0.55, 'rgba(4, 7, 16, 0.26)');
    baseShadow.addColorStop(1, 'rgba(4, 7, 16, 0)');
    ctx.fillStyle = baseShadow;
    ctx.translate(gx, standFootY + 4);
    ctx.scale(1, footRy / Math.max(1, footRx));
    ctx.beginPath();
    ctx.arc(0, 0, footRx * 1.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Rotating 3D gouache globe sphere
    ctx.drawImage(sphCanvas, gx - gRadius, gy - gRadius, gRadius * 2, gRadius * 2);
    ctx.strokeStyle = '#231409';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(gx, gy, gRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Hand-painted gouache & ink engraved antique-brass meridian ring, scroll cradle & turned walnut woodgrain stand
    ctx.drawImage(standImg, standX, standY, standSize, standSize);

    const cosLon = Math.cos(rotLon);
    const sinLon = Math.sin(rotLon);
    const activePinId = data.travelPins[activeIdx]?.id;
    projectedPins = [];

    for (const pin of data.travelPins) {
      const la = (pin.lat * Math.PI) / 180;
      const lo = (pin.lon * Math.PI) / 180;
      const wx = Math.cos(la) * Math.sin(lo);
      const wy = Math.sin(la);
      const wz = Math.cos(la) * Math.cos(lo);

      const wx0 = wx * cosLon - wz * sinLon;
      const wz0 = wx * sinLon + wz * cosLon;
      const cy = wy * cosPitch - wz0 * sinPitch;
      const cz = wy * sinPitch + wz0 * cosPitch;
      const cx = wx0;
      const sxScreen = cx * cosTilt + cy * sinTilt;
      const syScreen = -cx * sinTilt + cy * cosTilt;

      const visible = cz > 0.06;
      const px = gx + sxScreen * gRadius;
      const py = gy - syScreen * gRadius;
      projectedPins.push({ pin, sx: px, sy: py, sz: cz, visible });
    }

    projectedPins.sort((a, b) => a.sz - b.sz);
    for (const pp of projectedPins) {
      if (!pp.visible) continue;
      const isSelected = pp.pin.id === activePinId;
      const r = isSelected ? 7.2 : (clusterZoom ? 5.6 : 4.6);

      ctx.fillStyle = 'rgba(43, 29, 20, 0.35)';
      ctx.beginPath();
      ctx.ellipse(pp.sx + 2, pp.sy + 3, r * 0.85, r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isSelected ? '#c94a2e' : '#e4b454';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(pp.sx, pp.sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (isSelected) {
        ctx.strokeStyle = 'rgba(255, 245, 222, 0.94)';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.arc(pp.sx, pp.sy, r + 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    const stillActive = rawFall < 1
      || dragging
      || targetLon !== null
      || Math.abs(velLon) > 0
      || Math.abs(targetZoomScale - zoomScale) > 0.001;
    if (stillActive) {
      rafId = requestAnimationFrame(frame);
    }
  }

  signal?.addEventListener('abort', () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  });

  mountEl.addEventListener('v7:lang', () => renderDomCopy(), { signal });
  renderDomCopy();
  requestGlobeFrame();

  return {
    refreshLang: () => renderDomCopy(),
    applyRoute(rt) {
      if (rt?.pinId) {
        const idx = (data.travelPins || []).findIndex((p) => p.id === rt.pinId);
        if (idx >= 0 && idx !== activeIdx) {
          cardFlipped = Boolean(rt?.flipped);
          notePage = Math.max(0, (Number(rt?.page) || 1) - 1);
          selectPinByIndex(idx, true, false);
          return;
        }
      }
      cardFlipped = Boolean(rt?.flipped);
      notePage = Math.max(0, (Number(rt?.page) || 1) - 1);
      renderDomCopy();
    },
    destroy() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },
  };
}
