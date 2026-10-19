// Only diagnose an observed mismatch if every operation-valued operand has an
// explicit, correct observation. Missing/wrong operands leave attribution open.
// Variable leaves are known directly from the exercise's fixed assignment.
export function detectErrorPatterns(parsedResponse, evaluation) {
  if (parsedResponse.responseStatus !== 'evaluated') {
    return { status: 'unsupported', patterns: [] };
  }
  const patterns = [];
  let unsupported = false;
  for (const [path, observation] of Object.entries(parsedResponse.observations)) {
    const node = evaluation.nodes[path];
    if (observation.status !== 'evaluated') {
      unsupported = true;
      continue;
    }
    if (observation.value === node.value) continue;
    const supported = node.type !== 'variable' && node.childPaths.every(child => {
      const operand = evaluation.nodes[child];
      if (operand.type === 'variable') return true;
      const observedOperand = parsedResponse.observations[child];
      return observedOperand?.status === 'evaluated' && observedOperand.value === operand.value;
    });
    if (!supported) {
      unsupported = true;
      continue;
    }
    patterns.push({
      connective: node.type,
      evidence: {
        operationPath: path,
        subformula: node.subformula,
        variableAssignment: { ...evaluation.variableAssignment },
        operandValues: [...node.operandValues],
        observedValue: observation.value,
        expectedValue: node.value,
        responseSource: observation.responseSource,
      },
    });
  }
  return {
    status: patterns.length ? 'violation' : unsupported ? 'unsupported' : 'no violation',
    patterns,
  };
}
