import test from 'node:test';
import assert from 'node:assert/strict';
import buildHouse from '../src/_data/labHouseV7.js';
import { createRoutine, dogScale, layoutFloor, mishaps } from '../src/assets/lab/v7/study-dog.js';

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
      // Include all transparent bleed, either direction and both shadow edges.
      assert.ok(r.dog.x + 272 * .414 + 4 < limit, w + ' ' + r.dog.pose);
      assert.ok(r.fallen.size <= 2);
    }
    for (const pose of ['walk', 'trot', 'stand', 'look', 'sit', 'down', 'sleep', 'sniff', 'paw', 'caught', 'food', 'water', 'scratch']) {
      assert.ok(poses.has(pose), w + ' ' + pose);
    }
    assert.deepEqual([...r.fallen.keys()], ['books', 'papers']);
    assert.equal(r.meals.size, 0);
    assert.ok(floor.water[0] + 36 < limit);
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
  advance(r, floor, 1);
  assert.equal(r.dog.pose, 'food');
  for (let i = 0; i < 4; i++) {
    r.scratch();
    advance(r, floor, 1.8);
    assert.equal(r.dog.pose, 'scratch');
  }
  advance(r, floor, 5.2);
  assert.deepEqual([...r.meals], ['water']);
  advance(r, floor, 4);
  assert.equal(r.meals.size, 0);
  advance(r, floor, 15);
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
      const size = dogScale(y, x);
      if (x >= left && x <= right) visible++;
      assert.ok(x + 272 * size + 4 < journal.x * 1440 ||
        y - 460 * size - 4 > (journal.y + journal.h) * 810);
      if (left === 670 && i >= 6 * 60) assert.ok(r.fallen.has('papers'));
    }
    assert.ok(visible > seconds * 60 * (left === 670 ? .75 : .40), left);
  }
  assert.deepEqual([...r.fallen.keys()], ['papers', 'books']);
});

test('Tidying immediately after contact cannot trigger the same spill twice', () => {
  const r = createRoutine();
  const floor = layoutFloor(810, 1);
  advance(r, floor, 5);
  assert.equal(r.dog.pose, 'paw');
  assert.ok(r.fallen.delete('books'));
  advance(r, floor, .6);
  assert.equal(r.dog.pose, 'caught');
  assert.equal(r.fallen.size, 0);
});
