import { getLabLang, loadLabCatalog, escapeHtml } from './lab-common.js';

const DOMAIN_COLORS = {
  tools: { night: '#f0b95b', day: '#b85028' },
  research: { night: '#64d2e8', day: '#176070' },
  writing: { night: '#ee8396', day: '#9c3252' },
  garden: { night: '#6ad6a2', day: '#2b6f47' },
};

const STAR_SHORT = {
  'opinion-structures': { en: 'Opinion Structures', zh: '跨社会意见' },
  'llm-as-reviewer': { en: 'LLM-as-Reviewer', zh: 'LLM-as-Reviewer' },
  'trust-imputation': { en: 'Trust Imputation', zh: '国际信任插补' },
  'nlp-review': { en: 'NLP Review', zh: 'NLP 综述' },
  'friends-polarization': { en: 'Polarization', zh: '网络极化' },
  'policy-diffusion': { en: 'Policy Diffusion', zh: '政策扩散' },
  'mind-imprint': { en: 'Mind Imprint', zh: '思维印记' },
  'dailynuts': { en: 'DailyNuts', zh: 'DailyNuts' },
  'lingloom': { en: 'Lingloom', zh: 'Lingloom' },
  'booky-epub': { en: 'Booky Lab', zh: 'Booky Lab' },
  'knoweia': { en: 'Knoweia', zh: 'Knoweia' },
  'vocab-builder': { en: 'vocab-builder', zh: 'vocab-builder' },
  'lit-flow': { en: 'LitFlow', zh: 'LitFlow' },
  'edadreams': { en: 'EdaDreams', zh: 'EdaDreams' },
  'claude-coach': { en: 'Claude Coach', zh: 'Claude Coach' },
  'podcast-cutter': { en: 'Podcast Cutter', zh: '播客剪辑' },
  'review-hub': { en: 'review-hub', zh: 'review-hub' },
  'software-labor': { en: 'Software Labor', zh: '软件劳动市场' },
  'mass-notes': { en: 'MASS Notes', zh: 'MASS 笔记' },
  'personal-benchmark': { en: 'Personal Bench', zh: '个人基准' },
  'protect-brain': { en: 'Protect Brain', zh: '把什么留给自己' },
  'garden-wasteland': { en: 'Wasteland Garden', zh: '荒原花园' },
  'time-essay': { en: 'Learn About Time', zh: '时间随笔' },
};

// Deterministic constellation coordinates (normalized 0..1) so stars never collide
const STAR_POS = {
  'policy-diffusion': { x: 0.14, y: 0.78 },
  'nlp-review': { x: 0.25, y: 0.57 },
  'friends-polarization': { x: 0.19, y: 0.34 },
  'trust-imputation': { x: 0.34, y: 0.39 },
  'opinion-structures': { x: 0.33, y: 0.18 },
  'llm-as-reviewer': { x: 0.49, y: 0.24 },

  'lit-flow': { x: 0.44, y: 0.67 },
  'knoweia': { x: 0.56, y: 0.76 },
  'claude-coach': { x: 0.68, y: 0.81 },
  'booky-epub': { x: 0.64, y: 0.58 },
  'mind-imprint': { x: 0.61, y: 0.39 },
  'podcast-cutter': { x: 0.77, y: 0.69 },
  'edadreams': { x: 0.82, y: 0.53 },
  'lingloom': { x: 0.79, y: 0.25 },
  'vocab-builder': { x: 0.88, y: 0.36 },
  'dailynuts': { x: 0.71, y: 0.16 },

  'protect-brain': { x: 0.47, y: 0.49 },
  'mass-notes': { x: 0.56, y: 0.14 },
  'personal-benchmark': { x: 0.45, y: 0.11 },
  'software-labor': { x: 0.26, y: 0.27 },
  'review-hub': { x: 0.53, y: 0.36 },

  'garden-wasteland': { x: 0.86, y: 0.76 },
  'time-essay': { x: 0.91, y: 0.62 },
};

