// 2.5D Hand-Illustrated Storybook Raster Diorama Renderer for /lab/house/ v4
// Renders real painted cutaway rooms + transparent WebP prop sprite atlases,
// multi-plane parallax lean, local-time mood lighting, and continuous in-world open choreography.

export const ROOM_OFFSETS = {
  study: { ox: -610, oy: -235 },
  sports: { ox: 610, oy: -235 },
  fun: { ox: 0, oy: 475 },
};

export function getRoomOffset(roomId) {
  return ROOM_OFFSETS[roomId] || { ox: 0, oy: 0 };
}

const MOODS = {
  sunlit: {
    bgTop: '#f5ecda',
    bgBot: '#efe3ca',
    tintColor: null,
    tintAlpha: 0,
    lampGlow: 0.14,
    ink: '#2b1d14',
    labelBg: 'rgba(255, 250, 240, 0.96)',
    labelInk: '#241912',
  },
  dusk: {
    bgTop: '#eccab0',
    bgBot: '#d59d80',
    tintColor: 'rgba(218, 118, 62, 0.20)',
    tintAlpha: 0.20,
    lampGlow: 0.62,
    ink: '#2b1a13',
    labelBg: 'rgba(255, 246, 234, 0.96)',
    labelInk: '#241812',
  },
  rainy: {
    bgTop: '#cfdadd',
    bgBot: '#b3c2c8',
    tintColor: 'rgba(84, 116, 138, 0.22)',
    tintAlpha: 0.22,
    lampGlow: 0.68,
    ink: '#231c17',
    labelBg: 'rgba(250, 248, 243, 0.96)',
    labelInk: '#1d1814',
  },
  lamp: {
    bgTop: '#182030',
    bgBot: '#242d42',
    tintColor: 'rgba(24, 34, 62, 0.54)',
    tintAlpha: 0.54,
    lampGlow: 1.0,
    ink: '#1f150f',
    labelBg: 'rgba(28, 22, 18, 0.95)',
    labelInk: '#fff7e8',
  },
};

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function drawInkStar(ctx, x, y, r, color = '#f2b844') {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(r * 0.18, -r * 0.18, r, 0);
  ctx.quadraticCurveTo(r * 0.18, r * 0.18, 0, r);
  ctx.quadraticCurveTo(-r * 0.18, r * 0.18, -r, 0);
  ctx.quadraticCurveTo(-r * 0.18, -r * 0.18, 0, -r);
  ctx.fill();
  ctx.restore();
}

