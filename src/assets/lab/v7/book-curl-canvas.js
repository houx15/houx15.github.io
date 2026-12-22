// High-DPI 2D Canvas Flexible Book Page-Curl & Letterpress Typesetting Engine
// - True curved cylindrical/elastica paper bend (arch crest, curved foreshortening, specular paper highlight,
//   deep roll crease shadow, and soft feathered cast shadows onto both underlying pages — never a flat skewed parallelogram)
// - Clipped strictly to the open book's perspective page silhouette so text never bleeds or peeks outside the book
// - Classic small-scale book letterpress typography in warm iron-gall sepia ink with synchronized accessible <a> & dog-ear buttons

import { escapeHtml } from '../lab-common.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function wrapTextLines(ctx, text, maxWidth) {
  if (!text) return [];
  const paragraphs = String(text).split(/\n+/);
  const lines = [];
  for (const para of paragraphs) {
    const tokens = para.match(/[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]|[^\s\u4e00-\u9fff]+|\s+/g) || [];
    let cur = '';
    for (const tok of tokens) {
      if (/^\s+$/.test(tok)) {
        if (cur && !cur.endsWith(' ')) cur += ' ';
        continue;
      }
      const next = cur + tok;
      if (cur && ctx.measureText(next).width > maxWidth) {
        lines.push(cur.trimEnd());
        cur = tok;
      } else {
        cur = next;
      }
    }
    if (cur.trim()) lines.push(cur.trimEnd());
  }
  return lines;
}

