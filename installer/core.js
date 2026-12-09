'use strict';

// Shared installation engine used by every front-end (TUI, plain, flags).
// It writes the host application, the per-browser manifests (and on Windows
// the registry entries), collects one result per target and never aborts the
// whole run when a single target fails.

const fs = require('fs');
const path = require('path');

const selection = require('./selection');
const targetsMod = require('./targets');
const registryMod = require('./registry');

const HOST_NAME = targetsMod.HOST_NAME;
const HOST_DIR_NAME = HOST_NAME;

// --- helpers --------------------------------------------------------------

function expandTilde(p, env) {
  if (p === '~') return env.HOME;
  if (p.indexOf('~/') === 0 || p.indexOf('~\\') === 0) {
    return path.join(env.HOME || '', p.slice(2));
  }
  return p;
}

function defaultCustomRoot(platform, env) {
  if (platform === 'win32') {
    return env.LOCALAPPDATA || path.join(env.HOME || '', 'AppData', 'Local');
  }
  return env.XDG_CONFIG_HOME || path.join(env.HOME || '', '.config');
}

// Resolve (and expand) the root directory that receives the host application.
function resolveCustomRoot(platform, env, customDir) {
  const root = customDir ? expandTilde(customDir, env) : defaultCustomRoot(platform, env);
  return path.resolve(root);
}

