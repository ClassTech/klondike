// Independent parts, meant to run side by side (see test/run.sh):
//   node test/engine.test.js shuffle | play [seconds] | dead [seconds] | solve [seconds]
const assert = require('assert'), K = require('../engine.js');
const { randomFillSync } = require('crypto');
if (!globalThis.crypto || !globalThis.crypto.getRandomValues) globalThis.crypto = { getRandomValues: a => randomFillSync(a) };
const all = s => [].concat(...s.d, ...s.u, s.stock, s.waste, ...s.f.map((n, i) => [...Array(n).keys()].map(r => i * 13 + r)));
const whole = s => assert.deepStrictEqual(all(s).sort((a, b) => a - b), [...Array(52).keys()]);

// a brute-force check of 'no more plays': plain breadth-first over single real moves, no shortcuts
function brute(s0, cap) {
  const h = K.hidden(s0), seen = new Set(), q = [s0], id = s => JSON.stringify([s.u, s.f, s.waste, s.stock]);
  seen.add(id(s0));
  while (q.length) {
    if (seen.size > cap) return 'unsure';
    const s = q.pop(), ms = ['D', 'wF'];
    for (let a = 0; a < 7; a++) { ms.push('w' + a, 'f' + a); for (let b = 0; b < 7; b++) { for (let n = 1; n <= s.u[a].length; n++) ms.push('t' + a + n.toString(36) + b); if (a < 4) ms.push('b' + a + b); } }
    for (const m of ms) if (K.legal(s, m)) {
      const t = K.apply(s, m);
      if (h ? K.hidden(t) < h : K.won(t)) return 'yes';
      const k = id(t); if (!seen.has(k)) { seen.add(k); q.push(t); }
    }
  }
  return 'no';
}
const mode = process.argv[2] || 'shuffle', until = Date.now() + 1000 * (+process.argv[3] || 40);
if (mode === 'shuffle') {
  // shuffle fairness: chi-square of every card against every position (mean 2652, sd about 74 for true permutations)
  const N = 52000, grid = Array.from({ length: 52 }, () => new Uint32Array(52));
  for (let i = 0; i < N; i++) K.shuffle().forEach((c, p) => grid[p][c]++);
  let chi = 0; grid.forEach(r => r.forEach(n => chi += (n - N / 52) ** 2 / (N / 52)));
  console.log('shuffle chi-square', chi.toFixed(0), '(expect about 2652, 2280 to 3020 is normal)');
  assert(chi > 2280 && chi < 3020);
}
if (mode === 'solve') { // follow only the solver's hints, one draw or play at a time, from openings and from mid-game
  const V = require('../solver.js'), n = {}; let games = 0; const ms = [];
  while (Date.now() < until) {
    let s = K.deal(K.shuffle()), promised = null; games++;
    if (games % 2) for (let i = 0; i < 25; i++) { const h = K.hint(s); if (h.none) break; s = K.apply(s, h.k ? 'D' : h.m); }
    const t = Date.now(); let h = V.hint(s, 3000); ms.push(Date.now() - t);
    const kind = (games % 2 ? 'mid ' : 'opening ') + (h.why === 'solved' ? 'win' : h.solve === 'no' ? (h.sure ? 'no win, proved' : 'no win found') : 'unsure'); n[kind] = (n[kind] || 0) + 1;
    if (h.why === 'solved') for (let i = 0; !K.won(s); i++) {
      assert(i < 600 && h.why === 'solved' && (promised === null || h.left <= promised), 'left the winning line');
      promised = h.left; const m = h.k ? 'D' : h.m; assert(K.legal(s, m)); if (h.alt && !h.k) assert(K.legal(s, h.alt.m));
      s = K.apply(s, m); whole(s); if (!K.won(s)) h = V.hint(s, 3000);
    }
  }
  ms.sort((a, b) => a - b); console.log('solve', JSON.stringify({ games, n, ms: { median: ms[ms.length >> 1], p90: ms[ms.length * .9 | 0], max: ms[ms.length - 1] } }));
}
if (mode === 'play' || mode === 'dead') {
  const end = {}, times = []; let games = 0, alts = 0, hints = 0, proved = 0, unsure = 0;
  while (Date.now() < until) {
    let s = K.deal(K.shuffle()), i = 0, why = 'loop'; whole(s); games++;
    for (; i < 400 && Date.now() < until + 5000; i++) {
      if (K.won(s)) { why = 'won'; break; }
      const t0 = Date.now(), h = K.hint(s); times.push(Date.now() - t0); hints++; if (h.alt) alts++;
      if (h.none) {
        why = 'dead';
        if (mode === 'dead') { const b = brute(s, 3000); assert.notStrictEqual(b, 'yes', JSON.stringify(s)); b === 'no' ? proved++ : unsure++; }
        break;
      }
      if (h.why === 'unsure') { why = 'unsure'; break; }
      for (const p of h.why === 'win' || h.why === 'long' ? h.path : [h]) {
        for (let k = 0; k < p.k; k++) s = K.apply(s, 'D');
        assert(K.legal(s, p.m), p.m); s = K.apply(s, p.m); whole(s);
      }
    }
    end[why] = (end[why] || 0) + 1;
  }
  times.sort((a, b) => a - b);
  console.log(mode, JSON.stringify({ games, end, hints, alts, proved, unsure, ms: { median: times[times.length >> 1], p99: times[times.length * .99 | 0], max: times[times.length - 1] } }));
}
