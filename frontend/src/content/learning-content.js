// Student-facing wording for the beginner-clarity changes, kept in one module so the thesis
// adviser can review and edit it. Every string is listed in docs/learning-content-review.md.
// STATUS: pending adviser review. This is display text only: internal names, API codes,
// export columns and manuscript terms do not change. Plain language; no truth rules here
// for anything shown before or during a test.
//
// This file ships in the public frontend bundle, which anyone can read before the pre-test.
// Text that states truth rules (the lesson cards) therefore lives on the server instead, in
// backend/src/content/lesson-cards.js, served only behind the practice lock.
export const CONTENT_STATUS = 'pending adviser review';

// Practice is locked by the server until the pre-test is submitted (409 PRETEST_REQUIRED).
// Shown on the dashboard and the Learn page (and the exercise and study-plan pages).
export const PRACTICE_LOCKED = Object.freeze({
  title: 'Practice opens after the pre-test.',
  body: 'Take the pre-test first so your starting point is recorded. Your practice questions open as soon as you submit it.',
  action: 'Go to the pre-test',
});

// The five logic operations ("connectives" in textbooks and the manuscript; the guide explains
// the term once). Name, formal name, how to read it, and the code equivalent where one exists.
// Display only: the code and API keep negation, conjunction, disjunction, implication,
// biconditional. No truth rules here: this is shown before and during tests.
export const OPERATIONS = Object.freeze({
  negation: Object.freeze({ symbol: '¬', name: 'Not', formalName: 'negation', read: 'not p ("it is not the case that p")', code: '!p', codeNote: null }),
  conjunction: Object.freeze({ symbol: '∧', name: 'And', formalName: 'conjunction', read: 'p and q', code: 'p && q', codeNote: null }),
  disjunction: Object.freeze({ symbol: '∨', name: 'Or', formalName: 'disjunction', read: 'p or q', code: 'p || q', codeNote: null }),
  implication: Object.freeze({ symbol: '→', name: 'If … then', formalName: 'implication', read: 'if p, then q', code: null, codeNote: 'No single operator; read it as "if …, then …"' }),
  biconditional: Object.freeze({ symbol: '↔', name: 'If and only if', formalName: 'biconditional', read: 'p if and only if q', code: null, codeNote: 'No single operator in most languages' }),
});
export const OPERATION_ORDER = Object.freeze(['negation', 'conjunction', 'disjunction', 'implication', 'biconditional']);
export const operationLabel = operation => (OPERATIONS[operation] ? `${OPERATIONS[operation].name} (${OPERATIONS[operation].symbol})` : operation);
export const LOGIC_OPERATION_TERM = 'logic operation (¬ ∧ ∨ → ↔)';

// "Where to focus" after the pre-test (results screen; dashboard until the post-test).
// Built only from per-operation counts and mistake codes; never a pre-test question.
export const FOCUS = Object.freeze({
  title: 'Where to focus',
  intro: 'Your pre-test results for each logic operation (¬ ∧ ∨ → ↔), starting with the one to practice first. These are suggestions: you can practice any operation.',
  score: (correct, total) => `${correct} of ${total} correct`,
  mistakeLabel: 'Most common slip:',
  practice: 'Practice this',
  suggestedBadge: 'Suggested for you',
  suggestedIntro: 'Questions marked "Suggested for you" can show the slip from your pre-test. Try them first, or pick any question.',
  showAll: 'Show all practice',
});

// The rule engine's mistake codes, in plain words (what the answer did, not a pre-test question).
// Also used for the "common mistake" line of the practice-only lesson cards.
export const MISTAKES = Object.freeze({
  NEG_TRUE_NOT_INVERTED: 'With ¬, keeping the answer true when the part after ¬ is true.',
  NEG_FALSE_NOT_INVERTED: 'With ¬, keeping the answer false when the part after ¬ is false.',
  AND_ALL_TRUE_REJECTED: 'With ∧, answering false when both parts are true.',
  AND_FALSE_OPERAND_ACCEPTED: 'With ∧, answering true when one part is false.',
  OR_TRUE_OPERAND_REJECTED: 'With ∨, answering false when a part is true.',
  OR_ALL_FALSE_ACCEPTED: 'With ∨, answering true when both parts are false.',
  IMP_TRUE_CASE_REJECTED: 'With →, answering false in a case where the statement is true.',
  IMP_COUNTEREXAMPLE_ACCEPTED: 'With →, answering true when the "if" part is true and the "then" part is false.',
  IFF_MATCH_REJECTED: 'With ↔, answering false when both parts have the same value.',
  IFF_MISMATCH_ACCEPTED: 'With ↔, answering true when the two parts have different values.',
});

