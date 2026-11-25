// Generates the ERD sources in docs/figures/ from the real PostgreSQL schema (2026-11-25):
//   erd-overview.dot   all 17 live tables, names only, grouped in 4 clusters, crow's-foot relationships
//   erd-accounts.dot, erd-practice.dot, erd-tests.dot, erd-cta.dot   one group each, PK/FK and main
//   columns; a table of another group that a foreign key points to is a dashed name-only box.
//   node docs/figures/generate-erd.mjs            (from the repo root; then render, see README.md)
// Applies every migration in backend/database/migrations to an in-memory PostgreSQL (PGlite) and
// reads tables, primary keys, foreign keys, nullability and uniqueness from the catalog. Read-only
// for the app: it imports backend code but writes only here. Every table and column named below must
// exist in the migrated schema, every foreign key of a shown table must be shown, and every live
// table must be in a group; otherwise the script stops.
import { writeFileSync } from 'node:fs';

const backend = new URL('../../backend/', import.meta.url);
const { PGlite } = await import(new URL('node_modules/@electric-sql/pglite/dist/index.js', backend));
const { migrate } = await import(new URL('src/persistence/migrate.js', backend));

// Not drawn (listed in README.md): the migration ledger and the legacy tables kept only so older data
// stays readable.
export const LEGACY_OR_INTERNAL = ['schema_migrations', 'researcher_accounts', 'cta_submissions', 'cta_responses', 'cta_ratings', 'cta_scores'];
// Groups, with each table's main columns: keys first, then the columns that carry the meaning
// (timestamps only where meaningful). Full column lists: backend/database/migrations.
const GROUPS = [
  { file: 'erd-accounts', title: 'Accounts and consent', tables: [
    ['students', ['id', 'email', 'password_hash', 'full_name', 'school_section', 'participant_code']],
    ['admin_accounts', ['account_id']],
    ['research_acknowledgments', ['id', 'student_id', 'document_version', 'document_hash', 'research_consent', 'privacy_acknowledged', 'accepted_at']],
  ] },
  { file: 'erd-practice', title: 'Practice and remediation', tables: [
    ['exercises', ['id', 'version', 'formula', 'variable_assignment', 'correct_value', 'target_connective', 'difficulty_level', 'retired_at']],
    ['attempts', ['id', 'student_id', 'exercise_id', 'submitted_response', 'response_status', 'correct_value', 'is_correct', 'target_connective', 'difficulty_level', 'assessment_sequence', 'adaptive_result', 'submitted_at']],
    ['violation_records', ['id', 'attempt_id', 'violation_identifier', 'evidence']],
    ['student_connective_progress', ['student_id', 'connective_type', 'current_difficulty', 'consecutive_failures', 'mastery_status']],
    ['feedback_request_logs', ['id', 'attempt_id', 'violation_identifier', 'outcome', 'provider', 'model', 'prompt_version', 'fallback_version', 'explanation', 'helpfulness']],
    ['ai_generation_logs', ['id', 'kind', 'attempt_id', 'exercise_id', 'prompt_version', 'payload', 'validation_status', 'validation_rule_version', 'validation_evidence']],
  ] },
  { file: 'erd-tests', title: 'Tests', tables: [
    ['test_sets', ['id', 'kind', 'items', 'retired_at']],
    ['test_sessions', ['id', 'student_id', 'test_set_id', 'kind', 'items', 'started_at', 'submitted_at']],
    ['test_responses', ['session_id', 'position', 'exercise_id', 'response', 'diagnostic', 'rule_version']],
    ['test_response_timings', ['session_id', 'position', 'active_ms', 'first_answer_ms', 'answer_changes', 'timing_version']],
    ['reserved_test_items', ['formula_key', 'variable_assignment', 'reason']],
  ] },
  { file: 'erd-cta', title: 'CTA', tables: [
    ['cta_instruments', ['id', 'format', 'content', 'rubric_version', 'review_status', 'review_reference', 'retired_at']],
    ['cta_choice_attempts', ['id', 'student_id', 'posttest_session_id', 'instrument_id', 'instrument_review_status', 'option_orders', 'started_at', 'submitted_at', 'raw_total', 'task_totals']],
    ['cta_choice_answers', ['attempt_id', 'question_id', 'question_index', 'task_type', 'criterion', 'option_id', 'level', 'displayed_position', 'seconds']],
  ] },
];
// Notes inside a box: under a column, or at the foot of a table.
const NOTES = { 'attempts.submitted_response': 'final answer + step answers' };
const TABLE_NOTES = { reserved_test_items: ['No foreign key: matched to exercises', 'by the reservation identity.'] };
const FONT = 14;   // one size for all text, so the smallest printed text is this size scaled

