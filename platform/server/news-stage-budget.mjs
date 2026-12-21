import {AppError} from './errors.mjs';
// Reviewer measured 226s on a real brief (Nov 12) against the old 180s
// cap, so it timed out on calls that would have finished; writer on this
// 4-thread PC under daytime RAM/CPU contention exceeds 240s even without
// grammar decoding (observed Dec 21). Budgets stay finite and shared.
export const NEWS_STAGE_BUDGETS=Object.freeze({news_article:330000,news_review:240000,total:720000});
export async function boundedNewsStage(run,{deadlineMs,purpose}={}){
 // The HTTP adapter owns cancellation; racing a promise would leave the model
 // consuming memory while the following task starts.
 if(deadlineMs<=0)throw new AppError(422,'The local news preparation time budget is exhausted. This source remains held; the queue can continue.','news_stage_timeout');
 try{return await run(deadlineMs);}catch(error){
  if(error.status!==504)throw error;
  throw new AppError(422,(purpose==='journal_review'?'Journal evidence review':purpose==='journal_article'?'Journal writing':purpose==='news_review'?'News evidence review':'News writing')+' exceeded its short local time budget. This source is retained; preparation can move to the next story.','news_stage_timeout');
 }
}