// ---------------------------------------------------------------------------------------
// 1. "Before you start" guide (the page comes in a later prompt). Shown before the pre-test and
// identically before the post-test, so it names and reads the symbols but states no truth rules.
export const GUIDE = Object.freeze({
  title: 'Before you start',
  sections: Object.freeze([
    { id: 'proposition', heading: 'What is a proposition?', body: [
      'A proposition is a statement that is either true or false.',
      '"It is raining" is a proposition: right now it is either true or false. "Close the door" is not a proposition, because it is neither true nor false.'] },
    { id: 'letters', heading: 'p, q and r', body: [
      'Letters such as p, q and r stand for propositions, so that long statements stay short. Each letter is a placeholder for one statement.'],
    examples: [['p', 'It is raining.'], ['q', 'The ground is wet.'], ['r', 'The class has started.']] },
    { id: 'operations', heading: 'Logic operations', body: [
      'A logic operation joins propositions, or changes one, to make a bigger statement. There are five, each with its own symbol: ¬ ∧ ∨ → ↔. Textbooks call them "connectives"; on this site we say "logic operation".',
      'The table shows each symbol, its name, how to read it aloud, and how it is written in code where a programming language has it.'], table: 'operations' },
    { id: 'values', heading: 'T and F', body: [
      'Every proposition has a truth value: true (T) or false (F).',
      'Each question tells you the values of p, q and r. You work out whether the whole statement is true or false.'] },
    { id: 'answering', heading: 'How to answer', body: [
      'Choose True or False for each step, then for the final answer.',
      'In the pre-test and post-test, only the final answer is scored. No feedback is shown until you submit the whole test.'] },
    { id: 'steps', heading: 'Why steps?', body: [
      'Solve the smaller parts first, then use their values for the whole statement.',
      'It works like brackets in math, where you work out what is inside the brackets before the rest. A program does the same when it checks a condition piece by piece.'] },
    { id: 'worked-order', heading: 'Example: the order of steps for (p → q) ∧ r', body: [
      'This example shows only the order. Each question gives you the values to use.'],
    steps: [
      'Find the part inside the brackets: p → q.',
      'Step 1: work out p → q, using the values of p and q.',
      'Step 2: use your answer from step 1 together with r to work out the ∧.',
      'Final answer: the result of step 2 is the value of the whole statement.'] },
  ]),
});

// 3. Printable one-page symbol sheet (the route comes in a later prompt). Rows come from
// OPERATIONS. No rules.
export const SYMBOL_SHEET = Object.freeze({
  title: 'Symbol sheet',
  subtitle: 'The five logic operations',
  columns: Object.freeze(['Symbol', 'Name', 'How to read it', 'In code']),
  footer: 'p, q and r stand for statements that are either true (T) or false (F).',
});

// 4. Home-page "What is this?" section (built in a later prompt). No rules.
export const HOME_ABOUT = Object.freeze({
  title: 'What is this?',
  propositions: 'Logic Lab is practice for propositional logic: statements that are either true or false, and how they combine.',
  letters: 'Letters such as p, q and r stand for statements, for example p = "It is raining" and q = "The ground is wet".',
  operationsIntro: 'Five logic operations join or change statements:',
  flowTitle: 'How the session works',
  flow: Object.freeze([
    { step: 'Pre-test', text: 'Questions that record where you start. No feedback during the test.' },
    { step: 'Practice', text: 'Questions with instant feedback and explanations of any mistakes.' },
    { step: 'Post-test', text: 'The same kind of questions again, to record where you finish.' },
    { step: 'Tasks', text: 'Three short written reasoning tasks.' },
    { step: 'Questionnaire', text: 'Tell us what you think of the system.' },
  ]),
});

// 5. Step notes: test (pre-test and post-test alike) and practice.
export const STEP_NOTES = Object.freeze({
  test: 'Why steps? Solve the smaller parts first, then use their values for the whole statement.',
  practice: 'Why steps? Solve the smaller parts first, then use their values for the whole statement. If you get a step wrong, the system can see exactly where, so the explanation focuses on that part.',
});

