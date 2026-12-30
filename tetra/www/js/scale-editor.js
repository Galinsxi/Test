/* Tetra — scale editor. An open piano you can play; flip to Select to pick the
   notes that make up the scale. Lowest selected key = root + starting octave. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const LO = 48, HI = 83;                         // C3 .. B5
  const BLACK = new Set([1, 3, 6, 8, 10]);
  let draft = null, mode = 'select', nameTouched = false;
  const keyEls = new Map();
  const playing = new Map();                       // pointer/key id -> {midi, voice}

  function buildPiano() {
    const piano = $('piano');
    piano.innerHTML = '';
    const whites = [];
    for (let m = LO; m <= HI; m++) if (!BLACK.has(Theory.pc(m))) whites.push(m);
    const ww = 100 / whites.length;
    whites.forEach((m, i) => {
      const k = document.createElement('div');
      k.className = 'key white'; k.dataset.midi = m;
      k.style.left = (i * ww) + '%'; k.style.width = ww + '%';
      k.innerHTML = '<b></b><span></span>';
      piano.appendChild(k); keyEls.set(m, k);
    });
    for (let m = LO; m <= HI; m++) {
      if (!BLACK.has(Theory.pc(m))) continue;
      const leftWhite = whites.indexOf(m - 1);
      const k = document.createElement('div');
      k.className = 'key black'; k.dataset.midi = m;
      k.style.left = ((leftWhite + 1) * ww - ww * 0.31) + '%'; k.style.width = (ww * 0.62) + '%';
      k.innerHTML = '<b></b><span></span>';
      piano.appendChild(k); keyEls.set(m, k);
    }
  }

  function render() {
    const A = Theory.analyse(draft);
    const set = new Set(draft.notes.map(Theory.pc));   // pitch classes: a pick lights up in every octave
    const lbl = Store.get('labels');
    const fl = Theory.prefersFlats(A);
    keyEls.forEach((el, m) => {
      const on = set.has(Theory.pc(m));
      el.classList.toggle('sel', on);
      el.classList.toggle('echo', false);
      el.classList.toggle('root', on && Theory.pc(m) === Theory.pc(A.root));
      const deg = A.iv.indexOf(Theory.pc(m - A.root));
      el.style.setProperty('--h', deg >= 0 ? Theory.hueFor(deg, A.n) : 0);
      el.querySelector('span').textContent = (Theory.pc(m) === 0 || on) ? Theory.name(m, lbl, fl) + (Theory.pc(m) === 0 ? Theory.octave(m) : '') : '';
    });
    $('scaleNameInput').value = draft.name;
    document.querySelectorAll('#pianoMode button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode));
    $('scaleView').classList.toggle('selecting', mode === 'select');

    const chips = A.iv.map((iv, d) => `<i style="--h:${Theory.hueFor(d, A.n)}">${Theory.name(A.root + iv, lbl, fl)}</i>`).join('');
    $('scaleInfo').innerHTML = draft.notes.length
      ? `<span>${A.n} notes · starts on ${Theory.full(A.root, lbl, fl)}</span><span class="degs">${chips}</span>`
      : '<span>Tap keys to add notes to the scale</span>';

    document.querySelectorAll('#presetRow button[data-iv]').forEach(b => b.classList.toggle('on', b.dataset.iv === A.iv.join(',') && draft.notes.length));
  }

  function buildPresets() {
    const row = $('presetRow');
    const mine = Store.get('myScales') || [];
    row.innerHTML = Theory.PRESETS.map(p => `<button data-iv="${p.iv.join(',')}" data-name="${p.name}">${p.name}<small>${p.iv.length}</small></button>`).join('') +
      (mine.length ? '<span class="sep">Mine</span>' : '') +
      mine.map((s, i) => `<button data-mine="${i}" class="mine">${escapeHtml(s.name)}<small>${s.notes.length}</small><em data-del="${i}">×</em></button>`).join('');
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function autoName() {
    if (nameTouched) return;
    draft.name = Theory.matchPreset(Theory.analyse(draft)) || 'Custom';
  }

  function toggle(m) {
    // Picking a key picks that note in every octave. The first pick is the root;
    // the rest are stored in one octave above it and the engine repeats them.
    const pcs = new Set(draft.notes.map(Theory.pc));
    const q = Theory.pc(m);
    if (pcs.has(q)) draft.notes = draft.notes.filter(n => Theory.pc(n) !== q);
    else {
      if (!draft.notes.length) draft.notes = [m];
      else { const r = draft.notes[0]; draft.notes.push(r + ((q - Theory.pc(r) + 12) % 12)); }
      AudioEngine.blip(m, 0.3);
    }
    draft.notes.sort((a, b) => a - b);
    autoName(); render();
  }

  function startNote(id, m) {
    stopNote(id);
    const v = AudioEngine.noteOn(m, {});
    playing.set(id, { midi: m, voice: v });
    const el = keyEls.get(m); if (el) el.classList.add('down');
  }
  function stopNote(id) {
    const p = playing.get(id);
    if (!p) return;
    p.voice.release();
    playing.delete(id);
    const still = Array.from(playing.values()).some(q => q.midi === p.midi);
    const el = keyEls.get(p.midi); if (el && !still) el.classList.remove('down');
  }

  // ---- piano input ----
  const piano = $('piano');
  const keyAt = (x, y) => { const el = document.elementFromPoint(x, y); const k = el && el.closest && el.closest('[data-midi]'); return k ? +k.dataset.midi : null; };
  piano.addEventListener('pointerdown', e => {
    e.preventDefault();
    AudioEngine.resume();
    const k = e.target.closest('[data-midi]'); if (!k) return;
    const m = +k.dataset.midi;
    try { piano.setPointerCapture(e.pointerId); } catch (x) { /* noop */ }
    if (mode === 'select') toggle(m); else startNote('p' + e.pointerId, m);
  });
  piano.addEventListener('pointermove', e => {
    if (mode !== 'play') return;
    const p = playing.get('p' + e.pointerId); if (!p) return;
    const m = keyAt(e.clientX, e.clientY);
    if (m != null && m !== p.midi) startNote('p' + e.pointerId, m);
  });
  const up = e => stopNote('p' + e.pointerId);
  piano.addEventListener('pointerup', up);
  piano.addEventListener('pointercancel', up);

  // ---- header ----
  document.querySelectorAll('#pianoMode button').forEach(b => b.addEventListener('click', () => { mode = b.dataset.mode; render(); }));
  $('scaleNameInput').addEventListener('input', e => { draft.name = e.target.value; nameTouched = true; });
  function transpose(d) {
    if (!draft.notes.length) return;
    let notes = draft.notes.map(n => n + d);
    if (notes[0] < LO) notes = notes.map(n => n + 12);
    if (notes[notes.length - 1] > HI) notes = notes.map(n => n - 12);
    draft.notes = notes;
    AudioEngine.blip(notes[0], 0.25);
    render();
  }
  $('trDown').addEventListener('click', () => transpose(-1));
  $('trUp').addEventListener('click', () => transpose(1));

  $('presetRow').addEventListener('click', e => {
    const del = e.target.closest('[data-del]');
    if (del) {
      const mine = (Store.get('myScales') || []).slice();
      mine.splice(+del.dataset.del, 1);
      Store.set('myScales', mine); buildPresets(); render();
      return;
    }
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.iv) {
      const root = draft.notes.length ? Math.min.apply(null, draft.notes) : 60;
      draft.notes = b.dataset.iv.split(',').map(Number).map(iv => root + iv).filter(n => n <= HI);
      draft.name = b.dataset.name; nameTouched = false;
    } else if (b.dataset.mine != null) {
      const s = Store.get('myScales')[+b.dataset.mine];
      draft = { name: s.name, notes: s.notes.slice() }; nameTouched = true;
    }
    // play it up once so you hear what you picked
    const A = Theory.analyse(draft);
    for (let i = 0; i <= A.n; i++) {
      const m = Theory.ladderMidi(A, i, 0);
      setTimeout(() => AudioEngine.blip(m, 0.16), i * 90);
    }
    render();
  });

  $('saveScale').addEventListener('click', () => {
    if (!draft.notes.length) return;
    const mine = (Store.get('myScales') || []).filter(s => s.name !== draft.name);
    mine.push({ name: draft.name || 'My scale', notes: draft.notes.slice() });
    Store.set('myScales', mine);
    buildPresets(); render();
    const b = $('saveScale'); b.textContent = 'Saved'; setTimeout(() => { b.textContent = 'Save'; }, 900);
  });
  $('useScale').addEventListener('click', apply);

  function apply() {
    if (!draft.notes.length) return;
    Store.set('scale', { name: draft.name || 'Custom', notes: draft.notes.slice() });
    Play.reset();
    App.close();
  }

  window.ScaleEditor = {
    open() {
      const s = Store.get('scale');
      draft = { name: s.name, notes: s.notes.slice() };
      nameTouched = !Theory.PRESETS.some(p => p.name === s.name) && s.name !== 'Custom';
      mode = 'select';
      if (!keyEls.size) buildPiano();
      buildPresets(); render();
    },
    close() { Array.from(playing.keys()).forEach(stopNote); },
    apply,
    toggleMode() { mode = mode === 'select' ? 'play' : 'select'; render(); },
    transpose,
    // desktop keyboard: id is the key code
    press(id, m, on) {
      if (m < LO || m > HI) return;
      if (on) { if (mode === 'select') toggle(m); else startNote(id, m); }
      else stopNote(id);
    },
    get mode() { return mode; }
  };
})();
