import fs from 'node:fs/promises';
import path from 'node:path';
import { load } from 'cheerio';
import { loadContent } from '../../lib/content.mjs';
import { resolvePaperEarLabel, validateHouseData } from '../../lib/validate-house-data.mjs';
import { milestones, consultingSummary } from '../assets/biography.js';
import { locales } from '../assets/ui.js';
import { GAMES_RACK_SLOT_COUNT, buildGamesList } from '../../lib/games.mjs';
import {
  computeBookPageMetrics,
  paginateSingleNoteStream,
  wrapTextLines,
} from '../assets/lab/v7/text-layout.js';

const ABBREV_WORDS = new Set(
  'e.g i.e al etc vs v cf viz approx ca fig figs eq eqs eqn eqns sec secs ch chs vol vols no nos p pp ed eds trans rev dept univ inc ltd co corp dr mr mrs ms prof sr jr st mt jan feb mar apr jun jul aug sep sept oct nov dec u.s u.k e.u u.n ph.d m.d b.a m.a b.s m.s a.m p.m thm thms app apps alg algs def defs tab tabs ref refs lem lems prop props cor cors rem rems resp'.split(' ')
);
const BRACKET_FAMILIES = {
  '(': 'rs', '[': 'rs',
  '{': 'curly',
  '（': 'fwRound',
  '【': 'fwLenticular',
  '《': 'fwDoubleAngle',
  '〈': 'fwAngle',
  '「': 'cjkCorner',
  '『': 'cjkWhiteCorner',
};
const CLOSER_FAMILIES = {
  ')': 'rs', ']': 'rs',
  '}': 'curly',
  '）': 'fwRound',
  '】': 'fwLenticular',
  '》': 'fwDoubleAngle',
  '〉': 'fwAngle',
  '」': 'cjkCorner',
  '』': 'cjkWhiteCorner',
};
const MAX_BRACKET_SPAN = 300;

function computeValidBracketPartners(line) {
  const partners = new Int32Array(line.length).fill(-1);
  const stack = [];
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    const openFam = BRACKET_FAMILIES[ch];
    if (openFam) {
      stack.push({ idx: i, fam: openFam });
      continue;
    }
    const closeFam = CLOSER_FAMILIES[ch];
    if (closeFam) {
      for (let s = stack.length - 1; s >= 0; s--) {
        if (stack[s].fam === closeFam) {
          const openIdx = stack[s].idx;
          stack.length = s;
          if (i - openIdx <= MAX_BRACKET_SPAN) {
            partners[openIdx] = i;
            partners[i] = openIdx;
          }
          break;
        }
      }
    }
  }
  return partners;
}

function isAbbrevBeforeDot(line, dotIdx, sentenceStart = 0) {
  const segBefore = line.slice(sentenceStart, dotIdx);
  // Bare numbered list marker (e.g. "1." or "Steps: 1.")
  if (/^(?:.*[:;，；：—–-]\s*)?\d+$/.test(segBefore.trim())) return true;
  const before = line.slice(0, dotIdx);
  const m = before.match(/([A-Za-z]+(?:\.[A-Za-z]+)*)$/);
  if (!m) return false;
  const tok = m[1];
  if (tok.length === 1 && /^[A-Z]$/.test(tok)) {
    if (/\b(?:app|apps|sec|secs|fig|figs|tab|tabs|ch|chs|vol|vols|no|nos|thm|thms|alg|algs|def|defs|eq|eqs|eqn|eqns|lem|lems|prop|props|cor|cors|rem|rems)\.\s+[A-Z]$/i.test(before)) {
      return false;
    }
    return true;
  }
  if (ABBREV_WORDS.has(tok.toLowerCase())) return true;
  return tok.includes('.') && /^(?:[A-Za-z]\.)+[A-Za-z]$/.test(tok);
}

function splitLineIntoSentences(rawLine) {
  const line = String(rawLine || '').trim();
  if (!line) return [];
  const out = [];
  const partners = computeValidBracketPartners(line);
  const activeClosers = [];
  let start = 0;
  let quoteMidSentence = false;
  let inCurlyDoubleQuote = false;
  let inAsciiDoubleQuote = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (BRACKET_FAMILIES[ch]) {
      if (partners[i] > i) activeClosers.push(partners[i]);
      continue;
    }
    if (CLOSER_FAMILIES[ch]) {
      if (partners[i] >= 0) {
        const pos = activeClosers.lastIndexOf(i);
        if (pos !== -1) activeClosers.length = pos;
      }
      continue;
    }
    if (ch === '“') {
      if (line.indexOf('”', i + 1) !== -1) {
        inCurlyDoubleQuote = true;
        quoteMidSentence = line.slice(start, i).trim().length > 0;
      }
      continue;
    }
    if (ch === '”') {
      inCurlyDoubleQuote = false;
      quoteMidSentence = false;
      continue;
    }
    if (ch === '"') {
      if (!inAsciiDoubleQuote && line.indexOf('"', i + 1) !== -1) {
        inAsciiDoubleQuote = true;
        quoteMidSentence = line.slice(start, i).trim().length > 0;
      } else {
        inAsciiDoubleQuote = false;
        quoteMidSentence = false;
      }
      continue;
    }

    const isCjkTerm = ch === '。' || ch === '！' || ch === '？';
    const isAsciiTerm = ch === '.' || ch === '!' || ch === '?';
    if ((!isCjkTerm && !isAsciiTerm) || activeClosers.length > 0) continue;

    if (ch === '.') {
      if (line[i - 1] === '.' || line[i + 1] === '.') continue;
      if (/[0-9A-Za-z]/.test(line[i + 1] || '') || isAbbrevBeforeDot(line, i, start)) continue;
      const afterDotChar = (line.slice(i + 1).match(/\S/) || [''])[0];
      if (/^[a-z]$/.test(afterDotChar)) continue;
      if (/^[0-9]$/.test(afterDotChar) && /\b[A-Z][A-Za-z]{1,6}$/.test(line.slice(0, i))) continue;
    }

    let end = i;
    while (end + 1 < line.length && /[!?。！？]/.test(line[end + 1])) end++;
    let hadClosingQuote = false;
    const wasQuoteMid = quoteMidSentence && (inCurlyDoubleQuote || inAsciiDoubleQuote);
    while (end + 1 < line.length && /["'”’」』]/.test(line[end + 1])) {
      if (line[end + 1] === '”') inCurlyDoubleQuote = false;
      if (line[end + 1] === '"') inAsciiDoubleQuote = false;
      hadClosingQuote = true;
      end++;
    }
    if (hadClosingQuote) quoteMidSentence = false;

    const nextCh = line[end + 1] || '';
    if (nextCh && /[,，;；:：、)\]）】》〉]/.test(nextCh)) {
      i = end;
      continue;
    }
    if (hadClosingQuote && wasQuoteMid && nextCh && ch !== '。' && ch !== '.') {
      i = end;
      continue;
    }
    const rest = line.slice(end + 1);
    if (isAsciiTerm && nextCh && !/^\s/.test(rest)) {
      i = end;
      continue;
    }
    if (hadClosingQuote && /^[a-z]$/.test((rest.match(/\S/) || [''])[0])) {
      i = end;
      continue;
    }

    const piece = line.slice(start, end + 1).trim();
    if (piece) out.push(piece);
    start = end + 1;
    while (start < line.length && /\s/.test(line[start])) start++;
    i = start - 1;
  }

  const tail = line.slice(start).trim();
  if (tail) out.push(tail);
  return out;
}

function clipProseAtBoundary(text, budget) {
  const clean = String(text || '').trim();
  if (clean.length <= budget) return clean;

  if (clean.includes('\n')) {
    const lines = clean.split('\n').map((l) => l.trim()).filter(Boolean);
    const kept = [];
    let len = 0;
    for (const ln of lines) {
      const nextLen = kept.length === 0 ? ln.length : len + 1 + ln.length;
      if (kept.length > 0 && nextLen > budget) break;
      kept.push(ln);
      len = nextLen;
      if (len >= budget) break;
    }
    if (kept.length > 0) return kept.join('\n');
  }

  const sentences = splitLineIntoSentences(clean);
  if (sentences.length > 0) {
    let acc = '';
    for (const s of sentences) {
      const joiner = !acc ? '' : (/[\u3000-\u303f\uff00-\uffef\u4e00-\u9fff]$/.test(acc) ? '' : ' ');
      const next = acc ? `${acc}${joiner}${s}` : s;
      if (acc && next.length > budget) break;
      acc = next;
      if (acc.length >= budget) break;
    }
    if (acc.length > 0) return acc;
  }

  return clean;
}

const ACTION_LINK_STANDALONE_RE = /^(?:在线全文|全文|PDF|HTML|Online full text|Full text|Preprint|ArXiv|Paper|Code|源码|代码)$/i;

function findLeadingParagraphForSourceLinks($) {
  for (const el of $('body').children().toArray()) {
    const tag = (el.tagName || '').toLowerCase();
    if (tag === 'hr' || /^h[1-6]$/.test(tag)) continue;
    if (tag === 'p') return $(el);
    if (['div', 'section', 'article', 'main', 'header'].includes(tag)) {
      const innerFirst = $(el).children().first();
      if (innerFirst.is('p')) return innerFirst;
    }
    return $();
  }
  return $();
}

