// Longest tokens first. Aliases normalize into the existing domain AST.
const operators = [
  ['<->', 'biconditional'], ['->', 'implication'],
  ['¬', 'negation'], ['!', 'negation'],
  ['∧', 'conjunction'], ['&', 'conjunction'],
  ['∨', 'disjunction'], ['|', 'disjunction'],
  ['→', 'implication'], ['↔', 'biconditional'],
  ['(', '('], [')', ')'],
];

function syntaxError(message, position) {
  const error = new SyntaxError(`${message} at position ${position + 1}.`);
  error.position = position + 1;
  return error;
}

function tokenize(text) {
  const tokens = [];
  let offset = 0;
  while (offset < text.length) {
    if (/\s/.test(text[offset])) { offset++; continue; }
    const position = offset;
    const identifier = /^[A-Za-z][A-Za-z0-9_]*/.exec(text.slice(offset));
    if (identifier) {
      tokens.push({ type: 'variable', text: identifier[0], position });
      offset += identifier[0].length;
      continue;
    }
    const operator = operators.find(([symbol]) => text.startsWith(symbol, offset));
    if (!operator) throw syntaxError(`Invalid token ${JSON.stringify(text[offset])}`, position);
    tokens.push({ type: operator[1], text: operator[0], position });
    offset += operator[0].length;
  }
  tokens.push({ type: 'end', text: '', position: text.length });
  return tokens;
}

// Precedence: ¬ > ∧ > ∨ > → > ↔. Implication associates right;
// the other binary connectives associate left. Parentheses override grouping.
export function parseFormula(text) {
  if (typeof text !== 'string') throw new TypeError('Formula text must be a string.');
  const tokens = tokenize(text);
  let index = 0;
  const peek = () => tokens[index];
  const consume = type => {
    if (peek().type !== type) return false;
    index++;
    return true;
  };
  function primary() {
    const token = peek();
    if (consume('variable')) return { type: 'variable', name: token.text };
    if (consume('(')) {
      const node = biconditional();
      if (!consume(')')) throw syntaxError('Expected closing parenthesis', peek().position);
      return node;
    }
    throw syntaxError('Expected a variable, negation, or opening parenthesis', token.position);
  }
  function negation() {
    return consume('negation') ? { type: 'negation', operand: negation() } : primary();
  }
  function leftAssociative(type, next) {
    let node = next();
    while (consume(type)) node = { type, left: node, right: next() };
    return node;
  }
  const conjunction = () => leftAssociative('conjunction', negation);
  const disjunction = () => leftAssociative('disjunction', conjunction);
  function implication() {
    const left = disjunction();
    return consume('implication') ? { type: 'implication', left, right: implication() } : left;
  }
  function biconditional() {
    return leftAssociative('biconditional', implication);
  }
  if (peek().type === 'end') throw syntaxError('Formula must not be empty', peek().position);
  const formula = biconditional();
  if (peek().type !== 'end') throw syntaxError(`Unexpected token ${JSON.stringify(peek().text)}`, peek().position);
  return formula;
}
