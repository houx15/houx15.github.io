import fs from 'node:fs/promises';
import path from 'node:path';
import { load } from 'cheerio';
import { loadContent } from '../../lib/content.mjs';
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
      if (!acc && s.length > budget + 60) break;
      acc = next;
    }
    if (acc.length >= 36) return acc;
  }

  // 3. Fallback for an extra-long single sentence: stop at last clause punctuation or whole word boundary
  const slice = clean.slice(0, budget);
  const clauseMatch = Math.max(
    slice.lastIndexOf('，'),
    slice.lastIndexOf('；'),
    slice.lastIndexOf('：'),
    slice.lastIndexOf('、'),
    slice.lastIndexOf(', '),
    slice.lastIndexOf('; '),
    slice.lastIndexOf(' — ')
  );
  if (clauseMatch >= Math.floor(budget * 0.55)) {
    return `${slice.slice(0, clauseMatch).trimEnd()}…`;
  }
  const lastSpace = slice.lastIndexOf(' ');
  if (lastSpace >= Math.floor(budget * 0.6)) {
    return `${slice.slice(0, lastSpace).replace(/[.,;:!?-]+$/, '').trimEnd()}…`;
  }
  return `${slice.trimEnd()}…`;
}

function extractParagraphsFromHtml(html, maxParas = 3, maxChars = 560) {
  const $ = load(html || '');
  $('figure, style, script, pre, table, .katex-display, [data-chart], sup.footnote-ref, section.footnotes').remove();
  $('br').replaceWith('\n');

  const paras = [];
  let total = 0;
  for (const el of $('p').toArray()) {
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
    // Only append if clipped fits cleanly or this is the very first block
    if (paras.length === 0 || total + clipped.length <= maxChars + 45) {
      paras.push(clipped);
      total += clipped.length;
    }
    break;
  }

  if (paras.length === 0) {
    const fallback = $.text().replace(/[ \t\r\u00a0]+/g, ' ').trim();
    if (fallback) paras.push(clipProseAtBoundary(fallback, maxChars));
  }
  return paras;
}

