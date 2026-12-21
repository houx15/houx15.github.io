// Room 2: Sports & Mountain Aid Station — Real Hand-Illustrated Storybook Cutaway & Sprite Atlas
// Lazy-loaded on demand when visitor enters Sports Room or House Overview
import { ATLAS_FRAMES } from './house-atlas-sports.js';

export const SPORTS_WANDER_SPOTS = [
  { x: 498, y: 668 },
  { x: 382, y: 586 },
  { x: 642, y: 646 },
  { x: 738, y: 594 },
];

export const SPORTS_ROOM_SPEC = {
  id: 'sports',
  width: 1152,
  height: 864,
  bgUrl: '/assets/lab/art/sports-bg.webp',
  atlasUrl: '/assets/lab/art/sports-sprites.webp',
  frames: ATLAS_FRAMES,
  wanderSpots: SPORTS_WANDER_SPOTS,

  windowPanes: [
    [
      { x: 696, y: 238 },
      { x: 752, y: 270 },
      { x: 752, y: 426 },
      { x: 696, y: 394 },
    ],
  ],

  lampPools: [
    { x: 580, y: 520, r: 195, color: '255, 206, 128', weight: 0.9 },
    { x: 718, y: 360, r: 150, color: '255, 214, 146', weight: 0.55 },
  ],

  doors: [
    { to: 'study', side: 'left', x: 224, y: 486, r: 58 },
    { to: 'fun', side: 'front', x: 474, y: 742, r: 52 },
  ],

  ambientSprites: [
    { frame: 'mountain_sparrow', x: 724, y: 404, scale: 0.23, depth: 0.24, kind: 'sparrow' },
  ],

  placements: {
    'obj-personal-benchmark': {
      closed: 'locker-50_closed', open: 'locker-50_open',
      x: 468, y: 398, scale: 0.64, openScale: 0.72, depth: 0.34, anim: 'locker',
    },
    'obj-protect-brain': {
      closed: 'locker-70_closed', open: 'locker-70_open',
      x: 636, y: 390, scale: 0.64, openScale: 0.72, depth: 0.36, anim: 'locker',
    },
    'secret-aid-station': {
      closed: 'aid-station_closed', open: 'aid-station_open',
      x: 598, y: 502, scale: 0.43, openScale: 0.52, depth: 0.56, anim: 'jar',
    },
    'secret-trail-map': {
      closed: 'trail-map_closed', open: 'trail-map_open',
      x: 820, y: 262, scale: 0.48, openScale: 0.56, depth: 0.22, anim: 'board',
    },
  },

  drawForegroundDetails(ctx, state) {
    // Subtle sunbeam motes drifting across the mountain cabin floor in Sunlit & Dusk moods
    if (state.mood === 'sunlit' || state.mood === 'dusk') {
      ctx.save();
      ctx.fillStyle = state.mood === 'dusk' ? 'rgba(255, 218, 162, 0.62)' : 'rgba(255, 248, 220, 0.65)';
      for (let m = 0; m < 10; m++) {
        const bx = 610 + ((m * 31) % 165);
        const by = 320 + ((m * 41) % 230);
        const bob = state.reducedMotion ? 0 : Math.sin(state.t * 1.15 + m) * 6;
        ctx.beginPath();
        ctx.arc(bx + bob * 0.4, by + bob, (m % 2 === 0) ? 1.9 : 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  },
};
