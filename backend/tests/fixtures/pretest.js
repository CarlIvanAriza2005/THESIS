import { randomUUID } from 'node:crypto';

// Practice opens after the pre-test (app.js PRACTICE_PATHS). Fixtures whose students
// practise record a submitted pre-test first, as the real flow does. The fixture set is
// retired (hidden from the test catalog) and its one item has an unparseable formula, so it
// matches no practice exercise; the session has no responses. It unlocks practice and
// changes nothing else. With no IDs, every student without a submitted pre-test gets one.
export async function submitPretestFor(pool, ...studentIds) {
  await pool.query(`INSERT INTO test_sets (id, kind, items, retired_at) VALUES ('fixture-pretest', 'pretest', $1, now())
    ON CONFLICT (id) DO NOTHING`, [JSON.stringify([{ exerciseId: 'fixture-pretest-item', formula: 'fixture', variableAssignment: {} }])]);
  const ids = studentIds.length ? studentIds : (await pool.query(`SELECT id FROM students s WHERE NOT EXISTS
    (SELECT 1 FROM test_sessions t WHERE t.student_id = s.id AND t.kind = 'pretest' AND t.submitted_at IS NOT NULL)`)).rows.map(r => r.id);
  for (const id of ids) {
    await pool.query(`INSERT INTO test_sessions (id, student_id, test_set_id, kind, items, submitted_at)
      VALUES ($1, $2, 'fixture-pretest', 'pretest', $3, now()) ON CONFLICT (student_id, test_set_id) DO NOTHING`,
    [randomUUID(), id, JSON.stringify([{ exerciseId: 'fixture-pretest-item' }])]);
  }
}
