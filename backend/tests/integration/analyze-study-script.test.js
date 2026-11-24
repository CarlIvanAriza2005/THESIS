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
      '--questionnaire-map', join(dir, 'synthetic-questionnaire-map.csv'), '--pilot', join(dir, 'pilot.csv'),
      '--ai-ratings', join(dir, 'ai-ratings.csv'), '--out', out, '--banner', 'SYNTHETIC DATA']);
    const { results } = JSON.parse(readFileSync(join(out, 'chapter4-results.json'), 'utf8'));
    assert.equal(results.sample.accountsInExport, 40);   // 35 + 5 pilot accounts (timing reference only)
    assert.equal(results.sample.testAccountsExcluded, 2);
    assert.equal(results.sample.pilotAccountsExcluded, 5);
    // Effort screening: two rapid-guessers (RTE 0.67) and one all-same pattern; pre/post repeated without them.
    assert.equal(results.effort.flagged.length, 3);
    assert.equal(results.effort.pilotTimingRows, 150);
    assert.equal(results.excludingFlagged.paired, 29);
    assert.ok(results.excludingFlagged.prePost && results.excludingFlagged.objective5);
    assert.equal(results.sample.completeDatasets, 30);
    assert.deepEqual(results.sample.missing.map(m => m.missing.join(', ')).sort(), ['CTA', 'CTA rating incomplete', 'post-test, CTA']);
    assert.ok(results.prePost.pre.mean > 35 && results.prePost.pre.mean < 55, `pre ${results.prePost.pre.mean}`);
    assert.ok(results.prePost.post.mean > 55 && results.prePost.post.mean < 75, `post ${results.prePost.post.mean}`);
    assert.equal(results.perConnective.length, 5);
    // Synthetic data uses the 15-item v3 forms: sizes come from the data, 3 items per connective.
    assert.deepEqual([results.sample.forms.pretest.testSetId, results.sample.forms.pretest.items], ['pretest-v3', 15]);
    assert.ok(results.perConnective.every(c => c.items === 3 && c.descriptiveOnly));
    assert.deepEqual(results.reliability.map(r => r.k), [15, 15]);
    assert.equal(results.cta.basis.thirdRaterResolution, 2);
    assert.deepEqual(Object.keys(results.questionnaires.byForm).sort(), ['expert', 'student']);
    assert.equal(results.questionnaires.reliability.length, 2);
    assert.deepEqual(results.aiOutputQuality.byRound.map(r => r.round), ['pre-deployment', 'audit']);
    const report = readFileSync(join(out, 'chapter4-report.md'), 'utf8');
    assert.match(report, /^# Chapter 4 results\n\n> \*\*SYNTHETIC DATA\*\*/);
    for (const heading of ['4.1', '4.2', '4.3', '4.4', '4.5', '4.6', '4.7', '4.8', '4.9', '4.10', '4.11', '4.12']) assert.match(report, new RegExp(`^## ${heading.replace('.', '\\.')} `, 'm'));
    assert.doesNotMatch(report, /NaN|undefined|null/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
