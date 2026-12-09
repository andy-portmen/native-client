'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const selection = require('../installer/selection.js');
const targetsMod = require('../installer/targets.js');
const registryMod = require('../installer/registry.js');
const core = require('../installer/core.js');
const config = require('../config.js');

function tmpHome() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-core-'));
  return {dir, env: {HOME: dir}};
}

const LINUX_TARGETS = env => targetsMod.getTargets('linux', env);

test('dirChain(): windows paths keep the drive root intact', () => {
  // regression: the old split/join walk produced 'C:\\C:' on Windows
  const chain = core.dirChain('C:\\Users\\office\\AppData\\Local\\com.add0n.node', path.win32);
  assert.deepStrictEqual(chain, [
    'C:\\',
    'C:\\Users',
    'C:\\Users\\office',
    'C:\\Users\\office\\AppData',
    'C:\\Users\\office\\AppData\\Local',
    'C:\\Users\\office\\AppData\\Local\\com.add0n.node'
  ]);
});

test('dirChain(): posix paths', () => {
  const chain = core.dirChain('/tmp/nc/x', path.posix);
  assert.deepStrictEqual(chain, ['/', '/tmp', '/tmp/nc', '/tmp/nc/x']);
});

test('dirChain(): already-root directory', () => {
  assert.deepStrictEqual(core.dirChain('/', path.posix), ['/']);
  assert.deepStrictEqual(core.dirChain('C:\\', path.win32), ['C:\\']);
});

test('buildManifest(): chrome family builds allowed_origins', () => {
  const m = core.buildManifest('chrome', ['abc'], '/x/run.sh', 'desc');
  assert.deepStrictEqual(m, {
    name: 'com.add0n.node',
    description: 'desc',
    path: '/x/run.sh',
    type: 'stdio',
    allowed_origins: ['chrome-extension://abc/']
  });
});

test('buildManifest(): firefox family builds allowed_extensions', () => {
  const m = core.buildManifest('firefox', ['x@y.z'], '/x/run.sh', 'desc');
  assert.deepStrictEqual(m.allowed_extensions, ['x@y.z']);
  assert.strictEqual(m.allowed_origins, undefined);
});

test('run(): full unix install writes manifests, host app and run.sh', async () => {
  const {dir, env} = tmpHome();
  const sel = selection.create();
  const outcome = await core.run({
    sel, platform: 'linux', env, targets: LINUX_TARGETS(env), appDir: path.resolve(__dirname, '..')
  });
  assert.strictEqual(outcome.hostInstalled, true);
  assert.strictEqual(outcome.results.filter(r => r.status === 'failed').length, 0);

  const manifestPath = path.join(dir, '.config/google-chrome/NativeMessagingHosts/com.add0n.node.json');
  const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.strictEqual(m.name, 'com.add0n.node');
  assert.strictEqual(m.allowed_origins.length, config.ids.chrome.length);
  assert.strictEqual(m.path, path.join(dir, '.config/com.add0n.node/run.sh'));

  const hostDir = path.join(dir, '.config/com.add0n.node');
  assert.ok(fs.existsSync(path.join(hostDir, 'host.js')));
  assert.ok(fs.existsSync(path.join(hostDir, 'messaging.js')));
  const runSh = fs.readFileSync(path.join(hostDir, 'run.sh'), 'utf8');
  assert.ok(runSh.startsWith('#!/usr/bin/env sh'));
  assert.ok(runSh.includes(process.execPath)); // system node is referenced directly
  assert.ok(!fs.existsSync(path.join(hostDir, 'node'))); // no copy without --add_node
  assert.ok((fs.statSync(path.join(hostDir, 'run.sh')).mode & 0o755) === 0o755);
  fs.rmSync(dir, {recursive: true, force: true});
});

test('run(): --add_node copies the node runtime and uses ./node', async () => {
  const {dir, env} = tmpHome();
  const sel = selection.create();
  await core.run({
    sel, platform: 'linux', env, targets: LINUX_TARGETS(env),
    appDir: path.resolve(__dirname, '..'), addNode: true
  });
  const runSh = fs.readFileSync(path.join(dir, '.config/com.add0n.node/run.sh'), 'utf8');
  assert.ok(runSh.includes('"$DIR/node"'));
  assert.ok(fs.existsSync(path.join(dir, '.config/com.add0n.node/node')));
  fs.rmSync(dir, {recursive: true, force: true});
});

