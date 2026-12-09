'use strict';

// Tests the TUI flow logic with a scripted @clack/prompts mock. The real
// rendering is clack's job; here we verify which selection the TUI builds.

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

const config = require('../config.js');

function makeMock(script) {
  // script: {multiselect: [answers...], confirm: [...], text: [...], select: [...]}
  const queue = {
    multiselect: (script.multiselect || []).slice(),
    groupMultiselect: (script.groupMultiselect || []).slice(),
    confirm: (script.confirm || []).slice(),
    text: (script.text || []).slice(),
    select: (script.select || []).slice()
  };
  const calls = [];
  const shift = (kind, fallback) => queue[kind].length ? queue[kind].shift() : fallback;
  // shape guards matching what @clack/prompts 1.x really expects
  const assertOptionItems = (items, where) => {
    assert.ok(Array.isArray(items), where + ': options must be an array of items');
    items.forEach(it => {
      assert.ok(it && typeof it === 'object' && typeof it.value !== 'undefined' && typeof it.label === 'string',
        where + ': every option needs {value, label}');
    });
  };
  return {
    calls,
    intro() {}, outro() {}, note() {},
    log: {warn() {}, info() {}, error() {}, step() {}},
    spinner: () => ({start() {}, stop() {}, message() {}}),
    isCancel: () => false,
    multiselect: async opts => {
      assertOptionItems(opts.options, 'multiselect("' + opts.message + '")');
      calls.push({kind: 'multiselect', message: opts.message});
      return shift('multiselect', opts.initialValues);
    },
    groupMultiselect: async opts => {
      // clack's GroupMultiSelectPrompt expects {groupName: [items]}
      assert.ok(opts.options && typeof opts.options === 'object' && !Array.isArray(opts.options),
        'groupMultiselect("' + opts.message + '"): options must be a plain object map');
      Object.keys(opts.options).forEach(group => {
        assertOptionItems(opts.options[group], 'groupMultiselect("' + opts.message + '") group "' + group + '"');
      });
      calls.push({kind: 'groupMultiselect', message: opts.message});
      return shift('groupMultiselect', opts.initialValues);
    },
    confirm: async opts => {
      calls.push({kind: 'confirm', message: opts.message});
      return shift('confirm', opts.initialValue);
    },
    select: async opts => {
      assert.ok(Array.isArray(opts.options), 'select("' + opts.message + '"): options must be an array');
      opts.options.forEach(it => {
        assert.ok(it && typeof it === 'object' && 'value' in it,
          'select("' + opts.message + '"): every option needs a value');
        if (it.disabled) {
          assert.strictEqual(it.value, null, 'disabled select options use value: null');
          assert.strictEqual(typeof it.label, 'string', 'disabled select options need a string label');
        }
      });
      calls.push({kind: 'select', message: opts.message, options: opts.options});
      return shift('select', 'install');
    },
    text: async opts => {
      calls.push({kind: 'text', message: opts.message});
      return shift('text', opts.initialValue || '');
    }
  };
}

function loadTui(mock) {
  const bundlePath = require.resolve('../installer/tui.bundle.js');
  const tuiPath = require.resolve('../installer/ui-tui.js');
  require.cache[bundlePath] = {
    id: bundlePath, filename: bundlePath, loaded: true, exports: mock
  };
  delete require.cache[tuiPath];
  return require(tuiPath);
}

function ctx(targets) {
  return {
    platform: 'linux',
    env: {HOME: '/tmp'},
    targets,
    flags: {},
    customDir: undefined,
    customRoot: '/tmp/.config',
    appDir: path.resolve(__dirname, '..')
  };
}

const TARGETS = [
  {key: 'google-chrome', label: 'Google Chrome', family: 'chrome', kind: 'manifest', manifestDirs: [], detect: []},
  {key: 'brave', label: 'Brave', family: 'chrome', kind: 'manifest', manifestDirs: [], detect: []},
  {key: 'firefox', label: 'Firefox', family: 'firefox', kind: 'manifest', manifestDirs: [], detect: []}
];

