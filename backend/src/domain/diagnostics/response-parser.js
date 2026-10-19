function requireKeys(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || keys.some(key => !Object.hasOwn(value, key))) {
    throw new TypeError(`Expected exactly these fields: ${keys.join(', ')}.`);
  }
}

export function parseTruthValue(value) {
  if (value !== null && typeof value !== 'string') {
    throw new TypeError('Response values must be strings or null.');
  }
  const text = value === null ? '' : value.trim().toLowerCase();
  if (!text) return { status: 'missing', value: null };
  if (text === 'true' || text === 'false') return { status: 'evaluated', value: text === 'true' };
  return { status: 'unparseable', value: null };
}

// evaluation is the trusted domain result of evaluateFormula, never client input.
export function parseResponse(response, evaluation) {
  requireKeys(response, ['finalValue', 'intermediateValues']);
  if (!Array.isArray(response.intermediateValues)) throw new TypeError('intermediateValues must be an array.');
  const final = parseTruthValue(response.finalValue);
  const observations = { '/': { ...final, responseSource: 'finalValue' } };
  for (const entry of response.intermediateValues) {
    requireKeys(entry, ['operationPath', 'value']);
    const path = entry.operationPath;
    if (typeof path !== 'string' || !Object.hasOwn(evaluation.nodes, path) ||
        evaluation.nodes[path].type === 'variable') {
      throw new TypeError('Intermediate paths must identify existing operations.');
    }
    if (Object.hasOwn(observations, path)) throw new TypeError('Duplicate operation response.');
    observations[path] = { ...parseTruthValue(entry.value), responseSource: 'intermediateValues' };
  }
  return { responseStatus: final.status, finalValue: final.value, observations };
}
