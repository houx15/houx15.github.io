// Hand-crafted 3D isometric cutaway diorama renderer for /lab/house/
// Style A: Warm Inked Woodcut Diorama (honey wood, espresso outlines, sunlit/rainy/lamp moods)

const ROOM_OFFSETS = {
  study: { ox: -270, oz: -155 },
  sports: { ox: 270, oz: -155 },
  fun: { ox: 0, oz: 295 },
};

const MOODS = {
  sunlit: {
    bgTop: '#f5ecda',
    bgBot: '#e4d3b4',
    winSky: '#8fc0d1',
    winAccent: '#f9dc92',
    wallFront: '#f6eedb',
    wallSide: '#eadbc2',
    wallTop: '#e3d2b5',
    lampGlow: 0.14,
    ambientDark: 0,
    ink: '#32231a',
    labelBg: 'rgba(255, 251, 243, 0.96)',
    labelInk: '#241a14',
    titleInk: '#2c1e16',
  },
  rainy: {
    bgTop: '#d7e0e2',
    bgBot: '#bfc9cd',
    winSky: '#5c7785',
    winAccent: '#9eb8c4',
    wallFront: '#ebe7dc',
    wallSide: '#ddd7c9',
    wallTop: '#cfc8b8',
    lampGlow: 0.52,
    ambientDark: 0.08,
    ink: '#29211b',
    labelBg: 'rgba(252, 250, 245, 0.96)',
    labelInk: '#1e1915',
    titleInk: '#1e282d',
  },
  lamp: {
    bgTop: '#1c2334',
    bgBot: '#293044',
    winSky: '#162138',
    winAccent: '#f8e09e',
    wallFront: '#d9c6a8',
    wallSide: '#c3ae8e',
    wallTop: '#ab9576',
    lampGlow: 0.88,
    ambientDark: 0.28,
    ink: '#241912',
    labelBg: 'rgba(29, 24, 21, 0.94)',
    labelInk: '#fff7e8',
    titleInk: '#fff5e2',
  },
};

const ROOM_WALL_TINTS = {
  study: { floor: '#d6ac77', floorSide: '#a57949', floorRight: '#8d6439', wallA: '#f6eedb', wallB: '#eadbc2' },
  sports: { floor: '#cfa87d', floorSide: '#99754f', floorRight: '#81603e', wallA: '#eef1e8', wallB: '#dfe5d8' },
  fun: { floor: '#e2c294', floorSide: '#b08b5c', floorRight: '#967247', wallA: '#fbf0e8', wallB: '#f1dfd6' },
};

