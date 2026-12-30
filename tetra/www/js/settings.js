/* Tetra — settings: instruments, envelope, effects, arpeggiator, play options. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const sec = v => (v < 1 ? Math.round(v * 1000) + ' ms' : v.toFixed(2) + ' s');
  const pct = v => Math.round(v * 100) + '%';

  const SCHEMA = {
    sound: [
      { type: 'inst' },
      { type: 'slider', k: 'attack', label: 'Attack', min: 0.001, max: 2, exp: true, fmt: sec, drumHide: true },
      { type: 'slider', k: 'decay', label: 'Decay', min: 0.02, max: 5, exp: true, fmt: sec, drumHide: true },
      { type: 'slider', k: 'sustain', label: 'Sustain', min: 0, max: 1, fmt: pct, hint: '0 = note fades even while held', drumHide: true },
      { type: 'slider', k: 'release', label: 'Release', min: 0.02, max: 5, exp: true, fmt: sec, drumHide: true },
      { type: 'slider', k: 'tone', label: 'Tone', min: 0, max: 1, fmt: v => (v < 0.5 ? 'dark ' : 'bright ') + pct(v), drumHide: true },
      { type: 'slider', k: 'volume', label: 'Volume', min: 0, max: 1, fmt: pct }
    ],
    fx: [
      { type: 'slider', k: 'reverb', label: 'Reverb', min: 0, max: 1, fmt: pct },
      { type: 'slider', k: 'reverbSize', label: 'Room size', min: 0.4, max: 6, fmt: v => v.toFixed(1) + ' s' },
      { type: 'slider', k: 'delayMix', label: 'Delay', min: 0, max: 0.9, fmt: pct },
      { type: 'slider', k: 'delayTime', label: 'Delay time', min: 0.05, max: 1.2, exp: true, fmt: sec },
      { type: 'slider', k: 'delayFb', label: 'Repeats', min: 0, max: 0.85, fmt: pct },
      { type: 'slider', k: 'trip', label: 'Trip (ghost echoes)', min: 0, max: 1, fmt: pct, hint: 'Wobbling echoes, a sweeping filter and an octave-up shimmer' },
      { type: 'seg', k: 'gbState', label: 'Zhoorm', options: [['off', 'Normal'], ['on', 'On'], ['mix', 'Mix']] },
      { type: 'seg', k: 'gbMode', label: 'Zhoorm style', options: [['half', 'Half-time'], ['s8', 'Stutter 1/8'], ['s16', 'Stutter 1/16'], ['s32', 'Stutter 1/32']] },
      { type: 'slider', k: 'gbAmount', label: 'Zhoorm depth', min: 0, max: 1, fmt: pct, hint: 'Mix uses half of this, blending the effect with your normal sound' },
      { type: 'slider', k: 'vibDepth', label: 'Vibrato', min: 0, max: 100, step: 1, fmt: v => Math.round(v) + ' ct' },
      { type: 'slider', k: 'vibRate', label: 'Vibrato speed', min: 1, max: 10, fmt: v => v.toFixed(1) + ' Hz' },
      { type: 'slider', k: 'vibDelay', label: 'Vibrato onset', min: 0, max: 1.5, fmt: sec }
    ],
    arp: [
      { type: 'toggle', k: 'arpOn', label: 'Arpeggiator', hint: 'Hold lights to cycle through them' },
      { type: 'seg', k: 'arpPattern', label: 'Pattern', options: [['up', 'Up'], ['down', 'Down'], ['updown', 'Up-down'], ['random', 'Random'], ['order', 'As played']] },
      { type: 'seg', k: 'arpRate', label: 'Rate', options: [['1/4', '¼'], ['1/8', '⅛'], ['1/8T', '⅛T'], ['1/16', '1/16'], ['1/16T', '1/16T'], ['1/32', '1/32']] },
      { type: 'note', text: 'The arpeggiator, the drum pad loops and the Zhoorm stutter all follow the global BPM in the top bar.' },
      { type: 'seg', k: 'arpOct', label: 'Octaves', options: [[1, '1'], [2, '2'], [3, '3']] },
      { type: 'slider', k: 'arpGate', label: 'Gate', min: 0.1, max: 1, fmt: pct }
    ],
    mode: [],   // built from the active mode, see modeSchema()
    play: [
      { type: 'seg', k: 'labels', label: 'Note names', options: [['solfege', 'Do Re Mi'], ['letters', 'C D E']] },
      { type: 'slider', k: 'bendRange', label: 'Bend range', min: 1, max: 12, step: 1, fmt: v => Math.round(v) + ' st' },
      { type: 'seg', k: 'padCount', label: 'Notes per page', hint: 'Each ▲ shows that many brand-new notes', options: [[3, '3'], [4, '4'], [5, '5'], [6, '6'], [7, '7']] },
      { type: 'seg', k: 'shiftMode', label: 'Shift buttons', options: [['page', 'Tap to move'], ['hold', 'Hold to move']] },
      { type: 'seg', k: 'rangeOct', label: 'Range', options: [[1, '1 oct'], [2, '2 oct'], [3, '3 oct'], [4, '4 oct']] },
      { type: 'seg', k: 'octShift', label: 'Octave', options: [[-4, '−4'], [-3, '−3'], [-2, '−2'], [-1, '−1'], [0, '0'], [1, '+1'], [2, '+2']] },
      { type: 'toggle', k: 'arc', label: 'Fingertip arc', hint: 'Middle finger light sits highest' },
      { type: 'toggle', k: 'swipePage', label: 'Swipe across to change page', hint: 'Press an end light, drag to the opposite end, lift: the lights move one page' },
      { type: 'toggle', k: 'slideTone', label: 'Slide sideways = tone', hint: 'Off keeps the sound untouched while you swipe' },
      { type: 'reset' }
    ]
  };

  const ARP_NOTE = { type: 'toggle', k: 'arpOn', label: 'Arpeggiator is on', hint: 'The arpeggiator overrides every mode while it is on' };
  // Only the settings of the mode that is active are shown.
  function modeSchema() {
    if (Play.drumPad) return [
      { type: 'note', text: 'Drum pad: hold a button and the drum loops at that many hits per bar. Pick a template or set each of the eight buttons yourself below. The ▲ ▼ arrows pitch the drum up or down one note of your scale. Pick a different drum on the Sound tab.' },
      { type: 'seg', k: 'drumTemplate', label: 'Template', hint: 'Generic 1 2 4 8 16 32 64 128 · Mixed 1 8 12 16 24 32 48 64', options: [['generic', 'Generic'], ['mixed', 'Mixed'], ['custom', 'Custom']] },
      { type: 'slider', k: 'drumRate0', label: 'Button 1 · top row', min: 1, max: 128, step: 1, exp: true, fmt: v => Math.round(v) + ' per bar' },
      { type: 'slider', k: 'drumRate1', label: 'Button 2 · top row', min: 1, max: 128, step: 1, exp: true, fmt: v => Math.round(v) + ' per bar' },
      { type: 'slider', k: 'drumRate2', label: 'Button 3 · top row', min: 1, max: 128, step: 1, exp: true, fmt: v => Math.round(v) + ' per bar' },
      { type: 'slider', k: 'drumRate3', label: 'Button 4 · top row', min: 1, max: 128, step: 1, exp: true, fmt: v => Math.round(v) + ' per bar' },
      { type: 'slider', k: 'drumRate4', label: 'Button 5 · bottom row', min: 1, max: 128, step: 1, exp: true, fmt: v => Math.round(v) + ' per bar' },
      { type: 'slider', k: 'drumRate5', label: 'Button 6 · bottom row', min: 1, max: 128, step: 1, exp: true, fmt: v => Math.round(v) + ' per bar' },
      { type: 'slider', k: 'drumRate6', label: 'Button 7 · bottom row', min: 1, max: 128, step: 1, exp: true, fmt: v => Math.round(v) + ' per bar' },
      { type: 'slider', k: 'drumRate7', label: 'Button 8 · bottom row', min: 1, max: 128, step: 1, exp: true, fmt: v => Math.round(v) + ' per bar' },
      { type: 'slider', k: 'drumBpm', label: 'Tempo (global, also in the top bar)', min: 40, max: 240, step: 1, fmt: v => Math.round(v) + ' bpm' },
      { type: 'action', act: 'resetDrumPitch', label: 'Button pitches', hint: 'Slide up or down on a held button to change its pitch', button: 'Reset' },
      { type: 'action', act: 'resetBars', label: 'Bars', hint: 'Back to a single full bar (the recordings are cleared too)', button: 'Reset' },
      { type: 'seg', k: 'drumBeats', label: 'Beats per bar', hint: 'A bar lasts this many beats', options: [[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [7, '7']] },
      { type: 'toggle', k: 'drumLock', label: 'Lock to the beat', hint: 'The first hit answers your finger at once; after that every loop sits on one shared grid so the rhythms line up' },
      { type: 'toggle', k: 'drumLatch', label: 'Latch', hint: 'Tap a button to start its loop and tap again to stop it, instead of holding' }];
    const m = Store.get('mode');
    const head = { type: 'seg', k: 'mode', label: 'Play mode', hint: 'The button on the left strip cycles through these', options: [['harmony', 'Harmony'], ['mono', 'Mono glide'], ['piano', 'Piano']] };
    if (m === 'harmony') return [head,
      { type: 'seg', k: 'harmonyCount', label: 'Notes at a time', hint: 'Fingers choose notes, the rest are added from the scale. A new finger replaces an added note; once every note is a finger, the oldest finger is dropped.', options: [[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']] },
      { type: 'seg', k: 'harmonyStyle', label: 'Voicing', options: [['smart', 'Close (chords)'], ['open', 'Open (spread)']] },
      { type: 'slider', k: 'harmonyLevel', label: 'Added notes level', min: 0.2, max: 1, fmt: pct }, ARP_NOTE];
    if (m === 'mono') return [head,
      { type: 'slider', k: 'monoGlide', label: 'Glide time', min: 0.01, max: 1.5, exp: true, fmt: sec, hint: 'How long a slide from one note to the next takes' },
      { type: 'slider', k: 'monoCatch', label: 'Catch window', min: 0.1, max: 3, exp: true, fmt: sec, hint: 'Press a new light within this time after letting go (and before the note has died) and it slides from the old note' },
      { type: 'toggle', k: 'monoLegato', label: 'Slide between fingers', hint: 'One note at a time: a second finger slides to its note, and lifting it slides back to the finger still down. Off = it jumps.' }, ARP_NOTE];
    return [head,
      { type: 'seg', k: 'pianoLimit', label: 'Finger limit', hint: 'Every finger plays its own note. With a limit, the oldest finger is cut when a new one lands.', options: [[0, 'All'], [2, '2'], [3, '3'], [4, '4'], [5, '5']] }, ARP_NOTE];
  }
  const schemaFor = t => (t === 'mode' ? modeSchema() : SCHEMA[t]);

  let tab = 'sound';
  let instCat = null;

  function toSlider(c, v) {
    const f = c.exp ? Math.log(v / c.min) / Math.log(c.max / c.min) : (v - c.min) / (c.max - c.min);
    return Math.round(Math.max(0, Math.min(1, f)) * 1000);
  }
  function fromSlider(c, x) {
    const f = x / 1000;
    let v = c.exp ? c.min * Math.pow(c.max / c.min, f) : c.min + (c.max - c.min) * f;
    if (c.step) v = Math.round(v / c.step) * c.step;
    return v;
  }


  /* ---------- instrument editor (the cog): a 7-note piano and knobs ---------- */
  const COG = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  let editing = null;      // instrument id whose editor is open
  let edOct = 0;           // which stretch of the scale the 7 keys play
  const edVoices = new Map();
  const GROUPS = [['OSC', 'Oscillator'], ['PITCH', 'Pitch'], ['FILTER', 'Filter'], ['DRIVE', 'Waveshaper'], ['ENV', 'Envelope'], ['OUT', 'Output']];
  const UNITS = {
    pct: v => Math.round(v * 100) + '%',
    x: v => v.toFixed(2) + '×',
    st: v => (v > 0.05 ? '+' : '') + v.toFixed(1) + ' st',
    ms: v => (v < 1 ? Math.round(v * 1000) + ' ms' : v.toFixed(2) + ' s'),
    sec: v => (v < 1 ? Math.round(v * 1000) + ' ms' : v.toFixed(2) + ' s'),
    hz: v => (v >= 1000 ? (v / 1000).toFixed(1) + ' kHz' : Math.round(v) + ' Hz'),
    ratio: v => v.toFixed(1),
    bi: v => (v > 0.005 ? '+' : '') + Math.round(v * 100) + '%',
    oct: v => (Math.round(v) > 0 ? '+' : '') + Math.round(v)
  };
  const norm = (p, v) => Math.max(0, Math.min(1, p.exp ? Math.log(v / p.min) / Math.log(p.max / p.min) : (v - p.min) / (p.max - p.min)));
  const denorm = (p, n) => { const v = p.exp ? p.min * Math.pow(p.max / p.min, n) : p.min + (p.max - p.min) * n; return p.step ? Math.round(v / p.step) * p.step : v; };

  // everything the editor shows for one instrument: its own knobs plus the shared envelope / output ones
  function editorParams(inst) {
    const list = (inst.params || []).map(p => Object.assign({ src: 'ip' }, p));
    if (inst.kind !== 'drum') {
      const e = inst.env;
      list.push({ src: 'store', k: 'attack', label: 'Attack', min: 0.001, max: 2, exp: true, unit: 'sec', group: 'ENV', def: e.attack, type: 'knob' },
        { src: 'store', k: 'decay', label: 'Decay', min: 0.02, max: 5, exp: true, unit: 'sec', group: 'ENV', def: e.decay },
        { src: 'store', k: 'sustain', label: 'Sustain', min: 0, max: 1, unit: 'pct', group: 'ENV', def: e.sustain },
        { src: 'store', k: 'release', label: 'Release', min: 0.02, max: 5, exp: true, unit: 'sec', group: 'ENV', def: e.release });
      if (inst.kind !== 'bass808') list.push({ src: 'store', k: 'tone', label: 'Tone', min: 0, max: 1, unit: 'pct', group: 'OUT', def: inst.tone });
    }
    list.push({ src: 'store', k: 'volume', label: 'Volume', min: 0, max: 1, unit: 'pct', group: 'OUT', def: Store.DEFAULTS.volume });
    return list;
  }
  function pget(inst, p) {
    if (p.src === 'store') return Store.get(p.k);
    const o = (Store.get('ip') || {})[inst.id];
    return o && o[p.k] != null ? o[p.k] : p.def;
  }
  function pset(inst, p, v) {
    if (p.src === 'store') { Store.set(p.k, v); return; }
    const ip = Object.assign({}, Store.get('ip'));
    ip[inst.id] = Object.assign({}, ip[inst.id], { [p.k]: v });
    Store.set('ip', ip);
  }
  function knobSVG(n) {
    const C = 2 * Math.PI * 19, sweep = C * 0.75;
    return `<svg viewBox="0 0 54 54" width="46" height="46"><g transform="rotate(135 27 27)">
      <circle class="ktrack" cx="27" cy="27" r="19" fill="none" stroke-width="4" stroke-linecap="round" stroke-dasharray="${sweep} ${C}"/>
      <circle class="kval" cx="27" cy="27" r="19" fill="none" stroke-width="4" stroke-linecap="round" stroke-dasharray="${(sweep * n).toFixed(2)} ${C}"/></g>
      <circle class="kbody" cx="27" cy="27" r="13"/>
      <line class="kptr" x1="27" y1="27" x2="27" y2="17" stroke-width="2.4" stroke-linecap="round" transform="rotate(${(-135 + 270 * n).toFixed(1)} 27 27)"/></svg>`;
  }
  function renderEditor() {
    const inst = AudioEngine.byId(editing), S = Store.all(), A = Play.analysis;
    const params = editorParams(inst);
    const panels = GROUPS.map(([g, title]) => {
      const ps = params.filter(p => p.group === g);
      if (!ps.length) return '';
      return `<section class="ipanel"><h5>${title}</h5><div class="prow">` + ps.map(p => {
        const idx = params.indexOf(p), v = pget(inst, p);
        if (p.type === 'seg') return `<div class="iseg" data-pi="${idx}"><span class="kn">${p.label}</span><div>` +
          p.options.map(o => `<button data-v="${o[0]}" class="${v === o[0] ? 'on' : ''}">${o[1]}</button>`).join('') + '</div></div>';
        return `<div class="knob" data-pi="${idx}" title="${p.hint || p.label}">${knobSVG(norm(p, v))}<span class="kn">${p.label}</span><span class="kv">${UNITS[p.unit](v)}</span></div>`;
      }).join('') + '</div></section>';
    }).join('');
    const maxOct = Math.max(0, Math.floor((Play.length - 7) / A.n));
    edOct = Math.max(0, Math.min(maxOct, edOct));
    const keys = Array.from({ length: 7 }, (_, i) => {
      const li = Math.min(Play.length - 1, edOct * A.n + i);
      const hue = Theory.hueFor(Theory.degreeOf(A, li), A.n);
      return `<div class="ikey" data-li="${li}" style="--h:${hue}"></div>`;
    }).join('');
    $('tabBody').innerHTML = `<div class="ied">
      <div class="ied-head"><button class="ghost" data-ed-back>‹ Instruments</button><b>${inst.name}</b><small>${inst.desc}</small>
        <span class="sp"></span><button class="ghost" data-ed-oct="-1" ${edOct <= 0 ? 'disabled' : ''}>Oct −</button><button class="ghost" data-ed-oct="1" ${edOct >= maxOct ? 'disabled' : ''}>Oct +</button>
        <button class="ghost" data-ed-reset>Reset</button></div>
      <div class="ied-body">${panels}</div>
      <div class="ied-keys">${keys}</div></div>`;
    $('tabBody').classList.add('editing');
    document.querySelectorAll('#tabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === 'sound'));
  }
  function openEditor(id) {
    const I = AudioEngine.byId(id);
    if (Store.get('instrument') !== id) Store.patch(Object.assign({ instrument: I.id, tone: I.tone }, I.env));
    AudioEngine.preload(I.id);
    instCat = I.cat; editing = id; edOct = 0; render();
  }
  function closeEditor() { editing = null; edVoices.forEach(x => x.v.release()); edVoices.clear(); render(); }

  // knob dragging: drag up/down (like a hardware knob); double-tap resets
  let drag = null;
  function knobDown(e) {
    const el = e.target.closest('.knob');
    if (!el || !editing) return;
    const inst = AudioEngine.byId(editing), p = editorParams(inst)[+el.dataset.pi];
    drag = { el, p, inst, y: e.clientY, n: norm(p, pget(inst, p)), id: e.pointerId };
    el.setPointerCapture(e.pointerId); e.preventDefault();
  }
  function knobSet(d, n) {
    n = Math.max(0, Math.min(1, n));
    const v = denorm(d.p, n);
    if (d.p.step) n = norm(d.p, v);                      // stepped knobs snap to their notch
    pset(d.inst, d.p, v);
    d.el.innerHTML = knobSVG(n) + `<span class="kn">${d.p.label}</span><span class="kv">${UNITS[d.p.unit](v)}</span>`;
  }
  function knobMove(e) { if (drag && e.pointerId === drag.id) knobSet(drag, drag.n + (drag.y - e.clientY) / (e.shiftKey ? 600 : 170)); }
  function knobUp(e) { if (drag && e.pointerId === drag.id) drag = null; }

  function render() {
    const body = $('tabBody');
    body.classList.remove('editing');
    if (tab === 'sound' && editing) { renderEditor(); return; }
    const S = Store.all();
    const html = [];
    let grid = [];
    const flush = () => { if (grid.length) { html.push('<div class="grid">' + grid.join('') + '</div>'); grid = []; } };
    schemaFor(tab).forEach((c, idx) => {
      if (c.type === 'inst') {
        flush();
        const cur = AudioEngine.byId(S.instrument);
        const cat = instCat || cur.cat;
        html.push('<div class="seg cats">' + AudioEngine.CATS.map(k => `<button data-cat="${k}" class="${k === cat ? 'on' : ''}">${k}</button>`).join('') + '</div>');
        html.push('<div class="insts">' + AudioEngine.INSTRUMENTS.filter(i => i.cat === cat).map(i =>
          `<div class="icard ${S.instrument === i.id ? 'on' : ''}" data-inst="${i.id}" role="button" tabindex="0"><b>${i.name}</b><small>${i.desc}</small><button class="cog" data-cog="${i.id}" aria-label="Edit ${i.name}">${COG}</button></div>`).join('') + '</div>');
        if (cat === 'Drums' && cur.kind === 'drum') html.push('<p class="drumnote">Drums have their own sound shape and play on the drum pad: hold a button to loop the drum, and ▲ ▼ pitch it up or down one note of your scale.</p>');
      } else if (c.type === 'note') {
        flush();
        html.push('<p class="drumnote">' + c.text + '</p>');
      } else if (c.type === 'slider') {
        const cur = AudioEngine.byId(S.instrument);
        if (c.drumHide && cur.kind === 'drum' && !(c.drumHide === 'oneshot' && cur.hold)) return;
        grid.push(`<label class="ctl"><span class="lbl">${c.label}<em data-val="${c.k}">${c.fmt(S[c.k])}</em></span>
          <input type="range" min="0" max="1000" value="${toSlider(c, S[c.k])}" data-k="${c.k}" data-i="${idx}">
          ${c.hint ? `<small>${c.hint}</small>` : ''}</label>`);
      } else if (c.type === 'seg') {
        flush();
        html.push(`<div class="ctl row"><span class="lbl">${c.label}${c.hint ? `<small>${c.hint}</small>` : ''}</span><div class="seg" data-k="${c.k}">` +
          c.options.map(o => `<button data-v='${JSON.stringify(o[0])}' class="${S[c.k] === o[0] ? 'on' : ''}">${o[1]}</button>`).join('') + '</div></div>');
      } else if (c.type === 'toggle') {
        flush();
        html.push(`<div class="ctl row"><span class="lbl">${c.label}${c.hint ? `<small>${c.hint}</small>` : ''}</span>
          <button class="switch ${S[c.k] ? 'on' : ''}" data-toggle="${c.k}"><i></i></button></div>`);
      } else if (c.type === 'action') {
        flush();
        html.push(`<div class="ctl row"><span class="lbl">${c.label}${c.hint ? `<small>${c.hint}</small>` : ''}</span><button class="ghost" data-act="${c.act}">${c.button}</button></div>`);
      } else if (c.type === 'reset') {
        flush();
        html.push('<div class="ctl row"><span class="lbl">Reset sound & play settings<small>Your scales are kept</small></span><button class="ghost" data-reset>Reset</button></div>');
      }
    });
    flush();
    html.push('<div class="ver">Tetra ' + (window.TETRA_VERSION || '') + (tab === 'sound' ? ' · guitar and bass samples: FluidR3 GM soundfont, Frank Wen, CC BY 3.0' : '') + '</div>');
    body.innerHTML = html.join('');
    document.querySelectorAll('#tabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  }

  const body = $('tabBody');
  body.addEventListener('input', e => {
    const el = e.target;
    if (el.type !== 'range') return;
    const c = schemaFor(tab)[+el.dataset.i];
    const v = fromSlider(c, +el.value);
    Store.set(c.k, v);
    const lab = body.querySelector(`[data-val="${c.k}"]`);
    if (lab) lab.textContent = c.fmt(v);
  });
  body.addEventListener('pointerdown', e => {
    const key = e.target.closest('.ikey');
    if (key && editing) {                       // the 7-note piano: hold = sustain, lift = release
      e.preventDefault(); AudioEngine.resume();
      try { key.setPointerCapture(e.pointerId); } catch (x) { /* noop */ }
      const midi = Theory.ladderMidi(Play.analysis, +key.dataset.li, Store.get('octShift'));
      edVoices.set(e.pointerId, { v: AudioEngine.noteOn(midi, {}), el: key });
      key.classList.add('on'); return;
    }
    knobDown(e);
  });
  body.addEventListener('pointermove', knobMove);
  const keyUp = e => {
    const k = edVoices.get(e.pointerId);
    if (k) { k.v.release(); k.el.classList.remove('on'); edVoices.delete(e.pointerId); }
    knobUp(e);
  };
  body.addEventListener('pointerup', keyUp);
  body.addEventListener('pointercancel', keyUp);
  body.addEventListener('dblclick', e => {
    const el = e.target.closest('.knob');
    if (!el || !editing) return;
    const inst = AudioEngine.byId(editing), p = editorParams(inst)[+el.dataset.pi];
    knobSet({ el, p, inst }, norm(p, p.def));
  });
  body.addEventListener('wheel', e => {
    const el = e.target.closest('.knob');
    if (!el || !editing) return;
    e.preventDefault();
    const inst = AudioEngine.byId(editing), p = editorParams(inst)[+el.dataset.pi];
    knobSet({ el, p, inst }, norm(p, pget(inst, p)) - Math.sign(e.deltaY) * 0.03);
  }, { passive: false });
  body.addEventListener('click', e => {
    if (editing) {
      if (e.target.closest('[data-ed-back]')) { closeEditor(); return; }
      const oc = e.target.closest('[data-ed-oct]');
      if (oc) { edOct += +oc.dataset.edOct; render(); return; }
      if (e.target.closest('[data-ed-reset]')) {
        const I = AudioEngine.byId(editing), ip = Object.assign({}, Store.get('ip')); delete ip[I.id];
        Store.set('ip', ip); if (I.kind !== 'drum') Store.patch(Object.assign({ tone: I.tone }, I.env)); render(); return;
      }
      const sg = e.target.closest('.iseg button');
      if (sg) {
        const I = AudioEngine.byId(editing), p = editorParams(I)[+sg.closest('.iseg').dataset.pi];
        pset(I, p, sg.dataset.v); render(); return;
      }
      return;
    }
    const cog = e.target.closest('[data-cog]');
    if (cog) { e.stopPropagation(); openEditor(cog.dataset.cog); return; }
    const catBtn = e.target.closest('[data-cat]');
    if (catBtn) { instCat = catBtn.dataset.cat; render(); return; }
    const inst = e.target.closest('[data-inst]');
    if (inst) {
      const I = AudioEngine.byId(inst.dataset.inst);
      Store.patch(Object.assign({ instrument: I.id, tone: I.tone }, I.env));
      instCat = I.cat;
      render();
      AudioEngine.preload(I.id).then(() => {
        const m = Play.padInfo(0).midi;
        AudioEngine.blip(m, 0.4); setTimeout(() => AudioEngine.blip(Play.padInfo(2).midi, 0.4), 140);
      });
      return;
    }
    const segBtn = e.target.closest('.seg[data-k] button');
    if (segBtn) {
      const k = segBtn.parentNode.dataset.k;
      Store.set(k, JSON.parse(segBtn.dataset.v));
      render(); return;
    }
    const act = e.target.closest('[data-act]');
    if (act) {
      if (act.dataset.act === 'resetDrumPitch') Store.set('drumPitch', [0, 0, 0, 0, 0, 0, 0, 0]);
      if (act.dataset.act === 'resetBars') { Store.patch({ bars: [1], barCur: 0 }); Rec.clearAll(); }
      return;
    }
    const tg = e.target.closest('[data-toggle]');
    if (tg) { Store.set(tg.dataset.toggle, !Store.get(tg.dataset.toggle)); render(); return; }
    if (e.target.closest('[data-reset]')) { Store.reset(); render(); }
  });
  document.querySelectorAll('#tabs [data-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; if (editing) closeEditor(); else render(); }));

  window.Settings = {
    open(t) { if (t) tab = t; instCat = null; editing = null; render(); },
    close() {},
    nextTab() { const ks = Object.keys(SCHEMA); tab = ks[(ks.indexOf(tab) + 1) % ks.length]; render(); }
  };
})();
