/* Runs the slow searches off the page's own thread. */
importScripts('engine.js', 'solver.js');
onmessage = e => {
  const q = e.data;
  postMessage({ id: q.id, out: q.ask === 'solve' ? Solver.hint(q.s, 3000) : q.ask === 'hint' ? K.hint(q.s) : K.search(q.s, 60000) });
};
