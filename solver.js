/* Full-knowledge solver behind the Hint button. It sees every card, face down or not.
   Best-first search over exact packed positions; running out of positions means no win exists.
   A position is nine integers: seven columns (sorted), foundations + waste length, and which stock cards remain.
   Column: id 3 bits, face-down count 3, face-up count 4, base card 6, one suit bit per further card.
   Columns with no face-down cards carry no id, so they are interchangeable.
   To go back to hints that use only what the player has seen, set PEEK in index.html to false. */
'use strict';
var Solver = (function () {
  const MAX = 1000000, HS = 1 << 21, NB = 4096, WEIGH = [40, 60, 10, 0];
  let pool, par, nxt, table, bucket;
  const pc = x => { let n = 0; while (x) { x &= x - 1; n++; } return n; };
  const enc = (id, d, cards) => {
    const n = cards.length; if (!n) return 0;
    let s = 0; for (let i = 1; i < n; i++) s |= (cards[i] / 26 | 0) << (i - 1);
    return (d ? id : 0) << 25 | d << 22 | n << 18 | cards[0] << 12 | s;
  };
  const dec = v => {
    const n = v >> 18 & 15, out = new Array(n); if (!n) return out;
    const b = v >> 12 & 63, r = b % 13, col = (b / 13 | 0) & 1; out[0] = b;
    for (let i = 1; i < n; i++) out[i] = (((col + i) & 1) + 2 * (v >> (i - 1) & 1)) * 13 + r - i;
    return out;
  };
  const fits = (c, t) => ((c / 13 ^ t / 13) & 1) === 1 && t % 13 === c % 13 + 1;
  function search(s0, ms, prune) {
    if (!pool) { pool = new Int32Array(MAX * 9); par = new Int32Array(MAX); nxt = new Int32Array(MAX); table = new Int32Array(HS); bucket = new Int32Array(NB); }
    const down = s0.d, tal = talon(s0), budget = MAX, w = WEIGH;
    table.fill(0); bucket.fill(-1);
    let n = 0, top = -1, expanded = 0, full = false, win = -1; const T0 = Date.now();
    const s = new Int32Array(9);
    const push = p => {
      // s holds the child
      const a = s; for (let i = 1; i < 7; i++) { const v = a[i]; let j = i - 1; while (j >= 0 && a[j] > v) { a[j + 1] = a[j]; j--; } a[j + 1] = v; }
      let h = 0x9e3779b9 | 0; for (let i = 0; i < 9; i++) { h = Math.imul(h ^ a[i], 0x5bd1e995); h ^= h >>> 15; }
      h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 13; let q = h & (HS - 1);
      for (; table[q]; q = (q + 1) & (HS - 1)) { const o = (table[q] - 1) * 9; let i = 0; while (i < 9 && pool[o + i] === a[i]) i++; if (i === 9) return; }
      if (n >= budget) { full = true; return; }
      table[q] = n + 1; pool.set(a, n * 9); par[n] = p;
      const f = a[7]; const fs = (f & 15) + (f >> 4 & 15) + (f >> 8 & 15) + (f >> 12 & 15); let dn = 0, emp = 0;
      for (let i = 0; i < 7; i++) { dn += a[i] >> 22 & 7; if (!a[i]) emp++; }
      const tl = pc(a[8] & 0xffffff);
      let b = 1500 + w[0] * fs - w[1] * dn - w[2] * tl + w[3] * emp | 0; if (b < 0) b = 0; if (b >= NB) b = NB - 1;
      nxt[n] = bucket[b]; bucket[b] = n; if (b > top) top = b;
      if (fs === 52) win = n; n++;
    };
    s.set(encode(s0, tal)); push(-1);
    const cols = [], F = [0, 0, 0, 0], cur = new Int32Array(9), rem = [], pos = [];
    while (win < 0) {
      while (top >= 0 && bucket[top] < 0) top--;
      if (top < 0) return { r: full ? 'unsure' : 'no', n, ms: Date.now() - T0 };
      const id = bucket[top]; bucket[top] = nxt[id];
      if ((++expanded & 1023) === 0 && Date.now() - T0 > ms || (full && n >= budget)) return { r: 'unsure', n, ms: Date.now() - T0 };
      for (let i = 0; i < 9; i++) cur[i] = pool[id * 9 + i];
      const f = cur[7] & 0xffff, wl = cur[7] >> 16, mask = cur[8];
      for (let i = 0; i < 4; i++) F[i] = f >> (4 * i) & 15;
      for (let i = 0; i < 7; i++) cols[i] = dec(cur[i]);
      const can = c => F[c / 13 | 0] === c % 13;
      const safe = c => { const r = c % 13, o = ((c / 13 | 0) & 1) ^ 1; return r < 2 || (F[o] >= r && F[o + 2] >= r); };
      const strip = (i, keep) => { // column i keeps its first `keep` face-up cards
        const v = cur[i]; if (keep) return enc(v >> 25 & 7, v >> 22 & 7, cols[i].slice(0, keep));
        const d = v >> 22 & 7; if (!d) return 0; const id = v >> 25 & 7; return enc(id, d - 1, [down[id][d - 1]]);
      };
      const add = (i, cs) => enc(cur[i] >> 25 & 7, cur[i] >> 22 & 7, cols[i].concat(cs));
      let done = false;
      for (let i = 0; i < 7 && !done; i++) { const u = cols[i]; if (!u.length) continue; const c = u[u.length - 1];
        if (can(c) && safe(c)) { s.set(cur); s[i] = strip(i, u.length - 1); s[7] = cur[7] + (1 << 4 * (c / 13 | 0)); push(id); done = true; } }
      if (done) continue;
      let e = -1; for (let i = 0; i < 7; i++) if (!cur[i]) { e = i; break; }
      // foundation back to the table
      for (let q = 0; q < 4; q++) if (F[q] > 2) { const c = q * 13 + F[q] - 1;
        for (let j = 0; j < 7; j++) if (cols[j].length && fits(c, cols[j][cols[j].length - 1])) { s.set(cur); s[j] = add(j, [c]); s[7] = cur[7] - (1 << 4 * q); push(id); } }
      // stock
      rem.length = 0; for (let i = 0; i < tal.length; i++) if (mask >> i & 1) rem.push(i);
      const N = rem.length; pos.length = 0;
      for (let p = 3; p < N; p += 3) pos.push(p); if (N) pos.push(N);
      if (wl) for (let p = wl; p < N; p += 3) if (p % 3) pos.push(p);
      for (let z = pos.length - 1; z >= 0; z--) { const p = pos[z], bit = rem[p - 1], c = tal[bit]; let nw = p - 1; if (nw % 3 === 0 || nw === N - 1) nw = 0;
        const put = () => { s[7] = (s[7] & 0xffff) | nw << 16; s[8] = mask & ~(1 << bit); push(id); };
        for (let j = 0; j < 7; j++) if (cols[j].length && fits(c, cols[j][cols[j].length - 1])) { s.set(cur); s[j] = add(j, [c]); put(); }
        if (e >= 0 && c % 13 === 12) { s.set(cur); s[e] = enc(0, 0, [c]); put(); }
        if (can(c)) { s.set(cur); s[7] += 1 << 4 * (c / 13 | 0); put(); } }
      // table to table
      for (let i = 0; i < 7; i++) { const u = cols[i], L = u.length; for (let g = 0; g < L; g++) { const c = u[g];
        if (prune && g && !can(u[g - 1])) continue;
        for (let j = 0; j < 7; j++) if (j !== i && cols[j].length && fits(c, cols[j][cols[j].length - 1])) { s.set(cur); s[i] = strip(i, g); s[j] = add(j, u.slice(g)); push(id); }
        if (!g && e >= 0 && c % 13 === 12 && cur[i] >> 22 & 7) { s.set(cur); s[i] = strip(i, 0); s[e] = enc(0, 0, u); push(id); } } }
      for (let i = 0; i < 7; i++) { const u = cols[i]; if (!u.length) continue; const c = u[u.length - 1];
        if (can(c)) { s.set(cur); s[i] = strip(i, u.length - 1); s[7] = cur[7] + (1 << 4 * (c / 13 | 0)); push(id); } }
    }
    const path = []; for (let i = win; i >= 0; i = par[i]) path.unshift(Array.from(pool.subarray(i * 9, i * 9 + 9)));
    return { r: 'yes', n, ms: Date.now() - T0, path };
  }
  /* stock and waste in the order they are drawn */
  function talon(s) { return s.waste.concat(s.stock.slice().reverse()); }
  function encode(s, tal) {
    const a = []; for (let i = 0; i < 7; i++) a.push(enc(i, s.d[i].length, s.u[i])); a.sort((x, y) => x - y);
    let wl = s.waste.length, m = 0; const N = wl + s.stock.length; if (wl % 3 === 0 || wl === N) wl = 0;
    s.waste.concat(s.stock).forEach(c => { m |= 1 << tal.indexOf(c); });
    a.push(s.f[0] | s.f[1] << 4 | s.f[2] << 8 | s.f[3] << 12 | wl << 16, m); return a;
  }
  /* Turns packed positions back into real plays by replaying them under the game's own rules. Null if any step fails. */
  function replay(s, path) {
    const tal = talon(s), out = [];
    for (let i = 1; i < path.length; i++) {
      const want = path[i].join(); let k = 0, t = s, hit = null;
      for (; k < 20; k++) {
        hit = K.tableMoves(t).concat(K.wasteMoves(t)).find(m => encode(K.apply(t, m), tal).join() === want);
        if (hit || !(t.stock.length + t.waste.length)) break;
        t = K.apply(t, 'D');
      }
      if (!hit) return null;
      out.push({ k, m: hit }); s = K.apply(t, hit);
    }
    return K.won(s) ? out : null;
  }
  /* {end:'yes', path} | {end:'no', sure} | {end:'unsure'}. 'sure' is true when a search without the shortcut agrees. */
  function solve(s, ms) {
    let r = search(s, ms, true);
    if (r.r === 'no') {
      r = search(s, ms / 2, false);
      if (r.r !== 'yes') return { end: 'no', sure: r.r === 'no' };
    }
    const path = r.r === 'yes' && replay(s, r.path);
    return path ? { end: 'yes', path } : { end: 'unsure' };
  }

  /* Every position on the last winning lines, so that following the hints never wanders off them. */
  let line = new Map();
  const id = s => JSON.stringify([s.d, s.u, s.f, s.waste, s.stock]);
  function remember(s, path) {
    if (line.size > 4000) line = new Map();
    path.forEach((p, i) => {
      for (let k = p.k; k >= 0; k--) { line.set(id(s), { k, m: p.m, left: path.length - i }); if (k) s = K.apply(s, 'D'); }
      s = K.apply(s, p.m);
    });
  }
  /* Another card for the same place, or another place for the same card. */
  function other(s, m) {
    const c = K.moved(s, m), to = m[m.length - 1], up = x => x[0] === 'f' || x === 'wF';
    return K.tableMoves(s).concat(K.wasteMoves(s)).find(x => x !== m && x[0] !== 'b' && !up(x) &&
      (K.moved(s, x) === c || (!up(m) && x[x.length - 1] === to)));
  }
  function hint(s, ms) {
    let hit = line.get(id(s)), r;
    if (!hit) {
      r = solve(s, ms);
      if (r.end === 'yes') { remember(s, r.path); hit = line.get(id(s)); }
    }
    if (hit) {
      const alt = other(K.after(s, hit.k), hit.m);
      return { k: hit.k, m: hit.m, why: 'solved', left: hit.left, alt: alt ? { k: hit.k, m: alt } : null };
    }
    return Object.assign(K.hint(s), { solve: r.end, sure: r.sure });
  }
  return { solve, hint };
})();
if (typeof module !== 'undefined') { var K = require('./engine.js'); module.exports = Solver; }
