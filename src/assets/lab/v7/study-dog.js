import { drawSamoyed, paint, stride } from './samoyed.js';

// Coordinates on the original painting, expressed at 1440 by 810. The
// entire walkable strip ends well to the left of the window bench.
export const mishaps = {
  books: { station: 'study-bookshelf', origin: [538, 566], floor: [551, 691], width: 104 },
  papers: { station: 'study-papers-cabinet', origin: [676, 541], floor: [636, 647], width: 86 },
};
const routine = [
  ['look', 1.4], ['walk', 610, 637], ['sniff', 1.3], ['paw', .85, 'books'], ['caught', 1.7],
  ['trot', 375, 663], ['look', 1.3], ['walk', 600, 619], ['sniff', 1.3], ['paw', .85, 'papers'],
  ['caught', 1.6], ['walk', 712, 638], ['look', 1.2, -1], ['walk', 676, 693], ['walk', 717, 738],
  ['sit', 3], ['down', 1.4], ['sleep', 21], ['down', .9], ['sit', .7],
  ['walk', 630, 719], ['stand', 1], ['walk', 748, 712],
];

export function createRoutine() {
  const dog = { x: 764, y: 706, face: -1, phase: 0, pose: 'look', time: 0, clock: 0 };
  const meals = new Set();
  const fallen = new Map();
  let index = 0;
  let scratching = false;
  let rising = 0;
  let lastSound = -1;

  function change(pose) {
    dog.pose = pose;
    dog.time = 0;
    lastSound = -1;
  }

  function scratch() {
    rising = 0;
    scratching = true;
    change('scratch');
  }

  function fill(bowl) {
    if (meals.has(bowl)) return;
    meals.add(bowl);
    if (meals.size === 1) {
      scratching = false;
      rising = 0;
      // Resume at a walk after the detour. A paw gesture is only valid
      // after the dog has returned to that shelf or drawer.
      while (!['walk', 'trot'].includes(routine[index][0])) {
        index = (index + routine.length - 1) % routine.length;
      }
      change('stand');
    }
  }

  function advance(dt, floor, sound) {
    dog.clock += dt;
    dog.time += dt;
    if (scratching) {
      if (dog.time < 3) return;
      scratching = false;
      rising = .65;
    }
    if (rising > 0) {
      rising -= dt;
      change(rising > .34 ? 'down' : 'sit');
      return;
    }
    const meal = meals.values().next().value;
    const [pose, value, target] = routine[index];
    const moving = pose === 'walk' || pose === 'trot';
    const scale = dogScale(dog.y);
    if (meal || moving) {
      // Pass the desk leg on its left before turning toward the bowls.
      const crossing = meal && dog.y < 688 && dog.x < 720;
      const dest = crossing ? [716, 694] : meal ? floor[meal] : [value, Math.min(target, floor.bottom)];
      const dx = dest[0] - dog.x - (meal && !crossing ? 224 * dogScale(dest[1] - 13) : 0);
      const dy = dest[1] - dog.y - (meal && !crossing ? 13 : 0);
      const distance = Math.hypot(dx, dy);
      if (distance > .01) {
        const gait = meal ? 'trot' : pose;
        if (dog.pose !== gait) change(gait);
        if (Math.abs(dx) > .2) dog.face = Math.sign(dx);
        const travel = Math.min(distance, dt * scale * (gait === 'walk' ? 265 : 445));
        dog.along = Math.abs(dx) / distance;
        dog.depth = dy / distance;
        dog.x += dx * travel / distance;
        dog.y += dy * travel / distance;
        dog.phase = (dog.phase + travel / (scale * stride)) % 1;
        const foot = Math.floor(dog.phase * 2);
        if (foot !== lastSound) sound('paw');
        lastSound = foot;
        return;
      }
      if (meal) {
        dog.face = 1;
        if (dog.pose !== meal) change(meal);
        const lap = Math.floor(dog.time * (meal === 'water' ? 3.65 : 2.4));
        if (dog.time > .35 && dog.time < 2.45 && lap !== lastSound) sound(meal);
        lastSound = lap;
        if (dog.time >= 2.8) {
          meals.delete(meal);
          change('look');
        }
        return;
      }
    } else {
      if (pose === 'paw' && fallen.has(target) && dog.pose !== 'paw') {
        index += 2;
        change('look');
        return;
      }
      if (dog.pose !== pose) change(pose);
      if (pose === 'look' && target) dog.face = target;
      if (pose === 'paw') {
        dog.face = target === 'books' ? -1 : 1;
        if (dog.time >= .34 && !fallen.has(target)) {
          fallen.set(target, dog.clock);
          sound(target);
        }
      }
      if (dog.time < value) return;
    }
    index = (index + 1) % routine.length;
    change('stand');
  }
  return { dog, meals, fallen, advance, scratch, fill };
}

function dogScale(y) {
  return .335 + (y - 630) * .00065;
}

export function layoutFloor(bottom, scale) {
  const y = Math.min(750, bottom - Math.max(24, 14 / scale));
  return { bottom: y, food: [853, y], water: [853 + Math.max(83, 48 / scale), y] };
}

