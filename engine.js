/* Klondike rules, shuffle, hints and dead-end detection. No DOM: shared by the page, its worker and the tests.
   card = suit*13 + rank   suits 0 spades, 1 hearts, 2 clubs, 3 diamonds   rank 0 = ace .. 12 = king
   state = {d: face-down cards per column, u: face-up cards per column, stock, waste, f: cards built per suit, pass}
   (the top card of every pile is the last item)
   moves: 'D' draw or turn the waste over, 'wF' waste to foundation, 'w3' waste to column 3,
          'f2' column 2 to foundation, 't25d' five cards from column 2 to column 13 style: t<from><count base 36><to>,
          'b14' foundation of suit 1 back to column 4 */
'use strict';
var K = (function () {
  var rank = function (c) { return c % 13; }, suit = function (c) { return c / 13 | 0; };
  var red = function (c) { return suit(c) & 1; };
  var last = function (a) { return a[a.length - 1]; };

  /* Fair integer below n: the operating system's cryptographic generator, with rejection sampling so no value is favoured. */
  function below(n) {
    var box = new Uint32Array(1), limit = Math.floor(4294967296 / n) * n;
    do { crypto.getRandomValues(box); } while (box[0] >= limit);
    return box[0] % n;
  }
  /* Fisher-Yates: each of the 52! orders is equally likely. Nothing is filtered or re-dealt. */
  function shuffle(rnd) {
    var a = [], i, j, x; rnd = rnd || below;
    for (i = 0; i < 52; i++) a.push(i);
    for (i = 51; i > 0; i--) { j = rnd(i + 1); x = a[i]; a[i] = a[j]; a[j] = x; }
    return a;
  }
  function deal(deck) {
    var s = { d: [], u: [], stock: [], waste: [], f: [0, 0, 0, 0], pass: 0 }, n = 0, c, r;
    for (c = 0; c < 7; c++) { s.d.push([]); s.u.push([]); }
    for (r = 0; r < 7; r++) for (c = r; c < 7; c++) (r === c ? s.u : s.d)[c].push(deck[n++]);
    s.stock = deck.slice(n).reverse();
    return s;
  }
  function copy(s) {
    return { d: s.d.slice(), u: s.u.slice(), stock: s.stock, waste: s.waste, f: s.f.slice(), pass: s.pass };
  }
  function fits(s, card, col) {
    var u = s.u[col];
    if (!u.length) return !s.d[col].length && rank(card) === 12;
    var t = last(u);
    return red(t) !== red(card) && rank(t) === rank(card) + 1;
  }
  function builds(s, card) { return s.f[suit(card)] === rank(card); }
  function legal(s, m) {
    var a = +m[1], n, to;
    if (m === 'D') return s.stock.length + s.waste.length > 0;
    if (m === 'wF') return s.waste.length > 0 && builds(s, last(s.waste));
    if (m[0] === 'w') return s.waste.length > 0 && fits(s, last(s.waste), a);
    if (m[0] === 'f') return s.u[a].length > 0 && builds(s, last(s.u[a]));
    if (m[0] === 'b') return s.f[a] > 0 && fits(s, a * 13 + s.f[a] - 1, +m[2]);
    n = parseInt(m[2], 36); to = +m[3];
    return a !== to && n > 0 && n <= s.u[a].length && fits(s, s.u[a][s.u[a].length - n], to);
  }
  function take(s, col, n) {
    var u = s.u[col], got = u.slice(u.length - n);
    s.u[col] = u.slice(0, u.length - n);
    if (!s.u[col].length && s.d[col].length) {
      s.u[col] = [last(s.d[col])]; s.d[col] = s.d[col].slice(0, -1);
    }
    return got;
  }
  /* Returns a new state; never changes the one given. */
  function apply(s0, m) {
    var s = copy(s0), a = +m[1], n, c;
    if (m === 'D') {
      if (s.stock.length) {
        n = Math.min(3, s.stock.length);
        s.waste = s.waste.concat(s.stock.slice(-n).reverse()); s.stock = s.stock.slice(0, -n);
      } else { s.stock = s.waste.slice().reverse(); s.waste = []; s.pass++; }
    } else if (m[0] === 'w') {
      c = last(s.waste); s.waste = s.waste.slice(0, -1);
      if (m[1] === 'F') s.f[suit(c)]++; else s.u[a] = s.u[a].concat(c);
    } else if (m[0] === 'f') { c = take(s, a, 1)[0]; s.f[suit(c)]++; }
    else if (m[0] === 'b') { s.f[a]--; s.u[+m[2]] = s.u[+m[2]].concat(a * 13 + s.f[a]); }
    else { c = take(s, a, parseInt(m[2], 36)); s.u[+m[3]] = s.u[+m[3]].concat(c); }
    return s;
  }
  function won(s) { return s.f[0] + s.f[1] + s.f[2] + s.f[3] === 52; }
  function hidden(s) { var n = 0, i; for (i = 0; i < 7; i++) n += s.d[i].length; return n; }

  /* Every position the stock can be turned to from here, as [{k: draws needed, s: state}], one per different waste top. */
  function turns(s, known) {
    var out = [{ k: 0, s: s }], seen = {}, t = s, k = 0;
    if (!known || !(s.stock.length + s.waste.length)) return out;
    seen[s.waste.length] = 1;
    while (k < 40) {
      t = apply(t, 'D'); k++;
      if (seen[t.waste.length]) { if (t.pass > s.pass) break; continue; }
      seen[t.waste.length] = 1;
      if (t.waste.length) out.push({ k: k, s: t });
    }
    return out;
  }
  function tableMoves(s) {
    var out = [], a, b, n, u, empty, c;
    for (a = 0; a < 7; a++) if (s.u[a].length && builds(s, last(s.u[a]))) out.push('f' + a);
    for (a = 0; a < 7; a++) {
      u = s.u[a]; empty = false;
      for (n = u.length; n > 0; n--) for (b = 0; b < 7; b++) {
        if (a === b || !fits(s, u[u.length - n], b)) continue;
        if (!s.u[b].length) { if (empty || (n === u.length && !s.d[a].length)) continue; empty = true; }
        out.push('t' + a + n.toString(36) + b);
      }
    }
    for (c = 0; c < 4; c++) if (s.f[c] > 1) for (b = 0; b < 7; b++)
      if (s.u[b].length && fits(s, c * 13 + s.f[c] - 1, b)) out.push('b' + c + b);
    return out;
  }
  function wasteMoves(s) {
    var out = [], b, c, empty = false;
    if (!s.waste.length) return out;
    c = last(s.waste);
    if (builds(s, c)) out.push('wF');
    for (b = 0; b < 7; b++) if (fits(s, c, b)) {
      if (!s.u[b].length) { if (empty) continue; empty = true; }
      out.push('w' + b);
    }
    return out;
  }
  /* Moves with the draws needed to reach them: [{k, m, s: state after}] */
  function steps(s, known) {
    var out = tableMoves(s).map(function (m) { return { k: 0, m: m, s: apply(s, m) }; });
    turns(s, known).forEach(function (t) {
      wasteMoves(t.s).forEach(function (m) { out.push({ k: t.k, m: m, s: apply(t.s, m) }); });
    });
    return out;
  }
  function key(s) {
    var cols = [], i;
    for (i = 0; i < 7; i++) cols.push(s.d[i].length + ':' + s.u[i].join());
    return cols.sort().join('|') + '/' + s.f.join() + '/' + s.waste.length;
  }
  /* Is there any order of moves that turns over another face-down card (or, once none are left, wins)?
     Returns {end:'yes', path} , {end:'no'} when every position was tried, or {end:'unsure'} when the budget ran out. */
  function search(s, budget) {
    var goalDown = hidden(s), seen = {}, stack = [{ s: s, up: null, k: 0, m: null }], n = 0, x, i, next, path, y;
    seen[key(s)] = 1;
    while (stack.length) {
      x = stack.pop();
      if (++n > budget) return { end: 'unsure' };
      next = forced(x.s) || steps(x.s, true);
      for (i = next.length - 1; i >= 0; i--) {
        y = next[i];
        if (goalDown ? hidden(y.s) < goalDown : won(y.s)) {
          path = [y];
          for (; x.up; x = x.up) path.unshift(x);
          return { end: 'yes', path: path.map(function (p) { return { k: p.k, m: p.m }; }) };
        }
      }
      /* pushed in reverse so foundation moves are explored first */
      next.sort(function (p, q) { return rate(p) - rate(q); });
      next.forEach(function (p) {
        var h = key(p.s);
        if (!seen[h]) { seen[h] = 1; p.up = x; stack.push(p); }
      });
    }
    return { end: 'no' };
  }
  /* A table card that can go up without ever being missed is always worth playing first, so nothing else need be tried. */
  function forced(s) {
    var i, c;
    for (i = 0; i < 7; i++) if (s.u[i].length) {
      c = last(s.u[i]);
      if (builds(s, c) && safe(s, c)) return [{ k: 0, m: 'f' + i, s: apply(s, 'f' + i) }];
    }
    return null;
  }
  function rate(p) {
    return p.m[0] === 'f' || p.m === 'wF' ? 100 - p.k : p.m[0] === 'w' ? 50 - p.k : p.m[0] === 't' ? 20 : 0;
  }

  /* A foundation play that can never be regretted: no card still in play could need this one to sit on. */
  function safe(s, c) {
    var r = rank(c), o = red(c) ? [0, 2] : [1, 3];
    return r < 2 || (s.f[o[0]] >= r && s.f[o[1]] >= r);
  }
  function moved(s, m) {
    var u;
    if (m[0] === 'w') return last(s.waste);
    if (m[0] === 'f') return last(s.u[+m[1]]);
    if (m[0] === 'b') return +m[1] * 13 + s.f[+m[1]] - 1;
    u = s.u[+m[1]]; return u[u.length - parseInt(m[2], 36)];
  }
  function after(s, k) { while (k-- > 0) s = apply(s, 'D'); return s; }

  /* Shortest lines that turn over a face-down card, using only what the player has seen. */
  function plans(s, known) {
    var down = hidden(s), seen = {}, level = [{ s: s, path: [], cost: 0 }], found = [], depth, next, i, n = 0, stop = 9;
    seen[key(s)] = 1;
    for (depth = 1; depth <= stop && level.length && n < 3000; depth++) {
      next = [];
      for (i = 0; i < level.length && n < 3000; i++) {
        n++;
        steps(level[i].s, known).forEach(function (p) {
          var x = level[i], h, q = { s: p.s, path: x.path.concat({ k: p.k, m: p.m }), cost: x.cost + cost(x.s, p) }, c, j;
          if (hidden(p.s) < down) {
            c = +p.m[1]; j = p.m[0] === 'f' || p.m[0] === 't' ? s.d[c].length : 0;
            q.col = c; q.under = j; q.score = j * 2 + (j === 1 && kingWaits(p.s, known) ? 3 : 0) - q.cost;
            found.push(q); stop = Math.min(stop, depth + 1);
          } else { h = key(p.s); if (!seen[h]) { seen[h] = 1; next.push(q); } }
        });
      }
      level = next;
    }
    found.sort(function (a, b) { return b.score - a.score; });
    return found;
  }
  function cost(s, p) {
    var c = moved(after(s, p.k), p.m), v = 3 + (p.k ? 1 : 0);
    if (p.m[0] === 'w' && p.m !== 'wF') v -= 1;
    if ((p.m[0] === 'f' || p.m === 'wF') && !safe(s, c)) v += 2;
    if (p.m[0] === 'b') v += 3;
    return v;
  }
  function kingWaits(s, known) {
    var i, w = known ? s.waste.concat(s.stock) : s.waste.slice(-1);
    for (i = 0; i < 7; i++) if (s.d[i].length && rank(s.u[i][0]) === 12) return true;
    return w.some(function (c) { return rank(c) === 12; });
  }

  /* The best play. Returns {k, m, why, col, under, alt} or {none:true}.
     k = draws before the play; m = 'D' when drawing itself is the advice; alt = the play it was preferred to. */
  function hint(s) {
    var known = s.pass > 0 || !s.stock.length, i, c, p, best, alt, w, r;
    if (won(s)) return { none: true };
    for (i = 0; i < 7; i++) if (s.u[i].length) {
      c = last(s.u[i]);
      if (builds(s, c) && safe(s, c)) return { k: 0, m: 'f' + i, why: 'safe' };
    }
    if (s.waste.length && builds(s, last(s.waste)) && safe(s, last(s.waste))) return { k: 0, m: 'wF', why: 'up' };
    if (!hidden(s)) {
      r = search(s, 20000);
      if (r.end === 'yes') return { k: r.path[0].k, m: r.path[0].m, why: 'win', path: r.path };
      return r.end === 'no' ? { none: true } : { k: 0, m: 'D', why: 'unsure' };
    }
    p = plans(s, known);
    if (p.length) {
      best = p[0];
      alt = p.filter(function (q) { return rival(s, best, q); })[0];
      return { k: best.path[0].k, m: best.path[0].m, why: 'flip', col: best.col, under: best.under, steps: best.path.length,
        path: best.path, alt: alt ? { k: alt.path[0].k, m: alt.path[0].m, col: alt.col, under: alt.under, steps: alt.path.length } : null };
    }
    if (!known) {
      w = wasteMoves(s).filter(function (m) { return m !== 'wF' && s.u[+m[1]].length; });
      if (w.length) return { k: 0, m: w[0], why: 'waste', alt: w[1] ? { k: 0, m: w[1] } : null };
      return search(s, 6000).end === 'no' ? { none: true } : { k: 0, m: 'D', why: 'draw' };
    }
    r = search(s, 60000);
    if (r.end === 'yes') return { k: r.path[0].k, m: r.path[0].m, why: 'long', steps: r.path.length, path: r.path };
    return r.end === 'no' ? { none: true } : { k: 0, m: 'D', why: 'unsure' };
  }
  /* Two plays compete when they use the same card, or want the same place, or one opens a different column at once. */
  function rival(s, a, b) {
    var x = a.path[0], y = b.path[0];
    if (x.m === y.m && x.k === y.k) return false;
    if (y.k !== x.k) return false;
    var sx = after(s, x.k), cx = moved(sx, x.m), cy = moved(sx, y.m);
    return cx === cy || last(x.m) === last(y.m) || (a.path.length === 1 && b.path.length === 1);
  }
  return { rank: rank, suit: suit, red: red, below: below, shuffle: shuffle, deal: deal, legal: legal, apply: apply, won: won,
    hidden: hidden, search: search, hint: hint, plans: plans, moved: moved, after: after, wasteMoves: wasteMoves, tableMoves: tableMoves, safe: safe };
})();
if (typeof module !== 'undefined') module.exports = K;
if (typeof WorkerGlobalScope !== 'undefined') self.onmessage = function (e) {
  var q = e.data;
  self.postMessage({ id: q.id, out: q.ask === 'hint' ? K.hint(q.s) : K.search(q.s, 60000) });
};
