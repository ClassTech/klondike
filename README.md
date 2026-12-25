# Klondike solitaire

Draw-three Klondike for a phone browser. Plain HTML and JavaScript, no build step.

- `index.html`: table, card faces, input, counts saved on the device
- `engine.js`: rules, shuffle, hints, dead-end search (also runs as the page's worker)
- `sw.js`, `manifest.json`, `icons/`: make it installable and playable offline; bump `VERSION` in `sw.js` with every change
- `cards/`: court-card pictures, cropped from Byron Knoll's public-domain Vector Playing Cards (github.com/notpeter/Vector-Playing-Cards)
- `test/run.sh`: engine checks, about 20 seconds

To play locally, run `python3 -m http.server` here and open the address it prints.
