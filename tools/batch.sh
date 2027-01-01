#!/bin/sh
# Runs many bot matches on all cores and prints a combined summary.  usage: tools/batch.sh [matches] [difficulty] [speed] [map]
cd "$(dirname "$0")/.." || exit 1
N=${1:-64}; DIFF=${2:-hard}; SPEED=${3:-quick}; MAP=${4:-three}; CORES=$(nproc); PER=$(( (N + CORES - 1) / CORES ))
OUT=$(mktemp -d)
i=0
while [ $i -lt "$CORES" ]; do
  node tools/simulate.js "$PER" --seed=$((1 + i * PER)) --difficulty="$DIFF" --speed="$SPEED" --map="$MAP" --quiet > "$OUT/$i.txt" 2>&1 &
  i=$((i + 1))
done
wait
node tools/summary.js "$OUT"
rm -r "$OUT"