test('run(): dry run records operations and writes nothing', async () => {
  const {dir, env} = tmpHome();
  const sel = selection.create();
  const outcome = await core.run({
    sel, platform: 'linux', env, targets: LINUX_TARGETS(env),
    appDir: path.resolve(__dirname, '..'), dryRun: true
  });
  assert.strictEqual(outcome.dryRun, true);
  assert.ok(outcome.ops.length > 20);
  assert.ok(outcome.ops.some(op => op.op === 'write' && op.detail.endsWith('com.add0n.node.json')));
  assert.ok(!fs.existsSync(path.join(dir, '.config')));
  fs.rmSync(dir, {recursive: true, force: true});
});

test('run(): per-browser products land in separate manifests', async () => {
  const {dir, env} = tmpHome();
  const sel = selection.create();
  selection.setFamily(sel, 'firefox', false);
  selection.setBrowsers(sel, 'chrome', ['google-chrome', 'vivaldi']);
  selection.setBrowserProducts(sel, 'chrome', 'google-chrome', [config.ids.chrome[0]]);
  await core.run({
    sel, platform: 'linux', env, targets: LINUX_TARGETS(env), appDir: path.resolve(__dirname, '..')
  });
  const chrome = JSON.parse(fs.readFileSync(
    path.join(dir, '.config/google-chrome/NativeMessagingHosts/com.add0n.node.json'), 'utf8'));
  const vivaldi = JSON.parse(fs.readFileSync(
    path.join(dir, '.config/vivaldi/NativeMessagingHosts/com.add0n.node.json'), 'utf8'));
  assert.strictEqual(chrome.allowed_origins.length, 1);
  assert.strictEqual(vivaldi.allowed_origins.length, config.ids.chrome.length);
  assert.ok(!fs.existsSync(path.join(dir, '.mozilla/native-messaging-hosts/com.add0n.node.json')));
  fs.rmSync(dir, {recursive: true, force: true});
});

test('run(): custom dir is honored and ~ is expanded', async () => {
  const {dir, env} = tmpHome();
  const sel = selection.create();
  const outcome = await core.run({
    sel, platform: 'linux', env, targets: LINUX_TARGETS(env),
    customDir: '~/alt', appDir: path.resolve(__dirname, '..')
  });
  assert.strictEqual(outcome.hostDir, path.join(dir, 'alt/com.add0n.node'));
  assert.ok(fs.existsSync(path.join(dir, 'alt/com.add0n.node/host.js')));
  fs.rmSync(dir, {recursive: true, force: true});
});

test('run(): windows registry path writes per-target manifests and reg add commands', async () => {
  const {dir} = tmpHome();
  const env = {HOME: dir, LOCALAPPDATA: path.join(dir, 'AppData', 'Local')};
  const calls = [];
  const registry = registryMod.make((cmd, args, cb) => {
    calls.push(args.join(' '));
    cb(null);
  });
  const sel = selection.create();
  selection.setBrowsers(sel, 'chrome', ['google-chrome', 'microsoft-edge']);
  const outcome = await core.run({
    sel, platform: 'win32', env, targets: targetsMod.getTargets('win32', env),
    registry, appDir: path.resolve(__dirname, '..')
  });
  const ok = outcome.results.filter(r => r.status === 'ok');
  assert.strictEqual(ok.length, 5); // 2 chrome-family + firefox + waterfox + thunderbird
  assert.strictEqual(calls.length, 5);
  assert.ok(calls.every(c => c.startsWith('add HKCU\\Software\\')));
  assert.ok(calls.some(c => c.includes('manifest-google-chrome.json')));
  assert.ok(calls.some(c => c.includes('manifest-microsoft-edge.json')));
  assert.ok(calls.some(c => c.includes('manifest-firefox.json')));
  const m = JSON.parse(fs.readFileSync(
    path.join(outcome.hostDir, 'manifest-google-chrome.json'), 'utf8'));
  assert.strictEqual(m.path, 'run.bat');
  fs.rmSync(dir, {recursive: true, force: true});
});

