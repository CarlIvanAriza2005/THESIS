# Learning content for adviser review

Status: **pending adviser review**. Nothing in this file has been reviewed or approved yet.

All new student-facing wording from the adviser-requested beginner-clarity changes lives in one module, `frontend/src/content/learning-content.js`, so the thesis adviser can review and edit it in one place. This file lists every string in that module and where students see it. Changes here are display text only: internal names, API codes, export columns and manuscript terms stay as they are.

Rules the wording follows:

- Plain language. No "mastery", "misconception", "connective" or "Level 3" unless explained.
- Before or during a test, no truth rules (for example "and is true only when both are true"). Symbol names, how to read them, and how to answer are allowed.
- Anything shown before the pre-test is shown identically before the post-test.

To approve or change a string, edit it in `learning-content.js` and record the decision in the last column below. Please give the reviewer's name and the date; nothing is marked approved without them.

## Practice lock (added 2026-11-24)

Practice opens only after the pre-test is submitted. The server refuses practice with the code `PRETEST_REQUIRED`, and the pages show this text instead.

| Key | Text | Shown on | Review |
|---|---|---|---|
| `PRACTICE_LOCKED.title` | Practice opens after the pre-test. | Dashboard, Learn page, exercise page, Study Plan page | pending |
| `PRACTICE_LOCKED.body` | Take the pre-test first so your starting point is recorded. Your practice questions open as soon as you submit it. | same | pending |
| `PRACTICE_LOCKED.action` | Go to the pre-test | Learn page, exercise page, Study Plan page (link to the Tests page) | pending |

## Where to focus after the pre-test (added 2026-11-24)

Shown on the pre-test results screen and on the dashboard until the post-test. Built only from per-operation counts and the rule engine's mistake codes; never a pre-test question. See `docs/pretest-focus.md`.

| Key | Text | Shown on | Review |
|---|---|---|---|
| `OPERATIONS.negation` | Not (¬) | Where to focus | pending |
| `OPERATIONS.conjunction` | And (∧) | Where to focus | pending |
| `OPERATIONS.disjunction` | Or (∨) | Where to focus | pending |
| `OPERATIONS.implication` | If … then (→) | Where to focus | pending |
| `OPERATIONS.biconditional` | If and only if (↔) | Where to focus | pending |
| `FOCUS.title` | Where to focus | results screen, dashboard | pending |
| `FOCUS.intro` | Your pre-test results for each logic operation (¬ ∧ ∨ → ↔), starting with the one to practice first. These are suggestions: you can practice any operation. | results screen, dashboard | pending |
| `FOCUS.score` | {correct} of {total} correct | results screen, dashboard | pending |
| `FOCUS.mistakeLabel` | Most common slip: | results screen, dashboard | pending |
| `FOCUS.practice` | Practice this | results screen, dashboard (link) | pending |
| `FOCUS.suggestedBadge` | Suggested for you | Learn page, on suggested questions | pending |
| `FOCUS.suggestedIntro` | Questions marked "Suggested for you" can show the slip from your pre-test. Try them first, or pick any question. | Learn page | pending |
| `FOCUS.showAll` | Show all practice | Learn page, when filtered | pending |

Mistake types (`MISTAKES`, one per rule-engine code). These describe what the answer did, so they hint at the rule for that operation. They appear after the pre-test and on the dashboard before the post-test, when practice (which teaches the rules) is already open; please confirm that is acceptable.

