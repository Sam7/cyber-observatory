# External research intake

These v1 JSON contracts are the handoff for research done in any tool. Collect evidence in your own workspace and export one UTF-8 JSON file per incident or unsuccessful search. No Codex session or GitHub write access is needed to create the files.

| Use case | Contract | Example |
| --- | --- | --- |
| New incident or real incident absent from the queue | [Candidate v1](../schemas/research-candidate.schema.json) | [Candidate](../tests/fixtures/research/candidate.json) |
| New information about a queued incident | [Contribution v1](../schemas/research-contribution.schema.json) | [Partial](../tests/fixtures/research/partial.json), [complete](../tests/fixtures/research/complete.json) |
| Search found no material evidence | [Contribution v1](../schemas/research-contribution.schema.json) | [Unsuccessful search](../tests/fixtures/research/unsuccessful.json) |
| A previously reported fact needs correction or is disputed | [Contribution v1](../schemas/research-contribution.schema.json) | [Correction](../tests/fixtures/research/correction.json), [contradiction](../tests/fixtures/research/contradiction.json) |

1. Read the [current queue](../data/generated/research-queue.json). Copy its `baseSnapshot`. For a queued incident copy the selected packet's `taskId` and `incidentId` and check that its snapshot and generation match the queue. Candidate files use only the snapshot and carry a proposed organisation. Keep identifiers stable on retries and record the actual research timestamp.
2. Use primary public sources where possible. Link each observation to evidence and preserve unknowns, date bounds, and quantities with their units and qualifiers. The [research contract](RESEARCH_AGENT.md) covers evidence selection and exceptions. The examples are synthetic.
3. Optionally use a JSON Schema Draft 2020-12 validator in your external tool. For repository checks, run the following from a current checkout. This accepts external paths, reads the files without importing them, and checks references, freshness, and exact duplicates against the checkout and batch.

   ```sh
   npm ci
   npm run research:validate -- /path/to/first.json /path/to/second.json
   ```

4. Submit only new JSON files in a data-only PR from a `research/` branch, or hand the files to the repository operator. The preflight reports the destination. Proposals go in `data/research/contributions/`; unsuccessful searches go in `data/research/attempts/`. Use descriptive lowercase filenames with hyphens. Keep PRs to at most 30 files and 1 MB total, at most 100,000 bytes per file. Send large collections incrementally so any identity overlap is easier to resolve.

An out-of-date `asOf` is allowed when the queue snapshot and packet generation match. If the `baseSnapshot` has changed, compare the proposal against the current dataset before rebasing. Preserve the original research time. Structural validity, a current snapshot and no exact duplicates establish intake readiness. Identity reconciliation, factual verification, and eligibility are separate from intake. Evidence and rights checks still apply before release. Raw articles, stolen data and sensitive personal information stay out of submission files.

## Compatibility

The two checked-in v1 schemas, their field names and allowed values are fixed. The runtime parity test also pins the exported schemas so an accidental change fails CI. Any replacement contract will use a new version and be introduced alongside v1 with migration guidance. Keep original submissions in Git history. Queue contents and `baseSnapshot` change as inputs change. The canonical staging model and generated public files are separate from the contribution contract and are unsuitable as direct import formats.
