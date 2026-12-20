// Room 1: The Study — 45+ distinct hand-crafted props & living details
// Lazy-loadable ES module for /lab/house/
import {
  tint, poly, drawBox, drawContactAO, drawGlow,
  drawLeggedTable, drawWainscoting, drawPottedPlant, drawStickyNote, drawStoryWindow,
} from './house-draw-utils.js';

export const STUDY_WANDER_SPOTS = [
  { x: 10, z: 18 },
  { x: -32, z: 36 },
  { x: 46, z: -24 },
  { x: -58, z: -20 },
  { x: 24, z: 54 },
];

export function drawStudyRoom(ctx, proj, ox, oz, state, mood, d, ink) {
  const sway = state.reducedMotion ? 0 : Math.sin(state.t * 1.4) * 1.8;

  // 1. Paneled wainscoting & chair rail
  drawWainscoting(ctx, proj, ox, oz, 54, d, ink, '#e8d7b8', '#dac7a5', '#b98d5c');

  // 2. Woven Persian-inspired terracotta rug with diamond medallions & braided fringe tassels
  poly(ctx, [proj(ox - 88, 0.8, oz - 48), proj(ox + 108, 0.8, oz - 48), proj(ox + 108, 0.8, oz + 108), proj(ox - 88, 0.8, oz + 108)],
    tint('#b14f33', d), ink, 1.1);
  poly(ctx, [proj(ox - 76, 1.1, oz - 36), proj(ox + 96, 1.1, oz - 36), proj(ox + 96, 1.1, oz + 96), proj(ox - 76, 1.1, oz + 96)],
    tint('#efd5a8', d), tint('#863a22', d), 1.0);
  poly(ctx, [proj(ox + 10, 1.4, oz - 16), proj(ox + 58, 1.4, oz + 30), proj(ox + 10, 1.4, oz + 76), proj(ox - 38, 1.4, oz + 30)],
    tint('#e4be86', d), tint('#ba6f46', d), 0.95);
  poly(ctx, [proj(ox + 10, 1.6, oz + 4), proj(ox + 34, 1.6, oz + 30), proj(ox + 10, 1.6, oz + 56), proj(ox - 14, 1.6, oz + 30)],
    tint('#c96846', d), null, 0);
  ctx.strokeStyle = tint('#ebe0c8', d); ctx.lineWidth = 1.4;
  for (let fx = -82; fx <= 102; fx += 11) {
    const a = proj(ox + fx, 1, oz + 108), b = proj(ox + fx, 1, oz + 116);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }

  // 3. Pair of cozy sheepskin slippers kicked askew by rug edge
  for (const [sx, sz, ang] of [[-58, 92, 0.32], [-42, 100, 0.55]]) {
    const sp = proj(ox + sx, 2, oz + sz);
    ctx.fillStyle = tint('#d99c3e', d);
    ctx.beginPath(); ctx.ellipse(sp.x, sp.y, 7.5 * sp.s, 4.2 * sp.s, ang, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 0.95; ctx.stroke();
    ctx.fillStyle = tint('#fff5e2', d);
    ctx.beginPath(); ctx.ellipse(sp.x - 1 * sp.s, sp.y - 0.6 * sp.s, 3.8 * sp.s, 2.2 * sp.s, ang, 0, Math.PI * 2); ctx.fill();
  }

  // 4. Framed watercolor mountain print on left wall + taped postcards beside window
  poly(ctx, [proj(ox - 170, 108, oz + 44), proj(ox - 170, 108, oz + 106), proj(ox - 170, 154, oz + 106), proj(ox - 170, 154, oz + 44)],
    tint('#fbf5e6', d), tint('#6b4528', d), 2.5);
  poly(ctx, [proj(ox - 169.5, 114, oz + 50), proj(ox - 169.5, 114, oz + 100), proj(ox - 169.5, 136, oz + 78), proj(ox - 169.5, 128, oz + 62)],
    tint('#5b848c', d), null, 0);
  // Taped postcards (Tsinghua gate, Princeton autumn leaf, coastal trail)
  for (const [px, py, col] of [[-26, 132, '#f5d2a4'], [-14, 114, '#c7dedb'], [142, 134, '#f0c4b8']]) {
    const pc = proj(ox + px, py, oz - 160.5);
    ctx.fillStyle = tint(col, d * 0.7);
    ctx.fillRect(pc.x - 7 * pc.s, pc.y - 5 * pc.s, 14 * pc.s, 10 * pc.s);
    ctx.strokeStyle = ink; ctx.lineWidth = 0.75; ctx.strokeRect(pc.x - 7 * pc.s, pc.y - 5 * pc.s, 14 * pc.s, 10 * pc.s);
    // Tiny masking tape strip on top
    ctx.fillStyle = 'rgba(255, 245, 210, 0.85)';
    ctx.fillRect(pc.x - 3 * pc.s, pc.y - 6.5 * pc.s, 6 * pc.s, 2.5 * pc.s);
  }

  // 5. Ticking wooden pendulum wall clock (live hands + swinging brass pendulum!)
  const ck = proj(ox - 28, 154, oz - 160.2);
  ctx.fillStyle = tint('#8c5730', d);
  ctx.beginPath(); ctx.arc(ck.x, ck.y, Math.max(9, 13.5 * ck.s), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 1.3; ctx.stroke();
  ctx.fillStyle = tint('#fff9ec', d * 0.5);
  ctx.beginPath(); ctx.arc(ck.x, ck.y, Math.max(7, 10 * ck.s), 0, Math.PI * 2); ctx.fill();
  const nowD = new Date();
  const secAng = state.reducedMotion ? 0.5 : ((nowD.getSeconds() + (state.t * 0.6)) / 60) * Math.PI * 2 - Math.PI / 2;
  const minAng = (nowD.getMinutes() / 60) * Math.PI * 2 - Math.PI / 2;
  const hrAng = (((nowD.getHours() % 12) + nowD.getMinutes() / 60) / 12) * Math.PI * 2 - Math.PI / 2;
  ctx.strokeStyle = '#2c1e16'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(ck.x, ck.y); ctx.lineTo(ck.x + Math.cos(hrAng) * 5.2 * ck.s, ck.y + Math.sin(hrAng) * 5.2 * ck.s); ctx.stroke();
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(ck.x, ck.y); ctx.lineTo(ck.x + Math.cos(minAng) * 7.8 * ck.s, ck.y + Math.sin(minAng) * 7.8 * ck.s); ctx.stroke();
  ctx.strokeStyle = '#c43e2f'; ctx.lineWidth = 0.85;
  ctx.beginPath(); ctx.moveTo(ck.x, ck.y); ctx.lineTo(ck.x + Math.cos(secAng) * 8.2 * ck.s, ck.y + Math.sin(secAng) * 8.2 * ck.s); ctx.stroke();
  // Swinging brass pendulum beneath clock
  const pendSwing = state.reducedMotion ? 0.12 : Math.sin(state.t * 3.1) * 0.28;
  const pEndX = ck.x + Math.sin(pendSwing) * 18 * ck.s;
  const pEndY = ck.y + 13 * ck.s + Math.cos(pendSwing) * 14 * ck.s;
  ctx.strokeStyle = '#c99338'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(ck.x, ck.y + 12 * ck.s); ctx.lineTo(pEndX, pEndY); ctx.stroke();
  ctx.fillStyle = '#ebba49';
  ctx.beginPath(); ctx.arc(pEndX, pEndY, Math.max(2.5, 3.8 * ck.s), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.stroke();

  // 6. Sunlit/rainy/dusk/night story window + fluttering linen curtains + propagation jar (Plant Stage 1!)
  drawStoryWindow(ctx, proj, ox + 4, ox + 126, 62, 162, oz - 161, state, mood, d, ink);
  drawPottedPlant(ctx, proj, ox + 22, 62, oz - 157, 1, d, ink, sway * 0.5);

  // 7. Tall Walnut Bookcase with crown molding, 30+ varied/tilted books, brass bookend & cascading pothos
  drawContactAO(ctx, proj, ox - 168, 0, oz - 134, 34, 128, 0.24);
  drawBox(ctx, proj, ox - 168, 0, oz - 134, 34, 162, 128,
    tint('#8c5936', d), tint('#683f23', d), tint('#9a653f', d), ink, 1.3);
  // Crown molding cap
  drawBox(ctx, proj, ox - 170, 162, oz - 136, 38, 6, 132,
    tint('#9d6840', d), tint('#754929', d), tint('#885834', d), ink, 1.1);
  const bookCols = ['#b54832', '#2f6b78', '#d49a3a', '#4f7a57', '#7b4e6b', '#c66f3d', '#3e5c76', '#a36746'];
  for (let shelf = 0; shelf < 4; shelf++) {
    const sy = 16 + shelf * 36;
    poly(ctx, [proj(ox - 134, sy, oz - 126), proj(ox - 134, sy, oz - 12), proj(ox - 134, sy + 28, oz - 12), proj(ox - 134, sy + 28, oz - 126)],
      tint('#3c2112', d), null, 0);
    for (let b = 0; b < 8; b++) {
      if (shelf === 3 && b === 7) continue;
      const bz = oz - 124 + b * 13.5;
      const bh = 19 + ((b * 5 + shelf * 7) % 9);
      const col = bookCols[(b + shelf * 3) % bookCols.length];
      drawBox(ctx, proj, ox - 144, sy, bz, 11, bh, 9.8,
        tint(col, d * 0.7), tint(col, d + 0.1), tint(col, d), ink, 0.75);
      // Tiny gold spine band on every 3rd book
      if ((b + shelf) % 3 === 0) {
        const sb = proj(ox - 133, sy + bh * 0.65, bz + 5);
        ctx.fillStyle = '#f2cc7e';
        ctx.fillRect(sb.x - 1.5 * sb.s, sb.y - 1 * sb.s, 3 * sb.s, 2 * sb.s);
      }
    }
  }
  // Cascading pothos plant perched on top of bookcase
  drawBox(ctx, proj, ox - 160, 168, oz - 34, 18, 15, 18, tint('#c46444', d), tint('#9a472b', d), tint('#ae5436', d), ink, 1);
  const vp = proj(ox - 144, 179, oz - 24);
  ctx.fillStyle = tint('#4a8556', d);
  for (const [dx, dy] of [[4, 4], [10, 12], [6, 22], [12, 29], [-4, -4], [8, -2], [15, 17]]) {
    ctx.beginPath(); ctx.ellipse(vp.x + (dx + sway * 0.4) * vp.s, vp.y + dy * vp.s, 5.2 * vp.s, 3.2 * vp.s, 0.4, 0, Math.PI * 2); ctx.fill();
  }

  // 8. Floor stack of oversized monographs with red bookmark ribbon sticking out (beside bookshelf)
  drawContactAO(ctx, proj, ox - 162, 0, oz + 2, 26, 22, 0.16);
  drawBox(ctx, proj, ox - 160, 0, oz + 2, 24, 5, 20, tint('#4e6b7c', d), tint('#344a57', d), tint('#3f5968', d), ink, 0.9);
  drawBox(ctx, proj, ox - 158, 5, oz + 4, 21, 5, 18, tint('#c86446', d), tint('#9a472f', d), tint('#b0553a', d), ink, 0.9);
  const fbm = proj(ox - 137, 8, oz + 12);
  ctx.strokeStyle = '#d63e2d'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(fbm.x, fbm.y); ctx.lineTo(fbm.x + 6 * fbm.s, fbm.y + 8 * fbm.s); ctx.stroke();

  // 9. Mature Monstera deliciosa (Plant Stage 3!) in back-left corner
  drawContactAO(ctx, proj, ox - 162, 0, oz - 156, 22, 22, 0.18);
  drawPottedPlant(ctx, proj, ox - 151, 0, oz - 145, 3, d, ink, sway * 0.6);

  // 10. Power strip + snaking black charging cables under desk + woven rattan wastebasket with paper ball
  drawBox(ctx, proj, ox - 44, 0, oz - 122, 28, 4, 9, tint('#e8e2d5', d), tint('#c4bdb0', d), tint('#d4cdc0', d), ink, 0.8);
  const cb1 = proj(ox - 20, 4, oz - 120), cb2 = proj(ox + 42, 4, oz - 146), cb3 = proj(ox + 108, 12, oz - 158);
  ctx.strokeStyle = 'rgba(34, 28, 24, 0.62)'; ctx.lineWidth = 1.65;
  ctx.beginPath(); ctx.moveTo(cb1.x, cb1.y); ctx.quadraticCurveTo(cb2.x, cb2.y + 10, cb3.x, cb3.y); ctx.stroke();
  // Woven rattan wastebasket tucked right of desk
  drawContactAO(ctx, proj, ox + 132, 0, oz - 84, 18, 18, 0.16);
  drawBox(ctx, proj, ox + 134, 0, oz - 82, 16, 20, 16, tint('#c49862', d), tint('#966e40', d), tint('#aa7f4e', d), ink, 0.95);
  const pb = proj(ox + 142, 20, oz - 74);
  ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.arc(pb.x, pb.y, 4 * pb.s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 0.7; ctx.stroke();

  // 11. Carved Slender-Legged Main Study Desk + Right Pedestal Cabinet + Felt Desk Mat + Mechanical Keyboard + Mouse + Pen Cup + Inkwell + Baby Succulent (Stage 2)
  drawLeggedTable(ctx, proj, ox - 102, oz - 134, 236, 56, 70, d, ink, { topCol: '#c68c57', legCol: '#85552f' });
  // Right pedestal drawer housing under desk
  drawBox(ctx, proj, ox + 84, 2, oz - 130, 46, 48, 62, tint('#9a653c', d), tint('#744929', d), tint('#855531', d), ink, 1.0);
  // Stitched dark-sage wool desk mat
  poly(ctx, [proj(ox - 12, 56.4, oz - 110), proj(ox + 66, 56.4, oz - 110), proj(ox + 66, 56.4, oz - 70), proj(ox - 12, 56.4, oz - 70)],
    tint('#48635a', d), tint('#324740', d), 0.9);
  // Wooden monitor riser
  drawBox(ctx, proj, ox - 4, 56, oz - 122, 64, 6, 20, tint('#9e693e', d), tint('#754b29', d), tint('#885831', d), ink, 0.95);
  // Mechanical keyboard with pastel accent keycaps + coiled aviator cord + wireless mouse
  drawBox(ctx, proj, ox + 2, 56.5, oz - 92, 42, 3, 14, tint('#f6f0e2', d), tint('#cec5b2', d), tint('#dfd6c4', d), ink, 0.85);
  poly(ctx, [proj(ox + 4, 59.8, oz - 90), proj(ox + 10, 59.8, oz - 90), proj(ox + 10, 59.8, oz - 86), proj(ox + 4, 59.8, oz - 86)], '#e07a5f', null, 0);
  poly(ctx, [proj(ox + 36, 59.8, oz - 83), proj(ox + 42, 59.8, oz - 83), proj(ox + 42, 59.8, oz - 79), proj(ox + 36, 59.8, oz - 79)], '#4e949e', null, 0);
  const ms = proj(ox + 54, 58, oz - 85);
  ctx.fillStyle = tint('#ede6d6', d);
  ctx.beginPath(); ctx.ellipse(ms.x, ms.y, 4.5 * ms.s, 3 * ms.s, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.stroke();
  // Ceramic pen cup with fountain pens & highlighter + tiny fountain inkwell + yellow sticky notes
  const cup = proj(ox - 58, 60, oz - 120);
  ctx.fillStyle = tint('#4a7f8a', d);
  ctx.fillRect(cup.x - 5 * cup.s, cup.y - 8 * cup.s, 10 * cup.s, 11 * cup.s);
  ctx.strokeStyle = ink; ctx.lineWidth = 0.9; ctx.strokeRect(cup.x - 5 * cup.s, cup.y - 8 * cup.s, 10 * cup.s, 11 * cup.s);
  ctx.strokeStyle = '#e07a5f'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(cup.x - 2 * cup.s, cup.y - 8 * cup.s); ctx.lineTo(cup.x - 5 * cup.s, cup.y - 16 * cup.s); ctx.stroke();
  ctx.strokeStyle = '#f2c14e';
  ctx.beginPath(); ctx.moveTo(cup.x + 2 * cup.s, cup.y - 8 * cup.s); ctx.lineTo(cup.x + 5 * cup.s, cup.y - 15 * cup.s); ctx.stroke();
  // Baby succulent (Plant Stage 2!) on desk back-right
  drawPottedPlant(ctx, proj, ox + 82, 56, oz - 124, 2, d, ink);
  // Handwritten yellow sticky notes on desk edge
  const sn1 = proj(ox + 72, 58, oz - 102);
  drawStickyNote(ctx, sn1.x, sn1.y, sn1.s * 0.9, '#ffe27a', ink);

  // 12. Cozy wooden swivel desk chair with cream lumbar cushion tucked slightly askew
  drawContactAO(ctx, proj, ox + 8, 0, oz - 48, 34, 34, 0.16);
  // Swivel star base legs
  const chC = proj(ox + 26, 2, oz - 32);
  ctx.strokeStyle = tint('#4c382a', d); ctx.lineWidth = 2;
  for (const [dx, dy] of [[-12, -5], [12, -5], [-10, 8], [10, 8]]) {
    ctx.beginPath(); ctx.moveTo(chC.x, chC.y); ctx.lineTo(chC.x + dx * chC.s, chC.y + dy * chC.s); ctx.stroke();
  }
  drawBox(ctx, proj, ox + 10, 22, oz - 44, 32, 5, 30, tint('#7c5236', d), tint('#5c3b25', d), tint('#6b462d', d), ink, 1);
  drawBox(ctx, proj, ox + 10, 27, oz - 20, 32, 26, 5, tint('#7c5236', d), tint('#5c3b25', d), tint('#6b462d', d), ink, 1);
  poly(ctx, [proj(ox + 13, 27.5, oz - 41), proj(ox + 39, 27.5, oz - 41), proj(ox + 39, 27.5, oz - 22), proj(ox + 13, 27.5, oz - 22)],
    tint('#ecd09e', d), ink, 0.8);

  // 13. Brass articulated architect desk lamp + warm volumetric light pool
  const lpBase = proj(ox - 10, 56, oz - 124), lpTop = proj(ox + 4, 106, oz - 122);
  ctx.strokeStyle = tint('#c79438', d * 0.4); ctx.lineWidth = Math.max(2, 3 * lpBase.s);
  ctx.beginPath();
  ctx.moveTo(lpBase.x, lpBase.y);
  ctx.lineTo(lpTop.x - 10 * lpBase.s, lpTop.y + 12 * lpBase.s);
  ctx.lineTo(lpTop.x + 4 * lpBase.s, lpTop.y);
  ctx.stroke();
  ctx.fillStyle = '#e5aa3e';
  ctx.beginPath(); ctx.arc(lpTop.x + 6 * lpBase.s, lpTop.y + 4 * lpBase.s, Math.max(5, 9 * lpBase.s), Math.PI, 0); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.stroke();
  drawGlow(ctx, lpTop.x + 8 * lpBase.s, lpTop.y + 24 * lpBase.s, Math.max(38, 82 * lpBase.s), 'rgba(255,212,126,ALPHA)', mood.lampGlow * 0.85);

  // 14. Slender-legged Research Side Table (with lower shelf & stacked notebooks!), Flashcard Table & Scale Stand
  drawLeggedTable(ctx, proj, ox + 62, oz + 22, 92, 40, 74, d, ink, { topCol: '#cd9762', legCol: '#8e5e36', shelf: true });
  // Lower-shelf stacked papers visible under research table
  drawBox(ctx, proj, ox + 76, 15, oz + 36, 26, 6, 22, tint('#f5eee0', d), tint('#d5cbb8', d), tint('#e5dcc8', d), ink, 0.8);
  drawLeggedTable(ctx, proj, ox - 128, oz + 16, 74, 40, 56, d, ink, { topCol: '#cd9762', legCol: '#8e5e36', shelf: true });
  drawLeggedTable(ctx, proj, ox - 32, oz + 52, 46, 40, 42, d, ink, { topCol: '#bf8a58', legCol: '#855732', shelf: false });

  // 15. Sleeping curled ginger tabby cat on the rug (gently breathing + twitching tail tip + floating "z"!)
  const breathe = state.reducedMotion ? 0 : Math.sin(state.t * 2.1) * 0.9;
  const cat = proj(ox - 34, 6, oz + 4);
  const cs = cat.s;
  ctx.fillStyle = 'rgba(38, 24, 14, 0.2)';
  ctx.beginPath(); ctx.ellipse(cat.x, cat.y + 5 * cs, 16 * cs, 7.5 * cs, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = tint('#df8c46', d * 0.8);
  ctx.beginPath(); ctx.ellipse(cat.x, cat.y - breathe * cs, (14 + breathe * 0.5) * cs, (9.2 + breathe * 0.5) * cs, 0.14, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 1.15; ctx.stroke();
  // Tabby stripes
  ctx.strokeStyle = tint('#a85923', d * 0.8); ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(cat.x - 5 * cs, cat.y - 6 * cs); ctx.lineTo(cat.x - 3 * cs, cat.y + 1 * cs);
  ctx.moveTo(cat.x, cat.y - 7 * cs); ctx.lineTo(cat.x + 2 * cs, cat.y);
  ctx.stroke();
  // Cat head + ears + closed sleepy eyes
  ctx.fillStyle = tint('#e69752', d * 0.8);
  ctx.beginPath(); ctx.arc(cat.x + 9.5 * cs, cat.y - 2.5 * cs, 6.2 * cs, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cat.x + 6 * cs, cat.y - 7.5 * cs); ctx.lineTo(cat.x + 8.5 * cs, cat.y - 13 * cs); ctx.lineTo(cat.x + 11.5 * cs, cat.y - 8 * cs);
  ctx.fill(); ctx.stroke();
  // Gently twitching curled tail
  const tailTip = state.reducedMotion ? 0 : Math.sin(state.t * 2.8) * 2.5;
  ctx.strokeStyle = tint('#c9722f', d * 0.8); ctx.lineWidth = Math.max(2, 3 * cs); ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cat.x - 11 * cs, cat.y + 2 * cs);
  ctx.quadraticCurveTo(cat.x - 17 * cs, cat.y - 4 * cs, cat.x - (13 + tailTip) * cs, cat.y - (8 - tailTip * 0.3) * cs);
  ctx.stroke();
  // Soft floating "z" when calm
  if (!state.reducedMotion) {
    const zPhase = (state.t * 0.55) % 1;
    ctx.fillStyle = `rgba(92, 64, 42, ${(1 - zPhase) * 0.65})`;
    ctx.font = `700 ${Math.max(8, Math.round(9 * cs))}px ui-monospace, monospace`;
    ctx.fillText('z', cat.x + (14 + zPhase * 5) * cs, cat.y - (12 + zPhase * 12) * cs);
  }
}
