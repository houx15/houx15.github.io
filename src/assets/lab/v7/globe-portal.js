// Portal B: Milky Way Freefall -> Interactive 3D-Projected Hand-Painted Travel Globe — Round 2
// - Fixed 23.4-degree antique-brass meridian axle (longitude-only polar spin, dt exponential damping, idle-zero rAF)
// - East Asia 2.1x optical cluster zoom + riveted midnight-and-brass astronomical horizon cartouche (zero white web card, zero authoring notes)

import { escapeHtml } from '../lab-common.js';

const AXLE_TILT = (23.4 * Math.PI) / 180;
const VIEW_PITCH = (26 * Math.PI) / 180;

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function mountGalaxyGlobePortal(mountEl, { data, getLang, sfx, signal, reducedMotion, onExit }) {
  const [bgImg, texImg] = await Promise.all([
    loadImage('/assets/lab/v7/art/galaxy-bg.webp'),
    loadImage('/assets/lab/v7/art/galaxy-globe-tex.webp'),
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
  let cardFlipped = false;
  let rotLon = (114 * Math.PI) / 180;
  let velLon = reducedMotion ? 0 : -0.42;
  let targetLon = null;
  let clusterZoom = false;
  let zoomScale = 1.0;
  let targetZoomScale = 1.0;
  let lastTickStep = Math.floor((rotLon * 180) / Math.PI / 15);

  const fallStart = performance.now();
  const fallDuration = reducedMotion ? 1 : 1320;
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

  function selectPinByIndex(idx, spinTo = true) {
    const count = data.travelPins.length;
    activeIdx = ((idx % count) + count) % count;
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
    renderDomCopy();
    requestGlobeFrame();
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

  function renderDomCopy() {
    const isZh = getLang() === 'zh';
    const pin = data.travelPins[activeIdx] || data.travelPins[0];
    if (backLabelEl) backLabelEl.textContent = isZh ? '返回画室' : 'Return through Starlight Door';

    const kindLabel = pin.kind === 'campus'
      ? (isZh ? '求学与访学' : 'ACADEMIC')
      : pin.kind === 'community'
        ? (isZh ? '乡村支教' : 'FIELDWORK')
        : (isZh ? '山野赛道' : 'TRAIL / RACE');
    const coords = `${Math.abs(pin.lat).toFixed(1)}°${pin.lat >= 0 ? 'N' : 'S'} ${Math.abs(pin.lon).toFixed(1)}°${pin.lon >= 0 ? 'E' : 'W'}`;
    const stampNo = `${String(activeIdx + 1).padStart(2, '0')}/${data.travelPins.length}`;

    postcardEl.innerHTML = `
      <div class="v7-vintage-postcard${cardFlipped ? ' is-flipped' : ''}" id="v7-postcard-flipper">
        <div class="v7-postcard-inner">
          <!-- Front: Brass-grommeted linen luggage postcard with circular cancellation postmark -->
          <button type="button" class="v7-postcard-face v7-postcard-front" data-flip-postcard
            aria-label="${escapeHtml(`${pin.place[isZh ? 'zh' : 'en']} — ${isZh ? '点击翻转明信片背面' : 'Flip travel postcard'}`)}">
            <span class="v7-luggage-grommet" aria-hidden="true"></span>
            <div class="v7-postmark-row">
              <span class="v7-tag-kicker">${escapeHtml(kindLabel)} · ${escapeHtml(pin.period)}</span>
              <span class="v7-postmark-seal">${escapeHtml(stampNo)}</span>
            </div>
            <strong class="v7-postcard-title">${escapeHtml(pin.place[isZh ? 'zh' : 'en'])}</strong>
            <div class="v7-postcard-coords-line">
              <span>${escapeHtml(coords)}</span>
              <span class="v7-postcard-corner-curl" aria-hidden="true"></span>
            </div>
          </button>

          <!-- Reverse: Divided vintage postcard back with postage stamp box & sepia handwriting (click card to flip) -->
          <div class="v7-postcard-face v7-postcard-back" data-flip-postcard role="button" tabindex="0"
            aria-label="${isZh ? '点击翻转回明信片正面' : 'Click postcard to flip to front'}">
            <div class="v7-postcard-back-top">
              <span class="v7-tag-kicker">${escapeHtml(coords)}</span>
              <span class="v7-postcard-stamp-box" aria-hidden="true">
                <span>${escapeHtml(pin.period.slice(0, 4))}</span>
              </span>
            </div>
            <p class="v7-postcard-body">${escapeHtml(pin.note[isZh ? 'zh' : 'en'])}</p>
            <div class="v7-postcard-back-foot">
              ${pin.url ? `<a class="v7-postcard-ink-link" href="${escapeHtml(pin.url)}"${pin.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${isZh ? '查阅原始记录' : 'Archive record'}</a>` : '<span></span>'}
              <span class="v7-postcard-corner-curl" aria-hidden="true"></span>
            </div>
          </div>
        </div>
      </div>
    `;

    postcardEl.querySelectorAll('[data-flip-postcard]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('a')) return;
        e.stopPropagation();
        cardFlipped = !cardFlipped;
        sfx.playPageTurn(1.12);
        renderDomCopy();
      }, { signal });
      el.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('a')) {
          e.preventDefault();
          cardFlipped = !cardFlipped;
          sfx.playPageTurn(1.12);
          renderDomCopy();
        }
      }, { signal });
    });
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

  kbdTarget.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      targetLon = null;
      velLon = -1.65;
      requestGlobeFrame();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      targetLon = null;
      velLon = 1.65;
      requestGlobeFrame();
    }
  }, { signal });

  window.addEventListener('resize', requestGlobeFrame, { signal });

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
    const baseGy = isNarrow ? Math.min(h * 0.30, 236) : h * 0.43;
    const gy = baseGy + (1 - fallEase) * (h * 0.58);
    const baseRadius = isNarrow
      ? Math.max(96, Math.min(136, w * 0.31))
      : Math.max(152, Math.min(220, Math.min(w * 0.23, h * 0.31)));
    const gRadius = baseRadius * zoomScale;

    renderSphereBuffer();

    // Soft starlight atmospheric halo behind the centered globe
    const halo = ctx.createRadialGradient(gx, gy, gRadius * 0.65, gx, gy, gRadius * 1.45);
    halo.addColorStop(0, 'rgba(238, 210, 148, 0.22)');
    halo.addColorStop(1, 'rgba(18, 25, 46, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(gx, gy, gRadius * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // =========================================================================
    // HAND-PAINTED GOUACHE & INK TURNED WALNUT PEDESTAL BASE + BRASS CRADLE
    // =========================================================================
    const ringR = gRadius * 1.10;
    const bandW = Math.max(8, gRadius * 0.056);
    const standTopY = gy + ringR + bandW * 0.35;
    const standFootY = gy + gRadius * 1.54;
    const footRx = gRadius * 0.58;
    const footRy = Math.max(12, gRadius * 0.12);

    ctx.save();
    // 1. Grounded cosmic shadow ellipse beneath the walnut pedestal foot
    const baseShadow = ctx.createRadialGradient(gx, standFootY + 5, footRx * 0.18, gx, standFootY + 5, footRx * 1.25);
    baseShadow.addColorStop(0, 'rgba(4, 7, 16, 0.72)');
    baseShadow.addColorStop(1, 'rgba(4, 7, 16, 0)');
    ctx.fillStyle = baseShadow;
    ctx.beginPath();
    ctx.ellipse(gx, standFootY + 5, footRx * 1.22, footRy * 1.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Stepped lathe-turned dark walnut wooden base plinth
    const woodGrad = ctx.createLinearGradient(gx - footRx, standFootY, gx + footRx, standFootY);
    woodGrad.addColorStop(0, '#3a2211');
    woodGrad.addColorStop(0.26, '#875631');
    woodGrad.addColorStop(0.48, '#6e4323');
    woodGrad.addColorStop(0.78, '#462914');
    woodGrad.addColorStop(1, '#29170b');

    // Lower wide walnut foot drum
    ctx.fillStyle = woodGrad;
    ctx.strokeStyle = '#1e1108';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(gx, standFootY, footRx, footRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Turned mid walnut tier
    ctx.beginPath();
    ctx.ellipse(gx, standFootY - footRy * 0.62, footRx * 0.80, footRy * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tapered lathe-turned walnut baluster column rising from foot to brass cradle socket
    const colBotY = standFootY - footRy * 0.85;
    const colTopY = standTopY + gRadius * 0.08;
    const colWBot = gRadius * 0.19;
    const colWTop = gRadius * 0.11;
    ctx.beginPath();
    ctx.moveTo(gx - colWBot, colBotY);
    ctx.bezierCurveTo(gx - colWBot * 1.25, lerp(colBotY, colTopY, 0.45), gx - colWTop * 0.8, lerp(colBotY, colTopY, 0.75), gx - colWTop, colTopY);
    ctx.lineTo(gx + colWTop, colTopY);
    ctx.bezierCurveTo(gx + colWTop * 0.8, lerp(colBotY, colTopY, 0.75), gx + colWBot * 1.25, lerp(colBotY, colTopY, 0.45), gx + colWBot, colBotY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle gouache walnut highlight & turned ring grooves on the baluster
    ctx.strokeStyle = 'rgba(244, 206, 148, 0.25)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(gx, standFootY - footRy * 0.62, footRx * 0.74, footRy * 0.66, 0, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();

    // 3. Turned antique-brass socket collar & U-cradle clamp holding the meridian ring
    const brassGrad = ctx.createLinearGradient(gx - gRadius * 0.3, standTopY, gx + gRadius * 0.3, standTopY);
    brassGrad.addColorStop(0, '#7c561d');
    brassGrad.addColorStop(0.32, '#f2da99');
    brassGrad.addColorStop(0.62, '#c8963e');
    brassGrad.addColorStop(1, '#634315');
    ctx.fillStyle = brassGrad;
    ctx.strokeStyle = '#231409';
    ctx.lineWidth = 1.8;

    // Brass cradle saddle gripping the bottom of the meridian arc
    ctx.beginPath();
    ctx.arc(gx, gy, ringR + bandW * 0.62, Math.PI * 0.38, Math.PI * 0.62);
    ctx.arc(gx, gy, ringR - bandW * 0.62, Math.PI * 0.62, Math.PI * 0.38, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brass collar ring atop the walnut column
    ctx.beginPath();
    ctx.ellipse(gx, colTopY, colWTop * 1.32, Math.max(4, gRadius * 0.032), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4. Back/inner shadow rim of the full 360-deg brass horizon/meridian carriage behind the sphere
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(-AXLE_TILT);
    ctx.strokeStyle = '#5e4219';
    ctx.lineWidth = bandW * 0.72;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, Math.PI * 0.58, Math.PI * 1.42);
    ctx.stroke();
    ctx.strokeStyle = '#231409';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, ringR + bandW * 0.36, Math.PI * 0.58, Math.PI * 1.42);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // =========================================================================
    // SPHERE + ENGRAVED ANTIQUE-BRASS MERIDIAN RING & TURNED POLAR FINIALS
    // =========================================================================
    ctx.drawImage(sphCanvas, gx - gRadius, gy - gRadius, gRadius * 2, gRadius * 2);
    ctx.strokeStyle = '#231409';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(gx, gy, gRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(-AXLE_TILT);

    // Metallic shaded brass meridian band (right/front half from North finial through cradle to South finial)
    const merGrad = ctx.createLinearGradient(-ringR * 0.4, -ringR, ringR, ringR);
    merGrad.addColorStop(0, '#f4dd9e');
    merGrad.addColorStop(0.35, '#d1a149');
    merGrad.addColorStop(0.70, '#e8c474');
    merGrad.addColorStop(1, '#8a6020');

    const aStart = -Math.PI * 0.56;
    const aEnd = Math.PI * 0.66;

    // Outer & inner dark sepia ink borders + warm brass body
    ctx.strokeStyle = '#231409';
    ctx.lineWidth = bandW + 3.2;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.arc(0, 0, ringR, aStart, aEnd);
    ctx.stroke();

    ctx.strokeStyle = merGrad;
    ctx.lineWidth = bandW;
    ctx.beginPath();
    ctx.arc(0, 0, ringR, aStart, aEnd);
    ctx.stroke();

    // Inner specular highlight bevel & engraved 10-degree latitude graduations along the brass meridian
    ctx.strokeStyle = 'rgba(255, 248, 220, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, ringR - bandW * 0.28, aStart + 0.03, aEnd - 0.03);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(43, 26, 11, 0.62)';
    ctx.lineWidth = 1.1;
    for (let deg = -95; deg <= 115; deg += 10) {
      const radA = (deg * Math.PI) / 180;
      const tickLen = deg % 30 === 0 ? bandW * 0.48 : bandW * 0.28;
      const r0 = ringR + bandW * 0.48;
      const r1 = r0 - tickLen;
      ctx.beginPath();
      ctx.moveTo(Math.cos(radA) * r0, Math.sin(radA) * r0);
      ctx.lineTo(Math.cos(radA) * r1, Math.sin(radA) * r1);
      ctx.stroke();
    }

    // Turned brass polar axle spindles & finial acorns piercing North and South poles
    const poleY = Math.cos(VIEW_PITCH) * gRadius;
    for (const dir of [-1, 1]) {
      const py0 = dir * poleY;
      const py1 = dir * (ringR + bandW * 0.52);
      ctx.strokeStyle = '#231409';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(0, py0);
      ctx.lineTo(0, py1);
      ctx.stroke();

      ctx.strokeStyle = '#e5be6d';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.moveTo(0, py0);
      ctx.lineTo(0, py1);
      ctx.stroke();

      // Turned brass finial knob outside the meridian ring at the North & South poles
      const finY = dir * (ringR + bandW * 0.88);
      ctx.fillStyle = merGrad;
      ctx.strokeStyle = '#231409';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, finY, Math.max(4.5, bandW * 0.48), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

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

  mountEl.addEventListener('v7:lang', renderDomCopy, { signal });
  renderDomCopy();
  requestGlobeFrame();

  return {
    refreshLang: renderDomCopy,
    destroy() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },
  };
}
