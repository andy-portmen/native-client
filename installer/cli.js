'use strict';

// Installer entry point. Parses the command line, picks a front-end
// (TUI / plain / non-interactive), builds the selection and drives the core.
//
// Front-end decision table:
//   --yes or --browsers/--products/--*-ids given  → non-interactive
//   --plain                                       → plain (line-based) mode
//   --tui and a TTY                               → TUI (clack)
//   a TTY and Node 18+                            → TUI
//   a TTY and Node 7.6–17                         → plain mode
//   no TTY and no flags                           → non-interactive defaults
//
// Exit codes: 0 success, 1 some targets failed, 2 usage error, 3 environment.

const path = require('path');

const selection = require('./selection');
const targetsMod = require('./targets');
const reportMod = require('./report');
const core = require('./core');
const config = require('../config.js');

// node version gates
const PLAIN_MIN = [7, 6];   // plain mode and the shared core
const TUI_MIN = [18, 0];    // @clack/prompts

function parseNodeVersion(v) {
  const m = /^(\d+)\.(\d+)(?:\.(\d+))?/.exec(v || '');
  return [+(m && m[1] || 0), +(m && m[2] || 0), +(m && m[3] || 0)];
}

function atLeast(version, min) {
  for (let i = 0; i < min.length; i++) {
    if (version[i] !== min[i]) return version[i] > min[i];
  }
  return true;
}

const NODE_VERSION = parseNodeVersion(process.versions.node);

// --- arguments -------------------------------------------------------------

const VALUE_FLAGS = {
  browsers: 1, products: 1, chromium_ids: 1, firefox_ids: 1, custom_dir: 1, log: 1
};
const BOOL_FLAGS = {
  tui: 1, plain: 1, yes: 1, advanced: 1, dry_run: 1, list: 1, uninstall: 1,
  verbose: 1, quiet: 1, no_color: 1, no_cache: 1, no_pause: 1,
  add_node: 1, help: 1, version: 1
};

function parseArgs(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') {
      flags.help = true;
    }
    else if (a === '-y') {
      flags.yes = true;
    }
    else if (a === '--version') {
      flags.version = true;
    }
    else if (a.indexOf('--') === 0) {
      const eq = a.indexOf('=');
      const name = eq === -1 ? a.slice(2) : a.slice(2, eq);
      const value = eq === -1 ? undefined : a.slice(eq + 1);
      const key = name.replace(/-/g, '_');
      if (VALUE_FLAGS[key]) {
        if (value === undefined) {
          if (i + 1 < argv.length && argv[i + 1].charAt(0) !== '-') {
            flags[key] = argv[++i];
          }
          else {
            return {error: 'missing value for --' + name};
          }
        }
        else {
          flags[key] = value;
        }
      }
      else if (BOOL_FLAGS[key]) {
        flags[key] = value === 'false' ? false : true;
      }
      else {
        return {error: 'unknown option: ' + a};
      }
    }
    else {
      return {error: 'unexpected argument: ' + a};
    }
  }
  return {flags};
}

function usage() {
  console.log([
    'native-client installer v' + config.version + ' — installs the native messaging host',
    '',
    'Usage: install.sh [options]        (or: node install.js [options])',
    '',
    'Options:',
    '  --tui                       force the interactive TUI (checkboxes)',
    '  --plain                     force the line-based plain mode (Node 7.6+)',
    '  -y, --yes                   non-interactive; install everything by default',
    '  --browsers=a,b              only these browsers (keys or names; a family name',
    '                              such as "chrome" or "firefox" selects the whole family)',
    '  --products=a,b              only these products (extension IDs or name fragments)',
    '  --advanced                  show the custom extension ID prompts',
    '  --chromium-ids=...          extra Chromium IDs to allow (advanced)',
    '  --firefox-ids=...           extra Firefox IDs to allow (advanced)',
    '  --custom-dir=DIR            root directory for the host application',
    '  --uninstall                 remove every manifest, registry entry and the host app',
    '  --dry-run                   show what would be written, touch nothing',
    '  --list                      list supported browsers and products, then exit',
    '  --log=FILE                  append a JSON report of the installation',
    '  --verbose / --quiet         more or less output',
    '  --no-color                  disable colors',
    '  -h, --help                  this help',
    '  --version                   print the version',
    '',
    'The bootstrap (install.sh / install.bat) also accepts:',
    '  --no-cache                  do not reuse the previously downloaded Node.js runtime',
    '  NODE_MIRROR=...             base URL of a Node.js distribution mirror',
    '',
    'Selection key bindings (TUI): space toggles, a selects/deselects all,',
    'i inverts, enter confirms. In plain mode: all / none / 1,3,5-8 / names.'
  ].join('\n'));
}

