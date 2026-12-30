/* Tetra — the top bar: a live mini spectrum, the bar builder and the global BPM. */
(function () {
  const $ = id => document.getElementById(id);
  const LEN = [[0.125, '1/8 bar', '⅛'], [0.25, '1/4 bar', '¼'], [0.5, '1/2 bar', '½'], [1, '1 bar', '1'], [2, '2 bars', '2'], [4, '4 bars', '4'], [8, '8 bars', '8']];
  const lenLabel = f => f === 1 ? '1 bar' : f > 1 ? f + ' bars' : (LEN.find(l => l[0] === f) || [0, '', '1'])[2];
  const PLUS = '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
  const RIGHT = '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';

  /* ---------- live mini equaliser ---------- */
  const eq = $('eq'), g = eq.getContext('2d');
  const BANDS = 14;
  let an = null, fft = null;
  const level = new Float32Array(BANDS), peak = new Float32Array(BANDS);
  function drawEq() {
    const w = eq.width, h = eq.height;
    g.clearRect(0, 0, w, h);
    if (!an && AudioEngine.ctx) { an = AudioEngine.tap(); an.smoothingTimeConstant = 0.55; fft = new Uint8Array(an.frequencyBinCount); }
    if (an) {
      an.getByteFrequencyData(fft);
      const sr = AudioEngine.ctx.sampleRate, bin = sr / an.fftSize;
      for (let b = 0; b < BANDS; b++) {
        const lo = 45 * Math.pow(11000 / 45, b / BANDS), hi = 45 * Math.pow(11000 / 45, (b + 1) / BANDS);
        let m = 0; for (let i = Math.max(1, Math.floor(lo / bin)); i <= Math.max(1, Math.floor(hi / bin)) && i < fft.length; i++) m = Math.max(m, fft[i]);
        const v = Math.pow(m / 255, 1.5);
        level[b] += (v - level[b]) * (v > level[b] ? 0.7 : 0.18);
        peak[b] = Math.max(level[b], peak[b] - 0.012);
      }
    }
    const bw = w / BANDS;
    for (let b = 0; b < BANDS; b++) {
      const hue = 200 + b * (150 / BANDS), bh = Math.max(1.5, level[b] * (h - 2));
      g.fillStyle = `hsla(${hue},85%,${52 + level[b] * 14}%,${0.55 + level[b] * 0.45})`;
      g.fillRect(b * bw + 1.5, h - bh, bw - 3, bh);
      g.fillStyle = `hsla(${hue},90%,80%,.8)`; g.fillRect(b * bw + 1.5, h - peak[b] * (h - 2) - 2, bw - 3, 1.5);
    }
  }

  /* ---------- bar builder ---------- */
  const bars = () => Store.get('bars') || [1];
  const cur = () => Math.min(bars().length - 1, Math.max(0, Store.get('barCur') | 0));
  function drawBars() {
    const bs = bars(), c = cur();
    const prev = $('barPrevChip'), now = $('barCurChip');
    prev.innerHTML = c > 0 ? `<span>${c}<em>· ${lenLabel(bs[c - 1])}</em></span>` : '<span class="none">–</span>';
    prev.classList.toggle('empty', c === 0);
    now.querySelector("span").innerHTML = `Bar ${c + 1}<em>· ${lenLabel(bs[c])}</em>`;
    $('barPrev').disabled = c === 0;
    const nx = $('barNext'), hasNext = c < bs.length - 1;
    nx.innerHTML = hasNext ? RIGHT : PLUS;
    nx.classList.toggle('add', !hasNext);
    nx.setAttribute('aria-label', hasNext ? 'Next bar' : 'Add a bar');
  }
  function playhead() {
    const p = Rec.playing ? Rec.phase() : 0, fill = $('barCurChip').firstElementChild;
    fill.style.transform = `scaleX(${p.toFixed(3)})`;
  }
  function go(d) { const n = cur() + d; if (n >= 0 && n < bars().length) Store.set('barCur', n); }
  function addBar(f) { const bs = bars().concat([f]); Store.patch({ bars: bs, barCur: bs.length - 1 }); }
  function closePopup() { $('popup').hidden = true; }
  function openPopup(html, onClick) {
    const card = $('popupCard'); card.innerHTML = html;
    $('popup').hidden = false;
    card.onclick = e => { const b = e.target.closest('button'); if (b) onClick(b); };
  }
  $('barPrev').addEventListener('click', () => go(-1));
  $('barNext').addEventListener('click', () => {
    if (cur() < bars().length - 1) { go(1); return; }
    lenPopup('Add a bar', 'How long should the new bar / track be?', f => addBar(f));
  });
  // tap the current bar to change how long its track is (1/8 .. 8 bars); what you recorded stays where it is
  function lenPopup(title, text, apply) {
    openPopup(`<h4>${title}</h4><p>${text}</p><div class="lens len7">` +
      LEN.map(l => `<button data-len="${l[0]}"><b>${l[2]}</b><small>${l[1]}</small></button>`).join('') +
      '</div><button class="ghost" data-cancel>Cancel</button>', b => { if (b.dataset.len) apply(+b.dataset.len); closePopup(); });
  }
  $('barCurChip').addEventListener('click', () => lenPopup(`Bar ${cur() + 1} length`, 'The track loops this long. Recordings keep their place.', f => {
    const bs = bars().slice(); bs[cur()] = f; Store.set('bars', bs);
  }));
  $('popup').addEventListener('pointerdown', e => { if (e.target === $('popup')) closePopup(); });

  /* ---------- BPM ---------- */
  const clampBpm = v => Math.max(40, Math.min(240, Math.round(v)));
  const setBpm = v => Store.set('drumBpm', clampBpm(v));
  function repeat(btn, d) {
    let t = 0, iv = 0;
    const stop = () => { clearTimeout(t); clearInterval(iv); };
    btn.addEventListener('pointerdown', e => { e.preventDefault(); setBpm(Store.get('drumBpm') + d); t = setTimeout(() => { iv = setInterval(() => setBpm(Store.get('drumBpm') + d * 2), 70); }, 420); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => btn.addEventListener(ev, stop));
  }
  repeat($('bpmDn'), -1); repeat($('bpmUp'), 1);
  $('bpmVal').addEventListener('click', () => {
    openPopup(`<h4>Tempo</h4><div class="bigbpm"><b id="pbVal">${Store.get('drumBpm')}</b> BPM</div>
      <input type="range" id="pbRange" min="40" max="240" step="1" value="${Store.get('drumBpm')}">
      <div class="lens small">${[70, 90, 100, 120, 140, 160, 174].map(v => `<button data-bpm="${v}">${v}</button>`).join('')}</div>
      <p class="hint">The drum loops, the arpeggiator and the Zhoorm stutter all follow this tempo.</p>
      <button class="ghost" data-cancel>Done</button>`, b => { if (b.dataset.bpm) { setBpm(+b.dataset.bpm); $('pbRange').value = clampBpm(+b.dataset.bpm); $('pbVal').textContent = clampBpm(+b.dataset.bpm); } else closePopup(); });
    $('pbRange').addEventListener('input', e => { setBpm(+e.target.value); $('pbVal').textContent = e.target.value; });
  });
  function drawBpm() { $('bpmVal').firstElementChild.textContent = Math.round(Store.get('drumBpm')); }

  /* ---------- transport: play / record / overdub / keep / pitch lock ---------- */
  const PLAY_I = '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>', STOP_I = '<svg viewBox="0 0 24 24"><rect x="6.5" y="6.5" width="11" height="11" rx="2"/></svg>';
  function drawTransport() {
    $('btnPlay').innerHTML = Rec.playing ? STOP_I : PLAY_I;
    $('btnPlay').classList.toggle('on', Rec.playing);
    $('btnRec').classList.toggle('on', !!Store.get('recArm'));
    $('btnRec').classList.toggle('live', !!Store.get('recArm') && Rec.playing);
    $('btnOvr').classList.toggle('on', !!Store.get('recOvr'));
    const n = Rec.takes().length;
    $('btnKeep').classList.toggle('on', !!Store.get('recKeep'));
    $('btnKeep').innerHTML = 'KEEP' + (n ? `<b>${n}</b>` : '');
    $('btnLock').hidden = !Play.drumPad;
    $('btnLock').classList.toggle('on', !!Store.get('padLock'));
  }
  $('btnPlay').addEventListener('click', () => { AudioEngine.resume(); Rec.toggle(); });
  $('btnRec').addEventListener('click', () => { AudioEngine.resume(); Store.set('recArm', !Store.get('recArm')); });
  $('btnOvr').addEventListener('click', () => Store.set('recOvr', !Store.get('recOvr')));
  $('btnLock').addEventListener('click', () => Store.set('padLock', !Store.get('padLock')));
  // KEEP: tap = switch on/off; hold = browse the takes in this bar and delete them
  let keepT = 0, keepHeld = false;
  $('btnKeep').addEventListener('pointerdown', e => { keepHeld = false; keepT = setTimeout(() => { keepHeld = true; openTakes(); }, 520); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => $('btnKeep').addEventListener(ev, () => clearTimeout(keepT)));
  $('btnKeep').addEventListener('click', () => { if (keepHeld) { keepHeld = false; return; } Store.set('recKeep', !Store.get('recKeep')); });
  $('btnKeep').addEventListener('contextmenu', e => e.preventDefault());
  function timeline(t) {
    const w = 120, h = 16;
    const tb = Rec.trackBeats();
    const ticks = t.events.filter(e => e.b < tb).map(e => `<rect x="${(e.b / tb * w).toFixed(1)}" y="2" width="${Math.max(1.5, (e.bd || 0.1) / tb * w).toFixed(1)}" height="${h - 4}" rx="1"/>`).join('');
    return `<svg class="tl" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${ticks}</svg>`;
  }
  function takesHTML() {
    const l = Rec.takes();
    return `<h4>Takes in bar ${cur() + 1}</h4>` + (l.length ? '<div class="takes">' + l.map(t => {
      const inst = AudioEngine.byId(t.snap.instrument);
      return `<div class="take ${t.mute ? 'muted' : ''}"><div class="ti"><b>${inst.name}</b><small>${t.events.length} note${t.events.length === 1 ? '' : 's'}${t.events.some(e => e.b >= Rec.trackBeats()) ? ' · some beyond the track' : ''}</small></div>${timeline(t)}
        <button class="ghost" data-mute="${t.id}">${t.mute ? 'Unmute' : 'Mute'}</button><button class="ghost del" data-del="${t.id}" aria-label="Delete">Delete</button></div>`;
    }).join('') + '</div>' : '<p>Nothing recorded in this bar yet. Turn on REC, then play.</p>') +
      `<div class="row2"><button class="ghost" data-clear>Clear bar</button><button class="ghost" data-cancel>Done</button></div>`;
  }
  function openTakes() {
    openPopup(takesHTML(), b => {
      if (b.dataset.mute) Rec.mute(b.dataset.mute);
      else if (b.dataset.del) Rec.remove(b.dataset.del);
      else if (b.hasAttribute('data-clear')) Rec.clearBar();
      else { closePopup(); return; }
      $('popupCard').innerHTML = takesHTML();
    });
  }
  Rec.on(drawTransport);
  Store.on(k => { if (k === 'recArm' || k === 'recOvr' || k === 'recKeep' || k === 'padLock' || k === 'instrument' || k === 'barCur') drawTransport(); });
  Store.on(k => { if (k === 'bars' || k === 'barCur') drawBars(); else if (k === 'drumBpm') drawBpm(); });
  function frame() {
    requestAnimationFrame(frame);
    if (window.App && App.view !== 'play') return;
    drawEq(); playhead();
  }
  drawBars(); drawBpm(); drawTransport(); requestAnimationFrame(frame);
  window.Topbar = { go, addBar, openTakes };
})();
