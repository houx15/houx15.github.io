import { getLabLang, loadLabCatalog, escapeHtml } from './lab-common.js';

const DOMAIN_COLORS = {
  tools: { top: '#e7c49a', side: '#b85b3b', roof: '#c85a3a', dot: '#c85a3a' },
  research: { top: '#b8d7dc', side: '#2b6775', roof: '#215866', dot: '#215866' },
  writing: { top: '#e8d89c', side: '#a67b26', roof: '#9a6b18', dot: '#9a6b18' },
  garden: { top: '#b8d6b2', side: '#467452', roof: '#3b6b49', dot: '#3b6b49' },
};

const ISLANDS = [
  { id: 'tools', x: -165, z: -105, rx: 118, rz: 88, h: 24, name: { en: 'Atelier Island', zh: '工坊岛' }, color: '#e8d4b2', cliff: '#b77f54' },
  { id: 'research', x: 165, z: -95, rx: 116, rz: 88, h: 28, name: { en: 'Observatory Island', zh: '观象台岛' }, color: '#cddfe3', cliff: '#567f8a' },
  { id: 'writing', x: 145, z: 128, rx: 106, rz: 78, h: 21, name: { en: 'Reading Reef', zh: '阅读礁' }, color: '#ebdcb3', cliff: '#a7864a' },
  { id: 'garden', x: -150, z: 122, rx: 102, rz: 76, h: 19, name: { en: 'Garden Cove', zh: '花园湾' }, color: '#c7dec2', cliff: '#628868' },
];

const SHORT_LABELS = {
  'mind-imprint': { en: 'Mind Imprint', zh: '思维印记' },
  'lingloom': { en: 'Lingloom', zh: 'Lingloom' },
  'dailynuts': { en: 'DailyNuts', zh: 'DailyNuts' },
  'booky-epub': { en: 'Booky Lab', zh: 'Booky Lab' },
  'knoweia': { en: 'Knoweia', zh: 'Knoweia' },
  'opinion-structures': { en: 'Opinion Structures', zh: '跨社会意见' },
  'llm-as-reviewer': { en: 'LLM-as-Reviewer', zh: 'LLM-as-Reviewer' },
  'trust-imputation': { en: 'Trust Imputation', zh: '国际信任插补' },
  'nlp-review': { en: 'NLP Review', zh: 'NLP 综述' },
  'review-hub': { en: 'review-hub', zh: 'review-hub' },
  'software-labor': { en: 'Software Labor', zh: '软件劳动市场' },
  'protect-brain': { en: 'Protect Brain', zh: '把什么留给自己' },
  'mass-notes': { en: 'MASS Notes', zh: 'MASS 笔记' },
  'garden-wasteland': { en: 'Wasteland Garden', zh: '荒原花园' },
  'time-essay': { en: 'Learn About Time', zh: '时间随笔' },
  'edadreams': { en: 'EdaDreams', zh: 'EdaDreams' },
};

const LANDMARK_SLOTS = [
  { id: 'mind-imprint', island: 'tools', x: -195, z: -128, kind: 'tower', h: 52 },
  { id: 'lingloom', island: 'tools', x: -108, z: -136, kind: 'prism', h: 42 },
  { id: 'dailynuts', island: 'tools', x: -222, z: -64, kind: 'beacon', h: 38 },
  { id: 'booky-epub', island: 'tools', x: -120, z: -60, kind: 'pavilion', h: 32 },
  { id: 'knoweia', island: 'tools', x: -165, z: -92, kind: 'dome', h: 36 },

  { id: 'opinion-structures', island: 'research', x: 175, z: -122, kind: 'observatory', h: 54 },
  { id: 'llm-as-reviewer', island: 'research', x: 112, z: -72, kind: 'prism', h: 40 },
  { id: 'trust-imputation', island: 'research', x: 215, z: -64, kind: 'dome', h: 38 },
  { id: 'nlp-review', island: 'research', x: 162, z: -48, kind: 'tower', h: 34 },

  { id: 'review-hub', island: 'writing', x: 152, z: 108, kind: 'lighthouse', h: 50 },
  { id: 'software-labor', island: 'writing', x: 96, z: 144, kind: 'pavilion', h: 34 },
  { id: 'protect-brain', island: 'writing', x: 202, z: 145, kind: 'tower', h: 38 },
  { id: 'mass-notes', island: 'writing', x: 145, z: 166, kind: 'beacon', h: 30 },

  { id: 'garden-wasteland', island: 'garden', x: -158, z: 108, kind: 'tree', h: 46 },
  { id: 'time-essay', island: 'garden', x: -98, z: 146, kind: 'pavilion', h: 28 },
  { id: 'edadreams', island: 'garden', x: -206, z: 145, kind: 'beacon', h: 36 },
];