export function getRoomOffset(roomId) {
  return ROOM_OFFSETS[roomId] || { ox: 0, oz: 0 };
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
    const baseSpan = isOverview ? (portrait ? 920 : 1120) : (portrait ? 430 : 480);
    const scaleBase = Math.min(w / baseSpan, h / (isOverview ? 760 : 460)) * state.zoom;
    const cx = w * 0.5 - (w > 780 ? state.panelShift * Math.min(210, w * 0.21) : 0);
    const cy = h * (portrait ? 0.54 : 0.57) - (w <= 780 ? state.panelShift * h * 0.14 : 0);

    return function project(wx, wy, wz) {
      const dx = wx - state.focusX;
      const dz = wz - state.focusZ;
      const rx = dx * ca - dz * sa;
      const rz = dx * sa + dz * ca;
      const sy = wy * cp - rz * sp;
      const depth = rz * cp + wy * sp;
      return {
        x: cx + rx * scaleBase,
        y: cy - sy * scaleBase,
        s: scaleBase,
        depth,
      };
    };
  }

  function poly(pts, fill, stroke, lw = 1.35) {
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

  function drawBox(proj, x, y, z, dx, dy, dz, cTop, cFrontZ, cRightX, ink, lw = 1.25) {
    const p000 = proj(x, y, z);
    const p100 = proj(x + dx, y, z);
    const p101 = proj(x + dx, y, z + dz);
    const p001 = proj(x, y, z + dz);
    const p010 = proj(x, y + dy, z);
    const p110 = proj(x + dx, y + dy, z);
    const p111 = proj(x + dx, y + dy, z + dz);
    const p011 = proj(x, y + dy, z + dz);
    // Visible faces for standard +X/+Z cutaway view
    poly([p001, p101, p111, p011], cFrontZ, ink, lw);
    poly([p100, p101, p111, p110], cRightX, ink, lw);
    poly([p010, p110, p111, p011], cTop, ink, lw);
  }

  function tintColor(hex, darkAmt) {
    if (!darkAmt || !hex || !hex.startsWith('#') || hex.length !== 7) return hex;
    const r = Math.round(parseInt(hex.slice(1, 3), 16) * (1 - darkAmt));
    const g = Math.round(parseInt(hex.slice(3, 5), 16) * (1 - darkAmt));
    const b = Math.round(parseInt(hex.slice(5, 7), 16) * (1 - darkAmt));
    return `rgb(${r},${g},${b})`;
  }

  function drawGlow(x, y, radius, color, alpha) {
    if (alpha <= 0.01) return;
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
    ctx.quadraticCurveTo(r * 0.18, -r * 0.18, r, 0);
    ctx.quadraticCurveTo(r * 0.18, r * 0.18, 0, r);
    ctx.quadraticCurveTo(-r * 0.18, r * 0.18, -r, 0);
    ctx.quadraticCurveTo(-r * 0.18, -r * 0.18, 0, -r);
    ctx.fill();
    ctx.restore();
  }

  function drawRoomShell(proj, roomId, state, mood) {
    const { ox, oz } = getRoomOffset(roomId);
    const pal = ROOM_WALL_TINTS[roomId];
    const d = mood.ambientDark;
    const ink = mood.ink;
    const isDimmed = state.room !== 'overview' && state.room !== roomId;

    ctx.save();
    if (isDimmed) ctx.globalAlpha = 0.24;

    // Soft architectural ground shadow
    const shPts = [proj(ox - 185, -16, oz - 165), proj(ox + 185, -16, oz - 165), proj(ox + 185, -16, oz + 165), proj(ox - 185, -16, oz + 165)];
    poly(shPts, 'rgba(34, 24, 18, 0.18)', null, 0);

    // Floor slab
    drawBox(
      proj, ox - 172, -16, oz - 162, 344, 16, 324,
      tintColor(pal.floor, d),
      tintColor(pal.floorSide, d),
      tintColor(pal.floorRight, d),
      ink, 1.4
    );

    // Floorboard lines
    ctx.strokeStyle = 'rgba(72, 46, 24, 0.18)';
    ctx.lineWidth = 1;
    for (let x = -142; x <= 142; x += 28) {
      const a = proj(ox + x, 0.5, oz - 160);
      const b = proj(ox + x, 0.5, oz + 160);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Back wall along z = -162 (faces +z) & left wall along x = -172 (faces +x)
    drawBox(
      proj, ox - 172, 0, oz - 174, 344, 188, 12,
      tintColor(mood.wallTop, d * 0.4),
      tintColor(pal.wallA, d),
      tintColor(pal.wallB, d),
      ink, 1.35
    );
    drawBox(
      proj, ox - 184, 0, oz - 174, 12, 188, 336,
      tintColor(mood.wallTop, d * 0.4),
      tintColor(pal.wallB, d),
      tintColor(pal.wallB, d * 0.9),
      ink, 1.35
    );

    // Baseboard trim
    poly([proj(ox - 172, 0, oz - 161), proj(ox + 172, 0, oz - 161), proj(ox + 172, 11, oz - 161), proj(ox - 172, 11, oz - 161)],
      tintColor('#b08456', d), ink, 0.9);
    poly([proj(ox - 171, 0, oz - 161), proj(ox - 171, 0, oz + 162), proj(ox - 171, 11, oz + 162), proj(ox - 171, 11, oz - 161)],
      tintColor('#9b7247', d), ink, 0.9);

    // Room-specific floor rugs & wall architecture
    if (roomId === 'study') {
      // Woven warm terracotta rug
      poly([proj(ox - 84, 1, oz - 48), proj(ox + 104, 1, oz - 48), proj(ox + 104, 1, oz + 104), proj(ox - 84, 1, oz + 104)],
        tintColor('#b55438', d), ink, 1.1);
      poly([proj(ox - 72, 1.5, oz - 36), proj(ox + 92, 1.5, oz - 36), proj(ox + 92, 1.5, oz + 92), proj(ox - 72, 1.5, oz + 92)],
        tintColor('#ecd1a4', d), tintColor('#8a3c25', d), 1.1);

      // Large study window on back wall
      const winPts = [proj(ox + 2, 62, oz - 161), proj(ox + 124, 62, oz - 161), proj(ox + 124, 162, oz - 161), proj(ox + 2, 162, oz - 161)];
      poly(winPts, mood.winSky, tintColor('#5b3c25', d), 3.2);
      // Window exterior scene (sun/moon, trees, rain)
      ctx.save();
      ctx.beginPath();
      winPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.clip();
      const skyDot = proj(ox + 92, 138, oz - 161);
      ctx.fillStyle = mood.winAccent;
      ctx.beginPath();
      ctx.arc(skyDot.x, skyDot.y, Math.max(5, 11 * skyDot.s), 0, Math.PI * 2);
      ctx.fill();
      // Distant garden treetops outside window
      const treeA = proj(ox + 28, 76, oz - 161);
      const treeB = proj(ox + 68, 80, oz - 161);
      ctx.fillStyle = state.mood === 'lamp' ? '#243a35' : '#5f8b65';
      ctx.beginPath();
      ctx.arc(treeA.x, treeA.y, Math.max(8, 22 * treeA.s), 0, Math.PI * 2);
      ctx.arc(treeB.x, treeB.y, Math.max(10, 26 * treeB.s), 0, Math.PI * 2);
      ctx.fill();
      // Animated raindrops when Rainy
      if (state.mood === 'rainy') {
        ctx.strokeStyle = 'rgba(235, 246, 255, 0.58)';
        ctx.lineWidth = 1.2;
        for (let r = 0; r < 14; r++) {
          const rx = ox + 8 + ((r * 23) % 112);
          const ry = 160 - (((r * 19 + (state.reducedMotion ? 0 : state.t * 88)) % 98));
          const a = proj(rx, ry, oz - 161);
          const b = proj(rx - 3, ry - 11, oz - 161);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      ctx.restore();
      // Window mullions
      const mh1 = proj(ox + 2, 112, oz - 161), mh2 = proj(ox + 124, 112, oz - 161);
      const mv1 = proj(ox + 63, 62, oz - 161), mv2 = proj(ox + 63, 162, oz - 161);
      ctx.strokeStyle = tintColor('#5b3c25', d);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(mh1.x, mh1.y); ctx.lineTo(mh2.x, mh2.y);
      ctx.moveTo(mv1.x, mv1.y); ctx.lineTo(mv2.x, mv2.y);
      ctx.stroke();

      // Sunbeam shaft on floor (sunlit mood)
      if (state.mood === 'sunlit') {
        poly([proj(ox + 2, 62, oz - 161), proj(ox + 124, 62, oz - 161), proj(ox + 114, 2, oz + 36), proj(ox - 12, 2, oz + 36)],
          'rgba(255, 226, 152, 0.22)', null, 0);
      }

      // Tall Walnut Bookshelf (housing NLP Atlas, Policy Scroll & Secret Tilted Book)
      drawBox(proj, ox - 168, 0, oz - 134, 34, 162, 128,
        tintColor('#8c5a37', d), tintColor('#6b4125', d), tintColor('#9a6640', d), ink, 1.3);
      const bookCols = ['#b54832', '#2f6b78', '#d49a3a', '#4f7a57', '#7b4e6b', '#c66f3d', '#3e5c76'];
      for (let shelf = 0; shelf < 4; shelf++) {
        const sy = 16 + shelf * 36;
        // Dark shelf backing
        poly([proj(ox - 134, sy, oz - 126), proj(ox - 134, sy, oz - 12), proj(ox - 134, sy + 28, oz - 12), proj(ox - 134, sy + 28, oz - 126)],
          tintColor('#432716', d), null, 0);
        for (let b = 0; b < 8; b++) {
          const bz = oz - 124 + b * 13.5;
          const bh = 21 + ((b * 5 + shelf * 3) % 7);
          const isSecretBook = shelf === 3 && b === 7;
          const bxOffset = isSecretBook ? 9 : 0;
          const col = isSecretBook ? '#d63e2d' : bookCols[(b + shelf * 2) % bookCols.length];
          drawBox(proj, ox - 144 + bxOffset, sy, bz, 12, bh, 10.5,
            tintColor(col, d * 0.7), tintColor(col, d + 0.1), tintColor(col, d), ink, 0.85);
        }
      }

      // Main Study Desk under the window
      drawBox(proj, ox - 102, 0, oz - 134, 236, 56, 70,
        tintColor('#bb814f', d), tintColor('#8a5933', d), tintColor('#9e693e', d), ink, 1.35);
      // Recessed leg space under desk
      poly([proj(ox - 88, 0, oz - 63.5), proj(ox + 120, 0, oz - 63.5), proj(ox + 120, 44, oz - 63.5), proj(ox - 88, 44, oz - 63.5)],
        tintColor('#54341d', d), ink, 0.9);
      // Warm brass desk lamp
      const lpBase = proj(ox - 6, 56, oz - 124);
      const lpTop = proj(ox + 6, 104, oz - 122);
      ctx.strokeStyle = tintColor('#c79438', d * 0.5);
      ctx.lineWidth = Math.max(2, 3 * lpBase.s);
      ctx.beginPath();
      ctx.moveTo(lpBase.x, lpBase.y);
      ctx.lineTo(lpTop.x - 10 * lpBase.s, lpTop.y + 12 * lpBase.s);
      ctx.lineTo(lpTop.x + 4 * lpBase.s, lpTop.y);
      ctx.stroke();
      ctx.fillStyle = '#e5aa3e';
      ctx.beginPath();
      ctx.arc(lpTop.x + 6 * lpBase.s, lpTop.y + 4 * lpBase.s, Math.max(5, 9 * lpBase.s), Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.stroke();
      drawGlow(lpTop.x + 8 * lpBase.s, lpTop.y + 24 * lpBase.s, Math.max(30, 62 * lpBase.s), 'rgba(255,212,126,ALPHA)', mood.lampGlow * 0.7);

      // Research Side Table (front-right: Survey stack + Phone + Referee Clipboard + CFPS Ledger)
      drawBox(proj, ox + 62, 0, oz + 22, 92, 40, 74,
        tintColor('#c8925d', d), tintColor('#96663c', d), tintColor('#a97648', d), ink, 1.3);

      // Flashcard / Vocab Low Table (front-left)
      drawBox(proj, ox - 128, 0, oz + 16, 74, 40, 56,
        tintColor('#c8925d', d), tintColor('#96663c', d), tintColor('#a97648', d), ink, 1.25);

      // Small Evidence Scale Stand (center-front)
      drawBox(proj, ox - 32, 0, oz + 52, 46, 40, 42,
        tintColor('#b88352', d), tintColor('#8a5d36', d), tintColor('#9c6b40', d), ink, 1.2);

      // Potted Monstera Plant in back-left corner
      drawBox(proj, ox - 160, 0, oz - 156, 22, 22, 22,
        tintColor('#c46444', d), tintColor('#9d492d', d), tintColor('#b05638', d), ink, 1.1);
      const pl = proj(ox - 149, 28, oz - 145);
      ctx.fillStyle = tintColor('#4a7f56', d);
      for (const [dx, dy] of [[-8, -10], [8, -12], [0, -18], [-12, -2], [11, -3]]) {
        ctx.beginPath();
        ctx.ellipse(pl.x + dx * pl.s, pl.y + dy * pl.s, 7 * pl.s, 4 * pl.s, dx * 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (roomId === 'sports') {
      // CrossFit charcoal rubber gym mat on right half
      poly([proj(ox + 18, 1, oz - 54), proj(ox + 148, 1, oz - 54), proj(ox + 148, 1, oz + 114), proj(ox + 18, 1, oz + 114)],
        tintColor('#3a4449', d), ink, 1.2);
      // Warm trail-runner woven mat under aid station
      poly([proj(ox - 122, 1, oz - 42), proj(ox + 8, 1, oz - 42), proj(ox + 8, 1, oz + 96), proj(ox - 122, 1, oz + 96)],
        tintColor('#d8b888', d), tintColor('#2f6b78', d), 1.1);

      // Race-bib & Medal Rack on left wall (DALIAN 050, UTSS 070, UTMB, TRI)
      drawBox(proj, ox - 168, 92, oz - 108, 8, 56, 118,
        tintColor('#8b5c38', d), tintColor('#6c4427', d), tintColor('#9d6b43', d), ink, 1.2);
      const bibs = ['#fffaf0', '#ffe8b6', '#e0f0f4', '#f8dfd7'];
      bibs.forEach((col, idx) => {
        const bz = oz - 98 + idx * 26;
        poly([proj(ox - 159, 102, bz), proj(ox - 159, 102, bz + 20), proj(ox - 159, 134, bz + 20), proj(ox - 159, 134, bz)],
          tintColor(col, d * 0.7), ink, 0.9);
      });

      // Leaning Trekking Poles & Yellow Trail Vest on left-front
      const poleBot = proj(ox - 146, 2, oz + 48), poleTop = proj(ox - 156, 98, oz + 36);
      ctx.strokeStyle = tintColor('#425760', d);
      ctx.lineWidth = Math.max(2, 2.5 * poleBot.s);
      ctx.beginPath();
      ctx.moveTo(poleBot.x, poleBot.y); ctx.lineTo(poleTop.x, poleTop.y);
      ctx.moveTo(poleBot.x + 6 * poleBot.s, poleBot.y + 3 * poleBot.s); ctx.lineTo(poleTop.x + 6 * poleBot.s, poleTop.y + 2 * poleBot.s);
      ctx.stroke();

      // Wall-mounted Road Bike Wheel on back-right wall
      const wh = proj(ox + 116, 118, oz - 158);
      ctx.strokeStyle = tintColor('#28343b', d);
      ctx.lineWidth = Math.max(2, 3.2 * wh.s);
      ctx.beginPath();
      ctx.ellipse(wh.x, wh.y, 24 * wh.s, 28 * wh.s, -0.22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(wh.x, wh.y, 18 * wh.s, 21 * wh.s, -0.22, 0, Math.PI * 2);
      ctx.stroke();

      // Aid-station folding camp table in center (draw X-legs first, then tabletop on top!)
      for (const lx of [-48, 28]) {
        const a = proj(ox + lx, 0, oz - 10), b = proj(ox + lx, 36, oz + 46);
        const c = proj(ox + lx, 0, oz + 46), e = proj(ox + lx, 36, oz - 10);
        ctx.strokeStyle = tintColor('#5b6469', d);
        ctx.lineWidth = Math.max(1.5, 2.2 * a.s);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.moveTo(c.x, c.y); ctx.lineTo(e.x, e.y); ctx.stroke();
      }
      drawBox(proj, ox - 56, 36, oz - 16, 92, 6, 68,
        tintColor('#f2e8d2', d), tintColor('#bfb49c', d), tintColor('#d1c6ae', d), ink, 1.3);
      // Aid-station teal cloth runner strip
      poly([proj(ox - 52, 42.5, oz + 8), proj(ox + 34, 42.5, oz + 8), proj(ox + 34, 42.5, oz + 28), proj(ox - 52, 42.5, oz + 28)],
        tintColor('#2f6b78', d), null, 0);
      // Aid-station canopy pennant string overhead
      const stA = proj(ox - 160, 168, oz - 154), stB = proj(ox + 150, 168, oz - 154);
      ctx.strokeStyle = tintColor('#5b4636', d);
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(stA.x, stA.y); ctx.quadraticCurveTo((stA.x + stB.x) * 0.5, (stA.y + stB.y) * 0.5 + 16 * stA.s, stB.x, stB.y); ctx.stroke();
      const flagCols = ['#e07a5f', '#f2cc8f', '#2f6b78', '#81b29a'];
      for (let f = 1; f <= 8; f++) {
        const t = f / 9;
        const fx = stA.x + (stB.x - stA.x) * t;
        const fy = stA.y + (stB.y - stA.y) * t + Math.sin(t * Math.PI) * 10 * stA.s;
        ctx.fillStyle = flagCols[f % flagCols.length];
        ctx.beginPath();
        ctx.moveTo(fx - 5 * stA.s, fy);
        ctx.lineTo(fx + 5 * stA.s, fy);
        ctx.lineTo(fx, fy + 11 * stA.s);
        ctx.closePath();
        ctx.fill();
      }
    } else if (roomId === 'fun') {
      // Playful pastel striped rug
      poly([proj(ox - 104, 1, oz - 48), proj(ox + 108, 1, oz - 48), proj(ox + 108, 1, oz + 102), proj(ox - 104, 1, oz + 102)],
        tintColor('#f2c89b', d), ink, 1.1);
      poly([proj(ox - 92, 1.5, oz - 36), proj(ox + 96, 1.5, oz - 36), proj(ox + 96, 1.5, oz + 90), proj(ox - 92, 1.5, oz + 90)],
        tintColor('#f9e7cf', d), tintColor('#c46982', d), 1.1);

      // Fairy string lights across both back walls
      const fA = proj(ox - 166, 166, oz + 108), fB = proj(ox - 166, 168, oz - 158), fC = proj(ox + 158, 166, oz - 158);
      ctx.strokeStyle = tintColor('#614b46', d);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(fA.x, fA.y); ctx.lineTo(fB.x, fB.y); ctx.lineTo(fC.x, fC.y); ctx.stroke();
      const bulbCols = ['#ffd166', '#ef767a', '#64b6ac', '#f4a261'];
      for (let i = 1; i <= 7; i++) {
        const t = i / 8;
        const bx = fB.x + (fC.x - fB.x) * t;
        const by = fB.y + (fC.y - fB.y) * t + Math.sin(t * Math.PI) * 9 * fB.s;
        drawGlow(bx, by, 14 * fB.s, 'rgba(255,214,120,ALPHA)', 0.25 + mood.lampGlow * 0.55);
        ctx.fillStyle = bulbCols[i % bulbCols.length];
        ctx.beginPath(); ctx.arc(bx, by, Math.max(2.5, 3.6 * fB.s), 0, Math.PI * 2); ctx.fill();
      }

      // Animated Mini Ferris Wheel on back-center shelf (pure fun delight!)
      const fw = proj(ox + 26, 130, oz - 148);
      const fwR = Math.max(12, 24 * fw.s);
      ctx.strokeStyle = tintColor('#c25c42', d);
      ctx.lineWidth = Math.max(1.5, 2 * fw.s);
      ctx.beginPath();
      ctx.moveTo(fw.x - fwR * 0.55, fw.y + fwR * 1.15);
      ctx.lineTo(fw.x, fw.y);
      ctx.lineTo(fw.x + fwR * 0.55, fw.y + fwR * 1.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(fw.x, fw.y, fwR, 0, Math.PI * 2);
      ctx.stroke();
      const rot = state.reducedMotion ? 0.4 : state.t * 0.7;
      for (let k = 0; k < 6; k++) {
        const ang = rot + (k * Math.PI) / 3;
        const gx = fw.x + Math.cos(ang) * fwR;
        const gy = fw.y + Math.sin(ang) * fwR;
        ctx.strokeStyle = 'rgba(90,62,48,0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(fw.x, fw.y); ctx.lineTo(gx, gy); ctx.stroke();
        ctx.fillStyle = bulbCols[k % bulbCols.length];
        ctx.beginPath(); ctx.arc(gx, gy + 2 * fw.s, Math.max(2.4, 3.8 * fw.s), 0, Math.PI * 2); ctx.fill();
      }

      // Mini Trampoline in front-left corner
      const tr = proj(ox - 84, 8, oz + 64);
      ctx.fillStyle = tintColor('#374657', d);
      ctx.beginPath(); ctx.ellipse(tr.x, tr.y, 32 * tr.s, 17 * tr.s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = tintColor('#e06c58', d); ctx.lineWidth = Math.max(2, 3.5 * tr.s); ctx.stroke();

      // Side shelf tables for Terrarium & Hourglass
      drawBox(proj, ox + 82, 0, oz + 24, 56, 38, 52,
        tintColor('#d29d6a', d), tintColor('#a17045', d), tintColor('#b48152', d), ink, 1.2);
      drawBox(proj, ox - 8, 0, oz + 48, 48, 38, 44,
        tintColor('#d29d6a', d), tintColor('#a17045', d), tintColor('#b48152', d), ink, 1.2);
    }

    ctx.restore();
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
        // Front floor threshold mat with glowing directional stepping stone
        wx = ox + 2; wy = 4; wz = oz + 144;
        pts = [proj(ox - 34, 2, oz + 128), proj(ox + 38, 2, oz + 128), proj(ox + 38, 2, oz + 158), proj(ox - 34, 2, oz + 158)];
      }

      const id = `door:${roomId}:${door.to}`;
      const isHovered = state.hoveredId === id;
      const center = proj(wx, wy, wz);
      const fillCol = door.side === 'front'
        ? (isHovered ? '#f0b649' : tintColor('#e4c082', d))
        : (isHovered ? '#f0b649' : tintColor('#6b472d', d));
      poly(pts, fillCol, isHovered ? '#ffffff' : ink, isHovered ? 2.2 : 1.4);

      if (door.side !== 'front') {
        // Warm light peeking through the doorway
        const glowP = proj(wx, wy + 8, wz);
        drawGlow(glowP.x, glowP.y, Math.max(18, 36 * glowP.s), 'rgba(255,216,130,ALPHA)', isHovered ? 0.65 : 0.28);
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
          y: center.y - (door.side === 'front' ? 16 : 36 * center.s),
          priority: isHovered ? 3 : 1,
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
    const p = proj(wx, wy, wz);
    const s = p.s;
    const ink = mood.ink;
    const d = mood.ambientDark;
    const isHovered = state.hoveredId === entry.id;
    const isSelected = state.selectedId === entry.id;
    const isHinted = state.hintedSecretId === entry.id;
    const isFound = isSecret && state.foundSecrets.has(entry.id);
    const isActiveRoom = state.room === entry.room;

    ctx.save();
    if (state.room !== 'overview' && !isActiveRoom) ctx.globalAlpha = 0.24;

    // Pulse halo when hovered, selected, or hinted
    if (isHovered || isSelected || isHinted) {
      const pulse = state.reducedMotion ? 1.2 : 1.1 + 0.18 * Math.sin(state.t * 5);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 4 * s, 22 * s * pulse, 12 * s * pulse, 0, 0, Math.PI * 2);
      ctx.strokeStyle = isHinted ? '#f2b84b' : (isSelected ? '#d65a31' : '#ffffff');
      ctx.lineWidth = isHinted ? 3 : 2.2;
      ctx.stroke();
    }

    const stroke = isHovered ? '#f2b84b' : ink;
    const lw = isHovered ? 1.9 : 1.15;

    // Bespoke recognizable miniature silhouettes for each object kind!
    switch (entry.kind) {
      case 'monitor': {
        drawBox(proj, wx - 28, wy, wz - 5, 56, 38, 7, '#434f56', '#2c353b', '#364148', stroke, lw);
        poly([proj(wx - 24, wy + 5, wz + 2.5), proj(wx + 24, wy + 5, wz + 2.5), proj(wx + 24, wy + 34, wz + 2.5), proj(wx - 24, wy + 34, wz + 2.5)],
          '#eaf5f1', ink, 0.9);
        // Tiny thinking cards on screen
        poly([proj(wx - 20, wy + 12, wz + 3), proj(wx - 2, wy + 12, wz + 3), proj(wx - 2, wy + 29, wz + 3), proj(wx - 20, wy + 29, wz + 3)], '#f2c179', null);
        poly([proj(wx + 2, wy + 12, wz + 3), proj(wx + 20, wy + 12, wz + 3), proj(wx + 20, wy + 29, wz + 3), proj(wx + 2, wy + 29, wz + 3)], '#8dc2cb', null);
        drawGlow(p.x, p.y - 16 * s, 34 * s, 'rgba(182,235,226,ALPHA)', mood.lampGlow * 0.45);
        break;
      }
      case 'eink': {
        drawBox(proj, wx - 14, wy, wz - 16, 28, 4, 34, '#f8f5eb', '#dcd5c3', '#c8c0ac', stroke, lw);
        poly([proj(wx - 11, wy + 4.4, wz - 13), proj(wx + 11, wy + 4.4, wz - 13), proj(wx + 11, wy + 4.4, wz + 14), proj(wx - 11, wy + 4.4, wz + 14)],
          '#ede8d8', null);
        // Highlight bar on e-ink page
        poly([proj(wx - 8, wy + 4.8, wz - 5), proj(wx + 8, wy + 4.8, wz - 5), proj(wx + 8, wy + 4.8, wz - 1), proj(wx - 8, wy + 4.8, wz - 1)],
          '#f2c96d', null);
        break;
      }
      case 'newspaper': {
        drawBox(proj, wx - 18, wy, wz - 14, 36, 4.5, 28, '#f4ebd4', '#d8ccb0', '#c7ba9c', stroke, lw);
        poly([proj(wx - 14, wy + 5, wz - 10), proj(wx + 14, wy + 5, wz - 10), proj(wx + 14, wy + 5, wz - 4), proj(wx - 14, wy + 5, wz - 4)],
          '#392c24', null);
        break;
      }
      case 'flashcard-box': {
        drawBox(proj, wx - 16, wy, wz - 12, 32, 16, 24, '#c78c52', '#8e5d31', '#a56e3d', stroke, lw);
        // Colorful JP/ES/FR divider tabs poking out
        drawBox(proj, wx - 13, wy + 14, wz - 8, 26, 7, 3, '#e07a5f', '#c26046', '#c26046', ink, 0.7);
        drawBox(proj, wx - 13, wy + 15, wz - 1, 26, 7, 3, '#f2cc8f', '#d4ae6f', '#d4ae6f', ink, 0.7);
        drawBox(proj, wx - 13, wy + 14, wz + 6, 26, 7, 3, '#4e949e', '#3a767f', '#3a767f', ink, 0.7);
        break;
      }
      case 'word-ring': {
        drawBox(proj, wx - 9, wy, wz - 7, 18, 5, 14, '#fffdf5', '#e2d9c2', '#d2c8b0', stroke, lw);
        ctx.strokeStyle = '#d49a3a'; ctx.lineWidth = Math.max(1.5, 2 * s);
        ctx.beginPath(); ctx.arc(p.x - 8 * s, p.y - 4 * s, 5 * s, 0, Math.PI * 2); ctx.stroke();
        break;
      }
      case 'laptop': {
        drawBox(proj, wx - 18, wy, wz - 10, 36, 3.5, 24, '#cbd2d6', '#9aa3a8', '#aeb7bc', stroke, lw);
        drawBox(proj, wx - 18, wy + 3, wz - 12, 36, 24, 3, '#46545c', '#2a353b', '#35424a', stroke, lw);
        poly([proj(wx - 15, wy + 6, wz - 8.5), proj(wx + 15, wy + 6, wz - 8.5), proj(wx + 15, wy + 24, wz - 8.5), proj(wx - 15, wy + 24, wz - 8.5)],
          '#1e3338', null);
        break;
      }
      case 'pinboard': {
        poly([proj(wx - 38, wy - 22, wz), proj(wx + 38, wy - 22, wz), proj(wx + 38, wy + 24, wz), proj(wx - 38, wy + 24, wz)],
          tintColor('#c9945f', d), stroke, lw + 0.4);
        // Sticky notes + red thread
        const n1 = proj(wx - 22, wy + 6, wz + 1), n2 = proj(wx + 2, wy - 6, wz + 1), n3 = proj(wx + 22, wy + 8, wz + 1);
        ctx.strokeStyle = '#c43e2f'; ctx.lineWidth = Math.max(1.2, 1.5 * s);
        ctx.beginPath(); ctx.moveTo(n1.x, n1.y); ctx.lineTo(n2.x, n2.y); ctx.lineTo(n3.x, n3.y); ctx.stroke();
        for (const [pt, col] of [[n1, '#fde49c'], [n2, '#b9e2dc'], [n3, '#f7c5b8']]) {
          ctx.fillStyle = col;
          ctx.fillRect(pt.x - 6 * s, pt.y - 6 * s, 12 * s, 12 * s);
          ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.strokeRect(pt.x - 6 * s, pt.y - 6 * s, 12 * s, 12 * s);
        }
        break;
      }
      case 'whistle-log': {
        drawBox(proj, wx - 12, wy, wz - 10, 24, 5, 20, '#365864', '#243d46', '#2d4b56', stroke, lw);
        ctx.fillStyle = '#dfaa44';
        ctx.beginPath(); ctx.arc(p.x + 4 * s, p.y - 7 * s, 5.5 * s, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke();
        break;
      }
      case 'survey-phone': {
        // Paper survey stack on left + glowing phone feed on right
        drawBox(proj, wx - 22, wy, wz - 12, 24, 15, 22, '#fffdf6', '#e4ddc8', '#d4ccb6', stroke, lw);
        drawBox(proj, wx + 8, wy, wz - 10, 15, 4, 24, '#2a3c4f', '#1c2a38', '#223344', stroke, lw);
        poly([proj(wx + 10, wy + 4.4, wz - 8), proj(wx + 21, wy + 4.4, wz - 8), proj(wx + 21, wy + 4.4, wz + 11), proj(wx + 10, wy + 4.4, wz + 11)],
          '#7cc6e8', null);
        drawGlow(p.x + 12 * s, p.y - 3 * s, 20 * s, 'rgba(124,198,232,ALPHA)', 0.25 + mood.lampGlow * 0.4);
        break;
      }
      case 'clipboard-stamp': {
        drawBox(proj, wx - 12, wy, wz - 14, 24, 4, 28, '#9d683d', '#754b29', '#885932', stroke, lw);
        poly([proj(wx - 9, wy + 4.4, wz - 10), proj(wx + 9, wy + 4.4, wz - 10), proj(wx + 9, wy + 4.4, wz + 11), proj(wx - 9, wy + 4.4, wz + 11)],
          '#fffef9', null);
        // Red judge stamp beside clipboard
        drawBox(proj, wx + 13, wy, wz - 4, 10, 12, 10, '#c43e2f', '#922b20', '#ab3528', stroke, lw);
        break;
      }
      case 'ledger-lens': {
        drawBox(proj, wx - 15, wy, wz - 12, 28, 7, 22, '#3d6352', '#284538', '#315445', stroke, lw);
        // Brass magnifying loupe
        ctx.strokeStyle = '#d9a441'; ctx.lineWidth = Math.max(1.8, 2.5 * s);
        ctx.beginPath(); ctx.arc(p.x + 6 * s, p.y - 9 * s, 6.5 * s, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(p.x + 10 * s, p.y - 4 * s); ctx.lineTo(p.x + 17 * s, p.y + 3 * s); ctx.stroke();
        break;
      }
      case 'atlas-book': {
        drawBox(proj, wx - 8, wy, wz - 10, 18, 26, 18, '#2f6b78', '#204d57', '#275c68', stroke, lw);
        break;
      }
      case 'network-mobile': {
        // Hanging brass nodes
        const topP = proj(wx, wy + 34, wz);
        const swing = state.reducedMotion ? 0 : Math.sin(state.t * 1.4) * 5 * s;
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
        drawBox(proj, wx - 10, wy, wz - 14, 16, 12, 28, '#e8d7b2', '#c8b48c', '#d8c59e', stroke, lw);
        break;
      }
      case 'red-pen-pad': {
        drawBox(proj, wx - 15, wy, wz - 11, 30, 3.5, 22, '#fffaf0', '#e3d9c3', '#d4c9b0', stroke, lw);
        ctx.strokeStyle = '#c63f2f'; ctx.lineWidth = Math.max(1.5, 2 * s);
        ctx.beginPath(); ctx.moveTo(p.x - 8 * s, p.y - 3 * s); ctx.lineTo(p.x + 8 * s, p.y - 9 * s); ctx.stroke();
        break;
      }
      case 'balance-scale': {
        const base = proj(wx, wy + 2, wz);
        const top = proj(wx, wy + 26, wz);
        const tilt = state.reducedMotion ? 0.12 : Math.sin(state.t * 1.8) * 0.16;
        ctx.strokeStyle = '#c8953a'; ctx.lineWidth = Math.max(1.8, 2.4 * s);
        ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
        const lx = top.x - 16 * s, ly = top.y + tilt * 22 * s;
        const rx = top.x + 16 * s, ry = top.y - tilt * 22 * s;
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(rx, ry); ctx.stroke();
        ctx.fillStyle = '#e6ba5c';
        ctx.beginPath(); ctx.arc(lx, ly + 8 * s, 5.5 * s, 0, Math.PI); ctx.fill();
        ctx.beginPath(); ctx.arc(rx, ry + 8 * s, 5.5 * s, 0, Math.PI); ctx.fill();
        break;
      }
      case 'spiral-notebook': {
        drawBox(proj, wx - 13, wy, wz - 11, 26, 4.5, 22, '#f5f2e6', '#d8d2bf', '#c7c0ab', stroke, lw);
        poly([proj(wx - 11, wy + 4.8, wz - 9), proj(wx + 11, wy + 4.8, wz - 9), proj(wx + 11, wy + 4.8, wz + 9), proj(wx - 11, wy + 4.8, wz + 9)],
          '#e3edf0', null);
        break;
      }
      case 'photo-album': {
        drawBox(proj, wx - 15, wy, wz - 12, 30, 8, 24, '#7c3f32', '#572a20', '#693428', stroke, lw);
        poly([proj(wx - 8, wy + 8.4, wz - 6), proj(wx + 8, wy + 8.4, wz - 6), proj(wx + 8, wy + 8.4, wz + 6), proj(wx - 8, wy + 8.4, wz + 6)],
          '#f2d398', null);
        break;
      }
      case 'time-machine': {
        drawBox(proj, wx - 22, wy - 40, wz - 22, 44, 78, 44, '#c9933e', '#8c6122', '#a8782e', stroke, lw + 0.2);
        // Clock dial + glowing nixie tube year badge
        const dial = proj(wx + 22, wy + 6, wz);
        ctx.fillStyle = '#1f3138';
        ctx.beginPath(); ctx.arc(dial.x - 4 * s, dial.y, Math.max(8, 12 * s), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#f5d276'; ctx.lineWidth = 2; ctx.stroke();
        const handAng = state.reducedMotion ? -0.6 : state.t * 1.4;
        ctx.beginPath();
        ctx.moveTo(dial.x - 4 * s, dial.y);
        ctx.lineTo(dial.x - 4 * s + Math.cos(handAng) * 8 * s, dial.y + Math.sin(handAng) * 8 * s);
        ctx.stroke();
        drawGlow(dial.x - 4 * s, dial.y, 26 * s, 'rgba(245,204,102,ALPHA)', 0.28 + mood.lampGlow * 0.45);
        break;
      }
      case 'secret-book': {
        drawBox(proj, wx - 2, wy - 4, wz - 6, 16, 26, 11, '#d93f2b', '#a32819', '#bc3322', stroke, lw + 0.3);
        break;
      }
      case 'tea-mug': {
        ctx.fillStyle = '#c85a3a';
        ctx.beginPath(); ctx.roundRect(p.x - 7 * s, p.y - 12 * s, 14 * s, 14 * s, 3 * s); ctx.fill();
        ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke();
        // Rising steam wisps
        const drift = state.reducedMotion ? 0 : Math.sin(state.t * 2.5) * 3 * s;
        ctx.strokeStyle = 'rgba(255,255,255,0.78)'; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(p.x - 2 * s, p.y - 15 * s);
        ctx.quadraticCurveTo(p.x + drift, p.y - 24 * s, p.x - 2 * s, p.y - 31 * s);
        ctx.stroke();
        break;
      }
      case 'stopwatch': {
        // Wall clipboard + chunky silver/amber runner stopwatch
        drawBox(proj, wx - 22, wy, wz - 14, 44, 34, 6, '#394c54', '#26343a', '#2f4047', stroke, lw);
        const sw = proj(wx, wy + 18, wz - 6);
        ctx.fillStyle = '#f6eedb';
        ctx.beginPath(); ctx.arc(sw.x, sw.y, Math.max(8, 12 * s), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#d65a31'; ctx.lineWidth = 2.2; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(sw.x, sw.y); ctx.lineTo(sw.x + 6 * s, sw.y - 6 * s); ctx.stroke();
        break;
      }
      case 'kettlebell-board': {
        // Gym chalkboard + black iron kettlebell
        drawBox(proj, wx - 24, wy + 14, wz - 22, 48, 42, 6, '#2e3e37', '#1f2b26', '#26342e', stroke, lw);
        // Kettlebell on rubber floor
        const kb = proj(wx - 4, wy - 30, wz + 14);
        ctx.strokeStyle = '#23292d'; ctx.lineWidth = Math.max(2.5, 4 * s);
        ctx.beginPath(); ctx.arc(kb.x, kb.y - 12 * s, 8 * s, Math.PI, 0); ctx.stroke();
        ctx.fillStyle = '#252c31';
        ctx.beginPath(); ctx.arc(kb.x, kb.y, Math.max(8, 13 * s), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = stroke; ctx.lineWidth = 1.2; ctx.stroke();
        break;
      }
      case 'aid-station': {
        // Paper cups + bright orange slices + gel pouches on camp table
        for (const [cx, cz, col] of [[-20, -4, '#ffffff'], [-6, -2, '#ffffff'], [12, 2, '#f28c28'], [24, -4, '#f28c28']]) {
          const cp = proj(wx + cx, wy + 2, wz + cz);
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(cp.x, cp.y, Math.max(4.5, 6.5 * s), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = stroke; ctx.lineWidth = 1.1; ctx.stroke();
        }
        break;
      }
      case 'trail-map': {
        // Framed topographic map on back wall of Sports Room
        poly([proj(wx - 68, wy - 32, wz), proj(wx + 68, wy - 32, wz), proj(wx + 68, wy + 34, wz), proj(wx - 68, wy + 34, wz)],
          tintColor('#efe4c6', d), tintColor('#6b4528', d), 3);
        // Contour mountain ridge line + glowing gold pins
        const r1 = proj(wx - 48, wy - 6, wz + 1), r2 = proj(wx - 16, wy + 18, wz + 1), r3 = proj(wx + 12, wy + 2, wz + 1), r4 = proj(wx + 46, wy + 22, wz + 1);
        ctx.strokeStyle = '#5f7f67'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(r1.x, r1.y); ctx.lineTo(r2.x, r2.y); ctx.lineTo(r3.x, r3.y); ctx.lineTo(r4.x, r4.y); ctx.stroke();
        for (const pt of [r2, r3, r4]) {
          ctx.fillStyle = '#e5a933';
          ctx.beginPath(); ctx.arc(pt.x, pt.y, Math.max(3.5, 5 * s), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke();
        }
        break;
      }
      case 'arcade': {
        // Retro arcade cabinet for EdaDreams
        drawBox(proj, wx - 22, wy - 52, wz - 20, 44, 96, 40, '#c85a3a', '#8e3820', '#a6472c', stroke, lw + 0.2);
        poly([proj(wx - 16, wy + 4, wz + 21), proj(wx + 16, wy + 4, wz + 21), proj(wx + 16, wy + 34, wz + 21), proj(wx - 16, wy + 34, wz + 21)],
          '#17332a', ink, 1.1);
        // Green CRT radar lines
        const scr = proj(wx, wy + 18, wz + 22);
        ctx.strokeStyle = '#6cf0a8'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(scr.x - 10 * s, scr.y); ctx.lineTo(scr.x + 10 * s, scr.y); ctx.stroke();
        drawGlow(scr.x, scr.y, 32 * s, 'rgba(108,240,168,ALPHA)', 0.26 + mood.lampGlow * 0.45);
        break;
      }
      case 'podcast-booth': {
        // Desk + reel-to-reel deck + broadcast mic for 涌现FM
        drawBox(proj, wx - 36, wy - 54, wz - 22, 72, 46, 44, '#c48d5a', '#91623a', '#a67448', stroke, lw);
        drawBox(proj, wx - 22, wy - 8, wz - 14, 44, 18, 22, '#3a4952', '#263238', '#303e46', stroke, lw);
        // Spinning reels
        const rL = proj(wx - 10, wy + 4, wz + 9), rR = proj(wx + 10, wy + 4, wz + 9);
        for (const rp of [rL, rR]) {
          ctx.fillStyle = '#f2cc8f';
          ctx.beginPath(); ctx.arc(rp.x, rp.y, Math.max(4, 6.5 * s), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke();
        }
        // Broadcast mic arm
        const mBase = proj(wx + 24, wy - 8, wz), mHead = proj(wx + 14, wy + 22, wz + 6);
        ctx.strokeStyle = '#24292c'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(mBase.x, mBase.y); ctx.lineTo(mHead.x, mHead.y); ctx.stroke();
        ctx.fillStyle = '#d65a31';
        ctx.beginPath(); ctx.arc(mHead.x, mHead.y, Math.max(4, 6 * s), 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'terrarium': {
        // Glass dome terrarium with blooming sprout
        drawBox(proj, wx - 16, wy - 2, wz - 16, 32, 8, 32, '#8b5e3c', '#634027', '#764d30', stroke, lw);
        ctx.fillStyle = 'rgba(205, 238, 232, 0.56)';
        ctx.beginPath(); ctx.arc(p.x, p.y - 12 * s, Math.max(10, 17 * s), Math.PI, 0); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = stroke; ctx.lineWidth = 1.2; ctx.stroke();
        ctx.fillStyle = '#4c8f59';
        ctx.beginPath(); ctx.arc(p.x, p.y - 14 * s, Math.max(4, 7 * s), 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'hourglass': {
        // Brass sand hourglass
        const top = proj(wx, wy + 18, wz), bot = proj(wx, wy - 4, wz);
        ctx.fillStyle = '#f3d285';
        ctx.beginPath();
        ctx.moveTo(top.x - 8 * s, top.y); ctx.lineTo(top.x + 8 * s, top.y);
        ctx.lineTo(bot.x - 8 * s, bot.y); ctx.lineTo(bot.x + 8 * s, bot.y);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#b7822e'; ctx.lineWidth = 1.8; ctx.stroke();
        break;
      }
      case 'gashapon': {
        // Colorful Tuanzi Gashapon machine
        drawBox(proj, wx - 18, wy - 44, wz - 18, 36, 46, 36, '#e07a5f', '#b2523a', '#c8644a', stroke, lw);
        const dome = proj(wx, wy + 16, wz);
        ctx.fillStyle = 'rgba(235, 248, 250, 0.72)';
        ctx.beginPath(); ctx.arc(dome.x, dome.y, Math.max(12, 20 * s), 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = stroke; ctx.lineWidth = 1.3; ctx.stroke();
        const caps = [[-6, 4, '#f2cc8f'], [6, 5, '#81b29a'], [0, -5, '#e07a5f'], [-7, -4, '#7aa7c7'], [7, -4, '#d98fb3']];
        for (const [cx, cy, col] of caps) {
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.arc(dome.x + cx * s, dome.y + cy * s, Math.max(3, 5 * s), 0, Math.PI * 2); ctx.fill();
        }
        break;
      }
      case 'poetry-board': {
        // Pastel magnetic board on Fun Room left wall
        poly([proj(wx, wy - 26, wz - 42), proj(wx, wy - 26, wz + 42), proj(wx, wy + 28, wz + 42), proj(wx, wy + 28, wz - 42)],
          tintColor('#d8eadf', d), stroke, lw + 0.5);
        const tiles = [[-12, -24, '#f5c784'], [6, -12, '#f2a694'], [-8, 12, '#9ec9d6'], [10, 22, '#e5b8d4']];
        for (const [ty, tz, col] of tiles) {
          const tp = proj(wx + 1, wy + ty, wz + tz);
          ctx.fillStyle = col;
          ctx.fillRect(tp.x - 8 * s, tp.y - 3.5 * s, 16 * s, 7 * s);
          ctx.strokeStyle = ink; ctx.lineWidth = 0.7; ctx.strokeRect(tp.x - 8 * s, tp.y - 3.5 * s, 16 * s, 7 * s);
        }
        break;
      }
      default: {
        drawBox(proj, wx - 12, wy, wz - 12, 24, 16, 24, '#e6c596', '#b88d58', '#cca26d', stroke, lw);
      }
    }

    // Subtle secret sparkle glint if undiscovered (or gold checkmark star if found)
    if (isSecret && isActiveRoom) {
      const bob = state.reducedMotion ? 0 : Math.sin(state.t * 3.2 + entry.x) * 3.5 * s;
      const spR = isHinted ? 10 * s : (isFound ? 5.5 * s : 7.5 * s);
      drawSparkle(p.x + 14 * s, p.y - 24 * s + bob, Math.max(4, spR), isFound ? '#6bb886' : '#f5b83d');
    }

    ctx.restore();

    if (isActiveRoom) {
      const labelText = isSecret ? entry.title[lang] : entry.short[lang];
      state.hitTargets.push({
        id: entry.id,
        kind: isSecret ? 'secret' : 'object',
        entry,
        x: p.x,
        y: p.y - 8 * s,
        r: Math.max(22, 24 * s),
        depth: p.depth,
      });
      const isAnchor = isHovered || isSelected || isHinted
        || entry.id === 'obj-mind-imprint'
        || entry.id === 'obj-opinion-structures'
        || entry.id === 'obj-personal-benchmark'
        || entry.id === 'obj-edadreams'
        || entry.id === 'obj-podcast-cutter'
        || entry.id === 'secret-aid-station'
        || entry.id === 'secret-gashapon';
      if (isAnchor) {
        state.labels.push({
          id: entry.id,
          text: (isSecret ? '✦ ' : '') + labelText,
          x: p.x,
          y: p.y - 34 * s,
          priority: isHovered ? 4 : (isHinted ? 3 : (isSelected ? 2 : 0)),
          isSecret,
        });
      }
    }
  }

  function drawTuanzi(proj, state) {
    const hop = state.reducedMotion ? 0 : Math.abs(Math.sin(state.t * 4.5)) * (state.tuanziMoving ? 10 : 2.2);
    const p = proj(state.tuanziX, 12 + hop, state.tuanziZ);
    const s = Math.max(0.65, Math.min(1.3, p.s));

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);

    // Ground shadow
    ctx.fillStyle = 'rgba(34, 24, 18, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 14 + hop * 0.4, 18, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Plump dumpling body
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#241b16';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Mood-reactive eyes!
    ctx.fillStyle = '#241b16';
    ctx.strokeStyle = '#241b16';
    if (state.tuanziMood === 'happy') {
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(-6, -1, 3.5, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(6, -1, 3.5, Math.PI, 0);
      ctx.stroke();
    } else if (state.tuanziMood === 'amazed') {
      ctx.beginPath();
      ctx.arc(-6, -1, 3, 0, Math.PI * 2);
      ctx.arc(6, -1, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(0, 5, 2.5, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(-6, -1, 2.2, 3.4, 0, 0, Math.PI * 2);
      ctx.ellipse(6, -1, 2.2, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Rosy cheeks
    ctx.fillStyle = 'rgba(232, 126, 110, 0.48)';
    ctx.beginPath();
    ctx.ellipse(-12, 4, 3.6, 2.1, 0, 0, Math.PI * 2);
    ctx.ellipse(12, 4, 3.6, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cute room-themed accessory!
    if (state.tuanziRoom === 'sports') {
      // Trail running headlamp band!
      ctx.strokeStyle = '#2f6b78'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-16, -9); ctx.quadraticCurveTo(0, -13, 16, -9); ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(0, -11, 4, 0, Math.PI * 2); ctx.fill();
    } else if (state.tuanziRoom === 'fun') {
      // Playful tiny party cone hat!
      ctx.fillStyle = '#e07a5f';
      ctx.beginPath(); ctx.moveTo(-7, -14); ctx.lineTo(7, -14); ctx.lineTo(0, -28); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#241b16'; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(0, -29, 2.8, 0, Math.PI * 2); ctx.fill();
    } else {
      // Cozy tiny reading glasses!
      ctx.strokeStyle = '#9d6b38'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(-6, -1, 5.2, 0, Math.PI * 2);
      ctx.arc(6, -1, 5.2, 0, Math.PI * 2);
      ctx.moveTo(-1, -1); ctx.lineTo(1, -1);
      ctx.stroke();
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
      ctx.fillStyle = active
        ? '#2c1e16'
        : (lb.isDoor ? '#8c422a' : mood.labelBg);
      ctx.beginPath();
      ctx.roundRect(x, y, textW, 24, 10);
      ctx.fill();
      ctx.strokeStyle = active ? '#f5b83d' : (lb.isDoor ? '#f5d29c' : 'rgba(50,35,26,0.22)');
      ctx.lineWidth = 1.1;
      ctx.stroke();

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

    // Warm backdrop gradient
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, mood.bgTop);
    bg.addColorStop(1, mood.bgBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle cozy stars in Lamp night mode
    if (state.mood === 'lamp') {
      ctx.fillStyle = 'rgba(255, 244, 214, 0.35)';
      for (let i = 0; i < 34; i++) {
        const sx = ((i * 137) % 100) * 0.01 * w;
        const sy = ((i * 71) % 60) * 0.01 * h;
        ctx.beginPath(); ctx.arc(sx, sy, (i % 2) ? 1.5 : 1, 0, Math.PI * 2); ctx.fill();
      }
    }

    const proj = makeProjector(state, w, h);
    state.hitTargets = [];
    state.labels = [];

    // Draw hallway stepping path connecting the 3 rooms in Overview mode
    if (state.room === 'overview') {
      const bridge1 = [proj(-96, -4, -168), proj(96, -4, -168), proj(96, -4, -138), proj(-96, -4, -138)];
      const bridge2 = [proj(-24, -4, 18), proj(24, -4, 18), proj(24, -4, 132), proj(-24, -4, 132)];
      poly(bridge1, '#c8ab7c', mood.ink, 1.1);
      poly(bridge2, '#c8ab7c', mood.ink, 1.1);
    }

    // In single-room view, render ONLY the active room cleanly (zero ghost-wall bleed);
    // in overview mode, painter-sort all 3 rooms back-to-front.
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

      // Depth-sort objects + secrets + Tuanzi inside this room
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

    drawOverviewRoomBadges(proj, houseData.rooms, state, lang);
    drawLabels(w, h, state, mood);
  }

  return { resize, render };
}
