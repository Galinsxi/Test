/* Tetra — harmony. Given the notes the fingers are holding, choose the extra
   notes (from the current scale) that make the most musical chord.

   Everything is expressed as ladder indices: step i of the scale repeated
   upwards, so "i+2" is the next-but-one scale degree = a third in a 7-note
   scale, and the idea carries over to pentatonic, blues, whole-tone, custom…

   Scoring (lower = better), searched with a small beam so it stays instant:
   · interval dissonance, from unison/fifth (sweet) up to minor 2nd / tritone (harsh),
     scaled by how close the two notes are (close = harsher, over an octave = softer)
   · tertian structure: neighbouring chord tones should sit two scale steps apart
     (stacked thirds); clusters and big gaps cost
   · compactness: very wide chords cost a little
   · stability: notes that were already sounding are kept when it is nearly a tie,
     so adding a finger changes the chord as little as possible
   Added notes always sit at or above the lowest held note (no mud underneath).      */
(function () {
  'use strict';

  // cost by interval class (semitones mod 12)
  const IC = [0, 9, 5, 2, 2, 2.2, 8, 1, 2.4, 2.2, 4.5, 7];
  const BEAM = 28;

  function pairCost(m1, m2) {
    const d = Math.abs(m1 - m2);
    if (d === 0) return 6;                       // the very same pitch twice: wasted voice
    let c = IC[d % 12];
    if (d < 5) c *= 1.5;                         // tight and rough
    else if (d > 12) c *= 0.6;                   // spread out softens clashes
    return c;
  }

  function score(set, A, off, style, prevSet) {
    // set: sorted ladder indices
    const mid = set.map(i => Theory.ladderMidi(A, i, off));
    let s = 0;
    for (let a = 0; a < mid.length; a++) for (let b = a + 1; b < mid.length; b++) s += pairCost(mid[a], mid[b]);
    // stacked-thirds structure on the ladder
    for (let k = 1; k < set.length; k++) {
      const g = set[k] - set[k - 1];
      if (style === 'open') s += g === 1 ? 4 : Math.abs(g - 2.5) * 1.1;
      else s += g === 1 ? 3 : Math.abs(g - 2) * 1.4;
    }
    // real harmony wants distinct chord tones: doubling is the last resort, and thirds are what make a chord
    const pcs = new Set(mid.map(m => m % 12));
    s += (mid.length - pcs.size) * 2.4;
    const arr = Array.from(pcs);
    let thirds = 0;
    for (let a = 0; a < arr.length; a++) for (let b = a + 1; b < arr.length; b++) {
      const ic = Math.abs(arr[a] - arr[b]) % 12;
      if (ic === 3 || ic === 4 || ic === 8 || ic === 9) thirds++;
    }
    s -= Math.min(thirds, 3) * 1.6;
    const span = mid[mid.length - 1] - mid[0];
    if (span > 19) s += (span - 19) * 0.18;
    if (style === 'open' && span < 9 && set.length > 2) s += 3;
    if (prevSet) set.forEach(i => { if (prevSet.has(i)) s -= 1.2; });
    return s;
  }

  /**
   * held: ladder indices the fingers are on; total: how many notes to sound in all;
   * prev: ladder indices that were added last time. Returns the added indices.
   */
  function complete(A, off, held, total, style, prev) {
    const k = total - held.length;
    if (k <= 0 || !held.length) return [];
    const lo = Math.min.apply(null, held), hi = Math.max.apply(null, held);
    const reach = Math.ceil(A.n * 1.6);
    const heldSet = new Set(held);
    const pool = [];
    for (let i = lo; i <= hi + reach; i++) {
      if (heldSet.has(i)) continue;
      if (Theory.ladderMidi(A, i, off) > 108) continue;
      pool.push(i);
    }
    if (!pool.length) return [];
    const prevSet = new Set(prev || []);
    let beam = [{ add: [], sc: 0 }];
    for (let step = 0; step < k; step++) {
      const next = new Map();
      for (const st of beam) {
        for (const c of pool) {
          if (st.add.indexOf(c) >= 0) continue;
          const add = st.add.concat(c).sort((x, y) => x - y);
          const key = add.join(',');
          if (next.has(key)) continue;
          const set = held.concat(add).sort((x, y) => x - y);
          next.set(key, { add, sc: score(set, A, off, style, prevSet) });
        }
      }
      beam = Array.from(next.values()).sort((a, b) => a.sc - b.sc || a.add[0] - b.add[0]).slice(0, BEAM);
      if (!beam.length) return [];
    }
    return beam[0].add;
  }

  window.Harmony = { complete, score };
})();
