# The BA Portal — Test Coverage Matrix

Every release fills the "Result" columns of §3 and §5 in its own release record (`docs/testing/releases/<release>.md`) using `templates/TEST-RECORD.md`.
Legend: **R** = required every release · **C** = required when the area or anything it depends on changed · **—** = not applicable.
Method: **SIM** browser simulation (route interception, no paid AI) · **FAKE** fake AI provider (unit/server) · **DATA** deterministic seeded data · **LIVE** paid AI call (budget approval required, §5 of the protocol).

## 1. Capability × test type

| Area | Functional | Integration | E2E | Negative | Boundary | Security | Regression | Exploratory | Responsive | Main method | Live AI only for |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Problem Analysis | R | R | R | C | C | C | R | C | C | SIM + DATA | output quality, grounding refusals |
| Stakeholder Analysis | R | R | R | C | C | C | R | C | C | SIM + DATA | output quality |
| Requirements | R | R | R | R | R | C | R | R | C | SIM + DATA | stable ids across revisions, quality |
| Process Analysis | R | R | R | C | C | C | R | C | C | SIM + DATA | output quality |
| User Stories | R | R | R | C | R | C | R | C | C | SIM + DATA | Satisfies tags, quality |
| Business Case | R | R | R | C | C | C | R | C | C | SIM + DATA | output quality |
| Testing (scope, generation, continuation) | R | R | R | R | R | C | R | R | C | SIM + FAKE + DATA | real continuation behaviour, Covers lines |
| Decision Lab (5 modes, gate, allowance) | R | R | R | R | R | R | R | R | R | SIM + FAKE | option recognition, guardrails, quality |
| Thought Buddy | R | C | C | C | C | R | R | C | C | SIM | answer quality |
| BA Intelligence (findings, merge, review) | R | R | C | R | C | R | R | C | C | SIM + DATA | extraction, evidence quotes |
| RTM (direct/indirect, stale, export) | R | R | R | R | R | C | R | R | C | DATA | — |
| Impact detection and review | R | R | R | R | R | — | R | R | C | DATA | — |
| Approval, revision, version history | R | R | R | R | C | C | R | R | C | DATA | — |
| Import of external work | R | R | C | R | C | C | R | C | C | DATA | — |
| Template Studio (8 .docx) | R | — | C | — | — | — | R | — | C | file inspection | — |
| Exports: Word, PDF, print, copy, Excel | R | R | R | C | R | C | R | C | — | DATA + file inspection | — |
| Authentication (sign-up, verify, magic link, reset) | R | C | R | R | C | R | R | C | C | real email (TEST), no AI | — |
| Account isolation | R | R | — | R | — | R | R | R | — | DATA (two accounts) | — |
| Free / Pro entitlements | R | R | R | R | R | R | R | C | — | DATA + SIM | — |
| Billing display (no payments) | C | — | — | C | — | C | R | — | C | read-only | — |
| Public pages (home, pricing, FAQ, legal) | R | — | — | — | — | — | R | C | R | browser | — |
| Monitoring and logs (no content in logs) | C | — | — | — | — | R | R | — | — | log audit | — |

## 2. Adversarial catalogue → method

| Scenario | Method | Recovery to verify |
| --- | --- | --- |
| Large output / output limit | SIM (`truncated:true` fixture) + one LIVE confirmation | Draft not saved or exported while cut off; Continue completes; nothing duplicated |
| Interrupted generation, failed continuation | SIM (abort, 500, non-JSON, empty reply, restarted reply) | Message stays, clear notice, Continue can be pressed again, database unchanged |
| Slow responses, timeouts, AI unavailable | SIM (delay, 504/503/529) + FAKE (deadline) | Error with retry, no allowance charged, no partial save |
| Repeated clicks, simultaneous requests | SIM (double click, two tabs) | One request, one version, no duplicate log entries |
| Refresh, navigate away, expired session | browser + SIM | Conversation and scope restored; expired session asks to sign in without losing typed input |
| Invalid, incomplete, contradictory input | DATA + SIM | Clear guidance; no fabricated content saved |
| Duplicate ids, broken traceability references | DATA | RTM/impact show them honestly; no phantom rows |
| Approved requirements changed after Stories/Testing exist | DATA | Notices in Testing, User Stories, RTM, Home; nothing changed automatically |
| Generate/save outside selected scope | SIM | Held ("Not saved yet"), explicit user decision |
| Another account's data | DATA (two TEST accounts) + read-only production probe | 404 / empty, never content |
| Free/Pro bypass | DATA + direct API calls with a Free session | 403 / upgrade notice server-side |
| Unsafe HTML, embedded instructions in project content | DATA + SIM | Inert rendering; instructions treated as data |

## 3. Business scenario set (reused fixtures, TEST)

| ID | Project | Size | Starting point | States covered |
| --- | --- | --- | --- | --- |
| BS-S | Riverside Clinic Referrals (R5) | small (≈ 10) | Problem Analysis | all seven areas approved |
| BS-M | Northbridge Inspection Requests (RT demo) | medium (29) | Requirements | Req v1 → v2 (FR-011 changed), Testing v1 + Stories v1 on v1 |
| BS-L | Large set (to be seeded deterministically, no AI) | large (60) | Testing first | added/removed/changed requirements, duplicate ids, conflicts |
| BS-D | QA-05 all-draft project (R4) | small | several areas | everything Draft |
| BS-I | Imported work project (to be seeded) | medium | Import | imported Approved + generated Drafts |
| BS-F | Free account Calgary project | small | Decision Lab | Free allowance, Pro locks |

