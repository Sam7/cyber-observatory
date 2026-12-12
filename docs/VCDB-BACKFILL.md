# VERIS Community Database: ANZ review backfill

Research snapshot: 12 December 2026. The [VERIS Community Database (VCDB)](https://github.com/vz-risk/VCDB) is a community database of publicly described security incidents. Its repository [licence](https://github.com/vz-risk/VCDB/blob/master/LICENSE.txt) is CC BY-SA 4.0. The derived review index is attributed to the VERIS Community Database / Verizon RISK Team, links to the source and licence, identifies the source revision and archive hash, and is shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). This applies to the derived data; it does not relicense the project software or third-party evidence. Underlying articles and documents have separate rights. Confirm all attribution, share-alike and upstream rights before any public dataset release.

The inspected revision is `2c5d47e91c646725835bc9f7bec5b810627561ad`; the source archive SHA-256 is `2a5a68c120b87c8cf90ecb248d80cc8bf8359e65335bbcc19f40d65779340d3a`. Its official archive URL is `https://codeload.github.com/vz-risk/VCDB/zip/2c5d47e91c646725835bc9f7bec5b810627561ad`. The archive is approximately 64.8 MB compressed. The recorded hash detects a different archive but does not authenticate its publisher. No source repository code was executed and no third-party incident links were fetched.

## Accounting

| Category | Source files |
| --- | ---: |
| Validated-directory JSON files | 11,730 |
| Excluded nonstandard filenames | 48 |
| Outside AU/NZ victim-country filter | 11,361 |
| ANZ records staged for review | 316 |
| Quarantined invalid records | 5 |

The accounting sums to 11,730. Manual inspection found three ANZ-tagged files among the 48 excluded filenames and all five quarantined records were ANZ-tagged: four had an unresolved filename/master/incident-ID mismatch and one had an invalid incident date. Their raw content has not been imported. The 316 staged records include 202 AU and 114 NZ tags, and 316 distinct incident IDs at this revision. These are **source records**, not independently verified distinct incidents or a completeness estimate. Cross-source and within-source deduplication, review of identity, publisher rights, primary evidence and disclosure dates are outstanding. The source's `Finalized` or `Reviewed` statuses are retained as its own labels, not our confirmation. Source occurrence dates range from 2005 to 2026; they are not disclosure dates.

The source's named-victim identifier field is populated in 302 of the 316 staged records, and its reference field in 312. The index deliberately retains only presence flags, not those values: identifiers may describe people and reference links may lead to unsuitable sites. No reference is treated as verified evidence. A reviewer can use source record IDs to inspect legitimate upstream material safely and individually without following untrusted links automatically. The source file's master ID and incident ID can differ; both are retained, with no automatic merge. `data/review/research/vcdb-first-pass.json` is an obsolete diagnostic from the initial overly strict identity check and must not be used for accounting or publication.

## Local workflow

Obtain the pinned archive directly from the source and verify its SHA-256. With Node 24 LTS and dependencies installed:

```sh
npm run data:ingest -- --source vcdb --archive /path/to/VCDB.zip --revision 2c5d47e91c646725835bc9f7bec5b810627561ad --dry-run
npm run data:ingest -- --source vcdb --archive /path/to/VCDB.zip --revision 2c5d47e91c646725835bc9f7bec5b810627561ad
npm run data:validate -- --vcdb data/review/vcdb-anz-index.json
```

The adapter reads only bounded, validated-directory JSON entries from the local ZIP; it never extracts or executes the archive, visits source links, calls an AI service, or publishes to the site. It outputs a deterministic review-only index and refuses to overwrite a different existing index. A new revision requires a separately reviewed diff and output-version workflow; automatic refresh, incremental cursors, source health, identity resolution, human review and publication remain unimplemented. The CLI accepts only the recorded revision and archive SHA-256; update the pinned registry after reviewing a new source release. The ZIP entry path and checksum are integrity checks, not independent proof of origin.


## Cross-source identity leads, 12 December 2026

A read-only inspection of the same pinned ZIP confirmed the archive SHA-256 above and searched the `victim.victim_id` field of the 316 already staged ANZ candidates for the six existing draft names. Only the six draft-name patterns were tested; the search was case-insensitive and used word boundaries, with whitespace variation for Manage My Health. The archive was read without extraction, links were not followed, and raw names and content were not retained. These results are **keyword leads, not reconciled incidents**. The occurrence dates below are VCDB's own timeline fields, not independently established attack or disclosure dates. Source identifiers may differ from the source incident IDs; both are retained below.

| Draft search | VCDB source record ID | VCDB incident ID | VCDB occurrence | Review note |
| --- | --- | --- | --- | --- |
| Medibank | `b072227a-c7b1-4f83-9ace-6683ba835ade` | `73a3b310-a996-11ed-aa48-c57b469b256d` | 2022-10-12 | Plausible lead; independently compare original evidence and whether this date represents detection or occurrence. |
| Latitude Financial | `06674ab6-b37d-4d29-910a-34256c29dee7` | `50d27f10-b6f1-11ee-90dc-e38f72bce653` | 2023-03-16 | Plausible lead; the issuer announcement is dated 16 March, while the NZ regulator describes a 12 March breach. Do not equate disclosure with occurrence. |
| Manage My Health | `bc4bae46-5cbc-41a1-81ba-e0f66a6d7a67` | `bc4bae46-5cbc-41a1-81ba-e0f66a6d7a67` | 2025-12-21 | Plausible lead; source date is more precise than the draft. Check permitted primary evidence before adopting it. |
| Waikato keyword | `29522eac-5cda-4fd4-917c-523a7bc9613f` | `b78d0b68-dcd1-452b-a58d-7f8dfcf44c6c` | 2016-03 | Keyword alone does not establish the same organisation or the 2021 incident. |
| Waikato keyword | `57991851-e459-4801-ae79-c555dee6edfa` | `57991851-e459-4801-ae79-c555dee6edfa` | 2014-01 | Keyword alone does not establish the same organisation or the 2021 incident. |
| Waikato keyword | `6288dab6-752a-4a2f-8e47-f762fb514294` | `1c635767-caf8-46ab-a67f-8904b06d84a7` | 2016-02-03 | Keyword alone does not establish the same organisation or the 2021 incident. |

No keyword match was returned for Optus or the Reserve Bank of New Zealand within these 316 staged records using these particular patterns. This does not establish absence from VCDB: names, aliases, spelling, country tags, excluded filenames, quarantined records or the source revision may differ. None of the leads is an approved identity binding; the draft and VCDB counts must not be added together. A reviewer should examine rights-permitted original sources and source-record context without automatically visiting untrusted references.

## Reference-level follow-up, 12 December 2026

The three plausible leads were inspected in the same checksum-verified ZIP. Only reference strings from those three source records were scanned, and only HTTPS URLs on a small preselected list of official or established publisher domains were considered; other addresses were neither retained nor visited. No source text or personal information was copied.

- The Latitude source record includes an [ABC report](https://www.abc.net.au/news/2023-04-14/latitude-financial-cyber-hack-ge-money-credit-card-class-action/102217242) about Latitude's 2023 breach and historic customer records. This supports further review of the lead; the article is later reporting, not independent proof of an exact intrusion date or permission to reuse its text. The VCDB date of 16 March should not silently replace the regulator's account of 12 March.
- The Manage My Health source record references a report from the same Privacy Commissioner inquiry already linked in the research draft. A separately located [Health NZ-hosted review](https://static.info.content.health.nz/docs/publications/deloitte-HNZ-MMH-review-report-final-redacted-26062026.pdf) describes activity on 21 December 2025, consistent with the VCDB date. The linked PDF bears confidentiality and privilege markings despite being publicly accessible. Its release status, licensing and appropriate use require explicit review; no report text or personal data is stored here, and the canonical draft remains at month precision.
- No preselected official/publisher-domain reference was found in the Medibank record. This is a limitation of this narrow scan, not a judgment about its other references or incident identity.

These observations improve the review trail but do not authenticate source contents, prove a one-to-one incident identity, resolve licences or create a reconciliation decision.

## Review-only identity queue

`npm run data:reconcile:vcdb` connects the documented leads to the current indexed source records and draft incident IDs. It does not discover new matches, merge records, create canonical evidence or approve publication. See [data guidance](DATA.md#vcdb-identity-leads) for the decision format, revision binding and limitations. The queue and any derivative VCDB data retain the source attribution and CC BY-SA conditions described above. The committed decision file is empty.

## Qantas and Uber keyword scan, 12 December 2026

A separate read-only pass checked the pinned archive hash, then searched only the victim identifier field of the 316 indexed candidates for the words Qantas and Uber. Raw names and source text were not retained, and no third-party links were followed. One Qantas keyword hit, source record `2fd00e97-711e-4b5d-ae8e-e8792b4f4850` and source incident ID `8f14e45f-ceea-167a-5a36-dedd4bea2543`, carries an August 10 2025 occurrence date. This is later than the 2 July public disclosure of the draft Qantas 2025 incident; it may be a separate incident or a source dating issue. It is an unresolved lead only, not a match. A narrow scan of preselected official and major media domains returned no permitted-domain reference for that record; other links were not retained or visited. The search returned no Uber keyword match; aliases, countries, excluded and quarantined records or source scope may explain this, so it does not establish absence. Both the candidate and draft remain unapproved and must not be counted as separate or consolidated incidents without review.

## Oxfam and Medlab keyword scan, 12 December 2026

A read-only pass verified the same pinned archive SHA-256 and checked the victim identifier field of the 316 indexed ANZ candidates for Oxfam, Medlab and Australian Clinical Labs. It found one Oxfam keyword lead: source record `0ebf5ca5-c268-4528-aa96-ee0a2bb39bb3`, source incident ID `cf5b7700-1195-11ec-a044-77090c8577a4`, with a 2021 occurrence year but no month or day. A name and year do not establish organisation or event identity, and the lead is unreviewed. No Medlab or Australian Clinical Labs keyword matched; this is not proof of absence given aliases, tagging, excluded records and source scope. The scan retained no raw names or content and did not inspect or follow external references. The Oxfam lead is included in the review-only queue; no decision or merge has been made.

## Repeatable offline name-lead discovery

Run `npm run data:discover:vcdb -- --archive /path/to/VCDB.zip` against the locally retained archive corresponding to the index. The command verifies its SHA-256 against the index, reads only indexed records under the expected validated directory, limits archive and entry sizes, and checks that every indexed record was present. It compares normalized names and aliases of organisations marked as victims in the current canonical draft to the source victim-name field; aliases shorter than four non-space characters are ignored. It prints only draft incident IDs, opaque source record IDs, source and dataset fingerprints and a review status. It makes no writes, follows no links and does not output source names or references. The archive and index must reside in a trusted, private working environment; checksum verification is not publisher authentication and does not defend against a malicious concurrent file replacement.

On 12 December 2026 Sydney time, the pinned archive and current draft yielded six name leads among 316 indexed records. This narrow exact-token method misses spelling variants, partial names, non-victim parties and omitted or quarantined records; it does not replace earlier manual keyword scans or establish absence. The Tū Ora lead `725f5972-2d91-4776-9f53-701ac30715f6` has a VCDB occurrence year of 2016, while the draft describes a 2019 website event. It is queued only for review of potentially distinct or related events. The two Waikato leads returned by this scan have 2016 source dates and likewise cannot be assumed to match the 2021 draft. No leads have been approved or merged; rights, source contents, evidence and identity require independent review. The source index and derived leads remain subject to VCDB attribution and CC BY-SA 4.0, separately from underlying evidence rights.
