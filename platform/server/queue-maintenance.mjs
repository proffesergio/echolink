import {APPROVAL_FILTER_SQL,ATTENTION_FILTER_SQL} from '../shared/content-status.mjs';
import {newsFreshnessProblem} from './news-timing.mjs';

export const queuePolicy=rule=>({enabled:rule?.queue_policy?.enabled!==false,maxHeld:Math.max(1,Math.min(100,Number(rule?.queue_policy?.maxHeld)||20)),retryLimit:Math.max(0,Math.min(2,Number(rule?.queue_policy?.retryLimit??2))),retentionHours:Math.max(1,Math.min(168,Number(rule?.queue_policy?.retentionHours)||24))});
export const managedQueue=(page,rule)=>!!rule?.enabled&&page.active&&!page.require_review&&['news','ecommerce'].includes(page.kind);
// All channels/receipts are protected. A failed preflight before submission is
// eligible for fresh preparation; a started/unknown/confirmed delivery is not.
export const safeQueueCandidateSQL=`p.workspace_id=$1 AND p.page_id=$2
 AND p.archived_at IS NULL AND p.deleted_at IS NULL
 AND p.status IN ('draft','review','failed','rejected') AND p.last_error IS NOT NULL
 AND p.published_at IS NULL AND p.website_url IS NULL AND p.fb_post_id IS NULL AND p.manual_url IS NULL
 AND NOT COALESCE(p.seo->'safety'->>'requiresHuman'='true',false)
 AND NOT (${APPROVAL_FILTER_SQL})
 AND (p.seo ? 'research' OR p.seo ? 'catalogBatch' OR EXISTS(SELECT 1 FROM creator.tasks origin WHERE origin.workspace_id=p.workspace_id AND origin.post_id=p.id AND origin.input ? 'pipeline'))
 AND NOT EXISTS(SELECT 1 FROM creator.tasks t WHERE t.workspace_id=p.workspace_id AND t.post_id=p.id AND (t.status IN ('queued','running') OR (t.kind IN ('publish','publish_instagram','manual_handoff') AND t.status='unknown')))
 AND NOT EXISTS(SELECT 1 FROM creator.publication_deliveries d WHERE d.workspace_id=p.workspace_id AND d.post_id=p.id AND d.status IN ('running','unknown','confirmed','published'))
 AND NOT EXISTS(SELECT 1 FROM creator.publish_attempts a WHERE a.workspace_id=p.workspace_id AND a.post_id=p.id AND a.outcome IN ('started','unknown','published'))
 AND NOT EXISTS(SELECT 1 FROM creator.social_deliveries s WHERE s.workspace_id=p.workspace_id AND s.post_id=p.id AND s.status IN ('preparing','publishing','unknown','published'))
 AND NOT EXISTS(SELECT 1 FROM creator.usage_reservations r WHERE r.workspace_id=p.workspace_id AND r.post_id=p.id AND r.status IN ('unknown','consumed'))
 AND NOT EXISTS(SELECT 1 FROM creator.activity a WHERE a.workspace_id=p.workspace_id AND a.resource_id=p.id::text AND a.action IN ('post.approved','post.safety_preparation_allowed'))`;

export function recoveryDecision(post,page,policy,{now=new Date()}={}){
 const tries=Number(post.seo?.queueRecovery?.attempts)||0,error=post.last_error||'';
 if(post.approved_version!=null&&!/product facts or photo changed|catalogue price changed/i.test(error))return 'protected';
 if(page.kind==='news'&&newsFreshnessProblem(page,post,{now}))return 'archive';
 if(tries>=policy.retryLimit)return 'hold';
 // Retry existing products against current facts, never revive failed news by
 // deleting an editorial warning or automatically approving unchanged copy.
 const repairable=page.kind==='ecommerce'&&!!post.product_id&&/product facts or photo changed|catalogue price changed|Automatic source check needs correction|all three content sections|caption reached the local output limit/i.test(error);
 if(!repairable)return 'hold';
 const after=Date.parse(post.seo?.queueRecovery?.nextAt);
 return Number.isFinite(after)&&after>+now?'wait':'retry';
}
export function failureCooldown(tasks,{now=new Date()}={}){
 const latest=tasks.slice(0,5);
 if(latest.length<5||latest.some(t=>t.status==='succeeded'&&!t.result?.hold))return null;
 const end=Date.parse(latest[0].finished_at)+15*60000;
 return Number.isFinite(end)&&end>+now?new Date(end):null;
}

