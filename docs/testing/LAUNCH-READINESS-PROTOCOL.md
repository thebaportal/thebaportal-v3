# The BA Portal — Launch Readiness Testing Protocol

Status: permanent standard for every release. Adopted 29 November 2026.
Companion files: `COVERAGE-MATRIX.md` (what must be tested), `AI-TEST-BUDGET.md` (live AI spend log), `templates/` (evidence and budget templates).

## 0. Purpose

The objective of testing is to **find where the product fails**, not to show that it works.
Passing unit tests, a build, or the developer's own browser scripts is **never** sufficient evidence of release readiness.
Independent QA found significant defects after earlier releases had passed all of those; this protocol exists so that does not happen again.

## 1. Roles and independence

| Role | Who | Must | Must not |
| --- | --- | --- | --- |
| Implementer | The session that writes the fix | Reproduce the defect first; keep a regression test that fails before and passes after the fix; list what changed and what it could break | Grade their own work; mark anything as released |
| Adversarial tester | A separate agent or fresh session that has **not** seen the implementation discussion | Derive tests from the requirement, the defect report and this protocol; try to break the change and its neighbours; run exploratory sessions; record evidence | Reuse the implementer's test scripts as their test set (they may read them only to find gaps); accept the implementer's claims without checking |
| Release reviewer | A third agent or session | Check the evidence against the release gate (§10); re-run a sample of tests; list untested areas and remaining limitations | Approve on the basis of summaries; approve with an open critical/high defect in an advertised capability |

The owner (product lead) approves live AI budgets and production releases. Nobody else does.

## 2. Environments and data

| Environment | Used for | Rules |
| --- | --- | --- |
| Unit / local | Pure logic, fake AI provider | No network to paid services |
| Preview + TEST Supabase | Functional, integration, E2E, destructive, stress, security, simulated AI failures | The **only** place for destructive or adversarial tests. Fictional data only |
| Production | Post-release verification | Controlled test accounts only (journey Free, QA tester Pro) plus read-only checks of the owner's account with all writes blocked. No payments, no subscription changes, no configuration changes, no customer data touched. Before/after data comparison is mandatory |

Fictional data is reused, not regenerated (§5). Seeded projects live in TEST and are listed in `COVERAGE-MATRIX.md` §4.

## 3. Test types (all required, every release)

| Type | Meaning here |
| --- | --- |
| Functional | Each advertised capability does what the product claims |
| Integration | Work areas, context, approval, impact, RTM and exports agree with each other on the same data |
| End to end | A complete fictional business project, started from any work area, through approval, revision and export |
| Negative | Invalid, incomplete, contradictory and out-of-scope input; forbidden actions |
| Boundary | Empty, one, many (small/medium/large requirement sets), output limits, time limits, plan limits |
| Security | Account isolation, entitlement bypass, unsafe HTML, instructions embedded in project content, secrets in logs |
| Regression | Every previously found defect has a test that demonstrates the original failure and passes after the fix |
| Exploratory | Time-boxed, charter-driven sessions by the adversarial tester; findings recorded like any other test |
| Responsive | Real viewport and zoom changes (§9) |

## 4. Realistic business scenarios

Tests run on **complete fictional business projects**, not isolated demos. Every release covers:

- Small (≤ 10), medium (11–30) and large (31–80) requirement sets.
- Projects started from different work areas (Problem Analysis, Requirements, Testing, imported work). No mandatory workstream sequence is assumed.
- Projects holding Draft and Approved artifacts, imported work, revised requirements, new requirements, removed requirements and conflicting information.
- Verification of: context propagation, stable identifiers, source connections, approval authority, version history, coverage (direct vs indirect), change impact detection.

## 5. AI cost control (mandatory)

Live Anthropic API calls cost the owner money. Rules:

1. **Mock first.** Anything that does not depend on the model's actual reasoning is tested with mock AI responses and fixtures: truncation, output limits, continuation, restarts, timeouts, provider errors, slow responses, duplicate requests, malformed replies, save rules, impact, RTM, exports, versions, isolation, entitlements.
2. **Reuse fixtures.** Use the seeded TEST projects and stored fixture documents. Never regenerate a whole project to verify an isolated correction.
3. **Simulation toolkit** (no paid calls):
   - Browser-level: Playwright `route()` interception of `/api/workspace/*`, `/api/decision-lab/*`, `/api/ba-intelligence/*` returning fixture replies, `truncated: true`, HTTP 429/500/503/504, non-JSON bodies, hangs and aborted connections.
   - Server-level: unit tests against a local fake provider (as in `tests/aiDeadline.test.mjs`) for deadlines, retries and classification.
   - Data-level: deterministic artifacts seeded through the TEST service role (versions, sources, scopes, approvals, removals, conflicts).