// --- target helpers ----------------------------------------------------------

function listTargets(platform, env, flags) {
  const targets = targetsMod.getTargets(platform, env)
    .concat(platform === 'win32' ? [] : targetsMod.discoverFlatpak(env));
  console.log('native-client installer v' + config.version + ' [' + platform + ']');
  selection.FAMILY_KEYS.forEach(f => {
    console.log('');
    console.log(selection.FAMILY_NAMES[f] + ':');
    targets.filter(t => t.family === f).forEach(t => {
      const d = targetsMod.isDetected(t);
      const state = d === true ? 'detected' : d === false ? 'not detected' : '';
      console.log('  ' + t.key + '  (' + t.label + (state ? ', ' + state : '') + ')');
    });
    console.log('  products: ' + config.products[f].length);
    if (flags && flags.verbose) {
      config.products[f].forEach(pr => console.log('    ' + pr.id + '  ' + pr.name));
    }
  });
  return 0;
}

// --- selection from flags ----------------------------------------------------

const FAMILY_KEYS_LOWER = ['chrome', 'firefox'];

function normalizeId(s) {
  return s.toLowerCase().replace(/[{}]/g, '');
}

function matchTargets(tokens, targets) {
  const matched = [];
  const unmatched = [];
  tokens.forEach(token => {
    const low = token.toLowerCase();
    const exact = targets.filter(t => t.key.toLowerCase() === low);
    let list = exact;
    if (!list.length) {
      const sub = targets.filter(t => t.label.toLowerCase().indexOf(low) !== -1);
      if (sub.length === 1) list = sub;
    }
    if (list.length) {
      list.forEach(t => {
        if (!matched.some(m => m.key === t.key)) matched.push(t);
      });
    }
    else {
      unmatched.push(token);
    }
  });
  return {matched, unmatched};
}

function matchProducts(tokens, family) {
  const ids = [];
  const missing = [];
  const ambiguous = [];
  const products = config.products[family];
  tokens.forEach(token => {
    const norm = normalizeId(token);
    let found = products.filter(p => normalizeId(p.id) === norm);
    if (!found.length) {
      const sub = products.filter(p => p.name.toLowerCase().indexOf(token.toLowerCase()) !== -1);
      if (sub.length === 1) {
        found = sub;
      }
      else if (sub.length > 1) {
        ambiguous.push(token);
      }
    }
    if (found.length) {
      found.forEach(p => {
        if (ids.indexOf(p.id) === -1) ids.push(p.id);
      });
    }
    else if (!ambiguous.includes(token)) {
      missing.push(token);
    }
  });
  return {ids, missing, ambiguous};
}