// Trace the near edges of the original painted furniture as occlusion
// masks. No background pixels are copied or redrawn on the animation loop.
const upholstery = 'M48 810V532 Q53 501 141 490 Q187 485 220 494 Q246 501 253 576 Q259 572 340 597 Q365 602 354 629 L345 638 L345 666 L372 657 L415 678 L417 690 L430 690 Q430 665 459 672 Q473 668 476 686 L484 693 L481 702 L519 712 L519 722 L506 726 L506 810Z';
const chair = [
  'M761 473L826 486Q836 479 838 500L843 538L891 528Q907 525 898 539L840 551L828 511L773 503L784 570L777 572Z',
  'M778 503L784 503L794 565L788 568Z M790 505L795 506L805 561L799 562Z',
  'M802 507L807 507L815 558L809 560Z M813 508L818 509L825 556L820 557Z',
  'M779 566L850 553L884 563L887 540L893 541L890 569L899 572L899 581L842 600L842 622L885 626L889 641L882 643L874 635L849 634L884 653L880 671L873 668L870 656L833 642L803 660L800 673L789 671L789 659L817 635L793 637L788 648L780 645L782 630L829 619L829 600L779 585Z',
].join(' ');

export function createStudyDog(layer, state, sfx, open, lang) {
  const { dog, meals, fallen, advance, scratch, fill } = createRoutine();
  const sheet = new Image();
  const mask = new Path2D(upholstery);
  const chairMask = new Path2D(chair);
  const buttons = {};
  let dr, floor, scale, frame, previous, ready, tidying, backdrop;
  const active = () => state.mode === 'room' && state.room === 'study' && !state.doorSwing
    && !document.body.classList.contains('is-compact-text-mode') && !document.hidden;

  function button(key, onClick) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'study-prop';
    el.dataset.study = key;
    const canvas = document.createElement('canvas');
    el.append(canvas);
    el.onclick = onClick;
    buttons[key] = el;
    return el;
  }

  const pet = button('dog', () => { if (!state.reducedMotion) scratch(); });
  for (const bowl of ['food', 'water']) {
    button(bowl, () => {
      if (!state.reducedMotion) fill(bowl);
      else if (meals.has(bowl)) meals.delete(bowl);
      else meals.add(bowl);
      render();
    });
  }
  for (const [key, item] of Object.entries(mishaps)) {
    button(key, () => {
      if (!tidying) tidying = { key, start: dog.clock, station: item.station };
    });
  }
  const drawer = document.createElement('canvas');
  drawer.className = 'study-drawer';
  const gap = document.createElement('canvas');
  gap.className = 'study-gap';

  function place(el, x, y, w, h) {
    const c = el.firstElementChild;
    const width = w * scale, height = h * scale;
    const inset = el === buttons.food || el === buttons.water ? 1 : .72;
    el.style.width = width * inset + 'px';
    el.style.height = height * inset + 'px';
    el.style.transform = 'translate(' + (dr.dx + x * scale) + 'px,' + (dr.dy + y * scale) + 'px) translate(-50%,-50%)';
    c.style.width = width + 'px';
    c.style.height = height + 'px';
    const ratio = Math.min(2, devicePixelRatio || 1);
    const cw = Math.ceil(width * ratio), ch = Math.ceil(height * ratio);
    if (c.width !== cw || c.height !== ch) {
      c.width = cw;
      c.height = ch;
    }
    const g = c.getContext('2d');
    g.setTransform(cw / w, 0, 0, ch / h, 0, 0);
    g.clearRect(0, 0, w, h);
    return g;
  }

  function render() {
    if (!ready || !pet.isConnected) return;
    for (const key of ['food', 'water']) {
      const el = buttons[key], full = meals.has(key);
      const [x, y] = floor[key];
      // Paws stay behind both bowls. Only a lowered feeding muzzle
      // crosses the rim, including when a scratch interrupts a meal.
      el.style.zIndex = dog.pose === key ? 0 : 2;
      const cache = [x, y, scale, full, dr.dy].join('/');
      if (el.dataset.paint === cache) continue;
      el.dataset.paint = cache;
      const g = place(el, x, y - 12, 72, 50);
      el.setAttribute('aria-pressed', String(full));
      paint(g, sheet, (key === 'food' ? 19 : 21) + Number(full), 36, 25, 72, 50);
    }
    gap.hidden = !fallen.has('books');
    if (!gap.hidden) {
      gap.style.cssText = 'left:' + (dr.dx + 523 * scale) + 'px;top:' + (dr.dy + 520 * scale)
        + 'px;width:' + 36 * scale + 'px;height:' + 63 * scale + 'px';
    }
    drawer.hidden = !fallen.has('papers');
    for (const [key, item] of Object.entries(mishaps)) {
      const el = buttons[key];
      el.hidden = !fallen.has(key);
      if (el.hidden) continue;
      const books = key === 'books';
      const returning = tidying?.key === key;
      const t = returning ? Math.max(0, 1 - (dog.clock - tidying.start) / .27)
        : Math.min(1, (dog.clock - fallen.get(key)) / (books ? .48 : .78));
      const cache = [scale, dr.dy, t].join('/');
      if (el.dataset.paint === cache) continue;
      el.dataset.paint = cache;
      const [x, y] = item.origin;
      const w = item.width * (.56 + .44 * t);
      const left = x + (item.floor[0] - x) * t + (books ? 12 : 35) * Math.sin(t * Math.PI);
      const top = y + (item.floor[1] - y) * (books ? t * t : t) - (books ? 9 : 0) * Math.sin(t * Math.PI);
      const g = place(el, left, top, w * 1.3, w * 1.12);
      paint(g, sheet, books ? 23 : 24, w * .65, w * .56, w, w * (books ? .60 : .46),
        books ? (t - 1) * 1.15 : .35 * Math.sin(2 * Math.PI * t));
      if (!books) {
        drawer.hidden = false;
        drawer.style.cssText = 'left:' + (dr.dx + 640 * scale) + 'px;top:' + (dr.dy + (509 + t * 10) * scale)
          + 'px;width:' + (72 + 25 * t) * scale + 'px;height:' + 62 * scale + 'px';
      }
    }

    const resting = state.reducedMotion;
    // A closer dog occludes the debris, just as the chair occludes the dog.
    for (const [key, item] of Object.entries(mishaps)) {
      buttons[key].style.zIndex = dog.y > item.floor[1] + 12 ? 0 : 2;
    }
    const x = resting ? 756 : dog.x;
    const y = Math.min(resting ? 712 : dog.y, floor.bottom);
    const size = dogScale(y);
    const g = place(pet, x, y - 218 * size, 544 * size, 484 * size);
    g.save();
    g.translate(272 * size, 460 * size);
    g.save();
    g.scale(size * dog.face, size);
    g.translate(-256, -450);
    drawSamoyed(g, sheet, resting ? { ...dog, pose: 'sleep', clock: 0 } : dog);
    g.restore();
    g.translate(-x, -y);
    g.globalCompositeOperation = 'destination-out';
    g.fill(mask);
    if (y < 669) g.fill(chairMask);
    g.restore();
    pet.dataset.pose = resting ? 'sleep' : dog.pose;
  }

  function tick(now) {
    frame = 0;
    if (!active() || !ready || !pet.isConnected) return;
    const dt = previous ? Math.min(.08, (now - previous) / 1000) : 0;
    previous = now;
    if (!state.reducedMotion) advance(dt, floor, kind => sfx.playDog(kind));
    if (tidying && (state.reducedMotion || dog.clock - tidying.start >= .27)) {
      const { station, key } = tidying;
      tidying = null;
      fallen.delete(key);
      open(station);
      return;
    }
    render();
    if (!state.reducedMotion) frame = requestAnimationFrame(tick);
  }

  function stop() {
    cancelAnimationFrame(frame);
    frame = previous = 0;
    tidying = null;
    for (const el of Object.values(buttons)) el.remove();
    drawer.remove();
    gap.remove();
  }

  function sync(rect, height, room) {
    if (!active()) return stop();
    dr = rect;
    if (room) backdrop = room;
    scale = dr.dw / 1440;
    floor = layoutFloor((height - dr.dy) / scale, scale);
    if (!sheet.src) {
      sheet.onload = () => {
        // Reuse the dark grain just above the bottom row of spines.
        gap.width = 72;
        gap.height = 126;
        const grain = gap.getContext('2d');
        const unit = backdrop.naturalWidth / 1440;
        grain.drawImage(backdrop, 489 * unit, 533 * unit, 22 * unit, 5 * unit, 0, 0, 72, 126);
        drawer.width = 240;
        drawer.height = 150;
        paint(drawer.getContext('2d'), sheet, 25, 120, 75, 240, 150);
        ready = true;
        if (active()) sync(dr, layer.clientHeight);
      };
      sheet.src = '/assets/lab/v7/art/study-samoyed.webp';
    }
    if (!ready) return;
    if (!pet.isConnected) layer.append(gap, drawer, ...Object.values(buttons));
    const names = lang() === 'zh'
      ? ['挠挠萨摩耶', '狗粮碗', '水碗', '收好书本，打开读书笔记', '收好文件，打开研究论文']
      : ['Scratch the Samoyed', 'Food bowl', 'Water bowl', 'Shelve books and open Reading Notes', 'File papers and open Research Papers'];
    Object.values(buttons).forEach((el, i) => el.setAttribute('aria-label', names[i]));
    if (state.reducedMotion) {
      fallen.clear();
      tidying = null;
      cancelAnimationFrame(frame);
      frame = 0;
    }
    render();
    if (!frame && !state.reducedMotion) frame = requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', () => {
    cancelAnimationFrame(frame);
    frame = previous = 0;
    if (dr && active()) sync(dr, layer.clientHeight);
  });
  return { sync, stop };
}
