import { drawSamoyed, drawBowl, drawSpill, drawing, mealStep, settle, stride } from './samoyed.js';

// Coordinates on the study painting, expressed at 1440 by 810.
export const mishaps = {
  books: { station: 'study-bookshelf', origin: [538, 566], floor: [551, 691], width: 104 },
  papers: { station: 'study-papers-cabinet', origin: [676, 541], floor: [611, 642], width: 86 },
};

const foodX = 1012, foodY = 687;
const bowlLane = foodY - 12;
const clearance = 82; // 53 px of stride, 26 px of bowl and a small margin.
const moving = pose => pose === 'walk' || pose === 'trot';
const nap = [['sit', 13], ['down', 1.1], ['sleep', 49], ['rise', 1], ['shake', 1.45]];
function plan(left, right, fixed = false) {
  // After a manual pan only approach a prop if both it and the dog fit.
  const fits = x => !fixed || (x - 146 >= left && x + 136 <= right);
  const route = [];
  if (left < 544 && right > 558 && fits(613)) {
    route.push(['walk', 613, 621], ['sniff', 1.2, -1], ['paw', 1.2, 'books'], ['caught', 2.5]);
  }
  if (left < 675 && right > 683 && fits(754)) {
    route.push(['walk', 754, 598], ['sniff', 1.3, -1], ['paw', 1.5, 'papers'], ['caught', 2.4]);
  }
  const middle = (left + right) / 2;
  // Leave room to stretch out even at the two physical ends of the track.
  const edge = right - 136;
  const rest = Math.min(edge, left > 788 ? Math.max(1200, middle) : Math.max(386, Math.min(726, middle), left + 146));
  if (rest > 1000) route.push(['trot', Math.min(edge, rest + 55), 742], ['look', 2], ['walk', rest, 748]);
  else route.push(['trot', Math.min(edge, Math.max(left + 146, 765)), 694], ['look', 1.8], ['walk', rest, rest < 540 ? 671 : 740]);
  route.push(...nap, ['walk', Math.min(edge, Math.max(376, left + 146, rest - 95)), 720], ['stand', 2.1], ['walk', rest, 733]);
  return route;
}

