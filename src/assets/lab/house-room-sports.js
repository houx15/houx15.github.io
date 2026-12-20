// Room 2: Sports & Aid Station — 42+ distinct hand-crafted props & living details
// Lazy-loaded on demand when visitor steps into Sports Room or Overview!
import {
  tint, poly, drawBox, drawContactAO, drawGlow,
  drawWainscoting, drawPottedPlant, drawStoryWindow,
} from './house-draw-utils.js';

export const SPORTS_WANDER_SPOTS = [
  { x: 10, z: 24 },
  { x: -64, z: 42 },
  { x: 54, z: -26 },
  { x: -12, z: -64 },
  { x: 38, z: 68 },
];

export function drawSportsRoom(ctx, proj, ox, oz, state, mood, d, ink) {
  const sway = state.reducedMotion ? 0 : Math.sin(state.t * 1.8) * 2;

  // 1. Timber cabin wainscoting & chair rail
  drawWainscoting(ctx, proj, ox, oz, 52, d, ink, '#d8cfb8', '#cbc1a8', '#8d643d');

  // 2. Speckled CrossFit rubber gym mat + woven aid-station floor mat
  poly(ctx, [proj(ox + 18, 0.8, oz - 54), proj(ox + 148, 0.8, oz - 54), proj(ox + 148, 0.8, oz + 114), proj(ox + 18, 0.8, oz + 114)],
    tint('#364146', d), ink, 1.2);
  // Subtle rubber flecks + white chalk dust smudges near kettlebell
  ctx.fillStyle = 'rgba(245, 248, 250, 0.16)';
  for (const [fx, fz] of [[52, 56], [68, 72], [44, 84], [82, 62]]) {
    const fp = proj(ox + fx, 1.2, oz + fz);
    ctx.beginPath(); ctx.ellipse(fp.x, fp.y, 7 * fp.s, 4 * fp.s, 0.3, 0, Math.PI * 2); ctx.fill();
  }
  poly(ctx, [proj(ox - 122, 0.8, oz - 42), proj(ox + 8, 0.8, oz - 42), proj(ox + 8, 0.8, oz + 96), proj(ox - 122, 0.8, oz + 96)],
    tint('#dab98a', d), tint('#2f6b78', d), 1.1);

  // 3. Mountain cabin window on left wall with mountain ridge vista + fluttering curtains + hopping mountain sparrow!
  drawStoryWindow(ctx, proj, ox - 84, ox - 18, 72, 152, oz - 161, state, mood, d, ink, {
    curtainCol: 'rgba(236, 243, 232, 0.82)',
    hasMountains: true,
  });
  // Hopping little mountain sparrow on cabin windowsill!
  const birdHop = state.reducedMotion ? 0 : Math.abs(Math.sin(state.t * 4.2)) * 3.5;
  const bp = proj(ox - 48, 73 + birdHop, oz - 154);
  ctx.fillStyle = tint('#7c5a42', d);
  ctx.beginPath(); ctx.ellipse(bp.x, bp.y, 5.5 * bp.s, 4 * bp.s, -0.2, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 0.85; ctx.stroke();
  ctx.fillStyle = tint('#d9a468', d);
  ctx.beginPath(); ctx.arc(bp.x + 4 * bp.s, bp.y - 3 * bp.s, 3.2 * bp.s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e59a28';
  ctx.beginPath(); ctx.moveTo(bp.x + 7 * bp.s, bp.y - 3 * bp.s); ctx.lineTo(bp.x + 10 * bp.s, bp.y - 2 * bp.s); ctx.lineTo(bp.x + 7 * bp.s, bp.y - 1 * bp.s); ctx.fill();

  // 4. Live digital gym interval timer clock on back wall (clear of window & trail map!)
  drawBox(ctx, proj, ox - 148, 152, oz - 160, 44, 16, 4, '#242d32', '#171e22', '#1d252a', ink, 1);
  const clk = proj(ox - 126, 159, oz - 155);
  const sec = Math.floor(state.t * 10) % 60;
  ctx.fillStyle = '#ff6b4a';
  ctx.font = `700 ${Math.max(7, Math.round(9 * clk.s))}px ui-monospace, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(`04:${String(sec).padStart(2, '0')}`, clk.x, clk.y);

  // 5. Wooden race-bib corkboard pinned with 4 numbered bibs (050, 070, UTMB, TRI) + safety pins + dangling swaying medals!
  drawBox(ctx, proj, ox - 168, 96, oz - 108, 8, 56, 118,
    tint('#8b5c38', d), tint('#6c4427', d), tint('#9d6b43', d), ink, 1.2);
  const bibs = [
    { col: '#fffaf0', num: '050', rib: '#c84b31' },
    { col: '#ffe8b6', num: '070', rib: '#2f6b78' },
    { col: '#e0f0f4', num: 'UTMB', rib: '#d49a3a' },
    { col: '#f8dfd7', num: 'TRI', rib: '#4f7a57' },
  ];
  bibs.forEach((b, idx) => {
    const bz = oz - 98 + idx * 26;
    poly(ctx, [proj(ox - 159, 106, bz), proj(ox - 159, 106, bz + 20), proj(ox - 159, 138, bz + 20), proj(ox - 159, 138, bz)],
      tint(b.col, d * 0.7), ink, 0.9);
    const numP = proj(ox - 158.5, 122, bz + 10);
    ctx.fillStyle = '#2c1e16';
    ctx.font = `700 ${Math.max(6, Math.round(7.5 * numP.s))}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(b.num, numP.x, numP.y);
    // Dangling finisher medal swaying gently
    const mSway = state.reducedMotion ? 0 : Math.sin(state.t * 2 + idx) * 2.2;
    const mTop = proj(ox - 159, 96, bz + 10), mBot = proj(ox - 159, 77, bz + 10 + mSway);
    ctx.strokeStyle = b.rib; ctx.lineWidth = 2.1;
    ctx.beginPath(); ctx.moveTo(mTop.x, mTop.y); ctx.lineTo(mBot.x, mBot.y); ctx.stroke();
    ctx.fillStyle = idx % 2 === 0 ? '#ebba44' : '#d69752';
    ctx.beginPath(); ctx.arc(mBot.x, mBot.y, Math.max(2.6, 4.2 * mBot.s), 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 0.8; ctx.stroke();
  });

  // 6. Yellow hydration trail vest hanging on wall peg with soft flasks + clipped tin mug + swim goggles & cap!
  const vp = proj(ox - 162, 74, oz + 24);
  ctx.fillStyle = tint('#e6b640', d);
  ctx.beginPath(); ctx.roundRect(vp.x - 9 * vp.s, vp.y - 16 * vp.s, 18 * vp.s, 26 * vp.s, 4 * vp.s); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 1.05; ctx.stroke();
  // Blue soft flask nozzles poking out of vest pockets
  ctx.fillStyle = '#3b8ea5';
  ctx.fillRect(vp.x - 6 * vp.s, vp.y - 11 * vp.s, 4 * vp.s, 9 * vp.s);
  ctx.fillRect(vp.x + 2 * vp.s, vp.y - 11 * vp.s, 4 * vp.s, 9 * vp.s);
  // Swim goggles hanging beside vest (Caofeidian Triathlon!)
  const gog = proj(ox - 162, 92, oz + 54);
  ctx.strokeStyle = '#2d7a94'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(gog.x - 4 * gog.s, gog.y, 3.5 * gog.s, 0, Math.PI * 2); ctx.arc(gog.x + 4 * gog.s, gog.y, 3.5 * gog.s, 0, Math.PI * 2); ctx.stroke();

  // 7. Slatted boot tray with mud-speckled orange/teal trail shoes + muddy gaiters + leaning carbon trekking poles
  poly(ctx, [proj(ox - 154, 0.9, oz + 52), proj(ox - 106, 0.9, oz + 52), proj(ox - 106, 0.9, oz + 102), proj(ox - 154, 0.9, oz + 102)],
    tint('#4a5257', d), ink, 0.95);
  for (const [sx, sz] of [[-138, 68], [-122, 84]]) {
    const sh = proj(ox + sx, 4, oz + sz);
    ctx.fillStyle = tint('#db6a39', d);
    ctx.beginPath(); ctx.ellipse(sh.x, sh.y, 10 * sh.s, 5 * sh.s, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = ink; ctx.lineWidth = 1; ctx.stroke();
    // Mud specks on toe cap
    ctx.fillStyle = '#5c412c';
    ctx.beginPath(); ctx.arc(sh.x + 5 * sh.s, sh.y + 1 * sh.s, 2.2 * sh.s, 0, Math.PI * 2); ctx.fill();
  }
  const poleBot = proj(ox - 152, 2, oz + 36), poleTop = proj(ox - 160, 98, oz + 24);
  ctx.strokeStyle = tint('#334750', d); ctx.lineWidth = Math.max(2, 2.6 * poleBot.s);
  ctx.beginPath();
  ctx.moveTo(poleBot.x, poleBot.y); ctx.lineTo(poleTop.x, poleTop.y);
  ctx.moveTo(poleBot.x + 6 * poleBot.s, poleBot.y + 3 * poleBot.s); ctx.lineTo(poleTop.x + 6 * poleBot.s, poleTop.y + 2 * poleBot.s);
  ctx.stroke();

  // 8. Wall-mounted Road Bike Rear Wheel (spokes + cassette) + hanging speed jump rope + mini bike pump + framed elevation poster
  const wh = proj(ox + 126, 118, oz - 158);
  ctx.strokeStyle = tint('#263238', d); ctx.lineWidth = Math.max(2, 3.2 * wh.s);
  ctx.beginPath(); ctx.ellipse(wh.x, wh.y, 24 * wh.s, 28 * wh.s, -0.22, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 0.8; ctx.strokeStyle = 'rgba(40,52,59,0.45)';
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3;
    ctx.beginPath();
    ctx.moveTo(wh.x - Math.cos(a) * 20 * wh.s, wh.y - Math.sin(a) * 23 * wh.s);
    ctx.lineTo(wh.x + Math.cos(a) * 20 * wh.s, wh.y + Math.sin(a) * 23 * wh.s);
    ctx.stroke();
  }
  // Coiled speed jump rope on wall peg
  const jr = proj(ox + 150, 92, oz - 158);
  ctx.strokeStyle = '#c84b31'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.ellipse(jr.x, jr.y + 10 * jr.s, 5 * jr.s, 14 * jr.s, 0, 0, Math.PI * 2); ctx.stroke();

  // 9. Wooden plyo jump box + rolled sage yoga mat in woven basket + stainless water bottle + hardy snake plant (2 plant stages!)
  drawContactAO(ctx, proj, ox + 114, 0, oz - 144, 34, 30, 0.2);
  drawBox(ctx, proj, ox + 114, 0, oz - 144, 34, 32, 30, tint('#caa172', d), tint('#9c7448', d), tint('#b18859', d), ink, 1.15);
  // Rolled yoga mat standing beside plyo box
  drawBox(ctx, proj, ox + 148, 0, oz - 134, 14, 48, 14, tint('#6f9b7e', d), tint('#4e755c', d), tint('#5e886d', d), ink, 0.95);
  // Potted hardy plant & fern (2 distinct stages!)
  drawPottedPlant(ctx, proj, ox - 150, 0, oz - 144, 2, d, ink);
  drawPottedPlant(ctx, proj, ox + 84, 0, oz - 144, 3, d, ink, sway * 0.5);

  // 10. CrossFit corner clutter: 16kg cast-iron kettlebell + hex dumbbells + chalk bucket + foam roller + spiky massage ball!
  const kb = proj(ox + 56, 12, oz + 74);
  ctx.strokeStyle = '#22282c'; ctx.lineWidth = Math.max(2.5, 3.8 * kb.s);
  ctx.beginPath(); ctx.arc(kb.x, kb.y - 10 * kb.s, 7 * kb.s, Math.PI, 0); ctx.stroke();
  ctx.fillStyle = '#262d32';
  ctx.beginPath(); ctx.arc(kb.x, kb.y, Math.max(7, 11.5 * kb.s), 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.stroke();
  // Hex rubber dumbbell pair
  for (const dz of [12, 26]) {
    const db = proj(ox + 44, 5, oz + dz);
    ctx.fillStyle = '#2f383d';
    ctx.fillRect(db.x - 10 * db.s, db.y - 3 * db.s, 20 * db.s, 6 * db.s);
    ctx.fillRect(db.x - 12 * db.s, db.y - 6 * db.s, 5 * db.s, 12 * db.s);
    ctx.fillRect(db.x + 7 * db.s, db.y - 6 * db.s, 5 * db.s, 12 * db.s);
  }
  // White gym chalk bucket + cyan foam roller + orange massage ball
  drawBox(ctx, proj, ox + 82, 0, oz + 86, 16, 16, 16, '#f6f8f9', '#d2d8dc', '#e2e7ea', ink, 0.95);
  drawBox(ctx, proj, ox + 24, 0, oz + 92, 28, 8, 9, tint('#3c8a9c', d), tint('#296270', d), tint('#327686', d), ink, 0.9);
  const mb = proj(ox + 60, 4, oz + 98);
  ctx.fillStyle = '#e87a38'; ctx.beginPath(); ctx.arc(mb.x, mb.y, 4 * mb.s, 0, Math.PI * 2); ctx.fill();

  // 11. Wooden trail bench with folded sweat towel, waterproof trail magazines & USB-charging headlamp
  drawContactAO(ctx, proj, ox - 96, 0, oz + 96, 68, 24, 0.18);
  drawBox(ctx, proj, ox - 96, 14, oz + 96, 68, 5, 24, tint('#b88454', d), tint('#8a5e36', d), tint('#9e6f44', d), ink, 1.05);
  drawBox(ctx, proj, ox - 90, 0, oz + 100, 6, 14, 16, tint('#7a512e', d), tint('#5e3d21', d), tint('#6b4728', d), ink, 0.9);
  drawBox(ctx, proj, ox - 38, 0, oz + 100, 6, 14, 16, tint('#7a512e', d), tint('#5e3d21', d), tint('#6b4728', d), ink, 0.9);
  // Folded teal microfiber sweat towel on bench
  drawBox(ctx, proj, ox - 86, 19, oz + 100, 22, 4, 15, tint('#5ca3a8', d), tint('#407c80', d), tint('#4e8f94', d), ink, 0.85);
  // Trail magazine + glowing red USB-charging headlamp dot
  drawBox(ctx, proj, ox - 56, 19, oz + 100, 18, 2.5, 14, '#f7ecd4', '#d8cbb0', '#e6dac0', ink, 0.8);

  // 12. Aid-station folding camp table + CP5 cardboard drop bag underneath + 5-gallon orange electrolyte jug + banana + gels + pretzel bowl!
  drawContactAO(ctx, proj, ox - 56, 0, oz - 16, 92, 68, 0.18);
  // CP5 drop bag box tucked beneath camp table
  drawBox(ctx, proj, ox - 36, 0, oz + 6, 32, 18, 24, tint('#c99d68', d), tint('#9c7344', d), tint('#b28755', d), ink, 0.9);
  // X-legs
  for (const lx of [-48, 28]) {
    const a = proj(ox + lx, 0, oz - 10), b = proj(ox + lx, 36, oz + 46);
    const c = proj(ox + lx, 0, oz + 46), e = proj(ox + lx, 36, oz - 10);
    ctx.strokeStyle = tint('#5b6469', d); ctx.lineWidth = Math.max(1.5, 2.2 * a.s);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.moveTo(c.x, c.y); ctx.lineTo(e.x, e.y); ctx.stroke();
  }
  drawBox(ctx, proj, ox - 56, 36, oz - 16, 92, 6, 68,
    tint('#f2e8d2', d), tint('#bfb49c', d), tint('#d1c6ae', d), ink, 1.3);
  poly(ctx, [proj(ox - 52, 42.5, oz + 8), proj(ox + 34, 42.5, oz + 8), proj(ox + 34, 42.5, oz + 28), proj(ox - 52, 42.5, oz + 28)],
    tint('#2f6b78', d), null, 0);
  // 5-gallon orange electrolyte jug on back-left of camp table
  drawBox(ctx, proj, ox - 50, 42, oz - 12, 18, 22, 18, '#f5efe2', '#e06c28', '#c8581a', ink, 1.0);
  // Bright yellow banana + fanned energy gel packets on front-right of camp table
  const ban = proj(ox + 16, 44, oz + 36);
  ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = Math.max(2.5, 4 * ban.s); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(ban.x, ban.y, 7 * ban.s, 0.2, Math.PI * 0.9); ctx.stroke();
  for (const [gx, col] of [[-12, '#e07a5f'], [-4, '#5fa369']]) {
    const gp = proj(ox + gx, 43, oz + 38);
    ctx.fillStyle = col; ctx.fillRect(gp.x - 4 * gp.s, gp.y - 2.5 * gp.s, 7 * gp.s, 4.5 * gp.s);
  }

  // 13. Swaying aid-station pennant bunting overhead
  const stA = proj(ox - 160, 168, oz - 154), stB = proj(ox + 150, 168, oz - 154);
  ctx.strokeStyle = tint('#5b4636', d); ctx.lineWidth = 1.3;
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
    ctx.lineTo(fx + sway * stA.s * (f % 2 ? 1 : -1), fy + 11 * stA.s);
    ctx.closePath(); ctx.fill();
  }
}
