# Frozen feedback-prompt-v4 expert-review samples

Ten real gpt-5-mini outputs, covering every supported violation identifier. Six existing v4 responses were copied byte-for-byte; four missing cases were generated for this archive. No prompt changes or editorial corrections were made. All ten succeeded on their first attempt. This is a small illustrative review set, not a representative evaluation of quality or latency.

Each *.response.json is the full HTTP response body captured before JSON parsing. Each *.prompt.json contains the exact rendered system/user prompt. results.json records verbatim decoded explanations, word counts, diagnostic evidence, API response IDs/model/timestamps, provenance, measured generation latency, and raw-file SHA-256 hashes. frozen-prompts.js.txt and prompt-source.sha256 preserve the baseline source and checksum. API timestamps are retained as returned, without inferred collection dates. Request credentials and headers are not included.

Word counts use the production validator: nonempty whitespace-delimited tokens, including standalone symbols; hyphenated words count as one. Maximum 35. The adapter allows one retry within a shared 4500 ms deadline; none was needed here. Natural-language accuracy, repetition, tone, and awkward wording remain for expert review. The six reused latency measurements and four new measurements were taken in separate concurrent batches.

| Violation | Assignment | Words | Provenance | Response |
| --- | --- | ---: | --- | --- |
| NEG_TRUE_NOT_INVERTED | q=true | 29 | new-v4 | [raw JSON](NEG_TRUE_NOT_INVERTED.attempt-1.response.json) |
| NEG_FALSE_NOT_INVERTED | q=false | 28 | reused-v4 | [raw JSON](NEG_FALSE_NOT_INVERTED.attempt-1.response.json) |
| AND_ALL_TRUE_REJECTED | p=true, q=true | 31 | reused-v4 | [raw JSON](AND_ALL_TRUE_REJECTED.attempt-1.response.json) |
| AND_FALSE_OPERAND_ACCEPTED | p=false, q=true | 32 | new-v4 | [raw JSON](AND_FALSE_OPERAND_ACCEPTED.attempt-1.response.json) |
| OR_TRUE_OPERAND_REJECTED | p=false, q=true | 32 | reused-v4 | [raw JSON](OR_TRUE_OPERAND_REJECTED.attempt-1.response.json) |
| OR_ALL_FALSE_ACCEPTED | p=false, q=false | 25 | reused-v4 | [raw JSON](OR_ALL_FALSE_ACCEPTED.attempt-1.response.json) |
| IMP_TRUE_CASE_REJECTED | p=false, q=true | 33 | reused-v4 | [raw JSON](IMP_TRUE_CASE_REJECTED.attempt-1.response.json) |
| IMP_COUNTEREXAMPLE_ACCEPTED | p=true, q=false | 32 | new-v4 | [raw JSON](IMP_COUNTEREXAMPLE_ACCEPTED.attempt-1.response.json) |
| IFF_MATCH_REJECTED | p=false, q=false | 29 | reused-v4 | [raw JSON](IFF_MATCH_REJECTED.attempt-1.response.json) |
| IFF_MISMATCH_ACCEPTED | p=true, q=false | 30 | new-v4 | [raw JSON](IFF_MISMATCH_ACCEPTED.attempt-1.response.json) |
