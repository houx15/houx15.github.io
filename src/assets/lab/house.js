import { getLabLang, loadLabCatalog, escapeHtml } from './lab-common.js';
import { createHouseRenderer, getRoomOffset } from './house-renderer.js';
import { createSoundFx, renderHousePanel } from './house-panels.js';
import { houseIcon } from './house-icons.js';

const DISCOVERED_KEY = 'houx15_house_discovered_v2';
const IDLE_HINT_MS = 20000;
const WANDER_MS = 7500;

function detectLocalMood() {
  const hr = new Date().getHours();
  if (hr >= 6 && hr < 17) return 'sunlit';
  if (hr >= 17 && hr < 20) return 'dusk';
  return 'lamp';
}

const ROOM_LOADERS = {
  study: () => import('./house-room-study.js').then((m) => ({ spec: m.STUDY_ROOM_SPEC, wanderSpots: m.STUDY_WANDER_SPOTS })),
  sports: () => import('./house-room-sports.js').then((m) => ({ spec: m.SPORTS_ROOM_SPEC, wanderSpots: m.SPORTS_WANDER_SPOTS })),
  fun: () => import('./house-room-fun.js').then((m) => ({ spec: m.FUN_ROOM_SPEC, wanderSpots: m.FUN_WANDER_SPOTS })),
};

