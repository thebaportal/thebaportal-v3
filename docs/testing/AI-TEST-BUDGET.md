# Live AI test spend log

Prices used for estimates: claude-sonnet-4-6 — $3 per million input tokens, $15 per million output tokens (work areas and Decision Lab use this model). Each work-area call is capped at 8,000 output tokens.
"Estimate" rows are reconstructed from saved replies (characters ÷ ~3.7 per token) and request sizes, not from billing. The owner's Anthropic Console usage page is the authoritative record.

| Date | Round | Calls | Input tokens | Output tokens | Cost | Basis |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-11-29 | Retest-fix reproduction and demonstration (before this protocol) | 6 completed + up to 1 stopped in flight | ≈ 80,000 | ≈ 40,000 | ≈ $0.85, up to ≈ $1.00 with the stopped call | Estimate from saved replies: Testing 22k, 33.5k (+ a 33.5k restarted continuation) and 28k characters; User Stories; Requirements revision 9k characters. One further Testing call may have been in flight when the run was stopped on adopting this protocol |

Earlier release rounds (R1–R5) used live generation extensively and are not itemised here; their spend is in the Anthropic Console.
