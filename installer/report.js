'use strict';

// Result reporting: per-target table, failure hints, counts, log file.
// The formatting functions are pure so they can be unit-tested; print() and
// writeLog() only do the I/O around them.

const fs = require('fs');

const HINTS = {
  EACCES: 'Permission denied. Re-run the installer with a writable directory, e.g. --custom-dir=~',
  EPERM: 'Permission denied. Re-run the installer with a writable directory, e.g. --custom-dir=~',
  EROFS: 'The target file system is read-only. Use --custom-dir to pick a writable location.',
  ENOSPC: 'No space left on device. Free up some space and run the installer again.',
  ENOENT: 'A file is missing from the installer package. Re-extract the release archive and try again.',
  EEXIST: 'An unexpected file already exists at the target location.',
  DOWNLOAD: 'Network problem. Check your connection (or proxy settings) and retry. Node.js can also be installed manually from https://nodejs.org/'
};

const MARKS = {
  ok: {unicode: '\u2714', ascii: '+'},
  skip: {unicode: '\u2013', ascii: '-'},
  fail: {unicode: '\u2718', ascii: '!'}
};

function hasColor(stdout) {
  return !!stdout.isTTY && !process.env.NO_COLOR;
}

function hasUnicode(stdout) {
  if (process.env.NO_UNICODE) return false;
  if (process.platform !== 'win32') return true;
  // legacy Windows consoles only render these safely in modern terminals
  return !!(process.env.WT_SESSION || process.env.ANSICON ||
    process.env.TERM_PROGRAM === 'vscode' || process.env.ConEmuANSI === 'ON');
}

function pad(text, width) {
  text = String(text);
  while (text.length < width) text += ' ';
  return text;
}

function hintFor(result) {
  const code = (result.message || '').split(':')[0].trim();
  return HINTS[code] || (result.message && /EACCES|EPERM/.test(result.message) ? HINTS.EACCES : null);
}

// format(outcome, opts) → string[]
// opts: {color, verbose, quiet}
function format(outcome, opts) {
  opts = opts || {};
  const unicode = opts.unicode !== undefined ? opts.unicode : true;
  const color = !!opts.color;
  const lines = [];

  const paint = (text, code) => color ? '\x1b[' + code + 'm' + text + '\x1b[0m' : text;
  const green = t => paint(t, 32);
  const yellow = t => paint(t, 33);
  const red = t => paint(t, 31);
  const bold = t => paint(t, 1);
  const dim = t => paint(t, 2);

  const mark = status => {
    if (status === 'ok' || status === 'removed') return unicode ? MARKS.ok.unicode : MARKS.ok.ascii;
    if (status === 'skipped') return unicode ? MARKS.skip.unicode : MARKS.skip.ascii;
    return unicode ? MARKS.fail.unicode : MARKS.fail.ascii;
  };
  const colorize = (text, status) =>
    status === 'ok' || status === 'removed' ? green(text) : status === 'skipped' ? dim(text) : red(text);

  if (outcome.dryRun) {
    lines.push(bold('DRY RUN — nothing has been written'));
    lines.push('');
  }

  const width = outcome.results.reduce((m, r) => Math.max(m, r.label.length), 14);
  const shown = opts.quiet
    ? outcome.results.filter(r => r.status !== 'ok' && r.status !== 'removed')
    : outcome.results;

  shown.forEach(r => {
    const label = pad(r.label, width + 2);
    const state = r.status === 'ok' ? 'installed' : r.status;
    const where = r.status === 'failed' || r.status === 'skipped'
      ? r.message
      : (r.paths && r.paths[0] ? r.paths[0] : '');
    lines.push(colorize(mark(r.status) + '  ' + label + state + (where ? '  — ' + where : ''), r.status));
    if (opts.verbose && r.paths && r.paths.length > 1) {
      r.paths.slice(1).forEach(p => lines.push(dim('    ' + p)));
    }
    if (r.status === 'failed') {
      const hint = hintFor(r);
      if (hint) lines.push(dim('    hint: ' + hint));
    }
  });

  if (shown.length === 0) lines.push(dim('No browser targets were processed.'));

  lines.push('');
  if (outcome.uninstall) {
    lines.push(bold('Host directory: ' + outcome.hostDir));
  }
  else if (outcome.hostInstalled) {
    lines.push(bold('Host application: ' + outcome.hostDir));
  }
  else {
    lines.push(dim('Host application: not installed (no target selected)'));
  }

  const ok = outcome.results.filter(r => r.status === 'ok').length;
  const removed = outcome.results.filter(r => r.status === 'removed').length;
  const skipped = outcome.results.filter(r => r.status === 'skipped').length;
  const failed = outcome.results.filter(r => r.status === 'failed').length;
  const parts = [];
  if (ok) parts.push(green(ok + ' installed'));
  if (removed) parts.push(green(removed + ' removed'));
  if (skipped) parts.push(dim(skipped + ' skipped'));
  if (failed) parts.push(red(failed + ' failed'));
  if (parts.length) lines.push(parts.join(', '));

  return lines;
}

// summary(sel, targets, customRoot) → string
// Shown by the interactive front-ends before the final confirmation.
function summary(sel, targets, customRoot, resolved) {
  const lines = [];
  ['chrome', 'firefox'].forEach(f => {
    const famTargets = targets.filter(t => t.family === f);
    const enabled = resolved.filter(r => r.target.family === f && r.enabled);
    if (!enabled.length) return;
    const customIds = sel.advanced[f].length;
    const browserText = sel.families[f].browserMode === 'custom'
      ? enabled.length + ' of ' + famTargets.length + ' browsers'
      : famTargets.length + ' browsers';
    lines.push(f === 'chrome' ? 'Chromium-based: ' + browserText : 'Firefox-based: ' + browserText);
    enabled.forEach(r => {
      const note = r.skipReason ? ' (' + r.skipReason + ')' : ' (' + r.productIds.length + ' products)';
      lines.push('  - ' + r.target.label + note);
    });
    if (customIds) lines.push('  + ' + customIds + ' custom extension ID(s)');
  });
  if (!lines.length) lines.push('Nothing to install beyond the host application.');
  lines.push('Host directory: ' + customRoot + '/com.add0n.node');
  return lines.join('\n');
}

function print(outcome, stdout, opts) {
  opts = opts || {};
  const unicode = opts.unicode !== undefined ? opts.unicode : hasUnicode(stdout);
  const lines = format(outcome, {
    color: opts.color !== undefined ? opts.color : hasColor(stdout),
    unicode,
    verbose: opts.verbose,
    quiet: opts.quiet
  });
  lines.forEach(l => stdout.write(l + '\n'));
}

function writeLog(file, outcome) {
  const entry = {
    time: new Date().toISOString(),
    platform: outcome.platform,
    dryRun: outcome.dryRun,
    hostDir: outcome.hostDir,
    hostInstalled: outcome.hostInstalled,
    results: outcome.results,
    ops: outcome.ops
  };
  fs.appendFileSync(file, JSON.stringify(entry) + '\n');
}

module.exports = {HINTS, MARKS, format, summary, print, writeLog, hintFor};
