// Modular 2.5D Hand-Illustrated Storybook Isometric Diorama renderer for /lab/house/
// Lazy-loads room prop modules (Study, Sports, Fun) on demand via dynamic import().
import {
  getRoomOffset, createPaperGrainPattern, tint, poly, drawBox,
  drawContactAO, drawGlow, drawSparkle,
} from './house-draw-utils.js';

export { getRoomOffset };

const MOODS = {
  sunlit: {
    bgTop: '#f4e9d3',
    bgBot: '#dec9a5',
    winSky: '#8bc0d2',
    winSkyBot: '#cde4e8',
    winAccent: '#f9dc8e',
    wallTop: '#e2cfb0',
    lampGlow: 0.16,
    ambientDark: 0,
    ink: '#312118',
    labelBg: 'rgba(255, 250, 241, 0.96)',
    labelInk: '#241a14',
  },
  dusk: {
    bgTop: '#efd3b8',
    bgBot: '#d39f86',
    winSky: '#d98566',
    winSkyBot: '#f5c798',
    winAccent: '#ffe29a',
    wallTop: '#d7b59a',
    lampGlow: 0.52,
    ambientDark: 0.1,
    ink: '#2d1c15',
    labelBg: 'rgba(255, 247, 236, 0.96)',
    labelInk: '#241812',
  },
  rainy: {
    bgTop: '#d4dee0',
    bgBot: '#b6c3c8',
    winSky: '#526e7d',
    winSkyBot: '#7d98a6',
    winAccent: '#a5beca',
    wallTop: '#cec7b6',
    lampGlow: 0.56,
    ambientDark: 0.09,
    ink: '#281f19',
    labelBg: 'rgba(252, 249, 244, 0.96)',
    labelInk: '#1e1915',
  },
  lamp: {
    bgTop: '#1a2132',
    bgBot: '#272e43',
    winSky: '#131d33',
    winSkyBot: '#23314d',
    winAccent: '#f8df9b',
    wallTop: '#a79070',
    lampGlow: 0.92,
    ambientDark: 0.29,
    ink: '#221710',
    labelBg: 'rgba(29, 23, 19, 0.95)',
    labelInk: '#fff7e8',
  },
};

