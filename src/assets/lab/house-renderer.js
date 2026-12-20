// Release-grade 3D isometric cutaway diorama renderer for /lab/house/
// Style A: Warm Inked Woodcut Diorama with soft AO, lived-in clutter,
// openable physical containers, Tuanzi eye-tracking, and zero always-on object labels.

const ROOM_OFFSETS = {
  study: { ox: -275, oz: -160 },
  sports: { ox: 275, oz: -160 },
  fun: { ox: 0, oz: 300 },
};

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

export function getRoomOffset(roomId) {
  return ROOM_OFFSETS[roomId] || { ox: 0, oz: 0 };
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

export function createHouseRenderer(canvas) {
  const ctx = canvas.getContext('2d');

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

  function poly(pts, fill, stroke, lw = 1.3) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke && lw > 0) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  }

  function tintColor(hex, darkAmt) {
    if (!darkAmt || !hex || !hex.startsWith('#') || hex.length !== 7) return hex;
    const r = Math.round(parseInt(hex.slice(1, 3), 16) * (1 - darkAmt));
    const g = Math.round(parseInt(hex.slice(3, 5), 16) * (1 - darkAmt));
    const b = Math.round(parseInt(hex.slice(5, 7), 16) * (1 - darkAmt));
    return `rgb(${r},${g},${b})`;
  }

  function drawBox(proj, x, y, z, dx, dy, dz, cTop, cFrontZ, cRightX, ink, lw = 1.2) {
    const p100 = proj(x + dx, y, z);
    const p101 = proj(x + dx, y, z + dz);
    const p001 = proj(x, y, z + dz);
    const p010 = proj(x, y + dy, z);
    const p110 = proj(x + dx, y + dy, z);
    const p111 = proj(x + dx, y + dy, z + dz);
    const p011 = proj(x, y + dy, z + dz);
    poly([p001, p101, p111, p011], cFrontZ, ink, lw);
    poly([p100, p101, p111, p110], cRightX, ink, lw);
    poly([p010, p110, p111, p011], cTop, ink, lw);
  }

  function drawContactAO(proj, x, y, z, dx, dz, alpha = 0.2) {
    const pad = 4;
    poly([
      proj(x - pad, y + 0.4, z - pad),
      proj(x + dx + pad, y + 0.4, z - pad),
      proj(x + dx + pad, y + 0.4, z + dz + pad),
      proj(x - pad, y + 0.4, z + dz + pad),
    ], `rgba(38, 25, 16, ${alpha})`, null, 0);
  }

  function drawGlow(x, y, radius, color, alpha) {
    if (alpha <= 0.01 || radius <= 1) return;
    const g = ctx.createRadialGradient(x, y, 2, x, y, radius);
    g.addColorStop(0, color.replace('ALPHA', alpha.toFixed(2)));
    g.addColorStop(1, color.replace('ALPHA', '0'));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSparkle(x, y, r, color = '#f5b83d') {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.2, -r * 0.2, r, 0);
    ctx.quadraticCurveTo(r * 0.2, r * 0.2, 0, r);
    ctx.quadraticCurveTo(-r * 0.2, r * 0.2, -r, 0);
    ctx.quadraticCurveTo(-r * 0.2, -r * 0.2, 0, -r);
    ctx.fill();
    ctx.restore();
  }

  function drawRoomShell(proj, roomId, state, mood) {
    const { ox, oz } = getRoomOffset(roomId);
    const pal = ROOM_PALETTES[roomId];
    const d = mood.ambientDark;
    const ink = mood.ink;

    // Grounded architectural soft shadow beneath diorama slab
    ctx.save();
    const sh1 = [proj(ox - 190, -20, oz - 168), proj(ox + 190, -20, oz - 168), proj(ox + 190, -20, oz + 172), proj(ox - 190, -20, oz + 172)];
    poly(sh1, 'rgba(34, 22, 14, 0.11)', null, 0);
    const sh2 = [proj(ox - 178, -17, oz - 164), proj(ox + 180, -17, oz - 164), proj(ox + 180, -17, oz + 166), proj(ox - 178, -17, oz + 166)];
    poly(sh2, 'rgba(34, 22, 14, 0.16)', null, 0);
    ctx.restore();

    // Floor slab
    drawBox(
      proj, ox - 172, -16, oz - 162, 344, 16, 324,
      tintColor(pal.floorA, d),
      tintColor(pal.floorSide, d),
      tintColor(pal.floorRight, d),
      ink, 1.4
    );

    // Rich alternating hardwood planks + subtle staggered joints
    for (let i = 0; i < 12; i++) {
      const px = ox - 172 + i * 28.6;
      if (i % 2 === 1) {
        poly([
          proj(px, 0.2, oz - 161),
          proj(px + 28.6, 0.2, oz - 161),
          proj(px + 28.6, 0.2, oz + 161),
          proj(px, 0.2, oz + 161),
        ], tintColor(pal.floorB, d), null, 0);
      }
      ctx.strokeStyle = 'rgba(72, 46, 24, 0.2)';
      ctx.lineWidth = 0.9;
      const a = proj(px, 0.4, oz - 161), b = proj(px, 0.4, oz + 161);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      // Staggered plank cross-seam
      const seamZ = oz - 110 + ((i * 67) % 210);
      const s1 = proj(px, 0.4, seamZ), s2 = proj(px + 28.6, 0.4, seamZ);
      ctx.beginPath(); ctx.moveTo(s1.x, s1.y); ctx.lineTo(s2.x, s2.y); ctx.stroke();
    }

    // Back wall (z = -162) & Left wall (x = -172) with warm vertical shading gradients
    const backWallPts = [proj(ox - 172, 0, oz - 162), proj(ox + 172, 0, oz - 162), proj(ox + 172, 188, oz - 162), proj(ox - 172, 188, oz - 162)];
    const bwGrad = ctx.createLinearGradient(backWallPts[2].x, backWallPts[2].y, backWallPts[0].x, backWallPts[0].y);
    bwGrad.addColorStop(0, tintColor(pal.wallFrontTop, d));
    bwGrad.addColorStop(1, tintColor(pal.wallFrontBot, d));
    drawBox(proj, ox - 172, 0, oz - 174, 344, 188, 12,
      tintColor(mood.wallTop, d * 0.4), bwGrad, tintColor(pal.wallSideBot, d), ink, 1.35);

    const sideWallPts = [proj(ox - 172, 0, oz - 162), proj(ox - 172, 0, oz + 162), proj(ox - 172, 188, oz + 162), proj(ox - 172, 188, oz - 162)];
    const swGrad = ctx.createLinearGradient(sideWallPts[3].x, sideWallPts[3].y, sideWallPts[1].x, sideWallPts[1].y);
    swGrad.addColorStop(0, tintColor(pal.wallSideTop, d));
    swGrad.addColorStop(1, tintColor(pal.wallSideBot, d));
    drawBox(proj, ox - 184, 0, oz - 174, 12, 188, 336,
      tintColor(mood.wallTop, d * 0.4), tintColor(pal.wallSideBot, d), swGrad, ink, 1.35);

    // Soft Ambient Occlusion strips along wall corner & floor-wall seams
    poly([proj(ox - 172, 0, oz - 161.5), proj(ox - 154, 0, oz - 161.5), proj(ox - 154, 188, oz - 161.5), proj(ox - 172, 188, oz - 161.5)],
      'rgba(48, 32, 20, 0.08)', null, 0);
    poly([proj(ox - 171.5, 0, oz - 161.5), proj(ox - 171.5, 0, oz - 144), proj(ox - 171.5, 188, oz - 144), proj(ox - 171.5, 188, oz - 161.5)],
      'rgba(48, 32, 20, 0.07)', null, 0);
    poly([proj(ox - 171, 0.5, oz - 161), proj(ox + 172, 0.5, oz - 161), proj(ox + 172, 0.5, oz - 145), proj(ox - 171, 0.5, oz - 145)],
      'rgba(42, 28, 16, 0.14)', null, 0);
    poly([proj(ox - 171, 0.5, oz - 161), proj(ox - 155, 0.5, oz - 161), proj(ox - 155, 0.5, oz + 161), proj(ox - 171, 0.5, oz + 161)],
      'rgba(42, 28, 16, 0.12)', null, 0);

    // Baseboard trim
    poly([proj(ox - 172, 0, oz - 161), proj(ox + 172, 0, oz - 161), proj(ox + 172, 10, oz - 161), proj(ox - 172, 10, oz - 161)],
      tintColor('#a97c4e', d), ink, 0.85);
    poly([proj(ox - 171, 0, oz - 161), proj(ox - 171, 0, oz + 162), proj(ox - 171, 10, oz + 162), proj(ox - 171, 10, oz - 161)],
      tintColor('#956c42', d), ink, 0.85);

    if (roomId === 'study') {
      drawStudyDecor(proj, ox, oz, state, mood, d, ink);
    } else if (roomId === 'sports') {
      drawSportsDecor(proj, ox, oz, state, mood, d, ink);
    } else if (roomId === 'fun') {
      drawFunDecor(proj, ox, oz, state, mood, d, ink);
    }
  }

  function drawStudyDecor(proj, ox, oz, state, mood, d, ink) {
    // Woven terracotta rug with inner geometric motif & tassels
    poly([proj(ox - 86, 0.8, oz - 48), proj(ox + 106, 0.8, oz - 48), proj(ox + 106, 0.8, oz + 106), proj(ox - 86, 0.8, oz + 106)],
      tintColor('#b14f33', d), ink, 1.1);
    poly([proj(ox - 74, 1.2, oz - 36), proj(ox + 94, 1.2, oz - 36), proj(ox + 94, 1.2, oz + 94), proj(ox - 74, 1.2, oz + 94)],
      tintColor('#efd5a8', d), tintColor('#863a22', d), 1.0);
    // Subtle diamond weave in center of rug
    poly([proj(ox + 10, 1.5, oz - 16), proj(ox + 56, 1.5, oz + 28), proj(ox + 10, 1.5, oz + 72), proj(ox - 36, 1.5, oz + 28)],
      tintColor('#e5c18a', d), tintColor('#c27a52', d), 0.9);
    // Rug fringe tassels along front edge
    ctx.strokeStyle = tintColor('#e8d5b4', d); ctx.lineWidth = 1.4;
    for (let fx = -80; fx <= 100; fx += 12) {
      const a = proj(ox + fx, 1, oz + 106), b = proj(ox + fx, 1, oz + 114);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }

    // Cozy pair of mustard slippers beside the rug!
    for (const [sx, sz] of [[-58, 92], [-44, 98]]) {
      const sp = proj(ox + sx, 2, oz + sz);
      ctx.fillStyle = tintColor('#d69a3d', d);
      ctx.beginPath(); ctx.ellipse(sp.x, sp.y, 7 * sp.s, 4 * sp.s, 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 0.9; ctx.stroke();
    }

    // Framed miniature mountain print on left wall above time machine
    poly([proj(ox - 170, 108, oz + 44), proj(ox - 170, 108, oz + 104), proj(ox - 170, 152, oz + 104), proj(ox - 170, 152, oz + 44)],
      tintColor('#fbf5e6', d), tintColor('#6b4528', d), 2.4);
    poly([proj(ox - 169.5, 114, oz + 50), proj(ox - 169.5, 114, oz + 98), proj(ox - 169.5, 134, oz + 78), proj(ox - 169.5, 128, oz + 62)],
      tintColor('#5b848c', d), null, 0);

    // Tall study window with gradient sky, swaying trees, sill & rain/sunbeam
    const winPts = [proj(ox + 2, 62, oz - 161), proj(ox + 124, 62, oz - 161), proj(ox + 124, 162, oz - 161), proj(ox + 2, 162, oz - 161)];
    const wGrad = ctx.createLinearGradient(winPts[2].x, winPts[2].y, winPts[0].x, winPts[0].y);
    wGrad.addColorStop(0, mood.winSky);
    wGrad.addColorStop(1, mood.winSkyBot);
    poly(winPts, wGrad, tintColor('#5b3c25', d), 3.4);
    ctx.save();
    ctx.beginPath();
    winPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.clip();
    const skyDot = proj(ox + 94, 138, oz - 161);
    ctx.fillStyle = mood.winAccent;
    ctx.beginPath(); ctx.arc(skyDot.x, skyDot.y, Math.max(5, 11.5 * skyDot.s), 0, Math.PI * 2); ctx.fill();
    // Gently swaying treetops outside
    const sway = state.reducedMotion ? 0 : Math.sin(state.t * 1.1) * 2.5;
    const tA = proj(ox + 26 + sway, 74, oz - 161), tB = proj(ox + 70 + sway * 0.7, 79, oz - 161);
    ctx.fillStyle = state.mood === 'lamp' ? '#203632' : '#57875e';
    ctx.beginPath();
    ctx.arc(tA.x, tA.y, Math.max(8, 22 * tA.s), 0, Math.PI * 2);
    ctx.arc(tB.x, tB.y, Math.max(10, 26 * tB.s), 0, Math.PI * 2);
    ctx.fill();
    if (state.mood === 'rainy') {
      ctx.strokeStyle = 'rgba(235, 246, 255, 0.62)';
      ctx.lineWidth = 1.25;
      for (let r = 0; r < 18; r++) {
        const rx = ox + 6 + ((r * 21) % 114);
        const ry = 160 - (((r * 17 + (state.reducedMotion ? 0 : state.t * 92)) % 98));
        const a = proj(rx, ry, oz - 161), b = proj(rx - 3.5, ry - 12, oz - 161);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    ctx.restore();
    // Window mullions + warm wooden window sill ledge
    const mh1 = proj(ox + 2, 112, oz - 161), mh2 = proj(ox + 124, 112, oz - 161);
    const mv1 = proj(ox + 63, 62, oz - 161), mv2 = proj(ox + 63, 162, oz - 161);
    ctx.strokeStyle = tintColor('#5b3c25', d); ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(mh1.x, mh1.y); ctx.lineTo(mh2.x, mh2.y);
    ctx.moveTo(mv1.x, mv1.y); ctx.lineTo(mv2.x, mv2.y);
    ctx.stroke();
    drawBox(proj, ox - 2, 58, oz - 162, 130, 5, 10, tintColor('#b8814d', d), tintColor('#8a5c33', d), tintColor('#9c6b3d', d), ink, 1);

    // Diagonal sunbeam shaft + tiny drifting dust motes in sunlit mood
    if (state.mood === 'sunlit') {
      poly([proj(ox + 2, 62, oz - 161), proj(ox + 124, 62, oz - 161), proj(ox + 114, 2, oz + 38), proj(ox - 12, 2, oz + 38)],
        'rgba(255, 228, 156, 0.21)', null, 0);
      ctx.fillStyle = 'rgba(255, 248, 220, 0.65)';
      for (let m = 0; m < 8; m++) {
        const mx = ox + 18 + ((m * 31) % 92);
        const my = 40 + ((m * 23 + (state.reducedMotion ? 0 : Math.sin(state.t + m) * 10)) % 88);
        const mp = proj(mx, my, oz - 120 + m * 14);
        ctx.beginPath(); ctx.arc(mp.x, mp.y, Math.max(1.2, 1.8 * mp.s), 0, Math.PI * 2); ctx.fill();
      }
    }

    // Tall Walnut Bookshelf + contact AO + cascading pothos plant on top!
    drawContactAO(proj, ox - 168, 0, oz - 134, 34, 128, 0.22);
    drawBox(proj, ox - 168, 0, oz - 134, 34, 162, 128,
      tintColor('#8c5936', d), tintColor('#683f23', d), tintColor('#9a653f', d), ink, 1.3);
    const bookCols = ['#b54832', '#2f6b78', '#d49a3a', '#4f7a57', '#7b4e6b', '#c66f3d', '#3e5c76'];
    for (let shelf = 0; shelf < 4; shelf++) {
      const sy = 16 + shelf * 36;
      poly([proj(ox - 134, sy, oz - 126), proj(ox - 134, sy, oz - 12), proj(ox - 134, sy + 28, oz - 12), proj(ox - 134, sy + 28, oz - 126)],
        tintColor('#3f2313', d), null, 0);
      for (let b = 0; b < 8; b++) {
        if (shelf === 3 && b === 7) continue; // secret crimson book rendered dynamically!
        const bz = oz - 124 + b * 13.5;
        const bh = 21 + ((b * 5 + shelf * 3) % 7);
        const col = bookCols[(b + shelf * 2) % bookCols.length];
        drawBox(proj, ox - 144, sy, bz, 11, bh, 10.2,
          tintColor(col, d * 0.7), tintColor(col, d + 0.1), tintColor(col, d), ink, 0.8);
      }
    }
    // Trailing pothos plant perched on top-front of bookshelf
    drawBox(proj, ox - 160, 162, oz - 34, 18, 16, 18, tintColor('#c46444', d), tintColor('#9a472b', d), tintColor('#ae5436', d), ink, 1);
    const vp = proj(ox - 144, 174, oz - 24);
    ctx.fillStyle = tintColor('#4a8556', d);
    for (const [dx, dy] of [[4, 4], [10, 12], [6, 20], [-4, -4], [8, -2], [14, 18]]) {
      ctx.beginPath(); ctx.ellipse(vp.x + dx * vp.s, vp.y + dy * vp.s, 5.2 * vp.s, 3.2 * vp.s, 0.4, 0, Math.PI * 2); ctx.fill();
    }

    // Coiled power cable snaking neatly behind the desk
    const cb1 = proj(ox + 20, 4, oz - 138), cb2 = proj(ox + 68, 4, oz - 148), cb3 = proj(ox + 110, 12, oz - 158);
    ctx.strokeStyle = 'rgba(40, 32, 28, 0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(cb1.x, cb1.y); ctx.quadraticCurveTo(cb2.x, cb2.y + 8, cb3.x, cb3.y); ctx.stroke();

    // Main Study Desk + contact AO + warm desk lamp + tucked desk chair
    drawContactAO(proj, ox - 102, 0, oz - 134, 236, 70, 0.24);
    drawBox(proj, ox - 102, 0, oz - 134, 236, 56, 70,
      tintColor('#be8452', d), tintColor('#8a5832', d), tintColor('#9e693e', d), ink, 1.35);
    poly([proj(ox - 88, 0, oz - 63.5), proj(ox + 84, 0, oz - 63.5), proj(ox + 84, 44, oz - 63.5), proj(ox - 88, 44, oz - 63.5)],
      tintColor('#50311a', d), ink, 0.9);
    // Right pedestal cabinet on desk (houses Claude Coach drawer!)
    poly([proj(ox + 86, 2, oz - 63.5), proj(ox + 128, 2, oz - 63.5), proj(ox + 128, 46, oz - 63.5), proj(ox + 86, 46, oz - 63.5)],
      tintColor('#7c4e2c', d), ink, 0.9);

    // Cozy wooden desk chair slightly askew in front of desk
    drawContactAO(proj, ox + 6, 0, oz - 48, 34, 34, 0.16);
    drawBox(proj, ox + 10, 22, oz - 44, 32, 5, 30, tintColor('#7c5236', d), tintColor('#5c3b25', d), tintColor('#6b462d', d), ink, 1);
    drawBox(proj, ox + 10, 27, oz - 20, 32, 26, 5, tintColor('#7c5236', d), tintColor('#5c3b25', d), tintColor('#6b462d', d), ink, 1);
    // Warm cream seat cushion
    poly([proj(ox + 13, 27.5, oz - 41), proj(ox + 39, 27.5, oz - 41), proj(ox + 39, 27.5, oz - 22), proj(ox + 13, 27.5, oz - 22)],
      tintColor('#e8c996', d), ink, 0.8);

    // Brass desk lamp with warm glow cone
    const lpBase = proj(ox - 6, 56, oz - 124), lpTop = proj(ox + 6, 104, oz - 122);
    ctx.strokeStyle = tintColor('#c79438', d * 0.5); ctx.lineWidth = Math.max(2, 3 * lpBase.s);
    ctx.beginPath();
    ctx.moveTo(lpBase.x, lpBase.y);
    ctx.lineTo(lpTop.x - 10 * lpBase.s, lpTop.y + 12 * lpBase.s);
    ctx.lineTo(lpTop.x + 4 * lpBase.s, lpTop.y);
    ctx.stroke();
    ctx.fillStyle = '#e5aa3e';
    ctx.beginPath(); ctx.arc(lpTop.x + 6 * lpBase.s, lpTop.y + 4 * lpBase.s, Math.max(5, 9 * lpBase.s), Math.PI, 0); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.stroke();
    drawGlow(lpTop.x + 8 * lpBase.s, lpTop.y + 24 * lpBase.s, Math.max(36, 74 * lpBase.s), 'rgba(255,212,126,ALPHA)', mood.lampGlow * 0.78);

    // Research Side Table, Flashcard Low Table & Evidence Scale Stand (with AO!)
    drawContactAO(proj, ox + 62, 0, oz + 22, 92, 74, 0.22);
    drawBox(proj, ox + 62, 0, oz + 22, 92, 40, 74,
      tintColor('#c9935e', d), tintColor('#95653b', d), tintColor('#a97648', d), ink, 1.3);

    drawContactAO(proj, ox - 128, 0, oz + 16, 74, 56, 0.2);
    drawBox(proj, ox - 128, 0, oz + 16, 74, 40, 56,
      tintColor('#c9935e', d), tintColor('#95653b', d), tintColor('#a97648', d), ink, 1.25);

    drawContactAO(proj, ox - 32, 0, oz + 52, 46, 42, 0.18);
    drawBox(proj, ox - 32, 0, oz + 52, 46, 40, 42,
      tintColor('#b98453', d), tintColor('#8a5d36', d), tintColor('#9c6b40', d), ink, 1.2);

    // Potted Monstera Plant in back-left corner
    drawContactAO(proj, ox - 160, 0, oz - 156, 22, 22, 0.18);
    drawBox(proj, ox - 160, 0, oz - 156, 22, 22, 22,
      tintColor('#c46444', d), tintColor('#9d492d', d), tintColor('#b05638', d), ink, 1.1);
    const pl = proj(ox - 149, 28, oz - 145);
    ctx.fillStyle = tintColor('#4a7f56', d);
    for (const [dx, dy] of [[-8, -10], [8, -12], [0, -18], [-12, -2], [11, -3]]) {
      ctx.beginPath(); ctx.ellipse(pl.x + dx * pl.s, pl.y + dy * pl.s, 7 * pl.s, 4 * pl.s, dx * 0.05, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawSportsDecor(proj, ox, oz, state, mood, d, ink) {
    // Charcoal CrossFit rubber mat + trail woven mat
    poly([proj(ox + 18, 0.8, oz - 54), proj(ox + 148, 0.8, oz - 54), proj(ox + 148, 0.8, oz + 114), proj(ox + 18, 0.8, oz + 114)],
      tintColor('#384348', d), ink, 1.2);
    poly([proj(ox - 122, 0.8, oz - 42), proj(ox + 8, 0.8, oz - 42), proj(ox + 8, 0.8, oz + 96), proj(ox - 122, 0.8, oz + 96)],
      tintColor('#d8b888', d), tintColor('#2f6b78', d), 1.1);

    // Race-bib & Medal Rack on left wall (with painted numbers 050, 070, UTMB, TRI!)
    drawBox(proj, ox - 168, 96, oz - 108, 8, 56, 118,
      tintColor('#8b5c38', d), tintColor('#6c4427', d), tintColor('#9d6b43', d), ink, 1.2);
    const bibs = [
      { col: '#fffaf0', num: '050' },
      { col: '#ffe8b6', num: '070' },
      { col: '#e0f0f4', num: 'UTMB' },
      { col: '#f8dfd7', num: 'TRI' },
    ];
    bibs.forEach((b, idx) => {
      const bz = oz - 98 + idx * 26;
      poly([proj(ox - 159, 106, bz), proj(ox - 159, 106, bz + 20), proj(ox - 159, 138, bz + 20), proj(ox - 159, 138, bz)],
        tintColor(b.col, d * 0.7), ink, 0.9);
      // Hanging medal ribbon beneath each bib
      const mTop = proj(ox - 159, 96, bz + 10), mBot = proj(ox - 159, 78, bz + 10);
      ctx.strokeStyle = idx % 2 === 0 ? '#c84b31' : '#2f6b78'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(mTop.x, mTop.y); ctx.lineTo(mBot.x, mBot.y); ctx.stroke();
      ctx.fillStyle = '#e6b244';
      ctx.beginPath(); ctx.arc(mBot.x, mBot.y, Math.max(2.5, 4 * mBot.s), 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.stroke();
    });

    // Trail shoes parked on boot tray near front-left + leaning trekking poles
    poly([proj(ox - 152, 0.8, oz + 54), proj(ox - 110, 0.8, oz + 54), proj(ox - 110, 0.8, oz + 96), proj(ox - 152, 0.8, oz + 96)],
      tintColor('#4d5559', d), ink, 0.9);
    for (const [sx, sz] of [[-138, 68], [-126, 82]]) {
      const sh = proj(ox + sx, 4, oz + sz);
      ctx.fillStyle = tintColor('#d66a3c', d);
      ctx.beginPath(); ctx.ellipse(sh.x, sh.y, 9 * sh.s, 4.5 * sh.s, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke();
    }
    const poleBot = proj(ox - 150, 2, oz + 38), poleTop = proj(ox - 158, 96, oz + 26);
    ctx.strokeStyle = tintColor('#3e545e', d); ctx.lineWidth = Math.max(2, 2.5 * poleBot.s);
    ctx.beginPath();
    ctx.moveTo(poleBot.x, poleBot.y); ctx.lineTo(poleTop.x, poleTop.y);
    ctx.moveTo(poleBot.x + 6 * poleBot.s, poleBot.y + 3 * poleBot.s); ctx.lineTo(poleTop.x + 6 * poleBot.s, poleTop.y + 2 * poleBot.s);
    ctx.stroke();

    // Rolled sage yoga mat & blue hydration flask in back-right corner
    drawBox(proj, ox + 122, 0, oz - 144, 16, 48, 16, tintColor('#6f9b7e', d), tintColor('#4e755c', d), tintColor('#5e886d', d), ink, 1);

    // Wall-mounted Road Bike Wheel on back-right wall (with spokes!)
    const wh = proj(ox + 122, 118, oz - 158);
    ctx.strokeStyle = tintColor('#28343b', d); ctx.lineWidth = Math.max(2, 3.2 * wh.s);
    ctx.beginPath(); ctx.ellipse(wh.x, wh.y, 24 * wh.s, 28 * wh.s, -0.22, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(40,52,59,0.45)';
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(wh.x - Math.cos(a) * 20 * wh.s, wh.y - Math.sin(a) * 23 * wh.s);
      ctx.lineTo(wh.x + Math.cos(a) * 20 * wh.s, wh.y + Math.sin(a) * 23 * wh.s);
      ctx.stroke();
    }

    // Aid-station folding camp table in center (AO -> X legs -> tabletop -> teal runner!)
    drawContactAO(proj, ox - 56, 0, oz - 16, 92, 68, 0.16);
    for (const lx of [-48, 28]) {
      const a = proj(ox + lx, 0, oz - 10), b = proj(ox + lx, 36, oz + 46);
      const c = proj(ox + lx, 0, oz + 46), e = proj(ox + lx, 36, oz - 10);
      ctx.strokeStyle = tintColor('#5b6469', d); ctx.lineWidth = Math.max(1.5, 2.2 * a.s);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.moveTo(c.x, c.y); ctx.lineTo(e.x, e.y); ctx.stroke();
    }
    drawBox(proj, ox - 56, 36, oz - 16, 92, 6, 68,
      tintColor('#f2e8d2', d), tintColor('#bfb49c', d), tintColor('#d1c6ae', d), ink, 1.3);
    poly([proj(ox - 52, 42.5, oz + 8), proj(ox + 34, 42.5, oz + 8), proj(ox + 34, 42.5, oz + 28), proj(ox - 52, 42.5, oz + 28)],
      tintColor('#2f6b78', d), null, 0);

    // Aid-station canopy pennant string gently swaying overhead
    const stA = proj(ox - 160, 168, oz - 154), stB = proj(ox + 150, 168, oz - 154);
    ctx.strokeStyle = tintColor('#5b4636', d); ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(stA.x, stA.y); ctx.quadraticCurveTo((stA.x + stB.x) * 0.5, (stA.y + stB.y) * 0.5 + 16 * stA.s, stB.x, stB.y); ctx.stroke();
    const flagCols = ['#e07a5f', '#f2cc8f', '#2f6b78', '#81b29a'];
    const flutter = state.reducedMotion ? 0 : Math.sin(state.t * 2.2) * 2;
    for (let f = 1; f <= 8; f++) {
      const t = f / 9;
      const fx = stA.x + (stB.x - stA.x) * t;
      const fy = stA.y + (stB.y - stA.y) * t + Math.sin(t * Math.PI) * 10 * stA.s;
      ctx.fillStyle = flagCols[f % flagCols.length];
      ctx.beginPath();
      ctx.moveTo(fx - 5 * stA.s, fy);
      ctx.lineTo(fx + 5 * stA.s, fy);
      ctx.lineTo(fx + flutter * stA.s * (f % 2 ? 1 : -1), fy + 11 * stA.s);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawFunDecor(proj, ox, oz, state, mood, d, ink) {
    // Checkered pastel playroom rug with tassels
    poly([proj(ox - 104, 0.8, oz - 48), proj(ox + 108, 0.8, oz - 48), proj(ox + 108, 0.8, oz + 102), proj(ox - 104, 0.8, oz + 102)],
      tintColor('#f2c89b', d), ink, 1.1);
    poly([proj(ox - 92, 1.2, oz - 36), proj(ox + 96, 1.2, oz - 36), proj(ox + 96, 1.2, oz + 90), proj(ox - 92, 1.2, oz + 90)],
      tintColor('#fae8d0', d), tintColor('#c46982', d), 1.1);
    ctx.strokeStyle = tintColor('#e8d5b4', d); ctx.lineWidth = 1.4;
    for (let fx = -96; fx <= 102; fx += 14) {
      const a = proj(ox + fx, 1, oz + 102), b = proj(ox + fx, 1, oz + 110);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }

    // Framed retro poster on back wall beside podcast booth (涌现FM vibe)
    poly([proj(ox + 90, 96, oz - 160), proj(ox + 144, 96, oz - 160), proj(ox + 144, 152, oz - 160), proj(ox + 90, 152, oz - 160)],
      tintColor('#263f4c', d), tintColor('#6b4528', d), 2.2);
    const pst = proj(ox + 117, 124, oz - 159.5);
    ctx.fillStyle = '#f2b84b';
    ctx.beginPath(); ctx.arc(pst.x, pst.y, Math.max(5, 11 * pst.s), 0, Math.PI * 2); ctx.fill();

    // Cozy terracotta floor pouf cushion in front-right
    const pf = proj(ox - 126, 10, oz + 96);
    ctx.fillStyle = tintColor('#d9795b', d);
    ctx.beginPath(); ctx.ellipse(pf.x, pf.y, 17 * pf.s, 11 * pf.s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.stroke();

    // Coiled audio cable behind podcast desk
    const ac1 = proj(ox + 68, 2, oz - 126), ac2 = proj(ox + 118, 2, oz - 144);
    ctx.strokeStyle = 'rgba(40,32,28,0.55)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(ac1.x, ac1.y); ctx.quadraticCurveTo(ac1.x + 18, ac1.y + 8, ac2.x, ac2.y); ctx.stroke();

    // Fairy string lights with warm pulsing bokeh
    const fA = proj(ox - 166, 166, oz + 108), fB = proj(ox - 166, 168, oz - 158), fC = proj(ox + 158, 166, oz - 158);
    ctx.strokeStyle = tintColor('#614b46', d); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(fA.x, fA.y); ctx.lineTo(fB.x, fB.y); ctx.lineTo(fC.x, fC.y); ctx.stroke();
    const bulbCols = ['#ffd166', '#ef767a', '#64b6ac', '#f4a261'];
    for (let i = 1; i <= 7; i++) {
      const t = i / 8;
      const bx = fB.x + (fC.x - fB.x) * t;
      const by = fB.y + (fC.y - fB.y) * t + Math.sin(t * Math.PI) * 9 * fB.s;
      const twinkle = state.reducedMotion ? 1 : 0.8 + 0.25 * Math.sin(state.t * 2.6 + i);
      drawGlow(bx, by, 16 * fB.s, 'rgba(255,214,120,ALPHA)', (0.26 + mood.lampGlow * 0.55) * twinkle);
      ctx.fillStyle = bulbCols[i % bulbCols.length];
      ctx.beginPath(); ctx.arc(bx, by, Math.max(2.6, 3.8 * fB.s), 0, Math.PI * 2); ctx.fill();
    }

    // Animated Mini Ferris Wheel on back-center shelf
    const fw = proj(ox + 26, 130, oz - 148);
    const fwR = Math.max(12, 24 * fw.s);
    ctx.strokeStyle = tintColor('#c25c42', d); ctx.lineWidth = Math.max(1.5, 2 * fw.s);
    ctx.beginPath();
    ctx.moveTo(fw.x - fwR * 0.55, fw.y + fwR * 1.15);
    ctx.lineTo(fw.x, fw.y);
    ctx.lineTo(fw.x + fwR * 0.55, fw.y + fwR * 1.15);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(fw.x, fw.y, fwR, 0, Math.PI * 2); ctx.stroke();
    const rot = state.reducedMotion ? 0.4 : state.t * 0.7;
    for (let k = 0; k < 6; k++) {
      const ang = rot + (k * Math.PI) / 3;
      const gx = fw.x + Math.cos(ang) * fwR, gy = fw.y + Math.sin(ang) * fwR;
      ctx.strokeStyle = 'rgba(90,62,48,0.45)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(fw.x, fw.y); ctx.lineTo(gx, gy); ctx.stroke();
      ctx.fillStyle = bulbCols[k % bulbCols.length];
      ctx.beginPath(); ctx.arc(gx, gy + 2 * fw.s, Math.max(2.4, 3.8 * fw.s), 0, Math.PI * 2); ctx.fill();
    }

    // Mini Trampoline in front-left
    const tr = proj(ox - 84, 8, oz + 64);
    ctx.fillStyle = tintColor('#374657', d);
    ctx.beginPath(); ctx.ellipse(tr.x, tr.y, 32 * tr.s, 17 * tr.s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = tintColor('#e06c58', d); ctx.lineWidth = Math.max(2, 3.5 * tr.s); ctx.stroke();

    // Side shelf tables for Glass Jar & Hourglass (with AO!)
    drawContactAO(proj, ox + 82, 0, oz + 24, 56, 52, 0.2);
    drawBox(proj, ox + 82, 0, oz + 24, 56, 38, 52,
      tintColor('#d29d6a', d), tintColor('#a17045', d), tintColor('#b48152', d), ink, 1.2);
    drawContactAO(proj, ox - 8, 0, oz + 48, 48, 44, 0.2);
    drawBox(proj, ox - 8, 0, oz + 48, 48, 38, 44,
      tintColor('#d29d6a', d), tintColor('#a17045', d), tintColor('#b48152', d), ink, 1.2);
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
        ? (isHovered ? '#f0b649' : tintColor('#e2be80', d))
        : (isHovered ? '#f0b649' : tintColor('#6b472d', d));
      poly(pts, fillCol, isHovered ? '#ffffff' : ink, isHovered ? 2.2 : 1.4);

      if (door.side !== 'front') {
        // Warm doorway handle + subtle light spill
        const glowP = proj(wx, wy + 8, wz);
        drawGlow(glowP.x, glowP.y, Math.max(18, 38 * glowP.s), 'rgba(255,216,130,ALPHA)', isHovered ? 0.72 : 0.3);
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
        // Doorways show a clean architectural wayfinding pill (subtle, never cluttering objects)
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

    // Gentle hover wobble & lift (gives immediate "I'm clickable!" game feedback without text labels)
    const wobbleY = (!state.reducedMotion && isHovered) ? (2.2 + Math.sin(state.t * 10) * 1.4) : 0;
    const p = proj(wx, wy + wobbleY, wz);
    const s = p.s;
    const ink = mood.ink;
    const d = mood.ambientDark;

    ctx.save();

    // Subtle warm glow on hover, hint, or selection
    if (isHovered || isHinted) {
      const pulse = state.reducedMotion ? 1.15 : 1.06 + 0.14 * Math.sin(state.t * 5.5);
      drawGlow(p.x, p.y - 8 * s, Math.max(26, 38 * s * pulse), 'rgba(255, 210, 110, ALPHA)', isHinted ? 0.65 : 0.45);
    }

    const stroke = isHovered ? '#e59a28' : (isHinted ? '#f2b84b' : ink);
    const lw = isHovered ? 1.95 : 1.15;
    const wyW = wy + wobbleY;

    switch (entry.kind) {
      case 'monitor': {
        drawBox(proj, wx - 28, wyW, wz - 5, 56, 38, 7, '#434f56', '#2c353b', '#364148', stroke, lw);
        // Monitor stand base
        drawBox(proj, wx - 8, wyW - 4, wz - 4, 16, 4, 10, '#364148', '#242c31', '#2c353b', ink, 0.9);
        const scrPts = [proj(wx - 24, wyW + 5, wz + 2.5), proj(wx + 24, wyW + 5, wz + 2.5), proj(wx + 24, wyW + 34, wz + 2.5), proj(wx - 24, wyW + 34, wz + 2.5)];
        if (open > 0.15) {
          poly(scrPts, '#e9f6f2', ink, 0.9);
          poly([proj(wx - 20, wyW + 12, wz + 3), proj(wx - 2, wyW + 12, wz + 3), proj(wx - 2, wyW + 29, wz + 3), proj(wx - 20, wyW + 29, wz + 3)], '#f2c179', null);
          poly([proj(wx + 2, wyW + 12, wz + 3), proj(wx + 20, wyW + 12, wz + 3), proj(wx + 20, wyW + 29, wz + 3), proj(wx + 2, wyW + 29, wz + 3)], '#8dc2cb', null);
          drawGlow(p.x, p.y - 16 * s, 42 * s, 'rgba(182,238,228,ALPHA)', (0.26 + mood.lampGlow * 0.45) * Math.min(1, open));
        } else {
          // Sleeping glossy dark monitor with tiny breathing amber standby LED
          poly(scrPts, '#1e272c', ink, 0.9);
          const led = proj(wx + 20, wyW + 3, wz + 2.8);
          ctx.fillStyle = '#f2b84b';
          ctx.beginPath(); ctx.arc(led.x, led.y, Math.max(1.8, 2.4 * s), 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'eink': {
        if (open > 0.2) {
          // Open folio: left linen cover + right glowing cream e-ink spread with highlight!
          drawBox(proj, wx - 24, wyW, wz - 16, 22, 3.2, 32, '#8b6f56', '#6b533e', '#7b6149', stroke, lw);
          drawBox(proj, wx - 2, wyW, wz - 16, 24, 4, 32, '#f9f6ec', '#dcd5c3', '#c8c0ac', stroke, lw);
          poly([proj(wx + 2, wyW + 4.4, wz - 6), proj(wx + 18, wyW + 4.4, wz - 6), proj(wx + 18, wyW + 4.4, wz - 1), proj(wx + 2, wyW + 4.4, wz - 1)], '#f4cd6b', null);
        } else {
          // Closed linen reading folio with ribbon strap
          drawBox(proj, wx - 14, wyW, wz - 16, 28, 5, 34, '#9a7e63', '#735b45', '#856b53', stroke, lw);
          poly([proj(wx - 14, wyW + 5.2, wz - 2), proj(wx + 14, wyW + 5.2, wz - 2), proj(wx + 14, wyW + 5.2, wz + 3), proj(wx - 14, wyW + 5.2, wz + 3)], '#d9a441', null);
        }
        break;
      }
      case 'morning-box': {
        // Kraft parcel box whose lid pops up revealing the folded DailyNuts newspaper!
        drawBox(proj, wx - 17, wyW, wz - 14, 34, 11, 28, '#c69a68', '#986f42', '#ae8252', stroke, lw);
        if (open > 0.15) {
          const lift = Math.min(1, open) * 10;
          // Folded broadsheet poking out
          drawBox(proj, wx - 13, wyW + 6 + lift * 0.45, wz - 10, 26, 5, 20, '#f7efda', '#dcd0b4', '#c9bc9e', ink, 0.9);
          // Hinged lid tilted back
          drawBox(proj, wx - 17, wyW + 11 + lift * 0.8, wz - 16, 34, 3, 14, '#d3aa79', '#a57c4e', '#ba8f5f', stroke, lw);
        } else {
          // Tied twine ribbon across closed box
          poly([proj(wx - 2, wyW + 11.4, wz - 14), proj(wx + 2, wyW + 11.4, wz - 14), proj(wx + 2, wyW + 11.4, wz + 14), proj(wx - 2, wyW + 11.4, wz + 14)], '#f4ebd6', null);
          poly([proj(wx - 17, wyW + 11.4, wz - 2), proj(wx + 17, wyW + 11.4, wz - 2), proj(wx + 17, wyW + 11.4, wz + 2), proj(wx - 17, wyW + 11.4, wz + 2)], '#f4ebd6', null);
        }
        break;
      }
      case 'flashcard-box': {
        // Cedar index box: closed brass-clasp box -> hinged lid open + colorful JP/ES/FR tabs fanned out!
        drawBox(proj, wx - 16, wyW, wz - 12, 32, 14, 24, '#b87d44', '#855529', '#9b6735', stroke, lw);
        if (open > 0.15) {
          const k = Math.min(1, open);
          drawBox(proj, wx - 13, wyW + 11 + k * 5, wz - 7, 26, 7, 3, '#e07a5f', '#c26046', '#c26046', ink, 0.7);
          drawBox(proj, wx - 13, wyW + 12 + k * 6, wz - 1, 26, 7, 3, '#f2cc8f', '#d4ae6f', '#d4ae6f', ink, 0.7);
          drawBox(proj, wx - 13, wyW + 11 + k * 5, wz + 5, 26, 7, 3, '#4e949e', '#3a767f', '#3a767f', ink, 0.7);
          drawBox(proj, wx - 16, wyW + 14 + k * 10, wz - 14, 32, 3, 12, '#c88c52', '#956436', '#ac7642', stroke, lw);
        } else {
          // Brass clasp dot on front of closed wooden box
          const cl = proj(wx, wyW + 11, wz + 12.5);
          ctx.fillStyle = '#e5b84b';
          ctx.beginPath(); ctx.arc(cl.x, cl.y, Math.max(2, 3 * s), 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'side-drawer':
      case 'desk-drawer': {
        // Pull-out wooden drawer sliding forward along +Z!
        const slide = Math.min(1, open) * 20;
        const baseY = entry.kind === 'desk-drawer' ? 28 : 16;
        const dzBase = entry.kind === 'desk-drawer' ? -68 : 48;
        const dw = entry.kind === 'desk-drawer' ? 34 : 38;
        drawBox(proj, wx - dw / 2, baseY, oz + dzBase + slide, dw, 14, 22,
          '#e8d5b3', '#9e6b3e', '#b37b4b', stroke, lw);
        if (open > 0.25) {
          // Cards / brass whistle peeking inside pulled drawer
          drawBox(proj, wx - 10, baseY + 12, oz + dzBase + slide + 4, 20, 6, 12,
            entry.kind === 'desk-drawer' ? '#e5b242' : '#fffdf5', '#d9d0b8', '#c8be9f', ink, 0.8);
        }
        const knob = proj(wx, baseY + 7, oz + dzBase + slide + 23);
        ctx.fillStyle = '#e5b84b';
        ctx.beginPath(); ctx.arc(knob.x, knob.y, Math.max(2.5, 3.6 * s), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = ink; ctx.lineWidth = 0.9; ctx.stroke();
        break;
      }
      case 'laptop': {
        drawBox(proj, wx - 18, wyW, wz - 10, 36, 3.5, 24, '#cbd2d6', '#9aa3a8', '#aeb7bc', stroke, lw);
        if (open > 0.15) {
          const liftH = 24 * Math.min(1, open);
          drawBox(proj, wx - 18, wyW + 3, wz - 12, 36, liftH, 3, '#46545c', '#2a353b', '#35424a', stroke, lw);
          poly([proj(wx - 15, wyW + 6, wz - 8.5), proj(wx + 15, wyW + 6, wz - 8.5), proj(wx + 15, wyW + 3 + liftH - 2, wz - 8.5), proj(wx - 15, wyW + 3 + liftH - 2, wz - 8.5)],
            '#18333a', null);
          drawGlow(p.x, p.y - 12 * s, 26 * s, 'rgba(134,230,214,ALPHA)', 0.25 * Math.min(1, open));
        } else {
          // Closed silver lid resting flat
          drawBox(proj, wx - 18, wyW + 3.5, wz - 10, 36, 2.5, 24, '#b8c1c6', '#8d979c', '#a0aab0', stroke, lw);
        }
        break;
      }
      case 'pinboard': {
        poly([proj(wx - 38, wyW - 22, wz), proj(wx + 38, wyW - 22, wz), proj(wx + 38, wyW + 24, wz), proj(wx - 38, wyW + 24, wz)],
          tintColor('#c9945f', d), stroke, lw + 0.4);
        const n1 = proj(wx - 22, wyW + 6, wz + 1), n2 = proj(wx + 2, wyW - 6, wz + 1), n3 = proj(wx + 22, wyW + 8, wz + 1);
        ctx.strokeStyle = open > 0.2 ? '#e03e2d' : '#a84738';
        ctx.lineWidth = Math.max(1.3, (open > 0.2 ? 2.2 : 1.3) * s);
        ctx.beginPath(); ctx.moveTo(n1.x, n1.y); ctx.lineTo(n2.x, n2.y); ctx.lineTo(n3.x, n3.y); ctx.stroke();
        for (const [pt, col] of [[n1, '#fde49c'], [n2, '#b9e2dc'], [n3, '#f7c5b8']]) {
          ctx.fillStyle = col;
          ctx.fillRect(pt.x - 6 * s, pt.y - 6 * s, 12 * s, 12 * s);
          ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.strokeRect(pt.x - 6 * s, pt.y - 6 * s, 12 * s, 12 * s);
        }
        break;
      }
      case 'envelope-survey': {
        // Closed wax-sealed survey envelope -> opens revealing paper survey stack + glowing phone!
        if (open > 0.2) {
          drawBox(proj, wx - 22, wyW, wz - 12, 24, 14, 22, '#fffdf6', '#e4ddc8', '#d4ccb6', stroke, lw);
          drawBox(proj, wx + 8, wyW, wz - 10, 15, 4, 24, '#2a3c4f', '#1c2a38', '#223344', stroke, lw);
          poly([proj(wx + 10, wyW + 4.4, wz - 8), proj(wx + 21, wyW + 4.4, wz - 8), proj(wx + 21, wyW + 4.4, wz + 11), proj(wx + 10, wyW + 4.4, wz + 11)], '#7cc6e8', null);
          drawGlow(p.x + 12 * s, p.y - 3 * s, 24 * s, 'rgba(124,198,232,ALPHA)', 0.35 + mood.lampGlow * 0.35);
        } else {
          drawBox(proj, wx - 18, wyW, wz - 13, 36, 5.5, 26, '#e6cfa8', '#c4ab82', '#d4bc94', stroke, lw);
          // Wax seal dot in center
          const sl = proj(wx, wyW + 6, wz);
          ctx.fillStyle = '#b93b2a';
          ctx.beginPath(); ctx.arc(sl.x, sl.y, Math.max(3.5, 5 * s), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.stroke();
        }
        break;
      }
      case 'clipboard-stamp': {
        drawBox(proj, wx - 12, wyW, wz - 14, 24, 4, 28, '#9d683d', '#754b29', '#885932', stroke, lw);
        if (open > 0.2) {
          poly([proj(wx - 9, wyW + 4.4, wz - 10), proj(wx + 9, wyW + 4.4, wz - 10), proj(wx + 9, wyW + 4.4, wz + 11), proj(wx - 9, wyW + 4.4, wz + 11)], '#fffef9', null);
          drawBox(proj, wx + 13, wyW, wz - 4, 10, 12, 10, '#c43e2f', '#922b20', '#ab3528', stroke, lw);
        } else {
          // Closed manila folder cover
          drawBox(proj, wx - 11, wyW + 4, wz - 13, 22, 2.5, 26, '#e2c997', '#bda474', '#ceb585', ink, 0.9);
        }
        break;
      }
      case 'ledger-lens': {
        if (open > 0.2) {
          drawBox(proj, wx - 18, wyW, wz - 12, 34, 5, 22, '#f9f5e8', '#284538', '#315445', stroke, lw);
          ctx.strokeStyle = '#d9a441'; ctx.lineWidth = Math.max(1.8, 2.5 * s);
          ctx.beginPath(); ctx.arc(p.x + 6 * s, p.y - 9 * s, 6.5 * s, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(p.x + 10 * s, p.y - 4 * s); ctx.lineTo(p.x + 17 * s, p.y + 3 * s); ctx.stroke();
        } else {
          drawBox(proj, wx - 15, wyW, wz - 12, 28, 7, 22, '#3d6352', '#284538', '#315445', stroke, lw);
        }
        break;
      }
      case 'atlas-book': {
        const pull = Math.min(1, open) * 12;
        drawBox(proj, wx - 8 + pull, wyW, wz - 10, 18, 26, 18, '#2f6b78', '#204d57', '#275c68', stroke, lw);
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
        drawBox(proj, wx - 10 + unroll * 0.4, wyW, wz - 14, 16 + unroll, 10, 28, '#efe0be', '#c8b48c', '#d8c59e', stroke, lw);
        if (open < 0.2) {
          poly([proj(wx - 10, wyW + 10.4, wz - 2), proj(wx + 6, wyW + 10.4, wz - 2), proj(wx + 6, wyW + 10.4, wz + 2), proj(wx - 10, wyW + 10.4, wz + 2)], '#b84832', null);
        }
        break;
      }
      case 'envelope-red': {
        drawBox(proj, wx - 15, wyW, wz - 11, 30, 3.8, 22, open > 0.2 ? '#fffaf0' : '#f1dec4', '#d8c3a5', '#c8b396', stroke, lw);
        if (open > 0.2) {
          ctx.strokeStyle = '#c63f2f'; ctx.lineWidth = Math.max(1.5, 2.2 * s);
          ctx.beginPath(); ctx.moveTo(p.x - 9 * s, p.y - 3 * s); ctx.lineTo(p.x + 9 * s, p.y - 9 * s); ctx.stroke();
        } else {
          poly([proj(wx - 15, wyW + 4.1, wz - 2), proj(wx + 15, wyW + 4.1, wz - 2), proj(wx + 15, wyW + 4.1, wz + 2), proj(wx - 15, wyW + 4.1, wz + 2)], '#c43e2f', null);
        }
        break;
      }
      case 'envelope-scale': {
        // Kraft dossier envelope + brass balance scale!
        drawBox(proj, wx - 14, wyW, wz - 12, 28, 4.5, 22, open > 0.2 ? '#fffaf0' : '#d8b788', '#b59264', '#c5a274', stroke, lw);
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
          drawBox(proj, wx - 18, wyW, wz - 11, 36, 4, 22, '#f9f7ee', '#d8d2bf', '#c7c0ab', stroke, lw);
          poly([proj(wx - 16, wyW + 4.4, wz - 9), proj(wx + 16, wyW + 4.4, wz - 9), proj(wx + 16, wyW + 4.4, wz + 9), proj(wx - 16, wyW + 4.4, wz + 9)], '#e2edf0', null);
        } else {
          drawBox(proj, wx - 12, wyW, wz - 11, 24, 5, 22, '#4f6d7a', '#354c57', '#405b68', stroke, lw);
        }
        break;
      }
      case 'photo-album': {
        if (open > 0.2) {
          // Open leather album flat with Polaroid frame inside!
          drawBox(proj, wx - 20, wyW, wz - 13, 40, 5, 26, '#7c3f32', '#572a20', '#693428', stroke, lw);
          poly([proj(wx - 17, wyW + 5.4, wz - 10), proj(wx + 17, wyW + 5.4, wz - 10), proj(wx + 17, wyW + 5.4, wz + 10), proj(wx - 17, wyW + 5.4, wz + 10)], '#fffdf5', ink, 0.7);
          poly([proj(wx + 2, wyW + 5.7, wz - 7), proj(wx + 14, wyW + 5.7, wz - 7), proj(wx + 14, wyW + 5.7, wz + 5), proj(wx + 2, wyW + 5.7, wz + 5)], '#6e9ab0', null);
        } else {
          drawBox(proj, wx - 15, wyW, wz - 12, 30, 8, 24, '#7c3f32', '#572a20', '#693428', stroke, lw);
          poly([proj(wx - 8, wyW + 8.4, wz - 6), proj(wx + 8, wyW + 8.4, wz - 6), proj(wx + 8, wyW + 8.4, wz + 6), proj(wx - 8, wyW + 8.4, wz + 6)], '#e8c47a', null);
        }
        break;
      }
      case 'time-machine': {
        drawContactAO(proj, wx - 22, 0, wz - 22, 44, 44, 0.22);
        drawBox(proj, wx - 22, wyW - 40, wz - 22, 44, 78, 44, '#c9933e', '#8c6122', '#a8782e', stroke, lw + 0.2);
        const dial = proj(wx + 22, wyW + 6, wz);
        ctx.fillStyle = open > 0.2 ? '#162f38' : '#2a3336';
        ctx.beginPath(); ctx.arc(dial.x - 4 * s, dial.y, Math.max(8, 12.5 * s), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = open > 0.2 ? '#ffd978' : '#b8944a'; ctx.lineWidth = 2; ctx.stroke();
        const handAng = state.reducedMotion ? -0.6 : state.t * (open > 0.2 ? 3.2 : 0.7);
        ctx.beginPath();
        ctx.moveTo(dial.x - 4 * s, dial.y);
        ctx.lineTo(dial.x - 4 * s + Math.cos(handAng) * 8.5 * s, dial.y + Math.sin(handAng) * 8.5 * s);
        ctx.stroke();
        if (open > 0.2) {
          drawGlow(dial.x - 4 * s, dial.y, 34 * s, 'rgba(255,208,96,ALPHA)', 0.55);
        }
        break;
      }
      case 'secret-book': {
        const pull = 7 + Math.min(1, open) * 14;
        drawBox(proj, wx - 4 + pull, wyW - 4, wz - 6, 16, 26, 11, '#d93f2b', '#a32819', '#bc3322', stroke, lw + 0.3);
        if (open > 0.25) {
          drawGlow(p.x + 6 * s, p.y, 26 * s, 'rgba(255,216,120,ALPHA)', 0.45);
        }
        break;
      }
      case 'tea-mug': {
        ctx.fillStyle = '#c85a3a';
        ctx.beginPath(); ctx.roundRect(p.x - 7 * s, p.y - 12 * s, 14 * s, 14 * s, 3 * s); ctx.fill();
        ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
        // Lid on top if closed, lifted beside if opened
        if (open < 0.25) {
          ctx.fillStyle = '#e8d8be';
          ctx.beginPath(); ctx.ellipse(p.x, p.y - 12 * s, 7.5 * s, 3 * s, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = ink; ctx.lineWidth = 0.9; ctx.stroke();
        }
        // Rising steam wisps (always subtle, richer once opened!)
        const drift = state.reducedMotion ? 0 : Math.sin(state.t * 2.5) * 3.5 * s;
        ctx.strokeStyle = open > 0.25 ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.6)';
        ctx.lineWidth = open > 0.25 ? 2 : 1.4;
        ctx.beginPath();
        ctx.moveTo(p.x - 2 * s, p.y - 15 * s);
        ctx.quadraticCurveTo(p.x + drift, p.y - 25 * s, p.x - 2 * s, p.y - 34 * s);
        ctx.stroke();
        if (open > 0.25) {
          ctx.beginPath();
          ctx.moveTo(p.x + 3 * s, p.y - 16 * s);
          ctx.quadraticCurveTo(p.x - drift, p.y - 24 * s, p.x + 3 * s, p.y - 32 * s);
          ctx.stroke();
        }
        break;
      }
      case 'locker-50':
      case 'locker-70': {
        // Tall Metal Sports Locker (#050 teal, #070 forest) whose door swings open revealing gear!
        const is50 = entry.kind === 'locker-50';
        const cTop = is50 ? '#3c7a89' : '#3d6b56';
        const cFront = is50 ? '#295763' : '#2a4d3d';
        const cRight = is50 ? '#326876' : '#335c49';
        drawContactAO(proj, wx - 22, 0, wz - 20, 44, 40, 0.22);
        drawBox(proj, wx - 22, wyW, wz - 20, 44, 92, 40, tintColor(cTop, d), tintColor(cFront, d), tintColor(cRight, d), stroke, lw + 0.15);
        if (open > 0.15) {
          // Dark locker interior + glowing gear inside!
          poly([proj(wx - 17, wyW + 6, wz + 20.5), proj(wx + 17, wyW + 6, wz + 20.5), proj(wx + 17, wyW + 86, wz + 20.5), proj(wx - 17, wyW + 86, wz + 20.5)],
            '#1d282c', ink, 0.9);
          // Interior shelf & item (stopwatch for 50, kettlebell for 70)
          const itemP = proj(wx, wyW + 46, wz + 21);
          if (is50) {
            ctx.fillStyle = '#f8eed8';
            ctx.beginPath(); ctx.arc(itemP.x, itemP.y, Math.max(6, 10 * s), 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#e06c3c'; ctx.lineWidth = 2; ctx.stroke();
          } else {
            ctx.fillStyle = '#f0b84b';
            ctx.beginPath(); ctx.arc(itemP.x, itemP.y + 8 * s, Math.max(6, 9 * s), 0, Math.PI * 2); ctx.fill();
          }
          // Swung-open locker door on the left hinge
          const swing = Math.min(1, open) * 28;
          poly([
            proj(wx - 22, wyW + 4, wz + 20),
            proj(wx - 22 - swing * 0.4, wyW + 4, wz + 20 + swing),
            proj(wx - 22 - swing * 0.4, wyW + 88, wz + 20 + swing),
            proj(wx - 22, wyW + 88, wz + 20),
          ], tintColor(cTop, d), stroke, lw);
          drawGlow(itemP.x, itemP.y, 26 * s, 'rgba(255,220,130,ALPHA)', 0.42);
        } else {
          // Closed locker louvers + brass padlock + painted number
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
        // Glass citrus jar + stacked paper cups; jar opens and orange wedges fan out!
        const jarP = proj(wx + 16, wyW + 6, wz - 2);
        ctx.fillStyle = 'rgba(232, 248, 245, 0.72)';
        ctx.beginPath(); ctx.roundRect(jarP.x - 9 * s, jarP.y - 16 * s, 18 * s, 20 * s, 4 * s); ctx.fill();
        ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
        // Bright orange wedges inside jar
        ctx.fillStyle = '#f28c28';
        ctx.beginPath(); ctx.arc(jarP.x - 2 * s, jarP.y - 4 * s, 5 * s, 0, Math.PI * 2); ctx.arc(jarP.x + 4 * s, jarP.y - 8 * s, 4.5 * s, 0, Math.PI * 2); ctx.fill();
        // Cork lid on top (or popped off beside jar when opened!)
        ctx.fillStyle = '#a87444';
        if (open > 0.25) {
          ctx.fillRect(jarP.x + 12 * s, jarP.y - 2 * s, 10 * s, 5 * s);
        } else {
          ctx.fillRect(jarP.x - 7 * s, jarP.y - 20 * s, 14 * s, 5 * s);
        }
        for (const [cx, cz] of [[-22, -4], [-8, 0]]) {
          const cp = proj(wx + cx, wyW + 2, wz + cz);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath(); ctx.arc(cp.x, cp.y, Math.max(4.5, 6.2 * s), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke();
        }
        break;
      }
      case 'trail-map': {
        poly([proj(wx - 68, wyW - 32, wz), proj(wx + 68, wyW - 32, wz), proj(wx + 68, wyW + 34, wz), proj(wx - 68, wyW + 34, wz)],
          tintColor('#efe4c6', d), tintColor('#6b4528', d), 3);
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
        // Wooden credenza + chunky retro walnut CRT TV that switches ON with a glowing emerald screen!
        drawContactAO(proj, wx - 28, 0, wz - 22, 56, 44, 0.22);
        drawBox(proj, wx - 28, wyW, wz - 22, 56, 32, 44, tintColor('#b87e4c', d), tintColor('#885831', d), tintColor('#9c683d', d), ink, 1.25);
        // TV cabinet
        drawBox(proj, wx - 24, wyW + 32, wz - 18, 48, 42, 36, '#7a4a2d', '#54301b', '#663c24', stroke, lw + 0.2);
        // Rabbit-ear antennas on top
        const antBase = proj(wx, wyW + 74, wz);
        const antL = proj(wx - 16, wyW + 96, wz - 6), antR = proj(wx + 16, wyW + 98, wz + 4);
        ctx.strokeStyle = '#3b4348'; ctx.lineWidth = Math.max(1.5, 2 * s);
        ctx.beginPath(); ctx.moveTo(antBase.x, antBase.y); ctx.lineTo(antL.x, antL.y); ctx.moveTo(antBase.x, antBase.y); ctx.lineTo(antR.x, antR.y); ctx.stroke();
        // CRT Screen face (+Z face)
        const scrPts = [proj(wx - 18, wyW + 38, wz + 18.6), proj(wx + 10, wyW + 38, wz + 18.6), proj(wx + 10, wyW + 68, wz + 18.6), proj(wx - 18, wyW + 68, wz + 18.6)];
        if (open > 0.15) {
          poly(scrPts, '#163c30', ink, 1.1);
          const sc = proj(wx - 4, wyW + 53, wz + 19);
          // Bright CRT detective radar + scanline pulse
          ctx.strokeStyle = '#74f7b2'; ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sc.x - 10 * s, sc.y - 4 * s); ctx.lineTo(sc.x + 10 * s, sc.y - 4 * s);
          ctx.moveTo(sc.x - 10 * s, sc.y + 3 * s); ctx.lineTo(sc.x + 6 * s, sc.y + 3 * s);
          ctx.stroke();
          drawGlow(sc.x, sc.y, 44 * s, 'rgba(116,247,178,ALPHA)', (0.42 + mood.lampGlow * 0.4) * Math.min(1, open));
        } else {
          // Dark powered-off glossy CRT glass with subtle diagonal glare
          poly(scrPts, '#222b2e', ink, 1.1);
          const gl1 = proj(wx - 14, wyW + 62, wz + 19), gl2 = proj(wx - 4, wyW + 50, wz + 19);
          ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(gl1.x, gl1.y); ctx.lineTo(gl2.x, gl2.y); ctx.stroke();
        }
        // Rotary TV dials on right bezel
        for (const dy of [58, 47]) {
          const dp = proj(wx + 17, wyW + dy, wz + 19);
          ctx.fillStyle = '#e5c687';
          ctx.beginPath(); ctx.arc(dp.x, dp.y, Math.max(2.2, 3.2 * s), 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'podcast-booth': {
        drawContactAO(proj, wx - 36, 0, wz - 22, 72, 44, 0.22);
        drawBox(proj, wx - 36, wyW - 54, wz - 22, 72, 46, 44, '#c48d5a', '#91623a', '#a67448', stroke, lw);
        drawBox(proj, wx - 22, wyW - 8, wz - 14, 44, 18, 22, '#3a4952', '#263238', '#303e46', stroke, lw);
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
        if (open > 0.2) drawGlow(mHead.x, mHead.y, 24 * s, 'rgba(240,95,75,ALPHA)', 0.45);
        break;
      }
      case 'glass-jar': {
        // Corked Glass Terrarium Jar -> cork pops off & lush flower blooms!
        drawBox(proj, wx - 16, wyW - 2, wz - 16, 32, 7, 32, '#8b5e3c', '#634027', '#764d30', stroke, lw);
        ctx.fillStyle = 'rgba(205, 240, 234, 0.56)';
        ctx.beginPath(); ctx.roundRect(p.x - 13 * s, p.y - 30 * s, 26 * s, 26 * s, 7 * s); ctx.fill();
        ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
        if (open > 0.2) {
          // Cork set beside jar + blooming sprout & flower!
          ctx.fillStyle = '#a87444';
          ctx.fillRect(p.x + 15 * s, p.y - 8 * s, 9 * s, 6 * s);
          ctx.fillStyle = '#4c8f59';
          ctx.beginPath(); ctx.arc(p.x, p.y - 16 * s, Math.max(5, 8.5 * s), 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#f5c24c';
          ctx.beginPath(); ctx.arc(p.x, p.y - 25 * s, Math.max(3, 5 * s), 0, Math.PI * 2); ctx.fill();
        } else {
          // Cork stopper on top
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
        drawContactAO(proj, wx - 18, 0, wz - 18, 36, 36, 0.2);
        drawBox(proj, wx - 18, wyW - 44, wz - 18, 36, 46, 36, '#e07a5f', '#b2523a', '#c8644a', stroke, lw);
        const dome = proj(wx, wyW + 16, wz);
        ctx.fillStyle = 'rgba(235, 248, 250, 0.74)';
        ctx.beginPath(); ctx.arc(dome.x, dome.y, Math.max(12, 20 * s), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = stroke; ctx.lineWidth = 1.3; ctx.stroke();
        const caps = [[-6, 4, '#f2cc8f'], [6, 5, '#81b29a'], [0, -5, '#e07a5f'], [-7, -4, '#7aa7c7'], [7, -4, '#d98fb3']];
        for (const [cx, cy, col] of caps) {
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(dome.x + cx * s, dome.y + cy * s, Math.max(3, 5 * s), 0, Math.PI * 2); ctx.fill();
        }
        // Dropped capsule resting in front tray once cranked!
        if (open > 0.2) {
          const drop = proj(wx, wyW - 34, wz + 22);
          ctx.fillStyle = '#ffd166';
          ctx.beginPath(); ctx.arc(drop.x, drop.y, Math.max(4, 6 * s), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.stroke();
        }
        break;
      }
      case 'poetry-board': {
        poly([proj(wx, wyW - 26, wz - 42), proj(wx, wyW - 26, wz + 42), proj(wx, wyW + 28, wz + 42), proj(wx, wyW + 28, wz - 42)],
          tintColor('#d8eadf', d), stroke, lw + 0.5);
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
        drawBox(proj, wx - 12, wyW, wz - 12, 24, 16, 24, '#e6c596', '#b88d58', '#cca26d', stroke, lw);
      }
    }

    // Subtle discovery cue ONLY if hinted (or tiny golden glint for undiscovered secrets — NO text clutter!)
    if (isActiveRoom && (isHinted || (isSecret && !isDiscovered))) {
      const bob = state.reducedMotion ? 0 : Math.sin(state.t * 3.1 + entry.x) * 3 * s;
      drawSparkle(p.x + 12 * s, p.y - 22 * s + bob, Math.max(4, (isHinted ? 9.5 : 6) * s), '#f5b83d');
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

      // ZERO always-on object names! Show a subtle pill ONLY on hover, active selection, or active hint!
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

    // Glance eyes gently toward hovered object!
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

    // Contact shadow
    ctx.fillStyle = 'rgba(34, 24, 18, 0.22)';
    ctx.beginPath(); ctx.ellipse(0, 14 + hop * 0.4, 18, 7.5, 0, 0, Math.PI * 2); ctx.fill();

    // Plump dumpling body
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, 0, 20, 17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#241b16'; ctx.lineWidth = 2.2; ctx.stroke();

    // Mood-reactive & glance-tracking eyes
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

    // Room-themed accessory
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

    // Tiny curious "?" bubble over Tuanzi when glancing at an unopened object!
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
      drawSparkle(pt.x, pt.y, pt.size * alpha + 1.5, pt.color);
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

    // Subtle warm paper vignette around viewport edges for cozy diorama framing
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
      const bridge1 = [proj(-102, -4, -172), proj(102, -4, -172), proj(102, -4, -142), proj(-102, -4, -142)];
      const bridge2 = [proj(-24, -4, 14), proj(24, -4, 14), proj(24, -4, 138), proj(-24, -4, 138)];
      poly(bridge1, '#c8ab7c', mood.ink, 1.1);
      poly(bridge2, '#c8ab7c', mood.ink, 1.1);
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

    drawParticles(state);
    drawOverviewRoomBadges(proj, houseData.rooms, state, lang);
    drawLabels(w, h, state, mood);

    // Polished soft room transition veil
    if (state.roomTransition > 0.01 && !state.reducedMotion) {
      ctx.fillStyle = state.mood === 'lamp'
        ? `rgba(18, 24, 36, ${(state.roomTransition * 0.48).toFixed(2)})`
        : `rgba(244, 234, 214, ${(state.roomTransition * 0.45).toFixed(2)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  return { resize, render };
}