const ERAS = [
  { maxDate: '2023-12', label: { en: '2022–2023 · Tsinghua policy networks', zh: '2022–2023 · 清华政策网络起点' } },
  { maxDate: '2025-06', label: { en: 'Spring 2025 · NLP for social science', zh: '2025 春 · 社会科学 NLP 综述' } },
  { maxDate: '2025-11', label: { en: 'Late 2025 · Trust imputation & human judgment', zh: '2025 秋 · 国际信任插补与人机边界' } },
  { maxDate: '2026-03', label: { en: 'Early 2026 · Knoweia & agent coaching', zh: '2026 初 · Knoweia 与协作工具' } },
  { maxDate: '2026-06', label: { en: 'Mid 2026 · Mind Imprint, EPUB Reader, EdaDreams', zh: '2026 夏 · 思维印记、阅读器与探案游戏' } },
  { maxDate: '2026-10', label: { en: 'Oct 2026 · review-hub, MASS & labor evidence', zh: '2026-10 · review-hub、MASS 与实证分析' } },
  { maxDate: '2026-11', label: { en: 'Nov 2026 · Personal essays & garden voice', zh: '2026-11 · 荒原花园与时间随笔' } },
  { maxDate: '2026-12', label: { en: 'Dec 2026 · DailyNuts, Lingloom, LLM-as-Reviewer', zh: '2026-12 · DailyNuts、Lingloom 与最新研究' } },
];

const TOURS = {
  society: {
    name: { en: 'How I study AI & society', zh: '我如何研究 AI 与社会' },
    stops: [
      { id: 'policy-diffusion', note: { en: '1/5 · Started with large-scale quantitative text networks over 14,500+ policy documents at Tsinghua.', zh: '1/5 · 从清华时期 14,500+ 份政策文献的量化网络研究起步。' } },
      { id: 'nlp-review', note: { en: '2/5 · Mapped the full methods landscape of NLP for empirical social science (Chinese Journal of Sociology, 2025).', zh: '2/5 · 系统梳理自然语言处理在社会科学中的方法图谱（CJS 2025）。' } },
      { id: 'trust-imputation', note: { en: '3/5 · Audited LLMs on CFPS international trust missing data—finding local models encode local context better.', zh: '3/5 · 用 CFPS 国际信任数据检验大模型插补，发现本土模型更懂本地语境。' } },
      { id: 'opinion-structures', note: { en: '4/5 · Current flagship working paper: why US, Europe, and China diverge in surveys yet align on social media.', zh: '4/5 · 代表工作论文：为何跨社会民意在调查中分化、在社媒上趋同。' } },
      { id: 'llm-as-reviewer', note: { en: '5/5 · Dec 2026 experiment: testing LLMs as survey distribution judges rather than naive persona generators.', zh: '5/5 · 2026-12 新实验：检验大模型做“分布评审者”而非直接生成器的保真度。' } },
    ],
  },
  judgment: {
    name: { en: 'Tools that protect human judgment', zh: '保护独立判断的工具' },
    stops: [
      { id: 'protect-brain', note: { en: '1/5 · The thesis essay: map simple/complex and core/secondary tasks so AI strengthens rather than replaces thinking.', zh: '1/5 · 理念起点：划清简单/复杂与核心/次要边界，把关键思考留给自己。' } },
      { id: 'mind-imprint', note: { en: '2/5 · Live flagship web app turning structured Thinking Cards and process logs into everyday learning.', zh: '2/5 · 已上线的代表 Web 应用：用思维工具卡与过程记录守住独立探索。' } },
      { id: 'booky-epub', note: { en: '3/5 · Quiet Rust/Tauri desktop reader evolving toward the Booky Lab e-book companion.', zh: '3/5 · 极简 Rust/Tauri 桌面阅读器，迈向 Booky Lab 电子书阅读伴侣。' } },
      { id: 'review-hub', note: { en: '4/5 · Human-AI collaborative review engine organizing expert judgment and evidence verification.', zh: '4/5 · 人机协同审阅系统，把专家判断与证据复核组织成清晰工作流。' } },
      { id: 'edadreams', note: { en: '5/5 · Even play carries the theme: a detective game where context limits and delegation are the puzzle.', zh: '5/5 · 连游戏构想也延续这一主题：把上下文预算与人机委托做成探案谜题。' } },
    ],
  },
  dec2026: {
    name: { en: 'What I built in Dec 2026', zh: '2026 年 12 月最新构建' },
    stops: [
      { id: 'llm-as-reviewer', note: { en: '1/5 · Pushed Dec 4: SSDataBench (GSS 2018) codebase for judging synthetic survey distributions.', zh: '1/5 · 12 月 4 日更新：SSDataBench (GSS 2018) 合成民调评审实验代码。' } },
      { id: 'vocab-builder', note: { en: '2/5 · Pushed Dec 13: compact TypeScript vocabulary acquisition loop.', zh: '2/5 · 12 月 13 日更新：轻量语境词汇构建实验仓库。' } },
      { id: 'lingloom', note: { en: '3/5 · Pushed Dec 14: interest-driven Japanese/Spanish/French web app with mnemonics & FSRS.', zh: '3/5 · 12 月 14 日更新：兴趣驱动多语言学习原型（口诀 + FSRS 间隔重复）。' } },
      { id: 'opinion-structures', note: { en: '4/5 · Pushed Dec 18: cross-society comparative opinion analysis repository.', zh: '4/5 · 12 月 18 日更新：跨社会意见结构比较分析代码库。' } },
      { id: 'dailynuts', note: { en: '5/5 · Pushed Dec 19: automated bilingual daily AI/Agent research digest.', zh: '5/5 · 12 月 19 日更新：每日定时自动运行的双语 AI/Agent 研究摘要。' } },
    ],
  },
};

