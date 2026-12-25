#!/bin/bash
# Runs every engine check side by side; about 20 seconds.
cd "$(dirname "$0")/.." || exit 1
pids=()
for part in shuffle shuffle "play 15" "play 15" "play 15" "dead 15" "dead 15" "solve 15" "solve 15" "solve 15"; do node test/engine.test.js $part & pids+=($!); done
bad=0; for p in "${pids[@]}"; do wait "$p" || bad=1; done
[ $bad = 0 ] && echo "all passed" || { echo "FAILED"; exit 1; }