// Build a selection from --browsers/--products/--*-ids without prompting.
function selectionFromFlags(flags, targets) {
  const sel = selection.create();
  const hasFilters = flags.browsers || flags.products ||
    flags.chromium_ids || flags.firefox_ids;

  if (flags.browsers) {
    const tokens = flags.browsers.split(',').map(s => s.trim()).filter(Boolean);
    const familyTokens = tokens.filter(t => FAMILY_KEYS_LOWER.indexOf(t.toLowerCase()) !== -1);
    const targetTokens = tokens.filter(t => FAMILY_KEYS_LOWER.indexOf(t.toLowerCase()) === -1);
    const {matched, unmatched} = matchTargets(targetTokens, targets);
    if (unmatched.length) {
      return {error: 'unknown browser(s): ' + unmatched.join(', ') +
        ' — run with --list to see the available targets'};
    }
    selection.FAMILY_KEYS.forEach(f => {
      const familyPicked = familyTokens.some(t => t.toLowerCase() === f);
      const familyTargets = matched.filter(t => t.family === f);
      if (familyPicked) {
        selection.setFamily(sel, f, true);
      }
      else if (familyTargets.length) {
        selection.setFamily(sel, f, true);
        selection.setBrowsers(sel, f, familyTargets.map(t => t.key));
      }
      else {
        selection.setFamily(sel, f, false);
      }
    });
  }

  if (flags.products) {
    const tokens = flags.products.split(',').map(s => s.trim()).filter(Boolean);
    let anyMatched = false;
    const missing = [];
    const ambiguous = [];
    selection.FAMILY_KEYS.forEach(f => {
      const result = matchProducts(tokens, f);
      // set the family list even when empty so unmatched families are skipped
      selection.setFamilyProducts(sel, f, result.ids);
      if (result.ids.length) anyMatched = true;
      if (result.missing.length) missing.push(result.missing);
      if (result.ambiguous.length) ambiguous.push(result.ambiguous);
    });
    const flat = arr => arr.reduce((a, b) => a.concat(b), []);
    if (!anyMatched) {
      return {error: 'unknown product(s): ' + flat(missing).join(', ') +
        ' — run with --list --verbose to see the product IDs'};
    }
    const warnings = [];
    flat(ambiguous).forEach(token => {
      warnings.push('"' + token + '" matches several products; pass the exact extension ID to disambiguate');
    });
    flat(missing).forEach(token => {
      warnings.push('"' + token + '" does not match any product');
    });
    if (warnings.length) return {sel, warnings};
  }

  const idFlags = [
    ['chromium_ids', 'chrome', 'Chromium'],
    ['firefox_ids', 'firefox', 'Firefox']
  ];
  for (const [key, family, label] of idFlags) {
    if (flags[key]) {
      const tokens = selection.parseIdList(flags[key]);
      const {ids, invalid} = selection.validateIds(family, tokens);
      if (invalid.length) {
        return {error: 'invalid ' + label + ' extension ID(s): ' + invalid.join(', ') +
          (family === 'chrome' ? ' — expected 32 characters from [a-p]' : ' — expected a GUID or name@domain')};
      }
      selection.setCustomIds(sel, family, ids);
    }
  }

  // with no filter at all (--yes) the defaults apply: everything enabled
  return {sel};
}

// --- run ---------------------------------------------------------------------

function buildTargets(platform, env) {
  return targetsMod.getTargets(platform, env)
    .concat(platform === 'win32' ? [] : targetsMod.discoverFlatpak(env));
}

function countFailures(outcome) {
  return outcome.results.filter(r => r.status === 'failed').length;
}

