'use strict';

// Native messaging targets per platform.
//
// target = {
//   key, label, family ('chrome' | 'firefox'),
//   kind: 'manifest' | 'registry' | 'flatpak',
//   manifestDirs: [dir, ...],   // unix: directories receiving com.add0n.node.json
//   regKey: 'HKCU\\...',        // windows: registry key pointing at the manifest
//   flatpakAppId,               // flatpak only
//   detect: [path, ...]         // best-effort "is this browser installed?" hints
// }

const path = require('path');
const os = require('os');
const fs = require('fs');

const HOST_NAME = 'com.add0n.node';

function home(env) {
  return env.HOME || os.homedir();
}

function xdgConfig(env) {
  return env.XDG_CONFIG_HOME || path.join(home(env), '.config');
}

// --- Linux (and other unix, e.g. OpenBSD) --------------------------------

function linuxTargets(env) {
  const h = home(env);
  const cfg = xdgConfig(env);
  return [
    {
      key: 'google-chrome', label: 'Google Chrome', family: 'chrome', kind: 'manifest',
      manifestDirs: [path.join(cfg, 'google-chrome', 'NativeMessagingHosts')],
      detect: [path.join(cfg, 'google-chrome')]
    },
    {
      key: 'chromium', label: 'Chromium', family: 'chrome', kind: 'manifest',
      manifestDirs: [path.join(cfg, 'chromium', 'NativeMessagingHosts')],
      detect: [path.join(cfg, 'chromium')]
    },
    {
      key: 'vivaldi', label: 'Vivaldi', family: 'chrome', kind: 'manifest',
      manifestDirs: [path.join(cfg, 'vivaldi', 'NativeMessagingHosts')],
      detect: [path.join(cfg, 'vivaldi')]
    },
    {
      key: 'brave', label: 'Brave', family: 'chrome', kind: 'manifest',
      manifestDirs: [path.join(cfg, 'BraveSoftware', 'Brave-Browser', 'NativeMessagingHosts')],
      detect: [path.join(cfg, 'BraveSoftware')]
    },
    {
      key: 'microsoft-edge', label: 'Microsoft Edge', family: 'chrome', kind: 'manifest',
      manifestDirs: [path.join(cfg, 'microsoftedge', 'NativeMessagingHosts')],
      detect: [path.join(cfg, 'microsoftedge')]
    },
    {
      key: 'comet', label: 'Perplexity Comet', family: 'chrome', kind: 'manifest',
      manifestDirs: [path.join(cfg, 'comet', 'NativeMessagingHosts')],
      detect: [path.join(cfg, 'comet')]
    },
    {
      // Firefox 147+ follows the XDG Base Directory specification and looks in
      // $XDG_CONFIG_HOME/mozilla; older versions look in ~/.mozilla. Write to
      // both locations so both generations find the manifest.
      key: 'firefox', label: 'Mozilla Firefox', family: 'firefox', kind: 'manifest',
      manifestDirs: [
        path.join(h, '.mozilla', 'native-messaging-hosts'),
        path.join(cfg, 'mozilla', 'native-messaging-hosts')
      ],
      detect: [path.join(h, '.mozilla')]
    },
    {
      key: 'waterfox', label: 'Waterfox', family: 'firefox', kind: 'manifest',
      manifestDirs: [path.join(h, '.waterfox', 'native-messaging-hosts')],
      detect: [path.join(h, '.waterfox')]
    },
    {
      key: 'tor-browser', label: 'Tor Browser', family: 'firefox', kind: 'manifest',
      manifestDirs: [path.join(
        h, '.tor-browser', 'app', 'Browser', 'TorBrowser', 'Data', 'Browser', '.mozilla', 'native-messaging-hosts'
      )],
      detect: [path.join(h, '.tor-browser')]
    },
    {
      key: 'thunderbird', label: 'Thunderbird', family: 'firefox', kind: 'manifest',
      manifestDirs: [path.join(h, '.thunderbird', 'native-messaging-hosts')],
      detect: [path.join(h, '.thunderbird')]
    }
  ];
}

// --- macOS ----------------------------------------------------------------