function drawPaperTexture(g, w, h, side, { transparentBase = false, ruled = false } = {}) {
  g.clearRect(0, 0, w, h);
  if (!transparentBase) {
    const bg = g.createLinearGradient(0, 0, w, 0);
    if (side === 'left') {
      bg.addColorStop(0, '#e8d7b6');
      bg.addColorStop(0.14, '#f3e7cd');
      bg.addColorStop(0.86, '#f6ecd5');
      bg.addColorStop(1, '#dfd0b0');
    } else {
      bg.addColorStop(0, '#dfd0b0');
      bg.addColorStop(0.14, '#f6ecd5');
      bg.addColorStop(0.86, '#f3e7cd');
      bg.addColorStop(1, '#e8d7b6');
    }
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    // Subtle warm cotton fiber mottling
    const wash = g.createRadialGradient(w * 0.45, h * 0.35, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    wash.addColorStop(0, 'rgba(255, 251, 240, 0.22)');
    wash.addColorStop(1, 'rgba(166, 134, 92, 0.10)');
    g.fillStyle = wash;
    g.fillRect(0, 0, w, h);
  }

  if (ruled) {
    g.strokeStyle = 'rgba(154, 126, 90, 0.22)';
    g.lineWidth = 1;
    const step = Math.max(18, Math.round(h * 0.068));
    for (let y = Math.round(h * 0.16); y < h * 0.88; y += step) {
      g.beginPath();
      g.moveTo(w * 0.10, y);
      g.lineTo(w * 0.90, y);
      g.stroke();
    }
  }
}

function renderBookPageOffscreen(pageSpec, {
  pw,
  ph,
  dpr,
  side,
  folio,
  isZh,
  linkLabel,
  canTurn,
  transparentBase,
  ruled,
  perspectiveTaper,
}) {
  const c = document.createElement('canvas');
  c.width = Math.max(64, Math.round(pw * dpr));
  c.height = Math.max(64, Math.round(ph * dpr));
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);

  drawPaperTexture(g, pw, ph, side, { transparentBase, ruled });

  // Generous book-printed margins (extra outer top inset when overlaid on perspective desk book)
  const taperPad = perspectiveTaper ? pw * 0.085 : 0;
  const padOuter = Math.round(pw * 0.115 + taperPad);
  const padInner = Math.round(pw * 0.105);
  const padLeft = side === 'left' ? padOuter : padInner;
  const padRight = side === 'right' ? padOuter : padInner;
  const padTop = Math.round(ph * (perspectiveTaper ? 0.115 : 0.095));
  const padBot = Math.round(ph * (perspectiveTaper ? 0.125 : 0.095));
  const textW = Math.max(80, pw - padLeft - padRight);

  const compact = pw < 210;
  const kickerSize = compact ? 8.2 : 9.2;
  const titleSize = compact ? 12.2 : 14.4;
  const subSize = compact ? 10.2 : 11.4;
  const bodySize = compact ? 10.4 : 12.0;
  const folioSize = compact ? 9.2 : 10.2;

  let curY = padTop;

  // 1. Small-caps letterpress running header
  const kicker = (pageSpec?.kicker ? pageSpec.kicker[isZh ? 'zh' : 'en'] : (pageSpec?.date || '')).trim();
  if (kicker) {
    g.font = `700 ${kickerSize}px ui-monospace, "SFMono-Regular", Menlo, monospace`;
    g.fillStyle = '#7b2916';
    const kLines = wrapTextLines(g, kicker.toUpperCase(), textW).slice(0, 2);
    for (const kl of kLines) {
      curY += kickerSize * 1.15;
      g.fillText(kl, padLeft, curY);
    }
    curY += 6;
  }

  // 2. Classic book-scale chapter heading (never oversized web h2)
  const heading = ((pageSpec?.heading || pageSpec?.title)?.[isZh ? 'zh' : 'en'] || '').trim();
  if (heading) {
    g.font = `700 ${titleSize}px "Newsreader", Georgia, "Songti SC", serif`;
    g.fillStyle = '#281a11';
    const hLines = wrapTextLines(g, heading, textW).slice(0, 3);
    for (const hl of hLines) {
      curY += titleSize * 1.26;
      g.fillText(hl, padLeft, curY);
    }
    // Fine printer's rule ornament
    curY += 7;
    g.strokeStyle = 'rgba(84, 56, 34, 0.34)';
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(padLeft, curY);
    g.lineTo(padLeft + Math.min(44, textW * 0.35), curY);
    g.stroke();
    curY += 5;
  }

  // 3. Italic deck / author subline
  const sub = (pageSpec?.sub?.[isZh ? 'zh' : 'en'] || '').trim();
  if (sub) {
    g.font = `italic 500 ${subSize}px "Newsreader", Georgia, serif`;
    g.fillStyle = '#5a4332';
    const sLines = wrapTextLines(g, sub, textW).slice(0, 2);
    for (const sl of sLines) {
      curY += subSize * 1.34;
      g.fillText(sl, padLeft, curY);
    }
    curY += 4;
  }

  // 4. Printed iron-gall body prose
  const body = (pageSpec?.body?.[isZh ? 'zh' : 'en'] || '').trim();
  const maxBodyBottom = ph - padBot - (pageSpec?.url ? 28 : 14);
  if (body) {
    g.font = `400 ${bodySize}px "Newsreader", Georgia, "Songti SC", serif`;
    g.fillStyle = '#312015';
    const bLines = wrapTextLines(g, body, textW);
    const lh = bodySize * 1.54;
    for (const bl of bLines) {
      if (curY + lh > maxBodyBottom) break;
      curY += lh;
      g.fillText(bl, padLeft, curY);
    }
  }

  // 5. Subtle printed colophon reference (backed by accessible DOM <a> when resting)
  let linkRect = null;
  if (pageSpec?.url) {
    const lbl = linkLabel || (isZh ? '查阅全文' : 'Read full note');
    g.font = `italic 600 ${compact ? 10 : 11.2}px "Newsreader", Georgia, serif`;
    g.fillStyle = '#1b4a56';
    const ly = Math.min(ph - padBot - 16, curY + 18);
    const lw = Math.min(textW, g.measureText(lbl).width);
    g.fillText(lbl, padLeft, ly);
    g.strokeStyle = 'rgba(27, 74, 86, 0.45)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(padLeft, ly + 2);
    g.lineTo(padLeft + lw, ly + 2);
    g.stroke();
    linkRect = {
      url: pageSpec.url,
      label: lbl.replace(/\s*→$/, ''),
      x: padLeft - 4,
      y: ly - 14,
      w: lw + 10,
      h: 22,
    };
  }

  // 6. Centered italic book folio
  if (folio) {
    g.font = `italic 500 ${folioSize}px "Newsreader", Georgia, serif`;
    g.fillStyle = '#654d3b';
    const fw = g.measureText(folio).width;
    g.fillText(folio, (pw - fw) * 0.5, ph - padBot + 4);
  }

  // 7. Soft curled corner dog-ear hint on outer bottom corner when turnable
  if (canTurn) {
    const cs = compact ? 15 : 19;
    const cy = ph - padBot + 8;
    g.save();
    if (side === 'right') {
      const cx = pw - padRight * 0.45;
      g.fillStyle = 'rgba(43, 28, 16, 0.14)';
      g.beginPath();
      g.moveTo(cx, cy - cs);
      g.lineTo(cx - cs * 1.05, cy);
      g.lineTo(cx, cy);
      g.closePath();
      g.fill();

      const cg = g.createLinearGradient(cx - cs, cy - cs, cx, cy);
      cg.addColorStop(0, '#fbf4e2');
      cg.addColorStop(0.55, '#e8d5b0');
      cg.addColorStop(1, '#c8af82');
      g.fillStyle = cg;
      g.beginPath();
      g.moveTo(cx, cy - cs);
      g.quadraticCurveTo(cx - cs * 0.25, cy - cs * 0.25, cx - cs, cy);
      g.lineTo(cx - cs * 0.12, cy - cs * 0.12);
      g.closePath();
      g.fill();
    } else {
      const cx = padLeft * 0.45;
      g.fillStyle = 'rgba(43, 28, 16, 0.14)';
      g.beginPath();
      g.moveTo(cx, cy - cs);
      g.lineTo(cx + cs * 1.05, cy);
      g.lineTo(cx, cy);
      g.closePath();
      g.fill();

      const cg = g.createLinearGradient(cx + cs, cy - cs, cx, cy);
      cg.addColorStop(0, '#fbf4e2');
      cg.addColorStop(0.55, '#e8d5b0');
      cg.addColorStop(1, '#c8af82');
      g.fillStyle = cg;
      g.beginPath();
      g.moveTo(cx, cy - cs);
      g.quadraticCurveTo(cx + cs * 0.25, cy - cs * 0.25, cx + cs, cy);
      g.lineTo(cx + cs * 0.12, cy - cs * 0.12);
      g.closePath();
      g.fill();
    }
    g.restore();
  }

  return { canvas: c, linkRect };
}

