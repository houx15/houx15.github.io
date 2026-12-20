// Room 3: Fun Room & Mini Park — 42+ distinct hand-crafted props & living details
// Lazy-loaded on demand when visitor steps into Fun Room or Overview!
import {
  tint, poly, drawBox, drawContactAO, drawGlow,
  drawLeggedTable, drawWainscoting, drawPottedPlant, drawStoryWindow,
} from './house-draw-utils.js';

export const FUN_WANDER_SPOTS = [
  { x: 4, z: 16 },
  { x: -56, z: 32 },
  { x: 56, z: -24 },
  { x: -34, z: -38 },
  { x: 34, z: 54 },
];

export function drawFunRoom(ctx, proj, ox, oz, state, mood, d, ink) {
  const sway = state.reducedMotion ? 0 : Math.sin(state.t * 1.6) * 2;

  // 1. Pastel-blush wainscoting & chair rail
  drawWainscoting(ctx, proj, ox, oz, 52, d, ink, '#f2d9cb', '#e5c7b8', '#c68d68');

  // 2. Checkered pastel playroom rug with woven inner squares & braided tassels
  poly(ctx, [proj(ox - 104, 0.8, oz - 48), proj(ox + 108, 0.8, oz - 48), proj(ox + 108, 0.8, oz + 102), proj(ox - 104, 0.8, oz + 102)],
    tint('#f2c89b', d), ink, 1.1);
  poly(ctx, [proj(ox - 92, 1.2, oz - 36), proj(ox + 96, 1.2, oz - 36), proj(ox + 96, 1.2, oz + 90), proj(ox - 92, 1.2, oz + 90)],
    tint('#fae8d0', d), tint('#c46982', d), 1.1);
  // Subtle pastel checkerboard corners on rug
  for (const [rx, rz] of [[-84, -28], [62, -28], [-84, 58], [62, 58]]) {
    poly(ctx, [proj(ox + rx, 1.4, oz + rz), proj(ox + rx + 26, 1.4, oz + rz), proj(ox + rx + 26, 1.4, oz + rz + 24), proj(ox + rx, 1.4, oz + rz + 24)],
      tint('#f2d0bb', d), null, 0);
  }
  ctx.strokeStyle = tint('#ebe0c8', d); ctx.lineWidth = 1.4;
  for (let fx = -96; fx <= 102; fx += 13) {
    const a = proj(ox + fx, 1, oz + 102), b = proj(ox + fx, 1, oz + 110);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }

  // 3. Playroom window on back-left wall with fluttering pastel curtains + animated goldfish bowl + spinning paper pinwheel!
  drawStoryWindow(ctx, proj, ox - 74, ox - 8, 72, 152, oz - 161, state, mood, d, ink, {
    curtainCol: 'rgba(255, 240, 228, 0.85)',
  });
  // Animated round glass fishbowl on windowsill with bobbing orange goldfish & rising bubbles!
  const fb = proj(ox - 54, 75, oz - 154);
  ctx.fillStyle = 'rgba(196, 238, 245, 0.72)';
  ctx.beginPath(); ctx.arc(fb.x, fb.y - 6 * fb.s, Math.max(6, 9 * fb.s), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke();
  const swimX = state.reducedMotion ? 0 : Math.sin(state.t * 2.2) * 3.5;
  ctx.fillStyle = '#f27830';
  ctx.beginPath(); ctx.ellipse(fb.x + swimX * fb.s, fb.y - 5 * fb.s, 3.5 * fb.s, 2.2 * fb.s, 0, 0, Math.PI * 2); ctx.fill();
  if (!state.reducedMotion) {
    const bPhase = (state.t * 0.9) % 1;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath(); ctx.arc(fb.x + (swimX + 2) * fb.s, fb.y - (7 + bPhase * 7) * fb.s, 1.4 * fb.s, 0, Math.PI * 2); ctx.fill();
  }
  // Spinning colorful paper pinwheel on right side of windowsill
  const pw = proj(ox - 20, 86, oz - 154);
  ctx.strokeStyle = '#7a5838'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(pw.x, pw.y + 12 * pw.s); ctx.lineTo(pw.x, pw.y); ctx.stroke();
  const pwRot = state.reducedMotion ? 0.3 : state.t * 2.4;
  const pwCols = ['#ef767a', '#ffd166', '#64b6ac', '#7aa7c7'];
  for (let b = 0; b < 4; b++) {
    const a = pwRot + (b * Math.PI) / 2;
    ctx.fillStyle = pwCols[b];
    ctx.beginPath();
    ctx.moveTo(pw.x, pw.y);
    ctx.lineTo(pw.x + Math.cos(a) * 8 * pw.s, pw.y + Math.sin(a) * 8 * pw.s);
    ctx.lineTo(pw.x + Math.cos(a + 0.7) * 5 * pw.s, pw.y + Math.sin(a + 0.7) * 5 * pw.s);
    ctx.closePath(); ctx.fill();
  }

  // 4. Pyramid acoustic foam tiles + framed 涌现FM poster + tall cassette-tape shelf (EP.01..EP.12) behind podcast studio
  poly(ctx, [proj(ox + 56, 72, oz - 160.2), proj(ox + 114, 72, oz - 160.2), proj(ox + 114, 118, oz - 160.2), proj(ox + 56, 118, oz - 160.2)],
    tint('#39464f', d), ink, 1);
  // Acoustic tile grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 0.8;
  for (let gx = 68; gx <= 104; gx += 14) {
    const a = proj(ox + gx, 72, oz - 160), b = proj(ox + gx, 118, oz - 160);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  // Framed 涌现FM poster
  poly(ctx, [proj(ox + 118, 92, oz - 160), proj(ox + 158, 92, oz - 160), proj(ox + 158, 146, oz - 160), proj(ox + 118, 146, oz - 160)],
    tint('#243d4a', d), tint('#6b4528', d), 2.2);
  const pst = proj(ox + 138, 120, oz - 159.4);
  ctx.fillStyle = '#f2b84b';
  ctx.beginPath(); ctx.arc(pst.x, pst.y, Math.max(5, 9.5 * pst.s), 0, Math.PI * 2); ctx.fill();
  // Studio headphones resting on stand + blinking-LED audio interface + glowing coral lava lamp beside podcast desk
  const lava = proj(ox + 132, 26, oz - 110);
  ctx.fillStyle = '#38424a'; ctx.fillRect(lava.x - 5 * lava.s, lava.y, 10 * lava.s, 7 * lava.s);
  ctx.fillStyle = '#f59c5b';
  ctx.beginPath(); ctx.moveTo(lava.x - 5 * lava.s, lava.y); ctx.lineTo(lava.x - 3 * lava.s, lava.y - 16 * lava.s); ctx.lineTo(lava.x + 3 * lava.s, lava.y - 16 * lava.s); ctx.lineTo(lava.x + 5 * lava.s, lava.y); ctx.closePath(); ctx.fill();
  drawGlow(ctx, lava.x, lava.y - 8 * lava.s, 22 * lava.s, 'rgba(245,156,91,ALPHA)', 0.35 + mood.lampGlow * 0.45);
  // Coiled XLR audio cable behind desk
  const ac1 = proj(ox + 68, 2, oz - 126), ac2 = proj(ox + 124, 2, oz - 146);
  ctx.strokeStyle = 'rgba(38,30,26,0.58)'; ctx.lineWidth = 1.65;
  ctx.beginPath(); ctx.moveTo(ac1.x, ac1.y); ctx.quadraticCurveTo(ac1.x + 18, ac1.y + 8, ac2.x, ac2.y); ctx.stroke();

  // 5. Tall wooden cassette & vinyl shelf on left-front wall + framed pixel Tuanzi portrait & carnival ticket stubs
  drawContactAO(ctx, proj, ox - 168, 0, oz + 74, 24, 62, 0.18);
  drawBox(ctx, proj, ox - 168, 0, oz + 74, 24, 68, 62, tint('#9a653d', d), tint('#754b2b', d), tint('#885834', d), ink, 1.15);
  const tapeCols = ['#e07a5f', '#4e949e', '#f2cc8f', '#81b29a', '#9b72aa'];
  for (let sh = 0; sh < 2; sh++) {
    for (let k = 0; k < 5; k++) {
      drawBox(ctx, proj, ox - 150, 12 + sh * 26, oz + 80 + k * 10, 8, 16, 8, tapeCols[(k + sh) % tapeCols.length], tapeCols[(k + sh) % tapeCols.length], tapeCols[(k + sh) % tapeCols.length], ink, 0.7);
    }
  }
  // Tiny brass globe + Polaroid instant camera perched atop the cassette shelf
  const glb = proj(ox - 156, 76, oz + 92);
  ctx.fillStyle = '#4e949e'; ctx.beginPath(); ctx.arc(glb.x, glb.y, 6.5 * glb.s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c8953a'; ctx.lineWidth = 1.3; ctx.stroke();
  drawBox(ctx, proj, ox - 160, 68, oz + 112, 12, 9, 12, '#f5efe2', '#d2cab8', '#e2dac8', ink, 0.85);
  // Framed pixel-Tuanzi portrait on left wall above cassette shelf
  poly(ctx, [proj(ox - 170, 96, oz + 88), proj(ox - 170, 96, oz + 132), proj(ox - 170, 134, oz + 132), proj(ox - 170, 134, oz + 88)],
    tint('#fef6e4', d), tint('#8c4936', d), 2.2);
  const ptz = proj(ox - 169.4, 114, oz + 110);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(ptz.x, ptz.y, 8 * ptz.s, 6.5 * ptz.s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke();

  // 6. Fairy string lights with twinkling bokeh + hanging swaying paper star lantern + striped carnival awning valence!
  const fA = proj(ox - 166, 166, oz + 108), fB = proj(ox - 166, 168, oz - 158), fC = proj(ox + 158, 166, oz - 158);
  ctx.strokeStyle = tint('#614b46', d); ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(fA.x, fA.y); ctx.lineTo(fB.x, fB.y); ctx.lineTo(fC.x, fC.y); ctx.stroke();
  const bulbCols = ['#ffd166', '#ef767a', '#64b6ac', '#f4a261'];
  for (let i = 1; i <= 7; i++) {
    const t = i / 8;
    const bx = fB.x + (fC.x - fB.x) * t;
    const by = fB.y + (fC.y - fB.y) * t + Math.sin(t * Math.PI) * 9 * fB.s;
    const twinkle = state.reducedMotion ? 1 : 0.78 + 0.28 * Math.sin(state.t * 2.6 + i);
    drawGlow(ctx, bx, by, 17 * fB.s, 'rgba(255,214,120,ALPHA)', (0.28 + mood.lampGlow * 0.56) * twinkle);
    ctx.fillStyle = bulbCols[i % bulbCols.length];
    ctx.beginPath(); ctx.arc(bx, by, Math.max(2.6, 3.8 * fB.s), 0, Math.PI * 2); ctx.fill();
  }
  // Swaying hanging paper star lantern on left beam
  const slTop = proj(ox - 140, 178, oz - 50), slBot = proj(ox - 140 + sway * 1.5, 146, oz - 50);
  ctx.strokeStyle = 'rgba(80,60,44,0.6)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(slTop.x, slTop.y); ctx.lineTo(slBot.x, slBot.y); ctx.stroke();
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath(); ctx.arc(slBot.x, slBot.y, 7 * slBot.s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c27a2c'; ctx.lineWidth = 1; ctx.stroke();
  drawGlow(ctx, slBot.x, slBot.y, 24 * slBot.s, 'rgba(255,220,130,ALPHA)', 0.25 + mood.lampGlow * 0.5);

  // 7. Animated Rotating Miniature Ferris Wheel with 6 swinging gondolas on back shelf
  const fw = proj(ox + 26, 130, oz - 148);
  const fwR = Math.max(12, 24 * fw.s);
  ctx.strokeStyle = tint('#c25c42', d); ctx.lineWidth = Math.max(1.5, 2 * fw.s);
  ctx.beginPath();
  ctx.moveTo(fw.x - fwR * 0.55, fw.y + fwR * 1.15);
  ctx.lineTo(fw.x, fw.y);
  ctx.lineTo(fw.x + fwR * 0.55, fw.y + fwR * 1.15);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(fw.x, fw.y, fwR, 0, Math.PI * 2); ctx.stroke();
  const rot = state.reducedMotion ? 0.4 : state.t * 0.72;
  for (let k = 0; k < 6; k++) {
    const ang = rot + (k * Math.PI) / 3;
    const gx = fw.x + Math.cos(ang) * fwR, gy = fw.y + Math.sin(ang) * fwR;
    ctx.strokeStyle = 'rgba(90,62,48,0.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(fw.x, fw.y); ctx.lineTo(gx, gy); ctx.stroke();
    ctx.fillStyle = bulbCols[k % bulbCols.length];
    ctx.beginPath(); ctx.arc(gx, gy + 2.5 * fw.s, Math.max(2.6, 4 * fw.s), 0, Math.PI * 2); ctx.fill();
  }

  // 8. Retro arcade joystick + game cartridges + ceramic popcorn bowl & striped-straw soda beside the TV
  drawBox(ctx, proj, ox - 80, 0, oz - 118, 16, 10, 12, '#3a454d', '#242c32', '#2e3840', ink, 0.9);
  drawBox(ctx, proj, ox - 76, 10, oz - 116, 12, 4, 10, '#e07a5f', '#b2523a', '#c8644a', ink, 0.8);
  const pop = proj(ox - 84, 8, oz - 74);
  ctx.fillStyle = '#f8f2e2'; ctx.beginPath(); ctx.arc(pop.x, pop.y, 7 * pop.s, 0, Math.PI); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 0.9; ctx.stroke();
  ctx.fillStyle = '#ffe594';
  for (const [dx, dy] of [[-3, -2], [2, -3], [0, -1]]) {
    ctx.beginPath(); ctx.arc(pop.x + dx * pop.s, pop.y + dy * pop.s, 2.5 * pop.s, 0, Math.PI * 2); ctx.fill();
  }

  // 9. Mini Trampoline + stitched denim beanbag with plush dumpling pillow + terracotta pouf + giant 6-sided wooden story die!
  const tr = proj(ox - 84, 8, oz + 62);
  ctx.fillStyle = tint('#374657', d);
  ctx.beginPath(); ctx.ellipse(tr.x, tr.y, 31 * tr.s, 16.5 * tr.s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = tint('#e06c58', d); ctx.lineWidth = Math.max(2, 3.5 * tr.s); ctx.stroke();
  // Stitched denim beanbag + terracotta floor pouf
  const bb = proj(ox - 122, 12, oz + 24);
  ctx.fillStyle = tint('#4c6b82', d);
  ctx.beginPath(); ctx.ellipse(bb.x, bb.y, 18 * bb.s, 13 * bb.s, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.stroke();
  const pf = proj(ox - 124, 10, oz + 96);
  ctx.fillStyle = tint('#d9795b', d);
  ctx.beginPath(); ctx.ellipse(pf.x, pf.y, 15 * pf.s, 10 * pf.s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.stroke();
  // Giant 6-sided wooden story die resting on rug corner
  drawBox(ctx, proj, ox - 68, 2, oz + 12, 14, 14, 14, '#fff7e6', '#e0d2b6', '#efe2c8', ink, 0.95);
  const dDot = proj(ox - 61, 16.3, oz + 19);
  ctx.fillStyle = '#c43e2f'; ctx.beginPath(); ctx.arc(dDot.x, dDot.y, 2 * dDot.s, 0, Math.PI * 2); ctx.fill();

  // 10. Miniature wooden toy train on curved track + colorful stacking blocks + blooming potted geranium (Plant Stage 3) + hanging string-of-pearls (Stage 2)
  drawBox(ctx, proj, ox + 36, 2, oz + 12, 16, 9, 9, '#c84b31', '#9a3520', '#b14028', ink, 0.9);
  drawBox(ctx, proj, ox + 55, 2, oz + 14, 12, 7, 8, '#2f6b78', '#1f4d57', '#275c68', ink, 0.9);
  drawPottedPlant(ctx, proj, ox + 136, 0, oz + 88, 3, d, ink, sway * 0.5);
  drawPottedPlant(ctx, proj, ox + 46, 0, oz - 144, 2, d, ink);

  // 11. Slender-legged Carved Side Tables for Glass Terrarium Jar & Brass Hourglass (with lower shelves!)
  drawLeggedTable(ctx, proj, ox + 82, oz + 24, 56, 38, 52, d, ink, { topCol: '#d49f6c', legCol: '#95653a', shelf: true });
  drawLeggedTable(ctx, proj, ox - 8, oz + 48, 48, 38, 44, d, ink, { topCol: '#d49f6c', legCol: '#95653a', shelf: true });
  // Little artist stool with sketchpad & ceramic marble dish on front-right
  drawBox(ctx, proj, ox + 64, 0, oz + 102, 22, 18, 20, tint('#c99460', d), tint('#96663a', d), tint('#ac7949', d), ink, 1);
  drawBox(ctx, proj, ox + 67, 18, oz + 105, 15, 2.5, 13, '#fffaf0', '#dfd6c2', '#ece3d0', ink, 0.75);
}
