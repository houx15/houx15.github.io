// High-DPI 2D Canvas Flexible Book Page-Curl & Letterpress Typesetting Engine
// - True curved cylindrical/elastica paper bend (arch crest, curved foreshortening, specular paper highlight,
//   deep roll crease shadow, and soft feathered cast shadows onto both underlying pages — never a flat skewed parallelogram)
// - Clipped strictly to the open book's perspective page silhouette so text never bleeds or peeks outside the book
// - Classic small-scale book letterpress typography in warm iron-gall sepia ink with synchronized accessible <a> & dog-ear buttons

import { escapeHtml } from '../lab-common.js';
import { computeBookPageMetrics, wrapTextLines } from './text-layout.js';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function drawPaperTexture(g, w, h, side, { transparentBase = false, ruled = false } = {}) {
  g.clearRect(0, 0, w, h);
  if (!transparentBase) {
    const bg = g.createLinearGradient(0, 0, w, 0);
    if (side === 'left') {
      bg.addColorStop(0, '#eadbc0');
      bg.addColorStop(0.14, '#f5ecda');
      bg.addColorStop(0.86, '#f7f0df');
      bg.addColorStop(1, '#e4d5b9');
    } else {
      bg.addColorStop(0, '#e4d5b9');
      bg.addColorStop(0.14, '#f7f0df');
      bg.addColorStop(0.86, '#f5ecda');
      bg.addColorStop(1, '#eadbc0');
    }
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    // Subtle warm cotton fiber mottling
    const wash = g.createRadialGradient(w * 0.45, h * 0.35, 10, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    wash.addColorStop(0, 'rgba(255, 252, 244, 0.24)');
    wash.addColorStop(1, 'rgba(166, 134, 92, 0.08)');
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

export { computeBookPageMetrics };

function paginateSingleNoteStream(ctx, pg, metrics, langKey) {
  const rows = [];
  const kicker = (pg?.kicker ? pg.kicker[langKey] : (pg?.date || '')).trim();
  const heading = ((pg?.heading || pg?.title)?.[langKey] || '').trim();
  const sub = (pg?.sub?.[langKey] || '').trim();
  const body = (pg?.body?.[langKey] || '').trim();
  const blocks = Array.isArray(pg?.blocks?.[langKey]) ? pg.blocks[langKey] : null;
  const srcLinks = Array.isArray(pg?.sourceLinks?.[langKey]) ? pg.sourceLinks[langKey] : [];

  if (kicker) {
    ctx.font = metrics.kickerFont;
    const kLines = wrapTextLines(ctx, kicker.toUpperCase(), metrics.textW);
    kLines.forEach((kl, idx) => {
      rows.push({
        type: 'kicker',
        text: kl,
        advance: metrics.kickerLh,
        afterGap: idx === kLines.length - 1 ? 6 : 0,
        keepWithNext: true,
      });
    });
  }

  if (heading) {
    ctx.font = metrics.titleFont;
    const hLines = wrapTextLines(ctx, heading, metrics.textW);
    hLines.forEach((hl) => {
      rows.push({
        type: 'heading',
        text: hl,
        advance: metrics.titleLh,
        afterGap: 0,
        keepWithNext: true,
      });
    });
    rows.push({
      type: 'rule',
      text: '',
      advance: 7,
      afterGap: 5,
      keepWithNext: true,
    });
  }

  if (sub) {
    ctx.font = metrics.subFont;
    const sLines = wrapTextLines(ctx, sub, metrics.textW);
    sLines.forEach((sl, idx) => {
      rows.push({
        type: 'sub',
        text: sl,
        advance: metrics.subLh,
        afterGap: idx === sLines.length - 1 ? 4 : 0,
        keepWithNext: false,
      });
    });
  }

  if (blocks && blocks.length > 0) {
    blocks.forEach((blk, bIdx) => {
      if (!blk) return;
      if (blk.kind === 'h2' || blk.kind === 'h3') {
        const isH2 = blk.kind === 'h2';
        if (rows.length > 0 && rows[rows.length - 1].type !== 'rule') {
          rows[rows.length - 1].afterGap = Math.max(
            rows[rows.length - 1].afterGap || 0,
            Math.round(metrics.bodySize * (isH2 ? 0.44 : 0.34))
          );
        }
        ctx.font = isH2 ? metrics.h2Font : metrics.h3Font;
        const lh = isH2 ? metrics.h2Lh : metrics.h3Lh;
        const hLines = wrapTextLines(ctx, blk.text, metrics.textW);
        hLines.forEach((hl, lIdx) => {
          rows.push({
            type: blk.kind,
            text: hl,
            advance: lh,
            afterGap: lIdx === hLines.length - 1 ? Math.round(metrics.bodySize * 0.16) : 0,
            keepWithNext: true,
          });
        });
      } else if (blk.kind === 'ul' || blk.kind === 'ol') {
        ctx.font = metrics.bodyFont;
        const indent = metrics.listIndent;
        const startNum = Number(blk.start) || 1;
        const items = Array.isArray(blk.items) ? blk.items : [];
        items.forEach((itemText, itemIdx) => {
          const iLines = wrapTextLines(ctx, itemText, Math.max(60, metrics.textW - indent));
          const marker = blk.kind === 'ol' ? `${startNum + itemIdx}.` : '•';
          iLines.forEach((il, lIdx) => {
            const isLastOfList = itemIdx === items.length - 1 && lIdx === iLines.length - 1;
            const isLastOfItem = lIdx === iLines.length - 1;
            rows.push({
              type: 'listItem',
              listKind: blk.kind,
              marker: lIdx === 0 ? marker : '',
              indent,
              text: il,
              advance: metrics.bodyLh,
              afterGap: isLastOfList
                ? Math.round(metrics.bodySize * 0.28)
                : (isLastOfItem ? Math.round(metrics.bodySize * 0.08) : 0),
              keepWithNext: false,
            });
          });
        });
      } else if (blk.kind === 'p' || blk.kind === 'blockquote') {
        const isQuote = blk.kind === 'blockquote';
        ctx.font = isQuote ? metrics.quoteFont : metrics.bodyFont;
        const indent = isQuote ? Math.round(metrics.bodySize * 0.85) : 0;
        const pLines = wrapTextLines(ctx, blk.text, Math.max(60, metrics.textW - indent));
        pLines.forEach((bl, lIdx) => {
          const isLastLine = lIdx === pLines.length - 1;
          rows.push({
            type: isQuote ? 'blockquote' : 'body',
            indent,
            text: bl,
            advance: metrics.bodyLh,
            afterGap: isLastLine && !(bIdx === 0 && srcLinks.length > 0)
              ? Math.round(metrics.bodySize * 0.24)
              : 0,
            keepWithNext: false,
          });
        });
      }
      if (bIdx === 0 && srcLinks.length > 0) {
        rows.push({
          type: 'sourceLinks',
          links: srcLinks,
          advance: metrics.sourceLinksRowH,
          afterGap: Math.round(metrics.bodySize * 0.28),
          keepWithNext: false,
        });
      }
    });
  } else if (body) {
    ctx.font = metrics.bodyFont;
    const paras = body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    paras.forEach((para, pIdx) => {
      const pLines = wrapTextLines(ctx, para, metrics.textW);
      pLines.forEach((bl) => {
        rows.push({
          type: 'body',
          text: bl,
          advance: metrics.bodyLh,
          afterGap: 0,
          keepWithNext: false,
        });
      });
      if (pIdx === 0 && srcLinks.length > 0) {
        rows.push({
          type: 'sourceLinks',
          links: srcLinks,
          advance: metrics.sourceLinksRowH,
          afterGap: 4,
          keepWithNext: false,
        });
      }
    });
  } else if (srcLinks.length > 0) {
    rows.push({
      type: 'sourceLinks',
      links: srcLinks,
      advance: metrics.sourceLinksRowH,
      afterGap: 4,
      keepWithNext: false,
    });
  }

  if (rows.length === 0) {
    return [{
      headingText: heading,
      rows: [],
      url: pg?.url || null,
    }];
  }

  const measureRowsEndY = (startIdx, endExclusive) => {
    let y = metrics.padTop;
    for (let i = startIdx; i < endExclusive; i++) {
      y += rows[i].advance;
      if (i < endExclusive - 1) y += rows[i].afterGap;
    }
    return y;
  };

  const pages = [];
  let cursor = 0;
  const hasUrl = Boolean(pg?.url);

  while (cursor < rows.length) {
    const remEndY = measureRowsEndY(cursor, rows.length);
    const finalLimit = hasUrl ? metrics.maxBottomWithUrl : metrics.maxBottomNoUrl;
    if (remEndY <= finalLimit + 0.5) {
      pages.push({
        headingText: heading,
        rows: rows.slice(cursor),
        url: pg?.url || null,
      });
      cursor = rows.length;
      break;
    }

    let end = cursor;
    let curY = metrics.padTop;
    while (end < rows.length) {
      const nextBaseline = curY + rows[end].advance;
      if (end > cursor && nextBaseline > metrics.maxBottomNoUrl + 0.5) {
        break;
      }
      curY = nextBaseline + rows[end].afterGap;
      end++;
      if (end === cursor + 1 && nextBaseline > metrics.maxBottomNoUrl + 0.5) {
        break;
      }
    }

    // If all remaining text rows fit in maxBottomNoUrl while the colophon link did not fit in maxBottomWithUrl,
    // pull back one closing line so "查阅全文" never stands alone on an empty page without closing text above it.
    if (end >= rows.length && hasUrl && end - cursor >= 2) {
      let pullEnd = end - 1;
      while (pullEnd > cursor + 1 && rows[pullEnd - 1].keepWithNext) {
        pullEnd--;
      }
      if (!rows.slice(cursor, pullEnd).every((r) => r.keepWithNext)) {
        end = pullEnd;
      }
    }

    // Never strand a header/rule/subheading at the bottom of a page without at least one following content row
    let trimmedEnd = end;
    while (trimmedEnd > cursor + 1 && rows[trimmedEnd - 1].keepWithNext) {
      trimmedEnd--;
    }
    if (!rows.slice(cursor, trimmedEnd).every((r) => r.keepWithNext)) {
      end = trimmedEnd;
    }

    pages.push({
      headingText: heading,
      rows: rows.slice(cursor, end),
      url: null,
    });
    cursor = end;

    if (cursor >= rows.length && hasUrl) {
      pages.push({
        headingText: heading,
        rows: [],
        url: pg.url,
      });
    }
  }

  return pages;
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

  // Use the exact same shared metrics object used during pagination
  const m = computeBookPageMetrics(pw, ph, side, perspectiveTaper);
  let curY = m.padTop;
  const linkRects = [];
  const drawnLines = [];

  const rows = Array.isArray(pageSpec?.rows) ? pageSpec.rows : [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.type === 'kicker') {
      g.font = m.kickerFont;
      g.fillStyle = '#7b2916';
      curY += row.advance;
      g.fillText(row.text, m.padLeft, curY);
      drawnLines.push({
        type: 'kicker',
        text: row.text,
        width: g.measureText(row.text).width,
        maxWidth: m.textW,
        xStart: m.padLeft,
        xEnd: m.padLeft + g.measureText(row.text).width,
        pageWidth: pw,
      });
    } else if (row.type === 'heading') {
      g.font = m.titleFont;
      g.fillStyle = '#281a11';
      curY += row.advance;
      g.fillText(row.text, m.padLeft, curY);
      drawnLines.push({
        type: 'heading',
        text: row.text,
        width: g.measureText(row.text).width,
        maxWidth: m.textW,
        xStart: m.padLeft,
        xEnd: m.padLeft + g.measureText(row.text).width,
        pageWidth: pw,
      });
    } else if (row.type === 'rule') {
      curY += row.advance;
      g.strokeStyle = 'rgba(84, 56, 34, 0.34)';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(m.padLeft, curY);
      g.lineTo(m.padLeft + Math.min(44, m.textW * 0.35), curY);
      g.stroke();
    } else if (row.type === 'sub') {
      g.font = m.subFont;
      g.fillStyle = '#5a4332';
      curY += row.advance;
      g.fillText(row.text, m.padLeft, curY);
      drawnLines.push({
        type: 'sub',
        text: row.text,
        width: g.measureText(row.text).width,
        maxWidth: m.textW,
        xStart: m.padLeft,
        xEnd: m.padLeft + g.measureText(row.text).width,
        pageWidth: pw,
      });
    } else if (row.type === 'h2' || row.type === 'h3') {
      g.font = row.type === 'h2' ? m.h2Font : m.h3Font;
      g.fillStyle = '#24160d';
      curY += row.advance;
      const w = g.measureText(row.text).width;
      g.fillText(row.text, m.padLeft, curY);
      drawnLines.push({
        type: row.type,
        text: row.text,
        width: w,
        maxWidth: m.textW,
        xStart: m.padLeft,
        xEnd: m.padLeft + w,
        pageWidth: pw,
      });
    } else if (row.type === 'blockquote') {
      g.font = m.quoteFont;
      g.fillStyle = '#473222';
      curY += row.advance;
      const x0 = m.padLeft + (row.indent || 0);
      g.save();
      g.strokeStyle = 'rgba(104, 73, 47, 0.42)';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(m.padLeft + 2, curY - m.bodySize * 0.78);
      g.lineTo(m.padLeft + 2, curY + m.bodySize * 0.22);
      g.stroke();
      g.restore();
      const w = g.measureText(row.text).width;
      g.fillText(row.text, x0, curY);
      drawnLines.push({
        type: 'blockquote',
        text: row.text,
        width: w,
        maxWidth: m.textW - (row.indent || 0),
        xStart: x0,
        xEnd: x0 + w,
        pageWidth: pw,
      });
    } else if (row.type === 'listItem') {
      curY += row.advance;
      const indent = row.indent || m.listIndent;
      const x0 = m.padLeft + indent;
      if (row.marker) {
        if (row.listKind === 'ol') {
          g.font = `600 ${m.bodySize}px "Newsreader", Georgia, "Songti SC", serif`;
          g.fillStyle = '#5a3921';
          g.fillText(row.marker, m.padLeft, curY);
        } else {
          const dotX = m.padLeft + m.dotRadius + 2;
          const dotY = curY - m.bodySize * 0.34;
          g.save();
          g.fillStyle = '#4d2f1c';
          g.beginPath();
          g.arc(dotX, dotY, m.dotRadius, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = 'rgba(123, 41, 22, 0.22)';
          g.beginPath();
          g.arc(dotX + 0.3, dotY + 0.3, m.dotRadius * 0.72, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
      }
      g.font = m.bodyFont;
      g.fillStyle = '#312015';
      const w = g.measureText(row.text).width;
      g.fillText(row.text, x0, curY);
      drawnLines.push({
        type: 'listItem',
        listKind: row.listKind,
        marker: row.marker || '',
        hasDot: row.listKind === 'ul' && Boolean(row.marker),
        text: row.listKind === 'ol' && row.marker ? `${row.marker} ${row.text}` : row.text,
        rawText: row.text,
        width: w,
        maxWidth: m.textW - indent,
        xStart: x0,
        xEnd: x0 + w,
        pageWidth: pw,
      });
    } else if (row.type === 'body') {
      g.font = m.bodyFont;
      g.fillStyle = '#312015';
      curY += row.advance;
      g.fillText(row.text, m.padLeft, curY);
      drawnLines.push({
        type: 'body',
        text: row.text,
        width: g.measureText(row.text).width,
        maxWidth: m.textW,
        xStart: m.padLeft,
        xEnd: m.padLeft + g.measureText(row.text).width,
        pageWidth: pw,
      });
    } else if (row.type === 'sourceLinks' && Array.isArray(row.links) && row.links.length > 0) {
      curY += row.advance;
      let runX = m.padLeft;
      const lineLabels = [];
      row.links.forEach((lk, lkIdx) => {
        if (lkIdx > 0) {
          g.font = m.bodyFont;
          g.fillStyle = '#654d3b';
          const sep = '·';
          const sepW = g.measureText(sep).width;
          g.fillText(sep, runX, curY);
          runX += sepW + 12;
        }
        g.font = m.linkFont;
        g.fillStyle = '#1b4a56';
        const lw = g.measureText(lk.label).width;
        g.fillText(lk.label, runX, curY);
        g.strokeStyle = 'rgba(27, 74, 86, 0.48)';
        g.lineWidth = 0.85;
        g.beginPath();
        g.moveTo(runX, curY + 2);
        g.lineTo(runX + lw, curY + 2);
        g.stroke();

        const hitW = Math.max(44, lw + 8);
        const hitX = Math.max(0, runX - (hitW - lw) * 0.5);
        linkRects.push({
          url: lk.url,
          label: lk.label,
          external: /^https?:\/\//i.test(lk.url),
          x: hitX,
          y: Math.max(0, curY - 29),
          w: hitW,
          h: 44,
        });
        lineLabels.push(lk.label);
        runX = Math.max(runX + lw + 12, hitX + hitW + 8);
      });
      const totalSpanW = Math.max(0, runX - 12 - m.padLeft);
      drawnLines.push({
        type: 'sourceLinks',
        text: lineLabels.join(' · '),
        width: Math.min(m.textW, totalSpanW),
        maxWidth: m.textW,
        xStart: m.padLeft,
        xEnd: m.padLeft + Math.min(m.textW, totalSpanW),
        pageWidth: pw,
      });
    }
    if (i < rows.length - 1) {
      curY += row.afterGap || 0;
    }
  }

  const maxBodyBottom = pageSpec?.url ? m.maxBottomWithUrl : m.maxBottomNoUrl;
  const freeLines = Math.max(0, (maxBodyBottom - curY) / m.bodyLh);
  let colophonAirPx = null;

  // Printed colophon reference (backed by accessible DOM <a> >= 44x44px when resting, with >= 1 full line of air above it)
  if (pageSpec?.url) {
    const lbl = linkLabel || (isZh ? '查阅全文' : 'Read full note');
    g.font = m.linkFont;
    g.fillStyle = '#1b4a56';
    const ly = Math.min(m.colophonBottomLimit, curY + m.colophonStep);
    if (rows.length > 0) {
      const lastTextBottomY = curY + m.bodySize * 0.24;
      const colophonTopY = ly - m.linkFontSz * 0.82;
      colophonAirPx = colophonTopY - lastTextBottomY;
    }
    const lw = Math.min(m.textW, g.measureText(lbl).width);
    g.fillText(lbl, m.padLeft, ly);
    g.strokeStyle = 'rgba(27, 74, 86, 0.45)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(m.padLeft, ly + 2);
    g.lineTo(m.padLeft + lw, ly + 2);
    g.stroke();
    linkRects.push({
      url: pageSpec.url,
      label: lbl.replace(/\s*→$/, ''),
      isColophon: true,
      external: /^https?:\/\//i.test(pageSpec.url),
      x: m.padLeft - 6,
      y: Math.max(0, ly - 28),
      w: Math.max(44, lw + 16),
      h: 44,
    });
  }

  // Centered italic book folio
  if (folio) {
    g.font = m.folioFont;
    g.fillStyle = '#654d3b';
    const fw = g.measureText(folio).width;
    g.fillText(folio, (pw - fw) * 0.5, ph - m.padBot + 10);
  }

  // Quiet hand-inked sepia turn arrow in outer bottom margin when turnable (zero gesture words!)
  if (canTurn) {
    const arrowLen = 13;
    const headLen = 4.0;
    const ay = ph - m.padBot + 6.5;
    g.save();
    g.strokeStyle = '#563e2c';
    g.lineWidth = 1.45;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    if (side === 'right') {
      const x1 = pw - m.padRight;
      const x0 = x1 - arrowLen;
      g.moveTo(x0, ay);
      g.lineTo(x1, ay);
      g.moveTo(x1 - headLen, ay - headLen * 0.82);
      g.lineTo(x1, ay);
      g.lineTo(x1 - headLen, ay + headLen * 0.82);
    } else {
      const x0 = m.padLeft;
      const x1 = x0 + arrowLen;
      g.moveTo(x1, ay);
      g.lineTo(x0, ay);
      g.moveTo(x0 + headLen, ay - headLen * 0.82);
      g.lineTo(x0, ay);
      g.lineTo(x0 + headLen, ay + headLen * 0.82);
    }
    g.stroke();
    g.restore();
  }

  return { canvas: c, linkRects, drawnLines, metrics: m, freeLines, colophonAirPx };
}

function buildBookClipPath(ctx, x0, y0, bw, bh, perspectiveTaper) {
  const halfW = bw * 0.5;
  const spX = x0 + halfW;
  const topIn = perspectiveTaper ? bw * 0.046 : 0;
  const topSpineDip = perspectiveTaper ? bh * 0.048 : bh * 0.012;
  const outerDip = perspectiveTaper ? bh * 0.012 : bh * 0.005;
  const archRise = perspectiveTaper ? bh * 0.016 : bh * 0.008;

  ctx.beginPath();
  ctx.moveTo(x0 + topIn, y0 + outerDip);
  ctx.quadraticCurveTo(x0 + halfW * 0.52, y0 - archRise, spX, y0 + topSpineDip);
  ctx.quadraticCurveTo(spX + halfW * 0.48, y0 - archRise, x0 + bw - topIn, y0 + outerDip);
  ctx.lineTo(x0 + bw, y0 + bh - outerDip * 0.6);
  ctx.quadraticCurveTo(spX + halfW * 0.48, y0 + bh - archRise * 1.1, spX, y0 + bh);
  ctx.quadraticCurveTo(x0 + halfW * 0.52, y0 + bh - archRise * 1.1, x0, y0 + bh - outerDip * 0.6);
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
        <button type="button" class="v7-dogear-hit is-left" data-curl-dir="-1" aria-label="${isZh ? '上一页' : 'Previous page'}">
          <span class="v7-sr-only">${isZh ? '上一页' : 'Previous page'}</span>
        </button>
        <button type="button" class="v7-dogear-hit is-right" data-curl-dir="1" aria-label="${isZh ? '下一页' : 'Next page'}">
          <span class="v7-sr-only">${isZh ? '下一页' : 'Next page'}</span>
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

  // Generous headroom above and below the book block so the diagonal 3D corner arch never clips
  const ARCH_PAD_TOP = 112;
  const ARCH_PAD_BOT = 28;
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
    const ch = bh + ARCH_PAD_TOP + ARCH_PAD_BOT;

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
      const fmtFolio = (n) => (isZh ? `${n}` : `p. ${n}`);

      // Single shared metrics function called by both pagination and offscreen drawing:
      // textW, padTop, padBot, and every font size/line-height are identical between pagination and rendering!
      const mCanvas = document.createElement('canvas');
      const mg = mCanvas.getContext('2d');
      const sharedMetrics = computeBookPageMetrics(pw, ph, 'left', perspectiveTaper);

      const rawPages = [];
      const langKey = isZh ? 'zh' : 'en';
      for (const sp of spreads) {
        for (const candidate of [sp.left, sp.right]) {
          if (!candidate) continue;
          const hasContent = Boolean(
            (candidate.kicker?.[langKey] || candidate.date || '').trim()
            || ((candidate.heading || candidate.title)?.[langKey] || '').trim()
            || (candidate.sub?.[langKey] || '').trim()
            || (Array.isArray(candidate.blocks?.[langKey]) && candidate.blocks[langKey].length > 0)
            || (candidate.body?.[langKey] || '').trim()
            || (Array.isArray(candidate.sourceLinks?.[langKey]) && candidate.sourceLinks[langKey].length > 0)
            || candidate.url
          );
          if (hasContent) rawPages.push(candidate);
        }
      }

      const reflowedPages = [];
      for (const pg of rawPages) {
        reflowedPages.push(...paginateSingleNoteStream(mg, pg, sharedMetrics, langKey));
      }

      const contentPageCount = reflowedPages.length;
      if (reflowedPages.length % 2 === 1) {
        reflowedPages.push({ headingText: '', rows: [], url: null, _isBlankEndpaper: true });
      }
      const effectiveSpreads = [];
      for (let i = 0; i < reflowedPages.length; i += 2) {
        effectiveSpreads.push({ left: reflowedPages[i], right: reflowedPages[i + 1] });
      }

      const staticSpreads = effectiveSpreads.map((sp, idx) => ({
        left: renderBookPageOffscreen(sp.left, {
          pw, ph, dpr, side: 'left', folio: sp.left?._isBlankEndpaper ? '' : fmtFolio(idx * 2 + 1), isZh, linkLabel,
          canTurn: idx > 0, transparentBase: transparentStatic, ruled, perspectiveTaper,
        }),
        right: renderBookPageOffscreen(sp.right, {
          pw, ph, dpr, side: 'right', folio: sp.right?._isBlankEndpaper ? '' : fmtFolio(idx * 2 + 2), isZh, linkLabel,
          canTurn: idx < effectiveSpreads.length - 1, transparentBase: transparentStatic, ruled, perspectiveTaper,
        }),
      }));
      const renderedLeaves = [];
      staticSpreads.forEach((sp) => {
        renderedLeaves.push(sp.left);
        renderedLeaves.push(sp.right);
      });
      let maxNonFinalFree = 0;
      for (let li = 0; li < contentPageCount - 1; li++) {
        if (renderedLeaves[li].freeLines > maxNonFinalFree) {
          maxNonFinalFree = renderedLeaves[li].freeLines;
        }
      }
      stageEl.dataset.contentPages = String(contentPageCount);
      stageEl.dataset.nonFinalMaxFreeLines = maxNonFinalFree.toFixed(2);
      stageEl.__v7BookInspection = {
        bw,
        bh,
        pw,
        ph,
        contentPageCount,
        spreadCount: effectiveSpreads.length,
        pages: renderedLeaves.slice(0, contentPageCount).map((leaf, pIdx) => ({
          pageNumber: pIdx + 1,
          side: pIdx % 2 === 0 ? 'left' : 'right',
          textW: leaf.metrics.textW,
          padLeft: leaf.metrics.padLeft,
          padRight: leaf.metrics.padRight,
          pageWidth: pw,
          bodyLh: leaf.metrics.bodyLh,
          colophonAirPx: leaf.colophonAirPx,
          drawnLines: leaf.drawnLines,
          links: leaf.linkRects,
        })),
      };
      const opaqueSpreads = effectiveSpreads.map((sp, idx) => ({
        left: renderBookPageOffscreen(sp.left, {
          pw, ph, dpr, side: 'left', folio: sp.left?._isBlankEndpaper ? '' : fmtFolio(idx * 2 + 1), isZh, linkLabel,
          canTurn: false, transparentBase: false, ruled, perspectiveTaper,
        }),
        right: renderBookPageOffscreen(sp.right, {
          pw, ph, dpr, side: 'right', folio: sp.right?._isBlankEndpaper ? '' : fmtFolio(idx * 2 + 2), isZh, linkLabel,
          canTurn: false, transparentBase: false, ruled, perspectiveTaper,
        }),
      }));
      pageCache = { bw, bh, pw, ph, dpr, effectiveSpreads, staticSpreads, opaqueSpreads };
    }
    return pageCache;
  }

  function syncRestingDom() {
    const cache = ensureLayoutAndCache();
    const eff = cache.effectiveSpreads;
    const k = clamp(getSpreadIdx(), 0, eff.length - 1);
    if (k !== getSpreadIdx()) setSpreadIdx(k);
    const cur = cache.staticSpreads[k];
    const sp = eff[k];

    folioLeftEl.textContent = isZh ? `第 ${k * 2 + 1} 页` : `p. ${k * 2 + 1}`;
    folioRightEl.textContent = isZh ? `第 ${k * 2 + 2} 页` : `p. ${k * 2 + 2}`;
    const prevDisabled = k <= 0;
    const nextDisabled = k >= eff.length - 1;
    const activeEl = document.activeElement;
    if (nextDisabled && activeEl === btnNext && !prevDisabled) {
      btnPrev.disabled = false;
      btnPrev.focus({ preventScroll: true });
    } else if (prevDisabled && activeEl === btnPrev && !nextDisabled) {
      btnNext.disabled = false;
      btnNext.focus({ preventScroll: true });
    }
    btnPrev.disabled = prevDisabled;
    btnNext.disabled = nextDisabled;

    // Expose accessible sr-only headings/text + clickable positioned links (both sourceLinks and colophon link)
    const lText = cur.left.drawnLines.map((l) => l.text).join(' ');
    const rText = cur.right.drawnLines.map((l) => l.text).join(' ');
    const lHead = sp.left?.headingText || (isZh ? '左页' : 'Left page');
    const rHead = sp.right?.headingText || (isZh ? '右页' : 'Right page');

    const linkHtml = [];
    for (const lr of (cur.left.linkRects || [])) {
      const extAttr = lr.external ? ' target="_blank" rel="noopener"' : '';
      linkHtml.push(`<a class="v7-ink-link v7-canvas-book-link" href="${escapeHtml(lr.url)}"${extAttr} style="left:${lr.x.toFixed(1)}px;top:${lr.y.toFixed(1)}px;width:${lr.w.toFixed(1)}px;height:${lr.h.toFixed(1)}px" aria-label="${escapeHtml(`${lHead}: ${lr.label}`)}"><span class="v7-sr-only">${escapeHtml(lr.label)}</span></a>`);
    }
    for (const rr of (cur.right.linkRects || [])) {
      const extAttr = rr.external ? ' target="_blank" rel="noopener"' : '';
      linkHtml.push(`<a class="v7-ink-link v7-canvas-book-link" href="${escapeHtml(rr.url)}"${extAttr} style="left:${(cache.pw + rr.x).toFixed(1)}px;top:${rr.y.toFixed(1)}px;width:${rr.w.toFixed(1)}px;height:${rr.h.toFixed(1)}px" aria-label="${escapeHtml(`${rHead}: ${rr.label}`)}"><span class="v7-sr-only">${escapeHtml(rr.label)}</span></a>`);
    }
    linkHtml.push(`<div class="v7-sr-only">${escapeHtml(`${lText} ${rText}`.trim())}</div>`);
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

  // Affine textured triangle renderer with full 0.9px X & Y overlap padding (zero subpixel mesh seams!)
  function drawBookTri(img, u0, v0, u1, v1, u2, v2, x0, y0, x1, y1, x2, y2) {
    const du1 = u1 - u0;
    const dv1 = v1 - v0;
    const du2 = u2 - u0;
    const dv2 = v2 - v0;
    const det = du1 * dv2 - du2 * dv1;
    if (Math.abs(det) < 1e-4) return;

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
    const pad = (px, py) => {
      const dx = px - cx;
      const dy = py - cy;
      return [
        px + (Math.abs(dx) < 1e-4 ? 0 : (dx > 0 ? 0.95 : -0.95)),
        py + (Math.abs(dy) < 1e-4 ? 0 : (dy > 0 ? 0.95 : -0.95)),
      ];
    };
    const [p0x, p0y] = pad(x0, y0);
    const [p1x, p1y] = pad(x1, y1);
    const [p2x, p2y] = pad(x2, y2);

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

  // Sutherland-Hodgman half-plane clipper for sheet polygons in (u, v) rest space:
  // Keeps points satisfying ((pw + u) * nx + v * ny - sThresh) * dirSign >= 0
  function clipSheetPolyHalfPlane(poly, pw, nx, ny, sThresh, dirSign) {
    const n = poly.length;
    if (n === 0) return [];
    const out = [];
    const evalS = (pt) => ((pw + pt[0]) * nx + pt[1] * ny - sThresh) * dirSign;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const fa = evalS(a);
      const fb = evalS(b);
      if (fa >= -1e-5) out.push(a);
      if ((fa >= -1e-5) !== (fb >= -1e-5)) {
        const t = fa / (fa - fb);
        out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
      }
    }
    return out;
  }

  // True 100%-Opaque 3D Conical Diagonal Corner Book Page-Curl Projection:
  // - Lifts the bottom-right corner along a ~25-deg diagonal roll cylinder of radius R, revealing p.4 ONLY in the
  //   uncovered lower-right region behind the rounded cylinder crest!
  // - Both the rising front face (p.2, phi <= pi/2) and the curled-over flap (p.3, phi >= pi/2) fill their exact
  //   curved silhouettes with 100% solid opaque cream paper first, completely hiding everything beneath them!
  // - Curved 2D triangle mesh wraps text smoothly into the 3D bend with continuous diagonal cylindrical specular
  //   highlights, umber hollow bend shadow, and soft blurred 3D cast shadows onto both underlying pages!
  function drawCurvedTurnFrame(cache, leftStaticIdx, rightStaticIdx, frontRightIdx, backLeftIdx, pRaw) {
    const { bw, bh, pw, ph } = cache;
    const y0 = ARCH_PAD_TOP;
    const p = clamp(pRaw, 0.001, 0.999);
    const curlBell = Math.sin(Math.PI * p);

    ctx.clearRect(0, 0, bw, bh + ARCH_PAD_TOP + ARCH_PAD_BOT);

    // Diagonal fold angle (~25 deg from vertical at mid-turn, easing cleanly to 0 deg at p=0 and p=1)
    const alpha = ((25 * Math.PI) / 180) * Math.pow(curlBell, 0.72);
    const nx = Math.cos(alpha);
    const ny = Math.sin(alpha);

    const sMax = bw * nx + ph * ny;
    const sMin = pw * nx;
    const sCrest = lerp(sMax, sMin, p);

    // Plush 3D rolling paper cylinder radius R
    const R = pw * (0.096 * curlBell + 0.006);
    const sBend = sCrest - R;
    const sHalf = sBend + Math.PI * 0.5 * R;

    function mapSheetPoint(u, v) {
      // Follow the book's subtle curved page arch along top/bottom in rest space
      const xNorm = clamp((pw + u) / Math.max(1, bw), 0, 1);
      const sideU = clamp((xNorm - 0.5) / 0.5, 0, 1);
      const archOff = -Math.sin(Math.PI * sideU) * (perspectiveTaper ? bh * 0.015 : bh * 0.007);

      const rx = pw + u;
      const ry = v + archOff;
      const d = rx * nx + v * ny - sBend;
      if (d <= 0) {
        return [rx, y0 + ry];
      }
      if (d <= Math.PI * R) {
        const phi = d / Math.max(0.4, R);
        const dispN = R * Math.sin(phi) - d;
        const z = R * (1 - Math.cos(phi));
        return [
          rx + dispN * nx,
          y0 + ry + dispN * ny - z * 0.24,
        ];
      }
      const over = d - Math.PI * R;
      const bowZ = 2 * R + Math.sin(clamp(over / Math.max(1, pw), 0, 1) * Math.PI) * R * 0.28;
      const dispN = -Math.PI * R - 2 * over;
      return [
        rx + dispN * nx,
        y0 + ry + dispN * ny - bowZ * 0.24,
      ];
    }

    // Build densely sampled rest-space perimeter of [0, pw] x [0, ph] so curved roll loops render silky-smooth
    const SEG = 36;
    const sheetPerim = [];
    for (let i = 0; i < SEG; i++) sheetPerim.push([(i / SEG) * pw, 0]);
    for (let i = 0; i < SEG; i++) sheetPerim.push([pw, (i / SEG) * ph]);
    for (let i = 0; i < SEG; i++) sheetPerim.push([((SEG - i) / SEG) * pw, ph]);
    for (let i = 0; i < SEG; i++) sheetPerim.push([0, ((SEG - i) / SEG) * ph]);

    function traceMappedPoly(restPts, dx = 0, dy = 0) {
      if (restPts.length < 3) return false;
      ctx.beginPath();
      for (let i = 0; i < restPts.length; i++) {
        const [sx, sy] = mapSheetPoint(restPts[i][0], restPts[i][1]);
        if (i === 0) ctx.moveTo(sx + dx, sy + dy);
        else ctx.lineTo(sx + dx, sy + dy);
      }
      ctx.closePath();
      return true;
    }

    // Subdivide turning sheet into NU x NV quads for smooth curved mesh projection
    const NU = 22;
    const NV = 18;
    const frontPolyRest = clipSheetPolyHalfPlane(sheetPerim, pw, nx, ny, sHalf, -1);
    const backPolyRest = clipSheetPolyHalfPlane(sheetPerim, pw, nx, ny, sHalf, 1);

    // Also subdivide the diagonal cut edge of frontPolyRest & backPolyRest so the 90-deg cylinder crest curves smoothly!
    function densifyPoly(poly, maxStep) {
      if (poly.length < 3) return poly;
      const res = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const steps = Math.max(1, Math.ceil(dist / maxStep));
        for (let k = 0; k < steps; k++) {
          const t = k / steps;
          res.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]);
        }
      }
      return res;
    }
    const frontOutlineRest = densifyPoly(frontPolyRest, 10);
    const backOutlineRest = densifyPoly(backPolyRest, 10);

    // =========================================================================
    // LAYER 1: Left Static Page (p.1) + Uncovered Portion ONLY of Next Right Page (p.4)
    // =========================================================================
    ctx.save();
    buildBookClipPath(ctx, 0, y0, bw, bh, perspectiveTaper);
    ctx.clip();

    const leftUnder = cache.staticSpreads[leftStaticIdx].left.canvas;
    ctx.drawImage(leftUnder, 0, y0, pw, ph);

    // Draw p.4 STRICTLY in the uncovered lower-right half-plane beyond the diagonal roll crest { bx*nx + by*ny >= sCrest - 2 }!
    // (When frontOutlineRest covers part of the right page, fill p.4 only in the uncovered half-plane!)
    ctx.save();
    const uncov = clipSheetPolyHalfPlane([[0, -20], [pw + 20, -20], [pw + 20, ph + 20], [0, ph + 20]], pw, nx, ny, sCrest - 3, 1);
    if (uncov.length >= 3) {
      ctx.beginPath();
      for (let i = 0; i < uncov.length; i++) {
        const ux = pw + uncov[i][0];
        const uy = y0 + uncov[i][1];
        if (i === 0) ctx.moveTo(ux, uy);
        else ctx.lineTo(ux, uy);
      }
      ctx.closePath();
      ctx.clip();
      const rightUnder = cache.staticSpreads[rightStaticIdx].right.canvas;
      ctx.drawImage(rightUnder, pw, y0, pw, ph);

      // Diagonal cylinder cast shadow falling from sCrest outward across newly uncovered p.4
      const shW = (34 + 32 * curlBell);
      const gx0 = sCrest * nx;
      const gy0 = y0 + sCrest * ny;
      const sgR = ctx.createLinearGradient(gx0, gy0, gx0 + nx * shW, gy0 + ny * shW);
      sgR.addColorStop(0, `rgba(22, 13, 5, ${(0.44 * curlBell).toFixed(3)})`);
      sgR.addColorStop(0.42, `rgba(22, 13, 5, ${(0.18 * curlBell).toFixed(3)})`);
      sgR.addColorStop(1, 'rgba(22, 13, 5, 0)');
      ctx.fillStyle = sgR;
      ctx.fillRect(pw, y0, pw, ph);
    }
    ctx.restore();

    // =========================================================================
    // LAYER 2: Front Face of Turning Right Page (p.2, flat -> rising into 90-deg diagonal crest)
    // (Note: LAYER 1 already clipped p.4 strictly to >= sCrest, so p.4 NEVER exists under LAYER 2!)
    // =========================================================================
    if (frontOutlineRest.length >= 3) {
      ctx.save();
      traceMappedPoly(frontOutlineRest);
      ctx.clip();

      if (!transparentStatic) {
        ctx.fillStyle = '#f5ecda';
        ctx.fillRect(pw - 2, y0 - 40, pw + 4, ph + 80);
      }

      const frontTex = (transparentStatic ? cache.staticSpreads : cache.opaqueSpreads)[frontRightIdx].right.canvas;
      const fW = frontTex.width;
      const fH = frontTex.height;
      for (let iu = 0; iu < NU; iu++) {
        const u0 = (iu / NU) * pw;
        const u1 = ((iu + 1) / NU) * pw;
        for (let iv = 0; iv < NV; iv++) {
          const v0 = (iv / NV) * ph;
          const v1 = ((iv + 1) / NV) * ph;
          const quad = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
          const sub = clipSheetPolyHalfPlane(quad, pw, nx, ny, sHalf, -1);
          if (sub.length < 3) continue;
          const p0 = mapSheetPoint(sub[0][0], sub[0][1]);
          const su0 = (sub[0][0] / pw) * fW;
          const sv0 = (sub[0][1] / ph) * fH;
          for (let k = 1; k < sub.length - 1; k++) {
            const p1 = mapSheetPoint(sub[k][0], sub[k][1]);
            const p2 = mapSheetPoint(sub[k + 1][0], sub[k + 1][1]);
            drawBookTri(
              frontTex,
              su0, sv0,
              (sub[k][0] / pw) * fW, (sub[k][1] / ph) * fH,
              (sub[k + 1][0] / pw) * fW, (sub[k + 1][1] / ph) * fH,
              p0[0], p0[1], p1[0], p1[1], p2[0], p2[1]
            );
          }
        }
      }

      // Continuous diagonal rising-curve shading on p.2 as it bends upward into the 90-deg crest
      const rx0 = sBend * nx;
      const ry0 = y0 + sBend * ny;
      const rx1 = sCrest * nx;
      const ry1 = y0 + sCrest * ny;
      if (R > 1.5) {
        const riseG = ctx.createLinearGradient(rx0, ry0, rx1, ry1);
        riseG.addColorStop(0, 'rgba(46, 27, 11, 0)');
        riseG.addColorStop(0.65, `rgba(46, 27, 11, ${(0.15 * curlBell).toFixed(3)})`);
        riseG.addColorStop(1, `rgba(46, 27, 11, ${(0.28 * curlBell).toFixed(3)})`);
        ctx.fillStyle = riseG;
        ctx.fillRect(pw - 2, y0 - 40, pw + 4, ph + 80);
      }
      ctx.restore();
    }

    drawGutterShadow(pw, bh, y0);

    // =========================================================================
    // LAYER 3: Soft Blurred 3D Drop Shadow of the Curled Diagonal Corner Onto p.2 & p.1
    // =========================================================================
    if (backOutlineRest.length >= 3 && curlBell > 0.01) {
      ctx.save();
      ctx.filter = 'blur(11px)';
      ctx.fillStyle = `rgba(20, 11, 4, ${(0.42 * curlBell).toFixed(3)})`;
      traceMappedPoly(backOutlineRest, -9 * curlBell * nx, (11 * curlBell) - 5 * curlBell * ny);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // =========================================================================
    // LAYER 4: 100% Opaque Curled-Over 3D Diagonal Flap (p.3, rolling over rounded bend!)
    // =========================================================================
    if (backOutlineRest.length >= 3) {
      const backTex = cache.opaqueSpreads[backLeftIdx].left.canvas;
      const bW = backTex.width;
      const bH = backTex.height;

      ctx.save();
      // Left leather-cover safety bound as p -> 1 so the landing page fits inside perspective left cover cleanly
      const topIn = perspectiveTaper ? bw * 0.044 * clamp(1 - curlBell * 0.75, 0, 1) : 0;
      ctx.beginPath();
      ctx.moveTo(topIn, 0);
      ctx.lineTo(bw + 20, 0);
      ctx.lineTo(bw + 20, bh + ARCH_PAD_TOP + ARCH_PAD_BOT);
      ctx.lineTo(0, bh + ARCH_PAD_TOP + ARCH_PAD_BOT);
      ctx.closePath();
      ctx.clip();

      traceMappedPoly(backOutlineRest);
      // 1. SOLID 100% OPAQUE COTTON PAPER FILL FIRST — completely hides every single pixel of p.2 & p.4 underneath!
      ctx.fillStyle = '#f3e7cf';
      ctx.fill();
      ctx.clip();

      // 2. Curved 3D mesh of p.3 (inset by 0.38*R from the 90-deg grazing specular rim so grazing letters fade cleanly before the curved paper fold edge)
      const sTextCut = sHalf + 0.38 * R * curlBell;
      let minProjS = Infinity;
      let maxProjS = -Infinity;
      for (let i = 0; i < backOutlineRest.length; i++) {
        const [sx, sy] = mapSheetPoint(backOutlineRest[i][0], backOutlineRest[i][1]);
        const ps = sx * nx + (sy - y0) * ny;
        if (ps < minProjS) minProjS = ps;
        if (ps > maxProjS) maxProjS = ps;
      }

      for (let iu = 0; iu < NU; iu++) {
        const u0 = (iu / NU) * pw;
        const u1 = ((iu + 1) / NU) * pw;
        for (let iv = 0; iv < NV; iv++) {
          const v0 = (iv / NV) * ph;
          const v1 = ((iv + 1) / NV) * ph;
          const quad = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
          const sub = clipSheetPolyHalfPlane(quad, pw, nx, ny, sTextCut, 1);
          if (sub.length < 3) continue;
          const p0 = mapSheetPoint(sub[0][0], sub[0][1]);
          // Back face texture coordinate: fore-edge u=pw -> left margin x=0 of p.3; spine u=0 -> gutter x=pw of p.3
          const su0 = ((pw - sub[0][0]) / pw) * bW;
          const sv0 = (sub[0][1] / ph) * bH;
          for (let k = 1; k < sub.length - 1; k++) {
            const p1 = mapSheetPoint(sub[k][0], sub[k][1]);
            const p2 = mapSheetPoint(sub[k + 1][0], sub[k + 1][1]);
            drawBookTri(
              backTex,
              su0, sv0,
              ((pw - sub[k][0]) / pw) * bW, (sub[k][1] / ph) * bH,
              ((pw - sub[k + 1][0]) / pw) * bW, (sub[k + 1][1] / ph) * bH,
              p0[0], p0[1], p1[0], p1[1], p2[0], p2[1]
            );
          }
        }
      }

      // 3. Continuous diagonal 3D cylindrical shading & warm ivory specular tube highlight perpendicular to the fold axis!
      const spanS = Math.max(8, maxProjS - minProjS);
      const gxMin = minProjS * nx;
      const gyMin = y0 + minProjS * ny;
      const gxMax = maxProjS * nx;
      const gyMax = y0 + maxProjS * ny;
      const rollFrac = clamp((2.1 * R) / spanS, 0.14, 0.62);
      const bellyStop = clamp(1 - rollFrac * 0.85, 0.25, 0.82);
      const crestStop = clamp(1 - rollFrac * 0.24, 0.68, 0.95);

      const cylShade = ctx.createLinearGradient(gxMin, gyMin, gxMax, gyMax);
      cylShade.addColorStop(0, 'rgba(46, 27, 11, 0)');
      cylShade.addColorStop(clamp(bellyStop - 0.24, 0.05, 0.65), `rgba(46, 27, 11, ${(0.04 * curlBell).toFixed(3)})`);
      cylShade.addColorStop(bellyStop, `rgba(46, 27, 11, ${(0.27 * curlBell).toFixed(3)})`);
      cylShade.addColorStop(crestStop, 'rgba(46, 27, 11, 0)');
      cylShade.addColorStop(1, `rgba(46, 27, 11, ${(0.24 * curlBell).toFixed(3)})`);
      ctx.fillStyle = cylShade;
      ctx.fillRect(0, 0, bw + 20, bh + ARCH_PAD_TOP + ARCH_PAD_BOT);

      const cylHi = ctx.createLinearGradient(gxMin, gyMin, gxMax, gyMax);
      cylHi.addColorStop(0, 'rgba(255, 253, 244, 0)');
      cylHi.addColorStop(clamp(bellyStop + 0.03, 0.30, 0.86), 'rgba(255, 253, 244, 0)');
      cylHi.addColorStop(crestStop, `rgba(255, 253, 244, ${(0.76 * curlBell).toFixed(3)})`);
      cylHi.addColorStop(1, `rgba(255, 253, 244, ${(0.18 * curlBell).toFixed(3)})`);
      ctx.fillStyle = cylHi;
      ctx.fillRect(0, 0, bw + 20, bh + ARCH_PAD_TOP + ARCH_PAD_BOT);
      ctx.restore();

      // 4. Crisp hand-inked sepia paper deckle edge around the curved 3D diagonal flap
      ctx.save();
      ctx.strokeStyle = `rgba(78, 52, 29, ${(0.34 + 0.26 * curlBell).toFixed(3)})`;
      ctx.lineWidth = 1.25;
      ctx.lineJoin = 'round';
      traceMappedPoly(backOutlineRest);
      ctx.stroke();
      ctx.restore();
    }
  }

  function render() {
    if (signal?.aborted) return;
    const cache = ensureLayoutAndCache();
    ctx.setTransform(cache.dpr, 0, 0, cache.dpr, 0, 0);

    if (!curlState) {
      const k = clamp(getSpreadIdx(), 0, cache.effectiveSpreads.length - 1);
      const y0 = ARCH_PAD_TOP;
      ctx.clearRect(0, 0, cache.bw, cache.bh + ARCH_PAD_TOP + ARCH_PAD_BOT);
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
    const cache = ensureLayoutAndCache();
    const k = getSpreadIdx();
    const target = k + dir;
    if (target < 0 || target >= cache.effectiveSpreads.length) return;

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

    const maxSpread = ensureLayoutAndCache().effectiveSpreads.length - 1;
    let dir = 0;
    if (btn) {
      if (btn.disabled) return;
      dir = Number(btn.dataset.curlDir);
    } else if (relX > (isTouch ? 0.52 : 0.68) && getSpreadIdx() < maxSpread) {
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
    if (target < 0 || target >= ensureLayoutAndCache().effectiveSpreads.length) {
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