const ROOM_PALETTES = {
  study: {
    floorA: '#d9ae77',
    floorB: '#d1a46b',
    floorSide: '#a27444',
    floorRight: '#895e34',
    wallFrontTop: '#faf2e1',
    wallFrontBot: '#eee0c5',
    wallSideTop: '#efe2cb',
    wallSideBot: '#dfcfb2',
  },
  sports: {
    floorA: '#d2ab7e',
    floorB: '#c8a071',
    floorSide: '#96714b',
    floorRight: '#7d5c3a',
    wallFrontTop: '#f3f5ec',
    wallFrontBot: '#e3e8da',
    wallSideTop: '#e6ecde',
    wallSideBot: '#d4dccb',
  },
  fun: {
    floorA: '#e4c393',
    floorB: '#dab684',
    floorSide: '#ad8758',
    floorRight: '#926e43',
    wallFrontTop: '#fdf3ea',
    wallFrontBot: '#f3dfd1',
    wallSideTop: '#f5e4d9',
    wallSideBot: '#e7cfc1',
  },
};

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function createHouseRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const paperGrain = createPaperGrainPattern(ctx);

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(320, Math.round(rect.width * dpr));
    canvas.height = Math.max(260, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function makeProjector(state, w, h) {
    const portrait = w < h * 0.82;
    const baseAngle = Math.PI * 0.25 + state.yaw;
    const ca = Math.cos(baseAngle);
    const sa = Math.sin(baseAngle);
    const cp = Math.cos(state.pitch);
    const sp = Math.sin(state.pitch);
    const isOverview = state.room === 'overview';
    const baseSpan = isOverview ? (portrait ? 940 : 1140) : (portrait ? 425 : 475);
    const scaleBase = Math.min(w / baseSpan, h / (isOverview ? 765 : 460)) * state.zoom;
    const cx = w * 0.5 - (w > 780 ? state.panelShift * Math.min(210, w * 0.21) : 0);
    const cy = h * (portrait ? 0.545 : 0.57) - (w <= 780 ? state.panelShift * h * 0.14 : 0);

    return function project(wx, wy, wz) {
      const dx = wx - state.focusX;
      const dz = wz - state.focusZ;
      const rx = dx * ca - dz * sa;
      const rz = dx * sa + dz * ca;
      const sy = wy * cp - rz * sp;
      const depth = rz * cp + wy * sp;
      return { x: cx + rx * scaleBase, y: cy - sy * scaleBase, s: scaleBase, depth };
    };
  }

  function drawRoomShell(proj, roomId, state, mood) {
    const { ox, oz } = getRoomOffset(roomId);
    const pal = ROOM_PALETTES[roomId];
    const d = mood.ambientDark;
    const ink = mood.ink;

    // Grounded double architectural shadow
    poly(ctx, [proj(ox - 190, -20, oz - 168), proj(ox + 190, -20, oz - 168), proj(ox + 190, -20, oz + 172), proj(ox - 190, -20, oz + 172)],
      'rgba(34, 22, 14, 0.11)', null, 0);
    poly(ctx, [proj(ox - 178, -17, oz - 164), proj(ox + 180, -17, oz - 164), proj(ox + 180, -17, oz + 166), proj(ox - 178, -17, oz + 166)],
      'rgba(34, 22, 14, 0.16)', null, 0);

    // Floor slab + alternating wood planks + staggered plank joints & subtle knots
    drawBox(ctx, proj, ox - 172, -16, oz - 162, 344, 16, 324,
      tint(pal.floorA, d), tint(pal.floorSide, d), tint(pal.floorRight, d), ink, 1.4);

    for (let i = 0; i < 12; i++) {
      const px = ox - 172 + i * 28.6;
      if (i % 2 === 1) {
        poly(ctx, [proj(px, 0.2, oz - 161), proj(px + 28.6, 0.2, oz - 161), proj(px + 28.6, 0.2, oz + 161), proj(px, 0.2, oz + 161)],
          tint(pal.floorB, d), null, 0);
      }
      ctx.strokeStyle = 'rgba(72, 46, 24, 0.2)'; ctx.lineWidth = 0.9;
      const a = proj(px, 0.4, oz - 161), b = proj(px, 0.4, oz + 161);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      const seamZ = oz - 110 + ((i * 67) % 210);
      const s1 = proj(px, 0.4, seamZ), s2 = proj(px + 28.6, 0.4, seamZ);
      ctx.beginPath(); ctx.moveTo(s1.x, s1.y); ctx.lineTo(s2.x, s2.y); ctx.stroke();
    }

    // Back wall & Left wall with vertical lighting gradient
    const backWallPts = [proj(ox - 172, 0, oz - 162), proj(ox + 172, 0, oz - 162), proj(ox + 172, 188, oz - 162), proj(ox - 172, 188, oz - 162)];
    const bwGrad = ctx.createLinearGradient(backWallPts[2].x, backWallPts[2].y, backWallPts[0].x, backWallPts[0].y);
    bwGrad.addColorStop(0, tint(pal.wallFrontTop, d));
    bwGrad.addColorStop(1, tint(pal.wallFrontBot, d));
    drawBox(ctx, proj, ox - 172, 0, oz - 174, 344, 188, 12,
      tint(mood.wallTop, d * 0.4), bwGrad, tint(pal.wallSideBot, d), ink, 1.35);

    const sideWallPts = [proj(ox - 172, 0, oz - 162), proj(ox - 172, 0, oz + 162), proj(ox - 172, 188, oz + 162), proj(ox - 172, 188, oz - 162)];
    const swGrad = ctx.createLinearGradient(sideWallPts[3].x, sideWallPts[3].y, sideWallPts[1].x, sideWallPts[1].y);
    swGrad.addColorStop(0, tint(pal.wallSideTop, d));
    swGrad.addColorStop(1, tint(pal.wallSideBot, d));
    drawBox(ctx, proj, ox - 184, 0, oz - 174, 12, 188, 336,
      tint(mood.wallTop, d * 0.4), tint(pal.wallSideBot, d), swGrad, ink, 1.35);

    // Soft corner & floor-wall Ambient Occlusion strips
    poly(ctx, [proj(ox - 172, 0, oz - 161.5), proj(ox - 154, 0, oz - 161.5), proj(ox - 154, 188, oz - 161.5), proj(ox - 172, 188, oz - 161.5)],
      'rgba(48, 32, 20, 0.08)', null, 0);
    poly(ctx, [proj(ox - 171.5, 0, oz - 161.5), proj(ox - 171.5, 0, oz - 144), proj(ox - 171.5, 188, oz - 144), proj(ox - 171.5, 188, oz - 161.5)],
      'rgba(48, 32, 20, 0.07)', null, 0);
    poly(ctx, [proj(ox - 171, 0.5, oz - 161), proj(ox + 172, 0.5, oz - 161), proj(ox + 172, 0.5, oz - 145), proj(ox - 171, 0.5, oz - 145)],
      'rgba(42, 28, 16, 0.14)', null, 0);
    poly(ctx, [proj(ox - 171, 0.5, oz - 161), proj(ox - 155, 0.5, oz - 161), proj(ox - 155, 0.5, oz + 161), proj(ox - 171, 0.5, oz + 161)],
      'rgba(42, 28, 16, 0.12)', null, 0);

    // Baseboard trim
    poly(ctx, [proj(ox - 172, 0, oz - 161), proj(ox + 172, 0, oz - 161), proj(ox + 172, 10, oz - 161), proj(ox - 172, 10, oz - 161)],
      tint('#a97c4e', d), ink, 0.85);
    poly(ctx, [proj(ox - 171, 0, oz - 161), proj(ox - 171, 0, oz + 162), proj(ox - 171, 10, oz + 162), proj(ox - 171, 10, oz - 161)],
      tint('#956c42', d), ink, 0.85);

    // Delegate the 40+ bespoke room props to the lazy-loaded room module!
    const mod = state.roomModules?.[roomId];
    if (mod?.drawRoom) {
      mod.drawRoom(ctx, proj, ox, oz, state, mood, d, ink);
    }
  }

  function drawDoorways(proj, roomId, roomMeta, state, mood, lang) {
    if (state.room !== 'overview' && state.room !== roomId) return;
    const { ox, oz } = getRoomOffset(roomId);
    const ink = mood.ink;
    const d = mood.ambientDark;

    for (const door of roomMeta.doors) {
      let wx, wy, wz, pts;
      if (door.side === 'right') {
        wx = ox + 150; wy = 48; wz = oz - 160;
        pts = [proj(ox + 134, 0, oz - 160), proj(ox + 166, 0, oz - 160), proj(ox + 166, 98, oz - 160), proj(ox + 134, 98, oz - 160)];
      } else if (door.side === 'left') {
        wx = ox - 170; wy = 48; wz = oz - 140;
        pts = [proj(ox - 170, 0, oz - 154), proj(ox - 170, 0, oz - 122), proj(ox - 170, 98, oz - 122), proj(ox - 170, 98, oz - 154)];
      } else {
        wx = ox + 2; wy = 4; wz = oz + 144;
        pts = [proj(ox - 34, 2, oz + 128), proj(ox + 38, 2, oz + 128), proj(ox + 38, 2, oz + 158), proj(ox - 34, 2, oz + 158)];
      }

      const id = `door:${roomId}:${door.to}`;
      const isHovered = state.hoveredId === id;
      const center = proj(wx, wy, wz);
      const fillCol = door.side === 'front'
        ? (isHovered ? '#f0b649' : tint('#e2be80', d))
        : (isHovered ? '#f0b649' : tint('#6b472d', d));
      poly(ctx, pts, fillCol, isHovered ? '#ffffff' : ink, isHovered ? 2.2 : 1.4);

      if (door.side !== 'front') {
        const glowP = proj(wx, wy + 8, wz);
        drawGlow(ctx, glowP.x, glowP.y, Math.max(18, 38 * glowP.s), 'rgba(255,216,130,ALPHA)', isHovered ? 0.72 : 0.3);
        ctx.fillStyle = '#e5b852';
        ctx.beginPath(); ctx.arc(center.x + 5 * center.s, center.y + 4 * center.s, Math.max(2, 3 * center.s), 0, Math.PI * 2); ctx.fill();
      }

      if (state.room === roomId) {
        state.hitTargets.push({
          id,
          kind: 'door',
          toRoom: door.to,
          x: center.x,
          y: center.y,
          r: Math.max(26, 30 * center.s),
          depth: center.depth - 10,
        });
        state.labels.push({
          id,
          text: door.label[lang],
          x: center.x,
          y: center.y - (door.side === 'front' ? 14 : 38 * center.s),
          priority: isHovered ? 4 : 1,
          isDoor: true,
        });
      }
    }
  }

  function drawItemObject(proj, entry, isSecret, state, mood, lang) {
    const { ox, oz } = getRoomOffset(entry.room);
    const wx = ox + entry.x;
    const wy = entry.y;
    const wz = oz + entry.z;
    const isHovered = state.hoveredId === entry.id;
    const isSelected = state.selectedId === entry.id;
    const isHinted = state.hintedId === entry.id;
    const isDiscovered = state.discovered.has(entry.id);
    const rawOpen = state.openAnim[entry.id] ?? (isDiscovered ? 1 : 0);
    const open = rawOpen >= 1 ? 1 : (rawOpen <= 0 ? 0 : easeOutBack(rawOpen));
    const isActiveRoom = state.room === entry.room;

    const wobbleY = (!state.reducedMotion && isHovered) ? (2.2 + Math.sin(state.t * 10) * 1.4) : 0;
    const p = proj(wx, wy + wobbleY, wz);
    const s = p.s;
    const ink = mood.ink;
    const d = mood.ambientDark;

    ctx.save();

    if (isHovered || isHinted) {
      const pulse = state.reducedMotion ? 1.15 : 1.06 + 0.14 * Math.sin(state.t * 5.5);
      drawGlow(ctx, p.x, p.y - 8 * s, Math.max(26, 38 * s * pulse), 'rgba(255, 210, 110, ALPHA)', isHinted ? 0.65 : 0.45);
    }

    const stroke = isHovered ? '#e59a28' : (isHinted ? '#f2b84b' : ink);
    const lw = isHovered ? 1.95 : 1.15;
    const wyW = wy + wobbleY;

    switch (entry.kind) {
      case 'monitor': {
        drawBox(ctx, proj, wx - 28, wyW + 4, wz - 5, 56, 38, 7, '#434f56', '#2c353b', '#364148', stroke, lw);
        drawBox(ctx, proj, wx - 8, wyW, wz - 4, 16, 4, 10, '#364148', '#242c31', '#2c353b', ink, 0.9);
        const scrPts = [proj(wx - 24, wyW + 9, wz + 2.5), proj(wx + 24, wyW + 9, wz + 2.5), proj(wx + 24, wyW + 38, wz + 2.5), proj(wx - 24, wyW + 38, wz + 2.5)];
        if (open > 0.15) {
          poly(ctx, scrPts, '#e9f6f2', ink, 0.9);
          poly(ctx, [proj(wx - 20, wyW + 16, wz + 3), proj(wx - 2, wyW + 16, wz + 3), proj(wx - 2, wyW + 33, wz + 3), proj(wx - 20, wyW + 33, wz + 3)], '#f2c179', null);
          poly(ctx, [proj(wx + 2, wyW + 16, wz + 3), proj(wx + 20, wyW + 16, wz + 3), proj(wx + 20, wyW + 33, wz + 3), proj(wx + 2, wyW + 33, wz + 3)], '#8dc2cb', null);
          drawGlow(ctx, p.x, p.y - 20 * s, 42 * s, 'rgba(182,238,228,ALPHA)', (0.26 + mood.lampGlow * 0.45) * Math.min(1, open));
        } else {
          poly(ctx, scrPts, '#1e272c', ink, 0.9);
          const led = proj(wx + 20, wyW + 7, wz + 2.8);
          ctx.fillStyle = '#f2b84b';
          ctx.beginPath(); ctx.arc(led.x, led.y, Math.max(1.8, 2.4 * s), 0, Math.PI * 2); ctx.fill();
        }
        // Little handwritten yellow sticky note stuck on monitor corner!
        const sn = proj(wx + 22, wyW + 13, wz + 3.2);
        ctx.fillStyle = '#ffe27a';
        ctx.fillRect(sn.x - 4 * s, sn.y - 4 * s, 8 * s, 8 * s);
        ctx.strokeStyle = ink; ctx.lineWidth = 0.7; ctx.strokeRect(sn.x - 4 * s, sn.y - 4 * s, 8 * s, 8 * s);
        break;
      }
      case 'eink': {
        if (open > 0.2) {
          drawBox(ctx, proj, wx - 24, wyW, wz - 16, 22, 3.2, 32, '#8b6f56', '#6b533e', '#7b6149', stroke, lw);
          drawBox(ctx, proj, wx - 2, wyW, wz - 16, 24, 4, 32, '#f9f6ec', '#dcd5c3', '#c8c0ac', stroke, lw);
          poly(ctx, [proj(wx + 2, wyW + 4.4, wz - 6), proj(wx + 18, wyW + 4.4, wz - 6), proj(wx + 18, wyW + 4.4, wz - 1), proj(wx + 2, wyW + 4.4, wz - 1)], '#f4cd6b', null);
        } else {
          drawBox(ctx, proj, wx - 14, wyW, wz - 16, 28, 5, 34, '#9a7e63', '#735b45', '#856b53', stroke, lw);
          poly(ctx, [proj(wx - 14, wyW + 5.2, wz - 2), proj(wx + 14, wyW + 5.2, wz - 2), proj(wx + 14, wyW + 5.2, wz + 3), proj(wx - 14, wyW + 5.2, wz + 3)], '#d9a441', null);
        }
        // Red silk bookmark ribbon sticking out of bottom edge!
        const bm = proj(wx, wyW + 3, wz + 18);
        ctx.strokeStyle = '#c83e2b'; ctx.lineWidth = Math.max(1.8, 2.4 * s);
        ctx.beginPath(); ctx.moveTo(bm.x, bm.y); ctx.lineTo(bm.x + 5 * s, bm.y + 9 * s); ctx.stroke();
        break;
      }
      case 'morning-box': {
        drawBox(ctx, proj, wx - 17, wyW, wz - 14, 34, 11, 28, '#c69a68', '#986f42', '#ae8252', stroke, lw);
        if (open > 0.15) {
          const lift = Math.min(1, open) * 10;
          drawBox(ctx, proj, wx - 13, wyW + 6 + lift * 0.45, wz - 10, 26, 5, 20, '#f7efda', '#dcd0b4', '#c9bc9e', ink, 0.9);
          drawBox(ctx, proj, wx - 17, wyW + 11 + lift * 0.8, wz - 16, 34, 3, 14, '#d3aa79', '#a57c4e', '#ba8f5f', stroke, lw);
        } else {
          poly(ctx, [proj(wx - 2, wyW + 11.4, wz - 14), proj(wx + 2, wyW + 11.4, wz - 14), proj(wx + 2, wyW + 11.4, wz + 14), proj(wx - 2, wyW + 11.4, wz + 14)], '#f4ebd6', null);
          poly(ctx, [proj(wx - 17, wyW + 11.4, wz - 2), proj(wx + 17, wyW + 11.4, wz - 2), proj(wx + 17, wyW + 11.4, wz + 2), proj(wx - 17, wyW + 11.4, wz + 2)], '#f4ebd6', null);
        }
        break;
      }
      case 'flashcard-box': {
        drawBox(ctx, proj, wx - 16, wyW, wz - 12, 32, 14, 24, '#b87d44', '#855529', '#9b6735', stroke, lw);
        if (open > 0.15) {
          const k = Math.min(1, open);
          drawBox(ctx, proj, wx - 13, wyW + 11 + k * 5, wz - 7, 26, 7, 3, '#e07a5f', '#c26046', '#c26046', ink, 0.7);
          drawBox(ctx, proj, wx - 13, wyW + 12 + k * 6, wz - 1, 26, 7, 3, '#f2cc8f', '#d4ae6f', '#d4ae6f', ink, 0.7);
          drawBox(ctx, proj, wx - 13, wyW + 11 + k * 5, wz + 5, 26, 7, 3, '#4e949e', '#3a767f', '#3a767f', ink, 0.7);
          drawBox(ctx, proj, wx - 16, wyW + 14 + k * 10, wz - 14, 32, 3, 12, '#c88c52', '#956436', '#ac7642', stroke, lw);
        } else {
          const cl = proj(wx, wyW + 11, wz + 12.5);
          ctx.fillStyle = '#e5b84b';
          ctx.beginPath(); ctx.arc(cl.x, cl.y, Math.max(2, 3 * s), 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'side-drawer':
      case 'desk-drawer': {
        const slide = Math.min(1, open) * 20;
        const baseY = entry.kind === 'desk-drawer' ? 28 : 16;
        const dzBase = entry.kind === 'desk-drawer' ? -68 : 48;
        const dw = entry.kind === 'desk-drawer' ? 34 : 38;
        drawBox(ctx, proj, wx - dw / 2, baseY, oz + dzBase + slide, dw, 14, 22, '#e8d5b3', '#9e6b3e', '#b37b4b', stroke, lw);
        if (open > 0.25) {
          drawBox(ctx, proj, wx - 10, baseY + 12, oz + dzBase + slide + 4, 20, 6, 12,
            entry.kind === 'desk-drawer' ? '#e5b242' : '#fffdf5', '#d9d0b8', '#c8be9f', ink, 0.8);
        }
        const knob = proj(wx, baseY + 7, oz + dzBase + slide + 23);
        ctx.fillStyle = '#e5b84b';
        ctx.beginPath(); ctx.arc(knob.x, knob.y, Math.max(2.5, 3.6 * s), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = ink; ctx.lineWidth = 0.9; ctx.stroke();
        break;
      }
      case 'laptop': {
        drawBox(ctx, proj, wx - 18, wyW, wz - 10, 36, 3.5, 24, '#cbd2d6', '#9aa3a8', '#aeb7bc', stroke, lw);
        if (open > 0.15) {
          const liftH = 24 * Math.min(1, open);
          drawBox(ctx, proj, wx - 18, wyW + 3, wz - 12, 36, liftH, 3, '#46545c', '#2a353b', '#35424a', stroke, lw);
          poly(ctx, [proj(wx - 15, wyW + 6, wz - 8.5), proj(wx + 15, wyW + 6, wz - 8.5), proj(wx + 15, wyW + 3 + liftH - 2, wz - 8.5), proj(wx - 15, wyW + 3 + liftH - 2, wz - 8.5)],
            '#18333a', null);
          drawGlow(ctx, p.x, p.y - 12 * s, 26 * s, 'rgba(134,230,214,ALPHA)', 0.25 * Math.min(1, open));
        } else {
          drawBox(ctx, proj, wx - 18, wyW + 3.5, wz - 10, 36, 2.5, 24, '#b8c1c6', '#8d979c', '#a0aab0', stroke, lw);
          // Cute tiny round dumpling sticker on closed laptop lid!
          const stk = proj(wx, wyW + 6.3, wz + 2);
          ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(stk.x, stk.y, 3.2 * s, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'pinboard': {
        poly(ctx, [proj(wx - 38, wyW - 22, wz), proj(wx + 38, wyW - 22, wz), proj(wx + 38, wyW + 24, wz), proj(wx - 38, wyW + 24, wz)],
          tint('#c9945f', d), stroke, lw + 0.4);
        const n1 = proj(wx - 22, wyW + 6, wz + 1), n2 = proj(wx + 2, wyW - 6, wz + 1), n3 = proj(wx + 22, wyW + 8, wz + 1);
        ctx.strokeStyle = open > 0.2 ? '#e03e2d' : '#a84738';
        ctx.lineWidth = Math.max(1.3, (open > 0.2 ? 2.2 : 1.3) * s);
        ctx.beginPath(); ctx.moveTo(n1.x, n1.y); ctx.lineTo(n2.x, n2.y); ctx.lineTo(n3.x, n3.y); ctx.stroke();
        for (const [pt, col] of [[n1, '#fde49c'], [n2, '#b9e2dc'], [n3, '#f7c5b8']]) {
          ctx.fillStyle = col;
          ctx.fillRect(pt.x - 6 * s, pt.y - 6 * s, 12 * s, 12 * s);
          ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.strokeRect(pt.x - 6 * s, pt.y - 6 * s, 12 * s, 12 * s);
          ctx.fillStyle = '#c43e2f'; ctx.beginPath(); ctx.arc(pt.x, pt.y - 4.5 * s, 1.5 * s, 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'envelope-survey': {
        if (open > 0.2) {
          drawBox(ctx, proj, wx - 22, wyW, wz - 12, 24, 14, 22, '#fffdf6', '#e4ddc8', '#d4ccb6', stroke, lw);
          drawBox(ctx, proj, wx + 8, wyW, wz - 10, 15, 4, 24, '#2a3c4f', '#1c2a38', '#223344', stroke, lw);
          poly(ctx, [proj(wx + 10, wyW + 4.4, wz - 8), proj(wx + 21, wyW + 4.4, wz - 8), proj(wx + 21, wyW + 4.4, wz + 11), proj(wx + 10, wyW + 4.4, wz + 11)], '#7cc6e8', null);
          drawGlow(ctx, p.x + 12 * s, p.y - 3 * s, 24 * s, 'rgba(124,198,232,ALPHA)', 0.35 + mood.lampGlow * 0.35);
        } else {
          drawBox(ctx, proj, wx - 18, wyW, wz - 13, 36, 5.5, 26, '#e6cfa8', '#c4ab82', '#d4bc94', stroke, lw);
          const sl = proj(wx, wyW + 6, wz);
          ctx.fillStyle = '#b93b2a';
          ctx.beginPath(); ctx.arc(sl.x, sl.y, Math.max(3.5, 5 * s), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.stroke();
        }
        break;
      }
      case 'clipboard-stamp': {
        drawBox(ctx, proj, wx - 12, wyW, wz - 14, 24, 4, 28, '#9d683d', '#754b29', '#885932', stroke, lw);
        if (open > 0.2) {
          poly(ctx, [proj(wx - 9, wyW + 4.4, wz - 10), proj(wx + 9, wyW + 4.4, wz - 10), proj(wx + 9, wyW + 4.4, wz + 11), proj(wx - 9, wyW + 4.4, wz + 11)], '#fffef9', null);
          drawBox(ctx, proj, wx + 13, wyW, wz - 4, 10, 12, 10, '#c43e2f', '#922b20', '#ab3528', stroke, lw);
        } else {
          drawBox(ctx, proj, wx - 11, wyW + 4, wz - 13, 22, 2.5, 26, '#e2c997', '#bda474', '#ceb585', ink, 0.9);
        }
        break;
      }
      case 'ledger-lens': {
        if (open > 0.2) {
          drawBox(ctx, proj, wx - 18, wyW, wz - 12, 34, 5, 22, '#f9f5e8', '#284538', '#315445', stroke, lw);
          ctx.strokeStyle = '#d9a441'; ctx.lineWidth = Math.max(1.8, 2.5 * s);
          ctx.beginPath(); ctx.arc(p.x + 6 * s, p.y - 9 * s, 6.5 * s, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(p.x + 10 * s, p.y - 4 * s); ctx.lineTo(p.x + 17 * s, p.y + 3 * s); ctx.stroke();
        } else {
          drawBox(ctx, proj, wx - 15, wyW, wz - 12, 28, 7, 22, '#3d6352', '#284538', '#315445', stroke, lw);
        }
        break;
      }
      case 'atlas-book': {
        const pull = Math.min(1, open) * 12;
        drawBox(ctx, proj, wx - 8 + pull, wyW, wz - 10, 18, 26, 18, '#2f6b78', '#204d57', '#275c68', stroke, lw);
        break;
      }
      case 'network-mobile': {
        const topP = proj(wx, wy + 34, wz);
        const speed = open > 0.2 ? 2.4 : 1.1;
        const swing = state.reducedMotion ? 0 : Math.sin(state.t * speed) * 6 * s;
        const nA = { x: p.x - 16 * s + swing, y: p.y + 4 * s };
        const nB = { x: p.x + 16 * s - swing * 0.6, y: p.y + 8 * s };
        const nC = { x: p.x + swing * 0.4, y: p.y - 8 * s };
        ctx.strokeStyle = '#c8973e'; ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(topP.x, topP.y); ctx.lineTo(nC.x, nC.y);
        ctx.moveTo(nC.x, nC.y); ctx.lineTo(nA.x, nA.y);
        ctx.moveTo(nC.x, nC.y); ctx.lineTo(nB.x, nB.y);
        ctx.moveTo(nA.x, nA.y); ctx.lineTo(nB.x, nB.y);
        ctx.stroke();
        for (const [pt, col, r] of [[nC, '#e07a5f', 6.5], [nA, '#2f6b78', 5], [nB, '#f2cc8f', 5.5]]) {
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(3.5, r * s), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = stroke; ctx.lineWidth = 1.1; ctx.stroke();
        }
        break;
      }
      case 'scroll-tube': {
        const unroll = Math.min(1, open) * 14;
        drawBox(ctx, proj, wx - 10 + unroll * 0.4, wyW, wz - 14, 16 + unroll, 10, 28, '#efe0be', '#c8b48c', '#d8c59e', stroke, lw);
        if (open < 0.2) {
          poly(ctx, [proj(wx - 10, wyW + 10.4, wz - 2), proj(wx + 6, wyW + 10.4, wz - 2), proj(wx + 6, wyW + 10.4, wz + 2), proj(wx - 10, wyW + 10.4, wz + 2)], '#b84832', null);
        }
        break;
      }
      case 'envelope-red': {
        drawBox(ctx, proj, wx - 15, wyW, wz - 11, 30, 3.8, 22, open > 0.2 ? '#fffaf0' : '#f1dec4', '#d8c3a5', '#c8b396', stroke, lw);
        if (open > 0.2) {
          ctx.strokeStyle = '#c63f2f'; ctx.lineWidth = Math.max(1.5, 2.2 * s);
          ctx.beginPath(); ctx.moveTo(p.x - 9 * s, p.y - 3 * s); ctx.lineTo(p.x + 9 * s, p.y - 9 * s); ctx.stroke();
        } else {
          poly(ctx, [proj(wx - 15, wyW + 4.1, wz - 2), proj(wx + 15, wyW + 4.1, wz - 2), proj(wx + 15, wyW + 4.1, wz + 2), proj(wx - 15, wyW + 4.1, wz + 2)], '#c43e2f', null);
        }
        break;
      }
      case 'envelope-scale': {
        drawBox(ctx, proj, wx - 14, wyW, wz - 12, 28, 4.5, 22, open > 0.2 ? '#fffaf0' : '#d8b788', '#b59264', '#c5a274', stroke, lw);
        const base = proj(wx, wyW + 5, wz);
        const top = proj(wx, wyW + 27, wz);
        const tilt = state.reducedMotion ? 0.1 : Math.sin(state.t * (open > 0.2 ? 2.4 : 1.1)) * 0.16;
        ctx.strokeStyle = '#c8953a'; ctx.lineWidth = Math.max(1.8, 2.3 * s);
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
        const lx = top.x - 15 * s, ly = top.y + tilt * 20 * s;
        const rx = top.x + 15 * s, ry = top.y - tilt * 20 * s;
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(rx, ry); ctx.stroke();
        ctx.fillStyle = '#e6ba5c';
        ctx.beginPath(); ctx.arc(lx, ly + 7 * s, 5 * s, 0, Math.PI); ctx.fill();
        ctx.beginPath(); ctx.arc(rx, ry + 7 * s, 5 * s, 0, Math.PI); ctx.fill();
        break;
      }
      case 'spiral-notebook': {
        if (open > 0.2) {
          drawBox(ctx, proj, wx - 18, wyW, wz - 11, 36, 4, 22, '#f9f7ee', '#d8d2bf', '#c7c0ab', stroke, lw);
          poly(ctx, [proj(wx - 16, wyW + 4.4, wz - 9), proj(wx + 16, wyW + 4.4, wz - 9), proj(wx + 16, wyW + 4.4, wz + 9), proj(wx - 16, wyW + 4.4, wz + 9)], '#e2edf0', null);
        } else {
          drawBox(ctx, proj, wx - 12, wyW, wz - 11, 24, 5, 22, '#4f6d7a', '#354c57', '#405b68', stroke, lw);
        }
        break;
      }
      case 'photo-album': {
        if (open > 0.2) {
          drawBox(ctx, proj, wx - 20, wyW, wz - 13, 40, 5, 26, '#7c3f32', '#572a20', '#693428', stroke, lw);
          poly(ctx, [proj(wx - 17, wyW + 5.4, wz - 10), proj(wx + 17, wyW + 5.4, wz - 10), proj(wx + 17, wyW + 5.4, wz + 10), proj(wx - 17, wyW + 5.4, wz + 10)], '#fffdf5', ink, 0.7);
          poly(ctx, [proj(wx + 2, wyW + 5.7, wz - 7), proj(wx + 14, wyW + 5.7, wz - 7), proj(wx + 14, wyW + 5.7, wz + 5), proj(wx + 2, wyW + 5.7, wz + 5)], '#6e9ab0', null);
        } else {
          drawBox(ctx, proj, wx - 15, wyW, wz - 12, 30, 8, 24, '#7c3f32', '#572a20', '#693428', stroke, lw);
          poly(ctx, [proj(wx - 8, wyW + 8.4, wz - 6), proj(wx + 8, wyW + 8.4, wz - 6), proj(wx + 8, wyW + 8.4, wz + 6), proj(wx - 8, wyW + 8.4, wz + 6)], '#e8c47a', null);
        }
        break;
      }
      case 'time-machine': {
        drawContactAO(ctx, proj, wx - 22, 0, wz - 22, 44, 44, 0.22);
        drawBox(ctx, proj, wx - 22, wyW - 40, wz - 22, 44, 78, 44, '#c9933e', '#8c6122', '#a8782e', stroke, lw + 0.2);
        const dial = proj(wx + 22, wyW + 6, wz);
        ctx.fillStyle = open > 0.2 ? '#162f38' : '#2a3336';
        ctx.beginPath(); ctx.arc(dial.x - 4 * s, dial.y, Math.max(8, 12.5 * s), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = open > 0.2 ? '#ffd978' : '#b8944a'; ctx.lineWidth = 2; ctx.stroke();
        const handAng = state.reducedMotion ? -0.6 : state.t * (open > 0.2 ? 3.2 : 0.7);
        ctx.beginPath();
        ctx.moveTo(dial.x - 4 * s, dial.y);
        ctx.lineTo(dial.x - 4 * s + Math.cos(handAng) * 8.5 * s, dial.y + Math.sin(handAng) * 8.5 * s);
        ctx.stroke();
        if (open > 0.2) drawGlow(ctx, dial.x - 4 * s, dial.y, 34 * s, 'rgba(255,208,96,ALPHA)', 0.55);
        break;
      }
      case 'secret-book': {
        const pull = 7 + Math.min(1, open) * 14;
        drawBox(ctx, proj, wx - 4 + pull, wyW - 4, wz - 6, 16, 26, 11, '#d93f2b', '#a32819', '#bc3322', stroke, lw + 0.3);
        if (open > 0.25) drawGlow(ctx, p.x + 6 * s, p.y, 26 * s, 'rgba(255,216,120,ALPHA)', 0.45);
        break;
      }
      case 'tea-mug': {
        // Cork coaster + half-drunk terracotta tea mug + dark amber tea + hanging tea-bag tag + rising steam!
        ctx.fillStyle = '#c49562';
        ctx.beginPath(); ctx.ellipse(p.x, p.y + 3 * s, 9.5 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c85a3a';
        ctx.beginPath(); ctx.roundRect(p.x - 7 * s, p.y - 11 * s, 14 * s, 13 * s, 3 * s); ctx.fill();
        ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
        // Half-drunk dark tea surface + tiny white paper tea-bag tag hanging off rim
        ctx.fillStyle = '#6c3a1d';
        ctx.beginPath(); ctx.ellipse(p.x, p.y - 8.5 * s, 5.2 * s, 2.2 * s, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fffaf0';
        ctx.fillRect(p.x + 6.5 * s, p.y - 6 * s, 3.8 * s, 4.5 * s);
        const drift = state.reducedMotion ? 0 : Math.sin(state.t * 2.5) * 3.5 * s;
        ctx.strokeStyle = open > 0.25 ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.68)';
        ctx.lineWidth = open > 0.25 ? 2 : 1.4;
        ctx.beginPath();
        ctx.moveTo(p.x - 2 * s, p.y - 14 * s);
        ctx.quadraticCurveTo(p.x + drift, p.y - 24 * s, p.x - 2 * s, p.y - 34 * s);
        ctx.stroke();
        break;
      }
      case 'locker-50':
      case 'locker-70': {
        const is50 = entry.kind === 'locker-50';
        const cTop = is50 ? '#3c7a89' : '#3d6b56';
        const cFront = is50 ? '#295763' : '#2a4d3d';
        const cRight = is50 ? '#326876' : '#335c49';
        drawContactAO(ctx, proj, wx - 22, 0, wz - 20, 44, 40, 0.22);
        drawBox(ctx, proj, wx - 22, wyW, wz - 20, 44, 92, 40, tint(cTop, d), tint(cFront, d), tint(cRight, d), stroke, lw + 0.15);
        // Aero triathlon helmet resting atop Locker #050!
        if (is50) {
          const hm = proj(wx, wyW + 96, wz);
          ctx.fillStyle = tint('#e6eef2', d);
          ctx.beginPath(); ctx.ellipse(hm.x, hm.y, 11 * s, 7 * s, -0.15, Math.PI, 0); ctx.closePath(); ctx.fill();
          ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke();
        }
        if (open > 0.15) {
          poly(ctx, [proj(wx - 17, wyW + 6, wz + 20.5), proj(wx + 17, wyW + 6, wz + 20.5), proj(wx + 17, wyW + 86, wz + 20.5), proj(wx - 17, wyW + 86, wz + 20.5)],
            '#1d282c', ink, 0.9);
          const itemP = proj(wx, wyW + 46, wz + 21);
          if (is50) {
            ctx.fillStyle = '#f8eed8';
            ctx.beginPath(); ctx.arc(itemP.x, itemP.y, Math.max(6, 10 * s), 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#e06c3c'; ctx.lineWidth = 2; ctx.stroke();
          } else {
            ctx.fillStyle = '#f0b84b';
            ctx.beginPath(); ctx.arc(itemP.x, itemP.y + 8 * s, Math.max(6, 9 * s), 0, Math.PI * 2); ctx.fill();
          }
          const swing = Math.min(1, open) * 28;
          poly(ctx, [
            proj(wx - 22, wyW + 4, wz + 20),
            proj(wx - 22 - swing * 0.4, wyW + 4, wz + 20 + swing),
            proj(wx - 22 - swing * 0.4, wyW + 88, wz + 20 + swing),
            proj(wx - 22, wyW + 88, wz + 20),
          ], tint(cTop, d), stroke, lw);
          drawGlow(ctx, itemP.x, itemP.y, 26 * s, 'rgba(255,220,130,ALPHA)', 0.42);
        } else {
          const numP = proj(wx, wyW + 66, wz + 21);
          ctx.fillStyle = '#f7ecd4';
          ctx.font = `700 ${Math.max(8, Math.round(10 * s))}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          ctx.fillText(is50 ? '050' : '070', numP.x, numP.y);
          const lockP = proj(wx + 12, wyW + 42, wz + 21);
          ctx.fillStyle = '#e5b84b';
          ctx.fillRect(lockP.x - 3 * s, lockP.y - 3 * s, 6 * s, 7 * s);
        }
        break;
      }
      case 'aid-station': {
        const jarP = proj(wx + 16, wyW + 6, wz - 2);
        ctx.fillStyle = 'rgba(232, 248, 245, 0.72)';
        ctx.beginPath(); ctx.roundRect(jarP.x - 9 * s, jarP.y - 16 * s, 18 * s, 20 * s, 4 * s); ctx.fill();
        ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
        ctx.fillStyle = '#f28c28';
        ctx.beginPath(); ctx.arc(jarP.x - 2 * s, jarP.y - 4 * s, 5 * s, 0, Math.PI * 2); ctx.arc(jarP.x + 4 * s, jarP.y - 8 * s, 4.5 * s, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#a87444';
        if (open > 0.25) ctx.fillRect(jarP.x + 12 * s, jarP.y - 2 * s, 10 * s, 5 * s);
        else ctx.fillRect(jarP.x - 7 * s, jarP.y - 20 * s, 14 * s, 5 * s);
        for (const [cx, cz] of [[-22, -4], [-8, 0]]) {
          const cp = proj(wx + cx, wyW + 2, wz + cz);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(cp.x, cp.y, Math.max(4.5, 6.2 * s), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke();
        }
        break;
      }
      case 'trail-map': {
        poly(ctx, [proj(wx - 68, wyW - 32, wz), proj(wx + 68, wyW - 32, wz), proj(wx + 68, wyW + 34, wz), proj(wx - 68, wyW + 34, wz)],
          tint('#efe4c6', d), tint('#6b4528', d), 3);
        const r1 = proj(wx - 48, wyW - 6, wz + 1), r2 = proj(wx - 16, wyW + 18, wz + 1), r3 = proj(wx + 12, wyW + 2, wz + 1), r4 = proj(wx + 46, wyW + 22, wz + 1);
        ctx.strokeStyle = open > 0.2 ? '#d9532f' : '#5f7f67';
        ctx.lineWidth = open > 0.2 ? 2.6 : 1.8;
        ctx.beginPath(); ctx.moveTo(r1.x, r1.y); ctx.lineTo(r2.x, r2.y); ctx.lineTo(r3.x, r3.y); ctx.lineTo(r4.x, r4.y); ctx.stroke();
        for (const pt of [r2, r3, r4]) {
          ctx.fillStyle = open > 0.2 ? '#ffd159' : '#e5a933';
          ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(3.5, 5.2 * s), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke();
        }
        break;
      }
      case 'retro-tv': {
        drawContactAO(ctx, proj, wx - 28, 0, wz - 22, 56, 44, 0.22);
        drawBox(ctx, proj, wx - 28, wyW, wz - 22, 56, 32, 44, tint('#b87e4c', d), tint('#885831', d), tint('#9c683d', d), ink, 1.25);
        drawBox(ctx, proj, wx - 24, wyW + 32, wz - 18, 48, 42, 36, '#7a4a2d', '#54301b', '#663c24', stroke, lw + 0.2);
        const antBase = proj(wx, wyW + 74, wz);
        const antL = proj(wx - 16, wyW + 96, wz - 6), antR = proj(wx + 16, wyW + 98, wz + 4);
        ctx.strokeStyle = '#3b4348'; ctx.lineWidth = Math.max(1.5, 2 * s);
        ctx.beginPath(); ctx.moveTo(antBase.x, antBase.y); ctx.lineTo(antL.x, antL.y); ctx.moveTo(antBase.x, antBase.y); ctx.lineTo(antR.x, antR.y); ctx.stroke();
        const scrPts = [proj(wx - 18, wyW + 38, wz + 18.6), proj(wx + 10, wyW + 38, wz + 18.6), proj(wx + 10, wyW + 68, wz + 18.6), proj(wx - 18, wyW + 68, wz + 18.6)];
        if (open > 0.15) {
          poly(ctx, scrPts, '#163c30', ink, 1.1);
          const sc = proj(wx - 4, wyW + 53, wz + 19);
          ctx.strokeStyle = '#74f7b2'; ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sc.x - 10 * s, sc.y - 4 * s); ctx.lineTo(sc.x + 10 * s, sc.y - 4 * s);
          ctx.moveTo(sc.x - 10 * s, sc.y + 3 * s); ctx.lineTo(sc.x + 6 * s, sc.y + 3 * s);
          ctx.stroke();
          drawGlow(ctx, sc.x, sc.y, 44 * s, 'rgba(116,247,178,ALPHA)', (0.42 + mood.lampGlow * 0.4) * Math.min(1, open));
        } else {
          poly(ctx, scrPts, '#222b2e', ink, 1.1);
          const gl1 = proj(wx - 14, wyW + 62, wz + 19), gl2 = proj(wx - 4, wyW + 50, wz + 19);
          ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(gl1.x, gl1.y); ctx.lineTo(gl2.x, gl2.y); ctx.stroke();
        }
        for (const dy of [58, 47]) {
          const dp = proj(wx + 17, wyW + dy, wz + 19);
          ctx.fillStyle = '#e5c687';
          ctx.beginPath(); ctx.arc(dp.x, dp.y, Math.max(2.2, 3.2 * s), 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'podcast-booth': {
        drawContactAO(ctx, proj, wx - 36, 0, wz - 22, 72, 44, 0.22);
        drawBox(ctx, proj, wx - 36, wyW - 54, wz - 22, 72, 46, 44, '#c48d5a', '#91623a', '#a67448', stroke, lw);
        drawBox(ctx, proj, wx - 22, wyW - 8, wz - 14, 44, 18, 22, '#3a4952', '#263238', '#303e46', stroke, lw);
        const rL = proj(wx - 10, wyW + 4, wz + 9), rR = proj(wx + 10, wyW + 4, wz + 9);
        const spin = (!state.reducedMotion && open > 0.2) ? state.t * 3.5 : 0;
        for (const rp of [rL, rR]) {
          ctx.fillStyle = '#f2cc8f';
          ctx.beginPath(); ctx.arc(rp.x, rp.y, Math.max(4, 6.5 * s), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke();
          ctx.beginPath(); ctx.moveTo(rp.x, rp.y); ctx.lineTo(rp.x + Math.cos(spin) * 5 * s, rp.y + Math.sin(spin) * 5 * s); ctx.stroke();
        }
        const mBase = proj(wx + 24, wyW - 8, wz), mHead = proj(wx + 14, wyW + 22, wz + 6);
        ctx.strokeStyle = '#24292c'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(mBase.x, mBase.y); ctx.lineTo(mHead.x, mHead.y); ctx.stroke();
        ctx.fillStyle = open > 0.2 ? '#e64935' : '#8a463a';
        ctx.beginPath(); ctx.arc(mHead.x, mHead.y, Math.max(4, 6 * s), 0, Math.PI * 2); ctx.fill();
        if (open > 0.2) drawGlow(ctx, mHead.x, mHead.y, 24 * s, 'rgba(240,95,75,ALPHA)', 0.45);
        break;
      }
      case 'glass-jar': {
        drawBox(ctx, proj, wx - 16, wyW - 2, wz - 16, 32, 7, 32, '#8b5e3c', '#634027', '#764d30', stroke, lw);
        ctx.fillStyle = 'rgba(205, 240, 234, 0.56)';
        ctx.beginPath(); ctx.roundRect(p.x - 13 * s, p.y - 30 * s, 26 * s, 26 * s, 7 * s); ctx.fill();
        ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
        if (open > 0.2) {
          ctx.fillStyle = '#a87444';
          ctx.fillRect(p.x + 15 * s, p.y - 8 * s, 9 * s, 6 * s);
          ctx.fillStyle = '#4c8f59';
          ctx.beginPath(); ctx.arc(p.x, p.y - 16 * s, Math.max(5, 8.5 * s), 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#f5c24c';
          ctx.beginPath(); ctx.arc(p.x, p.y - 25 * s, Math.max(3, 5 * s), 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillStyle = '#a87444';
          ctx.fillRect(p.x - 8 * s, p.y - 35 * s, 16 * s, 6 * s);
          ctx.strokeStyle = ink; ctx.lineWidth = 0.9; ctx.strokeRect(p.x - 8 * s, p.y - 35 * s, 16 * s, 6 * s);
          ctx.fillStyle = '#5a8a63';
          ctx.beginPath(); ctx.arc(p.x, p.y - 12 * s, Math.max(3.5, 5.5 * s), 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'hourglass': {
        const top = proj(wx, wyW + 18, wz), bot = proj(wx, wyW - 4, wz);
        ctx.fillStyle = open > 0.2 ? '#f7d882' : '#dfc27a';
        ctx.beginPath();
        ctx.moveTo(top.x - 8 * s, top.y); ctx.lineTo(top.x + 8 * s, top.y);
        ctx.lineTo(bot.x - 8 * s, bot.y); ctx.lineTo(bot.x + 8 * s, bot.y);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#b7822e'; ctx.lineWidth = 1.8; ctx.stroke();
        break;
      }
      case 'gashapon': {
        drawContactAO(ctx, proj, wx - 18, 0, wz - 18, 36, 36, 0.2);
        drawBox(ctx, proj, wx - 18, wyW - 44, wz - 18, 36, 46, 36, '#e07a5f', '#b2523a', '#c8644a', stroke, lw);
        const dome = proj(wx, wyW + 16, wz);
        ctx.fillStyle = 'rgba(235, 248, 250, 0.74)';
        ctx.beginPath(); ctx.arc(dome.x, dome.y, Math.max(12, 20 * s), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = stroke; ctx.lineWidth = 1.3; ctx.stroke();
        const caps = [[-6, 4, '#f2cc8f'], [6, 5, '#81b29a'], [0, -5, '#e07a5f'], [-7, -4, '#7aa7c7'], [7, -4, '#d98fb3']];
        for (const [cx, cy, col] of caps) {
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(dome.x + cx * s, dome.y + cy * s, Math.max(3, 5 * s), 0, Math.PI * 2); ctx.fill();
        }
        if (open > 0.2) {
          const drop = proj(wx, wyW - 34, wz + 22);
          ctx.fillStyle = '#ffd166';
          ctx.beginPath(); ctx.arc(drop.x, drop.y, Math.max(4, 6 * s), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.stroke();
        }
        break;
      }
      case 'poetry-board': {
        poly(ctx, [proj(wx, wyW - 26, wz - 42), proj(wx, wyW - 26, wz + 42), proj(wx, wyW + 28, wz + 42), proj(wx, wyW + 28, wz - 42)],
          tint('#d8eadf', d), stroke, lw + 0.5);
        const tiles = open > 0.2
          ? [[-14, -22, '#f5c784'], [-14, 4, '#f2a694'], [2, -16, '#9ec9d6'], [2, 12, '#e5b8d4'], [16, -6, '#b8dfb8']]
          : [[-12, -24, '#f5c784'], [6, -12, '#f2a694'], [-8, 12, '#9ec9d6'], [10, 22, '#e5b8d4']];
        for (const [ty, tz, col] of tiles) {
          const tp = proj(wx + 1, wyW + ty, wz + tz);
          ctx.fillStyle = col;
          ctx.fillRect(tp.x - 8 * s, tp.y - 3.5 * s, 16 * s, 7 * s);
          ctx.strokeStyle = ink; ctx.lineWidth = 0.7; ctx.strokeRect(tp.x - 8 * s, tp.y - 3.5 * s, 16 * s, 7 * s);
        }
        break;
      }
      default: {
        drawBox(ctx, proj, wx - 12, wyW, wz - 12, 24, 16, 24, '#e6c596', '#b88d58', '#cca26d', stroke, lw);
      }
    }

    if (isActiveRoom && (isHinted || (isSecret && !isDiscovered))) {
      const bob = state.reducedMotion ? 0 : Math.sin(state.t * 3.1 + entry.x) * 3 * s;
      drawSparkle(ctx, p.x + 12 * s, p.y - 22 * s + bob, Math.max(4, (isHinted ? 9.5 : 6) * s), '#f5b83d');
    }

    ctx.restore();

    if (isActiveRoom) {
      state.hitTargets.push({
        id: entry.id,
        kind: isSecret ? 'secret' : 'object',
        entry,
        x: p.x,
        y: p.y - 8 * s,
        r: Math.max(22, 25 * s),
        depth: p.depth,
      });

      if (isHovered || isSelected || isHinted) {
        const revealedName = isSecret ? entry.title[lang] : entry.short[lang];
        const hoverCue = isDiscovered
          ? `✓ ${revealedName}`
          : `${entry.verb ? entry.verb[lang] : (lang === 'zh' ? '点开看看' : 'Inspect')} · ?`;
        state.labels.push({
          id: entry.id,
          text: hoverCue,
          x: p.x,
          y: p.y - 34 * s,
          priority: isHovered ? 5 : (isHinted ? 4 : 3),
          isSecret,
          isDiscovered,
        });
      }
    }
  }

  function drawTuanzi(proj, state) {
    const hop = state.reducedMotion ? 0 : Math.abs(Math.sin(state.t * 4.5)) * (state.tuanziMoving ? 10 : 2.2);
    const p = proj(state.tuanziX, 12 + hop, state.tuanziZ);
    const s = Math.max(0.65, Math.min(1.3, p.s));

    let lookX = 0, lookY = 0;
    if (state.hoveredId) {
      const target = state.hitTargets.find((t) => t.id === state.hoveredId);
      if (target) {
        const dx = target.x - p.x;
        const dy = target.y - p.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        lookX = (dx / len) * 2.2;
        lookY = (dy / len) * 1.6;
      }
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);

    ctx.fillStyle = 'rgba(34, 24, 18, 0.22)';
    ctx.beginPath(); ctx.ellipse(0, 14 + hop * 0.4, 18, 7.5, 0, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, 0, 20, 17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#241b16'; ctx.lineWidth = 2.2; ctx.stroke();

    ctx.fillStyle = '#241b16'; ctx.strokeStyle = '#241b16';
    if (state.tuanziMood === 'happy') {
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(-6 + lookX * 0.5, -1 + lookY * 0.5, 3.5, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.arc(6 + lookX * 0.5, -1 + lookY * 0.5, 3.5, Math.PI, 0); ctx.stroke();
    } else if (state.tuanziMood === 'amazed') {
      ctx.beginPath();
      ctx.arc(-6 + lookX, -1 + lookY, 3, 0, Math.PI * 2);
      ctx.arc(6 + lookX, -1 + lookY, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 5, 2.5, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(-6 + lookX, -1 + lookY, 2.2, 3.4, 0, 0, Math.PI * 2);
      ctx.ellipse(6 + lookX, -1 + lookY, 2.2, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(232, 126, 110, 0.48)';
    ctx.beginPath();
    ctx.ellipse(-12, 4, 3.6, 2.1, 0, 0, Math.PI * 2);
    ctx.ellipse(12, 4, 3.6, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();

    if (state.tuanziRoom === 'sports') {
      ctx.strokeStyle = '#2f6b78'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-16, -9); ctx.quadraticCurveTo(0, -13, 16, -9); ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(0, -11, 4, 0, Math.PI * 2); ctx.fill();
    } else if (state.tuanziRoom === 'fun') {
      ctx.fillStyle = '#e07a5f';
      ctx.beginPath(); ctx.moveTo(-7, -14); ctx.lineTo(7, -14); ctx.lineTo(0, -28); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#241b16'; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(0, -29, 2.8, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.strokeStyle = '#9d6b38'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(-6, -1, 5.2, 0, Math.PI * 2);
      ctx.arc(6, -1, 5.2, 0, Math.PI * 2);
      ctx.moveTo(-1, -1); ctx.lineTo(1, -1);
      ctx.stroke();
    }

    if (state.hoveredId && !state.hoveredId.startsWith('door:') && !state.hoveredId.startsWith('room:')) {
      const sym = state.discovered.has(state.hoveredId) ? '✦' : '?';
      ctx.fillStyle = '#fffaf0';
      ctx.beginPath(); ctx.arc(20, -18, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8c3f26'; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.fillStyle = '#8c3f26';
      ctx.font = '700 11px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(sym, 20, -14);
    }

    ctx.restore();
  }

  function drawParticles(state) {
    if (!state.particles?.length) return;
    ctx.save();
    for (const pt of state.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      drawSparkle(ctx, pt.x, pt.y, pt.size * alpha + 1.5, pt.color);
    }
    ctx.restore();
  }

  function drawOverviewRoomBadges(proj, rooms, state, lang) {
    if (state.room !== 'overview') return;
    for (const r of rooms) {
      const { ox, oz } = getRoomOffset(r.id);
      const p = proj(ox, 118, oz - 10);
      const id = `room:${r.id}`;
      const isHovered = state.hoveredId === id;
      state.hitTargets.push({
        id,
        kind: 'room',
        toRoom: r.id,
        x: p.x,
        y: p.y + 38 * p.s,
        r: Math.max(58, 125 * p.s),
        depth: p.depth,
      });
      state.labels.push({
        id,
        text: r.badge[lang] + ' →',
        x: p.x,
        y: p.y,
        priority: isHovered ? 4 : 2,
        isDoor: true,
      });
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
      const textW = ctx.measureText(lb.text).width + 18;
      const x = Math.max(8, Math.min(w - textW - 8, lb.x - textW / 2));
      const y = Math.max(54, Math.min(h - 92, lb.y - 12));
      if (placed.some((r) => Math.abs(r.y - y) < 27 && r.x < x + textW + 4 && x < r.x + r.width + 4)) continue;
      placed.push({ x, y, width: textW, height: 24, id: lb.id });

      const active = lb.priority >= 3;
      ctx.fillStyle = lb.isDoor
        ? (active ? '#682c19' : 'rgba(140, 63, 38, 0.9)')
        : (active ? '#2c1e16' : mood.labelBg);
      ctx.beginPath(); ctx.roundRect(x, y, textW, 24, 10); ctx.fill();
      ctx.strokeStyle = active ? '#f5b83d' : (lb.isDoor ? '#f5d29c' : 'rgba(50,35,26,0.22)');
      ctx.lineWidth = 1.1; ctx.stroke();

      ctx.fillStyle = (active || lb.isDoor) ? '#fff9ee' : mood.labelInk;
      ctx.fillText(lb.text, x + textW / 2, y + 16);
    }
    ctx.restore();
    state.labelTargets = placed;
  }

  function render(state, houseData, lang) {
    const rect = canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    const mood = MOODS[state.mood] || MOODS.sunlit;

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, mood.bgTop);
    bg.addColorStop(1, mood.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.28, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, state.mood === 'lamp' ? 'rgba(6,10,18,0.42)' : 'rgba(68,46,24,0.12)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    if (state.mood === 'lamp') {
      ctx.fillStyle = 'rgba(255, 244, 214, 0.35)';
      for (let i = 0; i < 36; i++) {
        const sx = ((i * 137) % 100) * 0.01 * w;
        const sy = ((i * 71) % 60) * 0.01 * h;
        ctx.beginPath(); ctx.arc(sx, sy, (i % 2) ? 1.5 : 1, 0, Math.PI * 2); ctx.fill();
      }
    }

    const proj = makeProjector(state, w, h);
    state.hitTargets = [];
    state.labels = [];

    if (state.room === 'overview') {
      const bridge1 = [proj(-104, -4, -176), proj(104, -4, -176), proj(104, -4, -146), proj(-104, -4, -146)];
      const bridge2 = [proj(-24, -4, 14), proj(24, -4, 14), proj(24, -4, 140), proj(-24, -4, 140)];
      poly(ctx, bridge1, '#c8ab7c', mood.ink, 1.1);
      poly(ctx, bridge2, '#c8ab7c', mood.ink, 1.1);
    }

    const visibleRooms = state.room === 'overview'
      ? houseData.rooms
      : houseData.rooms.filter((r) => r.id === state.room);

    const sortedRooms = [...visibleRooms]
      .map((r) => {
        const { ox, oz } = getRoomOffset(r.id);
        return { r, depth: proj(ox, 0, oz).depth };
      })
      .sort((a, b) => a.depth - b.depth);

    for (const { r } of sortedRooms) {
      drawRoomShell(proj, r.id, state, mood);
      drawDoorways(proj, r.id, r, state, mood, lang);

      const roomItems = [
        ...houseData.objects.filter((o) => o.room === r.id).map((o) => ({ type: 'obj', entry: o })),
        ...houseData.secrets.filter((sec) => sec.room === r.id).map((sec) => ({ type: 'sec', entry: sec })),
      ];
      if (state.tuanziRoom === r.id) roomItems.push({ type: 'tuanzi' });

      const { ox, oz } = getRoomOffset(r.id);
      roomItems.sort((a, b) => {
        const da = a.type === 'tuanzi'
          ? proj(state.tuanziX, 12, state.tuanziZ).depth
          : proj(ox + a.entry.x, a.entry.y, oz + a.entry.z).depth;
        const db = b.type === 'tuanzi'
          ? proj(state.tuanziX, 12, state.tuanziZ).depth
          : proj(ox + b.entry.x, b.entry.y, oz + b.entry.z).depth;
        return da - db;
      });

      for (const item of roomItems) {
        if (item.type === 'tuanzi') drawTuanzi(proj, state);
        else drawItemObject(proj, item.entry, item.type === 'sec', state, mood, lang);
      }
    }

    // Subtle fine cotton-paper grain overlay for storybook cohesion
    if (paperGrain) {
      ctx.fillStyle = paperGrain;
      ctx.fillRect(0, 0, w, h);
    }

    drawParticles(state);
    drawOverviewRoomBadges(proj, houseData.rooms, state, lang);
    drawLabels(w, h, state, mood);

    if (state.roomTransition > 0.01 && !state.reducedMotion) {
      ctx.fillStyle = state.mood === 'lamp'
        ? `rgba(18, 24, 36, ${(state.roomTransition * 0.48).toFixed(2)})`
        : `rgba(244, 234, 214, ${(state.roomTransition * 0.45).toFixed(2)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  return { resize, render };
}
