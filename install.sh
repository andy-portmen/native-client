#!/usr/bin/env sh
# native-client bootstrap installer (POSIX sh, no dependencies)
#
# 1. uses the system Node.js when it is 7.6+ (the TUI needs 18+, otherwise the
#    line-based plain mode is used automatically)
# 2. otherwise downloads a portable Node.js runtime — with retries, timeouts,
#    SHA-256 verification and a fallback chain of downloaders — and caches it
#    for later runs
# 3. hands over to app/install.js, which performs the actual installation
#
# Environment:
#   NODE_MIRROR   base URL of a Node.js distribution mirror (default nodejs.org)
#   NO_COLOR      disable colored output

set -eu

NODE_VERSION="v26.15.0"
NODE_MIRROR="${NODE_MIRROR:-https://nodejs.org/download/release}"
NODE_BASE_URL="${NODE_MIRROR}/${NODE_VERSION}"

SCRIPT_DIR=$(cd "$(dirname "$0")" && pwd)
APP_DIR="${SCRIPT_DIR}/app"

# --custom-dir is parsed by install.js as well; here it is only needed for the
# OpenBSD unveil hint printed at the end. --no-cache only affects the runtime
# download below; --no-pause skips the final "press any key" wait.
CUSTOM_DIR=
NO_CACHE=
NO_PAUSE=
for arg in "$@"; do
  case "$arg" in
    --custom-dir=*) CUSTOM_DIR=${arg#--custom-dir=} ;;
    --no-cache) NO_CACHE=1 ;;
    --no-pause) NO_PAUSE=1 ;;
  esac
done
: "${CUSTOM_DIR:=${HOME}/.config}"
CUSTOM_DIR=${CUSTOM_DIR%/}

warn() { echo "   $*" >&2; }

# After a UI-launched install (double-click, "open with terminal") the window
# closes as soon as the script exits; wait for a keypress so the summary and
# any error message stay visible. Skipped when I/O is redirected (scripts,
# CI, piped answers), when the parent process is a shell (manual terminal
# use), or when --no-pause is given.
pause_if_needed() {
  [ "${NO_PAUSE}" != "1" ] || return 0
  [ -t 0 ] && [ -t 1 ] || return 0
  # $PPID is set by ash/bash/zsh; dash lacks it (GNU ps fills the gap), and
  # busybox ps has no -p, so /proc is the last resort
  ppid=${PPID:-}
  if [ -z "$ppid" ]; then
    ppid=$(ps -o ppid= -p "$$" 2>/dev/null | tr -d ' \t')
  fi
  parent=
  if [ -n "$ppid" ]; then
    parent=$(ps -o comm= -p "$ppid" 2>/dev/null | tail -n 1)
    if [ -z "$parent" ] && [ -r "/proc/$ppid/comm" ]; then
      parent=$(cat "/proc/$ppid/comm" 2>/dev/null)
    fi
  fi
  parent=$(printf '%s' "$parent" | tr '[:upper:]' '[:lower:]')
  case "$parent" in
    *sh) return 0 ;;  # started from a shell (bash, zsh, fish, dash, ...): no pause
  esac
  printf '\nPress any key to exit...'
  old_stty=$(stty -g </dev/tty 2>/dev/null)
  if [ -n "$old_stty" ]; then
    stty raw -echo </dev/tty 2>/dev/null
    dd bs=1 count=1 </dev/tty >/dev/null 2>&1
    stty "$old_stty" </dev/tty 2>/dev/null
  else
    read -r _pause_key
  fi
  printf '\n'
}

# All exit paths (success or failure) go through finish() so a UI-launched
# install never closes the window before the output has been read.
finish() {
  pause_if_needed
  exit "$1"
}

node_ok() {
  command -v node >/dev/null 2>&1 || return 1
  node -e 'var v=process.versions.node.split(".");process.exit(+v[0]*10000+(+v[1])*100+(+(v[2]||0))>=70600?0:1)' 2>/dev/null
}

# --- download helpers --------------------------------------------------------

# Single attempt with the first available fetcher. Returns 127 when no fetcher
# exists at all, otherwise the fetcher's exit code.
fetch_once() { # url output
  if command -v curl >/dev/null 2>&1; then
    curl -fL --connect-timeout 15 --speed-time 30 --speed-limit 1024 -C - -o "$2" "$1"
  elif command -v wget >/dev/null 2>&1; then
    wget -c -T 15 -O "$2" "$1"
  elif command -v python3 >/dev/null 2>&1; then
    python3 -c 'import sys,urllib.request;urllib.request.urlretrieve(sys.argv[1],sys.argv[2])' "$1" "$2"
  elif command -v node >/dev/null 2>&1; then
    node "${APP_DIR}/installer/download.js" "$1" "$2"
  elif command -v perl >/dev/null 2>&1; then
    perl -MHTTP::Tiny -e 'my $r=HTTP::Tiny->new->get($ARGV[0]);die "HTTP ".$r->{status} unless $r->{success};open my $f,">",$ARGV[1];binmode $f;print $f $r->{content};close $f' "$1" "$2"
  else
    return 127
  fi
}