function macTargets(env) {
  const h = home(env);
  const LAS = path.join(h, 'Library', 'Application Support');
  return [
    {
      key: 'google-chrome', label: 'Google Chrome', family: 'chrome', kind: 'manifest',
      manifestDirs: [path.join(LAS, 'Google', 'Chrome', 'NativeMessagingHosts')],
      detect: [path.join(LAS, 'Google', 'Chrome')]
    },
    {
      key: 'chromium', label: 'Chromium', family: 'chrome', kind: 'manifest',
      manifestDirs: [path.join(LAS, 'Chromium', 'NativeMessagingHosts')],
      detect: [path.join(LAS, 'Chromium')]
    },
    {
      key: 'vivaldi', label: 'Vivaldi', family: 'chrome', kind: 'manifest',
      manifestDirs: [path.join(LAS, 'Vivaldi', 'NativeMessagingHosts')],
      detect: [path.join(LAS, 'Vivaldi')]
    },
    {
      key: 'brave', label: 'Brave', family: 'chrome', kind: 'manifest',
      manifestDirs: [path.join(LAS, 'BraveSoftware', 'Brave-Browser', 'NativeMessagingHosts')],
      detect: [path.join(LAS, 'BraveSoftware')]
    },
    {
      key: 'microsoft-edge', label: 'Microsoft Edge', family: 'chrome', kind: 'manifest',
      manifestDirs: [path.join(LAS, 'Microsoft Edge', 'NativeMessagingHosts')],
      detect: [path.join(LAS, 'Microsoft Edge')]
    },
    {
      key: 'comet', label: 'Perplexity Comet', family: 'chrome', kind: 'manifest',
      manifestDirs: [path.join(LAS, 'Comet', 'NativeMessagingHosts')],
      detect: [path.join(LAS, 'Comet')]
    },
    {
      key: 'helium', label: 'Helium', family: 'chrome', kind: 'manifest',
      manifestDirs: [path.join(LAS, 'net.imput.helium', 'NativeMessagingHosts')],
      detect: [path.join(LAS, 'net.imput.helium')]
    },
    {
      key: 'firefox', label: 'Mozilla Firefox', family: 'firefox', kind: 'manifest',
      manifestDirs: [path.join(LAS, 'Mozilla', 'NativeMessagingHosts')],
      detect: [path.join(LAS, 'Mozilla')]
    },
    {
      key: 'waterfox', label: 'Waterfox', family: 'firefox', kind: 'manifest',
      manifestDirs: [path.join(LAS, 'Waterfox', 'NativeMessagingHosts')],
      detect: [path.join(LAS, 'Waterfox')]
    },
    {
      key: 'tor-browser', label: 'Tor Browser', family: 'firefox', kind: 'manifest',
      manifestDirs: [path.join(LAS, 'TorBrowser-Data', 'Browser', 'Mozilla', 'NativeMessagingHosts')],
      detect: [path.join(LAS, 'TorBrowser-Data')]
    },
    {
      key: 'thunderbird', label: 'Thunderbird', family: 'firefox', kind: 'manifest',
      manifestDirs: [path.join(LAS, 'Thunderbird', 'NativeMessagingHosts')],
      detect: [path.join(LAS, 'Thunderbird')]
    }
  ];
}

// --- Windows ---------------------------------------------------------------

// Build Windows paths as plain strings (path.join would mix separators when
// the installer runs on a non-Windows host, e.g. in tests or cygwin).
function winPath() {
  const args = Array.prototype.slice.call(arguments);
  return args.join('\\').replace(/\\+/g, '\\');
}

