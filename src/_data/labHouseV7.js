import fs from 'node:fs/promises';
import path from 'node:path';
import { load } from 'cheerio';
import { loadContent } from '../../lib/content.mjs';
import { resolvePaperEarLabel, validateHouseData } from '../../lib/validate-house-data.mjs';
import { milestones, consultingSummary } from '../assets/biography.js';
import { locales } from '../assets/ui.js';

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

function extractParagraphsFromHtml(html, maxParas = 3, maxChars = 560, fallbackSummary = '') {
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

  $('figure, style, script, pre, table, .katex-display, [data-chart], sup.footnote-ref, section.footnotes').remove();
  $('br').replaceWith('\n');

  const paras = [];
  let total = 0;
  const candidateNodes = $('p').toArray();
  const blockNodes = candidateNodes.length > 0 ? candidateNodes : $('blockquote, li, h2, h3').toArray();

  for (const el of blockNodes) {
    const raw = $(el).text();
    const lines = raw
      .split('\n')
      .map((ln) => ln.replace(/[ \t\r\u00a0]+/g, ' ').trim())
      .filter(Boolean);
    const txt = lines.join('\n').trim();
    if (!txt) continue;

    if (paras.length >= maxParas) break;
    if (total + txt.length <= maxChars) {
      paras.push(txt);
      total += txt.length;
      continue;
    }

    const remaining = maxChars - total;
    if (paras.length > 0 && remaining < 120) break;

    const clipped = clipProseAtBoundary(txt, Math.max(120, remaining));
    if (paras.length === 0 || total + clipped.length <= maxChars + 45) {
      paras.push(clipped);
      total += clipped.length;
    }
    break;
  }

  if (paras.length === 0) {
    const extraBlocks = $('blockquote, li, h2, h3')
      .toArray()
      .map((el) => $(el).text().replace(/[ \t\r\u00a0]+/g, ' ').trim())
      .filter(Boolean)
      .join(' ');
    const fallback = (
      $.text().replace(/[ \t\r\u00a0]+/g, ' ').trim()
      || extraBlocks
      || String(fallbackSummary || '').trim()
      || figureFallbacks[0]
      || ''
    );
    if (fallback) paras.push(clipProseAtBoundary(fallback, maxChars));
  }
  return paras;
}

function extractTrailingNoteActionLinks(html) {
  const $ = load(html || '');
  $('figure, style, script, pre, table, .katex-display, [data-chart], sup.footnote-ref, section.footnotes').remove();
  const firstP = $('p').first();
  const sourceLinks = [];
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
        // Match short trailing action links preceded by a separator like "·" or "|" (e.g. "· 在线全文 · PDF")
        let prevIdx = idx - 1;
        while (prevIdx >= 0 && contents[prevIdx].type === 'text' && !String(contents[prevIdx].data || '').trim()) {
          prevIdx--;
        }
        const prevNode = prevIdx >= 0 ? contents[prevIdx] : null;
        const prevText = prevNode?.type === 'text' ? String(prevNode.data || '') : '';
        const hasSep = /[·|/｜]\s*$/.test(prevText);
        if (hasSep && label && label.length <= 24 && (/^https?:\/\//i.test(href) || href.startsWith('/'))) {
          sourceLinks.unshift({ label, url: href });
          $(node).remove();
          if (prevNode?.type === 'text') {
            prevNode.data = prevText.replace(/\s*[·|/｜]\s*$/, '');
          }
          idx = prevIdx;
          continue;
        }
      }
      break;
    }
    // If unlinked plain words like "· 在线全文 · PDF" appear without addresses, omit them cleanly
    const cleanedFirst = firstP.text().replace(/(?:\s*[·|/｜]\s*(?:在线全文|PDF|HTML|Online full text))+\s*$/i, '').trim();
    if (!cleanedFirst || /^(?:在线全文|PDF|HTML)(?:\s*[·|/｜]\s*(?:在线全文|PDF|HTML))*$/i.test(cleanedFirst)) {
      firstP.remove();
    } else if (sourceLinks.length === 0 && cleanedFirst !== firstP.text().trim()) {
      firstP.text(cleanedFirst);
    }
  }
  return { cleanedHtml: $.html(), sourceLinks };
}

function buildNoteBookData(entry) {
  const prepEn = extractTrailingNoteActionLinks(entry.html || '');
  const $ = load(prepEn.cleanedHtml || '');
  $('figure, style, script, pre, table, [data-chart], sup.footnote-ref, section.footnotes').remove();

  const blocksEn = [];
  const introParas = extractParagraphsFromHtml(prepEn.cleanedHtml, 3, 420);
  const introEn = clipProseAtBoundary((introParas.join('\n\n') || entry.summary || '').trim(), 420);
  if (introEn) blocksEn.push(introEn);

  let totalLen = introEn.length;
  const h2s = $('h2').toArray();
  for (const h2 of h2s.slice(0, 5)) {
    if (totalLen >= 920) break;
    const heading = $(h2).text().replace(/\s+/g, ' ').trim();
    const bodyParts = [];
    let sib = h2.nextSibling;
    while (sib) {
      if (sib.type === 'tag' && sib.tagName === 'h2') break;
      if (sib.type === 'tag' && (sib.tagName === 'p' || sib.tagName === 'ul' || sib.tagName === 'ol')) {
        const t = $(sib).text().replace(/\s+/g, ' ').trim();
        if (t) bodyParts.push(t);
      }
      sib = sib.nextSibling;
    }
    const joined = bodyParts.join(' ').trim();
    if (heading && joined) {
      const budget = Math.max(180, 960 - totalLen);
      const clipped = clipProseAtBoundary(joined, budget);
      if (clipped) {
        blocksEn.push(`${heading} — ${clipped}`);
        totalLen += heading.length + clipped.length + 3;
      }
    }
  }

  const fullEn = blocksEn.join('\n\n').trim() || clipProseAtBoundary(entry.summary || entry.title, 420);
  const prepZh = entry.zh?.html ? extractTrailingNoteActionLinks(entry.zh.html) : null;
  const fullZh = prepZh
    ? (() => {
        const zhParas = extractParagraphsFromHtml(prepZh.cleanedHtml, 5, 860, entry.zh.summary || fullEn);
        return zhParas.join('\n\n').trim() || fullEn;
      })()
    : fullEn;
  const linksEn = prepEn.sourceLinks;
  const linksZh = prepZh ? (prepZh.sourceLinks.length > 0 ? prepZh.sourceLinks : linksEn) : linksEn;

  const singlePages = [
    {
      kicker: { en: entry.date, zh: entry.date },
      heading: { en: entry.title, zh: entry.zh?.title || entry.title },
      body: { en: fullEn, zh: fullZh },
      sourceLinks: { en: linksEn, zh: linksZh },
      url: entry.url,
    },
  ];

  const spreads = [
    {
      left: singlePages[0],
      right: {
        kicker: null,
        heading: null,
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
      const enBudget = (e.lang && e.lang.startsWith('zh')) ? 450 : 545;
      const openingEn = extractParagraphsFromHtml(e.html, 3, enBudget, e.summary || e.title);
      const openingZh = e.zh
        ? extractParagraphsFromHtml(e.zh.html, 3, 450, e.zh.summary || e.summary || e.zh.title)
        : openingEn;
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
        opening: {
          en: openingEn,
          zh: openingZh,
        },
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
