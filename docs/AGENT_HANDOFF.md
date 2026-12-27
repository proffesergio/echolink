# EchoLink handoff - 2026-12-18

Read this page first; `PROJECT_MEMORY.json` maps files and relationships.

## Personal content engine & template lock-in fix — December 22 (source ready, activation pending)

- Root causes fixed: automation created evergreen drafts titled with the rule name (`My content routine`, `jobs.mjs` INSERT) and the caption path never overwrote it; the generic renderer defaulted every non-sales card to the beige studio template with a `Message us for details` pill (`creative.mjs`).
- New `platform/server/personal-content.mjs` (personal profiles / `personal_v1` drafts only; NobleSeek/Fabrything paths unchanged): strict structured-JSON contract (`mode` TECH_FIX/FINANCE_LEARNING/COSMOS_MIND/QURAN_SCIENCE/COURSE_LESSON/PROMO, `grounding_status`, `post_title`, `source_url`, `course_meta`, `image_spec`, hook/body_points/takeaway/cta_question/hashtags) with one repair retry on parse or lint failure, then a 422 hold instead of a publishable draft. Generated `post_title` now becomes the draft title and the photocard headline; personal drafts are seeded with an empty title, never the rule name. `source_url` is accepted only from supplied sources/the post itself.
- Sanitizer/lint gate (`public-copy.mjs` + `personal-content.mjs`, also applied in `prepareCaption` for all captions): strips Markdown emphasis (`*nafs*`, `**x**`, `_x_`, backticks, heading markers) while preserving intra-word identifiers; blocks placeholder titles and the sales pill outside PROMO; validates 3–5 clean hashtags; `grounding_status=needs_human_ref` (or unverified Quran/hadith claims) sets `needsHumanReview` + `seo.safety.requiresHuman`, so drafts stay in manual review and never auto-approve. Hashtag *spelling* (e.g. `#Alethics`) cannot be auto-corrected; the prompt requires real clean words and lint checks format only.
- Photocards: personal posts now attempt an AI dark-mode editorial background from `image_spec.visual_concept` and compose `headline_overlay`/subline/footer badge with no CTA pill (PROMO only). If no image model is connected or generation fails, the creative step saves a text-only fallback (`seo.contentEngine.textOnlyFallback`) instead of the beige template, and `workflowPublicationProblem`/`planner` allow approving that caption as a text post. Generic non-personal cards also lost the default sales pill (pill only for explicit CTA or sales goal).
- Course series: opt-in `profile_config.course_series {enabled, subject, lessons_per_week, total_planned_lessons}` (schema added in `profile-config.mjs`). Automation seeds the next lesson number/week from existing drafts (default 90 lessons ≈ 30 weeks at 3/week), passes previous lesson titles to avoid repetition, and stops with a series-complete message at the planned total. CMS draft cards never display placeholder titles (falls back to the caption hook).
- Verification: new `platform/test/personal-content.test.mjs` (10 tests: sanitizer, hashtags, JSON repair, lint blocks, human-ref flags, course sequencing, personal render visibleText, text-only approval). Full unit suite 308 pass / 4 skipped (312), platform build passes, and a local sample render (`platform/.local/verification/personal-card-check.jpg`, private) confirms the dark personal card. No worker restart, no real model call and no publication were performed; run `npm run platform:restart` to activate, then regenerate the affected Hossain Billal draft so it picks up a real `post_title`.
- Not built (follow-up): feed-based discovery/curation for the personal profile. The engine already accepts `post.source_url`/`seo.research.sources` and rule-topic briefs; wiring personal-page RSS collection into automation seeding is the remaining step for goal 1.

## Personal restructure: newsroom discovery, new editorial pillars, live activation — December 22 (active)

- Owner reported drafts still Allah/AI-themed with `My content routine` titles. Audit found the live rule topic (`Tech Learnings`) was a 2,740-char pasted template with literal `{{TOPIC}}`/`{{MODE}}` placeholders and QURAN_SCIENCE-first routing — the model filled it with random faith reflections. Page config itself was already `GENERAL` + `PHOTO_CAPTION` (no grounding pillars). The 15 aggregated feeds live on the NobleSeek News Page.
- **Live config replaced (backed up privately in `.codex/backups/personal-restructure-2026-12-22.json`):** rule topic rewritten to edge-tech/AI-revolution, efficient AI use, computer tips/tricks, gaming/laptops, finance/future-skills and current Tech/IT/AI/Games/Computers news with real context; profile grounding pillars updated to match. No other page/rule settings changed.
- **Newsroom discovery added:** new `discover_personal` task (`jobs.mjs`, registered in handlers/`continuePipeline`/`startsGeneration`/stale-recovery). It reads the workspace newsroom feeds (own page feeds if any, otherwise the news-kind Page’s feeds), clusters/shortlists against the personal profile’s recent posts, keeps only Tech/IT/AI/Games/Computers-relevant stories (`personalNewsRelevance`/`pickPersonalNewsStory` in `personal-content.mjs`: technology category or AI/computer/gaming keywords incl. Bengali terms), reads the full source, holds sensitive sources, and inserts a draft with the source excerpt + research evidence. Generation then writes an original personal analysis (context first, why it matters, practical takeaway) with `grounding_status=verified` tied to the supplied URL. Feed failure/no eligible story falls back to a pillar-based evergreen draft instead of stalling. Course-series profiles bypass discovery (existing seeding).
- **Prompt restructure:** `PERSONAL_TOPIC_PILLARS` overrides older configured pillars in the personal engine; system prompt no longer injects the Islamic-science preset or polymath pillars; religious framing is explicitly off-topic unless the supplied source is explicitly religious (then `needs_human_ref` unless verified). Named-profile default for Hossain Billal is now `GENERAL` with the new pillars (`profile-config.test.mjs` updated).
- **Activation:** full unit suite 311 pass / 4 skipped (315), build passes. Graceful `npm run platform:restart` applied; all seven services healthy at 10:31 Dhaka (tunnel re-registered within a minute). Rule state at restart: enabled, resting until the 15:48 Dhaka refill because the 31-draft backlog is considered healthy — discovery therefore starts on the next needed refill (overnight generation window), while manually regenerating any existing draft uses the new engine immediately (reel drafts are normalized to image by the existing workflow patch). No synthetic generation or publication was submitted for QA. Existing Allah/AI drafts were not edited or deleted; regenerating one re-runs it through the new engine/lint. Frontend `draftTitle` fallback still needs the normal Vercel deploy to appear in the hosted UI.

## Per-post language choice + NobleSeek-style personal news cards — December 22 (active)

- Owner approved an English personal post (`AI on Edge Devices Now`) but Approve & Schedule failed with `Language policy requires meaningful Bengali and English prose in dual bilingual mode.` Root cause: the page is DUAL_BILINGUAL, and `publishGate` (`scheduling.mjs`) recomputes `captionLanguageWarnings` at schedule time and hard-throws regardless of the dialog’s confirm checkbox (generation stored only a confirmable numbers warning — list enumerations `1.`–`5.` counted as unsupported numbers; enumeration stripping added in `generatePersonalContent`).
- **Per-post language:** structured contract now carries `language: bn|en|both` (model chooses per topic; prompt no longer forces Bengali-main for bilingual pages). Normalization infers a coherent single language when `both` was declared but only one language is present; lint warns on declared/actual mismatch. `captionLanguageWarnings(caption,page,{post,contentEngine})` now applies per-post coherence for `personal_v1` drafts (English-only, Bangla-only and mixed all pass when coherent; unrelated scripts/internal markup still block) and is used by generation storage (`jobs.mjs`) and `publishGate` (`scheduling.mjs`). Non-personal dual-bilingual pages (Fabrything) keep the strict rule. The one existing personal_v1 draft had its inferred `language:'en'` recorded (backup in `.codex/backups/personal-language-backfill-2026-12-22.json`); no warning text was stored on it to remove.
- **NobleSeek photocard for personal tech news:** discovery posts (`seo.contentEngine.discovery`) now render through the exact `renderNewsCreative` (studio-v8) path in `creative.mjs` — source photo, highlighted headline from `post_title`, date + category stamp, pill (`Tech Update` / `টেক আপডেট` by language, never a link-comment invitation), accent footer band with no website domain (personal profile has no website/Instagram destinations; manual handoff only). Card category/date language follows the post’s declared language. Discovery posts skip the AI-background attempt (article photo is the visual); any render failure falls back to the text-only caption. Non-discovery personal posts keep the personal-v1 dark card, and TEXT-workflow personal posts remain text-only in the chosen language.
- **Activation:** 313 unit tests pass / 4 skipped (317), build passes, sample renders verified locally (`platform/.local/verification/personal-news-card-check.jpg`). Graceful restart applied; all seven services healthy at 11:03 Dhaka (tunnel took ~2 minutes to re-register). No synthetic generation/publication submitted. The `AI on Edge Devices Now` draft is text-only (no image model connected, evergreen source) and can now be approved/scheduled; its remaining stored numbers warning is confirmable in the dialog.

## Scheduled-status classification fix + manual Tech news trigger — December 22 (active)

- Owner approved+scheduled `AI on Edge Devices Now`; it booked correctly (Scheduled today = 1, countdown running) but appeared under Needs Attention and missing from the Scheduled tab. Cause: `creator.classify_content` (SQL017) checked holds/warnings **before** the scheduled branch, so any booked post with a human-confirmed warning classified as `NEED_ATTENTION` forever; the Scheduled tab filters on persisted `content_status='SCHEDULED'`.
- **Fix:** new precedence in SQL + JS mirror — published → failed → unknown/ready_manual (transport uncertainty) → scheduled/publishing → human-approved current version (`approved_version=version`) → holds → preparing → review → approved. `ATTENTION_FILTER_SQL` also excludes scheduled/publishing/published and human-approved current versions, so Needs Attention is the approval/hold queue only. Migration `024-scheduled-content-status.sql` applied to live `echolink_live` after a private backup (`.codex/backups/echolink-primary-2026-12-22T06-34-52-334Z.dump`); the post verified as `status=scheduled, content_status=SCHEDULED`.
- **Manual trigger:** new page action `generate-personal` (`api.mjs`) for personal profiles — enqueues `discover_personal` urgently (bypasses generation window/resting buffer, still requires plan capacity; refuses when generation is already queued), with `manual:true` pipeline so a disabled routine cannot strand the draft. Course-series profiles instead request the next routine lesson. Dashboard buttons added in Creative studio toolbar and Overview next-step (`Generate a Tech news post`, personal profiles only). Nothing auto-publishes; drafts land in Content for review.
- **Activation:** 313 unit tests pass / 4 skipped, build passes, graceful restart applied, all seven services healthy at 12:46 Dhaka. No manual generation was submitted for QA (button verified by build/unit logic only).

## Personal-profile automatic publish attempt + ready_manual classification — December 22 (active)

- Owner reported the approved/scheduled post never published: Prepare handoff showed a generic error, then the post sat in Ready to share (`ready_manual`, badge NEED_ATTENTION). Live audit: `manual_handoff` tasks had actually succeeded repeatedly (08:16–08:29Z) and set `ready_manual`; the first immediate-publish press created a fallback future slot (10:48Z, canceled by the retry), consistent with a client/tunnel timeout under lock contention rather than a worker failure. The profile has **no Facebook connection at all** (`facebook_connection_id`/`fb_page_id` empty, page not verified).
- **Meta constraint (verified in code):** `assertPageConnector` forbids Page-token publishing for personal profiles and the Graph API offers third-party apps no general personal-profile posting endpoint. True unattended posting to a personal profile is therefore not available through the official API; claiming otherwise would be false.
- **What changed:** `manualHandoff` now first tries a real automatic publication **only** when (a) a Facebook connection is configured on the profile and its identity matches `fb_page_id`, and (b) `canAutoPublishPersonalPost` passes — approved current version, no safety/`needs_human_ref` hold, no lint errors, substantive caption. Success marks the post published with the remote id; any rejection is audited (`post.auto_publish_attempt_failed` + `seo.autoPublishAttempt`) and falls back to the ready-to-share handoff — never a silent failure or lost post. Ready handoffs now also fire the approval notification (`force:true`) where configured. `continuePipeline` short-circuits auto-published handoffs.
- **Classification:** migration `025-ready-manual-content-status.sql` (applied after private backup `.codex/backups/echolink-primary-2026-12-22T08-31-35-204Z.dump`) classifies `ready_manual` as SCHEDULED (JS mirror + attention-filter guard updated), so ready posts leave Needs Attention while staying in Ready to share. The edge-AI post verified as `ready_manual/SCHEDULED`.
- **Activation:** 314 unit tests pass / 4 skipped (318), build passes, graceful restart applied, all seven services healthy at 14:35 Dhaka. No automatic publish was attempted against Meta for QA (no eligible connection exists); the current post remains ready for the owner to paste + Confirm manual publication.

## Personal prompt context-budget fix (manual trigger overflow) — December 22 (active, live-verified)

