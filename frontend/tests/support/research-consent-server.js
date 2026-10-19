import { createRequire } from 'node:module';
import { once } from 'node:events';
import { createApp } from '../../../backend/src/app.js';
import { createJwtAuth } from '../../../backend/src/security/jwt.js';
import { createAuthService } from '../../../backend/src/application/services/auth.service.js';
import { createResearchConsentService } from '../../../backend/src/application/services/research-consent.service.js';
import { createRepositories } from '../../../backend/src/persistence/repositories.js';
import { migrate } from '../../../backend/src/persistence/migrate.js';
import { CONSENT_ORIGIN, TEST_ACCOUNTS, TEST_PASSWORD, TEST_CONSENT_DOCUMENT } from './research-consent-fixture.js';

// Resolve the existing backend dev dependency without adding a frontend dependency.
const requireBackend = createRequire(new URL('../../../backend/package.json', import.meta.url));
const { PGlite } = requireBackend('@electric-sql/pglite');
const database = new PGlite();
const pool = {
  async query(sql, params) { return params ? database.query(sql, params) : (await database.exec(sql)).at(-1); },
  async connect() { return { query: pool.query, release() {} }; },
};
await migrate(pool);
const repositories = createRepositories(pool);
const tokens = createJwtAuth({ secret: 'isolated-consent-browser-test-secret-never-production' });
const authService = createAuthService({ students: repositories.students, tokens });
const accounts = {};
for (const [name, email] of Object.entries(TEST_ACCOUNTS)) {
  accounts[name] = await authService.register({ email, password: TEST_PASSWORD });
}
const consent = createResearchConsentService({
  researchConsents: repositories.researchConsents,
  config: { required: true, document: TEST_CONSENT_DOCUMENT },
});
let failSaveOnce = true;
let failStatusOnce = true;
const researchConsentService = {
  ...consent,
  async status(studentId) {
    if (studentId === accounts.statusError.studentId && failStatusOnce) {
      failStatusOnce = false;
      throw new Error('Deliberate one-time status failure in isolated browser test.');
    }
    return consent.status(studentId);
  },
  async accept(studentId, body) {
    if (studentId === accounts.saveError.studentId && failSaveOnce) {
      failSaveOnce = false;
      throw new Error('Deliberate one-time save failure in isolated browser test.');
    }
    return consent.accept(studentId, body);
  },
};
const app = createApp({
  ...repositories,
  authenticate: tokens.authenticate,
  authService,
  researchConsentService,
  corsOrigins: CONSENT_ORIGIN,
  feedbackProvider: { async generateFeedbackExplanation() { throw new Error('External AI is disabled in browser tests.'); } },
});
const server = app.listen(3187, '127.0.0.1');
await once(server, 'listening');
console.log('Isolated consent API ready on 127.0.0.1:3187 with temporary PostgreSQL storage.');
async function close() {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await database.close();
  process.exit(0);
}
process.once('SIGINT', close);
process.once('SIGTERM', close);
