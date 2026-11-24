import { summarizeFocus } from '../../domain/logic/pretest-focus.js';

// The student's latest submitted pre-test, summarized per operation (domain/logic/pretest-focus.js).
// Returns only { status, areas: [{ operation, correct, total, mistake }] }; suggestions only,
// it never locks, scores or changes anything.
export function createPretestFocusService({ testRepository }) {
  return {
    async focus(studentId) {
      const responses = await testRepository.pretestFocusResponses(studentId);
      if (!responses) return { status: 'no-pretest', areas: [] };
      return { status: 'available', areas: summarizeFocus(responses) };
    },
  };
}
