'use strict';

// HKCU registry writes for Windows native messaging.
// `reg add` is spawned without a shell so paths with spaces stay intact.

const cp = require('child_process');

function make(execImpl) {
  execImpl = execImpl || cp.execFile;
  return {
    // add(key, manifestPath, opts, cb) — opts: {dryRun}
    add(key, value, opts, cb) {
      opts = opts || {};
      if (opts.dryRun) {
        process.nextTick(() => cb(null, {key, value}));
        return;
      }
      execImpl('reg', ['add', key, '/ve', '/t', 'REG_SZ', '/d', value, '/f'],
        (e, stdout, stderr) => cb(e || null, stderr));
    },
    // remove(key, opts, cb) — missing keys are reported as success
    remove(key, opts, cb) {
      opts = opts || {};
      if (opts.dryRun) {
        process.nextTick(() => cb(null, {key}));
        return;
      }
      execImpl('reg', ['delete', key, '/f'], e => {
        // reg exits 1 when the key does not exist; that is fine for uninstall
        if (e && /unable to find|not find/i.test(String(e.message))) return cb(null);
        cb(e || null);
      });
    }
  };
}

module.exports = {make, registry: make()};
