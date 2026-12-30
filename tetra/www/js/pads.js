/* Tetra — the four lights. One canvas, additive radial glows, multi-touch via
   Pointer Events. Press = trigger; drag vertically = bend (relative to where the
   finger landed, like pushing a string); drag sideways = tone. */
(function () {
  'use strict';

  const zone = document.getElementById('padZone');
  const cv = document.getElementById('pads');
  const g = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1;
  const ripples = [];
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    W = zone.offsetWidth; H = zone.offsetHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
  }

  function geom(i) {
    const n = Play.count;
    const colW = W / n;
    const cx = colW * (i + 0.5);
    const cy = H * (Store.get('arc') ? 0.66 - 0.21 * Math.sin(Math.PI * (i + 0.5) / n) : 0.52);   // fingertip arc
    const R = Math.min(colW * 0.46, H * 0.33);
    return { colW, cx, cy, R };
  }

  function padAt(nx) { return clamp(Math.floor(nx * Play.count), 0, Play.count - 1); }

  function norm(e) {
    const r = cv.getBoundingClientRect();
    return { nx: (e.clientX - r.left) / r.width, ny: (e.clientY - r.top) / r.height };
  }

  /* ---------- input ---------- */
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* synthetic pointer */ }
    AudioEngine.resume();
    const p = norm(e);
    if (Play.drumPad) { Play.drumDown('p' + e.pointerId, DrumPad.hit(W, H, p.nx, p.ny), p.ny, H); return; }
    Play.down('p' + e.pointerId, padAt(p.nx), { x: p.nx, y: p.ny });
  });
  cv.addEventListener('pointermove', e => {
    const id = 'p' + e.pointerId;
    if (Play.drumPad) { Play.drumMove(id, norm(e).ny); return; }
    const t = Play.touches.get(id);
    if (!t) return;
    const p = norm(e);
    const n = Play.count;
    // Edge-to-edge swipe: once the finger is clearly travelling sideways from an end light,
    // the sound is frozen (no bend, no tone) — the page change happens on release.
    if (!t.travel && !t.kb && Store.get('swipePage') && n > 1 && (t.pad === 0 || t.pad === n - 1) &&
        Math.abs(p.nx - t.sx) * W > (W / n) * 0.9) {
      t.travel = true;
      Play.move(id, 0, 0, p.nx, p.ny);          // snap back to the sound it landed with
    }
    if (t.travel) { Play.move(id, null, null, p.nx, p.ny); return; }
    const range = Store.get('bendRange');
    let dy = (t.sy - p.ny) * H;                         // px, up = positive
    const dead = 6;
    dy = Math.abs(dy) < dead ? 0 : dy - Math.sign(dy) * dead;
    const bend = clamp(dy / (H * 0.36) * range, -range, range);
    const tone = Store.get('slideTone') ? clamp((p.nx - t.sx) * W / (W / Play.count * 1.1), -1, 1) : 0;
    Play.move(id, bend, tone, p.nx, p.ny);
  });
  // Which way a finished swipe moves the page: dragged right from the far-left light = down a page,
  // dragged left from the far-right light = up a page. null when it is not a swipe.
  function swipeDir(t) {
    if (!t || t.kb || !t.travel || !Store.get('swipePage')) return null;
    const n = Play.count, col = padAt(t.x);
    if (t.pad === 0 && col === n - 1) return -1;
    if (t.pad === n - 1 && col === 0) return 1;
    return null;
  }
  const end = e => { Play.drumUp('p' + e.pointerId); Play.up('p' + e.pointerId); };
  cv.addEventListener('pointerup', e => {
    const id = 'p' + e.pointerId, t = Play.touches.get(id);
    Play.drumUp(id);
    if (t) { const p = norm(e); t.x = p.nx; }
    const dir = swipeDir(t);
    Play.up(id);
    if (dir && Play.canShift(dir)) { Play.shift(dir); Strip.flash(dir); }
  });
  cv.addEventListener('pointercancel', end);
  cv.addEventListener('lostpointercapture', end);
  cv.addEventListener('contextmenu', e => e.preventDefault());

  Play.on((type, t) => {
    if (type === 'down' || type === 'arpstep') {
      const tt = type === 'down' ? t : t.t;
      const gm = geom(tt.pad);
      const x = tt.kb ? gm.cx : tt.x * W, y = tt.kb ? gm.cy : tt.y * H;
      ripples.push({ x, y, hue: tt.hue, t0: performance.now(), R: gm.R, small: type === 'arpstep' });
      if (ripples.length > 24) ripples.shift();
    }
  });

  /* ---------- drawing ---------- */
  function glow(x, y, r, hue, a, sat, light) {
    if (a <= 0.002 || r <= 1) return;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `hsla(${hue},${sat || 95}%,${light || 68}%,${a})`);
    gr.addColorStop(0.35, `hsla(${hue},${sat || 95}%,${(light || 68) - 10}%,${a * 0.5})`);
    gr.addColorStop(0.7, `hsla(${hue},90%,45%,${a * 0.14})`);
    gr.addColorStop(1, `hsla(${hue},90%,40%,0)`);
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }

  function frame(ts) {
    requestAnimationFrame(frame);
    if (!W || !H) { resize(); if (!W) return; }
    const time = ts / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);

    if (Play.drumPad) { DrumPad.draw(g, W, H, time); return; }
    const vis = Play.visuals();
    const activity = new Array(Play.count + 1).fill(0);
    vis.forEach(v => { activity[v.t.pad] = Math.max(activity[v.t.pad], v.held ? Math.max(0.35, v.level) : v.level); });

    g.globalCompositeOperation = 'lighter';

    // column floors — a faint wash so each finger lane is readable without lines
    for (let i = 0; i < Play.count; i++) {
      const info = Play.padInfo(i);
      if (!info.active) continue;
      const gm = geom(i);
      const lg = g.createLinearGradient(0, H, 0, H * 0.25);
      lg.addColorStop(0, `hsla(${info.hue},80%,50%,${0.05 + activity[i] * 0.10})`);
      lg.addColorStop(1, `hsla(${info.hue},80%,50%,0)`);
      g.fillStyle = lg;
      g.fillRect(gm.colW * i + 3, 0, gm.colW - 6, H);
    }

    // idle lights, breathing
    for (let i = 0; i < Play.count; i++) {
      const info = Play.padInfo(i);
      const gm = geom(i);
      if (!info.active) {   // past the top of the scale: a dark, empty socket
        g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 1;
        g.beginPath(); g.arc(gm.cx, gm.cy, gm.R * 0.3, 0, Math.PI * 2); g.stroke();
        continue;
      }
      const breathe = 0.5 + 0.5 * Math.sin(time * 1.1 + i * 1.7);
      const a = 0.20 + breathe * 0.05 - activity[i] * 0.10;
      glow(gm.cx, gm.cy, gm.R * (1.0 + breathe * 0.03), info.hue, a, 85, 62);
      glow(gm.cx, gm.cy, gm.R * 0.32, info.hue, 0.10 + breathe * 0.03, 60, 80);
    }

    // ripples
    const now = performance.now();
    for (let k = ripples.length - 1; k >= 0; k--) {
      const r = ripples[k];
      const p = (now - r.t0) / (r.small ? 450 : 750);
      if (p >= 1) { ripples.splice(k, 1); continue; }
      g.strokeStyle = `hsla(${r.hue},95%,72%,${(1 - p) * (r.small ? 0.25 : 0.45)})`;
      g.lineWidth = (r.small ? 1.2 : 2) * (1 - p) + 0.5;
      g.beginPath(); g.arc(r.x, r.y, r.R * (0.35 + p * (r.small ? 0.6 : 1.1)), 0, Math.PI * 2); g.stroke();
    }

    // active notes: the light jumps under the finger and glows with the envelope
    const range = Store.get('bendRange');
    vis.forEach(v => {
      const t = v.t, gm = geom(t.pad);
      let x, y;
      if (t.kb) { x = gm.cx; y = gm.cy - (t.bend / range) * H * 0.3; }
      else { x = t.x * W; y = t.y * H; }
      const L = v.level;
      glow(x, y, gm.R * (0.85 + 0.55 * L), t.hue, 0.18 + 0.82 * L, 95, 66);
      glow(x, y, gm.R * (0.18 + 0.30 * L), t.hue, 0.25 + 0.75 * L, 40, 92);
      if (v.held) {
        // still under the finger: keep a ring even after the sound has faded
        g.strokeStyle = `hsla(${t.hue},90%,80%,${0.22 + 0.3 * (1 - L)})`;
        g.lineWidth = 1.2;
        g.beginPath(); g.arc(x, y, gm.R * 0.42, 0, Math.PI * 2); g.stroke();
        if (Math.abs(t.bend) > 0.02) {
          const y0 = t.kb ? gm.cy : t.sy * H, x0 = t.kb ? gm.cx : t.sx * W;
          const lg = g.createLinearGradient(x0, y0, x, y);
          lg.addColorStop(0, `hsla(${t.hue},90%,70%,0)`);
          lg.addColorStop(1, `hsla(${t.hue},90%,75%,0.55)`);
          g.strokeStyle = lg; g.lineWidth = 3;
          g.beginPath(); g.moveTo(x0, y0); g.lineTo(x, y); g.stroke();
        }
      }
    });

    // harmony: the notes the app added glow softly on the lights they belong to
    Play.fillVisuals().forEach(f => {
      const gm = geom(f.pad);
      g.globalCompositeOperation = 'lighter';
      glow(gm.cx, gm.cy, gm.R * (0.75 + 0.35 * f.level), f.hue, 0.14 + 0.5 * f.level, 90, 66);
      g.globalCompositeOperation = 'source-over';
      g.setLineDash([4, 5]);
      g.strokeStyle = `hsla(${f.hue},90%,80%,${0.25 + 0.45 * f.level})`; g.lineWidth = 1.5;
      g.beginPath(); g.arc(gm.cx, gm.cy, gm.R * 0.5, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
    });

    // armed swipe: the far light glows and shows the arrow the lights will move with
    vis.forEach(v => {
      const t = v.t;
      if (!v.held || !t.travel) return;
      const dir = swipeDir(t);
      if (!dir || !Play.canShift(dir)) return;
      const tc = dir < 0 ? Play.count - 1 : 0;
      const gm = geom(tc), pv = Play.previewInfo(dir, tc);
      const pulse = 0.6 + 0.4 * Math.sin(time * 7);
      g.globalCompositeOperation = 'lighter';
      glow(gm.cx, gm.cy, gm.R * 1.25, pv.hue, 0.35 * pulse + 0.15, 90, 66);
      g.globalCompositeOperation = 'source-over';
      g.strokeStyle = `hsla(${pv.hue},90%,78%,${0.55 + 0.35 * pulse})`; g.lineWidth = 2;
      g.beginPath(); g.arc(gm.cx, gm.cy, gm.R * 0.55, 0, Math.PI * 2); g.stroke();
      const ay = gm.cy + (dir < 0 ? 1 : -1) * gm.R * 0.05, s = gm.R * 0.2;
      g.fillStyle = `hsla(${pv.hue},90%,88%,0.9)`;
      g.beginPath();
      if (dir < 0) { g.moveTo(gm.cx - s, ay - s * 0.5); g.lineTo(gm.cx + s, ay - s * 0.5); g.lineTo(gm.cx, ay + s * 0.7); }
      else { g.moveTo(gm.cx - s, ay + s * 0.5); g.lineTo(gm.cx + s, ay + s * 0.5); g.lineTo(gm.cx, ay - s * 0.7); }
      g.closePath(); g.fill();
    });

    // bend readouts
    vis.forEach(v => {
      if (!v.held || v.t.travel || Math.abs(v.t.bend) < 0.05) return;
      const t = v.t, gm = geom(t.pad);
      const x = t.kb ? gm.cx : t.x * W;
      const y = t.kb ? gm.cy - (t.bend / range) * H * 0.3 : t.y * H;
      g.font = '500 12px "JetBrains Mono", monospace';
      g.fillStyle = `hsla(${t.hue},70%,88%,0.9)`;
      g.fillText((t.bend > 0 ? '+' : '') + t.bend.toFixed(1), x + gm.R * 0.62, y - gm.R * 0.5);
    });
  }

  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(zone);

  window.Pads = { start() { resize(); requestAnimationFrame(frame); }, geom };
})();
