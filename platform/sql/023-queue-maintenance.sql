BEGIN;
ALTER TABLE creator.automation_rules ADD COLUMN queue_policy jsonb NOT NULL DEFAULT '{"enabled":true,"maxHeld":20,"retryLimit":2,"retentionHours":24}'::jsonb
 CHECK(jsonb_typeof(queue_policy)='object');
CREATE INDEX posts_queue_maintenance ON creator.posts(workspace_id,page_id,created_at DESC) WHERE archived_at IS NULL AND deleted_at IS NULL AND last_error IS NOT NULL;
CREATE INDEX queue_human_approval_history ON creator.activity(workspace_id,resource_id) WHERE action IN ('post.approved','post.safety_preparation_allowed');
INSERT INTO creator.migrations(name) VALUES('023-queue-maintenance.sql');
COMMIT;