- Owner accepted manual posting + dashboard confirmation. First manual `discover_personal` run sourced a story correctly but `generate` failed instantly: `The local input needs 5567 tokens but this model connection allows 4096`. Cause: the personal prompt carried all modes’ full guidance plus up to 4 sources × 1400 chars plus a 2400-char brief, on top of the system prompt, against a 4096-token connection with an 1800-token output allowance.
- **Fix (`personal-content.mjs`):** mode guidance is now selected (course-only, or TECH_FIX + one-line others when sources exist); `generatePersonalContent` caps output at 1000 tokens and picks the largest prompt level whose estimated tokens (`estimateTokens`, chars/1.6 vs bytes/3) fit `contextTokens − outputCap − 256`, progressively trimming source count/excerpt/topic and finally switching to compact-static instruction text. Repair retries now also truncate prior output to 900 chars so they cannot re-overflow. `discoverPersonal` stores shorter briefs (1200 chars) and excerpts (3500).
- **Live verification:** after restart, the failed discovery draft (Bengali cyber-attack story) was re-queued once via the manual pipeline; generation succeeded (Bengali `TECH_FIX` post, NobleSeek card creative succeeded, status `review` awaiting owner approval with the usual source-check hold note). No publication was submitted.
- **Activation:** 315 unit tests pass / 4 skipped (319), builds pass, graceful restart applied and healthy.

## Three-system remediation: personal prose+card, Fabrything showcase drain, tech-only blog — December 24 (active)

- **Personal:** newest Dec 24 posts were already prose but still text-only (no image model → early text fallback) and older posts kept numbered scaffolding. Fixes: lint now blocks numbered-list scaffolding sentences (repair retry rewrites them) and assembly strips enumerator lead-ins (`Firstly,`/`1.`…); non-discovery personal creative no longer returns text-only when no AI background exists — it renders the designed personal-v1 dark card (text fallback only if rendering itself fails). Selection UI: bulk bar is now always visible on personal Content views with **Select all ready**, grid cards gained checkboxes, row layout CSS added. Live-verified: newest review post now has a `personal-v1` asset (`textOnlyFallback=false`). The empty overnight discovery draft remains for regeneration.
- **Fabrything Page:** 32 scheduled posts (Dec 19) never published because publish preflight found their products **absent from the live catalog** — the Dec 20 store-DB rotation left December products only in the snapshot, and their live product pages 404 (verified). Preflight looped `product_refresh_wait` every 15 min forever. Fixes: bounded absence in `product-preflight.mjs` (4 checks → `product_absent_expired` 409, post fails cleanly with reservation released; counter cleared on found). Per owner override (FB/IG creatives are showcase), the 32 were restored as `showcaseOnly` scheduled posts (preflight bypass for explicitly flagged posts, stale `unknown` reservations released only when no uncertain publish attempt exists) re-booked at the 20-min page gap; first post verified published, remaining 31 draining through the normal publish lane. Fresh generation from the current catalog is active (review queue growing again).
- **Fabrything Blog:** research succeeded every ~30 min but produced nothing — the 4 fixed LE-Audio topics were exhausted/held and relevance was hard-coded to audio titles/products. Generalized `journal-research.mjs`: tech title signals (laptops/monitors/keyboards/printers/networking/gadgets/AI/chips…), catalog candidates restricted to technological categories (non-tech categories excluded by name), feed topics gain a same-feed related second source. Live config updated (backed up in `.codex/backups/blog-journal-2026-12-24.json`): categorySlugs = phones/computers/gadgets + all tech descendants (19), feedUrls += The Verge + Ars Technica, trustedHosts += both. Bridge probe verified healthy; connection row was `saved` (not `connected`), which blocked scheduling — marked connected after the verified probe. Live-verified: new feed draft created and generated, scheduled with publish task queued; a further draft is already generating. Held Auracast/Dec 9 drafts remain in review on their editorial checks.
- **Activation:** 318 unit tests pass / 4 skipped (322), builds pass, graceful restart applied and healthy. Nothing was published to Facebook/Instagram by QA actions beyond the restored Fabrything showcase queue draining through the normal scheduler.

## Refresh-free copy/download + slimmer dashboard state — December 27 (active)

- Owner reported Copy caption / Download image reloading the whole Content list and stalling for minutes. Cause: both actions were wrapped in `run()`, which refetches the entire `/api/state` payload (300 posts/tasks plus ~20 aggregate queries) and refreshes the content window after every click.
- **Fix:** new refresh-free helpers in `app.jsx` — `copyCaption` (direct clipboard write + notice only), `downloadPostImage` (direct blob download + notice only), and `copyPostImage` (fetch asset → canvas PNG → `ClipboardItem`, with download fallback message). All Copy/Download buttons in post details (prepared-image block, ready-to-share block, personal Mark-as-published block) now use them; no state refetch on copy/download. Media library download was already a plain anchor.
- **State payload:** `/api/state` window for `posts`/`tasks` reduced 300→120 rows (other tables unchanged). Content views use the paginated content API; overview/media/studio only need recent rows, and counts come from dedicated aggregate queries.
- **Activation:** 325 unit tests pass / 4 skipped (329), builds pass, graceful restart applied, all seven services healthy at 15:49 Dhaka.

## Branded-design fixes: discovery marker loss, AVIF photos, redesign guard, image download — December 22 (active)

- Owner reported Branded design `failed` (`Move the post to draft first.`) on a personal tech-news draft, no download/copy option for the image, and noted caption spelling can be corrected manually after pasting (accepted; dashboard Edit also works pre-post).
- **Root causes (live audit of the draft):** (1) generation overwrote `seo.contentEngine`, dropping the `discovery` marker, so creative took the non-discovery personal branch and soft-failed to text-only (`No image model is connected`) — asset null despite “succeeded” creative tasks; (2) the source photo was `.avif` (`media.prothomalo.com/.../Finance-minister.avif`), rejected by `rasterImage` (PNG/JPEG/WebP/GIF only); (3) pressing Design on a scheduled/ready post hit the creative guard and recorded a failed stage.
- **Fixes:** generation now merges prior `contentEngine` fields (`{...post.seo.contentEngine, ...generated.contentEngine}`) so `discovery` survives; `rasterImage` accepts AVIF (`ftyp` avif/avis/mif1/mif2/msf1) which sharp decodes; `creative()` now redesigns scheduled/ready_manual posts in place (cancels queued publish/handoff tasks, releases the booking, resets to draft, then designs — mirroring the page redesign action) instead of failing; successful personal renders clear `textOnlyFallback`. Existing discovery drafts missing the marker were backfilled from `seo.research` (one draft; it transpired the owner had already manually published it, so its design retry correctly hits the published guard).
- **Download/copy UI:** post details now always show the prepared image with Download image + Copy caption actions when an asset exists (previously download only appeared in `ready_manual`); Media library cards gain a Download link.
- **Activation:** 316 unit tests pass / 4 skipped (320), builds pass, graceful restart applied, all seven services healthy at 16:09 Dhaka. No new design was forced on the already-published draft.

## Simplified personal factory: prose posts, bulk manual publish, no handoff — December 23 (active)

- Owner accepted manual posting for personal profiles and asked to remove the Prepare-handoff/approve/schedule stopping points: content should wait in Content, be copied/downloaded, then bulk-marked published manually. Also: no numbered lists (meaningful prose), trend-led category planning (AI/agentic coding, AI harness/emerging tools, modern tech, problem solving, entrepreneurship, daily life hacks, tips/tricks, finance), relevant-tech-only news selection with reasoning, and no `Tech Update` pill on personal photocards.
- **Flow:** `continuePipeline` now short-circuits personal profiles after generate/creative — no calendar booking, no `manual_handoff` task, `planned_at/scheduled_at` cleared; posts stay `review` in Content until the owner copies/downloads and confirms. New endpoint `POST /api/posts/bulk-manual-published` (personal profiles only, caption required, optional single FB URL) marks one or many posts published + consumes reservations + audits. UI: list-view checkboxes on personal rows, a bulk bar (`Mark selected as manually published`), and personal post details now show Copy caption + Mark as published instead of Approve/Save draft/Schedule/Prepare handoff. Legacy scheduled/ready posts keep working (confirm-manual URL path and guarded auto-attempt remain).
- **Writing:** `assembleCaption` joins body points into flowing paragraphs (never numbered/bulleted; leading enumerations stripped, trailing JSON fragments like `"}}` cleaned in `oneLine`, JSON-leak lint added). Prompt requires editor-style trend planning, forbids list scaffolding, and receives recent post titles to avoid repeating angles. Pillars/guidance updated to the owner’s categories (also applied live: rule topic rewritten, grounding pillars updated, backed up in `.codex/backups/personal-topic-2026-12-23.json`).
- **Photocard:** personal NobleSeek-style cards no longer draw the pill (no `Tech Update`/link text at all); headline/date/category/source-photo/footer band unchanged.
- **Relevance tightening (live-verified flaw):** the first live manual run selected a politics/education story whose body contained প্রযুক্তি only inside a university name. `personalNewsRelevance` now requires a strong tech signal in the **title**, or a technology-classified story with body tech keywords; sports/politics/entertainment are excluded without a title hit.
- **Activation:** 316 unit tests pass / 4 skipped (320), builds pass, graceful restart applied, all seven services healthy at 16:49 Dhaka. One live manual generation was run for verification: it produced a prose draft with a studio-v8 asset and no booking (the off-topic test draft remains in Content for the owner to archive; the relevance fix above prevents recurrence). Nothing was published automatically.

## Bulk manual-publish 400 fix, reduced personal tabs, photocard text/context — December 24 (active)

