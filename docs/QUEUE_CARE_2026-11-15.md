# Queue care — November 15, 2026

The owner reported 248 NobleSeek and 77 Fabrything attention items. A read-only audit found 249 NobleSeek items initially, growing to258 before activation. The main causes were insufficient source reporting, writing deadlines, missing commerce bullets and product facts changing before delivery. Fabrything already had15 future bookings; NobleSeek had no ready booking at the first audit. These are different problems from a shared publisher being idle.

## Runtime behavior

- Automatic news/ecommerce profiles keep at most20 routine hold samples, with24-hour retention and at most two recovery attempts per product. Stale aggregated news cannot resume automatic publication. Skipped sources and archived posts retain fingerprints, evidence, errors and history.
- Source candidates that fail writing eligibility enter Archive directly, rather than accumulating in Needs attention. Factual, originality, language, source-age and crisis checks remain required.
- Cleanup protects human approvals/safety permissions, sensitive reviews, active tasks, approved work except definite automatic product-preflight failures, confirmed destinations, ambiguous attempts, Instagram receipts and consumed/unknown reservations. Nothing is hard-deleted or blindly republished.
- Eligible commerce failures reuse current catalog facts, regenerate the design and pass the normal publishing gates. Recovery captions need no inference and omit prices while retaining the updated-price website notice. Missing benefit bullets now trigger the existing catalog-copy fallback before final validation.
- Recovery runs one item per profile check and respects normal calendar demand. Five consecutive preparation failures give that profile a15-minute cooldown. Other profiles and booked publishing continue. Existing fair SQL/Redis turns and single-model inference remain; no additional inference lane was created.
- News writing has a240-second stage ceiling, a180-second review ceiling and a shared540-second repair budget. This addresses the measured150-second failures; it is a ceiling, not a promised latency or improvement to model knowledge. The emergency memory guard remains enabled.

## Operator control API

Authenticated workspace-scoped GET/POST `/api/pages/:id/queue-care` supplies matching attention totals, routine/protected work, bookings, next check and policy. Verified members can run bounded recovery or save validated cleanup limits. Existing automation targets, posting gaps, approval settings and other profiles are preserved. Policy writes and cleanup are audited; existing clients saving routines cannot overwrite this separate policy inadvertently.

The approved CMS remains intact. A proposed compact panel is available at https://p.superdesign.dev/draft/bf61d3ec-2014-44b2-9b5d-ad1849c694fe (version6). Its implementation awaits the requested visual approval. The12ui design service returned `missing_scope`; conversion and its recorded resume also stopped at planner reconciliation. No12ui output or completed frontend alignment is claimed.

## Live application and evidence

A fresh private custom-format database backup preceded SQL023 on verified primary `echolink_live`, port55432. Record-level cleanup backups also remain private. Graceful drains activated the runtime without interrupting active work; PostgreSQL and Ollama stayed running. Health exposes `queueCareVersion:1`.

At the first post-activation checkpoint:

| Profile | Before | Attention after | Routine samples | Protected | Archived |
| --- | ---: | ---: | ---: | ---: | ---: |
| Noble Seek | 258 | 28 | 20 | 8 | 230 |
| Fabrything | 77 | 21 | 20 | 1 | 55 |

NobleSeek retained three sensitive human reviews and five confirmed website reports with social correction work. Fabrything retained its uncertain Facebook receipt. NobleSeek had one booking and Fabrything15 at this checkpoint; those counts change as normal delivery continues. One real commerce recovery subsequently completed with zero caption inference calls and scheduled for12:12Z /18:12 Dhaka. Scheduling is verified; future delivery is not yet claimed. No synthetic content, website article, notification or social post was submitted for QA.

## Changed files and checks

- `platform/server/queue-maintenance.mjs`: policies, protected candidate selection, bounded archive/recovery, cooldown decisions and summaries.
- `platform/sql/023-queue-maintenance.sql`: durable policy and maintenance/approval-history indexes.
- `platform/server/jobs.mjs`: eligibility archival, fair-demand recovery, per-profile failure cooldown, recovery generation and live planning.
- `platform/server/content-bundle.mjs`: checked catalog recovery and bullet-format fallback.
- `platform/server/news-stage-budget.mjs`: finite slow-worker budgets.
- `platform/server/api.mjs`, `platform/server/index.mjs`: tenant-scoped operator API and capability marker.
- `platform/test/queue-maintenance.test.mjs`, `platform/test/news-brief.test.mjs`: receipt/approval isolation, one-at-a-time recovery, factual safeguards and shared deadlines.
- This report, `AGENT_HANDOFF.md` and `PROJECT_MEMORY.json`: runtime, delivery and pending UI handoff.

Verification:290 portable tests passed (four isolated/credentialed checks skipped in that runner);14 disposable PostgreSQL checks passed across all23 migrations; final focused25 checks passed with its optional SQL case skipped (covered separately). Root tests also passed. Syntax and whitespace checks passed. Dashboard code was unchanged; no new visual implementation is represented as tested. Model throughput and daily target attainment remain unmeasured. The150/day news target with a10-minute gap has an upper bound of144/day before any preparation or delivery delays.

Release evidence: source `cbe0bc4` pushed to main; [Actions43680484576](https://github.com/proffesergio/echolink/actions/runs/43680484576) test/deploy succeeded and Vercel2mE1ckQQ5ApQ9F8VJpSDLuci71es succeeded. Public health200 reports queueCareVersion1/publishing enabled. At05:20Z the planner reported both next news slots supplied, while Fabrything’s buffer was healthy. Final source changes were activated through a second graceful drain. The12ui authorization expired; its recorded conversion remains unresolved. The proposed UI has not been implemented.
