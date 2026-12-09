'use strict';

// Plain (line-based) front-end. No dependencies and no raw terminal mode, so
// it runs on Node 7.6+ and works with piped stdin:
//   printf '1,3\nall\ny\n' | ./install.sh --plain
//
// Answers are numbered lists: 'all', 'none', single numbers, comma separated
// numbers/ranges ('1,3,5-8') or (unique) name fragments. An empty answer
// always picks the default.

const readline = require('readline');
const path = require('path');

const selection = require('./selection');
const targetsMod = require('./targets');
const reportMod = require('./report');
const core = require('./core');
const config = require('../config.js');

function pad(text, width) {
  text = String(text);
  while (text.length < width) text += ' ';
  return text;
}

// Parse a selection answer against items [{key, label}]; returns indices.
// Throws a descriptive Error on bad input.
function parseSelection(input, items) {
  const text = String(input || '').trim().toLowerCase();
  if (text === '' || text === 'all' || text === '*' || text === 'a') {
    return items.map((item, i) => i);
  }
  if (text === 'none' || text === '-') return [];
  const picked = [];
  const push = i => {
    if (picked.indexOf(i) === -1) picked.push(i);
  };
  text.split(/[,\s]+/).forEach(part => {
    if (!part) return;
    const range = /^(\d+)-(\d+)$/.exec(part);
    if (range) {
      let a = +range[1];
      let b = +range[2];
      if (a > b) {
        const tmp = a;
        a = b;
        b = tmp;
      }
      if (a < 1 || b > items.length) throw new Error('out of range: ' + part);
      for (let i = a; i <= b; i++) push(i - 1);
      return;
    }
    if (/^\d+$/.test(part)) {
      const i = +part;
      if (i < 1 || i > items.length) throw new Error('out of range: ' + part);
      push(i - 1);
      return;
    }
    // name match: exact key or label first, then unique substring
    let matches = [];
    items.forEach((it, i) => {
      if (it.key.toLowerCase() === part || it.label.toLowerCase() === part) matches.push(i);
    });
    if (matches.length === 0) {
      items.forEach((it, i) => {
        if (it.label.toLowerCase().indexOf(part) !== -1 && matches.indexOf(i) === -1) matches.push(i);
      });
    }
    if (matches.length === 0) throw new Error('unknown selection: ' + part);
    if (matches.length > 1) throw new Error('ambiguous selection: ' + part);
    push(matches[0]);
  });
  return picked.sort((x, y) => x - y);
}

// Prompt + answer plumbing. readline.question consumes only the line that
// arrives while it is pending, so piped input (all lines arriving in one
// chunk) would silently lose answers. We queue lines ourselves instead and
// print the prompt directly.
function makeAsker(rl) {
  const buffered = [];
  const pending = [];
  let closed = false;
  rl.on('line', line => {
    if (pending.length) pending.shift()(line);
    else buffered.push(line);
  });
  rl.on('close', () => {
    closed = true;
    pending.splice(0).forEach(resolve => resolve(''));
  });
  return q => new Promise(resolve => {
    process.stdout.write(q);
    if (buffered.length) return resolve(buffered.shift());
    if (closed) return resolve('');
    pending.push(resolve);
  });
}

function createRl() {
  return readline.createInterface({input: process.stdin, output: process.stdout});
}

function isYes(answer) {
  const t = String(answer || '').trim().toLowerCase();
  return t === 'y' || t === 'yes';
}

function detectHint(t) {
  const d = targetsMod.isDetected(t);
  return d === true ? 'detected' : d === false ? 'not found' : '';
}

function printList(title, items, marked) {
  console.log('\n' + title);
  const width = items.reduce((m, it) => Math.max(m, it.label.length), 8);
  items.forEach((it, i) => {
    const extra = it.hint ? '  (' + it.hint + ')' : '';
    const mark = marked && marked.indexOf(i) !== -1 ? '*' : ' ';
    console.log('  ' + mark + pad(i + 1 + ')', 5) + pad(it.label, width + 2) + extra);
  });
}

