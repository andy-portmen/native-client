'use strict';

// TUI front-end (requires Node 18+). Uses the bundled @clack/prompts.
// Multiselect key bindings: up/down move, space toggles, 'a' selects/deselects
// all, 'i' inverts, enter confirms. Empty selections are allowed everywhere.

const path = require('path');

const p = require('./tui.bundle.js');
const selection = require('./selection');
const targetsMod = require('./targets');
const reportMod = require('./report');
const core = require('./core');
const config = require('../config.js');

function detectHint(t) {
  const d = targetsMod.isDetected(t);
  return d === true ? 'detected' : d === false ? 'not found' : '';
}

// products multiselect; the chrome family is grouped by target browser.
// groupMultiselect expects options as a plain object map: {group: [items]}.
// Other families use a flat multiselect (returns null).
function productGroups(family) {
  if (family !== 'chrome') return null;
  const groups = [
    {name: 'for Chrome', re: /\(Chrome\)$/},
    {name: 'for Opera', re: /\(Opera\)$/},
    {name: 'for Edge', re: /\(Edge\)$/}
  ];
  const map = {};
  const other = [];
  config.products[family].forEach(pr => {
    const g = groups.find(g => g.re.test(pr.name));
    if (g) {
      (map[g.name] = map[g.name] || []).push({value: pr.id, label: pr.name});
    }
    else {
      other.push({value: pr.id, label: pr.name});
    }
  });
  if (other.length) map['for other Chromium browsers'] = other;
  return map;
}

async function pickProducts(family, message, initialValues) {
  const all = config.products[family].map(pr => pr.id);
  const grouped = productGroups(family);
  const value = grouped
    ? await p.groupMultiselect({
      message,
      options: grouped,
      initialValues: initialValues || all,
      required: false
    })
    : await p.multiselect({
      message,
      options: config.products[family].map(pr => ({value: pr.id, label: pr.name})),
      initialValues: initialValues || all,
      required: false
    });
  if (p.isCancel(value)) return null;
  return value;
}

async function pickFamilies(ctx, initialValues) {
  const famOptions = selection.FAMILY_KEYS.map(f => ({
    value: f,
    label: selection.FAMILY_NAMES[f],
    hint: ctx.targets.filter(t => t.family === f).length + ' browsers, ' +
      config.products[f].length + ' products'
  }));
  const fams = await p.multiselect({
    message: 'Which browser families should get the manifest?',
    options: famOptions,
    initialValues,
    required: false
  });
  if (p.isCancel(fams)) return null;
  return fams;
}

// Apply a families selection; families that are newly selected start from
// defaults so stale per-browser overrides never leak in.
function applyFamilies(sel, next, before) {
  selection.FAMILY_KEYS.forEach(f => {
    const was = before.indexOf(f) !== -1;
    const is = next.indexOf(f) !== -1;
    selection.setFamily(sel, f, is);
    if (is && !was) selection.clearFamilyOverrides(sel, f);
  });
}

// Ask (or re-ask) the browser/product setup of one family. Returns false when
// the user cancelled.
async function familySection(sel, family, ctx) {
  const fam = sel.families[family];
  const famTargets = ctx.targets.filter(t => t.family === family);
  const allProductIds = config.products[family].map(pr => pr.id);

  const customize = await p.confirm({
    message: 'Limit ' + selection.FAMILY_NAMES[family] + ' per browser?',
    initialValue: fam.browserMode === 'custom'
  });
  if (p.isCancel(customize)) return false;

  if (!customize) {
    if (fam.browserMode === 'custom') selection.clearFamilyOverrides(sel, family);
    const ids = await pickProducts(family, 'Products for ' + selection.FAMILY_NAMES[family], fam.products);
    if (ids === null) return false;
    selection.setFamilyProducts(sel, family, ids);
    return true;
  }

  const picked = await p.multiselect({
    message: 'Select browsers',
    options: famTargets.map(t => ({value: t.key, label: t.label, hint: detectHint(t)})),
    initialValues: fam.browserMode === 'custom'
      ? Object.keys(fam.browsers).filter(k => fam.browsers[k].enabled)
      : famTargets.map(t => t.key),
    required: false
  });
  if (p.isCancel(picked)) return false;
  selection.setBrowsers(sel, family, picked);
  if (picked.length === 0) {
    p.log.warn('No ' + selection.FAMILY_NAMES[family] + ' browser selected; its manifest is skipped.');
    return true;
  }
  for (const key of picked) {
    const t = famTargets.filter(x => x.key === key)[0];
    const entry = fam.browsers[key];
    const current = (entry && entry.products) || fam.products || allProductIds;
    const ids = await pickProducts(family, t.label + ' — products', current);
    if (ids === null) return false;
    selection.setBrowserProducts(sel, family, key, ids);
  }
  return true;
}

