/* Tetra — performance logic: which note each of the 4 lights plays, the
   shifting window over the scale ladder, held notes, bends and the arpeggiator.
   Input-agnostic: touch (pads.js) and the desktop keyboard (keys.js) both
   call down / move / up with their own pointer ids. */
(function () {
  'use strict';

  const RATES = { '1/4': 1, '1/8': 0.5, '1/8T': 1 / 3, '1/16': 0.25, '1/16T': 1 / 6, '1/32': 0.125 };
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

  let A = Theory.analyse(Store.get('scale'));
  let start = 0;        // first ladder step shown on pad 0
  let momentary = 0;    // extra offset while a hold-to-shift button is down
  const touches = new Map();
  const fading = [];
  let fills = [];         // harmony notes added automatically: {idx, midi, voice}
  const fadingFills = [];
  let seq = 0;
  let wasDrum = false;
  let mono = { voice: null, owner: null };   // mono mode: the one voice and the finger that owns it
  const MODES = ['harmony', 'mono', 'piano'];
  const mode = () => (Store.get('arpOn') ? 'piano' : Store.get('mode'));   // the arpeggiator overrides every mode
  const subs = [];
  const emit = (type, data) => subs.forEach(fn => fn(type, data));

  // A drum instrument turns the lights into the 8-button drum pad; then the scale arrows move one note.
  const drumPad = () => AudioEngine.byId(Store.get('instrument')).kind === 'drum';
  const N = () => (drumPad() ? 1 : Store.get('padCount'));
  wasDrum = drumPad();
  const len = () => A.n * Store.get('rangeOct');          // whole octaves only
  const maxStart = () => Math.floor((len() - 1) / N()) * N();   // first note of the last page
  const effStart = () => clamp(start + momentary, 0, maxStart());

  function padInfo(p) {
    const i = effStart() + p;
    if (i >= len()) return { active: false, i, hue: 0, midi: 0, name: '', oct: 0 };
    const midi = Theory.ladderMidi(A, i, Store.get('octShift'));
    const deg = Theory.degreeOf(A, i);
    return { active: true, i, midi, deg, hue: Theory.hueFor(deg, A.n), name: Theory.name(midi, Store.get('labels'), Theory.prefersFlats(A)), oct: Theory.octave(midi) };
  }

  // What pad p will show after moving one page in direction dir (+1 up, -1 down).
  function previewInfo(dir, p) {
    const i = clamp(effStart() + dir * N(), 0, maxStart()) + p;
    if (i >= len()) return { active: false, i, hue: 0 };
    const deg = Theory.degreeOf(A, i);
    return { active: true, i, deg, hue: Theory.hueFor(deg, A.n), midi: Theory.ladderMidi(A, i, Store.get('octShift')) };
  }

  function windowPos() {
    const total = Math.floor(maxStart() / N()) + 1;
    return { cur: Math.floor(effStart() / N()) + 1, total };
  }

  /* ---------- arpeggiator ---------- */
  const Arp = {
    held: [], timer: 0, next: 0, idx: 0,
    add(t) {
      this.held.push(t);
      if (!this.timer) {
        const ctx = AudioEngine.init();
        this.next = ctx.currentTime + 0.01; this.idx = 0;
        this.timer = setInterval(() => this.tick(), 20);
        this.tick();
      }
    },
    remove(t) {
      this.held = this.held.filter(x => x !== t);
      if (!this.held.length) { clearInterval(this.timer); this.timer = 0; }
    },
    seq() {
      const S = Store.all();
      const base = S.arpPattern === 'order' ? this.held.slice() : this.held.slice().sort((a, b) => a.midi - b.midi);
      const out = [];
      for (let o = 0; o < S.arpOct; o++) base.forEach(t => out.push({ t, midi: t.midi + 12 * o }));
      if (S.arpPattern === 'down') out.reverse();
      if (S.arpPattern === 'updown' && out.length > 2) return out.concat(out.slice(1, -1).reverse());
      return out;
    },
    tick() {
      const ctx = AudioEngine.ctx, S = Store.all();
      const stepDur = (60 / S.drumBpm) * (RATES[S.arpRate] || 0.25);   // the arp always follows the global BPM
      let guard = 0;
      while (this.next < ctx.currentTime + 0.08 && guard++ < 8) {
        const seq = this.seq();
        if (!seq.length) break;
        const item = S.arpPattern === 'random' ? seq[Math.floor(Math.random() * seq.length)] : seq[this.idx % seq.length];
        const v = AudioEngine.noteOn(item.midi, { when: this.next, bend: item.t.bend, tone: item.t.tone });
        v.release(this.next + stepDur * S.arpGate);
        item.t.voices.push(v);
        if (item.t.voices.length > 6) item.t.voices.shift();
        emit('arpstep', { t: item.t, when: this.next });
        this.next += stepDur; this.idx++;
      }
    }
  };

  /* ---------- drum pad: eight loop buttons ---------- */
  // Hits per bar for the buttons: the top row (slow, big) then the bottom row (fast, small).
  // Editable (settings -> Drum pad): each button's hits per bar lives in the store as drumRate0..7.
  const DRUM_TEMPLATES = { generic: [1, 2, 4, 8, 16, 32, 64, 128], mixed: [1, 8, 12, 16, 24, 32, 48, 64] };
  const DRUM_RATES = [1, 2, 4, 8, 16, 32, 64, 128];
  const syncRates = () => { for (let i = 0; i < 8; i++) DRUM_RATES[i] = Math.max(1, Math.round(Store.get('drumRate' + i)) || 1); };
  let applyingTemplate = false;
  syncRates();
  Store.on((k, v) => {
    if (k === 'drumTemplate' && DRUM_TEMPLATES[v]) {
      applyingTemplate = true;
      DRUM_TEMPLATES[v].forEach((r, i) => Store.set('drumRate' + i, r));
      applyingTemplate = false; syncRates();
    } else if (/^drumRate[0-7]$/.test(k)) {
      syncRates();
      if (!applyingTemplate && Store.get('drumTemplate') !== 'custom') Store.set('drumTemplate', 'custom');   // edited by hand
    }
  });
  const drum = { loops: new Map(), timer: 0, origin: null, holds: new Map(), slide: new Map(), temp: new Array(8).fill(0), tempTimer: 0 };   // loops: button -> {next, last, hits[]}
  // the bar the top bar is on: a full bar (drumBeats beats at the global BPM) times that bar's length (1, 1/2, 1/4, 1/8)
  const barFactor = () => { const b = Store.get('bars') || [1]; return b[Math.min(b.length - 1, Math.max(0, Store.get('barCur') | 0))] || 1; };
  // "one bar" for the drum loops: a full bar, or the shorter 1/2, 1/4, 1/8 bars (a track of 2, 4, 8 bars still counts hits per single bar)
  const barLen = () => Store.get('drumBeats') * 60 / Store.get('drumBpm') * Math.min(1, barFactor());
  // the whole track that loops and is recorded: 1/8 .. 8 bars
  const trackBeats = () => Store.get('drumBeats') * barFactor();
  const trackLen = () => trackBeats() * 60 / Store.get('drumBpm');
  let epoch = null;                                       // the clock the bar playhead runs on when no drum loop is running
  const clockOrigin = () => { if (drum.origin != null) return drum.origin; if (epoch == null && AudioEngine.ctx) epoch = AudioEngine.now(); return epoch == null ? 0 : epoch; };
  const barPhase = () => { const d = barLen(); return d > 0 ? ((((AudioEngine.now() - clockOrigin()) % d) + d) % d) / d : 0; };
  const drumInterval = b => barLen() / DRUM_RATES[b];

  function drumStart(b) {
    if (drum.loops.has(b)) return;
    const ctx = AudioEngine.init(), now = ctx.currentTime + 0.004;
    const first = !drum.loops.size;
    if (first) drum.origin = (window.Rec && Rec.gridOrigin(now)) || now;   // loops sit on the bar grid when the transport runs
    const iv = drumInterval(b);
    const L = { next: now, last: 0, hits: [] };
    drum.loops.set(b, L);
    drumHit(b, L, iv);                       // the first hit is immediate: the pad answers the finger at once
    if (Store.get('drumLock') && !first) {   // after that, hits sit on the shared beat grid
      const k = Math.ceil((now - drum.origin) / iv - 1e-6);
      L.next = drum.origin + k * iv;
      if (L.next - now < Math.min(0.02, iv * 0.5)) L.next += iv;
    } else L.next = now + iv;
    if (!drum.timer) { drum.timer = setInterval(drumTick, 20); }
  }
  function drumHit(b, L, iv) {
    const midi = padInfo(0).midi + (Store.get('drumPitch')[b] || 0) + (drum.temp[b] || 0);   // + the pitch slid onto this button (+ a flick when the pitch is locked)
    AudioEngine.noteOn(midi, { when: L.next, cut: iv * 0.98, iv, oneShot: true, vel: Math.max(0.4, 1 / Math.sqrt(drum.loops.size)) });   // quieter when many loops stack
    L.hits.push(L.next);
    if (L.hits.length > 16) L.hits.shift();
    L.next += iv;
    emit('drumhit', { b, when: L.hits[L.hits.length - 1] });
  }
  function drumTick() {
    const ctx = AudioEngine.ctx;
    if (!ctx) return;
    drum.loops.forEach((L, b) => {
      let guard = 0;
      while (L.next < ctx.currentTime + 0.09 && guard++ < 24) drumHit(b, L, drumInterval(b));
    });
  }
  function drumStop(b) {
    drum.loops.delete(b);
    if (!drum.loops.size) { clearInterval(drum.timer); drum.timer = 0; drum.origin = null; }
  }
  function stopDrums() { Array.from(drum.loops.keys()).forEach(drumStop); drum.holds.clear(); drum.slide.clear(); }
  // Finger down on a button: loop while held, or toggle when "Latch" is on.
  function drumDown(id, b, ny, H) {
    if (!drumPad() || b < 0 || b > 7) return;
    drum.holds.set(id, b);
    if (ny != null) drum.slide.set(id, { b, y0: ny, p0: Store.get('drumPitch')[b] || 0, H: H || 300, yl: ny, tl: performance.now(), v: 0 });
    if (Store.get('drumLatch')) { if (drum.loops.has(b)) drumStop(b); else drumStart(b); }
    else drumStart(b);
  }
  // Sliding up / down on a held button raises / lowers that button's pitch; it stays where you leave it.
  function drumMove(id, ny) {
    const s = drum.slide.get(id);
    if (!s) return;
    if (Store.get('padLock')) {                                    // locked: a fast flick bends the pitch for a moment, then it springs back
      const t = performance.now(), dt = Math.max(8, t - s.tl);
      const v = (s.yl - ny) / dt * 1000;                           // pad heights per second, up = positive
      s.v = s.v * 0.5 + v * 0.5; s.yl = ny; s.tl = t;
      drum.temp[s.b] = Math.max(-24, Math.min(24, s.v * 9));       // the faster the flick the bigger the bend, capped at two octaves
      if (!drum.tempTimer) drum.tempTimer = setInterval(drumSpring, 30);
      return;
    }
    let dy = (s.y0 - ny) * s.H;                                  // px, up = positive
    const dead = 4;
    dy = Math.abs(dy) < dead ? 0 : dy - Math.sign(dy) * dead;
    const st = Math.max(-36, Math.min(36, s.p0 + dy / (s.H * 0.16) * 12));   // 16% of the pad height = one octave; three octaves either way
    const arr = (Store.get('drumPitch') || []).slice();
    arr[s.b] = Math.round(st * 10) / 10;
    Store.set('drumPitch', arr);
  }
  // pull the flick bend back to nothing while the finger rests; it is zero as soon as the finger lifts
  function drumSpring() {
    let any = false;
    drum.slide.forEach(s => {
      if (performance.now() - s.tl > 40) { s.v *= 0.7; drum.temp[s.b] *= 0.7; if (Math.abs(drum.temp[s.b]) < 0.05) drum.temp[s.b] = 0; }
      if (drum.temp[s.b]) any = true;
    });
    if (!any) { clearInterval(drum.tempTimer); drum.tempTimer = 0; }
  }
  function drumUp(id) {
    const sl = drum.slide.get(id);
    if (sl) { drum.temp[sl.b] = 0; }                                // lifted: back to the pitch you left it at
    drum.slide.delete(id);
    const b = drum.holds.get(id);
    if (b == null) return;
    drum.holds.delete(id);
    if (!Store.get('drumLatch') && !Array.from(drum.holds.values()).includes(b)) drumStop(b);
  }
  // What each button looks like right now: is it looping, and when did it last hit
  function drumState() {
    const now = AudioEngine.now();
    return DRUM_RATES.map((rate, b) => {
      const L = drum.loops.get(b);
      const pitch = ((Store.get('drumPitch') || [])[b] || 0) + (drum.temp[b] || 0);
      if (!L) return { rate, on: false, last: 0, iv: drumInterval(b), pitch };
      while (L.hits.length && L.hits[0] <= now) L.last = L.hits.shift();
      return { rate, on: true, pitch, last: L.last, iv: drumInterval(b), phase: L.last ? (now - L.last) / drumInterval(b) : 0 };
    });
  }

  /* ---------- touches ---------- */
  function down(id, pad, o) {
    o = o || {};
    if (touches.has(id)) up(id);
    const info = padInfo(pad);
    if (!info.active) return null;
    const t = {
      id, pad, midi: info.midi, idx: info.i, seq: ++seq, muted: false, hue: info.hue, name: info.name,
      x: o.x, y: o.y, sx: o.x, sy: o.y, kb: !!o.kb,
      bend: o.bend || 0, tone: 0, voice: null, voices: [], t0: AudioEngine.now(), held: true
    };
    if (Store.get('arpOn')) Arp.add(t);
    else if (mode() === 'mono') monoDown(t, info);
    else { t.voice = AudioEngine.noteOn(info.midi, { bend: t.bend }); t.voices.push(t.voice); }
    touches.set(id, t);
    if (mode() === 'piano' && Store.get('pianoLimit') > 0) {
      const live = activeTouches();
      while (live.length > Store.get('pianoLimit')) { const old = live.shift(); old.muted = true; old.voice.release(); }
    }
    if (harmonyOn()) {
      // only the most recent `harmonyCount` fingers count: the oldest is dropped
      const live = activeTouches();
      while (live.length > Store.get('harmonyCount')) {
        const old = live.shift();
        old.muted = true;
        if (old.voice) old.voice.release();
      }
      refreshHarmony();
    }
    emit('down', t);
    return t;
  }

  function move(id, bend, tone, x, y) {
    const t = touches.get(id);
    if (!t) return;
    if (x != null) { t.x = x; t.y = y; }
    if (bend != null && bend !== t.bend) {
      t.bend = bend; t.voices.forEach(v => v.bend(bend));
      const lead = activeTouches()[0];
      if (lead === t) fills.forEach(f => f.voice.bend(bend));   // added notes follow the first finger's bend
    }
    if (tone != null && tone !== t.tone) { t.tone = tone; t.voices.forEach(v => v.tone(tone)); }
  }

  function up(id) {
    const t = touches.get(id);
    if (!t) return;
    touches.delete(id);
    t.held = false;
    if (mono.owner === t) monoUp(t);
    else if (t.voice) t.voice.release();
    Arp.remove(t);
    fading.push(t);
    if (harmonyOn() || fills.length) refreshHarmony();
    emit('up', t);
  }

  /* ---------- mono: one voice that glides between notes ---------- */
  function monoDown(t, info) {
    const S = Store.all(), now = AudioEngine.now();
    let v = mono.voice;
    const alive = v && !v.dead && !v.killed && v.level(now) > 0.02 && (v.released == null || now - v.released <= S.monoCatch);
    const fingerDown = !!(mono.owner && mono.owner.held);
    if (alive) {
      v.revive();                                              // a note still fading is caught and slid
      v.glide(info.midi, fingerDown && !S.monoLegato ? 0 : S.monoGlide);
      v.bend(t.bend);
    } else v = AudioEngine.noteOn(info.midi, { bend: t.bend });
    if (mono.owner && mono.owner !== t) { mono.owner.voice = null; mono.owner.voices = []; }
    fading.forEach(f => { if (f !== t && f.voices.indexOf(v) >= 0) { f.voice = null; f.voices = []; } });
    mono.voice = v; mono.owner = t;
    t.voice = v; t.voices = [v];
  }
  // The owner lifted: fall back to the newest finger still down (sliding back), else let the note go.
  function monoUp(t) {
    const v = mono.voice;
    const rest = Array.from(touches.values()).filter(x => x.held).sort((a, b) => b.seq - a.seq);
    if (rest.length && v && !v.dead && !v.killed) {
      const n = rest[0];
      v.glide(n.midi, Store.get('monoLegato') ? Store.get('monoGlide') : 0);
      v.bend(n.bend);
      t.voice = null; t.voices = [];
      n.voice = v; n.voices = [v]; mono.owner = n;
    } else {
      if (v) v.release();
      mono.owner = null;
    }
  }

  /* ---------- harmony ---------- */
  function harmonyOn() { return mode() === 'harmony'; }
  function activeTouches() {
    return Array.from(touches.values()).filter(t => !t.muted && t.voice).sort((a, b) => a.seq - b.seq);
  }
  function dropFill(f, fast) {
    f.voice.release(0, fast);
    fadingFills.push(f);
  }
  // Work out which extra notes complete the chord for the fingers now down, and
  // start / stop only the ones that changed, so held notes never re-trigger.
  function refreshHarmony() {
    const live = harmonyOn() ? activeTouches() : [];
    if (!live.length) { fills.forEach(f => dropFill(f)); fills = []; return; }
    const S = Store.all();
    const held = live.map(t => t.idx);
    const want = Harmony.complete(A, S.octShift, held, S.harmonyCount, S.harmonyStyle, fills.map(f => f.idx));
    const keep = [];
    fills.forEach(f => { if (want.indexOf(f.idx) >= 0) keep.push(f); else dropFill(f, 0.18); });
    const lead = live[0];
    want.forEach(i => {
      if (keep.some(f => f.idx === i)) return;
      const midi = Theory.ladderMidi(A, i, S.octShift);
      keep.push({ idx: i, midi, voice: AudioEngine.noteOn(midi, { vel: S.harmonyLevel, bend: lead.bend }) });
    });
    fills = keep;
  }
  // The added notes that sit on the page now showing (for the lights to glow).
  function fillVisuals() {
    const now = AudioEngine.now(), out = [], s0 = effStart();
    const add = (f, held) => {
      const pad = f.idx - s0;
      if (pad < 0 || pad >= N() || f.idx >= len()) return;
      const L = f.voice.level(now);
      if (!held && L < 0.004) return;
      out.push({ pad, level: L, held, hue: Theory.hueFor(Theory.degreeOf(A, f.idx), A.n) });
    };
    fills.forEach(f => add(f, true));
    for (let i = fadingFills.length - 1; i >= 0; i--) {
      if (!AudioEngine.ctx || fadingFills[i].voice.level(now) < 0.004) fadingFills.splice(i, 1);
      else add(fadingFills[i], false);
    }
    return out;
  }

  function level(t, now) {
    let L = 0;
    for (const v of t.voices) L = Math.max(L, v.level(now));
    return L;
  }

  // Everything the renderer needs this frame: held touches plus the tails of released ones.
  function visuals() {
    const now = AudioEngine.now();
    const out = [];
    touches.forEach(t => out.push({ t, level: level(t, now), held: true }));
    for (let i = fading.length - 1; i >= 0; i--) {
      const L = level(fading[i], now);
      if (L < 0.004 || !AudioEngine.ctx) fading.splice(i, 1);
      else out.push({ t: fading[i], level: L, held: false });
    }
    return out;
  }

  /* ---------- window shifting ---------- */
  function setStart(s) { start = s; emit('window'); }

  function shift(dir) {
    const s = clamp(start + dir * N(), 0, maxStart());   // whole pages: no note is ever shown twice
    if (s !== start) setStart(s);
  }
  function canShift(dir) { return dir > 0 ? effStart() < maxStart() : effStart() > 0; }
  function hold(dir, on) { momentary = on && canShift(dir) ? dir * N() : 0; emit('window'); }

  function reset() { start = 0; momentary = 0; emit('window'); }

  function rescale() {
    A = Theory.analyse(Store.get('scale'));
    start = Math.min(Math.floor(start / N()) * N(), maxStart());
    emit('window');
  }

  Store.on(k => {
    if (k === 'scale' || k === 'rangeOct' || k === 'octShift' || k === 'labels' || k === 'padCount') rescale();
    if (k === 'instrument') {                        // lights <-> drum pad: start from the bottom of the scale
      const d = drumPad();
      if (d !== wasDrum) { wasDrum = d; Play.releaseAll(); mono = { voice: null, owner: null }; start = 0; momentary = 0; emit('window'); emit('layout'); }
    }
    if (k === 'arpOn') emit('arp');
    if (k === 'mode') { Play.releaseAll(); mono = { voice: null, owner: null }; refreshHarmony(); emit('mode'); }
    if (k === 'harmonyCount' || k === 'harmonyStyle' || k === 'arpOn') {
      if (k === 'harmonyCount' && harmonyOn()) { const live = activeTouches(); while (live.length > Store.get('harmonyCount')) { const o = live.shift(); o.muted = true; if (o.voice) o.voice.release(); } }
      refreshHarmony();
    }
  });

  window.Play = {
    on(fn) { subs.push(fn); },
    down, move, up, visuals, fillVisuals, padInfo, previewInfo, windowPos,
    shift, hold, canShift, reset,
    drumDown, drumUp, drumMove, drumState, DRUM_RATES, barPhase, barLen, trackLen, trackBeats,
    get drumPad() { return drumPad(); },
    cycleMode() { Store.set('mode', MODES[(MODES.indexOf(Store.get('mode')) + 1) % MODES.length]); },
    get mode() { return mode(); },
    get analysis() { return A; },
    get start() { return effStart(); },
    get length() { return len(); },
    get count() { return N(); },
    get touches() { return touches; },
    get added() { return fills.map(f => f.idx); },
    get fingers() { return activeTouches().map(t => t.idx); },
    releaseAll() { Array.from(touches.keys()).forEach(up); stopDrums(); }
  };
})();