// Repeatedly ask a numbered selection until the answer parses.
// opts.defaultIndices: returned for an empty answer (default: every item);
// opts.marked: indices printed with a '*' to show the current selection;
// opts.defaultLabel: word shown in the prompt for the empty answer.
async function askNumbered(ask, title, items, opts) {
  opts = opts || {};
  printList(title, items, opts.marked);
  for (;;) {
    const answer = await ask('Select [' + (opts.defaultLabel || 'all') + ']: ');
    if (answer.trim() === '' && opts.defaultIndices) {
      return opts.defaultIndices.slice();
    }
    try {
      return parseSelection(answer, items);
    }
    catch (e) {
      console.log('  ! ' + e.message);
    }
  }
}

async function askValidated(ask, question, validate) {
  for (;;) {
    const answer = await ask(question);
    const error = validate(answer);
    if (!error) return answer;
    console.log('  ! ' + error);
  }
}

// Ask (or re-ask) the browser/product setup of one family.
async function familySection(ask, sel, family, ctx) {
  const fam = sel.families[family];
  const famTargets = ctx.targets.filter(t => t.family === family);
  const productItems = config.products[family].map(p => ({key: p.id, label: p.name}));
  const allIds = productItems.map(p => p.key);
  const indicesOf = ids => ids
    .map(id => allIds.indexOf(id))
    .filter(i => i !== -1);

  const wasCustom = fam.browserMode === 'custom';
  const customizeAnswer = await ask('Limit ' + selection.FAMILY_NAMES[family] +
    ' per browser? [' + (wasCustom ? 'Y/n' : 'y/N') + ']: ');
  const customize = customizeAnswer.trim() === '' ? wasCustom : isYes(customizeAnswer);

  if (!customize) {
    if (wasCustom) selection.clearFamilyOverrides(sel, family);
    const picked = await askNumbered(ask, 'Products for ' + selection.FAMILY_NAMES[family] + ':',
      productItems, {
        defaultIndices: indicesOf(fam.products || allIds),
        defaultLabel: fam.products ? 'current' : 'all'
      });
    selection.setFamilyProducts(sel, family, picked.map(i => config.products[family][i].id));
    return;
  }

  const enabledKeys = fam.browserMode === 'custom'
    ? Object.keys(fam.browsers).filter(k => fam.browsers[k].enabled)
    : famTargets.map(t => t.key);
  const pickedBrowsers = await askNumbered(ask, 'Browsers (' + selection.FAMILY_NAMES[family] + '):',
    famTargets, {
      defaultIndices: enabledKeys.map(k => famTargets.findIndex(t => t.key === k)).filter(i => i !== -1),
      marked: enabledKeys.map(k => famTargets.findIndex(t => t.key === k)).filter(i => i !== -1),
      defaultLabel: wasCustom ? 'current' : 'all'
    });
  const keys = pickedBrowsers.map(i => famTargets[i].key);
  selection.setBrowsers(sel, family, keys);
  if (keys.length === 0) {
    console.log('  -> no ' + selection.FAMILY_NAMES[family] + ' browser selected; its manifest is skipped');
    return;
  }
  for (const key of keys) {
    const t = famTargets.filter(x => x.key === key)[0];
    const entry = fam.browsers[key];
    const current = (entry && entry.products) || fam.products || allIds;
    const picked = await askNumbered(ask, 'Products for ' + t.label + ':', productItems, {
      defaultIndices: indicesOf(current),
      defaultLabel: 'current'
    });
    selection.setBrowserProducts(sel, family, key, picked.map(i => config.products[family][i].id));
  }
}