# fetch_once with retries and a small backoff
fetch() { # url output
  i=1
  while :; do
    fetch_once "$1" "$2" && return 0
    rc=$?
    [ "$rc" -eq 127 ] && return 127
    i=$((i + 1))
    [ "$i" -gt 3 ] && return "$rc"
    warn "download failed (attempt $((i - 1))), retrying..."
    sleep $((i * 2))
  done
}

sha256_of() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d' ' -f1
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | cut -d' ' -f1
  elif command -v openssl >/dev/null 2>&1; then
    openssl dgst -sha256 -r "$1" | cut -d' ' -f1
  elif command -v sha256 >/dev/null 2>&1; then
    sha256 -q "$1"
  else
    return 1
  fi
}

# verify_checksum ARCHIVE SHASUMS_FILE BASENAME — returns 1 on mismatch
verify_checksum() {
  if ! sha256_of "$1" >/dev/null 2>&1; then
    warn "no SHA-256 tool found (sha256sum/shasum/openssl/sha256); skipping verification"
    return 0
  fi
  expected=$(grep -E "^[0-9a-fA-F]{64}[[:space:]]+\*?${3}\$" "$2" | cut -d' ' -f1 | head -n 1)
  if [ -z "$expected" ]; then
    warn "no checksum entry for ${3}; skipping verification"
    return 0
  fi
  actual=$(sha256_of "$1")
  if [ "$actual" != "$expected" ]; then
    warn "checksum mismatch for ${3}"
    warn "expected: ${expected}"
    warn "actual:   ${actual}"
    return 1
  fi
  echo "   checksum OK"
}

print_manual_install() {
  cat >&2 <<'EOF'
error: unable to download Node.js automatically.

Install Node.js manually and re-run this installer:
  macOS    brew install node
  Debian   sudo apt install nodejs
  Fedora   sudo dnf install nodejs
  Arch     sudo pacman -S nodejs
  Alpine   sudo apk add nodejs
  or download from https://nodejs.org/
EOF
}

archive_name() {
  OS_TYPE=$(uname | tr '[:upper:]' '[:lower:]')
  MACHINE_TYPE=$(uname -m)
  case "${OS_TYPE}" in
    linux)
      case "${MACHINE_TYPE}" in
        x86_64) echo "node-${NODE_VERSION}-linux-x64.tar.gz" ;;
        aarch64|arm64) echo "node-${NODE_VERSION}-linux-arm64.tar.gz" ;;
        armv7l) echo "node-${NODE_VERSION}-linux-armv7l.tar.gz" ;;
        ppc64le) echo "node-${NODE_VERSION}-linux-ppc64le.tar.gz" ;;
        s390x) echo "node-${NODE_VERSION}-linux-s390x.tar.gz" ;;
        *) warn "unsupported architecture: ${MACHINE_TYPE}"; return 1 ;;
      esac
      ;;
    darwin)
      case "${MACHINE_TYPE}" in
        x86_64) echo "node-${NODE_VERSION}-darwin-x64.tar.gz" ;;
        arm64) echo "node-${NODE_VERSION}-darwin-arm64.tar.gz" ;;
        *) warn "unsupported architecture: ${MACHINE_TYPE}"; return 1 ;;
      esac
      ;;
    *) warn "unsupported OS: ${OS_TYPE}"; return 1 ;;
  esac
}

# --- preflight ----------------------------------------------------------------

if [ ! -f "${APP_DIR}/install.js" ]; then
  echo "[ERROR] ${APP_DIR}/install.js not found." >&2
  echo "        Extract the release archive first, then run this script from inside" >&2
  echo "        the extracted directory." >&2
  finish 2
fi

TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT
trap 'rm -rf "$TMP_DIR"; exit 130' INT
trap 'rm -rf "$TMP_DIR"; exit 143' TERM

# ~130MB is needed for the archive and the extracted runtime
if command -v df >/dev/null 2>&1; then
  avail_kb=$(df -Pk "$TMP_DIR" 2>/dev/null | awk 'NR==2 {print $4}')
  if [ -n "$avail_kb" ] && [ "$avail_kb" -lt 131072 ] 2>/dev/null; then
    warn "only ${avail_kb}KB of free space in $(dirname "$TMP_DIR"); about 130MB is needed"
  fi
fi

# --- runtime ------------------------------------------------------------------