| Code | Text | Review |
|---|---|---|
| `NEG_TRUE_NOT_INVERTED` | With ¬, keeping the answer true when the part after ¬ is true. | pending |
| `NEG_FALSE_NOT_INVERTED` | With ¬, keeping the answer false when the part after ¬ is false. | pending |
| `AND_ALL_TRUE_REJECTED` | With ∧, answering false when both parts are true. | pending |
| `AND_FALSE_OPERAND_ACCEPTED` | With ∧, answering true when one part is false. | pending |
| `OR_TRUE_OPERAND_REJECTED` | With ∨, answering false when a part is true. | pending |
| `OR_ALL_FALSE_ACCEPTED` | With ∨, answering true when both parts are false. | pending |
| `IMP_TRUE_CASE_REJECTED` | With →, answering false in a case where the statement is true. | pending |
| `IMP_COUNTEREXAMPLE_ACCEPTED` | With →, answering true when the "if" part is true and the "then" part is false. | pending |
| `IFF_MATCH_REJECTED` | With ↔, answering false when both parts have the same value. | pending |
| `IFF_MISMATCH_ACCEPTED` | With ↔, answering true when the two parts have different values. | pending |

## Content module (added 2026-11-25)

Text only for now: the guide page, symbol-sheet route, lesson-card display and home-page section are built in later prompts. Everything in `learning-content.js` ships in the public site bundle, which anyone can read before the pre-test, so it states no truth rules; a test (`backend/tests/unit/learning-content.test.js`) checks the guide, symbol sheet, home section, step notes, operation table and landing sentences for rule wording.

### Logic operations (`OPERATIONS`; used by the guide, symbol sheet, home section and all labels)

| Symbol | Name | Formal name | How to read it | In code | Review |
|---|---|---|---|---|---|
| ¬ | Not | negation | not p ("it is not the case that p") | `!p` | pending |
| ∧ | And | conjunction | p and q | `p && q` | pending |
| ∨ | Or | disjunction | p or q | `p \|\| q` | pending |
| → | If … then | implication | if p, then q | none: "No single operator; read it as "if …, then …"" | pending |
| ↔ | If and only if | biconditional | p if and only if q | none: "No single operator in most languages" | pending |

Questions for the adviser: (a) `==` is the usual code form of ↔ for true/false values, and `!p || q` of →, but both give away the rule, so the sheet shows none for them; (b) ∨ reads "p or q" here, while the English wording rule below adds "or both", which also tells the reader the rule.

### "Before you start" guide (`GUIDE`)

| Section | Text | Review |
|---|---|---|
| What is a proposition? | A proposition is a statement that is either true or false. / "It is raining" is a proposition: right now it is either true or false. "Close the door" is not a proposition, because it is neither true nor false. | pending |
| p, q and r | Letters such as p, q and r stand for propositions, so that long statements stay short. Each letter is a placeholder for one statement. Examples: p = It is raining. q = The ground is wet. r = The class has started. | pending |
| Logic operations | A logic operation joins propositions, or changes one, to make a bigger statement. There are five, each with its own symbol: ¬ ∧ ∨ → ↔. Textbooks call them "connectives"; on this site we say "logic operation". / The table shows each symbol, its name, how to read it aloud, and how it is written in code where a programming language has it. (+ the operations table) | pending |
| T and F | Every proposition has a truth value: true (T) or false (F). / Each question tells you the values of p, q and r. You work out whether the whole statement is true or false. | pending |
| How to answer | Choose True or False for each step, then for the final answer. / In the pre-test and post-test, only the final answer is scored. No feedback is shown until you submit the whole test. | pending |
| Why steps? | Solve the smaller parts first, then use their values for the whole statement. / It works like brackets in math, where you work out what is inside the brackets before the rest. A program does the same when it checks a condition piece by piece. | pending |
| Example: the order of steps for (p → q) ∧ r | This example shows only the order. Each question gives you the values to use. 1. Find the part inside the brackets: p → q. 2. Step 1: work out p → q, using the values of p and q. 3. Step 2: use your answer from step 1 together with r to work out the ∧. 4. Final answer: the result of step 2 is the value of the whole statement. | pending |

### Symbol sheet (`SYMBOL_SHEET`; rows from `OPERATIONS`)

Title "Symbol sheet"; subtitle "The five logic operations"; columns Symbol / Name / How to read it / In code; footer "p, q and r stand for statements that are either true (T) or false (F)." Review: pending.