// 6. English wording rules and sentence bank for the English renderer (a later prompt).
// Each sentence is a simple present-tense statement that is either true or false.
export const ENGLISH = Object.freeze({
  wording: Object.freeze({
    negation: 'it is not the case that …',
    conjunction: '… and …',
    disjunction: '… or …, or both',
    implication: 'if …, then …',
    biconditional: '… if and only if …',
  }),
  rules: Object.freeze([
    '"Or" is always written with "or both": p ∨ q reads "p or q, or both".',
    '→ is always written "if …, then …".',
    '↔ is always written "if and only if".',
    '¬ is always written "it is not the case that …".',
    'Every sentence is a simple present-tense statement, never a question or a command.',
  ]),
  sentences: Object.freeze([
    { id: 'raining', kind: 'everyday', text: 'It is raining.' },
    { id: 'ground-wet', kind: 'everyday', text: 'The ground is wet.' },
    { id: 'bus-late', kind: 'everyday', text: 'The bus is late.' },
    { id: 'store-open', kind: 'everyday', text: 'The store is open.' },
    { id: 'umbrella', kind: 'everyday', text: 'I bring an umbrella.' },
    { id: 'class-started', kind: 'everyday', text: 'The class has started.' },
    { id: 'light-on', kind: 'everyday', text: 'The light is on.' },
    { id: 'door-locked', kind: 'everyday', text: 'The door is locked.' },
    { id: 'holiday', kind: 'everyday', text: 'Today is a holiday.' },
    { id: 'team-wins', kind: 'everyday', text: 'The team wins the game.' },
    { id: 'phone-charged', kind: 'everyday', text: 'The phone is charged.' },
    { id: 'exam-passed', kind: 'everyday', text: 'Maria passes the exam.' },
    { id: 'logged-in', kind: 'computing', text: 'The user is logged in.' },
    { id: 'verified', kind: 'computing', text: 'The account is verified.' },
    { id: 'password-correct', kind: 'computing', text: 'The password is correct.' },
    { id: 'file-exists', kind: 'computing', text: 'The file exists.' },
    { id: 'server-online', kind: 'computing', text: 'The server is online.' },
    { id: 'battery-low', kind: 'computing', text: 'The battery is low.' },
    { id: 'input-number', kind: 'computing', text: 'The input is a number.' },
    { id: 'list-empty', kind: 'computing', text: 'The list is empty.' },
    { id: 'download-complete', kind: 'computing', text: 'The download is complete.' },
    { id: 'wifi-connected', kind: 'computing', text: 'The Wi-Fi is connected.' },
    { id: 'program-error', kind: 'computing', text: 'The program has an error.' },
    { id: 'cache-full', kind: 'computing', text: 'The cache is full.' },
  ]),
});

// ---------------------------------------------------------------------------------------
// 7. Plain-language labels for existing screens (display only; codes and data unchanged).
export const LEVELS = Object.freeze({ 1: 'Warm-up', 2: 'Standard', 3: 'Challenge' });
export const levelLabel = level => LEVELS[level] ?? 'No level yet';
export const STATUS = Object.freeze({ gotIt: 'Got it ✓', keepPracticing: 'Keep practicing', inProgress: 'In progress', notStarted: 'Not yet attempted' });