// Ask (or re-ask) the advanced custom extension IDs. Returns false on cancel.
async function advancedSection(sel, ctx, opts) {
  opts = opts || {};
  if (!opts.skipConfirm) {
    const hasIds = sel.advanced.chrome.length || sel.advanced.firefox.length;
    const answer = await p.confirm({
      message: 'Add custom extension IDs? (advanced)',
      initialValue: !!hasIds
    });
    if (p.isCancel(answer)) return false;
    if (!answer) return true;
  }
  p.log.warn('Only add extension IDs you trust — every listed ID may run native commands.');
  const chromeIds = await p.text({
    message: 'Chromium extension IDs to allow (comma/space separated, empty to skip)',
    placeholder: 'e.g. ' + config.products.chrome[0].id,
    initialValue: sel.advanced.chrome.join(', '),
    validate: v => {
      const r = selection.validateIds('chrome', selection.parseIdList(v));
      return r.invalid.length
        ? 'invalid ID(s): ' + r.invalid.join(', ') + ' — expected 32 characters from [a-p]'
        : undefined;
    }
  });
  if (p.isCancel(chromeIds)) return false;
  selection.setCustomIds(sel, 'chrome', selection.parseIdList(chromeIds));
  const firefoxIds = await p.text({
    message: 'Firefox extension IDs to allow (comma/space separated, empty to skip)',
    placeholder: 'e.g. {xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx} or name@domain',
    initialValue: sel.advanced.firefox.join(', '),
    validate: v => {
      const r = selection.validateIds('firefox', selection.parseIdList(v));
      return r.invalid.length
        ? 'invalid ID(s): ' + r.invalid.join(', ') + ' — expected a GUID or name@domain'
        : undefined;
    }
  });
  if (p.isCancel(firefoxIds)) return false;
  selection.setCustomIds(sel, 'firefox', selection.parseIdList(firefoxIds));
  return true;
}

function cancelled() {
  p.outro('Installation cancelled.');
  return {sel: null, cancelled: true};
}

// collect(ctx) → {sel, cancelled}
// Summary-first: the defaults (both families, every browser, every product)
// are shown right away; only users who pick an edit entry go through prompts.
async function collect(ctx) {
  const flags = ctx.flags || {};
  p.intro('native-client installer v' + config.version);
  p.note(
    'Platform: ' + ctx.platform + '\n' +
    'Host directory: ' + path.join(ctx.customRoot, core.HOST_DIR_NAME) +
    (flags.dryRun ? '\nMode: DRY RUN (nothing will be written)' : ''),
    'Environment'
  );

  const sel = selection.create();

  // --advanced jumps straight into the custom-ID editor before the summary
  if (flags.advanced && !(await advancedSection(sel, ctx, {skipConfirm: true}))) return cancelled();

  // review loop: install, edit one section (previous answers become the
  // defaults), or cancel
  for (;;) {
    const resolved = selection.resolve(sel, ctx.targets);
    p.note(reportMod.summary(sel, ctx.targets, ctx.customRoot, resolved), 'Installation summary');
    const action = await p.select({
      message: 'Review the plan — what next?',
      initialValue: 'install',
      options: [
        {value: 'install', label: 'Install now'},
        // visual separators: clack skips disabled rows, so they can't be picked
        {value: null, label: '─'.repeat(36), disabled: true},
        {value: 'families', label: 'Edit browser families'},
        {value: 'products', label: 'Edit products'},
        {value: 'advanced', label: 'Edit custom extension IDs'},
        {value: null, label: '─'.repeat(36), disabled: true},
        {value: 'uninstall', label: 'Uninstall'},
        {value: null, label: '─'.repeat(36), disabled: true},
        {value: 'cancel', label: 'Cancel'}
      ]
    });
    if (p.isCancel(action) || action === 'cancel') return cancelled();
    if (!action) continue;

    if (action === 'install') return {sel, cancelled: false};

    if (action === 'uninstall') {
      p.note(
        'This removes every native messaging manifest, the Flatpak wrappers\n' +
        'and the host application in ' + path.join(ctx.customRoot, core.HOST_DIR_NAME) + '.',
        'Uninstall'
      );
      const go = await p.confirm({message: 'Remove all installed files?', initialValue: true});
      if (p.isCancel(go)) return cancelled();
      if (!go) continue;
      return {sel, cancelled: false, uninstall: true};
    }

    if (action === 'families') {
      const before = selection.FAMILY_KEYS.filter(f => sel.families[f].enabled);
      const next = await pickFamilies(ctx, before);
      if (next === null) return cancelled();
      applyFamilies(sel, next, before);
      sel.hostOnly = false;
      if (next.length === 0) {
        const hostOnly = await p.confirm({
          message: 'No browsers selected. Install the host application only?',
          initialValue: false
        });
        if (p.isCancel(hostOnly)) return cancelled();
        if (hostOnly) {
          sel.hostOnly = true;
          return {sel, cancelled: false};
        }
        continue;
      }
      // families switched on during this edit need their own configuration
      for (const f of next.filter(f2 => before.indexOf(f2) === -1)) {
        if (!(await familySection(sel, f, ctx))) return cancelled();
      }
    }
    else if (action === 'products') {
      const enabled = selection.FAMILY_KEYS.filter(f => sel.families[f].enabled);
      if (!enabled.length) {
        p.log.warn('No browser family is selected; edit the families first.');
        continue;
      }
      let toEdit = enabled;
      if (enabled.length > 1) {
        const which = await p.select({
          message: 'Which products do you want to edit?',
          initialValue: enabled[0],
          options: enabled.map(f => ({value: f, label: selection.FAMILY_NAMES[f]}))
            .concat([{value: 'all', label: 'All families'}])
        });
        if (p.isCancel(which)) return cancelled();
        toEdit = which === 'all' ? enabled : enabled.filter(f => f === which);
        if (!toEdit.length) continue;
      }
      for (const f of toEdit) {
        if (!(await familySection(sel, f, ctx))) return cancelled();
      }
    }
    else if (action === 'advanced') {
      if (!(await advancedSection(sel, ctx, {skipConfirm: true}))) return cancelled();
    }
  }
}

