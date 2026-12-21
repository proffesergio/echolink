import {readFileSync} from 'node:fs';
import {writeFile,mkdir} from 'node:fs/promises';
import {remoteJSON} from './net.mjs';
import {AppError} from './errors.mjs';
import {totalmem} from 'node:os';
import {inferenceIdle} from './inference-idle.mjs';
const file=new URL('../.local/inference-host.json',import.meta.url);
// Host switching lock (Dec 18): saveInferenceHost sets this while saving so
// in-flight preparation drains or retries instead of racing the new origin.
let switching=false;
export const inferenceHostSwitching=()=>switching;
const profiles=['windows_safe','windows_quality','windows_amd8gb','ubuntu_amd8gb','larger_host'];
const modelPattern=/^[a-zA-Z0-9_.:/@-]{1,160}$/;
let cached;
function validateHost(data,label){
 let url;try{url=new URL(data.url);}catch{throw new AppError(400,`Enter the ${label} Ollama server origin, for example http://127.0.0.1:11434.`);}
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash||url.pathname!=='/'||url.port==='0')throw new AppError(400,`Use an HTTP(S) ${label} origin without paths or embedded credentials.`);
 if(!profiles.includes(data.profile))throw new AppError(400,'Choose an inference safety profile.');
 // A loopback tunnel to another PC can be marked remote explicitly; other
 // non-loopback origins are always treated as separate inference hosts.
 const remote=data.remote===true||!['localhost','127.0.0.1','[::1]'].includes(url.hostname);
 // A loopback Windows worker must stay on a CPU-safe profile. The AMD 8 GB
 // profile is the supported local quality profile on this class of machine;
 // it is also valid when the worker points at it over a private network.
 if(!remote&&process.platform==='win32'){
  if(!['windows_safe','windows_quality','windows_amd8gb','larger_host'].includes(data.profile))throw new AppError(400,'Keep Windows safe mode on this PC. Larger-host mode on Windows requires at least 24 GiB RAM, or connect a separate inference host.');
  if(data.profile==='larger_host'&&totalmem()<24*1024**3)throw new AppError(400,'Keep Windows safe mode on this PC. Larger-host mode on Windows requires at least 24 GiB RAM, or connect a separate inference host.');
  if(data.profile==='windows_amd8gb'&&totalmem()<15*1024**3)throw new AppError(400,'The AMD 8 GB profile needs at least 15 GiB RAM for local inference. Connect it as a separate host or choose the safe profile.');
 }
 const model=String(data.model||'');
 if(model&&!modelPattern.test(model))throw new AppError(400,`Enter a valid ${label} fallback model identifier.`);
 return {url:url.origin,profile:data.profile,remote,...(model?{model}:{})};
}
export function validateInferenceHost(data){
 const primary=validateHost(data,'inference');
 let fallback=null;
 if(data.fallback){
  const raw=typeof data.fallback==='string'?{url:data.fallback}:data.fallback;
  if(!raw?.url)throw new AppError(400,'Enter the fallback inference host origin or remove it.');
  fallback=validateHost(raw,'fallback inference');
  if(fallback.url===primary.url)throw new AppError(400,'The fallback inference host must use a different origin from the primary host.');
 }
 return {...primary,...(fallback?{fallback}:{})};
}
function envFallback(){
 const url=process.env.PLATFORM_OLLAMA_FALLBACK_URL;if(!url)return null;
 try{
  return validateHost({url,profile:process.env.PLATFORM_INFERENCE_FALLBACK_PROFILE||'windows_quality',model:process.env.PLATFORM_OLLAMA_FALLBACK_MODEL||''},'fallback inference');
 }catch(error){
  console.warn('Ignoring invalid PLATFORM_OLLAMA_FALLBACK_URL:',error.message);
  return null;
 }
}
function withEnvFallback(host){
 if(host.fallback)return host;
 const fallback=envFallback();
 return fallback&&fallback.url!==host.url?{...host,fallback}:host;
}
export function inferenceHost(){
 if(process.env.NODE_TEST_CONTEXT||process.env.PLATFORM_TEST_MODE==='true')return withEnvFallback({url:process.env.PLATFORM_OLLAMA_URL||'http://127.0.0.1:11434',profile:process.env.PLATFORM_INFERENCE_PROFILE||'windows_safe',remote:process.env.PLATFORM_INFERENCE_REMOTE==='true'});
 if(cached===undefined){try{cached=validateInferenceHost(JSON.parse(readFileSync(file,'utf8')));}catch{cached=null;}}
 return withEnvFallback(cached||{url:process.env.PLATFORM_OLLAMA_URL||'http://127.0.0.1:11434',profile:process.env.PLATFORM_INFERENCE_PROFILE||'windows_safe',remote:process.env.PLATFORM_INFERENCE_REMOTE==='true'});
}
// Ordered hosts used for failover. The primary is always first; the optional
// fallback is the current worker PC's local Ollama. Requests only move to the
// fallback when the primary host itself cannot be reached, never to hide a
// reachable model's rejected output.
export function inferenceHosts(){
 const host=inferenceHost();
 return host.fallback?[host,{...host.fallback,fallbackModel:host.fallback.model||process.env.PLATFORM_OLLAMA_FALLBACK_MODEL||null}]:[host];
}
export async function inspectInferenceHost(data=inferenceHost()){
 const host=validateInferenceHost(data);
 const probe=async target=>{const result=await remoteJSON(target.url+'/api/tags',{localOrigin:target.url,timeout:10000,maxBytes:500000});return (result.models||[]).slice(0,100).map(m=>({name:m.name,size:m.size,parameterSize:m.details?.parameter_size,quantization:m.details?.quantization_level}));};
 const models=await probe(host);
 let fallback=null;
 if(host.fallback){
  try{fallback={...host.fallback,reachable:true,models:await probe(host.fallback)};}
  catch(error){fallback={...host.fallback,reachable:false,error:error.message};}
 }
 return {...host,models,fallback,remoteMemoryMeasured:false,...(fallback?{message:'Primary host reached. Fallback host '+(fallback.reachable?'reached with '+fallback.models.length+' installed models.':'could not be reached: '+fallback.error)}:{})};
}
export async function saveInferenceHost(data,{beforeSave}={}){
 const host=validateInferenceHost(data);
 if(switching)throw new AppError(409,'An inference host change is already being saved.');
 switching=true;
 try{
  if(beforeSave)await beforeSave();
  await mkdir(new URL('../.local/',import.meta.url),{recursive:true});
  // Owner-only operator configuration. Tenant connection JSON cannot change it.
  await writeFile(file,JSON.stringify(host,null,2),{mode:0o600});cached=host;
  // Active requests are drained before this point. Unload models left on the
  // previous origin without delaying the response if that host is offline.
  void inferenceIdle.releaseIdle(true).catch(()=>{});
  return {ok:true,...host,message:'Inference host saved. Page model connections use this host for future requests; prepared publishing continues independently.'};
 }finally{switching=false;}
}
