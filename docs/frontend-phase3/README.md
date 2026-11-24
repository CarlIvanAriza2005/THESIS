# Phase 3 demonstration

Verified against the real backend and database through browser registration/login and seven actual assessment API submissions. Negation: 4/5 correct, mastered, Level 1. Conjunction: 1/2 correct, not mastered/in progress, Level 2. Disjunction, implication and biconditional: untouched, no assigned level or accuracy. No AI requests or synthetic progress rows were used.

See dashboard.png, mobile.png and real-progress.json. The demonstration account is identified in the JSON; its password and JWT are not retained. Sign into your own account at http://127.0.0.1:5173/progress to inspect your own state.

Verified reload, filtered practice navigation, mobile overflow, offline error and retry recovery. Backend integration tests verify authenticated ownership and untouched-state null values.

The committed files here are refreshed only when the spec runs with UPDATE_UX_SCREENSHOTS=1; by default it writes them to frontend/test-results/ (gitignored).
