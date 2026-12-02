# NobleSeek live update — 2026-12-02

## Requested work

- [x] Populate the article-detail sidebar's **Latest** tab from the public news list instead of leaving it empty.
- [x] Add a compact related-news rail to make the article detail sidebar useful throughout the page.
- [x] Add a conditional sidebar skyscraper placement. It renders only when its configured inventory is available; no placeholder or invented ad is shown.
- [x] Remove the current brief writer's artificial minimum/maximum article word gate. Evidence, originality, attribution, chronology, complete-paragraph and independent-review checks remain required.
- [x] Confirm the latest-first, two-source evidence limit already applies to automatic NobleSeek research.
- [x] Run focused frontend, newsroom, scheduling and Instagram receipt-safety tests; run both production builds.
- [ ] Deploy the NobleSeek frontend and gracefully restart the EchoLink worker after the final release check.
- [blocked] Enable NobleSeek Instagram publishing. The existing token's read-only linked-account discovery received Meta Graph API error `10`; no destination was enabled and no post was queued. Reauthorize the saved Page connection with a Page-capable token for the selected Page and the needed Page/Instagram scopes, then re-run the connection action. The existing delivery flow will publish an image only after confirmed Facebook delivery and will preserve uncertain receipts.

## Boundaries

- No historical post, website article, Facebook receipt, Instagram receipt or held review item is republished, retried, archived or deleted.
- The additional ad placement is configuration driven. Supplying an inventory key remains a separate ad-operations decision.
- The worker still permits one local inference call/model at a time and keeps the emergency memory guard enabled.