New fixtures are created with seeded data (DATA). A whole project is regenerated with live AI only when generation quality itself is the subject, with an approved budget.

## 4. Regression register (every previously found defect keeps a test)

| Defect | Test location |
| --- | --- |
| QA-02 … QA-17, AD-01 … AD-15 | `tests/*.test.mjs` (unit) + harness scripts in the TEST harness; to be indexed per release record |
| RT-01 continuation restart / silent failure | `tests/retestFindings.test.mjs` + SIM suite (planned, §5) |
| QA-19/20 missing impact in areas and RTM | `tests/retestFindings.test.mjs` + DATA suite (planned) |
| RT-02 false "unchanged" revision summary | `tests/retestFindings.test.mjs` + DATA suite (planned) |
| Duplicate titles and headings | `tests/retestFindings.test.mjs` + export inspection (planned) |

## 5. Current application: the four retest findings (status before execution)

All rows start as **Not tested** under this protocol. Earlier developer checks are not counted.

| Test ID | Verifies | Method | Steps (summary) | Expected |
| --- | --- | --- | --- | --- |
| RT01-S1 | Cut-off reply is not a deliverable | SIM | Testing, 29 in scope; first reply fixture `truncated:true` | "Generation stopped…" shown; no artifact row; no Approve; export unavailable |
| RT01-S2 | Continue joins correctly | SIM | Continue → fixture continuing mid-sentence, repeating the last line | One joined document; repeated line trimmed; saved Draft with scope 29 and source |
| RT01-S3 | Restarted continuation rejected | SIM | Continue → fixture that starts "# Testing …" again | Notice "started the document again…"; message unchanged; no save; Continue still offered |
| RT01-S4 | Provider failure during Continue | SIM | Continue → 500, 504, 429, non-JSON, empty body, aborted connection | Notice with retry; nothing lost (DB unchanged); a later good Continue completes |
| RT01-S5 | Multiple continuations | SIM | Three cut-off parts then a final part | Joined in order, one title, no duplicate TC ids |
| RT01-S6 | Double click / two tabs on Continue | SIM | Click Continue twice quickly; second tab presses Continue | One request in flight; one saved version |
| RT01-S7 | Refresh while cut off | SIM + DATA | Reload after a cut-off reply | Cut-off message restored with Continue; no saved version |
| RT01-S8 | Continuation citing out-of-scope requirements | SIM | Final part cites FR-099 / an unselected id | Held "Not saved"; no silent save |
| RT01-S9 | Server deadline | FAKE | Fake provider that never answers | Route ends with handled error before 300 s; client shows retry |
| RT01-L1 | Original 29-requirement scenario, real model | LIVE (budget) | Tester's prompt, all 29; Continue while offered | Complete, saved, no restart or duplicates; record calls and tokens |
| IMP-D1 | Notice in Testing after Requirements change | DATA | Seed Req v1→v2 (FR-011 changed, FR-014 added, FR-005 removed); Testing v1 on v1 | Notice lists changed/added/removed; Review impact opens; nothing changed |
| IMP-D2 | Notice in User Stories | DATA | Same, Stories v1 on v1 | Own notice |
| IMP-D3 | RTM stale marking and counts | DATA | Open RTM | Changed ids marked "may be out of date"; count shown; removed ids absent; stories satisfying changed ids marked |
| IMP-D4 | Reviewed impact disappears; newer change re-raises | DATA | Mark reviewed; approve Req v3 | v1→v2 notice gone; v2→v3 notice appears |
| IMP-D5 | Draft-only Requirements change raises nothing | DATA | Req v2 Draft, not approved | No notice (approval authority) |
| IMP-D6 | Work with no recorded source | DATA | Testing with no sources | Explained, no invented connection |
| REV-D1 | Verified change list | DATA + SIM | Seeded v1; SIM reply = v2 with FR-011 change + added open question + note claiming "everything else unchanged" | List shows FR-011 and Open Questions #9 exactly as the stored diff; false claim cannot hide it |
| REV-D2 | Removed and added items, renumbering | DATA + SIM | Reply removes FR-005, adds FR-014, renumbers questions | All reported; nothing reported that did not change |
| REV-D3 | No changes | DATA + SIM | Identical reply | "No differences found" |
| TTL-D1 | Single title in document view (all seven types) | DATA | Open each type's stored document | One title per document; sections once |
| TTL-D2 | Single title in Word / PDF / print / copy (all seven types) | DATA + file inspection | Export each; parse files; open Word files in Word | Title once; headings once; ids and assumptions present |
| TTL-D3 | Old Testing documents ("# Test Cases") | DATA | Export a pre-fix Testing doc | Title "Test Cases" once; section "Test Cases" once |
| REG-1 | Neighbours not broken | SIM + DATA | Testing scope hold (AD-01), narration split (QA-08), RTM direct/indirect (QA-06), Decision Lab gate | All still pass |
