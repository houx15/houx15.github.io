import test from 'node:test';
import assert from 'node:assert/strict';
import buildHouse from '../src/_data/labHouseV7.js';
import { createRoutine, layoutFloor, mishaps } from '../src/assets/lab/v7/study-dog.js';
import { drawing } from '../src/assets/lab/v7/samoyed.js';

// Tallest painted ear is 112 px above the floor. Include two pixels for filtering.
const paintedHeight = 114;
const sizes = [[1440, 790], [960, 990], [390, 664], [844, 390], [360, 360], [2560, 900]];
const advance = (r, floor, seconds) => {
  for (let i = 0; i < Math.ceil(seconds * 60); i++) r.advance(1 / 60, floor, () => {});
};

test('Every Study pose, detour and spill keeps the complete painting clear of the journal', async () => {
  const house = await buildHouse({ root: process.cwd() });
  const journal = house.stations.find(s => s.id === 'study-journal').box;
  const limit = journal.x * 1440;
  for (const item of Object.values(mishaps)) {
    assert.ok(house.stations.some(s => s.id === item.station));
    assert.ok(Math.max(item.origin[0], item.floor[0]) + 35 + item.width < limit);
  }
  for (const [w, h] of sizes) {
    const scale = Math.max(w / 1440, h / 810);
    const floor = layoutFloor(Math.max(810 * .916, 405 + h / (2 * scale)), scale);
    const r = createRoutine();
    const poses = new Set();
    for (let i = 0; i < 90 * 60; i++) {
      if (i === 3600) r.fill('water');
      if (i === 3650) r.scratch();
      if (i === 3750) r.fill('food');
      r.advance(1 / 60, floor, () => {});
      poses.add(r.dog.pose);
      const { x, y } = r.dog;
      assert.ok(x + 96 < limit || Math.min(y, floor.bottom) - paintedHeight > (journal.y + journal.h) * 810,
        [w, r.dog.pose, x, y].join(' '));
      assert.ok(Number.isInteger(drawing(r.dog)) && drawing(r.dog) <= 100);
      assert.ok(r.fallen.size <= 2);
    }
    for (const pose of ['walk', 'trot', 'stand', 'look', 'sit', 'down', 'sleep', 'sniff', 'paw', 'caught', 'food', 'water', 'scratch']) {
      assert.ok(poses.has(pose), w + ' ' + pose);
    }
    assert.deepEqual([...r.fallen.keys()], ['books', 'papers']);
    assert.equal(r.meals.size, 0);
    for (const [, y] of [floor.food, floor.water]) {
      assert.ok(y - Math.max(35, 22 / scale + 9) > (journal.y + journal.h) * 810);
    }
    assert.ok((floor.water[0] - floor.food[0]) * scale >= 44);
  }
});

test('Meals queue once in press order, scratching interrupts and resumes, and sessions are independent', () => {
  const r = createRoutine();
  const floor = layoutFloor(810, 1);
  r.fill('food');
  r.fill('water');
  r.fill('food');
  assert.deepEqual([...r.meals], ['food', 'water']);
  advance(r, floor, 3.5);
  assert.equal(r.dog.pose, 'food');
  r.scratch();
  advance(r, floor, 1.8);
  assert.equal(r.dog.pose, 'scratch');
  advance(r, floor, 8);
  assert.deepEqual([...r.meals], ['water']);
  advance(r, floor, 8);
  assert.equal(r.meals.size, 0);
  advance(r, floor, 18);
  assert.ok(r.fallen.has('books'));
  assert.equal(createRoutine().fallen.size, 0);
});

test('A cropped Study keeps spills in sight, follows pans, and leaves the journal clear', async () => {
  const house = await buildHouse({ root: process.cwd() });
  const journal = house.stations.find(s => s.id === 'study-journal').box;
  const floor = layoutFloor(810, 664 / 810);
  const r = createRoutine();
  for (const [left, seconds] of [[670, 65], [964, 12], [0, 12], [305, 20], [964, 14], [670, 20]]) {
    const right = left + 476;
    r.watch(left, right);
    let visible = 0;
    for (let i = 0; i < seconds * 60; i++) {
      r.advance(1 / 60, floor, key => {
        if (mishaps[key]) {
          const x = mishaps[key].origin[0];
          assert.ok(x >= left && x <= right);
        }
      });
      const { x, y } = r.dog;
      if (x >= left && x <= right) visible++;
      assert.ok(x + 96 < journal.x * 1440 ||
        y - paintedHeight > (journal.y + journal.h) * 810);
      if (left === 670 && i >= 6 * 60) assert.ok(r.fallen.has('papers'));
    }
    assert.ok(visible > seconds * 60 * (left === 670 ? .75 : .40), left);
  }
  assert.deepEqual([...r.fallen.keys()], ['papers', 'books']);
});

test('Tidying immediately after contact cannot trigger the same spill twice', () => {
  const r = createRoutine();
  const floor = layoutFloor(810, 1);
  for (let i = 0; i < 480 && !r.fallen.has('books'); i++) advance(r, floor, 1 / 60);
  assert.equal(r.dog.pose, 'paw');
  assert.ok(r.fallen.delete('books'));
  advance(r, floor, .8);
  assert.equal(r.dog.pose, 'caught');
  assert.equal(r.fallen.size, 0);
});