// execute(ctx, sel) → outcome | null (cancelled)
async function execute(ctx, sel) {
  for (;;) {
    const spinner = p.spinner();
    spinner.start('Installing');
    try {
      const outcome = await core.run({
        sel,
        platform: ctx.platform,
        env: ctx.env,
        targets: ctx.targets,
        customDir: ctx.customDir,
        dryRun: !!(ctx.flags && ctx.flags.dryRun),
        addNode: !!(ctx.flags && ctx.flags.addNode),
        appDir: ctx.appDir,
        onEvent: e => {
          if (e.type === 'stage') spinner.message(e.message);
          else if (e.type === 'target') spinner.message(e.label + ' — ' + e.status);
        }
      });
      spinner.stop(outcome.dryRun ? 'Dry run complete' : 'Installation finished', 0);
      return outcome;
    }
    catch (e) {
      spinner.stop('Failed', 1);
      if (e.fatal === 'permissions') {
        p.log.error('Cannot write to "' + e.hostDir + '" (' + e.code + ')');
        const dir = await p.text({
          message: 'Enter a writable directory for the host',
          placeholder: ctx.customRoot,
          initialValue: ctx.customRoot
        });
        if (p.isCancel(dir)) return null;
        ctx.customDir = dir;
        ctx.customRoot = core.resolveCustomRoot(ctx.platform, ctx.env, dir);
        continue;
      }
      throw e;
    }
  }
}

// uninstall(ctx) → outcome
async function uninstall(ctx) {
  for (;;) {
    const spinner = p.spinner();
    spinner.start('Uninstalling');
    try {
      const outcome = await core.uninstall({
        platform: ctx.platform,
        env: ctx.env,
        targets: ctx.targets,
        customDir: ctx.customDir,
        dryRun: !!(ctx.flags && ctx.flags.dryRun),
        appDir: ctx.appDir,
        onEvent: e => {
          if (e.type === 'stage') spinner.message(e.message);
          else if (e.type === 'target') spinner.message(e.label + ' — ' + e.status);
        }
      });
      spinner.stop(outcome.dryRun ? 'Dry run complete' : 'Uninstall finished', 0);
      return outcome;
    }
    catch (e) {
      spinner.stop('Failed', 1);
      throw e;
    }
  }
}

function done(outcome) {
  if (outcome && outcome.uninstall) {
    p.outro('Uninstall complete.');
    return;
  }
  p.outro(outcome && outcome.dryRun ? 'Dry run complete — nothing was written.' : 'Native host is ready.');
}

module.exports = {collect, execute, uninstall, done, productGroups};
