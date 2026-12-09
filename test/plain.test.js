'use strict';

const test = require('node:test');
const assert = require('node:assert');

const {parseSelection} = require('../installer/ui-plain.js');

const ITEMS = [
  {key: 'google-chrome', label: 'Google Chrome'},
  {key: 'chromium', label: 'Chromium'},
  {key: 'vivaldi', label: 'Vivaldi'},
  {key: 'firefox', label: 'Mozilla Firefox'}
];

const keys = idx => idx.map(i => ITEMS[i].key).join(',');

test('empty answer and all/none', () => {
  assert.strictEqual(keys(parseSelection('', ITEMS)), 'google-chrome,chromium,vivaldi,firefox');
  assert.strictEqual(keys(parseSelection('all', ITEMS)), 'google-chrome,chromium,vivaldi,firefox');
  assert.strictEqual(keys(parseSelection('*', ITEMS)), 'google-chrome,chromium,vivaldi,firefox');
  assert.deepStrictEqual(parseSelection('none', ITEMS), []);
  assert.deepStrictEqual(parseSelection('-', ITEMS), []);
});

test('numbers and ranges', () => {
  assert.strictEqual(keys(parseSelection('1', ITEMS)), 'google-chrome');
  assert.strictEqual(keys(parseSelection('1,3', ITEMS)), 'google-chrome,vivaldi');
  assert.strictEqual(keys(parseSelection('2-4', ITEMS)), 'chromium,vivaldi,firefox');
  assert.strictEqual(keys(parseSelection('4-2', ITEMS)), 'chromium,vivaldi,firefox'); // reversed range
  assert.strictEqual(keys(parseSelection('1 3', ITEMS)), 'google-chrome,vivaldi');     // space separated
  assert.strictEqual(keys(parseSelection('1,1,2', ITEMS)), 'google-chrome,chromium');  // dedupe
});

test('names: exact key, exact label, unique fragment', () => {
  assert.strictEqual(keys(parseSelection('firefox', ITEMS)), 'firefox');
  assert.strictEqual(keys(parseSelection('Google Chrome', ITEMS)), 'google-chrome');
  assert.strictEqual(keys(parseSelection('viva', ITEMS)), 'vivaldi');
});

test('errors: out of range, unknown, ambiguous', () => {
  assert.throws(() => parseSelection('5', ITEMS), /out of range/);
  assert.throws(() => parseSelection('0', ITEMS), /out of range/);
  assert.throws(() => parseSelection('2-9', ITEMS), /out of range/);
  assert.throws(() => parseSelection('bogus', ITEMS), /unknown selection/);
  // 'chrome' matches only "Google Chrome" as a fragment; 'o' matches several
  assert.throws(() => parseSelection('o', ITEMS), /ambiguous selection/);
});