### Home page "What is this?" (`HOME_ABOUT`)

| Part | Text | Review |
|---|---|---|
| Propositions | Logic Lab is practice for propositional logic: statements that are either true or false, and how they combine. | pending |
| Letters | Letters such as p, q and r stand for statements, for example p = "It is raining" and q = "The ground is wet". | pending |
| Operations | Five logic operations join or change statements: (+ the operations table) | pending |
| Session flow | How the session works: Pre-test: Questions that record where you start. No feedback during the test. / Practice: Questions with instant feedback and explanations of any mistakes. / Post-test: The same kind of questions again, to record where you finish. / Tasks: Three short written reasoning tasks. / Questionnaire: Tell us what you think of the system. | pending |

### Step notes (`STEP_NOTES`; already shown on the existing screens)

| Where | Text | Review |
|---|---|---|
| Every test page, pre-test and post-test alike | Why steps? Solve the smaller parts first, then use their values for the whole statement. | pending |
| Practice exercise page (replaces "First, evaluate the smaller operations. Then choose your final answer.") | Why steps? Solve the smaller parts first, then use their values for the whole statement. If you get a step wrong, the system can see exactly where, so the explanation focuses on that part. | pending |

### English wording rules and sentence bank (`ENGLISH`; for the English renderer, a later prompt)

Wording: ¬ "it is not the case that …"; ∧ "… and …"; ∨ "… or …, or both"; → "if …, then …"; ↔ "… if and only if …". Every sentence is a simple present-tense statement, never a question or a command. Question: if the renderer is used inside tests, "or both" tells students the ∨ rule; please confirm.

Sentences (24). Everyday: It is raining. The ground is wet. The bus is late. The store is open. I bring an umbrella. The class has started. The light is on. The door is locked. Today is a holiday. The team wins the game. The phone is charged. Maria passes the exam. Computing: The user is logged in. The account is verified. The password is correct. The file exists. The server is online. The battery is low. The input is a number. The list is empty. The download is complete. The Wi-Fi is connected. The program has an error. The cache is full. Review: pending.

### Lesson cards (practice only; `backend/src/content/lesson-cards.js`, lesson-cards-v2, author text 2026-11-25)

These cards state truth rules, so they are kept on the server and served only by `GET /api/v1/exercises/lessons`, which is locked until the pre-test is submitted. They are listed here for review but are not in `learning-content.js`, and the text is the author's, used exactly.

Every card has the same four parts, in this order: a one-line rule, a truth table, a plain-language example, and the common mistake. The code example from v1 is kept after the four parts.

The truth table is computed by the rule engine and shown as a real HTML table:
- a caption ("Truth table for …") and column headers;
- T/F cells, which screen readers read as "true" or "false";
- the result column in bold;
- sideways scrolling inside its box on narrow screens.

v2 replaces the v1 "meaning", "everyday example" and rule-engine common-mistake code and note.

| Operation | Rule | Truth table | Example | Common mistake | Review |
|---|---|---|---|---|---|
| ¬ | ¬p is TRUE when p is false, and FALSE when p is true. It flips the value. | p \| ¬p: T F; F T | p = "The light is on." ¬p = "The light is not on." | Common mistake: in ¬(p ∧ q), the ¬ applies to the whole bracket, not just to p. Work out the bracket first, then flip the result. | pending |
| ∧ | p ∧ q is TRUE only when both sides are true. | p \| q \| p ∧ q: TTT; TFF; FTF; FFF | "I have my ID and my ticket." You get in only if you have both. | Common mistake: thinking one true side is enough. That is OR, not AND. | pending |
| ∨ | p ∨ q is FALSE only when both sides are false. In every other case it is TRUE. | p \| q \| p ∨ q: TTT; TFT; FTT; FFF | "I will pay with cash or card." You can pay if you have either one, or both. | Common mistake: thinking p ∨ q is false when both sides are true. In logic, OR includes the case where both are true. | pending |
| → | p → q is FALSE only when p is true and q is false. In every other case it is TRUE. | p \| q \| p → q: TTT; TFF; FTT; FFT | "If it rains, then the ground is wet." The rule is broken only if it rains and the ground stays dry. If it does not rain, the rule is not broken, whatever the ground is like. | Common mistakes: thinking a false p makes the whole statement false (it does not; it makes it true), and reading p → q as if it were q → p. | pending |
| ↔ | p ↔ q is TRUE only when both sides have the same truth value (both true or both false). | p \| q \| p ↔ q: TTT; TFF; FTF; FFT | "You pass if and only if you score 75 or higher." Passing and scoring 75+ always go together: both happen, or neither does. | Common mistake: thinking F ↔ F is false. Two false sides match, so p ↔ q is TRUE. | pending |

