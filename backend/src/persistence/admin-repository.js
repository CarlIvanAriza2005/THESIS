import { createHmac } from 'node:crypto';
import { collectRemediationExport } from '../analysis/remediation-export.js';
import { isAdmin } from './admin-accounts.js';

// Data access for the read-only admin dashboard. dashboardData() is the research export
// (collectRemediationExport, one READ ONLY transaction) over every non-admin account, with the
// participant code and consent per pseudonym. The pseudonym key is stable (derived from the JWT
// secret unless given) so codes do not change between refreshes.
export const adminPseudonymKey = secret => createHmac('sha256', String(secret)).update('admin-dashboard-pseudonyms-v1').digest('hex');

export function createAdminRepository(pool, { pseudonymKey }) {
  if (!pseudonymKey) throw new Error('The admin dashboard needs a stable pseudonym key.');
  return {
    isAdmin: studentId => isAdmin(pool, studentId),
    dashboardData: () => collectRemediationExport(pool, { pseudonymKey, allAccounts: true, identities: true }),
  };
}
