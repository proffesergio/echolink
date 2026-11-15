import React,{useCallback,useEffect,useId,useRef,useState} from 'react';
import './queue-care.css';
import queueCareIcon from './assets/cms/queue-care-list.svg';

const count=v=>Number.isInteger(v)?v.toLocaleString():'—';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const stamp=(v,tz)=>v?new Date(v).toLocaleString(undefined,{timeZone:tz,month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'Not booked';
function useQueueCare(request,key){
 const sequence=useRef(0),inFlight=useRef(null),mutating=useRef(false),[records,setRecords]=useState({}),[loading,setLoading]=useState(false);
 const invalidate=useCallback(()=>{mutating.current=true;sequence.current++;inFlight.current=null;setLoading(false);},[]);
 const finishMutation=useCallback(()=>{mutating.current=false;},[]);
 const replace=useCallback((id,data)=>setRecords(old=>({...old,[id]:{data,updatedAt:Date.now(),error:null}})),[]);
 const refresh=useCallback(()=>{
  if(mutating.current)return Promise.resolve();
  if(inFlight.current)return inFlight.current;
  const ticket=++sequence.current;setLoading(true);
  const pending=(async()=>{const ids=key?key.split('|'):[];
   // Bound this optional panel to two requests against the small worker pool.
   for(let n=0;n<ids.length;n+=2){const batch=ids.slice(n,n+2),results=await Promise.allSettled(batch.map(async id=>{const data=await request('/api/pages/'+id+'/queue-care');if(data.pageId!==id)throw Error('Queue status did not match the requested profile.');return data;}));
    if(ticket!==sequence.current)return;
    setRecords(old=>{const next={...old};results.forEach((r,i)=>{const id=batch[i];next[id]=r.status==='fulfilled'?{data:r.value,updatedAt:Date.now(),error:null}:{...old[id],error:r.reason?.message||'Queue status is unavailable.'};});return next;});
   }
  })();inFlight.current=pending;pending.finally(()=>{if(inFlight.current===pending){inFlight.current=null;setLoading(false);}});return pending;
 },[request,key]);
 useEffect(()=>{sequence.current++;inFlight.current=null;setRecords({});refresh();const visible=()=>{if(!document.hidden)refresh();},timer=setInterval(visible,60000);document.addEventListener('visibilitychange',visible);return()=>{sequence.current++;inFlight.current=null;clearInterval(timer);document.removeEventListener('visibilitychange',visible);};},[refresh]);
 return {records,loading,refresh,invalidate,finishMutation,replace};
}

export function QueueCarePanel({state,pageId,request,run,busy,openArchive}){
 const pages=state.pages.filter(p=>['news','ecommerce'].includes(p.kind)&&state.automation_rules.some(r=>r.page_id===p.id)).sort((a,b)=>a.kind===b.kind?a.name.localeCompare(b.name):a.kind==='news'?-1:1),ids=pages.map(p=>p.id),key=ids.join('|');
 const {records,loading,refresh,invalidate,finishMutation,replace}=useQueueCare(request,key),[selected,setSelected]=useState(ids.includes(pageId)?pageId:ids[0]),[drafts,setDrafts]=useState({}),[pending,setPending]=useState(false),[actionError,setActionError]=useState(null),working=useRef(false),formId=useId();
 useEffect(()=>{setSelected(previous=>ids.includes(pageId)?pageId:ids.includes(previous)?previous:ids[0]);setActionError(null);},[pageId,key]);
 if(!pages.length)return null;
 const page=pages.find(p=>p.id===selected)||pages[0],id=page.id,entry=records[id],data=entry?.data,policy=drafts[id]||data?.policy,dirty=!!policy&&!same(policy,data?.policy);
 const fresh=!!entry?.updatedAt&&Date.now()-entry.updatedAt<120000&&!entry.error,disabled=busy||pending||!fresh,canRecover=!disabled&&!dirty&&data?.managed&&policy?.enabled;
 const edit=(field,value)=>setDrafts(old=>({...old,[id]:{...policy,[field]:value}}));
 const act=async action=>{
  if(working.current||disabled||action==='run'&&!canRecover||action==='policy'&&!dirty)return;
  working.current=true;setPending(true);setActionError(null);invalidate();
  try{await run(async()=>{try{
   const result=await request('/api/pages/'+id+'/queue-care',{action,...(action==='policy'?{policy}: {})});if(result.pageId!==id)throw Error('Queue response did not match the selected profile.');
   replace(id,result);if(action==='policy')setDrafts(old=>{const next={...old};delete next[id];return next;});return {message:result.result?.message||'Queue controls updated.'};
  }catch(error){setActionError(error.message);throw error;}});}finally{finishMutation();working.current=false;setPending(false);}
 };
 return <section className="queue-care" aria-labelledby={formId+'-title'} aria-busy={loading||pending}>
  <header className="queue-care-heading"><h2 id={formId+'-title'}><img src={queueCareIcon} alt="" aria-hidden="true"/>Queue care</h2>
   <div className="queue-care-actions"><label className="queue-care-toggle"><span>Automatic cleanup</span><input type="checkbox" role="switch" aria-label={'Automatic cleanup for '+page.name} checked={!!policy?.enabled} disabled={disabled||!policy} onChange={e=>edit('enabled',e.target.checked)}/></label><button type="button" className="queue-care-recover" disabled={!canRecover} onClick={()=>act('run')} title={dirty?'Apply configuration before recovery.':!data?.managed?'This routine is paused or requires approval.':!policy?.enabled?'Enable and apply automatic cleanup first.':'Recover one eligible item and archive stale or excess routine holds.'}>{pending?'Working…':'Run recovery'}</button><button type="button" disabled={busy||pending} onClick={()=>openArchive(id)}>Open archive</button></div>
  </header>
  <div className="queue-care-layout"><div className="queue-care-profiles"><div className="queue-care-columns"><span>Workspace queues</span><span>Status</span></div>
   {pages.map(p=>{const r=records[p.id],s=r?.data,isDirty=!!drafts[p.id]&&!same(drafts[p.id],s?.policy);return <button type="button" key={p.id} className="queue-care-profile" aria-pressed={p.id===id} disabled={busy||pending} onClick={()=>{setSelected(p.id);setActionError(null);}}><span className="queue-care-profile-copy"><strong>{p.name}</strong><small>{s?count(s.scheduled)+' upcoming · '+count(s.routine)+' routine holds':r?.error?'Status unavailable':'Loading status…'}</small></span><span className="queue-care-badges">{isDirty&&<span className="queue-care-badge unsaved">Unsaved</span>}{s?.protected>0&&<span className="queue-care-badge protected">{count(s.protected)} protected</span>}<span className={'queue-care-badge'+(r?.error?' warning':'')}>{r?.error?'Reconnect':!s?'Checking':!s.managed?'Paused':/Repeated preparation failures/i.test(s.message||'')?'Cooldown':'Active'}</span></span></button>;})}
   <div className="queue-care-updated"><span>{loading?'Refreshing queues…':entry?.updatedAt?'Updated '+new Date(entry.updatedAt).toLocaleTimeString():''}</span><button type="button" disabled={loading||busy||pending} onClick={()=>{setActionError(null);refresh();}}>Refresh status</button></div>
  </div><form id={formId} className="queue-care-policy" aria-label={'Queue policy for '+page.name} onSubmit={e=>{e.preventDefault();act('policy');}}>
   <p className="queue-care-target">Controls for <strong>{page.name}</strong>{dirty&&<span> · Unsaved changes</span>}</p>
   {policy?<fieldset disabled={disabled}><div className="queue-care-fields"><label>Max routine holds<input type="number" min="1" max="100" required value={policy.maxHeld} onChange={e=>edit('maxHeld',e.target.value===''?'':Number(e.target.value))}/></label><label>Retry limit<input type="number" min="0" max="2" required value={policy.retryLimit} onChange={e=>edit('retryLimit',e.target.value===''?'':Number(e.target.value))}/></label><label>Retain holds<select value={policy.retentionHours} onChange={e=>edit('retentionHours',Number(e.target.value))}>{[...new Set([1,6,12,24,48,72,168,policy.retentionHours])].sort((a,b)=>a-b).map(h=><option value={h} key={h}>{h} hours</option>)}</select></label><button className="queue-care-apply" type="submit" disabled={!dirty}>Apply configuration</button></div></fieldset>:<p className="queue-care-message">{entry?.error||'Loading profile controls…'}</p>}
   {data&&<p className="queue-care-message">Next booking: <strong>{stamp(data.next_at,page.timezone)}</strong> ({page.timezone}) · {count(data.protected)} protected {data.protected===1?'item':'items'}.<br/>{data.message}</p>}
   <p className="queue-care-help">Human approvals, sensitive reviews and delivery receipts are protected. Routine holds archive with their history. Recovery prepares one eligible item at a time.</p>
   {dirty&&<p className="queue-care-hint">Apply configuration before running recovery. Edits stay with this profile when you switch rows.</p>}
   {(entry?.error||actionError)&&<p className="queue-care-error" role="alert">{actionError||entry.error}{entry?.data?' Last known counts are shown. Refresh status before making changes.':''}</p>}
  </form></div>
 </section>;
}