// Node 7.6 has no fs.promises and no recursive mkdir; walk the path instead.
// dirChain() builds the absolute directories from the filesystem root down to
// the target; path.dirname() stops at the root ('C:\' on Windows, '/' on
// unix), which keeps drive letters intact. Injectable `pathImpl` lets tests
// verify Windows paths on any host.
function dirChain(dir, pathImpl) {
  const chain = [];
  let cur = pathImpl.resolve(dir);
  for (;;) {
    chain.unshift(cur);
    const parent = pathImpl.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  return chain;
}

function mkdirp(dir) {
  const chain = dirChain(dir, path);
  let base = Promise.resolve();
  chain.forEach(step => {
    base = base.then(() => new Promise((resolve, reject) => {
      fs.stat(step, e => {
        if (!e) return resolve();
        if (e.code !== 'ENOENT') return reject(e);
        fs.mkdir(step, e2 => {
          if (e2 && e2.code !== 'EEXIST') return reject(e2);
          resolve();
        });
      });
    }));
  });
  return base;
}

// Build the native messaging manifest object.
function buildManifest(type, ids, executable, description) {
  const m = {
    name: HOST_NAME,
    description: description,
    path: executable,
    type: 'stdio'
  };
  if (type === 'chrome') {
    m.allowed_origins = ids.map(id => 'chrome-extension://' + id + '/');
  }
  else {
    m.allowed_extensions = ids.slice();
  }
  return m;
}

// --- engine ----------------------------------------------------------------

// run(options) → Promise<outcome>
//
// options = {
//   sel         selection model (see selection.js)
//   platform    'linux' | 'darwin' | 'win32' | ...
//   env         environment object (defaults to process.env)
//   targets     target list (see targets.js); flatpak targets included
//   customDir   optional --custom-dir value
//   dryRun      record operations without touching the filesystem
//   addNode     copy the running node binary into the host directory
//   appDir      directory containing host.js / messaging.js (defaults to ..)
//   onEvent     progress callback {type: 'stage'|'host'|'target', ...}
//   registry    injectable registry implementation (tests)
// }
//
// outcome = {results, ops, hostDir, hostInstalled, dryRun, platform, nothingToDo}
async function run(options) {
  const opts = options || {};
  const platform = opts.platform || process.platform;
  const env = opts.env || process.env;
  const dryRun = !!opts.dryRun;
  const addNode = !!opts.addNode;
  const appDir = opts.appDir || path.resolve(__dirname, '..');
  const onEvent = opts.onEvent || function () {};
  const registry = opts.registry || registryMod.registry;
  const config = require('../config.js');

  const customRoot = resolveCustomRoot(platform, env, opts.customDir);
  const hostDir = path.join(customRoot, HOST_DIR_NAME);
  const isWin = platform === 'win32';

  const results = [];
  const ops = [];
  const record = (op, detail) => {
    ops.push({op, detail});
  };

  function writeFile(file, content) {
    record('write', file);
    if (dryRun) return Promise.resolve();
    return new Promise((resolve, reject) => {
      fs.writeFile(file, content, e => e ? reject(e) : resolve());
    });
  }

  function copyFile(src, dst) {
    record('copy', dst);
    if (dryRun) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const out = fs.createWriteStream(dst);
      out.on('error', reject);
      out.on('close', () => resolve());
      fs.createReadStream(src).on('error', reject).pipe(out);
    });
  }

  function chmod(file, mode) {
    record('chmod', file + ' ' + mode);
    if (dryRun) return Promise.resolve();
    return new Promise((resolve, reject) => {
      fs.chmod(file, mode, e => e ? reject(e) : resolve());
    });
  }

  function ensureDir(dir) {
    record('mkdir', dir);
    if (dryRun) return Promise.resolve();
    return mkdirp(dir);
  }

  const plan = selection.resolve(opts.sel, opts.targets || []);
  const anyEnabled = plan.some(entry => entry.enabled);

  // install the host application when any target is selected, or when the
  // user explicitly asked for a host-only installation
  let hostInstalled = false;
  if (anyEnabled || opts.sel.hostOnly) {
    onEvent({type: 'stage', message: 'Installing the host application in ' + hostDir});
    try {
      await installHost();
      hostInstalled = true;
    }
    catch (e) {
      // surface permission problems so the front-ends can offer another
      // directory; everything else aborts the run
      if (e.code === 'EACCES' || e.code === 'EPERM' || e.code === 'EROFS') {
        e.hostDir = hostDir;
        e.fatal = 'permissions';
      }
      throw e;
    }
  }

  for (const entry of plan) {
    const t = entry.target;
    if (!entry.enabled) {
      results.push({
        key: t.key, label: t.label, family: t.family, kind: t.kind,
        status: 'skipped', message: entry.skipReason, paths: []
      });
      onEvent({type: 'target', key: t.key, label: t.label, status: 'skipped', message: entry.skipReason});
      continue;
    }
    onEvent({type: 'stage', message: 'Preparing ' + t.label});
    const paths = [];
    try {
      const manifestType = t.family === 'chrome' ? 'chrome' : 'firefox';
      if (isWin && t.kind === 'registry') {
        // one manifest per browser so per-browser product selections stay
        // independent; the registry key points at the browser's own file
        const manifestFile = path.join(hostDir, 'manifest-' + t.key + '.json');
        await writeFile(manifestFile, JSON.stringify(
          buildManifest(manifestType, entry.productIds, 'run.bat', config.description), null, '  '
        ));
        paths.push(manifestFile);
        await new Promise((resolve, reject) => {
          registry.add(t.regKey, manifestFile, {dryRun}, (e, stderr) => {
            if (e) return reject(Object.assign(e, {message: (e.message || '') + (stderr ? ' ' + stderr.trim() : '')}));
            resolve();
          });
        });
        record('registry', t.regKey + ' -> ' + manifestFile);
        paths.push('registry: ' + t.regKey);
      }
      else if (t.kind === 'flatpak') {
        for (const d of t.manifestDirs) {
          await ensureDir(d);
          const wrapper = path.join(d, HOST_NAME + '.sh');
          await writeFile(wrapper, '#!/bin/sh\n\nflatpak-spawn --host sh -c \'\\n  cd ' + hostDir + '/ || exit 1\\n  exec ./run.sh\\n\'\n');
          await chmod(wrapper, '0755');
          const manifestFile = path.join(d, HOST_NAME + '.json');
          await writeFile(manifestFile, JSON.stringify(
            buildManifest(manifestType, entry.productIds, wrapper, config.description), null, '  '
          ));
          paths.push(manifestFile);
        }
      }
      else {
        for (const d of t.manifestDirs) {
          await ensureDir(d);
          const manifestFile = path.join(d, HOST_NAME + '.json');
          await writeFile(manifestFile, JSON.stringify(
            buildManifest(manifestType, entry.productIds, path.join(hostDir, 'run.sh'), config.description), null, '  '
          ));
          paths.push(manifestFile);
        }
      }
      results.push({
        key: t.key, label: t.label, family: t.family, kind: t.kind,
        status: 'ok', message: '', paths
      });
      onEvent({type: 'target', key: t.key, label: t.label, status: 'ok'});
    }
    catch (e) {
      const message = (e.code ? e.code + ': ' : '') + (e.message || String(e));
      results.push({
        key: t.key, label: t.label, family: t.family, kind: t.kind,
        status: 'failed', message, paths
      });
      onEvent({type: 'target', key: t.key, label: t.label, status: 'failed', message});
    }
  }

  return {
    results,
    ops,
    hostDir,
    customRoot,
    hostInstalled,
    dryRun,
    platform,
    nothingToDo: !hostInstalled && !anyEnabled
  };

  // installs host.js, messaging.js and the run script into hostDir
  function installHost() {
    return ensureDir(hostDir).then(() => {
      const execPath = process.execPath;
      const underProgramFiles = execPath.toLowerCase().indexOf('program files') !== -1;
      // copy the node runtime only when needed: --add_node means the running
      // node is a temporary download, and a portable Windows node would vanish
      const copyNode = addNode || (isWin && !underProgramFiles);
      const runPath = path.join(hostDir, isWin ? 'run.bat' : 'run.sh');
      const nodeRef = copyNode
        ? (isWin ? '"%~dp0node.exe"' : '"$DIR/node"')
        : (isWin ? 'node.exe' : '"' + execPath + '"');
      const content = isWin
        ? '@echo off\r\n\r\n' + nodeRef + ' "%~dp0host.js"\r\n'
        : '#!/usr/bin/env sh\nDIR=$(dirname "$0")\n' + nodeRef + ' "$DIR/host.js"\n';

      return writeFile(runPath, content)
        .then(() => isWin ? null : chmod(runPath, '0755'))
        .then(() => copyFile(path.join(appDir, 'host.js'), path.join(hostDir, 'host.js')))
        .then(() => copyFile(path.join(appDir, 'messaging.js'), path.join(hostDir, 'messaging.js')))
        .then(() => {
          if (!copyNode) return null;
          const nodeLocal = path.join(hostDir, isWin ? 'node.exe' : 'node');
          return copyFile(execPath, nodeLocal).then(() => isWin ? null : chmod(nodeLocal, '0755'));
        });
    });
  }
}

