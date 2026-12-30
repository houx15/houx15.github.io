// Each cell is a complete drawing. Coordinates are in the 1440 × 810 painting.
const width = 186, height = 132;
export const stride = 50.48;

function cel(g, sheet, id, x, y, w, h, sx = 0, sy = 0, sw = width, sh = height) {
  const ratio = sheet.naturalWidth / (10 * width);
  g.drawImage(sheet, (id % 10 * width + sx) * ratio, (Math.floor(id / 10) * height + sy) * ratio,
    sw * ratio, sh * ratio, x, y, w, h);
}

// Keep the pottery fixed. Only the contents inside the lip change.
export function drawBowl(g, sheet, water, level, muzzle) {
  const empty = water ? 103 : 101;
  cel(g, sheet, empty, -40, -35, 80, 52, 56, 83, 80, 52);
  if (level) {
    g.save();
    const half = level === 1;
    g.beginPath();
    g.ellipse(0, half ? -12.5 : water ? -14 : -15.5, half ? 17 : 19, half ? 4 : 6, 0, 0, 2 * Math.PI);
    g.clip();
    // The back of the inner wall shows as the surface recedes.
    if (half) cel(g, sheet, empty + 1, -17, -17, 34, 9, 80, 100, 32, 9);
    else cel(g, sheet, empty + 1, -20, -22, 40, 14, 76, 96, 40, 14);
    g.restore();
  }
  if (muzzle) {
    // Clear only the overlapping silhouette above the curved front lip.
    // The original puppy shows through from the canvas underneath.
    g.save();
    g.translate(0, water ? 1.5 : 0);
    g.beginPath();
    g.moveTo(-40, -38);
    g.lineTo(-40, -16);
    g.lineTo(-20, -16);
    g.bezierCurveTo(-19, -8, 19, -8, 20, -16);
    g.lineTo(40, -16);
    g.lineTo(40, -38);
    g.clip();
    g.globalCompositeOperation = 'destination-out';
    g.translate(muzzle.x, muzzle.y - (water ? 1.5 : 0));
    g.scale(muzzle.face, 1);
    cel(g, sheet, muzzle.id, -96, -118, width, height);
    g.restore();
  }
}

export function drawSpill(g, sheet, books, x, y, w, angle) {
  const h = w * (books ? .60 : .46);
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  cel(g, sheet, books ? 105 : 106, -w / 2, -h / 2, w, h, 24, 16, 144, 102);
  g.restore();
}

// The walks face left. All other clips face right except the start of a pivot.
export function drawSamoyed(g, sheet, id, face) {
  const lying = id >= 69 && id <= 89;
  g.save();
  g.translate(0, -3);
  g.scale(lying ? 78 : 65, lying ? 14 : 11);
  const shadow = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, lying ? '#3d2413ac' : '#3d241381');
  shadow.addColorStop(1, '#3d241300');
  g.fillStyle = shadow;
  g.fillRect(-1, -1, 2, 2);
  g.restore();
  g.save();
  g.scale(id < 22 ? -face : face, 1);
  cel(g, sheet, id, -96, -118, width, height);
  g.restore();
}

const clips = {
  look: [8, 9, 10, 10, 9, 8],
  turn: [8, 9, 10, 11, 12, 13],
  sit: [22, 23, 24, 25, 26, 27, 31, 28, 29, 31, 30],
  sniff: [32, 33, 34, 35, 36, 37, 36, 35, 34, 33, 32],
  books: [38, 39, 40, 41, 42, 43],
  papers: [44, 45, 46, 47, 48, 49],
  caught: [50, 51, 52, 53, 53, 52, 51, 50],
  down: [66, 67, 68, 69, 70, 71],
  sleep: [72, 73, 74, 75, 75, 74, 73],
  rise: [87, 88, 89, 90, 91],
  shake: [92, 93, 94, 95, 96, 97, 98, 99, 94, 95, 96, 97, 98, 99, 92],
  scratch: [76, 77, 78, 79, 78, 77, 78, 79, 80, 81, 82, 83, 82, 83, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91],
};

// Absolute end times in seconds. A bite or lap and its sound share a drawing.
// The last column marks a new fill level, always under a lowered muzzle.
const meals = {
  food: [
    [.14, 13], [.33, 54], [.55, 55], [.76, 56],
    [.91, 57, true], [1.06, 58], [1.24, 59, true, 1], [1.41, 58],
    [1.55, 56], [1.89, 55], [2.04, 56], [2.28, 55],
    [2.46, 56], [2.64, 58, true], [2.83, 57], [3.03, 59, true, 0],
    [3.21, 58], [3.43, 56], [3.65, 55], [3.95, 54], [4.09, 13],
  ],
  water: [
    [.13, 13], [.29, 60], [.49, 61], [.68, 62],
    [.79, 63, true], [.91, 64], [1.04, 65, true], [1.18, 64], [1.29, 63, true, 1],
    [1.61, 62], [1.76, 65, true], [1.89, 64], [2.01, 63, true], [2.16, 64],
    [2.43, 62], [2.65, 61], [2.85, 62],
    [2.96, 63, true], [3.09, 64], [3.21, 65, true, 0], [3.36, 64],
    [3.57, 62], [3.75, 61], [3.98, 60], [4.12, 13],
  ],
};

export function mealStep(key, time) {
  return meals[key].find(([end]) => time < end) ?? meals[key].at(-1);
}

export function drawing(dog) {
  const { pose, time, phase, target, duration } = dog;
  if (pose === 'walk' || pose === 'trot') return (dog.away ? 14 : 0) + Math.floor(phase * 8);
  if (meals[pose]) return mealStep(pose, time)[1];
  if (pose === 'sleep') return clips.sleep[Math.floor(time * 2.3) % clips.sleep.length];
  if (pose === 'sit' && time > 2) return time % 8 < 6 ? 30 : clips.sit[6 + Math.floor(time * 6) % 5];
  const clip = dog.frames || clips[pose === 'paw' ? target : pose];
  if (!clip) return 22;
  const length = pose === 'sit' ? 2 : duration || 1;
  return clip[Math.min(clip.length - 1, Math.floor(time / length * clip.length))];
}

// Return to a stable stance before lowering the chest. A sleeper can roll
// directly from the floor. The back half of the rub brings all four feet down.
export function settle(id) {
  if (id >= 72 && id <= 75) return [id, 72, 71];
  if (id >= 66 && id <= 71) return clips.down.slice(id - 66);
  let start = [id];
  if (id >= 14 && id < 22) start.push(100, 13);
  if (id >= 23 && id <= 31) start.push(...[26, 25, 24, 23, 22].filter(n => n < id));
  if (id >= 32 && id < 38) start.push(33, 32);
  if (id >= 38 && id < 44) start.push(42, 43);
  if (id >= 44 && id < 50) start.push(48, 49);
  if (id >= 50 && id < 54) start.push(51, 50);
  if (id >= 54 && id < 66) start.push(...(id < 60 ? [55, 54] : [61, 60]));
  return start.concat(clips.down);
}
