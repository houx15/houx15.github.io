import fs from 'node:fs/promises';
import path from 'node:path';
import { load } from 'cheerio';
import { loadContent } from '../../lib/content.mjs';
import { resolvePaperEarLabel, validateHouseData } from '../../lib/validate-house-data.mjs';
import { milestones, consultingSummary } from '../assets/biography.js';
import { locales } from '../assets/ui.js';
import {
  computeBookPageMetrics,
  paginateSingleNoteStream,
  wrapTextLines,
} from '../assets/lab/v7/text-layout.js';

function clipProseAtBoundary(text, budget) {
  const clean = String(text || '').trim();
  if (clean.length <= budget) return clean;

  // 1. Multi-line verse / poem: keep complete author lines only, never stop mid-line or mid-word!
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

  // 2. Prose: end cleanly at the end of a complete sentence (.!?。！？； — never splitting decimals like 3.6 or 130.75!)
  const sentences = clean.match(/(?:[^.!?。！？；\n]|\.(?=[0-9A-Za-z]))+(?:[。！？；]+|[.!?]+(?![0-9A-Za-z]))(?:["'”’）)\]]+)?/g);
  if (sentences && sentences.length > 0) {
    let acc = '';
    for (const rawSent of sentences) {
      const s = rawSent.trim();
      if (!s) continue;
      const joiner = !acc
        ? ''
        : (/[\u3000-\u303f\uff00-\uffef\u4e00-\u9fff]$/.test(acc) ? '' : ' ');
      const next = acc ? `${acc}${joiner}${s}` : s;
      if (acc && next.length > budget) break;
      acc = next;
      if (acc.length >= budget) break;
    }
    if (acc.length > 0) return acc;
  }

  // 3. Single sentence without terminal punctuation: keep complete words intact without mid-word ellipsis
  return clean;
}

const ACTION_LINK_STANDALONE_RE = /^(?:在线全文|全文|PDF|HTML|Online full text|Full text|Preprint|ArXiv|Paper|Code|源码|代码)$/i;

function findLeadingParagraphForSourceLinks($) {
  const children = $('body').children().toArray();
  for (const el of children) {
    const tag = (el.tagName || '').toLowerCase();
    if (tag === 'hr' || ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) {
      continue;
    }
    if (tag === 'p') return $(el);
    if (['div', 'section', 'article', 'main', 'header'].includes(tag)) {
      const innerFirst = $(el).children().first();
      if (innerFirst.is('p')) return innerFirst;
    }
    return $();
  }
  return $();
}

function cleanNoteTrailingActionLinks($, firstP) {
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
        const href = ($(node).attr('href') || '').trim();
        const label = $(node).text().replace(/\s+/g, ' ').trim();
        let prevIdx = idx - 1;
        while (prevIdx >= 0 && contents[prevIdx].type === 'text' && !String(contents[prevIdx].data || '').trim()) {
          prevIdx--;
        }
        const prevNode = prevIdx >= 0 ? contents[prevIdx] : null;
        const prevText = prevNode?.type === 'text' ? String(prevNode.data || '') : '';
        const hasSep = /[·|/｜]\s*$/.test(prevText);
        const isLeadingBarLink = prevIdx < 0 && (sourceLinks.length > 0 || ACTION_LINK_STANDALONE_RE.test(label));
        if ((hasSep || isLeadingBarLink) && label && label.length <= 24 && (/^https?:\/\//i.test(href) || href.startsWith('/'))) {
          sourceLinks.unshift({ label, url: href });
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
    const rawFirst = firstP.text().trim();
    const cleanedFirst = rawFirst.replace(/(?:\s*[·|/｜]\s*(?:在线全文|PDF|HTML|Online full text))+\s*$/i, '').trim();
    if (!cleanedFirst || /^(?:在线全文|PDF|HTML|Online full text)(?:\s*[·|/｜]\s*(?:在线全文|PDF|HTML|Online full text))*$/i.test(cleanedFirst)) {
      firstP.remove();
      removedParagraph = true;
    } else if (sourceLinks.length === 0 && cleanedFirst !== rawFirst) {
      firstP.text(cleanedFirst);
    }
  }
  return { sourceLinks, sourceLinksLead: removedParagraph && sourceLinks.length > 0 };
}

const UNICODE_SUP_MAP = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '−': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
  a: 'ᵃ', b: 'ᵇ', c: 'ᶜ', d: 'ᵈ', e: 'ᵉ', f: 'ᶠ', g: 'ᵍ', h: 'ʰ',
  i: 'ⁱ', j: 'ʲ', k: 'ᵏ', l: 'ˡ', m: 'ᵐ', n: 'ⁿ', o: 'ᵒ', p: 'ᵖ',
  r: 'ʳ', s: 'ˢ', t: 'ᵗ', u: 'ᵘ', v: 'ᵛ', w: 'ʷ', x: 'ˣ', y: 'ʸ', z: 'ᶻ',
  A: 'ᴬ', B: 'ᴮ', D: 'ᴰ', E: 'ᴱ', G: 'ᴳ', H: 'ᴴ', I: 'ᴵ', J: 'ᴶ',
  K: 'ᴷ', L: 'ᴸ', M: 'ᴹ', N: 'ᴺ', O: 'ᴼ', P: 'ᴾ', R: 'ᴿ', T: 'ᵀ',
  U: 'ᵁ', V: 'ⱽ', W: 'ᵂ',
};

const UNICODE_SUB_MAP = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
  '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '−': '₋', '=': '₌', '(': '₍', ')': '₎',
  a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ',
  n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ',
};

const COMBINING_ACCENT_MAP = {
  '^': '\u0302', 'ˆ': '\u0302', '¯': '\u0304', 'ˉ': '\u0304', '‾': '\u0304',
  '~': '\u0303', '˜': '\u0303', '˙': '\u0307', '¨': '\u0308', '→': '\u20d7', '⃗': '\u20d7',
};

const NAMED_MATH_OPS = new Set([
  'log', 'ln', 'exp', 'sin', 'cos', 'tan', 'cot', 'sec', 'csc',
  'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh',
  'lim', 'sup', 'inf', 'max', 'min', 'arg', 'det', 'dim', 'ker', 'deg', 'gcd', 'Pr', 'Var', 'Cov',
]);

const BIG_LIMIT_OPS = new Set([
  '∑', '∏', '∐', '∫', '∬', '∭', '∮', '⋃', '⋂', '⨁', '⨂', '⋁', '⋀', 'lim', 'sup', 'inf', 'max', 'min',
]);

function renderInlineKatexToPlainText($, katexEl) {
  const $k = $(katexEl);
  if ($k.closest('.katex-display').length > 0 || $k.hasClass('katex-error') || $k.find('.katex-error').length > 0) {
    return null;
  }
  const mathEl = $k.find('.katex-mathml math').first();
  if (!mathEl.length || (mathEl.attr('display') || '').toLowerCase() === 'block') {
    return null;
  }
  const sem = mathEl.children('semantics').first();
  const rootNodes = sem.length
    ? sem.children().not('annotation, annotation-xml').toArray()
    : mathEl.children().toArray();
  if (!rootNodes.length) return null;

  const toScript = (scriptNode, map, isSub = false) => {
    const $sn = $(scriptNode);
    if ($sn.find('msup, msub, msubsup, mfrac, msqrt, mroot, mtable, mover, munder, munderover, menclose, mmultiscripts').length > 0) {
      return null;
    }
    const raw = $sn.text().replace(/[\s\u2061-\u2063]+/g, '');
    if (!raw) return null;
    const chars = Array.from(raw);
    if (chars.length > 4) return null;
    if (isSub && /[A-Za-z]{3,}/.test(raw)) return null;
    let out = '';
    for (const ch of chars) {
      const mapped = map[ch];
      if (!mapped) return null;
      out += mapped;
    }
    return out;
  };

  const toPrimeSup = (supNode) => {
    const $sn = $(supNode);
    if ($sn.find('msup, msub, msubsup, mfrac, msqrt, mroot, mtable').length > 0) return null;
    const raw = $sn.text().trim();
    if (/^(?:['′]+|″)$/.test(raw)) {
      return raw.replace(/''/g, '″').replace(/'/g, '′');
    }
    return null;
  };

  const serializeRow = (nodes) => {
    const items = [];
    for (const n of nodes) {
      const piece = serializeNode(n);
      if (!piece) return null;
      if (piece.kind === 'empty') continue;
      items.push(piece);
    }
    let out = '';
    for (let i = 0; i < items.length; i++) {
      const cur = items[i];
      const prev = i > 0 ? items[i - 1] : null;
      const next = i + 1 < items.length ? items[i + 1] : null;

      if (cur.kind === 'funcApp') {
        if (prev && next && next.kind !== 'open' && next.kind !== 'close' && next.kind !== 'sep' && next.kind !== 'postfix') {
          if (!out.endsWith(' ')) out += ' ';
        }
        continue;
      }
      if (cur.kind === 'space') {
        if (out && !out.endsWith(' ')) out += ' ';
        continue;
      }

      if (cur.kind === 'pm') {
        const isUnary = !prev || ['open', 'sep', 'rel', 'bin', 'pm', 'prefix'].includes(prev.kind);
        if (isUnary) {
          if (prev && (prev.kind === 'rel' || prev.kind === 'bin' || prev.kind === 'sep') && !out.endsWith(' ')) {
            out += ' ';
          }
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
        if (prev && (prev.kind === 'atom' || prev.kind === 'close' || prev.kind === 'namedOp') && !out.endsWith(' ')) {
          out += ' ';
        }
        out += cur.text;
        if (next && (next.kind === 'atom' || next.kind === 'namedOp' || next.kind === 'prefix')) {
          out += ' ';
        }
        continue;
      }

      if (prev && prev.kind === 'namedOp' && cur.kind !== 'open' && !out.endsWith(' ')) {
        out += ' ';
      }
      out += cur.text;
    }
    const cleaned = out.replace(/\s+/g, ' ').trim();
    return cleaned ? { kind: 'atom', text: cleaned } : { kind: 'empty', text: '' };
  };

  const serializeNode = (node) => {
    if (!node) return { kind: 'empty', text: '' };
    if (node.type === 'text') {
      const t = String(node.data || '').replace(/\s+/g, ' ').trim();
      return t ? { kind: 'atom', text: t } : { kind: 'empty', text: '' };
    }
    if (node.type !== 'tag') return { kind: 'empty', text: '' };

    const tag = (node.tagName || '').toLowerCase();
    const $n = $(node);

    if (tag === 'mrow' || tag === 'mstyle' || tag === 'mpadded') {
      return serializeRow($n.contents().toArray());
    }
    if (tag === 'mi' || tag === 'mn') {
      const t = $n.text().trim();
      if (!t) return { kind: 'empty', text: '' };
      if (t.includes('\\')) return null;
      if (BIG_LIMIT_OPS.has(t) && t.length === 1) return { kind: 'prefix', text: t };
      if (NAMED_MATH_OPS.has(t)) return { kind: 'namedOp', text: t };
      return { kind: 'atom', text: t };
    }
    if (tag === 'mtext') {
      const raw = $n.text();
      if (!raw) return { kind: 'empty', text: '' };
      if (/^[\s\u00a0\u2000-\u200b\u202f\u205f]+$/.test(raw)) return { kind: 'space', text: ' ' };
      if (raw.includes('\\')) return null;
      return { kind: 'atom', text: raw.replace(/\s+/g, ' ') };
    }
    if (tag === 'mspace') {
      return { kind: 'space', text: ' ' };
    }
    if (tag === 'mo') {
      const op = $n.text().trim();
      if (!op) return { kind: 'empty', text: '' };
      if (op === '\u2061' || op === '\u2062' || op === '\u2063') return { kind: 'funcApp', text: '' };
      if (op.includes('\\')) return null;
      if (/^[(\[{⟨⌈⌊]$/.test(op)) return { kind: 'open', text: op };
      if (/^[)\]}⟩⌉⌋]$/.test(op)) return { kind: 'close', text: op };
      if (op === ',' || op === ';' || op === ':') return { kind: 'sep', text: op };
      if (/^[!%'′″°]$/.test(op)) return { kind: 'postfix', text: op };
      if (/^[=≠<>≤≥≪≫≈∼≃≅≡∝∈∉⊂⊆⊃⊇→←↔↦⇒⇐⇔⊢⊨⊥∥]$/.test(op)) return { kind: 'rel', text: op };
      if (/^[+−\-±∓]$/.test(op)) return { kind: 'pm', text: op === '-' ? '−' : op };
      if (/^[×·⋅∗÷/∪∩⊕⊗∧∨∖∘]$/.test(op)) return { kind: 'bin', text: op };
      if (/^[¬∀∃∂∇]$/.test(op) || BIG_LIMIT_OPS.has(op)) return { kind: 'prefix', text: op };
      if (op === '|' || op === '‖') return { kind: 'atom', text: op };
      if (op.length <= 3) return { kind: 'atom', text: op };
      return null;
    }
    if (tag === 'msup') {
      const kids = $n.children().toArray();
      if (kids.length !== 2) return null;
      if (BIG_LIMIT_OPS.has($(kids[0]).text().trim())) return null;
      const base = serializeNode(kids[0]);
      if (!base || !base.text) return null;
      const prime = toPrimeSup(kids[1]);
      if (prime) return { kind: 'atom', text: `${base.text}${prime}` };
      const sup = toScript(kids[1], UNICODE_SUP_MAP, false);
      if (!sup) return null;
      return { kind: 'atom', text: `${base.text}${sup}` };
    }
    if (tag === 'msub') {
      const kids = $n.children().toArray();
      if (kids.length !== 2) return null;
      if (BIG_LIMIT_OPS.has($(kids[0]).text().trim())) return null;
      const base = serializeNode(kids[0]);
      if (!base || !base.text) return null;
      const sub = toScript(kids[1], UNICODE_SUB_MAP, true);
      if (!sub) return null;
      return { kind: 'atom', text: `${base.text}${sub}` };
    }
    if (tag === 'msubsup') {
      const kids = $n.children().toArray();
      if (kids.length !== 3) return null;
      if (BIG_LIMIT_OPS.has($(kids[0]).text().trim())) return null;
      const base = serializeNode(kids[0]);
      if (!base || !base.text) return null;
      const sub = toScript(kids[1], UNICODE_SUB_MAP, true);
      if (!sub) return null;
      const sup = toPrimeSup(kids[2]) || toScript(kids[2], UNICODE_SUP_MAP, false);
      if (!sup) return null;
      return { kind: 'atom', text: `${base.text}${sub}${sup}` };
    }
    if (tag === 'mover') {
      const kids = $n.children().toArray();
      if (kids.length !== 2) return null;
      const base = serializeNode(kids[0]);
      if (!base || Array.from(base.text).length !== 1) return null;
      const acc = COMBINING_ACCENT_MAP[$(kids[1]).text().trim()];
      if (!acc) return null;
      return { kind: 'atom', text: `${base.text}${acc}`.normalize('NFC') };
    }
    if (tag === 'msqrt') {
      const inner = serializeRow($n.contents().toArray());
      if (!inner || !inner.text) return null;
      if (/[\s+=−\-<>≤≥≈×÷/]/.test(inner.text) || Array.from(inner.text).length > 4) return null;
      return { kind: 'atom', text: `√${inner.text}` };
    }
    return null;
  };

  const res = serializeRow(rootNodes);
  return res && res.text ? res.text : null;
}

function prepareInlineNode($, $node) {
  const clone = $node.clone();
  if (clone.find('.katex-display, .katex-error, table, figure, pre, canvas, iframe, video, audio, fieldset, form').length > 0) {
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
        if (prep.clone.find('svg, img').length > 0) {
          unsettableTag = `${rootTag}>figure`;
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
  if (unsettableTag) {
    return { kind: 'unsettable', tag: unsettableTag, preview: '' };
  }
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

function parseSourceBlockStream(html, { extractNoteSourceLinks = false } = {}) {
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

  // Page navigation (<nav>) and footnote marks are not body text and stay out
  $('style, script, link, noscript, nav, section.footnotes, a.footnote-backref, hr.footnotes-sep').remove();
  $('sup').each((_, sup) => {
    const $sup = $(sup);
    if ($sup.hasClass('footnote-ref') || $sup.find('a[href^="#fn"], a[role="doc-noteref"]').length > 0) {
      $sup.remove();
    }
  });

  const actionLinksRes = extractNoteSourceLinks
    ? cleanNoteTrailingActionLinks($, findLeadingParagraphForSourceLinks($))
    : { sourceLinks: [], sourceLinksLead: false };
  const { sourceLinks, sourceLinksLead } = actionLinksRes;
  const stream = [];

  const extractMultilineTextFromPrepared = (clone) => {
    clone.find('br').replaceWith('\n');
    const innerPs = clone.children('p');
    if (innerPs.length > 1) {
      return innerPs
        .map((_, pEl) =>
          $(pEl)
            .text()
            .split('\n')
            .map((l) => l.replace(/[ \t\r\u00a0]+/g, ' ').trim())
            .filter(Boolean)
            .join('\n')
        )
        .get()
        .filter(Boolean)
        .join('\n');
    }
    return clone
      .text()
      .split('\n')
      .map((l) => l.replace(/[ \t\r\u00a0]+/g, ' ').trim())
      .filter(Boolean)
      .join('\n')
      .trim();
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

      if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tag)) {
        const prep = prepareInlineNode($, $(el));
        if (prep.unsettable) {
          stream.push({ kind: 'unsettable', tag: `${tag}>${prep.tag}`, preview: '' });
          return;
        }
        const text = prep.clone.text().replace(/\s+/g, ' ').trim();
        if (text) {
          stream.push({ kind: (tag === 'h1' || tag === 'h2') ? 'h2' : 'h3', text });
        }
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
        const hasBlockMedia = prep.clone.find('img, svg').length > 0;
        const strippedClone = prep.clone.clone();
        strippedClone.find('img, svg').remove();
        if (hasBlockMedia && !strippedClone.text().trim()) {
          stream.push({ kind: 'unsettable', tag: 'figure', preview: '' });
          return;
        }
        prep.clone.find('img, svg').remove();
        const text = extractMultilineTextFromPrepared(prep.clone);
        if (text) {
          stream.push({ kind: tag, text });
        }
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
  if (!block || (block.kind !== 'p' && block.kind !== 'blockquote')) return false;
  return /[:：][”’"')\]]*$/.test(block.text.trim());
}

const UNSHOWN_VISUAL_ANNOUNCE_RE = /(?:下表|下图|如下表|如下图|见下表|见下图|下面的?(?:例子|示例|表格|图表|代码|公式|图示)|如下(?:所示|例子|示例|表格|代码|公式)|\b(?:table|figure|chart|diagram|code|example)\s+below\b|\bthe following (?:table|figure|chart|diagram|example|code)\b)/i;
const UNSHOWN_SECTION_ANNOUNCE_RE = /(?:下面的?(?:产品|方案|章节|部分|讨论|分析|机制|路径|内容|框架)|以下(?:章节|部分|分析|讨论|路径|机制)|后文将|\bin the sections? below\b|\bin what follows\b)/i;

function blockAnnouncesUnshownContent(block, followingShownBlocks = []) {
  if (!block || (block.kind !== 'p' && block.kind !== 'blockquote')) return false;
  const t = block.text.trim();
  if (blockEndsWithColon(block) && followingShownBlocks.length === 0) return true;
  if (UNSHOWN_VISUAL_ANNOUNCE_RE.test(t)) return true;
  if (UNSHOWN_SECTION_ANNOUNCE_RE.test(t) && !followingShownBlocks.some((fb) => fb.kind === 'h2' || fb.kind === 'h3')) {
    return true;
  }
  return false;
}

// Calibrated Chromium Georgia/Newsreader + Songti SC + SFMono advance-width tables for 1440x900 page/sheet upper limits
const SERIF_REGULAR_ADV = {
  '0': 0.6138, '1': 0.4297, '2': 0.5586, '3': 0.5518, '4': 0.5649, '5': 0.5283, '6': 0.5659, '7': 0.5024, '8': 0.5962, '9': 0.5659,
  ' ': 0.2412, '!': 0.3311, '"': 0.4116, '#': 0.6431, $: 0.6099, '%': 0.8174, '&': 0.7104, "'": 0.2153, '(': 0.375, ')': 0.375,
  '*': 0.4722, '+': 0.6431, ',': 0.2695, '-': 0.374, '.': 0.2695, '/': 0.4688, ':': 0.3125, ';': 0.3125, '<': 0.6431, '=': 0.6431,
  '>': 0.6431, '?': 0.4785, '@': 0.9287, A: 0.6709, B: 0.6538, C: 0.6421, D: 0.749, E: 0.6533, F: 0.5991, G: 0.7251, H: 0.8149,
  I: 0.3896, J: 0.5176, K: 0.6943, L: 0.6035, M: 0.9272, N: 0.7671, O: 0.7441, P: 0.6099, Q: 0.7441, R: 0.7017, S: 0.561,
  T: 0.6187, U: 0.7563, V: 0.6665, W: 0.9756, X: 0.7104, Y: 0.6152, Z: 0.6016, '[': 0.375, '\\': 0.4688, ']': 0.375, '^': 0.6431,
  _: 0.6431, '`': 0.5, a: 0.5039, b: 0.5601, c: 0.4541, d: 0.5742, e: 0.4834, f: 0.3252, g: 0.5093, h: 0.582, i: 0.293, j: 0.292,
  k: 0.5356, l: 0.2861, m: 0.8809, n: 0.5908, o: 0.5391, p: 0.5713, q: 0.5596, r: 0.4097, s: 0.4321, t: 0.3452, u: 0.5752,
  v: 0.4966, w: 0.7373, x: 0.5049, y: 0.4922, z: 0.4438, '{': 0.4302, '|': 0.375, '}': 0.4302, '~': 0.6431,
};

const SERIF_BOLD_ADV = {
  '0': 0.7012, '1': 0.4897, '2': 0.6265, '3': 0.6245, '4': 0.6494, '5': 0.5991, '6': 0.6479, '7': 0.5542, '8': 0.6763, '9': 0.6479,
  ' ': 0.2539, '!': 0.3765, '"': 0.5098, '#': 0.7031, $: 0.6406, '%': 0.8794, '&': 0.7993, "'": 0.269, '(': 0.4468, ')': 0.4468,
  '*': 0.4819, '+': 0.7031, ',': 0.3281, '-': 0.3789, '.': 0.3281, '/': 0.4717, ':': 0.3672, ';': 0.3672, '<': 0.7031, '=': 0.7031,
  '>': 0.7031, '?': 0.5483, '@': 0.9668, A: 0.7583, B: 0.7573, C: 0.7153, D: 0.834, E: 0.7212, F: 0.6714, G: 0.8071, H: 0.9131,
  I: 0.4458, J: 0.5952, K: 0.8169, L: 0.6855, M: 1.0234, N: 0.8394, O: 0.8198, P: 0.7012, Q: 0.8198, R: 0.7974, S: 0.6489,
  T: 0.6841, U: 0.8335, V: 0.7622, W: 1.1265, X: 0.8086, Y: 0.7319, Z: 0.6895, '[': 0.4468, '\\': 0.4717, ']': 0.4468, '^': 0.7031,
  _: 0.7031, '`': 0.5, a: 0.5957, b: 0.6455, c: 0.5313, d: 0.6631, e: 0.5718, f: 0.3931, g: 0.5767, h: 0.6797, i: 0.3535, j: 0.3462,
  k: 0.6318, l: 0.3442, m: 1.0156, n: 0.6899, o: 0.6357, p: 0.6577, q: 0.6484, r: 0.52, s: 0.5127, t: 0.3975, u: 0.6768,
  v: 0.5669, w: 0.8633, x: 0.5879, y: 0.562, z: 0.5254, '{': 0.5, '|': 0.3877, '}': 0.5, '~': 0.7031,
};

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
        if (cp >= 0x0300 && cp <= 0x036f || cp === 0x20d7) {
          continue;
        }
        if (isMono) {
          units += cp > 0x2e7f ? 1.0 : 0.605;
        } else if (table[ch] !== undefined) {
          units += table[ch];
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

function estimateBookPagesAt1440({
  blocks,
  title = '',
  date = '2026-01-01',
  sourceLinks = [],
  sourceLinksLead = false,
  langKey = 'en',
}) {
  const ctx = createEstimated1440MeasureContext(1.045);
  const pgSpec = {
    kicker: { [langKey]: date || '2026-01-01' },
    heading: { [langKey]: title || 'Reading Note' },
    blocks: { [langKey]: blocks },
    sourceLinks: { [langKey]: sourceLinks },
    sourceLinksLead: { [langKey]: sourceLinksLead },
    url: '/notes/entry/',
  };
  return paginateSingleNoteStream(ctx, pgSpec, BOOK_1440_METRICS, langKey).length;
}

function estimateArticleSheetsAt1440({
  blocks,
  title = '',
  sourceLinks = [],
  sourceLinksLead = false,
}) {
  const ctx = createEstimated1440MeasureContext(1.045);
  const proseW = 723;
  const bodyFont = '400 16.128px "Newsreader", Georgia, "Songti SC", serif';
  const h2Font = '700 17.568px "Newsreader", Georgia, "Songti SC", serif';
  const h3Font = '700 16.704px "Newsreader", Georgia, "Songti SC", serif';
  const titleFont = '700 25.2px "Newsreader", Georgia, "Songti SC", serif';
  const bodyLh = 26.1274;
  const h2Lh = 23.54;
  const h3Lh = 22.72;
  const blockGap = 12;
  const listGap = 4.2;

  ctx.font = titleFont;
  const titleLines = Math.max(1, wrapTextLines(ctx, title || 'Article Title', proseW).length);
  const titleTotalH = Math.ceil(titleLines * 32.26 + 25);
  const leaf0Cap = Math.max(90, 306 - titleTotalH);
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
      ctx.font = isH2 ? h2Font : h3Font;
      const lh = isH2 ? h2Lh : h3Lh;
      const lines = wrapTextLines(ctx, blk.text, proseW);
      lines.forEach((_, lIdx) => {
        rows.push({
          groupId: `b${bIdx}`,
          height: (lIdx === 0 ? 2 : 0) + lh,
          innerGap: 0,
          keepWithNext: true,
        });
      });
    } else if (blk.kind === 'p' || blk.kind === 'blockquote') {
      const indent = blk.kind === 'blockquote' ? 15 : 0;
      ctx.font = bodyFont;
      const lines = wrapTextLines(ctx, blk.text, proseW - indent);
      lines.forEach(() => {
        rows.push({
          groupId: `b${bIdx}`,
          height: bodyLh,
          innerGap: 0,
          keepWithNext: false,
        });
      });
    } else if (blk.kind === 'ul' || blk.kind === 'ol') {
      ctx.font = bodyFont;
      (blk.items || []).forEach((rawIt, itIdx) => {
        const isObj = rawIt !== null && typeof rawIt === 'object';
        const txt = isObj ? String(rawIt.text || '') : String(rawIt || '');
        const depth = isObj && Number(rawIt.depth) > 0 ? 1 : 0;
        const indent = depth > 0 ? 40 : 20;
        const lines = wrapTextLines(ctx, txt, proseW - indent);
        lines.forEach((_, lIdx) => {
          rows.push({
            groupId: `b${bIdx}`,
            height: bodyLh,
            innerGap: itIdx > 0 && lIdx === 0 ? listGap : 0,
            keepWithNext: false,
          });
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
      const gap = end === cursor ? 0 : (r.groupId !== prevGroup ? blockGap : r.innerGap);
      if (end > cursor && used + gap + r.height > cap + 0.5) {
        break;
      }
      used += gap + r.height;
      prevGroup = r.groupId;
      end++;
      if (end === cursor + 1 && used > cap + 0.5) {
        break;
      }
    }
    let trimmed = end;
    while (trimmed > cursor + 1 && rows[trimmed - 1].keepWithNext) {
      trimmed--;
    }
    if (!rows.slice(cursor, trimmed).every((r) => r.keepWithNext)) {
      end = trimmed;
    }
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
    const ln = rawLines[lIdx];
    const hasTerminal = /(?:[。！？；]+|[.!?]+(?![0-9A-Za-z]))(?:["'”’）)\]]+)?/.test(ln);
    if (!hasTerminal) {
      units.push({ text: ln, sepBefore: lIdx === 0 ? '' : '\n' });
      continue;
    }
    const matches = ln.match(
      /(?:[^.!?。！？；\n]|\.(?=[0-9A-Za-z])|\b(?:e\.g|i\.e|vs|cf|al|Fig|Eq|Sec|No|Dr|Mr|Ms|Prof)\.)+(?:[。！？；]+|[.!?]+(?![0-9A-Za-z]))(?:["'”’）)\]]+)?|.+/g
    ) || [ln];
    let firstInLine = true;
    for (const rawSent of matches) {
      const s = rawSent.trim();
      if (!s) continue;
      const prev = units.length > 0 ? units[units.length - 1].text : '';
      const sep = firstInLine
        ? (lIdx === 0 ? '' : '\n')
        : (!prev ? '' : (/[\u3000-\u303f\uff00-\uffef\u4e00-\u9fff]$/.test(prev) ? '' : ' '));
      units.push({ text: s, sepBefore: sep });
      firstInLine = false;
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
    if (last.kind === 'h2' || last.kind === 'h3') {
      kept.pop();
      continue;
    }
    if (blockEndsWithColon(last)) {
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
    if (b.kind === 'unsettable') {
      break;
    }
    if (b.kind === 'hr') {
      if (proseOrListCount > 0) break;
      continue;
    }
    if (mode === 'article' && b.kind === 'h2' && proseOrListCount > 0 && chars >= 100) {
      break;
    }
    const len = blockCharLength(b);
    if (proseOrListCount > 0 && chars + len > maxChars) {
      break;
    }
    kept.push({ block: b, streamIdx: i });
    chars += len;
    if (isContentBlockKind(b.kind)) {
      proseOrListCount++;
    }
  }

  // Truncate before any block that announces unshown sections, tables, figures, code, or examples
  for (let i = 1; i < kept.length; i++) {
    const following = kept.slice(i + 1).map((x) => x.block);
    if (blockAnnouncesUnshownContent(kept[i].block, following)) {
      kept.length = i;
      break;
    }
  }

  // Never end on a heading, a colon, or a trailing announcement of unshown content
  trimTrailingInvalidBlocks(kept);

  const maxPages1440 = mode === 'note' ? MAX_BOOK_PAGES_1440 : MAX_ARTICLE_SHEETS_1440;
  const measurePages1440 = (candBlocks) => (
    mode === 'note'
      ? estimateBookPagesAt1440({ blocks: candBlocks, title, date, sourceLinks, sourceLinksLead, langKey })
      : estimateArticleSheetsAt1440({ blocks: candBlocks, title, sourceLinks, sourceLinksLead })
  );

  // Upper limit at 1440x900: whole blocks only while more than one content block is kept
  while (kept.length > 0 && measurePages1440(kept.map((x) => x.block)) > maxPages1440) {
    const contentBlocksCount = kept.filter((x) => isContentBlockKind(x.block.kind)).length;
    if (contentBlocksCount <= 1) {
      break;
    }
    kept.pop();
    trimTrailingInvalidBlocks(kept);
  }

  // If the first content block alone exceeds 6 book pages / 4 article sheets at 1440x900, cut after a whole sentence
  let firstBlockSentenceClipped = false;
  if (kept.length > 0 && measurePages1440(kept.map((x) => x.block)) > maxPages1440) {
    const lastIdx = kept.length - 1;
    const firstContentBlk = kept[lastIdx].block;
    const prefixBlocks = kept.slice(0, lastIdx).map((x) => x.block);

    if (firstContentBlk.kind === 'p' || firstContentBlk.kind === 'blockquote') {
      const units = splitBlockTextIntoWholeSentences(firstContentBlk.text);
      if (units.length > 1) {
        let lo = 1;
        let hi = units.length;
        let best = 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const candBlk = { ...firstContentBlk, text: joinSentenceUnits(units, mid) };
          if (measurePages1440([...prefixBlocks, candBlk]) <= maxPages1440) {
            best = mid;
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }
        while (best > 1 && /[:：][”’"')\]]*$/.test(joinSentenceUnits(units, best))) {
          best--;
        }
        if (best < units.length) {
          kept[lastIdx] = {
            ...kept[lastIdx],
            block: { ...firstContentBlk, text: joinSentenceUnits(units, best) },
          };
          firstBlockSentenceClipped = true;
        }
      }
    } else if ((firstContentBlk.kind === 'ul' || firstContentBlk.kind === 'ol') && Array.isArray(firstContentBlk.items)) {
      if (firstContentBlk.items.length > 1) {
        let lo = 1;
        let hi = firstContentBlk.items.length;
        let best = 1;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          const candBlk = { ...firstContentBlk, items: firstContentBlk.items.slice(0, mid) };
          if (measurePages1440([...prefixBlocks, candBlk]) <= maxPages1440) {
            best = mid;
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }
        if (best < firstContentBlk.items.length) {
          kept[lastIdx] = {
            ...kept[lastIdx],
            block: { ...firstContentBlk, items: firstContentBlk.items.slice(0, best) },
          };
          firstBlockSentenceClipped = true;
        }
      }
      // If even the very first list item alone is a giant multi-sentence paragraph exceeding the cap, cut after a whole sentence
      const curBlk = kept[lastIdx].block;
      if (curBlk.items.length === 1 && measurePages1440([...prefixBlocks, curBlk]) > maxPages1440) {
        const rawIt0 = curBlk.items[0];
        const units = splitBlockTextIntoWholeSentences(listItemText(rawIt0));
        if (units.length > 1) {
          let lo = 1;
          let hi = units.length;
          let best = 1;
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            const clippedTxt = joinSentenceUnits(units, mid);
            const newIt0 = typeof rawIt0 === 'string' ? clippedTxt : { ...rawIt0, text: clippedTxt };
            const candBlk = { ...curBlk, items: [newIt0] };
            if (measurePages1440([...prefixBlocks, candBlk]) <= maxPages1440) {
              best = mid;
              lo = mid + 1;
            } else {
              hi = mid - 1;
            }
          }
          if (best < units.length) {
            const clippedTxt = joinSentenceUnits(units, best);
            const newIt0 = typeof rawIt0 === 'string' ? clippedTxt : { ...rawIt0, text: clippedTxt };
            kept[lastIdx] = { ...kept[lastIdx], block: { ...curBlk, items: [newIt0] } };
            firstBlockSentenceClipped = true;
          }
        }
      }
    }
  }

  const blocks = kept.map((x) => x.block);
  let nextIdx = kept.length > 0 ? kept[kept.length - 1].streamIdx + 1 : 0;
  while (nextIdx < stream.length && stream[nextIdx].kind === 'hr') {
    nextIdx++;
  }
  return {
    blocks,
    nextBlock: stream[nextIdx] || null,
    firstBlockSentenceClipped,
  };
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
        return listKind === 'ol' && marker
          ? `${prefix}${marker} ${rawIt.text}`
          : `${prefix}${rawIt.text}`;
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
    title = '',
    date = '2026-01-01',
    langKey = 'en',
  } = {}
) {
  const { stream, sourceLinks, sourceLinksLead, figureFallbacks } = parseSourceBlockStream(html, { extractNoteSourceLinks });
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
    return {
      blocks,
      sourceLinks,
      sourceLinksLead,
      nextBlock,
      usedFallback: false,
      firstBlockSentenceClipped,
    };
  }
  const fallback = (
    String(fallbackSummary || '').trim()
    || figureFallbacks[0]
    || ''
  );
  const fallbackBlocks = fallback ? [{ kind: 'p', text: clipProseAtBoundary(fallback, maxChars) }] : [];
  return {
    blocks: fallbackBlocks,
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
  if (['zrobot', 'supernono', 'podcast-cutter-skills'].includes(slug)) {
    return 'voice-hardware';
  }
  if (['mind-imprint', 'knoweia', 'epub-reader-tauri', 'edadreams', 'career-pal', 'cybersiliconvalley'].includes(slug)) {
    return 'learning-apps';
  }
  if (['superpaper', 'lit-flow', 'writeright'].includes(slug)) {
    return 'research-writing';
  }
  return 'agent-systems';
}

buildLabHouseV7.parseSourceBlockStream = parseSourceBlockStream;
buildLabHouseV7.renderInlineKatexToPlainText = renderInlineKatexToPlainText;
buildLabHouseV7.blockAnnouncesUnshownContent = blockAnnouncesUnshownContent;
buildLabHouseV7.selectUnbrokenOpeningBlocks = selectUnbrokenOpeningBlocks;
buildLabHouseV7.flattenBlocksToStrings = flattenBlocksToStrings;
buildLabHouseV7.estimateBookPagesAt1440 = estimateBookPagesAt1440;
buildLabHouseV7.estimateArticleSheetsAt1440 = estimateArticleSheetsAt1440;

export default async function buildLabHouseV7(opts = {}) {
  const root = opts.root || process.cwd();
  const includeDrafts = opts.drafts ?? (process.env.SITE_DRAFTS === '1');
  const [sportsRaw, placesRaw, papersRaw, portfolioRaw, siteRaw, publishedEntries] = await Promise.all([
    fs.readFile(path.join(root, 'src/_data/sports.json'), 'utf8'),
    fs.readFile(path.join(root, 'src/_data/places.json'), 'utf8').catch(() => '[]'),
    fs.readFile(path.join(root, 'src/_data/papers.json'), 'utf8'),
    fs.readFile(path.join(root, 'src/_data/portfolio.json'), 'utf8'),
    fs.readFile(path.join(root, 'src/_data/site.json'), 'utf8'),
    loadContent(root, { drafts: includeDrafts }),
  ]);

  const rawSports = JSON.parse(sportsRaw);
  const rawPlaces = JSON.parse(placesRaw);
  const rawPapers = JSON.parse(papersRaw);
  validateHouseData({ rawPapers, rawSports });
  const rawPortfolio = JSON.parse(portfolioRaw);
  const site = JSON.parse(siteRaw);
  const uiEn = locales[0];
  const uiZh = locales[1];

  // -------------------------------------------------------------------------
  // CATEGORY 1: ARTICLES (all published entries in content/blog & content/reports,
  //             plus the Personal writing archive as the final line of the list)
  //             -> The Writing Desk: one neat stack of cotton paper
  // -------------------------------------------------------------------------
  const articleEntries = publishedEntries
    .filter((e) => e.type === 'blog' || e.type === 'reports')
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
    .map((e) => {
      const resEn = extractOpeningBlocksFromHtml(e.html, {
        mode: 'article',
        maxChars: 580,
        fallbackSummary: e.summary || e.title,
        extractNoteSourceLinks: true,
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
    });

  const personalWritingRow = {
    id: 'archive-personal-writing',
    slug: 'personal-writing',
    type: 'collection',
    date: '',
    year: '',
    monthDay: '',
    lang: 'en',
    category: 'personal',
    title: {
      en: 'Personal writing',
      zh: '个人随笔',
    },
    summary: { en: '', zh: '' },
    openingBlocks: { en: [], zh: [] },
    opening: { en: [], zh: [] },
    url: { en: '/writing/personal/', zh: '/zh/writing/personal/' },
    directUrl: { en: '/writing/personal/', zh: '/zh/writing/personal/' },
    readingTime: 0,
  };

  const articleItems = [...articleEntries, personalWritingRow];

  const articleYearMap = new Map();
  for (const art of articleEntries) {
    if (!articleYearMap.has(art.year)) articleYearMap.set(art.year, []);
    articleYearMap.get(art.year).push(art);
  }
  const articleGroups = [...articleYearMap.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([year, items]) => ({ year, items }));

  // -------------------------------------------------------------------------
  // CATEGORY 2: NEWS -> The Newspaper on the Tea Table (direct link to Daily Nuts /today)
  // -------------------------------------------------------------------------

  // -------------------------------------------------------------------------
  // CATEGORY 3: ABOUT ME -> Personal Album on the Sunlit Oak Window Bench
  //             Strictly built from ui.js, biography.js, site.json, and portrait.jpg
  // -------------------------------------------------------------------------
  const eduMilestones = milestones
    .filter((m) => m.group === 'education')
    .sort((a, b) => b.start - a.start || b.end - a.end)
    .map((m) => ({
      id: m.id,
      period: { en: m.en.period, zh: m['zh-CN'].period },
      title: { en: m.en.title, zh: m['zh-CN'].title },
      detail: { en: m.en.description, zh: m['zh-CN'].description },
    }));

  const pressLinks = milestones.flatMap((m) =>
    (Array.isArray(m.links) ? m.links : []).map((lk) => ({
      label: { en: lk.en, zh: lk['zh-CN'] || lk.en },
      url: lk.url,
      external: true,
    }))
  );
  const startupMilestone = milestones.find((m) => m.id === 'startup');
  const communityMilestones = milestones
    .filter((m) => m.group === 'community')
    .sort((a, b) => b.end - a.end || b.start - a.start)
    .map((m) => ({
      id: m.id,
      period: { en: m.en.period, zh: m['zh-CN'].period },
      title: { en: m.en.title, zh: m['zh-CN'].title },
      detail: { en: m.en.description, zh: m['zh-CN'].description },
    }));

  const personalAlbum = {
    portrait: '/assets/portrait.jpg',
    pages: [
      {
        id: 'album-p1-portrait',
        heading: { en: 'Yuxin Hou · 侯煜欣', zh: '侯煜欣 · Yuxin Hou' },
        sub: {
          en: uiEn.role,
          zh: uiZh.role,
        },
        portrait: '/assets/portrait.jpg',
        portraitCaption: {
          en: uiEn.identity,
          zh: uiZh.identity,
        },
        entries: [],
        links: [],
      },
      {
        id: 'album-p2-intro-cv',
        heading: null,
        paragraphs: {
          en: [uiEn.heroText, uiEn.aboutMore],
          zh: [uiZh.heroText, uiZh.aboutMore],
        },
        entries: [],
        links: [
          { label: { en: 'Curriculum Vitae (PDF)', zh: '英文简历（PDF）' }, url: '/assets/resumes/Yuxin_Hou_Resume_EN.pdf', external: true },
          { label: { en: 'Résumé in Chinese (PDF)', zh: '中文简历（PDF）' }, url: '/assets/resumes/Hou_Yuxin_Resume_CN.pdf', external: true },
          { label: { en: 'Full About Page', zh: '完整关于页' }, url: '/about/', urlZh: '/zh/about/', external: false },
        ],
      },
      {
        id: 'album-p3-education',
        heading: { en: 'Academic Training (2015–2028)', zh: '教育与访问经历（2015–2028）' },
        entries: eduMilestones,
        links: [],
      },
      {
        id: 'album-p4-work',
        heading: { en: 'Product Building & AI Advisory', zh: '产品研发与行业 AI 咨询' },
        entries: [
          ...(startupMilestone ? [{
            id: 'startup',
            period: { en: startupMilestone.en.period, zh: startupMilestone['zh-CN'].period },
            title: { en: startupMilestone.en.title, zh: startupMilestone['zh-CN'].title },
            detail: {
              en: startupMilestone.en.description,
              zh: startupMilestone['zh-CN'].description,
            },
          }] : []),
          {
            id: 'consulting-summary',
            period: { en: consultingSummary.en.period, zh: consultingSummary['zh-CN'].period },
            title: {
              en: `${consultingSummary.en.title} · ${consultingSummary.en.role}`,
              zh: `${consultingSummary['zh-CN'].title} · ${consultingSummary['zh-CN'].role}`,
            },
            detail: { en: consultingSummary.en.description, zh: consultingSummary['zh-CN'].description },
          },
        ],
        links: [],
      },
      {
        id: 'album-p5-community',
        heading: { en: 'Nonprofits & Fieldwork (2016–2024)', zh: '公益机构与乡村夏令营（2016–2024）' },
        entries: communityMilestones,
        links: [],
      },
      ...(pressLinks.length > 0 ? [{
        id: 'album-p6-press',
        heading: { en: 'Interviews & Public Talks', zh: '访谈与公开分享' },
        entries: [],
        links: pressLinks,
      }] : []),
      {
        id: 'album-p7-contact',
        heading: { en: 'Correspondence & Profiles', zh: '通信与学术主页' },
        paragraphs: {
          en: [],
          zh: [],
        },
        entries: [],
        links: [
          { label: { en: `Email · ${site.email}`, zh: `邮件 · ${site.email}` }, url: `mailto:${site.email}`, external: false },
          { label: { en: 'Google Scholar', zh: 'Google Scholar 学术主页' }, url: 'https://scholar.google.com/citations?user=NX7qkNAAAAAJ', external: true },
          { label: { en: 'GitHub · houx15', zh: 'GitHub · houx15' }, url: site.github, external: true },
          { label: { en: 'Podcast · Emergence FM (涌现FM)', zh: '播客 · 涌现FM（小宇宙）' }, url: 'https://www.xiaoyuzhoufm.com/podcast/69c0cc5b52e635e0091de4fe', external: true },
          { label: { en: 'Conversation with AI Companion', zh: '与 AI 作品集助手对话' }, url: '/chat/', urlZh: '/zh/chat/', external: false },
        ],
      },
    ],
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

  const projectItems = publishedEntries
    .filter((e) => e.type === 'projects')
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
    .map((e) => {
      const grp = classifyProjectGroup(e);
      const extLinks = Array.isArray(e.links) ? e.links : [];
      return {
        id: e.slug,
        slug: e.slug,
        cmd: e.slug,
        group: grp,
        date: e.date,
        featured: Boolean(e.featured),
        name: {
          en: e.title,
          zh: e.zh?.title || e.title,
        },
        summary: {
          en: e.summary || '',
          zh: e.zh?.summary || e.summary || '',
        },
        url: e.url,
        urlZh: e.zh?.url || e.url,
        externalLinks: extLinks.map((l) => ({ label: l.label, url: l.url })),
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
  const basePins = (Array.isArray(rawPlaces) ? rawPlaces : []).map((pl, idx) => {
    const mIds = Array.isArray(pl.milestoneIds) ? pl.milestoneIds : [];
    const linked = mIds.map((id) => milestoneMap.get(id)).filter(Boolean);
    const noteEn = pl.note?.en
      || linked.map((m) => `${m.en.title} (${m.en.period}): ${m.en.description}`).join(' ');
    const noteZh = pl.note?.['zh-CN'] || pl.note?.zh
      || linked.map((m) => `${m['zh-CN'].title}（${m['zh-CN'].period}）：${m['zh-CN'].description}`).join(' ');
    return {
      id: pl.id || `pin-place-${idx + 1}`,
      lat: typeof pl.lat === 'number' ? pl.lat : 35.0,
      lon: typeof pl.lon === 'number' ? pl.lon : 105.0,
      region: pl.region || (pl.lon >= 73 && pl.lon <= 136 && pl.lat >= 18 && pl.lat <= 54 ? 'china' : 'global'),
      kind: pl.kind || 'campus',
      place: {
        en: pl.place?.en || pl.id,
        zh: pl.place?.['zh-CN'] || pl.place?.zh || pl.place?.en || pl.id,
      },
      period: pl.period || '',
      note: {
        en: noteEn || pl.place?.en || '',
        zh: noteZh || pl.place?.['zh-CN'] || pl.place?.en || '',
      },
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
      lat: grp.lat,
      lon: grp.lon,
      region: grp.region,
      kind: 'mountain',
      place: grp.place,
      period,
      note: { en: noteEn, zh: noteZh },
      url: firstWithUrl?.url || null,
    };
  });

  const travelPins = [...basePins, ...sportPins];

  // -------------------------------------------------------------------------
  // ROOMS & STATIONS (3 Active Wings; AI Factory Doors Stay Closed as Scenery)
  // -------------------------------------------------------------------------
  const dailyNutsUrl = 'https://dailynuts.houyx15.workers.dev/today';

  const rooms = [
    {
      id: 'study',
      name: { en: 'The Study', zh: '书房' },
      shortTab: { en: 'Study', zh: '书房' },
      defaultMobileScrollFrac: 0.648,
      subtitle: {
        en: 'Reading notes on the shelf, research papers in the oak cabinet, Daily Nuts on the tea table, articles on the desk, and personal album on the window bench',
        zh: '书架读书笔记、橡木柜学术论文、茶几每日坚果报纸、书桌文章稿叠与窗台个人册页',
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
      subtitle: {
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
      subtitle: {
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
      box: { x: 0.52, y: 0.46, w: 0.19, h: 0.33 },
      plate: { x: 0.635, y: 0.628, angle: 6.0, material: 'brass', text: { en: 'Articles', zh: '文章' } },
      shortTitle: { en: 'Articles', zh: '文章' },
      title: { en: 'Writing Desk · Articles & Essays', zh: '窗前书桌 · 文章与随笔稿叠' },
      returnLabel: { en: 'Back to Study', zh: '返回书房' },
    },
    {
      id: 'study-album',
      category: 'about',
      room: 'study',
      art: '/assets/lab/v7/art/station-album.webp',
      artSquare: '/assets/lab/v7/art/station-album-square.webp',
      artPortrait: '/assets/lab/v7/art/station-album-portrait.webp',
      box: { x: 0.716, y: 0.632, w: 0.070, h: 0.074 },
      plate: { x: 0.7615, y: 0.681, skewY: -0.32, scaleX: 0.84, compact: true, material: 'brass', text: { en: 'About Me', zh: '关于我' } },
      shortTitle: { en: 'About Me', zh: '关于我' },
      title: { en: 'Personal Album · About Me', zh: '窗台个人册页 · 关于我' },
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
    personalAlbum,
    publishedPapers,
    workingPapers,
    bookshelfBooks,
    projectsDirectory: {
      total: projectItems.length,
      groups: projectGroups,
      items: projectItems,
    },
    podcastDeck,
    races,
    travelPins,
  };
}