- `POST /api/posts/bulk-manual-published` returned 400 for every valid request: the UPDATE referenced `$4` while binding 3 parameters (`COALESCE($4,manual_url)` with `[w,id,url]`), so Postgres rejected it. Fixed to `$3`. Verified live through the real API handler with an owner stub verifier: valid shape reaches the DB lookup (404 for unknown id), invalid shape still 400s — no post was mutated by the probe.
- **Tabs reduced on personal profiles:** Content tabs are now All / Ready to post / Published / Archive / Trash (no Drafts/Preparing/Needs approval/Scheduled/Needs attention/Ready to share). New server semantic `ready` (`content-list.mjs`): review/approved/scheduled/ready_manual posts with captions plus captioned drafts, scoped to facebook_profile pages — so ready posts with confirmable warnings are visible instead of hidden by the approval filter. Bulk bar is persistent on personal Content views with **Select all ready** and **Delete selected** (sequential per-post delete), grid cards gained checkboxes, and row selection CSS was added.
- **Photocard:** footer badge text (`Hossain Billal • CSE & Tech`) removed entirely from personal cards; top-left `Hossain Billal` name is now muted (#8fa3ab) on both the personal-v1 card and the NobleSeek-style news card. Without an AI background, the personal card now draws a context motif from the visual concept/headline keywords (code terminal, finance bars, space orbit, or calm circles) instead of a generic blob. `DEFAULT_FOOTER_BADGE` is now just `Hossain Billal` for new generations.
- Also caught by the new test run: `personalEngine` TDZ in `news-design.mjs` (used in the logo block before its declaration) — moved to the top of the renderer.
- **Activation:** 318 unit tests pass / 4 skipped (322), builds pass, graceful restart applied, all seven services healthy at 13:50 Dhaka.

## Bulk client payload fix, tiny-point generation fix, Islamic photocard — December 24 (active)

- Owner still hit 400 on bulk manual publish and a generation failure (`caption.body_points.5 Too small: expected string to have >=2 characters` after the repair pass). Root causes: (1) the client sent the fetch-options object as the JSON body (`{method,body:{ids}}` instead of `{ids}`), so `ids` was undefined — the earlier live probe had used the correct shape and missed this; (2) a 1-character body point from the model failed Zod `min(2)` on both attempts. Fixes: client sends `{ids}` directly (bulk bar + single mark), and `parsePersonalContent` pre-cleans body_points (drops <2-char fragments) before schema validation.
- **Tabs:** personal Content tabs reduced to All / Ready to post / Published / Archive / Trash with a new server `ready` semantic (review/approved/scheduled/ready_manual + captioned drafts, facebook_profile-scoped) so ready posts with confirmable warnings are visible; bulk bar is persistent with Select-all-ready + Delete selected; grid cards gained checkboxes.
- **Photocard text/background:** footer badge (`Hossain Billal • CSE & Tech`) removed from personal cards; top-left name muted (#8fa3ab) on both personal-v1 and NobleSeek-style cards; `DEFAULT_FOOTER_BADGE` is now just `Hossain Billal`. Without an AI background the personal card draws a context motif (code terminal / finance bars / space orbit / calm circles) from visual-concept + headline keywords.
- **Islamic posts:** new `personal-islamic-v1` light card for `QURAN_SCIENCE` following the owner reference: off-white grid paper, red quote mark, large dark quote headline, rule + exact reference line (`image_spec.reference_overlay`, populated only from supplied verified references), monochrome bottom photo with top fade (or abstract arches), muted name bottom-right. Background prompt for Islamic mode is monochrome photographic with calm upper copy space. Also fixed a `personalEngine` TDZ in `news-design.mjs` exposed by the new tests (declaration moved to the top of the renderer).
- **Live verification:** bulk endpoint exercised through the real `api()` handler on a real review post — returned published=1 with `status=published/content_status=PUBLISHED`, then reverted to review; Islamic sample rendered and visually checked against the reference (private render in `platform/.local/verification/personal-islamic-check.jpg`).
- **Activation:** 320 unit tests pass / 4 skipped (324), builds pass, graceful restart applied, all seven services healthy at 15:30 Dhaka.

## Deterministic personal category rotation + cover photocards — December 26 (active)

- Owner reported every personal post was still “AI Agents” with weak photocards, asking for varied categories (AI/agentic coding, AI harness/emerging tools, modern tech, problem solving, entrepreneurship, daily life hacks, tips/tricks, finance, future skills, Islamic posts) and custom cards like the Elon/SpaceX reference (full-bleed artwork + source card + highlighted headline).
- **Rotation in code, not model choice:** `PERSONAL_CATEGORIES` (10 slugs) + `planPersonalCategory` (least-used/least-recent wins, ai-agents ordered near-last) + `personalCategoryForArticle` (specificity-ordered detection: islamic > ai-agents > finance > entrepreneurship > problem-solving > tips > life-hacks > modern-tech > ai-tools > future-skills). Discovery prefers the planned category’s stories, falls back to any relevant tech story (labelled by matched category); evergreen fallback and manual generations get the planned category from recent-post history. Islamic assignments carry a supplied verified reference from a small built-in bank (Ash-Sharh 94:6, Al-Baqarah 2:286, Az-Zumar 39:53, At-Talaq 65:3, Al-Imran 3:139, Bukhari 1) rotated by prior Islamic count, forced `verified` + `reference_overlay` only for the supplied entry. If the model drifts from its assignment, the stored category follows the actual content with a drift warning (live sample: modern-tech assignment produced an agent-debugging draft — now labelled ai-agents truthfully).
- **Photocards:** discovery posts now use `personal-cover-v1` in the NobleSeek renderer — full-bleed source photo, gradient, muted name top-left, date/category top-right, a truthful white source card (actual source title + host, never a fabricated tweet/post), highlighted headline bottom-left, thin accent footer, no pill. Live sample rendered and visually checked. True generated portrait artwork (faces/logos/flags as in the reference) requires a connected image model on the profile and is never fabricated from stock faces or logos.
- **Output-limit resilience:** personal output cap raised 1000→1200 and an output-limit error now retries once at a smaller prompt level instead of failing the draft (the Dec 24 modern-tech draft that first hit this was retried live and completed with a personal-v1 asset).
- **UI:** category label now appears on content rows/cards (`seo.contentEngine.category/plannedCategory`).
- **Activation:** 324 unit tests pass / 4 skipped (328), builds pass, graceful restart applied, all seven services healthy at 13:21 Dhaka. One live manual generation verified end-to-end (planned modern-tech, generated + card asset, in review).

## Dec 27 remediation: Fabrything reuse rotation, blog single-source fallback, personal drift enforcement — December 27 (active)

- Owner reported Fabrything Page + Blog generating/publishing nothing and personal posts still all AI Agents. Live audit (worker healthy throughout): **Fabrything** — all 1,810 catalog products in EchoLink already had posts (imports returning 0 unseen), so generation stopped Dec 25 after the showcase drain; **Blog** — research tasks failing every ~30 min on “at least two attributable source pages” for new feed topics; **Personal** — planned categories rotated (modern-tech/life-hacks/…) but the model drifted to agent topics and discovery fallback overrode the plan with the newest AI story.
- **Fabrything reuse:** when no unseen catalog candidates remain, the tick now falls back to the longest-not-posted available product (`catalogReuse` flagged, excluded if posted in last 14 days or already reused once), then normal generate→creative→schedule→publish. Verified live: tick produced generate/creative tasks after restart; showcase drain had already published 40 posts Dec 24–25.
- **Blog single-source fallback (owner instruction):** `prepareJournalResearch` now tries multiple candidates (fixed topics, then up to 4 relevant entries per feed with per-feed error isolation), prefers ≥2 readable sources, and falls back to 1 readable source (up to 8 passages) instead of failing; downstream source-relative journal review still gates publication. Live-verified: manual research created a new draft that generated, scheduled, and queued for website publication.
- **Personal:** discovery now only uses stories matching the planned category (otherwise evergreen in the planned category — no newest-AI-story override); each category carries a concrete angle sentence in the prompt; intra-draft drift is a lint **error** on the first attempt (repair rewrite) and only a relabel warning on the second. Live-verified: planned `life-hacks` draft generated as “Record Your Phone Screen Easily” with a personal-v1 asset, no numbering.
- **Activation:** 325 unit tests pass / 4 skipped (329), builds pass, graceful restart applied and healthy. Nothing was published by QA actions beyond the normal scheduler/writers already flowing.

## Newsroom throughput fix, connector rotation, personal TEXT profile — December 21 (live)

- **Timeout root cause:** the inference gate (`inference-resources.mjs`) force-unloaded every other model before *every* call (`releaseExcept`), so writer↔reviewer alternation paid a cold multi-GB reload + full ~4.2 GiB admission check at each handoff — routinely landing in the 5-minute memory-wait loop (screenshot: “4.2 GiB available; 4.2 GiB needed”). Fix: no pre-run release (admission-failure retry still releases on demand; emergency abort monitor unchanged), idle retention 30s→300s (`PLATFORM_INFERENCE_IDLE_SECONDS` still overridable). Both pipeline models now stay resident; resident admission charges only the 768 MiB reserve.
- **Writer grammar removed:** `briefWriterSchema` no longer sends the Bengali regex word-pattern grammar (expensive constrained decoding on CPU). Plain `{text}` schema; script/number/originality safety remains in `briefQuality` + independent review (unchanged). Budgets: writer 330s / reviewer 240s / shared total 720s (reviewer measured 226s once; writer still exceeded 240s under daytime RAM/CPU contention on Dec 21). Prompt-processing batch raised 128→512 (`windows_quality`) after metrics showed reviewer time is prefill-bound (3,407 input tokens / 113s), and brief writer output cap lowered 1400→1000 tokens (successful calls use ~339). Unit suite: 294 pass / 4 skipped after updating tests that encoded the old release/grammar/budget/3-tag contracts. Caption hashtags stay exactly 3 (validator requires it) but page + story-beat tags now outrank generic fillers (`newsSocialCaption`). Journal source reads are now per-source tolerant (≥2 attributable successes still required) — one slow/blocked official page no longer kills the guide. First post-fix NobleSeek cycle completed generation within budget (held only for a numbers correction); blog and personal cycles succeeded the same morning. Daytime throughput still depends on free RAM/CPU on this PC (Illustrator/Edge open ⇒ writer/reviewer slow, admission waits); nights are the fast lane, and the dashboard inference-host switch to a second PC remains the structural escape.
- **Connector rotation (cross-repo):** fabrythingweb’s database moved again on Dec 20 (new free project `fabrything-prod`, host `ep-mute-river-biag48bp-pooler…c-5…`). EchoLink’s `nobleseek_db` + `fabrything_db` secrets and `PLATFORM_NOBLESEEK_DB_HOST` were rotated to it (decrypt→swap→re-encrypt, workspace-scoped); `scripts/check-newsroom-ready.mjs` verifies both destinations OK. This was why blog `research_journal` tasks failed every ~30 min at the catalog-check phase since Dec 20 morning. Graceful restart applied code+env; all services healthy after restart. Note: Dec 1–19 fabrythingweb articles exist only in the retired backup DB — they merge on its 2027-01-01 quota reset (see fabrythingweb runbook); EchoLink articles written meanwhile continue the new DB’s sequence and must be remapped at merge.
- **Personal profile (Hossain Billal):** `content_workflow=TEXT` set and its routine **enabled** (was disabled since Nov 13). It generates text-only posts from its rule topic (tech/AI + Islamic/science niche); `require_review` remains **true**, so posts still need your approval before publishing — flip that Page setting off only if you want fully automatic personal posting. News-kit categories (`newsCategories`) are for news-aggregation profiles and remain empty here by design.
- **Instagram (NobleSeek): still blocked Meta-side.** No `social_destinations` row exists for NobleSeek (only Fabrything’s, which works: 1,177 IG successes). Fresh discovery attempt Dec 21 still returns **Meta error 10**: link a professional Instagram account to the NobleSeek Facebook Page in Meta Business Suite, then reauthorize the Page connection granting `instagram_basic` + `instagram_content_publish`, then Page connections → Connect Instagram (existing action). Code path (`discoverInstagram` → destination → `queueInstagramDelivery` after confirmed FB post) is ready and unchanged.
- Fair-lane note: preparation remains one inference at a time across profiles; commerce/news/blog/personal take least-recently-served turns. Throughput now depends on per-call speed (grammar/release fixes) rather than timeouts; watch the first post-restart NobleSeek/blog cycles in Live workflow before claiming a daily rate.
- **Follow-up same day — single-source briefs, heartbeat logging, fast lane, GPU verdict:** brief mode now reads ONE source per story (`collectReportEvidence` singleSource for brief pages; `prepareBriefEvidence` primary-only): publish that story, then the next source — cross-source conflict scope removed from briefs (static factual/originality + independent review unchanged). Writer prompt hard-bounds length (≤140 words) with an 850-token cap (successful calls measured ~339 tokens) and a one-shot **fast-lane retry** (≤100 words / 650 tokens) after a writer timeout instead of failing the story. Long writer/reviewer calls now emit 15s heartbeat progress events (`elapsed/budget` in the phase text via `jobs.mjs` onProgress) — the flat 65% checkpoint no longer looks frozen; writers that still exhaust budget surface as held sources and the queue moves on. **GPU:** this host’s GT 730 has 2 GiB VRAM (347 MiB display-used) on a 2020 driver — 4B weights alone are 2.5–3.3 GB and Ollama CUDA needs a newer compute capability, so `gpuLayers: 0` (CPU, 4 threads) is correct here; maximum GPU use requires the dashboard’s remote-host switch to a stronger machine (`larger_host` profile). **Personal profile:** workflow changed TEXT→**PHOTO_CAPTION** (photocard generated from the prepared text/article, then waits in dashboard review — `require_review` still true = manual publish only); content remains the rule-topic niche (tech/AI + Islamic/science), original posts only. **Blog:** dashboard selection is Gadgets → Personal audio; all configured topics are LE-Audio (audio-relevant by design), pool-covered rest is correct — new guides come from the Bluetooth SIG feed topics as they appear.

## Inference-host switch, worker restart and route registry recovery — December 18 (live)

- Owner can now switch the worker between a local Ollama host and a second inference PC from the owner dashboard while publishing continues. `platform/server/inference-resources.mjs` separates remote host capacity/profile settings from the local worker emergency guard (`guardProfile`: a remote profile controls remote model/context/threads/timeout, while the local worker keeps its own reserve/abort guard; remote model bytes are not charged to local worker RAM). Host switching takes a `switching` lock before DB/gate checks, waits for active preparation kinds (`inferenceSwitchKinds`, including `test_connection`) and releases idle old-host models after save. `platform/server/inference-host.mjs` validates local/loopback-remote hosts, and `platform/server/api.mjs` adds owner-only `GET /api/owner/inference/status` plus guarded `PUT /api/owner/inference`. `platform/client/inference-host.jsx` shows guard/active/preparing state, requires a successful test with an installed model before save, and refreshes status. Saved host remains local `http://127.0.0.1:11434`, profile `windows_quality`, `remote:false`. Focused inference tests 24/24 pass; no synthetic inference/publication QA submitted.
- Fixed the lingering restart failure that left the Dec 2 worker (PID 20060) serving 8790 while a new worker hit `EADDRINUSE`: Windows WMI exposed empty command lines for the old node processes, so the old launcher missed them. `scripts/start-platform.ps1` now finds node listeners on 8788/8790 and their supervisor via pidfile/process tree even with empty command lines; `npm run platform:restart` still drains active work/preserves delivery receipts first. Post-restart snapshot: one supervisor PID 6852, bridge PID 7828 on 8788, worker PID 16556 on 8790, cloudflared PID 35488; all seven checks healthy; `/api/health`, `/api/public`, `/` return 200; worker stderr last written 15:41 local and no new `EADDRINUSE` after the new listener started.
- Vercel's worker origin registry read was silently falling back to stale `WORKER_ORIGIN` because `creator.worker_routes` has forced RLS and the proxy registry query lacked the operator context. `deploy/vercel/lib/worker-route.mjs` now reads inside a transaction after `set_config('creator.super_admin','true',true)` (matching `scripts/worker-route.mjs`), for both the pg and Neon HTTP paths. Verified locally with the old fallback that `workerOrigin` resolves current tunnel `shorts-counsel-cooked-lean.trycloudflare.com`; `scripts/configure-vercel.mjs` updated Vercel production `WORKER_ORIGIN` to the current tunnel URL (production env values remain encrypted; no secrets printed).
- Production deployment `dpl_3j4eNUwetD3CL8SinFmw5ySKkxa2` is READY at https://echolink-83yb3e0r3-omniteam1.vercel.app and aliased to https://echolinkbd.vercel.app (previous frontend deployment `dpl_5sdfgzjYp3XEMJNRyZQuSjYkJzzA`). Live entry `/assets/index-CSwOo4EG.js`; app chunk `/assets/app-DABEsulg.js` contains `/api/owner/inference/status` and guard UI; owner status without auth returns 401. Vercel health/public/root return 200. No synthetic news, website write or social post was submitted.
- Verification: `npm run test:unit --prefix platform` 294 pass / 4 skipped (298 tests); focused inference 24/24; root `node --test test/platform-proxy.test.mjs` 2/2; platform/root builds passed earlier in the task and the final Vercel remote build succeeded. No git commit/push; working tree changes remain uncommitted (`platform/client/inference-host.jsx`, `platform/server/api.mjs`, `platform/server/inference-host.mjs`, `platform/server/inference-resources.mjs`, `platform/server/jobs.mjs`, `platform/test/inference-host-state.test.mjs`, `platform/test/inference-resources.test.mjs`, `scripts/start-platform.ps1`, `deploy/vercel/lib/worker-route.mjs`, `deploy/vercel/public/demo/index.html`, docs).
## Desktop inference host applied — December 8 (worker activation still pending)

- Applied on this desktop (`DESKTOP-0C9K3S9`, Ryzen 5 3600X / 15.9 GiB / RX 5500 XT): `OLLAMA_HOST=0.0.0.0:11434` plus one-model policy (`OLLAMA_NUM_PARALLEL=1`, `MAX_LOADED_MODELS=1`, `MAX_QUEUE=4`, `CONTEXT_LENGTH=4096`, `KEEP_ALIVE=30s`, `NO_CLOUD=1`). Ollama restarted; it now listens on all interfaces and `/api/tags` answers on `127.0.0.1` and `192.168.102.174`.
- Present models: `gemma2:2b`, `gemma3:4b-it-q4_K_M`, `qwen3:4b-instruct-2507-q4_K_M`, `qwen3:8b`, `echotent:qwen3-4b`, `echotent:qwen3-8b`, `echotent:phi3-3.8b`, `phi3:3.8b`, `gemma4:e4b`. Every model the runbook routes is installed.
- Real bounded LAN test: `echotent:qwen3-4b`, 205 prompt / 3 output tokens, 6.0 s, `ollama ps` showed `100% GPU`, 2.6 GB, 512 context. This was a host check only; no news, website or social publication was submitted.
- Current DHCP lease is `192.168.102.174` (the earlier runbook used `.191`). The updated runbook uses `.174` and adds `scripts/allow-inference-lan.ps1`, an idempotent elevated firewall helper. The inbound rule still needs one UAC approval; Windows Wi-Fi is on the **Public** profile, so the worker cannot connect until it exists.
- Focused Desktop-copy checks: 32/32 inference/security tests pass. The branch still needs its code on the worker PC, a graceful worker restart, and the Vercel frontend for the Owner → Inference fallback fields. No worker restart, host switch or production deployment has been performed.
- Important limit: the persistent worker, database (local PostgreSQL on 55432) and publisher still live on the old PC. With the old PC off, nothing runs even though this desktop is a ready inference host. "Both PCs run the full stack" would require moving the writable database and prepared assets to shared storage plus worker/tunnel route failover; two independent databases must not publish to the same Pages.
## Primary inference host with fallback — December 2 (source ready, activation pending)

- Added optional primary→fallback inference hosting. The worker can point at the Ryzen desktop (`windows_amd8gb`, Vulkan, 7 GB cap, context ceiling 8192) and keep its own loopback Ollama as fallback (`windows_quality`, `echotent:qwen3-4b`). Worker, database, bridge and publisher stay on the old PC.
- Failover is limited to a refused/reset primary connection. A reachable host that rejects a model or exceeds its generation budget stays on that host and remains queued, so a long generation is never duplicated on the fallback. Each host resolves its own safety profile; the fallback never inherits the primary's model cap or thread count. Existing factual, crisis, originality, tenant-isolation, single-inference and memory guards are unchanged.
- `platform/server/inference-host.mjs` validates/orders hosts and probes both; `providers.mjs` runs the ordered host loop; `inference-resources.mjs` adds `windows_amd8gb` and per-host settings; the Owner console exposes fallback origin/profile/model. New tests cover ordering, per-host caps, offline 502 failover and 504 no-failover.
- Added five niche presets (`news_business`, `blog_explainer`, `creator_brand`, `quotes_original`, `education_lesson`) for 14 total, covering every Page kind; the preset picker now groups dynamically.
- Checks: 63 root tests, 42 focused inference/security tests and both builds pass. Full platform suite still needs local PostgreSQL on 55432. No worker restart, host switch or synthetic publication has been performed; activation steps and rollback are in `docs/INFERENCE_PRIMARY_FAILOVER.md`.
- Measured on the Ryzen host (Ollama 0.40.19, Vulkan, RX 5500 XT 8 GB): `qwen3:8b` Q4_K_M loads fully in VRAM at 5.50 GB/4,096 context and 6.11 GB/8,192 context, about 31 tok/s. `echotent:qwen3-8b` is created and identical. The desktop still listens on `127.0.0.1:11434`; it needs `OLLAMA_HOST=0.0.0.0:11434`, a restart and a scoped firewall rule before the worker can reach it. Manual cutover checklist: `docs/PRIMARY_INFERENCE_ACTIVATION_TASKS.md`.


## NobleSeek update — December 2 (release verification pending)

- Local source now removes the current brief writer's artificial 80–500-word acceptance band. A report may be concise when the evidence supports it; independent whole-report review, evidence/context completeness, attribution, chronology, originality, source freshness, tenant isolation, memory admission and delivery-receipt protections remain mandatory. Automatic research remains latest-first and reads at most two source articles per report.
- The sibling NobleSeek detail page now fetches real latest news for its sidebar (instead of passing an empty list), adds a compact related-news rail, and adds a configuration-driven 160×600 sidebar placement that stays absent without configured inventory. Focused frontend/newsroom/scheduling/Instagram tests pass; both production builds passed (the storefront package script's POSIX `CI=false` assignment needed a Windows-compatible direct build invocation).
- Instagram delivery code already supports NobleSeek image sharing only after confirmed Facebook delivery. Read-only discovery of the newly connected professional account currently fails with Meta Graph API error 10, so no Instagram destination was enabled and no delivery was queued. Reauthorize the saved Page connection with the necessary Page and Instagram access, then reconnect through the existing Page Instagram action. See `docs/NOBLESEEK_LIVE_UPDATE_2026-12-02.md`.

## News database cutover recovery - December 1 (runtime active)

- The owner replaced the fabrythingweb Neon project on November 30 after the previous free quota ran out. The website and Vercel API moved to `ep-bold-unit-bibsqi3j-pooler.c-5.ap-southeast-1.aws.neon.tech`; EchoLink's NobleSeek and Fabrything DB connectors still pointed at the retired `ep-nameless-butterfly-azhs11vm-pooler.c-3.ap-southeast-1.aws.neon.tech`. Articles written after the 05:34Z clone (ids 1403-1438) existed only in the old project, so `verifyNoblePublic` failed closed and news posts piled up in review.
- Restored: `PLATFORM_NOBLESEEK_DB_HOST`, and both connector secrets (`e4eb2fa8-d459-4bfc-aa7a-84cb6b7cfb01` nobleseek_db, `c1d251a5-dadd-4655-aaa1-12dd31b18802` fabrything_db) rotated to the new host. 36 published news rows (ids 1403-1438) were backfilled with explicit ids and the article sequence set to 1438. Public API now returns 1409 visible news with newest id 1438; the previously 404 slugs (`echolink-3e17d7aa...`, `echolink-6d7784e6...`, `echolink-891f227e...`) return 200.
- Page `2868043e-c90c-4f75-a0ac-fb374dff088c` is now `NobleSeek News Page`: `kind='news'`, `aggregation_enabled=true`, `entity_type='BUSINESS_PAGE'`, daily_cap 80 / gap 10 (the 70/7 in older notes is stale). The dashboard shows it as `NobleSeek News Page` because `entityLabel()` now displays news-kind Pages as "News Page" and the switcher avoids repeating a suffix already present in the name. 11 unpublished `Noble Seek · content buffer` image drafts were archived with a quarantine note; the wrong Facebook post was deleted by the owner.
- Publishing flow: `creative_policy.scheduleMode='spread'`, so live news now honours the "Evenly spread across the day" setting instead of always taking the earliest slot. With an all-day window and 80/day the `findSlot` grid is 18 minutes. `liveNewsRefill` now keeps `buffer_hours` (3 hours, about 10 slots) of spread bookings ahead rather than only two, so the calendar is prepared ahead of the hour while 24-hour source freshness still applies. News Pages left on `interval` keep the previous earliest-slot behaviour.
- The rule `3655feb2-b7bd-45f5-8a33-2a1264e58bda` is renamed `NobleSeek News Page · news pipeline`, enabled, `next_run_at=now()`, buffered, target 80, buffer 3h, refill 20m, batch 2, backlog limit 10, auto-schedule and auto-publish on. A real generation task was already writing its first report after the restart.
- Guards added: `workflowPublicationProblem` refuses any non-`news` post on a `kind='news'` Page at approval and publication; `tickAutomations` no longer falls through to the evergreen branch when a news Page has aggregation disabled. A regression test covers the publication guard.
- Verification: 63 root tests and 291 platform tests pass (4 skipped); the platform build succeeds; `scripts/check-newsroom-ready.mjs` reports both destinations ok; connector probes return 1419 articles and 100 catalog products; all seven core services are healthy after a graceful restart. The rule is live and the first real news task is running; no synthetic news, website write or social post was submitted for QA.
- Remaining backlog after the cutover: 63 held review posts (mostly website verification, stale-source, Facebook-summary and brief corrections), 5 failed news posts with failed Facebook deliveries and no remote id, 1 draft, and the earlier 886 failed `generate` / 125 failed `research_journal` task history. Queue maintenance sees only 2 safe candidates and would hold both, so unpausing did not mass-retry or mass-archive anything. Do not mass-retry; confirm each article resolves on the public API first. Page PATCH also does not bump `pages.updated_at`, so audit timestamps can lag the real edit.

## Queue care controls — November 15 (live)

- Approved version6 is implemented above Needs attention. Per-profile status, cleanup limits/toggle, bounded recovery and Archive navigation use the existing tenant-scoped API. Unsaved edits survive row switches and refreshes; paused/offline/older-worker actions are guarded. Backend policies, delivery receipts and running services are unchanged.
- Hosted 12ui conversion 4d1ed884/export bba13722 succeeded; alignment kit completed with 52.7% whole-page overlap. Applied only selector-verified panel deltas and the exported icon; preserved the existing CMS shell and real controls. Exact files/evidence: docs/QUEUE_CARE_2026-11-15.md.
- Isolated build plus mocked browser verification at 1440/768/390/320 passed, including mutation/refresh races, errors and profile-scoped actions. The fixture blocks all nonfixture origins; no real post, model call or production setting mutation occurred.
- Source 32edce5 is pushed to main. Actions 43697114436 test/deploy and native Vercel GPx9KPZ42zFRi5MoNy2h6JWrJ2Yw succeeded. Live homepage/health return 200, queueCareVersion is 1 and publishing remains enabled. Deployed entry, application JavaScript and panel CSS match the locally verified build byte for byte. No worker restart or database migration occurred; only the isolated preview helper was stopped.

## Automatic queue care — November15 (runtime active)

- Owner requested bounded attention queues and independent scheduling for NobleSeek/Fabrything. Full scope/checks: docs/QUEUE_CARE_2026-11-15.md. SQL023 is applied to the verified primary after a private backup. Graceful drains activated queueCareVersion1; PostgreSQL, Ollama and ambiguous receipts remain preserved.
- Archived230 NobleSeek and55 Fabrything routine failures with history. Initial checkpoint: NobleSeek28 attention (20 routine +three human safety +five confirmed website/social corrections); Fabrything21 (20 routine +one uncertain receipt). One real catalog recovery scheduled18:12 Dhaka with zero caption inference calls. Booked delivery continues; these counts are a checkpoint, not fixed dashboard totals.
- Default routine cap20, retention24h, maximum two product recoveries; one recovery per check and normal calendar demand. Human approvals/safety, active work, delivered/unknown attempts and reservations are protected. Insufficient source candidates archive before writing; original hashes remain. Five failed preparations pause only that profile15m. Existing fair turns/single local inference remain.
- Missing commerce bullets use catalog fallback before validation. News writer ceiling240s/reviewer180s/shared repair budget540s; source/factual/originality/crisis checks and both memory guards remain. Daily throughput is unmeasured;150/day at10-minute gaps cannot exceed144/day.
- Authenticated per-profile queue-care API supports policy and bounded recovery. Owner approved CMS control-panel version6. The frontend panel is implemented and verified; hosted12ui conversion/export and scoped alignment completed. Its release status is tracked below. Personal and blog policies remain intact.
- Source cbe0bc4 is pushed. Actions43680484576 test/deploy and Vercel2mE1ckQQ5ApQ9F8VJpSDLuci71es succeeded; public health200 reports queueCareVersion1 and publishing enabled. At05:20Z NobleSeek’s next two news slots were supplied and Fabrything’s calendar buffer was healthy. Checks:290 portable,14 disposable SQL/all23 migrations,25 focused and63 root pass; no synthetic publication/model QA.

## Sibling storefront first-paint correction — November15 (live)

- Owner screenshot showed the styled server catalog painting before the approved React homepage. Earlier4825347 fixed only the bare-text frame; its styling checks did not verify alternate-layout visibility. Sourcef79c4ac now gates the catalog in the head and swaps the theme-matched brand/progress state directly to the ready route, with no minimum delay. No-JS/failed/stalled startup retains usable product HTML and a stable fallback; after15s the reload notice prevents late automatic layout jumps.
- Frontend EzbtHPbSymuXP2bPwUcbQHYbyDyB and API8UoWRa5KbsEcWQc2UgNiEMjt94qV succeeded.12 Node/three React checks, targeted lint, isolated build and six local browser scenarios pass. Live desktop refresh/mobile light/dark repeats show zero alternate-catalog or blank frames. Initial forced-delay live run hit the bounded fallback; separate unthrottled page ready at1.83s on this connection, not a performance guarantee.
- Exact files/checks/limits: ../fabrythingweb/docs/STOREFRONT_FIRST_PAINT_2026-11-15.md. No existing service restarted; EchoLink runtime, inference, database, delivery and analytics configuration are unchanged. Google account-side alias repair remains separate. Owner files including temp_landing.png remain untracked and preserved.

## Sibling storefront startup — November15 (live)

- Owner requested fixing the homepage CSS flash and Google/Meta tracking errors in ../fabrythingweb. Source4825347 is deployed; native Vercel frontend HYZCjQaqGg9YBD2i25DE8daon9Ah and API G6vPduJY8kswwyk3ZMysTJHqaqsw succeeded. Styled server content now survives until the interactive route commits; failed chunks/no-JS retain real product links. Live1440 refresh/390/320 checks show zero bare or blank frames, no overflow or JS exceptions. Nine Node/two React checks, targeted lint and isolated build pass with existing warnings.
- Installed the owner-supplied Google-only tag G-T4T8KFW86C; reporting destination remains G-S32TZJZCLV. Direct Meta Pixel442368228898246 is separated from the legacy GTM alternate Pixel. Google's own published tag still requests an old alias returning404/ORB; owner confirmed both destinations are web streams with Read access, so Google-tag Administrator review/repair remains pending. Never claim this provider warning or actual Analytics ingestion verified.
- Exact files, verification and limitation: ../fabrythingweb/docs/STOREFRONT_STARTUP_TRACKING_2026-11-15.md. No EchoLink runtime, database, worker, inference settings or delivery state changed; existing services stayed running. This EchoLink entry is documentation only.

## Fabrything Blog — November14 (live)

- Owner authorized the separate website-only English profile and automatic research, writing, review, scheduling and publication. Scope, changed files and checks: `docs/FABRYTHING_BLOG_ACTIVATION.md`. Existing profiles retain their settings.
- Supplied Fabrything DB URL verified with TLS; existing store migrations were current. Fresh private backups completed. SQL022 applied only to the verified active EchoLink primary. Five real topic levels and four dedicated production bridge settings are configured; existing DB/storage/app secrets were preserved.
- The profile and rule are active: up to2 guides/day,720-minute minimum gap, all-day America/New_York window. The blog alone routes to installed Gemma3 4B without Qwen fallback; one local inference call and both memory guards remain. Plain prose is assembled into structured headings, metadata, images and cards by the worker.
- Runtime sourcef663e14 is live; GitHub test/deploy and native Vercel succeeded. The first real266-word guide published automatically at12:12:06Z (18:12 Dhaka), six seconds after booking. Native writing83.8s/review25.1s. Full canonical text, Article schema, three loaded images, archive/sitemap inclusion and signed receipt verified;1440/390 browser checks show no overflow or JS errors. Facebook skipped, website confirmed, one quota reservation consumed. URL: https://www.fabrything.com/blog/does-your-windows-laptop-support-le-audio-check-before-buying-earbuds-b07f165ede40
- Real-source checks exposed unsupported catalog claims and clipped/unfinished prose. Those candidates were canceled before delivery. Source-scope and completeness checks now run before review and again before delivery; a model approval alone cannot bypass them. Checkpoints resume review without rewriting unchanged evidence.
- Meta is unnecessary for website publication. Separate image/WhatsApp worker credentials and monetization account approvals remain independent requirements.

## NobleSeek backlog cleanup — November14

- Owner requested removal of incomplete unpublished items unless awaiting admin approval. Backed up candidate records privately, then archived504 records (494 original backlog plus10 subsequent failures), retaining source hashes/history. Seven attention items remain: three safety reviews requiring a human and four confirmed website articles whose Facebook summaries need correction. Published307 at audit, one scheduled delivery and active work were preserved. No post was republished or hard-deleted.
- Live indexing recheck: apex308 to www; www homepage200, canonical www, index/follow; robots/sitemap200 and899 canonical www sitemap URLs. The supplied Search Console report covers only the redirecting apex, whose exclusion is expected. Do not claim43 URLs became indexed or that Google recrawled them.

## Live activation — November14

- The owner explicitly authorized applying all changes to live servers. A fresh private database backup completed, then SQL017–021 applied to the verified active local primary `echolink_live`, port55432. The separate prepared `echolink_local` database was not selected.
- The graceful restart drained active work and activated the updated worker/bridge supervisor. PostgreSQL and Ollama stayed running; uncertain delivery receipts remain protected. Worker and public dashboard health show lifecycle2, continuity1, profile1, commerce8 and journal1.
- Fabrything preserves target50, minimum gap20m and24h buffer; scheduling uses spread mode, the overnight generation restriction is disabled, and batch size is3. The daily catalog check succeeded, adding100 tracked products; three real preparations queued. The first completed caption/design, passed editorial checks without warnings, and automatically scheduled for06:36Z (12:36 Dhaka). Noble Seek published a real item at06:14Z.
- Gemma cold-load admission exceeded current free RAM. Existing automatic fallback is enabled to installed Qwen3 4B. Primary/task models, prompts, single-call serialization and the emergency memory guard remain. All13 inference resource tests pass. Actual daily throughput remains unmeasured.
- Fabrything storefront/API changes are already deployed. Its dedicated image/WhatsApp worker still needs usable original private credentials and Meta setup. The owner will supply the sibling repository's `.env.local`; validate without printing secrets before activation. Protected Vercel placeholders cannot run this worker.

## Workflow continuity — November14 (pre-activation evidence)

- New local source fixes independent planning, held-backlog stalls, daily catalog checks/cohort limits, and matching attention/approval/preparation counts/lists. See `docs/WORKFLOW_CONTINUITY_2026-11-14.md` for exact files, tests, diagnosis, personal-profile readiness and the concrete activation proposal.
- Live audit: worker still old, schema001–016; Fabrything20-item backlog includes16 errors and four other drafts. SQL017–021 and a graceful worker/bridge restart remain pending the owner's exception to the explicit no-live-interruption constraint. Do not claim live activation or stop a service without that exception. A private prechange database backup is complete.
- Verification:272 portable,24 disposable PostgreSQL checks/all21 migrations,63 root tests, isolated build and scoped1440/390 tab browser QA. No model call, real publication, notification, live config edit or production EchoLink migration occurred. Verification concurrency is now bounded to two.
- Implementation1e3e343 pushed; GitHub Actions43561162279 test/deploy SUCCESS and native Vercel8HjJCFiGKBQYyDAHTAWeXMq33N1s SUCCESS. Live dashboard200/index-Cf3rlN1y.js. The worker remains old; the owner restart-exception question is pending. Do not infer approval from this CI success or elapsed time.
- Hossain Billal: review required, routine paused, routed Gemma3/Qwen3 text checkpoints installed; designed studio images available, no image-generation provider assigned. Personal sharing stays a manual handoff; approval/pause remain intact.
- Sibling Fabrything sourcebf06014 frontend/backend Git deployments succeeded. Approved product banner and staff-only CSV/JSON exports are live; anonymous export401 and live desktop/mobile banner/photo/zero-JS-error checks pass. Main home/shop/deals/product documents/canonicals/sitemap work after2fcf19d. Dedicated store worker remains unactivated because exported protected values are placeholders and Meta credentials are missing.

## Fabrything media and indexing — November13

- Continued work is in sibling `../fabrythingweb`, source90370b6 pushed to main after owner-approved SuperDesign/12ui Media & capacity UI. CI deployment is being verified; full scope/checks are in `../fabrythingweb/docs/MEDIA_CAPACITY_INDEXING_2026-11-13.md`.
- Added atomic CPU image jobs with original retention/CAS restore, storage provenance/budgets and an independent WhatsApp outbox/callback lane. Public commerce HTML preserves the existing React shell, analytics and verification; the apex-to-www redirect remains intentional.
- Fabrything checks:1,220 backend,38 React and4 Node tests;33 final focused checks; isolated build; responsive320/390/768/1440 browser QA. No real order, notification or publication was submitted.
- Owner logged into the correct Fabrything Vercel account and authorized production env export. The private export outside both repositories has22 protected placeholders, not usable credentials. WhatsApp credentials are absent. Do not load it into EchoLink or treat its failed probes as live service outages.
- No existing live worker, bridge, inference host or server was restarted. Fabrything store worker activation remains pending original private environment and provider setup. EchoLink source/runtime is unchanged.

## Commerce, journal and remote merge — November13

- Owner approved both hosted designs and authorized main pushes/CI/CD after checks. Existing live service restart/kill restrictions remain. No worker activation or manual production migration occurred.
- Merged incoming64b435f (profile workflows, fair queue, SQL017–019) with local commerce/journal code; merge505b09a preserves both. New SQL020 adds the signed connector to the database constraint. Fabrything had no incoming remote changes.
- Approved commerce controls/font uploader and full structured journal/topic UI are implemented, with direct server-rendered canonical pages. New commerce/journal controls wait for worker capability markers. Source details remain out of list projections.
- Verification:278 portable +63 root tests;20 disposable PostgreSQL migrations;1,187 Fabrything backend +18 frontend tests; isolated builds and320/390/768/1440 browser QA. Full frontend lint166 baseline errors/234 warnings, zero new errors. Seven live services healthy on read-only check; no synthetic model/publication QA.
- Release/activation details, limitations and exact files: `docs/LOCAL_COMMERCE_JOURNAL_REVIEW.md` and sibling `../fabrythingweb/docs/JOURNAL_ECHOLINK_HANDOFF.md`. Code released: EchoLink36c95cf, Actions43407916552 test/deploy SUCCESS; Fabrything31a5af9 frontend+backend Vercel SUCCESS. Live blog/archive/style/topics and dashboard checks return200. The running worker remains unchanged and lacks new feature markers; SQL017–020/normal graceful activation must be scheduled separately.

## Runtime and delivery

- Frontend: React/Vite on Vercel, https://echolinkbd.vercel.app.
- Persistent Node worker: localhost:8790; protected bridge: localhost:8788;
  supervised Cloudflare tunnel with registry-based route updates.
- `npm run platform:serve` starts supervision; `npm run platform:restart` drains
  active work and restarts it. Root `npm start` is legacy. n8n is optional, not
  the runtime engine. Vercel hosts the frontend/proxy, not persistent inference.
- Current primary: local PostgreSQL 18, port 55432 (`echolink_live`). Worker route
  registry: Neon `creator_local` (`WORKER_REGISTRY_URL`/`WORKER_REGISTRY_WRITE_URL`
  with forced RLS); the old Aiven registry host is dead and removed. Never select a
  stale standby as writable primary. Preserve the original encryption key and
  encrypted connection secrets.
- Root `.env.local` supplies operator/bridge tools; `platform/.env.local` supplies
  the worker. Host selection also lives in ignored `platform/.local/inference-host.json`.
- `npm run db:backup` writes private custom-format dumps under `.codex/backups/`.
- GitHub repository proffesergio/echolink is PUBLIC again by the owner’s explicit November12 fallback authorization, after private-repository deployment still failed after the owner reported connecting GitHub. Keep the README client-facing and without installation steps. Do not claim public source is secret or impossible to run; private visibility needs the correct Vercel owner/author association first.

## Local operations and monitoring — November 12

- Current local checks: worker8790, bridge8788, PostgreSQL55432, Ollama11434,
  protected tunnel and dashboard API all healthy. A supervisor restart applied
  the new monitoring backend gracefully after tests; active/uncertain delivery
  receipts were preserved. No synthetic model call, website write or social
  publication was submitted. The earlier reconnect/inference warnings were not
  reproduced by current read-only health checks.
- New safe entry point: `npm run platform:up`. It starts the prepared selected
  local cluster, leaves a healthy worker/bridge alone and otherwise uses the
  graceful restart. `platform:start` / `platform:repair` now use this entry point
  instead of directly invoking the internal force-stop restart step.
- `npm run platform:status`, `-- --watch`, `-- --json` work without dashboard login.
  The local operator route uses the existing worker token; the bridge/proxy cannot
  reach `/internal/platform/operations`. `npm start` remains historical.
- Owner-only API `/api/owner/operations`: cached read-only health probes, supervisor
  heartbeat, queue summaries, saved connector test states, database pool and query
  traffic, process CPU/RSS, host RAM, event-loop delay, bounded route/outgoing API
  latency and native inference token counters. No prompts, SQL values, auth cookies,
  secret headers or connection URIs are logged. Old post token data is not invented
  or retroactively merged. Aggregates begin with monitoring activation.
- Rollups persist privately for24 hours, every30 seconds; hard stops may lose the
  last unsaved interval. Route/model tables/latency samples reset on worker restart.
  Native usage was confirmed on real preparation completion:7,448 input and557 output tokens at10:30 Dhaka November12. Counts arrive after non-streaming calls finish.
- This remains one worker host, one writable primary, one local inference/model
  request at a time; load balancing and automatic DB failover are NOT enabled.
  Worker RSS/free RAM are not remote inference-host VRAM measurements.
- All205 portable tests and29 isolated API checks pass, including anonymous/tenant rejection and owner monitoring access.
- User approved the Operations design on November12. The built-in Owner console
  now opens on Operations: real service health, read-only30s auto-refresh, rolling
  traffic/native-token charts, stale snapshot recovery, queue/connector details,
  DB pool/query metrics, host memory/worker CPU and explicit single-host limits.
  `platform/client/operations-monitor.jsx` / `.css` reuse the approved SuperDesign
  target and 12ui conversion/alignment kit; no fake chart crops/counts are shipped.
  Other Owner tabs and their actions remain. Video Studio stays UI-only.
- Validation:205 portable tests,29 isolated API integration checks and the full
  browser suite passed, including auto-refresh, stale recovery, read-only behavior,
  mobile overflow and zero browser JS errors.63 root tests and platform/root builds pass. Final desktop/mobile capture review also removed the closed mobile sidebar shadow; targeted navigation/overflow checks pass. No synthetic inference or publication was submitted.
- README is now a client-facing SaaS overview with product/demo/contact links,
  truthful delivered/planned capabilities and no installation steps or host details.
  Root package is private/UNLICENSED to avoid accidental package publication.
  Operational guides remain in source; the owner later explicitly authorized a public-repository fallback for Vercel. Source code and those guides are therefore visible.
- Runbook and scope/limitations: `docs/LOCAL_OPERATIONS.md`. Metrics/health code:
  `platform/server/operations-telemetry.mjs`, `operations-monitor.mjs`; commands:
  `scripts/ensure-platform.mjs`, `platform-status.mjs`. No new backend model or
  Prometheus/Grafana service was installed.

## Previous Operations release — November12

- Final READY production deployment: `dpl_3naxyNV4HE2NK39zPABsMCM17vw2`,
  https://echolink-hmbw2brxk-omniteam1.vercel.app; alias https://echolinkbd.vercel.app.
  Source cb2783385dde9fb5935804fa35e038d6821d5dc9. Native Git deployment
  dpl_ocCzn2ur5JaGMSzz1Aawg8LtR48Z also READY for the same source.
  Live entry `index-D342ZObb.js`, Operations chunk `app-n02bVhhs.js`, including
  the closed-mobile-sidebar shadow fix. Homepage, entry, Operations chunk and
  public health returned200; anonymous Operations returned401.
- GitHub Actions43156762485 completed successfully: test AND deploy jobs passed.
  Local verification:205 portable tests,63 root tests,29 isolated API checks,
  full browser suite, targeted final mobile navigation/overflow checks and builds.
- Final read-only runtime check10:45 Dhaka: all seven services healthy; workerRSS
  154MiB; host free6625MiB; pool waiters0; native tokens12242 input/1044 output
  recorded from real preparation. Four queued tasks, zero due/running,16 retained
  failures. These are observations, not a guarantee that all queued work is done.
- Privacy history: the repository was made private at first. Vercel Hobby
  author-access checks blocked the final deployment. User replied Connected to
  the owner-link request, but the private retry still returned TEAM_ACCESS_REQUIRED.
  User then explicitly authorized public visibility if required for Vercel; that
  fallback was applied and PUBLIC verified. Both automatic deployment paths now
  work. No paid plan was enabled and no Git author identity was changed. Public
  source and operating guides remain visible; removing README setup does not hide
  them. Root private:true/UNLICENSED prevents package publication, not source access.
- Isolated preview accounts/servers were cleaned up. The interrupted screenshot
  fixture was removed only from creator_test, then the final full browser suite
  passed. No production worker restart, synthetic inference or test publication
  was submitted for the frontend release. Earlier blocked deployments remain as
  history; cancelled Actions43156332895 had a passing test job and held deployment.

## Current CMS release — November 11

- Approved modern CMS: light canvas, white panels, compact charcoal sidebar,
  coral actions, grouped navigation and responsive forms/status/delivery receipts.
  Existing Page automation, editorial/crisis holds and uncertain receipts remain.
- Content now uses independent Page/status/archive/trash queries, with stable
  pagination. Published sorts by actual `published_at`, not draft creation time.
  Polling keeps loaded rows, keyboard focus and scroll position. Live workflow
  events scroll only their own log; navigation starts at the top.
- `platform/client/cms.jsx` / `cms.css`: compact expandable content rows, loaded-
  content search, list/grid toggle, true counts/updated time, recent real Media
  library and a Page prompt overview. Full existing editing/delivery actions stay.
  The obsolete price-caption checkbox was removed; commerce still omits prices
  and directs customers to the website for the current price.
- `platform/client/video-studio.jsx` / `video-studio.css`: UI-only research/brief,
  storyboard/scripts, voice/caption planning, timeline and review/export profiles
  for YouTube, Facebook, Instagram and TikTok. Editable planning drafts save only
  in this browser, scoped by workspace and Page. Reference links are not fetched
  or verified. AI tools, video rendering/exports and uploads are not connected.
  Do not confuse these planning checks with newsroom publication approval.
- SuperDesign CMS/Video direction approved by the user; 12ui responsive conversions
  and target alignment kits completed. Drafting scope still rejected after login;
  conversion worked. Low-overlap selector plans were reviewed manually, with real
  data and honest placeholders preserved. Research: `CMS_DESIGN_RESEARCH.md`.
  Private canvas metadata/targets/QA evidence remain in ignored `.superdesign/`.
- Validation: 199 portable tests passed; isolated API integration previously 28/28;
  final full browser suite passed, including Content ordering/scope/310-row paging,
  focus/scroll, video draft persistence/Page isolation and no video API writes.
  Zero browser JS errors and mobile overflow; platform/root builds passed.
  No synthetic website/social publication was submitted. Isolated preview fixtures
  and servers were cleaned up; the production worker was not restarted for this UI.
- Freshness API changes were gracefully restarted/deployed earlier in this task
  (`dpl_FZozQnxKDyHLMjoV3hYo76PiiQBm`). Current CMS deployment: `dpl_J5S7eadXEiTNaAjXVwpQASbEAffT` (READY), https://echolink-ohe511bk2-omniteam1.vercel.app, production https://echolinkbd.vercel.app. Tested entry bundle: `index-cFM2HdKl.js`. Live homepage, entry asset and worker health all returned HTTP 200; the live HTML contains the tested bundle.

## Owner preferences

- Independent per-Page configuration. News: NobleSeek; commerce: Fabrything.
- Auto generation/scheduling/publishing enabled, configurable human approval;
  mandatory crisis/factual holds remain. Do not publish test fixtures.
- Prefer generation 22:00–07:00 Asia/Dhaka, daytime rescue when nearly empty.
  Publishing may run any time, with each Page's existing gap/cap and plan limits.
- News website: https://nobleseek.fabrything.com. Website first, verify exact full
  report, then social caption/design/calendar. Comment URL delay at least 5 min.
- Bengali news; product caption language follows Page settings; price BDT/৳.
- Free local inference. Do not buy credits or delete working models unasked.

## Settings/grid refresh and NobleSeek logo — November12

- New request: clean up Page Settings and other popups, redesign Content grid,
  and restore NobleSeek branding on news creatives. User explicitly approved
  both designs. Implementation is deployed and verified at
  https://echolinkbd.vercel.app.
- Designs in the existing CMS project: Page Settings dialog
  https://p.superdesign.dev/draft/6c13b372-bba3-4da6-9d22-a002970f4953 (v3);
  Content Grid https://p.superdesign.dev/draft/b5ef7ba5-a27d-4783-9ca6-eea7deadc200 (v2).
  They preserve the approved shell and exact EchoLink wordmark. Implemented dialog:
  left section navigation, grouped fields, scrolling body/sticky footer. Grid:
  complete uncropped previews, short summaries and clear details/edit actions.
- 12ui conversion targets: settings18d984eb-c438-44a8-8b95-aa3f2bd2dc2b,
  responsive derivative992aaa64-362d-4059-9177-af7a7f04fb09; grid
  88a31da4-3125-47c9-b31e-bf99d74b89f4, linked responsive
  2f8e9224-6ab1-4141-b81a-f2c79ab8778c. All completed. Targets/HTML/resume
  are private under .superdesign. Responsive output was read before integration;
  both unchanged target LayerDocs completed12ui improve closeout.
- Logo root cause: current Noble Seek Page had NO logo asset at all. Matched its
  existing clean NobleSeek mark to its currently fetched actual Facebook Page
  picture, then saved a tenant-scoped asset and attached logoAssetId under a row
  lock without overwriting an existing upload. Prior brand saved privately in
  .codex/backups/nobleseek-brand-before-logo.json. No posts/receipts were modified.
- News renderer studio-v8 now honors logoLightWidth, explicit light variants and
  adaptive treatment of the original transparent mark. Original opaque artwork
  remains intact. Private render of a real saved newsroom item shows the actual
  logo: .codex/brand-review/nobleseek-restored-news.jpg. This is a private render,
  not a model QA run, website write or social publication.
- `platform/client/settings-dialog.jsx` / `.css`: shared popup frame with
  bounded body/sticky footer, scroll lock, focus trap/return, Escape/backdrop close
  and busy-close protection. Page Settings has General, Brand & design, Writing
  & prompts, Channels, Publishing, Connections and Advanced panels. Panels stay
  mounted; unsaved values persist and native validation reveals hidden fields.
  Existing payloads/approval controls remain. Other editor popups use the frame.
- `platform/client/content-grid.css` and `ContentGridCard` in `cms.jsx`: three/two/
  one columns, complete uncropped creatives, short copy, truthful receipts/time,
  details/edit actions. Details fetch the protected full post and retain all
  existing audits/scheduling/manual/uncertain-delivery actions. List behavior and
  scoped freshness/pagination remain. New settings icon assets derive from the
  approved 12ui kit; existing logos/photos are preserved rather than stock crops.
- Both target-based12ui alignment kits completed, read and reviewed. Captures
  under platform/.local/verification show desktop/mobile settings, brand panel
  and grid. Full browser suite passed, including hidden validation, keyboard
  navigation, focus trap, unsaved settings, grid details and mobile overflow.
  Isolated visual harness passed sticky footer, original-ratio portrait/square/
  landscape previews, logo preview, details-to-edit, post/connection sticky
  footers, mobile connection layout and zero JS errors/API writes. Platform/root
  builds and CI portable/root tests pass. Preview fixtures/server were cleaned up
  from creator_test only. No production worker restart was needed for this UI.
- 15 focused rendering/brand/recovery tests and all208 portable tests pass.
  Graceful platform restart applied the renderer with active/unknown receipts
  preserved. Following checks: all seven services healthy; one real preparation
  resumed with inference concurrency1 and emergency guard still active.

## Settings/grid production release — November12

- Source765a3f8eed92f87349fb3fdf490b35a09ac1bcde: approved settings/dialog/grid
  implementation, including all original25 Page fields and full publication actions.
- READY deployment dpl_7ywEiCXXRayeXHDuar98ErZx9X6r,
  https://echolink-jtj7y0vq7-omniteam1.vercel.app; production alias
  https://echolinkbd.vercel.app. Native Git deployment
  dpl_Ag5jXWepH4ucKkY5G2vTDWLMRtWT also READY for the same source.
- GitHub Actions43169226646: test and deploy both SUCCESS. Live entry
  index-DNifb4Yg.js, app-C_Stilmi.js, CSS app-CuldIRN0.css.
  Production homepage/entry/app/health200; new settings/grid markers present;
  anonymous Operations401. README remains a client-facing SaaS overview without
  setup instructions; repository visibility remains PUBLIC per owner authorization.
- Final read-only local check12:40 Dhaka: all seven services healthy; workerRSS
  155MB, host free5634MB, pool waiters0. Three queued tasks, zero due/running,
  16 retained failures. Inference concurrency1 and emergency memory guard remain.
  These observations do not mean all retained failures have been resolved.

## Live newsroom scheduling — November12

- Owner reported only5 publications by early afternoon despite70/day and7-minute
  gap. Read-only audit confirmed70 daily cap/target and7-minute minimum, but
  scheduleMode=spread, overnight22:00–07:00 generation, a5-minute emergency
  refill horizon and old rebuild drafts were delaying fresh collection. The
  spread grid was roughly20 minutes; a live source repeatedly waited on model
  HTTP500s and later the generation-window check. Ollama itself remained reachable.
- Aggregated news now selects the newest unseen source timestamp first, with
  a24-HOUR maximum source age explicitly requested by the owner (supersedes the
  initial three-hour proposal).12–24-hour reporting remains eligible. Check age
  before preparation, website write and final social booking/execution; missing
  or future source timestamps need correction. Manual reports retain editorial
  control. Old/held source fingerprints, factual/crisis holds and all receipts stay.
- Live news uses earliest available slots, not spread alignment or a preserved
  far-future planned_at. Actual publication still enforces the7-minute minimum,
  Page window, daily70 cap, approval/version, factual/crisis and tenant checks.
  Keep a single upcoming prepared item, scan feeds again after a minute, avoid
  model ranking for latest-first selection and prioritize queued automated news
  after active work/explicit urgent tasks; publishing keeps its separate lane.
- Live collection ignores overnight generation hours and held/error drafts do not
  fill its active backlog. No-source/failed-source checks resume after one minute
  rather than blocking the whole news desk for the legacy30-minute cooldown.
  Transient model/host errors retry twice at one-minute intervals per news task;
  a repeatedly failing source remains held while collection moves on. Memory
  waits retain the five-minute backoff, serialized inference and emergency guard.
- Corrected unsupported shorthand whitespace/escaped-hyphen constructs in the
  writer's native schema. A compact repeating-word grammar avoids hundreds of
  optional decode branches; the80–500-word range is still enforced after writing.
  All13 focused brief tests pass after that simplification. Factual, originality, chronology, language
  and independent whole-report review remain mandatory. HTTP500 is now correctly
  described as a model request failure when the service has responded, instead
  of always claiming the host is offline. Do not claim the schema warning alone
  proved the cause of every previous500 response.
- Owner NobleSeek settings saved: interval scheduling, latest selection, generation
  window disabled, batch1; cap70/gap7 retained. Backed up privately before changes.
  One delayed, never-submitted version1 source was retained in Review and its queued
  preparation canceled only after checking no manual save, receipt or attempt.
  No published or uncertain post was reset. Worker restarted gracefully; tunnel
  supervisor reconnected normally and all seven services recovered healthy.
- Real observation14:20 Dhaka: a source published14:12:57 was selected14:14:01,
  completed a187-word checked report, saved/verified on the website and scheduled
  automatically for14:21. One earlier fresh teaser was correctly held and the
  next source was collected without a30-minute cooldown. The same post then published
  normally at14:21:20 Dhaka (scheduled14:21:00), bringing today’s confirmed
  news total from5 to6. Its delayed first-link comment subsequently published too. Website and
  Facebook receipts both explicitly confirmed; Facebook ID is saved.
  This demonstrates one recovered cycle, not guaranteed70/day throughput.
- Validation:215 portable tests,30 isolated API/integration checks,63 root tests,
  full browser suite and platform/root builds pass. Tests submitted no real news,
  model requests, website writes or social publications; the observation above is
  the existing authorized production automation, not a synthetic QA publication.
  Code: news-timing.mjs, scheduling.mjs/planner.mjs, generation-window/buffer.mjs,
  news-research.mjs, jobs.mjs and focused news-timing tests. README remains
  client-facing without setup instructions.
- Final source c35ce1e998755516f65f7a6fd6c6688cf3bd4db9 is deployed READY:
  dpl_4AYP5CdpXwfZ3cY9ek1e8L7rvaqi,
  https://echolink-czh5w8uin-omniteam1.vercel.app; native Git deployment
  dpl_6WGSEQHDRNH9dqUwy4Uck59Tbpb8 also READY. Production alias unchanged.
  Actions43182897762 SUCCESS; prior source f0dcff6 Actions43182516598 SUCCESS.
  Entry index-UlM-KyLn.js/app-BP7OcCbN.js verified200 with24h/latest label;
  health200, anonymous Operations401. Compact schema's13 focused tests pass;
  CI portable/root checks pass on that final source. Graceful restart completed.
- Final14:32 Dhaka read-only check: all seven services healthy, workerRSS153MB,
  host free2602MB, pool waiting0;2queued/0due/1running/17retained failures.
  Inference remains serialized, reserve768MiB/emergency512MiB. The187-word
  report measured writer97.2s/reviewer225.6s during verification load. These are
  measured examples, not guaranteed speed or accuracy;70/day remains a ceiling.
  Do not overlap broad local test suites with live inference on this small PC.
  No submitted/uncertain delivery was killed or reset by the refresh.

## Newsroom latency and successor buffer — November12, afternoon

- User reported writing remained too slow and nothing was booked ahead after a
  publication. Live audit confirmed a20+ minute output-limit failure and source
  inputs of6560/7000 tokens overflowing6144 context. The earlier single-upcoming
  booking policy also suppressed preparing the next story while a post waited.
- Supersedes the single-item policy above: keep the next TWO near-term bookings
  supplied, preparing only one task/model at a time. A single scheduled story no
  longer blocks its successor. Distant future bookings do not falsely fill this
  buffer.7-minute actual gap, cap70,24-hour source age, latest-first and all
  publication/approval/crisis/tenant checks remain.
- Local brief target100–150 words; accepted range remains80–500. Select whole
  evidence sentences within200 words/2000 source characters, retaining the lead,
  explicit qualifications/denials and BOTH sides of detected conflicts. If those
  cannot fit, retain the source for review and select another candidate. Full
  source facts still participate in static factual/originality/modality checks;
  the independent reviewer checks the entire output against the selected facts.
  Omitted fact IDs stay in private audit; never truncate a qualification to fit.
- Model context4096, writer output1400, reviewer output256 tokens. Writer native
  request deadline150s; independent review180s; shared attempt deadline360s, so
  repair does not reset the clock. HTTP requests actually cancel at deadline;
  timeout becomes a held-source422, not repeated inference-host retries. Memory
  waits/emergency abort and one-model serialization remain unchanged. The global
  host ceilings are not raised or disabled by these narrower newsroom limits.
- Aggregation checks up to three latest candidates, with8s article reads; it
  retains inadequate teasers privately and tries the next recent report in the
  same scan before starting inference. Exact URL/history checks remain inside
  workspace transactions, including when a candidate was already saved. Full
  research caches up to24k characters rather than clipping at6k and rereading.
- Task copy now says writing/correcting report, rather than evidence section1of1.
  The focused checks (including14 brief checks) and30 isolated API/integration
  checks pass. Tests use fixture HTTP and submit no model, website or social
  publication. Final CI43204576029 passed test AND deploy:222 portable checks,
  63 root checks and both builds. The30 API checks also pass locally in isolation.
- Graceful worker updates applied without clearing delivery receipts. Real normal
  automation: a116-word dairy report published16:31:17 Dhaka; the next106-word
  education report generated/reviewed from16:32:52 to16:34:52 and booked16:39.
  These are measured cycles, not guarantees of every report's speed or70/day.
  Follow-up publication16:39:16 confirmed, another106-word report published
  16:47:07; a105-word report published16:54:18, with the next123-word report
  booked17:02 and further preparation continuing. Immediate successor enqueue
  now runs inside successful booking,
  before evergreen work can occupy the preparation lane; no extra inference runs
  concurrently. The isolated integration check verifies that booking queues its
  successor immediately, repeated planning does not duplicate it and two bookings
  stop the chain. Writer/reviewer native measurements for the106-word report
  were39.8s and78.9s. This is one measured result; unsupported reports remain
  held rather than being approved solely to fill the calendar.
- Current runtime source8ae216c23afc009b1662839470d681a7889079ec is applied by
  graceful restart. Native Git production deployment
  dpl_262hjidmgFKqfXjtmHoMEW4rTsoC and Actions deployment
  dpl_7h39PToDJQ1SL9AdqAbUxdiBdqSA are READY; final deployment:
  https://echolink-jihctnadi-omniteam1.vercel.app. The public alias remains
  https://echolinkbd.vercel.app. Homepage/entry/app/health200; anonymous owner
  Operations401. All seven services healthy16:55 Dhaka; database pool waiters0,
  workerRSS337MiB, host free2087MiB. These are point-in-time observations.

## Current inference and newsroom work

- PC: i5-6500 / 4 logical threads / ~12 GiB RAM / GT730; CPU inference.
- Quality profile: 4 threads, context ceiling 8192, output ceiling 4096,
  batch 128, 30-minute call deadline, 768 MiB admission headroom and 512 MiB
  emergency abort. One model/request at a time. No useful GPU acceleration assumed.
- Current automatic mode: `brief`, implemented in `news-brief-writer.mjs`.
  Writer `gemma3:4b-it-q4_K_M` uses context4096, output allowance1400,
  temperature 0.6 (repair 0.3). Reviewer `echotent:qwen3-4b` uses context4096,
  output256, temperature 0. One whole-report review replaces per-section
  reviews. Facebook uses the accepted lead without another inference call.
  Keep one local request/model at a time, reserve 768 MiB and abort at 512 MiB.
- Reports accept 80–500 words in two to six paragraphs. Short sources target
  concise 100–150-word copy without padding, but must have a supported/context-complete/
  conflict-resolved independent review and unchanged reviewed-text hash. Length
  alone never approves. Legacy anchored/composed modes remain selectable for
  future stronger-host experiments; their section/coverage rules still apply.
- Sources: at least 100 unique words of extracted reporting, or 120 unique words
  of substantive feed reporting, with >=3 finished source sentences. Headlines,
  repeated snippets and clipped fragments do not qualify. This explicitly
  replaces the earlier full-article-only floor below; source kind stays in audit.
  Research/collection reads at most two closely related articles, reusing fresh
  complete research and cached extractions (six hours). Briefs review essential
  context rather than requiring every source detail or 90% sentence coverage.
  Originality 40%, factual, script/language, chronology and crisis checks remain.
- Model JSON requests a bounded single text field rather than paragraph arrays;
  static checks remain authoritative because native schema compliance is not
  guaranteed. Two attempts maximum. A saved valid draft resumes at its review
  after resource waits without repeating the writer. Source headline numbers are
  evidence; source labels are required when disputed quantities are retained.
- Real read-only QA: first paragraph-array run degenerated and was held. Revised
  arts draft: 102 words, two paragraphs, verbatim ratio 0, one review accepted;
  inspection then exposed an ended event described as ongoing. A deterministic
  known-end-date check and explicit reporting/as-of dates now prevent that case.
  Current ministry brief: 89 words, two paragraphs, ratio 0, one Qwen review
  accepted after the word target stopped forcing padding. Writer 59.1 s; final
  review 114.6 s. These are measured examples, not general accuracy guarantees.
  QA never submitted website writes or social posts. Private runs are under
  `.codex/newsroom-check/context-brief-*`.
- Both the saved Facebook Page authorization and website schema passed read-only
  checks with `scripts/check-newsroom-ready.mjs`. Recovery utility:
  `scripts/upgrade-newsroom-context.mjs --apply --first=UUID` backs up and rebuilds
  eligible unsent automated drafts, preserves explicitly saved manual drafts,
  crisis holds, active/ambiguous delivery receipts and published website URLs.
  It retires old warning lists privately and releases stale planned slots; it
  does not approve the old text. The worker generates and reviews fresh copy.
- Earlier Nov11 frontend: https://echolinkbd.vercel.app, deployment
  dpl_DAbu3LFyEheBdPymr7SUL9WKZBUb. Worker gracefully restarted. 16 eligible
  unsent automated news drafts backed up/reset; one explicitly saved manual
  draft retained. First ministry story is live on its existing website URL and automatically
  scheduled for Facebook at 17:16 Asia/Dhaka on Nov11. No read-only QA text
  was promoted. Preserve ambiguous delivery receipts.
- Current routes: Gemma3 4B Q4 for writing/design; Qwen3 4B for news review and
  structured complex tasks. Free local only, serialized. DeepSeek V4.1 Flash is
  officially paid cloud inference (https://ollama.com/pricing); assessed for
  availability, not called or enabled as a free API. No credit/model purchase.
- Real 80–500 mode QA: ministry report146 words/two paragraphs, originality
  heuristic ratio0, accepted whole-report review/no warnings; writer78.4s,
  reviewer141.6s. No website/social submission. Sample outcomes do not establish
  general accuracy or language quality. Private context-report-80-500 artifacts.
- Real commerce sample: Gemma caption39s/design21s; Qwen caption80s/design19s.
  Both designs passed bounded checks; both captions raised quantity warnings,
  Qwen also emitted a broken tool marker. Invalid local copy now falls back to
  checked catalogue copy, retaining failure reasons. Internal model markers fail
  language validation. Two resumable commerce calls: design + Facebook copy;
  Instagram reuses supported claims. Optional feature ranking uses catalogue
  order under efficientContent=true. Published prices remain absent and the
  updated-price website notice remains mandatory.
- Fabrything import reads next100 unseen IDs using saved products as durable
  history, ordered updated_at/id. Automation imports another batch when eligible
  products are exhausted. Published/unknown/active posts prevent automatic reuse
  per Page, including archived published history. No product history is deleted.
  Active Page catalogue hides published items and shows fetched/published totals.
  Availability refresh targets externalId beyond first100; generation refreshes
  the selected product before writing too. Read-only probe: saved100 -> next100,
  overlap0; a previously missed product found directly and in stock. One real
  commerce publication confirmed after restart; unknown delivery retained.
- Countdown reads Page calendar, uses recorded retry time for overdue delivery,
  stays visible during preparation, and preserves its database clock anchor
  during polling. Explicit urgent preparation may start in daytime; paused rules,
  delivery gaps/caps, factual/crisis checks and memory safeguards still apply.
- Validation: 225 platform tests, platform/root builds and full browser suite
  passed; zero browser JS errors/mobile overflow; no test publication submitted.
- Final production inspection caught double-escaped paragraph breaks, a repeated
  heading and an unsupported reversal of the ministry noticing misinformation.
  Normalization now runs before review; an explicit awareness-reversal guard
  was added. The first article was source-corrected to107 words, independently
  re-reviewed by Qwen (119.7s), updated in place and exactly verified, then auto
  approved/rescheduled for17:16. The temporary preparation hold was restored;
  both owner routines are enabled. No duplicate article was inserted.
- Previous forced one-sentence-per-source writer at 0.25 copied too closely.
  It produced 594 words / 12 paragraphs / six reviewed sections, but retained
  ~61% unquoted source prose; it was correctly held, never test-published.
- Real composition comparisons on the same difficult cricket dossier: Gemma3
  0.7 introduced an unsupported ordinal; Qwen3 0.7 repeated paragraphs and
  corrupted Bengali. Both were held, never published. At 4096 context the
  Gemma3 draft took 54.2 s and Qwen3 review 54.5 s; reviewer caught omitted/
  changed facts. A long correction later received Ollama HTTP 500. Do not
  represent any of this as a fully validated original report. The final scoped
  paragraph/edit check was held for unsupported numbers,
  changed modality and internal-format leakage. Anchored baseline at temperature 0.7 passed a real writing/review pair:
  Gemma3 60.8 s, Qwen3 70.7 s. This is one section, NOT a fully validated
  original article. Never describe free composition as production-validated.
- Keep originality threshold 40% substantial unquoted whole-source sentences;
  this is an internal heuristic, not Meta's originality certification.
- Superseded first CPU brief attempt: >=180 unique source words, >=150 report words,
  >=3 paragraphs. Research full articles/JSON-LD, never combine RSS-only snippets
  to qualify. Prefer the primary report; select leading whole facts to roughly
  260 source words and retain later allegations, denials, caveats and contrasts.
  Related coverage still participates in conflict detection. Audit records scoped
  and omitted evidence IDs. Keep >=90% assigned coverage, independent section
  review, the 40% originality limit and reviewed-text hash. Headline numbers from
  the canonical source headline are evidence too. Copying now triggers section
  repair before final assembly; repair includes the actual failed draft.
- News social copy: two factual sentences, configured first-comment invitation,
  three final hashtags; no mandatory engagement question. Old caption warnings
  on untouched drafts are historical; only regeneration replaces their checks.
- Daytime rescue for automatic news ignores unprepared/held draft slots when
  deciding whether delivery coverage is healthy; writing excludes its own planned
  reservation. Publication gap/cap reservations remain intact. Manual-review
  Pages still count their pending approval slots.
- Conflict detection compares same-unit quantities and outcome polarity rather
  than treating every extra date/context number as a contradiction. It remains
  heuristic, not a substitute for verification.
- November 11 recovery: backed up/requeued 14 undelivered owner automation
  drafts; one remaining conflict held. The worker resumed real source research
  and writing, but some attempts still failed model JSON/language/originality
  checks. Do not claim a successful automatic news publication without receipts.
  Last live observation: a recovered story is writing section 1 of 2; another
  correctly held because its only 1,400-character source remained feed_only.
- Ecommerce captions omit prices even under older includePrice settings and add
  “আপডেটেড মূল্য জানতে আমাদের ওয়েবসাইট দেখুন।” (English equivalent for English
  Pages). Updated the owner's ecommerce Page and 33 eligible pending captions;
  removed their obsolete price snapshots. Active/ambiguous deliveries excluded.
- Website DB sessions now have a 60-second absolute deadline and bounded cleanup,
  including a guard against queries continuing after expiry. Submitted writes
  still become uncertain on lost responses. A >1-hour catalog-read preflight
  blocked restart: recovered only after checking scheduled state, no attempts
  and no active receipts, holding workspace/post locks through process restart.
  `npm run platform:restart -- --recover-preflight` supports this narrow recovery.
- Shared whole-article instructions also conflicted with section composition;
  the writer system now explicitly limits each call to its assigned section.
- Earlier AI-generated corrupt titles and caption-length instructions polluted
  article prompts. Canonical source titles and separate articleStyleNotes fix this.
- Paragraph composition permits fact combination/reordering; strict evidence
  review, numbers/units/negation/language and final originality checks remain.
- Source URLs/evidence/audit stay private; necessary prose attribution remains.
  Never invent reporting, interviews, causes, analysis or claim external verification.
- Native Ollama supports JSON `format`; prompts and schema must agree.

## Files and verification

- `platform/server/news-brief-writer.mjs`: current one-report writer/context review.
- `platform/server/news-report-writer.mjs`: mode routing and legacy section writer.
- `news-composition.mjs`: natural paragraph contract and Page sampling settings.
- `news-quality.mjs`, `news-anchors.mjs`: evidence/quality/legacy constrained grammar.
- `news-extraction.mjs`, `news-desk.mjs`: source extraction and collection.
- `website-first.mjs`, `news-social-stage.mjs`, `jobs.mjs`: delivery order/receipts.
- `inference-resources.mjs`, `inference-host.mjs`: operator capacity and host profiles.
- `platform/client/editorial.jsx`, `newsroom.jsx`: controls and private audit UI.
- `scripts/verify-newsroom.mjs --post=UUID --writer=MODEL --reviewer=MODEL
  --context=4096 --mode=brief --run=LABEL --full`: read-only real inference, no delivery. Brief mode uses its bounded 6144 context. Default stops after
  one accepted section. Use distinct run labels. Private checkpoint/result: `.codex/newsroom-check/`.
- `npm test --prefix platform`: isolated creator_test DB, never production.
  `npm run test:unit --prefix platform`: portable tests used by CI.
  `npm run test:browser --prefix platform`: isolated real browser flows.
  Build platform first, then root build. Avoid concurrent real model experiments.
- November 11 final checks: 203 platform tests passed against isolated test DB;
  both builds passed. Earlier portable run: 172 passed before final brief/rescue
  additions; full final suite includes those additions. No new browser UI changes.
  Runtime restarted gracefully with these server changes. No Git/deployment commit
  was created in this workspace; frontend assets unchanged, backend is local.
  Previous baseline: 187 platform tests, 63 root tests,
  browser checks, both builds; deployment commit `3d782ef` succeeded. New checks
  and latest commit must be recorded after this change.

## Recovery and next machine

- `echotent:*` names are local model aliases, not a newly trained newsroom model.
- Avoid repeating the same failed 4B benchmark without a substantive model or
  prompt change; the private logs already show its limits.
- Both original Page routines were restored after tuning from private
  `.codex/backups/newsroom-performance-routines.json`. Preserve their enabled state.
- Pending legacy drafts already reset by `upgrade-newsroom.mjs`: 15 unsent news
  drafts, with backups. Published/website-confirmed/sensitive/manual stories preserved.
- For active local-only generation upgrade, `restart-stalled-generation.mjs
  --apply-update` backs up/requeues local preparation; refuses active delivery.
- On a stronger host, install Ollama and a commercially permitted model, connect
  over LAN/VPN using Owner → Inference host, select profile, test models, then
  set per-purpose model/context routes in the Page's text connection. Never expose
  unauthenticated Ollama publicly. Benchmark stronger writers on the same evidence;
  do not assume model size, GPU usage or higher temperature proves accuracy.
- Follow `INFERENCE_QUALITY.md` and `EDITORIAL_POLICY.md`. Meta policy pages may
  require login; check current Page/account eligibility in Professional Dashboard.

## Continue efficiently

Do not rerun known failing 4B experiments merely to obtain a green result. Read
the private run metadata first. The next substantive newsroom step is a stronger-
model benchmark with human scoring on multiple niches and numerical/negation
adversarial cases, preserving publication holds. Source-relative date resolution
and auditable media licensing need further work; do not claim every Meta policy
is automatically enforced. For the broader SaaS scope consult the relevant
sections of `MULTI_TENANT_PLAN.md` and `PLATFORM_ROADMAP.md`, treating their dated
items as plans until verified. When changing inference host, review the existing
operator CPU/context overrides; remote CPUs are not capped by this worker's count.

## Profile/content upgrade — November 13 (local source)

- Backend fairness: `queue-scheduler.mjs` claims the least recently served
  workspace/profile preparation turn; urgent/news preference stays within that
  turn. Uses persisted started_at with heartbeat_at fallback because interrupted
  text recovery/restart clears started_at. Failed/deferred attempts consume turns.
  Redis preparation IDs wake the same SQL scheduler; delivery retains exact IDs,
  due times and its independent lane. No per-profile prompts/settings, source
  rules, publishing gaps, single-inference limit or emergency guard changed.
  Focused SQL QA:12 checks passed using disposable PGlite via PGLITE_MODULE;
  seven related planner/queue/news/window/buffer/resource test files also passed.
  No live credentials/models/publication used. Equal turns do not promise equal elapsed time.
  No runtime restart/deployment or live Redis integration was performed here.

- Requested multi-entity/profile isolation and Preparing/Needs attention repair.
  Runbook: `docs/PROFILE_CONTENT_UPGRADE.md`; migrations SQL017, SQL018, SQL019.
- Canonical `posts.content_status` is separate from delivery `posts.status`.
  Post/task triggers atomically classify active preparation, review and errors;
  uncertain/publishing/manual receipts keep their existing reconciliation state.
- Overview counts and content lists use the canonical classification, with
  repeatable-read snapshots. Authenticated finite SSE revision frames reconnect
  every3s through the buffered bridge; pulse remains the fallback/task telemetry.
- This coding task has not migrated the live database, restarted the worker,
  deployed the UI or submitted real inference, website writes or social posts.
  Isolated PostgreSQL-WASM migration/lifecycle/RLS checks passed; complete
  credentialed API/browser regression against creator_test is still separate.
- Final portable suite: 257 passed; React/Vite build passed. All19 migrations,
  named defaults, old personal INSERT compatibility, lifecycle and runtime-role
  tenant isolation passed in disposable PostgreSQL-WASM (no live credentials).
- Workflow selector: TEXT / PHOTO_CAPTION / VIDEO_REELS in isolated profile
  config; explicit setting supersedes old reels presets. Personal defaults PHOTO.
  Editable regeneration clears stale media/approval; unresolved receipts remain
  protected. Video captions follow language; narration/overlays remain Bengali.
- Isolated mocked browser smoke passed: workflow/studio settings, phase waves,
  profile task scoping, pause/reduced motion, typography payload, optimistic
  rollback and 390/768/1280 layouts; zero JS errors or API writes. This does not
  replace the credentialed creator_test regression above.

## Resumed profile release — November 13

- Owner authorized main/Vercel release using existing deployment workflow. Existing
  dashboard prompts, languages, presets and workflow choices must be preserved.
- SQL018/019 now add schema/constraints without backfilling profile configuration
  or changing existing language; supersedes named-default migration notes above.
  New profiles still receive creation defaults; explicit workflow edits remain.
- Settings JSON is merged before validation so omitted prompt/settings fields
  survive saves; explicit edits/clears are honored. No live settings write made.
- Preparation claims use least-recently-served profile turns, including failed
  and deferred work; delivery keeps priority/deadlines. Redis preparation IDs
  wake the SQL scheduler. One model/inference and emergency guard remain. Equal
  turns are not equal elapsed task time. Disposable SQL fairness checks pass.
- Motion/layout polish uses reduced-motion support, persistent mounted settings
  panels, responsive studio and personal-profile naming.
- Production worker/database are on another machine behind Cloudflare. The checked
  in GitHub workflow builds/tests/deploys Vercel frontend and proxy only; no remote
  worker updater or DB migration step is configured there. Backend activation
  requires SQL017–019 and a graceful restart on that machine. Health now exposes
  contentLifecycleVersion/profileWorkflowVersion to distinguish source activation.
- Final resumed validation:261 portable checks pass (one optional SQL test skipped
  in that runner, separately passed all12 fairness checks with PGlite);63 root
  tests, both builds and all19 migration/lifecycle/isolation checks pass. Mocked
  Chrome at320/390/768/1280 verifies exact supported manual prompt payloads,
  unsaved edits, Profile labels, reduced motion and pause; zero JS errors and
  real API requests. Existing GitHub/Vercel workflow files remain unchanged.
- Release6bc0071 pushed to main. Existing Actions43302756707 test+deploy SUCCESS;
  production deployment dpl_FUqzCy1ELSUcxofDNE6iE3Sd5BU9 READY at
  https://echolinkbd.vercel.app. Native Git deployment also READY. Live HTML and
  app-CGLpkk04.js verified with workflow/Profile/pause markers; anonymous state401.
  Worker health remains version2 without new feature markers: remote backend
  activation/migrations are still pending, and no restart was performed here.