test('A scratch settles at the same spot through every action, then returns to four paws', () => {
  const floor = layoutFloor(810, 1);
  for (const pose of ['look', 'walk', 'orient', 'sniff', 'paw', 'caught', 'turn', 'trot', 'sit',
    'down', 'sleep', 'rise', 'shake', 'food', 'water']) {
    const r = createRoutine();
    if (pose === 'food' || pose === 'water') r.fill(pose);
    const { dog } = r;
    for (let i = 0; dog.pose !== pose && i < 100 * 60; i++) advance(r, floor, 1 / 60);
    assert.equal(dog.pose, pose);
    const { x, y } = dog;
    r.scratch();
    const frames = new Set();
    for (let i = 0; i < 8 * 60; i++) {
      advance(r, floor, 1 / 60);
      assert.deepEqual([dog.x, dog.y], [x, y], pose);
      frames.add(drawing(dog));
      if (dog.pose === 'scratch') r.scratch();
      if (frames.has(91)) break;
    }
    for (const id of [71, 76, 83, 91]) assert.ok(frames.has(id), pose + ' missed ' + id);
    advance(r, floor, .5);
    assert.notEqual(dog.pose, 'scratch');
    if (pose === 'food' || pose === 'water') assert.equal(dog.pose, pose);
  }
});

test('A pivot holds its floor anchor and a portrait nap keeps the entire dog in view', () => {
  const r = createRoutine();
  const floor = layoutFloor(810, 664 / 810);
  r.watch(670, 1146);
  let napFrames = 0;
  const cells = new Set();
  for (let i = 0; i < 90 * 60; i++) {
    const { x, y } = r.dog;
    advance(r, floor, 1 / 60);
    cells.add(drawing(r.dog));
    if (['turn', 'orient'].includes(r.dog.pose)) assert.deepEqual([r.dog.x, r.dog.y], [x, y]);
    if (r.dog.pose === 'sleep') {
      assert.ok(r.dog.x >= 766 && r.dog.x <= 1050);
      napFrames++;
    }
  }
  assert.ok(napFrames >= 48 * 60);
  for (const id of [8, 9, 10, 11, 12, 13, 100]) assert.ok(cells.has(id), String(id));
  assert.deepEqual([...r.fallen.keys()], ['papers']);
});

test('A scratch pauses the meal without refilling it or replaying a bite or lap', () => {
  const floor = layoutFloor(810, 1);
  for (const key of ['food', 'water']) {
    const r = createRoutine();
    const sounds = [], levels = [2];
    r.fill(key);
    let scratched = false;
    for (let i = 0; i < 1200 && r.meals.size; i++) {
      r.advance(1 / 60, floor, cue => {
        if (cue === key) sounds.push(drawing(r.dog));
      });
      const level = r.portions.get(key) ?? 0;
      if (level !== levels.at(-1)) {
        assert.equal(r.dog.pose, key);
        assert.equal(drawing(r.dog), key === 'food' ? 59 : level ? 63 : 65);
        levels.push(level);
      }
      if (level === 1 && !scratched) {
        r.scratch();
        scratched = true;
      }
    }
    assert.deepEqual(levels, [2, 1, 0]);
    assert.deepEqual(sounds, key === 'food' ? [57, 59, 58, 59] : [63, 65, 63, 65, 63, 63, 65]);
    assert.equal(r.meals.size, 0);
  }
});

test('The puppy clears both bowl footprints before descending into the aisle', () => {
  // Left and right contact limits of the bottom six pixels of each walk cel,
  // measured from its floor anchor. The rear-view stride reaches farther back.
  const steps = [
    [7, 30], [-44, 35], [-42, 39], [-36, -11], [-29, -4], [-22, 2], [-47, 8], [-40, 21],
    [-10, 53], [2, 22], [4, 32], [8, 28], [18, 37], [7, 26], [-12, 42], [-5, 49],
  ];
  for (const [w, h] of [[1440, 900], [390, 664], [960, 990], [844, 390]]) {
    const scale = Math.max(w / 1440, h / 810);
    const floor = layoutFloor(Math.max(810 * .916, 405 + h / (2 * scale)), scale);
    const r = createRoutine();
    const span = w / scale;
    const visits = new Set();
    for (let i = 0; i < 360 * 60; i++) {
      const t = i / 60;
      if (t === 1 || t === 162 || t === 236) r.fill('water');
      if (t === 25 || t === 137 || t === 237) r.fill('food');
      if (t === 115 || t === 265) r.watch(1440 - span, 1440);
      if (t === 198 || t === 301) r.watch(0, span);
      r.advance(1 / 60, floor, () => {});
      const { x, y, face, pose, away } = r.dog;
      visits.add(pose);
      if (pose !== 'walk' && pose !== 'trot') continue;
      const id = drawing(r.dog);
      const [a, b] = steps[away ? id - 6 : id];
      for (const [bx, by] of [floor.food, floor.water]) {
        const msg = [w, t, pose, id, x, y, bx, by].join(' ');
        // The ceramic base is 52 wide, with a depth of 16 on the floor.
        const dx = Math.max(0, bx - Math.max(x - face * a, x - face * b),
          Math.min(x - face * a, x - face * b) - bx);
        assert.ok((dx / 26) ** 2 + ((by - y) / 8) ** 2 >= 1, msg);
        if (Math.abs(x - bx) < 26 + 53) assert.ok(y + 2 <= by + 8, msg);
      }
    }
    assert.equal(r.meals.size, 0);
    for (const action of ['food', 'water', 'sleep', 'paw']) assert.ok(visits.has(action), action);
  }
});