// Called under the workspace lock. Archives preserve source/product hashes,
// assets, errors and attempts; these records remain inspectable/restorable.
export async function maintainPageQueue(db,w,page,rule,{enqueue,capacity,audit,actor=null,now=new Date(),recover=true}={}){
 const policy=queuePolicy(rule),result={archived:0,retried:0};
 if(!managedQueue(page,rule)||!policy.enabled)return result;
 const posts=(await db.query(`SELECT p.* FROM creator.posts p WHERE ${safeQueueCandidateSQL} ORDER BY p.created_at DESC,p.id DESC LIMIT 1000 FOR UPDATE OF p SKIP LOCKED`,[w,page.id])).rows;
 const busy=(await db.query("SELECT 1 FROM creator.tasks WHERE workspace_id=$1 AND page_id=$2 AND kind IN ('generate','write_article','creative','aggregate') AND status IN ('queued','running') LIMIT 1",[w,page.id])).rowCount;
 const archive=[];let kept=0;
 for(const post of posts){
  const decision=recoveryDecision(post,page,policy,{now});if(decision==='protected')continue;
  if(recover&&!busy&&!result.retried&&decision==='retry'){
   await capacity(db,w);
   const attempts=(Number(post.seo?.queueRecovery?.attempts)||0)+1,nextAt=new Date(+now+(attempts===1?15:120)*60000).toISOString();
   await db.query("UPDATE creator.usage_reservations SET status='released',updated_at=now() WHERE workspace_id=$1 AND post_id=$2 AND status='reserved'",[w,post.id]);
   await db.query("UPDATE creator.posts SET status='draft',approved_version=NULL,planned_at=NULL,scheduled_at=NULL,seo=(seo-'bundleDraft')||jsonb_build_object('queueRecovery',$3::jsonb),updated_at=now() WHERE workspace_id=$1 AND id=$2",[w,post.id,{attempts,nextAt,priorError:post.last_error,at:now.toISOString()}]);
   await enqueue(db,w,'generate',{pageId:page.id,postId:post.id,input:{pipeline:{ruleId:rule.id,makeCreative:rule.make_creative,autoPublish:rule.auto_publish},queueRecovery:true}});result.retried++;continue;
  }
  if((decision==='wait'||decision==='retry')&&kept<policy.maxHeld){kept++;continue;}
  if(decision==='archive'||+new Date(post.created_at)<+now-policy.retentionHours*3600000||kept>=policy.maxHeld)archive.push(post.id);else kept++;
 }
 if(archive.length){
  await db.query("UPDATE creator.usage_reservations SET status='released',updated_at=now() WHERE workspace_id=$1 AND post_id=ANY($2::uuid[]) AND status='reserved'",[w,archive]);
  await db.query("UPDATE creator.posts SET archived_at=now(),planned_at=NULL,scheduled_at=NULL,seo=seo||jsonb_build_object('queueArchive',jsonb_build_object('at',now(),'reason','Automatic queue maintenance: stale or excess routine hold; history preserved.')),updated_at=now() WHERE workspace_id=$1 AND id=ANY($2::uuid[])",[w,archive]);result.archived=archive.length;
 }
 if(result.archived||result.retried)await audit(db,w,actor,'queue.maintained','page',page.id,{...result,policy});
 return result;
}

export async function queueSummary(db,w,page,rule){
 const counts=(await db.query(`SELECT count(*) FILTER(WHERE ${ATTENTION_FILTER_SQL})::int AS attention,
 count(*) FILTER(WHERE (${safeQueueCandidateSQL}) AND (p.approved_version IS NULL OR p.last_error ~* 'product facts or photo changed|catalogue price changed'))::int AS routine,
 count(*) FILTER(WHERE p.status='scheduled')::int AS scheduled,
 min(p.scheduled_at) FILTER(WHERE p.status='scheduled') AS next_at,
 max(p.published_at) AS last_published FROM creator.posts p WHERE p.workspace_id=$1 AND p.page_id=$2 AND p.archived_at IS NULL AND p.deleted_at IS NULL`,[w,page.id])).rows[0];
 return {pageId:page.id,name:page.name,managed:managedQueue(page,rule),policy:queuePolicy(rule),...counts,protected:Math.max(0,counts.attention-counts.routine),message:rule?.last_message,nextCheck:rule?.next_run_at};
}
