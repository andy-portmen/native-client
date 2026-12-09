'use strict';

const test = require('node:test');
const assert = require('node:assert');

const report = require('../installer/report.js');

const OUTCOME = {
  dryRun: false,
  platform: 'linux',
  hostDir: '/x/com.add0n.node',
  hostInstalled: true,
  results: [
    {key: 'a', label: 'Google Chrome', status: 'ok', message: '', paths: ['/a/com.add0n.node.json']},
    {key: 'b', label: 'Vivaldi', status: 'skipped', message: 'no products selected', paths: []},
    {key: 'c', label: 'Brave', status: 'failed', message: 'EACCES: permission denied', paths: []}
  ],
  ops: []
};

test('format(): marks, messages and hints', () => {
  const lines = report.format(OUTCOME, {color: false, unicode: true});
  const joined = lines.join('\n');
  assert.ok(lines.some(l => l.startsWith('\u2714') && l.includes('Google Chrome') && l.includes('/a/com.add0n.node.json')));
  assert.ok(lines.some(l => l.startsWith('\u2013') && l.includes('no products selected')));
  assert.ok(lines.some(l => l.startsWith('\u2718') && l.includes('EACCES')));
  assert.ok(joined.includes('hint: Permission denied'));
  assert.ok(joined.includes('Host application: /x/com.add0n.node'));
  assert.ok(joined.includes('1 installed'));
  assert.ok(joined.includes('1 skipped'));
  assert.ok(joined.includes('1 failed'));
});

test('format(): ascii marks and dry-run banner', () => {
  const lines = report.format(Object.assign({}, OUTCOME, {dryRun: true}), {color: false, unicode: false});
  const joined = lines.join('\n');
  assert.ok(joined.includes('DRY RUN'));
  assert.ok(lines.some(l => l.startsWith('+')));
  assert.ok(lines.some(l => l.startsWith('-')));
  assert.ok(lines.some(l => l.startsWith('!')));
});

test('format(): quiet mode hides ok entries', () => {
  const lines = report.format(OUTCOME, {color: false, quiet: true});
  assert.ok(!lines.some(l => l.includes('Google Chrome')));
  assert.ok(lines.some(l => l.includes('Vivaldi')));
  assert.ok(lines.some(l => l.includes('Brave')));
});

test('format(): hint for ENOSPC and unknown codes', () => {
  assert.ok(report.hintFor({message: 'ENOSPC: no space left on device'}).includes('space'));
  assert.strictEqual(report.hintFor({message: 'EWHOOPS: nope'}), null);
});

test('summary(): lists enabled targets, product counts and custom IDs', () => {
  const sel = require('../installer/selection.js').create();
  const selection = require('../installer/selection.js');
  selection.setBrowsers(sel, 'chrome', ['google-chrome']);
  selection.setFamilyProducts(sel, 'chrome', ['id1']);
  selection.setCustomIds(sel, 'firefox', ['a@b.c']);
  const targets = [
    {key: 'google-chrome', label: 'Google Chrome', family: 'chrome'},
    {key: 'firefox', label: 'Firefox', family: 'firefox'}
  ];
  const resolved = selection.resolve(sel, targets);
  const text = report.summary(sel, targets, '/root', resolved);
  assert.ok(text.includes('1 of 1 browsers'));
  assert.ok(text.includes('- Google Chrome (1 products)'));
  assert.ok(text.includes('+ 1 custom extension ID(s)'));
  assert.ok(text.includes('Host directory: /root/com.add0n.node'));
});