function buildBookClipPath(ctx, x0, y0, bw, bh, perspectiveTaper) {
  const halfW = bw * 0.5;
  const spX = x0 + halfW;
  const topIn = perspectiveTaper ? bw * 0.046 : 0;
  const archDip = perspectiveTaper ? bh * 0.022 : bh * 0.010;
  const archRise = perspectiveTaper ? bh * 0.018 : bh * 0.008;

  ctx.beginPath();
  ctx.moveTo(x0 + topIn, y0 + archDip * 0.5);
  ctx.quadraticCurveTo(x0 + halfW * 0.52, y0 - archRise, spX, y0 + archDip);
  ctx.quadraticCurveTo(spX + halfW * 0.48, y0 - archRise, x0 + bw - topIn, y0 + archDip * 0.5);
  ctx.lineTo(x0 + bw, y0 + bh - archDip * 0.4);
  ctx.quadraticCurveTo(spX + halfW * 0.48, y0 + bh - archRise * 1.1, spX, y0 + bh);
  ctx.quadraticCurveTo(x0 + halfW * 0.52, y0 + bh - archRise * 1.1, x0, y0 + bh - archDip * 0.4);
  ctx.closePath();
}

export function mountCanvasBookSpread(bookRoot, {
  spreads,
  getSpreadIdx,
  setSpreadIdx,
  isZh,
  linkLabel = null,
  sfx,
  signal,
  reducedMotion,
  perspectiveTaper = false,
  transparentStatic = false,
  ruled = false,
  onSpreadChange = null,
}) {
  if (!bookRoot || !spreads?.length) return null;

  bookRoot.innerHTML = `
    <div class="v7-canvas-book-stage" data-canvas-book>
      <canvas class="v7-book-curl-canvas" aria-hidden="true"></canvas>
      <div class="v7-book-dom-overlay">
        <div class="v7-book-links-slot"></div>
        <span class="v7-sr-only v7-page-folio" data-folio-left></span>
        <span class="v7-sr-only v7-page-folio" data-folio-right></span>
        <button type="button" class="v7-dogear-hit is-left" data-curl-dir="-1">
          <span class="v7-sr-only">${isZh ? '上一页' : 'Previous page'}</span>
        </button>
        <button type="button" class="v7-dogear-hit is-right" data-curl-dir="1">
          <span class="v7-sr-only">${isZh ? '翻页' : 'Turn page'}</span>
        </button>
      </div>
    </div>
  `;

  const stageEl = bookRoot.querySelector('.v7-canvas-book-stage');
  const canvas = bookRoot.querySelector('.v7-book-curl-canvas');
  const ctx = canvas.getContext('2d');
  const linksSlot = bookRoot.querySelector('.v7-book-links-slot');
  const folioLeftEl = bookRoot.querySelector('[data-folio-left]');
  const folioRightEl = bookRoot.querySelector('[data-folio-right]');
  const btnPrev = bookRoot.querySelector('[data-curl-dir="-1"]');
  const btnNext = bookRoot.querySelector('[data-curl-dir="1"]');

  // Headroom above the book block so the arching 3D paper crest never clips flat across the top
  const ARCH_PAD_TOP = 34;
  let animId = 0;
  let busy = false;
  let dragCtx = null;
  let curlState = null; // { dir: 1|-1, fromIdx, toIdx, progress: 0..1 }
  let pageCache = null;

  function invalidateCache() {
    pageCache = null;
  }

  function ensureLayoutAndCache() {
    const rect = stageEl.getBoundingClientRect();
    const bw = Math.max(220, Math.round(rect.width));
    const bh = Math.max(180, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = bw;
    const ch = bh + ARCH_PAD_TOP;

    if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      canvas.style.width = `${cw}px`;
      canvas.style.height = `${ch}px`;
      canvas.style.top = `${-ARCH_PAD_TOP}px`;
      pageCache = null;
    }

    const pw = bw * 0.5;
    const ph = bh;
    if (!pageCache || pageCache.bw !== bw || pageCache.bh !== bh || pageCache.dpr !== dpr) {
      const staticSpreads = spreads.map((sp, idx) => ({
        left: renderBookPageOffscreen(sp.left, {
          pw, ph, dpr, side: 'left', folio: `p. ${idx * 2 + 1}`, isZh, linkLabel,
          canTurn: idx > 0, transparentBase: transparentStatic, ruled, perspectiveTaper,
        }),
        right: renderBookPageOffscreen(sp.right, {
          pw, ph, dpr, side: 'right', folio: `p. ${idx * 2 + 2}`, isZh, linkLabel,
          canTurn: idx < spreads.length - 1, transparentBase: transparentStatic, ruled, perspectiveTaper,
        }),
      }));
      const opaqueSpreads = spreads.map((sp, idx) => ({
        left: renderBookPageOffscreen(sp.left, {
          pw, ph, dpr, side: 'left', folio: `p. ${idx * 2 + 1}`, isZh, linkLabel,
          canTurn: false, transparentBase: false, ruled, perspectiveTaper,
        }),
        right: renderBookPageOffscreen(sp.right, {
          pw, ph, dpr, side: 'right', folio: `p. ${idx * 2 + 2}`, isZh, linkLabel,
          canTurn: false, transparentBase: false, ruled, perspectiveTaper,
        }),
      }));
      pageCache = { bw, bh, pw, ph, dpr, staticSpreads, opaqueSpreads };
    }
    return pageCache;
  }

  function syncRestingDom() {
    const k = clamp(getSpreadIdx(), 0, spreads.length - 1);
    const cache = ensureLayoutAndCache();
    const cur = cache.staticSpreads[k];
    const sp = spreads[k];

    folioLeftEl.textContent = `p. ${k * 2 + 1}`;
    folioRightEl.textContent = `p. ${k * 2 + 2}`;
    btnPrev.disabled = k <= 0;
    btnNext.disabled = k >= spreads.length - 1;

    // Expose accessible sr-only headings/text + clickable positioned links
    const lHead = ((sp.left?.heading || sp.left?.title)?.[isZh ? 'zh' : 'en'] || '').trim();
    const rHead = ((sp.right?.heading || sp.right?.title)?.[isZh ? 'zh' : 'en'] || '').trim();
    const lBody = (sp.left?.body?.[isZh ? 'zh' : 'en'] || '').trim();
    const rBody = (sp.right?.body?.[isZh ? 'zh' : 'en'] || '').trim();

    const linkHtml = [];
    if (cur.left.linkRect) {
      const lr = cur.left.linkRect;
      linkHtml.push(`<a class="v7-ink-link v7-canvas-book-link" href="${escapeHtml(lr.url)}" style="left:${lr.x.toFixed(1)}px;top:${lr.y.toFixed(1)}px;width:${lr.w.toFixed(1)}px;height:${lr.h.toFixed(1)}px" aria-label="${escapeHtml(`${lHead || 'Left page'}: ${lr.label}`)}"><span class="v7-sr-only">${escapeHtml(lr.label)}</span></a>`);
    }
    if (cur.right.linkRect) {
      const rr = cur.right.linkRect;
      linkHtml.push(`<a class="v7-ink-link v7-canvas-book-link" href="${escapeHtml(rr.url)}" style="left:${(cache.pw + rr.x).toFixed(1)}px;top:${rr.y.toFixed(1)}px;width:${rr.w.toFixed(1)}px;height:${rr.h.toFixed(1)}px" aria-label="${escapeHtml(`${rHead || 'Right page'}: ${rr.label}`)}"><span class="v7-sr-only">${escapeHtml(rr.label)}</span></a>`);
    }
    linkHtml.push(`<div class="v7-sr-only">${escapeHtml(`${lHead} ${lBody} ${rHead} ${rBody}`)}</div>`);
    linksSlot.innerHTML = linkHtml.join('');
  }

  function drawGutterShadow(pw, bh, y0) {
    const gw = Math.max(24, pw * 0.14);
    const gg = ctx.createLinearGradient(pw - gw, 0, pw + gw, 0);
    gg.addColorStop(0, 'rgba(38, 23, 12, 0)');
    gg.addColorStop(0.36, 'rgba(38, 23, 12, 0.09)');
    gg.addColorStop(0.50, 'rgba(28, 16, 8, 0.28)');
    gg.addColorStop(0.64, 'rgba(38, 23, 12, 0.09)');
    gg.addColorStop(1, 'rgba(38, 23, 12, 0)');
    ctx.fillStyle = gg;
    ctx.fillRect(pw - gw, y0, gw * 2, bh);
  }

  // Fore-edge-first flexible curved rolling cylinder book-leaf projection:
  // Forward turn p in [0..1] peels the right page (frontRightIdx) from its right fore-edge (u=1) toward the spine (u=0):
  // - Spine-side portion (u < uFold - wRoll) remains completely flat on the right page (theta = 0, z = 0)
  // - Rolling bend (u around uFold) curves smoothly 0 -> 90 -> 180 deg around a rounded 3D paper cylinder crest
  // - Peeled-over underside (backLeftIdx) sweeps leftward across the spread with continuous cylindrical gradient lighting
  //   (ZERO per-strip alpha overlap pinstripes!) and soft feathered cast shadows onto both underlying pages!
  function drawCurvedTurnFrame(cache, leftStaticIdx, rightStaticIdx, frontRightIdx, backLeftIdx, pRaw) {
    const { bw, bh, pw, ph } = cache;
    const y0 = ARCH_PAD_TOP;
    const p = clamp(pRaw, 0.001, 0.999);
    const curlBell = Math.sin(Math.PI * p);

    ctx.clearRect(0, 0, bw, bh + ARCH_PAD_TOP);

    // Integrate fore-edge-first rolling cylinder profile (xs[i], zs[i]) across M = 64 strips from spine (u=0) to fore-edge (u=1)
    const M = 64;
    const du = 1 / M;
    const wRoll = 0.175;
    const uFold = lerp(1 + wRoll * 0.45, -wRoll * 0.92, p);

    const xs = new Float32Array(M + 1);
    const zs = new Float32Array(M + 1);
    xs[0] = pw;
    zs[0] = 0;

    let maxX = pw;
    let crestIdx = M;
    let bendStartX = bw;
    for (let i = 0; i < M; i++) {
      const um = (i + 0.5) * du;
      const t = clamp((um - (uFold - wRoll)) / (2 * wRoll), 0, 1);
      if (t > 0.002 && xs[i] < bendStartX) bendStartX = xs[i];
      // Smooth C1 cosine bend from 0 deg (flat on right) -> 90 deg (cylinder crest) -> 180 deg (curled over leftward)
      const th = Math.PI * (0.5 - 0.5 * Math.cos(Math.PI * t));
      const nextX = xs[i] + Math.cos(th) * pw * du;
      const nextZ = zs[i] + Math.sin(th) * pw * du;
      xs[i + 1] = nextX;
      zs[i + 1] = nextZ;
      if (nextX >= xs[i]) {
        maxX = Math.max(maxX, nextX);
        crestIdx = i + 1;
      }
    }
    if (bendStartX > maxX) bendStartX = pw;
    const tipX = xs[M];
    const archScale = 0.25 * curlBell;

    function pageEdgeY(xCoord, zVal) {
      const xNorm = clamp(xCoord / Math.max(1, bw), 0, 1);
      const sideU = xNorm < 0.5 ? (xNorm / 0.5) : ((xNorm - 0.5) / 0.5);
      const topArch = Math.sin(Math.PI * sideU) * (perspectiveTaper ? bh * 0.016 : bh * 0.008);
      const spineDip = (1 - Math.abs(xNorm - 0.5) * 2) * (perspectiveTaper ? bh * 0.018 : bh * 0.008);
      const botArch = Math.sin(Math.PI * sideU) * (perspectiveTaper ? bh * 0.016 : bh * 0.008);

      const baseTop = y0 + spineDip * 0.6 - topArch;
      const baseBot = y0 + bh - botArch;
      const liftY = -zVal * archScale;
      const grow = (zVal / pw) * 0.028 * curlBell * ph;
      return {
        top: baseTop + liftY - grow * 0.45,
        bot: baseBot + liftY + grow * 0.55,
      };
    }

    const topYs = new Float32Array(M + 1);
    const botYs = new Float32Array(M + 1);
    for (let i = 0; i <= M; i++) {
      const ey = pageEdgeY(xs[i], zs[i]);
      topYs[i] = ey.top;
      botYs[i] = ey.bot;
    }

    // 1. Base underlying pages (left p.1 and newly exposed right p.4 to the right of maxX), strictly clipped to book silhouette!
    ctx.save();
    buildBookClipPath(ctx, 0, y0, bw, bh, perspectiveTaper);
    ctx.clip();

    const leftUnder = cache.staticSpreads[leftStaticIdx].left.canvas;
    const rightUnder = cache.staticSpreads[rightStaticIdx].right.canvas;
    ctx.drawImage(leftUnder, 0, y0, pw, ph);
    if (maxX < bw - 0.5) {
      // Only draw revealed p.4 to the right of the curl crest so text never double-prints under transparent static spreads
      const revX = Math.max(pw, maxX - 1);
      const srcRx = ((revX - pw) / pw) * rightUnder.width;
      const srcRw = Math.max(1, rightUnder.width - srcRx);
      ctx.drawImage(rightUnder, srcRx, 0, srcRw, rightUnder.height, revX, y0, bw - revX, ph);
    }

    // Pass A: Front face of turning right page (p.2: flat near spine -> rising smoothly into rounded cylinder crest at maxX)
    const frontTex = cache.staticSpreads[frontRightIdx].right.canvas;
    if (crestIdx > 0 && maxX > pw + 0.5) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(xs[0], topYs[0]);
      for (let i = 1; i <= crestIdx; i++) ctx.lineTo(xs[i], topYs[i]);
      for (let i = crestIdx; i >= 0; i--) ctx.lineTo(xs[i], botYs[i]);
      ctx.closePath();
      ctx.clip();

      const fTexW = frontTex.width;
      const fTexH = frontTex.height;
      for (let i = 0; i < crestIdx; i++) {
        const xA = xs[i];
        const xB = xs[i + 1];
        const dx = xB - xA;
        if (dx < 0.12) continue;
        const tMid = (topYs[i] + topYs[i + 1]) * 0.5;
        const bMid = (botYs[i] + botYs[i + 1]) * 0.5;
        const sx = i * du * fTexW;
        const sw = Math.max(1, du * fTexW);
        ctx.drawImage(frontTex, sx, 0, sw, fTexH, xA - 0.35, tMid, dx + 0.75, bMid - tMid);
      }

      // Single continuous rising-curve gradient before the 90-deg crest (ZERO per-strip overlap pinstripes!)
      if (maxX - bendStartX > 3) {
        const riseG = ctx.createLinearGradient(bendStartX, 0, maxX, 0);
        riseG.addColorStop(0, 'rgba(46, 27, 11, 0)');
        riseG.addColorStop(0.68, `rgba(46, 27, 11, ${(0.14 * curlBell).toFixed(3)})`);
        riseG.addColorStop(1, `rgba(46, 27, 11, ${(0.24 * curlBell).toFixed(3)})`);
        ctx.fillStyle = riseG;
        ctx.fillRect(bendStartX, y0 - ARCH_PAD_TOP, maxX - bendStartX + 2, bh + ARCH_PAD_TOP * 2);
      }
      ctx.restore();
    }

    drawGutterShadow(pw, bh, y0);

    // Pass B: Soft feathered cast shadows onto BOTH p.4 (right of maxX) and p.2/p.1 (left of curled-over tipX)!
    const shadowAlpha = 0.34 * curlBell;
    if (maxX < bw - 1.5 && shadowAlpha > 0.008) {
      const swR = Math.min(76, (bw - maxX) * 0.72 + 22);
      const sgR = ctx.createLinearGradient(maxX - 1, 0, maxX + swR, 0);
      sgR.addColorStop(0, `rgba(24, 14, 6, ${(shadowAlpha * 0.92).toFixed(3)})`);
      sgR.addColorStop(0.42, `rgba(24, 14, 6, ${(shadowAlpha * 0.36).toFixed(3)})`);
      sgR.addColorStop(1, 'rgba(24, 14, 6, 0)');
      ctx.fillStyle = sgR;
      ctx.fillRect(maxX - 1, y0, swR + 4, bh);
    }

    if (crestIdx < M && shadowAlpha > 0.008) {
      const swL = 34 + 34 * curlBell;
      const shRight = Math.min(maxX, tipX + 14);
      const sgL = ctx.createLinearGradient(tipX - swL, 0, shRight, 0);
      sgL.addColorStop(0, 'rgba(24, 14, 6, 0)');
      sgL.addColorStop(0.55, `rgba(24, 14, 6, ${(shadowAlpha * 0.34).toFixed(3)})`);
      sgL.addColorStop(1, `rgba(24, 14, 6, ${(shadowAlpha * 0.88).toFixed(3)})`);
      ctx.fillStyle = sgL;
      ctx.fillRect(tipX - swL, y0, (shRight - (tipX - swL)) + 2, bh);
    }
    ctx.restore();

    // Pass C: Peeled-over 3D curved reverse sheet (p.3, rolling from maxX crest leftward to tipX!)
    if (crestIdx < M && maxX - tipX > 0.8) {
      const backTex = cache.opaqueSpreads[backLeftIdx].left.canvas;
      const bTexW = backTex.width;
      const bTexH = backTex.height;

      ctx.save();
      // Outer cover safety bound so even near p=0.98 the landing sheet hugs the book's perspective left edge cleanly
      const topIn = perspectiveTaper ? bw * 0.044 * clamp(1 - curlBell * 0.6, 0, 1) : 0;
      ctx.beginPath();
      ctx.moveTo(topIn, 0);
      ctx.lineTo(bw, 0);
      ctx.lineTo(bw, bh + ARCH_PAD_TOP * 2);
      ctx.lineTo(0, bh + ARCH_PAD_TOP * 2);
      ctx.closePath();
      ctx.clip();

      ctx.beginPath();
      ctx.moveTo(xs[crestIdx], topYs[crestIdx]);
      for (let i = crestIdx + 1; i <= M; i++) ctx.lineTo(xs[i], topYs[i]);
      for (let i = M; i >= crestIdx; i--) ctx.lineTo(xs[i], botYs[i]);
      ctx.closePath();
      ctx.clip();

      for (let i = crestIdx; i < M; i++) {
        const xA = xs[i];
        const xB = xs[i + 1]; // xB < xA as sheet sweeps leftward
        const wStrip = xA - xB;
        if (wStrip < 0.12) continue;
        const tMid = (topYs[i] + topYs[i + 1]) * 0.5;
        const bMid = (botYs[i] + botYs[i + 1]) * 0.5;
        // u=1 (fore-edge) maps to left margin x=0 of p.3; u=0 (spine) maps to gutter x=pw of p.3
        const backU = 1 - (i + 1) * du;
        const sx = clamp(backU * bTexW, 0, bTexW - 1);
        const sw = Math.max(1, du * bTexW);
        ctx.drawImage(backTex, sx, 0, sw, bTexH, xB - 0.38, tMid, wStrip + 0.76, bMid - tMid);
      }

      // Continuous cylindrical shadow pass (pure warm umber RGB, varying alpha only — ZERO muddy grey, ZERO pinstripes!)
      const spanW = Math.max(4, maxX - tipX);
      const cylShade = ctx.createLinearGradient(tipX, 0, maxX, 0);
      cylShade.addColorStop(0, 'rgba(46, 27, 11, 0)');
      cylShade.addColorStop(0.36, `rgba(46, 27, 11, ${(0.03 * curlBell).toFixed(3)})`);
      cylShade.addColorStop(0.68, `rgba(46, 27, 11, ${(0.23 * curlBell).toFixed(3)})`);
      cylShade.addColorStop(0.88, 'rgba(46, 27, 11, 0)');
      cylShade.addColorStop(1, `rgba(46, 27, 11, ${(0.19 * curlBell).toFixed(3)})`);
      ctx.fillStyle = cylShade;
      ctx.fillRect(tipX - 2, 0, spanW + 4, bh + ARCH_PAD_TOP * 2);

      // Continuous warm ivory specular highlight right along the rounded 3D paper roll crest!
      const cylHighlight = ctx.createLinearGradient(tipX, 0, maxX, 0);
      cylHighlight.addColorStop(0, 'rgba(255, 252, 243, 0)');
      cylHighlight.addColorStop(0.72, 'rgba(255, 252, 243, 0)');
      cylHighlight.addColorStop(0.90, `rgba(255, 252, 243, ${(0.64 * curlBell).toFixed(3)})`);
      cylHighlight.addColorStop(1, `rgba(255, 252, 243, ${(0.14 * curlBell).toFixed(3)})`);
      ctx.fillStyle = cylHighlight;
      ctx.fillRect(tipX - 2, 0, spanW + 4, bh + ARCH_PAD_TOP * 2);
      ctx.restore();

      // Smooth hand-inked paper deckle contour along the curled top edge, leading fore-edge, and bottom curve
      ctx.save();
      ctx.strokeStyle = `rgba(86, 58, 34, ${(0.26 + 0.24 * curlBell).toFixed(3)})`;
      ctx.lineWidth = 1.15;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(xs[crestIdx], topYs[crestIdx]);
      for (let i = crestIdx + 1; i <= M; i++) ctx.lineTo(xs[i], topYs[i]);
      ctx.lineTo(xs[M], botYs[M]);
      for (let i = M - 1; i >= crestIdx; i--) ctx.lineTo(xs[i], botYs[i]);
      ctx.stroke();
      ctx.restore();
    }
  }

  function render() {
    if (signal?.aborted) return;
    const cache = ensureLayoutAndCache();
    ctx.setTransform(cache.dpr, 0, 0, cache.dpr, 0, 0);

    if (!curlState) {
      const k = clamp(getSpreadIdx(), 0, spreads.length - 1);
      const y0 = ARCH_PAD_TOP;
      ctx.clearRect(0, 0, cache.bw, cache.bh + ARCH_PAD_TOP);
      ctx.save();
      buildBookClipPath(ctx, 0, y0, cache.bw, cache.bh, perspectiveTaper);
      ctx.clip();
      ctx.drawImage(cache.staticSpreads[k].left.canvas, 0, y0, cache.pw, cache.ph);
      ctx.drawImage(cache.staticSpreads[k].right.canvas, cache.pw, y0, cache.pw, cache.ph);
      drawGutterShadow(cache.pw, cache.bh, y0);
      ctx.restore();
      return;
    }

    const { dir, fromIdx, toIdx, progress } = curlState;
    if (dir > 0) {
      drawCurvedTurnFrame(cache, fromIdx, toIdx, fromIdx, toIdx, progress);
    } else {
      // Turning backward (left page lifting back over onto right page) = forward geometry played from 1 -> 0!
      drawCurvedTurnFrame(cache, toIdx, fromIdx, toIdx, fromIdx, 1 - progress);
    }
  }

  function stopAnim() {
    if (animId) {
      cancelAnimationFrame(animId);
      animId = 0;
    }
  }

  function runCurlTween(startP, endP, durationMs, onComplete) {
    stopAnim();
    busy = true;
    linksSlot.style.pointerEvents = 'none';
    const t0 = performance.now();

    function step(now) {
      animId = 0;
      if (signal?.aborted) return;
      const raw = clamp((now - t0) / Math.max(1, durationMs), 0, 1);
      // Smooth damped ease-out cubic
      const ease = 1 - Math.pow(1 - raw, 2.8);
      if (curlState) {
        curlState.progress = lerp(startP, endP, ease);
      }
      render();
      if (raw < 1) {
        animId = requestAnimationFrame(step);
      } else {
        busy = false;
        linksSlot.style.pointerEvents = '';
        onComplete();
      }
    }
    animId = requestAnimationFrame(step);
  }

  function animateTurn(dir, fromProgress = null) {
    if (busy) return;
    const k = getSpreadIdx();
    const target = k + dir;
    if (target < 0 || target >= spreads.length) return;

    if (reducedMotion) {
      sfx.playPageTurn();
      curlState = null;
      setSpreadIdx(target);
      syncRestingDom();
      render();
      if (onSpreadChange) onSpreadChange(target);
      return;
    }

    const startP = fromProgress !== null ? fromProgress : 0.01;
    curlState = { dir, fromIdx: k, toIdx: target, progress: startP };
    sfx.playPageTurn();

    const dist = Math.max(0.15, 1 - startP);
    runCurlTween(startP, 1.0, Math.round(440 * dist), () => {
      curlState = null;
      setSpreadIdx(target);
      syncRestingDom();
      render();
      if (onSpreadChange) onSpreadChange(target);
    });
  }

  function springBack() {
    if (!curlState) return;
    const startP = curlState.progress;
    runCurlTween(startP, 0.001, Math.round(310 * Math.max(0.25, startP)), () => {
      curlState = null;
      syncRestingDom();
      render();
    });
  }

  function settleDrag(e, isCancel = false) {
    if (!dragCtx) return;
    if (e?.pointerId !== undefined && dragCtx.pointerId !== undefined && e.pointerId !== dragCtx.pointerId) {
      return;
    }
    const snap = dragCtx;
    dragCtx = null;
    if (snap.pointerId !== undefined) {
      try { stageEl.releasePointerCapture(snap.pointerId); } catch {}
    }

    if (!snap.moved) {
      curlState = null;
      if (!isCancel && snap.fromButton) {
        animateTurn(snap.dir);
      } else {
        render();
      }
      return;
    }

    const p = curlState?.progress || 0;
    const commit = isCancel ? p >= 0.46 : p >= 0.24;
    if (commit) {
      animateTurn(snap.dir, p);
    } else {
      springBack();
    }
  }

  stageEl.addEventListener('pointerdown', (e) => {
    if (busy || reducedMotion) return;
    if (e.target.closest('a')) return;
    const btn = e.target.closest('[data-curl-dir]');
    const rect = stageEl.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const isTouch = e.pointerType === 'touch';

    let dir = 0;
    if (btn) {
      if (btn.disabled) return;
      dir = Number(btn.dataset.curlDir);
    } else if (relX > (isTouch ? 0.52 : 0.68) && getSpreadIdx() < spreads.length - 1) {
      dir = 1;
    } else if (relX < (isTouch ? 0.48 : 0.32) && getSpreadIdx() > 0) {
      dir = -1;
    }
    if (!dir) return;

    try { stageEl.setPointerCapture(e.pointerId); } catch {}
    dragCtx = {
      pointerId: e.pointerId,
      dir,
      startX: e.clientX,
      width: Math.max(180, rect.width),
      moved: false,
      fromButton: Boolean(btn),
    };
  }, { signal });

  window.addEventListener('pointermove', (e) => {
    if (!dragCtx || busy) return;
    if (e.pointerId !== undefined && dragCtx.pointerId !== undefined && e.pointerId !== dragCtx.pointerId) return;
    const dx = e.clientX - dragCtx.startX;
    if (Math.abs(dx) < 5 && !dragCtx.moved) return;

    const k = getSpreadIdx();
    const target = k + dragCtx.dir;
    if (target < 0 || target >= spreads.length) {
      dragCtx = null;
      return;
    }
    dragCtx.moved = true;
    const span = dragCtx.width * 0.62;
    const rawP = dragCtx.dir > 0 ? -dx / span : dx / span;
    curlState = {
      dir: dragCtx.dir,
      fromIdx: k,
      toIdx: target,
      progress: clamp(rawP, 0.02, 0.98),
    };
    render();
  }, { signal });

  window.addEventListener('pointerup', (e) => settleDrag(e, false), { signal });
  window.addEventListener('pointercancel', (e) => settleDrag(e, true), { signal });
  stageEl.addEventListener('lostpointercapture', (e) => settleDrag(e, true), { signal });

  stageEl.querySelectorAll('[data-curl-dir]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      if (e.detail === 0 || reducedMotion) {
        animateTurn(Number(btn.dataset.curlDir));
      }
    }, { signal });
  });

  const onResize = () => {
    invalidateCache();
    syncRestingDom();
    render();
  };
  window.addEventListener('resize', onResize, { signal });
  signal?.addEventListener('abort', stopAnim);

  syncRestingDom();
  render();

  return { animateTurn, refresh: onResize };
}