// Remove one file; resolves false when it did not exist.
function unlinkFile(file) {
  return new Promise((resolve, reject) => {
    fs.unlink(file, e => {
      if (e && e.code !== 'ENOENT') return reject(e);
      resolve(!e);
    });
  });
}

// Recursively remove a directory (fs.rm does not exist on Node 7.6).
// Resolves false when the directory did not exist.
function rmdirr(dir) {
  return new Promise((resolve, reject) => {
    fs.stat(dir, e => {
      if (e) {
        if (e.code === 'ENOENT') return resolve(false);
        return reject(e);
      }
      fs.readdir(dir, (e2, files) => {
        if (e2) return reject(e2);
        let chain = Promise.resolve();
        files.forEach(f => {
          chain = chain.then(() => new Promise((res, rej) => {
            const p = path.join(dir, f);
            fs.lstat(p, (e3, st) => {
              if (e3) return rej(e3);
              if (st.isDirectory()) rmdirr(p).then(res, rej);
              else fs.unlink(p, e4 => e4 ? rej(e4) : res());
            });
          }));
        });
        chain.then(() => {
          fs.rmdir(dir, e3 => e3 ? reject(e3) : resolve(true));
        }, reject);
      });
    });
  });
}

// uninstall(options) → Promise<outcome>
// Removes every manifest (and on Windows the registry entry), the Flatpak
// wrappers and the host application. There is no selection: it removes
// everything the installer may have created. Same option shape as run();
// outcome.results use the status 'removed' | 'skipped' | 'failed' and
// outcome.uninstall is true.
async function uninstall(options) {
  const opts = options || {};
  const platform = opts.platform || process.platform;
  const env = opts.env || process.env;
  const dryRun = !!opts.dryRun;
  const onEvent = opts.onEvent || function () {};
  const registry = opts.registry || registryMod.registry;
  const config = require('../config.js');

  const customRoot = resolveCustomRoot(platform, env, opts.customDir);
  const hostDir = path.join(customRoot, HOST_DIR_NAME);
  const isWin = platform === 'win32';
  const results = [];
  const ops = [];
  const record = (op, detail) => ops.push({op, detail});

  function removeFile(file) {
    record('unlink', file);
    if (dryRun) return Promise.resolve(true);
    return unlinkFile(file);
  }

  function removeTree(dir) {
    record('rmdir', dir);
    if (dryRun) return Promise.resolve(true);
    return rmdirr(dir);
  }

  const targets = opts.targets || [];
  for (const t of targets) {
    onEvent({type: 'stage', message: 'Removing ' + t.label});
    const manifestType = t.family === 'chrome' ? 'chrome' : 'firefox';
    const paths = [];
    let removed = false;
    try {
      if (isWin && t.kind === 'registry') {
        // best-effort registry cleanup (missing keys are fine), then the
        // per-target manifest plus the legacy shared manifests
        const manifestFile = path.join(hostDir, 'manifest-' + t.key + '.json');
        removed = await removeFile(manifestFile);
        if (removed) paths.push(manifestFile);
        const legacy = path.join(hostDir, 'manifest-' + manifestType + '.json');
        if (await removeFile(legacy)) paths.push(legacy);
        await new Promise((resolve, reject) => {
          registry.remove(t.regKey, {dryRun}, e => e ? reject(e) : resolve());
        });
        record('registry', 'delete ' + t.regKey);
      }
      else {
        for (const d of t.manifestDirs) {
          const manifestFile = path.join(d, HOST_NAME + '.json');
          if (await removeFile(manifestFile)) {
            removed = true;
            paths.push(manifestFile);
          }
          if (t.kind === 'flatpak') {
            const wrapper = path.join(d, HOST_NAME + '.sh');
            if (await removeFile(wrapper)) paths.push(wrapper);
          }
          // tidy up: drop the NativeMessagingHosts directory we created when
          // it is empty now (rmdir fails silently on browser data dirs)
          record('rmdir', d);
          if (!dryRun) {
            await new Promise(resolve => {
              fs.rmdir(d, () => resolve());
            });
          }
        }
      }
      if (removed) {
        results.push({key: t.key, label: t.label, family: t.family, kind: t.kind, status: 'removed', message: '', paths});
        onEvent({type: 'target', key: t.key, label: t.label, status: 'removed'});
      }
      else {
        results.push({key: t.key, label: t.label, family: t.family, kind: t.kind, status: 'skipped', message: 'not installed', paths});
        onEvent({type: 'target', key: t.key, label: t.label, status: 'skipped', message: 'not installed'});
      }
    }
    catch (e) {
      const message = (e.code ? e.code + ': ' : '') + (e.message || String(e));
      results.push({key: t.key, label: t.label, family: t.family, kind: t.kind, status: 'failed', message, paths});
      onEvent({type: 'target', key: t.key, label: t.label, status: 'failed', message});
    }
  }

  // the host application goes last, after every reference to it is gone
  onEvent({type: 'stage', message: 'Removing the host application in ' + hostDir});
  const hostPaths = [];
  let hostRemoved = false;
  try {
    hostRemoved = await removeTree(hostDir);
    if (hostRemoved) hostPaths.push(hostDir);
    results.push({
      key: 'host', label: 'Host application', family: 'host', kind: 'host',
      status: hostRemoved ? 'removed' : 'skipped',
      message: hostRemoved ? '' : 'not installed', paths: hostPaths
    });
    onEvent({type: 'target', key: 'host', label: 'Host application', status: hostRemoved ? 'removed' : 'skipped'});
  }
  catch (e) {
    const message = (e.code ? e.code + ': ' : '') + (e.message || String(e));
    results.push({key: 'host', label: 'Host application', family: 'host', kind: 'host', status: 'failed', message, paths: []});
    onEvent({type: 'target', key: 'host', label: 'Host application', status: 'failed', message});
  }

  return {
    results,
    ops,
    hostDir,
    customRoot,
    hostInstalled: false,
    dryRun,
    platform,
    uninstall: true,
    nothingToDo: false
  };
}

module.exports = {
  HOST_NAME,
  HOST_DIR_NAME,
  buildManifest,
  resolveCustomRoot,
  dirChain,
  run,
  uninstall
};
