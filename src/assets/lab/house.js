import { getLabLang, loadLabCatalog, escapeHtml } from './lab-common.js';
import { createHouseRenderer, getRoomOffset } from './house-renderer.js';
import { createSoundFx, renderHousePanel } from './house-panels.js';

const SECRETS_KEY = 'houx15_house_secrets_v1';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function loadFoundSecrets() {
  try {
    const raw = window.localStorage.getItem(SECRETS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function saveFoundSecrets(set) {
  try {
    window.localStorage.setItem(SECRETS_KEY, JSON.stringify([...set]));
  } catch {
    // ignore storage errors
  }
}

async function initHouse() {
  const canvas = document.getElementById('house-canvas');
  const panel = document.getElementById('house-panel');
  const panelBody = document.getElementById('house-panel-body');
  const panelRoomTag = document.getElementById('house-panel-room-tag');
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
  const renderer = createHouseRenderer(canvas);
  const sound = createSoundFx();

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const studyOff = getRoomOffset('study');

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
    hintedSecretId: null,
    foundSecrets: loadFoundSecrets(),
    hitTargets: [],
    labels: [],
    labelTargets: [],
    dragging: false,
    dragMoved: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    t: 0,
  };

  motionQuery.addEventListener('change', () => {
    state.reducedMotion = motionQuery.matches;
  });

  renderer.resize();
  new ResizeObserver(() => renderer.resize()).observe(canvas);

  function setTuanziBubble(text, mood = 'calm') {
    state.tuanziMood = mood;
    if (tuanziTextEl) tuanziTextEl.textContent = text;
  }

  function updateSecretCounter() {
    const lang = getLabLang();
    const n = state.foundSecrets.size;
    const total = houseData.secrets.length;
    if (secretCountEl) {
      secretCountEl.textContent = lang === 'zh'
        ? `已发现 ${n}/${total} 彩蛋`
        : `Found ${n}/${total} secrets`;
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
        ? '全屋俯瞰 · 点击任意房间推门进入'
        : 'Whole House · Click any room to step inside';
    } else {
      const rm = roomById.get(state.room);
      if (rm) roomSubEl.textContent = `${rm.name[lang]} · ${rm.subtitle[lang]}`;
    }
  }

  function enterRoom(roomId, playSfx = true) {
    state.room = roomId;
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
      if (rm) {
        setTuanziBubble(
          lang === 'zh'
            ? `走进${rm.name.zh}啦！点家具试玩，或找找闪光彩蛋。`
            : `Stepped into ${rm.name.en}! Click any object to play, or spot glowing secrets.`,
          'happy'
        );
      }
    }
    if (playSfx) sound.door();
    updateRoomHeader();
    renderDock();
  }

  function setMood(moodId) {
    state.mood = moodId;
    document.body.dataset.houseMood = moodId;
    document.querySelectorAll('[data-mood]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.mood === moodId);
    });
  }

  function openTarget(kind, entry) {
    if (!entry) return;
    const lang = getLabLang();
    if (state.room !== entry.room) {
      enterRoom(entry.room, false);
    }
    state.selectedId = entry.id;
    state.activeTarget = { kind, entry };
    const off = getRoomOffset(entry.room);
    state.tuanziRoom = entry.room;
    state.tuanziTargetX = off.ox + entry.x * 0.55;
    state.tuanziTargetZ = off.oz + entry.z * 0.55 + 18;
    state.targetFocusX = off.ox + entry.x * 0.35;
    state.targetFocusZ = off.oz + entry.z * 0.35;

    let newlyFound = false;
    if (kind === 'secret') {
      if (!state.foundSecrets.has(entry.id)) {
        state.foundSecrets.add(entry.id);
        saveFoundSecrets(state.foundSecrets);
        newlyFound = true;
      }
      if (state.hintedSecretId === entry.id) state.hintedSecretId = null;
      updateSecretCounter();
      sound.secret();
      const extra = newlyFound
        ? (lang === 'zh' ? ` 🎉 新发现 (${state.foundSecrets.size}/${houseData.secrets.length})！` : ` 🎉 New secret (${state.foundSecrets.size}/${houseData.secrets.length})!`)
        : '';
      setTuanziBubble(entry.tuanziReaction[lang] + extra, 'amazed');
    } else {
      sound.click();
      setTuanziBubble(entry.tuanziLine[lang], 'happy');
    }

    renderCurrentPanel();
    renderDock();

    if (!panel.open) panel.showModal();
    panel.scrollTop = 0;
    panel.querySelector('[autofocus]')?.focus({ preventScroll: true });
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
      sound,
      onMoodChange: (m) => {
        setMood(m);
        setTuanziBubble(
          lang === 'zh' ? '窗外天气已经切换好啦！' : 'Window weather updated!',
          'happy'
        );
      },
      onJumpObject: (objId) => {
        const next = houseData.objects.find((o) => o.id === objId);
        if (next) openTarget('object', next);
      },
      onTuanziSpeak: (msg) => setTuanziBubble(msg, 'happy'),
    });
  }

  function renderDock() {
    if (!dockEl) return;
    const lang = getLabLang();
    if (state.room === 'overview') {
      dockEl.innerHTML = houseData.rooms.map((r) => `
        <button type="button" class="house-dock-btn is-door" data-dock-room="${r.id}">
          <span class="house-dock-dot" style="background:${r.accent}" aria-hidden="true"></span>
          <span>${escapeHtml(r.badge[lang])} →</span>
        </button>`).join('');
      dockEl.querySelectorAll('[data-dock-room]').forEach((b) => {
        b.addEventListener('click', () => enterRoom(b.dataset.dockRoom, true));
      });
      return;
    }

    const rm = roomById.get(state.room);
    const objs = houseData.objects.filter((o) => o.room === state.room);
    const secs = houseData.secrets.filter((s) => s.room === state.room);

    const doorBtns = (rm?.doors || []).map((d) => `
      <button type="button" class="house-dock-btn is-door" data-dock-room="${d.to}">
        <span>🚪 ${escapeHtml(d.label[lang])}</span>
      </button>`).join('');

    const objBtns = objs.map((o) => {
      const sel = state.selectedId === o.id ? ' is-selected' : '';
      return `<button type="button" class="house-dock-btn${sel}" data-dock-obj="${o.id}">
        <span class="house-dock-dot" style="background:${rm?.accent || '#8c422a'}" aria-hidden="true"></span>
        <span>${escapeHtml(o.short[lang])}</span>
      </button>`;
    }).join('');

    const secBtns = secs.map((s) => {
      const found = state.foundSecrets.has(s.id);
      const sel = state.selectedId === s.id ? ' is-selected' : '';
      const label = found
        ? `✦ ${s.title[lang]}`
        : (lang === 'zh' ? '✦ 隐藏彩蛋 ?' : '✦ Mystery ?');
      return `<button type="button" class="house-dock-btn is-secret${sel}" data-dock-sec="${s.id}">
        <span>${escapeHtml(label)}</span>
      </button>`;
    }).join('');

    dockEl.innerHTML = doorBtns + objBtns + secBtns;

    dockEl.querySelectorAll('[data-dock-room]').forEach((b) => {
      b.addEventListener('click', () => enterRoom(b.dataset.dockRoom, true));
    });
    dockEl.querySelectorAll('[data-dock-obj]').forEach((b) => {
      b.addEventListener('click', () => {
        const found = houseData.objects.find((o) => o.id === b.dataset.dockObj);
        if (found) openTarget('object', found);
      });
    });
    dockEl.querySelectorAll('[data-dock-sec]').forEach((b) => {
      b.addEventListener('click', () => {
        const found = houseData.secrets.find((s) => s.id === b.dataset.dockSec);
        if (found) openTarget('secret', found);
      });
    });
  }

  // Hit testing on canvas (labels first, then front-most 3D hit target)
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

  // HUD wiring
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
    sound.click();
    const lang = getLabLang();
    const undiscovered = houseData.secrets.filter((s) => !state.foundSecrets.has(s.id));
    if (!undiscovered.length) {
      setTuanziBubble(
        lang === 'zh'
          ? '🎉 太厉害啦！小屋里的全部 8 个彩蛋你都找到了！'
          : '🎉 Amazing! You discovered all 8 hidden secrets in Yuxin’s house!',
        'happy'
      );
      return;
    }
    // Prefer an undiscovered secret in the current room first
    const pick = undiscovered.find((s) => s.room === state.room) || undiscovered[0];
    state.hintedSecretId = pick.id;
    if (state.room !== pick.room) enterRoom(pick.room, false);
    setTuanziBubble(`💡 ${pick.hint[lang]}`, 'amazed');
  });

  document.getElementById('house-rot-left')?.addEventListener('click', () => {
    state.targetYaw = Math.max(-0.36, state.targetYaw - 0.18);
  });
  document.getElementById('house-rot-right')?.addEventListener('click', () => {
    state.targetYaw = Math.min(0.36, state.targetYaw + 0.18);
  });
  document.getElementById('house-zoom-in')?.addEventListener('click', () => {
    state.targetZoom = Math.min(1.42, state.targetZoom + 0.14);
  });
  document.getElementById('house-zoom-out')?.addEventListener('click', () => {
    state.targetZoom = Math.max(0.76, state.targetZoom - 0.14);
  });
  document.getElementById('house-reset-cam')?.addEventListener('click', () => {
    state.targetYaw = 0;
    state.targetPitch = 0.62;
    enterRoom(state.room, false);
  });

  // Panel controls
  document.getElementById('house-panel-lang')?.addEventListener('click', () => {
    document.getElementById('lab-lang-toggle')?.click();
  });
  panel.addEventListener('click', (ev) => {
    if (ev.target === panel) panel.close();
  });
  panel.addEventListener('close', () => {
    const sel = dockEl?.querySelector('.is-selected');
    sel?.focus({ preventScroll: true });
  });

  // Keyboard shortcuts when not typing in an input
  window.addEventListener('keydown', (ev) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || panel.open) return;
    if (ev.key === '0') enterRoom('overview', true);
    else if (ev.key === '1') enterRoom('study', true);
    else if (ev.key === '2') enterRoom('sports', true);
    else if (ev.key === '3') enterRoom('fun', true);
    else if (ev.key === 'ArrowLeft') state.targetYaw = Math.max(-0.36, state.targetYaw - 0.15);
    else if (ev.key === 'ArrowRight') state.targetYaw = Math.min(0.36, state.targetYaw + 0.15);
  });

  window.addEventListener('lab:langchange', () => {
    updateRoomHeader();
    updateSecretCounter();
    renderDock();
    if (panel.open) renderCurrentPanel();
  });

  // Animation loop
  let prevTime = 0;
  function frame(now) {
    const dt = Math.min(50, now - prevTime || 16);
    prevTime = now;
    const ease = (rate) => (state.reducedMotion ? 1 : 1 - Math.pow(1 - rate, dt / 16.67));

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

      if (!state.reducedMotion) state.t += dt * 0.0016;
      renderer.render(state, houseData, getLabLang());
    }
    window.requestAnimationFrame(frame);
  }

  // Expose tiny debug hook for automated screenshots & walkthrough verification (read-only/state transitions)
  window.__houseLab = {
    enterRoom: (r) => enterRoom(r, false),
    setMood: (m) => setMood(m),
    openSecret: (id) => {
      const s = houseData.secrets.find((x) => x.id === id);
      if (s) openTarget('secret', s);
    },
    openObject: (id) => {
      const o = houseData.objects.find((x) => x.id === id);
      if (o) openTarget('object', o);
    },
    closePanel: () => panel.close(),
  };

  setMood('sunlit');
  updateRoomHeader();
  updateSecretCounter();
  renderDock();
  window.requestAnimationFrame(frame);
}

initHouse();