test('run(): a failing target does not abort the others', async () => {
  const {dir, env} = tmpHome();
  // make one manifest dir unwritable by pre-creating a file at that path
  const blocked = path.join(dir, '.config/vivaldi/NativeMessagingHosts');
  fs.mkdirSync(blocked, {recursive: true});
  fs.writeFileSync(path.join(blocked, 'com.add0n.node.json'), 'not-a-dir-owner');
  // replace the manifest target path with a file: writing fails with ENOTDIR
  const targets = LINUX_TARGETS(env).map(t => t.key === 'vivaldi'
    ? Object.assign({}, t, {manifestDirs: [path.join(dir, 'blocked-file')]}) : t);
  fs.writeFileSync(path.join(dir, 'blocked-file'), 'x');
  const sel = selection.create();
  const outcome = await core.run({
    sel, platform: 'linux', env, targets, appDir: path.resolve(__dirname, '..')
  });
  const vivaldi = outcome.results.find(r => r.key === 'vivaldi');
  const chrome = outcome.results.find(r => r.key === 'google-chrome');
  assert.strictEqual(vivaldi.status, 'failed');
  assert.ok(vivaldi.message.startsWith('E'));
  assert.strictEqual(chrome.status, 'ok');
  fs.rmSync(dir, {recursive: true, force: true});
});

test('run(): host-only installation', async () => {
  const {dir, env} = tmpHome();
  const sel = selection.create();
  selection.FAMILY_KEYS.forEach(f => selection.setFamily(sel, f, false));
  sel.hostOnly = true;
  const outcome = await core.run({
    sel, platform: 'linux', env, targets: LINUX_TARGETS(env), appDir: path.resolve(__dirname, '..')
  });
  assert.strictEqual(outcome.hostInstalled, true);
  assert.strictEqual(outcome.nothingToDo, false);
  assert.ok(outcome.results.every(r => r.status === 'skipped'));
  assert.ok(fs.existsSync(path.join(dir, '.config/com.add0n.node/host.js')));
  fs.rmSync(dir, {recursive: true, force: true});
});

test('run(): flatpak targets get a wrapper script and a manifest', async () => {
  const {dir, env} = tmpHome();
  const t = targetsMod.discoverFlatpak(env, () => 'com.google.Chrome\n');
  assert.strictEqual(t.length, 1);
  const sel = selection.create();
  selection.setFamily(sel, 'firefox', false);
  const outcome = await core.run({
    sel, platform: 'linux', env, targets: t, appDir: path.resolve(__dirname, '..')
  });
  assert.strictEqual(outcome.results[0].status, 'ok');
  const dirFP = path.join(dir, '.var/app/com.google.Chrome/config/google-chrome/NativeMessagingHosts');
  const wrapper = fs.readFileSync(path.join(dirFP, 'com.add0n.node.sh'), 'utf8');
  assert.ok(wrapper.includes('flatpak-spawn --host'));
  assert.ok(wrapper.includes('com.add0n.node'));
  const m = JSON.parse(fs.readFileSync(path.join(dirFP, 'com.add0n.node.json'), 'utf8'));
  assert.strictEqual(m.path, path.join(dirFP, 'com.add0n.node.sh'));
  fs.rmSync(dir, {recursive: true, force: true});
});

test('uninstall(): removes manifests and the host application', async () => {
  const {dir, env} = tmpHome();
  const targets = LINUX_TARGETS(env);
  await core.run({sel: selection.create(), platform: 'linux', env, targets, appDir: path.resolve(__dirname, '..')});
  assert.ok(fs.existsSync(path.join(dir, '.config/com.add0n.node/host.js')));

  const outcome = await core.uninstall({platform: 'linux', env, targets, appDir: path.resolve(__dirname, '..')});
  assert.strictEqual(outcome.uninstall, true);
  const removed = outcome.results.filter(r => r.status === 'removed');
  const failed = outcome.results.filter(r => r.status === 'failed');
  assert.strictEqual(failed.length, 0);
  assert.strictEqual(removed.length, targets.length + 1); // targets + host application
  assert.ok(!fs.existsSync(path.join(dir, '.config/com.add0n.node')));
  assert.ok(!fs.existsSync(path.join(dir, '.config/google-chrome/NativeMessagingHosts/com.add0n.node.json')));
  assert.ok(!fs.existsSync(path.join(dir, '.mozilla/native-messaging-hosts/com.add0n.node.json')));
  fs.rmSync(dir, {recursive: true, force: true});
});

