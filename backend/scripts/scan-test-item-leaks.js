// Scans files for formal test items (v1 + v2, 50 items) written out together with their
// truth values, and says whether an answer sits next to them. Read-only, files only.
// Never prints a test formula, truth values or answer: only file, location, test set and
// position, and what kind of record it is.
//   node scripts/scan-test-item-leaks.js [DIR ...]          # default: ../docs
// JSON: any object with a formula and truth values that is a test item (reservation
// identity: renaming and operand swaps), with an answer if that object or its parent has
// an answer field. Text/Markdown: a line holding a test formula (common notations) and
// the item's full truth values; answer-like tokens on that line make it a possible answer.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reservationKey } from '../src/domain/logic/reservation-identity.js';
import { sourceTestItems } from '../src/persistence/protected-test-items.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dirs = process.argv.slice(2).length ? process.argv.slice(2).map(d => resolve(d)) : [join(root, 'docs')];
const items = sourceTestItems();
const keyOf = (f, a) => { try { return reservationKey(f, a); } catch { return null; } };
const byKey = new Map(items.map(i => [keyOf(i.formula, i.variableAssignment), i]));
const ANSWER_FIELDS = ['correctValue', 'correct_value', 'proposedCorrectValue', 'claimedCorrectValue', 'computedCorrectValue', 'expectedValue', 'answer'];
const findings = [];
const at = item => `${item.setId} #${item.position}`;

function walk(node, path, parent, file) {
  if (Array.isArray(node)) return node.forEach((x, i) => walk(x, `${path}[${i}]`, node, file));
  if (!node || typeof node !== 'object') return;
  const assignment = node.variableAssignment ?? node.variable_assignment ?? node.assignment;
  if (typeof node.formula === 'string' && assignment && typeof assignment === 'object') {
    const item = byKey.get(keyOf(node.formula, assignment));
    if (item) {
      const answerHere = ANSWER_FIELDS.some(f => typeof node[f] === 'boolean' || typeof node[f] === 'string');
      const answerNear = parent && !Array.isArray(parent) && ANSWER_FIELDS.some(f => typeof parent[f] === 'boolean');
      findings.push({ file, where: path || '(root)', test: at(item), withAnswer: answerHere || answerNear });
    }
  }
  for (const [k, v] of Object.entries(node)) walk(v, `${path}.${k}`, node, file);
}

// Some docs hold UTF-8 text that was decoded as Windows-1252 once (for example "âˆ§" for ∧).
// Undo that before matching so such files are not silently skipped.
const CP1252 = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b,
  'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a,
  '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f };
function unmojibake(line) {
  if (!/[âÃÂ]/.test(line)) return line;
  const bytes = [];
  for (const ch of line) {
    const code = CP1252[ch] ?? ch.codePointAt(0);
    if (code > 0xff) return line;   // not a mis-decoded line
    bytes.push(code);
  }
  const fixed = Buffer.from(bytes).toString('utf8');
  return fixed.includes('�') ? line : fixed;
}
const norm = s => s.replace(/`/g, '').replace(/<->|<=>/g, '↔').replace(/->|=>/g, '→').replace(/[~!]/g, '¬').replace(/&/g, '∧').replace(/\s+/g, '');
const FORMULA_CHARS = /[a-z¬∧∨→↔()]/;
const textItems = items.map(i => ({ i, f: norm(i.formula), vars: Object.entries(i.variableAssignment) }));
function scanText(text, file) {
  text.split(/\r?\n/).forEach((original, n) => {
    const line = unmojibake(original);
    const flat = norm(line);
    for (const { i, f, vars } of textItems) {
      let idx = flat.indexOf(f), hit = false;
      while (idx !== -1 && !hit) {
        const before = flat[idx - 1], after = flat[idx + f.length];
        hit = !(before && FORMULA_CHARS.test(before)) && !(after && FORMULA_CHARS.test(after));
        idx = flat.indexOf(f, idx + 1);
      }
      if (!hit) continue;
      const valueOf = v => { const m = line.match(new RegExp(`(?:^|[^A-Za-z0-9_])"?${v}"?\\s*[=:]\\s*(T|F|true|false)\\b`, 'i')); return m ? /^t/i.test(m[1]) : undefined; };
      if (!vars.every(([v, val]) => valueOf(v) === val)) continue;
      const rest = line.replace(new RegExp(`"?\\b[pqr]"?\\s*[=:]\\s*(T|F|true|false)\\b`, 'gi'), '');
      findings.push({ file, where: `line ${n + 1}`, test: at(i), withAnswer: /\b(correct|answer)\b|\b(T|F|true|false)\b/i.test(rest) ? 'possible' : false });
    }
  });
}

function visit(path) {
  for (const name of readdirSync(path)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const full = join(path, name);
    if (statSync(full).isDirectory()) { visit(full); continue; }
    const file = relative(root, full).replaceAll('\\', '/');
    if (name.endsWith('.json')) { try { walk(JSON.parse(readFileSync(full, 'utf8')), '', null, file); } catch { /* not JSON */ } }
    else if (/\.(md|txt|csv)$/i.test(name)) scanText(readFileSync(full, 'utf8'), file);
  }
}
dirs.forEach(visit);

const files = [...new Set(findings.map(f => f.file))];
console.log(`Scanned ${dirs.map(d => relative(root, d) || '.').join(', ')} for the 50 formal test items. Files with test items: ${files.length}.`);
for (const file of files) {
  const mine = findings.filter(f => f.file === file);
  const withAnswer = mine.filter(f => f.withAnswer === true).length, possible = mine.filter(f => f.withAnswer === 'possible').length;
  console.log(`\n${file}: ${mine.length} test item occurrence(s); with an answer field: ${withAnswer}${possible ? `; answer-like token on the line: ${possible}` : ''}`);
  for (const f of mine) console.log(`  ${f.where}: ${f.test}${f.withAnswer === true ? '  [WITH ANSWER]' : f.withAnswer === 'possible' ? '  [possible answer]' : ''}`);
}