// The dashboard's next step arrives as a code (nextAction.action) and is worded here.
export const NEXT_ACTIONS = Object.freeze({
  'continue-test': 'Continue your test',
  'take-pretest': 'Take the pre-test',
  'study-plan': 'Review your study plan',
  'continue-practice': 'Continue practicing',
  'start-practice': 'Start practicing',
  'take-posttest': 'Take the post-test',
  'take-cta': 'Take the CTA tasks',
  'view-progress': 'View your progress',
});
export const DASHBOARD = Object.freeze({
  statusAll: total => `Got it ✓ on all ${total} logic operations.`,
  status: (gotIt, total, practiced) => `Got it ✓ on ${gotIt} of ${total} logic operations${practiced ? `, and practiced ${practiced}` : ''}.`,
  gotItCount: 'Logic operations: Got it ✓',
  // needsAttention items arrive as codes ({ kind, connective }).
  needsAttention: item => (item.kind === 'study-plan' ? `Study plan: ${operationLabel(item.connective)}` : `Keep practicing ${operationLabel(item.connective)}`),
});
export const PROGRESS = Object.freeze({
  intro: '"Got it ✓" means at least 4 of your latest 5 answers at Standard or Challenge level are correct for that logic operation. Every question is a chance to build understanding.',
  gotItCount: 'Logic operations: Got it ✓',
  accuracyText: (percent, scored) => `${percent}% over ${scored} answers at Standard or Challenge level`,
  evidence: (correct, scored, enough) => `${correct} correct out of your latest ${scored} answers at Standard or Challenge level${enough ? '' : '. Answer 5 at Standard or Challenge level to see whether you have got it.'}`,
  noEvidence: 'Start practicing to build your first set of answers. Warm-up questions do not count toward "Got it ✓".',
  keepButton: 'Keep practicing',
  startButton: 'Start practicing',
});
export const PRACTICE = Object.freeze({
  progressLine: (correct, scored, gotIt) => `${correct} of your last ${scored} answers at Standard or Challenge level are correct. ${gotIt ? 'Got it ✓' : 'Keep practicing.'}`,
  buildingLine: scored => `Building your progress: ${scored} of 5 answers at Standard or Challenge level.`,
  warmUpNote: ' Warm-up questions build foundations and do not count toward "Got it ✓".',
  suggestedLink: (i, operation, level) => `Practice exercise ${i} (${operationLabel(operation)}, ${levelLabel(level)})`,
  dropDifficulty: level => `Let us take a smaller step. Practice at ${levelLabel(level)} level next.`,
  assignPractice: (operation, level) => `Try 2-3 more ${operationLabel(operation)} questions at ${levelLabel(level)} level.`,
  repeatedPattern: operation => `This same kind of mistake has appeared in several of your recent ${operationLabel(operation)} answers. Review this rule carefully before your next attempt.`,
  refresher: operation => `You had "Got it ✓" for ${operationLabel(operation)} before. A short refresher on this rule should help.`,
  introductory: operation => `Take a moment to review how ${operationLabel(operation)} works before practicing.`,
});
export const HISTORY = Object.freeze({
  profiles: Object.freeze({ introductory: 'First time on this pattern', 'targeted-refresher': 'Refresher after you had "Got it ✓"', 'persistent-misconception': 'Pattern repeated in recent answers' }),
});
export const STUDY_PLAN = Object.freeze({
  fallback: level => ` (from ${levelLabel(level)} level, the nearest level with matching exercises)`,
  exerciseLink: (i, level) => `Practice exercise ${i} (${levelLabel(level)})`,
});
export const TEST_RESULTS = Object.freeze({
  submitted: 'Your complete test has been submitted. This score is separate from your practice progress.',
  score: (correct, total) => `${correct} / ${total} correct`,
  // A test of another length (the earlier 15-question tests) shown out of 20, always with the raw score.
  convertedNote: (correct, total) => `Converted from ${correct} / ${total}: your test had ${total} questions, and scores are now shown out of 20.`,
});
// Landing-page sentences that said "connective" (the Section 1 truth-rule example changes in a later prompt).
export const LANDING = Object.freeze({
  propositionIntro: 'A proposition is a statement that is either true or false. Logic operations such as not, and, or, if … then, and if and only if combine propositions into larger ones.',
  computing: 'Program conditions, Boolean expressions, digital circuits, and database queries all follow the same rules as the logic operations you practice here.',
  stepPractice: 'Practice the five logic operations (¬ ∧ ∨ → ↔) with instant feedback and explanations.',
});