The code examples (v1, unchanged): `if (!isLoggedIn) …`, `if (isLoggedIn && isVerified) …`, `if (isAdmin || isOwner) …`, `const promiseKept = !isRaining || hasUmbrella;`, `const inSync = (isSwitchUp === isLightOn);`.

### Plain-language replacements on existing screens (`LEVELS`, `STATUS`, `NEXT_ACTIONS`, `DASHBOARD`, `PROGRESS`, `PRACTICE`, `HISTORY`, `STUDY_PLAN`, `TEST_RESULTS`, `LANDING`)

Display text only: the data, API codes (`mastered`, `negation`, `difficultyLevel` 1-3 and so on), export columns and manuscript terms are unchanged. The dashboard API now returns codes only (`nextAction.action`; needs-attention `kind` and `connective`), worded in the frontend.

| Before | After | Where | Review |
|---|---|---|---|
| Level 1 / Level 2 / Level 3 | Warm-up / Standard / Challenge | practice header, exercise cards, suggested practice, progress, learning history, study plan | pending |
| Level not assigned | No level yet | progress | pending |
| Mastered (status) | Got it ✓ | progress | pending |
| Not mastered | Keep practicing | progress | pending |
| negation, conjunction, and so on (shown as names) | Not (¬), And (∧), Or (∨), If … then (→), If and only if (↔) | practice header, exercise cards, progress, learning history, study plan, messages | pending |
| You've mastered all 5 connectives. / You've mastered X of 5 connectives, and practiced Y. | Got it ✓ on all 5 logic operations. / Got it ✓ on X of 5 logic operations, and practiced Y. | dashboard | pending |
| Connectives mastered | Logic operations: Got it ✓ | dashboard, progress | pending |
| Keep practicing {connective} (from the server) | Keep practicing {operation} | dashboard, needs attention | pending |
| {study-plan title} (from the server) | Study plan: {operation} | dashboard, needs attention | pending |
| Take the pre-test, Continue your test, and the other main buttons (from the server) | same wording, now in `NEXT_ACTIONS` | dashboard main button | pending |
| Mastery means at least 4 correct answers in your latest 5 scored Level 2-3 attempts for a connective. Every question is a chance to build understanding. | "Got it ✓" means at least 4 of your latest 5 answers at Standard or Challenge level are correct for that logic operation. Every question is a chance to build understanding. | progress | pending |
| X correct out of Y recent scored Level 2-3 attempts. Complete 5 scored Level 2-3 attempts to assess mastery. | X correct out of your latest Y answers at Standard or Challenge level. Answer 5 at Standard or Challenge level to see whether you have got it. | progress | pending |
| Start practicing to build your first evidence window. Level 1 practice does not count toward mastery. | Start practicing to build your first set of answers. Warm-up questions do not count toward "Got it ✓". | progress | pending |
| X of your last Y Level 2-3 answers correct. Mastery reached. / Keep practicing. | X of your last Y answers at Standard or Challenge level are correct. Got it ✓ / Keep practicing. | practice result | pending |
| Building your progress: X of 5 scored Level 2-3 attempts. | Building your progress: X of 5 answers at Standard or Challenge level. | practice result | pending |
| Level 1 practice builds foundations and does not count toward mastery. | Warm-up questions build foundations and do not count toward "Got it ✓". | practice result | pending |
| Let us take a smaller step. Practice Level N next. | Let us take a smaller step. Practice at {Warm-up/Standard/Challenge} level next. | practice result | pending |
| Try 2-3 more {connective} exercises at Level N. | Try 2-3 more {operation} questions at {level} level. | practice result | pending |
| You reached mastery of {connective} before. A short refresher on this rule should help. | You had "Got it ✓" for {operation} before. A short refresher on this rule should help. | practice result | pending |
| recent {connective} answers / how {connective} works | recent {operation} answers / how {operation} works | practice result | pending |
| Practice exercise N ({connective}, Level N) | Practice exercise N ({operation}, {level}) | suggested practice | pending |
| Refresher after earlier mastery | Refresher after you had "Got it ✓" | learning history | pending |
| (from Level N, the nearest level with matching exercises) / Practice exercise N (Level N) | (from {level} level, the nearest level with matching exercises) / Practice exercise N ({level}) | study plan | pending |
| This score is separate from practice mastery. | This score is separate from your practice progress. | test results | pending |
| Connectives such as not, and, or, if-then, and if-and-only-if combine propositions into larger ones. / the connectives you practice here / Practice the five connectives with instant feedback and explanations. | Logic operations such as not, and, or, if … then, and if and only if combine propositions into larger ones. / the logic operations you practice here / Practice the five logic operations (¬ ∧ ∨ → ↔) with instant feedback and explanations. | landing page | pending |

