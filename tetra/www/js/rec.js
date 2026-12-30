/* Tetra — bar recorder: play / record / overdub / keep-takes for notes, bass and drums.
   One bar loops. Every note you play while recording is stored as a fraction of the bar, so a
   recording follows the BPM and the bar length. A take remembers the sound it was recorded with. */
(function () {
  const KEY = 'tetra.takes.v1';
  let takes = {};                                    // barIndex -> [take]
  try { takes = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { takes = {}; }
  // 0.11.0 stored positions as a fraction of the bar: turn them into beats
  Object.keys(takes).forEach(k => takes[k].forEach(t => t.events.forEach(e => {
    if (e.b == null && e.t != null) {
      const f = ((Store.get('bars') || [1])[+k]) || 1, tb = Store.get('drumBeats') * f;
      e.b = e.t * tb; e.bd = (e.dur || 0.05) * tb; if (e.cutf) e.cb = e.cutf * tb; if (e.ivf) e.ib = e.ivf * tb;
    }
  })));
  let playing = false, startT = 0, schedFrom = 0, lastDur = 0, timer = 0, session = null, uid = Date.now();
  const subs = [];
  const emit = () => subs.forEach(f => { try { f(); } catch (e) { /* ui */ } });
  const barIdx = () => Store.get('barCur') | 0;
  const dur = () => Play.trackLen();                    // the loop is the whole track: 1/8 .. 8 bars
  const spb = () => 60 / Store.get('drumBpm');           // seconds per beat; takes are stored in beats so they follow the tempo and keep their place when the track length changes
  const list = (b) => takes[b == null ? barIdx() : b] || (takes[b == null ? barIdx() : b] = []);
  let saveT = 0;
  const save = () => {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      try {
        const out = {};
        Object.keys(takes).forEach(k => { out[k] = takes[k].map(t => Object.assign({}, t, { events: t.events.map(e => ({ b: e.b, bd: e.bd, midi: e.midi, vel: e.vel, cb: e.cb, ib: e.ib })) })); });
        localStorage.setItem(KEY, JSON.stringify(out));
      } catch (e) { /* storage full */ }
    }, 400);
  };
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const nowT = () => AudioEngine.now();

  function snapNow() {
    const S = Store.all();
    return { instrument: S.instrument, attack: S.attack, decay: S.decay, sustain: S.sustain, release: S.release, tone: S.tone, ip: S.ip };
  }
  function preloadAll() { Object.keys(takes).forEach(k => takes[k].forEach(t => AudioEngine.preload(t.snap.instrument))); }

  function start(at) {
    AudioEngine.resume();
    const t = at != null ? at : nowT() + 0.04;
    startT = t; schedFrom = Math.max(nowT(), t); lastDur = dur(); playing = true;
    preloadAll();
    if (!timer) timer = setInterval(tick, 25);
    emit();
  }
  function stop() {
    playing = false; session = null;
    clearInterval(timer); timer = 0;
    emit();
  }
  function toggle() { if (playing) stop(); else start(); }

  function phase() { if (!playing) return 0; const D = dur(); return D > 0 ? ((((nowT() - startT) % D) + D) % D) / D : 0; }
  // drum loops snap to the bar grid while the transport runs
  function gridOrigin(now) { if (!playing) return null; const U = Play.barLen(); return startT + Math.floor((now - startT) / U) * U; }   // drum loops line up with the bars

  function playEvent(take, e, tAbs, D) {
    const snap = take.snap, inst = AudioEngine.byId(snap.instrument);
    const o = { when: tAbs, vel: e.vel, snap, noRec: true };
    if (inst.kind === 'drum') {
      o.cut = Math.max(0.02, (e.cb || 0.1) * spb()); if (e.ib) o.iv = e.ib * spb(); o.oneShot = true;
      AudioEngine.noteOn(e.midi, o);
    } else {
      const v = AudioEngine.noteOn(e.midi, o);
      v.release(tAbs + Math.max(0.05, (e.bd || 0.25) * spb()));
    }
  }
  function tick() {
    if (!playing) return;
    const D = dur(), to = nowT() + 0.12, from = schedFrom;
    if (to <= from) return;
    const n0 = Math.floor((from - startT) / D), n1 = Math.floor((to - startT) / D);
    const tk = list(), sp = spb(), tb = Play.trackBeats();
    for (let n = n0; n <= n1; n++) {
      tk.forEach(take => {
        if (take.mute) return;
        take.events.forEach(e => {
          if (e.b >= tb - 1e-6) return;                        // beyond the current track length: kept, but silent until the track is long enough
          const tAbs = startT + n * D + e.b * sp;
          if (tAbs >= from && tAbs < to && e._skip !== n) playEvent(take, e, tAbs, D);
        });
      });
    }
    schedFrom = to;
  }

  /* ---------- recording ---------- */
  function takeFor(snap) {
    if (!session) {
      session = { map: {}, cleared: false };
      if (!Store.get('recOvr') && !Store.get('recKeep')) { takes[barIdx()] = []; session.cleared = true; }   // plain record replaces the bar
    }
    const id = snap.instrument;
    if (session.map[id]) return session.map[id];
    let t = null;
    if (Store.get('recOvr') && !Store.get('recKeep')) t = list().find(x => x.snap.instrument === id);       // overdub: merge into the take of this sound
    if (!t) {
      t = { id: 't' + (++uid), snap, name: AudioEngine.byId(id).name, mute: false, events: [] };
      list().push(t);
    }
    session.map[id] = t;
    return t;
  }
  AudioEngine.onNote = (v, midi, o) => {
    if (!Store.get('recArm') || window.__recBusy) return;
    const when = Math.max(o.when || 0, nowT());
    if (!playing) start(when);                                      // the first hit starts the loop; the bar is recorded from its beginning
    const D = dur();
    const take = takeFor(snapNow());
    const rel = (((when - startT) % D) + D) % D;
    const n = Math.floor((when - startT) / D);
    const inst = v.inst;
    const sp = spb();
    const e = { b: rel / sp, bd: null, midi, vel: o.vel == null ? 1 : o.vel, _skip: n };
    if (inst.kind === 'drum') { e.bd = 0.1; if (o.cut) e.cb = o.cut / sp; if (o.iv) e.ib = o.iv / sp; }
    take.events.push(e);
    if (inst.kind !== 'drum') {
      const orig = v.release.bind(v);
      v.release = function (w, fast) {
        if (e.bd == null) e.bd = Math.max(0.03, ((w || nowT()) - when) / sp);
        save(); emit();
        return orig(w, fast);
      };
    }
    save(); emit();
  };

  // a held note when the bar closes keeps its length up to the end of the bar
  function closeSession() { session = null; }

  /* ---------- editing takes ---------- */
  function remove(id) { const l = list(); const i = l.findIndex(t => t.id === id); if (i >= 0) { l.splice(i, 1); save(); emit(); } }
  function mute(id) { const t = list().find(x => x.id === id); if (t) { t.mute = !t.mute; save(); emit(); } }
  function clearBar() { takes[barIdx()] = []; save(); emit(); }
  function clearAll() { takes = {}; save(); emit(); }

  // keep the loop on the same musical spot when the tempo / bar length changes, restart when the bar changes
  let lastBar = barIdx();
  Store.on(k => {
    if (k === 'recArm' && !Store.get('recArm')) closeSession();
    if (k === 'barCur') { lastBar = barIdx(); closeSession(); if (playing) { startT = nowT() + 0.02; schedFrom = startT; lastDur = dur(); } emit(); }
    if (k === 'bars' && playing) { startT = nowT() + 0.02; schedFrom = startT; lastDur = dur(); emit(); }   // the track length changed: restart the loop
    if (k === 'drumBpm' || k === 'drumBeats') {
      if (playing) { const p = (((nowT() - startT) % lastDur) + lastDur) % lastDur / lastDur; lastDur = dur(); startT = nowT() - p * lastDur; schedFrom = nowT(); }
      emit();
    }
  });

  window.Rec = {
    get playing() { return playing; },
    trackBeats: () => Play.trackBeats(), play: start, stop, toggle, phase, gridOrigin, takes: list, remove, mute, clearBar, clearAll,
    on(f) { subs.push(f); }, now: nowT
  };
})();
