/* Tetra — the drum pad: eight loop buttons in two rows. The top row (1, 2, 4, 8 hits per bar)
   is the big one; the bottom row (16, 32, 64, 128) is smaller. Layout, hit-testing and drawing
   live here; the looping itself is in play.js. */
(function () {
  'use strict';

  // slow = warm and big ... fast = cool and small
  const HUES = [28, 8, 340, 300, 262, 222, 188, 150];
  const GAP = 9, PAD = 10;
  const TOP_SHARE = 0.6;          // the top row takes 60% of the height

  function layout(W, H) {
    const cw = (W - PAD * 2 - GAP * 3) / 4;
    const usable = H - PAD * 2 - GAP;
    const th = usable * TOP_SHARE, bh = usable - th;
    const out = [];
    for (let b = 0; b < 8; b++) {
      const row = b < 4 ? 0 : 1, col = b % 4;
      out.push({ b, row, col, x: PAD + col * (cw + GAP), y: row ? PAD + th + GAP : PAD, w: cw, h: row ? bh : th, hue: HUES[b] });
    }
    return out;
  }

  function hit(W, H, nx, ny) {
    const x = nx * W, y = ny * H;
    // be forgiving: a touch in a gap goes to the nearest button
    let best = -1, bd = 1e9;
    layout(W, H).forEach(r => {
      const dx = Math.max(r.x - x, 0, x - (r.x + r.w)), dy = Math.max(r.y - y, 0, y - (r.y + r.h));
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = r.b; }
    });
    return best;
  }

  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }

  function draw(g, W, H, time) {
    const st = Play.drumState(), now = AudioEngine.now();
    layout(W, H).forEach(r => {
      const s = st[r.b];
      const pulse = s.on && s.last ? Math.exp(-Math.max(0, now - s.last) / Math.min(0.2, Math.max(0.012, s.iv * 0.8))) : 0;
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2, rad = r.row ? 12 : 18;
      g.globalCompositeOperation = 'source-over';
      // body: dark glass with a hue-tinted floor
      const lg = g.createLinearGradient(0, r.y + r.h, 0, r.y);
      lg.addColorStop(0, `hsla(${r.hue},70%,45%,${0.10 + (s.on ? 0.10 : 0) + pulse * 0.25})`);
      lg.addColorStop(1, `hsla(${r.hue},70%,45%,0.02)`);
      rr(g, r.x, r.y, r.w, r.h, rad); g.fillStyle = lg; g.fill();
      g.lineWidth = s.on ? 2 : 1;
      g.strokeStyle = `hsla(${r.hue},85%,${s.on ? 72 : 60}%,${s.on ? 0.8 : 0.28})`;
      rr(g, r.x, r.y, r.w, r.h, rad); g.stroke();
      // glow that flashes on each hit
      g.globalCompositeOperation = 'lighter';
      const R = Math.max(r.w, r.h) * 0.62;
      const idle = 0.10 + 0.03 * Math.sin(time * 1.1 + r.b);
      const a = s.on ? 0.22 + pulse * 0.65 : idle;
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R);
      gr.addColorStop(0, `hsla(${r.hue},95%,66%,${a})`);
      gr.addColorStop(0.45, `hsla(${r.hue},90%,52%,${a * 0.42})`);
      gr.addColorStop(1, `hsla(${r.hue},90%,40%,0)`);
      g.save(); rr(g, r.x, r.y, r.w, r.h, rad); g.clip();
      g.fillStyle = gr; g.fillRect(r.x, r.y, r.w, r.h);
      g.restore();
      // the number of hits per bar
      g.globalCompositeOperation = 'source-over';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const big = r.row === 0;
      g.font = `600 ${Math.round(Math.min(r.h * (big ? 0.42 : 0.5), r.w * 0.5))}px "Space Grotesk", sans-serif`;
      g.fillStyle = `hsla(${r.hue},80%,${s.on ? 92 : 82}%,${s.on ? 1 : 0.78})`;
      g.fillText(String(s.rate), cx, cy - (big ? r.h * 0.06 : 0));
      if (big) {
        g.font = `500 ${Math.max(9, Math.round(r.h * 0.085))}px "JetBrains Mono", monospace`;
        g.fillStyle = `hsla(${r.hue},60%,80%,0.55)`;
        g.fillText('PER BAR', cx, cy + r.h * 0.30);
      }
      if (Math.abs(s.pitch || 0) >= 0.05) {                 // the pitch slid onto this button
        g.font = `600 ${Math.max(9, Math.round(r.h * (big ? 0.1 : 0.17)))}px "JetBrains Mono", monospace`;
        g.fillStyle = `hsla(${r.hue},90%,85%,0.9)`; g.textAlign = 'right';
        g.fillText((s.pitch > 0 ? '▲ +' : '▼ ') + s.pitch.toFixed(1) + ' st', r.x + r.w - rad * 0.8, r.y + r.h * (big ? 0.12 : 0.2)); g.textAlign = 'center';
      }
      // a thin progress arc along the bottom shows where in the loop the button is
      if (s.on && s.iv > 0.18) {
        const p = Math.min(1, Math.max(0, s.phase || 0));
        g.fillStyle = `hsla(${r.hue},90%,75%,0.7)`;
        g.fillRect(r.x + rad, r.y + r.h - 5, (r.w - rad * 2) * p, 2);
      }
    });
    g.textAlign = 'start'; g.textBaseline = 'alphabetic';
  }

  window.DrumPad = { layout, hit, draw, HUES };
})();
