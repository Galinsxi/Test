/* Tetra — settings store. localStorage works in Electron and in the Android WebView. */
(function () {
  'use strict';
  const KEY = 'tetra.settings.v1';

  const DEFAULTS = {
    // sound
    instrument: 'glass',
    attack: 0.004, decay: 0.9, sustain: 0.25, release: 0.5,
    tone: 0.55, volume: 0.8,
    // effects
    reverb: 0.28, reverbSize: 2.6,
    delayMix: 0.0, delayTime: 0.33, delayFb: 0.35,
    vibDepth: 0, vibRate: 5.5, vibDelay: 0.25,
    // arpeggiator
    arpOn: false, arpPattern: 'up', arpRate: '1/16', arpBpm: 112, arpOct: 1, arpGate: 0.55,
    // harmony: fingers choose notes, the rest are filled in from the scale
    mode: 'piano',          // 'harmony' | 'mono' | 'piano' (what the Harm button cycles)
    harmonyCount: 3, harmonyStyle: 'smart', harmonyLevel: 0.75,
    // mono glide
    monoGlide: 0.12, monoCatch: 3, monoLegato: true,
    // piano (independent notes)
    pianoLimit: 0,
    // Zhoorm (half-time / stutter on the whole sound; gbState off | on | mix) and the trippy ghost echoes
    gbState: 'off', gbMode: 'half', gbAmount: 1, trip: 0,
    // per-instrument knobs from the cog editor: { instrumentId: { param: value } }
    ip: {},
    // drum pad (a drum instrument is selected)
    drumTemplate: 'generic', drumRate0: 1, drumRate1: 2, drumRate2: 4, drumRate3: 8, drumRate4: 16, drumRate5: 32, drumRate6: 64, drumRate7: 128,
    drumPitch: [0, 0, 0, 0, 0, 0, 0, 0], padLock: false, bars: [1], barCur: 0, recArm: false, recOvr: false, recKeep: false,
    drumBpm: 120, drumBeats: 4, drumLock: true, drumLatch: false,
    // play
    labels: 'solfege',      // 'solfege' | 'letters'
    bendRange: 2,           // semitones for a full drag
    padCount: 4,            // lights per page (3-7); a page never repeats a note of the last
    shiftMode: 'page',      // 'page' (tap to move) | 'hold' (moves only while held)
    rangeOct: 2,            // octaves before wrapping
    octShift: 0,
    arc: true,              // lights follow a fingertip arc
    slideTone: false,       // sideways drag opens/closes the filter (off: a sideways drag must never change the sound)
    swipePage: true,        // edge-to-edge drag changes page on release
    // scale
    scale: { name: 'Major', notes: [60, 62, 64, 65, 67, 69, 71] },
    myScales: []
  };

  let Store_migrated = false;
  let data = load();
  const subs = [];

  function load() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { saved = {}; }
    Store_migrated = !saved._v || saved._v < 3;
    if (!saved._v || saved._v < 2) { saved.slideTone = false; }
    if (!saved._v || saved._v < 4) { saved.mode = saved.harmony ? 'harmony' : 'piano'; delete saved.harmony; }
    saved._v = 4;
    return Object.assign({}, JSON.parse(JSON.stringify(DEFAULTS)), saved);
  }
  let t = 0;
  function persist() {
    clearTimeout(t);
    t = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* storage unavailable */ } }, 150);
  }

  const Store = {
    DEFAULTS,
    get migrated() { return Store_migrated; },
    get(k) { return data[k]; },
    all() { return data; },
    set(k, v) {
      data[k] = v;
      persist();
      subs.forEach(fn => { try { fn(k, v); } catch (e) { console.error(e); } });
    },
    patch(obj) { Object.keys(obj).forEach(k => Store.set(k, obj[k])); },
    on(fn) { subs.push(fn); },
    reset() {
      const keep = { myScales: data.myScales, scale: data.scale };
      data = Object.assign(JSON.parse(JSON.stringify(DEFAULTS)), keep);
      persist();
      Object.keys(data).forEach(k => subs.forEach(fn => fn(k, data[k])));
    }
  };
  window.Store = Store;
})();