const db = new PGlite();
const pool = { async query(sql, params) { return params ? db.query(sql, params) : (await db.exec(sql)).at(-1); }, async connect() { return { query: pool.query, release() {} }; } };
await migrate(pool);
const q = async sql => (await db.query(sql)).rows;
const columns = await q(`SELECT table_name AS t, column_name AS c, is_nullable = 'YES' AS nullable
  FROM information_schema.columns WHERE table_schema = 'public' ORDER BY table_name, ordinal_position`);
const keys = await q(`SELECT x.conrelid::regclass::text AS t, x.contype AS kind, array_agg(a.attname ORDER BY k.i) AS cols,
  x.confrelid::regclass::text AS ref
  FROM pg_constraint x CROSS JOIN LATERAL unnest(x.conkey) WITH ORDINALITY AS k(attnum, i)
  JOIN pg_attribute a ON a.attrelid = x.conrelid AND a.attnum = k.attnum
  WHERE x.contype IN ('p', 'f', 'u') AND x.connamespace = 'public'::regnamespace GROUP BY x.conrelid, x.conname, x.contype, x.confrelid`);
const allTables = [...new Set(columns.map(c => c.t))].sort();
await db.close();

const groupOf = Object.fromEntries(GROUPS.flatMap(g => g.tables.map(([t]) => [t, g])));
const live = allTables.filter(t => !LEGACY_OR_INTERNAL.includes(t));
const pk = t => keys.find(k => k.t === t && k.kind === 'p')?.cols ?? [];
const fks = t => keys.filter(k => k.t === t && k.kind === 'f');
const col = (t, c) => columns.find(x => x.t === t && x.c === c);
const unique = (t, cs) => keys.some(k => k.t === t && (k.kind === 'u' || k.kind === 'p') && k.cols.length === cs.length && k.cols.every(c => cs.includes(c)));
for (const t of live) if (!groupOf[t]) throw new Error(`Live table ${t} is in no group.`);
for (const t of LEGACY_OR_INTERNAL) if (!allTables.includes(t)) throw new Error(`No table ${t} (legacy list is out of date).`);
for (const g of GROUPS) for (const [t, cs] of g.tables) {
  if (!allTables.includes(t)) throw new Error(`No table ${t} in the migrated schema.`);
  for (const c of cs) if (!col(t, c)) throw new Error(`No column ${t}.${c} in the migrated schema.`);
  for (const fk of fks(t)) for (const c of fk.cols) if (!cs.includes(c)) throw new Error(`${t}.${c} is a foreign key but not listed.`);
  for (const c of pk(t)) if (!cs.includes(c)) throw new Error(`${t}.${c} is a primary key but not listed.`);
}

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const TABLE = 'BORDER="1" CELLBORDER="0" CELLSPACING="0" CELLPADDING="3" COLOR="black"';
const fullBox = (t, cs) => {
  const keyOf = c => [pk(t).includes(c) && 'PK', fks(t).some(f => f.cols.includes(c)) && 'FK'].filter(Boolean).join(', ');
  const rows = cs.map(c => {
    const k = keyOf(c), note = NOTES[`${t}.${c}`];
    return `<TR><TD ALIGN="LEFT">${k ? `<B>${k}</B>` : ' '}</TD><TD ALIGN="LEFT">${pk(t).includes(c) ? `<U>${esc(c)}</U>` : esc(c)}`
      + `${note ? `<BR ALIGN="LEFT"/><I>${esc(note)}</I>` : ''}</TD></TR>`;
  }).join('');
  const foot = TABLE_NOTES[t] ? `<TR><TD COLSPAN="2" ALIGN="LEFT" BORDER="1" SIDES="T"><I>${TABLE_NOTES[t].map(esc).join('<BR ALIGN="LEFT"/>')}</I><BR ALIGN="LEFT"/></TD></TR>` : '';
  return `  ${t} [label=<<TABLE ${TABLE}><TR><TD COLSPAN="2" BORDER="1" SIDES="B" CELLPADDING="5"><B>${t}</B></TD></TR>${rows}${foot}</TABLE>>];`;
};
const nameBox = (t, external = null) => external
  ? `  ${t} [label=<<TABLE ${TABLE.replace('BORDER="1"', 'BORDER="0"')}><TR><TD CELLPADDING="6"><B>${t}</B><BR/><I>(${esc(external)})</I></TD></TR></TABLE>>, shape=box, style=dashed, margin=0];`
  : `  ${t} [label=<<B>${t}</B>>, shape=box, margin="0.12,0.06"];`;
