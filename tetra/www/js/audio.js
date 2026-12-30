/* Tetra — Web Audio engine. Pure Web Audio API: runs the same in Electron and
   in the Android WebView. Every voice has its own pitch bus (cents) so a
   finger can keep bending a note long after the attack — even while it fades.

   Three kinds of instrument:
     synth   oscillator bank -> filter -> envelope
     buffer  piano (additive), rendered once per note into a small cached
             buffer, then played back through the same filter / envelope / bend path
     sample  real recordings (guitars, bass) loaded from www/samples, decoded once,
             played from the nearest recorded note
     drum    kick, 808, snare, hi-hats: built live from oscillators and noise,
             tuned by the note you press                                      */
(function () {
  'use strict';

  const SYN_ENV = (a, d, s, r) => ({ attack: a, decay: d, sustain: s, release: r });
  const PLUCK_ENV = SYN_ENV(0.002, 0.3, 1, 0.25);   // sustain 1 = the string's own decay rules

  const INSTRUMENTS = [
    /* ---------- keys ---------- */
    { id: 'piano', name: 'Piano', cat: 'Keys', desc: 'Grand piano, hammer and sympathetic ring', kind: 'buffer',
      env: SYN_ENV(0.002, 0.3, 1, 0.45), tone: 0.55, gain: 0.55, transpose: 0,
      buf: { type: 'piano' }, filter: { cut: 40, env: 0, q: 0.5, fdecay: 1 } },
    { id: 'glass', name: 'Glass', cat: 'Keys', desc: 'Bright pluck that rings',
      env: SYN_ENV(0.004, 0.9, 0.25, 0.5), tone: 0.55, gain: 0.42,
      osc: [{ type: 'triangle', ratio: 1, gain: 0.6 }, { type: 'sawtooth', ratio: 1, detune: 7, gain: 0.16 }, { type: 'sine', ratio: 2, gain: 0.22 }],
      filter: { cut: 6, env: 5, q: 2, fdecay: 0.35 } },
    { id: 'bell', name: 'Bell', cat: 'Keys', desc: 'FM bell, long glassy tail',
      env: SYN_ENV(0.002, 2.6, 0.0, 1.4), tone: 0.7, gain: 0.4,
      osc: [{ type: 'sine', ratio: 1, gain: 0.8 }, { type: 'sine', ratio: 2.76, gain: 0.08 }],
      fm: { ratio: 3.5, index: 2.4, decay: 1.2 },
      filter: { cut: 24, env: 0, q: 0.5, fdecay: 1 } },
    { id: 'organ', name: 'Organ', cat: 'Keys', desc: 'Drawbar organ, steady',
      env: SYN_ENV(0.01, 0.1, 0.9, 0.08), tone: 0.6, gain: 0.26,
      osc: [{ type: 'sine', ratio: 1, gain: 0.5 }, { type: 'sine', ratio: 2, gain: 0.35 }, { type: 'sine', ratio: 3, gain: 0.22 }, { type: 'sine', ratio: 4, gain: 0.14 }, { type: 'sine', ratio: 6, gain: 0.07 }],
      filter: { cut: 14, env: 0, q: 0.5, fdecay: 1 } },

    /* ---------- synth ---------- */
    { id: 'lead', name: 'Lead', cat: 'Synth', desc: 'Singing saw, holds while pressed',
      env: SYN_ENV(0.012, 0.3, 0.8, 0.22), tone: 0.6, gain: 0.3,
      osc: [{ type: 'sawtooth', ratio: 1, detune: -8, gain: 0.5 }, { type: 'sawtooth', ratio: 1, detune: 8, gain: 0.5 }, { type: 'square', ratio: 0.5, gain: 0.15 }],
      filter: { cut: 7, env: 2.5, q: 3, fdecay: 0.4 } },
    { id: 'pad', name: 'Halo', cat: 'Synth', desc: 'Slow swelling pad',
      env: SYN_ENV(0.55, 1.5, 0.75, 1.8), tone: 0.45, gain: 0.26,
      osc: [{ type: 'sawtooth', ratio: 1, detune: -14, gain: 0.4 }, { type: 'sawtooth', ratio: 1, detune: 0, gain: 0.4 }, { type: 'sawtooth', ratio: 1, detune: 13, gain: 0.4 }, { type: 'sine', ratio: 0.5, gain: 0.35 }],
      filter: { cut: 3, env: 1.2, q: 0.8, fdecay: 1.2 } },
    { id: 'breath', name: 'Breath', cat: 'Synth', desc: 'Airy flute with noise',
      env: SYN_ENV(0.08, 0.4, 0.75, 0.3), tone: 0.55, gain: 0.4,
      osc: [{ type: 'sine', ratio: 1, gain: 0.7 }, { type: 'triangle', ratio: 2, gain: 0.08 }],
      noise: { gain: 0.08, bp: 2, q: 1.6 },
      filter: { cut: 8, env: 0.5, q: 0.7, fdecay: 0.3 } },

    /* ---------- guitar and bass: real recordings (FluidR3 GM, CC BY 3.0), see www/samples ---------- */
    { id: 'nylon', name: 'Spanish guitar', cat: 'Guitar', desc: 'Classical nylon-string guitar', kind: 'sample',
      env: SYN_ENV(0.002, 0.3, 1, 0.28), tone: 0.5, gain: 1.3, transpose: -12,
      samples: { file: 'nylon', lo: 40, hi: 88 }, filter: { abs: 14000, env: 0, q: 0.5, fdecay: 1 } },
    { id: 'rock', name: 'Rock guitar', cat: 'Guitar', desc: 'Distorted electric, sustains and sings', kind: 'sample',
      env: SYN_ENV(0.002, 0.3, 1, 0.3), tone: 0.5, gain: 0.85, transpose: -12,
      samples: { file: 'rock', lo: 40, hi: 88 }, filter: { abs: 14000, env: 0, q: 0.5, fdecay: 1 } },
    { id: 'bassg', name: 'Bass guitar', cat: 'Bass', desc: 'Electric bass, fingerstyle', kind: 'sample',
      env: SYN_ENV(0.002, 0.3, 1, 0.22), tone: 0.5, gain: 1.4, transpose: -24,
      samples: { file: 'bassg', lo: 28, hi: 70 }, filter: { abs: 9000, env: 0, q: 0.5, fdecay: 1 } },

    /* ---------- 808 bass: a played sub bass, not a drum sample ---------- */
    { id: '808c', name: '808 Clean', cat: 'Bass', desc: 'Deep round sub 808 with a soft punch', kind: 'bass808',
      env: SYN_ENV(0.002, 1.6, 0.9, 0.4), tone: 0.5, gain: 0.95, transpose: -24 },
    { id: '808b', name: '808 Brassy', cat: 'Bass', desc: 'Distorted modern hip-hop 808 with a brassy growl', kind: 'bass808',
      env: SYN_ENV(0.002, 1.6, 0.9, 0.35), tone: 0.5, gain: 0.7, transpose: -24 },

    /* ---------- drums (the note you press tunes them) ---------- */
    { id: 'kick', name: 'Kick', cat: 'Drums', desc: 'Tight punchy kick', kind: 'drum',
      env: SYN_ENV(0.001, 0.34, 0, 0.1), tone: 0.5, gain: 0.95, drum: 'kick' },
    { id: 'snare', name: 'Snare', cat: 'Drums', desc: 'Snappy snare', kind: 'drum',
      env: SYN_ENV(0.001, 0.24, 0, 0.1), tone: 0.5, gain: 0.7, drum: 'snare' },
    { id: 'hat', name: 'Hi-hat', cat: 'Drums', desc: 'Closed hat', kind: 'drum',
      env: SYN_ENV(0.001, 0.055, 0, 0.04), tone: 0.5, gain: 0.85, drum: 'hat' },
    { id: 'kickp', name: 'Kick Punch', cat: 'Drums', desc: 'Hard trap kick: huge punch, distorted, short boom', kind: 'drum',
      env: SYN_ENV(0.001, 0.4, 0, 0.1), tone: 0.5, gain: 0.95, drum: 'kickp', dshape: 'hard' },
    { id: 'hatr', name: 'Hat Raw', cat: 'Drums', desc: 'Raw, gritty, tight hat', kind: 'drum',
      env: SYN_ENV(0.0005, 0.05, 0, 0.03), tone: 0.5, gain: 0.9, drum: 'hatr', dshape: 'hard' },
    { id: 'ohatr', name: 'Open Raw', cat: 'Drums', desc: 'Raw open hat that rings and chokes', kind: 'drum',
      env: SYN_ENV(0.0005, 0.32, 0, 0.08), tone: 0.5, gain: 0.75, drum: 'ohatr', dshape: 'hard' },
    { id: 'clap', name: 'Clap', cat: 'Drums', desc: 'Short layered trap clap', kind: 'drum',
      env: SYN_ENV(0.001, 0.2, 0, 0.05), tone: 0.5, gain: 0.9, drum: 'clap', dshape: 'hard' },
    { id: 'snares', name: 'Snare Short', cat: 'Drums', desc: 'Tight, short, snappy snare', kind: 'drum',
      env: SYN_ENV(0.001, 0.12, 0, 0.04), tone: 0.5, gain: 0.85, drum: 'snares', dshape: 'hard' },
    { id: 'ohat', name: 'Open hat', cat: 'Drums', desc: 'Open hat, closed by the next closed hat', kind: 'drum',
      env: SYN_ENV(0.001, 0.5, 0, 0.1), tone: 0.5, gain: 0.7, drum: 'ohat' }
  ];

  /* ---------- per-instrument knobs (the cog editor) ----------
     unit: pct | x | st | ms | sec | hz | ratio ; group = panel in the editor; type 'seg' = buttons */
  const PU = (k, label, min, max, def, o) => Object.assign({ k, label, min, max, def, unit: 'pct', group: 'OSC' }, o || {});
  const DRIVE = [PU('drive', 'Drive', 0, 1, 0, { group: 'DRIVE' })];
  const DRV = d => [PU('drive', 'Drive', 0, 1, d, { group: 'DRIVE' })];
  const PARAMS = {
    synth: [PU('harm', 'Harmonics', 0, 2, 1, { unit: 'x' }), PU('detune', 'Detune', 0, 2, 1, { unit: 'x' }), PU('sub', 'Sub', 0, 1, 0)].concat(DRIVE),
    bell: [PU('fm', 'FM depth', 0, 2.5, 1, { unit: 'x' }), PU('harm', 'Harmonics', 0, 2, 1, { unit: 'x' }), PU('sub', 'Sub', 0, 1, 0)].concat(DRIVE),
    buffer: [PU('sub', 'Sub', 0, 1, 0)].concat(DRIVE),
    sample: [PU('sub', 'Sub', 0, 1, 0)].concat(DRIVE),
    kick: [PU('tune', 'Tune', -12, 12, 0, { unit: 'st', group: 'PITCH' }), PU('punch', 'Punch', 0, 1, 0.5, { group: 'PITCH' }), PU('click', 'Click', 0, 1, 0.5), PU('decay', 'Decay', 0.4, 2.5, 1, { unit: 'x', exp: true, group: 'ENV' })].concat(DRIVE),
    snare: [PU('tune', 'Tune', -12, 12, 0, { unit: 'st', group: 'PITCH' }), PU('body', 'Body', 0, 1, 0.5), PU('snap', 'Snap', 0, 1, 0.5), PU('decay', 'Decay', 0.4, 2.5, 1, { unit: 'x', exp: true, group: 'ENV' })].concat(DRIVE),
    hat: [PU('tune', 'Tune', -12, 12, 0, { unit: 'st', group: 'PITCH' }), PU('click', 'Click', 0, 1, 0.6), PU('decay', 'Decay', 0.4, 2.5, 1, { unit: 'x', exp: true, group: 'ENV' })].concat(DRIVE),
    ohat: [PU('tune', 'Tune', -12, 12, 0, { unit: 'st', group: 'PITCH' }), PU('decay', 'Decay', 0.4, 2.5, 1, { unit: 'x', exp: true, group: 'ENV' })].concat(DRIVE),
    kickp: [PU('tune', 'Tune', -12, 12, 0, { unit: 'st', group: 'PITCH' }), PU('punch', 'Punch', 0, 1, 0.8, { group: 'PITCH' }), PU('click', 'Click', 0, 1, 0.6), PU('decay', 'Decay', 0.4, 2.5, 1, { unit: 'x', exp: true, group: 'ENV' })].concat(DRV(0.55)),
    hatr: [PU('tune', 'Tune', -12, 12, 0, { unit: 'st', group: 'PITCH' }), PU('click', 'Click', 0, 1, 0.5), PU('grit', 'Grit', 0, 1, 0.55), PU('decay', 'Decay', 0.4, 2.5, 1, { unit: 'x', exp: true, group: 'ENV' })].concat(DRV(0.25)),
    ohatr: [PU('tune', 'Tune', -12, 12, 0, { unit: 'st', group: 'PITCH' }), PU('grit', 'Grit', 0, 1, 0.55), PU('decay', 'Decay', 0.4, 2.5, 1, { unit: 'x', exp: true, group: 'ENV' })].concat(DRV(0.25)),
    clap: [PU('tune', 'Tune', -12, 12, 0, { unit: 'st', group: 'PITCH' }), PU('spread', 'Spread', 0.3, 2, 1, { unit: 'x', exp: true }), PU('decay', 'Decay', 0.4, 2.5, 1, { unit: 'x', exp: true, group: 'ENV' })].concat(DRV(0.2)),
    snares: [PU('tune', 'Tune', -12, 12, 0, { unit: 'st', group: 'PITCH' }), PU('body', 'Body', 0, 1, 0.45), PU('snap', 'Snap', 0, 1, 0.75), PU('decay', 'Decay', 0.4, 2.5, 1, { unit: 'x', exp: true, group: 'ENV' })].concat(DRV(0.3)),
    // the mini "Massive" for the 808s: oscillators, pitch punch, filter, brass, waveshaper
    bass808: (d) => [
      PU('wave', 'Wave', 0, 1, d.wave, { hint: 'sine, triangle, saw, square' }),
      PU('sub', 'Sine', 0, 1, d.sub, { hint: 'a pure sine layer for weight' }),
      PU('fat', 'Fat', 0, 1, d.fat, { hint: 'two detuned copies' }),
      PU('punch', 'Punch', 0, 12, d.punch, { unit: 'st', group: 'PITCH' }),
      PU('punchTime', 'Punch time', 0.005, 0.25, d.punchTime, { unit: 'ms', exp: true, group: 'PITCH' }),
      { k: 'ftype', label: 'Filter', type: 'seg', group: 'FILTER', def: d.ftype, options: [['lowpass', 'Low'], ['bandpass', 'Band'], ['highpass', 'High']] },
      PU('cutoff', 'Cutoff', 40, 14000, d.cutoff, { unit: 'hz', exp: true, group: 'FILTER' }),
      PU('res', 'Resonance', 0.3, 14, d.res, { unit: 'ratio', exp: true, group: 'FILTER' }),
      PU('fenv', 'Filter env', -1, 1, d.fenv, { unit: 'bi', group: 'FILTER', hint: 'positive = starts open and closes, negative = a brass swell that opens' }),
      PU('fdecay', 'Env time', 0.03, 2, d.fdecay, { unit: 'ms', exp: true, group: 'FILTER' }),
      PU('brass', 'Brass', 0, 1, d.brass, { group: 'FILTER', hint: 'mid-range horn emphasis before the drive' }),
      PU('drive', 'Drive', 0, 1, d.drive, { group: 'DRIVE' }),
      { k: 'dshape', label: 'Shape', type: 'seg', group: 'DRIVE', def: d.dshape, options: [['soft', 'Soft'], ['hard', 'Hard'], ['fold', 'Fold']] },
      PU('dmix', 'Mix', 0, 1, d.dmix, { group: 'DRIVE' })
    ]
  };
  const D808 = {
    '808c': { wave: 0, sub: 0, fat: 0, punch: 4, punchTime: 0.04, ftype: 'lowpass', cutoff: 3000, res: 0.7, fenv: 0, fdecay: 0.3, brass: 0, drive: 0.12, dshape: 'soft', dmix: 1 },
    '808b': { wave: 0.62, sub: 0.45, fat: 0.5, punch: 3, punchTime: 0.07, ftype: 'lowpass', cutoff: 1500, res: 3.2, fenv: -0.3, fdecay: 0.1, brass: 0.65, drive: 0.82, dshape: 'hard', dmix: 1 }
  };
  const OCT = PU('oct', 'Octave', -4, 2, 0, { unit: 'oct', step: 1, group: 'PITCH', hint: 'steps of one octave; lowers or raises everything this instrument plays' });
  INSTRUMENTS.forEach(i => {
    if (i.kind === 'bass808') i.params = PARAMS.bass808(D808[i.id]);
    else if (i.kind === 'drum') i.params = PARAMS[i.drum] || PARAMS.hat;   // (new drums have their own tables)
    else if (i.id === 'bell') i.params = PARAMS.bell;
    else i.params = PARAMS[i.kind] || PARAMS.synth;
    if (i.kind !== 'drum') i.params = [OCT].concat(i.params);
  });
  const paramDef = (inst, k) => { const p = (inst.params || []).find(x => x.k === k); return p ? p.def : 0; };

  const CATS = ['Keys', 'Synth', 'Guitar', 'Bass', 'Drums'];
  const byId = id => INSTRUMENTS.find(i => i.id === id) || INSTRUMENTS[0];

  let ctx = null, gb = null, master, comp, lim, clip, bus, revSend, revOut, conv, delSend, delay, delFb, delTone, delOut, lfo, noiseBuf, tapNode = null;
  const live = new Set();
  const MAX_VOICES = 48;
  let lastOpenHat = null;
  let noteHook = null;

  function init() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC({ latencyHint: 'interactive' });
    const S = Store.all();

    master = ctx.createGain(); master.gain.value = S.volume;
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 4;
    comp.attack.value = 0.003; comp.release.value = 0.2;
    // safety limiter + gentle soft clip: eight drum loops stacked must never clip the output
    lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    clip = ctx.createWaveShaper();
    const cc = new Float32Array(2049);
    for (let i = 0; i < cc.length; i++) { const x = i / 1024 - 1, a = Math.abs(x); cc[i] = a < 0.8 ? x : Math.sign(x) * (0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2)); }
    clip.curve = cc;
    master.connect(comp); comp.connect(lim); lim.connect(clip); clip.connect(ctx.destination);

    // Zhoorm sits right after the voices; the reverb and delay are built on top of it, so they stay soft and natural
    gb = buildZhoorm(S);
    bus = ctx.createGain(); bus.connect(gb.in); gb.out.connect(master);

    // Reverb — generated impulse, no files needed
    revSend = ctx.createGain(); revSend.gain.value = S.reverb;
    conv = ctx.createConvolver(); conv.buffer = makeIR(S.reverbSize);
    revOut = ctx.createGain(); revOut.gain.value = 0.9;
    gb.out.connect(revSend); revSend.connect(conv); conv.connect(revOut); revOut.connect(master);

    // Delay with a darkening feedback loop
    delSend = ctx.createGain(); delSend.gain.value = S.delayMix;
    delay = ctx.createDelay(2.0); delay.delayTime.value = S.delayTime;
    delFb = ctx.createGain(); delFb.gain.value = S.delayFb;
    delTone = ctx.createBiquadFilter(); delTone.type = 'lowpass'; delTone.frequency.value = 3200;
    delOut = ctx.createGain(); delOut.gain.value = 0.8;
    gb.out.connect(delSend); delSend.connect(delay); delay.connect(delTone); delTone.connect(delFb); delFb.connect(delay);
    delTone.connect(delOut); delOut.connect(master); delOut.connect(revSend);
    buildTrip(S);

    // One shared vibrato LFO; each voice scales it by its own depth
    lfo = ctx.createOscillator(); lfo.frequency.value = S.vibRate; lfo.start();

    // Noise for breathy instruments and drums
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    Store.on(onSetting);
    return ctx;
  }

  /* ---- pitch shifter (octave down / up) as an AudioWorklet ----
     A delay line whose read head moves at `ratio` x real time. When the delay drifts out of range the
     head jumps by ~40 ms to the spot where the waveform matches best (cross-correlation), with a short
     crossfade, so the jump lands on the same phase of the wave instead of making a click or a tremolo. */
  const ZSHIFT_SRC = `
  class ZShift extends AudioWorkletProcessor {
    constructor(o) {
      super();
      const po = o.processorOptions || {};
      this.ratio = po.ratio || 0.5;
      this.M = 16383; this.buf = [new Float32Array(this.M + 1), new Float32Array(this.M + 1)];
      this.w = 20000;
      this.Dmin = Math.round(0.02 * sampleRate); this.Dmax = Math.round(0.075 * sampleRate);
      this.L = Math.round(0.016 * sampleRate); this.S = Math.round(0.016 * sampleRate);
      this.rp = this.w - (this.Dmin + this.Dmax) / 2; this.rp2 = 0; this.x = -1;     // x = crossfade position, -1 = none
    }
    rd(c, pos) { const b = this.buf[c], i = Math.floor(pos), f = pos - i, m = this.M; return b[i & m] * (1 - f) + b[(i + 1) & m] * f; }
    jump() {
      const r = this.ratio, L = this.L, S = this.S, m = this.M, b0 = this.buf[0], b1 = this.buf[1];
      const Jn = (r < 1 ? 1 : -1) * (this.Dmax - this.Dmin), base = Math.floor(this.rp);
      let best = -1e30, bj = Jn;
      for (let J = Jn - S; J <= Jn + S; J += 2) {
        let c = 0, e = 1e-9;
        for (let i = 0; i < L; i += 2) {
          const a = b0[(base + i) & m] + b1[(base + i) & m], q = b0[(base + J + i) & m] + b1[(base + J + i) & m];
          c += a * q; e += q * q;
        }
        const sc = c / Math.sqrt(e);
        if (sc > best) { best = sc; bj = J; }
      }
      this.rp2 = this.rp + bj; this.x = 0;
    }
    process(inputs, outputs) {
      const inp = inputs[0], out = outputs[0], n = out[0].length, ch = out.length;
      const m = this.M, r = this.ratio;
      for (let k = 0; k < n; k++) {
        for (let c = 0; c < 2; c++) this.buf[c][this.w & m] = (inp[c] || inp[0] || [])[k] || 0;
        this.w++;
        if (this.x < 0) {
          const d = this.w - this.rp;
          if ((r < 1 && d > this.Dmax) || (r > 1 && d < this.Dmin)) this.jump();
        }
        for (let c = 0; c < ch; c++) {
          let v = this.rd(c, this.rp);
          if (this.x >= 0) { const a = this.x / this.L; v = v * (1 - a) + this.rd(c, this.rp2) * a; }
          out[c][k] = v;
        }
        this.rp += r;
        if (this.x >= 0) { this.rp2 += r; this.x++; if (this.x >= this.L) { this.rp = this.rp2; this.x = -1; } }
      }
      return true;
    }
  }
  registerProcessor('zshift', ZShift);`;
  let wkState = 'idle';                    // idle | loading | ready | failed
  const wkWaiting = [];
  function wkAttach(sh) {
    if (wkState === 'ready') {
      const node = new AudioWorkletNode(ctx, 'zshift', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { ratio: sh.ratio } });
      sh.in.connect(node); node.connect(sh.out); sh.node = node;
    } else if (wkState === 'failed') {
      const f = makeShifterDelay(sh.ratio);                 // fallback: the older two-tap delay-line shifter
      sh.in.connect(f.in); f.out.connect(sh.out);
    } else wkWaiting.push(sh);
  }
  function wkLoad() {
    if (wkState !== 'idle') return;
    wkState = 'loading';
    try {
      const ok = () => { wkState = 'ready'; wkWaiting.splice(0).forEach(wkAttach); };
      const bad = () => { wkState = 'failed'; wkWaiting.splice(0).forEach(wkAttach); };
      // a data: URL loads from file:// (Electron) where a blob: URL is refused; blob is the second try
      ctx.audioWorklet.addModule('data:application/javascript;base64,' + btoa(ZSHIFT_SRC)).then(ok, () =>
        ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([ZSHIFT_SRC], { type: 'application/javascript' }))).then(ok, bad));
    } catch (e) { wkState = 'failed'; wkWaiting.splice(0).forEach(wkAttach); }
  }
  function makeShifter(ratio) {
    const sh = { ratio, in: ctx.createGain(), out: ctx.createGain() };
    wkLoad(); wkAttach(sh);
    return sh;
  }

  /* ---- delay-line pitch shifter: two crossfading taps whose delay ramps like a saw.
     ratio 0.5 = octave down (half-speed feel), 2 = octave up. ---- */
  function makeShifterDelay(ratio) {
    const SH = window.__SH || {};
    const W = SH.W || 0.06, N = SH.N || 4, up = ratio > 1;
    const T = W / Math.abs(1 - ratio);                 // one ramp lasts T seconds
    const input = ctx.createGain(), out = ctx.createGain();
    out.gain.value = 2 / N;                            // N overlapping sin^2 windows add up to N/2
    const t0 = ctx.currentTime + 0.05;
    const win = new Float32Array(257);                 // Hann window of the ramp phase: each tap fades in and out around its jump
    for (let i = 0; i < win.length; i++) { const s = Math.sin(Math.PI * i / 256); win[i] = s * s; }
    const nodes = [];
    for (let k = 0; k < N; k++) {
      const dl = ctx.createDelay(0.2); dl.delayTime.value = 0;
      const saw = ctx.createOscillator(); saw.type = 'sawtooth'; saw.frequency.value = 1 / T;
      const sg = ctx.createGain(); sg.gain.value = (up ? -W : W) / 2;       // saw -1..1 -> delay span 0..W
      const off = ctx.createConstantSource(); off.offset.value = W / 2;
      saw.connect(sg); sg.connect(dl.delayTime); off.connect(dl.delayTime);
      const ws = ctx.createWaveShaper(); ws.curve = win;                    // window(saw)
      saw.connect(ws);
      const wg = ctx.createGain(); wg.gain.value = 0;
      ws.connect(wg.gain);
      const gate = ctx.createGain(); gate.gain.value = 0;                   // silent until this tap's oscillator has started
      gate.gain.setValueAtTime(1, t0 + k * T / N);
      input.connect(dl); dl.connect(wg); wg.connect(gate); gate.connect(out);
      saw.start(t0 + k * T / N); off.start(t0);
      nodes.push(dl, saw, sg, off, ws, wg, gate);
    }
    return { in: input, out, nodes };
  }

  /* ---- Zhoorm: half-time (octave-down tape feel) and tempo-synced stutter gates; states off / on / mix ---- */
  function buildZhoorm(S) {
    const inn = ctx.createGain(), out = ctx.createGain();
    const dry = ctx.createGain(), wet = ctx.createGain(), gate = ctx.createGain();
    const half = makeShifter(0.5);
    inn.connect(dry); dry.connect(gate);
    inn.connect(half.in); half.out.connect(wet); wet.connect(gate);
    gate.connect(out);
    const lfoG = ctx.createOscillator(); lfoG.type = 'square';
    const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 130;                 // rounded gate edges: a soft chop, not a hard cut
    const depth = ctx.createGain(); depth.gain.value = 0;
    lfoG.connect(soft); soft.connect(depth); depth.connect(gate.gain); lfoG.frequency.value = 4; lfoG.start();
    gate.gain.value = 1; dry.gain.value = 1; wet.gain.value = 0;
    const g = { in: inn, out, dry, wet, gate, depth, lfoG };
    g.apply = () => {
      const st = Store.get('gbState'), on = st !== 'off', mode = Store.get('gbMode'), amt = Store.get('gbAmount') * (st === 'mix' ? 0.5 : 1), now = ctx.currentTime;
      const bps = Store.get('drumBpm') / 60;
      const sub = { s8: 2, s16: 4, s32: 8 }[mode] || 0;
      const isHalf = mode === 'half', gateOn = on && sub > 0;
      dry.gain.setTargetAtTime(on && isHalf ? 1 - amt : 1, now, 0.05);
      wet.gain.setTargetAtTime(on && isHalf ? amt * 1.15 : 0, now, 0.05);
      if (sub) lfoG.frequency.setTargetAtTime(bps * sub, now, 0.01);
      depth.gain.setTargetAtTime(gateOn ? amt / 2 : 0, now, 0.04);
      gate.gain.setTargetAtTime(gateOn ? 1 - amt / 2 : 1, now, 0.04);
    };
    return g;
  }

  /* ---- "Trip": the delay turns into drifting ghosts: wobbling time, a sweeping filter and
     an octave-up shimmer fed back into the echoes, drowned in reverb ---- */
  let trip = null;
  function buildTrip(S) {
    const wob = ctx.createOscillator(); wob.frequency.value = 0.37;
    const wobG = ctx.createGain(); wobG.gain.value = 0;
    wob.connect(wobG); wobG.connect(delay.delayTime); wob.start();
    const sweep = ctx.createOscillator(); sweep.frequency.value = 0.13;
    const sweepG = ctx.createGain(); sweepG.gain.value = 0;
    sweep.connect(sweepG); sweepG.connect(delTone.frequency); sweep.start();
    const sh = makeShifter(2);
    const shGain = ctx.createGain(); shGain.gain.value = 0;
    delTone.connect(sh.in); sh.out.connect(shGain); shGain.connect(delFb);
    const ghost = ctx.createGain(); ghost.gain.value = 0;     // extra ghost return into the reverb
    delTone.connect(ghost); ghost.connect(revSend);
    trip = { wobG, sweepG, shGain, ghost, wob, sweep };
    applyTrip();
  }
  function applyTrip() {
    if (!trip) return;
    const t = Store.get('trip'), now = ctx.currentTime;
    trip.wobG.gain.setTargetAtTime(0.012 * t, now, 0.05);       // up to 12 ms of drift
    trip.wob.frequency.setTargetAtTime(0.25 + 0.9 * t, now, 0.1);
    trip.sweepG.gain.setTargetAtTime(2400 * t, now, 0.05);
    trip.shGain.gain.setTargetAtTime(0.5 * t * t, now, 0.05);   // shimmer only really appears at high settings
    trip.ghost.gain.setTargetAtTime(1.2 * t, now, 0.05);
    // the ghosts need a delay that actually sounds: lift the send when Trip is up
    delSend.gain.setTargetAtTime(Math.max(Store.get('delayMix'), 0.55 * t), now, 0.05);
    delFb.gain.setTargetAtTime(Math.min(0.9, Math.max(Store.get('delayFb'), 0.35 + 0.5 * t)), now, 0.05);
  }

  function makeIR(seconds) {
    const rate = ctx.sampleRate, len = Math.max(1, Math.floor(rate * seconds));
    const buf = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const ch = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, 3.2) * (i < rate * 0.012 ? i / (rate * 0.012) : 1);
        ch[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return buf;
  }

  let irTimer = 0;
  function onSetting(k, v) {
    if (!ctx) return;
    const now = ctx.currentTime;
    switch (k) {
      case 'volume': master.gain.setTargetAtTime(v, now, 0.03); break;
      case 'reverb': revSend.gain.setTargetAtTime(v, now, 0.03); break;
      case 'reverbSize': clearTimeout(irTimer); irTimer = setTimeout(() => { conv.buffer = makeIR(v); }, 120); break;
      case 'delayMix': case 'delayFb': applyTrip(); break;
      case 'delayTime': delay.delayTime.setTargetAtTime(v, now, 0.05); break;
      case 'trip': applyTrip(); break;
      case 'gbState': case 'gbMode': case 'gbAmount': case 'drumBpm': if (gb) gb.apply(); break;
      case 'vibRate': lfo.frequency.setTargetAtTime(v, now, 0.05); break;
      case 'vibDepth': live.forEach(vo => vo.vib.gain.setTargetAtTime(v, now, 0.05)); break;
    }
  }

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }

  /* ================= rendered piano buffers ================= */

  const cache = new Map();           // "inst|midi|rate" -> {buf, rate, tau}
  const CACHE_MAX = 80;

  // Piano: inharmonic partials, each with its own decay, a detuned second string, and a hammer thump.
  function renderPiano(sr, midi, f) {
    const tauF = clamp(3.2 * Math.pow(2, -(midi - 60) / 22), 0.5, 7);
    const dur = clamp(tauF * 3, 1.6, 4.2);
    const len = Math.floor(sr * dur);
    const out = new Float32Array(len);
    const B = clamp(0.00008 * Math.exp(0.06 * (midi - 36)), 0.00004, 0.004);
    const kMax = Math.min(14, Math.floor(10500 / f));
    const tilt = midi < 48 ? 0.93 : midi < 84 ? 0.88 : 0.8;
    for (let k = 1; k <= kMax; k++) {
      const fk = k * f * Math.sqrt(1 + B * k * k);
      if (fk > sr * 0.45) break;
      const amp = Math.pow(tilt, k - 1) / Math.pow(k, 0.55) * (k === 1 ? 1 : 0.9);
      const tau = tauF / (1 + 0.55 * (k - 1));
      const r = Math.exp(-1 / (tau * sr));
      const strings = k <= 4 ? [-0.3, 0.3] : [0];
      strings.forEach((det, si) => {
        const w = 2 * Math.PI * (fk + det * (0.4 + 0.1 * k)) / sr;
        const cr = r * Math.cos(w), ci = r * Math.sin(w);
        const a = amp / strings.length;
        let zr = 1, zi = 0, ph = si * 0.6;
        const sph = Math.sin(ph), cph = Math.cos(ph);
        zr = cph; zi = sph;
        for (let n = 0; n < len; n++) {
          out[n] += a * zi;
          const nr = zr * cr - zi * ci; zi = zr * ci + zi * cr; zr = nr;
        }
      });
    }
    // hammer: a short lowpassed noise thump
    const hl = Math.floor(sr * 0.014);
    let lp = 0;
    for (let i = 0; i < hl; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.22; out[i] += lp * 0.5 * Math.pow(1 - i / hl, 2); }
    // soft attack so notes do not click, then normalise
    const att = Math.floor(sr * 0.0015);
    for (let i = 0; i < att; i++) out[i] *= i / att;
    let pk = 0; for (let i = 0; i < len; i++) pk = Math.max(pk, Math.abs(out[i]));
    const sc = pk > 0 ? 0.9 / pk : 1;
    for (let i = 0; i < len; i++) out[i] *= sc;
    return { data: out, rate: 1, tau: tauF * 0.9 };
  }

  function getBuffer(inst, midi) {
    const key = inst.id + '|' + midi + '|' + ctx.sampleRate;
    let hit = cache.get(key);
    if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
    const sr = ctx.sampleRate, f = Theory.mtof(midi);
    const r = renderPiano(sr, midi, f);
    const buf = ctx.createBuffer(1, r.data.length, sr);
    buf.getChannelData(0).set(r.data);
    hit = { buf, rate: r.rate, tau: r.tau, peak: 1 };
    cache.set(key, hit);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    return hit;
  }

  let warmQ = [], warmTimer = 0;
  function prewarm(midis) {
    const inst = byId(Store.get('instrument'));
    if (inst.kind !== 'buffer') return;
    init();
    const ipo = ((Store.get('ip') || {})[inst.id] || {}).oct || 0;
    midis.forEach(m => warmQ.push([inst, m + (inst.transpose || 0) + 12 * Math.round(ipo)]));
    if (warmTimer) return;
    const step = () => {
      const job = warmQ.shift();
      if (!job) { warmTimer = 0; return; }
      try { getBuffer(job[0], job[1]); } catch (e) { /* ignore */ }
      warmTimer = setTimeout(step, 6);
    };
    warmTimer = setTimeout(step, 0);
  }

  /* ================= recorded samples (guitars, bass) ================= */

  const banks = {};            // inst id -> { ready, notes: Map(midi -> AudioBuffer), keys: [sorted midi], tau, promise }
  let onReady = null;

  function loadScript(file) {
    window.TetraSamples = window.TetraSamples || {};
    if (window.TetraSamples[file]) return Promise.resolve();
    return new Promise((res, rej) => {
      const el = document.createElement('script');
      el.src = 'samples/' + file + '.js';
      el.onload = () => (window.TetraSamples[file] ? res() : rej(new Error('sample file empty: ' + file)));
      el.onerror = () => rej(new Error('cannot load samples/' + file + '.js'));
      document.head.appendChild(el);
    });
  }
  function b64ToBuf(b64) {
    const bin = atob(b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  // Even out the notes (recordings differ a lot in level) and fade the end, because every
  // recording is cut at about 3 s and would click when a note is held that long.
  function prepare(buf) {
    const d = buf.getChannelData(0), sr = buf.sampleRate;
    const a = Math.floor(sr * 0.05), b = Math.min(d.length, Math.floor(sr * 0.45));
    let sq = 0; for (let i = a; i < b; i++) sq += d[i] * d[i];
    const rms = Math.sqrt(sq / Math.max(1, b - a)) || 1e-4;
    let pk = 0; for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i]); if (x > pk) pk = x; }
    const g = Math.min(0.1 / rms, 10, 0.95 / (pk || 1));
    for (let i = 0; i < d.length; i++) d[i] *= g;
    const fl = Math.min(d.length, Math.floor(sr * 0.3));
    for (let i = 0; i < fl; i++) d[d.length - 1 - i] *= i / fl;
  }
  function measureTau(buf) {            // how fast the recorded note dies away on its own (seconds per 1/e)
    const d = buf.getChannelData(0), sr = buf.sampleRate, w = Math.floor(sr * 0.1);
    const r = t0 => { let s = 0, n = 0; for (let i = Math.floor(sr * t0); i < Math.floor(sr * t0) + w && i < d.length; i++) { s += d[i] * d[i]; n++; } return Math.sqrt(s / Math.max(1, n)) + 1e-6; };
    const r0 = r(0.15), r1 = r(1.5);
    return clamp(1.35 / Math.log(Math.max(1.01, r0 / r1)), 0.4, 8);
  }
  function preload(id) {
    const inst = byId(id);
    if (inst.kind !== 'sample') return Promise.resolve();
    init();
    let bk = banks[inst.id];
    if (bk) return bk.promise;
    bk = banks[inst.id] = { ready: false, notes: new Map(), keys: [], tau: 1.5 };
    bk.promise = loadScript(inst.samples.file).then(() => {
      const src = window.TetraSamples[inst.samples.file];
      return Promise.all(Object.keys(src).map(k => ctx.decodeAudioData(b64ToBuf(src[k])).then(buf => { prepare(buf); bk.notes.set(+k, buf); })));
    }).then(() => {
      bk.keys = Array.from(bk.notes.keys()).sort((a, b) => a - b);
      const mid = bk.keys[Math.floor(bk.keys.length * 0.4)];
      bk.tau = measureTau(bk.notes.get(mid));
      bk.ready = true;
      if (onReady) onReady(inst.id);
    }).catch(e => { delete banks[inst.id]; console.error(e); });
    return bk.promise;
  }
  function sampleFor(id, snd) {
    const bk = banks[id];
    if (!bk || !bk.ready) return null;
    let best = bk.keys[0];
    for (const k of bk.keys) if (Math.abs(k - snd) < Math.abs(best - snd)) best = k;
    return { note: best, buf: bk.notes.get(best), rate: Math.pow(2, (snd - best) / 12), tau: bk.tau };
  }

  /* ================= voices ================= */

  function driveCurve(k) {
    const n = 1024, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i * 2 / (n - 1) - 1; c[i] = Math.tanh(k * x) / Math.tanh(k) ; }
    return c;
  }
  const curves = {};
  const shapeCurves = {};
  function shapeCurve(shape) {
    if (shapeCurves[shape]) return shapeCurves[shape];
    const n = 2048, c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = i * 2 / (n - 1) - 1;
      c[i] = shape === 'hard' ? clamp(x * 1.6, -1, 1)                            // flat-topped clip: buzzy, brassy
           : shape === 'fold' ? Math.sin(x * Math.PI * 0.95)                      // wavefolder: harsh and metallic
           : Math.tanh(x * 2.2) / Math.tanh(2.2);                                 // soft saturation
    }
    return (shapeCurves[shape] = c);
  }
  // sine -> triangle -> saw -> square as one continuous knob
  const waves = {};
  function morphWave(w) {
    const key = Math.round(clamp(w, 0, 1) * 24);
    if (waves[key]) return waves[key];
    const x = key / 24 * 3, seg = Math.min(2, Math.floor(x)), t = x - seg;
    const N = 48, im = new Float32Array(N + 1), re = new Float32Array(N + 1);
    const sine = n => (n === 1 ? 1 : 0);
    const tri = n => (n % 2 ? (8 / (Math.PI * Math.PI)) * (((n - 1) / 2) % 2 ? -1 : 1) / (n * n) : 0);
    const saw = n => (2 / (Math.PI * n)) * (n % 2 ? 1 : -1);
    const sqr = n => (n % 2 ? 4 / (Math.PI * n) : 0);
    const A = [sine, tri, saw, sqr];
    for (let n = 1; n <= N; n++) im[n] = A[seg](n) * (1 - t) + A[seg + 1](n) * t;
    return (waves[key] = ctx.createPeriodicWave(re, im));
  }

  class Voice {
    constructor(midi, o) {
      o = o || {};
      const S = o.snap ? Object.assign({}, Store.all(), o.snap) : Store.all();   // a recorded take plays with the sound it was recorded with
      const inst = this.inst = byId(S.instrument);
      const kind = inst.kind || 'synth';
      const IP = (S.ip && S.ip[inst.id]) || {};
      const pv = this.pv = k => (IP[k] != null ? IP[k] : paramDef(inst, k));
      const t0 = Math.max(o.when || 0, ctx.currentTime);
      this.t0 = t0; this.midi = midi; this.released = null; this.relLevel = 0; this.nat = 0;
      const drum = kind === 'drum';
      this.oneShot = drum && (!inst.hold || !!o.oneShot);
      if (drum) { this.A = inst.env.attack; this.D = inst.env.decay * (pv('decay') || 1); this.S = 0; this.R = inst.env.release; }
      else { this.A = Math.max(0.001, S.attack); this.D = Math.max(0.01, S.decay); this.S = clamp(S.sustain, 0, 1); this.R = Math.max(0.01, S.release); }
      this.peak = inst.gain * (o.vel == null ? 1 : o.vel);
      if (drum && o.iv) {            // a drum in a fast loop: shorten each hit so every one is heard as its own tick
        const Dn = clamp(o.iv * 0.3, 0.006, this.D);
        this.peak *= Math.min(2.2, Math.sqrt(this.D / Dn));
        this.D = Dn;
      }

      const snd = inst.kind === 'drum' ? midi : Math.max(12, midi + (inst.transpose || 0) + 12 * Math.round(pv('oct')));   // 12 = 16 Hz, the bottom of hearing
      const f = Theory.mtof(snd);
      const nodes = this.nodes = [];
      const srcs = this.srcs = [];

      const pitch = this.pitch = ctx.createConstantSource();
      pitch.offset.value = (o.bend || 0) * 100;
      srcs.push(pitch);
      // glide bus (portamento) sums with the bend bus; every source reads the sum
      const gl = this.gl = ctx.createConstantSource();
      gl.offset.value = 0; srcs.push(gl);
      const pbus = this.pbus = ctx.createGain();
      pitch.connect(pbus); gl.connect(pbus); nodes.push(pbus);
      this.cur = midi; this.gm = null; this.rv = null; this.dead = false;

      const vib = this.vib = ctx.createGain();
      vib.gain.setValueAtTime(0, t0);
      if (S.vibDepth > 0 && !drum) {
        vib.gain.setValueAtTime(0, t0 + S.vibDelay);
        vib.gain.linearRampToValueAtTime(S.vibDepth, t0 + S.vibDelay + 0.45);
      }
      lfo.connect(vib);
      nodes.push(vib);

      const fl = inst.filter || { cut: 30, env: 0, q: 0.5, fdecay: 1 };
      const filt = this.filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.Q.value = drum ? 0.5 : fl.q;
      const toneFac = Math.pow(2, (S.tone - 0.5) * 4);
      let base, top;
      if (drum) { base = top = 18000; }
      else {
        base = clamp((fl.abs ? fl.abs : f * fl.cut) * toneFac, 60, 18000);
        top = clamp(base * (1 + fl.env), 60, 18000);
      }
      filt.frequency.setValueAtTime(top, t0);
      if (top !== base) filt.frequency.setTargetAtTime(base, t0 + Math.min(this.A, 0.03), fl.fdecay / 3);
      filt.detune.value = drum ? 0 : (o.tone || 0) * 2400;
      nodes.push(filt);

      const amp = this.amp = ctx.createGain();
      amp.gain.setValueAtTime(0, t0);
      amp.gain.linearRampToValueAtTime(this.peak, t0 + this.A);
      amp.gain.setTargetAtTime(this.peak * this.S, t0 + this.A, this.D / 4);
      amp.connect(bus);
      nodes.push(amp);
      // waveshaper drive (every instrument has a Drive knob; the 808s also pick the shape and the dry/wet mix)
      const dr = pv('drive');
      if (dr > 0.01) {
        const shape = kind === 'bass808' ? pv('dshape') : (inst.dshape || 'soft'), mixv = kind === 'bass808' ? pv('dmix') : 1;
        const pre = ctx.createGain(), sh = ctx.createWaveShaper(), post = ctx.createGain(), wet = ctx.createGain();
        pre.gain.value = 1 + dr * 12; post.gain.value = 0.9 / (1 + dr * 1.6); wet.gain.value = mixv;
        sh.curve = shapeCurve(shape); sh.oversample = '4x';
        filt.connect(pre); pre.connect(sh); sh.connect(post); post.connect(wet); wet.connect(amp);
        nodes.push(pre, sh, post, wet);
        if (mixv < 0.999) { const dry = ctx.createGain(); dry.gain.value = 1 - mixv; filt.connect(dry); dry.connect(amp); nodes.push(dry); }
      } else filt.connect(amp);
      // a hit that must stop early (fast drum rolls): fade it out after `cut` seconds
      let cut = 0;
      if (o.cut && o.cut < this.A + this.D * 1.6) {
        cut = Math.max(o.cut, this.A + 0.004);
        amp.gain.setTargetAtTime(0, t0 + cut, Math.max(0.003, cut * 0.12));
      }

      if (kind === 'synth') this.buildSynth(inst, f, t0, filt);
      else if (kind === 'buffer') this.buildBuffer(inst, snd, t0, filt);
      else if (kind === 'sample') this.buildSample(inst, snd, t0, filt);
      else if (kind === 'bass808') this.buildBass808(inst, snd, t0, filt);
      else this.buildDrum(inst, snd, t0, filt);
      const sb = (kind === 'drum' || kind === 'bass808') ? 0 : pv('sub');
      if (sb > 0.01) {                                   // a sine one octave down for weight
        const so = ctx.createOscillator(); so.type = 'sine'; so.frequency.value = f / 2;
        this.pbus.connect(so.detune);
        const sg = ctx.createGain(); sg.gain.value = sb * 0.85;
        so.connect(sg); sg.connect(filt);
        srcs.push(so); nodes.push(sg);
      }

      srcs.forEach(s => s.start(t0));
      live.add(this);
      if (this.oneShot) {                         // rings out by itself; stop and clean up afterwards
        const end = t0 + (cut ? cut * 2.2 + 0.05 : this.A + this.D * 1.6 + 0.15);
        this.end = end;
        srcs.forEach(s => { try { s.stop(end); } catch (e) { /* noop */ } });
        srcs[0].onended = () => this.dispose();
      }
      if (live.size > MAX_VOICES) {                 // steal the quietest voice that is already sounding (never a long hit, never one still to come)
        let victim = null, vl = 1e9;
        const nowT = ctx.currentTime;
        live.forEach(v => {
          if (v === this || v.t0 > nowT || v.killed) return;
          const L = v.level(nowT);
          if (L < vl) { vl = L; victim = v; }
        });
        if (victim) victim.kill(0.03);
      }
    }

    buildSynth(inst, f, t0, filt) {
      const nodes = this.nodes, srcs = this.srcs, pitch = this.pbus, vib = this.vib;
      inst.osc.forEach(spec => {
        const osc = ctx.createOscillator();
        osc.type = spec.type;
        osc.frequency.value = f * spec.ratio;
        osc.detune.value = (spec.detune || 0) * this.pv('detune');
        pitch.connect(osc.detune); vib.connect(osc.detune);
        const g = ctx.createGain(); g.gain.value = spec.gain * (spec.ratio > 1 ? this.pv('harm') : 1);
        osc.connect(g); g.connect(filt);
        srcs.push(osc); nodes.push(g);
        if (inst.fm && spec === inst.osc[0]) {
          const mod = ctx.createOscillator();
          mod.frequency.value = f * inst.fm.ratio;
          pitch.connect(mod.detune); vib.connect(mod.detune);
          const mg = ctx.createGain();
          const fi = inst.fm.index * this.pv('fm');
          mg.gain.setValueAtTime(f * fi, t0);
          mg.gain.setTargetAtTime(f * fi * 0.15, t0, inst.fm.decay / 3);
          mod.connect(mg); mg.connect(osc.frequency);
          srcs.push(mod); nodes.push(mg);
        }
      });
      if (inst.noise) {
        const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
        n.loopStart = Math.random();
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
        bp.frequency.value = clamp(f * inst.noise.bp, 100, 12000); bp.Q.value = inst.noise.q;
        const ng = ctx.createGain(); ng.gain.value = inst.noise.gain;
        n.connect(bp); bp.connect(ng); ng.connect(filt);
        srcs.push(n); nodes.push(bp, ng);
      }
    }

    buildBuffer(inst, snd, t0, filt) {
      const rm = clamp(snd, 28, 108);                       // render range; anything outside is resampled
      const b = getBuffer(inst, rm);
      this.nat = b.tau;
      const src = ctx.createBufferSource();
      src.buffer = b.buf;
      src.playbackRate.value = b.rate * Math.pow(2, (snd - rm) / 12);
      this.pbus.connect(src.detune); this.vib.connect(src.detune);
      this.srcs.push(src);
      if (inst.drive) {
        if (!curves[inst.drive]) curves[inst.drive] = driveCurve(inst.drive);
        const pre = ctx.createGain(); pre.gain.value = 1.6;
        const sh = ctx.createWaveShaper(); sh.curve = curves[inst.drive]; sh.oversample = '2x';
        src.connect(pre); pre.connect(sh); sh.connect(filt);
        this.nodes.push(pre, sh);
      } else src.connect(filt);
    }

    buildSample(inst, snd, t0, filt) {
      const m = sampleFor(inst.id, snd);
      if (!m) { preload(inst.id); return; }                  // still loading: this touch is silent
      this.nat = m.tau;
      const src = ctx.createBufferSource();
      src.buffer = m.buf;
      src.playbackRate.value = m.rate;
      this.pbus.connect(src.detune); this.vib.connect(src.detune);
      this.srcs.push(src);
      src.connect(filt);
    }

    // The 808 bass: oscillators -> brass emphasis -> filter (the shared `filt`) -> drive -> amp.
    // A pitch "punch" (a fast drop onto the note) gives the 808 its chirp; the filter envelope can
    // start open (pluck) or closed (brass swell).
    buildBass808(inst, snd, t0, filt) {
      const P = this.pv, nodes = this.nodes, srcs = this.srcs, pbus = this.pbus;
      const f = Theory.mtof(snd), w = P('wave');
      const mix = ctx.createGain(); mix.gain.value = 0.8; nodes.push(mix);
      const voice = (freq, detCents, g, sine) => {
        const o = ctx.createOscillator();
        if (sine || w < 0.01) o.type = 'sine'; else o.setPeriodicWave(morphWave(w));
        o.frequency.value = freq; o.detune.value = detCents;
        pbus.connect(o.detune);
        const og = ctx.createGain(); og.gain.value = g;
        o.connect(og); og.connect(mix); srcs.push(o); nodes.push(og);
      };
      voice(f, 0, 1, false);
      if (P('sub') > 0.01) voice(f, 0, P('sub'), true);
      const fat = P('fat');
      if (fat > 0.01) { voice(f, -(6 + fat * 20), fat * 0.6, false); voice(f, 6 + fat * 20, fat * 0.6, false); }
      // punch: starts `punch` semitones up and falls onto the note
      const pe = ctx.createConstantSource();
      pe.offset.setValueAtTime(P('punch') * 100, t0);
      pe.offset.setTargetAtTime(0, t0, Math.max(0.003, P('punchTime') / 3));
      pe.connect(pbus); srcs.push(pe);
      // brass: a mid-range peak ahead of the filter and drive, so the distortion grows on it
      let head = mix;
      if (P('brass') > 0.01) {
        const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 900; pk.Q.value = 1.3; pk.gain.value = P('brass') * 13;
        mix.connect(pk); head = pk; nodes.push(pk);
      }
      // filter
      filt.type = P('ftype'); filt.Q.value = P('res');
      const key = Math.pow(2, (snd - 36) / 12 * 0.5);                 // follows the note by half
      const base = clamp(P('cutoff') * key * Math.pow(2, (Store.get('tone') - 0.5) * 2), 30, 18000);
      const start = clamp(base * Math.pow(2, P('fenv') * 4), 30, 18000);
      filt.frequency.cancelScheduledValues(t0);
      filt.frequency.setValueAtTime(start, t0);
      filt.frequency.setTargetAtTime(base, t0 + 0.001, P('fdecay') / 3);
      head.connect(filt);
    }

    buildDrum(inst, snd0, t0, filt) {
      const snd = snd0 + this.pv('tune');
      const P = this.pv;
      const nodes = this.nodes, srcs = this.srcs, pitch = this.pbus;
      const osc = (type, freq) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; pitch.connect(o.detune); srcs.push(o); return o; };
      const gain = v => { const g = ctx.createGain(); g.gain.value = v; nodes.push(g); return g; };
      const noise = () => { const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.loopStart = Math.random(); srcs.push(n); return n; };
      const biq = (type, fr, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = fr; if (q != null) b.Q.value = q; nodes.push(b); return b; };
      const f = Theory.mtof(snd);
      const semi = (snd - 60) / 12;

      switch (inst.drum) {
        case 'kick': {
          const fb = clamp(52 * Math.pow(2, semi), 22, 1400);         // a full octave per 12 notes: slid up it turns into a tom, slid down into a deep sub
          const sweep = 1 + P('punch') * 6.4;
          const o = osc('sine', fb * sweep);
          o.frequency.setValueAtTime(fb * sweep, t0);
          o.frequency.exponentialRampToValueAtTime(fb, t0 + 0.075);
          const og = gain(1); o.connect(og); og.connect(filt);
          const ck = P('click') * 0.9;
          const n = noise(), hp = biq('highpass', 2200), cg = gain(ck);
          cg.gain.setValueAtTime(ck, t0); cg.gain.setTargetAtTime(0, t0, 0.005);
          n.connect(hp); hp.connect(cg); cg.connect(filt);
          break;
        }
        case 'snare': {
          const fb = clamp(185 * Math.pow(2, semi), 40, 2600);
          const nt = Math.pow(2, semi * 0.6);                          // the noise part follows the pitch too
          const o = osc('triangle', fb * 1.6);
          o.frequency.setValueAtTime(fb * 1.6, t0);
          o.frequency.exponentialRampToValueAtTime(fb, t0 + 0.03);
          const bgv = P('body') * 1.2;
          const bg = gain(bgv); bg.gain.setValueAtTime(bgv, t0); bg.gain.setTargetAtTime(0, t0, 0.035);
          o.connect(bg); bg.connect(filt);
          const n = noise(), hp = biq('highpass', clamp(1300 * nt, 200, 9000)), bp = biq('peaking', clamp(3600 * nt, 600, 12000), 0.8); bp.gain.value = 5;
          const ng = gain(P('snap') * 1.9);
          n.connect(hp); hp.connect(bp); bp.connect(ng); ng.connect(filt);
          break;
        }
        case 'hat': case 'ohat': {
          const base = clamp(42 * Math.pow(2, semi), 8, 900);          // metallic partials and their filters all move with the pitch
          const hs = Math.pow(2, semi * 0.9);
          const ratios = [2, 3, 4.16, 5.43, 6.79, 8.21];
          const mix = gain(0.16);
          ratios.forEach(r => { const o = osc('square', base * r); o.connect(mix); });
          const bp = biq('bandpass', clamp(10000 * Math.pow(2, semi * 0.8), 600, 17000), 0.7), hp = biq('highpass', clamp(7200 * hs, 400, 16000));
          mix.connect(bp); bp.connect(hp);
          const n = noise(), nh = biq('highpass', clamp(8500 * hs, 400, 17000)), ng = gain(0.55);
          n.connect(nh); nh.connect(ng);
          const sum = gain(1); hp.connect(sum); ng.connect(sum); sum.connect(filt);
          if (inst.drum === 'hat') {                       // a sharp 2 ms click on the front so the hit lands on the beat
            const k = P('click') * 1.6;
            const cn = noise(), ch = biq('highpass', clamp(6000 * Math.pow(2, semi * 0.5), 600, 14000)), cg = gain(k);
            cg.gain.setValueAtTime(k, t0); cg.gain.setTargetAtTime(0, t0 + 0.001, 0.0012);
            cn.connect(ch); ch.connect(cg); cg.connect(filt);
          }
          if (lastOpenHat && lastOpenHat !== this) { lastOpenHat.kill(0.02); lastOpenHat = null; }   // one hat at a time: a new hit chokes a ringing open hat
          if (inst.drum === 'ohat') lastOpenHat = this;
          break;
        }
        case 'kickp': {
          // trap kick: a hard pitch drop (240 -> 48 Hz in 45 ms), a short boom, a beater click; the drive stage crushes it
          const fb = clamp(48 * Math.pow(2, semi), 22, 1400), sweep = 1 + P('punch') * 5;
          const o = osc('sine', fb * sweep);
          o.frequency.setValueAtTime(fb * sweep, t0);
          o.frequency.exponentialRampToValueAtTime(fb, t0 + 0.045);
          const og = gain(1); og.gain.setValueAtTime(1, t0); og.gain.setTargetAtTime(0, t0 + 0.06, 0.1);
          o.connect(og); og.connect(filt);
          const o2 = osc('sine', fb * 2.1);                               // a thump layer that dies at once
          o2.frequency.setValueAtTime(fb * 2.1 * sweep * 0.6, t0); o2.frequency.exponentialRampToValueAtTime(fb * 2.1, t0 + 0.02);
          const g2 = gain(0.45); g2.gain.setValueAtTime(0.45, t0); g2.gain.setTargetAtTime(0, t0, 0.018);
          o2.connect(g2); g2.connect(filt);
          const ck = P('click') * 1.1, n = noise(), hp = biq('highpass', 2500 * Math.pow(2, semi * 0.5)), cg = gain(ck);
          cg.gain.setValueAtTime(ck, t0); cg.gain.setTargetAtTime(0, t0, 0.0035);
          n.connect(hp); hp.connect(cg); cg.connect(filt);
          break;
        }
        case 'hatr': case 'ohatr': {
          // raw hat: harsh filtered noise plus a few unfiltered inharmonic squares; the drive adds the grit
          const hs = Math.pow(2, semi * 0.9);
          const n = noise(), hp = biq('highpass', clamp(6200 * hs, 400, 16000)), pk = biq('peaking', clamp(10500 * hs, 600, 17000), 0.9); pk.gain.value = 7;
          const ng = gain(1); n.connect(hp); hp.connect(pk); pk.connect(ng); ng.connect(filt);
          const grit = P('grit') * 0.1, base = clamp(70 * Math.pow(2, semi), 8, 900);
          [5.1, 7.3, 9.6, 12.2].forEach(r => { const o = osc('square', base * r), g = gain(grit); o.connect(g); g.connect(filt); });
          if (inst.drum === 'hatr') {
            const k = P('click') * 1.8, cn = noise(), ch = biq('highpass', clamp(5000 * hs, 500, 14000)), cg = gain(k);
            cg.gain.setValueAtTime(k, t0); cg.gain.setTargetAtTime(0, t0 + 0.0008, 0.0012);
            cn.connect(ch); ch.connect(cg); cg.connect(filt);
          }
          if (lastOpenHat && lastOpenHat !== this) { lastOpenHat.kill(0.015); lastOpenHat = null; }
          if (inst.drum === 'ohatr') lastOpenHat = this;
          break;
        }
        case 'clap': {
          // four tiny noise bursts a few ms apart, then a short tail
          const cf = clamp(1400 * Math.pow(2, semi * 0.7), 300, 9000), sp = P('spread');
          const bp = biq('bandpass', cf, 0.9), hp = biq('highpass', 500), sum = gain(1.5);
          bp.connect(hp); hp.connect(sum); sum.connect(filt);
          [0, 0.010, 0.021, 0.034].forEach((off, i) => {
            const n = noise(), g = gain(0); n.connect(g); g.connect(bp);
            const at = t0 + off * sp, last = i === 3;
            g.gain.setValueAtTime(last ? 1 : 0.85, at); g.gain.setTargetAtTime(0, at + 0.001, last ? 0.045 : 0.0045);
          });
          break;
        }
        case 'snares': {
          // short snare: a quick pitched body and a bright noise snap, both gone in about 100 ms
          const fb = clamp(210 * Math.pow(2, semi), 50, 2800), nt = Math.pow(2, semi * 0.6);
          const o = osc('triangle', fb * 1.5);
          o.frequency.setValueAtTime(fb * 1.5, t0); o.frequency.exponentialRampToValueAtTime(fb, t0 + 0.014);
          const bgv = P('body') * 1.1, bg = gain(bgv); bg.gain.setValueAtTime(bgv, t0); bg.gain.setTargetAtTime(0, t0, 0.016);
          o.connect(bg); bg.connect(filt);
          const n = noise(), hp = biq('highpass', clamp(1900 * nt, 300, 9000)), pk = biq('peaking', clamp(5200 * nt, 800, 13000), 0.8); pk.gain.value = 6;
          const sg = P('snap') * 1.8, ng = gain(sg); ng.gain.setValueAtTime(sg, t0); ng.gain.setTargetAtTime(0, t0 + 0.004, 0.026);
          n.connect(hp); hp.connect(pk); pk.connect(ng); ng.connect(filt);
          break;
        }
        default: break;
      }
    }

    // Amp-envelope level (0..1 of peak) at time t: mirrors the gain automation exactly.
    env(t) {
      if (t < this.t0) return 0;
      const dt = t - this.t0, rv = this.rv;
      let L;
      if (rv && t >= rv.t) {
        const x = t - rv.t;
        L = x < rv.att ? rv.L + (1 - rv.L) * x / rv.att : this.S + (1 - this.S) * Math.exp(-(x - rv.att) / (this.D / 4));
      } else if (dt < this.A) L = dt / this.A;
      else L = this.S + (1 - this.S) * Math.exp(-(dt - this.A) / (this.D / 4));
      if (this.released != null && t >= this.released) L = this.relLevel * Math.exp(-(t - this.released) / (this.relR / 4));
      return L;
    }

    // What is audible: envelope times the plucked string's own decay (so the lights glow in step).
    level(t) {
      let L = this.env(t);
      if (this.nat && t >= this.t0) L *= Math.exp(-(t - this.t0) / this.nat);
      return L;
    }

    glNow(t) {
      const g = this.gm;
      if (!g) return 0;
      if (t >= g.t1) return g.c1;
      if (t <= g.t0) return g.c0;
      return g.c0 + (g.c1 - g.c0) * (t - g.t0) / (g.t1 - g.t0);
    }

    // Slide to another note over `sec` seconds (constant-rate portamento), starting from wherever the pitch is now.
    glide(midi, sec) {
      if (this.killed || this.dead) return;
      const t = ctx.currentTime, c0 = this.glNow(t), c1 = (midi - this.midi) * 100;
      const p = this.gl.offset;
      p.cancelScheduledValues(t);
      p.setValueAtTime(c0, t);
      if (sec > 0.002 && c0 !== c1) { p.linearRampToValueAtTime(c1, t + sec); this.gm = { t0: t, t1: t + sec, c0, c1 }; }
      else { p.setValueAtTime(c1, t); this.gm = { t0: t, t1: t, c0: c1, c1 }; }
      this.cur = midi;
    }

    // Take a note that is fading out back up from its current level (legato catch).
    revive() {
      if (this.killed || this.dead || this.released == null) return;
      const t = ctx.currentTime, L = this.env(t), att = 0.02, g = this.amp.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(L * this.peak, t);
      g.linearRampToValueAtTime(this.peak, t + att);
      g.setTargetAtTime(this.peak * this.S, t + att, this.D / 4);
      this.rv = { t, L, att };
      this.released = null; this.relLevel = 0;
      this.srcs.forEach(s => { try { s.stop(t + 3600); } catch (e) { /* noop */ } });   // cancel the scheduled stop
    }

    bend(semis) {
      if (!this.pitch) return;
      this.pitch.offset.setTargetAtTime(semis * 100, ctx.currentTime, 0.008);
    }
    tone(x) { if (!this.oneShot && this.inst.kind !== 'drum') this.filt.detune.setTargetAtTime(x * 2400, ctx.currentTime, 0.02); }

    release(when, fast) {
      if (this.released != null || this.oneShot) return;
      const t = Math.max(when || 0, ctx.currentTime);
      const R = fast || this.R;
      this.relLevel = this.env(t);
      this.released = t; this.relR = R;
      const g = this.amp.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(this.relLevel * this.peak, t);
      g.setTargetAtTime(0, t, R / 4);
      const end = t + R * 1.4 + 0.05;
      this.end = end;
      this.srcs.forEach(s => { try { s.stop(end); } catch (e) { /* already stopped */ } });
      this.srcs[0].onended = () => this.dispose();
    }

    // Fast fade for any voice, including one-shot drums (voice stealing, hat choke)
    kill(R) {
      if (this.killed) return;
      this.killed = true; this.oneShot = false;
      this.released = null;
      this.release(ctx.currentTime, R || 0.03);
    }

    dispose() {
      this.dead = true;
      live.delete(this);
      if (lastOpenHat === this) lastOpenHat = null;
      try { lfo.disconnect(this.vib); } catch (e) { /* noop */ }
      this.srcs.concat(this.nodes).forEach(n => { try { n.disconnect(); } catch (e) { /* noop */ } });
    }
  }

  const AudioEngine = {
    INSTRUMENTS, CATS, byId,
    init,
    get ctx() { return ctx; },
    now() { return ctx ? ctx.currentTime : 0; },
    resume() { init(); if (ctx.state !== 'running') ctx.resume(); },
    noteOn(midi, o) {
      init(); if (ctx.state !== 'running') ctx.resume();
      const v = new Voice(midi, o);
      if (noteHook && !(o && o.noRec)) noteHook(v, midi, o || {});     // the recorder listens to every note you play
      return v;
    },
    set onNote(fn) { noteHook = fn; },
    blip(midi, dur) {
      const v = AudioEngine.noteOn(midi, {});
      v.release(ctx.currentTime + (dur || 0.35));
      return v;
    },
    prewarm, preload, sampleFor,
    isReady(id) { const i = byId(id); return i.kind !== 'sample' || !!(banks[i.id] && banks[i.id].ready); },
    set onReady(fn) { onReady = fn; },
    panic() { live.forEach(v => v.kill(0.05)); },
    liveCount() { return live.size; },
    // test hooks
    tap() { init(); if (!tapNode) { tapNode = ctx.createAnalyser(); tapNode.fftSize = 2048; clip.connect(tapNode); } return tapNode; },
    debugBuffer(id, midi) { init(); const m = sampleFor(id, midi); if (m) return { data: m.buf.getChannelData(0), rate: m.rate, sr: ctx.sampleRate, tau: m.tau, note: m.note }; const b = getBuffer(byId(id), midi); return { data: b.buf.getChannelData(0), rate: b.rate, sr: ctx.sampleRate, tau: b.tau }; }
  };
  window.AudioEngine = AudioEngine;
})();