function resolveSourceLinkHref(rawHref, entryUrl = '/') {
  const href = String(rawHref || '').trim();
  if (!href || href.startsWith('#') || /^(?:javascript|data|vbscript|mailto|tel):/i.test(href)) return null;
  if (/^https?:\/\//i.test(href) || href.startsWith('/')) return href;
  const base = String(entryUrl || '/').trim() || '/';
  const normBase = base.startsWith('/') ? base : `/${base}`;
  try {
    const u = new URL(href, `https://houx15.local${normBase.endsWith('/') ? normBase : `${normBase}/`}`);
    return `${u.pathname}${u.search}${u.hash}`;
  } catch {
    return null;
  }
}

function cleanNoteTrailingActionLinks($, firstP, entryUrl = '/') {
  const sourceLinks = [];
  let removedParagraph = false;
  if (firstP.length > 0) {
    const contents = firstP.contents().toArray();
    let idx = contents.length - 1;
    while (idx >= 0) {
      const node = contents[idx];
      if (node.type === 'text' && !String(node.data || '').trim()) {
        idx--;
        continue;
      }
      if (node.type === 'tag' && node.tagName === 'a') {
        const resolvedUrl = resolveSourceLinkHref($(node).attr('href'), entryUrl);
        const label = $(node).text().replace(/\s+/g, ' ').trim();
        let prevIdx = idx - 1;
        while (prevIdx >= 0 && contents[prevIdx].type === 'text' && !String(contents[prevIdx].data || '').trim()) {
          prevIdx--;
        }
        const prevNode = prevIdx >= 0 ? contents[prevIdx] : null;
        const prevText = prevNode?.type === 'text' ? String(prevNode.data || '') : '';
        const hasSep = /[·|/｜]\s*$/.test(prevText);
        const isLeadingBarLink = prevIdx < 0 && (sourceLinks.length > 0 || ACTION_LINK_STANDALONE_RE.test(label));
        if ((hasSep || isLeadingBarLink) && label && label.length <= 24 && resolvedUrl) {
          sourceLinks.unshift({ label, url: resolvedUrl });
          $(node).remove();
          if (hasSep && prevNode?.type === 'text') {
            prevNode.data = prevText.replace(/\s*[·|/｜]\s*$/, '');
          }
          idx = prevIdx;
          continue;
        }
      }
      break;
    }
    if (sourceLinks.length > 0 && !firstP.text().trim()) {
      firstP.remove();
      removedParagraph = true;
    }
  }
  return { sourceLinks, sourceLinksLead: removedParagraph };
}

const SUP_SRC = '0123456789+-−()abcdefghijklmnoprstuvwxyzABDEGHIJKLMNOPRTUVW';
const SUP_DST = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁽⁾ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻᴬᴮᴰᴱᴳᴴᴵᴶᴷᴸᴹᴺᴼᴾᴿᵀᵁⱽᵂ';
const SUB_SRC = '0123456789+-−()aehijklmnoprstuvx';
const SUB_DST = '₀₁₂₃₄₅₆₇₈₉₊₋₋₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ';
const UNICODE_SUP_MAP = Object.fromEntries(Array.from(SUP_SRC).map((c, i) => [c, Array.from(SUP_DST)[i]]));
const UNICODE_SUB_MAP = Object.fromEntries(Array.from(SUB_SRC).map((c, i) => [c, Array.from(SUB_DST)[i]]));
const SINGLE_LETTER_RE = /^[A-Za-z\u0391-\u03A9\u03B1-\u03C9\u03D1\u03D5\u03D6\u03F1\u03F5]$/;
const NAMED_MATH_OPS = new Set(
  'log ln exp sin cos tan cot sec csc arcsin arccos arctan sinh cosh tanh lim sup inf max min arg det dim ker deg gcd Pr Var Cov'.split(' ')
);

// Strict allowlist for inline formulas: letters, digits, Greek, plain operators & brackets;
// ONE level of index or power made of single letters, digits, +, - (and parens/prime) with Unicode scripts;
// a root over one number or one letter with its index; a hat over one letter. Everything else stops.
function renderInlineKatexToPlainText($, katexEl) {
  const $k = $(katexEl);
  if ($k.closest('.katex-display').length > 0 || $k.hasClass('katex-error') || $k.find('.katex-error').length > 0) {
    return null;
  }
  const mathEl = $k.find('.katex-mathml math').first();
  if (!mathEl.length || (mathEl.attr('display') || '').toLowerCase() === 'block') return null;
  const sem = mathEl.children('semantics').first();
  const rootNodes = sem.length
    ? sem.children().not('annotation, annotation-xml').toArray()
    : mathEl.children().toArray();
  if (!rootNodes.length) return null;

  const tagOf = (n) => (n?.type === 'tag' ? (n.tagName || '').toLowerCase() : '');
  const validVariant = ($el) => {
    const mv = ($el.attr('mathvariant') || '').trim();
    return !mv || mv === 'normal';
  };
  const leafText = ($el) => ($el.children().length === 0 && validVariant($el) ? $el.text().trim() : null);

  const allowScript = (scriptNode, map, allowPrime) => {
    const $sn = $(scriptNode);
    if (!validVariant($sn)) return null;
    const tokens = tagOf(scriptNode) === 'mrow' ? $sn.children().toArray() : [scriptNode];
    if (!tokens.length) return null;
    if (tagOf(scriptNode) === 'mrow') {
      for (const cn of $sn.contents().toArray()) {
        if (cn.type === 'text' && String(cn.data || '').trim()) return null;
      }
    }
    if (allowPrime && tokens.length === 1 && tagOf(tokens[0]) === 'mo') {
      const p = leafText($(tokens[0]));
      if (p === '′' || p === "'" || p === '″') return p === "'" ? '′' : p;
    }
    let out = '';
    for (const tk of tokens) {
      const tt = tagOf(tk);
      if (tt !== 'mi' && tt !== 'mn' && tt !== 'mo') return null;
      const val = leafText($(tk));
      if (!val) return null;
      if (tt === 'mi' && (val.length !== 1 || !/^[A-Za-z]$/.test(val))) return null;
      if (tt === 'mn' && !/^\d+$/.test(val)) return null;
      if (tt === 'mo' && !/^[+\-−()]$/.test(val)) return null;
      for (const ch of Array.from(val)) {
        if (!map[ch]) return null;
        out += map[ch];
      }
    }
    return out || null;
  };

  const allowRow = (nodes) => {
    const items = [];
    for (const n of nodes) {
      if (n.type === 'text') {
        if (String(n.data || '').trim()) return null;
        continue;
      }
      const piece = allowNode(n);
      if (!piece) return null;
      if (piece.kind !== 'empty') items.push(piece);
    }
    if (items.length === 1 || (items.length === 2 && items[1].kind === 'funcApp')) {
      return items[0];
    }
    let out = '';
    for (let i = 0; i < items.length; i++) {
      const cur = items[i];
      const prev = i > 0 ? items[i - 1] : null;
      const next = i + 1 < items.length ? items[i + 1] : null;
      if (cur.kind === 'funcApp') {
        if (prev && next && !['open', 'close', 'sep', 'postfix'].includes(next.kind) && !out.endsWith(' ')) out += ' ';
        continue;
      }
      if (cur.kind === 'space') {
        if (out && !out.endsWith(' ')) out += ' ';
        continue;
      }
      if (cur.kind === 'pm') {
        const isUnary = !prev || ['open', 'sep', 'rel', 'bin', 'pm', 'prefix'].includes(prev.kind);
        if (isUnary) {
          if (prev && ['rel', 'bin', 'sep'].includes(prev.kind) && !out.endsWith(' ')) out += ' ';
          out += cur.text;
        } else {
          if (out && !out.endsWith(' ')) out += ' ';
          out += cur.text;
          if (next && next.kind !== 'close' && next.kind !== 'sep') out += ' ';
        }
        continue;
      }
      if (cur.kind === 'rel' || cur.kind === 'bin') {
        if (out && !out.endsWith(' ')) out += ' ';
        out += cur.text;
        if (next && next.kind !== 'close' && next.kind !== 'sep') out += ' ';
        continue;
      }
      if (cur.kind === 'sep') {
        out = out.trimEnd() + cur.text;
        if (next && next.kind !== 'close') out += ' ';
        continue;
      }
      if (cur.kind === 'close' || cur.kind === 'postfix') {
        out = out.trimEnd() + cur.text;
        continue;
      }
      if (cur.kind === 'namedOp') {
        if (prev && ['atom', 'close', 'namedOp'].includes(prev.kind) && !out.endsWith(' ')) out += ' ';
        out += cur.text;
        if (next && ['atom', 'namedOp', 'prefix'].includes(next.kind)) out += ' ';
        continue;
      }
      if (prev && prev.kind === 'namedOp' && cur.kind !== 'open' && !out.endsWith(' ')) out += ' ';
      out += cur.text;
    }
    const cleaned = out.replace(/\s+/g, ' ').trim();
    return cleaned ? { kind: 'atom', text: cleaned } : { kind: 'empty', text: '' };
  };

  const allowNode = (node) => {
    const tag = tagOf(node);
    if (!tag) return null;
    const $n = $(node);
    if (!validVariant($n)) return null;

    if (tag === 'mrow') return allowRow($n.contents().toArray());
    if (tag === 'mspace') return $n.children().length === 0 ? { kind: 'space', text: ' ' } : null;
    if (tag === 'mn') {
      const t = leafText($n);
      return t && /^\d+(?:\.\d+)?$/.test(t) ? { kind: 'atom', text: t } : null;
    }
    if (tag === 'mi') {
      const t = leafText($n);
      if (t === null) return null;
      if (!t) return { kind: 'empty', text: '' };
      if (NAMED_MATH_OPS.has(t)) return { kind: 'namedOp', text: t };
      if (SINGLE_LETTER_RE.test(t)) return { kind: 'atom', text: t };
      if (t === '∇') return { kind: 'prefix', text: '∇' };
      if (t === '∥' || t === '|' || t === '/') return { kind: 'atom', text: t };
      return null;
    }
    if (tag === 'mo') {
      const op = leafText($n);
      if (op === null) return null;
      if (!op) return { kind: 'empty', text: '' };
      if (op === '\u2061' || op === '\u2062' || op === '\u2063') return { kind: 'funcApp', text: '' };
      if (/^[(\[{⟨⌈⌊]$/.test(op)) return { kind: 'open', text: op };
      if (/^[)\]}⟩⌉⌋]$/.test(op)) return { kind: 'close', text: op };
      if (op === ',' || op === ';' || op === ':') return { kind: 'sep', text: op };
      if (/^[!%'′″°]$/.test(op)) return { kind: 'postfix', text: op };
      if (/^[=≠<>≤≥≪≫≈∼≃≅≡∝∈∉⊂⊆⊃⊇→←↔↦⇒⇐⇔⊥]$/.test(op)) return { kind: 'rel', text: op };
      if (/^[+−\-±∓]$/.test(op)) return { kind: 'pm', text: op === '-' ? '−' : op };
      if (/^[×·⋅∗÷/∪∩⊕⊗]$/.test(op)) return { kind: 'bin', text: op };
      if (/^[¬∀∃∂∇]$/.test(op)) return { kind: 'prefix', text: op };
      if (op === '|' || op === '‖' || op === '∥') return { kind: 'atom', text: op === '‖' ? '∥' : op };
      return null;
    }
    if (tag === 'msup' || tag === 'msub' || tag === 'msubsup') {
      const kids = $n.children().toArray();
      if (kids.length !== (tag === 'msubsup' ? 3 : 2)) return null;
      const $b = $(kids[0]);
      if ($b.is('msup, msub, msubsup, msqrt') || $b.find('msup, msub, msubsup, msqrt').length > 0) return null;
      const base = allowNode(kids[0]);
      if (!base || !base.text) return null;
      const outKind = base.kind === 'namedOp' ? 'namedOp' : 'atom';
      if (tag === 'msup') {
        const sup = allowScript(kids[1], UNICODE_SUP_MAP, true);
        return sup ? { kind: outKind, text: `${base.text}${sup}` } : null;
      }
      if (tag === 'msub') {
        const sub = allowScript(kids[1], UNICODE_SUB_MAP, false);
        return sub ? { kind: outKind, text: `${base.text}${sub}` } : null;
      }
      const sub = allowScript(kids[1], UNICODE_SUB_MAP, false);
      const sup = allowScript(kids[2], UNICODE_SUP_MAP, true);
      return sub && sup ? { kind: outKind, text: `${base.text}${sub}${sup}` } : null;
    }
    if (tag === 'mover') {
      const kids = $n.children().toArray();
      if (kids.length !== 2 || tagOf(kids[0]) !== 'mi') return null;
      const baseLetter = leafText($(kids[0]));
      const acc = leafText($(kids[1]));
      if (!baseLetter || !SINGLE_LETTER_RE.test(baseLetter) || (acc !== '^' && acc !== 'ˆ' && acc !== '\u0302')) {
        return null;
      }
      return { kind: 'atom', text: `${baseLetter}\u0302`.normalize('NFC') };
    }
    if (tag === 'msqrt') {
      let kids = $n.children().toArray();
      if (kids.length === 1 && tagOf(kids[0]) === 'mrow' && validVariant($(kids[0]))) {
        kids = $(kids[0]).children().toArray();
      }
      if (kids.length !== 1) return null;
      const kt = tagOf(kids[0]);
      if (kt === 'mn') {
        const num = allowNode(kids[0]);
        return num ? { kind: 'atom', text: `√${num.text}` } : null;
      }
      if (kt === 'mi') {
        const ltr = leafText($(kids[0]));
        return ltr && SINGLE_LETTER_RE.test(ltr) ? { kind: 'atom', text: `√${ltr}` } : null;
      }
      if (kt === 'msub') {
        const subKids = $(kids[0]).children().toArray();
        if (subKids.length !== 2 || tagOf(subKids[0]) !== 'mi') return null;
        const ltr = leafText($(subKids[0]));
        const sub = allowScript(subKids[1], UNICODE_SUB_MAP, false);
        return ltr && SINGLE_LETTER_RE.test(ltr) && sub ? { kind: 'atom', text: `√${ltr}${sub}` } : null;
      }
      return null;
    }
    return null;
  };

  const res = allowRow(rootNodes);
  return res && res.text ? res.text : null;
}

function prepareInlineNode($, $node) {
  const clone = $node.clone();
  if (clone.find('.katex-display, .katex-error, table, figure, pre, ul, ol, canvas, iframe, video, audio, fieldset, form').length > 0) {
    return { unsettable: true, tag: 'complex', clone };
  }
  let formulaFailed = false;
  clone.find('.katex').each((_, kEl) => {
    if (formulaFailed) return;
    const plain = renderInlineKatexToPlainText($, kEl);
    if (!plain) {
      formulaFailed = true;
      return;
    }
    $(kEl).replaceWith(plain);
  });
  if (formulaFailed || clone.find('math').length > 0) {
    return { unsettable: true, tag: 'math-inline', clone };
  }
  if (clone.find('img, svg').length > 0) {
    return { unsettable: true, tag: 'figure', clone };
  }
  return { unsettable: false, tag: '', clone };
}

function extractListBlock($, listEl) {
  const rootTag = (listEl.tagName || 'ul').toLowerCase() === 'ol' ? 'ol' : 'ul';
  if ($(listEl).find('table, figure, pre, canvas, iframe, video, .katex-display, .katex-error').length > 0) {
    return { kind: 'unsettable', tag: `${rootTag}>complex`, preview: '' };
  }
  const collected = [];
  let unsettableTag = '';

  const visitList = (ulOrOl, depth) => {
    if (depth >= 2) {
      unsettableTag = `${rootTag}>depth3`;
      return;
    }
    const listKind = (ulOrOl.tagName || 'ul').toLowerCase() === 'ol' ? 'ol' : 'ul';
    const startNum = Number($(ulOrOl).attr('start')) || 1;
    const effDepth = depth > 0 ? 1 : 0;

    $(ulOrOl).children('li').each((liIdx, liEl) => {
      if (unsettableTag) return;
      const marker = listKind === 'ol' ? `${startNum + liIdx}.` : '•';
      let emittedOwnForLi = false;
      let chunkNodes = [];

      const flushChunk = () => {
        if (chunkNodes.length === 0 || unsettableTag) return;
        const wrap = $('<div></div>');
        chunkNodes.forEach((n) => wrap.append($(n).clone()));
        chunkNodes = [];
        const prep = prepareInlineNode($, wrap);
        if (prep.unsettable) {
          unsettableTag = `${rootTag}>${prep.tag}`;
          return;
        }
        const txt = prep.clone.text().replace(/\s+/g, ' ').trim();
        if (txt) {
          collected.push({
            text: txt,
            depth: effDepth,
            listKind,
            marker: !emittedOwnForLi ? marker : '',
          });
          emittedOwnForLi = true;
        }
      };

      $(liEl).contents().each((__, child) => {
        if (unsettableTag) return;
        const cTag = child.type === 'tag' ? (child.tagName || '').toLowerCase() : '';
        if (cTag === 'ul' || cTag === 'ol') {
          flushChunk();
          visitList(child, depth + 1);
        } else {
          chunkNodes.push(child);
        }
      });
      flushChunk();
    });
  };

  visitList(listEl, 0);
  if (unsettableTag) return { kind: 'unsettable', tag: unsettableTag, preview: '' };
  if (collected.length === 0) return null;

  const hasNested = collected.some((it) => it.depth > 0);
  const startAttr = Number($(listEl).attr('start')) || 1;
  const blk = {
    kind: rootTag,
    items: hasNested ? collected : collected.map((it) => it.text),
  };
  if (rootTag === 'ol' && startAttr !== 1) blk.start = startAttr;
  return blk;
}

function parseSourceBlockStream(html, { extractNoteSourceLinks = false, entryUrl = '/' } = {}) {
  const $ = load(html || '');
  const figureFallbacks = [];
  $('figcaption').each((_, el) => {
    const cap = $(el).text().replace(/\s+/g, ' ').trim();
    if (cap) figureFallbacks.push(cap);
  });
  $('img[alt]').each((_, el) => {
    const alt = ($(el).attr('alt') || '').replace(/\s+/g, ' ').trim();
    if (alt) figureFallbacks.push(alt);
  });

  $('style, script, link, noscript, nav, section.footnotes, a.footnote-backref, hr.footnotes-sep').remove();
  $('sup').each((_, sup) => {
    const $sup = $(sup);
    if ($sup.hasClass('footnote-ref') || $sup.find('a[href^="#fn"], a[role="doc-noteref"]').length > 0) {
      $sup.remove();
    }
  });

  const { sourceLinks, sourceLinksLead } = extractNoteSourceLinks
    ? cleanNoteTrailingActionLinks($, findLeadingParagraphForSourceLinks($), entryUrl)
    : { sourceLinks: [], sourceLinksLead: false };
  const stream = [];

  const extractMultilineTextFromPrepared = (clone) => {
    clone.find('br').replaceWith('\n');
    const innerPs = clone.children('p');
    const cleanLines = (raw) => raw.split('\n').map((l) => l.replace(/[ \t\r\u00a0]+/g, ' ').trim()).filter(Boolean).join('\n');
    if (innerPs.length > 1) {
      return innerPs.map((_, pEl) => cleanLines($(pEl).text())).get().filter(Boolean).join('\n');
    }
    return cleanLines(clone.text()).trim();
  };

  const walk = (parent) => {
    parent.children().each((_, el) => {
      const tag = (el.tagName || '').toLowerCase();
      const cls = $(el).attr('class') || '';
      const hasChart = $(el).attr('data-chart') !== undefined;

      if (
        ['table', 'figure', 'pre', 'svg', 'canvas', 'aside', 'details', 'iframe', 'video', 'audio', 'math', 'fieldset', 'form'].includes(tag)
        || hasChart
        || /\b(table-scroll|table-wrap|figure|mn-figure|katex-display|katex-block|math-display|formula)\b/.test(cls)
      ) {
        const preview = $(el).text().replace(/\s+/g, ' ').trim().slice(0, 80);
        stream.push({ kind: 'unsettable', tag, preview });
        return;
      }

      if (['div', 'section', 'article', 'main', 'header'].includes(tag)) {
        walk($(el));
        return;
      }

      if (tag === 'hr') {
        stream.push({ kind: 'hr' });
        return;
      }

      if (/^h[1-6]$/.test(tag)) {
        const prep = prepareInlineNode($, $(el));
        if (prep.unsettable) {
          stream.push({ kind: 'unsettable', tag: `${tag}>${prep.tag}`, preview: '' });
          return;
        }
        const text = prep.clone.text().replace(/\s+/g, ' ').trim();
        if (text) stream.push({ kind: (tag === 'h1' || tag === 'h2') ? 'h2' : 'h3', text });
        return;
      }

      if (tag === 'ul' || tag === 'ol') {
        const listBlk = extractListBlock($, el);
        if (listBlk) stream.push(listBlk);
        return;
      }

      if (tag === 'p' || tag === 'blockquote') {
        const prep = prepareInlineNode($, $(el));
        if (prep.unsettable) {
          const preview = $(el).text().replace(/\s+/g, ' ').trim().slice(0, 80);
          stream.push({ kind: 'unsettable', tag: prep.tag || 'math-inline', preview });
          return;
        }
        const text = extractMultilineTextFromPrepared(prep.clone);
        if (text) stream.push({ kind: tag, text });
      }
    });
  };

  walk($('body'));
  return { stream, sourceLinks, sourceLinksLead, figureFallbacks };
}

function listItemText(it) {
  return typeof it === 'string' ? it : String(it?.text || '');
}

function blockCharLength(block) {
  if (!block) return 0;
  if (Array.isArray(block.items)) {
    return block.items.reduce((sum, it) => sum + listItemText(it).length, 0);
  }
  return (block.text || '').length;
}

function blockEndsWithColon(block) {
  if (!block) return false;
  if (block.kind === 'p' || block.kind === 'blockquote') {
    return /[:：][”’"')\]]*$/.test((block.text || '').trim());
  }
  if ((block.kind === 'ul' || block.kind === 'ol') && Array.isArray(block.items) && block.items.length > 0) {
    return /[:：][”’"')\]]*$/.test(listItemText(block.items[block.items.length - 1]).trim());
  }
  return false;
}

const UNSHOWN_VISUAL_ANNOUNCE_RE = /(?:下表|下图|如下表|如下图|见下表|见下图|下面的?(?:例子|示例|表格|图表|代码|公式|图示)|如下(?:所示|例子|示例|表格|代码|公式)|\b(?:table|figure|chart|diagram|code|example)\s+below\b|\bthe following (?:table|figure|chart|diagram|example|code)\b)/i;
const UNSHOWN_SECTION_ANNOUNCE_RE = /(?:下面的?(?:产品|方案|章节|部分|讨论|分析|机制|路径|内容|框架)|以下(?:章节|部分|分析|讨论|路径|机制)|后文将|\bin the sections? below\b|\bin what follows\b)/i;

function blockAnnouncesUnshownContent(block, followingShownBlocks = []) {
  if (!block) return false;
  if (blockEndsWithColon(block) && followingShownBlocks.length === 0) return true;
  if (block.kind !== 'p' && block.kind !== 'blockquote') return false;
  const t = block.text.trim();
  if (UNSHOWN_VISUAL_ANNOUNCE_RE.test(t)) return true;
  if (UNSHOWN_SECTION_ANNOUNCE_RE.test(t) && !followingShownBlocks.some((fb) => fb.kind === 'h2' || fb.kind === 'h3')) {
    return true;
  }
  return false;
}

// Calibrated Chromium Georgia/Newsreader + Songti SC + SFMono advance-width tables (ASCII 32..126) for 1440x900 page/sheet upper limits
const SERIF_REGULAR_ADV = [
  0.2412, 0.3311, 0.4116, 0.6431, 0.6099, 0.8174, 0.7104, 0.2153, 0.375, 0.375, 0.4722, 0.6431, 0.2695, 0.374, 0.2695, 0.4688,
  0.6138, 0.4297, 0.5586, 0.5518, 0.5649, 0.5283, 0.5659, 0.5024, 0.5962, 0.5659, 0.3125, 0.3125, 0.6431, 0.6431, 0.6431, 0.4785,
  0.9287, 0.6709, 0.6538, 0.6421, 0.749, 0.6533, 0.5991, 0.7251, 0.8149, 0.3896, 0.5176, 0.6943, 0.6035, 0.9272, 0.7671, 0.7441,
  0.6099, 0.7441, 0.7017, 0.561, 0.6187, 0.7563, 0.6665, 0.9756, 0.7104, 0.6152, 0.6016, 0.375, 0.4688, 0.375, 0.6431, 0.6431,
  0.5, 0.5039, 0.5601, 0.4541, 0.5742, 0.4834, 0.3252, 0.5093, 0.582, 0.293, 0.292, 0.5356, 0.2861, 0.8809, 0.5908, 0.5391,
  0.5713, 0.5596, 0.4097, 0.4321, 0.3452, 0.5752, 0.4966, 0.7373, 0.5049, 0.4922, 0.4438, 0.4302, 0.375, 0.4302, 0.6431,
];
const SERIF_BOLD_ADV = [
  0.2539, 0.3765, 0.5098, 0.7031, 0.6406, 0.8794, 0.7993, 0.269, 0.4468, 0.4468, 0.4819, 0.7031, 0.3281, 0.3789, 0.3281, 0.4717,
  0.7012, 0.4897, 0.6265, 0.6245, 0.6494, 0.5991, 0.6479, 0.5542, 0.6763, 0.6479, 0.3672, 0.3672, 0.7031, 0.7031, 0.7031, 0.5483,
  0.9668, 0.7583, 0.7573, 0.7153, 0.834, 0.7212, 0.6714, 0.8071, 0.9131, 0.4458, 0.5952, 0.8169, 0.6855, 1.0234, 0.8394, 0.8198,
  0.7012, 0.8198, 0.7974, 0.6489, 0.6841, 0.8335, 0.7622, 1.1265, 0.8086, 0.7319, 0.6895, 0.4468, 0.4717, 0.4468, 0.7031, 0.7031,
  0.5, 0.5957, 0.6455, 0.5313, 0.6631, 0.5718, 0.3931, 0.5767, 0.6797, 0.3535, 0.3462, 0.6318, 0.3442, 1.0156, 0.6899, 0.6357,
  0.6577, 0.6484, 0.52, 0.5127, 0.3975, 0.6768, 0.5669, 0.8633, 0.5879, 0.562, 0.5254, 0.5, 0.3877, 0.5, 0.7031,
];

function createEstimated1440MeasureContext(safetyScale = 1.04) {
  let fontSize = 18;
  let isMono = false;
  let isBold = false;
  return {
    set font(val) {
      const str = String(val || '');
      const szMatch = str.match(/(\d+(?:\.\d+)?)px/);
      fontSize = szMatch ? Number(szMatch[1]) : 18;
      isMono = /monospace|SFMono|Menlo/i.test(str);
      isBold = /\b(?:700|600|800|bold)\b/i.test(str);
    },
    measureText(str) {
      const table = isBold ? SERIF_BOLD_ADV : SERIF_REGULAR_ADV;
      let units = 0;
      for (const ch of Array.from(String(str || ''))) {
        const cp = ch.codePointAt(0) || 0;
        if ((cp >= 0x0300 && cp <= 0x036f) || cp === 0x20d7) continue;
        if (isMono) {
          units += cp > 0x2e7f ? 1.0 : 0.605;
        } else if (cp >= 32 && cp <= 126) {
          units += table[cp - 32];
        } else if (
          (cp >= 0x2e80 && cp <= 0x9fff)
          || (cp >= 0xf900 && cp <= 0xfaff)
          || (cp >= 0xfe30 && cp <= 0xfe4f)
          || (cp >= 0xff00 && cp <= 0xffef)
          || (cp >= 0x3000 && cp <= 0x303f)
        ) {
          units += 1.0;
        } else if (ch === '—' || ch === '…') {
          units += isBold ? 0.93 : 0.86;
        } else if (ch === '“' || ch === '”' || ch === '‘' || ch === '’') {
          units += 0.44;
        } else if (
          cp === 0x00b2 || cp === 0x00b3 || cp === 0x00b9
          || (cp >= 0x2070 && cp <= 0x209f)
          || (cp >= 0x1d2c && cp <= 0x1d6a)
        ) {
          units += 0.42;
        } else {
          units += isBold ? 0.66 : 0.60;
        }
      }
      return { width: units * fontSize * safetyScale };
    },
  };
}

const BOOK_1440_METRICS = computeBookPageMetrics(435, 421, 'left', true);
const MAX_BOOK_PAGES_1440 = 6;
const MAX_ARTICLE_SHEETS_1440 = 4;

function estimateBookPagesAt1440({ blocks, title = '', date = '2026-01-01', sourceLinks = [], sourceLinksLead = false, langKey = 'en' }) {
  const ctx = createEstimated1440MeasureContext(1.045);
  return paginateSingleNoteStream(ctx, {
    kicker: { [langKey]: date || '2026-01-01' },
    heading: { [langKey]: title || 'Reading Note' },
    blocks: { [langKey]: blocks },
    sourceLinks: { [langKey]: sourceLinks },
    sourceLinksLead: { [langKey]: sourceLinksLead },
    url: '/notes/entry/',
  }, BOOK_1440_METRICS, langKey).length;
}

function estimateArticleSheetsAt1440({ blocks, title = '', sourceLinks = [], sourceLinksLead = false }) {
  const ctx = createEstimated1440MeasureContext(1.045);
  const proseW = 723;
  const bodyFont = '400 16.128px "Newsreader", Georgia, "Songti SC", serif';
  const bodyLh = 26.1274;
  ctx.font = '700 25.2px "Newsreader", Georgia, "Songti SC", serif';
  const titleLines = Math.max(1, wrapTextLines(ctx, title || 'Article Title', proseW).length);
  const leaf0Cap = Math.max(90, 306 - Math.ceil(titleLines * 32.26 + 25));
  const leafNCap = 302;

  const rows = [];
  const hasSourceLinks = Array.isArray(sourceLinks) && sourceLinks.length > 0;
  if (hasSourceLinks && sourceLinksLead) {
    rows.push({ groupId: 'src-lead', height: 42, innerGap: 0, keepWithNext: false });
  }
  (blocks || []).forEach((blk, bIdx) => {
    if (!blk) return;
    if (blk.kind === 'h2' || blk.kind === 'h3') {
      const isH2 = blk.kind === 'h2';
      ctx.font = isH2 ? '700 17.568px "Newsreader", Georgia, "Songti SC", serif' : '700 16.704px "Newsreader", Georgia, "Songti SC", serif';
      const lh = isH2 ? 23.54 : 22.72;
      wrapTextLines(ctx, blk.text, proseW).forEach((_, lIdx) => {
        rows.push({ groupId: `b${bIdx}`, height: (lIdx === 0 ? 2 : 0) + lh, innerGap: 0, keepWithNext: true });
      });
    } else if (blk.kind === 'p' || blk.kind === 'blockquote') {
      ctx.font = bodyFont;
      wrapTextLines(ctx, blk.text, proseW - (blk.kind === 'blockquote' ? 15 : 0)).forEach(() => {
        rows.push({ groupId: `b${bIdx}`, height: bodyLh, innerGap: 0, keepWithNext: false });
      });
    } else if (blk.kind === 'ul' || blk.kind === 'ol') {
      ctx.font = bodyFont;
      (blk.items || []).forEach((rawIt, itIdx) => {
        const isObj = rawIt !== null && typeof rawIt === 'object';
        const txt = isObj ? String(rawIt.text || '') : String(rawIt || '');
        const indent = isObj && Number(rawIt.depth) > 0 ? 40 : 20;
        wrapTextLines(ctx, txt, proseW - indent).forEach((_, lIdx) => {
          rows.push({ groupId: `b${bIdx}`, height: bodyLh, innerGap: itIdx > 0 && lIdx === 0 ? 4.2 : 0, keepWithNext: false });
        });
      });
    }
    if (bIdx === 0 && hasSourceLinks && !sourceLinksLead) {
      rows.push({ groupId: 'src-after0', height: 42, innerGap: 0, keepWithNext: false });
    }
  });
  if (rows.length === 0) return 1;

  let sheets = 0;
  let cursor = 0;
  while (cursor < rows.length) {
    const cap = sheets === 0 ? leaf0Cap : leafNCap;
    let used = 0;
    let end = cursor;
    let prevGroup = null;
    while (end < rows.length) {
      const r = rows[end];
      const gap = end === cursor ? 0 : (r.groupId !== prevGroup ? 12 : r.innerGap);
      if (end > cursor && used + gap + r.height > cap + 0.5) break;
      used += gap + r.height;
      prevGroup = r.groupId;
      end++;
      if (end === cursor + 1 && used > cap + 0.5) break;
    }
    let trimmed = end;
    while (trimmed > cursor + 1 && rows[trimmed - 1].keepWithNext) trimmed--;
    if (!rows.slice(cursor, trimmed).every((r) => r.keepWithNext)) end = trimmed;
    sheets++;
    cursor = end;
  }
  return sheets;
}

function splitBlockTextIntoWholeSentences(text) {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const rawLines = clean.split('\n').map((l) => l.trim()).filter(Boolean);
  const units = [];
  for (let lIdx = 0; lIdx < rawLines.length; lIdx++) {
    const parts = splitLineIntoSentences(rawLines[lIdx]);
    for (let sIdx = 0; sIdx < parts.length; sIdx++) {
      const prev = units.length > 0 ? units[units.length - 1].text : '';
      const sep = sIdx === 0
        ? (lIdx === 0 ? '' : '\n')
        : (!prev || /[\u3000-\u303f\uff00-\uffef\u4e00-\u9fff]$/.test(prev) ? '' : ' ');
      units.push({ text: parts[sIdx], sepBefore: sep });
    }
  }
  return units;
}

function joinSentenceUnits(units, count) {
  let out = '';
  const limit = Math.min(units.length, Math.max(0, count));
  for (let i = 0; i < limit; i++) {
    out += (i === 0 ? '' : units[i].sepBefore) + units[i].text;
  }
  return out.trim();
}

function isContentBlockKind(kind) {
  return kind === 'p' || kind === 'blockquote' || kind === 'ul' || kind === 'ol';
}

function trimTrailingInvalidBlocks(kept) {
  while (kept.length > 0) {
    const last = kept[kept.length - 1].block;
    if (last.kind === 'h2' || last.kind === 'h3' || blockEndsWithColon(last)) {
      kept.pop();
      continue;
    }
    if (kept.length > 1 && blockAnnouncesUnshownContent(last, [])) {
      kept.pop();
      continue;
    }
    break;
  }
}

function findMaxFittingPrefix(total, fits) {
  let lo = 1;
  let hi = total;
  let best = 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (fits(mid)) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

function selectUnbrokenOpeningBlocks(
  stream,
  {
    mode = 'article',
    maxChars = mode === 'note' ? 760 : 580,
    title = '',
    date = '2026-01-01',
    sourceLinks = [],
    sourceLinksLead = false,
    langKey = 'en',
  } = {}
) {
  const kept = [];
  let chars = 0;
  let proseOrListCount = 0;

  for (let i = 0; i < stream.length; i++) {
    const b = stream[i];
    if (b.kind === 'unsettable') break;
    if (b.kind === 'hr') {
      if (proseOrListCount > 0) break;
      continue;
    }
    if (mode === 'article' && b.kind === 'h2' && proseOrListCount > 0 && chars >= 100) break;
    const len = blockCharLength(b);
    if (proseOrListCount > 0 && chars + len > maxChars) break;
    kept.push({ block: b, streamIdx: i });
    chars += len;
    if (isContentBlockKind(b.kind)) proseOrListCount++;
  }

  for (let i = 1; i < kept.length; i++) {
    if (blockAnnouncesUnshownContent(kept[i].block, kept.slice(i + 1).map((x) => x.block))) {
      kept.length = i;
      break;
    }
  }

  trimTrailingInvalidBlocks(kept);

  const maxPages1440 = mode === 'note' ? MAX_BOOK_PAGES_1440 : MAX_ARTICLE_SHEETS_1440;
  const measurePages1440 = (candBlocks) => (
    mode === 'note'
      ? estimateBookPagesAt1440({ blocks: candBlocks, title, date, sourceLinks, sourceLinksLead, langKey })
      : estimateArticleSheetsAt1440({ blocks: candBlocks, title, sourceLinks, sourceLinksLead })
  );

  while (kept.length > 0 && measurePages1440(kept.map((x) => x.block)) > maxPages1440) {
    if (kept.filter((x) => isContentBlockKind(x.block.kind)).length <= 1) break;
    kept.pop();
    trimTrailingInvalidBlocks(kept);
  }

  let firstBlockSentenceClipped = false;
  if (kept.length > 0 && measurePages1440(kept.map((x) => x.block)) > maxPages1440) {
    const lastIdx = kept.length - 1;
    const firstContentBlk = kept[lastIdx].block;
    const prefixBlocks = kept.slice(0, lastIdx).map((x) => x.block);

    if (firstContentBlk.kind === 'p' || firstContentBlk.kind === 'blockquote') {
      const units = splitBlockTextIntoWholeSentences(firstContentBlk.text);
      if (units.length > 1) {
        let best = findMaxFittingPrefix(
          units.length,
          (mid) => measurePages1440([...prefixBlocks, { ...firstContentBlk, text: joinSentenceUnits(units, mid) }]) <= maxPages1440
        );
        while (best > 1 && /[:：][”’"')\]]*$/.test(joinSentenceUnits(units, best))) best--;
        if (best < units.length) {
          kept[lastIdx] = { ...kept[lastIdx], block: { ...firstContentBlk, text: joinSentenceUnits(units, best) } };
          firstBlockSentenceClipped = true;
        }
      }
    } else if ((firstContentBlk.kind === 'ul' || firstContentBlk.kind === 'ol') && Array.isArray(firstContentBlk.items)) {
      if (firstContentBlk.items.length > 1) {
        let best = findMaxFittingPrefix(
          firstContentBlk.items.length,
          (mid) => measurePages1440([...prefixBlocks, { ...firstContentBlk, items: firstContentBlk.items.slice(0, mid) }]) <= maxPages1440
        );
        while (best > 1 && /[:：][”’"')\]]*$/.test(listItemText(firstContentBlk.items[best - 1]).trim())) best--;
        if (best < firstContentBlk.items.length) {
          kept[lastIdx] = { ...kept[lastIdx], block: { ...firstContentBlk, items: firstContentBlk.items.slice(0, best) } };
          firstBlockSentenceClipped = true;
        }
      }
      const curBlk = kept[lastIdx].block;
      if (curBlk.items.length === 1 && measurePages1440([...prefixBlocks, curBlk]) > maxPages1440) {
        const rawIt0 = curBlk.items[0];
        const units = splitBlockTextIntoWholeSentences(listItemText(rawIt0));
        if (units.length > 1) {
          const makeIt = (cnt) => {
            const clipped = joinSentenceUnits(units, cnt);
            return typeof rawIt0 === 'string' ? clipped : { ...rawIt0, text: clipped };
          };
          const best = findMaxFittingPrefix(
            units.length,
            (mid) => measurePages1440([...prefixBlocks, { ...curBlk, items: [makeIt(mid)] }]) <= maxPages1440
          );
          if (best < units.length) {
            kept[lastIdx] = { ...kept[lastIdx], block: { ...curBlk, items: [makeIt(best)] } };
            firstBlockSentenceClipped = true;
          }
        }
      }
    }
  }

  const blocks = kept.map((x) => x.block);
  let nextIdx = kept.length > 0 ? kept[kept.length - 1].streamIdx + 1 : 0;
  while (nextIdx < stream.length && stream[nextIdx].kind === 'hr') nextIdx++;
  return { blocks, nextBlock: stream[nextIdx] || null, firstBlockSentenceClipped };
}

function flattenBlocksToStrings(blocks) {
  return (blocks || []).map((b) => {
    if (b.kind === 'ul' || b.kind === 'ol') {
      const start = Number(b.start) || 1;
      let topIdx = 0;
      return (b.items || []).map((rawIt) => {
        if (typeof rawIt === 'string') {
          const line = b.kind === 'ol' ? `${start + topIdx}. ${rawIt}` : rawIt;
          topIdx++;
          return line;
        }
        const depth = Number(rawIt?.depth) > 0 ? 1 : 0;
        const listKind = rawIt?.listKind || b.kind;
        const marker = rawIt?.marker !== undefined
          ? String(rawIt.marker)
          : (listKind === 'ol' ? `${start + topIdx}.` : '•');
        if (depth === 0) topIdx++;
        const prefix = depth > 0 ? '  ' : '';
        return listKind === 'ol' && marker ? `${prefix}${marker} ${rawIt.text}` : `${prefix}${rawIt.text}`;
      }).join('\n');
    }
    return b.text || '';
  }).filter(Boolean);
}

function extractOpeningBlocksFromHtml(
  html,
  {
    mode = 'article',
    maxChars = mode === 'note' ? 760 : 580,
    fallbackSummary = '',
    extractNoteSourceLinks = false,
    entryUrl = '/',
    title = '',
    date = '2026-01-01',
    langKey = 'en',
  } = {}
) {
  const { stream, sourceLinks, sourceLinksLead, figureFallbacks } = parseSourceBlockStream(html, { extractNoteSourceLinks, entryUrl });
  const { blocks, nextBlock, firstBlockSentenceClipped } = selectUnbrokenOpeningBlocks(stream, {
    mode,
    maxChars,
    title,
    date,
    sourceLinks,
    sourceLinksLead,
    langKey,
  });
  if (blocks.length > 0) {
    return { blocks, sourceLinks, sourceLinksLead, nextBlock, usedFallback: false, firstBlockSentenceClipped };
  }
  const fallback = String(fallbackSummary || '').trim() || figureFallbacks[0] || '';
  return {
    blocks: fallback ? [{ kind: 'p', text: clipProseAtBoundary(fallback, maxChars) }] : [],
    sourceLinks,
    sourceLinksLead,
    nextBlock,
    usedFallback: true,
    firstBlockSentenceClipped: false,
  };
}

function buildNoteBookData(entry) {
  const resEn = extractOpeningBlocksFromHtml(entry.html || '', {
    mode: 'note',
    maxChars: 760,
    fallbackSummary: entry.summary || entry.title,
    extractNoteSourceLinks: true,
    entryUrl: entry.url,
    title: entry.title,
    date: entry.date,
    langKey: 'en',
  });
  const resZh = entry.zh?.html
    ? extractOpeningBlocksFromHtml(entry.zh.html, {
        mode: 'note',
        maxChars: 760,
        fallbackSummary: entry.zh.summary || entry.summary || entry.zh.title || entry.title,
        extractNoteSourceLinks: true,
        entryUrl: entry.zh.url || entry.url,
        title: entry.zh.title || entry.title,
        date: entry.date,
        langKey: 'zh',
      })
    : null;

  const blocksEn = resEn.blocks;
  const blocksZh = resZh && resZh.blocks.length > 0 ? resZh.blocks : blocksEn;
  const fullEn = flattenBlocksToStrings(blocksEn).join('\n\n').trim();
  const fullZh = flattenBlocksToStrings(blocksZh).join('\n\n').trim() || fullEn;
  const linksEn = resEn.sourceLinks;
  const linksZh = resZh ? (resZh.sourceLinks.length > 0 ? resZh.sourceLinks : linksEn) : linksEn;
  const leadEn = Boolean(resEn.sourceLinksLead);
  const leadZh = resZh && resZh.sourceLinks.length > 0 ? Boolean(resZh.sourceLinksLead) : leadEn;
  const urlEn = entry.url;
  const urlZh = entry.zh?.url || entry.url;

  const singlePages = [
    {
      kicker: { en: entry.date, zh: entry.date },
      heading: { en: entry.title, zh: entry.zh?.title || entry.title },
      blocks: { en: blocksEn, zh: blocksZh },
      body: { en: fullEn, zh: fullZh },
      sourceLinks: { en: linksEn, zh: linksZh },
      ...(leadEn || leadZh ? { sourceLinksLead: { en: leadEn, zh: leadZh } } : {}),
      url: urlEn,
      urlZh,
    },
  ];

  const spreads = [
    {
      left: singlePages[0],
      right: {
        kicker: null,
        heading: null,
        blocks: { en: [], zh: [] },
        body: { en: '', zh: '' },
        sourceLinks: { en: [], zh: [] },
        url: null,
      },
    },
  ];
  return { pages: singlePages, spreads };
}

function classifyProjectGroup(entry) {
  const slug = entry.slug;
  if (['zrobot', 'supernono', 'podcast-cutter-skills'].includes(slug)) return 'voice-hardware';
  if (['10001-wishes', 'mind-imprint', 'knoweia', 'epub-reader-tauri', 'edadreams', 'career-pal', 'cybersiliconvalley'].includes(slug)) return 'learning-apps';
  if (['superpaper', 'lit-flow', 'writeright'].includes(slug)) return 'research-writing';
  return 'agent-systems';
}

buildLabHouseV7.parseSourceBlockStream = parseSourceBlockStream;
buildLabHouseV7.renderInlineKatexToPlainText = renderInlineKatexToPlainText;
buildLabHouseV7.blockAnnouncesUnshownContent = blockAnnouncesUnshownContent;
buildLabHouseV7.selectUnbrokenOpeningBlocks = selectUnbrokenOpeningBlocks;
buildLabHouseV7.flattenBlocksToStrings = flattenBlocksToStrings;
buildLabHouseV7.estimateBookPagesAt1440 = estimateBookPagesAt1440;
buildLabHouseV7.estimateArticleSheetsAt1440 = estimateArticleSheetsAt1440;
buildLabHouseV7.splitBlockTextIntoWholeSentences = splitBlockTextIntoWholeSentences;

export default async function buildLabHouseV7(opts = {}) {
  const root = opts.root || process.cwd();
  const includeDrafts = opts.drafts ?? (process.env.SITE_DRAFTS === '1');
  const pictureWorksPath = process.env.PICTURE_WORKS_MANIFEST
    ? path.resolve(process.env.PICTURE_WORKS_MANIFEST)
    : path.join(root, 'src/_data/pictureWorks.json');
  const [sportsRaw, placesRaw, papersRaw, portfolioRaw, siteRaw, pictureWorksRaw, loadedEntries] = await Promise.all([
    fs.readFile(path.join(root, 'src/_data/sports.json'), 'utf8'),
    opts.places ? Promise.resolve(null) : fs.readFile(path.join(root, 'src/_data/places.json'), 'utf8').catch(() => '[]'),
    fs.readFile(path.join(root, 'src/_data/papers.json'), 'utf8'),
    fs.readFile(path.join(root, 'src/_data/portfolio.json'), 'utf8'),
    fs.readFile(path.join(root, 'src/_data/site.json'), 'utf8'),
    opts.pictureWorks ? Promise.resolve(null) : fs.readFile(pictureWorksPath, 'utf8').catch(() => '{"baseUrl":"","series":[]}'),
    opts.entries ? Promise.resolve(opts.entries) : loadContent(root, { drafts: includeDrafts }),
  ]);
  const publishedEntries = opts.extraEntries ? [...loadedEntries, ...opts.extraEntries] : loadedEntries;

  const rawSports = JSON.parse(sportsRaw);
  const rawPlaces = opts.places ? structuredClone(opts.places) : JSON.parse(placesRaw);
  const rawPapers = JSON.parse(papersRaw);
  const rawPictureWorks = opts.pictureWorks ? structuredClone(opts.pictureWorks) : JSON.parse(pictureWorksRaw);
  validateHouseData({ rawPapers, rawSports, rawPlaces, rawPictureWorks });
  const rawPortfolio = JSON.parse(portfolioRaw);
  const site = JSON.parse(siteRaw);
  const uiEn = locales[0];
  const uiZh = locales[1];

  // -------------------------------------------------------------------------
  // CATEGORY 1A: ARTICLES (all published entries in content/blog & content/reports
  //              with category !== 'personal') -> The Writing Desk stack
  // CATEGORY 1B: PERSONAL WRITING (all published entries with category === 'personal')
  //              -> The Cord-Bound Personal Journal on the Study Window Bench
  // -------------------------------------------------------------------------
  const mapWritingEntryToSheetItem = (e) => {
    const resEn = extractOpeningBlocksFromHtml(e.html, {
      mode: 'article',
      maxChars: 580,
      fallbackSummary: e.summary || e.title,
      extractNoteSourceLinks: true,
      entryUrl: e.url,
      title: e.title,
      date: e.date,
      langKey: 'en',
    });
    const resZh = e.zh
      ? extractOpeningBlocksFromHtml(e.zh.html, {
          mode: 'article',
          maxChars: 580,
          fallbackSummary: e.zh.summary || e.summary || e.zh.title,
          extractNoteSourceLinks: true,
          entryUrl: e.zh.url || e.url,
          title: e.zh.title || e.title,
          date: e.date,
          langKey: 'zh',
        })
      : null;
    const blocksEn = resEn.blocks;
    const blocksZh = resZh && resZh.blocks.length > 0 ? resZh.blocks : blocksEn;
    const openingEn = flattenBlocksToStrings(blocksEn);
    const openingZh = flattenBlocksToStrings(blocksZh);
    const linksEn = resEn.sourceLinks;
    const linksZh = resZh ? (resZh.sourceLinks.length > 0 ? resZh.sourceLinks : linksEn) : linksEn;
    const leadEn = Boolean(resEn.sourceLinksLead);
    const leadZh = resZh && resZh.sourceLinks.length > 0 ? Boolean(resZh.sourceLinksLead) : leadEn;
    return {
      id: `${e.type}-${e.slug}`,
      slug: e.slug,
      type: e.type,
      date: e.date,
      year: e.date.slice(0, 4),
      monthDay: e.date.slice(5).replace('-', '·'),
      lang: e.lang || 'en',
      category: e.category || (e.type === 'reports' ? 'notes' : 'ideas'),
      title: {
        en: e.title,
        zh: e.zh?.title || e.title,
      },
      summary: {
        en: e.summary || '',
        zh: e.zh?.summary || e.summary || '',
      },
      openingBlocks: {
        en: blocksEn,
        zh: blocksZh,
      },
      opening: {
        en: openingEn,
        zh: openingZh,
      },
      ...(linksEn.length > 0 || linksZh.length > 0 ? {
        sourceLinks: { en: linksEn, zh: linksZh },
        ...(leadEn || leadZh ? { sourceLinksLead: { en: leadEn, zh: leadZh } } : {}),
      } : {}),
      url: {
        en: e.url,
        zh: e.zh?.url || e.url,
      },
      readingTime: e.readingTime,
    };
  };

  const groupItemsByYear = (list) => {
    const yearMap = new Map();
    for (const item of list) {
      if (!yearMap.has(item.year)) yearMap.set(item.year, []);
      yearMap.get(item.year).push(item);
    }
    return [...yearMap.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([year, items]) => ({ year, items }));
  };

  const sortedWritingEntries = publishedEntries
    .filter((e) => e.type === 'blog' || e.type === 'reports')
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

  const articleItems = sortedWritingEntries
    .filter((e) => e.category !== 'personal')
    .map(mapWritingEntryToSheetItem);
  const articleGroups = groupItemsByYear(articleItems);

  const personalJournalItems = sortedWritingEntries
    .filter((e) => e.category === 'personal')
    .map(mapWritingEntryToSheetItem);
  const personalJournalGroups = groupItemsByYear(personalJournalItems);

  // -------------------------------------------------------------------------
  // CATEGORY 2: NEWS -> The Newspaper on the Tea Table (direct link to Daily Nuts /today)
  // -------------------------------------------------------------------------

  // -------------------------------------------------------------------------
  // CATEGORY 3: ABOUT ME -> Painted Credential Badge with Lanyard on the Writing Desk
  //             Strictly built from ui.js, biography.js, site.json, places.json ("now"), and portrait.jpg.
  //             Full multi-page curriculum (education, startup/advisory, nonprofits, and 5 press/talk links)
  //             lives in full at /about/ (/zh/about/), linked directly on the back of the badge.
  // -------------------------------------------------------------------------
  const pressLinks = milestones.flatMap((m) =>
    (Array.isArray(m.links) ? m.links : []).map((lk) => ({
      label: { en: lk.en, zh: lk['zh-CN'] || lk.en },
      url: lk.url,
      external: true,
    }))
  );

  const princetonMilestone = milestones.find((m) => m.id === 'princeton');
  const rawPlacesList = Array.isArray(rawPlaces) ? rawPlaces : (rawPlaces?.cards || []);
  const configuredNowId = (!Array.isArray(rawPlaces) && typeof rawPlaces?.now === 'string' && rawPlaces.now.trim())
    ? rawPlaces.now.trim()
    : 'pin-princeton';
  const configuredNowObj = (!Array.isArray(rawPlaces) && rawPlaces?.now && typeof rawPlaces.now === 'object')
    ? rawPlaces.now
    : rawPlacesList.find((p) => p.id === configuredNowId);

  const whereNowText = (configuredNowId === 'pin-princeton' && princetonMilestone)
    ? {
        en: `${princetonMilestone.en.title}\nVisiting Student Research Collaborator · ${princetonMilestone.en.period.replace(/[-–]/g, '\u2060–\u2060')}`,
        zh: `${princetonMilestone['zh-CN'].title}\n访问学生研究合作者 · ${princetonMilestone['zh-CN'].period.replace(/[-–]/g, '\u2060–\u2060')}`,
      }
    : {
        en: configuredNowObj?.badgeNow?.en || configuredNowObj?.place?.en || 'Princeton University',
        zh: configuredNowObj?.badgeNow?.['zh-CN'] || configuredNowObj?.place?.['zh-CN'] || configuredNowObj?.place?.zh || '普林斯顿大学',
      };

  const stripLeadSentence = (txt, sepRe) => {
    const idx = txt.search(sepRe);
    return idx >= 0 ? txt.slice(idx + 1).trim() : txt.trim();
  };
  const researchSentenceEn = stripLeadSentence(uiEn.heroText, /\.\s+/);
  const productSentenceEn = (uiEn.aboutMore.split(/\.\s+/)[0] || uiEn.aboutMore).replace(/\.?$/, '.');
  const researchSentenceZh = stripLeadSentence(uiZh.heroText, /。/);
  const productSentenceZh = `${(uiZh.aboutMore.split('。')[0] || uiZh.aboutMore).replace(/。?$/, '')}。`;

  const badgeBackLinks = [
    {
      id: 'about',
      label: { en: 'Full Experience', zh: '完整履历' },
      url: '/about/',
      urlZh: '/zh/about/',
      external: false,
    },
    {
      id: 'cv-en',
      label: { en: 'CV (English)', zh: '英文简历' },
      url: '/assets/resumes/Yuxin_Hou_Resume_EN.pdf',
      external: true,
    },
    {
      id: 'cv-zh',
      label: { en: 'CV (Chinese)', zh: '中文简历' },
      url: '/assets/resumes/Hou_Yuxin_Resume_CN.pdf',
      external: true,
    },
    {
      id: 'scholar',
      label: { en: 'Google Scholar', zh: 'Google Scholar' },
      url: 'https://scholar.google.com/citations?user=NX7qkNAAAAAJ',
      external: true,
    },
    {
      id: 'github',
      label: { en: 'GitHub', zh: 'GitHub' },
      url: site.github,
      external: true,
    },
    {
      id: 'email',
      label: { en: site.email, zh: site.email },
      url: `mailto:${site.email}`,
      external: false,
    },
    {
      id: 'chat',
      label: { en: 'AI Companion', zh: 'AI 作品集助手' },
      url: '/chat/',
      urlZh: '/zh/chat/',
      external: false,
    },
  ];

  const personalBadge = {
    portrait: '/assets/portrait.jpg',
    front: {
      name: { en: 'Yuxin Hou', zh: '侯煜欣' },
      altName: { en: '侯煜欣', zh: 'Yuxin Hou' },
      role: {
        en: 'PhD student in Sociology · Peking University',
        zh: '北京大学 · 社会学博士生',
      },
      identity: {
        en: uiEn.identity,
        zh: uiZh.identity,
      },
      now: whereNowText,
    },
    back: {
      intro: {
        en: `${researchSentenceEn} ${productSentenceEn}`,
        zh: `${researchSentenceZh}${productSentenceZh}`,
      },
      links: badgeBackLinks,
    },
    directoryLinks: [...badgeBackLinks, ...pressLinks],
  };

  // -------------------------------------------------------------------------
  // CATEGORY 4: RESEARCH PAPERS -> Two-Drawer Oak Filing Cabinet
  // -------------------------------------------------------------------------
  const publishedTabLabels = {
    'trust-imputation': { en: 'CFPS Trust Imputation (QJIP)', zh: '国际信任民调插补（国际政治科学）' },
    'nlp-review': { en: 'NLP for Social Science (CJS)', zh: '社会科学自然语言处理综述（CJS）' },
    'talent-policy': { en: 'Talent Policy Diffusion (2002–21)', zh: '人才强国战略政策扩散量化研究' },
    'education-policy': { en: 'Education Strategy Diffusion (12,356 Docs)', zh: '教育强国战略政策扩散特征研究' },
    'dual-governance': { en: 'Discipline–Major Dual Governance', zh: '学科—专业二元治理体系改革' },
  };

  const publishedEarLabels = {
    'trust-imputation': { en: 'CFPS Trust', zh: '国际信任插补' },
    'nlp-review': { en: 'NLP Review', zh: '社科NLP综述' },
    'talent-policy': { en: 'Talent Policy', zh: '人才政策扩散' },
    'education-policy': { en: 'Edu Strategy', zh: '教育政策扩散' },
    'dual-governance': { en: 'Governance', zh: '学科二元治理' },
  };

  const publishedPapers = rawPapers.published.map((p) => ({
    id: p.id,
    tabLabel: publishedTabLabels[p.id] || { en: p.title.en, zh: p.title['zh-CN'] },
    earLabel: resolvePaperEarLabel(p, publishedEarLabels),
    year: p.year,
    onlineYear: p.onlineYear || p.year,
    title: { en: p.title.en, zh: p.title['zh-CN'] },
    authors: { en: p.authors.en.join(', '), zh: p.authors['zh-CN'].join('、') },
    journal: { en: p.journal.en, zh: p.journal['zh-CN'] },
    volume: p.volume,
    doi: p.doi,
    url: p.doi
      ? (p.id === 'nlp-review' ? '/research/#nlp-review' : p.id === 'trust-imputation' ? '/research/#trust-imputation' : `https://doi.org/${p.doi}`)
      : `/research/#${p.id}`,
    externalUrl: p.abstractURL || (p.doi ? `https://doi.org/${p.doi}` : null),
    readingListUrl: p.readingListUrl || null,
    abstract: p.abstract
      ? { en: p.abstract.en, zh: p.abstract['zh-CN'] }
      : { en: '', zh: '' },
  }));

  const opinionPortfolioEntry = (rawPortfolio.research || []).find((r) => r.slug === 'opinion-correlation') || null;

  const workingTabLabels = {
    'opinion-structures': { en: 'Cross-Society Opinion Structures', zh: '跨社会民调与社媒意见结构比较' },
    'friends-polarization': { en: 'Friendship Paradox & Polarization', zh: '无标度网络感知偏差与在线极化' },
    'gender-norms': { en: 'Embedding Gender Norms', zh: '性别规范表征研究（合作工作论文）' },
    'gender-participation': { en: 'Gendered Weibo Participation', zh: '微博公共事务与娱乐传播性别差异' },
    'ai-superpowers': { en: 'Race Between AI Superpowers', zh: '中美人工智能竞争力因素比较' },
  };

  const workingEarLabels = {
    'opinion-structures': { en: 'Opinions', zh: '意见结构比较' },
    'friends-polarization': { en: 'Polarization', zh: '网络感知极化' },
    'gender-norms': { en: 'Gender', zh: '性别规范表征' },
    'gender-participation': { en: 'Weibo', zh: '微博性别参与' },
    'ai-superpowers': { en: 'AI Race', zh: '中美AI竞争力' },
  };

  const workingPapers = rawPapers.working.map((p) => {
    let url = '/research/';
    let repoUrl = null;
    let note = { en: '', zh: '' };
    if (p.id === 'opinion-structures' && opinionPortfolioEntry) {
      url = '/research/#opinion-structures';
      repoUrl = opinionPortfolioEntry.url || null;
      const enParts = [opinionPortfolioEntry.summary, opinionPortfolioEntry.note].filter(Boolean);
      const zhParts = [opinionPortfolioEntry.zh?.summary, opinionPortfolioEntry.zh?.note].filter(Boolean);
      note = {
        en: enParts.join(' '),
        zh: zhParts.join(''),
      };
    } else if (p.id === 'friends-polarization') {
      url = '/research/#friends-polarization';
    }
    if (!note.en && p.alphabetical) {
      note = { en: 'Authors in alphabetical order.', zh: '作者按字母顺序排列。' };
    } else if (!note.en && p.translated) {
      note = { en: 'In Chinese; English title translated for this website.', zh: '' };
    }
    return {
      id: p.id,
      tabLabel: workingTabLabels[p.id] || { en: p.title.en, zh: p.title['zh-CN'] },
      earLabel: resolvePaperEarLabel(p, workingEarLabels),
      title: { en: p.title.en, zh: p.title['zh-CN'] },
      authors: { en: p.authors.en.join(', '), zh: p.authors['zh-CN'].join('、') },
      url,
      repoUrl,
      note,
    };
  });

  // -------------------------------------------------------------------------
  // CATEGORY 5: READING NOTES -> Walnut Bookshelf (Strictly 1 book per note in content/notes!)
  //             Zero blank books, zero cited-essay duplicates; remaining painted books are scenery.
  // -------------------------------------------------------------------------
  const spinePalette = [
    { spineColor: '#245963', spineBand: '#DFB968' },
    { spineColor: '#7D3527', spineBand: '#E8C985' },
    { spineColor: '#2E5266', spineBand: '#E0C078' },
    { spineColor: '#45684C', spineBand: '#DFC383' },
    { spineColor: '#765124', spineBand: '#E8CB88' },
    { spineColor: '#5B493B', spineBand: '#C9B38C' },
  ];

  const noteEntries = publishedEntries
    .filter((e) => e.type === 'notes')
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));

  const bookshelfBooks = noteEntries.map((note, idx) => {
    const pal = spinePalette[idx % spinePalette.length];
    const shortRaw = note.title.split(/[：:—–-]/)[0].trim().slice(0, 14);
    const noteBook = buildNoteBookData(note);
    return {
      id: `note-${note.slug}`,
      slug: note.slug,
      date: note.date,
      spineColor: pal.spineColor,
      spineBand: pal.spineBand,
      spineTitle: {
        en: shortRaw || note.slug,
        zh: (note.zh?.title || note.title).split(/[：:—–-]/)[0].trim().slice(0, 12),
      },
      title: {
        en: note.title,
        zh: note.zh?.title || note.title,
      },
      author: { en: `Yuxin Hou · ${note.date}`, zh: `侯煜欣 · ${note.date}` },
      url: note.url,
      urlZh: note.zh?.url || note.url,
      pages: noteBook.pages,
      spreads: noteBook.spreads,
    };
  });

  // -------------------------------------------------------------------------
  // CATEGORY 6: PROJECTS (all published entries in content/projects, hardware too!)
  //             -> The Computer in the Workshop (one calm ordered list, nowhere else)
  // -------------------------------------------------------------------------
  const projectGroupMeta = [
    { id: 'learning-apps', label: { en: 'Learning & Reading', zh: '学习与阅读应用' }, shortLabel: { en: 'Learning', zh: '学习与阅读' }, compactLabel: { en: 'Learn', zh: '学习' } },
    { id: 'agent-systems', label: { en: 'Agent & Dev Systems', zh: 'Agent 与开发工具' }, shortLabel: { en: 'Agents', zh: '开发工具' }, compactLabel: { en: 'Agents', zh: '工具' } },
    { id: 'research-writing', label: { en: 'Research & Writing', zh: '学术与写作工作流' }, shortLabel: { en: 'Research', zh: '学术与写作' }, compactLabel: { en: 'Research', zh: '学术' } },
    { id: 'voice-hardware', label: { en: 'Voice, Media & Hardware', zh: '语音、播客与硬件' }, shortLabel: { en: 'Voice & HW', zh: '语音与硬件' }, compactLabel: { en: 'Hardware', zh: '硬件' } },
  ];

  const games = buildGamesList();
  const gamesBySlug = new Map(games.map((g) => [g.slug, g]));
  const hasGames = games.length > 0;

  const projectItems = publishedEntries
    .filter((e) => e.type === 'projects')
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
    .map((e) => {
      const grp = classifyProjectGroup(e);
      const matchedGame = gamesBySlug.get(e.slug) || null;
      const extLinks = matchedGame
        ? [{ label: matchedGame.playLabel.en, url: matchedGame.url }, ...(Array.isArray(e.links) ? e.links : [])]
        : (Array.isArray(e.links) ? e.links : []);
      return {
        id: e.slug,
        slug: e.slug,
        cmd: e.slug,
        group: grp,
        date: e.date,
        featured: Boolean(e.featured),
        name: matchedGame
          ? {
              en: matchedGame.title.en,
              zh: matchedGame.title.zh,
            }
          : {
              en: e.title,
              zh: e.zh?.title || e.title,
            },
        summary: matchedGame
          ? {
              en: matchedGame.line.en,
              zh: matchedGame.line.zh,
            }
          : {
              en: e.summary || '',
              zh: e.zh?.summary || e.summary || '',
            },
        url: e.url,
        urlZh: e.zh?.url || e.url,
        externalLinks: extLinks.map((l) => ({
          label: l.label,
          url: l.url,
          ...(l.urlZh ? { urlZh: l.urlZh } : {}),
        })),
      };
    });

  const projectGroups = projectGroupMeta
    .map((g) => ({
      ...g,
      items: projectItems.filter((p) => p.group === g.id),
    }))
    .filter((g) => g.items.length > 0);

  // -------------------------------------------------------------------------
  // CATEGORY 7: PODCAST -> Emergence FM Painted Open-Reel Tape Recorder & Reel-Box Card
  // -------------------------------------------------------------------------
  const podcastDeck = {
    podcastUrl: 'https://www.xiaoyuzhoufm.com/podcast/69c0cc5b52e635e0091de4fe',
    title: { en: '《涌现FM》 · Emergence FM', zh: '《涌现FM》' },
    sentence: null,
    listenLabel: {
      en: 'Listen on Xiaoyuzhou',
      zh: '在小宇宙收听',
    },
  };

  // -------------------------------------------------------------------------
  // CATEGORY 8: SPORT -> Alpine Mountain Door (strictly sports.json + disciplines, zero blog duplication!)
  // -------------------------------------------------------------------------
  const races = rawSports.map((r, idx) => {
    const isTri = /铁人三项|Triathlon/i.test((r.name?.en || '') + (r.name?.['zh-CN'] || ''));
    const parsedKm = Number(((r.distance?.en || '').match(/(\d+(?:\.\d+)?)\s*km/i) || [])[1] || 0);
    return {
      id: `race-${idx + 1}`,
      date: r.date,
      name: { en: r.name.en, zh: r.name['zh-CN'] || r.name.en },
      distance: { en: r.distance.en, zh: r.distance['zh-CN'] || r.distance.en },
      discipline: isTri
        ? { en: 'Standard Triathlon', zh: '标准距离铁三' }
        : { en: 'Trail Run', zh: '山野越野跑' },
      isTriathlon: isTri,
      url: r.url || null,
      km: parsedKm,
      dnf: /DNF/i.test(r.distance?.en || ''),
    };
  });

  // -------------------------------------------------------------------------
  // CATEGORY 9: PLACES -> Milky Way Travel Globe (dynamically built from places.json + biography.js + sports.json!)
  // -------------------------------------------------------------------------
  const milestoneMap = new Map(milestones.map((m) => [m.id, m]));
  const rawPlacesCards = Array.isArray(rawPlaces) ? rawPlaces : (rawPlaces?.cards || []);

  const formatJourneyStops = (stops, lang) => {
    if (!Array.isArray(stops) || stops.length <= 1) return '';
    const pick = (b) => (lang === 'zh' ? (b?.['zh-CN'] || b?.zh || b?.en || '') : (b?.en || ''));
    const hasCountry = stops.some((s) => s.country);
    if (!hasCountry) {
      return stops.map((s) => pick(s.name)).filter(Boolean).join(' — ');
    }
    const groups = [];
    for (const st of stops) {
      const cName = st.country ? pick(st.country) : '';
      const sName = pick(st.name);
      if (!sName) continue;
      const last = groups[groups.length - 1];
      if (cName && last && last.country === cName) {
        last.items.push(sName);
      } else {
        groups.push({ country: cName, items: [sName] });
      }
    }
    return groups
      .map((g) => {
        if (!g.country || (g.items.length === 1 && g.items[0] === g.country)) {
          return g.items.join(' · ');
        }
        return lang === 'zh'
          ? `${g.country}（${g.items.join(' · ')}）`
          : `${g.country} (${g.items.join(' · ')})`;
      })
      .join(' — ');
  };

  const CHINA_ROLE_LABELS = {
    home: { en: 'home', zh: '家乡' },
    favourite: { en: 'favourite', zh: '最爱' },
    'study-work': { en: 'study & work', zh: '求学与工作' },
  };

  const formatChinaProvinces = (provinces, lang) => {
    if (!Array.isArray(provinces) || provinces.length === 0) return '';
    return provinces
      .map((pr) => {
        const nm = lang === 'zh' ? (pr.name?.['zh-CN'] || pr.name?.zh || pr.name?.en) : pr.name?.en;
        const roleObj = pr.role ? CHINA_ROLE_LABELS[pr.role] : null;
        if (!roleObj) return nm;
        return `${nm} ${roleObj[lang]}`;
      })
      .filter(Boolean)
      .join(' · ');
  };

  const buildJourneyCountryRows = (rawStops) => {
    const groups = [];
    for (const st of rawStops) {
      const cEn = st.country?.en || '';
      const cZh = st.country?.['zh-CN'] || st.country?.zh || cEn;
      const sEn = st.name?.en || st.id;
      const sZh = st.name?.['zh-CN'] || st.name?.zh || sEn;
      const last = groups[groups.length - 1];
      if (cEn && last && last.country.en === cEn) {
        last.stops.push({ en: sEn, zh: sZh });
      } else {
        groups.push({
          country: { en: cEn, zh: cZh },
          stops: [{ en: sEn, zh: sZh }],
        });
      }
    }
    return groups.map((g) => {
      // Avoid repeating city-state names like "Singapore  Singapore"
      if (g.stops.length === 1 && g.country.en && g.stops[0].en === g.country.en) {
        return { country: g.country, stops: [] };
      }
      return g;
    });
  };

  const formatMilestoneStationLine = (m, lang) => {
    const item = lang === 'zh' ? m['zh-CN'] : m.en;
    let title = String(item.title || '');
    const desc = String(item.description || '');
    const dotIdx = title.lastIndexOf(' · ');
    if (dotIdx > 0) {
      const tail = title.slice(dotIdx + 3).trim();
      if (tail && desc.toLowerCase().includes(tail.toLowerCase())) {
        title = title.slice(0, dotIdx).trim();
      }
    }
    return lang === 'zh'
      ? `${item.period} · ${title}：${desc}`
      : `${item.period} · ${title}: ${desc}`;
  };

  const chinaWashProvinces = [];
  const rawStudyPinDefs = [];

  const basePins = rawPlacesCards.map((pl, idx) => {
    const cardId = pl.id || `pin-place-${idx + 1}`;
    const mIds = Array.isArray(pl.milestoneIds) ? pl.milestoneIds : [];
    const linked = mIds.map((id) => milestoneMap.get(id)).filter(Boolean);
    const noteLinesEn = pl.note?.en
      ? String(pl.note.en).split('\n').map((s) => s.trim()).filter(Boolean)
      : linked.map((m) => formatMilestoneStationLine(m, 'en'));
    const noteLinesZh = (pl.note?.['zh-CN'] || pl.note?.zh)
      ? String(pl.note['zh-CN'] || pl.note.zh).split('\n').map((s) => s.trim()).filter(Boolean)
      : linked.map((m) => formatMilestoneStationLine(m, 'zh'));
    const noteEn = noteLinesEn.join('\n');
    const noteZh = noteLinesZh.join('\n');

    const stops = Array.isArray(pl.stops)
      ? pl.stops.map((st) => {
          if (st.pin) {
            rawStudyPinDefs.push({
              id: st.pin.id,
              cardId,
              kind: st.pin.kind || 'campus',
              lat: st.lat,
              lon: st.lon,
            });
          }
          return {
            id: st.id,
            lat: st.lat,
            lon: st.lon,
            name: {
              en: st.name?.en || st.id,
              zh: st.name?.['zh-CN'] || st.name?.zh || st.name?.en || st.id,
            },
          };
        })
      : [];

    const provinces = Array.isArray(pl.provinces) ? pl.provinces : [];
    for (const pr of provinces) {
      chinaWashProvinces.push({ id: pr.id, role: pr.role || null });
      if (pr.pin) {
        rawStudyPinDefs.push({
          id: pr.pin.id,
          cardId,
          kind: pr.pin.kind || 'campus',
          lat: pr.pin.lat,
          lon: pr.pin.lon,
        });
      }
    }

    let frontLayout = null;
    if (stops.length > 1) {
      const hasCountry = pl.stops.some((s) => s.country);
      frontLayout = hasCountry
        ? { mode: 'countries', rows: buildJourneyCountryRows(pl.stops) }
        : { mode: 'stops', items: stops.map((s) => s.name) };
    } else if (provinces.length > 0) {
      const featured = [];
      const others = [];
      for (const pr of provinces) {
        const nm = {
          en: pr.name?.en || pr.id,
          zh: pr.name?.['zh-CN'] || pr.name?.zh || pr.name?.en || pr.id,
        };
        const roleObj = pr.role ? CHINA_ROLE_LABELS[pr.role] : null;
        if (roleObj) {
          featured.push({ name: nm, role: roleObj });
        } else {
          others.push(nm);
        }
      }
      frontLayout = { mode: 'china', featured, others };
    }

    const showRouteDrawing = cardId === 'journey-britain' || cardId === 'journey-singapore-malaysia';

    const frontPlacesEn = stops.length > 1
      ? formatJourneyStops(pl.stops, 'en')
      : provinces.length > 0
        ? formatChinaProvinces(provinces, 'en')
        : '';
    const frontPlacesZh = stops.length > 1
      ? formatJourneyStops(pl.stops, 'zh')
      : provinces.length > 0
        ? formatChinaProvinces(provinces, 'zh')
        : '';

    const hasBack = Boolean(noteEn || noteZh || pl.url);
    const dirNoteEn = [frontPlacesEn, noteLinesEn.join(' ')].filter(Boolean).join(' — ');
    const dirNoteZh = [frontPlacesZh, noteLinesZh.join(' ')].filter(Boolean).join(' — ');

    return {
      id: cardId,
      aliases: Array.isArray(pl.aliases) ? pl.aliases : [],
      lat: typeof pl.lat === 'number' ? pl.lat : 35.0,
      lon: typeof pl.lon === 'number' ? pl.lon : 105.0,
      zoom: typeof pl.zoom === 'number' ? pl.zoom : 1.0,
      region: pl.region || (pl.lon >= 73 && pl.lon <= 136 && pl.lat >= 18 && pl.lat <= 54 ? 'china' : 'global'),
      kind: pl.kind || 'campus',
      place: {
        en: pl.place?.en || cardId,
        zh: pl.place?.['zh-CN'] || pl.place?.zh || pl.place?.en || cardId,
      },
      period: pl.period || '',
      frontPlaces: {
        en: frontPlacesEn,
        zh: frontPlacesZh,
      },
      ...(frontLayout ? { frontLayout } : {}),
      ...(showRouteDrawing ? { showRouteDrawing: true } : {}),
      hasBack,
      note: {
        en: noteEn || '',
        zh: noteZh || '',
      },
      noteLines: {
        en: noteLinesEn,
        zh: noteLinesZh,
      },
      dirNote: {
        en: dirNoteEn,
        zh: dirNoteZh,
      },
      ...(stops.length > 0 ? { stops } : {}),
      ...(provinces.length > 0 ? { provinceCount: provinces.length } : {}),
      url: pl.url || null,
    };
  });

  const racePlaceGroups = new Map();
  rawSports.forEach((r, idx) => {
    const key = r.placeId || (r.place?.en ? `pin-${r.place.en.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : `pin-race-${idx + 1}`);
    if (!racePlaceGroups.has(key)) {
      const lat = typeof r.lat === 'number' ? r.lat : (30.5 + ((idx * 3.7) % 12));
      const lon = typeof r.lon === 'number' ? r.lon : (103.0 + ((idx * 5.3) % 19));
      racePlaceGroups.set(key, {
        id: key,
        lat,
        lon,
        region: r.region || (lon >= 73 && lon <= 136 && lat >= 18 && lat <= 54 ? 'china' : 'global'),
        kind: 'mountain',
        place: {
          en: r.place?.en || r.name?.en || `Course ${idx + 1}`,
          zh: r.place?.['zh-CN'] || r.place?.zh || r.name?.['zh-CN'] || r.name?.en || `赛道 ${idx + 1}`,
        },
        races: [],
      });
    }
    racePlaceGroups.get(key).races.push(r);
  });

  const sportPins = [...racePlaceGroups.values()].map((grp) => {
    const ordered = [...grp.races].sort((a, b) => a.date.localeCompare(b.date));
    const period = ordered.map((x) => x.date).join(' & ');
    const noteEn = ordered
      .map((x) => `${x.name.en} (${x.distance.en}, ${x.date})`)
      .join('; ') + '.';
    const noteZh = ordered
      .map((x) => `${x.date} ${x.name['zh-CN'] || x.name.en}（${x.distance['zh-CN'] || x.distance.en}）`)
      .join('；') + '。';
    const firstWithUrl = grp.races.find((x) => x.url);
    return {
      id: grp.id,
      aliases: [],
      lat: grp.lat,
      lon: grp.lon,
      zoom: 1.45,
      region: grp.region,
      kind: 'mountain',
      place: grp.place,
      period,
      frontPlaces: { en: '', zh: '' },
      hasBack: true,
      note: { en: noteEn, zh: noteZh },
      dirNote: { en: noteEn, zh: noteZh },
      url: firstWithUrl?.url || null,
    };
  });

  const allCards = [...basePins, ...sportPins];
  let resolvedNow = null;
  for (const c of allCards) {
    if (c.id === configuredNowId) {
      resolvedNow = { id: configuredNowId, cardId: c.id, lat: c.lat, lon: c.lon };
      break;
    }
    if (Array.isArray(c.aliases) && c.aliases.includes(configuredNowId)) {
      const subPin = rawStudyPinDefs.find((sp) => sp.id === configuredNowId);
      resolvedNow = {
        id: configuredNowId,
        cardId: c.id,
        lat: subPin ? subPin.lat : c.lat,
        lon: subPin ? subPin.lon : c.lon,
      };
      break;
    }
    if (Array.isArray(c.stops)) {
      const st = c.stops.find((s) => s.id === configuredNowId);
      if (st) {
        resolvedNow = { id: configuredNowId, cardId: c.id, lat: st.lat, lon: st.lon };
        break;
      }
    }
  }
  if (!resolvedNow) {
    const rawOwnerProvCard = rawPlacesCards.find((pl) =>
      Array.isArray(pl.provinces) && pl.provinces.some((pr) => pr.id === configuredNowId || pr.pin?.id === configuredNowId)
    );
    if (rawOwnerProvCard) {
      const pr = rawOwnerProvCard.provinces.find((p) => p.id === configuredNowId || p.pin?.id === configuredNowId);
      resolvedNow = {
        id: configuredNowId,
        cardId: rawOwnerProvCard.id,
        lat: pr?.pin?.lat ?? rawOwnerProvCard.lat,
        lon: pr?.pin?.lon ?? rawOwnerProvCard.lon,
      };
    }
  }
  if (!resolvedNow && !Array.isArray(rawPlaces) && rawPlaces?.now) {
    throw new Error(`places.json: "now" field "${configuredNowId}" does not match any card, stop, province, or pin id.`);
  }
  if (!resolvedNow && allCards.length > 0) {
    resolvedNow = { id: allCards[0].id, cardId: allCards[0].id, lat: allCards[0].lat, lon: allCards[0].lon };
  }

  // Also add any standalone campus/community cards (Other than the active "now" location) to globeStudyPins
  for (const c of basePins) {
    if ((c.kind === 'campus' || c.kind === 'community') && (!resolvedNow || c.id !== resolvedNow.cardId)) {
      rawStudyPinDefs.push({
        id: c.id,
        cardId: c.id,
        kind: c.kind,
        lat: c.lat,
        lon: c.lon,
      });
    }
  }
  const globeStudyPins = rawStudyPinDefs.filter(
    (sp) => !resolvedNow || Math.hypot(sp.lat - resolvedNow.lat, sp.lon - resolvedNow.lon) > 0.05
  );

  const nowCard = resolvedNow ? allCards.find((c) => c.id === resolvedNow.cardId) : null;
  const orderedCards = nowCard
    ? [nowCard, ...allCards.filter((c) => c.id !== nowCard.id)]
    : allCards;
  const travelPins = orderedCards.map((c) => ({
    ...c,
    isNow: Boolean(resolvedNow && c.id === resolvedNow.cardId),
  }));

  // -------------------------------------------------------------------------
  // CATEGORY: PICTURE WORKS (Studio Portfolio Box & Easel)
  // Empty state: when series.length === 0, studio-portfolio is omitted so the
  // painted wooden portfolio box remains a quiet room object without a plate.
  // -------------------------------------------------------------------------
  const normalizeOptionalBilingual = (val) => {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'string') {
      const t = val.trim();
      return t ? { en: t, zh: t } : null;
    }
    const en = String(val.en ?? val['zh-CN'] ?? val.zh ?? '').trim();
    const zh = String(val['zh-CN'] ?? val.zh ?? val.en ?? '').trim();
    return (en || zh) ? { en: en || zh, zh: zh || en } : null;
  };

  const pictureBaseUrl = String(rawPictureWorks?.baseUrl || '').trim().replace(/\/+$/, '');
  const normalizedPictureSeries = (rawPictureWorks?.series || []).map((s) => ({
    id: s.id.trim(),
    name: normalizeOptionalBilingual(s.name) || { en: s.id.trim(), zh: s.id.trim() },
    works: s.works.map((w) => ({
      id: w.id.trim(),
      width: w.width,
      height: w.height,
      title: normalizeOptionalBilingual(w.title),
      year: (w.year !== null && w.year !== undefined && String(w.year).trim() !== '') ? String(w.year).trim() : null,
      note: normalizeOptionalBilingual(w.note),
      alt: normalizeOptionalBilingual(w.alt) || { en: w.id.trim(), zh: w.id.trim() },
      sizes: [...w.sizes]
        .map((sz) => ({ w: sz.w, h: sz.h, path: sz.path.trim().replace(/^\/+/, '') }))
        .sort((a, b) => Math.max(a.w, a.h) - Math.max(b.w, b.h)),
    })),
  }));
  const pictureWorks = {
    baseUrl: pictureBaseUrl,
    totalSeries: normalizedPictureSeries.length,
    totalWorks: normalizedPictureSeries.reduce((sum, s) => sum + s.works.length, 0),
    series: normalizedPictureSeries,
  };
  const hasPictureWorks = pictureWorks.series.length > 0;

  // -------------------------------------------------------------------------
  // ROOMS & STATIONS (3 Active Wings; AI Factory Doors Stay Closed as Scenery)
  // -------------------------------------------------------------------------
  const dailyNutsUrl = 'https://dailynuts.houyx15.workers.dev/today';

  const rooms = [
    {
      id: 'study',
      name: { en: 'The Study', zh: '书房' },
      shortTab: { en: 'Study', zh: '书房' },
      defaultMobileScrollFrac: 0.684,
      subtitle: {
        en: 'Reading notes on the shelf, research papers in the oak cabinet, Daily Nuts on the tea table, articles and personal badge on the desk, and personal journal on the window bench',
        zh: '书架读书笔记、橡木柜学术论文、茶几每日坚果报纸、书桌文章稿叠与个人工牌、窗边随笔本',
      },
      art: '/assets/lab/v7/art/study-v7.webp',
      grid: { col: 0, row: 0 },
      floorplanBox: { x: 0.16, y: 0.08, w: 0.36, h: 0.42 },
      floorplanPlate: { x: 0.272, y: 0.232, skewY: -0.48, material: 'wall-plaque', text: { en: 'Study', zh: '书房' } },
      labelPos: { x: 0.272, y: 0.232 },
      doors: [
        {
          id: 'door-study-to-studio',
          to: 'studio',
          kind: 'interior',
          shortTitle: { en: 'Studio', zh: '画室' },
          label: { en: 'Glass-Paned Door to Studio & Podcast', zh: '通往画室与播客角的玻璃木门' },
          box: { x: 0.055, y: 0.23, w: 0.14, h: 0.49 },
          plate: { x: 0.127, y: 0.573, panelSpan: [0.092, 0.160], skewY: 0.025, material: 'brass', text: { en: 'Studio', zh: '画室' } },
          leaf: { x0: 0.072, yTop0: 0.262, yBot0: 0.720, x1: 0.188, yTop1: 0.274, yBot1: 0.715, wall: 'left', hinge: 'left', maxAngle: 0.78 },
        },
        {
          id: 'door-study-to-workshop',
          to: 'workshop',
          kind: 'interior',
          shortTitle: { en: 'Workshop', zh: '工坊' },
          label: { en: 'Oak Door to Workshop', zh: '通往工坊的橡木门' },
          box: { x: 0.822, y: 0.21, w: 0.14, h: 0.64 },
          plate: { x: 0.893, y: 0.568, panelSpan: [0.862, 0.925], skewY: -0.028, material: 'brass', text: { en: 'Workshop', zh: '工坊' } },
          leaf: { x0: 0.838, yTop0: 0.264, yBot0: 0.808, x1: 0.946, yTop1: 0.252, yBot1: 0.840, wall: 'right', hinge: 'right' },
        },
      ],
    },
    {
      id: 'workshop',
      name: { en: 'Workshop', zh: '工坊' },
      shortTab: { en: 'Workshop', zh: '工坊' },
      defaultMobileScrollFrac: 0.606,
      subtitle: hasGames
        ? {
            en: 'Projects on the vintage computer, games on the handheld console, and outdoor sports beyond the mountain door',
            zh: '老式电脑中的全部项目、掌机与卡带架上的游戏，以及雪山木门外的户外运动记录',
          }
        : {
            en: 'Projects on the vintage computer and outdoor sports beyond the mountain door',
            zh: '老式电脑中的全部项目，以及雪山木门外的户外运动记录',
          },
      art: '/assets/lab/v7/art/workshop-v7.webp',
      grid: { col: 1, row: 0 },
      floorplanBox: { x: 0.53, y: 0.14, w: 0.37, h: 0.40 },
      floorplanPlate: { x: 0.767, y: 0.283, skewY: 0.48, material: 'wall-plaque', text: { en: 'Workshop', zh: '工坊' } },
      labelPos: { x: 0.767, y: 0.283 },
      doors: [
        {
          id: 'door-workshop-to-study',
          to: 'study',
          kind: 'interior',
          shortTitle: { en: 'Study', zh: '书房' },
          label: { en: 'Oak Door to The Study', zh: '返回书房的橡木门' },
          box: { x: 0.055, y: 0.21, w: 0.14, h: 0.66 },
          plate: { x: 0.122, y: 0.576, panelSpan: [0.089, 0.155], skewY: 0.035, material: 'brass', text: { en: 'Study', zh: '书房' } },
          leaf: { x0: 0.073, yTop0: 0.250, yBot0: 0.862, x1: 0.178, yTop1: 0.266, yBot1: 0.818, wall: 'left', hinge: 'left' },
        },
        {
          id: 'door-mountains',
          to: 'mountains',
          kind: 'portal-mountain',
          category: 'sport',
          shortTitle: { en: 'Sport', zh: '运动' },
          label: { en: 'Mountain Door · Sport & Trail Log', zh: '雪山木门 · 越野跑与铁三运动记录' },
          box: { x: 0.81, y: 0.20, w: 0.145, h: 0.66 },
          plate: { x: 0.896, y: 0.565, panelSpan: [0.862, 0.933], skewY: -0.035, material: 'brass', text: { en: 'Sport', zh: '运动' } },
          leaf: { x0: 0.8315, yTop0: 0.258, yBot0: 0.811, x1: 0.9435, yTop1: 0.245, yBot1: 0.852, wall: 'right', hinge: 'right' },
        },
      ],
    },
    {
      id: 'studio',
      name: { en: 'Studio & Podcast', zh: '画室与播客角' },
      shortTab: { en: 'Studio', zh: '画室' },
      defaultMobileScrollFrac: 0.622,
      subtitle: hasPictureWorks
        ? {
            en: 'Picture works in the portfolio box and on the easel, Emergence FM on the open-reel tape deck, and places on the globe beyond the starlight door',
            zh: '画匣与画架上的图片作品、开盘录音台上的《涌现FM》播客，以及星盘木门外的足迹地球仪',
          }
        : {
            en: 'Emergence FM on the open-reel tape deck and places on the globe beyond the starlight door',
            zh: '开盘录音台上的《涌现FM》播客，以及星盘木门外的足迹地球仪',
          },
      art: '/assets/lab/v7/art/studio-v7.webp',
      grid: { col: 0, row: 1 },
      floorplanBox: { x: 0.15, y: 0.50, w: 0.36, h: 0.44 },
      floorplanPlate: { x: 0.236, y: 0.550, skewY: -0.48, material: 'wall-plaque', text: { en: 'Studio', zh: '画室' } },
      labelPos: { x: 0.236, y: 0.550 },
      doors: [
        {
          id: 'door-studio-to-study',
          to: 'study',
          kind: 'interior',
          shortTitle: { en: 'Study', zh: '书房' },
          label: { en: 'Glass-Paned Door to The Study', zh: '返回书房的玻璃木门' },
          box: { x: 0.025, y: 0.24, w: 0.135, h: 0.61 },
          plate: { x: 0.102, y: 0.569, panelSpan: [0.064, 0.139], skewY: 0.032, material: 'brass', text: { en: 'Study', zh: '书房' } },
          leaf: { x0: 0.042, yTop0: 0.282, yBot0: 0.836, x1: 0.147, yTop1: 0.295, yBot1: 0.796, wall: 'left', hinge: 'left' },
        },
        {
          id: 'door-galaxy',
          to: 'galaxy',
          kind: 'portal-galaxy',
          category: 'places',
          shortTitle: { en: 'Places', zh: '足迹' },
          label: { en: 'Starlight Door · Travel Globe & Places', zh: '星盘木门 · 旅行与求学足迹地球仪' },
          box: { x: 0.812, y: 0.22, w: 0.145, h: 0.65 },
          plate: { x: 0.896, y: 0.600, panelSpan: [0.864, 0.928], skewY: -0.035, material: 'brass', text: { en: 'Places', zh: '足迹' } },
          leaf: { x0: 0.832, yTop0: 0.325, yBot0: 0.822, x1: 0.942, yTop1: 0.320, yBot1: 0.865, wall: 'right', hinge: 'right', arched: true },
        },
      ],
    },
  ];

  const stations = [
    {
      id: 'study-bookshelf',
      category: 'notes',
      room: 'study',
      art: '/assets/lab/v7/art/station-bookshelf.webp',
      artPortrait: '/assets/lab/v7/art/station-bookshelf-portrait.webp',
      box: { x: 0.238, y: 0.21, w: 0.170, h: 0.55 },
      plate: { x: 0.326, y: 0.302, angle: 3.1, material: 'brass', text: { en: 'Reading Notes', zh: '读书笔记' } },
      shortTitle: { en: 'Reading Notes', zh: '读书笔记' },
      title: { en: 'Walnut Bookshelf · Reading Notes', zh: '胡桃木书架 · 读书笔记' },
      returnLabel: { en: 'Back to Study', zh: '返回书房' },
    },
    {
      id: 'study-papers-cabinet',
      category: 'papers',
      room: 'study',
      art: '/assets/lab/v7/art/station-papers-cabinet.webp',
      artAlt: '/assets/lab/v7/art/station-papers-lower.webp',
      artSquare: '/assets/lab/v7/art/station-papers-cabinet-square.webp',
      artAltSquare: '/assets/lab/v7/art/station-papers-lower-square.webp',
      artPortrait: '/assets/lab/v7/art/station-papers-cabinet-portrait.webp',
      artAltPortrait: '/assets/lab/v7/art/station-papers-lower-portrait.webp',
      box: { x: 0.415, y: 0.51, w: 0.080, h: 0.23 },
      plate: { x: 0.4675, y: 0.718, skewY: -0.11, scaleX: 0.93, compact: true, material: 'brass', text: { en: 'Papers', zh: '研究论文' } },
      shortTitle: { en: 'Papers', zh: '研究论文' },
      title: { en: 'Oak Filing Cabinet · Research Papers', zh: '橡木档案柜 · 学术论文' },
      returnLabel: { en: 'Back to Study', zh: '返回书房' },
    },
    {
      id: 'study-newspapers',
      category: 'news',
      room: 'study',
      href: dailyNutsUrl,
      external: true,
      box: { x: 0.192, y: 0.780, w: 0.118, h: 0.118 },
      plate: null, // Painted directly as 'DAILY NUTS · 每日坚果' masthead on the tea-table newspaper
      shortTitle: { en: 'Daily Nuts', zh: '每日坚果' },
      title: { en: 'DAILY NUTS · 每日坚果 (Today’s Newspaper)', zh: '每日坚果 · DAILY NUTS（今日报纸）' },
    },
    {
      id: 'study-desk-articles',
      category: 'articles',
      room: 'study',
      art: '/assets/lab/v7/art/station-articles-desk.webp',
      artSquare: '/assets/lab/v7/art/station-articles-desk-square.webp',
      artPortrait: '/assets/lab/v7/art/station-articles-desk-portrait.webp',
      box: { x: 0.535, y: 0.48, w: 0.100, h: 0.18 },
      plate: { x: 0.600, y: 0.620, angle: 6.0, material: 'brass', text: { en: 'Articles', zh: '文章' } },
      shortTitle: { en: 'Articles', zh: '文章' },
      title: { en: 'Writing Desk · Articles & Essays', zh: '窗前书桌 · 文章与随笔稿叠' },
      returnLabel: { en: 'Back to Study', zh: '返回书房' },
    },
    {
      id: 'study-badge',
      category: 'about',
      room: 'study',
      art: '/assets/lab/v7/art/station-badge.webp',
      artSquare: '/assets/lab/v7/art/station-badge-square.webp',
      artPortrait: '/assets/lab/v7/art/station-badge-portrait.webp',
      box: { x: 0.638, y: 0.578, w: 0.082, h: 0.105 },
      plate: { x: 0.676, y: 0.646, angle: 6.0, compact: true, material: 'brass', text: { en: 'About Me', zh: '关于我' } },
      shortTitle: { en: 'About Me', zh: '关于我' },
      title: { en: 'Desk Badge · About Me', zh: '书桌工牌 · 关于我' },
      returnLabel: { en: 'Back to Study', zh: '返回书房' },
    },
    {
      id: 'study-journal',
      category: 'personal-writing',
      room: 'study',
      art: '/assets/lab/v7/art/station-journal.webp',
      artSquare: '/assets/lab/v7/art/station-journal-square.webp',
      artPortrait: '/assets/lab/v7/art/station-journal-portrait.webp',
      box: { x: 0.722, y: 0.620, w: 0.066, h: 0.072 },
      plate: { x: 0.758, y: 0.712, angle: -3.5, compact: true, material: 'brass', text: { en: 'Personal writing', zh: '随笔' } },
      shortTitle: { en: 'Personal writing', zh: '随笔' },
      title: { en: 'Window-Bench Journal · Personal Writing', zh: '窗边随笔本 · 个人随笔' },
      returnLabel: { en: 'Back to Study', zh: '返回书房' },
    },
    {
      id: 'workshop-computer',
      category: 'projects',
      room: 'workshop',
      art: '/assets/lab/v7/art/closeup-computer.webp',
      artPortrait: '/assets/lab/v7/art/closeup-computer-portrait.webp',
      box: { x: 0.495, y: 0.41, w: 0.165, h: 0.37 },
      plate: { x: 0.596, y: 0.615, angle: 4.5, material: 'brass', text: { en: 'Projects', zh: '项目' } },
      shortTitle: { en: 'Projects', zh: '项目' },
      title: { en: 'Workshop Computer · Projects', zh: '工坊电脑 · 全部项目' },
      returnLabel: { en: 'Back to Workshop', zh: '返回工坊' },
    },
    ...(hasGames
      ? [{
          id: 'workshop-games',
          category: 'games',
          room: 'workshop',
          art: '/assets/lab/v7/art/station-games.webp',
          artLit: '/assets/lab/v7/art/station-games-lit.webp',
          artSquare: '/assets/lab/v7/art/station-games-square.webp',
          artSquareLit: '/assets/lab/v7/art/station-games-square-lit.webp',
          artPortrait: '/assets/lab/v7/art/station-games-portrait.webp',
          artPortraitLit: '/assets/lab/v7/art/station-games-portrait-lit.webp',
          cartridgeArt: '/assets/lab/v7/art/games-cartridge.webp',
          box: { x: 0.654, y: 0.618, w: 0.148, h: 0.228 },
          plate: { x: 0.710, y: 0.776, angle: 9.0, material: 'brass', text: { en: 'Games', zh: '游戏' } },
          shortTitle: { en: 'Games', zh: '游戏' },
          title: { en: 'Games Corner · Handheld Console & Cartridges', zh: '游戏角 · 掌机与游戏卡带' },
          returnLabel: { en: 'Back to Workshop', zh: '返回工坊' },
        }]
      : []),
    ...(hasPictureWorks
      ? [{
          id: 'studio-portfolio',
          category: 'works',
          room: 'studio',
          art: '/assets/lab/v7/art/station-portfolio.webp',
          artSquare: '/assets/lab/v7/art/station-portfolio-square.webp',
          artPortrait: '/assets/lab/v7/art/station-portfolio-portrait.webp',
          artAlt: '/assets/lab/v7/art/station-easel.webp',
          artAltSquare: '/assets/lab/v7/art/station-easel-square.webp',
          artAltPortrait: '/assets/lab/v7/art/station-easel-portrait.webp',
          artAltPortraitMid: '/assets/lab/v7/art/station-easel-portrait-mid.webp',
          labelArt: '/assets/lab/v7/art/easel-paper-label.webp',
          box: { x: 0.326, y: 0.562, w: 0.130, h: 0.212 },
          plate: { x: 0.413, y: 0.754, skewY: -0.235, compact: true, material: 'brass', text: { en: 'Works', zh: '作品' } },
          shortTitle: { en: 'Works', zh: '作品' },
          title: { en: 'Portfolio Box · Picture Works', zh: '画室画匣 · 图片作品' },
          returnLabel: { en: 'Back to Studio', zh: '返回画室' },
        }]
      : []),
    {
      id: 'studio-podcast',
      category: 'podcast',
      room: 'studio',
      art: '/assets/lab/v7/art/closeup-podcast.webp',
      artPortrait: '/assets/lab/v7/art/closeup-podcast-portrait.webp',
      box: { x: 0.50, y: 0.35, w: 0.165, h: 0.44 },
      plate: { x: 0.602, y: 0.625, angle: 4.2, material: 'brass', text: { en: 'Podcast', zh: '播客' } },
      shortTitle: { en: 'Podcast', zh: '播客' },
      title: { en: 'Open-Reel Tape Deck · Emergence FM', zh: '开盘录音台 ·《涌现FM》' },
      returnLabel: { en: 'Back to Studio', zh: '返回画室' },
    },
  ];

  return {
    version: 8,
    floorplanArt: '/assets/lab/v7/art/floorplan-v7.webp',
    floorplanPortraitArt: '/assets/lab/v7/art/floorplan-v7-portrait.webp',
    dailyNutsUrl,
    rooms,
    stations,
    articlesStack: {
      total: articleItems.length,
      groups: articleGroups,
      items: articleItems,
    },
    personalJournal: {
      total: personalJournalItems.length,
      groups: personalJournalGroups,
      items: personalJournalItems,
    },
    personalBadge,
    publishedPapers,
    workingPapers,
    bookshelfBooks,
    projectsDirectory: {
      total: projectItems.length,
      groups: projectGroups,
      items: projectItems,
    },
    games,
    gamesRackSlots: GAMES_RACK_SLOT_COUNT,
    podcastDeck,
    pictureWorks,
    races,
    globeNow: resolvedNow,
    chinaWashProvinces,
    globeStudyPins,
    travelPins,
  };
}
