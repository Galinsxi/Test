/* Tetra — music theory helpers. No dependencies. */
(function () {
  'use strict';

  const LETTERS = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const SOLFEGE = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
  const LETTERS_B = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
  const SOLFEGE_B = ['Do', 'Re♭', 'Re', 'Mi♭', 'Mi', 'Fa', 'Sol♭', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];

  // Intervals in semitones from the root. Users can also build anything by hand.
  const PRESETS = [
    { id: 'major',      name: 'Major',            iv: [0, 2, 4, 5, 7, 9, 11] },
    { id: 'minor',      name: 'Minor',            iv: [0, 2, 3, 5, 7, 8, 10] },
    { id: 'pentmaj',    name: 'Pentatonic',       iv: [0, 2, 4, 7, 9] },
    { id: 'pentmin',    name: 'Minor penta',      iv: [0, 3, 5, 7, 10] },
    { id: 'blues',      name: 'Blues',            iv: [0, 3, 5, 6, 7, 10] },
    { id: 'dorian',     name: 'Dorian',           iv: [0, 2, 3, 5, 7, 9, 10] },
    { id: 'mixolydian', name: 'Mixolydian',       iv: [0, 2, 4, 5, 7, 9, 10] },
    { id: 'phrygdom',   name: 'Phrygian dom.',    iv: [0, 1, 4, 5, 7, 8, 10] },
    { id: 'harmmin',    name: 'Harmonic minor',   iv: [0, 2, 3, 5, 7, 8, 11] },
    { id: 'hirajoshi',  name: 'Hirajoshi',        iv: [0, 2, 3, 7, 8] },
    { id: 'whole',      name: 'Whole tone',       iv: [0, 2, 4, 6, 8, 10] },
    { id: 'chromatic',  name: 'Chromatic',        iv: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }
  ];

  function pc(m) { return ((m % 12) + 12) % 12; }

  function name(midi, mode, flats) {
    const set = mode === 'letters' ? (flats ? LETTERS_B : LETTERS) : (flats ? SOLFEGE_B : SOLFEGE);
    return set[pc(midi)];
  }
  // Minor-flavoured scales and flat keys read better with flats (Blues: Mi♭, not Re♯).
  function prefersFlats(a) {
    const r = pc(a.root);
    return [1, 3, 5, 8, 10].includes(r) || a.iv.includes(3) || (a.iv.includes(10) && !a.iv.includes(11));
  }
  function octave(midi) { return Math.floor(midi / 12) - 1; }   // MIDI 60 = C4
  function full(midi, mode, flats) { return name(midi, mode, flats) + octave(midi); }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  /* A scale is { name, notes:[midi, ...] } — the literal keys picked on the piano.
     The lowest key is the root and sets the starting octave; the set of
     intervals repeats every octave to form an endless "ladder". */
  function analyse(scale) {
    const notes = (scale.notes || []).slice().sort((a, b) => a - b);
    if (!notes.length) notes.push(60);
    const root = notes[0];
    const iv = Array.from(new Set(notes.map(n => pc(n - root)))).sort((a, b) => a - b);
    return { root, iv, n: iv.length };
  }

  function ladderMidi(a, i, octShift) {
    const o = Math.floor(i / a.n);
    const d = ((i % a.n) + a.n) % a.n;
    return a.root + (octShift || 0) * 12 + o * 12 + a.iv[d];
  }

  function degreeOf(a, i) { return ((i % a.n) + a.n) % a.n; }

  // Degree colours: the root is always warm amber, the rest walk round the wheel.
  function hueFor(degree, n) {
    return (32 + degree * (300 / Math.max(1, n))) % 360;
  }

  function matchPreset(a) {
    const key = a.iv.join(',');
    const p = PRESETS.find(p => p.iv.join(',') === key);
    return p ? p.name : null;
  }

  window.Theory = { LETTERS, SOLFEGE, PRESETS, pc, name, prefersFlats, octave, full, mtof, analyse, ladderMidi, degreeOf, hueFor, matchPreset };
})();