async function initConstellation() {
  const canvas = document.getElementById('p4-canvas');
  const wrap = document.getElementById('p4-canvas-wrap');
  const dossierEl = document.getElementById('p4-dossier');
  const stripEl = document.getElementById('p4-star-strip');
  const slider = document.getElementById('p4-time-slider');
  const timeReadout = document.getElementById('p4-time-readout');
  const playBtn = document.getElementById('p4-play-btn');
  const tourOverlay = document.getElementById('p4-tour-overlay');
  const tourClearBtn = document.getElementById('p4-tour-clear');
  const daylightBtn = document.getElementById('p4-daylight-toggle');
  if (!canvas || !wrap) return;

  const catalog = await loadLabCatalog();
  const stars = catalog.items.map((item) => ({
    ...item,
    pos: STAR_POS[item.id] || { x: 0.5, y: 0.5 },
  }));
  const byId = new Map(stars.map((s) => [s.id, s]));

  const ctx = canvas.getContext('2d');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const bgDust = Array.from({ length: 68 }, (_, i) => ({
    x: ((i * 97 + 13) % 100) / 100,
    y: ((i * 53 + 29) % 100) / 100,
    r: (i % 3 === 0 ? 1.5 : 0.9),
    phase: i * 0.7,
  }));

  const state = {
    eraIdx: ERAS.length - 1,
    lens: 'all',
    selectedId: 'opinion-structures',
    hoveredId: null,
    activeTour: null,
    tourStep: 0,
    playing: false,
    playTimer: null,
    daylight: false,
    t: 0,
    hits: [],
  };

  function resize() {
    const rect = wrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(300, Math.round(rect.width * dpr));
    canvas.height = Math.max(260, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  function visibleStars() {
    const maxDate = ERAS[state.eraIdx].maxDate;
    return stars.filter((s) => {
      if ((s.timelineDate || '2026-12') > maxDate) return false;
      if (state.lens === 'selected') return s.selected;
      if (state.lens === 'latest') return s.latest;
      if (state.lens === 'tools' || state.lens === 'research') return s.domain === state.lens;
      return true;
    });
  }

  function updateTimelineReadout() {
    const lang = getLabLang();
    const era = ERAS[state.eraIdx];
    const count = visibleStars().length;
    if (timeReadout) {
      timeReadout.textContent = lang === 'zh'
        ? `${era.label.zh} · ${count} 颗星点亮`
        : `${era.label.en} · ${count} stars lit`;
    }
  }

  function renderStarStrip() {
    const lang = getLabLang();
    const list = visibleStars();
    stripEl.innerHTML = list.map((s) => {
      const col = DOMAIN_COLORS[s.domain]?.[state.daylight ? 'day' : 'night'] || '#f0b95b';
      const active = s.id === state.selectedId ? ' is-selected' : '';
      return `<button type="button" class="p4-star-pill${active}" data-star="${s.id}">
        <span style="width:7px;height:7px;border-radius:50%;background:${col};display:inline-block" aria-hidden="true"></span>
        <span>${escapeHtml(s.title[lang].split('：')[0].split(':')[0])}</span>
      </button>`;
    }).join('');
    stripEl.querySelectorAll('[data-star]').forEach((btn) => {
      btn.addEventListener('click', () => selectStar(btn.dataset.star));
    });
  }

  function renderDossier() {
    const lang = getLabLang();
    const star = byId.get(state.selectedId) || stars[0];
    if (!star) return;

    const actionsHtml = star.links.map((link, i) => {
      const ext = link.external ? ' target="_blank" rel="noopener"' : '';
      return `<a class="p4-act-link${i === 0 ? ' is-primary' : ''}" href="${escapeHtml(link.url)}"${ext}>${escapeHtml(link.label[lang])}${link.external ? ' ↗' : ' →'}</a>`;
    }).join('');

    const related = (star.connections || []).map((id) => byId.get(id)).filter(Boolean);
    const relatedHtml = related.length
      ? `<div class="p4-constellation-jumps">
          <p>${lang === 'zh' ? '星轨相连 · 点击跳转' : 'Connected stars in orbit'}</p>
          <div class="p4-jump-row">
            ${related.map((r) => `<button type="button" class="p4-jump-btn" data-jump="${r.id}">${escapeHtml(r.title[lang].split('：')[0].split(':')[0])}</button>`).join('')}
          </div>
        </div>`
      : '';

    dossierEl.innerHTML = `
      <div class="p4-idx-meta">
        <span class="p4-dot-tag p4-dot-${star.domain}">${escapeHtml(star.status[lang])}</span>
        <span class="p4-lang-pill">${escapeHtml(star.langBadge[lang])}</span>
      </div>
      <h2>${escapeHtml(star.title[lang])}</h2>
      <p class="p4-dossier-q">${escapeHtml(star.question[lang])}</p>
      <p class="p4-dossier-summary">${escapeHtml(star.summary[lang])}</p>
      <p class="p4-dossier-date">${escapeHtml(star.dateLabel[lang])}</p>
      <div class="p4-dossier-actions">${actionsHtml}</div>
      ${relatedHtml}
    `;

    dossierEl.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.eraIdx = ERAS.length - 1;
        state.lens = 'all';
        if (slider) slider.value = String(state.eraIdx);
        document.querySelectorAll('.p4-chip').forEach((c) => c.classList.toggle('is-active', c.dataset.lens === 'all'));
        selectStar(btn.dataset.jump);
      });
    });
  }

  function renderTourOverlay() {
    const lang = getLabLang();
    if (!state.activeTour) {
      tourOverlay.hidden = true;
      tourClearBtn.hidden = true;
      return;
    }
    const tour = TOURS[state.activeTour];
    const stop = tour.stops[state.tourStep];
    tourOverlay.hidden = false;
    tourClearBtn.hidden = false;
    tourOverlay.innerHTML = `
      <div style="flex:1;min-width:200px">
        <div style="font-family:var(--lab-font-mono);font-size:11px;font-weight:700;opacity:0.85">${escapeHtml(tour.name[lang])}</div>
        <div style="font-size:13.5px;margin-top:2px">${escapeHtml(stop.note[lang])}</div>
      </div>
      <div class="p4-tour-nav">
        <button type="button" id="p4-t-prev">${lang === 'zh' ? '← 上一站' : '← Prev'}</button>
        <button type="button" id="p4-t-next">${lang === 'zh' ? '下一站 →' : 'Next →'}</button>
      </div>
    `;
    document.getElementById('p4-t-prev')?.addEventListener('click', () => {
      state.tourStep = (state.tourStep - 1 + tour.stops.length) % tour.stops.length;
      selectStar(tour.stops[state.tourStep].id, true);
    });
    document.getElementById('p4-t-next')?.addEventListener('click', () => {
      state.tourStep = (state.tourStep + 1) % tour.stops.length;
      selectStar(tour.stops[state.tourStep].id, true);
    });
  }

  function selectStar(id, keepTour = false) {
    if (!keepTour && state.activeTour) {
      const tour = TOURS[state.activeTour];
      const idx = tour.stops.findIndex((s) => s.id === id);
      if (idx >= 0) state.tourStep = idx;
    }
    state.selectedId = id;
    updateTimelineReadout();
    renderStarStrip();
    renderDossier();
    renderTourOverlay();
  }

  function draw() {
    const rect = wrap.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const daylight = state.daylight;
    const lang = getLabLang();

    // Background sky / paper
    if (daylight) {
      ctx.fillStyle = '#f8f5ec';
      ctx.fillRect(0, 0, w, h);
      // Subtle astrolabe rings
      ctx.strokeStyle = 'rgba(28,36,43,0.08)';
      ctx.lineWidth = 1;
      for (const r of [0.22, 0.36, 0.48]) {
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.5, Math.min(w, h) * r, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      const grad = ctx.createRadialGradient(w * 0.45, h * 0.4, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      grad.addColorStop(0, '#162542');
      grad.addColorStop(0.65, '#0d1527');
      grad.addColorStop(1, '#080d18');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Astrolabe rings
      ctx.strokeStyle = 'rgba(243,239,228,0.07)';
      ctx.lineWidth = 1;
      for (const r of [0.22, 0.36, 0.48]) {
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.5, Math.min(w, h) * r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Ambient background stars
      for (const d of bgDust) {
        const twinkle = reducedMotion ? 0.5 : 0.25 + 0.45 * Math.sin(state.t * 1.4 + d.phase);
        ctx.fillStyle = `rgba(243,239,228,${twinkle.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(d.x * w, d.y * h, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const list = visibleStars();
    const visibleSet = new Set(list.map((s) => s.id));
    const padX = 46;
    const padY = 44;
    const px = (s) => padX + s.pos.x * (w - padX * 2);
    const py = (s) => padY + s.pos.y * (h - padY * 2 - (state.activeTour ? 54 : 0));

    // Draw constellation edges
    const drawnPairs = new Set();
    for (const s of list) {
      for (const cid of s.connections || []) {
        if (!visibleSet.has(cid)) continue;
        const key = [s.id, cid].sort().join('--');
        if (drawnPairs.has(key)) continue;
        drawnPairs.add(key);
        const other = byId.get(cid);
        const hot = s.id === state.selectedId || cid === state.selectedId;
        ctx.beginPath();
        ctx.moveTo(px(s), py(s));
        ctx.lineTo(px(other), py(other));
        ctx.strokeStyle = hot
          ? (daylight ? 'rgba(140,73,54,0.68)' : 'rgba(240,185,91,0.72)')
          : (daylight ? 'rgba(28,36,43,0.14)' : 'rgba(180,200,230,0.16)');
        ctx.lineWidth = hot ? 2 : 1;
        ctx.stroke();
      }
    }

    // Draw active tour glowing path
    if (state.activeTour) {
      const stops = TOURS[state.activeTour].stops.map((st) => byId.get(st.id)).filter(Boolean);
      ctx.save();
      ctx.beginPath();
      stops.forEach((st, idx) => {
        if (idx === 0) ctx.moveTo(px(st), py(st));
        else ctx.lineTo(px(st), py(st));
      });
      ctx.strokeStyle = daylight ? '#8c4936' : '#f0b95b';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([6, 5]);
      ctx.stroke();
      ctx.restore();
    }

    // Draw stars + labels
    state.hits = [];
    for (const s of list) {
      const x = px(s);
      const y = py(s);
      const isSelected = s.id === state.selectedId;
      const isHovered = s.id === state.hoveredId;
      const col = DOMAIN_COLORS[s.domain]?.[daylight ? 'day' : 'night'] || '#f0b95b';
      const baseR = s.selected ? 7.5 : s.latest ? 6.2 : 4.8;
      const pulse = reducedMotion ? 1 : 1 + 0.14 * Math.sin(state.t * 2.5 + s.pos.x * 10);

      // Halo glow
      const haloR = (isSelected ? 22 : s.selected ? 14 : 10) * pulse;
      const glow = ctx.createRadialGradient(x, y, 1, x, y, haloR);
      glow.addColorStop(0, col + (daylight ? '44' : '88'));
      glow.addColorStop(1, col + '00');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Ring for selected/latest
      if (isSelected || isHovered) {
        ctx.beginPath();
        ctx.arc(x, y, baseR + 5.5, 0, Math.PI * 2);
        ctx.strokeStyle = daylight ? '#1c242b' : '#ffffff';
        ctx.lineWidth = isSelected ? 2.2 : 1.3;
        ctx.stroke();
      }

      // Star core
      ctx.beginPath();
      ctx.arc(x, y, isSelected ? baseR + 1.5 : baseR, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();

      // Label for selected, hovered, flagship, or small filtered sets
      const mobileAnchor = s.id === 'opinion-structures' || s.id === 'mind-imprint' || s.id === 'dailynuts' || s.id === 'garden-wasteland';
      if (isSelected || isHovered || (w >= 540 ? (s.selected || list.length <= 8) : mobileAnchor)) {
        const shortName = STAR_SHORT[s.id]?.[lang] || s.title[lang].slice(0, 18);
        ctx.font = `${isSelected ? '700' : '600'} 11.5px -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = isSelected
          ? (daylight ? '#1c242b' : '#ffffff')
          : (daylight ? '#32404a' : 'rgba(243,239,228,0.88)');
        const tx = Math.max(54, Math.min(w - 54, x));
        ctx.fillText(shortName, tx, Math.max(16, y - baseR - 8));
      }

      state.hits.push({ id: s.id, x, y, r: Math.max(18, baseR + 12) });
    }

    if (!reducedMotion) state.t += 0.03;
    window.requestAnimationFrame(draw);
  }

  function pointerCoords(ev) {
    const rect = canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  function findHit(x, y) {
    let best = null;
    for (const h of state.hits) {
      const d = Math.hypot(x - h.x, y - h.y);
      if (d <= h.r && (!best || d < best.d)) best = { id: h.id, d };
    }
    return best?.id || null;
  }

  canvas.addEventListener('pointermove', (ev) => {
    const p = pointerCoords(ev);
    state.hoveredId = findHit(p.x, p.y);
    canvas.style.cursor = state.hoveredId ? 'pointer' : 'default';
  });
  canvas.addEventListener('click', (ev) => {
    const p = pointerCoords(ev);
    const hit = findHit(p.x, p.y);
    if (hit) selectStar(hit);
  });

  // Timeline scrubber & Play growth
  function stopPlay() {
    state.playing = false;
    if (state.playTimer) {
      window.clearInterval(state.playTimer);
      state.playTimer = null;
    }
    const lang = getLabLang();
    if (playBtn) playBtn.textContent = lang === 'zh' ? '▶ 播放生长' : '▶ Play growth';
  }

  slider?.addEventListener('input', () => {
    stopPlay();
    state.eraIdx = Number(slider.value);
    updateTimelineReadout();
    renderStarStrip();
  });

  playBtn?.addEventListener('click', () => {
    if (state.playing) {
      stopPlay();
      return;
    }
    state.playing = true;
    state.eraIdx = 0;
    if (slider) slider.value = '0';
    const lang = getLabLang();
    playBtn.textContent = lang === 'zh' ? '⏸ 暂停' : '⏸ Pause';
    updateTimelineReadout();
    renderStarStrip();

    state.playTimer = window.setInterval(() => {
      if (state.eraIdx < ERAS.length - 1) {
        state.eraIdx += 1;
        if (slider) slider.value = String(state.eraIdx);
        const newlyLit = visibleStars();
        const newest = newlyLit[newlyLit.length - 1];
        if (newest) selectStar(newest.id, true);
        else {
          updateTimelineReadout();
          renderStarStrip();
        }
      } else {
        stopPlay();
      }
    }, 950);
  });

  // Filters
  document.querySelectorAll('.p4-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lens = btn.dataset.lens;
      document.querySelectorAll('.p4-chip').forEach((b) => b.classList.toggle('is-active', b === btn));
      updateTimelineReadout();
      renderStarStrip();
    });
  });

  // Tours
  document.querySelectorAll('[data-tour]').forEach((btn) => {
    btn.addEventListener('click', () => {
      stopPlay();
      state.eraIdx = ERAS.length - 1;
      state.lens = 'all';
      if (slider) slider.value = String(state.eraIdx);
      document.querySelectorAll('.p4-chip').forEach((c) => c.classList.toggle('is-active', c.dataset.lens === 'all'));
      state.activeTour = btn.dataset.tour;
      state.tourStep = 0;
      document.querySelectorAll('[data-tour]').forEach((b) => b.classList.toggle('is-active', b === btn));
      selectStar(TOURS[state.activeTour].stops[0].id, true);
    });
  });

  tourClearBtn?.addEventListener('click', () => {
    state.activeTour = null;
    document.querySelectorAll('[data-tour]').forEach((b) => b.classList.remove('is-active'));
    renderTourOverlay();
  });

  daylightBtn?.addEventListener('click', () => {
    state.daylight = !state.daylight;
    document.body.classList.toggle('p4-daylight', state.daylight);
    const lang = getLabLang();
    daylightBtn.textContent = state.daylight
      ? (lang === 'zh' ? '☾ 暗夜星图' : '☾ Night Sky')
      : (lang === 'zh' ? '☀ 日间纸面模式' : '☀ Daylight Paper');
    renderStarStrip();
  });

  window.addEventListener('lab:langchange', () => {
    updateTimelineReadout();
    renderStarStrip();
    renderDossier();
    renderTourOverlay();
    if (playBtn && !state.playing) {
      playBtn.textContent = getLabLang() === 'zh' ? '▶ 播放生长' : '▶ Play growth';
    }
  });

  selectStar('opinion-structures');
  window.requestAnimationFrame(draw);
}

initConstellation();
