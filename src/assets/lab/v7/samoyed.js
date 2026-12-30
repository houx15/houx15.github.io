// A cell has two transparent pixels of bleed on each side. Restore the
// proportions of each painting as it is placed in the 512-unit puppet.
export function paint(g, sheet, cell, x, y, w, h, angle = 0) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.drawImage(sheet, (cell % 6) * 260 + 2, Math.floor(cell / 6) * 260 + 2, 256, 256, -w / 2, -h / 2, w, h);
  g.restore();
}

const turn = Math.PI * 2;
const ease = t => (1 - Math.cos(Math.PI * Math.max(0, Math.min(t, 1)))) / 2;
export const stride = 200;

export function drawSamoyed(g, sheet, { pose, time, phase, clock, along = 1, depth = 0 }) {
  const draw = (...args) => paint(g, sheet, ...args);
  const breath = Math.sin(clock * 2.3);
  const happy = pose === 'scratch';
  const feeding = pose === 'food' || pose === 'water';
  const step = pose === 'walk' || pose === 'trot';
  const beat = Math.sin(time * (pose === 'water' ? 23 : 15));
  const wag = Math.sin(clock * (happy ? 19 : step ? 9 : 4));
  const bob = step ? (pose === 'walk' ? 5 : 9) * Math.cos(turn * 2 * phase) : breath * 2;
  const reach = pose === 'paw' ? ease(time / .36) * ease((.85 - time) / .32) : 0;
  const dip = feeding ? ease(time / .38) * ease((2.8 - time) / .36)
    : pose === 'sniff' ? ease(time / .4) * ease((1.3 - time) / .4) : 0;

  // Soft ambient shade and smaller contact patches at each planted paw.
  function shade(x, y, w, h, strength) {
    g.save();
    g.translate(x, y);
    g.scale(w, h);
    const wash = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    wash.addColorStop(0, 'rgba(50, 20, 6,' + strength + ')');
    wash.addColorStop(1, 'rgba(50, 20, 6, 0)');
    g.fillStyle = wash;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
  shade(248, 438, 241, 36, .43);
  if (pose === 'sit') return draw(13, 256, 238, 376, 424);
  if (pose === 'down') return draw(14, 256, 288, 480, 324);
  if (pose === 'sleep') {
    const h = 266 + breath * 4;
    return draw(15, 256, 450 - h / 2, 468, h);
  }
  if (happy && time > .85) {
    if (time < 1.12 || time > 2.72) return draw(17, 256, 294, 464, 312, .03 * wag);
    const kick = Math.sin((time - 1.12) * 13);
    const high = kick < -.25;
    draw(high ? 16 : 18, 256, high ? 283 : 302, 480, high ? 334 : 296, .048 * kick);
    return;
  }

  // In stance the paw moves back exactly as far as the shoulders advance.
  // During swing it clears the floor and catches up to the next footprint.
  function leg(cell, x, offset, hind, far) {
    const u = (phase + offset) % 1;
    const v = Math.max(0, (u - .56) / .44);
    let lift = step ? 36 * Math.sin(v * Math.PI) ** 2 : 0;
    const offsetAlongPath = step ? (u < .56 ? 56 - stride * u : -56 * Math.cos(v * Math.PI)) : 0;
    let dx = offsetAlongPath * along;
    const ground = (far ? 441 : 450) + offsetAlongPath * depth;
    if (!far && !hind) {
      lift += reach * 187;
      dx += reach * 192;
    }
    if (happy && hind && !far) {
      lift = 42 + beat * 30;
      dx = 24 + beat * 30;
    }
    const h = ground - 230 - bob - lift;
    if (lift < 26) shade(x + dx + (hind ? -47 : 18), ground - 1, 53, 10, .66 * (1 - lift / 26));
    g.save();
    g.translate(x, 230 + bob);
    if (reach && !far && !hind) {
      g.rotate(-Math.atan2(dx, h));
      const length = Math.hypot(dx, h);
      draw(cell, 0, (length - 52) / 2, 108, length + 52);
    } else {
      g.transform(1, 0, dx / h, 1, 0, 0);
      draw(cell, (hind ? -2 : 4) - dx * 52 / h, (h - 52) / 2, hind ? 163 : 108, h + 52);
    }
    g.restore();
  }
  const delay = pose === 'trot' ? 0 : .28;
  leg(4, 169, delay, true, true);
  leg(6, 354, .5, false, true);
  draw(1, 238, 238 + bob + dip * 17, 373, 224, dip * .14);
  leg(3, 145, .5 + delay, true, false);
  leg(5, 324, 0, false, false);
  draw(2, 152, 143 + bob + wag * (happy ? 17 : 5), 208, 170, wag * (happy ? .4 : .12));
  if (dip > .02) {
    const low = dip > .64;
    const head = low ? (pose === 'water' && beat > 0 ? 9 : 8) : 7;
    draw(head, 378 + dip * (feeding ? 48 : 36), 166 + dip * (155 + beat * 7), low ? 220 : 204, low ? 240 : 262, dip * .08);
  } else if (happy) {
    draw(11, 369, 168 + beat * 4, 216, 264, -.1 + wag * .07);
  } else if (pose === 'caught' || pose === 'look') {
    draw(pose === 'caught' ? 12 : 10, 367, 172 + bob, 222, 266, .12 * Math.sin(time * 4));
  } else {
    draw(0, 378 + reach * 13, 166 + bob, 205, 263, step ? .035 * Math.sin(turn * phase * 2) : breath * .035);
  }
}
