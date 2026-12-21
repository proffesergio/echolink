import {createHash} from 'node:crypto';
import {articleDetails} from './catalog.mjs';
import {articleText} from './news-article.mjs';
import {storySimilarity} from './news-research.mjs';
export const NEWS_COMMENT_CTA='বিস্তারিত জানতে প্রথম কমেন্টে দেওয়া লিংকে সম্পূর্ণ প্রতিবেদন পড়ুন।';
const BEAT_TAGS=[[/বাংলাদেশ|ঢাকা/u,'#বাংলাদেশ'],[/বিশ্ব|আন্তর্জাতিক|জাতিসংঘ/u,'#বিশ্বসংবাদ'],[/ক্রিকেট/u,'#ক্রিকেট'],[/ফুটবল/u,'#ফুটবল'],[/ব্যবসা|বাণিজ্য|অর্থনীতি|বাজার/u,'#ব্যবসা'],[/প্রযুক্তি|এআই|ইন্টারনেট/u,'#প্রযুক্তি'],[/শিক্ষা|বিশ্ববিদ্যালয়/u,'#শিক্ষা'],[/স্বাস্থ্য|হাসপাতাল|চিকিৎসা/u,'#স্বাস্থ্য'],[/রাজনীতি|সরকার|সংসদ/u,'#রাজনীতি'],[/আবহাওয়া|বন্যা|ঘূর্ণিঝড়/u,'#আবহাওয়া']];
export function newsSocialCaption(raw,page){
 const tags=[...new Set(String(raw||'').match(/#[\p{L}\p{M}\p{N}_]+/gu)||[])].slice(0,3);
 const prose=articleText(raw).replace(/\[Part[^\]]*\]/g,'').split(/(?<=[।!?])\s+|\n+/u).filter(s=>s.trim()&&!/প্রথম কমেন্ট|কমেন্টে.*লিংক|first comment/iu.test(s)&&!s.trim().endsWith('?')).slice(0,2).join(' ').trim();
 const cta=page.website_publishing&&page.creative_policy?.linkComments?.enabled?NEWS_COMMENT_CTA:'';
 // Page tag first, then beat tags actually present in the story (specific
 // beats outperform generic ones), then generic news tags as filler.
 // Caption validation requires exactly three final hashtags, so relevance
 // decides which three survive rather than raising the count.
 const push=tag=>{if(tag.length>1&&tags.length<3&&!tags.includes(tag))tags.push(tag);};
 push('#'+String(page.name||'সংবাদ').replace(/[^\p{L}\p{M}\p{N}_]/gu,''));
 for(const [pattern,tag] of BEAT_TAGS)if(pattern.test(prose))push(tag);
 for(const tag of ['#সংবাদ','#বাংলাসংবাদ','#খবর'])push(tag);
 return [prose,cta,tags.join(' ')].filter(Boolean).join('\n\n');
}
export async function collectReportEvidence(post,{read=articleDetails,additionalSources=[],singleSource=false}={}){
 const cached=post.seo?.reportEvidence;
 const priorArticles=(cached?.sources||[]).filter(s=>s.extraction&&s.extraction!=='feed_only').map(s=>({...s,excerpt:s.text,completeBody:String(s.text||'').length<24000,fetchedAt:cached.collectedAt}));
 const candidates=(singleSource?[]:[...(post.seo?.research?.sources||[]),...additionalSources,...priorArticles]).map(s=>{const previous=priorArticles.find(p=>p.url===s.url);return previous?{...s,extraction:previous.extraction,excerpt:previous.excerpt,completeBody:previous.completeBody,fetchedAt:previous.fetchedAt}:s;}).filter(s=>s.url===post.source_url||storySimilarity(post.title,s.title)>=.72),urls=[...new Set([post.source_url,...candidates.map(s=>s.url)].filter(Boolean))].slice(0,singleSource?1:2),signature=createHash('sha256').update('extraction-v5-brief:'+JSON.stringify(urls)).digest('hex');
 if(post.seo?.reportEvidence?.signature===signature&&Date.now()-Date.parse(post.seo.reportEvidence.collectedAt)<6*3600000)return post;
 const sources=[];let body=post.body||'';
 for(const url of urls){const prior=candidates.find(s=>s.url===url);let text=url===post.source_url?body:prior?.excerpt||prior?.body||'',extraction='feed_only';
  if(prior?.completeBody&&prior.extraction&&prior.extraction!=='feed_only'&&Date.now()-Date.parse(prior.fetchedAt)<6*3600000){text=prior.excerpt;extraction=prior.extraction;}
  else try{const report=await read({title:prior?.title||post.title,url,body:text});if(report.extraction&&report.extraction!=='feed_only'||report.body?.length>text.length){text=report.body;extraction=report.extraction||'article_read';}}catch{}
  if(url===post.source_url)body=text;
  sources.push({title:prior?.title||post.title,url,text:String(text).slice(0,24000),extraction});
 }
 return {...post,body,seo:{...post.seo,reportEvidence:{signature,collectedAt:new Date().toISOString(),sources}}};
}
export {generateNewsReport,generateNewsSocial} from './news-report-writer.mjs';
