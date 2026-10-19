import { randomUUID } from 'node:crypto';

export function createResearchConsentRepository(pool) {
  async function find(studentId, documentHash) {
    const { rows } = await pool.query(`SELECT accepted_at AS "acceptedAt" FROM research_acknowledgments
      WHERE student_id=$1 AND document_hash=$2`, [studentId, documentHash]);
    return rows[0] ? { acceptedAt: new Date(rows[0].acceptedAt).toISOString() } : null;
  }
  return {
    find,
    async accept(studentId, document) {
      await pool.query(`INSERT INTO research_acknowledgments
        (id, student_id, document_version, document_hash, document_snapshot, research_consent, privacy_acknowledged)
        VALUES ($1,$2,$3,$4,$5,true,true) ON CONFLICT (student_id, document_hash) DO NOTHING`,
      [randomUUID(), studentId, document.version, document.hash, JSON.stringify(document)]);
      // A repeat acceptance must not change the original timestamp or snapshot.
      return find(studentId, document.hash);
    },
  };
}