rc=0
CACHE_ROOT="${XDG_CACHE_HOME:-${HOME}/.cache}/native-client/node/${NODE_VERSION}-$(uname | tr '[:upper:]' '[:lower:]')-$(uname -m)"
CACHE_NODE="${CACHE_ROOT}/bin/node"

if node_ok; then
  echo " -> Using the system Node.js ($(node -v))"
  (cd "${APP_DIR}" && node install.js "$@") || rc=$?
  finish "$rc"
fi

if [ "${NO_CACHE}" != "1" ] && [ -x "${CACHE_NODE}" ]; then
  echo " -> Using the cached Node.js runtime (${CACHE_NODE})"
  NODE_BIN="${CACHE_NODE}"
else
  NAME=$(archive_name) || finish 3
  URL="${NODE_BASE_URL}/${NAME}"
  ARCHIVE="${TMP_DIR}/${NAME}"
  SHASUMS="${TMP_DIR}/SHASUMS256.txt"
  NODE_SRC="${TMP_DIR}/node"

  echo " -> Node.js 7.6+ not found; downloading a portable runtime"
  echo "    ${URL}"

  if fetch "$URL" "$ARCHIVE"; then
    :
  else
    rc=$?
    if [ "$rc" -eq 127 ]; then
      echo "error: no download tool found (tried curl, wget, python3, node, perl)." >&2
      echo >&2
      print_manual_install
    else
      print_manual_install
    fi
    finish 3
  fi

  if fetch "${NODE_BASE_URL}/SHASUMS256.txt" "$SHASUMS" && [ -f "$SHASUMS" ]; then
    if ! verify_checksum "$ARCHIVE" "$SHASUMS" "$NAME"; then
      echo " -> redownloading once"
      rm -f "$ARCHIVE"
      fetch "$URL" "$ARCHIVE" || { print_manual_install; finish 3; }
      verify_checksum "$ARCHIVE" "$SHASUMS" "$NAME" || {
        echo "error: the download is corrupted; check your network and retry." >&2
        finish 3
      }
    fi
  else
    warn "could not download SHASUMS256.txt; skipping checksum verification"
  fi

  mkdir -p "$NODE_SRC"
  if ! tar -xzf "$ARCHIVE" -C "$NODE_SRC" --strip-components=1 2>/dev/null; then
    echo " -> extraction failed; redownloading once"
    rm -rf "$NODE_SRC"
    rm -f "$ARCHIVE"
    fetch "$URL" "$ARCHIVE" || { print_manual_install; finish 3; }
    mkdir -p "$NODE_SRC"
    tar -xzf "$ARCHIVE" -C "$NODE_SRC" --strip-components=1 || {
      echo "error: the archive is corrupt; check your network and retry." >&2
      finish 3
    }
  fi

  NODE_BIN="${NODE_SRC}/bin/node"
  if [ ! -x "$NODE_BIN" ] || ! "$NODE_BIN" -v >/dev/null 2>&1; then
    echo "error: the downloaded Node.js runtime cannot run on this system." >&2
    echo "       Install Node.js with your package manager and re-run this installer:" >&2
    print_manual_install
    finish 3
  fi

  # keep the runtime for the next runs so the download happens only once
  if mkdir -p "${CACHE_ROOT}" 2>/dev/null && cp -R -p "${NODE_SRC}/." "${CACHE_ROOT}/" 2>/dev/null; then
    if [ -x "${CACHE_ROOT}/bin/node" ]; then
      NODE_BIN="${CACHE_ROOT}/bin/node"
      echo " -> runtime cached in ${CACHE_ROOT}"
    fi
  else
    warn "could not cache the runtime; the temporary copy is used for this run"
  fi
fi

# the cached runtime may be unusable (e.g. copied from a different system)
if ! "$NODE_BIN" -v >/dev/null 2>&1; then
  rm -rf "${CACHE_ROOT}"
  echo "error: the cached Node.js runtime cannot run on this system; the cache was removed." >&2
  print_manual_install
  finish 3
fi

echo " -> Running the installer with the downloaded runtime"
(cd "${APP_DIR}" && "$NODE_BIN" install.js --add_node "$@") || rc=$?

# --- OpenBSD hints -------------------------------------------------------------

OS_UNAME=$(uname | tr '[:upper:]' '[:lower:]')
if [ "${OS_UNAME}" = "openbsd" ]; then
  NODE_PATH=$(command -v node || echo "${NODE_BIN}")
  echo
  echo "Note (OpenBSD): Chromium can only run the native host with unveil rules."
  echo "Add the following lines to /etc/chromium/unveil.main:"
  echo
  echo "  # native-client (com.add0n.node) native messaging host"
  echo "  ${NODE_PATH} rx"
  echo "  ${CUSTOM_DIR}/com.add0n.node rx"
fi

finish "$rc"