export function createRoutine() {
  const dog = { x: 764, y: 706, face: -1, phase: 0, pose: 'look', time: 0, duration: 1.2, clock: 0 };
  const meals = new Set();
  const portions = new Map();
  let approach, leaving, resumeAt = 0;
  const fallen = new Map();
  let routine = [['look', 1.2], ...plan(0, 1440)];
  let index = 0;
  let view, lastSound, petting = false, queuedView = false;
  let speed = 0;

  function watch(left, right, fixed = false) {
    if (view && view.fixed === fixed && Math.abs(view.left - left) < 2 && Math.abs(view.right - right) < 2) return;
    if (!view && !dog.clock) {
      dog.x = Math.min(right - 136, Math.max(left + 146, dog.x));
      if (dog.x >= foodX - clearance) dog.y = bowlLane;
    }
    view = { left, right, fixed, follow: dog.clock + (dog.clock ? .65 : 1.2) };
  }

  function change(pose, duration = 1, target, frames) {
    Object.assign(dog, { pose, duration, target, frames, time: 0 });
    lastSound = -1;
    if (!moving(pose)) speed = 0;
  }

  function scratch() {
    if (!['scratch', 'settle'].includes(dog.pose)) petting = true;
  }

  function fill(bowl) {
    if (!meals.has(bowl)) portions.set(bowl, 2);
    meals.add(bowl);
  }

  function next() {
    index = (index + 1) % routine.length;
    change('stand', 0, null, [drawing(dog)]);
  }

  function advance(dt, floor, sound) {
    dog.clock += dt;
    dog.time += dt;
    if (view && dog.clock >= view.follow) {
      queuedView = true;
      view.follow = Infinity;
    }
    // Finish a pivot, bow or roll at its current floor anchor before a detour.
    if (['turn', 'orient', 'scratch', 'settle', 'wake'].includes(dog.pose)) {
      if (dog.time < dog.duration) return;
      if (dog.pose === 'turn') dog.face *= -1;
      if (dog.pose === 'orient') dog.away = dog.target;
      if (dog.pose === 'settle') {
        change('scratch', 4.2);
        return;
      }
      change('stand', 0, null, [drawing(dog)]);
    }
    const meal = meals.values().next().value;
    if (petting) {
      petting = false;
      if (dog.pose === meal) resumeAt = Math.max(resumeAt, dog.time);
      const frames = settle(drawing(dog));
      dog.away = false;
      if (['down', 'sleep', 'rise', 'shake', 'sit'].includes(dog.pose)) {
        while (!moving(routine[index][0])) index = (index + 1) % routine.length;
      }
      change('settle', frames.length * .105, null, frames);
      return;
    }
    if ((meal || queuedView) && ['sleep', 'down', 'sit'].includes(dog.pose)) {
      const frames = dog.pose === 'sit' ? [26, 25, 24, 23, 22] : [72, 71, 87, 88, 89, 90, 91];
      change('wake', frames.length * .13, null, frames);
      return;
    }
    if (queuedView && !meal) {
      queuedView = false;
      routine = plan(view.left, view.right, view.fixed);
      index = 0;
    }
    if (meal) {
      // Resume at an approach, never in the middle of touching a prop.
      while (!moving(routine[index][0])) index = (index + routine.length - 1) % routine.length;
    }
    const [pose, value, target] = routine[index];
    const facing = direction => {
      if (dog.face === direction) return true;
      change('turn', 20 / 24);
      return false;
    };
    if (meal || moving(pose)) {
      const water = meal === 'water';
      const destination = meal ? floor[meal][0] + (water ? 56 : -56) : value;
      let x = destination;
      let y = Math.min(floor.bottom, meal ? floor[meal][1] - (water ? 10 : 5) : target);
      const direction = water ? -1 : 1;
      // Approach from the outside. If coming from across the bowls, turn
      // beyond the dish so the last few steps already face the opening.
      if (meal && approach?.key !== meal) {
        const offset = (dog.x - x) * direction;
        approach = { key: meal, pass: offset > 1 || (offset >= -1 && dog.face !== direction) };
      }
      if (meal && approach.pass) {
        const beyond = x - direction * 58;
        if (Math.abs(dog.x - beyond) <= 1) approach.pass = false;
        else {
          x = beyond;
          y = 683;
        }
      }
      // Back clear of the dish before turning towards the next destination.
      if (leaving && ((x - dog.x) * dog.face >= 0 || Math.abs(dog.x - leaving.x) >= 48)) leaving = null;
      if (leaving) {
        x = leaving.x - dog.face * 48;
        y = dog.y;
      }
      // Take the low aisle around the chair and keep the whole puppy below the journal.
      if (!leaving && dog.x > 916 && y < 682 && x < 916) {
        x = 912;
        y = 728;
      } else if (x > 934 && dog.y < 668 && dog.x < 900) {
        x = 904;
        y = 718;
      }
      // Enter and leave the rear path outside the reach of the hind paws.
      const left = floor.food[0] - clearance, right = floor.water[0] + clearance;
      const serving = meal && !approach.pass && !leaving;
      const goal = x, goalY = y;
      if (!leaving) {
        const gates = [left, right];
        if (!serving) {
          if (x > left && x < right) y = bowlLane;
          // Leave the feeding stance before the next stride crosses the rim.
          if (dog.y > bowlLane && dog.x > left && dog.x < right) {
            gates.splice(1, 0, floor.food[0] - 38, floor.water[0] + 38);
          }
        }
        if (x < dog.x) gates.reverse();
        for (const gate of gates) {
          if (gate > Math.min(dog.x, x) && gate < Math.max(dog.x, x) && Math.abs(gate - dog.x) > .01) {
            x = gate;
            y = bowlLane;
            break;
          }
        }
      }
      const dx = x - dog.x, dy = y - dog.y, distance = Math.hypot(dx, dy);
      const away = dy < -distance * .12 && y !== bowlLane;
      if (dog.away && (!away || distance < .01 || dx * dog.face < -1)) {
        change('orient', .24, false, [100, 13]);
        return;
      }
      if (distance > .01) {
        if (!leaving && Math.abs(dx) > 1 && !facing(Math.sign(dx))) return;
        if (away && !dog.away) {
          change('orient', .24, true, [13, 100]);
          return;
        }
        const gait = leaving ? 'walk' : meal ? 'trot' : pose;
        if (dog.pose !== gait) change(gait);
        // Keep moving through intermediate points. Brake only at the destination.
        const path = distance + (goal === x ? 0 : Math.hypot(goal - x, goalY - y));
        speed = Math.min(speed + 400 * dt, gait === 'walk' ? 84 : 136, Math.sqrt(700 * path));
        const travel = Math.min(distance, dt * speed);
        dog.x += dx * travel / distance;
        dog.y += dy * travel / distance;
        dog.phase = (dog.phase + (leaving ? 1 - travel / stride : travel / (dog.away ? 47.2 : stride))) % 1;
        // Finish on drawing four with the reaching paw tucked beside the dish.
        if (serving && goal === destination && !dog.away) {
          dog.phase = (1.52 - ((path - travel) % stride) / stride) % 1;
        }
        const foot = Math.floor(dog.phase * 2);
        if (foot !== lastSound) sound('paw');
        lastSound = foot;
        return;
      }
      if (meal) {
        if (dog.pose !== meal) change(meal, mealStep(meal, Infinity)[0]);
        // After a scratch, lower the head again, then continue the same bite.
        if (resumeAt && dog.time >= .5) {
          dog.time = Math.max(dog.time, resumeAt);
          lastSound = mealStep(meal, dog.time)[0];
          resumeAt = 0;
        }
        const [end, , audible, level] = mealStep(meal, dog.time);
        if (audible && lastSound !== end) sound(meal);
        lastSound = end;
        if (level !== undefined) portions.set(meal, Math.min(level, portions.get(meal)));
        if (dog.time >= dog.duration) {
          meals.delete(meal);
          portions.delete(meal);
          approach = null;
          leaving = { x: dog.x };
          change('stand', 0, null, [drawing(dog)]);
        }
        return;
      }
    } else {
      if (pose === 'paw' && fallen.has(target) && dog.pose !== 'paw') {
        index = (index + 1) % routine.length;
        next();
        return;
      }
      if (pose === 'sniff' && !facing(target)) return;
      if (dog.pose !== pose || dog.duration !== value) change(pose, value, target);
      if (pose === 'paw') {
        const contact = value * .46;
        const x = mishaps[target].origin[0];
        if (dog.time >= contact && dog.time - dt < contact && !fallen.has(target)
          && (!view || (x >= view.left - 8 && x <= view.right + 8))) {
          fallen.set(target, { start: dog.clock, fromRight: dog.face < 0 });
          sound(target);
        }
      }
      if (dog.time < value) return;
    }
    next();
  }
  return { dog, meals, portions, fallen, advance, scratch, fill, watch };
}

