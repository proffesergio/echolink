import React,{useEffect,useState} from 'react';
const profiles={
 windows_quality:'This Windows PC · quality · full CPU · 4.5 GB model cap',
 windows_safe:'This Windows PC · CPU safe · 4 GB model cap',
 windows_amd8gb:'Windows PC · 8 GB AMD GPU · 7 GB model cap',
 ubuntu_amd8gb:'Ubuntu desktop · 16 GB RAM · 7 GB model cap',
 larger_host:'Larger host · 24 GB model cap',
};
const isLoopback=value=>{try{return new Set(['localhost','127.0.0.1','[::1]']).has(new URL(value).hostname);}catch{return false;}};
const signature=form=>`${(form?.url||'').trim()}|${form?.profile||''}|${form?.remote===true}|${(form?.fallback?.url||'').trim()}|${form?.fallback?.profile||''}|${(form?.fallback?.model||'').trim()}`;
const payloadOf=form=>{const p={...form};if(!p.fallback?.url?.trim())delete p.fallback;else p.fallback={...p.fallback,url:p.fallback.url.trim()};return p;};
const formFromHost=host=>({url:host.url,profile:host.profile,remote:host.remote===true,fallback:host.fallback?{url:host.fallback.url||'',profile:host.fallback.profile||'windows_quality',model:host.fallback.model||''}:{url:'',profile:'windows_quality',model:''}});
export function InferenceHostConsole({request}){
 const [form,setForm]=useState(null),[saved,setSaved]=useState(null),[status,setStatus]=useState(null),[models,setModels]=useState([]),[report,setReport]=useState([]),[tested,setTested]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{
  let cancelled=false;
  (async()=>{
   try{
    const host=await request('/api/owner/inference');
    if(cancelled)return;
    setSaved(host);setForm(formFromHost(host));
    const [current,comparison]=await Promise.all([request('/api/owner/inference/status').catch(()=>null),request('/api/owner/inference/report').catch(()=>({results:[]}))]);
    if(cancelled)return;
    if(current){setStatus(current);if(current.host)setSaved(current.host);}
    setReport(comparison.results||[]);
   }catch(e){if(!cancelled)setMessage(e.message);}
  })();
  return()=>{cancelled=true;};
 },[]);
 const update=(key,value)=>{setForm({...form,[key]:value});setModels([]);setTested('');setMessage('');};
 const runTest=async()=>{
  setBusy(true);setMessage('');
  try{
   const r=await request('/api/owner/inference/test',payloadOf(form),'POST');
   const found=r.models||[];setModels(found);setTested(signature(form));
   setMessage(r.message||('Ollama reached. '+found.length+' installed models found.'));
   const current=await request('/api/owner/inference/status').catch(()=>null);
   if(current){setStatus(current);if(current.host)setSaved(current.host);}
  }catch(e){setModels([]);setTested('');setMessage(e.message);}
  finally{setBusy(false);}
 };
 const save=async()=>{
  setBusy(true);setMessage('');
  try{
   const r=await request('/api/owner/inference',payloadOf(form),'PUT');
   const savedForm=formFromHost(r);
   setSaved(r);setForm(savedForm);setTested(signature(savedForm));
   setMessage(r.message||'Inference host saved. Prepared publishing continues independently.');
   const current=await request('/api/owner/inference/status').catch(()=>null);if(current)setStatus(current);
  }catch(e){setMessage(e.message);}
  finally{setBusy(false);}
 };
 const isTested=signature(form)===tested&&models.length>0;
 const remoteForced=!!form&&/^https?:\/\//i.test((form.url||'').trim())&&!isLoopback(form.url);
 const guard=status?.status;
 return <section><h2>Inference host</h2><p className="meta">Owner-only infrastructure settings. Page connections choose an installed model independently. Models are downloaded on the inference machine, rather than through this dashboard.</p>
 {saved&&<p className="meta">Saved host: <code>{saved.url}</code> · {profiles[saved.profile]||saved.profile} · {saved.remote?'remote host':'this PC'}.</p>}
 {guard&&<p className="meta">Inference now: {guard.active} active, {guard.pending} starting, {status?.preparing||0} preparation/test task{(status?.preparing||0)===1?'':'s'} running. Local worker guard uses {profiles[guard.guardProfile]?.split(' · ')[1]||guard.guardProfile||'safe'} mode with {Math.round(guard.freeMB/1024*10)/10} GiB free. Remote host RAM is not measured here. Prepared publishing continues independently.</p>}
 {form&&<><label>Ollama origin <span title="Use loopback for this PC, an SSH tunnel marked remote, or a private LAN/VPN address for your desktop. Never expose unauthenticated Ollama to the public internet.">ⓘ</span><input aria-label="Ollama host origin" value={form.url} onChange={e=>update('url',e.target.value)}/></label><label>Machine profile<select aria-label="Inference host profile" value={form.profile} onChange={e=>update('profile',e.target.value)}>{Object.entries(profiles).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label>Fallback Ollama origin <span title="Optional. Used only when the primary host cannot be reached; a reachable host's rejected output is never regenerated elsewhere.">ⓘ</span><input aria-label="Fallback Ollama host origin" placeholder="http://127.0.0.1:11434" value={form.fallback?.url||''} onChange={e=>update('fallback',{...(form.fallback||{}),url:e.target.value,profile:form.fallback?.profile||'windows_quality'})}/></label><label>Fallback profile<select aria-label="Fallback inference host profile" value={form.fallback?.profile||'windows_quality'} onChange={e=>update('fallback',{...(form.fallback||{}),url:form.fallback?.url||'',profile:e.target.value})}>{Object.entries(profiles).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label><label>Fallback model <span title="Optional model installed on the fallback host. It must exist there; requests use the Page model when left empty.">ⓘ</span><input aria-label="Fallback model identifier" placeholder="echotent:qwen3-4b" value={form.fallback?.model||''} onChange={e=>update('fallback',{...(form.fallback||{}),url:form.fallback?.url||'',profile:form.fallback?.profile||'windows_quality',model:e.target.value})}/></label><label className="check"><input type="checkbox" checked={remoteForced||form.remote===true} disabled={remoteForced} onChange={e=>update('remote',e.target.checked)}/>Remote host (private LAN/VPN or SSH tunnel)</label><p className="meta">The selected profile controls model cap, context, CPU threads and generation timeout on the inference machine. The old worker PC keeps its own local emergency RAM guard, and free RAM on the inference machine is not measured here. Configure its memory/swap, one-model/one-request concurrency and private network access before moving work. GPU acceleration depends on that host’s driver support.</p><div className="actions"><button type="button" disabled={busy} onClick={runTest}>Test &amp; list installed models</button><button type="button" className="primary" disabled={busy||!isTested} title={isTested?'Save the tested inference host':'Test the origin and confirm at least one installed model before saving'} onClick={save}>Save inference host</button></div>{message&&<p role="status">{message}</p>}{!isTested&&<p className="meta">Test this origin and confirm an installed model before saving. Saving waits for active preparation and inference calls to drain; booked publishing remains independent.</p>}{!!models.length&&<ul>{models.map(m=><li key={m.name}><code>{m.name}</code> · {(m.size/1e9).toFixed(2)} GB · {m.parameterSize} {m.quantization}</li>)}</ul>}<p className="meta">On the new host: install Ollama, pull your chosen model, permit access over your private network, then test the origin here. Choose the returned exact model name under Page → Connections → Text model. The owner connection routes short tasks to Gemma 2, constrained catalogue selection to Phi-3 and news writing to the configured newsroom writer, with a separate evidence reviewer. Adjust task models in that connection.</p></>}
 {!!report.length&&<><h3>Measured task comparisons</h3><p className="meta">These are bounded local checks, not a certification of language quality or factual accuracy. A research-only model result does not permit commercial deployment.</p><div className="table-wrap"><table><thead><tr><th>Model</th><th>Task</th><th>Check</th><th>Time</th><th>Tokens/s</th></tr></thead><tbody>{report.map(r=><tr key={r.model+r.task}><td>{r.model}</td><td>{r.task.replaceAll('_',' ')}</td><td title={r.warnings?.join(' ')}>{r.passed?'Passed checks':'Needs review'}</td><td>{r.seconds}s</td><td>{r.tokensPerSecond??'—'}</td></tr>)}</tbody></table></div></>}
 </section>;
}