function windowsTargets(env) {
  const lad = env.LOCALAPPDATA || winPath(env.HOME || 'C:', 'Users', 'Default', 'AppData', 'Local');
  const pf = env.ProgramFiles || 'C:\\Program Files';
  const pf86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  return [
    {
      key: 'google-chrome', label: 'Google Chrome', family: 'chrome', kind: 'registry',
      regKey: 'HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\' + HOST_NAME,
      detect: [
        winPath(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        winPath(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        winPath(lad, 'Google', 'Chrome', 'Application', 'chrome.exe')
      ]
    },
    {
      key: 'chromium', label: 'Chromium', family: 'chrome', kind: 'registry',
      regKey: 'HKCU\\Software\\Chromium\\NativeMessagingHosts\\' + HOST_NAME,
      detect: [winPath(lad, 'Chromium', 'Application', 'chrome.exe')]
    },
    {
      key: 'microsoft-edge', label: 'Microsoft Edge', family: 'chrome', kind: 'registry',
      regKey: 'HKCU\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\' + HOST_NAME,
      detect: [
        winPath(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        winPath(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        winPath(lad, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
      ]
    },
    {
      key: 'comet', label: 'Perplexity Comet', family: 'chrome', kind: 'registry',
      regKey: 'HKCU\\Software\\Comet\\NativeMessagingHosts\\' + HOST_NAME,
      detect: [winPath(lad, 'Perplexity', 'Comet', 'Application', 'comet.exe')]
    },
    {
      key: 'firefox', label: 'Mozilla Firefox', family: 'firefox', kind: 'registry',
      regKey: 'HKCU\\Software\\Mozilla\\NativeMessagingHosts\\' + HOST_NAME,
      detect: [
        winPath(pf, 'Mozilla Firefox', 'firefox.exe'),
        winPath(pf86, 'Mozilla Firefox', 'firefox.exe')
      ]
    },
    {
      key: 'waterfox', label: 'Waterfox', family: 'firefox', kind: 'registry',
      regKey: 'HKCU\\Software\\Waterfox\\NativeMessagingHosts\\' + HOST_NAME,
      detect: [
        winPath(pf, 'Waterfox', 'waterfox.exe'),
        winPath(lad, 'Waterfox', 'waterfox.exe')
      ]
    },
    {
      key: 'thunderbird', label: 'Thunderbird', family: 'firefox', kind: 'registry',
      regKey: 'HKCU\\Software\\Thunderbird\\NativeMessagingHosts\\' + HOST_NAME,
      detect: [
        winPath(pf, 'Mozilla Thunderbird', 'thunderbird.exe'),
        winPath(pf86, 'Mozilla Thunderbird', 'thunderbird.exe')
      ]
    }
  ];
}

function getTargets(platform, env) {
  if (platform === 'win32') return windowsTargets(env);
  if (platform === 'darwin') return macTargets(env);
  // linux, openbsd, freebsd, ... all use the unix layout
  return linuxTargets(env);
}

// --- Flatpak browsers ------------------------------------------------------

const FLATPAK_BROWSERS = {
  'com.google.Chrome': {
    path: 'config/google-chrome/NativeMessagingHosts',
    type: 'chrome',
    name: 'Google Chrome (Flatpak)'
  },
  'org.chromium.Chromium': {
    path: 'config/chromium/NativeMessagingHosts',
    type: 'chrome',
    name: 'Chromium (Flatpak)'
  },
  'com.opera.Opera': {
    path: 'config/google-chrome/NativeMessagingHosts',
    type: 'chrome',
    name: 'Opera (Flatpak)'
  },
  'com.brave.Browser': {
    path: 'config/BraveSoftware/Brave-Browser/NativeMessagingHosts',
    type: 'chrome',
    name: 'Brave (Flatpak)'
  },
  'com.microsoft.Edge': {
    path: 'config/microsoftedge/NativeMessagingHosts',
    type: 'chrome',
    name: 'Microsoft Edge (Flatpak)'
  },
  'com.vivaldi.Vivaldi': {
    path: 'config/vivaldi/NativeMessagingHosts',
    type: 'chrome',
    name: 'Vivaldi (Flatpak)'
  },
  'io.github.ungoogled_software.ungoogled_chromium': {
    path: 'config/chromium/NativeMessagingHosts',
    type: 'chrome',
    name: 'Ungoogled Chromium (Flatpak)'
  },
  'org.mozilla.firefox': {
    path: '.mozilla/native-messaging-hosts',
    xdgPath: 'config/mozilla/native-messaging-hosts',
    type: 'firefox',
    name: 'Firefox (Flatpak)'
  },
  'io.gitlab.librewolf-community': {
    path: '.librewolf/native-messaging-hosts',
    type: 'firefox',
    name: 'LibreWolf (Flatpak)'
  }
};

function defaultFlatpakRunner() {
  const cp = require('child_process');
  return args => cp.execFileSync(args[0], args.slice(1), {encoding: 'utf8'});
}

// Detect installed Flatpak browsers; returns [] when flatpak is unavailable.
// `run` is injectable for tests.
function discoverFlatpak(env, run) {
  let output;
  try {
    run = run || defaultFlatpakRunner();
    output = String(run(['flatpak', 'list', '--app', '--columns=application'])).trim();
  }
  catch (e) {
    return [];
  }
  const h = home(env);
  return output.split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0)
    .map(appId => {
      const b = FLATPAK_BROWSERS[appId];
      if (!b) return null;
      const rels = [b.path].concat(b.xdgPath ? [b.xdgPath] : []);
      const dirs = rels.map(rel => path.join(h, '.var', 'app', appId, rel));
      return {
        key: 'flatpak-' + appId,
        label: b.name,
        family: b.type,
        kind: 'flatpak',
        flatpakAppId: appId,
        manifestDirs: dirs,
        detect: dirs
      };
    })
    .filter(Boolean);
}

// Best-effort detection: true when one of the hints exists, false when none
// does, null when we cannot tell.
function isDetected(target, fsMod) {
  fsMod = fsMod || fs;
  if (!target.detect || target.detect.length === 0) return null;
  for (const p of target.detect) {
    if (fsMod.existsSync(p)) return true;
  }
  return false;
}

module.exports = {
  HOST_NAME,
  FLATPAK_BROWSERS,
  getTargets,
  discoverFlatpak,
  isDetected
};