function drawRadialPool(ctx, x, y, r, rgb, alpha) {
  if (alpha <= 0.01 || r <= 2) return;
  const g = ctx.createRadialGradient(x, y, 2, x, y, r);
  g.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
  g.addColorStop(0.55, `rgba(${rgb}, ${(alpha * 0.38).toFixed(3)})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// Feather outer parchment surround of 1152x864 room cutaway so it floats seamlessly on any viewport/mood
function buildFeatheredRoomCanvas(img) {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);

  const rimX = Math.round(w * 0.105);
  const rimY = Math.round(h * 0.062);
  g.globalCompositeOperation = 'destination-out';

  const leftG = g.createLinearGradient(0, 0, rimX, 0);
  leftG.addColorStop(0, 'rgba(0,0,0,1)');
  leftG.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = leftG;
  g.fillRect(0, 0, rimX, h);

  const rightG = g.createLinearGradient(w, 0, w - rimX, 0);
  rightG.addColorStop(0, 'rgba(0,0,0,1)');
  rightG.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rightG;
  g.fillRect(w - rimX, 0, rimX, h);

  const topG = g.createLinearGradient(0, 0, 0, rimY);
  topG.addColorStop(0, 'rgba(0,0,0,1)');
  topG.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = topG;
  g.fillRect(0, 0, w, rimY);

  const botG = g.createLinearGradient(0, h, 0, h - rimY);
  botG.addColorStop(0, 'rgba(0,0,0,1)');
  botG.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = botG;
  g.fillRect(0, h - rimY, w, rimY);

  return c;
}

export function createHouseRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const imageCache = new Map();
  const featheredCache = new Map();

  function ensureImage(url, isRoomBg = false) {
    if (!url) return null;
    const cached = imageCache.get(url);
    if (cached) {
      if (cached.ready) {
        if (isRoomBg && !featheredCache.has(url)) {
          featheredCache.set(url, buildFeatheredRoomCanvas(cached.img));
        }
        return isRoomBg ? featheredCache.get(url) : cached.img;
      }
      return null;
    }
    const img = new Image();
    const record = { img, ready: false };
    img.onload = () => {
      record.ready = true;
      if (isRoomBg) featheredCache.set(url, buildFeatheredRoomCanvas(img));
    };
    img.src = url;
    imageCache.set(url, record);
    return null;
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(320, Math.round(rect.width * dpr));
    canvas.height = Math.max(260, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function computeCamera(state, w, h) {
    const isOverview = state.room === 'overview';
    const portrait = w < h * 0.85;
    const fitW = isOverview ? 2360 : (portrait ? 960 : 1090);
    const fitH = isOverview ? 1680 : (portrait ? 820 : 815);
    const baseScale = Math.min(w / fitW, h / fitH) * state.zoom;

    // When an object is opened in-world, shift camera frame smoothly so the opened container
    // remains prominently visible beside (desktop) or above (mobile) its diegetic reading sheet!
    const focusShiftX = w > 820 ? -state.focusOpen * Math.min(235, w * 0.19) : 0;
    const focusShiftY = w <= 820 ? -state.focusOpen * Math.min(185, h * 0.21) : 0;

    const cx = w * 0.5 + focusShiftX;
    const cy = h * (portrait ? 0.48 : 0.51) + focusShiftY;

    return {
      scale: baseScale,
      cx,
      cy,
      worldToScreen(wx, wy, depth = 0.4) {
        const px = (depth - 0.35) * state.leanX * 22;
        const py = (depth - 0.35) * state.leanY * 14;
        return {
          x: cx + (wx - state.camX + px) * baseScale,
          y: cy + (wy - state.camY + py) * baseScale,
          s: baseScale,
        };
      },
      roomToWorld(roomId, rx, ry) {
        const off = getRoomOffset(roomId);
        return {
          wx: off.ox + (rx - 576),
          wy: off.oy + (ry - 432),
        };
      },
    };
  }

  function drawAtlasSprite(atlasImg, frames, frameName, sx, sy, scale, opts = {}) {
    if (!atlasImg || !frames || !frameName) return false;
    const fr = frames[frameName];
    if (!fr) return false;

    const dw = fr.w * scale;
    const dh = fr.h * scale;
    ctx.save();
    ctx.translate(sx, sy);
    if (opts.rot) ctx.rotate(opts.rot);
    if (opts.scaleX !== undefined || opts.scaleY !== undefined) {
      ctx.scale(opts.scaleX ?? 1, opts.scaleY ?? 1);
    }
    if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
    if (opts.glowColor) {
      ctx.shadowColor = opts.glowColor;
      ctx.shadowBlur = opts.glowBlur || 18;
    }
    ctx.drawImage(atlasImg, fr.x, fr.y, fr.w, fr.h, -dw * 0.5, -dh * 0.5, dw, dh);
    ctx.restore();
    return { w: dw, h: dh };
  }

  function drawWindowWeatherOverlay(spec, off, cam, state) {
    if (!spec.windowPanes?.length) return;
    if (state.mood === 'sunlit') return;

    for (const pane of spec.windowPanes) {
      const pts = pane.map((pt) => {
        const wpt = cam.roomToWorld(spec.id, pt.x, pt.y);
        return cam.worldToScreen(wpt.wx, wpt.wy, 0.12);
      });

      ctx.save();
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.closePath();
      ctx.clip();

      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const minY = Math.min(...pts.map((p) => p.y));
      const maxY = Math.max(...pts.map((p) => p.y));

      if (state.mood === 'dusk') {
        const g = ctx.createLinearGradient(0, minY, 0, maxY);
        g.addColorStop(0, 'rgba(218, 102, 68, 0.52)');
        g.addColorStop(1, 'rgba(255, 198, 118, 0.42)');
        ctx.fillStyle = g;
        ctx.fillRect(minX - 4, minY - 4, maxX - minX + 8, maxY - minY + 8);
      } else if (state.mood === 'rainy') {
        ctx.fillStyle = 'rgba(64, 92, 112, 0.48)';
        ctx.fillRect(minX - 4, minY - 4, maxX - minX + 8, maxY - minY + 8);
        ctx.strokeStyle = 'rgba(232, 245, 255, 0.72)';
        ctx.lineWidth = Math.max(1.1, 1.4 * cam.scale);
        const spanW = Math.max(24, maxX - minX);
        const spanH = Math.max(24, maxY - minY);
        for (let r = 0; r < 22; r++) {
          const rx = minX + ((r * 29) % spanW);
          const travel = state.reducedMotion ? (r * 19) % spanH : ((r * 23 + state.t * 165) % spanH);
          const ry = minY + travel;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 5 * cam.scale, ry + 15 * cam.scale);
          ctx.stroke();
        }
      } else if (state.mood === 'lamp') {
        const g = ctx.createLinearGradient(0, minY, 0, maxY);
        g.addColorStop(0, 'rgba(14, 22, 44, 0.84)');
        g.addColorStop(1, 'rgba(28, 42, 72, 0.74)');
        ctx.fillStyle = g;
        ctx.fillRect(minX - 4, minY - 4, maxX - minX + 8, maxY - minY + 8);
        ctx.fillStyle = 'rgba(255, 244, 206, 0.88)';
        for (let st = 0; st < 9; st++) {
          const sx = minX + 10 + ((st * 31) % Math.max(16, maxX - minX - 18));
          const sy = minY + 12 + ((st * 23) % Math.max(16, (maxY - minY) * 0.65));
          ctx.beginPath();
          ctx.arc(sx, sy, (st % 2 === 0 ? 1.6 : 1.1) * cam.scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
  }

  function drawOverviewBridges(cam, mood) {
    // Hand-drawn stepping-stone wooden garden walkways connecting the 3 cutaway rooms in Overview
    const paths = [
      [[-150, -210], [150, -210]],
      [[-310, 85], [-130, 235]],
      [[310, 85], [130, 235]],
    ];
    ctx.save();
    for (const [[x1, y1], [x2, y2]] of paths) {
      const steps = 6;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const p = cam.worldToScreen(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 0.35);
        ctx.fillStyle = 'rgba(56, 38, 22, 0.16)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 3 * p.s, 22 * p.s, 10 * p.s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cfa36e';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, 20 * p.s, 9 * p.s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = mood.ink;
        ctx.lineWidth = Math.max(1, 1.3 * p.s);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawInteractiveProp(spec, atlasImg, entry, isSecret, cam, state, mood, lang) {
    const pl = spec.placements?.[entry.id];
    if (!pl) return;

    const isHovered = state.hoveredId === entry.id;
    const isFocused = state.selectedId === entry.id;
    const isHinted = state.hintedId === entry.id;
    const isDiscovered = state.discovered.has(entry.id);
    const isActiveRoom = state.room === entry.room;

    // Continuous physical open animation state:
    // Currently focused item animates smoothly 0 -> 1; previously discovered items can rest gently ajar or closed until focused,
    // or show their open state when focused and subtle discovered glint when resting!
    const rawOpen = state.openAnim[entry.id] ?? 0;
    const isOpeningOrFocused = rawOpen > 0.02;
    const eased = rawOpen >= 1 ? 1 : (rawOpen <= 0 ? 0 : Math.min(1.08, easeOutBack(rawOpen)));

    const hoverLift = (!state.reducedMotion && isHovered && !isFocused) ? (2.6 + Math.sin(state.t * 7) * 1.4) : 0;

    // Container-specific physical opening motion in room pixels
    let dx = 0, dy = -hoverLift, rot = 0, scaleX = 1, scaleY = 1;
    const anim = pl.anim || 'box';
    if (rawOpen > 0.001) {
      const mid = Math.sin(Math.min(1, rawOpen) * Math.PI);
      if (anim === 'box') {
        dy -= mid * 10 + Math.min(1, rawOpen) * 4;
        scaleY = 1 + mid * 0.08;
      } else if (anim === 'book') {
        // Horizontal cover-hinge swing as book/folio/laptop opens
        scaleX = rawOpen < 0.35 ? (1 - rawOpen * 0.55) : (0.81 + (rawOpen - 0.35) * 0.29);
        dy -= Math.min(1, rawOpen) * 4;
      } else if (anim === 'drawer-left') {
        dx -= eased * 12;
        dy += eased * 7;
      } else if (anim === 'drawer-right') {
        dx += eased * 12;
        dy += eased * 7;
      } else if (anim === 'scroll') {
        scaleX = 0.62 + 0.38 * Math.min(1, eased);
      } else if (anim === 'locker') {
        dx -= mid * 5;
        scaleX = 1 + mid * 0.06;
      } else if (anim === 'hourglass') {
        rot = Math.min(1, rawOpen) * Math.PI;
      } else if (anim === 'mug' || anim === 'jar') {
        dy -= mid * 8;
      } else if (anim === 'gashapon') {
        rot = Math.sin(rawOpen * Math.PI * 2) * 0.09 * (1 - Math.min(1, rawOpen));
      } else if (anim === 'mobile' && !state.reducedMotion) {
        dx += Math.sin(state.t * 2.4) * 5;
      }
    } else if (anim === 'mobile' && !state.reducedMotion) {
      dx += Math.sin(state.t * 1.1) * 2.5;
    }

    const wpt = cam.roomToWorld(entry.room, pl.x + dx, pl.y + dy);
    const sp = cam.worldToScreen(wpt.wx, wpt.wy, pl.depth ?? 0.5);

    // Dim non-focused props slightly while inspecting one opened object so focus stays crystal clear
    const dimAlpha = (state.selectedId && !isFocused) ? 0.80 : 1.0;

    const basePropScale = ((isOpeningOrFocused && rawOpen > 0.32) ? (pl.openScale || pl.scale * 1.14) : pl.scale) * cam.scale;
    const activeFrame = (rawOpen > 0.32 && pl.open) ? pl.open : pl.closed;

    let glowColor = null;
    let glowBlur = 0;
    if (isFocused) {
      glowColor = 'rgba(255, 212, 118, 0.92)';
      glowBlur = 26 * cam.scale;
    } else if (isHovered || isHinted) {
      glowColor = isHinted ? 'rgba(248, 190, 68, 0.95)' : 'rgba(255, 210, 112, 0.85)';
      glowBlur = 18 * cam.scale;
    }

    if (isFocused || isHovered || isHinted) {
      drawRadialPool(ctx, sp.x, sp.y, 44 * cam.scale, '255, 214, 122', isFocused ? 0.42 : 0.28);
    }

    const drawn = drawAtlasSprite(atlasImg, spec.frames, activeFrame, sp.x, sp.y, basePropScale, {
      rot,
      scaleX,
      scaleY,
      alpha: dimAlpha,
      glowColor,
      glowBlur,
    });

    // Screen/CRT power-on phosphor scanline burst during 0.08..0.45
    if (anim === 'screen' && rawOpen > 0.06 && rawOpen < 0.55) {
      const k = (rawOpen - 0.06) / 0.49;
      ctx.save();
      ctx.fillStyle = `rgba(210, 255, 236, ${(1 - k) * 0.85})`;
      ctx.fillRect(sp.x - 28 * cam.scale, sp.y - (2 + k * 14) * cam.scale, 56 * cam.scale, (3 + k * 22) * cam.scale);
      ctx.restore();
    }
    if (anim === 'screen' && rawOpen >= 0.32) {
      drawRadialPool(ctx, sp.x, sp.y - 6 * cam.scale, 58 * cam.scale, '176, 240, 224', 0.24 + mood.lampGlow * 0.25);
    }

    // Gentle ink-star glint for hinted items or undiscovered secrets
    if (isActiveRoom && !state.selectedId && (isHinted || (isSecret && !isDiscovered))) {
      const bob = state.reducedMotion ? 0 : Math.sin(state.t * 3.0 + pl.x) * 3 * cam.scale;
      drawInkStar(ctx, sp.x + 16 * cam.scale, sp.y - 18 * cam.scale + bob, Math.max(4.5, (isHinted ? 9 : 5.8) * cam.scale), '#f2b63d');
    }

    if (isActiveRoom) {
      const hitR = drawn ? Math.max(22, Math.min(56, Math.max(drawn.w, drawn.h) * 0.48)) : Math.max(24, 30 * cam.scale);
      state.hitTargets.push({
        id: entry.id,
        kind: isSecret ? 'secret' : 'object',
        entry,
        x: sp.x,
        y: sp.y,
        r: hitR,
        rx: pl.x,
        ry: pl.y,
        depth: pl.depth ?? 0.5,
      });

      if ((isHovered || isHinted) && !state.selectedId) {
        const revealedName = isSecret ? entry.title[lang] : entry.short[lang];
        const hoverCue = isDiscovered
          ? `✓ ${revealedName}`
          : `${entry.verb ? entry.verb[lang] : (lang === 'zh' ? '点开看看' : 'Inspect')} · ?`;
        state.labels.push({
          id: entry.id,
          text: hoverCue,
          x: sp.x,
          y: sp.y - (hitR + 10),
          priority: isHovered ? 5 : 4,
          isSecret,
          isDiscovered,
        });
      }
    }
  }

  function drawAmbientSprites(spec, atlasImg, cam, state) {
    if (!spec.ambientSprites?.length || !atlasImg) return;
    for (const amb of spec.ambientSprites) {
      let scaleX = 1, scaleY = 1, dy = 0;
      if (amb.kind === 'cat' && !state.reducedMotion) {
        const br = Math.sin(state.t * 2.0);
        scaleX = 1 + br * 0.022;
        scaleY = 1 - br * 0.018;
      } else if (amb.kind === 'sparrow' && !state.reducedMotion) {
        dy = -Math.abs(Math.sin(state.t * 4.2)) * 5;
      }
      const wpt = cam.roomToWorld(spec.id, amb.x, amb.y + dy);
      const sp = cam.worldToScreen(wpt.wx, wpt.wy, amb.depth ?? 0.6);
      drawAtlasSprite(atlasImg, spec.frames, amb.frame, sp.x, sp.y, amb.scale * cam.scale, {
        scaleX,
        scaleY,
        alpha: state.selectedId ? 0.85 : 1,
      });

      // Gentle floating 'z' above the sleeping ginger cat
      if (amb.kind === 'cat' && !state.reducedMotion && !state.selectedId) {
        const zPhase = (state.t * 0.5) % 1;
        ctx.save();
        ctx.fillStyle = `rgba(82, 54, 34, ${((1 - zPhase) * 0.65).toFixed(3)})`;
        ctx.font = `700 ${Math.max(9, Math.round(11 * cam.scale))}px ui-monospace, monospace`;
        ctx.fillText('z', sp.x + (12 + zPhase * 7) * cam.scale, sp.y - (16 + zPhase * 16) * cam.scale);
        ctx.restore();
      }
    }
  }

  function drawDoorHotspots(spec, roomMeta, cam, state, lang) {
    if (state.room !== spec.id || state.selectedId) return;
    const doorDefs = spec.doors || [];
    for (const dMeta of roomMeta.doors) {
      const dSpec = doorDefs.find((d) => d.to === dMeta.to) || { x: 900, y: 470, r: 52, side: dMeta.side };
      const id = `door:${spec.id}:${dMeta.to}`;
      const isHovered = state.hoveredId === id;
      const wpt = cam.roomToWorld(spec.id, dSpec.x, dSpec.y);
      const sp = cam.worldToScreen(wpt.wx, wpt.wy, 0.38);

      drawRadialPool(ctx, sp.x, sp.y, (isHovered ? 56 : 38) * cam.scale, '255, 212, 118', isHovered ? 0.55 : 0.24);

      state.hitTargets.push({
        id,
        kind: 'door',
        toRoom: dMeta.to,
        x: sp.x,
        y: sp.y,
        r: Math.max(30, dSpec.r * cam.scale),
        depth: 0.9,
      });

      if (isHovered) {
        state.labels.push({
          id,
          text: dMeta.label[lang],
          x: sp.x,
          y: sp.y - 26 * cam.scale,
          priority: 5,
          isDoor: true,
        });
      }
    }
  }

  function drawTuanziMascot(studySpec, studyAtlas, cam, state) {
    if (state.room === 'overview' || !studySpec || !studyAtlas) return;
    const hop = state.reducedMotion ? 0 : Math.abs(Math.sin(state.t * 4.6)) * (state.tuanziMoving ? 9 : 1.8);
    const wpt = cam.roomToWorld(state.tuanziRoom, state.tuanziX, state.tuanziY - hop);
    const sp = cam.worldToScreen(wpt.wx, wpt.wy, 0.76);

    let frame = 'tuanzi_study';
    if (state.tuanziMood === 'amazed') frame = 'tuanzi_amazed';
    else if (state.tuanziRoom === 'sports') frame = 'tuanzi_sports';
    else if (state.tuanziRoom === 'fun') frame = 'tuanzi_fun';

    // Ground contact shadow
    ctx.save();
    ctx.fillStyle = 'rgba(42, 28, 18, 0.22)';
    ctx.beginPath();
    ctx.ellipse(sp.x, sp.y + (22 + hop * 0.35) * cam.scale, 22 * cam.scale, 8.5 * cam.scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    drawAtlasSprite(studyAtlas, studySpec.frames, frame, sp.x, sp.y, 0.44 * cam.scale, {
      alpha: state.selectedId ? 0.88 : 1,
    });

    // Little hand-drawn thought pip when hovering an interactive container
    if (state.hoveredId && !state.selectedId && !state.hoveredId.startsWith('door:') && !state.hoveredId.startsWith('room:')) {
      const sym = state.discovered.has(state.hoveredId) ? '✓' : '?';
      const bx = sp.x + 24 * cam.scale;
      const by = sp.y - 22 * cam.scale;
      const br = Math.max(8, 9.5 * cam.scale);
      ctx.save();
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8c3f26';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#8c3f26';
      ctx.font = `700 ${Math.max(10, Math.round(11 * cam.scale))}px -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sym, bx, by + 0.5);
      ctx.restore();
    }
  }

  function drawLabels(w, h, state, mood) {
    const placed = [];
    ctx.save();
    ctx.font = '600 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const sorted = [...state.labels].sort((a, b) => b.priority - a.priority);
    for (const lb of sorted) {
      if (lb.x < 10 || lb.x > w - 10 || lb.y < 14 || lb.y > h - 14) continue;
      const textW = ctx.measureText(lb.text).width + 20;
      const x = Math.max(8, Math.min(w - textW - 8, lb.x - textW / 2));
      const y = Math.max(54, Math.min(h - 92, lb.y - 12));
      if (placed.some((r) => Math.abs(r.y - y) < 27 && r.x < x + textW + 4 && x < r.x + r.width + 4)) continue;
      placed.push({ x, y, width: textW, height: 25, id: lb.id });

      const active = lb.priority >= 4;
      ctx.fillStyle = lb.isDoor
        ? (active ? '#682c19' : 'rgba(134, 58, 34, 0.92)')
        : (active ? '#2b1d14' : mood.labelBg);
      ctx.beginPath();
      ctx.roundRect(x, y, textW, 25, 11);
      ctx.fill();
      ctx.strokeStyle = active ? '#f2b844' : (lb.isDoor ? '#f5d29c' : 'rgba(50, 35, 26, 0.22)');
      ctx.lineWidth = 1.15;
      ctx.stroke();

      ctx.fillStyle = (active || lb.isDoor) ? '#fff9ee' : mood.labelInk;
      ctx.fillText(lb.text, x + textW / 2, y + 16.5);
    }
    ctx.restore();
    state.labelTargets = placed;
  }

  function render(state, houseData, lang) {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const mood = MOODS[state.mood] || MOODS.sunlit;

    // 1. Warm cotton-paper backdrop + subtle vignette
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, mood.bgTop);
    bg.addColorStop(1, mood.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    if (state.mood === 'lamp') {
      ctx.fillStyle = 'rgba(255, 244, 214, 0.28)';
      for (let i = 0; i < 32; i++) {
        const sx = ((i * 137) % 100) * 0.01 * w;
        const sy = ((i * 71) % 62) * 0.01 * h;
        ctx.beginPath();
        ctx.arc(sx, sy, (i % 2) ? 1.4 : 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const cam = computeCamera(state, w, h);
    state.hitTargets = [];
    state.labels = [];

    if (state.room === 'overview') {
      drawOverviewBridges(cam, mood);
    }

    const visibleRooms = state.room === 'overview'
      ? houseData.rooms
      : houseData.rooms.filter((r) => r.id === state.room);

    // Preload Study sprite atlas so Tuanzi's illustrated sprites are always ready in every room
    const studySpec = state.roomModules?.study?.spec;
    const studyAtlas = studySpec ? ensureImage(studySpec.atlasUrl, false) : null;

    for (const roomMeta of visibleRooms) {
      const mod = state.roomModules?.[roomMeta.id];
      const spec = mod?.spec;
      const off = getRoomOffset(roomMeta.id);

      if (spec) {
        const bgCanvas = ensureImage(spec.bgUrl, true);
        const atlasImg = ensureImage(spec.atlasUrl, false);
        const centerS = cam.worldToScreen(off.ox, off.oy, 0.35);
        const rw = spec.width * cam.scale;
        const rh = spec.height * cam.scale;

        if (bgCanvas) {
          ctx.drawImage(bgCanvas, centerS.x - rw * 0.5, centerS.y - rh * 0.5, rw, rh);
        }

        // Window weather (Rainy streaks, Dusk sunset, Lamp starry night)
        drawWindowWeatherOverlay(spec, off, cam, state);

        // Ambient living sprites (sleeping ginger cat, floor books, sparrow, etc.)
        drawAmbientSprites(spec, atlasImg, cam, state);

        // Depth-sorted interactive container sprites (closed -> open transformations!)
        const roomEntries = [
          ...houseData.objects.filter((o) => o.room === roomMeta.id).map((entry) => ({ entry, isSecret: false })),
          ...houseData.secrets.filter((s) => s.room === roomMeta.id).map((entry) => ({ entry, isSecret: true })),
        ].sort((a, b) => {
          const da = spec.placements?.[a.entry.id]?.depth ?? 0.5;
          const db = spec.placements?.[b.entry.id]?.depth ?? 0.5;
          return da - db;
        });

        for (const { entry, isSecret } of roomEntries) {
          drawInteractiveProp(spec, atlasImg, entry, isSecret, cam, state, mood, lang);
        }

        // Foreground room micro-animations (live ticking clock + pendulum, tea steam, goldfish, Ferris wheel)
        if (spec.drawForegroundDetails) {
          ctx.save();
          ctx.translate(centerS.x - rw * 0.5, centerS.y - rh * 0.5);
          ctx.scale(cam.scale, cam.scale);
          spec.drawForegroundDetails(ctx, state, mood);
          ctx.restore();
        }

        // Atmospheric mood wash & warm volumetric lamp pools
        if (mood.tintColor && bgCanvas) {
          ctx.save();
          ctx.globalCompositeOperation = state.mood === 'lamp' ? 'multiply' : 'source-over';
          ctx.fillStyle = mood.tintColor;
          ctx.beginPath();
          ctx.ellipse(centerS.x, centerS.y + 18 * cam.scale, rw * 0.45, rh * 0.44, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (mood.lampGlow > 0.25 && spec.lampPools?.length) {
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          for (const lp of spec.lampPools) {
            const wpt = cam.roomToWorld(spec.id, lp.x, lp.y);
            const sp = cam.worldToScreen(wpt.wx, wpt.wy, 0.55);
            drawRadialPool(ctx, sp.x, sp.y, lp.r * cam.scale, lp.color, mood.lampGlow * 0.52 * (lp.weight ?? 1));
          }
          ctx.restore();
        }

        drawDoorHotspots(spec, roomMeta, cam, state, lang);
      }

      // Overview whole-room click hotspot & badge
      if (state.room === 'overview') {
        const sp = cam.worldToScreen(off.ox, off.oy - 140, 0.4);
        const hitCenter = cam.worldToScreen(off.ox, off.oy, 0.4);
        const id = `room:${roomMeta.id}`;
        state.hitTargets.push({
          id,
          kind: 'room',
          toRoom: roomMeta.id,
          x: hitCenter.x,
          y: hitCenter.y,
          r: Math.max(70, 340 * cam.scale),
          depth: 0.5,
        });
        state.labels.push({
          id,
          text: `${roomMeta.badge[lang]} →`,
          x: sp.x,
          y: sp.y,
          priority: state.hoveredId === id ? 5 : 3,
          isDoor: true,
        });
      }
    }

    // Wandering illustrated Tuanzi mascot
    drawTuanziMascot(studySpec, studyAtlas, cam, state);

    // Discovery ink-star particles
    if (state.particles?.length) {
      ctx.save();
      for (const pt of state.particles) {
        const alpha = Math.max(0, pt.life / pt.maxLife);
        ctx.globalAlpha = alpha;
        drawInkStar(ctx, pt.x, pt.y, pt.size * alpha + 1.5, pt.color);
      }
      ctx.restore();
    }

    // Subtle outer vignette
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.30, w * 0.5, h * 0.5, Math.max(w, h) * 0.74);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, state.mood === 'lamp' ? 'rgba(6, 10, 18, 0.46)' : 'rgba(64, 42, 22, 0.13)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    // Soft crossfade veil on room switch
    if (state.roomTransition > 0.01) {
      ctx.fillStyle = `rgba(244, 234, 214, ${(state.roomTransition * 0.28).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }

    drawLabels(w, h, state, mood);
  }

  return { resize, render };
}
