# Klondike solitaire

Draw-three Klondike for a phone browser. Plain HTML and JavaScript, no build step.

- `index.html`: table, card faces, input, counts saved on the device
- `engine.js`: rules, shuffle, hints, dead-end search
- `solver.js`: full-knowledge solver used by the Hint button; set `PEEK` to `false` in `index.html` to turn it off
- `worker.js`: runs both searches off the page's thread
- `sw.js`, `manifest.json`, `icons/`: make it installable and playable offline; bump `VERSION` in both `sw.js` and `index.html` with every change
- `cards/`: court-card pictures, cropped from Byron Knoll's public-domain Vector Playing Cards (github.com/notpeter/Vector-Playing-Cards)
- `test/run.sh`: engine checks, about 20 seconds

To play locally, run `python3 -m http.server` here and open the address it prints.
