// Room 3: Creative Fun Room & Mini Park — Real Hand-Illustrated Storybook Cutaway & Sprite Atlas
// Lazy-loaded on demand when visitor enters Fun Room or House Overview
import { ATLAS_FRAMES } from './house-atlas-fun.js';

export const FUN_WANDER_SPOTS = [
  { x: 526, y: 604 },
  { x: 454, y: 562 },
  { x: 638, y: 548 },
  { x: 598, y: 642 },
];

export const FUN_ROOM_SPEC = {
  id: 'fun',
  width: 1152,
  height: 864,
  bgUrl: '/assets/lab/art/fun-bg.webp',
  atlasUrl: '/assets/lab/art/fun-sprites.webp',
  frames: ATLAS_FRAMES,
  wanderSpots: FUN_WANDER_SPOTS,

  windowPanes: [
    [
      { x: 652, y: 226 },
      { x: 726, y: 268 },
      { x: 726, y: 410 },
      { x: 652, y: 368 },
    ],
  ],

  lampPools: [
    { x: 575, y: 196, r: 175, color: '255, 218, 134', weight: 0.95 },
    { x: 846, y: 516, r: 125, color: '255, 148, 92', weight: 0.9 },
    { x: 495, y: 565, r: 215, color: '255, 206, 142', weight: 0.45 },
  ],

  doors: [
    { to: 'study', side: 'left', x: 492, y: 356, r: 56 },
    { to: 'sports', side: 'right', x: 912, y: 478, r: 58 },
  ],

  ambientSprites: [],

  placements: {
    'obj-edadreams': {
      closed: 'retro-tv_closed', open: 'retro-tv_open',
      x: 392, y: 438, scale: 0.52, openScale: 0.58, depth: 0.44, anim: 'screen',
    },
    'secret-poetry-magnets': {
      closed: 'poetry-board_closed', open: 'poetry-board_open',
      x: 356, y: 304, scale: 0.54, openScale: 0.60, depth: 0.22, anim: 'board',
    },
    'secret-gashapon': {
      closed: 'gashapon_closed', open: 'gashapon_open',
      x: 574, y: 436, scale: 0.54, openScale: 0.60, depth: 0.42, anim: 'gashapon',
    },
    'obj-podcast-cutter': {
      closed: 'podcast-booth_closed', open: 'podcast-booth_open',
      x: 766, y: 436, scale: 0.52, openScale: 0.58, depth: 0.52, anim: 'screen',
    },
    'obj-garden-wasteland': {
      closed: 'glass-jar_closed', open: 'glass-jar_open',
      x: 712, y: 634, scale: 0.46, openScale: 0.54, depth: 0.78, anim: 'jar',
    },
    'obj-time-essay': {
      closed: 'hourglass_closed', open: 'hourglass_open',
      x: 576, y: 696, scale: 0.44, openScale: 0.50, depth: 0.84, anim: 'hourglass',
    },
  },

  drawForegroundDetails(ctx, state) {
    // 1. Gentle twinkling bokeh along the painted fairy lights & star lantern
    const bulbs = [
      [256, 260], [344, 214], [435, 166], [516, 126], [575, 196],
      [648, 152], [738, 200], [830, 250], [922, 300],
    ];
    ctx.save();
    for (let i = 0; i < bulbs.length; i++) {
      const [bx, by] = bulbs[i];
      const pulse = state.reducedMotion ? 0.85 : (0.65 + 0.35 * Math.sin(state.t * 2.5 + i * 1.1));
      const r = i === 4 ? 26 : 13;
      const g = ctx.createRadialGradient(bx, by, 1, bx, by, r);
      g.addColorStop(0, `rgba(255, 224, 138, ${(0.38 * pulse).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 224, 138, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Tiny rising bubbles in the windowsill goldfish bowl (672, 382)
    if (!state.reducedMotion) {
      for (let b = 0; b < 2; b++) {
        const phase = (state.t * 0.75 + b * 0.5) % 1;
        ctx.fillStyle = `rgba(255, 255, 255, ${(Math.sin(phase * Math.PI) * 0.8).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(672 + b * 4, 386 - phase * 11, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Hand-inked miniature Vinyl Record Sleeve & 33⅓ disc leaning beside the hourglass on front-center table (556, 710)
    ctx.save();
    ctx.translate(556, 712);
    ctx.rotate(-0.18);
    ctx.fillStyle = '#c85a3b';
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-14, -14, 24, 24, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f5e8ce';
    ctx.fillRect(-10, -10, 16, 9);
    // Black vinyl LP peeking out of top-right of sleeve
    ctx.fillStyle = '#1e1b18';
    ctx.beginPath();
    ctx.arc(9, -2, 10.5, -Math.PI * 0.55, Math.PI * 0.55);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e5b24c';
    ctx.beginPath();
    ctx.arc(9, -2, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  },
};