const THEMES = {
  day: {
    skyTop: '#edf4f5',
    skyBot: '#d1e4ea',
    sea: '#6aa4b2',
    seaDeep: '#4c8696',
    ripple: 'rgba(255,255,255,0.28)',
    labelBg: 'rgba(255,253,248,0.92)',
    labelInk: '#1b272a',
    cloud: 'rgba(255,255,255,0.72)',
    glow: null,
  },
  golden: {
    skyTop: '#f6d8b3',
    skyBot: '#e8a87c',
    sea: '#5d7c8a',
    seaDeep: '#3d5866',
    ripple: 'rgba(255,224,173,0.34)',
    labelBg: 'rgba(255,248,236,0.93)',
    labelInk: '#2a1e18',
    cloud: 'rgba(255,233,204,0.68)',
    glow: 'rgba(255,198,107,0.35)',
  },
  night: {
    skyTop: '#132036',
    skyBot: '#1f334f',
    sea: '#1a364c',
    seaDeep: '#102436',
    ripple: 'rgba(134,205,232,0.18)',
    labelBg: 'rgba(17,28,45,0.9)',
    labelInk: '#f5efe1',
    cloud: 'rgba(160,185,220,0.14)',
    glow: 'rgba(255,209,112,0.55)',
  },
};

function lerp(a, b, t) {
  return a + (b - a) * t;
}

