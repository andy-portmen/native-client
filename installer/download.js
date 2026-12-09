'use strict';

// ES5 on purpose: this file is the last-resort fetcher used by the bootstrap
// when curl/wget/python3 are missing and only an old Node.js is available.
// Usage: node download.js <url> <output-file>

var https = require('https');
var http = require('http');
var fs = require('fs');

var url = process.argv[2];
var out = process.argv[3];
if (!url || !out) {
  console.error('usage: node download.js <url> <output-file>');
  process.exit(2);
}

function fail(message) {
  console.error('download failed: ' + message);
  process.exit(1);
}

function fetchOnce(target, redirects, cb) {
  var mod = target.indexOf('https:') === 0 ? https : http;
  var req = mod.get(target, function (res) {
    // follow redirects (mirrors may redirect)
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      res.resume();
      if (redirects > 5) return cb(new Error('too many redirects'));
      return fetchOnce(res.headers.location, redirects + 1, cb);
    }
    if (res.statusCode !== 200) {
      res.resume();
      return cb(new Error('HTTP ' + res.statusCode));
    }
    var file = fs.createWriteStream(out);
    res.pipe(file);
    file.on('error', function (e) {
      cb(e);
    });
    file.on('close', function () {
      cb(null);
    });
  });
  req.on('error', function (e) {
    cb(e);
  });
  // stall guard: abort when nothing arrives for two minutes
  req.setTimeout(120000, function () {
    req.abort();
  });
}

var ATTEMPTS_MAX = 3;
var attempt = 0;

function retryable(e) {
  var msg = String(e && e.message || e);
  if (/^HTTP 4/.test(msg)) {
    // 408 request timeout and 429 too many requests are worth a retry
    return /HTTP 408|HTTP 429/.test(msg);
  }
  return true;
}

function go() {
  attempt += 1;
  fetchOnce(url, 0, function (e) {
    if (!e) {
      console.log('downloaded ' + out);
      return;
    }
    if (!retryable(e) || attempt >= ATTEMPTS_MAX) return fail(e.message || String(e));
    setTimeout(go, attempt * 2000);
  });
}

go();
