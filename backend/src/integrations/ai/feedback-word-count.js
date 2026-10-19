// Conservative, deterministic count: each nonempty whitespace-delimited token
// counts, including standalone logic symbols. Hyphenated words count as one.
export function countFeedbackWords(explanation) {
  return explanation.trim().match(/\S+/gu)?.length ?? 0;
}
