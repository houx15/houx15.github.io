// Portal B: Milky Way Freefall -> Interactive 3D-Projected Hand-Painted Travel Globe
// - Opens on the active "now" place with a distinct starlight compass-sight marker
// - Renders multi-stop journeys as continuous spherical great-circle ink lines in exact travel order
// - Glazes the owner-named Chinese provinces directly onto the hand-painted globe texture as a soft watercolor wash
// - Keeps present academic/fieldwork and race pins without duplicate cards for the same region, with zero idle rAF

import { escapeHtml } from '../lab-common.js';
import { CHINA_PROVINCE_RINGS } from './china-provinces-geo.js';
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

function latLonToVec3(latDeg, lonDeg) {
  const la = (latDeg * Math.PI) / 180;
  const lo = (lonDeg * Math.PI) / 180;
  const cl = Math.cos(la);
  return [cl * Math.sin(lo), Math.sin(la), cl * Math.cos(lo)];
}

function buildSlerpArcVecs(stops) {
  if (!Array.isArray(stops) || stops.length === 0) return [];
  if (stops.length === 1) return [latLonToVec3(stops[0].lat, stops[0].lon)];
  const vecs = [];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = latLonToVec3(stops[i].lat, stops[i].lon);
    const b = latLonToVec3(stops[i + 1].lat, stops[i + 1].lon);
    const dot = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1);
    const omega = Math.acos(dot);
    const steps = Math.max(6, Math.ceil((omega * 180) / Math.PI / 1.4));
    const sinOmega = Math.sin(omega);
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      if (sinOmega < 1e-5) {
        vecs.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]);
      } else {
        const wa = Math.sin((1 - t) * omega) / sinOmega;
        const wb = Math.sin(t * omega) / sinOmega;
        vecs.push([a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb]);
      }
    }
  }
  const last = stops[stops.length - 1];
  vecs.push(latLonToVec3(last.lat, last.lon));
  return vecs;
}

