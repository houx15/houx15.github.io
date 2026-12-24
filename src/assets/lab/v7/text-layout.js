// Pure Isomorphic Typography & Measured-Pagination Helpers for House v7 Opened Views
// - Chinese & mixed-script Kinsoku line-wrapping for Canvas book spreads (never starting a line
//   with a closing mark or ending a line with an opening mark)
// - Atomic sentence & word-safe splitter for live DOM-measured sheet pagination (never slicing mid-word,
//   adapting page counts automatically to any window height from 360x640 and 844x390 up to 1920x1080)

const CJK_NO_LINE_START_RE = /^[，。、；：！？）》」』】”’〉》〕〗〙〛—…·,.;:!?)\]}%‰℃°]+/;
const CJK_NO_LINE_END_RE = /[（《「『【“‘〈《〔〖〘〚(\[{]+$/;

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
    if (CJK_NO_LINE_START_RE.test(piece) && !pendingOpen && units.length > 0 && units[units.length - 1] !== ' ') {
      units[units.length - 1] += piece;
      continue;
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

export function wrapTextLines(ctx, text, maxWidth) {
  if (!text) return [];
  const paragraphs = String(text).split(/\n+/);
  const lines = [];
  for (const para of paragraphs) {
    const tokens = tokenizeKinsokuUnits(para);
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
      const carry = Array.from(lines[i - 1]);
      const moved = carry.pop();
      lines[i - 1] = carry.join('').trimEnd();
      lines[i] = moved + lines[i];
    }
    const tailMatch = lines[i - 1].match(CJK_NO_LINE_END_RE);
    if (tailMatch && lines[i - 1].length > tailMatch[0].length) {
      lines[i - 1] = lines[i - 1].slice(0, -tailMatch[0].length).trimEnd();
      lines[i] = tailMatch[0] + lines[i];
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
      const moved = prevChars.pop();
      lines[lastIdx - 1] = prevChars.join('').trimEnd();
      lines[lastIdx] = moved + lines[lastIdx];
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