const CONTAINER_ICON_KEYS = {
  box: 'box',
  drawer: 'drawer',
  book: 'book',
  jar: 'jar',
  envelope: 'envelope',
  locker: 'locker',
  tv: 'tv',
  gashapon: 'gashapon',
  scroll: 'scroll',
  'tape-deck': 'tape-deck',
  'time-machine': 'time-machine',
  map: 'map',
  board: 'board',
  mug: 'mug',
  monitor: 'monitor',
  mobile: 'mobile',
};

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function loadDiscovered() {
  try {
    const raw = window.localStorage.getItem(DISCOVERED_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveDiscovered(set) {
  try {
    window.localStorage.setItem(DISCOVERED_KEY, JSON.stringify([...set]));
  } catch {
    // ignore storage errors
  }
}

async function initHouse() {
  const canvas = document.getElementById('house-canvas');
  const inworldStage = document.getElementById('house-inworld-stage');
  const diegeticSheet = document.getElementById('house-diegetic-sheet');
  const panelBody = document.getElementById('house-panel-body');
  const panelRoomTag = document.getElementById('house-panel-room-tag');
  const panelReturnBtn = document.getElementById('house-panel-return');
  const returnTextEl = document.getElementById('house-return-text');
  const collectionStage = document.getElementById('house-collection');
  const collectionBody = document.getElementById('house-collection-body');
  const collectionStats = document.getElementById('house-collection-stats');
  const collectionBtn = document.getElementById('house-collection-btn');
  const collectionCloseBtn = document.getElementById('house-collection-close');
  const dockEl = document.getElementById('house-dock');
  const tuanziBubbleEl = document.getElementById('house-tuanzi-bubble');
  const tuanziTextEl = document.getElementById('house-tuanzi-text');
  const secretCountEl = document.getElementById('house-secret-count');
  const hintBtn = document.getElementById('house-hint-btn');
  const moodCycleBtn = document.getElementById('house-mood-cycle');
  const moodIconEl = document.getElementById('house-mood-icon');
  const moodLabelEl = document.getElementById('house-mood-label');
  const resetCamBtn = document.getElementById('house-reset-cam');
  const soundBtn = document.getElementById('house-sound-btn');
  const soundIcon = document.getElementById('house-sound-icon');
  if (!canvas || !inworldStage || !diegeticSheet) return;

  const [catalog, houseData] = await Promise.all([
    loadLabCatalog(),
    fetch('/lab/house-data.json').then((r) => {
      if (!r.ok) throw new Error(`Failed to load house-data (${r.status})`);
      return r.json();
    }),
  ]);

  const catalogById = new Map(catalog.items.map((item) => [item.id, item]));
  const roomById = new Map(houseData.rooms.map((r) => [r.id, r]));
  const allEntries = [
    ...houseData.objects.map((o) => ({ kind: 'object', entry: o })),
    ...houseData.secrets.map((s) => ({ kind: 'secret', entry: s })),
  ];
  const entryById = new Map(allEntries.map((item) => [item.entry.id, item]));

  const renderer = createHouseRenderer(canvas);
  const sound = createSoundFx();

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const studyOff = getRoomOffset('study');
  const initialDiscovered = loadDiscovered();

  const state = {
    room: 'study',
    mood: 'sunlit',
    reducedMotion: motionQuery.matches,
    camX: studyOff.ox,
    camY: studyOff.oy,
    targetCamX: studyOff.ox,
    targetCamY: studyOff.oy,
    zoom: 1.0,
    targetZoom: 1.0,
    leanX: 0,
    leanY: 0,
    targetLeanX: 0,
    targetLeanY: 0,
    focusOpen: 0,
    roomTransition: 0,
    tuanziRoom: 'study',
    tuanziX: 548,
    tuanziY: 566,
    tuanziTargetX: 548,
    tuanziTargetY: 566,
    tuanziMoving: false,
    tuanziMood: 'calm',
    hoveredId: null,
    selectedId: null,
    activeTarget: null,
    activeIsNew: false,
    journalOpen: false,
    hintedId: null,
    discovered: initialDiscovered,
    openAnim: {},
    openTargets: {},
    roomModules: {},
    roomPromises: {},
    particles: [],
    hitTargets: [],
    labels: [],
    labelTargets: [],
    dragging: false,
    dragMoved: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    lastActivity: performance.now(),
    lastWander: performance.now(),
    wanderIdx: 0,
    idleHintGivenFor: null,
    pendingRevealTimer: null,
    t: 0,
  };

  function ensureRoomLoaded(roomId) {
    if (roomId === 'overview') {
      return Promise.all(['study', 'sports', 'fun'].map((id) => ensureRoomLoaded(id)));
    }
    if (state.roomModules[roomId]) return Promise.resolve(state.roomModules[roomId]);
    if (!state.roomPromises[roomId] && ROOM_LOADERS[roomId]) {
      state.roomPromises[roomId] = ROOM_LOADERS[roomId]().then((mod) => {
        state.roomModules[roomId] = mod;
        return mod;
      });
    }
    return state.roomPromises[roomId] || Promise.resolve(null);
  }

  motionQuery.addEventListener('change', () => {
    state.reducedMotion = motionQuery.matches;
  });

  renderer.resize();
  new ResizeObserver(() => renderer.resize()).observe(canvas);

  function markActivity() {
    state.lastActivity = performance.now();
  }

  let bubbleHideTimer = null;
  function setTuanziBubble(text, mood = 'calm') {
    state.tuanziMood = mood;
    if (tuanziTextEl) tuanziTextEl.textContent = text;
    if (tuanziBubbleEl && text) {
      tuanziBubbleEl.classList.remove('is-quiet');
      if (bubbleHideTimer) clearTimeout(bubbleHideTimer);
      bubbleHideTimer = setTimeout(() => {
        tuanziBubbleEl.classList.add('is-quiet');
      }, 5200);
    }
  }

  function spawnSparkles(screenX, screenY, isSecret) {
    if (state.reducedMotion) return;
    const colors = isSecret ? ['#ffd159', '#f59e0b', '#fff5cc'] : ['#f5c24c', '#e07a5f', '#7cc6b8'];
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 28 + Math.random() * 52;
      state.particles.push({
        x: screenX,
        y: screenY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 24,
        size: 3.5 + Math.random() * 4.5,
        color: colors[i % colors.length],
        life: 0.65,
        maxLife: 0.65,
      });
    }
  }

  function updateProgressCounter() {
    const lang = getLabLang();
    const total = allEntries.length;
    const foundTotal = state.discovered.size;
    const foundSecrets = houseData.secrets.filter((s) => state.discovered.has(s.id)).length;
    const totalSecrets = houseData.secrets.length;
    if (secretCountEl) {
      secretCountEl.textContent = `${foundTotal}/${total}`;
    }
    if (collectionBtn) {
      collectionBtn.setAttribute(
        'title',
        lang === 'zh'
          ? `打开小屋探索图鉴手账（已发现 ${foundTotal}/${total}，含 ${foundSecrets}/${totalSecrets} 彩蛋）`
          : `Open House Field Collection Journal (${foundTotal}/${total} found, ${foundSecrets}/${totalSecrets} secrets)`
      );
    }
    if (collectionStats) {
      collectionStats.textContent = lang === 'zh'
        ? `已发现 ${foundTotal} / ${total}（含 ${foundSecrets}/${totalSecrets} 彩蛋）`
        : `${foundTotal} / ${total} discovered (${foundSecrets}/${totalSecrets} secrets)`;
    }
  }

  function updateRoomHeader() {
    document.querySelectorAll('[data-room]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.room === state.room);
    });
  }

  function closeFocusedObject({ restoreFocus = true } = {}) {
    if (state.pendingRevealTimer) {
      clearTimeout(state.pendingRevealTimer);
      state.pendingRevealTimer = null;
    }
    const prevId = state.selectedId;
    if (prevId) {
      state.openTargets[prevId] = 0;
      if (state.reducedMotion) state.openAnim[prevId] = 0;
    }
    state.selectedId = null;
    state.activeTarget = null;
    inworldStage.classList.remove('is-open');
    inworldStage.hidden = true;
    document.body.classList.remove('is-object-focused');

    // Smoothly glide camera back to room view
    if (state.room === 'overview') {
      state.targetCamX = 0;
      state.targetCamY = 85;
      state.targetZoom = 0.96;
    } else {
      const off = getRoomOffset(state.room);
      state.targetCamX = off.ox;
      state.targetCamY = off.oy;
      state.targetZoom = 1.0;
    }
    if (state.reducedMotion) {
      state.camX = state.targetCamX;
      state.camY = state.targetCamY;
      state.zoom = state.targetZoom;
      state.focusOpen = 0;
    }

    renderDock();
    if (restoreFocus && prevId) {
      const btn = dockEl?.querySelector(`[data-dock-id="${prevId}"]`);
      btn?.focus({ preventScroll: true });
    }
  }

  function closeJournal({ restoreFocus = true } = {}) {
    if (!state.journalOpen) return;
    state.journalOpen = false;
    collectionStage.classList.remove('is-open');
    collectionStage.hidden = true;
    if (restoreFocus) collectionBtn?.focus({ preventScroll: true });
  }

  function enterRoom(roomId, playSfx = true) {
    markActivity();
    closeJournal({ restoreFocus: false });
    if (state.selectedId) closeFocusedObject({ restoreFocus: false });

    ensureRoomLoaded(roomId);
    const changed = state.room !== roomId;
    state.room = roomId;
    state.hintedId = null;
    state.lastWander = performance.now();
    if (changed && !state.reducedMotion) state.roomTransition = 1;

    if (roomId === 'overview') {
      state.targetCamX = 0;
      state.targetCamY = 85;
      state.targetZoom = 0.96;
    } else {
      const off = getRoomOffset(roomId);
      state.targetCamX = off.ox;
      state.targetCamY = off.oy;
      state.targetZoom = 1.0;
      state.tuanziRoom = roomId;
      const firstSpot = state.roomModules[roomId]?.wanderSpots?.[0] || { x: 550, y: 565 };
      state.tuanziTargetX = firstSpot.x;
      state.tuanziTargetY = firstSpot.y;
      if (state.reducedMotion || changed) {
        state.tuanziX = state.tuanziTargetX;
        state.tuanziY = state.tuanziTargetY;
      }
      const rm = roomById.get(roomId);
      const lang = getLabLang();
      if (rm && changed) {
        setTuanziBubble(
          lang === 'zh'
            ? `走进${rm.name.zh}啦！这里藏着不少可以打开的东西，点点看吧。`
            : `Stepped into ${rm.name.en}! Try opening whatever catches your eye.`,
          'happy'
        );
      }
    }
    if (state.reducedMotion) {
      state.camX = state.targetCamX;
      state.camY = state.targetCamY;
      state.zoom = state.targetZoom;
    }
    if (playSfx) sound.door();
    updateRoomHeader();
    renderDock();
  }

  const MOOD_ORDER = ['sunlit', 'dusk', 'rainy', 'lamp'];
  const MOOD_META = {
    sunlit: { icon: 'sun', en: 'Sunlit', zh: '晴光' },
    dusk: { icon: 'sun', en: 'Dusk', zh: '黄昏' },
    rainy: { icon: 'rain', en: 'Rainy', zh: '听雨' },
    lamp: { icon: 'lamp', en: 'Lamp', zh: '夜灯' },
  };

  function updateMoodControl() {
    const lang = getLabLang();
    const meta = MOOD_META[state.mood] || MOOD_META.sunlit;
    if (moodIconEl) moodIconEl.innerHTML = houseIcon(meta.icon);
    if (moodLabelEl) moodLabelEl.textContent = meta[lang];
    if (moodCycleBtn) {
      moodCycleBtn.dataset.moodCurrent = state.mood;
      moodCycleBtn.setAttribute(
        'title',
        lang === 'zh' ? `切换房间光线与天气（当前：${meta.zh}）` : `Cycle room lighting and weather (current: ${meta.en})`
      );
    }
  }

  function setMood(moodId) {
    if (!MOOD_META[moodId]) return;
    markActivity();
    state.mood = moodId;
    document.body.dataset.houseMood = moodId;
    updateMoodControl();
  }
  window.__houseSetMood = setMood;

  function playContainerSound(entry, isSecret) {
    if (isSecret) return sound.secret();
    if (entry.container === 'drawer') return sound.drawer();
    if (entry.container === 'tv' || entry.container === 'monitor' || entry.container === 'tape-deck') return sound.tvOn();
    return sound.openBox();
  }

  async function openTarget(kind, entry, { immediate = false } = {}) {
    if (!entry) return;
    markActivity();
    closeJournal({ restoreFocus: false });
    if (state.pendingRevealTimer) {
      clearTimeout(state.pendingRevealTimer);
      state.pendingRevealTimer = null;
    }

    // Close previously opened container if jumping directly from one object to another
    if (state.selectedId && state.selectedId !== entry.id) {
      state.openTargets[state.selectedId] = 0;
    }

    const lang = getLabLang();
    if (state.room !== entry.room) {
      state.room = entry.room;
      state.tuanziRoom = entry.room;
      updateRoomHeader();
    }
    const mod = await ensureRoomLoaded(entry.room);
    const spec = mod?.spec;
    const pl = spec?.placements?.[entry.id];

    const wasDiscovered = state.discovered.has(entry.id);
    const newlyFound = !wasDiscovered;
    if (newlyFound) {
      state.discovered.add(entry.id);
      saveDiscovered(state.discovered);
    }

    state.openTargets[entry.id] = 1;
    if (state.reducedMotion || immediate) {
      state.openAnim[entry.id] = 1;
    } else if ((state.openAnim[entry.id] ?? 0) < 0.05) {
      state.openAnim[entry.id] = 0.02;
    }

    if (state.hintedId === entry.id) state.hintedId = null;
    state.selectedId = entry.id;
    state.activeTarget = { kind, entry };
    state.activeIsNew = newlyFound;
    document.body.classList.add('is-object-focused');

    // Continuous camera dolly straight onto the physical object in-scene!
    const off = getRoomOffset(entry.room);
    const rx = pl ? pl.x : 576;
    const ry = pl ? pl.y : 432;
    state.targetCamX = off.ox + (rx - 576);
    state.targetCamY = off.oy + (ry - 432);
    state.targetZoom = 1.92;
    if (state.reducedMotion) {
      state.camX = state.targetCamX;
      state.camY = state.targetCamY;
      state.zoom = state.targetZoom;
      state.focusOpen = 1;
    }

    // Walk Tuanzi to a nearby floor spot to admire the opened object
    const spots = mod?.wanderSpots || [{ x: 548, y: 566 }];
    let bestSpot = spots[0];
    let bestDist = Infinity;
    for (const spt of spots) {
      const d = Math.hypot(spt.x - rx, spt.y - ry);
      if (d < bestDist) {
        bestDist = d;
        bestSpot = spt;
      }
    }
    state.tuanziRoom = entry.room;
    state.tuanziTargetX = bestSpot.x;
    state.tuanziTargetY = bestSpot.y;

    const hit = state.hitTargets.find((h) => h.id === entry.id);
    if (hit && newlyFound) spawnSparkles(hit.x, hit.y, kind === 'secret');

    playContainerSound(entry, kind === 'secret');
    updateProgressCounter();
    updateRoomHeader();
    renderDock();

    const revealedName = kind === 'secret' ? entry.title[lang] : entry.short[lang];
    const reaction = kind === 'secret' ? entry.tuanziReaction[lang] : entry.tuanziLine[lang];
    if (newlyFound) {
      const prefix = lang === 'zh' ? `新发现「${revealedName}」：` : `Discovered “${revealedName}”: `;
      setTuanziBubble(prefix + reaction, 'amazed');
    } else {
      setTuanziBubble(reaction, 'happy');
    }

    const unfoldDiegeticSurface = () => {
      renderCurrentPanel();
      inworldStage.hidden = false;
      requestAnimationFrame(() => {
        inworldStage.classList.add('is-open');
        diegeticSheet.scrollTop = 0;
        panelReturnBtn?.focus({ preventScroll: true });
      });
    };

    // Let camera glide in and lid/book/drawer physically open in-scene as the reading surface unfolds!
    if (!state.reducedMotion && !immediate) {
      inworldStage.classList.remove('is-open');
      state.pendingRevealTimer = setTimeout(() => {
        state.pendingRevealTimer = null;
        unfoldDiegeticSurface();
      }, 240);
    } else {
      unfoldDiegeticSurface();
    }
  }

  function renderCurrentPanel() {
    if (!state.activeTarget) return;
    const lang = getLabLang();
    const { kind, entry } = state.activeTarget;
    const rm = roomById.get(entry.room);
    if (panelRoomTag && rm) panelRoomTag.textContent = rm.badge[lang];

    // Configure medium-specific physical reading surface + contextual return phrase
    diegeticSheet.dataset.surface = entry.surface || 'open-book-spread';
    const retPhrase = entry.returnLabel?.[lang] || (lang === 'zh' ? '放回原处' : 'Put back');
    if (returnTextEl) {
      returnTextEl.innerHTML = `${houseIcon('returnBack')} <span>${escapeHtml(retPhrase)} · Esc</span>`;
    }

    const catalogItem = kind === 'object' ? catalogById.get(entry.catalogId) : null;

    renderHousePanel(panelBody, {
      target: state.activeTarget,
      catalogItem,
      houseData,
      lang,
      isNewDiscovery: state.activeIsNew,
      sound,
      onMoodChange: (m) => {
        setMood(m);
        setTuanziBubble(
          lang === 'zh' ? '窗外天色已经切换好啦！' : 'Window weather updated!',
          'happy'
        );
      },
      onJumpObject: (objId) => {
        const match = entryById.get(objId);
        if (match) openTarget(match.kind, match.entry);
      },
      onTuanziSpeak: (msg) => setTuanziBubble(msg, 'happy'),
    });
  }

  function renderCollectionBook() {
    if (!collectionBody) return;
    const lang = getLabLang();
    const zh = lang === 'zh';
    updateProgressCounter();

    const sections = houseData.rooms.map((rm) => {
      const items = allEntries.filter((x) => x.entry.room === rm.id);
      const foundInRoom = items.filter((x) => state.discovered.has(x.entry.id)).length;
      const cards = items.map(({ kind, entry }) => {
        const isFound = state.discovered.has(entry.id);
        const iconKey = CONTAINER_ICON_KEYS[entry.container] || 'spark';
        if (isFound) {
          const title = kind === 'secret' ? entry.title[lang] : entry.short[lang];
          const sub = entry.clueLabel ? entry.clueLabel[lang] : '';
          return `<button type="button" class="hc-card is-found${kind === 'secret' ? ' is-secret' : ''}" data-col-open="${entry.id}">
            <span class="hc-icon" aria-hidden="true">${houseIcon(kind === 'secret' ? 'spark' : iconKey)}</span>
            <span class="hc-text">
              <strong>${escapeHtml(title)}</strong>
              <small>${escapeHtml(sub)}</small>
            </span>
          </button>`;
        }
        const clue = entry.clueLabel ? entry.clueLabel[lang] : (zh ? '未打开物件' : 'Unopened object');
        return `<button type="button" class="hc-card is-locked" data-col-hint="${entry.id}">
          <span class="hc-icon" aria-hidden="true">${houseIcon(iconKey)}</span>
          <span class="hc-text">
            <strong>???</strong>
            <small>${escapeHtml(clue)}</small>
          </span>
        </button>`;
      }).join('');

      return `<section class="hc-room-group">
        <h3>${escapeHtml(rm.name[lang])} <span>${foundInRoom}/${items.length}</span></h3>
        <div class="hc-grid">${cards}</div>
      </section>`;
    }).join('');

    collectionBody.innerHTML = `
      <div class="hc-header">
        <h2 id="house-collection-title">${zh ? '小屋探索图鉴手账' : 'House Field Collection Journal'}</h2>
        <p>${zh
          ? '点已发现的图鉴可直接滑近重温；点「???」卡片会让团子带你去那个房间并点亮线索。'
          : 'Select any discovered stamp to glide straight to it, or select a “???” card to walk to its room with a gentle glint.'}</p>
      </div>
      ${sections}
    `;

    collectionBody.querySelectorAll('[data-col-open]').forEach((b) => {
      b.addEventListener('click', () => {
        const match = entryById.get(b.dataset.colOpen);
        closeJournal({ restoreFocus: false });
        if (match) openTarget(match.kind, match.entry);
      });
    });
    collectionBody.querySelectorAll('[data-col-hint]').forEach((b) => {
      b.addEventListener('click', () => {
        const match = entryById.get(b.dataset.colHint);
        closeJournal({ restoreFocus: false });
        if (match) triggerHintFor(match);
      });
    });
  }

  function openJournal() {
    markActivity();
    if (state.selectedId) closeFocusedObject({ restoreFocus: false });
    sound.click();
    renderCollectionBook();
    state.journalOpen = true;
    collectionStage.hidden = false;
    requestAnimationFrame(() => {
      collectionStage.classList.add('is-open');
      collectionCloseBtn?.focus({ preventScroll: true });
    });
  }

  function triggerHintFor(targetObj) {
    const lang = getLabLang();
    const { kind, entry } = targetObj;
    state.hintedId = entry.id;
    if (state.room !== entry.room) enterRoom(entry.room, false);
    const clue = entry.clueLabel ? entry.clueLabel[lang] : (lang === 'zh' ? '一个未打开的物件' : 'an unopened container');
    const hintText = kind === 'secret' && entry.hint
      ? entry.hint[lang]
      : (lang === 'zh'
        ? `试试点开「${clue}」，看看里面藏着什么！`
        : `Try inspecting the “${clue}” to see what’s tucked inside!`);
    setTuanziBubble((lang === 'zh' ? '线索：' : 'Hint: ') + hintText, 'amazed');
  }

  function triggerNextHint(isAutoIdle = false) {
    const lang = getLabLang();
    const inRoom = allEntries.filter((x) => x.entry.room === state.room && !state.discovered.has(x.entry.id));
    const anywhere = allEntries.filter((x) => !state.discovered.has(x.entry.id));
    const pool = inRoom.length ? inRoom : anywhere;
    if (!pool.length) {
      if (!isAutoIdle) {
        setTuanziBubble(
          lang === 'zh'
            ? '太厉害啦！小屋里全部 31 件物件与彩蛋你都收集齐了！'
            : 'Incredible! You’ve opened all 31 objects & secrets across Yuxin’s house!',
          'happy'
        );
      }
      return;
    }
    const pick = pool.find((x) => x.kind === 'secret') || pool[0];
    if (isAutoIdle && state.idleHintGivenFor === pick.entry.id) return;
    state.idleHintGivenFor = pick.entry.id;
    triggerHintFor(pick);
  }

  function renderDock() {
    if (!dockEl) return;
    const lang = getLabLang();
    if (state.room === 'overview') {
      dockEl.innerHTML = houseData.rooms.map((r) => {
        const items = allEntries.filter((x) => x.entry.room === r.id);
        const found = items.filter((x) => state.discovered.has(x.entry.id)).length;
        return `<button type="button" class="house-dock-btn is-door" data-dock-room="${r.id}">
          <span class="house-dock-dot" style="background:${r.accent}" aria-hidden="true"></span>
          <span>${escapeHtml(r.badge[lang])} (${found}/${items.length}) →</span>
        </button>`;
      }).join('');
      dockEl.querySelectorAll('[data-dock-room]').forEach((b) => {
        b.addEventListener('click', () => enterRoom(b.dataset.dockRoom, true));
      });
      return;
    }

    const rm = roomById.get(state.room);
    const roomItems = allEntries.filter((x) => x.entry.room === state.room);

    const doorBtns = (rm?.doors || []).map((d) => `
      <button type="button" class="house-dock-btn is-door" data-dock-room="${d.to}">
        ${houseIcon('door')}
        <span>${escapeHtml(d.label[lang])}</span>
      </button>`).join('');

    const itemBtns = roomItems.map(({ kind, entry }) => {
      const isFound = state.discovered.has(entry.id);
      const sel = state.selectedId === entry.id ? ' is-selected' : '';
      const iconKey = CONTAINER_ICON_KEYS[entry.container] || 'spark';
      if (isFound) {
        const title = kind === 'secret' ? entry.title[lang] : entry.short[lang];
        const cls = kind === 'secret' ? ' is-secret' : ' is-discovered';
        return `<button type="button" class="house-dock-btn${cls}${sel}" data-dock-id="${entry.id}">
          ${houseIcon(kind === 'secret' ? 'spark' : 'check')}
          <span>${escapeHtml(title)}</span>
        </button>`;
      }
      const clue = entry.clueLabel ? entry.clueLabel[lang] : (lang === 'zh' ? '神秘物件' : 'Mystery object');
      return `<button type="button" class="house-dock-btn is-unopened${sel}" data-dock-id="${entry.id}">
        ${houseIcon(iconKey)}
        <span>${escapeHtml(clue)} ?</span>
      </button>`;
    }).join('');

    dockEl.innerHTML = doorBtns + itemBtns;

    dockEl.querySelectorAll('[data-dock-room]').forEach((b) => {
      b.addEventListener('click', () => enterRoom(b.dataset.dockRoom, true));
    });
    dockEl.querySelectorAll('[data-dock-id]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.dataset.dockId;
        if (state.selectedId === id) {
          closeFocusedObject({ restoreFocus: true });
          return;
        }
        const match = entryById.get(id);
        if (match) openTarget(match.kind, match.entry);
      });
      b.addEventListener('mouseenter', () => { state.hoveredId = b.dataset.dockId; });
      b.addEventListener('mouseleave', () => { if (state.hoveredId === b.dataset.dockId) state.hoveredId = null; });
      b.addEventListener('focus', () => { state.hoveredId = b.dataset.dockId; });
      b.addEventListener('blur', () => { if (state.hoveredId === b.dataset.dockId) state.hoveredId = null; });
    });
  }

  function hitTest(x, y) {
    const label = state.labelTargets?.find((r) => x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height);
    if (label) {
      const match = state.hitTargets.find((t) => t.id === label.id);
      if (match) return match;
    }
    let best = null;
    for (const t of state.hitTargets) {
      const dist = Math.hypot(x - t.x, y - t.y);
      if (dist <= t.r && (!best || dist < best.dist)) {
        best = { ...t, dist };
      }
    }
    return best;
  }

  function pointerPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
  }

  canvas.addEventListener('pointerdown', (ev) => {
    if (!ev.isPrimary || ev.button !== 0) return;
    markActivity();
    state.dragging = true;
    state.dragMoved = false;
    state.startX = ev.clientX;
    state.startY = ev.clientY;
    state.lastX = ev.clientX;
    state.lastY = ev.clientY;
    canvas.setPointerCapture?.(ev.pointerId);
  });

  canvas.addEventListener('pointermove', (ev) => {
    if (!ev.isPrimary) return;
    const pos = pointerPos(ev);
    const rect = canvas.getBoundingClientRect();
    if (!state.reducedMotion) {
      state.targetLeanX = ((pos.x / Math.max(1, rect.width)) - 0.5) * 2;
      state.targetLeanY = ((pos.y / Math.max(1, rect.height)) - 0.5) * 2;
    }

    if (state.dragging) {
      const dx = ev.clientX - state.lastX;
      const dy = ev.clientY - state.lastY;
      if (!state.dragMoved && Math.hypot(ev.clientX - state.startX, ev.clientY - state.startY) < 5) return;
      state.dragMoved = true;
      if (!state.selectedId) {
        const off = state.room === 'overview' ? { ox: 0, oy: 85 } : getRoomOffset(state.room);
        const maxPan = state.room === 'overview' ? 420 : 210;
        state.targetCamX = Math.max(off.ox - maxPan, Math.min(off.ox + maxPan, state.targetCamX - dx / Math.max(0.5, state.zoom)));
        state.targetCamY = Math.max(off.oy - maxPan * 0.75, Math.min(off.oy + maxPan * 0.75, state.targetCamY - dy / Math.max(0.5, state.zoom)));
      }
      state.lastX = ev.clientX;
      state.lastY = ev.clientY;
    } else {
      const hit = hitTest(pos.x, pos.y);
      state.hoveredId = hit?.id || null;
      canvas.style.cursor = hit ? 'pointer' : (state.selectedId ? 'zoom-out' : 'grab');
    }
  });

  canvas.addEventListener('pointerup', (ev) => {
    if (!ev.isPrimary) return;
    if (state.dragging && !state.dragMoved) {
      const pos = pointerPos(ev);
      const hit = hitTest(pos.x, pos.y);
      if (hit) {
        if (hit.kind === 'door' || hit.kind === 'room') {
          enterRoom(hit.toRoom, true);
        } else if (state.selectedId === hit.id) {
          closeFocusedObject({ restoreFocus: false });
        } else {
          openTarget(hit.kind, hit.entry);
        }
      } else if (state.selectedId) {
        // Clicking the surrounding room steps smoothly back out of the focused object!
        sound.click();
        closeFocusedObject({ restoreFocus: false });
      }
    }
    state.dragging = false;
  });

  canvas.addEventListener('lostpointercapture', () => { state.dragging = false; });
  canvas.addEventListener('pointerleave', () => {
    state.hoveredId = null;
    state.targetLeanX = 0;
    state.targetLeanY = 0;
  });

  // HUD controls
  document.querySelectorAll('[data-room]').forEach((b) => {
    b.addEventListener('click', () => enterRoom(b.dataset.room, true));
  });
  moodCycleBtn?.addEventListener('click', () => {
    sound.click();
    const nextIdx = (MOOD_ORDER.indexOf(state.mood) + 1) % MOOD_ORDER.length;
    setMood(MOOD_ORDER[nextIdx]);
  });

  canvas.addEventListener('wheel', (ev) => {
    if (state.selectedId || state.journalOpen) return;
    if (ev.ctrlKey || Math.abs(ev.deltaY) < 48 || state.targetZoom > 1.02) {
      // Allow pinch-zoom or zoomed-in wheel adjustments without blocking page scroll to text directory at 1.0x
      if (ev.ctrlKey || state.targetZoom > 1.04) {
        ev.preventDefault();
        markActivity();
        const step = ev.deltaY < 0 ? 0.12 : -0.12;
        state.targetZoom = Math.max(0.82, Math.min(2.2, state.targetZoom + step));
      }
    }
  }, { passive: false });

  soundBtn?.addEventListener('click', () => {
    markActivity();
    const next = !sound.isEnabled();
    sound.setEnabled(next);
    soundBtn.setAttribute('aria-pressed', String(next));
    if (soundIcon) soundIcon.innerHTML = houseIcon(next ? 'soundOn' : 'soundOff');
    const lang = getLabLang();
    soundBtn.setAttribute('aria-label', next
      ? (lang === 'zh' ? '关闭轻音效（当前开启）' : 'Toggle cozy sound effects (currently on)')
      : (lang === 'zh' ? '开启轻音效（当前关闭）' : 'Toggle cozy sound effects (currently off)'));
  });

  hintBtn?.addEventListener('click', () => {
    markActivity();
    sound.click();
    if (state.selectedId) closeFocusedObject({ restoreFocus: false });
    triggerNextHint(false);
  });

  collectionBtn?.addEventListener('click', () => {
    if (state.journalOpen) closeJournal({ restoreFocus: true });
    else openJournal();
  });
  collectionCloseBtn?.addEventListener('click', () => {
    sound.click();
    closeJournal({ restoreFocus: true });
  });
  collectionStage?.addEventListener('click', (ev) => {
    if (ev.target === collectionStage) closeJournal({ restoreFocus: true });
  });
  document.getElementById('house-collection-lang')?.addEventListener('click', () => {
    document.getElementById('lab-lang-toggle')?.click();
  });

  panelReturnBtn?.addEventListener('click', () => {
    sound.click();
    closeFocusedObject({ restoreFocus: true });
  });
  inworldStage.addEventListener('click', (ev) => {
    if (ev.target === inworldStage) {
      sound.click();
      closeFocusedObject({ restoreFocus: true });
    }
  });
  document.getElementById('house-panel-lang')?.addEventListener('click', () => {
    document.getElementById('lab-lang-toggle')?.click();
  });

  resetCamBtn?.addEventListener('click', () => {
    if (state.selectedId) closeFocusedObject({ restoreFocus: false });
    else enterRoom(state.room, false);
  });

  window.addEventListener('keydown', (ev) => {
    markActivity();
    if (ev.key === 'Escape') {
      if (state.journalOpen) {
        ev.preventDefault();
        sound.click();
        closeJournal({ restoreFocus: true });
        return;
      }
      if (state.selectedId) {
        ev.preventDefault();
        sound.click();
        closeFocusedObject({ restoreFocus: true });
        return;
      }
    }
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || state.journalOpen) return;
    if (state.selectedId) return;

    if (ev.key === '0') enterRoom('overview', true);
    else if (ev.key === '1') enterRoom('study', true);
    else if (ev.key === '2') enterRoom('sports', true);
    else if (ev.key === '3') enterRoom('fun', true);
    else if (ev.key === 'c' || ev.key === 'C') openJournal();
    else if (ev.key === 'm' || ev.key === 'M') {
      const nextIdx = (MOOD_ORDER.indexOf(state.mood) + 1) % MOOD_ORDER.length;
      setMood(MOOD_ORDER[nextIdx]);
    } else if (ev.key === '+' || ev.key === '=') {
      state.targetZoom = Math.min(2.25, state.targetZoom + 0.16);
    } else if (ev.key === '-' || ev.key === '_') {
      state.targetZoom = Math.max(0.78, state.targetZoom - 0.16);
    } else if (ev.key === 'ArrowLeft') {
      const off = state.room === 'overview' ? { ox: 0 } : getRoomOffset(state.room);
      state.targetCamX = Math.max(off.ox - 200, state.targetCamX - 80);
    } else if (ev.key === 'ArrowRight') {
      const off = state.room === 'overview' ? { ox: 0 } : getRoomOffset(state.room);
      state.targetCamX = Math.min(off.ox + 200, state.targetCamX + 80);
    }
  });

  window.addEventListener('lab:langchange', () => {
    updateRoomHeader();
    updateProgressCounter();
    updateMoodControl();
    renderDock();
    if (state.selectedId) renderCurrentPanel();
    if (state.journalOpen) renderCollectionBook();
  });

  let prevTime = 0;
  function frame(now) {
    const dtMs = Math.min(50, now - prevTime || 16);
    const dt = dtMs * 0.001;
    prevTime = now;
    const ease = (rate) => (state.reducedMotion ? 1 : 1 - Math.pow(1 - rate, dtMs / 16.67));

    // Advance physical container open/close animations smoothly
    for (const id of Object.keys(state.openTargets)) {
      const goal = state.openTargets[id];
      const cur = state.openAnim[id] ?? 0;
      if (Math.abs(goal - cur) > 0.002) {
        if (state.reducedMotion) {
          state.openAnim[id] = goal;
        } else if (goal > cur) {
          state.openAnim[id] = Math.min(1, cur + dt * 2.5);
        } else {
          state.openAnim[id] = Math.max(0, cur - dt * 3.2);
        }
      } else {
        state.openAnim[id] = goal;
      }
    }

    // Advance ink-star particles
    if (state.particles.length) {
      for (const pt of state.particles) {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 65 * dt;
        pt.life -= dt;
      }
      state.particles = state.particles.filter((pt) => pt.life > 0);
    }

    if (state.roomTransition > 0) {
      state.roomTransition = Math.max(0, state.roomTransition - dt * 3.1);
    }

    // Autonomous Tuanzi wandering across room floor spots when idle
    if (!state.reducedMotion && !state.dragging && !state.selectedId && !state.journalOpen && state.room !== 'overview') {
      if (now - state.lastWander > WANDER_MS) {
        state.lastWander = now;
        const spots = state.roomModules[state.room]?.wanderSpots;
        if (spots?.length) {
          state.wanderIdx = (state.wanderIdx + 1) % spots.length;
          const sp = spots[state.wanderIdx];
          state.tuanziRoom = state.room;
          state.tuanziTargetX = sp.x;
          state.tuanziTargetY = sp.y;
          state.tuanziMood = state.wanderIdx % 2 === 0 ? 'calm' : 'happy';
        }
      }
    }

    // Gentle ~20-second idle hint
    if (!state.selectedId && !state.journalOpen && state.room !== 'overview') {
      if (now - state.lastActivity > IDLE_HINT_MS) {
        state.lastActivity = now;
        triggerNextHint(true);
      }
    }

    if (window.scrollY < canvas.clientHeight + 80) {
      state.focusOpen = lerp(state.focusOpen, state.selectedId ? 1 : 0, ease(0.15));
      state.camX = lerp(state.camX, state.targetCamX, ease(0.14));
      state.camY = lerp(state.camY, state.targetCamY, ease(0.14));
      state.zoom = lerp(state.zoom, state.targetZoom, ease(0.14));
      state.leanX = lerp(state.leanX, state.targetLeanX, ease(0.10));
      state.leanY = lerp(state.leanY, state.targetLeanY, ease(0.10));

      const dxT = state.tuanziTargetX - state.tuanziX;
      const dyT = state.tuanziTargetY - state.tuanziY;
      const distT = Math.hypot(dxT, dyT);
      state.tuanziMoving = distT > 3;
      state.tuanziX = lerp(state.tuanziX, state.tuanziTargetX, ease(0.08));
      state.tuanziY = lerp(state.tuanziY, state.tuanziTargetY, ease(0.08));

      state.t = now * 0.001;
      if (resetCamBtn) {
        const defaultZoom = state.room === 'overview' ? 0.96 : 1.0;
        const baseOff = state.room === 'overview' ? { ox: 0, oy: 85 } : getRoomOffset(state.room);
        const moved = Math.abs(state.targetZoom - defaultZoom) > 0.08
          || Math.hypot(state.targetCamX - baseOff.ox, state.targetCamY - baseOff.oy) > 36;
        resetCamBtn.hidden = Boolean(state.selectedId || !moved);
      }
      renderer.render(state, houseData, getLabLang());
    }
    requestAnimationFrame(frame);
  }

  await ensureRoomLoaded('study');
  setMood(detectLocalMood());
  updateRoomHeader();
  updateProgressCounter();
  renderDock();
  requestAnimationFrame(frame);
}

initHouse().catch((err) => {
  console.error('[House Prototype]', err);
});
