import {assertModelUse} from './model-routing.mjs';
import {inferenceHost} from './inference-host.mjs';
import {freemem,totalmem,availableParallelism} from 'node:os';
import {AppError} from './errors.mjs';
import {remoteJSON} from './net.mjs';
import {inferenceIdle,ollamaCloudModel} from './inference-idle.mjs';

const MiB=1024*1024;
export const inferenceProfiles={
 windows_quality:{contextTokens:8192,maxOutputTokens:4096,threads:4,batch:128,reserveMB:768,abortMB:512,maxModelGB:4.5,timeoutSeconds:1800,gpuLayers:0},
 windows_safe:{contextTokens:4096,maxOutputTokens:1800,threads:2,batch:64,reserveMB:1536,abortMB:700,maxModelGB:4,timeoutSeconds:1200,gpuLayers:0},
 larger_host:{contextTokens:8192,maxOutputTokens:2048,threads:6,batch:128,reserveMB:4096,abortMB:1024,maxModelGB:24,timeoutSeconds:900,gpuLayers:-1},
 ubuntu_amd8gb:{contextTokens:8192,maxOutputTokens:2048,threads:4,batch:128,reserveMB:3072,abortMB:1024,maxModelGB:7,timeoutSeconds:600,gpuLayers:-1},
 // Windows host with an 8 GB AMD GPU and ~16 GiB system RAM (Ryzen 3600X
 // class). Vulkan/ROCm offload is requested with gpuLayers -1; verify the
 // actual size_vram with `ollama ps` before assigning production tasks.
 windows_amd8gb:{contextTokens:8192,maxOutputTokens:2048,threads:6,batch:128,reserveMB:1536,abortMB:1024,maxModelGB:7,timeoutSeconds:1800,gpuLayers:-1},
};
// A connection-level failure or timeout has no upstream HTTP status. Only that
// case is safe to move to the fallback host; a reachable host's model error is
// retried on the same host so its rejection reasons are not hidden.
function inferenceHostWait(error){
 if(error.code==='inference_host_wait')return error;
 const message=error.upstreamStatus>=500?'The local inference service is reachable but its model request failed (HTTP '+error.upstreamStatus+'). Preparation stays queued for retry; booked publishing continues.':error.status===504?'The local model exceeded its response time budget. Preparation stays queued for retry; booked publishing continues.':'The local inference host is unavailable. Preparation stays queued; booked publishing continues.';
 const converted=new AppError(503,message,'inference_host_wait');
 // A refused/reset connection (502) is a dead host and may fail over. A
 // generation timeout (504) is not moved: the model may still be working and
 // regenerating on the fallback would double the load for no guaranteed gain.
 converted.hostUnreachable=!error.upstreamStatus&&error.status!==504;converted.upstreamStatus=error.upstreamStatus;
 return converted;
}
const isHostWait=error=>[502,503,504].includes(error.status)&&error.code!=='inference_resource_wait'&&(!error.upstreamStatus||error.upstreamStatus>=500);
export function inferenceSettings(config={},environment=process.env,hostOverride=null){
 // The active host decides the safety profile. A primary/fallback pair can run
 // different hardware, so the fallback must never inherit the primary's model
 // size cap or thread budget.
 const host=hostOverride||(environment===process.env?inferenceHost():null);
 const name=host?.profile||environment.PLATFORM_INFERENCE_PROFILE||'windows_safe',profile=inferenceProfiles[name]||inferenceProfiles.windows_safe;
 const limit=(key,base,min,max)=>Math.max(min,Math.min(max,Number(environment[key])||base));
 const maxContext=limit('PLATFORM_INFERENCE_MAX_CONTEXT',profile.contextTokens,1024,32768),remote=host?.remote??environment.PLATFORM_INFERENCE_REMOTE==='true';
 return {name,...profile,threads:Math.floor(limit('PLATFORM_INFERENCE_THREADS',profile.threads,1,remote?128:availableParallelism())),timeoutSeconds:limit('PLATFORM_INFERENCE_TIMEOUT_SECONDS',profile.timeoutSeconds,30,3600),remote,maxModelGB:limit('PLATFORM_INFERENCE_MAX_MODEL_GB',profile.maxModelGB,1,24),contextTokens:Math.max(1024,Math.min(maxContext,Number(config.contextTokens)||profile.contextTokens)),maxOutputTokens:Math.max(128,Math.min(profile.maxOutputTokens,Number(config.maxOutputTokens)||profile.maxOutputTokens)),reserveMB:limit('PLATFORM_INFERENCE_RESERVE_MB',profile.reserveMB,name==='windows_quality'?512:1024,16384),thinking:false};
}
export const resourceWait=(message,admission)=>Object.assign(new AppError(503,message,'inference_resource_wait'),{admission});
export function memoryAdmission({freeBytes,modelBytes,resident=false,settings}){
 if(modelBytes>settings.maxModelGB*1e9)return {ok:false,message:`This model exceeds the ${settings.name} profile’s size limit. Move inference to the larger host before using it.`};
 // Account for weights, runtime buffers and context. This is an admission estimate,
 // not a guarantee of peak memory; an active-request low-memory guard also runs.
 const required=settings.reserveMB*MiB+(resident||settings.remote?0:modelBytes*1.15+512*MiB+settings.contextTokens*65536);
 const requiredMB=Math.ceil(required/MiB),freeMB=Math.floor(freeBytes/MiB),shortfallMB=Math.max(0,requiredMB-freeMB);
 return {ok:freeBytes>=required,requiredMB,freeMB,shortfallMB,resident,message:`Memory reserve protected: ${(freeMB/1024).toFixed(1)} GiB available; ${(requiredMB/1024).toFixed(1)} GiB needed${shortfallMB?` (${(shortfallMB/1024).toFixed(1)} GiB short)`:''}. Close unused apps; generation retries automatically. Scheduled publishing continues independently.`};
}
export function createLocalInferenceGate({memory=freemem,request=remoteJSON,monitorMs=2000,idle=inferenceIdle}={}){
 let tail=Promise.resolve(),active=0,last=null;
 const inspect=async(provider,model,config)=>{
  assertModelUse({config:{...config,model}});
  const settings=inferenceSettings(config,process.env,provider.inferenceHost||null),options={localOrigin:provider.localOrigin||new URL(provider.base).origin,timeout:10000};
  const [tags,ps,info]=await Promise.all([request(provider.base+'/api/tags',options),request(provider.base+'/api/ps',options),request(provider.base+'/api/show',{...options,method:'POST',headers:{'content-type':'application/json'},body:{model}})]);
  if(info.thinking?.values?.length&&info.thinking.values.every(value=>value!==false&&value!=='none'))throw new AppError(400,'This checkpoint requires thinking. Select an explicit Instruct/non-thinking model for caption generation.');
  if(info.capabilities?.length&&!info.capabilities.includes('completion'))throw new AppError(400,'Choose a chat/completion model for captions; this model provides other capabilities.');
  const found=tags.models?.find(m=>m.name===model||m.model===model);
  if(!found)throw new AppError(400,'Download the selected local model on the inference host first.');
  // Ollama may report a loaded alias by its other name. A matching nonempty
  // digest identifies the same checkpoint without counting its weights twice.
  const resident=ps.models?.some(m=>m.name===model||m.model===model||found.digest&&m.digest===found.digest)||false;
  const decision=memoryAdmission({freeBytes:memory(),modelBytes:found.size,resident,settings});
  last={...decision,profile:settings.name,model,at:new Date().toISOString()};
  if(!decision.ok)throw resourceWait(decision.message,last);
  return {...settings,selectedModel:model};
 };
 const check=async(provider,model,config={})=>{try{
  try{return await inspect(provider,model,config);}catch(primaryError){
   const fallback=String(config.fallbackModel||'');
   if(primaryError.code!=='inference_resource_wait'||!config.automaticFallback||fallback===model||!fallback||!(/^[a-zA-Z0-9_.:/@-]{1,160}$/).test(fallback)||ollamaCloudModel(fallback))throw primaryError;
   try{const settings=await inspect(provider,fallback,config);return {...settings,fallbackFrom:model};}
   catch(fallbackError){
    if(fallbackError.code==='inference_resource_wait'&&fallbackError.admission?.requiredMB<primaryError.admission?.requiredMB)throw fallbackError;
    if(primaryError.admission)last=primaryError.admission;throw primaryError;
   }
  }
 }catch(error){
  if(isHostWait(error))throw inferenceHostWait(error);
  throw error;
 }};
 return {
  check,
  async run(provider,model,config,fn){
   const previous=tail;let release;tail=new Promise(resolve=>release=resolve);await previous;
   let monitor;
   try{
    // Resolve an admitted resident fallback before releasing other models.
    // Releasing by the requested model used to unload that very fallback,
    // forcing another cold load and a five-minute memory wait between stages.
    let settings;
    try{settings=await check(provider,model,config);}
    catch(error){if(error.code!=='inference_resource_wait')throw error;await idle.releaseExcept(provider,model);settings=await check(provider,model,config);}
    await idle.releaseExcept(provider,settings.selectedModel||model);
    const controller=new AbortController();active++;
    monitor=setInterval(()=>{if(memory()<settings.abortMB*MiB)controller.abort(resourceWait('Generation stopped at the low-memory threshold. It remains queued for a later retry.'));},monitorMs);monitor.unref?.();
    try{return await fn({settings,signal:controller.signal});}finally{active--;}
   }catch(error){
    if(error.code==='inference_resource_wait'||error.code==='inference_host_wait')throw error;
    if(isHostWait(error))throw inferenceHostWait(error);
    throw error;
   }finally{clearInterval(monitor);release();}
  },
  status:()=>({profile:inferenceSettings().name,threads:inferenceSettings().threads,timeoutSeconds:inferenceSettings().timeoutSeconds,totalMB:Math.floor(totalmem()/MiB),freeMB:Math.floor(memory()/MiB),active,lastAdmission:last}),
 };
}
export const localInferenceGate=createLocalInferenceGate();
