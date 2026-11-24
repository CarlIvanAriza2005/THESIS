# Research consent and privacy acknowledgment preparation

The implementation is prepared; participant information has not been supplied or approved by this change. The example at `backend/config/research-consent.example.json` is an intentionally incomplete draft, with `published: false`. It cannot be used to collect acceptance. No ethics approval, study contact, retention period, withdrawal process or eligibility rule is inferred by the application.

## Configuration before participant evaluation

1. Copy the example to a server-accessible JSON file. Complete every field with the actual participant information agreed by the research team and its applicable review process. Research information covers purpose, procedures, risks and benefits, voluntary participation, withdrawal and contact. Privacy information covers collected data, use, access/sharing, retention, withdrawal/deletion, AI processing and contact.
2. Review the information against actual behavior: accounts store email and password hashes; assessment attempts, violations, progress, test/CTA records and relevant feedback logs persist in PostgreSQL. The external AI provider is used for explanations; disclose actual provider processing and sharing arrangements. Review hosting providers and actual access/retention practices. Do not promise deletion, anonymity or processing restrictions that have not been implemented or operationally arranged.
3. Use a unique document version, then set `published: true` only when that information is ready for participants. Publication is an operator declaration, not a claim that this software has established ethics approval or legal compliance.
4. Apply migration `009_research_acknowledgments.sql` with `npm run migrate`. Existing accounts are not assigned acceptance by this migration.
5. Set `RESEARCH_CONSENT_MODE=required` and `RESEARCH_CONSENT_FILE` to the JSON path in the backend environment. Relative paths resolve from the backend process working directory. Restart/redeploy the backend after changing document content. Required mode fails startup when the file is missing, invalid, unpublished or incomplete.
6. Verify a new account and an existing account are both sent to the consent page, that both controls start unchecked, and that direct API access to learning/tests/CTA is blocked before acceptance. Verify declining signs out without adding an acceptance record.

The default `disabled` mode keeps current development behavior available and refuses consent writes. **Do not begin participant evaluation with consent mode disabled.** The disabled status does not represent participant consent. Registration itself still stores account credentials before the post-login information step; this implementation is a gate for research/learning activity, not a replacement for any privacy information needed when collecting registration details.

Participants use pre-created accounts (author decision 2026-11-25; `npm run participants:create`). These accounts carry no consent record. At first sign-in, with required mode, the gate shows the information step before anything else, the pre-test included.

## API and storage

Authenticated `GET /api/v1/research/consent` returns:

```json
{
  "required": true,
  "accepted": false,
  "document": {
    "version": "study-version",
    "hash": "server-calculated SHA-256 hash",
    "content": {
      "researchConsent": {},
      "privacyAcknowledgment": {}
    }
  },
  "acceptedAt": null
}
```

The section objects contain the required text fields in the example file. Disabled mode returns `required: false`, `accepted: false`, `document: null`, and `acceptedAt: null`.

Authenticated `POST /api/v1/research/consent` accepts exactly:

```json
{
  "researchConsent": true,
  "privacyAcknowledged": true,
  "version": "the displayed document version",
  "documentHash": "the displayed document hash"
}
```

Both flags must be literal `true`; missing, false, string-valued or extra fields are rejected. The authenticated JWT determines the account. Clients cannot supply an identity or timestamp. A successful response has the same status shape with `accepted: true` and the database acceptance timestamp. Repeated acceptance preserves the first timestamp and snapshot. A stale version or hash returns `409 CONSENT_DOCUMENT_CHANGED`. Learning/test/CTA routes return `403 RESEARCH_CONSENT_REQUIRED` until current information has been accepted. Authentication and consent endpoints remain accessible, including when a test is active.

Each PostgreSQL record contains the account ID, separate affirmative flags, server timestamp, version, SHA-256 hash and the full document snapshot. Acceptance of new content creates a new row and retains earlier records. Changes to either version or content require fresh acceptance, even if an operator accidentally reuses a version. Use new versions deliberately to make the audit trail understandable. IP addresses and user-agent strings are not added to the consent record.

## Remaining research decisions and limits

- The research team must supply participant information, contacts, recruitment/eligibility rules and any required review references before enabling enrollment.
- Withdrawal and data deletion requests need an actual published procedure and responsible contact. This change does not implement self-service withdrawal or deletion, and sign-out does not withdraw prior consent.
- The application does not establish participant identity, capacity or eligibility; it records acknowledgment by an authenticated account.
- The CTA researcher routes were removed on 2026-11-25 (the CTA is scored automatically); every remaining protected route uses the same consent gate.
- Existing historical attempts are not retroactively authorized by later acceptance. The research team must decide their treatment in the evaluation dataset.

Backend tests use synthetic documents labeled `TEST FIXTURE ONLY` with embedded PostgreSQL, JWT authentication and real HTTP requests. Browser tests should use their isolated fixture backend; test documents must never be published to participants.
