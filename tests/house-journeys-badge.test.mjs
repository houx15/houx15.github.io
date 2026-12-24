import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import buildLabHouseV7 from '../src/_data/labHouseV7.js';
import { CHINA_PROVINCE_RINGS } from '../src/assets/lab/v7/china-provinces-geo.js';

const ROOT = path.resolve('.');

test('places.json contains every owner-named place and province exactly once, in exact journey order, with correct spellings and zero duplicate regional cards', async () => {
  const rawPlaces = JSON.parse(await fs.readFile(path.join(ROOT, 'src/_data/places.json'), 'utf8'));
  assert.equal(rawPlaces.now, 'pin-princeton', '"now" must be a single top-level field set to pin-princeton');
  assert.ok(Array.isArray(rawPlaces.cards));

  // Collect every named travel stop and Chinese province across places.json
  const stopAndProvinceOccurrences = [];
  for (const card of rawPlaces.cards) {
    if (Array.isArray(card.stops)) {
      for (const st of card.stops) {
        stopAndProvinceOccurrences.push({
          id: st.id,
          en: st.name.en,
          zh: st.name['zh-CN'],
          cardId: card.id,
        });
      }
    }
    if (Array.isArray(card.provinces)) {
      for (const pr of card.provinces) {
        stopAndProvinceOccurrences.push({
          id: pr.id,
          en: pr.name.en,
          zh: pr.name['zh-CN'],
          role: pr.role || null,
          cardId: card.id,
        });
      }
    }
  }

  // Expected 50 owner-named travel places & Chinese provinces:
  const expectedDohaUrumqi = [
    ['doha', 'Doha', '多哈'],
    ['baku', 'Baku', '巴库'],
    ['sheki', 'Sheki', '舍基'],
    ['sighnaghi', 'Sighnaghi', '西格纳季'],
    ['tbilisi', 'Tbilisi', '第比利斯'],
    ['kazbegi', 'Kazbegi', '卡兹别克'],
    ['batumi', 'Batumi', '巴统'],
    ['trabzon', 'Trabzon', '特拉布宗'],
    ['ankara', 'Ankara', '安卡拉'],
    ['goreme', 'Göreme', '格雷梅'],
    ['antalya', 'Antalya', '安塔利亚'],
    ['fethiye', 'Fethiye', '费特希耶'],
    ['istanbul', 'Istanbul', '伊斯坦布尔'],
    ['astana', 'Astana', '阿斯塔纳'],
    ['ili', 'Ili', '伊犁'],
    ['urumqi', 'Urumqi', '乌鲁木齐'],
  ];
  const expectedSingaporeLangkawi = [
    ['singapore', 'Singapore', '新加坡'],
    ['johor-bahru', 'Johor Bahru', '新山'],
    ['malacca', 'Malacca', '马六甲'],
    ['kuala-lumpur', 'Kuala Lumpur', '吉隆坡'],
    ['penang', 'Penang', '槟城'],
    ['langkawi', 'Langkawi', '兰卡威'],
  ];
  const expectedBritain = [
    ['oxford', 'Oxford', '牛津'],
    ['london', 'London', '伦敦'],
    ['yorkshire', 'Yorkshire', '约克郡'],
    ['windsor', 'Windsor', '温莎'],
    ['bath', 'Bath', '巴斯'],
    ['cambridge', 'Cambridge', '剑桥'],
  ];
  const expectedJeju = [
    ['jeju', 'Jeju Island', '济州岛'],
  ];
  const expectedChinaProvinces = [
    ['guizhou', 'Guizhou', '贵州', 'home'],
    ['yunnan', 'Yunnan', '云南', 'favourite'],
    ['beijing', 'Beijing', '北京', 'study-work'],
    ['guangxi', 'Guangxi', '广西', null],
    ['chongqing', 'Chongqing', '重庆', null],
    ['sichuan', 'Sichuan', '四川', null],
    ['guangdong', 'Guangdong', '广东', null],
    ['fujian', 'Fujian', '福建', null],
    ['zhejiang', 'Zhejiang', '浙江', null],
    ['shanghai', 'Shanghai', '上海', null],
    ['jiangsu', 'Jiangsu', '江苏', null],
    ['shandong', 'Shandong', '山东', null],
    ['liaoning', 'Liaoning', '辽宁', null],
    ['xinjiang', 'Xinjiang', '新疆', null],
    ['shanxi', 'Shanxi', '山西', null],
    ['shaanxi', 'Shaanxi', '陕西', null],
    ['qinghai', 'Qinghai', '青海', null],
    ['hebei', 'Hebei', '河北', null],
    ['henan', 'Henan', '河南', null],
    ['hubei', 'Hubei', '湖北', null],
    ['hunan', 'Hunan', '湖南', null],
  ];

  // 1. Verify exact total count (50) and exact-once occurrence for every named place/province
  assert.equal(stopAndProvinceOccurrences.length, 50, 'Must have exactly 50 named travel places + China provinces');
  const allExpected = [
    ...expectedDohaUrumqi,
    ...expectedSingaporeLangkawi,
    ...expectedBritain,
    ...expectedJeju,
    ...expectedChinaProvinces,
  ];
  for (const [id, en, zh] of allExpected) {
    const matches = stopAndProvinceOccurrences.filter((x) => x.id === id);
    assert.equal(matches.length, 1, `Place "${id}" (${en} / ${zh}) must appear exactly once, got ${matches.length}`);
    assert.equal(matches[0].en, en, `Exact English spelling required for "${id}"`);
    assert.equal(matches[0].zh, zh, `Exact Chinese name required for "${id}"`);
  }

  // 2. Verify exact required spellings explicitly highlighted in task
  const allEnNames = new Set(stopAndProvinceOccurrences.map((x) => x.en));
  for (const requiredSpelling of ['Tbilisi', 'Antalya', 'Fethiye', 'Sighnaghi', 'Kazbegi', 'Astana']) {
    assert.equal(allEnNames.has(requiredSpelling), true, `Required spelling "${requiredSpelling}" missing`);
  }

  // 3. Verify exact order along each journey and presence of China GeoJSON polygon rings
  const byCard = new Map(rawPlaces.cards.map((c) => [c.id, c]));
  assert.deepEqual(
    byCard.get('journey-doha-urumqi').stops.map((s) => s.id),
    expectedDohaUrumqi.map((x) => x[0]),
    'Doha to Urumqi stops must follow exact owner-written order'
  );
  assert.deepEqual(
    byCard.get('journey-singapore-malaysia').stops.map((s) => s.id),
    expectedSingaporeLangkawi.map((x) => x[0]),
    'Singapore to Langkawi stops must follow exact owner-written order'
  );
  assert.deepEqual(
    byCard.get('journey-britain').stops.map((s) => s.id),
    expectedBritain.map((x) => x[0]),
    'Britain stops must follow exact owner-written order'
  );
  assert.deepEqual(
    byCard.get('journey-jeju').stops.map((s) => s.id),
    expectedJeju.map((x) => x[0]),
    'Jeju stop must match'
  );
  for (const [pid, , , expectedRole] of expectedChinaProvinces) {
    const found = byCard.get('place-china').provinces.find((p) => p.id === pid);
    assert.equal(found.role || null, expectedRole, `Role mismatch for China province ${pid}`);
    assert.ok(Array.isArray(CHINA_PROVINCE_RINGS[pid]) && CHINA_PROVINCE_RINGS[pid].length > 0, `Missing GeoJSON polygon for ${pid}`);
  }

  // 4. Verify built house data: opens on Princeton, zero duplicate regional cards, zero invented dates on journeys
  const house = await buildLabHouseV7({ root: ROOT });
  assert.equal(house.travelPins[0].id, 'pin-princeton');
  assert.equal(house.travelPins[0].isNow, true);
  assert.equal(house.globeNow.cardId, 'pin-princeton');
  assert.equal(house.chinaWashProvinces.length, 21);

  const cardIds = house.travelPins.map((p) => p.id);
  assert.equal(cardIds.includes('pin-oxford'), false, 'Oxford must not get a second card alongside Britain');
  assert.equal(cardIds.includes('pin-beijing'), false, 'Beijing must not get a second card alongside China');
  assert.equal(cardIds.includes('pin-zunyi'), false, 'Zunyi must not get a second card alongside China');
  assert.equal(house.globeStudyPins.some((p) => p.id === 'pin-oxford' && p.cardId === 'journey-britain'), true);
  assert.equal(house.globeStudyPins.some((p) => p.id === 'pin-beijing' && p.cardId === 'place-china'), true);
  assert.equal(house.globeStudyPins.some((p) => p.id === 'pin-zunyi' && p.cardId === 'place-china'), true);

  for (const jId of ['place-china', 'journey-doha-urumqi', 'journey-singapore-malaysia', 'journey-britain', 'journey-jeju']) {
    const card = house.travelPins.find((p) => p.id === jId);
    assert.ok(card, `Card ${jId} must exist`);
    assert.equal(card.period, '', `Card ${jId} must have no invented travel date`);
  }
});

test('changing "now" in one line in places.json moves the opening card, globeNow marker, and study-pin set', async (t) => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'house-now-line-'));
  t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));
  for (const rel of ['content', 'src/_data']) {
    await fs.cp(path.join(ROOT, rel), path.join(tmpDir, rel), { recursive: true });
  }

  const placesPath = path.join(tmpDir, 'src/_data/places.json');
  const raw = await fs.readFile(placesPath, 'utf8');
  const updated = raw.replace('"now": "pin-princeton"', '"now": "oxford"');
  assert.notEqual(updated, raw);
  await fs.writeFile(placesPath, updated);

  const house = await buildLabHouseV7({ root: tmpDir });
  assert.equal(house.travelPins[0].id, 'journey-britain', 'Opening card must switch to journey-britain');
  assert.equal(house.travelPins[0].isNow, true);
  assert.equal(house.globeNow.id, 'oxford');
  assert.ok(Math.abs(house.globeNow.lat - 51.7519) < 0.01 && Math.abs(house.globeNow.lon - (-1.2578)) < 0.01);
  // Princeton becomes a regular study pin when no longer "now"
  assert.equal(house.globeStudyPins.some((p) => p.id === 'pin-princeton'), true);
});
