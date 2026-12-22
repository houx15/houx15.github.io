// Pre-Rendered Physical Paper-Fiber & Mechanical Foley Engine for Homepage v7 (/lab/house/)
// Uses procedural acoustic waveguide & Poisson paper-fiber impulse buffers via Web Audio API (muted by default).

export function createHouseV7Sfx() {
  let ctx = null;
  let pageTurnBuffer = null;
  let newsprintBuffer = null;
  let pinkBuffer = null;
  let enabled = false;
  let lastHoverAt = 0;

  function buildPaperTurnBuffer(c, durationSec = 0.36, crispness = 1.0) {
    const sr = c.sampleRate;
    const len = Math.floor(sr * durationSec);
    const buf = c.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);

    // Deterministic PRNG so paper texture sounds natural and consistent
    let seed = crispness > 1.1 ? 918273 : 135791;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0xffffffff) * 2 - 1;
    };

    // Three-phase physical paper leaf acoustic model:
    // 1) 0..45ms fingertip lift & dry fiber catch (sparse Poisson micro-crackle)
    // 2) 45..260ms bending cellulose sheet glide (resonator sweeping across sheet arc)
    // 3) 260..360ms air-cushion settle & soft stack landing thump
    let lp1 = 0;
    let lp2 = 0;
    let bpState = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const u = i / len;

      // Sparse cellulose fiber micro-impulses (non-Gaussian!)
      const r = rand();
      const fiberPop = Math.abs(r) > (0.965 - 0.03 * crispness) ? r * 0.85 : r * 0.12;

      // Phase envelopes
      const catchEnv = Math.exp(-Math.pow((u - 0.07) / 0.045, 2)) * 0.7;
      const arcEnv = Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.05) / 0.76))) ** 1.35;
      const landEnv = Math.exp(-Math.pow((u - 0.84) / 0.06, 2));

      // Curvature-coupled lowpass/bandpass glide
      const alpha = (0.16 + 0.34 * Math.sin(u * Math.PI)) * crispness;
      lp1 += Math.min(0.85, alpha) * (fiberPop - lp1);
      lp2 += 0.08 * (lp1 - lp2);
      const friction = (lp1 - lp2) * (catchEnv + arcEnv * 0.95);

      // Soft low-frequency paper stack landing cushion (~155 Hz damped pulse)
      bpState = bpState * 0.992 + Math.sin(2 * Math.PI * (165 - u * 45) * t) * landEnv * 0.012;

      out[i] = Math.max(-0.95, Math.min(0.95, (friction * 0.75 + bpState * 0.9) * 0.65));
    }
    return buf;
  }

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (ctx && !pageTurnBuffer) {
      pageTurnBuffer = buildPaperTurnBuffer(ctx, 0.36, 1.0);
      newsprintBuffer = buildPaperTurnBuffer(ctx, 0.42, 1.28);
      const len = Math.floor(ctx.sampleRate * 0.5);
      pinkBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = pinkBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        d[i] = (b0 + b1 + b2 + w * 0.16) * 0.8;
      }
    }
    return ctx;
  }

  function playBuffer(buf, rate = 1.0, gainVal = 0.24) {
    const c = ensureCtx();
    if (!c || !buf) return;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = c.createGain();
    g.gain.value = gainVal;
    src.connect(g);
    g.connect(c.destination);
    src.start();
  }

  function burstNoise(dur, freqStart, freqEnd, q, gainPeak, delay = 0) {
    const c = ensureCtx();
    if (!c || !pinkBuffer) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = pinkBuffer;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = q;
    bp.frequency.setValueAtTime(freqStart, t0);
    bp.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), t0 + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.025, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(c.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  function tone(type, f0, f1, dur, gainPeak, delay = 0) {
    const c = ensureCtx();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, f1), t0 + dur);
    }
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.012, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  return {
    isEnabled: () => enabled,
    setEnabled(next) {
      enabled = Boolean(next);
      if (enabled) {
        ensureCtx();
        tone('triangle', 520, 780, 0.065, 0.04);
      } else if (ctx && ctx.state === 'running') {
        ctx.suspend().catch(() => {});
      }
      return enabled;
    },

    playPageTurn(speed = 1.0) {
      ensureCtx();
      const rate = Math.max(0.82, Math.min(1.24, speed * (0.96 + Math.random() * 0.08)));
      playBuffer(pageTurnBuffer, rate, 0.34);
    },

    playNewsprintTurn() {
      ensureCtx();
      playBuffer(newsprintBuffer, 0.95 + Math.random() * 0.1, 0.36);
    },

    playBookCover(open = true) {
      if (open) {
        playBuffer(pageTurnBuffer, 0.85, 0.2);
        tone('sine', 124, 66, 0.1, 0.075, 0.02);
      } else {
        tone('sine', 110, 44, 0.13, 0.12, 0);
        burstNoise(0.08, 480, 240, 2.0, 0.05, 0);
      }
    },

    playDrawerSlide(open = true) {
      tone('triangle', 1420, 880, 0.035, 0.035, 0);
      burstNoise(0.28, open ? 290 : 520, open ? 620 : 240, 1.5, 0.09, 0.02);
      tone('sine', 94, 54, 0.1, 0.07, 0.23);
    },

    playDoorOpen(kind = 'interior') {
      tone('triangle', 1620, 660, 0.04, 0.055, 0);
      tone('sine', 330, 165, 0.05, 0.05, 0.02);
      tone('sawtooth', 190, 258, 0.18, 0.016, 0.055);
      burstNoise(0.18, 400, 680, 2.3, 0.04, 0.05);
      if (kind === 'portal-mountain') {
        burstNoise(0.5, 620, 1140, 0.7, 0.05, 0.14);
      } else if (kind === 'portal-galaxy') {
        tone('sine', 587.3, 587.3, 0.45, 0.042, 0.08);
        tone('sine', 880.0, 880.0, 0.52, 0.03, 0.14);
        tone('sine', 196.0, 98.0, 0.62, 0.05, 0.16);
      }
    },

    playKeyClack() {
      const jitter = 0.94 + Math.random() * 0.12;
      tone('square', 2350 * jitter, 1180 * jitter, 0.016, 0.026, 0);
      tone('triangle', 395 * jitter, 180 * jitter, 0.032, 0.055, 0.008);
      burstNoise(0.022, 1850, 1050, 2.1, 0.032, 0);
    },

    playCrtPower(on = true) {
      if (on) {
        tone('triangle', 82, 48, 0.22, 0.11, 0);
        burstNoise(0.09, 1100, 2500, 1.7, 0.045, 0.01);
        tone('sine', 2200, 4400, 0.24, 0.016, 0.06);
      } else {
        tone('sine', 1750, 190, 0.12, 0.045, 0);
        tone('triangle', 310, 85, 0.06, 0.05, 0.02);
      }
    },

    playGlobeTick(speed = 1) {
      const pitch = 1920 + Math.min(560, Math.abs(speed) * 160);
      tone('sine', pitch, pitch * 0.72, 0.022, 0.025, 0);
    },

    playLampChain() {
      tone('triangle', 2200, 1400, 0.022, 0.04, 0);
      tone('triangle', 1750, 1100, 0.026, 0.05, 0.045);
    },

    playSecretLatch() {
      tone('triangle', 1320, 840, 0.035, 0.05, 0);
      burstNoise(0.14, 380, 740, 2.0, 0.055, 0.03);
      tone('sine', 1046.5, 1318.5, 0.18, 0.026, 0.12);
    },

    playTapeClunk() {
      tone('triangle', 310, 120, 0.055, 0.085, 0);
      burstNoise(0.045, 1400, 700, 1.9, 0.055, 0);
    },

    playSwitchSnap() {
      tone('square', 1650, 740, 0.022, 0.038, 0);
      tone('sine', 240, 130, 0.04, 0.06, 0.008);
    },

    playCanvasPlace() {
      burstNoise(0.12, 460, 820, 1.7, 0.055, 0);
      tone('sine', 138, 74, 0.085, 0.075, 0.05);
    },

    playBikeBell() {
      tone('sine', 1568, 1564, 0.52, 0.065, 0);
      tone('sine', 3136, 3120, 0.36, 0.032, 0.01);
      tone('sine', 1568, 1564, 0.48, 0.055, 0.09);
    },

    playFactoryDispatch() {
      tone('triangle', 280, 135, 0.07, 0.08, 0);
      burstNoise(0.34, 520, 1450, 1.1, 0.07, 0.04);
      tone('sine', 1174.7, 1170, 0.42, 0.052, 0.32);
    },

    playFlipTile() {
      burstNoise(0.032, 1600, 900, 2.2, 0.055, 0);
      tone('triangle', 520, 230, 0.03, 0.045, 0.01);
    },

    playHoverBrush() {
      if (!enabled) return;
      const now = performance.now();
      if (now - lastHoverAt < 150) return;
      lastHoverAt = now;
      burstNoise(0.055, 1180, 760, 2.4, 0.014, 0);
      tone('sine', 640, 520, 0.042, 0.009, 0.004);
    },

    playPressSettle() {
      if (!enabled) return;
      tone('triangle', 420, 190, 0.028, 0.028, 0);
      burstNoise(0.024, 920, 480, 2.2, 0.018, 0);
    },
  };
}