function pointInRing(lon, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect = ((yi > lat) !== (yj > lat))
      && (lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function isInWashedChinaProvince(lonDeg, latDeg, washedIds) {
  if (lonDeg < 72 || lonDeg > 136 || latDeg < 18 || latDeg > 55) return false;
  for (const pid of washedIds) {
    const rings = CHINA_PROVINCE_RINGS[pid];
    if (!rings) continue;
    let inside = false;
    for (const ring of rings) {
      if (pointInRing(lonDeg, latDeg, ring)) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-4) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function paintChinaWatercolorWash(texCtx, texW, texH, chinaWashProvinces) {
  const entries = Array.isArray(chinaWashProvinces) ? chinaWashProvinces : [];
  if (entries.length === 0) return;

  const washCanvas = document.createElement('canvas');
  washCanvas.width = texW;
  washCanvas.height = texH;
  const wCtx = washCanvas.getContext('2d');
  if (!wCtx) return;

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = texW;
  maskCanvas.height = texH;
  const mCtx = maskCanvas.getContext('2d');
  if (!mCtx) return;

  const lonToX = (lon) => ((lon + 180) / 360) * texW;
  const latToY = (lat) => ((90 - lat) / 180) * texH;

  const fillProvinceMask = (ctx2d, pid) => {
    const rings = CHINA_PROVINCE_RINGS[pid];
    if (!rings) return false;
    ctx2d.beginPath();
    for (const ring of rings) {
      if (!ring || ring.length < 3) continue;
      ctx2d.moveTo(lonToX(ring[0][0]), latToY(ring[0][1]));
      for (let i = 1; i < ring.length; i++) {
        ctx2d.lineTo(lonToX(ring[i][0]), latToY(ring[i][1]));
      }
      ctx2d.closePath();
    }
    ctx2d.fill('evenodd');
    return true;
  };

  // Build clean per-province union mask first (respecting interior holes like Tianjin inside Hebei,
  // with zero shared-border seams between adjacent visited provinces)
  mCtx.fillStyle = 'rgb(196, 114, 92)';
  for (const item of entries) {
    fillProvinceMask(mCtx, typeof item === 'string' ? item : item.id);
  }

  wCtx.save();
  try { wCtx.filter = 'blur(1.5px)'; } catch {}
  wCtx.globalAlpha = 0.52;
  wCtx.drawImage(maskCanvas, 0, 0);
  wCtx.restore();

  wCtx.save();
  wCtx.globalAlpha = 0.24;
  wCtx.drawImage(maskCanvas, 0, 0);
  wCtx.restore();

  // Guizhou (home) & Yunnan (favourite): just one subtle shade warmer, no more
  const accented = entries.filter((it) => typeof it === 'object' && (it.role === 'home' || it.role === 'favourite'));
  if (accented.length > 0) {
    mCtx.clearRect(0, 0, texW, texH);
    mCtx.fillStyle = 'rgb(186, 94, 72)';
    for (const item of accented) {
      fillProvinceMask(mCtx, item.id);
    }
    wCtx.save();
    try { wCtx.filter = 'blur(1.0px)'; } catch {}
    wCtx.globalAlpha = 0.22;
    wCtx.drawImage(maskCanvas, 0, 0);
    wCtx.restore();
  }

  const baseImg = texCtx.getImageData(0, 0, texW, texH);
  const basePx = baseImg.data;
  const origPx = new Uint8ClampedArray(basePx);
  const washPx = wCtx.getImageData(0, 0, texW, texH).data;

  // Strict painted-land detector: painted celadon sea & coastal water have low warmth (r - b < 15),
  // whereas painted ochre/olive land has warm yellow-green/tan pigment (r - b >= 20 or g - b >= 24).
  const landFactorAt = (u, v) => {
    const uu = ((u % texW) + texW) % texW;
    const vv = v < 0 ? 0 : (v >= texH ? texH - 1 : v);
    const idx = (vv * texW + uu) * 4;
    const r = origPx[idx];
    const g = origPx[idx + 1];
    const b = origPx[idx + 2];
    const rb = r - b;
    const gb = g - b;
    if (rb < 14 && gb < 20) return 0;
    const warm = Math.max(rb, gb * 0.82);
    return clamp((warm - 15) / 11, 0, 1);
  };

  // Glaze soft warm ochre-rose tint at ~half strength onto painted land only; zero wash over water,
  // and dark sepia rivers, coastlines & mountain relief remain clearly visible.
  for (let v = 0; v < texH; v++) {
    for (let u = 0; u < texW; u++) {
      const i = (v * texW + u) * 4;
      const wa = washPx[i + 3];
      if (wa === 0) continue;

      const lfCenter = landFactorAt(u, v);
      if (lfCenter <= 0.01) continue;
      // Feather off cleanly before crossing coastline ink onto water
      const lfMinNeighbor = Math.min(
        lfCenter,
        landFactorAt(u - 1, v),
        landFactorAt(u + 1, v),
        landFactorAt(u, v - 1),
        landFactorAt(u, v + 1)
      );
      const landMask = lfCenter * (0.35 + 0.65 * lfMinNeighbor);
      if (landMask <= 0.02) continue;

      const r = origPx[i];
      const g = origPx[i + 1];
      const b = origPx[i + 2];

      // Preserve dark ink rivers, coastlines & relief shading
      const lum = (r * 0.3 + g * 0.59 + b * 0.11) / 255;
      const inkKeep = clamp((lum - 0.26) / 0.34, 0.20, 1);
      // True ~half-strength warm ochre-rose watercolour tint (clear against unpainted neighbours, never loud)
      const s = clamp((wa / 255) * landMask * inkKeep * 0.82, 0, 0.62);
      if (s <= 0.005) continue;

      const targetR = Math.min(242, r * 1.06 + 18);
      const targetG = g * 0.72 + 8;
      const targetB = b * 0.65 + 6;

      basePx[i] = clamp(Math.round(lerp(r, targetR, s)), 0, 255);
      basePx[i + 1] = clamp(Math.round(lerp(g, targetG, s)), 0, 255);
      basePx[i + 2] = clamp(Math.round(lerp(b, targetB, s)), 0, 255);
    }
  }
  texCtx.putImageData(baseImg, 0, 0);
}

function buildPostcardRouteDrawingSvg(stops, studyStopIds, langKey = 'en') {
  if (!Array.isArray(stops) || stops.length < 2) return '';
  const lats = stops.map((s) => s.lat);
  const lons = stops.map((s) => s.lon);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats);
  const minLon = Math.min(...lons), maxLon = Math.max(...lons);
  const midLat = (minLat + maxLat) * 0.5;
  const midLon = (minLon + maxLon) * 0.5;
  const cosLat = Math.max(0.35, Math.cos((midLat * Math.PI) / 180));

  const rawPts = stops.map((s) => ({
    id: s.id,
    label: s.name?.[langKey] || s.name?.en || s.id,
    x: (s.lon - midLon) * cosLat,
    y: -(s.lat - midLat),
  }));
  const rx0 = Math.min(...rawPts.map((p) => p.x)), rx1 = Math.max(...rawPts.map((p) => p.x));
  const ry0 = Math.min(...rawPts.map((p) => p.y)), ry1 = Math.max(...rawPts.map((p) => p.y));
  const spanX = Math.max(0.25, rx1 - rx0);
  const spanY = Math.max(0.25, ry1 - ry0);

  const W = 324;
  const H = 122;
  const plotX0 = 64, plotX1 = 258;
  const plotY0 = 18, plotY1 = 104;
  const uniScale = Math.min((plotX1 - plotX0) / spanX, (plotY1 - plotY0) / spanY);
  // Allow modest 1.35x horizontal breathing room for tall narrow regions while keeping true compass geometry
  const scaleX = Math.min((plotX1 - plotX0) / spanX, uniScale * 1.38);
  const scaleY = uniScale;
  const cx = (plotX0 + plotX1) * 0.5;
  const cy = (plotY0 + plotY1) * 0.5;

  const pts = rawPts.map((p) => {
    const px = cx + (p.x - (rx0 + rx1) * 0.5) * scaleX;
    const py = cy + (p.y - (ry0 + ry1) * 0.5) * scaleY;
    return { id: p.id, label: p.label, x0: px, y0: py, x: px, y: py };
  });

  // Ensure every pair of stop dots has at least 20px clear daylight while preserving true compass directions
  const MIN_D = 20.5;
  for (let iter = 0; iter < 24; iter++) {
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[j].x - pts[i].x;
        const dy = pts[j].y - pts[i].y;
        const d = Math.hypot(dx, dy);
        if (d < MIN_D) {
          const ux = d > 1e-4 ? dx / d : 1;
          const uy = d > 1e-4 ? dy / d : 0;
          const push = (MIN_D - d) * 0.52;
          pts[i].x -= ux * push;
          pts[i].y -= uy * push;
          pts[j].x += ux * push;
          pts[j].y += uy * push;
        }
      }
    }
    for (const p of pts) {
      p.x = clamp(lerp(p.x, p.x0, 0.14), 52, W - 56);
      p.y = clamp(lerp(p.y, p.y0, 0.14), 16, H - 16);
    }
  }

  const polyPoints = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const chevrons = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 22) continue;
    const mx = a.x + (b.x - a.x) * 0.54;
    const my = a.y + (b.y - a.y) * 0.54;
    const ang = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    chevrons.push(`<path d="M-2.8,-2.3 L2.1,0 L-2.8,2.3" transform="translate(${mx.toFixed(1)},${my.toFixed(1)}) rotate(${ang.toFixed(1)})" fill="none" stroke="#8a2c17" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>`);
  }

  const dots = pts.map((p, idx) => {
    const isFirst = idx === 0;
    const isLast = idx === pts.length - 1;
    const isStudy = studyStopIds?.has(p.id);
    if (isFirst) {
      return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.8" fill="#faf0da" stroke="#8a2c17" stroke-width="1.7"/><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.1" fill="#c43f22"/>`;
    }
    if (isLast) {
      return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.2" fill="#c43f22" stroke="#26160b" stroke-width="1.4"/>`;
    }
    if (isStudy) {
      return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.2" fill="#1b5a6a" stroke="#26160b" stroke-width="1.35"/><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.1" fill="none" stroke="#f2cf7d" stroke-width="1.0"/>`;
    }
    return `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="#fff6df" stroke="#2e1c10" stroke-width="1.4"/>`;
  }).join('');

  // Place each stop's name cleanly beside its dot with zero overlap against dots, segments, or sibling labels
  const estTextW = (str) => {
    let w = 0;
    for (const ch of str) {
      w += ch.charCodeAt(0) > 255 ? 12.2 : 6.6;
    }
    return w + 4;
  };
  const occupied = pts.map((p) => ({ x0: p.x - 6.5, y0: p.y - 6.5, x1: p.x + 6.5, y1: p.y + 6.5 }));
  const segDistBox = (bx, a, b) => {
    const mx = (bx.x0 + bx.x1) * 0.5;
    const my = (bx.y0 + bx.y1) * 0.5;
    return distToSegment(mx, my, a.x, a.y, b.x, b.y);
  };

  const labelsSvg = pts.map((p) => {
    const tw = estTextW(p.label);
    const th = 13;
    const cands = [
      { anchor: 'start', tx: p.x + 8, ty: p.y + 4, x0: p.x + 7, y0: p.y - 8, x1: p.x + 8 + tw, y1: p.y + 5 },
      { anchor: 'end', tx: p.x - 8, ty: p.y + 4, x0: p.x - 8 - tw, y0: p.y - 8, x1: p.x - 7, y1: p.y + 5 },
      { anchor: 'middle', tx: p.x, ty: p.y - 8, x0: p.x - tw * 0.5, y0: p.y - 8 - th + 2, x1: p.x + tw * 0.5, y1: p.y - 6 },
      { anchor: 'middle', tx: p.x, ty: p.y + 15, x0: p.x - tw * 0.5, y0: p.y + 5, x1: p.x + tw * 0.5, y1: p.y + 17 },
      { anchor: 'start', tx: p.x + 6, ty: p.y - 6, x0: p.x + 5, y0: p.y - 17, x1: p.x + 6 + tw, y1: p.y - 4 },
      { anchor: 'end', tx: p.x - 6, ty: p.y - 6, x0: p.x - 6 - tw, y0: p.y - 17, x1: p.x - 5, y1: p.y - 4 },
      { anchor: 'start', tx: p.x + 6, ty: p.y + 14, x0: p.x + 5, y0: p.y + 3, x1: p.x + 6 + tw, y1: p.y + 16 },
      { anchor: 'end', tx: p.x - 6, ty: p.y + 14, x0: p.x - 6 - tw, y0: p.y + 3, x1: p.x - 5, y1: p.y + 16 },
    ];
    let best = cands[0];
    let bestScore = Infinity;
    for (const c of cands) {
      let score = 0;
      if (c.x0 < 22) score += (22 - c.x0) * 40;
      if (c.x1 > W - 6) score += (c.x1 - (W - 6)) * 40;
      if (c.y0 < 3) score += (3 - c.y0) * 40;
      if (c.y1 > H - 3) score += (c.y1 - (H - 3)) * 40;
      for (const ob of occupied) {
        const ix = Math.max(0, Math.min(c.x1, ob.x1) - Math.max(c.x0, ob.x0));
        const iy = Math.max(0, Math.min(c.y1, ob.y1) - Math.max(c.y0, ob.y0));
        score += ix * iy * 50;
      }
      for (let s = 0; s < pts.length - 1; s++) {
        const dSeg = segDistBox(c, pts[s], pts[s + 1]);
        if (dSeg < 6) score += (6 - dSeg) * 8;
      }
      if (score < bestScore) {
        bestScore = score;
        best = c;
      }
    }
    occupied.push({ x0: best.x0 - 2, y0: best.y0 - 1, x1: best.x1 + 2, y1: best.y1 + 1 });
    return `<text x="${best.tx.toFixed(1)}" y="${best.ty.toFixed(1)}" text-anchor="${best.anchor}" class="v7-route-svg-label">${escapeHtml(p.label)}</text>`;
  }).join('');

  return `
    <span class="v7-postcard-route-box">
      <svg class="v7-postcard-route-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${escapeHtml(pts.map((p) => p.label).join(' → '))}">
        <g stroke="rgba(92,66,40,0.16)" stroke-width="0.75">
          <line x1="12" y1="${(H * 0.5).toFixed(1)}" x2="${W - 12}" y2="${(H * 0.5).toFixed(1)}" stroke-dasharray="2 3"/>
          <line x1="${(W * 0.5).toFixed(1)}" y1="8" x2="${(W * 0.5).toFixed(1)}" y2="${H - 8}" stroke-dasharray="2 3"/>
        </g>
        <g transform="translate(13, 16)" stroke="#6d5035" stroke-width="1.15" fill="none" stroke-linecap="round">
          <line x1="0" y1="6" x2="0" y2="-5"/>
          <path d="M-2.5,-2 L0,-5.5 L2.5,-2"/>
        </g>
        <polyline points="${polyPoints}" fill="none" stroke="rgba(42,24,12,0.30)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline points="${polyPoints}" fill="none" stroke="#b53d22" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        ${chevrons.join('')}
        ${dots}
        ${labelsSvg}
      </svg>
    </span>
  `;
}

