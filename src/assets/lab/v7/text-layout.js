// Pure Isomorphic Typography & Measured-Pagination Helpers for House v7 Opened Views
// - Chinese & mixed-script Kinsoku line-wrapping for Canvas book spreads (never starting a line
//   with a closing mark or ending a line with an opening mark)
// - Atomic sentence & word-safe splitter for live DOM-measured sheet pagination (never slicing mid-word,
//   adapting page counts automatically to any window height from 360x640 and 844x390 up to 1920x1080)

const CJK_NO_LINE_START_RE = /^[，。、；：！？）》」』】”’〉》〕〗〙〛—…·,.;:!?)\]}%‰℃°]+/;
const CJK_NO_LINE_END_RE = /[（《「『【“‘〈《〔〖〘〚(\[{]+$/;

function clampMetric(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// Single canonical book-page geometry & typography calculator called by BOTH pagination and canvas rendering
// so page division and offscreen drawing can never diverge at any window width or aspect ratio.
export function computeBookPageMetrics(pw, ph, side = 'left', perspectiveTaper = false) {
  const taperPad = perspectiveTaper ? pw * 0.085 : 0;
  const padOuter = Math.round(pw * 0.115 + taperPad);
  const padInner = Math.round(pw * 0.125);
  const padLeft = side === 'left' ? padOuter : padInner;
  const padRight = side === 'right' ? padOuter : padInner;
  const padTop = Math.round(ph * (perspectiveTaper ? 0.115 : 0.095));
  const padBot = Math.round(ph * (perspectiveTaper ? 0.125 : 0.095));
  const textW = Math.max(80, pw - padOuter - padInner);

  const kickerSize = clampMetric(Math.round(pw * 0.035 * 2) / 2, 12.0, 15.5);
  const titleSize = clampMetric(Math.round(pw * 0.052 * 2) / 2, 15.5, 24.0);
  const subSize = clampMetric(Math.round(pw * 0.038 * 2) / 2, 13.0, 17.0);
  const bodySize = clampMetric(Math.round(pw * 0.041 * 2) / 2, 14.0, 20.5);
  const h2Size = clampMetric(Math.round(pw * 0.045 * 2) / 2, 14.8, 22.0);
  const h3Size = clampMetric(Math.round(pw * 0.0425 * 2) / 2, 14.2, 20.8);
  const folioSize = clampMetric(Math.round(pw * 0.034 * 2) / 2, 12.0, 15.5);
  const linkFontSz = clampMetric(Math.round(pw * 0.041 * 2) / 2, 14.0, 19.5);

  const kickerFont = `700 ${kickerSize}px ui-monospace, "SFMono-Regular", Menlo, monospace`;
  const titleFont = `700 ${titleSize}px "Newsreader", Georgia, "Songti SC", serif`;
  const subFont = `italic 500 ${subSize}px "Newsreader", Georgia, serif`;
  const h2Font = `700 ${h2Size}px "Newsreader", Georgia, "Songti SC", serif`;
  const h3Font = `700 ${h3Size}px "Newsreader", Georgia, "Songti SC", serif`;
  const bodyFont = `400 ${bodySize}px "Newsreader", Georgia, "Songti SC", serif`;
  const quoteFont = `italic 400 ${bodySize}px "Newsreader", Georgia, "Songti SC", serif`;
  const folioFont = `italic 500 ${folioSize}px "Newsreader", Georgia, serif`;
  const linkFont = `italic 600 ${linkFontSz}px "Newsreader", Georgia, "Songti SC", serif`;

  const kickerLh = kickerSize * 1.15;
  const titleLh = titleSize * 1.26;
  const subLh = subSize * 1.34;
  const h2Lh = Math.round(h2Size * 1.34 * 10) / 10;
  const h3Lh = Math.round(h3Size * 1.36 * 10) / 10;
  const bodyLh = bodySize * 1.54;
  const listIndent = Math.round(bodySize * 1.18);
  const dotRadius = clampMetric(Math.round(bodySize * 0.135 * 10) / 10, 2.0, 2.8);
  const sourceLinksRowH = Math.max(28, Math.round(linkFontSz * 1.65));
  // Reserve at least one full bodyLh line of clear paper above "查阅全文" / "Read full note"
  const colophonStep = Math.round(bodyLh + linkFontSz * 0.85 + bodySize * 0.25 + 2);
  const colophonBottomLimit = ph - padBot - Math.round(folioSize + 8);
  const maxBottomNoUrl = ph - padBot - Math.round(folioSize + 2);
  const maxBottomWithUrl = Math.min(maxBottomNoUrl - colophonStep, colophonBottomLimit - colophonStep);

  return {
    pw,
    ph,
    side,
    padOuter,
    padInner,
    padLeft,
    padRight,
    padTop,
    padBot,
    textW,
    kickerSize,
    titleSize,
    subSize,
    h2Size,
    h3Size,
    bodySize,
    folioSize,
    linkFontSz,
    kickerFont,
    titleFont,
    subFont,
    h2Font,
    h3Font,
    bodyFont,
    quoteFont,
    folioFont,
    linkFont,
    kickerLh,
    titleLh,
    subLh,
    h2Lh,
    h3Lh,
    bodyLh,
    listIndent,
    dotRadius,
    sourceLinksRowH,
    colophonStep,
    colophonBottomLimit,
    maxBottomNoUrl,
    maxBottomWithUrl,
  };
}

export function tokenizeKinsokuUnits(para) {
  const raw = String(para).match(/\s+|[A-Za-z0-9]+(?:[._/'’-][A-Za-z0-9]+)*|./gu) || [];
  const units = [];
  let pendingOpen = '';

  for (const piece of raw) {
    if (/^\s+$/.test(piece)) {
      if (pendingOpen) {
        units.push(pendingOpen);
        pendingOpen = '';
      }
      units.push(' ');
      continue;
    }
    if (CJK_NO_LINE_END_RE.test(piece)) {
      pendingOpen += piece;
      continue;
    }
    if (CJK_NO_LINE_START_RE.test(piece) && !pendingOpen && units.length > 0) {
      if (units[units.length - 1] !== ' ') {
        units[units.length - 1] += piece;
        continue;
      }
      if (units.length >= 2) {
        units.pop();
        units[units.length - 1] += ' ' + piece;
        continue;
      }
    }
    units.push(pendingOpen + piece);
    pendingOpen = '';
  }
  if (pendingOpen) {
    if (units.length > 0 && units[units.length - 1] !== ' ') {
      units[units.length - 1] += pendingOpen;
    } else {
      units.push(pendingOpen);
    }
  }
  return units;
}

function splitOversizedToken(ctx, tok, maxWidth) {
  if (!tok || ctx.measureText(tok).width <= maxWidth) return [tok];
  const chars = Array.from(tok);
  if (chars.length <= 1) return [tok];
  const pieces = [];
  let acc = '';
  for (const ch of chars) {
    const cand = acc + ch;
    if (acc && ctx.measureText(cand).width > maxWidth) {
      pieces.push(acc);
      acc = ch;
    } else {
      acc = cand;
    }
  }
  if (acc) pieces.push(acc);
  return pieces;
}

export function wrapTextLines(ctx, text, maxWidth) {
  if (!text) return [];
  const paragraphs = String(text).split(/\n+/);
  const lines = [];
  for (const para of paragraphs) {
    const rawTokens = tokenizeKinsokuUnits(para);
    const tokens = [];
    for (const rt of rawTokens) {
      if (rt === ' ') tokens.push(rt);
      else tokens.push(...splitOversizedToken(ctx, rt, maxWidth));
    }
    let cur = '';
    for (const tok of tokens) {
      if (tok === ' ') {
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

  for (let i = 1; i < lines.length; i++) {
    const leadMatch = lines[i].match(CJK_NO_LINE_START_RE);
    if (leadMatch && lines[i - 1].length > 1) {
      // Pull an entire trailing ASCII word/token (never slicing one letter off an English word!) or one CJK unit
      const tailUnitMatch = lines[i - 1].match(/([A-Za-z0-9]+(?:[._/'’-][A-Za-z0-9]+)*|[^\sA-Za-z0-9])\s*$/u);
      if (tailUnitMatch && tailUnitMatch.index > 0) {
        const moved = tailUnitMatch[1];
        const prefix = lines[i - 1].slice(0, tailUnitMatch.index).trimEnd();
        const joiner = /[A-Za-z0-9]$/.test(moved) && /^[A-Za-z0-9]/.test(lines[i]) ? ' ' : '';
        const candNext = moved + joiner + lines[i];
        if (prefix && ctx.measureText(candNext).width <= maxWidth) {
          lines[i - 1] = prefix;
          lines[i] = candNext;
        }
      }
    }
    const tailMatch = lines[i - 1].match(CJK_NO_LINE_END_RE);
    if (tailMatch && lines[i - 1].length > tailMatch[0].length) {
      const candNext = tailMatch[0] + lines[i];
      if (ctx.measureText(candNext).width <= maxWidth) {
        lines[i - 1] = lines[i - 1].slice(0, -tailMatch[0].length).trimEnd();
        lines[i] = candNext;
      }
    }
  }

  // Prevent a single CJK character (+ optional closing punctuation) from standing alone on the last line
  if (lines.length >= 2) {
    const lastIdx = lines.length - 1;
    const prevChars = Array.from(lines[lastIdx - 1]);
    if (
      /^[\u4e00-\u9fff][，。、；：！？）》」』】”’.,;:!?)\]}]*$/.test(lines[lastIdx].trim())
      && prevChars.length >= 3
      && /[\u4e00-\u9fff]$/.test(prevChars[prevChars.length - 1])
    ) {
      const moved = prevChars[prevChars.length - 1];
      const candLast = moved + lines[lastIdx];
      if (ctx.measureText(candLast).width <= maxWidth) {
        prevChars.pop();
        lines[lastIdx - 1] = prevChars.join('').trimEnd();
        lines[lastIdx] = candLast;
      }
    }
  }
  return lines;
}

// Wraps the final two CJK characters (+ trailing punctuation) in a nowrap span so no title
// ever leaves a single Chinese character alone on its last line (e.g. 插/补) at any window width.
export function renderNoOrphanTitleHtml(rawText, escapeFn) {
  const str = String(rawText || '').trim();
  const m = str.match(/^(.*[\u4e00-\u9fffA-Za-z0-9]\s*)([\u4e00-\u9fff]{2}[，。、；：！？）》」』】”’.,;:!?)\]}]*)$/u);
  if (!m) return escapeFn(str);
  return `${escapeFn(m[1])}<span class="v7-no-orphan">${escapeFn(m[2])}</span>`;
}

export function splitIntoAtomicSentences(text) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const paragraphs = clean.split(/\n{2,}/);
  const out = [];

  for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
    const para = paragraphs[pIdx].trim();
    if (!para) continue;
    const paraSep = out.length === 0 ? '' : '\n\n';

    if (para.includes('\n')) {
      // Preserve explicit author line breaks (verse / poetry)
      const lines = para.split('\n').map((l) => l.trim()).filter(Boolean);
      for (let i = 0; i < lines.length; i++) {
        out.push({ text: lines[i], sepBefore: i === 0 ? paraSep : '\n' });
      }
      continue;
    }

    const matches = para.match(/(?:[^.!?。！？\n]|\.(?=[0-9A-Za-z]))+(?:[。！？]+|[.!?]+(?![0-9A-Za-z]))(?:["'”’）)\]]+)?|.+/g) || [para];
    let firstInPara = true;
    for (const m of matches) {
      const s = m.trim();
      if (!s) continue;
      const prev = out.length > 0 ? out[out.length - 1].text : '';
      const sep = firstInPara
        ? paraSep
        : (!prev ? '' : (/[\u3000-\u303f\uff00-\uffef\u4e00-\u9fff]$/.test(prev) ? '' : ' '));
      out.push({ text: s, sepBefore: sep });
      firstInPara = false;
    }
  }
  return out;
}

export function paginateFullSentences(text, firstMaxChars, nextMaxChars = firstMaxChars) {
  const clean = String(text || '').trim();
  if (!clean) return [''];
  if (clean.length <= firstMaxChars) return [clean];

  const rawSentences = splitIntoAtomicSentences(clean);
  const leaves = [];
  let cur = '';
  for (const { text: s } of rawSentences) {
    const limit = leaves.length === 0 ? firstMaxChars : nextMaxChars;
    const joiner = !cur
      ? ''
      : (/[\u3000-\u303f\uff00-\uffef\u4e00-\u9fff]$/.test(cur) ? '' : ' ');
    const next = cur ? `${cur}${joiner}${s}` : s;
    if (cur && next.length > limit) {
      leaves.push(cur);
      cur = s;
    } else {
      cur = next;
    }
  }
  if (cur) leaves.push(cur);
  return leaves.length > 0 ? leaves : [clean];
}

export function tokenizeFlowTokens(text) {
  const clean = String(text || '').replace(/\r\n/g, '\n').trim();
  if (!clean) return [];
  const rawParas = clean.split(/\n{2,}/);
  const tokens = [];

  for (let pIdx = 0; pIdx < rawParas.length; pIdx++) {
    const para = rawParas[pIdx].trim();
    if (!para) continue;
    if (tokens.length > 0) {
      tokens.push('\n\n');
    }
    const lines = para.split('\n');
    for (let lIdx = 0; lIdx < lines.length; lIdx++) {
      const ln = lines[lIdx].trim();
      if (!ln) continue;
      if (lIdx > 0) {
        tokens.push('\n');
      }
      const units = tokenizeKinsokuUnits(ln);
      for (const u of units) {
        tokens.push(u);
      }
    }
  }
  return tokens;
}

function joinFlowSlice(tokens, start, end) {
  let s = start;
  let e = end;
  while (s < e && (tokens[s] === ' ' || tokens[s] === '\n' || tokens[s] === '\n\n')) s++;
  while (e > s && (tokens[e - 1] === ' ' || tokens[e - 1] === '\n' || tokens[e - 1] === '\n\n')) e--;
  if (s >= e) return '';
  return tokens.slice(s, e).join('');
}

// Live DOM-measured line-by-line prose paginator:
// Flows text line by line down to the footer across every sheet (a sentence may continue onto the
// next sheet, never breaking mid-word in English and preserving CJK kinsoku punctuation & author
// poem line breaks), so every non-final sheet has at most <= 1 free line above the footer.
export function paginateProseByDomMeasurement(text, fitsFn) {
  const clean = String(text || '').trim();
  if (!clean) return [''];
  if (fitsFn(clean, 0)) return [clean];

  const tokens = tokenizeFlowTokens(clean);
  if (tokens.length === 0) return [''];

  const pages = [];
  let cursor = 0;

  while (cursor < tokens.length) {
    while (
      cursor < tokens.length
      && (tokens[cursor] === ' ' || tokens[cursor] === '\n' || tokens[cursor] === '\n\n')
    ) {
      cursor++;
    }
    if (cursor >= tokens.length) break;

    const pageIdx = pages.length;
    const allRemaining = joinFlowSlice(tokens, cursor, tokens.length);
    if (!allRemaining) break;
    if (fitsFn(allRemaining, pageIdx)) {
      pages.push(allRemaining);
      break;
    }

    let firstEnd = cursor + 1;
    while (firstEnd < tokens.length && !joinFlowSlice(tokens, cursor, firstEnd)) {
      firstEnd++;
    }
    const firstSample = joinFlowSlice(tokens, cursor, firstEnd);
    if (pageIdx === 0 && firstSample && !fitsFn(firstSample, 0) && fitsFn('', 0)) {
      pages.push('');
      continue;
    }

    // Binary search the maximum token prefix [cursor .. mid) that fits on pageIdx
    let lo = firstEnd;
    let hi = tokens.length;
    let best = firstEnd;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const sample = joinFlowSlice(tokens, cursor, mid);
      if (!sample || fitsFn(sample, pageIdx)) {
        best = Math.max(firstEnd, mid);
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }

    let chunk = joinFlowSlice(tokens, cursor, best);
    if (!chunk) {
      chunk = firstSample;
      best = firstEnd;
    }
    pages.push(chunk);
    cursor = best;
  }

  return pages.length > 0 ? pages : [clean];
}

function isWhitespaceToken(tok) {
  return tok === ' ' || tok === '\n' || tok === '\n\n';
}

function sliceStructuredAtoms(entries, atoms, startAtom, endAtom) {
  let s = startAtom;
  let e = endAtom;
  while (s < e && isWhitespaceToken(atoms[s].token)) s++;
  while (e > s && isWhitespaceToken(atoms[e - 1].token)) e--;
  if (s >= e) return [];

  const blocks = [];
  let i = s;
  while (i < e) {
    const entryIdx = atoms[i].entryIdx;
    const entry = entries[entryIdx];
    const firstTok = atoms[i].tokIdx;
    let j = i + 1;
    while (j < e && atoms[j].entryIdx === entryIdx) j++;
    const lastTok = atoms[j - 1].tokIdx + 1;

    if (entry.type === 'h2' || entry.type === 'h3') {
      blocks.push({ kind: entry.type, text: entry.tokens[0] });
    } else if (entry.type === 'sourceLinks') {
      blocks.push({ kind: 'sourceLinks', links: entry.links });
    } else if (entry.type === 'colophon') {
      blocks.push({ kind: 'colophon', ...entry.colophon });
    } else if (entry.type === 'p' || entry.type === 'blockquote') {
      const text = joinFlowSlice(entry.tokens, firstTok, lastTok);
      if (text) blocks.push({ kind: entry.type, text });
    } else if (entry.type === 'li') {
      const text = joinFlowSlice(entry.tokens, firstTok, lastTok);
      if (text) {
        blocks.push({
          kind: 'li',
          listKind: entry.listKind,
          listId: entry.listId,
          marker: firstTok === 0 ? entry.marker : '',
          isContinuation: firstTok > 0,
          text,
        });
      }
    }
    i = j;
  }
  return blocks;
}

// Live DOM-measured structured-block paginator for headings (h2/h3), paragraphs, blockquotes,
// bullet/numbered lists, note source links, and last-page colophon links:
// - Flows prose and list items token-by-token down to the footer so non-final pages stay full
// - Never orphans a heading (h2/h3) at the foot of a page without following content
// - Never strands a colophon link alone on an empty page without closing text above it
export function paginateStructuredBlocksByDom(rawBlocks, fitsFn, { sourceLinks = [], colophon = null } = {}) {
  const blocks = Array.isArray(rawBlocks) ? rawBlocks : [];
  const entries = [];

  blocks.forEach((b, bIdx) => {
    if (!b) return;
    if (b.kind === 'h2' || b.kind === 'h3') {
      const t = String(b.text || '').trim();
      if (t) entries.push({ type: b.kind, tokens: [t], keepWithNext: true });
    } else if (b.kind === 'p' || b.kind === 'blockquote') {
      const toks = tokenizeFlowTokens(b.text);
      if (toks.length > 0) entries.push({ type: b.kind, tokens: toks, keepWithNext: false });
    } else if (b.kind === 'ul' || b.kind === 'ol') {
      const startNum = Number(b.start) || 1;
      (b.items || []).forEach((it, itemIdx) => {
        const toks = tokenizeFlowTokens(it);
        if (toks.length > 0) {
          entries.push({
            type: 'li',
            listKind: b.kind,
            listId: bIdx,
            marker: b.kind === 'ol' ? `${startNum + itemIdx}.` : '•',
            tokens: toks,
            keepWithNext: false,
          });
        }
      });
    }
    if (bIdx === 0 && Array.isArray(sourceLinks) && sourceLinks.length > 0) {
      entries.push({
        type: 'sourceLinks',
        links: sourceLinks,
        tokens: ['__SOURCE_LINKS__'],
        keepWithNext: false,
      });
    }
  });

  if (entries.length === 0 && Array.isArray(sourceLinks) && sourceLinks.length > 0) {
    entries.push({
      type: 'sourceLinks',
      links: sourceLinks,
      tokens: ['__SOURCE_LINKS__'],
      keepWithNext: false,
    });
  }

  if (colophon && colophon.url) {
    entries.push({
      type: 'colophon',
      colophon,
      tokens: ['__COLOPHON__'],
      keepWithNext: false,
    });
  }

  const atoms = [];
  entries.forEach((entry, entryIdx) => {
    entry.tokens.forEach((token, tokIdx) => {
      atoms.push({ entryIdx, tokIdx, token });
    });
  });

  if (atoms.length === 0) return [[]];

  const allBlocks = sliceStructuredAtoms(entries, atoms, 0, atoms.length);
  if (fitsFn(allBlocks, 0)) return [allBlocks];

  const pages = [];
  let cursor = 0;
  const hasColophon = Boolean(colophon && colophon.url);

  while (cursor < atoms.length) {
    while (cursor < atoms.length && isWhitespaceToken(atoms[cursor].token)) cursor++;
    if (cursor >= atoms.length) break;

    const pageIdx = pages.length;
    const remBlocks = sliceStructuredAtoms(entries, atoms, cursor, atoms.length);
    if (remBlocks.length === 0) break;
    if (fitsFn(remBlocks, pageIdx)) {
      pages.push(remBlocks);
      break;
    }

    let firstEnd = cursor + 1;
    while (firstEnd < atoms.length && sliceStructuredAtoms(entries, atoms, cursor, firstEnd).length === 0) {
      firstEnd++;
    }
    const firstSample = sliceStructuredAtoms(entries, atoms, cursor, firstEnd);
    if (pageIdx === 0 && firstSample.length > 0 && !fitsFn(firstSample, 0) && fitsFn([], 0)) {
      pages.push([]);
      continue;
    }

    let lo = firstEnd;
    let hi = atoms.length;
    let best = firstEnd;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const sample = sliceStructuredAtoms(entries, atoms, cursor, mid);
      if (sample.length === 0 || fitsFn(sample, pageIdx)) {
        best = Math.max(firstEnd, mid);
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }

    // Never leave a trailing heading (h2/h3) stranded at the foot of a page without following text
    let adjustedBest = best;
    while (adjustedBest > cursor + 1) {
      let checkIdx = adjustedBest - 1;
      while (checkIdx > cursor && isWhitespaceToken(atoms[checkIdx].token)) checkIdx--;
      const lastEntry = entries[atoms[checkIdx].entryIdx];
      if (!lastEntry.keepWithNext) break;
      const entryStart = atoms.findIndex((a, idx) => idx >= cursor && a.entryIdx === atoms[checkIdx].entryIdx);
      if (entryStart <= cursor) break;
      adjustedBest = entryStart;
    }
    if (sliceStructuredAtoms(entries, atoms, cursor, adjustedBest).length > 0) {
      best = adjustedBest;
    }

    // If only the colophon atom remains for the final page, pull a small closing phrase along with it
    if (hasColophon && best === atoms.length - 1 && best - cursor > 10) {
      let pullBack = Math.min(8, Math.floor((best - cursor) * 0.25));
      let cand = best - pullBack;
      while (cand > cursor + 1 && isWhitespaceToken(atoms[cand - 1].token)) cand--;
      const candSlice = sliceStructuredAtoms(entries, atoms, cursor, cand);
      const lastKind = candSlice[candSlice.length - 1]?.kind;
      if (candSlice.length > 0 && lastKind !== 'h2' && lastKind !== 'h3') {
        best = cand;
      }
    }

    const chunk = sliceStructuredAtoms(entries, atoms, cursor, best);
    if (chunk.length === 0) {
      pages.push(firstSample);
      cursor = firstEnd;
    } else {
      pages.push(chunk);
      cursor = best;
    }
  }

  return pages.length > 0 ? pages : [allBlocks];
}