// Ask (or re-ask) the advanced custom extension IDs. An empty answer keeps the
// current list, "none" clears it.
async function advancedSection(ask, sel, opts) {
  opts = opts || {};
  if (!opts.skipConfirm) {
    const advanced = isYes(await ask('Add custom extension IDs (advanced)? [y/N]: '));
    if (!advanced) return;
  }
  const editAdvanced = async (family, label) => {
    const current = sel.advanced[family];
    const currentText = current.length ? current.join(', ') : '';
    const hint = currentText ? ' [current: ' + currentText + ']' : '';
    const answer = await askValidated(ask,
      label + ' extension IDs to allow (comma/space separated, empty = keep, "none" = clear)' + hint + ': ',
      v => {
        const t = v.trim();
        if (t === '' || t.toLowerCase() === 'none') return null;
        const r = selection.validateIds(family, selection.parseIdList(v));
        return r.invalid.length
          ? 'invalid extension ID(s): ' + r.invalid.join(', ') +
            (family === 'chrome' ? ' — expected 32 characters from [a-p]' : ' — expected a GUID or name@domain')
          : null;
      });
    const t = answer.trim();
    if (t === '') return; // keep
    selection.setCustomIds(sel, family, t.toLowerCase() === 'none' ? [] : selection.parseIdList(t));
  };
  await editAdvanced('chrome', 'Chromium');
  await editAdvanced('firefox', 'Firefox');
  if (sel.advanced.chrome.length || sel.advanced.firefox.length) {
    console.log('  ! Only add extension IDs you trust; every listed ID may run native commands.');
  }
}

function pickFamilies(ask, ctx, defaultIndices) {
  const famItems = selection.FAMILY_KEYS.map(f => ({
    key: f,
    label: selection.FAMILY_NAMES[f],
    hint: ctx.targets.filter(t => t.family === f).length + ' browsers, ' +
      config.products[f].length + ' products'
  }));
  const marked = selection.FAMILY_KEYS
    .map((f, i) => defaultIndices.indexOf(f) !== -1 ? i : -1)
    .filter(i => i !== -1);
  return askNumbered(ask, 'Browser families:', famItems, {
    defaultIndices: defaultIndices.map(f => selection.FAMILY_KEYS.indexOf(f)),
    marked,
    defaultLabel: 'current'
  }).then(picked => picked.map(i => famItems[i].key));
}

// Apply a families selection; newly selected families start from defaults.
function applyFamilies(sel, next, before) {
  selection.FAMILY_KEYS.forEach(f => {
    const was = before.indexOf(f) !== -1;
    const is = next.indexOf(f) !== -1;
    selection.setFamily(sel, f, is);
    if (is && !was) selection.clearFamilyOverrides(sel, f);
  });
}

function summaryQuestion(ask) {
  return ask('What next? [i]nstall, edit [f]amilies, edit [p]roducts, edit [a]dvanced IDs, [u]ninstall, [c]ancel [i]: ');
}

