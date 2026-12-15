# v0.1 operating cycle

| Stage | Operator or schedule | Verify |
| --- | --- | --- |
| Source discovery | **Discover official source leads**, daily at 17:19 UTC or manual dispatch on `main` | The summary shows New Zealand NCSC news leads and dates from the NSW IPC public notification register. Each source reports its own result. A failed check changes no data. Search additional official notices and company disclosures during research. |
| Research preparation | **Refresh research queue**, daily at 17:37 UTC or manual dispatch on `main` | The run validates the index and matching packets, and pushes only research metadata if it changes. A failed push keeps the previous valid generation. |
| Research contribution | ChatGPT task **Cyber Observatory — Incident Intelligence Enrichment**, 07:30 Australia/Sydney | Read [the agent contract](RESEARCH_AGENT.md) on `main`. Check that the run researched eligible items or gave a substantive reason, and inspect its JSON and PR links. |
| Trusted validation | **Validate research proposals**, after PR CI or manual dispatch with the PR number | Match the logged base and head against the PR. Check identity, evidence support, uncertainty and rights before accepting any observation. |
| Release | Maintainer records decisions, runs snapshot preflight, then writes reviewed assets | Check `npm run check`, the manifest, staged assets and the source-linked incident routes. Commit and push the reviewed release using a Git identity authorised for the linked Vercel project. |
| Hosting | Existing Vercel project at `cyber-observatory.vercel.app` | Confirm the successful deployment for the release commit and run `npm run data:verify:live`. Open a published incident and follow its evidence on desktop and mobile. |

To update the ChatGPT task, keep its existing cadence. Point it to `docs/RESEARCH_AGENT.md`, the `data/generated/research-queue.json` and matching `data/generated/research-context/` on `main`. `asOf` is a scheduling date. Compare the queue and packet snapshot and generation identifiers and use the actual UTC research timestamp. The data-only write paths are `data/research/contributions/` and `data/research/attempts/`. Without GitHub writes the task returns the same import-ready JSON.

NCSC news can lag or omit disclosures. The NSW IPC register covers eligible public agency notices in one state. Either can include entries that should not be added as cyber incidents. The trusted PR validator verifies format and boundaries. Maintain branch review rules and review the exact head before merging. If a merge adds contributions or attempts, refresh the queue in a maintainer release commit before running the aggregate check.

Publication uses the [offline writer](DATA.md#offline-publication-command). The [first release packet](FIRST-RELEASE.md) documents the editorial decision needed for initialization. Keep raw evidence and review inputs in access-controlled storage outside Vercel and the public repository. If preflight or the writer fails, leave the live release in place. Once verified, the connected Git integration builds from approved commits. If it fails, inspect the commit author, project permissions and deployment logs. An authorised Vercel operator can redeploy the reviewed release through the existing project without changing Git permissions.

`npm run data:verify:live` compares the hosted manifest to `public/data/manifest.json`. For a different locally retained release use `npm run data:verify:live -- path/to/manifest.json`. The command fails on pilot data, a version or date mismatch, wrong asset bytes or a mismatched static page. It checks the index, details and up to three sampled incident pages. Append one or more canonical incident IDs after the manifest path to also verify those exact permalinks. The command fails if a requested incident is absent. Browser navigation remains a separate check.

## Local incident review

Run `npm run dev:research` and open [the local research preview](http://127.0.0.1:5174/). Today, the incident explorer, map and trends use the validated canonical draft in this checkout. Records remain marked for local research. The track record preserves date bounds and unknown dates, and each record opens the draft details and linked sources. Individual research submissions enter this view when reconciled into the canonical draft.

The preview binds to loopback on its own port and is available only in Vite development mode. The normal `npm run dev`, static build, and Vercel deployment read the reviewed public snapshot. The preview does not write to `public/data` or create a publication approval.

For a later update, retain existing incident fields and evidence. Add a separately reviewed response, recovery or impact claim, identify its `development` kind and support it with a new source capture with an exact publication date. The public brief uses that document date. Corrections, retractions, merges and changes to established fields still require a separate review path. A publication attempt with identical public data leaves the previous manifest date in place.

Vercel ignores research proposal branches. On other branches it skips commits containing only research bookkeeping when it can compare to the last successful deployment. Unknown or shallow history proceeds to build. The queue workflow’s GitHub token push does not trigger downstream GitHub workflow runs. Keep the generated research outputs separate from the approved public snapshot.
