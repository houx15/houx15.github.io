// Physical Foley Sound Engine for Homepage v7 (/lab/house/)
// Strictly muted by default (enabled = false) until toggled via the in-world brass speaker switch.

export function createHouseV7Sfx() {
  let ctx = null;
  let noiseBuf = null;
  let enabled = false;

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
    if (!noiseBuf && ctx) {
      const len = Math.floor(ctx.sampleRate * 0.6);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        d[i] = (b0 + b1 + b2 + w * 0.18) * 0.85;
      }
    }
    return ctx;
  }

  function burstNoise(dur, freqStart, freqEnd, q, gainPeak, delay = 0) {
    const c = ensureCtx();
    if (!c || !noiseBuf) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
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
        tone('triangle', 520, 780, 0.07, 0.045);
      } else if (ctx && ctx.state === 'running') {
        ctx.suspend().catch(() => {});
      }
      return enabled;
    },

    // Crisp cotton-paper book page turn
    playPageTurn() {
      burstNoise(0.16, 1350, 2400, 1.3, 0.085, 0);
      burstNoise(0.09, 950, 620, 1.8, 0.045, 0.11);
    },

    // Wider folded broadsheet newsprint rustle
    playNewsprintTurn() {
      burstNoise(0.22, 1700, 3100, 0.95, 0.095, 0);
      burstNoise(0.14, 1200, 780, 1.2, 0.06, 0.12);
    },

    // Clothbound book cover open / close thud
    playBookCover(open = true) {
      if (open) {
        burstNoise(0.11, 600, 1250, 1.5, 0.06, 0);
        tone('sine', 125, 68, 0.09, 0.07, 0.02);
      } else {
        tone('sine', 112, 46, 0.12, 0.11, 0);
        burstNoise(0.07, 520, 280, 2.0, 0.05, 0);
      }
    },

    // Heavy oak archival drawer sliding on brass rails
    playDrawerSlide(open = true) {
      tone('triangle', 1480, 920, 0.035, 0.035, 0);
      burstNoise(0.24, open ? 320 : 540, open ? 640 : 260, 1.6, 0.085, 0.02);
      tone('sine', 96, 58, 0.09, 0.065, 0.21);
    },

    // Hinged timber / observatory door unlatch + wood swing creak + portal breath
    playDoorOpen(kind = 'interior') {
      // Brass latch bolt snap
      tone('triangle', 1650, 680, 0.04, 0.055, 0);
      tone('sine', 340, 170, 0.05, 0.05, 0.02);
      // Subtle timber hinge creak
      tone('sawtooth', 195, 265, 0.19, 0.018, 0.055);
      burstNoise(0.18, 420, 720, 2.4, 0.04, 0.05);
      if (kind === 'portal-mountain') {
        // High-altitude crisp alpine wind hush
        burstNoise(0.55, 650, 1180, 0.7, 0.055, 0.14);
      } else if (kind === 'portal-galaxy') {
        // Astrolabe brass harmonic + gentle cosmic gravity drop
        tone('sine', 587.3, 587.3, 0.48, 0.045, 0.08);
        tone('sine', 880.0, 880.0, 0.54, 0.032, 0.14);
        tone('sine', 196.0, 98.0, 0.65, 0.055, 0.16);
      }
    },

    // Tactile mechanical keyboard switch clack (IBM/ALPS double transient)
    playKeyClack() {
      const jitter = 0.94 + Math.random() * 0.12;
      tone('square', 2350 * jitter, 1200 * jitter, 0.018, 0.028, 0);
      tone('triangle', 410 * jitter, 185 * jitter, 0.032, 0.055, 0.008);
      burstNoise(0.024, 1900, 1100, 2.1, 0.035, 0);
    },

    // Vintage CRT monitor degauss & power button
    playCrtPower(on = true) {
      if (on) {
        tone('triangle', 84, 52, 0.18, 0.095, 0);
        burstNoise(0.08, 1200, 2600, 1.8, 0.045, 0.01);
        tone('sine', 2400, 4600, 0.22, 0.018, 0.05);
      } else {
        tone('sine', 1800, 220, 0.11, 0.045, 0);
        tone('triangle', 320, 90, 0.06, 0.05, 0.02);
      }
    },

    // Antique brass meridian detent tick while spinning the Travel Globe
    playGlobeTick(speed = 1) {
      const pitch = 1950 + Math.min(600, Math.abs(speed) * 180);
      tone('sine', pitch, pitch * 0.72, 0.024, 0.026, 0);
    },

    // Brass bead pull-chain on Study desk lamp
    playLampChain() {
      tone('triangle', 2200, 1400, 0.022, 0.04, 0);
      tone('triangle', 1750, 1100, 0.026, 0.05, 0.045);
    },

    // Secret wainscot catch & diary brass clasp
    playSecretLatch() {
      tone('triangle', 1320, 840, 0.035, 0.05, 0);
      burstNoise(0.14, 380, 740, 2.0, 0.055, 0.03);
      tone('sine', 1046.5, 1318.5, 0.18, 0.028, 0.12);
    },

    // Cassette / reel-to-reel piano-key mechanical latch clunk
    playTapeClunk() {
      tone('triangle', 310, 120, 0.055, 0.085, 0);
      burstNoise(0.045, 1400, 700, 1.9, 0.055, 0);
    },

    // Heavy toggle switch / hardware bench relay
    playSwitchSnap() {
      tone('square', 1650, 740, 0.022, 0.038, 0);
      tone('sine', 240, 130, 0.04, 0.06, 0.008);
    },

    // Stretched wooden canvas resting onto oak easel ledge
    playCanvasPlace() {
      burstNoise(0.12, 460, 820, 1.7, 0.055, 0);
      tone('sine', 138, 74, 0.085, 0.075, 0.05);
    },

    // Polished brass bicycle bell on the Mountain trailhead post
    playBikeBell() {
      tone('sine', 1568, 1564, 0.52, 0.065, 0);
      tone('sine', 3136, 3120, 0.36, 0.032, 0.01);
      tone('sine', 1568, 1564, 0.48, 0.055, 0.09);
    },

    // AI Team Factory pneumatic tube dispatch whoosh + brass arrival bell
    playFactoryDispatch() {
      tone('triangle', 280, 135, 0.07, 0.08, 0);
      burstNoise(0.36, 520, 1450, 1.1, 0.075, 0.04);
      tone('sine', 1174.7, 1170, 0.42, 0.055, 0.34);
    },

    // Split-flap mechanical timetable tile click
    playFlipTile() {
      burstNoise(0.032, 1600, 900, 2.2, 0.055, 0);
      tone('triangle', 520, 230, 0.03, 0.045, 0.01);
    },
  };
}
