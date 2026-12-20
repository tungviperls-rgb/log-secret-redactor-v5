import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';

// Fast log secret redactor.
//
// Semantics (applied strictly in this order, each pass over the result of
// the previous one):
//   1. (sk|pk|mfk)_[A-Za-z0-9_-]{12,}              -> [KEY]
//   2. [A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,} -> [EMAIL]
//   3. \b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b     -> [CARD]
//
// Input is handled as a latin1 string so every byte maps to exactly one
// char code: arbitrary bytes round-trip unchanged and all trigger
// characters are plain ASCII.
//
// Speed notes:
// - Tokens and cards are single C++ regex replaces, skipped entirely when
//   a memchr-style indexOf / digit pre-check proves they cannot occur.
// - Emails are found by a regex anchored on '@' for the domain part plus
//   a short backwards expansion of the local part, because the full
//   email regex backtracks badly on ordinary log text full of word
//   characters that are not followed by '@'.
// - Output is built with string concatenation (rope strings in V8), so
//   unchanged spans are referenced, not copied, until the final write.

// Email local-part character table: [A-Za-z0-9._%+-].
const LOCAL = new Uint8Array(256);
for (let c = 0; c < 256; c++) {
  const alnum = (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
  LOCAL[c] = alnum || c === 46 || c === 95 || c === 37 || c === 43 || c === 45 ? 1 : 0;
}

const TOKEN_RE = /(?:sk|pk|mfk)_[-\w]{12,}/g; // [-\w] === [A-Za-z0-9_-]
const CARD_RE = /\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b/g;
const FOUR_DIGITS_RE = /\d{4}/;
const DOMAIN_RE = /@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

function redactEmails(s) {
  if (s.indexOf('@') === -1) return s;
  // Find "@domain.tld" candidates with a regex (the full email regex
  // backtracks badly on ordinary log text, but anchoring the search on
  // '@' makes the scan linear), then expand the local part backwards.
  // This reproduces the email regex exactly: for the leftmost '@' whose
  // domain matches, the local part is the maximal run of local chars
  // before it, clamped so it cannot reach into an already-consumed
  // match; a candidate with an empty local part is skipped and the
  // search resumes just after its '@', so a later '@' can still match
  // using the intervening characters as its local part.
  DOMAIN_RE.lastIndex = 0;
  let m;
  let out = '';
  let last = 0; // start of the not-yet-copied span
  let resume = 0; // matches may not start before here (replace semantics)
  while ((m = DOMAIN_RE.exec(s)) !== null) {
    const at = m.index;
    let start = at;
    while (start > resume && LOCAL[s.charCodeAt(start - 1)] !== 0) start--;
    if (start === at) {
      DOMAIN_RE.lastIndex = at + 1;
      continue;
    }
    out += s.slice(last, start) + '[EMAIL]';
    last = at + m[0].length;
    resume = last;
  }
  return out === '' ? s : out + s.slice(last);
}

function redact(s) {
  if (s.indexOf('_') !== -1) s = s.replace(TOKEN_RE, '[KEY]');
  s = redactEmails(s);
  if (FOUR_DIGITS_RE.test(s)) s = s.replace(CARD_RE, '[CARD]');
  return s;
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
let entries = null;
try {
  entries = readdirSync(inDir);
} catch (e) {
  if (process.env.MAKEFUN_INPUT_DIR) throw e;
  // No /input directory: local fallback, stdin -> stdout.
}
// Read as a Buffer and decode latin1 (1 byte = 1 char). When nothing
// changed, write the original Buffer back; otherwise encode once with
// Buffer.from, which is cheaper than writeFileSync's string encoding.
function redactBuffer(buf) {
  const text = buf.toString('latin1');
  const result = redact(text);
  return result === text ? buf : Buffer.from(result, 'latin1');
}

if (entries === null) {
  writeFileSync(1, redactBuffer(readFileSync(0)));
} else {
  let targets = entries.filter((name) => name.endsWith('.in'));
  if (targets.length === 0) targets = entries;
  for (const name of targets) {
    const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
    const outPath = outDir + '/' + outName;
    const result = redactBuffer(readFileSync(inDir + '/' + name));
    try {
      writeFileSync(outPath, result);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      mkdirSync(outDir, { recursive: true });
      writeFileSync(outPath, result);
    }
  }
}
