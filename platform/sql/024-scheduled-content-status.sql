BEGIN;
-- A manually approved + scheduled post must classify as SCHEDULED even when
-- editorial warnings were confirmed at approval. Previously the hold check
-- ran before the scheduled branch, demoting booked posts to NEED_ATTENTION
-- so they vanished from the Scheduled tab. Transport uncertainty
-- (unknown/ready_manual) still wins over scheduling.
CREATE OR REPLACE FUNCTION creator.classify_content(p creator.posts) RETURNS creator.content_status LANGUAGE sql STABLE SET search_path=pg_catalog,creator AS $$
 SELECT CASE
 WHEN p.status='published' THEN 'PUBLISHED'
 WHEN p.status='failed' THEN 'FAILED'
 WHEN p.status IN ('unknown','ready_manual') THEN 'NEED_ATTENTION'
 WHEN p.status IN ('scheduled','publishing') THEN 'SCHEDULED'
 WHEN p.status='approved' AND p.approved_version IS NOT NULL AND p.approved_version=p.version THEN 'APPROVED'
 WHEN p.last_error IS NOT NULL
   OR p.seo->'safety'->>'requiresHuman'='true'
   OR jsonb_array_length(CASE WHEN jsonb_typeof(p.seo->'editorialWarnings')='array' THEN p.seo->'editorialWarnings' ELSE '[]'::jsonb END)>0 THEN 'NEED_ATTENTION'
 WHEN EXISTS(SELECT 1 FROM creator.tasks t WHERE t.workspace_id=p.workspace_id AND t.post_id=p.id AND t.kind IN ('generate','write_article','creative','render_reel') AND t.status IN ('queued','running')) THEN 'PREPARING'
 WHEN p.status='review' THEN 'NEED_ATTENTION'
 WHEN p.status='approved' THEN 'APPROVED'
 ELSE 'DRAFT' END::creator.content_status
$$;
-- Backfill only classification; never reset delivery status, tokens or receipts.
UPDATE creator.posts p SET content_status=creator.classify_content(p);
INSERT INTO creator.migrations(name) VALUES('024-scheduled-content-status.sql');
COMMIT;
