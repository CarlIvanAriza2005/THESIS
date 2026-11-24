import { parseFormula } from '../domain/logic/formula-parser.js';
import { evaluateFormula } from '../domain/logic/truth-evaluator.js';
import { CONNECTIVES } from '../domain/logic/formula.js';

// Practice-only lesson cards, one per logic operation. STATUS: pending adviser review (listed in
// docs/learning-content-review.md). They state truth rules, so they stay on the server and are
// served only by GET /api/v1/exercises/lessons, behind the practice lock (app.js PRACTICE_PATHS):
// never before the pre-test, never during a test. The student-facing wording module
// (frontend/src/content/learning-content.js) ships in the public bundle and holds no rules.
//
// Each card: meaning in plain words, an everyday example, a code example, and a common mistake
// as a rule-engine code (the frontend words it with the "Where to focus" MISTAKES text) plus a
// short note on why it is wrong. The truth table is computed by the rule engine, not typed.
// "Common mistake" is the author's choice per operation, not a measured frequency.
export const LESSON_CARDS_STATUS = 'pending adviser review';
export const LESSON_CARDS_VERSION = 'lesson-cards-v1';

const FORMULAS = Object.freeze({ negation: '¬p', conjunction: 'p ∧ q', disjunction: 'p ∨ q', implication: 'p → q', biconditional: 'p ↔ q' });
const CARDS = Object.freeze({
  negation: {
    meaning: '¬p has the opposite value of p. If p is true, ¬p is false; if p is false, ¬p is true.',
    example: 'p: "It is raining." ¬p: "It is not the case that it is raining", that is, "It is not raining."',
    code: 'if (!isLoggedIn) {\n  showLoginButton();   // runs when isLoggedIn is false\n}',
    mistake: 'NEG_TRUE_NOT_INVERTED',
    mistakeNote: '¬ always flips the value: when p is true, ¬p is false.',
  },
  conjunction: {
    meaning: 'p ∧ q is true only when p and q are both true. If either part is false, the whole statement is false.',
    example: '"It is a holiday and the store is open" is true only on a holiday when the store is also open.',
    code: 'if (isLoggedIn && isVerified) {\n  openDashboard();   // needs both to be true\n}',
    mistake: 'AND_FALSE_OPERAND_ACCEPTED',
    mistakeNote: 'One false part is enough to make p ∧ q false.',
  },
  disjunction: {
    meaning: 'p ∨ q is true when at least one of p and q is true, including when both are. It is false only when both are false.',
    example: '"I bring an umbrella or I wear a jacket" is true if I do either one, or both.',
    code: 'if (isAdmin || isOwner) {\n  allowEdit();   // either one is enough, and both is fine\n}',
    mistake: 'OR_TRUE_OPERAND_REJECTED',
    mistakeNote: 'In logic, "or" means "or both": one true part is enough to make p ∨ q true.',
  },
  implication: {
    meaning: 'p → q is false only when p is true and q is false. In every other case it is true, including whenever p is false.',
    example: '"If it is raining, then the ground is wet" is broken only when it rains and the ground stays dry. On a dry day the statement is not broken, so it counts as true.',
    code: '// "If it is raining, then I have an umbrella", written as a check:\nconst promiseKept = !isRaining || hasUmbrella;',
    mistake: 'IMP_TRUE_CASE_REJECTED',
    mistakeNote: 'When the "if" part is false, p → q is true, whatever q is.',
  },
  biconditional: {
    meaning: 'p ↔ q is true when p and q have the same value: both true or both false. It is false when they differ.',
    example: '"The light is on if and only if the switch is up" is true when both happen, and also when neither happens.',
    code: '// true when both values match\nconst inSync = (isSwitchUp === isLightOn);',
    mistake: 'IFF_MATCH_REJECTED',
    mistakeNote: 'Both false is also a match, so p ↔ q is true.',
  },
});

// Rows in the usual textbook order (T before F), each value from the rule engine.
function truthTable(formula) {
  const ast = parseFormula(formula);
  const variables = formula.includes('q') ? ['p', 'q'] : ['p'];
  const rows = variables.length === 1 ? [[true], [false]] : [[true, true], [true, false], [false, true], [false, false]];
  return { columns: [...variables, formula], rows: rows.map(values => {
    const assignment = Object.fromEntries(variables.map((v, i) => [v, values[i]]));
    return [...values, evaluateFormula(ast, assignment).correctValue];
  }) };
}

export function lessonCards() {
  return CONNECTIVES.map(operation => ({ operation, formula: FORMULAS[operation], ...CARDS[operation], truthTable: truthTable(FORMULAS[operation]) }));
}