4. **Order.** All automated and simulated tests are completed and passing before any live AI test is proposed.
5. **Live tests are for what simulation cannot show:** the model's reasoning, generation quality, and the real behaviour of a scenario a simulation stands in for (e.g. whether the real model resumes correctly when asked to continue).
6. **Budget before every live round.** Use `templates/LIVE-AI-BUDGET.md`: test IDs, number of calls, estimated input/output tokens, estimated cost at the current price, retries allowed, hard stop. The owner approves it before any call is made.
7. **Enforcement.** The live harness counts AI requests and stops **before** exceeding the approved number of calls (retries included). A run that would exceed the budget stops and reports; it is never continued without new approval. Background runs that make live calls are not started without an approved budget.
8. **Record actual usage** after each round in `AI-TEST-BUDGET.md`: calls made, tokens, cost, and how they were measured (Anthropic Console usage for the period, or per-call token counts when available). Estimates are labelled as estimates.
9. **Never lower production AI quality** (model, limits, prompts) to save testing cost.

## 6. Adversarial and failure catalogue (every release, scoped to what changed + its neighbours)

Large outputs and output limits · interrupted generation and failed continuation · slow responses, timeouts, unavailable AI · repeated clicks and simultaneous requests · refresh, navigation away, expired session · invalid, incomplete and contradictory input · duplicate identifiers and broken traceability references · approved requirements changed after Stories and Testing exist · generating or saving outside the selected scope · access to another account's data · bypassing Free/Pro restrictions · unsafe HTML and instructions embedded in untrusted project content.

For each: verify **recovery** (state afterwards is correct and the user can continue), not only that an error message appears. "Nothing was lost" claims are checked against the database.

## 7. Document quality and integrity

- Open and inspect the actual Word, PDF and Excel files (parse their contents; open Word files in Microsoft Word where available).
- Check: complete content, accurate single title, correct headings, stable identifiers, assumptions, version information, traceability.
- An incomplete AI response must never be presented, saved or exported as a completed deliverable.
- For revisions, compare the actual before and after content (stored versions). An AI statement such as "everything else is unchanged" is never accepted without verification.

## 8. Evidence and reporting

Every test is recorded with `templates/TEST-RECORD.md` fields: Test ID · requirement or defect verified · preconditions and test data · exact steps · expected result · actual result · result (**Pass / Fail / Blocked / Not tested**) · evidence (screenshot, file, log, database query, video).

- A test that was not executed is **Not tested**, never Pass.
- A failed test may not be dismissed as a "script problem" unless the record shows why: the evidence that the product behaved correctly (e.g. the database row, the rendered DOM, the downloaded file) and the corrected test re-run.
- Results are reported per test; summaries never replace the records.

## 9. Responsive testing

Viewports 390, 768, 886, 1024, 1280, 1440, 1920 px; zoom 100%, 125%, 150%. The test records the **measured** viewport (`innerWidth`, `devicePixelRatio`) to prove the change happened. If the viewport could not be changed, the result is **Blocked**, not Pass. Essential controls (send, approve, revise, continue, export, scope picker, navigation) must be visible, reachable and working.

## 10. Release gate

A release is approved only when **all** hold — never because unit tests, builds or existing browser scripts pass:

- [ ] No unresolved critical or high defect affecting an advertised capability.
- [ ] Realistic business scenarios (§4) passed on the Preview.
- [ ] Failure and recovery scenarios (§6) for the changed areas passed.
- [ ] Account isolation and data integrity verified (TEST adversarially; production read-only with before/after comparison).
- [ ] Regression tests exist and pass for every previously discovered defect.
- [ ] Untested functionality and remaining limitations disclosed explicitly.
- [ ] Live AI spend for the round recorded against its approved budget.
- [ ] Adversarial tester and release reviewer were separate from the implementer.

## 11. Severity

| Severity | Definition |
| --- | --- |
| Critical | Data loss or corruption, cross-account access, payment/entitlement breach, an advertised capability unusable |
| High | Wrong or misleading output presented as correct (e.g. silent stale coverage, false "unchanged" claims), a core workflow blocked with no workaround |
| Medium | Wrong but visible and recoverable; workaround exists |
| Low | Cosmetic, copy |
