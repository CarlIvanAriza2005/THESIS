import test from 'node:test';
import assert from 'node:assert/strict';
import { loadAuthRateLimitPolicy } from '../../src/config/auth-rate-limits.js';

test('evaluation auth budgets are disabled unless both schedule timestamps are supplied', () => {
  assert.deepEqual(loadAuthRateLimitPolicy({}), { evaluation: null });
  assert.deepEqual(loadAuthRateLimitPolicy({ AUTH_EVALUATION_STARTS_AT: ' ', AUTH_EVALUATION_ENDS_AT: '' }), { evaluation: null });
  assert.throws(() => loadAuthRateLimitPolicy({ AUTH_EVALUATION_STARTS_AT: '2026-10-15T01:00:00Z' }), /both/);
  assert.throws(() => loadAuthRateLimitPolicy({ AUTH_EVALUATION_ENDS_AT: '2026-10-15T03:00:00Z' }), /both/);
});

test('evaluation schedule requires valid explicit UTC timestamps, including real calendar dates', () => {
  for (const timestamp of ['tomorrow', '2026-10-15', '2026-10-15T01:00:00', '2026-02-30T01:00:00Z', '2026-10-15T24:00:00Z', '2026-10-15T01:00:00+08:00']) {
    assert.throws(() => loadAuthRateLimitPolicy({ AUTH_EVALUATION_STARTS_AT: timestamp, AUTH_EVALUATION_ENDS_AT: '2026-10-15T03:00:00Z' }), /ISO UTC/);
    assert.throws(() => loadAuthRateLimitPolicy({ AUTH_EVALUATION_STARTS_AT: '2026-10-15T01:00:00Z', AUTH_EVALUATION_ENDS_AT: timestamp }), /ISO UTC/);
  }
});

test('evaluation windows are positive and cannot exceed eight hours', () => {
  const startsAt = '2026-10-15T01:00:00Z';
  for (const endsAt of [startsAt, '2026-10-15T00:59:59Z', '2026-10-15T09:00:00.001Z']) {
    assert.throws(() => loadAuthRateLimitPolicy({ AUTH_EVALUATION_STARTS_AT: startsAt, AUTH_EVALUATION_ENDS_AT: endsAt }), /at most 8 hours/);
  }
  const policy = loadAuthRateLimitPolicy({ AUTH_EVALUATION_STARTS_AT: startsAt, AUTH_EVALUATION_ENDS_AT: '2026-10-15T09:00:00.000Z' });
  assert.deepEqual(policy.evaluation, { startsAtMs: Date.parse(startsAt), endsAtMs: Date.parse('2026-10-15T09:00:00Z') });
  assert.throws(() => { policy.evaluation.endsAtMs = Infinity; }, TypeError);
});
