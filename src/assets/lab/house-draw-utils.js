// Shared hand-illustrated 2.5D isometric drawing helpers & procedural textures
// Pure Canvas 2D — zero external asset dependencies, zero grid artifacts.

export const ROOM_OFFSETS = {
  study: { ox: -280, oz: -165 },
  sports: { ox: 280, oz: -165 },
  fun: { ox: 0, oz: 305 },
};

export function getRoomOffset(roomId) {
  return ROOM_OFFSETS[roomId] || { ox: 0, oz: 0 };
}

export function createPaperGrainPattern(ctx) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  // Deterministic non-periodic fine cotton-paper speckle noise
  for (let i = 0; i < 1400; i++) {
    const h1 = Math.sin(i * 12.9898 + 1.23) * 43758.5453;
    const h2 = Math.sin(i * 78.233 + 4.56) * 43758.5453;
    const x = Math.floor((h1 - Math.floor(h1)) * 128);
    const y = Math.floor((h2 - Math.floor(h2)) * 128);
    g.fillStyle = i % 2 === 0 ? 'rgba(68, 44, 22, 0.024)' : 'rgba(255, 252, 240, 0.032)';
    g.fillRect(x, y, 1.5, 1.5);
  }
  return ctx.createPattern(c, 'repeat');
}

export function tint(hex, darkAmt) {
  if (!darkAmt || !hex || !hex.startsWith('#') || hex.length !== 7) return hex;
  const r = Math.round(parseInt(hex.slice(1, 3), 16) * (1 - darkAmt));
  const g = Math.round(parseInt(hex.slice(3, 5), 16) * (1 - darkAmt));
  const b = Math.round(parseInt(hex.slice(5, 7), 16) * (1 - darkAmt));
  return `rgb(${r},${g},${b})`;
}

