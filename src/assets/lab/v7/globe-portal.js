// Portal B: Milky Way Freefall -> Interactive 3D-Projected Hand-Painted Travel Globe
// Renders galaxy-globe-tex.webp onto a true ray-cast 3D sphere inside an engraved antique-brass meridian cradle,
// with angular inertia, horizon pin occlusion, detent ticks, and stamped archival travel postcards.

import { escapeHtml } from '../lab-common.js';

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function mountGalaxyGlobePortal(mountEl, { data, getLang, sfx, reducedMotion, onExit }) {
  const [bgImg, texImg] = await Promise.all([
    loadImage('/assets/lab/v7/art/galaxy-bg.webp'),
    loadImage('/assets/lab/v7/art/galaxy-globe-tex.webp'),
  ]);

  // Sample equirectangular hand-painted world map into pixel array for fast 3D spherical projection
  const texW = 720;
  const texH = 360;
  const texCanvas = document.createElement('canvas');
  texCanvas.width = texW;
  texCanvas.height = texH;
  const texCtx = texCanvas.getContext('2d', { willReadFrequently: true });
  texCtx.drawImage(texImg, 0, 0, texW, texH);
  const texPixels = texCtx.getImageData(0, 0, texW, texH).data;

  let activePinId = data.travelPins[0]?.id || 'pin-beijing';
  // Center initial longitude on East Asia (~112E) so China/Beijing pins greet visitor after landing
  let rotLon = (112 * Math.PI) / 180;
  let rotLat = (22 * Math.PI) / 180;
  let velLon = reducedMotion ? 0 : -0.008;
  let velLat = 0;
  let targetLon = null;
  let targetLat = null;
  let lastTickStep = Math.floor((rotLon * 180) / Math.PI / 15);

  // Freefall state: t goes 0 -> 1 over ~1.35s (instant 1 under reducedMotion)
  const fallStart = performance.now();
  const fallDuration = reducedMotion ? 1 : 1380;

  mountEl.innerHTML = `
    <div class="v7-galaxy-shell" data-portal="galaxy">
      <canvas class="v7-galaxy-canvas" id="v7-galaxy-canvas" aria-label="Interactive 3D painted travel globe in the Milky Way. Drag or use arrow keys to spin the globe across 12 documented travel pins."></canvas>

      <div class="v7-portal-topbar">
        <button type="button" class="v7-brass-back" id="v7-galaxy-back"></button>
        <div class="v7-portal-caption" id="v7-galaxy-caption"></div>
      </div>

      <div class="v7-globe-layout">
        <div class="v7-globe-stage-spacer" id="v7-globe-touch-zone" tabindex="0" role="application" aria-label="Spin travel globe with Left, Right, Up, Down arrow keys"></div>

        <aside class="v7-globe-card-tray" aria-live="polite">
          <div class="v7-postcard" id="v7-globe-postcard"></div>
          <div class="v7-pin-strip" id="v7-globe-pin-strip" role="group" aria-label="Travel locations"></div>
        </aside>
      </div>
    </div>
  `;

  const canvas = mountEl.querySelector('#v7-galaxy-canvas');
  const ctx = canvas.getContext('2d');
  const backBtn = mountEl.querySelector('#v7-galaxy-back');
  const captionEl = mountEl.querySelector('#v7-galaxy-caption');
  const postcardEl = mountEl.querySelector('#v7-globe-postcard');
  const pinStripEl = mountEl.querySelector('#v7-globe-pin-strip');
  const touchZone = mountEl.querySelector('#v7-globe-touch-zone');

  // Offscreen buffer for crisp 3D ray-cast sphere
  const SPH = 300;
  const sphCanvas = document.createElement('canvas');
  sphCanvas.width = SPH;
  sphCanvas.height = SPH;
  const sphCtx = sphCanvas.getContext('2d');
  const sphImgData = sphCtx.createImageData(SPH, SPH);
  const outPx = sphImgData.data;

  // Precompute sphere normal vectors for fast 60fps per-pixel map lookup
  const half = SPH / 2;
  const rad = half - 2;
  const sphereMask = new Float32Array(SPH * SPH * 4); // nx, ny, nz, shade
  for (let py = 0; py < SPH; py++) {
    const ny = (py - half + 0.5) / rad;
    for (let px = 0; px < SPH; px++) {
      const nx = (px - half + 0.5) / rad;
      const r2 = nx * nx + ny * ny;
      const off = (py * SPH + px) * 4;
      if (r2 <= 1) {
        const nz = Math.sqrt(1 - r2);
        // Warm directional studio sun from upper-left-front
        const dot = Math.max(0, nx * -0.34 + ny * -0.38 + nz * 0.86);
        const limb = Math.pow(nz, 0.32);
        const shade = (0.48 + 0.56 * dot) * (0.72 + 0.28 * limb);
        sphereMask[off] = nx;
        sphereMask[off + 1] = ny;
        sphereMask[off + 2] = nz;
        sphereMask[off + 3] = shade;
      } else {
        sphereMask[off + 3] = -1;
      }
    }
  }

  // Drifting star particles for Milky Way freefall & gentle cosmic depth
  const stars = Array.from({ length: 68 }, (_, i) => ({
    x: ((i * 73 + 19) % 100) / 100,
    y: ((i * 41 + 7) % 100) / 100,
    r: 0.8 + (i % 3) * 0.65,
    spd: 0.4 + (i % 5) * 0.25,
  }));

  function selectPin(pin, focusSpin = true) {
    activePinId = pin.id;
    if (focusSpin) {
      targetLon = (pin.lon * Math.PI) / 180;
      targetLat = Math.max(-0.85, Math.min(0.85, (pin.lat * Math.PI) / 180));
      velLon = 0;
      velLat = 0;
      sfx.playPageTurn();
    }
    renderDomCopy();
  }

  function renderDomCopy() {
    const lang = getLang();
    const isZh = lang === 'zh';
    backBtn.textContent = isZh ? '← 穿过星盘门返回画室 (Esc)' : '← Step back through Starlight Door (Esc)';
    captionEl.textContent = isZh
      ? '拖动或按方向键旋转地球仪 · 点击黄铜图钉翻阅足迹明信片'
      : 'Drag or press arrow keys to spin the globe · Click any brass pin to read its field postcard';

    const pin = data.travelPins.find((p) => p.id === activePinId) || data.travelPins[0];
    const kindLabel = pin.kind === 'campus'
      ? (isZh ? '求学与访学' : 'Academic Residence')
      : pin.kind === 'community'
        ? (isZh ? '乡村公益支教' : 'Rural Teaching')
        : (isZh ? '山野耐力赛道' : 'Endurance Course');

    postcardEl.innerHTML = `
      <div class="v7-postcard-head">
        <span class="v7-postcard-kicker">${escapeHtml(kindLabel)} · ${escapeHtml(pin.period)}</span>
        <span class="v7-postmark">${escapeHtml(`${Math.abs(pin.lat).toFixed(1)}${pin.lat >= 0 ? 'N' : 'S'} · ${Math.abs(pin.lon).toFixed(1)}${pin.lon >= 0 ? 'E' : 'W'}`)}</span>
      </div>
      <h2 class="v7-postcard-title">${escapeHtml(pin.place[isZh ? 'zh' : 'en'])}</h2>
      <p class="v7-postcard-body">${escapeHtml(pin.note[isZh ? 'zh' : 'en'])}</p>
      <div class="v7-postcard-foot">
        ${pin.url ? `<a class="v7-ink-link" href="${escapeHtml(pin.url)}"${pin.url.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${isZh ? '查看对应记录 →' : 'Open documented record →'}</a>` : `<span class="v7-muted-note">${isZh ? '已登记实地坐标' : 'Documented field coordinate'}</span>`}
        <span class="v7-gap-footnote">${isZh ? '更多私人旅行国家与明信片待作者增补' : 'Additional leisure travels awaiting owner pins'}</span>
      </div>
    `;

    pinStripEl.innerHTML = data.travelPins.map((p) => `
      <button type="button" class="v7-pin-chip${p.id === activePinId ? ' is-active' : ''}" data-pin-id="${escapeHtml(p.id)}">
        ${escapeHtml(p.place[isZh ? 'zh' : 'en'].split('·')[0].trim())}
      </button>
    `).join('');

    pinStripEl.querySelectorAll('[data-pin-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = data.travelPins.find((p) => p.id === btn.dataset.pinId);
        if (found) selectPin(found, true);
      });
    });
  }

  backBtn.addEventListener('click', () => onExit());

  // Pointer drag & pin hit-testing on globe
  let dragging = false;
  let dragMoved = false;
  let lastX = 0;
  let lastY = 0;
  let projectedPins = [];

  function onPointerDown(e) {
    if (e.target.closest('.v7-globe-card-tray, .v7-portal-topbar')) return;
    dragging = true;
    dragMoved = false;
    lastX = e.clientX;
    lastY = e.clientY;
    targetLon = null;
    targetLat = null;
  }

  function onPointerMove(e) {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    if (Math.abs(dx) + Math.abs(dy) > 3) dragMoved = true;
    lastX = e.clientX;
    lastY = e.clientY;
    rotLon -= dx * 0.0075;
    rotLat = Math.max(-1.05, Math.min(1.05, rotLat + dy * 0.0065));
    velLon = -dx * 0.0042;
    velLat = dy * 0.0028;
  }

  function onPointerUp(e) {
    if (!dragging) return;
    dragging = false;
    if (!dragMoved) {
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      let best = null;
      let bestDist = 26;
      for (const pp of projectedPins) {
        if (!pp.visible) continue;
        const d = Math.hypot(cx - pp.sx, cy - pp.sy);
        if (d < bestDist) {
          bestDist = d;
          best = pp.pin;
        }
      }
      if (best) selectPin(best, true);
    }
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowLeft') { e.preventDefault(); targetLon = null; velLon = -0.045; }
    else if (e.key === 'ArrowRight') { e.preventDefault(); targetLon = null; velLon = 0.045; }
    else if (e.key === 'ArrowUp') { e.preventDefault(); targetLat = null; rotLat = Math.min(1.0, rotLat + 0.09); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); targetLat = null; rotLat = Math.max(-1.0, rotLat - 0.09); }
  }

  mountEl.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  touchZone.addEventListener('keydown', onKeyDown);

  function renderSphereBuffer() {
    const cosLat = Math.cos(rotLat);
    const sinLat = Math.sin(rotLat);
    const cosLon = Math.cos(rotLon);
    const sinLon = Math.sin(rotLon);

    for (let i = 0, p = 0; i < sphereMask.length; i += 4, p += 4) {
      const shade = sphereMask[i + 3];
      if (shade < 0) {
        outPx[p + 3] = 0;
        continue;
      }
      const sx = sphereMask[i];
      const sy = -sphereMask[i + 1]; // +Y north up
      const sz = sphereMask[i + 2];

      // Pitch by rotLat around X-axis, then yaw by rotLon around Y-axis
      const y1 = sy * cosLat + sz * sinLat;
      const z1 = -sy * sinLat + sz * cosLat;
      const wx = sx * cosLon + z1 * sinLon;
      const wy = Math.max(-1, Math.min(1, y1));
      const wz = -sx * sinLon + z1 * cosLon;

      const lon = Math.atan2(wx, wz); // [-PI, PI]
      const lat = Math.asin(wy);       // [-PI/2, PI/2]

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

  let rafId = 0;
  let alive = true;

  function frame(now) {
    if (!alive) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(320, Math.round(rect.width));
    const h = Math.max(320, Math.round(rect.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Freefall progress (0 -> 1): camera falls downward through Milky Way as globe rises to meet you
    const rawFall = Math.min(1, (now - fallStart) / fallDuration);
    const fallEase = 1 - Math.pow(1 - rawFall, 3);
    const fallRush = (1 - fallEase) * 260;

    // Physics update
    if (!dragging) {
      if (targetLon !== null && targetLat !== null) {
        // Shortest angular delta
        let dLon = targetLon - rotLon;
        while (dLon > Math.PI) dLon -= Math.PI * 2;
        while (dLon < -Math.PI) dLon += Math.PI * 2;
        const dLat = targetLat - rotLat;
        if (reducedMotion) {
          rotLon += dLon;
          rotLat += dLat;
          targetLon = null;
          targetLat = null;
        } else {
          rotLon += dLon * 0.12;
          rotLat += dLat * 0.12;
          if (Math.abs(dLon) < 0.003 && Math.abs(dLat) < 0.003) {
            targetLon = null;
            targetLat = null;
          }
        }
      } else {
        rotLon += velLon;
        rotLat = Math.max(-1.05, Math.min(1.05, rotLat + velLat));
        velLon *= 0.945;
        velLat *= 0.92;
        if (Math.abs(velLon) < 0.00015) velLon = 0;
      }
    }

    const tickStep = Math.floor((rotLon * 180) / Math.PI / 15);
    if (tickStep !== lastTickStep) {
      if (Math.abs(velLon) > 0.003 || dragging) sfx.playGlobeTick(velLon * 60);
      lastTickStep = tickStep;
    }

    // 1. Draw painted Milky Way backdrop with vertical freefall parallax
    const bgScale = Math.max(w / bgImg.width, (h + 260) / bgImg.height);
    const bw = bgImg.width * bgScale;
    const bh = bgImg.height * bgScale;
    ctx.drawImage(bgImg, (w - bw) * 0.5, (h - bh) * 0.5 - fallRush * 0.72, bw, bh);

    // Subtle rushing star streaks during the Milky Way fall
    ctx.save();
    for (const st of stars) {
      const sy = ((st.y * h - fallRush * st.spd * 2.4) % h + h) % h;
      const sx = st.x * w;
      const streak = (1 - fallEase) * 26 * st.spd;
      ctx.strokeStyle = 'rgba(255, 244, 214, 0.72)';
      ctx.lineWidth = st.r;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy + Math.max(1.2, streak));
      ctx.stroke();
    }
    ctx.restore();

    // 2. Position globe cleanly (left-center on desktop, upper-center on mobile)
    const isNarrow = w < 780;
    const gx = isNarrow ? w * 0.5 : w * 0.34;
    const baseGy = isNarrow ? Math.min(h * 0.36, 264) : h * 0.52;
    const gy = baseGy + (1 - fallEase) * (h * 0.62);
    const gRadius = isNarrow
      ? Math.max(96, Math.min(138, w * 0.31))
      : Math.max(145, Math.min(215, Math.min(w * 0.22, h * 0.34)));

    renderSphereBuffer();

    // Warm starlight halo behind globe
    const halo = ctx.createRadialGradient(gx, gy, gRadius * 0.7, gx, gy, gRadius * 1.45);
    halo.addColorStop(0, 'rgba(238, 210, 148, 0.24)');
    halo.addColorStop(1, 'rgba(18, 25, 46, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(gx, gy, gRadius * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Turned walnut & antique-brass pedestal base under the meridian cradle
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(-0.22); // 12.6 deg meridian cradle tilt
    // Brass meridian outer arc & axle finials
    ctx.strokeStyle = '#cfa048';
    ctx.lineWidth = Math.max(5, gRadius * 0.048);
    ctx.beginPath();
    ctx.arc(0, 0, gRadius * 1.10, -Math.PI * 0.62, Math.PI * 0.62);
    ctx.stroke();
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, gRadius * 1.125, -Math.PI * 0.62, Math.PI * 0.62);
    ctx.stroke();
    // North & South brass axle pins
    for (const dir of [-1, 1]) {
      ctx.fillStyle = '#cfa048';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 1.6;
      ctx.fillRect(-4, dir * gRadius * 1.0 - (dir < 0 ? 14 : 0), 8, 14);
      ctx.strokeRect(-4, dir * gRadius * 1.0 - (dir < 0 ? 14 : 0), 8, 14);
    }
    ctx.restore();

    // Blit ray-cast 3D painted globe + crisp sepia fountain-pen outline
    ctx.drawImage(sphCanvas, gx - gRadius, gy - gRadius, gRadius * 2, gRadius * 2);
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(gx, gy, gRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Project all 12 real travel pins onto the 3D sphere
    const cosLat = Math.cos(rotLat);
    const sinLat = Math.sin(rotLat);
    const cosLon = Math.cos(rotLon);
    const sinLon = Math.sin(rotLon);
    projectedPins = [];

    for (const pin of data.travelPins) {
      const la = (pin.lat * Math.PI) / 180;
      const lo = (pin.lon * Math.PI) / 180;
      const wx = Math.cos(la) * Math.sin(lo);
      const wy = Math.sin(la);
      const wz = Math.cos(la) * Math.cos(lo);

      // Inverse of camera->world rotation used in renderSphereBuffer
      const sx = wx * cosLon - wz * sinLon;
      const z1 = wx * sinLon + wz * cosLon;
      const sy = wy * cosLat - z1 * sinLat;
      const sz = wy * sinLat + z1 * cosLat;

      const visible = sz > 0.05;
      const px = gx + sx * gRadius;
      const py = gy - sy * gRadius;
      projectedPins.push({ pin, sx: px, sy: py, sz, visible });
    }

    // Sort front-most pins last
    projectedPins.sort((a, b) => a.sz - b.sz);
    for (const pp of projectedPins) {
      if (!pp.visible) continue;
      const isSelected = pp.pin.id === activePinId;
      const r = isSelected ? 6.8 : 4.6;
      // Contact shadow on continent
      ctx.fillStyle = 'rgba(43, 29, 20, 0.35)';
      ctx.beginPath();
      ctx.ellipse(pp.sx + 2, pp.sy + 3, r * 0.85, r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();

      // Brass/cinnabar map pin head
      ctx.fillStyle = isSelected ? '#c94a2e' : '#e4b454';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(pp.sx, pp.sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (isSelected) {
        ctx.strokeStyle = 'rgba(255, 245, 222, 0.92)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(pp.sx, pp.sy, r + 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    rafId = requestAnimationFrame(frame);
  }

  renderDomCopy();
  rafId = requestAnimationFrame(frame);

  return {
    refreshLang: renderDomCopy,
    destroy() {
      alive = false;
      cancelAnimationFrame(rafId);
      mountEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    },
  };
}
