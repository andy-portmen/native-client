'use strict';

const test = require('node:test');
const assert = require('node:assert');

const selection = require('../installer/selection.js');
const config = require('../config.js');

const CHROME_FIRST = config.products.chrome[0].id;
const FIREFOX_FIRST = config.products.firefox[0].id;

test('create(): both families enabled with every product', () => {
  const sel = selection.create();
  assert.strictEqual(sel.families.chrome.enabled, true);
  assert.strictEqual(sel.families.firefox.enabled, true);
  assert.strictEqual(sel.families.chrome.browserMode, 'all');
  assert.strictEqual(sel.families.chrome.products, null);
  assert.deepStrictEqual(sel.advanced, {chrome: [], firefox: []});
  assert.strictEqual(sel.hostOnly, false);
});

test('productsOf(): mirrors config.ids', () => {
  assert.deepStrictEqual(selection.productsOf('chrome'), config.ids.chrome);
  assert.deepStrictEqual(selection.productsOf('firefox'), config.ids.firefox);
});

test('resolve(): default selection enables every target', () => {
  const targets = [
    {key: 'google-chrome', label: 'Chrome', family: 'chrome', kind: 'manifest', manifestDirs: []},
    {key: 'firefox', label: 'Firefox', family: 'firefox', kind: 'manifest', manifestDirs: []}
  ];
  const plan = selection.resolve(selection.create(), targets);
  assert.strictEqual(plan.length, 2);
  assert.strictEqual(plan[0].enabled, true);
  assert.deepStrictEqual(plan[0].productIds, config.ids.chrome);
  assert.strictEqual(plan[0].skipReason, null);
});

test('resolve(): disabled family is skipped with a reason', () => {
  const sel = selection.create();
  selection.setFamily(sel, 'firefox', false);
  const plan = selection.resolve(sel, [
    {key: 'firefox', label: 'Firefox', family: 'firefox', kind: 'manifest', manifestDirs: []}
  ]);
  assert.strictEqual(plan[0].enabled, false);
  assert.strictEqual(plan[0].skipReason, 'browser not selected');
});

test('resolve(): browserMode custom keeps only the listed browsers', () => {
  const sel = selection.create();
  selection.setBrowsers(sel, 'chrome', ['brave']);
  const targets = ['google-chrome', 'brave', 'vivaldi'].map(k => (
    {key: k, label: k, family: 'chrome', kind: 'manifest', manifestDirs: []}
  ));
  const plan = selection.resolve(sel, targets);
  assert.strictEqual(plan[0].enabled, false);
  assert.strictEqual(plan[1].enabled, true);
  assert.strictEqual(plan[2].enabled, false);
});

test('resolve(): per-browser products override the family list', () => {
  const sel = selection.create();
  selection.setBrowsers(sel, 'chrome', ['google-chrome', 'brave']);
  selection.setBrowserProducts(sel, 'chrome', 'google-chrome', [CHROME_FIRST]);
  const targets = ['google-chrome', 'brave'].map(k => (
    {key: k, label: k, family: 'chrome', kind: 'manifest', manifestDirs: []}
  ));
  const plan = selection.resolve(sel, targets);
  assert.deepStrictEqual(plan[0].productIds, [CHROME_FIRST]);
  assert.strictEqual(plan[1].productIds.length, config.ids.chrome.length);
});

test('resolve(): family products apply to every browser of the family', () => {
  const sel = selection.create();
  selection.setFamilyProducts(sel, 'chrome', [CHROME_FIRST]);
  const plan = selection.resolve(sel, [
    {key: 'google-chrome', label: 'Chrome', family: 'chrome', kind: 'manifest', manifestDirs: []},
    {key: 'vivaldi', label: 'Vivaldi', family: 'chrome', kind: 'manifest', manifestDirs: []}
  ]);
  assert.deepStrictEqual(plan[0].productIds, [CHROME_FIRST]);
  assert.deepStrictEqual(plan[1].productIds, [CHROME_FIRST]);
});

test('resolve(): empty family products mark targets as skipped, not disabled', () => {
  const sel = selection.create();
  selection.setFamilyProducts(sel, 'chrome', []);
  const plan = selection.resolve(sel, [
    {key: 'google-chrome', label: 'Chrome', family: 'chrome', kind: 'manifest', manifestDirs: []}
  ]);
  assert.strictEqual(plan[0].enabled, false);
  assert.strictEqual(plan[0].skipReason, 'no products selected');
});

test('resolve(): custom IDs are merged and deduplicated', () => {
  const sel = selection.create();
  selection.setCustomIds(sel, 'chrome', [CHROME_FIRST, 'aabbccddeeffgghhiijjkkllmmnnoopp']);
  const plan = selection.resolve(sel, [
    {key: 'google-chrome', label: 'Chrome', family: 'chrome', kind: 'manifest', manifestDirs: []}
  ]);
  assert.strictEqual(plan[0].productIds.length, config.ids.chrome.length + 1);
  assert.ok(plan[0].productIds.includes('aabbccddeeffgghhiijjkkllmmnnoopp'));
  // the custom ID already exists in the catalog: no duplicate
  assert.strictEqual(
    new Set(plan[0].productIds).size, plan[0].productIds.length
  );
});

test('validateIds(): chromium needs 32 chars from [a-p]', () => {
  const good = selection.validateIds('chrome', ['aabbccddeeffgghhiijjkkllmmnnoopp']);
  assert.deepStrictEqual(good, {ids: ['aabbccddeeffgghhiijjkkllmmnnoopp'], invalid: []});
  const bad = selection.validateIds('chrome', ['zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz', 'aabbccddeeff00112233445566778899pp']);
  assert.deepStrictEqual(bad.ids, []);
  assert.strictEqual(bad.invalid.length, 2);
});

test('validateIds(): firefox accepts GUID and name@domain, plus {} and prefixes', () => {
  const {ids, invalid} = selection.validateIds('firefox', [
    '{b8fa78dd-dae1-4839-9d0e-ce5e213083ce}',
    'someone@example.com',
    'chrome-extension://abcdefghij/',
    'no spaces here'
  ]);
  assert.deepStrictEqual(ids, [
    '{b8fa78dd-dae1-4839-9d0e-ce5e213083ce}',
    'someone@example.com'
  ]);
  assert.ok(invalid.includes('abcdefghij'));
  assert.ok(invalid.includes('no spaces here'));
});

test('parseIdList(): splits on whitespace/commas and drops # comments', () => {
  assert.deepStrictEqual(
    selection.parseIdList('a, b c\nd # trailing'),
    ['a', 'b', 'c', 'd']
  );
  assert.deepStrictEqual(selection.parseIdList('# only a comment'), []);
});

test('setBrowsers() then unknown browser key stays disabled', () => {
  const sel = selection.create();
  selection.setBrowsers(sel, 'chrome', ['brave']);
  const plan = selection.resolve(sel, [
    {key: 'unknown-browser', label: 'x', family: 'chrome', kind: 'manifest', manifestDirs: []}
  ]);
  assert.strictEqual(plan[0].enabled, false);
});
