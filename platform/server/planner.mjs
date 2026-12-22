import {contentWorkflow,workflowPublicationProblem} from '../shared/content-workflow.mjs';
import {automaticDestination,websiteDestination,websiteConfigurationProblem} from '../shared/destinations.mjs';
import {AppError} from './errors.mjs';
import {audit} from './db.mjs';
import {reservePublication,entitlements,releasePublication} from './quotas.mjs';
import {nextSlot,publishGate,bookings,slotProblem,usableBookings} from './scheduling.mjs';
export function readyForApproval(post,page){
 if(page){const problem=workflowPublicationProblem(page,post);if(problem)throw new AppError(409,problem,'content_workflow');}
 if(!post.caption?.trim())throw new AppError(400,'Generate or write the caption before approval.');
 if((!page||contentWorkflow(page)!=='TEXT')&&(post.creative.sourceImage||['image','product_sale','reel'].includes(post.type))&&!post.creative.assetId&&!(post.seo?.contentEngine?.textOnlyFallback&&post.caption?.trim()))throw new AppError(409,'Design and review the image before approval.');
}
export async function approve(db,w,actor,post,{version,confirmWarnings=false,automatic=false}={}){
 if(version!==undefined&&version!==post.version)throw new AppError(409,'This draft changed. Refresh and review its latest caption and image.','version_changed');
 if(post.seo?.safety?.requiresHuman&&(automatic||!actor))throw new AppError(409,'This sensitive content requires a human review and explicit approval.');
 const page=(await db.query('SELECT * FROM creator.pages WHERE workspace_id=$1 AND id=$2',[w,post.page_id])).rows[0];readyForApproval(post,page);if(post.seo.editorialWarnings?.length&&!confirmWarnings)throw new AppError(409,'Review the editorial warnings and confirm before approval.');
 await db.query("UPDATE creator.posts SET status='approved',approved_version=version,updated_at=now() WHERE workspace_id=$1 AND id=$2",[w,post.id]);await audit(db,w,actor,automatic?'post.auto_authorized':'post.approved','post',post.id,{warningsAcknowledged:confirmWarnings,automatic});return {...post,status:'approved',approved_version:post.version};
}
export async function queuePublication(db,w,actor,page,post,{at,autoPick=false,approveCurrent=false,version,confirmWarnings=false,planOnly=false,spread=false,target,ignoreTaskId=null,fallbackToSlot=false}={}){
 if(post.deleted_at||post.archived_at||['published','publishing','unknown'].includes(post.status))throw new AppError(409,'This post cannot be queued. Restore or reconcile it first.');
 if(version!==undefined&&version!==post.version)throw new AppError(409,'The post changed. Refresh and review the latest version.','version_changed');
 const profile=page.destination_type==='facebook_profile';
 if(!planOnly&&(!page.active||!automaticDestination(page)))throw new AppError(409,'Enable and connect this publishing destination first.');
 if(websiteDestination(page)){const problem=websiteConfigurationProblem(page);if(problem)throw new AppError(409,problem);const site=(await db.query("SELECT s.connector,c.provider,c.status FROM creator.websites s JOIN creator.connections c ON c.workspace_id=s.workspace_id AND c.id=s.connection_id WHERE s.workspace_id=$1 AND s.id=$2",[w,page.website_id])).rows[0];if(site?.connector!=='fabrything_blog'||site.provider!=='fabrything_blog'||site.status!=='connected')throw new AppError(409,'Test the journal website connection before scheduling.');}
 const plan=await entitlements(db,w);
 if(autoPick)at=await nextSlot(db,w,page,{postId:post.id,from:at||new Date(Date.now()+60000),until:new Date(plan.period_end),spread,target});
 if(!at||!Number.isFinite(+at))throw new AppError(400,'Choose a valid posting time.');
 if(+at>=new Date(plan.period_end))throw new AppError(402,'Choose a time within your active plan period.');
 if((await db.query("SELECT id FROM creator.tasks WHERE workspace_id=$1 AND post_id=$2 AND status IN ('queued','running') AND (kind NOT IN ('publish','manual_handoff') OR status='running') AND ($3::uuid IS NULL OR id<>$3) LIMIT 1",[w,post.id,ignoreTaskId])).rowCount)throw new AppError(409,'Wait for caption or image preparation to finish before scheduling this post.');
 let conflict=slotProblem(page,usableBookings(page,await bookings(db,w,page.id,post.id)),at);if(conflict&&fallbackToSlot){at=await nextSlot(db,w,page,{postId:post.id,from:new Date(Date.now()+60000),until:new Date(plan.period_end)});conflict=null;}if(conflict)throw new AppError(409,'That slot conflicts with this Page’s window, daily target or another post. Use the next available slot.',conflict);
 await db.query("UPDATE creator.tasks SET status='canceled',phase='Schedule updated',finished_at=now() WHERE workspace_id=$1 AND post_id=$2 AND kind IN ('publish','manual_handoff') AND status='queued'",[w,post.id]);
 if(planOnly){await releasePublication(db,w,post.id);await db.query("UPDATE creator.posts SET planned_at=$3,scheduled_at=NULL,status=CASE WHEN approved_version=version THEN 'approved' ELSE 'review' END,updated_at=now() WHERE workspace_id=$1 AND id=$2",[w,post.id,at]);return {ok:true,planned:true,plannedAt:at,message:page.require_review?'Calendar slot prepared. Publication waits for your approval.':'Calendar slot prepared. Publication resumes when this Page is enabled and connected.'};}
 const automatic=!page.require_review&&!post.seo?.safety?.requiresHuman;
 if(post.approved_version!==post.version){if(!approveCurrent&&!automatic)throw new AppError(409,'Review this post and choose Approve & schedule.');post=await approve(db,w,actor,post,{version,confirmWarnings:confirmWarnings||automatic,automatic});}
 await publishGate(db,w,page,post,{now:at});await reservePublication(db,w,post.id,at);
 await db.query("UPDATE creator.posts SET status='scheduled',planned_at=$3,scheduled_at=$3,last_error=NULL,updated_at=now() WHERE workspace_id=$1 AND id=$2",[w,post.id,at]);
 const task=(await db.query("INSERT INTO creator.tasks(workspace_id,page_id,post_id,kind,not_before,phase,input) VALUES($1,$2,$3,$6,$4,'Scheduled for publication',$5) RETURNING *",[w,page.id,post.id,at,JSON.stringify({websitePublishing:!profile&&page.website_publishing&&['news','blog'].includes(post.type),hasPhoto:!!post.creative.assetId,pageName:page.name}),profile?'manual_handoff':'publish'])).rows[0];
 await audit(db,w,actor,'post.scheduled','post',post.id,{at,manualProfileHandoff:profile});return {...task,message:profile?'Scheduled for a manual profile handoff. EchoLink will prepare the caption and image; you publish them on Facebook.':+at>Date.now()+60000?'Scheduled. Follow delivery in the calendar and Activity.':'Publication queued. Follow its progress in Activity.'};
}
