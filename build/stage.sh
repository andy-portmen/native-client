#!/usr/bin/env sh
# Assembles the release packages into dist/ and zips them:
#   dist/linux.zip, dist/mac.zip, dist/windows.zip, dist/src_no_node.zip
# Run from anywhere; paths are resolved relative to the repository root.

set -eu

cd "$(dirname "$0")/.."
ROOT="$PWD"
DIST="$ROOT/dist"

fail() {
  echo "error: $1" >&2
  exit 1
}

[ -f "$ROOT/installer/tui.bundle.js" ] || fail "installer/tui.bundle.js is missing; run: npm install && npm run build:tui"
[ -f "$ROOT/install.sh" ] || fail "install.sh is missing"
[ -f "$ROOT/platforms/windows/install.bat" ] || fail "platforms/windows/install.bat is missing"

rm -rf "$DIST"
mkdir -p "$DIST"

# copy the shared installer into a package's app/ directory and write the
# packaged entry point
copy_app() {
  dst="$1"
  mkdir -p "$dst/app/installer"
  cp "$ROOT"/installer/*.js "$dst/app/installer/"
  cp "$ROOT"/config.js "$ROOT"/host.js "$ROOT"/messaging.js "$dst/app/"
  printf '%s\n' "'use strict';" \
    '// Packaged entry point.' \
    "require('./installer/cli.js').main();" > "$dst/app/install.js"
}

pkg_unix() { # linux | mac
  pkg="$DIST/$1"
  mkdir -p "$pkg"
  copy_app "$pkg"
  cp "$ROOT/install.sh" "$pkg/"
  cp "$ROOT/platforms/$1/ReadMe.txt" "$pkg/ReadMe.txt"
  cp "$ROOT/platforms/$1/uninstall.sh" "$pkg/uninstall.sh"
  chmod 0755 "$pkg/install.sh" "$pkg/uninstall.sh"
  (cd "$pkg" && zip -9 -q -r "$DIST/$1.zip" .)
}

pkg_unix linux
pkg_unix mac

pkg="$DIST/windows"
mkdir -p "$pkg"
copy_app "$pkg"
cp "$ROOT/platforms/windows/install.bat" "$pkg/"
cp "$ROOT/platforms/windows/uninstall.bat" "$pkg/"
cp "$ROOT/platforms/windows/ReadMe.txt" "$pkg/ReadMe.txt"
(cd "$pkg" && zip -9 -q -r "$DIST/windows.zip" .)

# source archive: installable on unix, no runtime bundled
src="$DIST/src"
mkdir -p "$src"
copy_app "$src"
cp "$ROOT/install.sh" "$src/"
cp "$ROOT/README.md" "$ROOT/COPYING" "$src/"
chmod 0755 "$src/install.sh"
(cd "$src" && zip -9 -q -r "$DIST/src_no_node.zip" .)

# remove the staging trees; only the archives remain
rm -rf "$pkg" "$src" "$DIST/linux" "$DIST/mac"

echo "built: dist/linux.zip dist/mac.zip dist/windows.zip dist/src_no_node.zip"