// collect(ctx) → {sel, cancelled}
// Summary-first: the defaults (both families, every browser, every product)
// are shown right away; only users who pick an edit go through prompts.
async function collect(ctx) {
  const flags = ctx.flags || {};
  console.log('');
  console.log('native-client installer v' + config.version + ' — ' + ctx.platform + (flags.dryRun ? ' [DRY RUN]' : ''));
  console.log('Host directory: ' + path.join(ctx.customRoot, core.HOST_DIR_NAME));
  console.log('An empty answer always picks the default. Type "none" to deselect everything.');

  const ask = makeAsker(createRl());
  const sel = selection.create();

  try {
    // --advanced jumps straight into the custom-ID editor before the summary
    if (flags.advanced) {
      await advancedSection(ask, sel, {skipConfirm: true});
    }

    // review loop: install, edit one section (previous answers become the
    // defaults), or cancel
    for (;;) {
      const resolved = selection.resolve(sel, ctx.targets);
      console.log('\n' + reportMod.summary(sel, ctx.targets, ctx.customRoot, resolved));
      const answer = (await summaryQuestion(ask)).trim().toLowerCase();
      const action = answer.charAt(0) || 'i';

      if (action === 'i') return {sel, cancelled: false};
      if (action === 'c') return {cancelled: true};

      if (action === 'u') {
        console.log('\nThis removes every native messaging manifest, the Flatpak wrappers');
        console.log('and the host application in ' + path.join(ctx.customRoot, core.HOST_DIR_NAME) + '.');
        const go = (await ask('Remove all installed files? [Y/n]: ')).trim().toLowerCase();
        if (go === 'n' || go === 'no') continue;
        return {sel, cancelled: false, uninstall: true};
      }

      if (action === 'f') {
        const before = selection.FAMILY_KEYS.filter(f => sel.families[f].enabled);
        const next = await pickFamilies(ask, ctx, before);
        applyFamilies(sel, next, before);
        sel.hostOnly = false;
        if (next.length === 0) {
          const hostAnswer = await ask('No browsers selected. Install the host application only? [y/N]: ');
          if (isYes(hostAnswer)) {
            sel.hostOnly = true;
            return {sel, cancelled: false};
          }
          continue;
        }
        for (const f of next.filter(f2 => before.indexOf(f2) === -1)) {
          await familySection(ask, sel, f, ctx);
        }
      }
      else if (action === 'p') {
        const enabled = selection.FAMILY_KEYS.filter(f => sel.families[f].enabled);
        if (!enabled.length) {
          console.log('  ! No browser family is selected; edit the families first.');
          continue;
        }
        let toEdit = enabled;
        if (enabled.length > 1) {
          const whichItems = enabled.map(f => ({key: f, label: selection.FAMILY_NAMES[f]}))
            .concat([{key: 'all', label: 'All families'}]);
          const which = (await askNumbered(ask, 'Which products do you want to edit?', whichItems, {
            defaultIndices: [0],
            defaultLabel: '1'
          })).map(i => whichItems[i].key);
          toEdit = which.indexOf('all') !== -1 ? enabled : enabled.filter(f => which.indexOf(f) !== -1);
          if (!toEdit.length) continue;
        }
        for (const f of toEdit) {
          await familySection(ask, sel, f, ctx);
        }
      }
      else if (action === 'a') {
        await advancedSection(ask, sel, {skipConfirm: true});
      }
      else {
        console.log('  ! Answer with i, f, p, a or c.');
      }
    }
  }
  finally {
    try {
      rl.close();
    }
    catch (e) {}
  }
}

// execute(ctx, sel) → outcome | null (cancelled)
async function execute(ctx, sel) {
  for (;;) {
    try {
      return await core.run({
        sel,
        platform: ctx.platform,
        env: ctx.env,
        targets: ctx.targets,
        customDir: ctx.customDir,
        dryRun: !!(ctx.flags && ctx.flags.dryRun),
        addNode: !!(ctx.flags && ctx.flags.addNode),
        appDir: ctx.appDir,
        onEvent: e => {
          if (e.type === 'target') {
            console.log(' -> ' + e.label + ': ' + e.status + (e.message ? ' (' + e.message + ')' : ''));
          }
          else if (e.type === 'stage') {
            console.log(' -> ' + e.message);
          }
        }
      });
    }
    catch (e) {
      if (e.fatal === 'permissions') {
        console.log('  ! Cannot write to "' + e.hostDir + '" (' + e.code + ')');
        const rl = createRl();
        const ask = makeAsker(rl);
        const answer = await ask('Enter a writable directory for the host (empty = cancel): ');
        try {
          rl.close();
        }
        catch (err) {}
        const customDir = String(answer || '').trim();
        if (!customDir) return null;
        ctx.customDir = customDir;
        ctx.customRoot = core.resolveCustomRoot(ctx.platform, ctx.env, customDir);
        continue;
      }
      throw e;
    }
  }
}

// uninstall(ctx) → outcome
async function uninstall(ctx) {
  return core.uninstall({
    platform: ctx.platform,
    env: ctx.env,
    targets: ctx.targets,
    customDir: ctx.customDir,
    dryRun: !!(ctx.flags && ctx.flags.dryRun),
    appDir: ctx.appDir,
    onEvent: e => {
      if (e.type === 'target') {
        console.log(' -> ' + e.label + ': ' + e.status + (e.message ? ' (' + e.message + ')' : ''));
      }
      else if (e.type === 'stage') {
        console.log(' -> ' + e.message);
      }
    }
  });
}

function done() {
  // the final report is printed by the CLI; nothing else to do here
}

module.exports = {parseSelection, collect, execute, uninstall, done};
