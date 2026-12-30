/* Tetra — the left-thumb strip: scale chip, position ladder, shift buttons. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const ladder = $('ladder');
  let dots = [], bracket = null;

  function buildLadder() {
    ladder.innerHTML = '';
    const A = Play.analysis, L = Play.length;
    dots = [];
    const h = ladder.offsetHeight || 220;
    const size = Math.max(3, Math.min(9, (h / L) * 0.62));
    bracket = document.createElement('div');
    bracket.className = 'bracket';
    ladder.appendChild(bracket);
    for (let i = 0; i < L; i++) {
      const d = document.createElement('i');
      const deg = Theory.degreeOf(A, i);
      const root = deg === 0;
      const s = root ? size * 1.35 : size;
      d.style.width = d.style.height = s + 'px';
      d.style.bottom = `calc(${(i / Math.max(1, L - 1)) * 100}% - ${s / 2}px)`;
      d.style.setProperty('--h', Theory.hueFor(deg, A.n));
      if (root) d.classList.add('root');
      ladder.appendChild(d);
      dots.push(d);
    }
    update();
  }

  const MODE_UI = {
    drum: { label: 'Drums', name: 'drum pad', icon: '<rect x="3.5" y="4.5" width="4.2" height="8" rx="1.2"/><rect x="9.9" y="4.5" width="4.2" height="8" rx="1.2"/><rect x="16.3" y="4.5" width="4.2" height="8" rx="1.2"/><rect x="3.5" y="15" width="3" height="4.5" rx="1"/><rect x="8.5" y="15" width="3" height="4.5" rx="1"/><rect x="13.5" y="15" width="3" height="4.5" rx="1"/><rect x="18.5" y="15" width="2" height="4.5" rx="1"/>' },
    harmony: { label: 'Harm', name: 'harmony', icon: '<circle cx="8" cy="17" r="2.6"/><circle cx="16" cy="12" r="2.6"/><circle cx="8" cy="7" r="2.6"/>' },
    mono: { label: 'Mono', name: 'mono glide', icon: '<circle cx="6" cy="17" r="2.6"/><circle cx="18" cy="7" r="2.6"/><path d="M8 15c5-1 6-5 8-6"/>' },
    piano: { label: 'Piano', name: 'independent notes', icon: '<rect x="3.5" y="5" width="4.2" height="14" rx="1.3"/><rect x="9.9" y="5" width="4.2" height="14" rx="1.3"/><rect x="16.3" y="5" width="4.2" height="14" rx="1.3"/>' }
  };

  function update() {
    const s = Play.start, L = Play.length;
    const n = Play.count;
    dots.forEach((d, i) => d.classList.toggle('on', i >= s && i < s + n));
    if (bracket) {
      const lo = s / Math.max(1, L - 1), hi = Math.min(L - 1, s + n - 1) / Math.max(1, L - 1);
      bracket.style.bottom = `calc(${lo * 100}% - 7px)`;
      bracket.style.height = `calc(${(hi - lo) * 100}% + 14px)`;
    }
    $('btnUp').classList.toggle('off', !Play.canShift(1));
    $('btnDown').classList.toggle('off', !Play.canShift(-1));
    const w = Play.windowPos();
    $('winNum').textContent = w.cur;
    $('winOf').textContent = '/' + w.total;
    const sc = Store.get('scale');
    const A = Play.analysis;
    const rootName = Theory.name(A.root, Store.get('labels'), Theory.prefersFlats(A));
    $('scRoot').textContent = rootName;
    $('scName').textContent = sc.name || Theory.matchPreset(A) || 'Custom';
    const m = Play.drumPad ? 'drum' : Store.get('mode'), ui = MODE_UI[m] || MODE_UI.piano;
    const hb = $('btnHarm');
    hb.classList.toggle('on', m === 'drum' || (m !== 'piano' && !Store.get('arpOn')));
    hb.dataset.mode = m;
    hb.querySelector('svg').innerHTML = ui.icon;
    hb.querySelector('span').textContent = ui.label;
    $('harmN').textContent = m === 'harmony' ? Store.get('harmonyCount') : '';
    hb.setAttribute('aria-label', 'Play mode: ' + ui.name);
    $('instLabel').textContent = AudioEngine.byId(Store.get('instrument')).name + (AudioEngine.isReady(Store.get('instrument')) ? '' : ' …');
  }

  // shift buttons fire on press (no click delay); in hold mode they latch only while down
  function wireShift(btn, dir) {
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      AudioEngine.resume();
      if (btn.classList.contains('off')) return;
      btn.classList.add('down');
      try { btn.setPointerCapture(e.pointerId); } catch (x) { /* noop */ }
      if (Store.get('shiftMode') === 'hold') Play.hold(dir, true); else Play.shift(dir);
    });
    const rel = () => {
      btn.classList.remove('down');
      if (Store.get('shiftMode') === 'hold') Play.hold(dir, false);
    };
    btn.addEventListener('pointerup', rel);
    btn.addEventListener('pointercancel', rel);
  }
  wireShift($('btnUp'), 1);
  wireShift($('btnDown'), -1);

  Play.on(t => { if (t === 'window') update(); });
  Store.on(k => { if (k === 'scale' || k === 'rangeOct' || k === 'labels' || k === 'padCount') buildLadder(); else if (k === 'instrument') { buildLadder(); update(); } else if (k === 'mode' || k === 'harmonyCount' || k === 'arpOn') update(); });
  window.addEventListener('resize', buildLadder);

  $('btnHarm').addEventListener('pointerdown', e => {
    e.preventDefault(); AudioEngine.resume();
    if (Play.drumPad) { Play.releaseAll(); App.open('settings'); Settings.open('mode'); } else Play.cycleMode();
  });
  // Zhoorm: tap cycles Normal -> On -> Mix
  const gbBtn = $('btnGb'), GB = { off: ['Zhoorm', ''], on: ['Zhoorm · on', 'on'], mix: ['Zhoorm · mix', 'mix'] };
  const gbShow = () => { const st = Store.get('gbState'); gbBtn.firstElementChild.textContent = GB[st][0]; gbBtn.className = GB[st][1]; };
  gbBtn.addEventListener('pointerdown', e => { e.preventDefault(); AudioEngine.resume(); Strip.cycleZhoorm(); });
  Store.on(k => { if (k === 'gbState') gbShow(); });
  gbShow();
  $('btnHarmSet').addEventListener('click', () => { Play.releaseAll(); App.open('settings'); Settings.open('mode'); });

  window.Strip = { build: buildLadder, update, cycleZhoorm() { const o = ['off', 'on', 'mix'], st = Store.get('gbState'); Store.set('gbState', o[(o.indexOf(st) + 1) % 3]); }, flash(dir) { const b = $(dir > 0 ? 'btnUp' : 'btnDown'); b.classList.add('down'); setTimeout(() => b.classList.remove('down'), 120); } };
})();
