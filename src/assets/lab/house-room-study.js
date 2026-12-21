// Room 1: The Study — Real Hand-Illustrated Storybook Cutaway & Prop Sprite Atlas
// Lazy-loaded ES module for /lab/house/
import { ATLAS_FRAMES } from './house-atlas-study.js';

export const STUDY_WANDER_SPOTS = [
  { x: 548, y: 566 },
  { x: 455, y: 612 },
  { x: 618, y: 522 },
  { x: 356, y: 572 },
  { x: 822, y: 556 },
];

// Coordinates in native 1152 x 864 illustrated Study cutaway painting space
export const STUDY_ROOM_SPEC = {
  id: 'study',
  width: 1152,
  height: 864,
  bgUrl: '/assets/lab/art/study-bg.webp',
  atlasUrl: '/assets/lab/art/study-sprites.webp',
  frames: ATLAS_FRAMES,
  wanderSpots: STUDY_WANDER_SPOTS,

  // Exterior window glass polygon (for rainy streaks, dusk wash, night stars)
  windowPanes: [
    [
      { x: 700, y: 186 },
      { x: 804, y: 244 },
      { x: 802, y: 408 },
      { x: 696, y: 348 },
    ],
  ],

  // Warm lamp pools illuminated during Dusk / Rainy / Lamp night
  lampPools: [
    { x: 676, y: 392, r: 165, color: '255, 212, 128', weight: 1.0 },
    { x: 530, y: 550, r: 210, color: '255, 198, 118', weight: 0.45 },
  ],

  doors: [
    { to: 'sports', side: 'right', x: 916, y: 472, r: 58 },
    { to: 'fun', side: 'front', x: 334, y: 668, r: 50 },
  ],

  ambientSprites: [
    { frame: 'floor_books', x: 856, y: 544, scale: 0.44, depth: 0.72, kind: 'static' },
    { frame: 'ginger_cat', x: 484, y: 562, scale: 0.46, depth: 0.65, kind: 'cat' },
  ],

  // All 21 interactive Study entries (17 catalog works + 4 hidden secrets)
  placements: {
    // Main Study Desk & Pedestal
    'obj-knoweia': {
      closed: 'laptop_closed', open: 'laptop_open',
      x: 636, y: 386, scale: 0.43, openScale: 0.50, depth: 0.42, anim: 'book',
    },
    'obj-mind-imprint': {
      closed: 'monitor_closed', open: 'monitor_open',
      x: 710, y: 378, scale: 0.56, openScale: 0.60, depth: 0.44, anim: 'screen',
    },
    'obj-booky-epub': {
      closed: 'eink_closed', open: 'eink_open',
      x: 658, y: 428, scale: 0.34, openScale: 0.43, depth: 0.50, anim: 'book',
    },
    'obj-mass-notes': {
      closed: 'spiral-notebook_closed', open: 'spiral-notebook_open',
      x: 702, y: 444, scale: 0.33, openScale: 0.43, depth: 0.53, anim: 'book',
    },
    'obj-review-hub': {
      closed: 'envelope-red_closed', open: 'envelope-red_open',
      x: 744, y: 426, scale: 0.34, openScale: 0.43, depth: 0.51, anim: 'book',
    },
    'obj-dailynuts': {
      closed: 'morning-box_closed', open: 'morning-box_open',
      x: 786, y: 446, scale: 0.38, openScale: 0.46, depth: 0.55, anim: 'box',
    },
    'secret-desk-tea': {
      closed: 'tea-mug_closed', open: 'tea-mug_open',
      x: 766, y: 398, scale: 0.30, openScale: 0.37, depth: 0.46, anim: 'mug',
    },
    'secret-photo-album': {
      closed: 'photo-album_closed', open: 'photo-album_open',
      x: 808, y: 416, scale: 0.35, openScale: 0.46, depth: 0.48, anim: 'book',
    },
    'obj-claude-coach': {
      closed: 'desk-drawer_closed', open: 'desk-drawer_open',
      x: 742, y: 492, scale: 0.40, openScale: 0.46, depth: 0.58, anim: 'drawer-left',
    },

    // Back Walls, Ceiling Beam & Tall Walnut Bookcase
    'obj-lit-flow': {
      closed: 'pinboard_closed', open: 'pinboard_open',
      x: 528, y: 222, scale: 0.52, openScale: 0.56, depth: 0.18, anim: 'board',
    },
    'obj-friends-polarization': {
      closed: 'network-mobile_closed', open: 'network-mobile_open',
      x: 294, y: 214, scale: 0.48, openScale: 0.54, depth: 0.30, anim: 'mobile',
    },
    'secret-bookshelf': {
      closed: 'secret-book_closed', open: 'secret-book_open',
      x: 424, y: 342, scale: 0.32, openScale: 0.43, depth: 0.28, anim: 'drawer-right',
    },
    'obj-nlp-review': {
      closed: 'atlas-book_closed', open: 'atlas-book_open',
      x: 382, y: 432, scale: 0.33, openScale: 0.45, depth: 0.32, anim: 'book',
    },
    'obj-policy-diffusion': {
      closed: 'scroll-tube_closed', open: 'scroll-tube_open',
      x: 446, y: 504, scale: 0.38, openScale: 0.48, depth: 0.38, anim: 'scroll',
    },

    // Front-Left Side Table & Corner Chronometer
    'obj-lingloom': {
      closed: 'flashcard-box_closed', open: 'flashcard-box_open',
      x: 248, y: 468, scale: 0.40, openScale: 0.47, depth: 0.58, anim: 'box',
    },
    'obj-vocab-builder': {
      closed: 'side-drawer_closed', open: 'side-drawer_open',
      x: 292, y: 492, scale: 0.39, openScale: 0.45, depth: 0.61, anim: 'drawer-right',
    },
    'secret-time-machine': {
      closed: 'time-machine_closed', open: 'time-machine_open',
      x: 192, y: 568, scale: 0.58, openScale: 0.63, depth: 0.68, anim: 'locker',
    },

    // Front-Center Pedestal & Front-Right Research Table
    'obj-software-labor': {
      closed: 'envelope-scale_closed', open: 'envelope-scale_open',
      x: 578, y: 632, scale: 0.43, openScale: 0.51, depth: 0.84, anim: 'scale',
    },
    'obj-trust-imputation': {
      closed: 'ledger-lens_closed', open: 'ledger-lens_open',
      x: 680, y: 612, scale: 0.40, openScale: 0.48, depth: 0.78, anim: 'book',
    },
    'obj-opinion-structures': {
      closed: 'envelope-survey_closed', open: 'envelope-survey_open',
      x: 724, y: 588, scale: 0.40, openScale: 0.48, depth: 0.75, anim: 'box',
    },
    'obj-llm-as-reviewer': {
      closed: 'clipboard-stamp_closed', open: 'clipboard-stamp_open',
      x: 764, y: 564, scale: 0.39, openScale: 0.47, depth: 0.72, anim: 'book',
    },
  },

  // Subtle living storybook micro-animations painted in room coordinate space (1152 x 864)
  drawForegroundDetails(ctx, state) {
    // 1. Live ticking hands + swinging brass pendulum on the painted wooden wall clock at (622, 203)
    const cx = 622, cy = 203;
    const now = new Date();
    const sec = state.reducedMotion ? 12 : now.getSeconds() + (state.t % 1);
    const min = now.getMinutes() + sec / 60;
    const hr = (now.getHours() % 12) + min / 60;
    const hrAng = (hr / 12) * Math.PI * 2 - Math.PI / 2;
    const minAng = (min / 60) * Math.PI * 2 - Math.PI / 2;
    const secAng = (sec / 60) * Math.PI * 2 - Math.PI / 2;

    ctx.save();
    // Swinging brass pendulum beneath the painted clock rim
    const swing = state.reducedMotion ? 0.1 : Math.sin(state.t * 3.0) * 0.24;
    const px = cx + Math.sin(swing) * 18;
    const py = cy + 25 + Math.cos(swing) * 16;
    ctx.strokeStyle = '#9c6e27';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(cx, cy + 24);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.fillStyle = '#e5b54c';
    ctx.beginPath();
    ctx.arc(px, py, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Isometric oval perspective adjustment on clock hands
    ctx.translate(cx, cy);
    ctx.scale(0.84, 1.0);
    ctx.strokeStyle = '#2b1d14';
    ctx.lineCap = 'round';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(hrAng) * 10, Math.sin(hrAng) * 10);
    ctx.stroke();

    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(minAng) * 14.5, Math.sin(minAng) * 14.5);
    ctx.stroke();

    ctx.strokeStyle = '#b8432e';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(secAng) * 15, Math.sin(secAng) * 15);
    ctx.stroke();

    ctx.fillStyle = '#2b1d14';
    ctx.beginPath();
    ctx.arc(0, 0, 2.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 2. Delicate rising watercolor steam wisps above the terracotta tea mug (766, 382)
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const phase = state.reducedMotion ? 0.4 : ((state.t * 0.42 + i * 0.5) % 1);
      const alpha = Math.sin(phase * Math.PI) * 0.52;
      const drift = state.reducedMotion ? 0 : Math.sin(state.t * 2.1 + i * 2) * 4;
      ctx.strokeStyle = `rgba(255, 250, 240, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(764 + i * 4, 383 - phase * 8);
      ctx.quadraticCurveTo(764 + drift, 372 - phase * 14, 766 - drift * 0.6, 360 - phase * 18);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Soft drifting sunbeam dust motes in sunlit & dusk moods
    if (state.mood === 'sunlit' || state.mood === 'dusk') {
      ctx.save();
      ctx.fillStyle = state.mood === 'dusk' ? 'rgba(255, 220, 165, 0.65)' : 'rgba(255, 248, 220, 0.68)';
      for (let m = 0; m < 12; m++) {
        const bx = 650 + ((m * 37) % 190);
        const by = 270 + ((m * 43) % 240);
        const bob = state.reducedMotion ? 0 : Math.sin(state.t * 1.1 + m * 0.9) * 7;
        ctx.beginPath();
        ctx.arc(bx + bob * 0.5, by + bob, (m % 3 === 0) ? 2.1 : 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  },
};