test('uninstall(): a second run reports everything as not installed', async () => {
  const {dir, env} = tmpHome();
  const targets = LINUX_TARGETS(env);
  const outcome = await core.uninstall({platform: 'linux', env, targets, appDir: path.resolve(__dirname, '..')});
  assert.ok(outcome.results.every(r => r.status === 'skipped'));
  assert.ok(outcome.results.every(r => r.message === 'not installed'));
  fs.rmSync(dir, {recursive: true, force: true});
});

test('uninstall(): removes the flatpak wrapper together with the manifest', async () => {
  const {dir, env} = tmpHome();
  const t = targetsMod.discoverFlatpak(env, () => 'com.google.Chrome\n');
  const sel = selection.create();
  selection.setFamily(sel, 'firefox', false);
  await core.run({sel, platform: 'linux', env, targets: t, appDir: path.resolve(__dirname, '..')});
  const dirFP = path.join(dir, '.var/app/com.google.Chrome/config/google-chrome/NativeMessagingHosts');
  assert.ok(fs.existsSync(path.join(dirFP, 'com.add0n.node.sh')));
  const outcome = await core.uninstall({platform: 'linux', env, targets: t, appDir: path.resolve(__dirname, '..')});
  assert.strictEqual(outcome.results[0].status, 'removed');
  assert.strictEqual(outcome.results[0].paths.length, 2); // manifest + wrapper
  assert.ok(!fs.existsSync(path.join(dirFP, 'com.add0n.node.json')));
  assert.ok(!fs.existsSync(path.join(dirFP, 'com.add0n.node.sh')));
  fs.rmSync(dir, {recursive: true, force: true});
});

test('uninstall(): windows removes per-target and legacy manifests plus registry keys', async () => {
  const {dir} = tmpHome();
  const env = {HOME: dir, LOCALAPPDATA: path.join(dir, 'AppData', 'Local')};
  const calls = [];
  const registry = registryMod.make((cmd, args, cb) => {
    calls.push(args.join(' '));
    cb(null);
  });
  const targets = targetsMod.getTargets('win32', env);
  const sel = selection.create();
  await core.run({sel, platform: 'win32', env, targets, registry, appDir: path.resolve(__dirname, '..')});
  // legacy shared manifests from older installers are cleaned up too
  fs.writeFileSync(path.join(core.resolveCustomRoot('win32', env), 'com.add0n.node', 'manifest-chrome.json'), 'x');
  fs.writeFileSync(path.join(core.resolveCustomRoot('win32', env), 'com.add0n.node', 'manifest-firefox.json'), 'x');

  calls.length = 0;
  const outcome = await core.uninstall({platform: 'win32', env, targets, registry, appDir: path.resolve(__dirname, '..')});
  assert.strictEqual(outcome.results.filter(r => r.status === 'removed').length, targets.length + 1);
  assert.strictEqual(calls.filter(c => c.startsWith('delete HKCU')).length, targets.length);
  const hostDir = core.resolveCustomRoot('win32', env) + path.sep + 'com.add0n.node';
  assert.ok(!fs.existsSync(hostDir));
  fs.rmSync(dir, {recursive: true, force: true});
});

test('uninstall(): dry run records operations and removes nothing', async () => {
  const {dir, env} = tmpHome();
  const targets = LINUX_TARGETS(env);
  await core.run({sel: selection.create(), platform: 'linux', env, targets, appDir: path.resolve(__dirname, '..')});
  const outcome = await core.uninstall({platform: 'linux', env, targets, dryRun: true, appDir: path.resolve(__dirname, '..')});
  assert.ok(outcome.ops.some(op => op.op === 'unlink'));
  assert.ok(outcome.ops.some(op => op.op === 'rmdir'));
  assert.ok(fs.existsSync(path.join(dir, '.config/com.add0n.node/host.js')));
  assert.ok(fs.existsSync(path.join(dir, '.config/google-chrome/NativeMessagingHosts/com.add0n.node.json')));
  fs.rmSync(dir, {recursive: true, force: true});
});