// Crow's foot on parent -> child: parent end || (exactly one) or |o (zero or one, nullable FK);
// child end o< (zero or many), or o| (zero or one) when the FK columns are unique.
const edge = (child, fk) => `  ${fk.ref} -> ${child} [arrowtail="${fk.cols.some(c => col(child, c).nullable) ? 'teeodot' : 'teetee'}", arrowhead="${unique(child, fk.cols) ? 'teeodot' : 'crowodot'}"];`;
const header = (name, extra = '') => `// Generated by docs/figures/generate-erd.mjs from the migrated schema. Do not edit by hand.
digraph ${name} {
  graph [bgcolor="white", fontname="Arial", fontsize=${FONT}, splines=spline, pad=0.15${extra}];
  node [shape=plain, fontname="Arial", fontsize=${FONT}, fontcolor="black", color="black"];
  edge [dir=both, color="black", penwidth=1.3, arrowsize=1.1];`;

const written = [];
const write = (file, dot) => { writeFileSync(new URL(`${file}.dot`, import.meta.url), dot); written.push(file); };

// Overview: names only, one dashed cluster per group, every relationship between live tables.
write('erd-overview', `${header('erd_overview', ', rankdir=LR, nodesep=0.4, ranksep=0.6, newrank=true')}
${GROUPS.map((g, i) => `  subgraph cluster_${i} {\n    label=<<B>${esc(g.title)}</B>>; labeljust="l"; style="dashed"; color="black"; margin=12;\n${g.tables.map(([t]) => `  ${nameBox(t)}`).join('\n')}\n  }`).join('\n')}
${GROUPS.flatMap(g => g.tables.flatMap(([t]) => fks(t).filter(fk => groupOf[fk.ref]).map(fk => edge(t, fk)))).join('\n')}
  // Layout only: the answers sit under their attempts, so the CTA group spans two columns, not three.
  { rank=same; cta_choice_attempts; cta_choice_answers; }
}
`);
// One figure per group.
for (const g of GROUPS) {
  const inGroup = new Set(g.tables.map(([t]) => t));
  const external = [...new Set(g.tables.flatMap(([t]) => fks(t).map(fk => fk.ref)).filter(r => !inGroup.has(r)))];
  write(g.file, `${header(g.file.replace('-', '_'), ', rankdir=LR, nodesep=0.35, ranksep=0.6')}
${external.map(t => nameBox(t, groupOf[t].title)).join('\n')}
${g.tables.map(([t, cs]) => fullBox(t, cs)).join('\n')}
${g.tables.flatMap(([t]) => fks(t).map(fk => edge(t, fk))).join('\n')}
}
`);
}
console.log(`Wrote ${written.map(f => `${f}.dot`).join(', ')}: ${live.length} live tables in ${GROUPS.length} groups; not drawn: ${LEGACY_OR_INTERNAL.join(', ')}.`);
