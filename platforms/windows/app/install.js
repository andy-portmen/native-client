'use strict';

// Entry point for the packaged app directory. Resolves the shared installer
// whether it sits next to this file (release archives and dist/) or three
// levels up (a repository checkout: platforms/<os>/app/).
const fs = require('fs');
const path = require('path');

function installerDir() {
  const here = path.join(__dirname, 'installer');
  if (fs.existsSync(path.join(here, 'cli.js'))) return here;
  const up = path.join(__dirname, '..', '..', '..', 'installer');
  if (fs.existsSync(path.join(up, 'cli.js'))) return up;
  throw new Error('Cannot find the shared installer. Run ./prepare.sh first or use a release archive.');
}

require(path.join(installerDir(), 'cli.js')).main();
