// Temporary read-only adapter. Callers supply reviewed exercise data; no question
// bank content or difficulty policy is invented here. Returns detached snapshots.
export function createInMemoryExerciseReader(exercises) {
  const records = new Map();
  for (const exercise of exercises) {
    const id = exercise.id.toLowerCase();
    if (records.has(id)) throw new TypeError('Duplicate exercise ID.');
    records.set(id, structuredClone(exercise));
  }
  return {
    async findById(id) {
      const record = records.get(id);
      return record ? structuredClone(record) : null;
    },
  };
}
