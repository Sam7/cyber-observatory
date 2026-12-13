# First ANZ snapshot for editorial review

The proposed snapshot contains two real incidents. It uses the stable IDs from the research draft and keeps raw captures in the ignored local evidence directory. The release bundle at `data/private/v01-first-release.json` has no approvals. Its unapproved dataset fingerprint is `104c07129b673b81ea6a1adf84d041afc597205ff6e6dae15cf08ff88bddf400`.

| Incident | Proposed public facts | Limits |
| --- | --- | --- |
| `incident-medisecure-2024` | Publicly documented by 20 May 2024. NSW Government reported compromised personal and prescription related health information. Its 19 July notice relayed MediSecure’s estimate that about 12.9 million people may have had information exposed. The current national prescription service continued operating. | The May date is an upper bound. The July estimate indicates possible exposure. Intrusion timing, location and attribution are unknown. |
| `incident-waikato-dhb-2021` | The New Zealand Ministry of Health annual report documents disruption to cancer treatment in May 2021. Waikato DHB could not provide radiotherapy for two to three weeks. | The interval applies to radiotherapy provision by the DHB. First public disclosure, affected patient count, method and attribution are unknown in this snapshot. |

## Evidence and rights

- NSW Government, State of New South Wales, original dated notices from [20 May](https://www.nsw.gov.au/id-support-nsw/learn/data-breaches/data-breach-announcements/medisecure-cyber-incident) and [19 July](https://www.nsw.gov.au/departments-and-agencies/id-support-nsw/learn/data-breaches/data-breach-announcements/medisecure-data-breach). The [NSW copyright notice](https://www.nsw.gov.au/nsw-government/about-website/copyright) applies [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) to eligible government material. The proposed release uses attributed factual paraphrases and links. The 12.9 million estimate remains attributed to MediSecure via the NSW notice.
- Ministry of Health, New Zealand, *Annual Report for the Year Ended 30 June 2021*, printed page 170, Cancer Control Agency. The [report](https://www.health.govt.nz/system/files/2021-12/ministry_of_health_annual_report_2020_21_13_dec.pdf#page=178) includes a CC BY 4.0 notice. The proposed release uses an attributed factual paraphrase and a reported duration range.
- All three retained source captures match their recorded SHA-256 hashes. The public artefacts will contain structured facts and evidence links. The local evidence captures are private review inputs.

## Approval and release

The maintainer should confirm these facts and geographic associations, check identity and the stated reuse terms, and authorise publication of the two records. After approval, record the actual reviewer and decision time, set the supported facts and incident statuses to confirmed in the release bundle, and bind those decisions to the resulting fingerprint. Run the existing publication preflight and then the writer with `--initialize` for the checked-in pilot marker. Rebuild and inspect both incident pages. After the authorised release commit deploys, run `npm run data:verify:live` to compare the hosted snapshot and both incident pages with the release. The draft [Bunnings and ManageMyHealth proposals](https://github.com/Sam7/cyber-observatory/pull/2) are reviewed separately.
