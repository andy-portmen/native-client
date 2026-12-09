'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

const CLI = path.resolve(__dirname, '..', 'installer', 'cli.js');

function tmpHome() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-cli-'));
  return dir;
}

function runCli(args, envExtra) {
  return spawnSync(process.execPath, [CLI].concat(args), {
    encoding: 'utf8',
    env: Object.assign({}, process.env, envExtra)
  });
}

test('--list lists targets and products', () => {
  const r = runCli(['--list'], {HOME: os.tmpdir()});
  assert.strictEqual(r.status, 0);
  assert.ok(r.stdout.includes('Google Chrome'));
  assert.ok(r.stdout.includes('Mozilla Firefox'));
  assert.ok(r.stdout.includes('products: 55'));
  assert.ok(r.stdout.includes('products: 28'));
});

test('--list --verbose prints product IDs', () => {
  const r = runCli(['--list', '--verbose'], {HOME: os.tmpdir()});
  assert.ok(r.stdout.includes(config_first_chrome_id()));
});

function config_first_chrome_id() {
  return require('../config.js').products.chrome[0].id;
}

test('--version and --help', () => {
  const v = runCli(['--version']);
  assert.strictEqual(v.status, 0);
  assert.ok(v.stdout.includes('1.2.0'));
  const h = runCli(['-h']);
  assert.ok(h.stdout.includes('--browsers'));
});

test('unknown flags and bad values exit with 2', () => {
  assert.strictEqual(runCli(['--frobnicate']).status, 2);
  assert.strictEqual(runCli(['--browsers']).status, 2); // missing value
  assert.strictEqual(runCli(['positional']).status, 2);
});

test('unknown browser / product / extension ID exit with 2', () => {
  const home = os.tmpdir();
  assert.strictEqual(runCli(['--browsers=bogus'], {HOME: home}).status, 2);
  assert.strictEqual(runCli(['--products=not-a-real-product'], {HOME: home}).status, 2);
  assert.strictEqual(runCli(['--chromium-ids=zzzz'], {HOME: home}).status, 2);
  // firefox IDs accept name@domain
  assert.strictEqual(runCli(['--firefox-ids=x@y.z'], {HOME: home}).status, 0);
});

test('--dry-run --yes writes nothing and exits 0', () => {
  const home = tmpHome();
  const r = runCli(['--dry-run', '--yes'], {HOME: home});
  assert.strictEqual(r.status, 0);
  assert.ok(r.stdout.includes('DRY RUN'));
  assert.ok(!fs.existsSync(path.join(home, '.config')));
  fs.rmSync(home, {recursive: true, force: true});
});

test('non-TTY without flags installs everything (historical default)', () => {
  const home = tmpHome();
  const r = runCli([], {HOME: home});
  assert.strictEqual(r.status, 0);
  const manifest = JSON.parse(fs.readFileSync(
    path.join(home, '.config/google-chrome/NativeMessagingHosts/com.add0n.node.json'), 'utf8'));
  assert.strictEqual(manifest.allowed_origins.length, require('../config.js').ids.chrome.length);
  fs.rmSync(home, {recursive: true, force: true});
});

test('--browsers/--products filters the installation', () => {
  const home = tmpHome();
  const ids = require('../config.js').ids;
  const r = runCli([
    '--browsers=google-chrome,firefox', // per-browser keys, not family names
    '--products=' + ids.chrome[6] + ',' + ids.firefox[27] // Open in VLC (Chrome) / Open in Helium
  ], {HOME: home});
  assert.strictEqual(r.status, 0);
  const chrome = JSON.parse(fs.readFileSync(
    path.join(home, '.config/google-chrome/NativeMessagingHosts/com.add0n.node.json'), 'utf8'));
  const firefox = JSON.parse(fs.readFileSync(
    path.join(home, '.mozilla/native-messaging-hosts/com.add0n.node.json'), 'utf8'));
  assert.deepStrictEqual(chrome.allowed_origins, ['chrome-extension://' + ids.chrome[6] + '/']);
  assert.deepStrictEqual(firefox.allowed_extensions, [ids.firefox[27]]);
  // unselected browsers of the same family are skipped, not written
  assert.ok(!fs.existsSync(path.join(home, '.config/vivaldi/NativeMessagingHosts/com.add0n.node.json')));
  fs.rmSync(home, {recursive: true, force: true});
});

test('ambiguous product fragments are reported as a warning', () => {
  const home = tmpHome();
  const r = runCli(['--browsers=chrome', '--products=Open in VLC', '--dry-run'], {HOME: home});
  assert.strictEqual(r.status, 0);
  assert.ok(r.stderr.includes('matches several products'));
  fs.rmSync(home, {recursive: true, force: true});
});

test('failed targets exit with 1', () => {
  const home = tmpHome();
  // force a failure: the host directory cannot be created because a file
  // occupies its path
  fs.writeFileSync(path.join(home, '.config'), 'x');
  const r = runCli(['--yes'], {HOME: home});
  assert.strictEqual(r.status, 1);
  assert.ok(r.stdout.includes('failed'));
  fs.rmSync(home, {recursive: true, force: true});
});

test('--log writes a JSON report', () => {
  const home = tmpHome();
  const log = path.join(home, 'install.log');
  const r = runCli(['--dry-run', '--yes', '--log=' + log], {HOME: home});
  assert.strictEqual(r.status, 0);
  const entry = JSON.parse(fs.readFileSync(log, 'utf8'));
  assert.strictEqual(entry.dryRun, true);
  assert.ok(entry.results.length > 0);
  fs.rmSync(home, {recursive: true, force: true});
});

test('--uninstall removes everything and reports removed', () => {
  const home = tmpHome();
  assert.strictEqual(runCli(['--yes'], {HOME: home}).status, 0);
  assert.ok(fs.existsSync(path.join(home, '.config/com.add0n.node/host.js')));
  const r = runCli(['--uninstall'], {HOME: home});
  assert.strictEqual(r.status, 0);
  assert.ok(r.stdout.includes('removed'));
  assert.ok(!fs.existsSync(path.join(home, '.config/com.add0n.node')));
  assert.ok(!fs.existsSync(path.join(home, '.config/google-chrome/NativeMessagingHosts/com.add0n.node.json')));
  // a second uninstall has nothing to remove: skips, exit 0
  const r2 = runCli(['--uninstall'], {HOME: home});
  assert.strictEqual(r2.status, 0);
  assert.ok(r2.stdout.includes('not installed'));
  fs.rmSync(home, {recursive: true, force: true});
});

test('--uninstall --dry-run removes nothing', () => {
  const home = tmpHome();
  assert.strictEqual(runCli(['--yes'], {HOME: home}).status, 0);
  const r = runCli(['--uninstall', '--dry-run'], {HOME: home});
  assert.strictEqual(r.status, 0);
  assert.ok(r.stdout.includes('DRY RUN'));
  assert.ok(fs.existsSync(path.join(home, '.config/com.add0n.node/host.js')));
  fs.rmSync(home, {recursive: true, force: true});
});

test('--uninstall on a machine where nothing was installed exits 0', () => {
  const home = tmpHome();
  const r = runCli(['--uninstall'], {HOME: home});
  assert.strictEqual(r.status, 0);
  fs.rmSync(home, {recursive: true, force: true});
});