Decided by the author (2026-11-25): American spelling everywhere ("Keep practicing"); → and ↔ have no code forms on the symbol sheet; the English reading (with "or both") is practice-only and never appears on test screens. The Study Plan screen's own episode titles and the researcher-only CTA scoring page were not changed (the Study Plan is off by default). Server error messages shown on the Tests page are unchanged. The landing page's Section 1 rule example ("if it rains …") changes in the next prompt.

## Pages (added 2026-11-25)

The guide, symbol sheet, lesson cards, landing "What is this?" section and dashboard step tracker are now on screen (`docs/beginner-pages.md`). New labels:

| Key | Text | Shown on | Review |
|---|---|---|---|
| `TESTS.title` | Pre-test and post-test | Tests page heading | pending |
| `TESTS.kind` | Pre-test / Post-test | Tests page, test results (replaces the raw set IDs) | pending |
| `TESTS.questions` | {count} questions (count from the published set) | Tests page | pending |
| `TESTS.start` | Start or view test | Tests page | pending |
| `TESTS.resume` | Resume unfinished test | Tests page | pending |
| `TESTS.noneYet` | No tests have been published yet. | Tests page | pending |
| `TESTS.guideIntro` | Before you start, read this short guide. It is the same before both tests. | Tests page, before either test | pending |
| `TESTS.guideConfirm` | I've read this | Tests page (starts the test) | pending |
| `TESTS.guideBack` | Back to tests | Tests page | pending |
| `GUIDE_PAGE.eyebrow` / `confirm` / `symbolSheetLink` / `learnLink` | GUIDE / I've read this / Printable symbol sheet / Read the guide | guide page, Learn page | pending |
| `SYMBOL_SHEET_PAGE.print` / `back` / `noCode` | Print this sheet / Back / none | symbol sheet | pending |
| `LESSONS.*` | Lesson: {operation} / Lessons / One short lesson for each logic operation: its rule, its truth table, an example, a common mistake, and how it looks in code. / Rule / Truth table / Truth table for {formula} (caption, screen readers) / Example / In code / T / F / true / false (read aloud) | lesson cards (practice only); the "Common mistake(s)" label comes from the server with the card | pending |
| `JOURNEY.title` and steps | Your session: Consent, Pre-test, Practice, Post-test, Tasks, Questionnaire (You are here / Done for screen readers) | dashboard | pending |
| `GUIDE_CARD` | New to logic? / Read the guide: what the symbols mean, how to read them, and how to answer the questions. / Read the guide | dashboard | pending |
| `LANDING_READING` (replaces the Section 1 rule sentence) | For example, "If it rains, then the ground is wet" is read "if p, then q", with p = "It rains" and q = "The ground is wet". | landing page | pending |
| `HOME_ABOUT.flow` (no question counts: the public page cannot read the published set) | Pre-test: Questions that record where you start. No feedback during the test. / Post-test: The same kind of questions again, to record where you finish. | landing page | pending |

