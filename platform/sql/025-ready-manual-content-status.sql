BEGIN;
-- ready_manual (personal-profile handoff prepared) is a booked, ready state,
-- not an attention item: classify it SCHEDULED alongside scheduled/publishing
-- so it leaves the approval/hold queue while remaining in Ready to share.
CREATE OR REPLACE FUNCTION creator.classify_content(p creator.posts) RETURNS creator.content_status LANGUAGE sql STABLE SET search_path=pg_catalog,creator AS $$
 SELECT CASE
 WHEN p.status='published' THEN 'PUBLISHED'
 WHEN p.status='failed' THEN 'FAILED'
 WHEN p.status='unknown' THEN 'NEED_ATTENTION'
 WHEN p.status IN ('scheduled','publishing','ready_manual') THEN 'SCHEDULED'
 WHEN p.status='approved' AND p.approved_version IS NOT NULL AND p.approved_version=p.version THEN 'APPROVED'
 WHEN p.last_error IS NOT NULL
   OR p.seo->'safety'->>'requiresHuman'='true'
   OR jsonb_array_length(CASE WHEN jsonb_typeof(p.seo->'editorialWarnings')='array' THEN p.seo->'editorialWarnings' ELSE '[]'::jsonb END)>0 THEN 'NEED_ATTENTION'
 WHEN EXISTS(SELECT 1 FROM creator.tasks t WHERE t.workspace_id=p.workspace_id AND t.post_id=p.id AND t.kind IN ('generate','write_article','creative','render_reel') AND t.status IN ('queued','running')) THEN 'PREPARING'
 WHEN p.status='review' THEN 'NEED_ATTENTION'
 WHEN p.status='approved' THEN 'APPROVED'
 ELSE 'DRAFT' END::creator.content_status
$$;
UPDATE creator.posts p SET content_status=creator.classify_content(p) WHERE p.status='ready_manual';
INSERT INTO creator.migrations(name) VALUES('025-ready-manual-content-status.sql');
COMMIT;