export function layoutFloor(bottom, scale) {
  return { bottom: Math.min(750, bottom - 22 / scale), food: [foodX, foodY], water: [foodX + Math.max(58, 46 / scale), foodY + 12] };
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

// Slide the actual lower panel out without stretching its ink or grain.
function drawDrawer(g, room, t) {
  const dx = 22 * t, dy = 11 * t;
  const face = new Path2D('M641 523L705 512V563L641 576Z');
  // Borrow the shadowed grain above the bottom shelf for the recess.
  const unit = room.naturalWidth / 1440;
  function shade(path) {
    g.save();
    g.clip(path);
    g.drawImage(room, 489 * unit, 533 * unit, 22 * unit, 5 * unit, 639, 510, 92, 69);
    g.restore();
  }
  shade(face);
  g.lineWidth = 1.3;
  g.strokeStyle = '#502a16';
  const side = new Path2D();
  side.moveTo(642, 528);
  side.lineTo(642 + dx, 528 + dy);
  side.lineTo(642 + dx, 574 + dy);
  side.lineTo(642, 574);
  side.closePath();
  g.save();
  g.clip(side);
  g.drawImage(room, 39, 0, 1440, 810);
  g.restore();
  g.stroke(side);
  const inside = new Path2D();
  inside.moveTo(642, 528);
  inside.lineTo(704, 517);
  inside.lineTo(704 + dx, 517 + dy);
  inside.lineTo(642 + dx, 528 + dy);
  inside.closePath();
  shade(inside);
  g.strokeStyle = '#9e7047';
  g.stroke(inside);
  g.save();
  g.translate(dx, dy);
  g.clip(face);
  g.drawImage(room, 0, 0, 1440, 810);
  g.restore();
}

// The canvas is 186 wide. Allow for the mirrored anchor and a bowl rim.
// At the shelf and cabinet the falling object reaches farther to the left.
// The extra space lets the camera lag behind a trot without clipping a paw.
function frameStudy(x, preferred, span) {
  return Math.max(0, Math.min(1440 - span, x - 146, Math.max(preferred, x + 136 - span)));
}

export function createStudyDog(layer, state, sfx, open, lang) {
  const { dog, meals, portions, fallen, advance, scratch, fill, watch } = createRoutine();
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

  const pet = button('dog', () => {
    if (!state.reducedMotion) {
      callPuppy();
      requested = true;
      scratch();
    }
  });
  for (const bowl of ['food', 'water']) {
    button(bowl, () => {
      if (!state.reducedMotion) {
        callPuppy();
        fill(bowl);
      } else if (meals.has(bowl)) meals.delete(bowl);
      else fill(bowl);
      render();
    });
  }
  function spillProgress(key) {
    return Math.min(1, (dog.clock - fallen.get(key).start) / (key === 'books' ? .48 : .78));
  }

  function tidy(station) {
    const key = Object.keys(mishaps).find(k => mishaps[k].station === station);
    if (!fallen.has(key) || !pet.isConnected) return false;
    if (state.reducedMotion) {
      fallen.delete(key);
      open(station);
    } else if (!tidying) {
      const progress = spillProgress(key);
      tidying = { key, start: dog.clock, station, progress };
    }
    return true;
  }
  for (const [key, item] of Object.entries(mishaps)) button(key, () => tidy(item.station));
  const drawer = button('drawer', () => tidy(mishaps.papers.station));
  const gap = document.createElement('canvas');
  gap.className = 'study-gap';

  function place(el, x, y, w, h) {
    const c = el.firstElementChild;
    const width = w * scale, height = h * scale;
    const inset = el === buttons.food || el === buttons.water ? .69 : .72;
    el.style.width = width * inset + 'px';
    el.style.height = height * inset + 'px';
    el.style.transform = 'translate(' + (dr.dx + x * scale) + 'px,' + (dr.dy + y * scale) + 'px) translate(-50%,-50%)';
    c.style.width = width + 'px';
    c.style.height = height + 'px';
    const ratio = el === drawer ? 2 : Math.min(2, devicePixelRatio || 1);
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
    const id = state.reducedMotion ? 74 : drawing(dog);
    for (const key of ['food', 'water']) {
      const el = buttons[key], full = meals.has(key);
      const level = full ? portions.get(key) : 0;
      const [x, y] = floor[key];
      const dipping = key === 'food' ? id >= 56 && id <= 59 : id >= 62 && id <= 65;
      const muzzle = dipping ? { id, face: dog.face, x: dog.x - x, y: dog.y - y } : null;
      el.style.zIndex = 2;
      const cache = [x, y, scale, full, level, dr.dy, dr.dx, muzzle?.id, muzzle?.x, muzzle?.y].join('/');
      if (el.dataset.paint === cache) continue;
      el.dataset.paint = cache;
      const g = place(el, x, y, 80, 52);
      el.setAttribute('aria-pressed', String(full));
      el.dataset.level = level;
      g.translate(40, 26);
      drawBowl(g, sheet, key === 'water', level, muzzle);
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
      const spill = fallen.get(key);
      const t = state.reducedMotion ? 1 : returning
        ? tidying.progress * Math.max(0, 1 - (dog.clock - tidying.start) / .27)
        : spillProgress(key);
      const cache = [scale, dr.dy, floor.bottom, t].join('/');
      if (el.dataset.paint === cache) continue;
      el.dataset.paint = cache;
      const [x, y] = item.origin;
      const w = item.width * (.56 + .44 * t);
      const landing = !books && spill.fromRight ? 719 : item.floor[0];
      const left = x + (landing - x) * t + (books ? 12 : 35) * Math.sin(t * Math.PI);
      const landingY = books ? Math.min(item.floor[1], floor.bottom - 32) : item.floor[1];
      const top = y + (landingY - y) * (books ? t * t : t) - (books ? 9 : 0) * Math.sin(t * Math.PI);
      const g = place(el, left, top, w * 1.3, w * 1.12);
      drawSpill(g, sheet, books, w * .65, w * .56, w,
        books ? (t - 1) * 1.15 : .35 * Math.sin(2 * Math.PI * t));
      if (!books) {
        const wood = place(drawer, 684, 550, 104, 94);
        wood.translate(-632, -503);
        drawDrawer(wood, backdrop, t);
      }
    }

    const resting = state.reducedMotion;
    // A closer dog occludes the debris, just as the chair occludes the dog.
    for (const [key, item] of Object.entries(mishaps)) {
      buttons[key].style.zIndex = dog.y > item.floor[1] + 12 ? 0 : 2;
    }
    const x = resting ? 814 : dog.x;
    const y = Math.min(resting ? 740 : dog.y, floor.bottom);
    const face = id === 13 && dog.pose !== 'turn' ? -dog.face : dog.face;
    const key = [id, face, x, y, scale, dr.dx, dr.dy, resting, dog.pose].join('/');
    if (pet.dataset.paint === key) return;
    pet.dataset.paint = key;
    const g = place(pet, x, y - 52, 186, 132);
    g.save();
    g.translate(93, 118);
    drawSamoyed(g, sheet, id, face);
    g.translate(-x, -y);
    g.globalCompositeOperation = 'destination-out';
    g.fill(mask);
    if (y < 669) g.fill(chairMask);
    g.restore();
    pet.dataset.cell = id;
    pet.dataset.pose = resting ? 'sleep' : dog.pose;
  }

  function tick(now) {
    frame = 0;
    if (!active() || !ready || !pet.isConnected) return;
    const dt = previous ? Math.min(.08, (now - previous) / 1000) : 0;
    previous = now;
    if (!state.reducedMotion && frameAction(dt)) advance(dt, floor, kind => sfx.playDog(kind));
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
    gap.remove();
  }

  const viewport = layer.closest('#v7-scroll-viewport');
  let preferred, written, span, following = true, requested = false, held = false;

  // A meal can finish off screen. Only a new call can reclaim the camera.
  function yieldView() {
    if (!active()) return;
    if (following && span) watch(preferred, preferred + span, true);
    following = false;
    requested = false;
  }

  function callPuppy() {
    // Focus may already have scrolled a bowl into view before its click.
    followView();
    following = true;
  }

  function followView() {
    if (!viewport || !dr || !active()) return;
    const width = viewport.clientWidth / scale;
    const position = viewport.scrollLeft;
    // Our own scroll events must never restart the route or interrupt a meal.
    if (span === width && position === written) return;
    if (span === width) yieldView();
    span = width;
    written = position;
    preferred = (position - dr.dx) / scale;
    watch(preferred, preferred + span, !following);
  }
  viewport?.addEventListener('scroll', followView, { passive: true });
  viewport?.addEventListener('pointerdown', () => { held = true; }, { passive: true });
  window.addEventListener('pointerup', () => { held = false; });
  window.addEventListener('pointercancel', () => { held = false; });
  // Native touch scrolling cancels the pointer before the finger is lifted.
  viewport?.addEventListener('touchmove', () => { held = true; }, { passive: true });
  window.addEventListener('touchend', e => { held = e.touches.length > 0; });
  window.addEventListener('touchcancel', () => { held = false; });

  function frameAction(dt) {
    if (!viewport || span >= 1440 || held || !following) return true;
    if (viewport.scrollLeft !== written) {
      followView();
      return true;
    }
    const goal = frameStudy(dog.x, preferred, span) * scale + dr.dx;
    const delta = goal - written;
    if (Math.abs(delta) > .5 && dt) {
      const eased = Math.abs(delta) * (1 - Math.exp(-dt * 7));
      const step = Math.min(Math.abs(delta), Math.max(1, Math.min(320 * dt, eased)));
      viewport.scrollLeft = written + Math.sign(delta) * step;
      written = viewport.scrollLeft;
    }
    // A tap on a partially visible pup gets the entire roll, including the bow.
    const x = dog.x * scale + dr.dx - written;
    if (requested && Math.abs(delta) > 1 && Math.min(x, viewport.clientWidth - x) < 96 * scale + 8) return false;
    requested = false;
    return true;
  }

  function sync(rect, height, room) {
    if (!active()) return stop();
    dr = rect;
    if (room) backdrop = room;
    scale = dr.dw / 1440;
    followView();
    floor = layoutFloor((height - dr.dy) / scale, scale);
    if (!sheet.src) {
      sheet.onload = () => {
        // Reuse the dark grain just above the bottom row of spines.
        gap.width = 72;
        gap.height = 126;
        const grain = gap.getContext('2d');
        const unit = backdrop.naturalWidth / 1440;
        grain.drawImage(backdrop, 489 * unit, 533 * unit, 22 * unit, 5 * unit, 0, 0, 72, 126);
        ready = true;
        if (active()) sync(dr, layer.clientHeight);
      };
      const dense = !matchMedia('(pointer: coarse)').matches && innerWidth >= 900 && scale * devicePixelRatio >= 1.5;
      sheet.src = '/assets/lab/v7/art/study-puppy' + (dense ? '@2x' : '') + '.webp';
    }
    if (!ready) return;
    if (!pet.isConnected) layer.append(gap, ...Object.values(buttons));
    const names = lang() === 'zh'
      ? ['挠挠萨摩耶', '狗粮碗', '水碗', '收好书本，打开读书笔记', '收好文件，打开研究论文', '关上抽屉，打开研究论文']
      : ['Scratch the Samoyed', 'Food bowl', 'Water bowl', 'Shelve books and open Reading Notes', 'File papers and open Research Papers', 'Close drawer and open Research Papers'];
    Object.values(buttons).forEach((el, i) => el.setAttribute('aria-label', names[i]));
    if (state.reducedMotion) {
      // Freeze the existing scene. Only tidying can remove a spill.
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
  return { sync, stop, tidy, yieldView };
}
