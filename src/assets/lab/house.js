import { getLabLang, loadLabCatalog, escapeHtml } from './lab-common.js';
import { createHouseRenderer, getRoomOffset } from './house-renderer.js';
import { createSoundFx, renderHousePanel } from './house-panels.js';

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
  study: () => import('./house-room-study.js').then((m) => ({ drawRoom: m.drawStudyRoom, wanderSpots: m.STUDY_WANDER_SPOTS })),
  sports: () => import('./house-room-sports.js').then((m) => ({ drawRoom: m.drawSportsRoom, wanderSpots: m.SPORTS_WANDER_SPOTS })),
  fun: () => import('./house-room-fun.js').then((m) => ({ drawRoom: m.drawFunRoom, wanderSpots: m.FUN_WANDER_SPOTS })),
};

const CONTAINER_ICONS = {
  box: '📦',
  drawer: '🗄️',
  book: '📘',
  jar: '🫙',
  envelope: '✉️',
  locker: '🔐',
  tv: '📺',
  gashapon: '🎲',
  scroll: '📜',
  'tape-deck': '🎙️',
  'time-machine': '⏳',
  map: '🗺️',
  board: '📌',
  mug: '☕',
  monitor: '🖥️',
  mobile: '✨',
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
  const panel = document.getElementById('house-panel');
  const panelBody = document.getElementById('house-panel-body');
  const panelRoomTag = document.getElementById('house-panel-room-tag');
  const collectionDlg = document.getElementById('house-collection');
  const collectionBody = document.getElementById('house-collection-body');
  const collectionStats = document.getElementById('house-collection-stats');
  const collectionBtn = document.getElementById('house-collection-btn');
  const dockEl = document.getElementById('house-dock');
  const roomSubEl = document.getElementById('house-room-sub');
  const tuanziTextEl = document.getElementById('house-tuanzi-text');
  const secretCountEl = document.getElementById('house-secret-count');
  const hintBtn = document.getElementById('house-hint-btn');
  const soundBtn = document.getElementById('house-sound-btn');
  const soundIcon = document.getElementById('house-sound-icon');
  if (!canvas || !panel) return;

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
  const initialOpenAnim = {};
  for (const id of initialDiscovered) initialOpenAnim[id] = 1;

  const state = {
    room: 'study',
    mood: 'sunlit',
    reducedMotion: motionQuery.matches,
    yaw: 0,
    targetYaw: 0,
    pitch: 0.62,
    targetPitch: 0.62,
    zoom: 1.0,
    targetZoom: 1.0,
    focusX: studyOff.ox,
    focusZ: studyOff.oz,
    targetFocusX: studyOff.ox,
    targetFocusZ: studyOff.oz,
    panelShift: 0,
    roomTransition: 0,
    tuanziRoom: 'study',
    tuanziX: studyOff.ox + 8,
    tuanziZ: studyOff.oz + 16,
    tuanziTargetX: studyOff.ox + 8,
    tuanziTargetZ: studyOff.oz + 16,
    tuanziMoving: false,
    tuanziMood: 'calm',
    hoveredId: null,
    selectedId: null,
    activeTarget: null,
    activeIsNew: false,
    hintedId: null,
    discovered: initialDiscovered,
    openAnim: initialOpenAnim,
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
    pendingOpenTimer: null,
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

  function setTuanziBubble(text, mood = 'calm') {
    state.tuanziMood = mood;
    if (tuanziTextEl) tuanziTextEl.textContent = text;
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
      secretCountEl.textContent = lang === 'zh'
        ? `图鉴 ${foundTotal}/${total} · 彩蛋 ${foundSecrets}/${totalSecrets}`
        : `Found ${foundTotal}/${total} · ${foundSecrets}/${totalSecrets} secrets`;
    }
    if (collectionStats) {
      collectionStats.textContent = lang === 'zh'
        ? `已发现 ${foundTotal} / ${total}（含 ${foundSecrets}/${totalSecrets} 彩蛋）`
        : `${foundTotal} / ${total} discovered (${foundSecrets}/${totalSecrets} secrets)`;
    }
  }

  function updateRoomHeader() {
    const lang = getLabLang();
    document.querySelectorAll('[data-room]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.room === state.room);
    });
    if (!roomSubEl) return;
    if (state.room === 'overview') {
      roomSubEl.textContent = lang === 'zh'
        ? '全屋俯瞰 · 点击任意房间推门进入探索'
        : 'Whole House · Click any room to step inside and explore';
    } else {
      const rm = roomById.get(state.room);
      if (!rm) return;
      const roomItems = allEntries.filter((x) => x.entry.room === state.room);
      const roomFound = roomItems.filter((x) => state.discovered.has(x.entry.id)).length;
      roomSubEl.textContent = lang === 'zh'
        ? `${rm.name.zh} · 已打开 ${roomFound}/${roomItems.length} 件物件，点盒子、抽屉、书本与信封探索`
        : `${rm.name.en} · ${roomFound}/${roomItems.length} opened — poke boxes, drawers, books & packets`;
    }
  }

  function enterRoom(roomId, playSfx = true) {
    markActivity();
    ensureRoomLoaded(roomId);
    const changed = state.room !== roomId;
    state.room = roomId;
    state.hintedId = null;
    state.lastWander = performance.now();
    if (changed && !state.reducedMotion) state.roomTransition = 1;

    if (roomId === 'overview') {
      state.targetFocusX = 0;
      state.targetFocusZ = 35;
      state.targetZoom = 0.94;
      state.targetYaw = 0;
    } else {
      const off = getRoomOffset(roomId);
      state.targetFocusX = off.ox;
      state.targetFocusZ = off.oz;
      state.targetZoom = 1.02;
      state.tuanziRoom = roomId;
      state.tuanziTargetX = off.ox + 8;
      state.tuanziTargetZ = off.oz + 16;
      if (state.reducedMotion) {
        state.tuanziX = state.tuanziTargetX;
        state.tuanziZ = state.tuanziTargetZ;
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
    if (playSfx) sound.door();
    updateRoomHeader();
    renderDock();
  }

  function setMood(moodId) {
    markActivity();
    state.mood = moodId;
    document.body.dataset.houseMood = moodId;
    document.querySelectorAll('[data-mood]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.mood === moodId);
    });
  }

  function playContainerSound(entry, isSecret) {
    if (isSecret) return sound.secret();
    if (entry.container === 'drawer') return sound.drawer();
    if (entry.container === 'tv' || entry.container === 'monitor' || entry.container === 'tape-deck') return sound.tvOn();
    return sound.openBox();
  }

  function openTarget(kind, entry, { immediate = false, openDialog = true } = {}) {
    if (!entry) return;
    markActivity();
    if (state.pendingOpenTimer) {
      clearTimeout(state.pendingOpenTimer);
      state.pendingOpenTimer = null;
    }

    const lang = getLabLang();
    if (state.room !== entry.room) {
      enterRoom(entry.room, false);
    }

    const wasDiscovered = state.discovered.has(entry.id);
    const newlyFound = !wasDiscovered;
    if (newlyFound) {
      state.discovered.add(entry.id);
      saveDiscovered(state.discovered);
      state.openAnim[entry.id] = state.reducedMotion || immediate ? 1 : 0.01;
    } else {
      state.openAnim[entry.id] = 1;
    }

    if (state.hintedId === entry.id) state.hintedId = null;
    state.selectedId = entry.id;
    state.activeTarget = { kind, entry };
    state.activeIsNew = newlyFound;

    const off = getRoomOffset(entry.room);
    state.tuanziRoom = entry.room;
    state.tuanziTargetX = off.ox + entry.x * 0.55;
    state.tuanziTargetZ = off.oz + entry.z * 0.55 + 18;
    state.targetFocusX = off.ox + entry.x * 0.32;
    state.targetFocusZ = off.oz + entry.z * 0.32;

    // Emit sparkle burst right at the 3D container position!
    const hit = state.hitTargets.find((h) => h.id === entry.id);
    if (hit && newlyFound) spawnSparkles(hit.x, hit.y, kind === 'secret');

    playContainerSound(entry, kind === 'secret');
    updateProgressCounter();
    updateRoomHeader();
    renderDock();

    const revealedName = kind === 'secret' ? entry.title[lang] : entry.short[lang];
    const reaction = kind === 'secret' ? entry.tuanziReaction[lang] : entry.tuanziLine[lang];
    if (newlyFound) {
      const prefix = lang === 'zh' ? `✨ 发现「${revealedName}」！` : `✨ Discovered “${revealedName}”! `;
      setTuanziBubble(prefix + reaction, 'amazed');
    } else {
      setTuanziBubble(reaction, 'happy');
    }

    if (!openDialog) return;

    const showNow = () => {
      renderCurrentPanel();
      if (!panel.open) panel.showModal();
      panel.scrollTop = 0;
      panel.querySelector('[autofocus]')?.focus({ preventScroll: true });
    };

    // Let the visitor enjoy the juicy 3D box/drawer/TV opening animation before the panel slides in!
    if (newlyFound && !state.reducedMotion && !immediate) {
      state.pendingOpenTimer = setTimeout(() => {
        state.pendingOpenTimer = null;
        showNow();
      }, 360);
    } else {
      showNow();
    }
  }

  function renderCurrentPanel() {
    if (!state.activeTarget) return;
    const lang = getLabLang();
    const { kind, entry } = state.activeTarget;
    const rm = roomById.get(entry.room);
    if (panelRoomTag && rm) panelRoomTag.textContent = rm.badge[lang];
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
          lang === 'zh' ? '窗外天气已经切换好啦！' : 'Window weather updated!',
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
        const icon = CONTAINER_ICONS[entry.container] || '✦';
        if (isFound) {
          const title = kind === 'secret' ? entry.title[lang] : entry.short[lang];
          const sub = entry.clueLabel ? entry.clueLabel[lang] : '';
          return `<button type="button" class="hc-card is-found${kind === 'secret' ? ' is-secret' : ''}" data-col-open="${entry.id}">
            <span class="hc-icon" aria-hidden="true">${kind === 'secret' ? '✦' : icon}</span>
            <span class="hc-text">
              <strong>${escapeHtml(title)}</strong>
              <small>${escapeHtml(sub)}</small>
            </span>
          </button>`;
        }
        const clue = entry.clueLabel ? entry.clueLabel[lang] : (zh ? '未打开物件' : 'Unopened object');
        return `<button type="button" class="hc-card is-locked" data-col-hint="${entry.id}">
          <span class="hc-icon" aria-hidden="true">${icon}</span>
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
        <h2 id="house-collection-title">${zh ? '小屋探索图鉴' : 'House Collection Book'}</h2>
        <p>${zh
          ? '点已发现的图鉴可直接重温；点「???」卡片会让团子带你去那个房间并点亮线索。'
          : 'Tap any discovered stamp to reopen it, or tap a “???” card to walk to its room with a gentle glint.'}</p>
      </div>
      ${sections}
    `;

    collectionBody.querySelectorAll('[data-col-open]').forEach((b) => {
      b.addEventListener('click', () => {
        const match = entryById.get(b.dataset.colOpen);
        collectionDlg.close();
        if (match) openTarget(match.kind, match.entry, { immediate: true });
      });
    });
    collectionBody.querySelectorAll('[data-col-hint]').forEach((b) => {
      b.addEventListener('click', () => {
        const match = entryById.get(b.dataset.colHint);
        collectionDlg.close();
        if (match) triggerHintFor(match);
      });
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
        : `Psst… try inspecting the “${clue}” to see what’s tucked inside!`);
    setTuanziBubble(`💡 ${hintText}`, 'amazed');
  }

  function triggerNextHint(isAutoIdle = false) {
    const lang = getLabLang();
    // Prefer unopened items in the current room first
    const inRoom = allEntries.filter((x) => x.entry.room === state.room && !state.discovered.has(x.entry.id));
    const anywhere = allEntries.filter((x) => !state.discovered.has(x.entry.id));
    const pool = inRoom.length ? inRoom : anywhere;
    if (!pool.length) {
      if (!isAutoIdle) {
        setTuanziBubble(
          lang === 'zh'
            ? '🎉 太厉害啦！小屋里全部 31 件物件与彩蛋你都收集齐了！'
            : '🎉 Incredible! You’ve opened all 31 objects & secrets across Yuxin’s house!',
          'happy'
        );
      }
      return;
    }
    // Prefer a secret or signature container first for delight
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
        <span>🚪 ${escapeHtml(d.label[lang])}</span>
      </button>`).join('');

    // Unopened items show ONLY their physical container clue + "?"; discovered items reveal their real name!
    const itemBtns = roomItems.map(({ kind, entry }) => {
      const isFound = state.discovered.has(entry.id);
      const sel = state.selectedId === entry.id ? ' is-selected' : '';
      const icon = CONTAINER_ICONS[entry.container] || '✦';
      if (isFound) {
        const title = kind === 'secret' ? entry.title[lang] : entry.short[lang];
        const cls = kind === 'secret' ? ' is-secret' : ' is-discovered';
        return `<button type="button" class="house-dock-btn${cls}${sel}" data-dock-id="${entry.id}">
          <span aria-hidden="true">${kind === 'secret' ? '✦' : '✓'}</span>
          <span>${escapeHtml(title)}</span>
        </button>`;
      }
      const clue = entry.clueLabel ? entry.clueLabel[lang] : (lang === 'zh' ? '神秘物件' : 'Mystery object');
      return `<button type="button" class="house-dock-btn is-unopened${sel}" data-dock-id="${entry.id}">
        <span aria-hidden="true">${icon}</span>
        <span>${escapeHtml(clue)} ?</span>
      </button>`;
    }).join('');

    dockEl.innerHTML = doorBtns + itemBtns;

    dockEl.querySelectorAll('[data-dock-room]').forEach((b) => {
      b.addEventListener('click', () => enterRoom(b.dataset.dockRoom, true));
    });
    dockEl.querySelectorAll('[data-dock-id]').forEach((b) => {
      b.addEventListener('click', () => {
        const match = entryById.get(b.dataset.dockId);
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
    if (state.dragging) {
      const dx = ev.clientX - state.lastX;
      const dy = ev.clientY - state.lastY;
      if (!state.dragMoved && Math.hypot(ev.clientX - state.startX, ev.clientY - state.startY) < 5) return;
      state.dragMoved = true;
      state.targetYaw = Math.max(-0.36, Math.min(0.36, state.targetYaw + dx * 0.0055));
      state.targetPitch = Math.max(0.46, Math.min(0.84, state.targetPitch + dy * 0.004));
      state.lastX = ev.clientX;
      state.lastY = ev.clientY;
    } else {
      const hit = hitTest(pos.x, pos.y);
      state.hoveredId = hit?.id || null;
      canvas.style.cursor = hit ? 'pointer' : 'grab';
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
        } else {
          openTarget(hit.kind, hit.entry);
        }
      }
    }
    state.dragging = false;
  });

  canvas.addEventListener('lostpointercapture', () => { state.dragging = false; });
  canvas.addEventListener('pointerleave', () => { state.hoveredId = null; });

  // HUD controls
  document.querySelectorAll('[data-room]').forEach((b) => {
    b.addEventListener('click', () => enterRoom(b.dataset.room, true));
  });
  document.querySelectorAll('[data-mood]').forEach((b) => {
    b.addEventListener('click', () => {
      sound.click();
      setMood(b.dataset.mood);
    });
  });

  soundBtn?.addEventListener('click', () => {
    markActivity();
    const next = !sound.isEnabled();
    sound.setEnabled(next);
    soundBtn.setAttribute('aria-pressed', String(next));
    if (soundIcon) soundIcon.textContent = next ? '🔊' : '🔇';
    const lang = getLabLang();
    soundBtn.setAttribute('aria-label', next
      ? (lang === 'zh' ? '关闭轻音效（当前开启）' : 'Toggle cozy sound effects (currently on)')
      : (lang === 'zh' ? '开启轻音效（当前关闭）' : 'Toggle cozy sound effects (currently off)'));
  });

  hintBtn?.addEventListener('click', () => {
    markActivity();
    sound.click();
    triggerNextHint(false);
  });

  collectionBtn?.addEventListener('click', () => {
    markActivity();
    sound.click();
    renderCollectionBook();
    if (!collectionDlg.open) collectionDlg.showModal();
    collectionDlg.scrollTop = 0;
  });

  document.getElementById('house-collection-lang')?.addEventListener('click', () => {
    document.getElementById('lab-lang-toggle')?.click();
  });
  collectionDlg?.addEventListener('click', (ev) => {
    if (ev.target === collectionDlg) collectionDlg.close();
  });

  document.getElementById('house-rot-left')?.addEventListener('click', () => {
    markActivity();
    state.targetYaw = Math.max(-0.36, state.targetYaw - 0.18);
  });
  document.getElementById('house-rot-right')?.addEventListener('click', () => {
    markActivity();
    state.targetYaw = Math.min(0.36, state.targetYaw + 0.18);
  });
  document.getElementById('house-zoom-in')?.addEventListener('click', () => {
    markActivity();
    state.targetZoom = Math.min(1.42, state.targetZoom + 0.14);
  });
  document.getElementById('house-zoom-out')?.addEventListener('click', () => {
    markActivity();
    state.targetZoom = Math.max(0.76, state.targetZoom - 0.14);
  });
  document.getElementById('house-reset-cam')?.addEventListener('click', () => {
    state.targetYaw = 0;
    state.targetPitch = 0.62;
    enterRoom(state.room, false);
  });

  document.getElementById('house-panel-lang')?.addEventListener('click', () => {
    document.getElementById('lab-lang-toggle')?.click();
  });
  panel.addEventListener('click', (ev) => {
    if (ev.target === panel) panel.close();
  });
  panel.addEventListener('close', () => {
    markActivity();
    state.selectedId = null;
    const sel = dockEl?.querySelector('.is-selected');
    sel?.focus({ preventScroll: true });
  });

  window.addEventListener('keydown', (ev) => {
    markActivity();
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || panel.open || collectionDlg?.open) return;
    if (ev.key === '0') enterRoom('overview', true);
    else if (ev.key === '1') enterRoom('study', true);
    else if (ev.key === '2') enterRoom('sports', true);
    else if (ev.key === '3') enterRoom('fun', true);
    else if (ev.key === 'c' || ev.key === 'C') collectionBtn?.click();
    else if (ev.key === 'ArrowLeft') state.targetYaw = Math.max(-0.36, state.targetYaw - 0.15);
    else if (ev.key === 'ArrowRight') state.targetYaw = Math.min(0.36, state.targetYaw + 0.15);
  });

  window.addEventListener('lab:langchange', () => {
    updateRoomHeader();
    updateProgressCounter();
    renderDock();
    if (panel.open) renderCurrentPanel();
    if (collectionDlg?.open) renderCollectionBook();
  });

  // Main animation loop (including open animations, particles, room transitions & 20s idle hint!)
  let prevTime = 0;
  function frame(now) {
    const dtMs = Math.min(50, now - prevTime || 16);
    const dt = dtMs * 0.001;
    prevTime = now;
    const ease = (rate) => (state.reducedMotion ? 1 : 1 - Math.pow(1 - rate, dtMs / 16.67));

    // Advance open animations (0 -> 1 over ~0.38s)
    for (const id of Object.keys(state.openAnim)) {
      if (state.openAnim[id] < 1) {
        state.openAnim[id] = state.reducedMotion ? 1 : Math.min(1, state.openAnim[id] + dt * 2.6);
      }
    }

    // Advance sparkle particles
    if (state.particles.length) {
      for (const pt of state.particles) {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 65 * dt;
        pt.life -= dt;
      }
      state.particles = state.particles.filter((pt) => pt.life > 0);
    }

    // Fade soft room transition veil
    if (state.roomTransition > 0) {
      state.roomTransition = Math.max(0, state.roomTransition - dt * 3.1);
    }

    // Autonomous Tuanzi wandering across cozy room waypoints when idle (respects reduced motion)
    if (!state.reducedMotion && !state.dragging && !panel.open && !collectionDlg?.open && state.room !== 'overview') {
      if (now - state.lastWander > WANDER_MS) {
        state.lastWander = now;
        const spots = state.roomModules[state.room]?.wanderSpots;
        if (spots?.length) {
          state.wanderIdx = (state.wanderIdx + 1) % spots.length;
          const sp = spots[state.wanderIdx];
          const off = getRoomOffset(state.room);
          state.tuanziRoom = state.room;
          state.tuanziTargetX = off.ox + sp.x;
          state.tuanziTargetZ = off.oz + sp.z;
          state.tuanziMood = state.wanderIdx % 2 === 0 ? 'calm' : 'happy';
        }
      }
    }

    // Gentle ~20-second idle hint when visitor hasn't poked anything
    if (!panel.open && !collectionDlg?.open && state.room !== 'overview') {
      if (now - state.lastActivity > IDLE_HINT_MS) {
        state.lastActivity = now; // don't spam; wait another 20s before next nudge
        triggerNextHint(true);
      }
    }

    if (window.scrollY < canvas.clientHeight + 80) {
      state.panelShift = lerp(state.panelShift, panel.open ? 1 : 0, ease(0.16));
      state.yaw = lerp(state.yaw, state.targetYaw, ease(0.12));
      state.pitch = lerp(state.pitch, state.targetPitch, ease(0.12));
      state.zoom = lerp(state.zoom, state.targetZoom, ease(0.12));
      state.focusX = lerp(state.focusX, state.targetFocusX, ease(0.1));
      state.focusZ = lerp(state.focusZ, state.targetFocusZ, ease(0.1));

      const distT = Math.hypot(state.tuanziTargetX - state.tuanziX, state.tuanziTargetZ - state.tuanziZ);
      state.tuanziMoving = distT > 2;
      state.tuanziX = lerp(state.tuanziX, state.tuanziTargetX, ease(0.09));
      state.tuanziZ = lerp(state.tuanziZ, state.tuanziTargetZ, ease(0.09));

      if (!state.reducedMotion) state.t += dtMs * 0.0016;
      renderer.render(state, houseData, getLabLang());
    }
    window.requestAnimationFrame(frame);
  }

  // Deterministic verification & capture hook
  window.__houseLab = {
    enterRoom: async (r) => { await ensureRoomLoaded(r); enterRoom(r, false); },
    setMood: (m) => setMood(m),
    loadedRooms: () => Object.keys(state.roomModules),
    hoverItem: (id) => { state.hoveredId = id || null; },
    openItem: (id, opts = {}) => {
      const match = entryById.get(id);
      if (match) openTarget(match.kind, match.entry, opts);
    },
    openSecret: (id) => {
      const match = entryById.get(id);
      if (match) openTarget(match.kind, match.entry, { immediate: true });
    },
    openObject: (id) => {
      const match = entryById.get(id);
      if (match) openTarget(match.kind, match.entry, { immediate: true });
    },
    openCollection: () => {
      renderCollectionBook();
      if (!collectionDlg.open) collectionDlg.showModal();
    },
    closePanel: () => {
      if (panel.open) panel.close();
      if (collectionDlg?.open) collectionDlg.close();
    },
    resetProgress: () => {
      state.discovered.clear();
      for (const k of Object.keys(state.openAnim)) delete state.openAnim[k];
      saveDiscovered(state.discovered);
      state.selectedId = null;
      state.hintedId = null;
      updateProgressCounter();
      updateRoomHeader();
      renderDock();
    },
  };

  await ensureRoomLoaded('study');
  setMood(detectLocalMood());
  updateRoomHeader();
  updateProgressCounter();
  renderDock();
  window.requestAnimationFrame(frame);
}

initHouse();