Removed from the landing page (before the pre-test): "'If it rains, the ground is wet' is an implication: it is false only when it rains and the ground stays dry."

## Practice exercise screen (added 2026-11-25)

| Key | Text | Shown on | Review |
|---|---|---|---|
| `symbolTooltip` | {symbol} ({name}), e.g. "∧ (and)", "→ (if … then)" | tooltip on every symbol in a formula, and the symbol list under it | pending |
| `EXERCISE_SCREEN.symbolsLabel` | Symbols in this formula: | practice exercise | pending |
| `EXERCISE_SCREEN.valueText` | TRUE / FALSE (green / red chips: "p = TRUE") | practice exercise | pending |
| `EXERCISE_SCREEN.stepOf` + `stepQuestion` / `finalQuestion` | Step {i} of {n}: what is the value of {part}? / Step {n} of {n}: final answer: what is the value of the whole statement? | practice exercise | pending |
| `EXERCISE_SCREEN.previous` / `next` | Previous step / Next step | practice exercise | pending |
| `EXERCISE_SCREEN.trueLabel` / `falseLabel` / `shortcutHint` | True / False / Choose True or False, or press T or F. | practice exercise | pending |
| `EXERCISE_SCREEN.answerEveryStep` | Answer every step first. The first unanswered step is shown. | practice exercise | pending |
| `EXERCISE_SCREEN.check` / `checking` / `again` / `draftNote` | Check answer / Checking your answer... / Submit another attempt / Selections are kept while you navigate this session. They are not submitted until you check your answer. | practice exercise (moved, unchanged) | pending |
| `EXERCISE_SCREEN.wrongStep` / `wrongFinal` / `correctValue` | Step {i} was not right: {part} / Your final answer was not right. / The correct value is TRUE/FALSE. | feedback after a wrong answer | pending |
| `EXERCISE_SCREEN.nextExercise` | Next exercise | feedback | pending |
| `GLOSSARY.*` | Notation guide / Symbols and how to read them / What each one means / Back to my exercise / Back to my test | glossary (tests: symbols and readings only; practice: plus meanings from the server's lesson cards) | pending |
| `DEMO_TEXT.link` / `title` / `notSaved` | New here? Try a guided example / Guided example / This is a demo: nothing here is saved or counted. | Learn page, practice exercise, demo | pending |
| `DEMO_TEXT.fields.formula` | This is the statement to work out. Hover over a symbol to see its name; the names are also listed under the formula. | demo | pending |
| `DEMO_TEXT.fields.values` | These are the values of p, q and r for this question: green means TRUE, red means FALSE. | demo | pending |
| `DEMO_TEXT.fields.steps` | Steps come one at a time. The highlighted part of the formula is what the current step asks about. Use the previous and next buttons to move between steps. | demo | pending |
| `DEMO_TEXT.fields.buttons` | Choose True or False for the step, or press T or F. | demo | pending |
| `DEMO_TEXT.fields.check` | When every step is answered, check your answer. In a real exercise your answer is saved and counted; in this demo it is not. | demo | pending |
| `DEMO_TEXT.fields.feedback` | If something is not right, you see which step, the correct value and an explanation, then a button to the next exercise. | demo | pending |
| `DEMO_TEXT.correct` / `finish` | Correct. In a real exercise you would now see your progress and the next exercise. / Start practicing | demo | pending |

Server-side demo content (`backend/src/content/practice-demo.js`, served only by `GET /exercises/demo` behind the practice lock because it states rules): the exercise (p → q) ∧ r with p = TRUE, q = FALSE, r = TRUE (the guide's worked example; it matches no test item), and these explanations:

| Step | Text | Review |
|---|---|---|
| Step 1 (p → q) | Here p is true and q is false. An "if … then" statement is false only when the "if" part is true and the "then" part is false, so p → q is false. | pending |
| Final answer | The ∧ joins the value from step 1 (false) with r (true). An "and" statement is true only when both parts are true, so the whole statement is false. | pending |

The old practice glossary text ("And: true only when both statements are true", and so on) is gone from the site code; the practice glossary now shows each operation's rule line from the lesson cards (listed above under Lesson cards).

## Test screen, one question per screen (added 2026-11-25)

Same on the pre-test and the post-test. No timing is ever shown to students.

| Key | Text | Review |
|---|---|---|
| `TEST_RUNNER.questionOf` | Question {i} of {n} (n from the test) | pending |
| `TEST_RUNNER.stepLabel` / `finalLabel` | Step {j}: {formula} / Final answer | pending |
| `TEST_RUNNER.back` / `next` / `toReview` | Back / Next / Review answers | pending |
| `TEST_RUNNER.savedNote` | Your answers are saved automatically in this browser. Nothing is sent until you submit. | pending |
| `TEST_RUNNER.restored` | Restored {n} saved answer(s) from this browser. Check them, then continue. (moved, unchanged) | pending |
| `TEST_RUNNER.reviewTitle` / `reviewIntro` | Review your answers / Check that every question is answered before you submit. Submission is final. | pending |
| `TEST_RUNNER.answered` / `notAnswered` / `unansweredList` / `goTo` | Answered / Not answered / Not answered yet: / Go to question {i} | pending |
| `TEST_RUNNER.allAnswered` / `answerAll` | Every question is answered. / Answer every question before submitting. | pending |
| `TEST_RUNNER.submit` / `submitting` / `backToLast` | Finish and submit all answers / Submitting complete test… / Back to the last question | pending |

## CTA screen, ordered multiple choice (added 2026-11-25)

Only the labels around the CTA. The tasks, questions and options come from `docs/cta-ordered-choice-v2.json` (author-reviewed 2026-11-25, adviser review pending) and are reviewed with that file. No score is shown to students.

| Key | Text | Review |
|---|---|---|
| `CTA_SCREEN.title` | Critical Thinking Transfer Tasks | pending |
| `CTA_SCREEN.intro` | Three short tasks that apply logic to programming: 12 questions in all, one at a time. Choose the best answer to each question. When you continue to the next question, your answer is saved and can no longer be changed. | pending |
| `CTA_SCREEN.start` | Start the tasks | pending |
| `CTA_SCREEN.taskOf` / `questionOf` | Task {n} of {total} / Question {i} of {n} | pending |
| `CTA_SCREEN.chooseOne` / `next` | Choose one answer to continue. / Save and continue | pending |
| `CTA_SCREEN.lockedNote` | Answers are saved one at a time and cannot be changed afterwards. | pending |
| `CTA_SCREEN.doneTitle` / `submit` / `submitting` | You have answered all 12 questions. / Submit my answers / Submitting… | pending |
| `CTA_SCREEN.submitted` | Your answers have been submitted. Thank you. | pending |
| `CTA_SCREEN.contentPending` | The tasks are not available yet. Please ask your facilitator. | pending |

## Sign-up switched off (added 2026-11-25)

Shown when `STUDENT_SELF_REGISTRATION=false` (participants use pre-created accounts).

| Key | Text | Shown on | Review |
|---|---|---|---|
| `REGISTRATION.closed` | Use the account on your slip. | Register page, instead of the form | pending |
| `REGISTRATION.signIn` | Go to sign in | Register page (link to sign in) | pending |