function packTokenPackElements(rootEl) {
  if (!rootEl) return;
  const packs = [...rootEl.querySelectorAll('.v7-token-pack')];
  if (packs.length === 0) return;

  // Clear initial fallback spans first so long unwrapped token rows never stretch button/card min-content width!
  for (const packEl of packs) {
    packEl.innerHTML = '';
  }

  for (const packEl of packs) {
    const rawJson = packEl.getAttribute('data-pack-tokens');
    if (!rawJson) continue;
    let tokens;
    try {
      tokens = JSON.parse(rawJson);
    } catch {
      continue;
    }
    if (!Array.isArray(tokens) || tokens.length === 0) continue;

    // Use unrotated layout clientWidth minus safety pad so rotated (-1.4deg / -0.6deg) postcard never clips a single glyph
    const availW = Math.floor(packEl.clientWidth) - 6;
    if (availW <= 20) {
      packEl.innerHTML = tokens.map((t) => `<span class="v7-place-chip">${t}</span>`).join('<span class="v7-mid-sep" aria-hidden="true"> · </span>');
      continue;
    }

    const formatLineHtml = (arr) =>
      arr.map((t) => `<span class="v7-place-chip">${t}</span>`).join('<span class="v7-mid-sep" aria-hidden="true"> · </span>');

    const probe = document.createElement('span');
    probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;pointer-events:none;font:inherit;letter-spacing:inherit;';
    packEl.appendChild(probe);

    const lines = [];
    let curLine = [];
    for (let i = 0; i < tokens.length; i++) {
      const cand = [...curLine, tokens[i]];
      probe.innerHTML = formatLineHtml(cand);
      const candW = Math.ceil(probe.getBoundingClientRect().width);
      if (curLine.length > 0 && candW > availW) {
        lines.push(curLine);
        curLine = [tokens[i]];
      } else {
        curLine = cand;
      }
    }
    if (curLine.length > 0) lines.push(curLine);
    probe.remove();

    packEl.innerHTML = lines
      .map((ln) => `<span class="v7-packed-place-line">${formatLineHtml(ln)}</span>`)
      .join('');
  }
}

