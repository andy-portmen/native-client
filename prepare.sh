#!/usr/bin/env sh
# Manual release build: rebuilds the TUI bundle (when the dev dependencies are
# installed) and assembles the release archives into dist/.
set -eu

cd "$(dirname "$0")"

if [ -d node_modules/@clack ]; then
  node build/build-tui.js
else
  echo "note: node_modules not found; the committed installer/tui.bundle.js is used as-is"
fi

sh build/stage.sh
