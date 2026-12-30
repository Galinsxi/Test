/* Tetra — phone simulator harness. Active only in Electron or with ?sim in the
   URL. Puts the app in a landscape phone frame at real CSS-pixel size, scales it
   to fit the window, and shows a live keyboard legend underneath. */
(function () {
  'use strict';
  const q = new URLSearchParams(location.search);
  const on = q.has('sim') || !!window.TETRA_HOST;
  window.TETRA_SIM = on;
  if (!on) return;

  const DEVICES = [
    { id: 'pixel', name: 'Pixel 7/8 · 915×412', w: 915, h: 412 },
    { id: 'galaxy', name: 'Galaxy S23 · 780×360', w: 780, h: 360 },
    { id: 'big', name: 'Galaxy Ultra · 915×412 (tall)', w: 932, h: 430 },
    { id: 'small', name: 'Compact · 732×360', w: 732, h: 360 }
  ];
  let dev = DEVICES.find(d => d.id === (localStorage.getItem('tetra.sim.device') || 'pixel')) || DEVICES[0];

  document.body.classList.add('sim');
  const stage = document.getElementById('stage');
  const device = document.getElementById('device');
  const legend = document.getElementById('legend');
  legend.hidden = false;

  const cap = (code, k, label, cls) => `<div class="cap ${cls || ''}" data-code="${code}"><kbd>${k}</kbd><span>${label}</span></div>`;

  function legendHTML(view) {
    if (view === 'scale') {
      return `<div class="hand"><h4>Piano</h4><div class="caps">
        ${cap('KeyA', 'A', 'C')}${cap('KeyW', 'W', 'C♯')}${cap('KeyS', 'S', 'D')}${cap('KeyE', 'E', 'D♯')}${cap('KeyD', 'D', 'E')}${cap('KeyF', 'F', 'F')}${cap('KeyT', 'T', 'F♯')}${cap('KeyG', 'G', 'G')}${cap('KeyY', 'Y', 'G♯')}${cap('KeyH', 'H', 'A')}${cap('KeyU', 'U', 'A♯')}${cap('KeyJ', 'J', 'B')}${cap('KeyK', 'K', 'C')}
        </div></div><div class="hand"><h4>Editor</h4><div class="caps">
        ${cap('Space', 'Space', 'play / select')}${cap('ArrowLeft', '←', 'key −')}${cap('ArrowRight', '→', 'key +')}${cap('KeyZ', 'Z', 'oct −')}${cap('KeyX', 'X', 'oct +')}${cap('Enter', '↵', 'use scale')}${cap('Escape', 'Esc', 'back')}
        </div></div>`;
    }
    if (view === 'settings') {
      return `<div class="hand"><h4>Settings</h4><div class="caps">${cap('Tab', 'Tab', 'next tab')}${cap('Escape', 'Esc', 'back to play')}</div><p class="note">Use the mouse for sliders and buttons.</p></div>`;
    }
    if (Play.drumPad) {
      const dk = [['J', 'KeyJ'], ['K', 'KeyK'], ['L', 'KeyL'], [';', 'Semicolon'], ['M', 'KeyM'], [',', 'Comma'], ['.', 'Period'], ['/', 'Slash']].map((k, i) => k.concat(Play.DRUM_RATES[i]));
      return `<div class="hand left"><h4>Left hand · thumb</h4><div class="caps">
        ${cap('KeyD', 'D', '▼ pitch')}${cap('KeyF', 'F', '▲ pitch', 'big')}${cap('KeyZ', 'Z', 'oct −')}${cap('KeyX', 'X', 'oct +')}
      </div></div>
      <div class="hand right"><h4>Right hand · drum pad (hits per bar)</h4><div class="caps">
        ${dk.map((k, i) => `<div class="cap pad" data-code="${k[1]}" style="--h:${Keys.DRUM_HUES[i]}"><kbd>${k[0]}</kbd><span>${k[2]}</span></div>`).join('')}
      </div></div>
      <div class="hand misc"><h4>Other</h4><div class="caps">
        ${cap('KeyQ', 'Q', 'scales')}${cap('Tab', 'Tab', 'settings')}${cap('Escape', 'Esc', 'silence')}
      </div></div>`;
    }
    const fingers = ['index', 'middle', 'ring', 'pinky', 'extra', 'extra', 'extra'];
    const keyTxt = ['J', 'K', 'L', ';', "'", '\\', '↵'];
    const names = Array.from({ length: Play.count }, (_, i) => ({ n: fingers[i], h: Play.padInfo(i).hue, on: Play.padInfo(i).active }));
    return `<div class="hand left"><h4>Left hand · thumb</h4><div class="caps">
        ${cap('KeyD', 'D', '▼ shift')}${cap('KeyF', 'F', '▲ shift', 'big')}
        ${cap('KeyW', 'W', 'bend ↑')}${cap('KeyS', 'S', 'bend ↓')}${cap('KeyZ', 'Z', 'oct −')}${cap('KeyX', 'X', 'oct +')}${cap('KeyG', 'G', 'arp')}${cap('KeyH', 'H', 'mode')}${cap('Digit3', '2-6', 'notes')}
      </div></div>
      <div class="hand right"><h4>Right hand · lights</h4><div class="caps">
        ${names.map((p, i) => `<div class="cap pad" data-code="${Keys.PAD_KEYS[i]}" style="--h:${p.h};${p.on ? '' : 'opacity:.25'}"><kbd>${keyTxt[i]}</kbd><span>${p.n}</span></div>`).join('')}
      </div></div>
      <div class="hand misc"><h4>Other</h4><div class="caps">
        ${cap('KeyQ', 'Q', 'scales')}${cap('Tab', 'Tab', 'settings')}${cap('Escape', 'Esc', 'silence')}
      </div></div>`;
  }

  function renderLegend() {
    legend.innerHTML = `<div class="hands">${legendHTML(window.App ? App.view : 'play')}</div>
      <div class="simbar"><select id="simDevice">${DEVICES.map(d => `<option value="${d.id}" ${d.id === dev.id ? 'selected' : ''}>${d.name}</option>`).join('')}</select>
      <span>${(window.App ? App.view : 'play') === 'play' ? 'Mouse on a light = one finger: drag up/down to bend, sideways for tone · ; is Ñ on Spanish keyboards · ' : ''}F12 dev tools · Ctrl+R reload · F11 full screen</span></div>`;
    document.getElementById('simDevice').addEventListener('change', e => {
      dev = DEVICES.find(d => d.id === e.target.value) || DEVICES[0];
      try { localStorage.setItem('tetra.sim.device', dev.id); } catch (x) { /* noop */ }
      fit(); setTimeout(() => window.dispatchEvent(new Event('resize')), 30);
    });
    relight();
  }

  function fit() {
    document.documentElement.style.setProperty('--sw', dev.w + 'px');
    document.documentElement.style.setProperty('--sh', dev.h + 'px');
    const frameW = dev.w + 36, frameH = dev.h + 36;
    const lh = Math.max(legend.offsetHeight, 150) + 24;   // fixed reserve: phone stays the same size in every view
    const s = Math.min((window.innerWidth - 32) / frameW, (window.innerHeight - lh - 28) / frameH, 1.5);
    device.style.transform = `scale(${Math.max(0.3, s)})`;
    device.style.marginBottom = `${(s - 1) * frameH}px`;
    device.style.marginRight = `${(s - 1) * frameW}px`;
    stage.style.setProperty('--fs', s);
  }

  const held = new Set();
  function relight() { legend.querySelectorAll('[data-code]').forEach(x => x.classList.toggle('lit', held.has(x.dataset.code))); }
  window.addEventListener('tetra-key', e => {
    if (e.detail.down) held.add(e.detail.code); else held.delete(e.detail.code);
    relight();
  });
  window.addEventListener('blur', () => { held.clear(); relight(); });
  window.addEventListener('tetra-view', () => { renderLegend(); fit(); });
  window.addEventListener('resize', fit);

  window.Sim = {
    start() {
      renderLegend(); fit();
      Play.on(t => { if (t === 'window' && App.view === 'play') renderLegend(); });
      Store.on(k => { if (k === 'labels' || k === 'scale' || k === 'padCount' || /^drumRate/.test(k)) renderLegend(); });
    }
  };
})();
