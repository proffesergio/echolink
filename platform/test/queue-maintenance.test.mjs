import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {queuePolicy,managedQueue,recoveryDecision,failureCooldown,maintainPageQueue,safeQueueCandidateSQL,queueSummary} from '../server/queue-maintenance.mjs';
import {generateContentBundle} from '../server/content-bundle.mjs';
const now=new Date('2026-11-15T10:00:00Z'),page={kind:'news',aggregation_enabled:true,active:true,require_review:false};
test('queue controls keep personal, blog, paused and approval workflows untouched',()=>{
 for(const other of [{...page,require_review:true},{...page,active:false},{...page,kind:'blog'},{...page,kind:'creator'}])assert.equal(managedQueue(other,{enabled:true}),false);
 assert.equal(managedQueue(page,{enabled:true}),true);assert.equal(managedQueue(page,{enabled:false}),false);
 assert.deepEqual(queuePolicy({}),{enabled:true,maxHeld:20,retryLimit:2,retentionHours:24});assert.equal(queuePolicy({queue_policy:{retryLimit:0}}).retryLimit,0);
});
test('freshness and bounded recovery never turn factual holds into automatic approvals',()=>{
 const p={type:'news',source_url:'https://example.invalid/news',seo:{research:{sources:[{url:'https://example.invalid/news',publishedAt:'2026-11-14T09:59:00Z'}]}},last_error:'Source needs correction'};
 assert.equal(recoveryDecision(p,page,queuePolicy({}),{now}),'archive');
 assert.equal(recoveryDecision({...p,approved_version:1},page,queuePolicy({}),{now}),'protected');
 const commerce={...page,kind:'ecommerce'},product={product_id:'fixture',last_error:'The product facts or photo changed after generation.',approved_version:2,seo:{}};
 assert.equal(recoveryDecision(product,commerce,queuePolicy({}),{now}),'retry');
 assert.equal(recoveryDecision({...product,seo:{queueRecovery:{attempts:2}}},commerce,queuePolicy({}),{now}),'hold');
 assert.equal(recoveryDecision({...product,seo:{queueRecovery:{attempts:1,nextAt:'2026-11-15T10:15:00Z'}}},commerce,queuePolicy({}),{now}),'wait');
 assert.equal(recoveryDecision({last_error:'Unsupported fatality count',seo:{}},page,queuePolicy({}),{now}),'hold');
});
test('five consecutive preparation failures cool one profile for a bounded time',()=>{
 const failures=Array.from({length:5},()=>({status:'failed',finished_at:now.toISOString()}));
 assert.equal(failureCooldown(failures,{now}).toISOString(),'2026-11-15T10:15:00.000Z');
 assert.equal(failureCooldown(failures.slice(0,4),{now}),null);
 assert.equal(failureCooldown([{status:'succeeded',result:{},finished_at:now},...failures],{now}),null);
 assert.equal(failureCooldown(failures,{now:new Date(+now+15*60000)}),null);
});
test('routine product recovery uses current catalogue facts and zero model calls',async()=>{
 const product={title:'Cotton shirt',description:'Cotton fabric, regular fit, short sleeves.',available:true,price:500,currency:'BDT'};
 const result=await generateContentBundle({page:{name:'Fabrything',language:'Bilingual-Mix',creative_policy:{}},post:{type:'product_sale'},product,connection:{provider:'ollama',config:{}}},{catalogueOnly:true,complete:()=>{throw Error('Recovery must not call inference');}});
 assert.equal(result.warnings.length,0);assert.match(result.caption,/•/u);assert.match(result.caption,/আপডেটেড মূল্য/u);assert.ok(!result.caption.includes('500'));
});
test('safe queue maintenance against isolated PostgreSQL',{skip:!process.env.PGLITE_MODULE},async t=>{
 const {PGlite}=await import(process.env.PGLITE_MODULE),db=new PGlite();
 try{
  await db.exec('CREATE ROLE creator_runtime; CREATE ROLE creator_relay;');
  for(const f of (await readdir(new URL('../sql/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL('../sql/'+f,import.meta.url),'utf8'));
  const owner=(await db.query("INSERT INTO creator.accounts(auth_subject,email,name) VALUES('queue-care','queue-care@example.invalid','Fixture') RETURNING id")).rows[0].id;
  const w=(await db.query("INSERT INTO creator.workspaces(owner_id,name) VALUES($1,'Fixture') RETURNING id",[owner])).rows[0].id;
  const id=(await db.query("INSERT INTO creator.pages(workspace_id,name,niche,kind) VALUES($1,'News','Fixture','news') RETURNING id",[w])).rows[0].id;
  const rule={id:'11111111-1111-4111-8111-111111111111',enabled:true,queue_policy:{maxHeld:2,retentionHours:168}};
  const add=async({status='review',error='Editorial hold',seo={research:{}},approved=null,site=null,archived=null}={})=>(await db.query("INSERT INTO creator.posts(workspace_id,page_id,type,title,status,last_error,seo,approved_version,website_url,archived_at) VALUES($1,$2,'news','Fixture',$3,$4,$5,$6,$7,$8) RETURNING id",[w,id,status,error,seo,approved,site,archived])).rows[0].id;
  const safe=[];for(let n=0;n<7;n++)safe.push(await add());
  const human=await add({seo:{research:{},safety:{requiresHuman:true}}}),approval=await add({error:null}),approved=await add({approved:1}),published=await add({site:'https://example.invalid/published'}),active=await add(),unknown=await add(),manualApproval=await add(),confirmed=await add(),reserved=await add();
  await db.query("INSERT INTO creator.tasks(workspace_id,page_id,post_id,kind,status) VALUES($1,$2,$3,'generate','queued')",[w,id,active]);
  await db.query("INSERT INTO creator.tasks(workspace_id,page_id,post_id,kind,status) VALUES($1,$2,$3,'publish','unknown')",[w,id,unknown]);
  await db.query("INSERT INTO creator.activity(workspace_id,action,resource_type,resource_id) VALUES($1,'post.approved','post',$2)",[w,manualApproval]);
  await db.query("INSERT INTO creator.publication_deliveries(workspace_id,page_id,post_id,destination,status) VALUES($1,$2,$3,'website','confirmed')",[w,id,confirmed]);
  await db.query("INSERT INTO creator.usage_reservations(workspace_id,post_id,period_start,status) VALUES($1,$2,now(),'unknown')",[w,reserved]);
  const result=await maintainPageQueue(db,w,{...page,aggregation_enabled:false,id},rule,{now,recover:false,audit:async()=>{}});
  assert.equal(result.archived,5);
  const archived=(await db.query('SELECT id FROM creator.posts WHERE archived_at IS NOT NULL')).rows.map(p=>p.id);
  for(const protectedId of [human,approval,approved,published,active,unknown,manualApproval,confirmed,reserved])assert.ok(!archived.includes(protectedId));
  const summary=await queueSummary(db,w,{...page,id},rule);assert.ok(summary.protected>=5);assert.equal(summary.policy.maxHeld,2);
  await t.test('tenant and page boundaries are required in candidate selection',async()=>{
   const other=(await db.query("INSERT INTO creator.pages(workspace_id,name,niche,kind) VALUES($1,'Other','Fixture','news') RETURNING id",[w])).rows[0].id;
   assert.equal((await db.query(`SELECT p.id FROM creator.posts p WHERE ${safeQueueCandidateSQL}`,[w,other])).rows.length,0);
  });
  await t.test('failed product preflight recovers once; active retry cannot be duplicated',async()=>{
   const site=(await db.query("INSERT INTO creator.websites(workspace_id,name,url,kind,connector) VALUES($1,'Store','https://example.invalid','ecommerce','json_catalog') RETURNING id",[w])).rows[0].id;
   const product=(await db.query("INSERT INTO creator.products(workspace_id,website_id,external_id,title,url) VALUES($1,$2,'shirt','Cotton shirt','https://example.invalid/shirt') RETURNING id",[w,site])).rows[0].id;
   const commerce=(await db.query("INSERT INTO creator.pages(workspace_id,name,niche,kind) VALUES($1,'Store','Fixture','ecommerce') RETURNING id",[w])).rows[0].id;
   const post=(await db.query("INSERT INTO creator.posts(workspace_id,page_id,type,title,product_id,status,approved_version,last_error,seo) VALUES($1,$2,'product_sale','Cotton shirt',$3,'failed',1,'The product facts or photo changed after generation.','{\"catalogBatch\":{}}') RETURNING id",[w,commerce,product])).rows[0].id;
   const enqueue=async(_db,_w,kind,options)=>db.query('INSERT INTO creator.tasks(workspace_id,page_id,post_id,kind,input) VALUES($1,$2,$3,$4,$5)',[w,commerce,post,kind,options.input]);
   const args={audit:async()=>{},capacity:async()=>{},enqueue,now};
   const store={...page,kind:'ecommerce',id:commerce};
   assert.equal((await maintainPageQueue(db,w,store,rule,args)).retried,1);
   assert.equal((await maintainPageQueue(db,w,store,rule,args)).retried,0);
   const saved=(await db.query('SELECT approved_version,content_status,seo FROM creator.posts WHERE id=$1',[post])).rows[0];
   assert.equal(saved.approved_version,null);assert.equal(saved.content_status,'PREPARING');assert.equal(saved.seo.queueRecovery.attempts,1);
  });
 }finally{await db.close();}
});
