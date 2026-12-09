'use strict';

// Selection model shared by all installer front-ends (TUI, plain, flags).
//
// {
//   families: {
//     chrome: {
//       enabled: true,
//       browserMode: 'all' | 'custom',   // custom = explicit browser list
//       products: null | [id, ...],      // null = every product of the family
//       browsers: { <targetKey>: {enabled: true, products: null | [id]} }
//     },
//     firefox: { ... }
//   },
//   advanced: {chrome: [id, ...], firefox: [id, ...]},  // custom extension IDs
//   hostOnly: false                  // install the host application only
// }

const config = require('../config.js');

const FAMILY_KEYS = ['chrome', 'firefox'];
const FAMILY_NAMES = {
  chrome: 'Chromium-based browsers',
  firefox: 'Firefox-based browsers'
};

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function create() {
  const sel = {families: {}, advanced: {chrome: [], firefox: []}, hostOnly: false};
  FAMILY_KEYS.forEach(f => {
    sel.families[f] = {enabled: true, browserMode: 'all', products: null, browsers: {}};
  });
  return sel;
}

function productsOf(family) {
  return (config.products[family] || []).map(p => p.id);
}

function setFamily(sel, family, enabled) {
  if (sel.families[family]) sel.families[family].enabled = !!enabled;
}

// Switch a family to an explicit browser selection; the listed keys stay
// enabled and every other browser of the family is disabled.
function setBrowsers(sel, family, keys) {
  const fam = sel.families[family];
  if (!fam) return;
  fam.browserMode = 'custom';
  fam.browsers = {};
  (keys || []).forEach(k => {
    fam.browsers[k] = {enabled: true, products: null};
  });
}

function setBrowserProducts(sel, family, key, ids) {
  const fam = sel.families[family];
  const b = fam && fam.browsers[key];
  if (b) b.products = (ids || []).slice();
}

function setFamilyProducts(sel, family, ids) {
  const fam = sel.families[family];
  if (fam) fam.products = (ids || []).slice();
}

// Reset a family to its defaults (all browsers, catalog products). Used when
// the user leaves per-browser customization or re-selects a family, so stale
// per-browser overrides never linger invisibly.
function clearFamilyOverrides(sel, family) {
  const fam = sel.families[family];
  if (!fam) return;
  fam.browserMode = 'all';
  fam.browsers = {};
  fam.products = null;
}

// --- custom (advanced) extension IDs -------------------------------------

function stripPrefix(id) {
  return String(id).trim()
    .replace(/^chrome-extension:\/\//, '')
    .replace(/\/+$/, '');
}

// Split free-form user input into tokens; '#' starts a comment (to the end of
// the line).
function parseIdList(text) {
  return String(text || '')
    .split(/\n/)
    .map(line => line.replace(/#.*/, ''))
    .join(' ')
    .split(/[\s,]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

// Validate tokens against the family rules:
//   chrome:  32 characters from [a-p] (Chromium Web Store IDs)
//   firefox: GUID (braces optional) or name@domain
// Returns {ids, invalid}; duplicates are silently dropped.
function validateIds(family, tokens) {
  const ids = [];
  const invalid = [];
  const seen = {};
  (tokens || []).forEach(token => {
    let id = stripPrefix(token);
    if (family === 'chrome') {
      id = id.replace(/^\{/, '').replace(/\}$/, '');
    }
    const ok = family === 'chrome'
      ? /^[a-p]{32}$/.test(id)
      : (/^\{?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\}?$/i.test(id) ||
        /^[^\s@]+@[^\s@]+$/.test(id));
    if (!ok) {
      invalid.push(id);
      return;
    }
    if (seen[id]) return;
    seen[id] = true;
    ids.push(id);
  });
  return {ids, invalid};
}

function setCustomIds(sel, family, tokens) {
  sel.advanced[family] = validateIds(family, tokens).ids;
}

// --- resolution ----------------------------------------------------------

function familyProducts(sel, family) {
  const fam = sel.families[family];
  if (fam && fam.products) return fam.products;
  return productsOf(family);
}

function browserProducts(sel, family, key) {
  const fam = sel.families[family];
  const b = fam && fam.browsers[key];
  if (b && b.products) return b.products;
  return familyProducts(sel, family);
}

// Resolve a target list into one installation entry per target.
// Entries are ordered like the targets; `enabled` is false when the target is
// not selected or has no products left, in which case `skipReason` says why.
function resolve(sel, targets) {
  return (targets || []).map(t => {
    const fam = sel.families[t.family] || {enabled: false, browserMode: 'all'};
    let enabled = !!fam.enabled;
    if (enabled && fam.browserMode === 'custom') {
      const b = fam.browsers[t.key];
      enabled = !!(b && b.enabled);
    }
    const merged = [];
    const seen = {};
    browserProducts(sel, t.family, t.key)
      .concat(sel.advanced[t.family] || [])
      .forEach(id => {
        if (!seen[id]) {
          seen[id] = true;
          merged.push(id);
        }
      });
    const skipReason = !enabled
      ? 'browser not selected'
      : (merged.length === 0 ? 'no products selected' : null);
    return {
      target: t,
      enabled: enabled && merged.length > 0,
      productIds: merged,
      skipReason
    };
  });
}

module.exports = {
  FAMILY_KEYS,
  FAMILY_NAMES,
  create,
  productsOf,
  setFamily,
  setBrowsers,
  setBrowserProducts,
  setFamilyProducts,
  clearFamilyOverrides,
  parseIdList,
  validateIds,
  setCustomIds,
  resolve
};