// ---------------------------------------------------------------------------------------
// Pages (2026-11-25): Tests page, guide page, symbol-sheet route, lesson cards, step tracker.
// The question count always comes from the published set, never from this file.
export const TESTS = Object.freeze({
  title: 'Pre-test and post-test',
  kind: Object.freeze({ pretest: 'Pre-test', posttest: 'Post-test' }),
  questions: count => `${count} questions`,
  start: 'Start or view test',
  resume: 'Resume unfinished test',
  noneYet: 'No tests have been published yet.',
  guideIntro: 'Before you start, read this short guide. It is the same before both tests.',
  guideConfirm: "I've read this",
  guideBack: 'Back to tests',
});
export const GUIDE_PAGE = Object.freeze({
  eyebrow: 'GUIDE',
  confirm: "I've read this",
  symbolSheetLink: 'Printable symbol sheet',
  learnLink: 'Read the guide',
});
export const SYMBOL_SHEET_PAGE = Object.freeze({
  print: 'Print this sheet',
  back: 'Back',
  noCode: 'none',
});
// Labels around the server's lesson cards (the card text itself comes from GET /exercises/lessons).
// lesson-cards-v2 (2026-11-25): rule, truth table, example, common mistake, then the code example.
// The "Common mistake(s)" label comes with the card text from the server.
export const LESSONS = Object.freeze({
  title: operation => `Lesson: ${operationLabel(operation)}`,
  allTitle: 'Lessons',
  allIntro: 'One short lesson for each logic operation: its rule, its truth table, an example, a common mistake, and how it looks in code.',
  rule: 'Rule',
  table: 'Truth table',
  tableCaption: formula => `Truth table for ${formula}`,
  example: 'Example',
  code: 'In code',
  valueT: 'T',
  valueF: 'F',
  spokenT: 'true',
  spokenF: 'false',
});
// Dashboard step tracker. The current step is worked out from existing data.
export const JOURNEY = Object.freeze({
  title: 'Your session',
  steps: Object.freeze([
    { key: 'consent', label: 'Consent' },
    { key: 'pretest', label: 'Pre-test' },
    { key: 'practice', label: 'Practice' },
    { key: 'posttest', label: 'Post-test' },
    { key: 'tasks', label: 'Tasks' },
  ]),
  current: 'You are here',
  done: 'Done',
});
export const GUIDE_CARD = Object.freeze({
  title: 'New to logic?',
  text: 'Read the guide: what the symbols mean, how to read them, and how to answer the questions.',
  action: 'Read the guide',
});
// Landing page Section 1: the "if it rains" example as a reading only, with no truth rule.
export const LANDING_READING = 'For example, "If it rains, then the ground is wet" is read "if p, then q", with p = "It rains" and q = "The ground is wet".';

// ---------------------------------------------------------------------------------------
// Practice exercise screen (2026-11-25). Labels only; answers and explanations come from the server.
export const symbolTooltip = operation => `${OPERATIONS[operation].symbol} (${OPERATIONS[operation].name.toLowerCase()})`;
export const EXERCISE_SCREEN = Object.freeze({
  heading: 'What does this formula evaluate to?',
  back: 'Back to exercises',
  symbolsLabel: 'Symbols in this formula:',
  valueText: value => (value ? 'TRUE' : 'FALSE'),
  // The values on their own line, never substituted into the English reading of the formula.
  assignmentSentence: assignment => {
    const parts = Object.entries(assignment).map(([name, value]) => `${name} is ${value ? 'true' : 'false'}`);
    return `${parts.length < 3 ? parts.join(' and ') : `${parts.slice(0, -1).join(', ')}, and ${parts.at(-1)}`}.`;
  },
  // A step's English reading (from the server), after its symbols in the step question.
  stepEnglish: english => ` — ${english}`,
  stepOf: (i, n) => `Step ${i} of ${n}`,
  stepQuestion: 'what is the value of',
  finalQuestion: 'final answer: what is the value of the whole statement?',
  previous: 'Previous step',
  next: 'Next step',
  trueLabel: 'True',
  falseLabel: 'False',
  shortcutHint: 'Choose True or False, or press T or F.',
  answerEveryStep: 'Answer every step first. The first unanswered step is shown.',
  check: 'Check answer',
  checking: 'Checking your answer...',
  again: 'Submit another attempt',
  draftNote: 'Selections are kept while you navigate this session. They are not submitted until you check your answer.',
  wrongStep: step => `${step} was not right:`,
  wrongFinal: 'Your final answer was not right.',
  stepName: i => `Step ${i}`,
  correctValue: value => `The correct value is ${value ? 'TRUE' : 'FALSE'}.`,
  nextExercise: 'Next exercise',
});
// The glossary: the safe part (symbol, name, reading, code) is shown in tests and the guide; the
// practice copy adds each operation's meaning from the server's lesson cards (behind the lock).
export const GLOSSARY = Object.freeze({
  button: 'Notation guide',
  buttonLabel: 'Open notation glossary',
  title: 'Symbols and how to read them',
  meanings: 'What each one means',
  closePractice: 'Back to my exercise',
  closeTest: 'Back to my test',
});
// The guided first exercise (a demo): nothing is saved or counted.
export const DEMO_TEXT = Object.freeze({
  link: 'New here? Try a guided example',
  title: 'Guided example',
  notSaved: 'This is a demo: nothing here is saved or counted.',
  fields: Object.freeze({
    formula: 'This is the statement to work out. Hover over a symbol to see its name; the names are also listed under the formula.',
    values: 'These are the values of p, q and r for this question: green means TRUE, red means FALSE.',
    steps: 'Steps come one at a time. The highlighted part of the formula is what the current step asks about. Use the previous and next buttons to move between steps.',
    buttons: 'Choose True or False for the step, or press T or F.',
    check: 'When every step is answered, check your answer. In a real exercise your answer is saved and counted; in this demo it is not.',
    feedback: 'If something is not right, you see which step, the correct value and an explanation, then a button to the next exercise.',
  }),
  correct: 'Correct. In a real exercise you would now see your progress and the next exercise.',
  finish: 'Start practicing',
});