export function poly(ctx, pts, fill, stroke, lw = 1.25) {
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

export function drawBox(ctx, proj, x, y, z, dx, dy, dz, cTop, cFrontZ, cRightX, ink, lw = 1.15) {
  const p100 = proj(x + dx, y, z);
  const p101 = proj(x + dx, y, z + dz);
  const p001 = proj(x, y, z + dz);
  const p010 = proj(x, y + dy, z);
  const p110 = proj(x + dx, y + dy, z);
  const p111 = proj(x + dx, y + dy, z + dz);
  const p011 = proj(x, y + dy, z + dz);
  poly(ctx, [p001, p101, p111, p011], cFrontZ, ink, lw);
  poly(ctx, [p100, p101, p111, p110], cRightX, ink, lw);
  poly(ctx, [p010, p110, p111, p011], cTop, ink, lw);
}

export function drawContactAO(ctx, proj, x, y, z, dx, dz, alpha = 0.2) {
  const pad = 4;
  poly(ctx, [
    proj(x - pad, y + 0.35, z - pad),
    proj(x + dx + pad, y + 0.35, z - pad),
    proj(x + dx + pad, y + 0.35, z + dz + pad),
    proj(x - pad, y + 0.35, z + dz + pad),
  ], `rgba(38, 24, 14, ${alpha})`, null, 0);
}

export function drawGlow(ctx, x, y, radius, color, alpha) {
  if (alpha <= 0.01 || radius <= 1) return;
  const g = ctx.createRadialGradient(x, y, 2, x, y, radius);
  g.addColorStop(0, color.replace('ALPHA', alpha.toFixed(2)));
  g.addColorStop(1, color.replace('ALPHA', '0'));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function drawSparkle(ctx, x, y, r, color = '#f5b83d') {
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

// Slender-legged carved wooden table (replaces chunky solid cubes!)
export function drawLeggedTable(ctx, proj, x, z, dx, h, dz, d, ink, { topCol = '#c9915c', legCol = '#8a5932', shelf = false, apron = true } = {}) {
  drawContactAO(ctx, proj, x, 0, z, dx, dz, 0.22);
  const legW = 6;
  const legH = h - 6;
  // Back legs first
  drawBox(ctx, proj, x + 2, 0, z + 2, legW, legH, legW, tint(legCol, d), tint(legCol, d + 0.14), tint(legCol, d + 0.08), ink, 0.9);
  drawBox(ctx, proj, x + dx - legW - 2, 0, z + 2, legW, legH, legW, tint(legCol, d), tint(legCol, d + 0.14), tint(legCol, d + 0.08), ink, 0.9);
  // Optional lower wooden shelf with clutter shadow
  if (shelf) {
    drawBox(ctx, proj, x + 5, 11, z + 5, dx - 10, 3.5, dz - 10, tint(topCol, d + 0.14), tint(legCol, d + 0.12), tint(legCol, d + 0.06), ink, 0.85);
  }
  // Front legs
  drawBox(ctx, proj, x + 2, 0, z + dz - legW - 2, legW, legH, legW, tint(legCol, d), tint(legCol, d + 0.14), tint(legCol, d + 0.08), ink, 0.9);
  drawBox(ctx, proj, x + dx - legW - 2, 0, z + dz - legW - 2, legW, legH, legW, tint(legCol, d), tint(legCol, d + 0.14), tint(legCol, d + 0.08), ink, 0.9);
  // Slender apron under tabletop
  if (apron) {
    drawBox(ctx, proj, x + 4, h - 13, z + 4, dx - 8, 7, dz - 8, tint(legCol, d), tint(legCol, d + 0.08), tint(legCol, d + 0.04), ink, 0.85);
  }
  // Beveled tabletop slab + top wood grain highlight
  drawBox(ctx, proj, x, h - 6, z, dx, 6, dz, tint(topCol, d), tint(legCol, d + 0.04), tint(topCol, d + 0.12), ink, 1.25);
  const g1 = proj(x + 6, h + 0.3, z + dz * 0.35), g2 = proj(x + dx - 6, h + 0.3, z + dz * 0.35);
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.24)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(g1.x, g1.y); ctx.lineTo(g2.x, g2.y); ctx.stroke();
}

// Paneled wainscoting + chair rail + corner/floor AO
export function drawWainscoting(ctx, proj, ox, oz, h, d, ink, panelColA, panelColB, railCol) {
  poly(ctx, [proj(ox - 172, 0, oz - 161.3), proj(ox + 172, 0, oz - 161.3), proj(ox + 172, h, oz - 161.3), proj(ox - 172, h, oz - 161.3)],
    tint(panelColA, d), ink, 1.0);
  poly(ctx, [proj(ox - 171.3, 0, oz - 161.3), proj(ox - 171.3, 0, oz + 162), proj(ox - 171.3, h, oz + 162), proj(ox - 171.3, h, oz - 161.3)],
    tint(panelColB, d), ink, 1.0);
  // Molded wainscot inset rectangles
  for (let x = -152; x <= 140; x += 38) {
    poly(ctx, [proj(ox + x, 11, oz - 160.9), proj(ox + x + 27, 11, oz - 160.9), proj(ox + x + 27, h - 9, oz - 160.9), proj(ox + x, h - 9, oz - 160.9)],
      null, 'rgba(72, 48, 28, 0.22)', 0.9);
  }
  for (let z = -140; z <= 126; z += 38) {
    poly(ctx, [proj(ox - 170.9, 11, oz + z), proj(ox - 170.9, 11, oz + z + 27), proj(ox - 170.9, h - 9, oz + z + 27), proj(ox - 170.9, h - 9, oz + z)],
      null, 'rgba(72, 48, 28, 0.2)', 0.9);
  }
  // Chair rail trim
  poly(ctx, [proj(ox - 172, h - 3, oz - 160.6), proj(ox + 172, h - 3, oz - 160.6), proj(ox + 172, h + 1, oz - 160.6), proj(ox - 172, h + 1, oz - 160.6)],
    tint(railCol, d), ink, 0.85);
  poly(ctx, [proj(ox - 170.6, h - 3, oz - 160.6), proj(ox - 170.6, h - 3, oz + 162), proj(ox - 170.6, h + 1, oz + 162), proj(ox - 170.6, h + 1, oz - 160.6)],
    tint(railCol, d + 0.06), ink, 0.85);
}

// Potted plant helper across 3 distinct growth stages (propagation jar / baby succulent / mature bushy plant)
export function drawPottedPlant(ctx, proj, wx, wy, wz, stage, d, ink, sway = 0) {
  const p = proj(wx, wy, wz);
  const s = p.s;
  if (stage === 1) {
    // Stage 1: Tiny glass propagation jar with rooting green cutting
    ctx.fillStyle = 'rgba(210, 240, 236, 0.68)';
    ctx.beginPath(); ctx.roundRect(p.x - 4.5 * s, p.y - 10 * s, 9 * s, 11 * s, 2.5 * s); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 0.85; ctx.stroke();
    ctx.strokeStyle = tint('#487f52', d); ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(p.x, p.y - 3 * s); ctx.lineTo(p.x + sway * s, p.y - 15 * s); ctx.stroke();
    ctx.fillStyle = tint('#5fa369', d);
    ctx.beginPath(); ctx.ellipse(p.x + (3 + sway) * s, p.y - 15 * s, 4 * s, 2.2 * s, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(p.x + (-3 + sway) * s, p.y - 13 * s, 3.6 * s, 2 * s, 0.5, 0, Math.PI * 2); ctx.fill();
  } else if (stage === 2) {
    // Stage 2: Ceramic pot with rosette succulent
    ctx.fillStyle = tint('#e6cbb0', d);
    ctx.beginPath(); ctx.roundRect(p.x - 6 * s, p.y - 8 * s, 12 * s, 9 * s, 2 * s); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 0.9; ctx.stroke();
    ctx.fillStyle = tint('#5c9674', d);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(p.x + Math.cos(a) * 4.2 * s, p.y - 10 * s + Math.sin(a) * 2.4 * s, 3.8 * s, 2.2 * s, a, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Stage 3: Mature lush terracotta planter with arching leafy fronds
    drawBox(ctx, proj, wx - 11, wy, wz - 11, 22, 22, 22, tint('#c86745', d), tint('#9c492d', d), tint('#b15738', d), ink, 1.05);
    const top = proj(wx, wy + 25, wz);
    const leaves = [[-11, -12, -0.5], [11, -13, 0.5], [0, -22, 0], [-14, -3, -0.8], [13, -4, 0.8], [-5, -17, -0.25], [6, -18, 0.25]];
    for (const [dx, dy, rot] of leaves) {
      ctx.fillStyle = dy < -14 ? tint('#579462', d) : tint('#3f764b', d);
      ctx.beginPath();
      ctx.ellipse(top.x + (dx + sway) * s, top.y + dy * s, 7.6 * s, 4.2 * s, rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 0.7; ctx.stroke();
    }
  }
}

// Handwritten sticky note with squiggly ink lines
export function drawStickyNote(ctx, x, y, s, col, ink) {
  ctx.fillStyle = col;
  ctx.fillRect(x - 5 * s, y - 5 * s, 10 * s, 10 * s);
  ctx.strokeStyle = ink; ctx.lineWidth = 0.75; ctx.strokeRect(x - 5 * s, y - 5 * s, 10 * s, 10 * s);
  ctx.strokeStyle = 'rgba(48, 34, 24, 0.55)'; ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(x - 3 * s, y - 1.5 * s); ctx.lineTo(x + 3 * s, y - 1.5 * s);
  ctx.moveTo(x - 3 * s, y + 1.5 * s); ctx.lineTo(x + 1.5 * s, y + 1.5 * s);
  ctx.stroke();
}

// Animated window with outside local-time sky, weather (rain/sun/dusk/stars), curtains & sunbeam
export function drawStoryWindow(ctx, proj, x1, x2, y1, y2, zWall, state, mood, d, ink, { curtainCol = 'rgba(255, 249, 236, 0.84)', hasMountains = false } = {}) {
  const winPts = [proj(x1, y1, zWall), proj(x2, y1, zWall), proj(x2, y2, zWall), proj(x1, y2, zWall)];
  const wGrad = ctx.createLinearGradient(winPts[2].x, winPts[2].y, winPts[0].x, winPts[0].y);
  wGrad.addColorStop(0, mood.winSky);
  wGrad.addColorStop(1, mood.winSkyBot);
  poly(ctx, winPts, wGrad, tint('#5b3c25', d), 3.3);

  ctx.save();
  ctx.beginPath();
  winPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.clip();

  const midX = (x1 + x2) * 0.5;
  const celestial = proj(x2 - 28, y2 - 22, zWall);
  ctx.fillStyle = mood.winAccent;
  ctx.beginPath();
  ctx.arc(celestial.x, celestial.y, Math.max(5, 11 * celestial.s), 0, Math.PI * 2);
  ctx.fill();
  if (state.mood === 'lamp') {
    // Crescent cutout + twinkling stars
    ctx.fillStyle = mood.winSky;
    ctx.beginPath(); ctx.arc(celestial.x + 4 * celestial.s, celestial.y - 2 * celestial.s, Math.max(4, 9 * celestial.s), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff4d4';
    for (let st = 0; st < 7; st++) {
      const sp = proj(x1 + 14 + st * 16, y2 - 14 - ((st * 19) % 34), zWall);
      ctx.beginPath(); ctx.arc(sp.x, sp.y, Math.max(1, 1.5 * sp.s), 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // Soft drifting cloud
    const drift = state.reducedMotion ? 0 : ((state.t * 6) % (x2 - x1));
    const cl = proj(x1 + drift, y2 - 28, zWall);
    ctx.fillStyle = state.mood === 'rainy' ? 'rgba(190,206,216,0.45)' : 'rgba(255,252,244,0.72)';
    ctx.beginPath(); ctx.roundRect(cl.x - 16 * cl.s, cl.y - 5 * cl.s, 32 * cl.s, 9 * cl.s, 5 * cl.s); ctx.fill();
  }

  // Exterior hills/mountains or swaying garden trees
  const sway = state.reducedMotion ? 0 : Math.sin(state.t * 1.1) * 2.4;
  if (hasMountains) {
    poly(ctx, [proj(x1 - 5, y1, zWall), proj(x1 + 42, y1 + 42, zWall), proj(x1 + 84, y1 + 18, zWall), proj(x2 + 6, y1 + 48, zWall), proj(x2 + 6, y1, zWall)],
      state.mood === 'lamp' ? '#1f2d3a' : (state.mood === 'dusk' ? '#7a5865' : '#587d76'), null, 0);
  } else {
    const tA = proj(x1 + 26 + sway, y1 + 12, zWall), tB = proj(x1 + 72 + sway * 0.7, y1 + 17, zWall);
    ctx.fillStyle = state.mood === 'lamp' ? '#1f3430' : (state.mood === 'dusk' ? '#58694e' : '#57875e');
    ctx.beginPath();
    ctx.arc(tA.x, tA.y, Math.max(8, 22 * tA.s), 0, Math.PI * 2);
    ctx.arc(tB.x, tB.y, Math.max(10, 26 * tB.s), 0, Math.PI * 2);
    ctx.fill();
  }

  // Animated rain streaks if rainy
  if (state.mood === 'rainy') {
    ctx.strokeStyle = 'rgba(235, 246, 255, 0.64)';
    ctx.lineWidth = 1.25;
    for (let r = 0; r < 18; r++) {
      const rx = x1 + 6 + ((r * 21) % Math.max(20, x2 - x1 - 10));
      const ry = y2 - 2 - (((r * 17 + (state.reducedMotion ? 0 : state.t * 95)) % Math.max(20, y2 - y1 - 4)));
      const a = proj(rx, ry, zWall), b = proj(rx - 3.5, ry - 12, zWall);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  ctx.restore();

  // Window mullions + wooden sill
  const mh1 = proj(x1, (y1 + y2) * 0.5, zWall), mh2 = proj(x2, (y1 + y2) * 0.5, zWall);
  const mv1 = proj(midX, y1, zWall), mv2 = proj(midX, y2, zWall);
  ctx.strokeStyle = tint('#5b3c25', d); ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(mh1.x, mh1.y); ctx.lineTo(mh2.x, mh2.y);
  ctx.moveTo(mv1.x, mv1.y); ctx.lineTo(mv2.x, mv2.y);
  ctx.stroke();
  drawBox(ctx, proj, x1 - 4, y1 - 4, zWall - 1, x2 - x1 + 8, 5, 10, tint('#b8814d', d), tint('#8a5c33', d), tint('#9c6b3d', d), ink, 1);

  // Gently fluttering sheer curtains + brass rod
  const billow = state.reducedMotion ? 0 : Math.sin(state.t * 1.65) * 4.5;
  poly(ctx, [proj(x1 - 4, y1 - 2, zWall + 2), proj(x1 + 20 + billow, y1 - 2, zWall + 2), proj(x1 + 14 + billow * 0.3, y2 + 4, zWall + 2), proj(x1 - 4, y2 + 4, zWall + 2)],
    curtainCol, ink, 0.9);
  poly(ctx, [proj(x2 - 18 + billow * 0.6, y1 - 2, zWall + 2), proj(x2 + 5, y1 - 2, zWall + 2), proj(x2 + 5, y2 + 4, zWall + 2), proj(x2 - 12, y2 + 4, zWall + 2)],
    curtainCol, ink, 0.9);
  const r1 = proj(x1 - 10, y2 + 6, zWall + 3), r2 = proj(x2 + 10, y2 + 6, zWall + 3);
  ctx.strokeStyle = tint('#6e482b', d); ctx.lineWidth = Math.max(2, 2.8 * r1.s);
  ctx.beginPath(); ctx.moveTo(r1.x, r1.y); ctx.lineTo(r2.x, r2.y); ctx.stroke();

  // Volumetric sunbeam + drifting dust motes in sunlit & dusk moods
  if (state.mood === 'sunlit' || state.mood === 'dusk') {
    const beamCol = state.mood === 'dusk' ? 'rgba(255, 168, 108, 0.22)' : 'rgba(255, 228, 152, 0.20)';
    poly(ctx, [proj(x1 + 2, y1, zWall + 1), proj(x2 - 2, y1, zWall + 1), proj(x2 - 10, 2, zWall + 195), proj(x1 - 14, 2, zWall + 195)], beamCol, null, 0);
    ctx.fillStyle = state.mood === 'dusk' ? 'rgba(255, 224, 175, 0.72)' : 'rgba(255, 248, 222, 0.7)';
    for (let m = 0; m < 10; m++) {
      const mx = x1 + 12 + ((m * 29) % Math.max(24, x2 - x1 - 16));
      const my = 32 + ((m * 21 + (state.reducedMotion ? 0 : Math.sin(state.t * 1.2 + m) * 10)) % 96);
      const mp = proj(mx, my, zWall + 30 + m * 14);
      ctx.beginPath(); ctx.arc(mp.x, mp.y, Math.max(1.1, 1.8 * mp.s), 0, Math.PI * 2); ctx.fill();
    }
  }
}