async function run(argv) {
  argv = argv || process.argv.slice(2);
  const parsed = parseArgs(argv);
  if (parsed.error) {
    console.error(' -> ' + parsed.error + '\n');
    usage();
    return 2;
  }
  const flags = parsed.flags;
  if (flags.help) {
    usage();
    return 0;
  }
  if (flags.version) {
    console.log('native-client installer v' + config.version);
    return 0;
  }

  const env = process.env;
  const platform = process.platform;
  if (flags.list) {
    return listTargets(platform, env, flags);
  }

  if (!atLeast(NODE_VERSION, PLAIN_MIN)) {
    console.error('This installer needs Node.js 7.6 or newer (found ' + process.versions.node + ').');
    console.error('Install Node.js from https://nodejs.org/ and run the installer again.');
    return 3;
  }

  const targets = buildTargets(platform, env);
  const customRoot = core.resolveCustomRoot(platform, env, flags.custom_dir);
  const hasFilters = !!(flags.browsers || flags.products || flags.chromium_ids || flags.firefox_ids);
  const isTTY = !!(process.stdin.isTTY && process.stdout.isTTY);
  const canTUI = atLeast(NODE_VERSION, TUI_MIN) && isTTY;

  // explicit --uninstall: remove everything, no selection, no prompts
  if (flags.uninstall) {
    let outcome;
    try {
      outcome = await core.uninstall({
        platform,
        env,
        targets,
        customDir: flags.custom_dir,
        dryRun: !!flags.dry_run,
        appDir: path.resolve(__dirname, '..')
      });
    }
    catch (e) {
      outcome = {
        results: [{
          key: 'uninstall', label: 'Uninstall', status: 'failed',
          message: (e.code ? e.code + ': ' : '') + (e.message || String(e)), paths: []
        }],
        ops: [], hostDir: '', hostInstalled: false, dryRun: !!flags.dry_run,
        platform, uninstall: true, nothingToDo: true
      };
    }
    return finish(outcome, flags);
  }

  // front-end selection
  let mode;
  if (flags.yes || hasFilters) {
    mode = 'auto';
  }
  else if (flags.plain) {
    mode = 'plain';
  }
  else if (flags.tui && isTTY) {
    mode = 'tui';
  }
  else if (flags.tui && !isTTY) {
    console.error(' -> --tui needs an interactive terminal; falling back to plain mode');
    mode = 'plain';
  }
  else if (isTTY && canTUI) {
    mode = 'tui';
  }
  else if (isTTY) {
    mode = 'plain';
  }
  else {
    mode = 'auto'; // no TTY, no flags: historical default-everything behaviour
  }

  let sel;
  if (mode === 'auto') {
    const built = selectionFromFlags(flags, targets);
    if (built.error) {
      console.error(' -> ' + built.error);
      return 2;
    }
    sel = built.sel;
    (built.warnings || []).forEach(w => console.error(' -> note: ' + w));
  }
  else {
    if (mode === 'tui' && !canTUI) {
      console.error(' -> the TUI needs Node 18+ (found ' + process.versions.node + '); using plain mode');
      mode = 'plain';
    }
    const fe = require(mode === 'tui' ? './ui-tui.js' : './ui-plain.js');
    const ctx = {
      platform,
      env,
      targets,
      flags,
      customDir: flags.custom_dir,
      customRoot,
      appDir: path.resolve(__dirname, '..')
    };
    const collected = await fe.collect(ctx);
    if (collected.cancelled) {
      return 0;
    }
    if (collected.uninstall) {
      const outcome = await fe.uninstall(ctx);
      return finish(outcome, flags, fe);
    }
    sel = collected.sel;
    const outcome = await fe.execute(ctx, sel);
    if (!outcome) {
      return 1;
    }
    return finish(outcome, flags, fe);
  }

  // non-interactive path
  let outcome;
  try {
    outcome = await core.run({
      sel,
      platform,
      env,
      targets,
      customDir: flags.custom_dir,
      dryRun: !!flags.dry_run,
      addNode: !!flags.add_node,
      appDir: path.resolve(__dirname, '..')
    });
  }
  catch (e) {
    // no front-end to ask for another directory: report the failure cleanly
    outcome = {
      results: [{
        key: 'host', label: 'Host application', status: 'failed',
        message: (e.code ? e.code + ': ' : '') + (e.message || String(e)), paths: []
      }],
      ops: [], hostDir: '', hostInstalled: false, dryRun: !!flags.dry_run,
      platform, nothingToDo: true
    };
  }
  return finish(outcome, flags);
}

function finish(outcome, flags, fe) {
  if (flags.log) {
    try {
      reportMod.writeLog(flags.log, outcome);
    }
    catch (e) {
      console.error(' -> could not write the log file: ' + e.message);
    }
  }
  reportMod.print(outcome, process.stdout, {
    color: !flags.no_color,
    verbose: !!flags.verbose,
    quiet: !!flags.quiet
  });
  if (fe && fe.done) fe.done(outcome);
  return countFailures(outcome) > 0 ? 1 : 0;
}

// Entry point used by the app launchers: reports fatal errors (e.g. from the
// interactive front-ends) instead of letting them escape as unhandled
// promise rejections, which node would turn into a crash.
function main() {
  run().then(
    code => {
      process.exitCode = code || 0;
    },
    e => {
      console.error(e && e.stack || e);
      process.exitCode = 1;
    }
  );
}

if (require.main === module) {
  main();
}

module.exports = {run, main, parseArgs, selectionFromFlags};