export async function mountGalaxyGlobePortal(mountEl, { data, getLang, sfx, signal, reducedMotion, onExit, initialRoute, onRouteChange }) {
  const [bgImg, texImg, standImg] = await Promise.all([
    loadImage('/assets/lab/v7/art/galaxy-bg.webp'),
    loadImage('/assets/lab/v7/art/galaxy-globe-tex.webp'),
    loadImage('/assets/lab/v7/art/globe-stand.webp'),
  ]);
  if (signal?.aborted) return { refreshLang() {}, destroy() {} };

  const texW = 1440;
  const texH = 720;
  const texCanvas = document.createElement('canvas');
  texCanvas.width = texW;
  texCanvas.height = texH;
  const texCtx = texCanvas.getContext('2d', { willReadFrequently: true });
  if (texCtx) {
    texCtx.drawImage(texImg, 0, 0, texW, texH);
    paintChinaWatercolorWash(texCtx, texW, texH, data.chinaWashProvinces);
  }
  const texPixels = texCtx ? texCtx.getImageData(0, 0, texW, texH).data : null;

  const washedProvinceIds = (data.chinaWashProvinces || []).map((x) => (typeof x === 'string' ? x : x.id));
  const cards = data.travelPins || [];

  function findCardIdx(rawId) {
    if (!rawId) return -1;
    return cards.findIndex(
      (p) => p.id === rawId || (Array.isArray(p.aliases) && p.aliases.includes(rawId))
    );
  }

  let activeIdx = 0;
  if (initialRoute?.pinId) {
    const foundIdx = findCardIdx(initialRoute.pinId);
    if (foundIdx >= 0) activeIdx = foundIdx;
  }

  const initPin = cards[activeIdx] || cards[0];
  let cardFlipped = Boolean(initialRoute?.flipped && initPin?.hasBack !== false);
  let notePage = Math.max(0, (Number(initialRoute?.page) || 1) - 1);
  let notePagesCount = 1;

  let rotLon = ((initPin ? initPin.lon : -74.66) * Math.PI) / 180;
  let velLon = 0;
  let targetLon = null;
  const getPinZoom = (pin) => clamp(typeof pin?.zoom === 'number' ? pin.zoom : 1.0, 1.0, 5.4);
  let zoomScale = getPinZoom(initPin);
  let targetZoomScale = zoomScale;
  let focusLatRad = ((initPin ? initPin.lat : 40.35) * Math.PI) / 180;
  let targetFocusLatRad = focusLatRad;
  let manualClusterZoom = false;
  let lastTickStep = Math.floor((rotLon * 180) / Math.PI / 15);

  // Precompute spherical great-circle polylines for all journey cards
  const journeyGeoms = cards
    .filter((c) => Array.isArray(c.stops) && c.stops.length > 0)
    .map((c) => ({
      card: c,
      arcVecs: buildSlerpArcVecs(c.stops),
      stopVecs: c.stops.map((st) => ({ stop: st, vec: latLonToVec3(st.lat, st.lon) })),
    }));

  const studyPins = (data.globeStudyPins || []).map((sp) => ({
    ...sp,
    vec: latLonToVec3(sp.lat, sp.lon),
  }));

  const sportPinGeoms = cards
    .filter((c) => c.kind === 'mountain')
    .map((c) => ({ card: c, vec: latLonToVec3(c.lat, c.lon) }));

  const nowGeom = data.globeNow
    ? { ...data.globeNow, vec: latLonToVec3(data.globeNow.lat, data.globeNow.lon) }
    : null;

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

  const SPH = 560;
  const sphCanvas = document.createElement('canvas');
  sphCanvas.width = SPH;
  sphCanvas.height = SPH;
  const sphCtx = sphCanvas.getContext('2d');
  const sphImgData = sphCtx ? sphCtx.createImageData(SPH, SPH) : null;
  const outPx = sphImgData ? sphImgData.data : null;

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
    const pin = cards[activeIdx] || cards[0];
    if (!pin) return;
    const flippedVal = Boolean(cardFlipped && pin.hasBack !== false);
    onRouteChange?.({
      view: 'places',
      pinId: pin.id,
      flipped: flippedVal,
      page: flippedVal && notePage > 0 ? notePage + 1 : 1,
    }, { push });
  }

  function selectPinByIndex(idx, spinTo = true, pushRoute = true, focusId = null) {
    const count = cards.length;
    if (count === 0) return;
    activeIdx = ((idx % count) + count) % count;
    notePage = 0;
    const pin = cards[activeIdx];
    if (pin?.hasBack === false) cardFlipped = false;
    if (spinTo && pin) {
      targetLon = (pin.lon * Math.PI) / 180;
      targetFocusLatRad = (pin.lat * Math.PI) / 180;
      targetZoomScale = getPinZoom(pin);
      manualClusterZoom = targetZoomScale > 1.7;
      canvas.dataset.consumeWheel = manualClusterZoom ? 'true' : 'false';
      velLon = 0;
      if (reducedMotion) {
        rotLon = targetLon;
        targetLon = null;
        focusLatRad = targetFocusLatRad;
        zoomScale = targetZoomScale;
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
    const pin = cards[activeIdx] || cards[0];
    const baseZoom = getPinZoom(pin);
    manualClusterZoom = forceVal !== null ? forceVal : !(zoomScale > baseZoom + 0.35 || zoomScale > 1.9);
    targetZoomScale = manualClusterZoom ? Math.max(2.25, baseZoom) : 1.0;
    canvas.dataset.consumeWheel = manualClusterZoom ? 'true' : 'false';
    if (pin) {
      targetFocusLatRad = (pin.lat * Math.PI) / 180;
    }
    if (reducedMotion) {
      zoomScale = targetZoomScale;
      focusLatRad = targetFocusLatRad;
    }
    sfx.playGlobeTick(1.2);
    renderDomCopy();
    requestGlobeFrame();
  }

  function formatCardKicker(pin, isZh) {
    if (pin.isNow) {
      return isZh ? '当前所在' : 'NOW';
    }
    if (pin.kind === 'country-wash') {
      const cnt = pin.provinceCount || 21;
      return isZh ? `家乡与求学 · ${cnt} 省区市` : `HOME & STUDY · ${cnt} PROVINCES`;
    }
    if (pin.kind === 'journey') {
      const stopCount = Array.isArray(pin.stops) ? pin.stops.length : 0;
      if (stopCount <= 1) return isZh ? '旅行足迹' : 'TRAVEL';
      return isZh ? `旅程 · ${stopCount} 处` : `JOURNEY · ${stopCount} PLACES`;
    }
    if (pin.kind === 'campus') return isZh ? '求学与访学' : 'ACADEMIC';
    if (pin.kind === 'community') return isZh ? '乡村支教' : 'FIELDWORK';
    return isZh ? '山野赛道' : 'TRAIL / RACE';
  }

  function formatCardCoords(pin) {
    if (pin.kind === 'journey' && Array.isArray(pin.stops) && pin.stops.length > 1) {
      const first = pin.stops[0];
      const last = pin.stops[pin.stops.length - 1];
      const c1 = `${Math.abs(first.lat).toFixed(1)}°${first.lat >= 0 ? 'N' : 'S'} ${Math.abs(first.lon).toFixed(1)}°${first.lon >= 0 ? 'E' : 'W'}`;
      const c2 = `${Math.abs(last.lat).toFixed(1)}°${last.lat >= 0 ? 'N' : 'S'} ${Math.abs(last.lon).toFixed(1)}°${last.lon >= 0 ? 'E' : 'W'}`;
      return `${c1} → ${c2}`;
    }
    return `${Math.abs(pin.lat).toFixed(1)}°${pin.lat >= 0 ? 'N' : 'S'} ${Math.abs(pin.lon).toFixed(1)}°${pin.lon >= 0 ? 'E' : 'W'}`;
  }

  function renderDomCopy(focusId = null) {
    const isZh = getLang() === 'zh';
    const langKey = isZh ? 'zh' : 'en';
    const pin = cards[activeIdx] || cards[0];
    if (!pin) return;
    if (pin.hasBack === false) cardFlipped = false;

    if (backLabelEl) backLabelEl.textContent = isZh ? '返回画室' : 'Return through Starlight Door';
    canvas.setAttribute(
      'aria-label',
      isZh
        ? '银河系手绘旅行地球仪，展示当前所在普林斯顿、跨国旅程航线与中国省份水彩足迹，左右拖动旋转查看'
        : 'Interactive 3D painted travel globe showing Princeton now, multi-stop journeys, and watercolor-washed provinces of China. Drag horizontally to spin.'
    );
    kbdTarget.setAttribute(
      'aria-label',
      isZh
        ? '使用方向键切换与旋转旅行地球仪上的旅程与地点'
        : 'Use Left, Right, Up, and Down arrow keys to choose journeys and places on the travel globe'
    );

    const kindLabel = formatCardKicker(pin, isZh);
    const kickerText = pin.period ? `${kindLabel} · ${pin.period}` : kindLabel;
    const coords = formatCardCoords(pin);
    const stampNo = `${String(activeIdx + 1).padStart(2, '0')}/${cards.length}`;
    const placeName = pin.place[langKey];
    const placeTitleHtml = renderNoOrphanTitleHtml(placeName, escapeHtml);
    const frontPlacesText = (pin.frontPlaces?.[langKey] || '').trim();
    const studyStopIds = new Set(
      studyPins
        .filter((sp) => sp.cardId === pin.id && Array.isArray(pin.stops))
        .map((sp) => pin.stops.find((st) => Math.hypot(st.lat - sp.lat, st.lon - sp.lon) < 0.08)?.id)
        .filter(Boolean)
    );
    const routeDrawingHtml = (pin.showRouteDrawing && Array.isArray(pin.stops) && pin.stops.length > 1)
      ? buildPostcardRouteDrawingSvg(pin.stops, studyStopIds, langKey)
      : '';

    const encodeTokensAttr = (arr) => escapeHtml(JSON.stringify(arr));
    const renderStructuredFrontPlaces = () => {
      // When the true-coordinate route drawing already names each stop directly on the map, never repeat the town list twice!
      if (routeDrawingHtml) {
        if (pin.id === 'journey-singapore-malaysia') {
          const countryNote = isZh ? '新加坡 · 马来西亚' : 'Singapore · Malaysia';
          return `<span class="v7-route-country-caption">${escapeHtml(countryNote)}</span>`;
        }
        return '';
      }
      const fl = pin.frontLayout;
      if (fl?.mode === 'countries' && Array.isArray(fl.rows)) {
        return `<span class="v7-postcard-country-list">${fl.rows.map((row) => {
          const cName = escapeHtml(row.country?.[langKey] || '');
          const stopTokens = (row.stops || []).map((s) => escapeHtml(s[langKey] || '')).filter(Boolean);
          if (stopTokens.length === 0) {
            return `<span class="v7-country-row"><strong class="v7-country-lead v7-place-chip">${cName}</strong></span>`;
          }
          return `<span class="v7-country-row"><strong class="v7-country-lead v7-place-chip">${cName}</strong><span class="v7-country-stops v7-token-pack" data-pack-tokens="${encodeTokensAttr(stopTokens)}">${stopTokens.map((t) => `<span class="v7-place-chip">${t}</span>`).join(' ')}</span></span>`;
        }).join('')}</span>`;
      }
      if (fl?.mode === 'china') {
        const featTokens = (fl.featured || []).map(
          (f) => `<strong class="v7-china-feat-name">${escapeHtml(f.name[langKey])}</strong> <em class="v7-china-feat-role">${escapeHtml(f.role[langKey])}</em>`
        );
        const otherTokens = (fl.others || []).map((o) => escapeHtml(o[langKey] || '')).filter(Boolean);
        return `
          <span class="v7-china-groups">
            <span class="v7-china-featured v7-token-pack" data-pack-tokens="${encodeTokensAttr(featTokens)}">${featTokens.join(' ')}</span>
            <span class="v7-china-others v7-token-pack" data-pack-tokens="${encodeTokensAttr(otherTokens)}">${otherTokens.join(' ')}</span>
          </span>
        `;
      }
      if (fl?.mode === 'stops' && Array.isArray(fl.items)) {
        const stopTokens = fl.items.map((it) => escapeHtml(it[langKey] || '')).filter(Boolean);
        return `<span class="v7-stops-pack v7-token-pack" data-pack-tokens="${encodeTokensAttr(stopTokens)}">${stopTokens.join(' ')}</span>`;
      }
      if (!frontPlacesText) return '';
      const fallbackParts = frontPlacesText.split(' · ').map((s) => escapeHtml(s.trim())).filter(Boolean);
      return `<span class="v7-stops-pack v7-token-pack" data-pack-tokens="${encodeTokensAttr(fallbackParts)}">${fallbackParts.join(' ')}</span>`;
    };
    const frontPlacesHtml = renderStructuredFrontPlaces();
    const hasBack = pin.hasBack !== false;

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

    const frontInnerHtml = `
      <span class="v7-luggage-grommet" aria-hidden="true"></span>
      <span class="v7-postmark-row">
        <span class="v7-tag-kicker">${escapeHtml(kickerText)}</span>
        <span class="v7-postmark-seal">${escapeHtml(stampNo)}</span>
      </span>
      <strong class="v7-postcard-title">${placeTitleHtml}</strong>
      ${routeDrawingHtml}
      ${frontPlacesHtml ? `<span class="v7-postcard-places">${frontPlacesHtml}</span>` : ''}
    `;

    const stampYear = pin.period ? pin.period.slice(0, 4) : stampNo;

    postcardEl.innerHTML = `
      <div class="v7-vintage-postcard${cardFlipped ? ' is-flipped' : ''}" id="v7-postcard-flipper">
        <div class="v7-postcard-inner">
          <div class="v7-postcard-face v7-postcard-front">
            ${hasBack
              ? `<button type="button" class="v7-postcard-flip-btn" id="v7-postcard-flip-front" data-flip-postcard>
                  ${frontInnerHtml}
                  <span class="v7-sr-only"> (${isZh ? '翻转查看详情' : 'Flip postcard'})</span>
                </button>`
              : `<div class="v7-postcard-static-head">
                  ${frontInnerHtml}
                </div>`}
            <div class="v7-postcard-coords-line">
              <span>${escapeHtml(coords)}</span>
              <div class="v7-postcard-step-pair">
                ${renderPinArrow(-1, 'v7-place-prev', isZh ? '上一处足迹' : 'Previous place')}
                ${renderPinArrow(1, 'v7-place-next', isZh ? '下一处足迹' : 'Next place')}
              </div>
            </div>
          </div>

          ${hasBack ? `
          <div class="v7-postcard-face v7-postcard-back">
            <button type="button" class="v7-postcard-flip-btn is-back-flip" id="v7-postcard-flip-back" data-flip-postcard>
              <span class="v7-postcard-back-top">
                <span class="v7-tag-kicker">${escapeHtml(coords)}</span>
                <span class="v7-postcard-stamp-box" aria-hidden="true">
                  <span>${escapeHtml(stampYear)}</span>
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
          </div>` : ''}
        </div>
      </div>
    `;

    // Pack front place tokens line-by-line so zero name breaks and zero separator ever starts/ends a line
    if (!cardFlipped) {
      packTokenPackElements(postcardEl);
    }

    const stationLines = Array.isArray(pin.noteLines?.[langKey]) && pin.noteLines[langKey].length > 0
      ? pin.noteLines[langKey]
      : ((pin.note?.[langKey] || '').trim() ? [(pin.note?.[langKey] || '').trim()] : []);
    const renderStationLinesHtml = (linesArr) =>
      linesArr.map((ln) => `<span class="v7-postcard-station-line">${escapeHtml(ln)}</span>`).join('');

    const bodyEl = postcardEl.querySelector('#v7-postcard-body');
    const backControlsEl = postcardEl.querySelector('#v7-postcard-back-controls');
    if (bodyEl) {
      if (!cardFlipped) {
        bodyEl.innerHTML = renderStationLinesHtml(stationLines);
        notePagesCount = 1;
      } else if (stationLines.length > 1) {
        // Pack whole stations per page so each station stays on its own crisp line
        const pages = [];
        let cur = [];
        for (const stLine of stationLines) {
          const cand = [...cur, stLine];
          bodyEl.innerHTML = renderStationLinesHtml(cand);
          if (cur.length > 0 && bodyEl.scrollHeight > bodyEl.clientHeight + 1) {
            pages.push(cur);
            cur = [stLine];
          } else {
            cur = cand;
          }
        }
        if (cur.length > 0) {
          // If a single long station alone exceeds clientHeight on a tiny screen, split that single station cleanly
          const expandedPages = [];
          for (const pgLines of [...pages, cur]) {
            bodyEl.innerHTML = renderStationLinesHtml(pgLines);
            if (pgLines.length === 1 && bodyEl.scrollHeight > bodyEl.clientHeight + 1) {
              const splitChunks = paginateProseByDomMeasurement(pgLines[0], (sample) => {
                bodyEl.innerHTML = renderStationLinesHtml([sample]);
                return bodyEl.scrollHeight <= bodyEl.clientHeight + 1;
              });
              for (const ch of splitChunks) expandedPages.push([ch]);
            } else {
              expandedPages.push(pgLines);
            }
          }
          pages.length = 0;
          pages.push(...expandedPages);
        }
        notePagesCount = Math.max(1, pages.length);
        if (notePage >= notePagesCount) notePage = notePagesCount - 1;
        if (notePage < 0) notePage = 0;
        bodyEl.innerHTML = renderStationLinesHtml(pages[notePage] || []);
        if (notePagesCount > 1 && backControlsEl) {
          backControlsEl.innerHTML = `
            ${notePage > 0 ? renderPinArrow(-1, 'v7-postcard-page-prev', isZh ? '上一页' : 'Previous page') : ''}
            <span class="v7-folio-num">${notePage + 1} / ${notePagesCount}</span>
            ${notePage < notePagesCount - 1 ? renderPinArrow(1, 'v7-postcard-page-next', isZh ? '下一页' : 'Next page') : ''}
          `;
        }
      } else {
        const singleNote = stationLines[0] || '';
        const measuredPages = singleNote
          ? paginateProseByDomMeasurement(singleNote, (sample) => {
              bodyEl.innerHTML = renderStationLinesHtml([sample]);
              return bodyEl.scrollHeight <= bodyEl.clientHeight + 1;
            })
          : [''];
        notePagesCount = Math.max(1, measuredPages.length);
        if (notePage >= notePagesCount) notePage = notePagesCount - 1;
        if (notePage < 0) notePage = 0;
        bodyEl.innerHTML = renderStationLinesHtml([measuredPages[notePage] || '']);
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
        if (!hasBack) return;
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
  let lastSphereGeom = { gx: 0, gy: 0, gRadius: 150, baseRadius: 150 };
  let interactiveHits = [];
  let interactiveSegments = [];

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
    const sens = 0.0075 / Math.max(1, Math.pow(zoomScale, 0.72));
    rotLon -= dx * sens;
    velLon = clamp((-dx * sens) / dt, -5.5, 5.5) * 0.45;
    requestGlobeFrame();
  }, { signal });

  function inverseProjectToLatLon(cx, cy) {
    const { gx, gy, gRadius } = lastSphereGeom;
    const sxScreen = (cx - gx) / gRadius;
    const syScreen = -(cy - gy) / gRadius;
    const r2 = sxScreen * sxScreen + syScreen * syScreen;
    if (r2 > 1) return null;
    const szScreen = Math.sqrt(1 - r2);
    const cxRot = sxScreen * cosTilt - syScreen * sinTilt;
    const cyRot = sxScreen * sinTilt + syScreen * cosTilt;
    const czRot = szScreen;
    const wy = clamp(cyRot * cosPitch + czRot * sinPitch, -1, 1);
    const wz0 = -cyRot * sinPitch + czRot * cosPitch;
    const wx0 = cxRot;
    const cosLon = Math.cos(rotLon);
    const sinLon = Math.sin(rotLon);
    const wx = wx0 * cosLon + wz0 * sinLon;
    const wz = -wx0 * sinLon + wz0 * cosLon;
    const lat = (Math.asin(wy) * 180) / Math.PI;
    const lon = (Math.atan2(wx, wz) * 180) / Math.PI;
    return { lat, lon };
  }

  function finishGlobePointer(e, cancelled = false) {
    if (!dragging) return;
    dragging = false;
    if (!cancelled && !dragMoved && e) {
      const rect = canvas.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;

      // 1. Check direct point markers (now marker, study pins, race pins, journey stops)
      const ptHits = interactiveHits
        .map((h) => ({ ...h, dist: Math.hypot(cx - h.sx, cy - h.sy) }))
        .filter((h) => h.dist < h.hitR)
        .sort((a, b) => (a.dist - a.priority * 3) - (b.dist - b.priority * 3));

      if (ptHits.length > 0) {
        const idx = findCardIdx(ptHits[0].cardId);
        if (idx >= 0) {
          cardFlipped = false;
          selectPinByIndex(idx, true);
          return;
        }
      }

      // 2. Check journey great-circle polyline segments
      let bestSeg = null;
      for (const seg of interactiveSegments) {
        const d = distToSegment(cx, cy, seg.x1, seg.y1, seg.x2, seg.y2);
        if (d < 18 && (!bestSeg || d < bestSeg.d)) {
          bestSeg = { cardId: seg.cardId, d };
        }
      }
      if (bestSeg) {
        const idx = findCardIdx(bestSeg.cardId);
        if (idx >= 0) {
          cardFlipped = false;
          selectPinByIndex(idx, true);
          return;
        }
      }

      // 3. Check tap anywhere inside China's watercolor-washed provinces
      const ll = inverseProjectToLatLon(cx, cy);
      if (ll && isInWashedChinaProvince(ll.lon, ll.lat, washedProvinceIds)) {
        const chinaIdx = findCardIdx('place-china');
        if (chinaIdx >= 0) {
          cardFlipped = false;
          selectPinByIndex(chinaIdx, true);
          return;
        }
      }

      // 4. Clicking empty outer starry margin outside the globe & stand steps back through the Starlight Door
      if (!ll) {
        const { gx, gy, gRadius } = lastSphereGeom;
        const inStand = Math.abs(cx - gx) < gRadius * 0.75 && cy > gy && cy < gy + gRadius * 1.65;
        if (!inStand && Math.hypot(cx - gx, cy - gy) > gRadius * 1.28) {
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
    if (e.deltaY < -18 && zoomScale < 2.2) {
      e.preventDefault();
      e.stopPropagation();
      toggleClusterZoom(true);
    } else if (e.deltaY > 18 && zoomScale > 1.05) {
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

  function renderSphereBuffer() {
    const cosLon = Math.cos(rotLon);
    const sinLon = Math.sin(rotLon);
    const maxV = texH - 1;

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
      const v = clamp((0.5 - lat / Math.PI) * texH, 0, maxV);

      const u0 = u | 0;
      const u1 = u0 + 1 < texW ? u0 + 1 : 0;
      const fu = u - u0;
      const v0 = v | 0;
      const v1 = v0 + 1 <= maxV ? v0 + 1 : maxV;
      const fv = v - v0;

      const i00 = (v0 * texW + u0) * 4;
      const i10 = (v0 * texW + u1) * 4;
      const i01 = (v1 * texW + u0) * 4;
      const i11 = (v1 * texW + u1) * 4;

      const w00 = (1 - fu) * (1 - fv);
      const w10 = fu * (1 - fv);
      const w01 = (1 - fu) * fv;
      const w11 = fu * fv;

      const r = texPixels[i00] * w00 + texPixels[i10] * w10 + texPixels[i01] * w01 + texPixels[i11] * w11;
      const g = texPixels[i00 + 1] * w00 + texPixels[i10 + 1] * w10 + texPixels[i01 + 1] * w01 + texPixels[i11 + 1] * w11;
      const b = texPixels[i00 + 2] * w00 + texPixels[i10 + 2] * w10 + texPixels[i01 + 2] * w01 + texPixels[i11 + 2] * w11;

      outPx[p] = Math.min(255, (r * shade) | 0);
      outPx[p + 1] = Math.min(255, (g * shade) | 0);
      outPx[p + 2] = Math.min(255, (b * shade) | 0);
      outPx[p + 3] = 255;
    }
    sphCtx.putImageData(sphImgData, 0, 0);
  }

  function projectVec3(vec, cosLon, sinLon, gx, gy, gRadius) {
    const wx = vec[0];
    const wy = vec[1];
    const wz = vec[2];
    const wx0 = wx * cosLon - wz * sinLon;
    const wz0 = wx * sinLon + wz * cosLon;
    const cy = wy * cosPitch - wz0 * sinPitch;
    const cz = wy * sinPitch + wz0 * cosPitch;
    const cx = wx0;
    const sxScreen = cx * cosTilt + cy * sinTilt;
    const syScreen = -cx * sinTilt + cy * cosTilt;
    return {
      sx: gx + sxScreen * gRadius,
      sy: gy - syScreen * gRadius,
      cz,
      visible: cz > 0.02,
    };
  }

  function drawNowCompassMarker(sx, sy, isSelected) {
    const outerR = isSelected ? 11.5 : 9.6;
    const starR = isSelected ? 8.0 : 6.6;
    const innerR = isSelected ? 2.7 : 2.3;

    ctx.save();
    ctx.translate(sx, sy);

    // Soft cast shadow on globe paper
    ctx.fillStyle = 'rgba(24, 14, 7, 0.34)';
    ctx.beginPath();
    ctx.arc(1.8, 2.4, outerR * 0.85, 0, Math.PI * 2);
    ctx.fill();

    // Engraved brass & starlight astrolabe sight ring with 4 cardinal ticks
    ctx.strokeStyle = '#241409';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#fff3cf';
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.stroke();

    for (let k = 0; k < 4; k++) {
      const ang = (k * Math.PI) / 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      ctx.strokeStyle = '#241409';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ca * (outerR - 1.8), sa * (outerR - 1.8));
      ctx.lineTo(ca * (outerR + 3.2), sa * (outerR + 3.2));
      ctx.stroke();

      ctx.strokeStyle = '#f6d580';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(ca * (outerR - 1.6), sa * (outerR - 1.6));
      ctx.lineTo(ca * (outerR + 2.8), sa * (outerR + 2.8));
      ctx.stroke();
    }

    // 4-point starlight rose
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const r = k % 2 === 0 ? starR : innerR;
      const ang = (k * Math.PI) / 4 - Math.PI / 2;
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#fff7df';
    ctx.fill();
    ctx.strokeStyle = '#241409';
    ctx.lineWidth = 1.35;
    ctx.stroke();

    // Warm cinnabar heart jewel
    ctx.fillStyle = '#c83e22';
    ctx.beginPath();
    ctx.arc(0, 0, 2.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawStudyPin(sx, sy, isParentSelected) {
    const r = isParentSelected ? 5.0 : 4.1;
    ctx.save();
    ctx.fillStyle = 'rgba(28, 18, 10, 0.34)';
    ctx.beginPath();
    ctx.ellipse(sx + 1.6, sy + 2.2, r * 0.85, r * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();

    // Prussian-teal enamel pinhead with antique-brass rim
    ctx.fillStyle = '#1b5a6a';
    ctx.strokeStyle = '#231409';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#f2cf7d';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(1.6, r - 1.5), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function frame(now) {
    rafId = 0;
    if (signal?.aborted || !ctx || !sphCtx || !texPixels || !outPx) return;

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
      focusLatRad = targetFocusLatRad;
    } else {
      zoomScale += (targetZoomScale - zoomScale) * Math.min(1, dt * 8.5);
      if (Math.abs(targetZoomScale - zoomScale) < 0.002) zoomScale = targetZoomScale;
      focusLatRad += (targetFocusLatRad - focusLatRad) * Math.min(1, dt * 8.5);
      if (Math.abs(targetFocusLatRad - focusLatRad) < 0.0015) focusLatRad = targetFocusLatRad;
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

    const isNarrow = w < 780 && h >= 521;
    const isShortLandscape = h < 520 && w > h;
    const baseRadius = isShortLandscape
      ? Math.max(76, Math.min(108, h * 0.25))
      : isNarrow
        ? Math.max(88, Math.min(112, Math.min(w * 0.275, h * 0.132)))
        : Math.max(142, Math.min(285, Math.min(w * 0.205, h * 0.212)));
    const gRadius = baseRadius * zoomScale;

    const anchorX = isShortLandscape ? w * 0.25 : w * 0.50;
    const anchorY = isShortLandscape ? h * 0.42 : isNarrow ? Math.min(h * 0.255, 216) : h * 0.388;
    const viewX = isShortLandscape ? w * 0.25 : isNarrow ? w * 0.50 : w * 0.45;
    const viewY = isShortLandscape ? h * 0.46 : isNarrow ? Math.min(h * 0.31, 258) : h * 0.43;

    // Smoothly center the focused latitude inside the clear viewing window as optical zoom increases
    const zoomT = clamp((zoomScale - 1.0) / 1.4, 0, 1);
    const cyFocus = Math.sin(focusLatRad - VIEW_PITCH);
    const sxFocus = cyFocus * sinTilt;
    const syFocus = cyFocus * cosTilt;

    const gx = lerp(anchorX, viewX, zoomT) - sxFocus * gRadius * zoomT * 0.97;
    const gy = lerp(anchorY, viewY, zoomT) + syFocus * gRadius * zoomT * 0.97 + (1 - fallEase) * (h * 0.58);
    lastSphereGeom = { gx, gy, gRadius, baseRadius };

    renderSphereBuffer();

    // Soft starlight atmospheric halo behind the globe
    const halo = ctx.createRadialGradient(gx, gy, gRadius * 0.65, gx, gy, gRadius * 1.44);
    halo.addColorStop(0, 'rgba(238, 210, 148, 0.22)');
    halo.addColorStop(1, 'rgba(18, 25, 46, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(gx, gy, gRadius * 1.44, 0, Math.PI * 2);
    ctx.fill();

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

    // Rotating 3D gouache globe sphere (with China watercolor wash glazed into the painted texture)
    ctx.drawImage(sphCanvas, gx - gRadius, gy - gRadius, gRadius * 2, gRadius * 2);

    const cosLon = Math.cos(rotLon);
    const sinLon = Math.sin(rotLon);
    const activePinId = cards[activeIdx]?.id;
    interactiveHits = [];
    interactiveSegments = [];

    // Clip all routes & markers strictly to the sphere disk so lines curve behind the limb & brass ring
    ctx.save();
    ctx.beginPath();
    ctx.arc(gx, gy, gRadius - 0.8, 0, Math.PI * 2);
    ctx.clip();

    // 1. Draw Journeys (inactive first, selected journey last so it sits cleanly on top)
    const orderedJourneys = [...journeyGeoms].sort(
      (a, b) => Number(a.card.id === activePinId) - Number(b.card.id === activePinId)
    );

    for (const jg of orderedJourneys) {
      const isSelected = jg.card.id === activePinId;
      const pts = jg.arcVecs.map((v) => projectVec3(v, cosLon, sinLon, gx, gy, gRadius));

      if (jg.stopVecs.length >= 2) {
        const strokePolyline = (color, width) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          let penDown = false;
          for (let i = 0; i < pts.length; i++) {
            const p = pts[i];
            if (p.visible) {
              if (!penDown) {
                ctx.moveTo(p.sx, p.sy);
                penDown = true;
              } else {
                ctx.lineTo(p.sx, p.sy);
              }
            } else {
              penDown = false;
            }
          }
          ctx.stroke();
        };

        strokePolyline(isSelected ? 'rgba(32, 18, 8, 0.82)' : 'rgba(32, 18, 8, 0.48)', isSelected ? 3.5 : 2.5);
        strokePolyline(isSelected ? '#d94b29' : '#e6b858', isSelected ? 1.95 : 1.40);

        for (let i = 0; i < pts.length - 1; i++) {
          if (pts[i].visible && pts[i + 1].visible) {
            interactiveSegments.push({
              cardId: jg.card.id,
              x1: pts[i].sx,
              y1: pts[i].sy,
              x2: pts[i + 1].sx,
              y2: pts[i + 1].sy,
            });
          }
        }

        // Draw stop beads along the route with screen-space spacing guard so close towns never blob
        const placedBeads = [];
        const projStops = jg.stopVecs.map((sv, sIdx) => {
          const matchingStudy = studyPins.find(
            (sp) => sp.cardId === jg.card.id && Math.hypot(sp.lat - sv.stop.lat, sp.lon - sv.stop.lon) < 0.08
          );
          return {
            ...sv,
            sIdx,
            hasStudyPin: Boolean(matchingStudy),
            isEndpoint: sIdx === 0 || sIdx === jg.stopVecs.length - 1,
            p: projectVec3(sv.vec, cosLon, sinLon, gx, gy, gRadius),
          };
        });

        for (const st of projStops) {
          if (!st.p.visible) continue;
          interactiveHits.push({
            cardId: jg.card.id,
            sx: st.p.sx,
            sy: st.p.sy,
            hitR: 20,
            priority: isSelected ? 2 : 1,
          });

          const minDist = placedBeads.reduce(
            (acc, b) => Math.min(acc, Math.hypot(st.p.sx - b.sx, st.p.sy - b.sy)),
            Infinity
          );
          if (st.hasStudyPin && isSelected) {
            placedBeads.push({ sx: st.p.sx, sy: st.p.sy });
            ctx.fillStyle = '#1b5a6a';
            ctx.strokeStyle = '#231409';
            ctx.lineWidth = 1.35;
            ctx.beginPath();
            ctx.arc(st.p.sx, st.p.sy, 3.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.strokeStyle = '#f2cf7d';
            ctx.lineWidth = 1.0;
            ctx.beginPath();
            ctx.arc(st.p.sx, st.p.sy, 1.9, 0, Math.PI * 2);
            ctx.stroke();
          } else if (st.isEndpoint || minDist >= 5.4) {
            placedBeads.push({ sx: st.p.sx, sy: st.p.sy });
            const r = st.isEndpoint
              ? (isSelected ? 2.9 : 2.2)
              : (isSelected ? 2.25 : 1.8);
            ctx.fillStyle = st.isEndpoint
              ? (isSelected ? '#d94b29' : '#e6b858')
              : (isSelected ? '#fff3d1' : '#f5dca0');
            ctx.strokeStyle = '#241409';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(st.p.sx, st.p.sy, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (minDist >= 2.4) {
            // Subtle waypoint tick inside the ink line without a colliding dark ring
            ctx.fillStyle = isSelected ? '#fff4d4' : '#fae4b0';
            ctx.beginPath();
            ctx.arc(st.p.sx, st.p.sy, 1.15, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (jg.stopVecs.length === 1) {
        const p = projectVec3(jg.stopVecs[0].vec, cosLon, sinLon, gx, gy, gRadius);
        if (p.visible) {
          interactiveHits.push({ cardId: jg.card.id, sx: p.sx, sy: p.sy, hitR: 24, priority: 2 });
          const r = isSelected ? 5.2 : 3.8;
          ctx.fillStyle = 'rgba(35, 20, 9, 0.34)';
          ctx.beginPath();
          ctx.ellipse(p.sx + 1.5, p.sy + 2.2, r * 0.85, r * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = isSelected ? '#d94b29' : '#e6b858';
          ctx.strokeStyle = '#241409';
          ctx.lineWidth = 1.55;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          if (isSelected) {
            ctx.strokeStyle = 'rgba(255, 245, 222, 0.92)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(p.sx, p.sy, r + 3.6, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }
    }

    // 2. Draw Mountain / Trail Race Pins
    const projSports = sportPinGeoms
      .map((sg) => ({ card: sg.card, p: projectVec3(sg.vec, cosLon, sinLon, gx, gy, gRadius) }))
      .filter((x) => x.p.visible)
      .sort((a, b) => a.p.cz - b.p.cz);

    for (const sp of projSports) {
      const isSelected = sp.card.id === activePinId;
      interactiveHits.push({ cardId: sp.card.id, sx: sp.p.sx, sy: sp.p.sy, hitR: 20, priority: isSelected ? 3 : 2 });
      const r = isSelected ? 5.8 : 3.6;

      ctx.fillStyle = 'rgba(43, 29, 20, 0.32)';
      ctx.beginPath();
      ctx.ellipse(sp.p.sx + 1.5, sp.p.sy + 2.2, r * 0.85, r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isSelected ? '#c94a2e' : '#e4b454';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.arc(sp.p.sx, sp.p.sy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (isSelected) {
        ctx.strokeStyle = 'rgba(255, 245, 222, 0.94)';
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.arc(sp.p.sx, sp.p.sy, r + 3.8, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // 3. Draw Present Academic & Fieldwork Pins (Beijing, Zunyi, Oxford) — linked to their regional card!
    for (const sp of studyPins) {
      const p = projectVec3(sp.vec, cosLon, sinLon, gx, gy, gRadius);
      if (!p.visible) continue;
      const isParentSelected = sp.cardId === activePinId;
      interactiveHits.push({ cardId: sp.cardId, sx: p.sx, sy: p.sy, hitR: 22, priority: 3 });
      // If this study pin coincides with a stop on the active zoomed journey (e.g. Oxford on Britain),
      // it was already rendered inline as the teal-and-brass journey bead so it never covers neighboring stops.
      const inlineOnActiveJourney = isParentSelected && journeyGeoms.some(
        (jg) => jg.card.id === sp.cardId && jg.stopVecs.some((sv) => Math.hypot(sp.lat - sv.stop.lat, sp.lon - sv.stop.lon) < 0.08)
      );
      if (!inlineOnActiveJourney) {
        drawStudyPin(p.sx, p.sy, isParentSelected);
      }
    }

    // 4. Draw Unique "Now" Marker (Princeton, or whichever place is configured as "now")
    if (nowGeom) {
      const p = projectVec3(nowGeom.vec, cosLon, sinLon, gx, gy, gRadius);
      if (p.visible) {
        interactiveHits.push({ cardId: nowGeom.cardId, sx: p.sx, sy: p.sy, hitR: 26, priority: 4 });
        drawNowCompassMarker(p.sx, p.sy, nowGeom.cardId === activePinId);
      }
    }

    ctx.restore();

    // Rim contour & Hand-painted antique-brass meridian ring, scroll cradle & turned walnut stand
    ctx.strokeStyle = '#231409';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(gx, gy, gRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.drawImage(standImg, standX, standY, standSize, standSize);

    const stillActive = rawFall < 1
      || dragging
      || targetLon !== null
      || Math.abs(velLon) > 0
      || Math.abs(targetZoomScale - zoomScale) > 0.001
      || Math.abs(targetFocusLatRad - focusLatRad) > 0.001;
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
        const idx = findCardIdx(rt.pinId);
        if (idx >= 0 && idx !== activeIdx) {
          cardFlipped = Boolean(rt?.flipped && cards[idx]?.hasBack !== false);
          notePage = Math.max(0, (Number(rt?.page) || 1) - 1);
          selectPinByIndex(idx, true, false);
          return;
        }
      }
      const cur = cards[activeIdx] || cards[0];
      cardFlipped = Boolean(rt?.flipped && cur?.hasBack !== false);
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
