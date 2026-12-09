'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const targetsMod = require('../installer/targets.js');

test('linux targets: manifest dirs follow HOME and XDG_CONFIG_HOME', () => {
  const env = {HOME: '/home/u', XDG_CONFIG_HOME: '/home/u/xdg'};
  const t = targetsMod.getTargets('linux', env);
  const chrome = t.find(x => x.key === 'google-chrome');
  assert.deepStrictEqual(chrome.manifestDirs, ['/home/u/xdg/google-chrome/NativeMessagingHosts']);
  const firefox = t.find(x => x.key === 'firefox');
  // Firefox 147- and 147+ locations
  assert.deepStrictEqual(firefox.manifestDirs, [
    '/home/u/.mozilla/native-messaging-hosts',
    '/home/u/xdg/mozilla/native-messaging-hosts'
  ]);
  assert.ok(t.find(x => x.key === 'thunderbird'));
  assert.ok(t.every(x => x.kind === 'manifest'));
});

test('mac targets: Application Support layout incl. Helium', () => {
  const t = targetsMod.getTargets('darwin', {HOME: '/Users/u'});
  const chrome = t.find(x => x.key === 'google-chrome');
  assert.deepStrictEqual(chrome.manifestDirs, [
    '/Users/u/Library/Application Support/Google/Chrome/NativeMessagingHosts'
  ]);
  assert.ok(t.find(x => x.key === 'helium'));
  assert.ok(!t.some(x => x.key === 'comet' && !x.manifestDirs.length));
});

test('windows targets: registry keys and LOCALAPPDATA detection', () => {
  const env = {HOME: '/home/u', LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local', ProgramFiles: 'C:\\Program Files'};
  const t = targetsMod.getTargets('win32', env);
  assert.ok(t.every(x => x.kind === 'registry'));
  const chrome = t.find(x => x.key === 'google-chrome');
  assert.strictEqual(chrome.regKey, 'HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\com.add0n.node');
  assert.strictEqual(chrome.detect[0], 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe');
  assert.strictEqual(chrome.detect[2], 'C:\\Users\\u\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe');
  for (const key of ['chromium', 'microsoft-edge', 'comet', 'firefox', 'waterfox', 'thunderbird']) {
    assert.ok(t.find(x => x.key === key), 'missing target: ' + key);
  }
});

test('openbsd and other unix fall back to the linux layout', () => {
  const a = targetsMod.getTargets('openbsd', {HOME: '/home/u'});
  const b = targetsMod.getTargets('linux', {HOME: '/home/u'});
  assert.deepStrictEqual(a.map(x => x.key), b.map(x => x.key));
});

test('discoverFlatpak(): [] when flatpak is unavailable', () => {
  assert.deepStrictEqual(targetsMod.discoverFlatpak({HOME: '/h'}, () => {
    throw new Error('flatpak missing');
  }), []);
});

test('discoverFlatpak(): builds targets with .var/app paths', () => {
  const out = targetsMod.discoverFlatpak({HOME: '/h'}, () => 'com.google.Chrome\norg.mozilla.firefox\ncom.unknown.App\n');
  assert.strictEqual(out.length, 2);
  const chrome = out.find(x => x.flatpakAppId === 'com.google.Chrome');
  assert.strictEqual(chrome.family, 'chrome');
  assert.deepStrictEqual(chrome.manifestDirs, [
    path.join('/h/.var/app/com.google.Chrome/config/google-chrome/NativeMessagingHosts')
  ]);
  const firefox = out.find(x => x.flatpakAppId === 'org.mozilla.firefox');
  assert.strictEqual(firefox.manifestDirs.length, 2); // .mozilla + XDG mozilla
});

test('isDetected(): true/false/null', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const existing = fs.mkdtempSync(path.join(os.tmpdir(), 'nc-detect-'));
  const t = {detect: [path.join(existing, 'nope'), existing]};
  assert.strictEqual(targetsMod.isDetected(t), true);
  assert.strictEqual(targetsMod.isDetected({detect: [path.join(existing, 'nope')]}), false);
  assert.strictEqual(targetsMod.isDetected({}), null);
  fs.rmSync(existing, {recursive: true, force: true});
});
