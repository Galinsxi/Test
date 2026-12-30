/* Tetra — desktop keyboard control (for the Electron test bench; harmless on
   the phone). Uses physical key codes, so it works the same on Spanish,
   French or US layouts — the ; key is Ñ on a Spanish keyboard. */
(function () {
  'use strict';

  const PAD_KEYS = ['KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote', 'Backslash', 'Enter'];
  // drum pad: top row J K L ; = 1, 2, 4, 8 per bar, bottom row M , . / = 16, 32, 64, 128
  const DRUM_KEYS = ['KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'KeyM', 'Comma', 'Period', 'Slash'];
  const padOf = c => { const i = PAD_KEYS.indexOf(c); return i >= 0 && i < Play.count ? i : -1; };
  const PIANO = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16, Quote: 17 };
  let pianoOct = 4;
  const bendKeys = { up: false, down: false };
  let kbBend = 0, last = 0;

  function signal(code, down) { window.dispatchEvent(new CustomEvent('tetra-key', { detail: { code, down } })); }

  function onDown(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      if (e.code === 'Escape' || e.code === 'Enter') e.target.blur();
      return;
    }
    const view = App.view;
    const c = e.code;
    if (c === 'Tab' || c === 'Space') e.preventDefault();
    signal(c, true);
    AudioEngine.resume();

    if (view === 'settings') {
      if (c === 'Escape') App.close();
      else if (c === 'Tab' && !e.repeat) Settings.nextTab();
      return;
    }

    if (view === 'scale') {
      if (e.repeat) return;
      if (c === 'Escape') return App.close();
      if (c === 'Enter') return ScaleEditor.apply();
      if (c === 'Space') return ScaleEditor.toggleMode();
      if (c === 'ArrowLeft') return ScaleEditor.transpose(-1);
      if (c === 'ArrowRight') return ScaleEditor.transpose(1);
      if (c === 'KeyZ') { pianoOct = Math.max(3, pianoOct - 1); return; }
      if (c === 'KeyX') { pianoOct = Math.min(5, pianoOct + 1); return; }
      if (c in PIANO) ScaleEditor.press('k' + c, (pianoOct + 1) * 12 + PIANO[c], true);
      return;
    }

    // play view
    if (Play.drumPad && DRUM_KEYS.includes(c)) {
      e.preventDefault();
      if (!e.repeat) Play.drumDown('k' + c, DRUM_KEYS.indexOf(c));
      return;
    }
    if (padOf(c) >= 0) {
      e.preventDefault();
      if (e.repeat) return;
      Play.down('k' + c, padOf(c), { kb: true, bend: kbBend });
      return;
    }
    if (c === 'KeyW') { bendKeys.up = true; return; }
    if (c === 'KeyS') { bendKeys.down = true; return; }
    if (e.repeat) return;
    switch (c) {
      case 'KeyF': case 'Space':
        if (Store.get('shiftMode') === 'hold') Play.hold(1, true); else Play.shift(1);
        if (Play.canShift(1)) Strip.flash(1); break;
      case 'KeyD':
        if (Store.get('shiftMode') === 'hold') Play.hold(-1, true); else Play.shift(-1);
        if (Play.canShift(-1)) Strip.flash(-1); break;
      case 'KeyZ': Store.set('octShift', Math.max(-4, Store.get('octShift') - 1)); break;
      case 'KeyX': Store.set('octShift', Math.min(2, Store.get('octShift') + 1)); break;
      case 'KeyG': Play.releaseAll(); Store.set('arpOn', !Store.get('arpOn')); break;
      case 'KeyH': Play.cycleMode(); break;
      case 'KeyB': Strip.cycleZhoorm(); break;
      case 'KeyP': AudioEngine.resume(); Rec.toggle(); break;
      case 'KeyR': Store.set('recArm', !Store.get('recArm')); break;
      case 'Digit2': case 'Digit3': case 'Digit4': case 'Digit5': case 'Digit6': Store.set('harmonyCount', +c.slice(5)); break;
      case 'KeyQ': Play.releaseAll(); App.open('scale'); break;
      case 'Tab': Play.releaseAll(); App.open('settings'); break;
      case 'Escape': Play.releaseAll(); AudioEngine.panic(); Rec.stop(); break;
    }
  }

  function onUp(e) {
    const c = e.code;
    signal(c, false);
    if (App.view === 'scale') { if (c in PIANO) ScaleEditor.press('k' + c, 0, false); return; }
    if (DRUM_KEYS.includes(c)) Play.drumUp('k' + c);
    if (PAD_KEYS.includes(c)) { Play.up('k' + c); return; }
    if (c === 'KeyW') bendKeys.up = false;
    if (c === 'KeyS') bendKeys.down = false;
    if ((c === 'KeyF' || c === 'Space') && Store.get('shiftMode') === 'hold') Play.hold(1, false);
    if (c === 'KeyD' && Store.get('shiftMode') === 'hold') Play.hold(-1, false);
  }

  // W / S act like a whammy: glide up/down while held, spring back on release
  function tick(ts) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (ts - (last || ts)) / 1000); last = ts;
    const range = Store.get('bendRange');
    const target = (bendKeys.up ? range : 0) - (bendKeys.down ? range : 0);
    const speed = (target === 0 ? range / 0.22 : range / 0.30) * dt;
    const prev = kbBend;
    if (Math.abs(target - kbBend) <= speed) kbBend = target; else kbBend += Math.sign(target - kbBend) * speed;
    if (kbBend !== prev) Play.touches.forEach(t => { if (t.kb) Play.move(t.id, kbBend, null); });
  }

  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  window.addEventListener('blur', () => { Play.releaseAll(); bendKeys.up = bendKeys.down = false; });
  requestAnimationFrame(tick);

  window.Keys = { PAD_KEYS, DRUM_KEYS, get DRUM_HUES() { return DrumPad.HUES; }, get pianoOct() { return pianoOct; } };
})();
