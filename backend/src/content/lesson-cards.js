import { parseFormula } from '../domain/logic/formula-parser.js';
import { evaluateFormula } from '../domain/logic/truth-evaluator.js';
import { CONNECTIVES } from '../domain/logic/formula.js';

// Practice-only lesson cards, one per logic operation. STATUS: pending adviser review (listed in
// docs/learning-content-review.md). They state truth rules, so they stay on the server and are
// served only by GET /api/v1/exercises/lessons, behind the practice lock (app.js PRACTICE_PATHS):
// never before the pre-test, never during a test. The student-facing wording module
// (frontend/src/content/learning-content.js) ships in the public bundle and holds no rules.
//
// lesson-cards-v2 (author text, 2026-11-25): every card has the same four parts, in this order:
// a one-line rule, a truth table, a plain-language example, and the common mistake. The text is
// the author's, used exactly. The truth table is computed by the rule engine, not typed. The
// earlier code example is kept after the four parts.
export const LESSON_CARDS_STATUS = 'pending adviser review';
export const LESSON_CARDS_VERSION = 'lesson-cards-v2';
export const LESSON_CARD_PARTS = Object.freeze(['rule', 'truthTable', 'example', 'commonMistake']);

const FORMULAS = Object.freeze({ negation: '¬p', conjunction: 'p ∧ q', disjunction: 'p ∨ q', implication: 'p → q', biconditional: 'p ↔ q' });
const ONE = 'Common mistake', TWO = 'Common mistakes';
const CARDS = Object.freeze({
  negation: {
    rule: '¬p is TRUE when p is false, and FALSE when p is true. It flips the value.',
    example: 'p = "The light is on." ¬p = "The light is not on."',
    mistakeLabel: ONE,
    commonMistake: 'in ¬(p ∧ q), the ¬ applies to the whole bracket, not just to p. Work out the bracket first, then flip the result.',
    code: 'if (!isLoggedIn) {\n  showLoginButton();   // runs when isLoggedIn is false\n}',
  },
  conjunction: {
    rule: 'p ∧ q is TRUE only when both sides are true.',
    example: '"I have my ID and my ticket." You get in only if you have both.',
    mistakeLabel: ONE,
    commonMistake: 'thinking one true side is enough. That is OR, not AND.',
    code: 'if (isLoggedIn && isVerified) {\n  openDashboard();   // needs both to be true\n}',
  },
  disjunction: {
    rule: 'p ∨ q is FALSE only when both sides are false. In every other case it is TRUE.',
    example: '"I will pay with cash or card." You can pay if you have either one, or both.',
    mistakeLabel: ONE,
    commonMistake: 'thinking p ∨ q is false when both sides are true. In logic, OR includes the case where both are true.',
    code: 'if (isAdmin || isOwner) {\n  allowEdit();   // either one is enough, and both is fine\n}',
  },
  implication: {
    rule: 'p → q is FALSE only when p is true and q is false. In every other case it is TRUE.',
    example: '"If it rains, then the ground is wet." The rule is broken only if it rains and the ground stays dry. If it does not rain, the rule is not broken, whatever the ground is like.',
    mistakeLabel: TWO,
    commonMistake: 'thinking a false p makes the whole statement false (it does not; it makes it true), and reading p → q as if it were q → p.',
    code: '// "If it is raining, then I have an umbrella", written as a check:\nconst promiseKept = !isRaining || hasUmbrella;',
  },
  biconditional: {
    rule: 'p ↔ q is TRUE only when both sides have the same truth value (both true or both false).',
    example: '"You pass if and only if you score 75 or higher." Passing and scoring 75+ always go together: both happen, or neither does.',
    mistakeLabel: ONE,
    commonMistake: 'thinking F ↔ F is false. Two false sides match, so p ↔ q is TRUE.',
    code: '// true when both values match\nconst inSync = (isSwitchUp === isLightOn);',
  },
});

// Rows in the usual textbook order (T before F), each value from the rule engine. The last
// column is the result.
function truthTable(formula) {
  const ast = parseFormula(formula);
  const variables = formula.includes('q') ? ['p', 'q'] : ['p'];
  const rows = variables.length === 1 ? [[true], [false]] : [[true, true], [true, false], [false, true], [false, false]];
  return { columns: [...variables, formula], rows: rows.map(values => {
    const assignment = Object.fromEntries(variables.map((v, i) => [v, values[i]]));
    return [...values, evaluateFormula(ast, assignment).correctValue];
  }) };
}

// Keys in display order: the four parts, then the kept code example.
export function lessonCards() {
  return CONNECTIVES.map(operation => {
    const c = CARDS[operation];
    return { operation, formula: FORMULAS[operation], rule: c.rule, truthTable: truthTable(FORMULAS[operation]), example: c.example,
      mistakeLabel: c.mistakeLabel, commonMistake: c.commonMistake, code: c.code };
  });
}
