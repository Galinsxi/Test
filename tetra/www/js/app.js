/* Tetra — boot + view switching. */
(function () {
  'use strict';
  window.TETRA_VERSION = '0.11.1';
  const $ = id => document.getElementById(id);
  let view = 'play';

  const App = {
    get view() { return view; },
    open(v) {
      if (view !== 'play') App.close(true);
      view = v;
      if (v === 'scale') { ScaleEditor.open(); $('scaleView').hidden = false; }
      if (v === 'settings') { Settings.open(); $('settingsView').hidden = false; }
      window.dispatchEvent(new Event('tetra-view'));
    },
    close(silent) {
      if (view === 'scale') { ScaleEditor.close(); $('scaleView').hidden = true; }
      if (view === 'settings') { Settings.close(); $('settingsView').hidden = true; }
      view = 'play';
      if (!silent) window.dispatchEvent(new Event('tetra-view'));
    }
  };
  window.App = App;

  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => App.close()));
  $('scaleChip').addEventListener('click', () => { Play.releaseAll(); App.open('scale'); });
  $('btnSettings').addEventListener('click', () => { Play.releaseAll(); App.open('settings'); });

  function syncArp() { $('arpBadge').hidden = !Store.get('arpOn'); }
  Store.on(k => { if (k === 'arpOn') syncArp(); });
  $('arpBadge').addEventListener('click', () => { Play.releaseAll(); App.open('settings'); Settings.open('arp'); });

  // Audio can only start after a user gesture on the phone; any first touch unlocks it.
  const unlock = () => { AudioEngine.resume(); window.removeEventListener('pointerdown', unlock, true); };
  window.addEventListener('pointerdown', unlock, true);

  // Android: back closes an open screen first, then leaves the app. Pause sound in the background.
  const capApp = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if (capApp) {
    capApp.addListener('backButton', () => { if (view !== 'play') App.close(); else capApp.exitApp(); });
    capApp.addListener('appStateChange', st => {
      if (st.isActive) { if (AudioEngine.ctx) AudioEngine.ctx.resume(); return; }
      Play.releaseAll(); AudioEngine.panic();
      if (AudioEngine.ctx) setTimeout(() => AudioEngine.ctx.suspend(), 700);
    });
  }

  // Pre-render the strings/piano for the notes the lights can play, so a touch never waits on it.
  let warmT = 0;
  function warm() {
    clearTimeout(warmT);
    warmT = setTimeout(() => {
      if (AudioEngine.byId(Store.get('instrument')).kind !== 'buffer') return;
      const cur = [], near = [];
      for (let i = 0; i < Play.count; i++) { const q = Play.padInfo(i); if (q.active) cur.push(q.midi); }
      [-1, 1].forEach(d => { for (let i = 0; i < Play.count; i++) { const q = Play.previewInfo(d, i); if (q.active) near.push(q.midi); } });
      AudioEngine.prewarm(cur); AudioEngine.prewarm(near);
    }, 60);
  }
  Play.on(t => { if (t === 'window') warm(); });
  Store.on(k => { if (k === 'instrument' || k === 'scale' || k === 'octShift' || k === 'padCount' || k === 'ip') warm(); });

  // Guitar and bass are recordings: load them when chosen, and show "loading" until they are ready.
  Store.on(k => { if (k === 'instrument') AudioEngine.preload(Store.get('instrument')); });
  AudioEngine.onReady = () => { if (window.Strip) Strip.update(); };

  function boot() {
    if (Store.get('instrument') === 'k808') Store.set('instrument', '808c');   // the old drum-pad 808 is now a played bass
    if (!AudioEngine.INSTRUMENTS.some(i => i.id === Store.get('instrument'))) {   // an instrument that no longer exists
      const I = AudioEngine.INSTRUMENTS[0];
      Store.patch(Object.assign({ instrument: I.id, tone: I.tone }, I.env));
    }
    AudioEngine.preload(Store.get('instrument'));
    if (Store.migrated) {   // older saves carry an envelope from the old instrument list
      const I = AudioEngine.byId(Store.get('instrument'));
      Store.patch(Object.assign({ tone: I.tone }, I.env));
    }
    warm();
    syncArp();
    Strip.build();
    Pads.start();
    if (window.Sim) Sim.start();
    if (window.TETRA_HOST && window.TETRA_HOST.kind === 'electron') AudioEngine.resume();
    // fonts may arrive after first layout — rebuild metrics once they do
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { Strip.build(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
