'use strict';

const test = require('node:test');
const assert = require('node:assert');

const registryMod = require('../installer/registry.js');

test('add(): spawns reg with the correct arguments', async () => {
  const calls = [];
  const reg = registryMod.make((cmd, args, cb) => {
    calls.push({cmd, args});
    cb(null, '');
  });
  await new Promise((resolve, reject) => {
    reg.add('HKCU\\Software\\X\\com.add0n.node', 'C:\\Program Files\\x.json', {}, (e, stderr) => e ? reject(e) : resolve());
  });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].cmd, 'reg');
  assert.deepStrictEqual(calls[0].args, [
    'add', 'HKCU\\Software\\X\\com.add0n.node', '/ve', '/t', 'REG_SZ',
    '/d', 'C:\\Program Files\\x.json', '/f'
  ]);
});

test('add(): dryRun does not spawn', async () => {
  let called = 0;
  const reg = registryMod.make(() => called++);
  const info = await new Promise(resolve => {
    reg.add('HKCU\\k', 'v', {dryRun: true}, (e, result) => resolve(result));
  });
  assert.strictEqual(called, 0);
  assert.deepStrictEqual(info, {key: 'HKCU\\k', value: 'v'});
});

test('remove(): missing keys are not an error', async () => {
  const reg = registryMod.make((cmd, args, cb) => {
    cb(new Error('reg: unable to find the specified registry key or value'));
  });
  await new Promise((resolve, reject) => {
    reg.remove('HKCU\\missing', {}, e => e ? reject(e) : resolve());
  });
});

test('remove(): other errors propagate', async () => {
  const reg = registryMod.make((cmd, args, cb) => {
    cb(new Error('access denied'));
  });
  await new Promise((resolve, reject) => {
    reg.remove('HKCU\\k', {}, e => e ? resolve(e) : reject(new Error('should have failed')));
  }).then(e => assert.ok(e.message.includes('access denied')));
});