function buildNoteBookData(entry) {
  const $ = load(entry.html || '');
  $('figure, style, script, pre, table, [data-chart], sup.footnote-ref, section.footnotes').remove();

  const sections = [];
  const h2s = $('h2').toArray();
  if (h2s.length > 0) {
    for (const h2 of h2s.slice(0, 5)) {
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
        sections.push({
          heading,
          body: clipProseAtBoundary(joined, 340),
        });
      }
    }
  }

  const introParas = extractParagraphsFromHtml(entry.html, 2, 300);
  const introText = (entry.summary || introParas.join(' ')).trim();
  const singlePages = [
    {
      kicker: { en: `READING NOTE · ${entry.date}`, zh: `读书与拆解笔记 · ${entry.date}` },
      heading: { en: entry.title, zh: entry.zh?.title || entry.title },
      body: { en: introText, zh: entry.zh?.summary || introText },
      url: entry.url,
    },
  ];

  for (let i = 0; i < sections.length && singlePages.length < 6; i++) {
    singlePages.push({
      kicker: { en: `SECTION 0${i + 1}`, zh: `笔记摘录 · 0${i + 1}` },
      heading: { en: sections[i].heading, zh: sections[i].heading },
      body: { en: sections[i].body, zh: sections[i].body },
      url: i === sections.length - 1 || singlePages.length === 5 ? entry.url : null,
    });
  }

  const spreadPages = singlePages.map((pg, idx) => ({
    ...pg,
    url: idx === singlePages.length - 1 ? entry.url : null,
  }));

  if (spreadPages.length % 2 === 1) {
    spreadPages.push({
      kicker: { en: 'COMPLETE NOTE', zh: '完整笔记原文' },
      heading: { en: `${entry.readingTime} min read`, zh: `全文约 ${entry.readingTime} 分钟阅读` },
      body: {
        en: entry.summary || introText,
        zh: entry.zh?.summary || entry.summary || introText,
      },
      url: entry.url,
    });
  }

  const spreads = [];
  for (let i = 0; i < spreadPages.length; i += 2) {
    spreads.push({ left: spreadPages[i], right: spreadPages[i + 1] });
  }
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
  const [sportsRaw, papersRaw, siteRaw, publishedEntries] = await Promise.all([
    fs.readFile(path.join(root, 'src/_data/sports.json'), 'utf8'),
    fs.readFile(path.join(root, 'src/_data/papers.json'), 'utf8'),
    fs.readFile(path.join(root, 'src/_data/site.json'), 'utf8'),
    loadContent(root, { drafts: false }),
  ]);

  const rawSports = JSON.parse(sportsRaw);
  const rawPapers = JSON.parse(papersRaw);
  const site = JSON.parse(siteRaw);
  const uiEn = locales[0];
  const uiZh = locales[1];

  // -------------------------------------------------------------------------
  // CATEGORY 1: ARTICLES (all published entries in content/blog & content/reports)
  //             -> The Writing Desk: one neat stack of cotton paper
  // -------------------------------------------------------------------------
  const articleItems = publishedEntries
    .filter((e) => e.type === 'blog' || e.type === 'reports')
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug))
    .map((e) => {
      const enBudget = (e.lang && e.lang.startsWith('zh')) ? 450 : 545;
      const openingEn = extractParagraphsFromHtml(e.html, 3, enBudget);
      const openingZh = e.zh ? extractParagraphsFromHtml(e.zh.html, 3, 450) : openingEn;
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

  const articleYearMap = new Map();
  for (const art of articleItems) {
    if (!articleYearMap.has(art.year)) articleYearMap.set(art.year, []);
    articleYearMap.get(art.year).push(art);
  }
  const articleGroups = [...articleYearMap.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([year, items]) => ({ year, items }));

  // -------------------------------------------------------------------------
  // CATEGORY 2: NEWS -> The Newspaper on the Tea Table (Daily Nuts)
  // -------------------------------------------------------------------------
  // Loaded via build-time loadDailyNuts() with sanitized last-good snapshot fallback.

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
              en: 'Built AI education products for schools and providers, leading a 20+ person product, design, engineering, and testing team and establishing the education research team.',
              zh: '面向学校与教育机构开发 AI 教育产品，带领 20 余人产研测团队负责多条产品线，并组建教育研究部门推动学习数据分析与产品实践结合。',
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
        entries: communityMilestones.map((c) => ({
          ...c,
          detail: {
            en: c.detail.en.length > 140 ? `${c.detail.en.slice(0, 139).trimEnd()}…` : c.detail.en,
            zh: c.detail.zh.length > 82 ? `${c.detail.zh.slice(0, 81).trimEnd()}…` : c.detail.zh,
          },
        })),
        links: [],
      },
      {
        id: 'album-p6-contact',
        heading: { en: 'Correspondence & Profiles', zh: '通信与学术主页' },
        paragraphs: {
          en: [`Email: ${site.email}`, 'Outside research and engineering: cycling, running, mountain trail running, and CrossFit.'],
          zh: [`电子邮箱：${site.email}`, '学术与开发之外的日常爱好：公路与山野骑行、跑步、越野跑与 CrossFit。'],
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

  const publishedPapers = rawPapers.published.map((p, idx) => ({
    id: p.id,
    tabCode: `${p.year}-${String(idx + 1).padStart(2, '0')}`,
    tabLabel: publishedTabLabels[p.id] || { en: p.title.en, zh: p.title['zh-CN'] },
    earLabel: publishedEarLabels[p.id] || { en: p.title.en.slice(0, 12), zh: p.title['zh-CN'].slice(0, 6) },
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
    abstract: p.abstract
      ? { en: p.abstract.en, zh: p.abstract['zh-CN'] }
      : {
          en: 'Published in Chinese Journal of Sociology (2025, Vol. 11(1), pp. 121–157; DOI: 10.1177/2057150X241306780). Surveys text representation, computational measurement, causal inference with text, and large language models in social science research.',
          zh: '发表于 Chinese Journal of Sociology（2025 年第 11 卷第 1 期，第 121–157 页；DOI: 10.1177/2057150X241306780），系统梳理社会科学研究中的文本表征、计算测量、文本因果推断与大语言模型方法。',
        },
  }));

  const workingNotes = {
    'opinion-structures': {
      url: '/research/#opinion-structures',
      repoUrl: 'https://github.com/houx15/opinion-structure-across-societies',
      note: {
        en: 'Compares associations among nine policy opinions in surveys and social media across the US, Europe, and China using pairwise correlations, semantic similarity, and effective dimensionality.',
        zh: '比较美国、欧洲与中国的问卷调查及社交媒体数据中九类政策意见之间的关联（两两相关、语义相似度与有效维度）。',
      },
    },
    'friends-polarization': {
      url: '/research/#friends-polarization',
      repoUrl: null,
      note: {
        en: 'Working manuscript by Junming Huang, Yu Xie, and Yuxin Hou examining how scale-free network structure biases opinion perception and amplifies online polarization.',
        zh: '黄俊铭、谢宇、侯煜欣合作的工作论文，探讨无标度网络结构如何造成意见感知偏差并放大在线极化。',
      },
    },
    'gender-norms': {
      url: '/research/',
      repoUrl: null,
      note: {
        en: 'Working manuscript by Jia Yu, Rachel Ngai, Ting Chen, and Yuxin Hou (authors in alphabetical order) on embedding gender norms.',
        zh: '于佳、Rachel Ngai、陈婷、侯煜欣合作的工作论文（作者按姓氏字母排序）。',
      },
    },
    'gender-participation': {
      url: '/research/',
      repoUrl: null,
      note: {
        en: 'Working manuscript by Yuxin Hou and Airan Liu examining circulation and expression across public affairs and celebrity culture on Weibo.',
        zh: '侯煜欣、刘爱然合作的工作论文，考察微博公共事务与娱乐文化领域的信息传播与表达。',
      },
    },
    'ai-superpowers': {
      url: '/research/',
      repoUrl: null,
      note: {
        en: 'Collaborative working manuscript led by Yu Xie with coauthors at Princeton University and Peking University.',
        zh: '谢宇领衔、普林斯顿大学与北京大学合作团队的工作论文。',
      },
    },
  };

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
    'gender-norms': { en: 'Gender Norms', zh: '性别规范表征' },
    'gender-participation': { en: 'Weibo Gender', zh: '微博性别参与' },
    'ai-superpowers': { en: 'US–China AI', zh: '中美AI竞争力' },
  };

  const workingPapers = rawPapers.working.map((p, idx) => {
    const extra = workingNotes[p.id] || { url: '/research/', repoUrl: null, note: { en: 'Working manuscript.', zh: '工作论文。' } };
    const num = String(idx + 1).padStart(2, '0');
    return {
      id: p.id,
      tabCode: `WP-${num}`,
      tabCodeZh: `待刊 ${num}`,
      tabLabel: workingTabLabels[p.id] || { en: p.title.en, zh: p.title['zh-CN'] },
      earLabel: workingEarLabels[p.id] || { en: p.title.en.slice(0, 12), zh: p.title['zh-CN'].slice(0, 6) },
      title: { en: p.title.en, zh: p.title['zh-CN'] },
      authors: { en: p.authors.en.join(', '), zh: p.authors['zh-CN'].join('、') },
      url: extra.url,
      repoUrl: extra.repoUrl,
      note: extra.note,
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
    { id: 'learning-apps', label: { en: 'Learning & Reading', zh: '学习与阅读应用' }, shortLabel: { en: 'Learning', zh: '学习与阅读' } },
    { id: 'agent-systems', label: { en: 'Agent & Dev Systems', zh: 'Agent 与开发工具' }, shortLabel: { en: 'Agents', zh: '开发工具' } },
    { id: 'research-writing', label: { en: 'Research & Writing', zh: '学术与写作工作流' }, shortLabel: { en: 'Research', zh: '学术与写作' } },
    { id: 'voice-hardware', label: { en: 'Voice, Media & Hardware', zh: '语音、播客与硬件' }, shortLabel: { en: 'Voice & HW', zh: '语音与硬件' } },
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
    sentence: {
      en: 'Conversations on AI research, technology practice, and society, hosted on Xiaoyuzhou FM.',
      zh: '围绕人工智能研究、技术实践与社会议题展开对话的播客节目。',
    },
    listenLabel: {
      en: 'Listen on Xiaoyuzhou',
      zh: '在小宇宙收听',
    },
  };

  // -------------------------------------------------------------------------
  // CATEGORY 8: SPORT -> Alpine Mountain Door (strictly sports.json + disciplines, zero blog duplication!)
  // -------------------------------------------------------------------------
  const races = rawSports.map((r, idx) => {
    const brokenTls = typeof r.url === 'string' && r.url.includes('race.leiut.cn');
    const isTri = /铁人三项|Triathlon/i.test(r.name.en + r.name['zh-CN']);
    const parsedKm = Number((r.distance.en.match(/(\d+(?:\.\d+)?)\s*km/i) || [])[1] || 0);
    return {
      id: `race-${idx + 1}`,
      date: r.date,
      name: { en: r.name.en, zh: r.name['zh-CN'] },
      distance: { en: r.distance.en, zh: r.distance['zh-CN'] },
      discipline: isTri
        ? { en: 'Standard Triathlon', zh: '标准距离铁三' }
        : { en: 'Trail Run', zh: '山野越野跑' },
      isTriathlon: isTri,
      url: brokenTls ? null : r.url,
      km: parsedKm,
      dnf: /DNF/i.test(r.distance.en),
    };
  });

  // -------------------------------------------------------------------------
  // CATEGORY 9: PLACES -> Milky Way Travel Globe (strictly biography.js + sports.json)
  // -------------------------------------------------------------------------
  const travelPins = [
    {
      id: 'pin-beijing',
      lat: 40.00,
      lon: 116.32,
      region: 'china',
      kind: 'campus',
      place: { en: 'Beijing · Tsinghua & Peking University', zh: '北京 · 清华大学与北京大学' },
      period: '2015 — 2028',
      note: {
        en: 'Tsinghua Mechanical Engineering B.E. (2015–21) & Education M.A. (2021–24); Higgz Co-founder & CTO (2016–22); UNICEF China intern (2023); Peking University Sociology PhD (2024–28).',
        zh: '清华大学机械工程学士（2015–21）与教育硕士（2021–24）、悉之教育联合创始人兼 CTO（2016–22）、联合国儿童基金会实习（2023）、北京大学社会研究中心博士生（2024–28）。',
      },
      url: null,
    },
    {
      id: 'pin-princeton',
      lat: 40.35,
      lon: -74.66,
      region: 'global',
      kind: 'campus',
      place: { en: 'Princeton, New Jersey · USA', zh: '美国新泽西 · 普林斯顿大学' },
      period: '2026 — 2027',
      note: {
        en: 'Visiting Student Research Collaborator (VSRC) at Princeton University.',
        zh: '普林斯顿大学访问学生研究合作者（VSRC，2026–2027）。',
      },
      url: null,
    },
    {
      id: 'pin-oxford',
      lat: 51.75,
      lon: -1.25,
      region: 'global',
      kind: 'campus',
      place: { en: 'Oxford · United Kingdom', zh: '英国 · 牛津大学' },
      period: '2016.07',
      note: {
        en: 'University of Oxford summer exchange program in English communication and writing.',
        zh: '2016 年 7 月牛津大学暑期交流项目（英语交流与写作课程）。',
      },
      url: null,
    },
    {
      id: 'pin-zunyi',
      lat: 27.70,
      lon: 106.93,
      region: 'china',
      kind: 'community',
      place: { en: 'Zunyi, Guizhou', zh: '贵州遵义 · 乡村夏令营' },
      period: '2016 — 2017',
      note: {
        en: 'Two 21-day rural summer camps with Tsinghua volunteer teaching team as curriculum lead and team lead.',
        zh: '两次随清华大学支教团赴贵州遵义参与 21 天乡村夏令营，先后任课程组组长与支队长。',
      },
      url: null,
    },
    {
      id: 'pin-siguniang',
      lat: 31.11,
      lon: 102.90,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Mt. Siguniang · Sichuan', zh: '四川 · 四姑娘山' },
      period: '2025-11 & 2026-05',
      note: {
        en: 'Ultra Tour Mt. Siguniang KLNZ35 (35 km, 2025-11) and Yun Jian Hua Jing Trail Run (29 km, 2026-05).',
        zh: '2025-11 环四姑娘山超级越野跑（35 km）与 2026-05 四姑娘山云间花径越野跑（29 km）。',
      },
      url: 'https://www.sgns.cn/info/5a/20-news/6406-2025-11-01-09-22-10',
    },
    {
      id: 'pin-shennongjia',
      lat: 31.74,
      lon: 110.68,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Shennongjia · Hubei', zh: '湖北 · 神农架' },
      period: '2025-09',
      note: {
        en: 'UTSS Shennongjia Forest Trail Run — 70 km.',
        zh: '2025-09 UTSS 神农架森林越野跑（70 km）。',
      },
      url: 'https://itra.run/Races/RaceResults/UTSS.Shennongjia.Forest.Trail.Run.70km/2025/109225',
    },
    {
      id: 'pin-songhua',
      lat: 43.72,
      lon: 126.68,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Songhua Lake · Jilin', zh: '吉林松花湖 · 东北100' },
      period: '2025-08',
      note: {
        en: 'Northeast 100 Songhua Lake Trail Race — 50 km · DNF.',
        zh: '2025-08 东北 100 松花湖跑山赛（50 km · DNF）。',
      },
      url: null,
    },
    {
      id: 'pin-caofeidian',
      lat: 39.27,
      lon: 118.46,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Caofeidian · Hebei', zh: '河北曹妃甸 · 铁人三项赛' },
      period: '2025-07',
      note: {
        en: 'Caofeidian International Triathlon Open — Standard distance.',
        zh: '2025-07 曹妃甸国际铁人三项公开赛（标准距离）。',
      },
      url: 'https://sport.hebei.gov.cn/jingjitiyu/sshd/2025/0721/29575.html',
    },
    {
      id: 'pin-dalian',
      lat: 38.91,
      lon: 121.61,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Dalian · Liaoning', zh: '辽宁大连 · 大连100' },
      period: '2025-05',
      note: {
        en: 'Dalian 100 Ultra Trail — 50 km.',
        zh: '2025-05 大连 100 越野赛（50 km）。',
      },
      url: null,
    },
    {
      id: 'pin-mountyun',
      lat: 35.55,
      lon: 111.02,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Mount Yun · Shanxi', zh: '山西乡宁 · 云丘山 by UTMB' },
      period: '2025-04',
      note: {
        en: 'Mount Yun by UTMB — 50 km.',
        zh: '2025-04 云丘山越野赛 by UTMB（50 km）。',
      },
      url: 'https://live.utmb.world/mountyun/2025/TMY',
    },
    {
      id: 'pin-wenling',
      lat: 28.37,
      lon: 121.38,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Wenling Golden Coast · Zhejiang', zh: '浙江温岭 · 黄金海岸跑山赛' },
      period: '2025-03',
      note: {
        en: 'Wenling Golden Coast Trail Race — 25 km.',
        zh: '2025-03 温岭黄金海岸跑山赛（25 km）。',
      },
      url: 'https://www.haimont.cn/news/haimont-wenling-trail-running-race.html',
    },
    {
      id: 'pin-chimu',
      lat: 27.97,
      lon: 119.63,
      region: 'china',
      kind: 'mountain',
      place: { en: 'Mt. Chimu, Jingning · Zhejiang', zh: '浙江景宁 · 环敕木山越野赛' },
      period: '2026-04',
      note: {
        en: 'Chimu Mountain Trail Race — 42 km.',
        zh: '2026-04 环敕木山越野赛（42 km）。',
      },
      url: null,
    },
  ];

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
          plate: { x: 0.128, y: 0.586, angle: 1.5, material: 'brass', text: { en: 'Studio', zh: '画室' } },
          leaf: { x0: 0.072, yTop0: 0.262, yBot0: 0.720, x1: 0.188, yTop1: 0.274, yBot1: 0.715, wall: 'left', hinge: 'left', maxAngle: 0.78 },
        },
        {
          id: 'door-study-to-workshop',
          to: 'workshop',
          kind: 'interior',
          shortTitle: { en: 'Workshop', zh: '工坊' },
          label: { en: 'Oak Door to Workshop', zh: '通往工坊的橡木门' },
          box: { x: 0.822, y: 0.21, w: 0.14, h: 0.64 },
          plate: { x: 0.904, y: 0.553, angle: -1.6, material: 'brass', text: { en: 'Workshop', zh: '工坊' } },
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
          plate: { x: 0.128, y: 0.548, angle: 2.0, material: 'brass', text: { en: 'Study', zh: '书房' } },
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
          plate: { x: 0.884, y: 0.538, angle: -2.0, material: 'enamel', text: { en: 'Sport', zh: '运动' } },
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
          plate: { x: 0.100, y: 0.562, angle: 1.8, material: 'brass', text: { en: 'Study', zh: '书房' } },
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
          plate: { x: 0.888, y: 0.635, angle: -2.0, material: 'brass', text: { en: 'Places', zh: '足迹' } },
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
      box: { x: 0.235, y: 0.21, w: 0.175, h: 0.55 },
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
      artPortrait: '/assets/lab/v7/art/station-papers-cabinet-portrait.webp',
      artAltPortrait: '/assets/lab/v7/art/station-papers-lower-portrait.webp',
      box: { x: 0.415, y: 0.51, w: 0.082, h: 0.23 },
      plate: { x: 0.4680, y: 0.5856, angle: -3.5, material: 'paper-drawer-ink', text: { en: 'Papers', zh: '研究论文' } },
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
      box: { x: 0.185, y: 0.775, w: 0.155, h: 0.165 },
      plate: null, // Painted directly as 'DAILY NUTS · 每日坚果' masthead on the tea-table newspaper
      shortTitle: { en: 'Daily Nuts', zh: '每日坚果' },
      title: { en: 'DAILY NUTS · 每日坚果 (Today’s Newspaper)', zh: '每日坚果 · DAILY NUTS（今日报纸）' },
    },
    {
      id: 'study-desk-articles',
      category: 'articles',
      room: 'study',
      art: '/assets/lab/v7/art/station-articles-desk.webp',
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
      artPortrait: '/assets/lab/v7/art/station-album-portrait.webp',
      box: { x: 0.712, y: 0.618, w: 0.082, h: 0.105 },
      plate: { x: 0.7594, y: 0.6584, angle: -9.8, material: 'bookmark-ink', text: { en: 'About Me', zh: '关于我' } },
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
      plate: { x: 0.588, y: 0.615, angle: 4.5, material: 'brass', text: { en: 'Projects', zh: '项目' } },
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