async function initArchipelago() {
  const canvas = document.getElementById('p1-canvas');
  const panel = document.getElementById('p1-panel');
  const dockEl = document.getElementById('p1-landmark-dock');
  const dossierEl = document.getElementById('p1-dossier');
  const bubbleTextEl = document.getElementById('p1-tuanzi-text');
  if (!canvas || !panel) return;

  const catalog = await loadLabCatalog();
  const byId = new Map(catalog.items.map((item) => [item.id, item]));
  const landmarks = LANDMARK_SLOTS
    .map((slot) => ({ ...slot, item: byId.get(slot.id) }))
    .filter((lm) => Boolean(lm.item));

  const ctx = canvas.getContext('2d');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motion.matches;
  motion.addEventListener('change', () => {
    reducedMotion = motion.matches;
    state.velocity = 0;
    state.boatTrail = [];
  });

  const state = {
    velocity: 0,
    panelShift: 0,
    labels: [],
    yaw: -0.24,
    targetYaw: -0.24,
    pitch: 0.63,
    targetPitch: 0.63,
    zoom: 0.88,
    targetZoom: 0.88,
    focusX: 0,
    focusZ: 0,
    targetFocusX: 0,
    targetFocusZ: 0,
    timeMode: 'day',
    activeIsland: 'all',
    selectedId: 'mind-imprint',
    hoveredId: null,
    boatX: -95,
    boatZ: -35,
    boatTargetX: -38,
    boatTargetZ: -36,
    boatTrail: [],
    t: 0,
    hitTargets: [],
    dragging: false,
    dragMoved: false,
    lastX: 0,
    lastY: 0,
  };

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(300, Math.round(rect.width * dpr));
    canvas.height = Math.max(260, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resizeCanvas();
  new ResizeObserver(resizeCanvas).observe(canvas);

  function project(wx, wy, wz, w, h) {
    const dx = wx - state.focusX;
    const dz = wz - state.focusZ;
    // Turn the long axis up the screen on narrow phones.
    const portrait = w < h * 0.8;
    const yaw = state.yaw + (portrait ? Math.PI / 2 : 0);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const rx = dx * cy - dz * sy;
    const rz = dx * sy + dz * cy;

    const pitch = state.pitch + (portrait ? 0.27 : 0);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const ry = wy * cp - rz * sp;
    const rz2 = wy * sp + rz * cp;

    const fov = 1300;
    const dist = 1150 / state.zoom;
    const scale = fov / Math.max(120, dist - rz2);
    const responsiveScale = portrait ? Math.min(w / 510, h / 910) : Math.min(w / 690, h / 570);
    const s = scale * responsiveScale;

    return {
      x: w * 0.5 + rx * s - (w > 740 ? state.panelShift * Math.min(210, w * 0.22) : 0),
      y: h * (h < 581 ? 0.52 : 0.55) - ry * s - (w <= 740 ? state.panelShift * h * 0.14 : 0),
      scale: s,
      depth: -rz2,
    };
  }

  function selectLandmark(id, focusCamera = true) {
    const lm = landmarks.find((entry) => entry.id === id) || landmarks[0];
    if (!lm) return;
    state.velocity = 0;
    if (state.activeIsland !== 'all' && state.activeIsland !== lm.island) {
      state.activeIsland = 'all';
      document.querySelectorAll('[data-island]').forEach((b) => b.classList.toggle('is-active', b.dataset.island === 'all'));
    }
    state.selectedId = lm.id;
    state.boatTargetX = lm.x * 0.2;
    state.boatTargetZ = lm.z * 0.48;
    if (focusCamera) {
      state.targetFocusX = lm.x * 0.85;
      state.targetFocusZ = lm.z * 0.85;
      state.targetZoom = Math.max(1.06, state.targetZoom);
    }
    renderDock();
    renderDossier();
    updateBubble(lm);
    if (focusCamera) {
      if (!panel.open) panel.showModal();
      panel.scrollTop = 0;
      panel.querySelector('[autofocus]').focus({ preventScroll: true });
    }
  }

  document.getElementById('p1-panel-lang').addEventListener('click', () => document.getElementById('lab-lang-toggle').click());
  panel.addEventListener('close', () => {
    const selected = dockEl.querySelector('.is-selected');
    selected?.focus({ preventScroll: true });
    selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  panel.addEventListener('click', (ev) => {
    if (ev.target === panel) panel.close();
  });

  function updateBubble(lm) {
    if (!bubbleTextEl || !lm) return;
    const lang = getLabLang();
    const island = ISLANDS.find((isl) => isl.id === lm.island);
    const islandName = island ? island.name[lang] : '';
    const title = SHORT_LABELS[lm.id][lang];
    bubbleTextEl.textContent = lang === 'zh'
      ? `团子驶向${islandName} · ${title}`
      : `Sailing to ${title}`;
  }

  function renderDock() {
    const lang = getLabLang();
    const visible = state.activeIsland === 'all'
      ? landmarks
      : landmarks.filter((lm) => lm.island === state.activeIsland);

    dockEl.innerHTML = visible.map((lm) => {
      const col = DOMAIN_COLORS[lm.item.domain]?.dot || '#1d4e59';
      const active = lm.id === state.selectedId ? ' is-selected' : '';
      return `<button type="button" class="p1-dock-btn${active}" data-lm="${lm.id}">
        <span class="p1-dock-dot" style="background:${col}" aria-hidden="true"></span>
        <span>${escapeHtml(SHORT_LABELS[lm.id][lang])}</span>
      </button>`;
    }).join('');

    dockEl.querySelectorAll('[data-lm]').forEach((btn) => {
      btn.addEventListener('click', () => selectLandmark(btn.dataset.lm, true));
    });
  }

  function renderDossier() {
    const lang = getLabLang();
    const lm = landmarks.find((entry) => entry.id === state.selectedId) || landmarks[0];
    if (!lm) return;
    const item = lm.item;
    const island = ISLANDS.find((isl) => isl.id === lm.island);
    const islandLabel = island ? island.name[lang] : '';
    const neighbors = (item.connections || [])
      .map((cid) => landmarks.find((entry) => entry.id === cid))
      .filter(Boolean);

    const actionsHtml = item.links.map((link, idx) => {
      const cls = idx === 0 ? 'p1-action-btn is-primary' : 'p1-action-btn';
      const ext = link.external ? ' target="_blank" rel="noopener"' : '';
      return `<a class="${cls}" href="${escapeHtml(link.url)}"${ext}>${escapeHtml(link.label[lang])}${link.external ? ' ↗' : ' →'}</a>`;
    }).join('');

    const neighborsHtml = neighbors.length
      ? `<div class="p1-dossier-neighbors">
          <p>${lang === 'zh' ? '航线直达关联地标' : 'Sail to connected landmarks'}</p>
          <div class="p1-neighbor-row">
            ${neighbors.map((n) => `<button type="button" class="p1-neighbor-btn" data-jump="${n.id}">${escapeHtml(n.item.title[lang])}</button>`).join('')}
          </div>
        </div>`
      : '';

    dossierEl.innerHTML = `
      <div class="p1-dossier-badges">
        <span class="p1-tag p1-tag-${item.domain}">${escapeHtml(islandLabel)} · ${escapeHtml(item.status[lang])}</span>
        <span class="p1-lang-tag">${escapeHtml(item.langBadge[lang])}</span>
        ${item.selected ? `<span class="p1-lang-tag">${lang === 'zh' ? '精选' : 'Selected'}</span>` : ''}
      </div>
      <h2 id="p1-project">${escapeHtml(item.title[lang])}</h2>
      <p class="p1-dossier-question">${escapeHtml(item.question[lang])}</p>
      <p class="p1-dossier-summary">${escapeHtml(item.summary[lang])}</p>
      <p class="p1-dossier-date">${escapeHtml(item.dateLabel[lang])}</p>
      <div class="p1-dossier-actions">${actionsHtml}</div>
      ${neighborsHtml}
    `;

    dossierEl.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => selectLandmark(btn.dataset.jump, true));
    });
  }

  function drawIsland(isl, w, h, theme) {
    const steps = 20;
    const bob = reducedMotion ? 0 : Math.sin(state.t * 1.1 + isl.x * 0.02) * 2.5;
    const topPts = [];
    const botPts = [];
    const waterPts = [];
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wobble = 1 + 0.08 * Math.sin(a * 3 + isl.x) + 0.05 * Math.cos(a * 5);
      const px = isl.x + Math.cos(a) * isl.rx * wobble;
      const pz = isl.z + Math.sin(a) * isl.rz * wobble;
      topPts.push(project(px, isl.h + bob, pz, w, h));
      botPts.push(project(px, -4 + bob * 0.4, pz, w, h));
      waterPts.push(project(px * 1.04, 0, pz * 1.04, w, h));
    }

    // Soft water halo
    ctx.beginPath();
    waterPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = theme.ripple;
    ctx.fill();

    // Cliff sides
    ctx.beginPath();
    botPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = isl.cliff;
    ctx.fill();

    for (let i = 0; i < steps; i++) {
      const next = (i + 1) % steps;
      ctx.beginPath();
      ctx.moveTo(topPts[i].x, topPts[i].y);
      ctx.lineTo(topPts[next].x, topPts[next].y);
      ctx.lineTo(botPts[next].x, botPts[next].y);
      ctx.lineTo(botPts[i].x, botPts[i].y);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? isl.cliff : '#4c575c44';
      ctx.fill();
    }

    // Top plateau
    ctx.beginPath();
    topPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = state.timeMode === 'night' ? '#2c4252' : isl.color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(28,36,38,0.22)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

  }

  function drawLandmark(lm, w, h, theme) {
    const isl = ISLANDS.find((entry) => entry.id === lm.island);
    const bob = reducedMotion ? 0 : Math.sin(state.t * 1.1 + (isl?.x || 0) * 0.02) * 2.5;
    const baseY = (isl?.h || 20) + bob;
    const isSelected = lm.id === state.selectedId;
    const isHovered = lm.id === state.hoveredId;
    const palette = DOMAIN_COLORS[lm.item.domain] || DOMAIN_COLORS.tools;
    const base = project(lm.x, baseY, lm.z, w, h);
    const top = project(lm.x, baseY + lm.h + (isSelected ? 6 : 0), lm.z, w, h);
    const s = base.scale;
    const bw = Math.max(9, 15 * s);

    // Shadow ellipse
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(base.x, base.y + 2, bw * 1.15, bw * 0.52, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18, 28, 32, 0.24)';
    ctx.fill();

    // Selected pulse ring
    if (isSelected || isHovered) {
      const pulse = reducedMotion ? 1.35 : 1.25 + 0.22 * Math.sin(state.t * 4);
      ctx.beginPath();
      ctx.ellipse(base.x, base.y + 1, bw * pulse * 1.35, bw * pulse * 0.65, 0, 0, Math.PI * 2);
      ctx.strokeStyle = isSelected ? '#f2b84b' : '#ffffff';
      ctx.lineWidth = isSelected ? 2.6 : 1.8;
      ctx.stroke();
    }

    // Architectural silhouette by kind
    if (lm.kind === 'tree') {
      ctx.fillStyle = '#6c4f37';
      ctx.fillRect(base.x - bw * 0.2, top.y + (base.y - top.y) * 0.45, bw * 0.4, (base.y - top.y) * 0.55);
      ctx.beginPath();
      ctx.arc(top.x, top.y + 8 * s, bw * 0.95, 0, Math.PI * 2);
      ctx.arc(top.x - bw * 0.55, top.y + 16 * s, bw * 0.65, 0, Math.PI * 2);
      ctx.arc(top.x + bw * 0.55, top.y + 16 * s, bw * 0.65, 0, Math.PI * 2);
      ctx.fillStyle = state.timeMode === 'night' ? '#3d825f' : '#4a8559';
      ctx.fill();
    } else if (lm.kind === 'observatory' || lm.kind === 'dome') {
      const midY = top.y + (base.y - top.y) * 0.42;
      ctx.fillStyle = state.timeMode === 'night' ? '#d7e3eb' : '#f7f5ee';
      ctx.fillRect(base.x - bw * 0.72, midY, bw * 1.44, base.y - midY);
      ctx.beginPath();
      ctx.arc(base.x, midY, bw * 0.74, Math.PI, 0);
      ctx.fillStyle = palette.roof;
      ctx.fill();
      ctx.strokeStyle = '#1c2426';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    } else if (lm.kind === 'lighthouse') {
      ctx.beginPath();
      ctx.moveTo(base.x - bw * 0.6, base.y);
      ctx.lineTo(base.x + bw * 0.6, base.y);
      ctx.lineTo(top.x + bw * 0.36, top.y + 8 * s);
      ctx.lineTo(top.x - bw * 0.36, top.y + 8 * s);
      ctx.closePath();
      ctx.fillStyle = '#fbf8ef';
      ctx.fill();
      ctx.strokeStyle = '#1c2426';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(top.x, top.y + 4 * s, bw * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = '#f2be4a';
      ctx.fill();
    } else if (lm.kind === 'prism') {
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(base.x + bw * 0.75, base.y - 2);
      ctx.lineTo(base.x, base.y + bw * 0.32);
      ctx.lineTo(base.x - bw * 0.75, base.y - 2);
      ctx.closePath();
      ctx.fillStyle = palette.side;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(base.x, base.y + bw * 0.32);
      ctx.lineTo(base.x - bw * 0.75, base.y - 2);
      ctx.closePath();
      ctx.fillStyle = palette.top;
      ctx.fill();
    } else {
      // Stepped architectural pavilion / tower
      ctx.fillStyle = palette.top;
      ctx.fillRect(base.x - bw * 0.68, top.y + 6 * s, bw * 0.68, base.y - top.y - 6 * s);
      ctx.fillStyle = palette.side;
      ctx.fillRect(base.x, top.y + 6 * s, bw * 0.68, base.y - top.y - 6 * s);
      ctx.beginPath();
      ctx.moveTo(top.x, top.y - 2 * s);
      ctx.lineTo(base.x + bw * 0.8, top.y + 8 * s);
      ctx.lineTo(base.x - bw * 0.8, top.y + 8 * s);
      ctx.closePath();
      ctx.fillStyle = palette.roof;
      ctx.fill();
    }

    // Night lantern glow
    if (theme.glow) {
      const grad = ctx.createRadialGradient(top.x, top.y + 4, 2, top.x, top.y + 4, bw * 2.2);
      grad.addColorStop(0, theme.glow);
      grad.addColorStop(1, 'rgba(255,209,112,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(top.x, top.y + 4, bw * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating readable label for selected, hovered, or top anchors
    const isAnchor = lm.id === 'mind-imprint' || lm.id === 'opinion-structures' || lm.id === 'review-hub' || lm.id === 'garden-wasteland';
    if (isSelected || isHovered || isAnchor) {
      state.labels.push({ id: lm.id, top, priority: isHovered ? 2 : isSelected ? 1 : 0 });
    }

    ctx.restore();

    state.hitTargets.push({
      id: lm.id,
      x: (base.x + top.x) * 0.5,
      y: (base.y + top.y) * 0.5,
      r: Math.max(22, bw * 1.45),
      depth: base.depth,
    });
  }

  function drawLabels(w, h, theme) {
    const placed = [];
    ctx.save();
    ctx.font = '600 13px -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.textAlign = 'center';
    for (const { id, top, priority } of state.labels.sort((a, b) => b.priority - a.priority)) {
      if (top.x < 0 || top.x > w || top.y < 0 || top.y > h) continue;
      const text = SHORT_LABELS[id][getLabLang()];
      const width = ctx.measureText(text).width + 18;
      const x = Math.max(6, Math.min(w - width - 6, top.x - width / 2));
      const y = top.y - 32;
      if (placed.some((r) => Math.abs(r.y - y) < 28 && r.x < x + width + 4 && x < r.x + r.width + 4)) continue;
      placed.push({ x, y, width, id });
      ctx.fillStyle = priority ? '#1c2426' : theme.labelBg;
      ctx.beginPath();
      ctx.roundRect(x, y, width, 24, 9);
      ctx.fill();
      ctx.fillStyle = priority ? '#fffdf8' : theme.labelInk;
      ctx.fillText(text, x + width / 2, y + 16);
    }
    ctx.restore();
    state.labelTargets = placed;
  }

  function drawTuanziBoat(w, h) {
    const bob = reducedMotion ? 0 : Math.sin(state.t * 3.4) * 2.2;
    const p = project(state.boatX, 4 + bob, state.boatZ, w, h);
    const s = Math.max(0.7, Math.min(1.25, p.scale));

    // Wake trail
    for (let i = 0; i < state.boatTrail.length; i++) {
      const pt = state.boatTrail[i];
      const tp = project(pt.x, 1, pt.z, w, h);
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, Math.max(2, (i / state.boatTrail.length) * 5 * s), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${(i / state.boatTrail.length) * 0.42})`;
      ctx.fill();
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);
    // Paper boat hull
    ctx.beginPath();
    ctx.moveTo(-16, 2);
    ctx.lineTo(16, 2);
    ctx.lineTo(10, 10);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fillStyle = '#fffdf6';
    ctx.fill();
    ctx.strokeStyle = '#1c2426';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Mini Tuanzi dumpling passenger
    ctx.beginPath();
    ctx.arc(0, -4, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1c2426';
    ctx.beginPath();
    ctx.ellipse(-3, -4, 1.3, 2, 0, 0, Math.PI * 2);
    ctx.ellipse(3, -4, 1.3, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  let previousFrame = 0;
  function drawFrame(now) {
    const dt = Math.min(50, now - previousFrame);
    previousFrame = now;
    if (!state.dragging && !reducedMotion) {
      state.targetYaw += state.velocity * dt;
      state.velocity *= Math.exp(-dt / 170);
    }
    const ease = (rate) => reducedMotion ? 1 : 1 - Math.pow(1 - rate, dt / 16.67);
    if (window.scrollY >= canvas.clientHeight) {
      window.requestAnimationFrame(drawFrame);
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const theme = THEMES[state.timeMode] || THEMES.day;

    // Smooth camera & boat interpolation
    state.panelShift = lerp(state.panelShift, panel.open ? 1 : 0, ease(0.14));
    state.yaw = lerp(state.yaw, state.targetYaw, ease(0.1));
    state.pitch = lerp(state.pitch, state.targetPitch, ease(0.1));
    state.zoom = lerp(state.zoom, state.targetZoom, ease(0.1));
    state.focusX = lerp(state.focusX, state.targetFocusX, ease(0.08));
    state.focusZ = lerp(state.focusZ, state.targetFocusZ, ease(0.08));

    const prevBX = state.boatX;
    const prevBZ = state.boatZ;
    state.boatX = lerp(state.boatX, state.boatTargetX, ease(0.055));
    state.boatZ = lerp(state.boatZ, state.boatTargetZ, ease(0.055));
    if (!reducedMotion && Math.hypot(state.boatX - prevBX, state.boatZ - prevBZ) > 0.35) {
      state.boatTrail.push({ x: state.boatX, z: state.boatZ });
      if (state.boatTrail.length > 14) state.boatTrail.shift();
    }

    // Sky + sea gradient
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, theme.skyTop);
    sky.addColorStop(0.32, theme.skyBot);
    sky.addColorStop(0.38, theme.sea);
    sky.addColorStop(1, theme.seaDeep);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Subtle sun/moon disc & drifting clouds
    ctx.save();
    ctx.beginPath();
    ctx.arc(w * 0.84, h * 0.16, state.timeMode === 'night' ? 16 : 22, 0, Math.PI * 2);
    ctx.fillStyle = state.timeMode === 'night' ? '#f5e6b8' : state.timeMode === 'golden' ? '#ffcf7d' : 'rgba(255,250,235,0.85)';
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      const cx = ((i * 230 + (reducedMotion ? 0 : state.t * 9)) % (w + 140)) - 70;
      const cy = 28 + (i % 2) * 26;
      ctx.fillStyle = theme.cloud;
      ctx.beginPath();
      ctx.roundRect(cx, cy, 68 + i * 12, 14, 7);
      ctx.fill();
    }
    ctx.restore();

    // Short, staggered glints along the waves
    ctx.strokeStyle = theme.ripple;
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 96; i++) {
      const y = h * (0.38 + ((i * 47) % 97) / 155);
      const x = w * ((i * 73) % 101) / 101 + Math.sin(state.t + i) * 8;
      const length = 5 + (i % 6) * 4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + length / 2, y + 3, x + length, y);
      ctx.stroke();
    }

    // Painter's algorithm depth sort of islands
    const sortedIslands = [...ISLANDS]
      .filter((isl) => state.activeIsland === 'all' || isl.id === state.activeIsland)
      .map((isl) => ({ isl, depth: project(isl.x, 0, isl.z, w, h).depth }))
      .sort((a, b) => b.depth - a.depth);

    for (const entry of sortedIslands) {
      drawIsland(entry.isl, w, h, theme);
    }

    // Sort landmarks + boat by depth
    state.hitTargets = [];
    state.labels = [];
    const visibleLandmarks = landmarks.filter((lm) => state.activeIsland === 'all' || lm.island === state.activeIsland);
    const renderables = [
      ...visibleLandmarks.map((lm) => ({ type: 'lm', lm, depth: project(lm.x, 20, lm.z, w, h).depth })),
      { type: 'boat', depth: project(state.boatX, 4, state.boatZ, w, h).depth },
    ].sort((a, b) => b.depth - a.depth);

    for (const r of renderables) {
      if (r.type === 'boat') drawTuanziBoat(w, h);
      else drawLandmark(r.lm, w, h, theme);
    }

    drawLabels(w, h, theme);
    if (!reducedMotion) state.t += dt * 0.0015;
    window.requestAnimationFrame(drawFrame);
  }

  // Pointer orbit + click picking
  function pointerPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  function hitTest(x, y) {
    const label = state.labelTargets?.find((r) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + 24);
    if (label) return label.id;
    let best = null;
    for (const t of state.hitTargets) {
      const dist = Math.hypot(x - t.x, y - t.y);
      if (dist <= t.r && (!best || dist < best.dist)) {
        best = { ...t, dist };
      }
    }
    return best?.id || null;
  }

  canvas.addEventListener('pointerdown', (ev) => {
    if (!ev.isPrimary || ev.button !== 0) return;
    state.velocity = 0;
    state.lastTime = ev.timeStamp;
    state.startX = ev.clientX;
    state.startY = ev.clientY;
    state.dragging = true;
    state.dragMoved = false;
    state.lastX = ev.clientX;
    state.lastY = ev.clientY;
    canvas.setPointerCapture?.(ev.pointerId);
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (!ev.isPrimary) return;
    const pos = pointerPos(ev);
    if (state.dragging) {
      const dx = ev.clientX - state.lastX;
      const dy = ev.clientY - state.lastY;
      if (!state.dragMoved && Math.hypot(ev.clientX - state.startX, ev.clientY - state.startY) < 5) return;
      state.dragMoved = true;
      const speed = dx * 0.008 / Math.max(8, ev.timeStamp - state.lastTime);
      state.velocity = lerp(state.velocity, Math.max(-0.006, Math.min(0.006, speed)), 0.45);
      state.lastTime = ev.timeStamp;
      state.targetYaw += dx * 0.008;
      state.targetPitch = Math.max(0.28, Math.min(0.95, state.targetPitch + dy * 0.005));
      state.lastX = ev.clientX;
      state.lastY = ev.clientY;
    } else {
      state.hoveredId = hitTest(pos.x, pos.y);
      canvas.style.cursor = state.hoveredId ? 'pointer' : 'grab';
    }
  });

  canvas.addEventListener('pointerup', (ev) => {
    if (!ev.isPrimary) return;
    if (ev.timeStamp - state.lastTime > 70) state.velocity = 0;
    if (state.dragging && !state.dragMoved) {
      const pos = pointerPos(ev);
      const hit = hitTest(pos.x, pos.y);
      if (hit) selectLandmark(hit, true);
    }
    state.dragging = false;
  });

  canvas.addEventListener('lostpointercapture', () => {
    if (state.dragging) state.velocity = 0;
    state.dragging = false;
  });
  canvas.addEventListener('pointerleave', () => { state.hoveredId = null; });

  // HUD controls
  document.querySelectorAll('[data-island]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const islandId = btn.dataset.island;
      state.activeIsland = islandId;
      document.querySelectorAll('[data-island]').forEach((b) => b.classList.toggle('is-active', b === btn));
      if (islandId === 'all') {
        state.targetFocusX = 0;
        state.targetFocusZ = 0;
        state.targetZoom = 0.88;
      } else {
        const isl = ISLANDS.find((entry) => entry.id === islandId);
        if (isl) {
          state.targetFocusX = isl.x * 0.72;
          state.targetFocusZ = isl.z * 0.72;
          state.targetZoom = 1.25;
        }
        const firstLm = landmarks.find((lm) => lm.island === islandId);
        if (firstLm) selectLandmark(firstLm.id, false);
      }
      renderDock();
    });
  });

  document.querySelectorAll('[data-time]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.timeMode = btn.dataset.time;
      document.querySelectorAll('[data-time]').forEach((b) => b.classList.toggle('is-active', b === btn));
    });
  });

  document.getElementById('p1-rot-left')?.addEventListener('click', () => { state.targetYaw -= 0.45; });
  document.getElementById('p1-rot-right')?.addEventListener('click', () => { state.targetYaw += 0.45; });
  document.getElementById('p1-zoom-in')?.addEventListener('click', () => { state.targetZoom = Math.min(1.55, state.targetZoom + 0.18); });
  document.getElementById('p1-zoom-out')?.addEventListener('click', () => { state.targetZoom = Math.max(0.75, state.targetZoom - 0.18); });
  document.getElementById('p1-reset-cam')?.addEventListener('click', () => {
    state.targetYaw = -0.24;
    state.targetPitch = 0.63;
    state.velocity = 0;
    document.querySelector('[data-island="all"]').click();
  });

  window.addEventListener('lab:langchange', () => {
    renderDock();
    renderDossier();
    const lm = landmarks.find((entry) => entry.id === state.selectedId);
    if (lm && panel.open) updateBubble(lm);
  });

  renderDock();
  window.requestAnimationFrame(drawFrame);
}

initArchipelago();
