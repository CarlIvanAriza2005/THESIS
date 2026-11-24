# Authentication during shared-network evaluations

Prepared 2026-10-15. The implemented recommendation is a scheduled, finite increase to IP limits combined with an always-on account login limit. It extends the existing Express limiter and single-process MemoryStore; it needs no database migration, new dependency, device tracking, or infrastructure service. The elevated limits are inactive until both schedule timestamps are configured.

## Options considered

| Option | Benefit | Security/operational cost | Decision |
| --- | --- | --- | --- |
| Increase IP limits during evaluation | Small change; supports NAT/shared WiFi without identifying devices | Increasing these alone increases password guesses per account and account-creation volume | Use a bounded schedule plus a permanent account login cap |
| Key only by IP + device/session identifier | Separates browsers sharing a public IP | Before login, an attacker can rotate IDs/cookies or acquire new anonymous sessions; reliable issuance controls add work and do not replace account/IP caps | Do not use as the primary throttle |
| Bypass limits for known evaluation locations | Simple for stable egress addresses | Campus attackers and compromised lab machines inherit the bypass; IPs/proxy configuration can change | Do not bypass throttling. Location-specific finite budgets could be added later if needed |

OWASP recommends account-associated login throttling and warns that lockouts can themselves cause denial of service. It also treats device characteristics as spoofable signals, not authentication. The implementation therefore retains both account and network ceilings. [OWASP authentication guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#login-throttling), [OWASP credential-stuffing guidance](https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html#device-fingerprinting).

## Implemented limits

Every quota has a 15-minute window and counts successful, failed, and admitted in-flight requests. Login and registration IP counters are independent.

| Quota | Ordinary operation | Scheduled evaluation |
| --- | --- | --- |
| Login per IP/IPv6 subnet | 10 | 120 |
| Registration per IP/IPv6 subnet | 15 | 60 |
| Login per normalized email, across IPs | 10 | 10 |

The evaluation budgets were sized for up to **40 participants**: one registration each plus 20 additional registration submissions, and three login submissions per participant on average. The adopted study (manuscript tracked changes, 2026-11-24) needs 30 complete datasets and recruits 33-35 students for one supervised session, which fits within these budgets with margin. See the evaluation day checklist in `docs/deployment.md`. They are not a claim that every Render plan can process that workload within a particular latency. Larger groups need an explicit budget/capacity review.

IP middleware remains before JSON parsing, so malformed requests count. Account middleware runs after parsing and before account lookup/bcrypt; simultaneous requests increment the counter before password checking. Email normalization matches authentication (`toLowerCase()`); punctuation/aliases are not merged. Existing and nonexistent email addresses have identical quota rules. HMAC-derived keys avoid storing raw emails in the limiter. Invalid email shapes share an IP-based fallback bucket. Device IDs and cookies do not select quota keys.

The existing response contract remains HTTP 429 with `AUTH_RATE_LIMITED`, `Retry-After`, and `Cache-Control: no-store`. Draft-8 rate-limit policy identifiers distinguish `login-ip`, `registration-ip`, and `login-account`. [express-rate-limit configuration](https://express-rate-limit.mintlify.app/reference/configuration).

## Scheduling and deployment

Configure both backend variables before the session, using actual dates:

```dotenv
# EXAMPLE ONLY: 09:00–12:00 Asia/Shanghai on this sample date.
AUTH_EVALUATION_STARTS_AT=2026-10-20T01:00:00Z
AUTH_EVALUATION_ENDS_AT=2026-10-20T04:00:00Z
```

The parser requires ISO UTC timestamps with `Z` (optional three-digit milliseconds). Both variables blank means ordinary operation. Partial, malformed, reversed, or longer-than-eight-hour schedules fail startup. A schedule can be installed ahead of time: activation is inclusive of the start, expiration exclusive of the end. Schedule each evaluation session deliberately; there is no permanent evaluation-mode boolean.

Redeploy/restart once before the session to load configuration, then verify the actual Render ingress hop count, exactly one instance, one Node worker, and disabled autoscaling. No hosting environment or actual evaluation dates were changed by this implementation. Existing local `.env` values were not changed.

The same IP counters operate before, during, and after the scheduled period; switching modes does not grant fresh counters. After expiry, an IP already above its ordinary allowance remains blocked until its current 15-minute window resets. Include a sign-in/late-arrival buffer before the scheduled end, and avoid restarting to clear quotas. Process restart/deploy does reset all MemoryStore counters; a shared store is required before scaling out.

The realistic bcrypt test exposed a separate browser issue: forty simultaneous submissions can exceed the previous 15-second HTTP deadline. Sign-in and registration now use a **60-second request timeout**; other API calls retain 15 seconds. The proof test measures every request against this 60-second deadline and reports it; it asserts the deadline only when `AUTH_CAPACITY_DEADLINE_MS` is set (see below). Rehearse on the chosen Render compute plan, pre-provision accounts where practical, and stagger arrivals if the host cannot handle the burst. The timeout is not a capacity guarantee and aborting a browser request does not undo a registration already processed by the server.

## Proof and reproducible tests

Run from `backend`:

```powershell
node --test tests/unit/auth-rate-limits.test.js tests/integration/auth-rate-limit.test.js tests/integration/auth-evaluation-limits.test.js tests/integration/shared-network-auth.test.js
npm test
```

`tests/integration/shared-network-auth.test.js` runs actual Express routes, migrations, PGlite PostgreSQL queries, bcrypt cost 12, and signed JWTs. It does not replace credential verification with a stub:

- 40 simultaneous registrations from one trusted-proxy IP must all return 201 and store bcrypt hashes.
- 40 simultaneous logins from that IP must all return 200 with verified JWTs for the correct accounts.
- 20 simultaneous wrong passwords against another real account, with rotating case/device IDs/cookies, must produce exactly **10 credential lookups, 10 HTTP 401s, and 10 HTTP 429s**. An untargeted participant signs in successfully concurrently with this attack.
- The exhausted account stays blocked even from another IP with the correct password; another participant behind the original shared IP still signs in and retrieves protected progress.
- The whole scenario completes inside one 15-minute limiter window, so the exact counts above are meaningful.

**Timing (2026-11-24).** The scenario is CPU-bound: about 100 bcrypt cost-12 operations on one thread, roughly 0.45 s each on the development machine. Its wall-clock time therefore depends on the machine and on how many test files run in parallel. It took about 54 s alone and up to about 150 s inside the full suite. The test used to impose a fixed 60-second deadline on each request and 120 seconds on the whole run, which made it fail intermittently under load. Under 3× CPU contention, the registrations crossed 60 s and every later check failed as a consequence.

Those limits are now hang guards only: 10 minutes per request, and 14 minutes for the test, inside the 15-minute window. The functional checks above are unchanged. The slowest request is always reported against the 60-second browser deadline. To make it a hard check, for example when rehearsing on the target host, run:

```bash
AUTH_CAPACITY_DEADLINE_MS=60000 node --test tests/integration/shared-network-auth.test.js
```

The browser-side 60-second limit still applies to real students. If the host is slow, stagger registration as described above.

The separate fast HTTP boundary tests verify that rotating emails/devices cannot exceed 120 login or 60 registration submissions per IP, malformed bodies consume budgets, nonexistent accounts remain capped outside evaluation, and the schedule activates/expires without resetting counters. Config tests cover malformed/partial schedules and the eight-hour bound. Existing CORS/proxy-spoofing tests remain in the complete suite.

Final verification results will be recorded after the complete suite finishes. The first standalone real-authentication proof passed all five checks; the registration/login batches together took about 45 seconds on this machine, motivating the client deadline fix.

## Limits of the protection

The account cap bounds targeted password guessing; it does not prove that guesses within the allowance cannot succeed or eliminate distributed password spraying across many different accounts. The raised IP ceiling deliberately permits more registration attempts during the evaluation window. An attacker can still exhaust a specific account's ten attempts or the shared IP's finite budget, temporarily affecting legitimate users. There is no location exemption or device cookie that bypasses these limits. Preserve unique strong passwords and rehearse the full session on the deployed service.

Changed files: `backend/src/config/auth-rate-limits.js`, `backend/src/security/auth-rate-limits.js`, `backend/src/app.js`, `backend/src/server.js`, `backend/.env.example`, `backend/tests/unit/auth-rate-limits.test.js`, `backend/tests/integration/auth-evaluation-limits.test.js`, `backend/tests/integration/shared-network-auth.test.js`, `frontend/src/api/client.js`, `backend/README.md`, `frontend/README.md`, `docs/deployment.md`, `docs/phase1-stabilization.md`, and this report.