test('TUI: defaults install straight from the summary without any prompts', async () => {
  const mock = makeMock({});
  const tui = loadTui(mock);
  const {sel, cancelled} = await tui.collect(ctx(TARGETS));
  assert.strictEqual(cancelled, false);
  assert.strictEqual(sel.families.chrome.enabled, true);
  assert.strictEqual(sel.families.firefox.enabled, true);
  assert.strictEqual(sel.families.chrome.browserMode, 'all');
  assert.deepStrictEqual(sel.advanced, {chrome: [], firefox: []});
  // no wizard prompts before the summary: the only call is the review select
  assert.strictEqual(mock.calls.length, 1);
  assert.strictEqual(mock.calls[0].kind, 'select');
  assert.ok(mock.calls[0].message.includes('what next'));
  // the summary menu: Install now | sep | edits | sep | Uninstall | sep | Cancel
  const menu = mock.calls[0].options;
  assert.strictEqual(menu[0].value, 'install');
  assert.strictEqual(menu.findIndex(o => o.disabled), 1, 'separator sits right after "Install now"');
  assert.strictEqual(menu[2].value, 'families');
  assert.strictEqual(menu[4].value, 'advanced');
  assert.strictEqual(menu[5].value, null, 'separator after the edit group');
  assert.strictEqual(menu[6].value, 'uninstall');
  assert.strictEqual(menu[7].value, null, 'separator after Uninstall');
  assert.strictEqual(menu[8].value, 'cancel');
  assert.strictEqual(menu.length, 9);
});

test('TUI: --advanced opens the custom-ID editor before the summary', async () => {
  const customId = 'aabbccddeeffgghhiijjkkllmmnnoopp';
  const mock = makeMock({text: [customId, 'user@example.com']});
  const tui = loadTui(mock);
  const c = ctx(TARGETS);
  c.flags = {advanced: true};
  const {sel} = await tui.collect(c);
  assert.deepStrictEqual(sel.advanced.chrome, [customId]);
  assert.deepStrictEqual(sel.advanced.firefox, ['user@example.com']);
  // editor first, then the summary select
  assert.strictEqual(mock.calls[0].kind, 'text');
  assert.strictEqual(mock.calls[2].kind, 'select');
});

test('TUI: editing products reaches the grouped chrome prompt', async () => {
  const chromeAll = config.products.chrome.map(p => p.id);
  const mock = makeMock({
    select: ['products', 'chrome', 'install'],
    confirm: [true],                  // customize chrome per browser?
    multiselect: [['google-chrome']], // browsers of the chrome family
    groupMultiselect: [chromeAll]     // products for Google Chrome
  });
  const tui = loadTui(mock);
  const {sel} = await tui.collect(ctx(TARGETS));
  assert.strictEqual(sel.families.chrome.browserMode, 'custom');
  assert.ok(sel.families.chrome.browsers['google-chrome']);
  assert.ok(!sel.families.chrome.browsers.brave);
  assert.strictEqual(sel.families.firefox.browserMode, 'all'); // untouched
  const plan = require('../installer/selection.js').resolve(sel, TARGETS);
  const chrome = plan.find(p => p.target.key === 'google-chrome');
  const brave = plan.find(p => p.target.key === 'brave');
  assert.strictEqual(chrome.enabled, true);
  assert.strictEqual(brave.enabled, false);
});

test('TUI: product edit without customization shows the family prompt', async () => {
  const mock = makeMock({
    select: ['products', 'chrome', 'install'],
    confirm: [false]
  });
  const tui = loadTui(mock);
  await tui.collect(ctx(TARGETS));
  const msg = mock.calls.find(c => c.kind === 'groupMultiselect').message;
  assert.ok(msg.includes('Products for Chromium-based browsers'));
});

test('TUI: editing families can disable one and keeps the other intact', async () => {
  const mock = makeMock({
    select: ['families', 'install'],
    multiselect: [['firefox']]
  });
  const tui = loadTui(mock);
  const {sel} = await tui.collect(ctx(TARGETS));
  assert.strictEqual(sel.families.chrome.enabled, false);
  assert.strictEqual(sel.families.firefox.enabled, true);
  assert.strictEqual(sel.families.firefox.browserMode, 'all');
});

