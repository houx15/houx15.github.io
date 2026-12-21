// Portal B: Milky Way Freefall -> Interactive 3D-Projected Hand-Painted Travel Globe
// - Fixed 23.4-degree antique-brass meridian axle: north/south poles stay pinned in the brass axle finials (longitude-only spin)
// - Frame-rate-independent dt exponential damping + idle-zero render loop (0 rAF ticks once globe settles)
// - East Asia 2.1x optical cluster zoom so all 10 China pins separate cleanly + engraved meridian stepper (no 12-pill cloud)

import { escapeHtml } from '../lab-common.js';

const AXLE_TILT = (23.4 * Math.PI) / 180; // Fixed terrestrial axial tilt matching brass cradle
const VIEW_PITCH = (26 * Math.PI) / 180;  // Fixed northern-hemisphere viewing elevation so East Asia, Europe & North America sit clearly in front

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
  // Spin strictly around the polar axis (longitude only!)
  let rotLon = (114 * Math.PI) / 180;
  let velLon = reducedMotion ? 0 : -0.42; // rad/sec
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
        aria-label="Interactive 3D painted travel globe mounted on a 23.4-degree brass meridian axle in the Milky Way."></canvas>

      <button type="button" class="v7-brass-back" id="v7-galaxy-back"></button>

      <div class="v7-globe-kbd-target" id="v7-globe-kbd-target" tabindex="0" role="group"
        aria-label="Spin travel globe around its brass axle with Left and Right arrow keys"></div>

      <aside class="v7-globe-hud" aria-live="polite">
        <div class="v7-meridian-bar" role="group" aria-label="Meridian travel stop controls">
          <button type="button" class="v7-meridian-btn" id="v7-pin-prev"></button>
          <span id="v7-pin-counter" style="font:700 11.5px/1 var(--lab-font-mono,monospace);color:#f7e9ca"></span>
          <button type="button" class="v7-meridian-btn" id="v7-cluster-zoom" aria-pressed="false"></button>
          <button type="button" class="v7-meridian-btn" id="v7-pin-next"></button>
        </div>
        <div class="v7-postcard" id="v7-globe-postcard"></div>
      </aside>
    </div>
  `;

  const canvas = mountEl.querySelector('#v7-galaxy-canvas');
  const ctx = canvas.getContext('2d');
  const backBtn = mountEl.querySelector('#v7-galaxy-back');
  const prevBtn = mountEl.querySelector('#v7-pin-prev');
  const nextBtn = mountEl.querySelector('#v7-pin-next');
  const zoomBtn = mountEl.querySelector('#v7-cluster-zoom');
  const counterEl = mountEl.querySelector('#v7-pin-counter');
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

  // Precompute body-frame (wx0, wy_polar, wz0, shade) for every pixel on the sphere under fixed 23.4° cradle tilt + 26° viewing pitch!
  // Because axle tilt and viewing pitch are mechanically fixed by the brass cradle, spinningrotLon ONLY rotates around wy_polar!
  const sphereMask = new Float32Array(SPH * SPH * 4);
  for (let py = 0; py < SPH; py++) {
    const syScreen = -(py - half + 0.5) / rad; // +Y up on screen
    for (let px = 0; px < SPH; px++) {
      const sxScreen = (px - half + 0.5) / rad;
      const r2 = sxScreen * sxScreen + syScreen * syScreen;
      const off = (py * SPH + px) * 4;
      if (r2 <= 1) {
        const szScreen = Math.sqrt(1 - r2);
        // 1. Undo screen-plane -23.4° brass cradle roll so axle aligns vertically in cradle space
        const cx = sxScreen * cosTilt - syScreen * sinTilt;
        const cy = sxScreen * sinTilt + syScreen * cosTilt;
        const cz = szScreen;
        // 2. Apply fixed viewing elevation pitch around cradle X-axis so northern mid-latitudes face viewer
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
    backBtn.textContent = isZh ? '<- 穿过星盘门返回画室 (Esc)' : '<- Step back through Starlight Door (Esc)';
    prevBtn.textContent = isZh ? '<- 上一站' : '<- Prev';
    nextBtn.textContent = isZh ? '下一站 ->' : 'Next ->';
    zoomBtn.textContent = clusterZoom
      ? (isZh ? '东亚放大 2.1x: 开' : 'East Asia 2.1x: ON')
      : (isZh ? '放大东亚密集区' : 'Zoom East Asia 2.1x');
    zoomBtn.classList.toggle('is-active', clusterZoom);
    zoomBtn.setAttribute('aria-pressed', clusterZoom ? 'true' : 'false');
    counterEl.textContent = `${String(activeIdx + 1).padStart(2, '0')} / ${data.travelPins.length}`;

    const kindLabel = pin.kind === 'campus'
      ? (isZh ? '求学与访学' : 'Academic Residence')
      : pin.kind === 'community'
        ? (isZh ? '乡村公益支教' : 'Rural Teaching')
        : (isZh ? '山野耐力赛道' : 'Endurance Course');

    postcardEl.innerHTML = `
      <div class="v7-postcard-head">
        <span>${escapeHtml(kindLabel)} · ${escapeHtml(pin.period)}</span>
        <span>${escapeHtml(`${Math.abs(pin.lat).toFixed(1)}${pin.lat >= 0 ? 'N' : 'S'} · ${Math.abs(pin.lon).toFixed(1)}${pin.lon >= 0 ? 'E' : 'W'}`)}</span>
      </div>
      <h2 class="v7-postcard-title">${escapeHtml(pin.place[isZh ? 'zh' : 'en'])}</h2>
      <p class="v7-postcard-body">${escapeHtml(pin.note[isZh ? 'zh' : 'en'])}</p>
      <div class="v7-postcard-foot">
        ${pin.url
          ? `<a class="v7-ink-link" href="${escapeHtml(pin.url)}"${pin.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${isZh ? '查看对应记录 ->' : 'Open documented record ->'}</a>`
          : `<span class="v7-muted-note">${isZh ? '已登记实地坐标' : 'Documented coordinate'}</span>`}
        <span class="v7-gap-footnote">${isZh ? '更多个人旅行足迹待作者增补' : 'Leisure travels awaiting owner'}</span>
      </div>
    `;
  }

  backBtn.addEventListener('click', () => onExit(), { signal });
  prevBtn.addEventListener('click', () => selectPinByIndex(activeIdx - 1, true), { signal });
  nextBtn.addEventListener('click', () => selectPinByIndex(activeIdx + 1, true), { signal });
  zoomBtn.addEventListener('click', () => toggleClusterZoom(), { signal });

  // Longitude-only drag & pin hit-testing
  let dragging = false;
  let dragMoved = false;
  let lastX = 0;
  let lastMoveTs = 0;
  let projectedPins = [];

  mountEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.v7-globe-hud, .v7-brass-back')) return;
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

  window.addEventListener('pointerup', (e) => {
    if (!dragging) return;
    dragging = false;
    if (!dragMoved) {
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const hits = projectedPins
        .filter((pp) => pp.visible && Math.hypot(cx - pp.sx, cy - pp.sy) < 26)
        .sort((a, b) => Math.hypot(cx - a.sx, cy - a.sy) - Math.hypot(cx - b.sx, cy - b.sy));
      if (hits.length > 0) {
        // If multiple East Asia pins overlap at 1x, automatically engage 2.1x East Asia cluster magnifier!
        if (!clusterZoom && hits.length >= 2 && hits[0].pin.region === 'china') {
          toggleClusterZoom(true);
        }
        const idx = data.travelPins.findIndex((p) => p.id === hits[0].pin.id);
        if (idx >= 0) selectPinByIndex(idx, true);
      }
    }
    requestGlobeFrame();
  }, { signal });

  // Wheel over globe zooms into East Asia cluster on scroll-in, and unzooms cluster first on scroll-out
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

      // Pure longitude spin around fixed polar axis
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

    // Smooth zoom scale interpolation
    if (reducedMotion) {
      zoomScale = targetZoomScale;
    } else {
      zoomScale += (targetZoomScale - zoomScale) * Math.min(1, dt * 9.5);
      if (Math.abs(targetZoomScale - zoomScale) < 0.002) zoomScale = targetZoomScale;
    }

    // Frame-rate-independent dt angular physics strictly on polar axle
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
        velLon *= Math.pow(0.08, dt); // Smooth exponential bearing damping
        if (Math.abs(velLon) < 0.012) velLon = 0;
      }
    }

    const tickStep = Math.floor((rotLon * 180) / Math.PI / 15);
    if (tickStep !== lastTickStep) {
      if (Math.abs(velLon) > 0.12 || dragging) sfx.playGlobeTick(velLon);
      lastTickStep = tickStep;
    }

    // 1. Painted Milky Way backdrop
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

    // 2. Globe placement & radius (scales up 2.05x cleanly when East Asia cluster zoom is active)
    const isNarrow = w < 780;
    const gx = isNarrow ? w * 0.5 : w * 0.34;
    const baseGy = isNarrow ? Math.min(h * 0.31, 246) : h * 0.51;
    const gy = baseGy + (1 - fallEase) * (h * 0.58);
    const baseRadius = isNarrow
      ? Math.max(96, Math.min(134, w * 0.30))
      : Math.max(148, Math.min(216, Math.min(w * 0.22, h * 0.34)));
    const gRadius = baseRadius * zoomScale;

    renderSphereBuffer();

    const halo = ctx.createRadialGradient(gx, gy, gRadius * 0.7, gx, gy, gRadius * 1.38);
    halo.addColorStop(0, 'rgba(238, 210, 148, 0.22)');
    halo.addColorStop(1, 'rgba(18, 25, 46, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(gx, gy, gRadius * 1.38, 0, Math.PI * 2);
    ctx.fill();

    // Brass meridian outer ring & North/South polar axle finials tilted at exact 23.4° (AXLE_TILT)
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(-AXLE_TILT);
    ctx.strokeStyle = '#cfa048';
    ctx.lineWidth = Math.max(5, gRadius * 0.044);
    ctx.beginPath();
    ctx.arc(0, 0, gRadius * 1.09, -Math.PI * 0.62, Math.PI * 0.62);
    ctx.stroke();
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, gRadius * 1.115, -Math.PI * 0.62, Math.PI * 0.62);
    ctx.stroke();
    // Polar axle pins aligned with the projected North & South poles (pitched forward by VIEW_PITCH)
    const poleY = Math.cos(VIEW_PITCH) * gRadius;
    for (const dir of [-1, 1]) {
      ctx.fillStyle = '#cfa048';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-4, dir * poleY - (dir < 0 ? 14 : 0), 8, 14);
      ctx.strokeRect(-4, dir * poleY - (dir < 0 ? 14 : 0), 8, 14);
    }
    ctx.restore();

    ctx.drawImage(sphCanvas, gx - gRadius, gy - gRadius, gRadius * 2, gRadius * 2);
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(gx, gy, gRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Project all 12 documented travel pins with exact inverse transform of renderSphereBuffer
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

      // 1. Inverse longitude yaw around polar Y-axis
      const wx0 = wx * cosLon - wz * sinLon;
      const wz0 = wx * sinLon + wz * cosLon;
      // 2. Inverse viewing pitch around cradle X-axis
      const cy = wy * cosPitch - wz0 * sinPitch;
      const cz = wy * sinPitch + wz0 * cosPitch;
      const cx = wx0;
      // 3. Apply screen-plane -23.4° brass cradle tilt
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

    // Demand-driven idle check: stop rAF once freefall, spin inertia, target seek, and zoom transition settle!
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