// ---------------------------------------------------------------------------------------
// Test screen, one question per screen (2026-11-25). Same on the pre-test and the post-test.
// The question count comes from the test itself, never from this file. No timing is ever shown.
export const TEST_RUNNER = Object.freeze({
  questionOf: (i, n) => `Question ${i} of ${n}`,
  stepLabel: (j, formula, english) => `Step ${j}: ${formula}${english ? ` — ${english}` : ''}`,
  finalLabel: 'Final answer',
  back: 'Back',
  next: 'Next',
  toReview: 'Review answers',
  savedNote: 'Your answers are saved automatically in this browser. Nothing is sent until you submit.',
  restored: n => `Restored ${n} saved answer${n === 1 ? '' : 's'} from this browser. Check them, then continue.`,
  reviewTitle: 'Review your answers',
  reviewIntro: 'Check that every question is answered before you submit. Submission is final.',
  answered: 'Answered',
  notAnswered: 'Not answered',
  unansweredList: 'Not answered yet:',
  goTo: i => `Go to question ${i}`,
  allAnswered: 'Every question is answered.',
  answerAll: 'Answer every question before submitting.',
  submit: 'Finish and submit all answers',
  submitting: 'Submitting complete test…',
  backToLast: 'Back to the last question',
  // Shortcut after answering a question opened from the review screen.
  missedDone: 'Answered. Where to next?',
  nextMissed: i => `Next missed question (Question ${i})`,
  backToReview: 'Back to review',
});

// ---------------------------------------------------------------------------------------
// CTA screen, ordered multiple choice (2026-11-25). The task content itself comes from the server
// (docs/cta-ordered-choice-v2.json); these are only the labels around it. No score is shown.
export const CTA_SCREEN = Object.freeze({
  title: 'Critical Thinking Transfer Tasks',
  intro: 'Three short tasks that apply logic to programming: 12 questions in all, one at a time. Choose the best answer to each question. When you continue to the next question, your answer is saved and can no longer be changed.',
  start: 'Start the tasks',
  taskOf: (n, total) => `Task ${n} of ${total}`,
  questionOf: (i, n) => `Question ${i} of ${n}`,
  chooseOne: 'Choose one answer to continue.',
  next: 'Save and continue',
  lockedNote: 'Answers are saved one at a time and cannot be changed afterwards.',
  doneTitle: 'You have answered all 12 questions.',
  submit: 'Submit my answers',
  submitting: 'Submitting…',
  submitted: 'Your answers have been submitted. Thank you.',
  contentPending: 'The tasks are not available yet. Please ask your facilitator.',
});

// ---------------------------------------------------------------------------------------
// One-click sign-in for a supervised session (QUICK_SIGN_IN=on, author decision 2026-12-03).
export const QUICK_SIGN_IN = Object.freeze({
  waking: 'Starting the server. This can take about a minute. Please keep this page open.',
  intro: 'No email or password needed. Select Sign in to start.',
  email: 'Sign in with email instead',
  number: n => `You are student number ${n}. Use it as your Respondent code.`,
  signOutWarning: n => `You are student number ${n}. If you sign out, you cannot return to your work. Sign out?`,
});

// Sign-up switched off (STUDENT_SELF_REGISTRATION=false, author decision 2026-11-25):
// participants sign in with the pre-created account printed on their slip.
export const REGISTRATION = Object.freeze({
  closed: 'Use the account on your slip.',
  signIn: 'Go to sign in',
});
