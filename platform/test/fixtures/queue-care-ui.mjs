import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
export const news='11111111-1111-4111-8111-111111111111',shop='22222222-2222-4222-8222-222222222222';
export async function queuePreview(){
 const root=resolve(process.env.QUEUE_UI_BUILD_DIR||fileURLToPath(new URL('../../dist/',import.meta.url))),policy={enabled:true,maxHeld:20,retryLimit:2,retentionHours:24};
 const page={active:true,require_review:false,fb_verified:true,kind:'news',entity_type:'BUSINESS_PAGE',destination_type:'facebook_page',brand:{},creative_policy:{},profile_config:{},language:'Bangla',timezone:'Asia/Dhaka',daily_cap:50,gap_minutes:20,window_start:'00:00',window_end:'00:00'};
 const post={id:'33333333-3333-4333-8333-333333333333',page_id:news,type:'original',title:'A small idea, every day',body:'Isolated browser fixture only.',caption:'Set aside time today to learn something new. Write down one useful idea and share it in your own words. #Learning #CreativePractice #Education',status:'review',content_status:'NEED_ATTENTION',last_error:'Isolated editorial review fixture; never submitted for publication.',version:1,seo:{},creative:{},created_at:new Date().toISOString(),updated_at:new Date().toISOString()};
 const pages=[{...page,id:news,name:'Noble Seek',kind:'news'},{...page,id:shop,name:'Fabrything',kind:'ecommerce'}];
 const summaries=Object.fromEntries(pages.map((p,i)=>[p.id,{pageId:p.id,name:p.name,managed:true,policy:{...policy},attention:i?21:28,routine:20,protected:i?1:8,scheduled:i?15:2,next_at:new Date(Date.now()+600000).toISOString(),message:i?'Calendar buffer is healthy. Generation is resting until the next refill.':'The next two news slots are supplied. Checking again in one minute.'}]));
 const state={actor:{name:'Local preview',role:'admin',email_verified:true},workspace:{id:'isolated-queue-ui',onboarded:true,name:'Isolated preview'},pages,posts:[post],tasks:[],editorialCounts:{review:0,attention:49,preparing:0},pageEditorialCounts:[{page_id:news,review:0,attention:28,preparing:0},{page_id:shop,review:0,attention:21,preparing:0}],connections:[],websites:[],feeds:[],products:[],calendar:[],automation_rules:pages.map(p=>({id:p.id,page_id:p.id,enabled:true,name:p.name+' routine',queue_policy:{...policy}})),campaigns:[],ad_drafts:[],activity:[],providers:[],plans:[],payments:[],pageMirrors:[],entitlements:{plan_name:'Preview',posts_remaining:100},telemetry:{contentRevision:'preview'},capabilities:{contentLifecycleVersion:2,queueCareVersion:1,profileWorkflowVersion:1,commerceDesignVersion:8}};
 const control={writes:[],unexpectedWrites:[],reads:[],queueReads:[],errors:{},delay:0,writeDelay:0,rejectWrite:false};
 const server=createServer(async(req,res)=>{try{
  const url=new URL(req.url,'http://preview'),json=(data,status=200)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(data));};
  if(url.pathname==='/__fixture')return json(control);
  if(url.pathname.startsWith('/api/')){
   if(url.pathname==='/api/state')return json(state);
   if(url.pathname==='/api/public')return json({identity:{},contentLifecycleVersion:2});
   if(url.pathname==='/api/pulse')return json({revision:'preview',tasks:[],at:new Date().toISOString()});
   if(url.pathname==='/api/content-events'){res.writeHead(200,{'content-type':'text/event-stream'});res.end('retry: 60000\n\n');return;}
   if(url.pathname==='/api/posts'){control.reads.push(Object.fromEntries(url.searchParams));return json({posts:url.searchParams.get('bucket')?[]:[post],total:url.searchParams.get('bucket')?0:1,hasMore:false});}
   const match=url.pathname.match(/^\/api\/pages\/([a-f0-9-]+)\/queue-care$/);
   if(match){const id=match[1];if(!summaries[id])return json({error:'Unknown fixture profile'},404);
    if(req.method==='GET'){control.queueReads.push(id);const data=structuredClone(summaries[id]);if(control.delay)await new Promise(r=>setTimeout(r,control.delay));return control.errors[id]?json({error:'Fixture connection unavailable'},503):json(data);}
    let body='';for await(const b of req)body+=b;const input=JSON.parse(body);control.writes.push({id,input});if(control.writeDelay)await new Promise(r=>setTimeout(r,control.writeDelay));if(control.rejectWrite)return json({error:'Fixture save rejected'},403);
    if(input.action==='policy')summaries[id].policy=input.policy;
    else if(input.action==='run'){summaries[id].routine=Math.max(0,summaries[id].routine-2);summaries[id].attention=Math.max(0,summaries[id].attention-2);}
    else return json({error:'Unexpected action'},400);
    return json({...summaries[id],result:{message:input.action==='policy'?'Queue controls saved.':'Archived 2 routine holds; queued 1 checked recovery.'}});
   }
   if(req.method!=='GET'){control.unexpectedWrites.push(url.pathname);return json({error:'Fixture refuses this mutation'},405);}
   return json([]);
  }
  let path=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!path.startsWith(root+sep))return json({},404);
  let body=await readFile(path);if(path.endsWith('index.html'))body=Buffer.from(body.toString().replace('<head>',"<head><script>localStorage.setItem('echolink.activePage','all')</script>"));
  res.writeHead(200,{'content-type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml'})[extname(path)]||'application/octet-stream'});res.end(body);
 }catch(error){res.writeHead(500);res.end('Isolated fixture failed');}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));return {server,state,summaries,control,url:'http://127.0.0.1:'+server.address().port+'/?view=attention'};
}