test('TUI: re-selecting a family starts it from defaults', async () => {
  const firefoxAll = config.products.firefox.map(p => p.id);
  const mock = makeMock({
    select: ['families', 'families', 'install'],
    multiselect: [
      ['chrome'],              // edit 1: drop firefox
      ['chrome', 'firefox'],   // edit 2: re-enable firefox
      firefoxAll               // firefox products prompt after re-enable
    ],
    confirm: [false]   // firefox re-ask: customize? no
  });
  const tui = loadTui(mock);
  const {sel} = await tui.collect(ctx(TARGETS));
  assert.strictEqual(sel.families.chrome.enabled, true);
  assert.strictEqual(sel.families.chrome.browserMode, 'all'); // untouched
  assert.strictEqual(sel.families.firefox.enabled, true);
  assert.strictEqual(sel.families.firefox.browserMode, 'all'); // reset to defaults
  const plan = require('../installer/selection.js').resolve(sel, TARGETS);
  const firefox = plan.find(p => p.target.key === 'firefox');
  assert.strictEqual(firefox.productIds.length, config.ids.firefox.length);
  // chrome was not re-asked (it stayed enabled the whole time)
  assert.ok(!mock.calls.some(c => c.kind === 'groupMultiselect'));
});

test('TUI: deselecting all families offers host-only install', async () => {
  const mock = makeMock({
    select: ['families', 'install'],
    multiselect: [[]],
    confirm: [true]                    // host-only? yes
  });
  const tui = loadTui(mock);
  const {sel} = await tui.collect(ctx(TARGETS));
  assert.strictEqual(sel.hostOnly, true);
});

test('TUI: deselecting all families and declining host-only returns to the summary', async () => {
  const mock = makeMock({
    select: ['families', 'cancel'],
    multiselect: [[]],
    confirm: [false]                   // host-only? no
  });
  const tui = loadTui(mock);
  const {sel, cancelled} = await tui.collect(ctx(TARGETS));
  assert.strictEqual(cancelled, true);
  assert.strictEqual(sel, null);
});

test('TUI: editing advanced IDs updates them', async () => {
  const mock = makeMock({
    select: ['advanced', 'advanced', 'install'],
    text: [
      'aabbccddeeffgghhiijjkkllmmnnoopp', 'user@example.com',   // first edit
      'aabbccddeeffgghhiijjkkllmmnnoopp', 'other@example.com'   // second edit
    ]
  });
  const tui = loadTui(mock);
  const {sel} = await tui.collect(ctx(TARGETS));
  assert.deepStrictEqual(sel.advanced.chrome, ['aabbccddeeffgghhiijjkkllmmnnoopp']);
  assert.deepStrictEqual(sel.advanced.firefox, ['other@example.com']);
});

test('TUI: choosing Uninstall asks for confirmation and hands over', async () => {
  const mock = makeMock({
    select: ['uninstall'],
    confirm: [true]
  });
  const tui = loadTui(mock);
  const {sel, cancelled, uninstall} = await tui.collect(ctx(TARGETS));
  assert.strictEqual(cancelled, false);
  assert.strictEqual(uninstall, true);
  assert.ok(sel); // selection stays available; unused for uninstall
  const confirmMsg = mock.calls.find(c => c.kind === 'confirm').message;
  assert.ok(confirmMsg.includes('Remove all installed files'));
});

test('TUI: declining the uninstall confirmation returns to the summary', async () => {
  const mock = makeMock({
    select: ['uninstall', 'cancel'],
    confirm: [false]
  });
  const tui = loadTui(mock);
  const {cancelled} = await tui.collect(ctx(TARGETS));
  assert.strictEqual(cancelled, true);
});

test('TUI: cancel at the summary is a cancellation', async () => {
  const mock = makeMock({select: ['cancel']});
  const tui = loadTui(mock);
  const {cancelled} = await tui.collect(ctx(TARGETS));
  assert.strictEqual(cancelled, true);
});

test('TUI: product groups cover the whole chrome catalog', async () => {
  const {productGroups} = require('../installer/ui-tui.js');
  const groups = productGroups('chrome');
  const seen = [];
  Object.keys(groups).forEach(name => {
    assert.ok(name.length > 0);
    groups[name].forEach(it => seen.push(it.value));
  });
  // every chrome product appears exactly once across the groups
  assert.deepStrictEqual(seen.sort(), config.ids.chrome.slice().sort());
  // firefox is not grouped (plain multiselect there)
  assert.strictEqual(productGroups('firefox'), null);
});
