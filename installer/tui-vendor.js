'use strict';

// Build-time entry for the TUI vendor bundle (installer/tui.bundle.js).
// @clack/prompts is ESM-only, so it is bundled to CJS with esbuild and the
// bundle is committed — release builds need no npm install.
// Regenerate with: npm run build:tui

module.exports = require('@clack/prompts');
