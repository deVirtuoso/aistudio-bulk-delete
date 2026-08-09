// Push site.config.json into index.html.
//
//   node apply-config.mjs           rewrite index.html
//   node apply-config.mjs --check   report drift, change nothing (exit 1 if any)
//
// The price and the checkout URL appear in several places on the page, which is
// a good thing for conversion and a bad thing to maintain by hand. Every one of
// them is tagged — data-link="checkout", data-price="display" and so on — and
// this rewrites all of them from one config.
//
// index.html stays a complete, servable file at all times: this edits in place
// rather than generating from a template, so GitHub Pages needs no build step
// and the page is never broken between edits.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = join(HERE, 'index.html');
const check = process.argv.includes('--check');

const cfg = JSON.parse(readFileSync(join(HERE, 'site.config.json'), 'utf8'));
let html = readFileSync(PAGE, 'utf8');
const before = html;

const escapeAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
const escapeText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

const changes = [];

/** Rewrite the href of every element carrying data-link="<name>". */
function setHref(name, url) {
  const re = new RegExp(`(<a\\b[^>]*\\bdata-link="${name}"[^>]*>)`, 'g');
  html = html.replace(re, (tag) => {
    const next = tag.replace(/\bhref="[^"]*"/, `href="${escapeAttr(url)}"`);
    if (next !== tag) changes.push(`${name} → ${url}`);
    return next;
  });
}

/** Rewrite the text of every element carrying data-price="<name>". */
function setText(name, value) {
  const re = new RegExp(`(<([a-z]+)\\b[^>]*\\bdata-price="${name}"[^>]*>)([^<]*)(</\\2>)`, 'g');
  html = html.replace(re, (m, open, _tag, text, close) => {
    const want = escapeText(value);
    if (text !== want) changes.push(`${name}: "${text}" → "${want}"`);
    return open + want + close;
  });
}

setHref('checkout', cfg.checkoutUrl);
setHref('webstore', cfg.webstoreUrl);
setHref('support', `mailto:${cfg.supportEmail}`);

setText('display', cfg.price.display);
setText('unit', cfg.price.unit);
setText('note', cfg.price.note);

// Anything still unset should be loud rather than quietly shipped.
const leftovers = [...new Set(html.match(/REPLACE_[A-Z_]+/g) || [])];

if (check) {
  if (changes.length) {
    console.log('index.html is out of date with site.config.json:');
    for (const c of changes) console.log('  ' + c);
    process.exit(1);
  }
  console.log('index.html matches site.config.json');
  if (leftovers.length) console.log('still unset: ' + leftovers.join(', '));
  process.exit(0);
}

if (html !== before) {
  writeFileSync(PAGE, html);
  console.log(`updated index.html (${changes.length} change${changes.length === 1 ? '' : 's'})`);
  for (const c of changes) console.log('  ' + c);
} else {
  console.log('index.html already up to date');
}

if (leftovers.length) {
  console.log('\nstill unset in site.config.json: ' + leftovers.join(', '));
}
