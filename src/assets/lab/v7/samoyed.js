// Each cell is a complete drawing. Coordinates are in the 1440 × 810 painting.
const width = 186, height = 132;
export const stride = 50.48;

function cel(g, sheet, id, x, y, w, h, sx = 0, sy = 0, sw = width, sh = height) {
  const ratio = sheet.naturalWidth / (10 * width);
  g.drawImage(sheet, (id % 10 * width + sx) * ratio, (Math.floor(id / 10) * height + sy) * ratio,
    sw * ratio, sh * ratio, x, y, w, h);
}

export function drawBowl(g, sheet, water, full, front = false) {
  const top = front ? 22 : 0;
  cel(g, sheet, 101 + 2 * Number(water) + Number(full), -40, -35 + top, 80, 52 - top, 56, 83 + top, 80, 52 - top);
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

export function drawing(dog) {
  const { pose, time, phase, target, duration } = dog;
  if (pose === 'walk' || pose === 'trot') return (dog.away ? 14 : 0) + Math.floor(phase * 8);
  if (pose === 'food' || pose === 'water') {
    const head = pose === 'food' ? 54 : 60;
    const dip = Math.min(time, duration - time);
    return head + (dip < .36 ? Math.max(0, Math.floor(dip / .12)) : 3 + Math.floor(time * 9) % 3);
  }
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
