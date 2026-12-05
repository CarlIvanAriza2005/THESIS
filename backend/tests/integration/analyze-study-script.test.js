import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const backend = fileURLToPath(new URL('../../', import.meta.url));
const run = (script, args) => {
  const r = spawnSync(process.execPath, [join(backend, 'scripts', script), ...args], { cwd: backend, encoding: 'utf8', env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot } });
  assert.equal(r.status, 0, `${script} failed:\n${r.stderr}`);
  return r.stdout;
};

test('analyze-study.js imports no database, network or environment code', () => {
  const source = readFileSync(join(backend, 'scripts', 'analyze-study.js'), 'utf8');
  const imports = [...source.matchAll(/^import .* from '([^']+)';$/gm)].map(m => m[1]);
  assert.deepEqual(imports.filter(i => !i.startsWith('node:') && !i.startsWith('../src/analysis/')), []);
  assert.deepEqual(imports.filter(i => i.startsWith('node:')).sort(), ['node:fs', 'node:path', 'node:url']);
  assert.doesNotMatch(source, /process\.env|DATABASE_URL|pg\b/);
});

test('end to end on the synthetic study: 35 accounts, 2 test accounts, 30 complete datasets', () => {
  const dir = mkdtempSync(join(tmpdir(), 'analyze-study-'));
  try {
    run('generate-fake-study-data.js', ['--out', dir]);
    const out = join(dir, 'report');
    run('analyze-study.js', ['--export', dir, '--questionnaire', join(dir, 'questionnaire.csv'),
      '--questionnaire-map', join(dir, 'synthetic-questionnaire-map.csv'), '--out', out, '--banner', 'SYNTHETIC DATA']);
    const { results } = JSON.parse(readFileSync(join(out, 'chapter4-results.json'), 'utf8'));
    assert.equal(results.sample.accountsInExport, 35);
    assert.equal(results.sample.testAccountsExcluded, 2);
    // Effort screening: two rapid-guessers (RTE 0.67) and one all-same pattern; pre/post repeated without them.
    assert.equal(results.effort.flagged.length, 3);
    assert.deepEqual([...new Set(results.effort.thresholds.map(t => t.thresholdMs))].sort(), [2000, 3000, 4000]);
    assert.equal(results.excludingFlagged.paired, 29);
    assert.ok(results.excludingFlagged.prePost);
    assert.equal(results.excludingFlagged.objective5, undefined);
    assert.equal(results.sample.completeDatasets, 32);   // pre-test and post-test (CTA removed 2026-12-05)
    assert.deepEqual(results.sample.missing.map(m => m.missing.join(', ')).sort(), ['post-test']);
    assert.ok(results.prePost.pre.mean > 35 && results.prePost.pre.mean < 55, `pre ${results.prePost.pre.mean}`);
    assert.ok(results.prePost.post.mean > 55 && results.prePost.post.mean < 75, `post ${results.prePost.post.mean}`);
    assert.equal(results.perConnective.length, 5);
    // Synthetic data uses the 15-item v5 forms: sizes come from the data, 3 items per connective,
    // per level Level 2 /10 and Level 3 /5 (descriptive), KR-20 over 15 items.
    assert.deepEqual([results.sample.forms.pretest.testSetId, results.sample.forms.pretest.items], ['pretest-v5', 15]);
    assert.ok(results.perConnective.every(c => c.items === 3 && c.descriptiveOnly));
    assert.deepEqual(results.perLevel.map(l => [l.level, l.items, l.postItems, l.descriptiveOnly]), [[2, 10, 10, true], [3, 5, 5, true]]);
    assert.equal(results.perLevel[0].preCorrect.n, 32);   // everyone with both tests, as the totals
    assert.ok(results.perLevel[1].pre.mean < results.perLevel[0].pre.mean, 'the Level 3 items are harder in the synthetic model');
    assert.deepEqual(results.excludingFlagged.perLevel.map(l => [l.level, l.preCorrect.n]), [[2, 29], [3, 29]]);
    assert.deepEqual(results.reliability.map(r => r.k), [15, 15]);
    const levelReport = readFileSync(join(out, 'chapter4-report.md'), 'utf8');
    for (const row of ['| Level 2 | 10 |', '| Level 3 | 5 |', '| Total | 15 |']) assert.ok(levelReport.includes(row), row);
    // CTA removed (adviser decision 2026-12-05): the synthetic CTA answers are ignored.
    assert.equal(results.cta, undefined);
    assert.deepEqual(Object.keys(results.questionnaires.byForm).sort(), ['expert', 'student']);
    // Alpha from the study sample, student questionnaire only (2 dimensions); experts: weighted means only.
    assert.deepEqual(results.questionnaires.reliability.map(r => r.form), ['student', 'student']);
    assert.equal(results.questionnaires.byForm.expert.respondents, 3);
    assert.ok(results.questionnaires.byForm.expert.dimensions.length > 0);
    // The AI Output Quality rating is dropped (author decision 2026-11-30): no result, no section.
    assert.equal(results.aiOutputQuality, undefined);
    const report = readFileSync(join(out, 'chapter4-report.md'), 'utf8');
    assert.match(report, /^# Chapter 4 results\n\n> \*\*SYNTHETIC DATA\*\*/);
    for (const heading of ['4.1', '4.2', '4.3', '4.4', '4.5', '4.6', '4.7', '4.8', '4.9']) assert.match(report, new RegExp(`^## ${heading.replace('.', '\\.')} `, 'm'));
    assert.doesNotMatch(report, /^## 4\.1[0-2] |AI Output Quality|CTA|Critical Thinking|Objective 5/m);
    assert.match(report, /^## 4\.7 ISO\/IEC 25010/m);
    assert.match(report, /^## 4\.8 Diagnostic error log/m);
    assert.match(report, /^## 4\.9 Test-taking effort/m);
    assert.doesNotMatch(report, /NaN|undefined|null/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
