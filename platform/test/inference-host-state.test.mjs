import test from 'node:test';
import assert from 'node:assert/strict';
import {inferenceHost,inferenceHosts,validateInferenceHost} from '../server/inference-host.mjs';
test('isolated tests use their fixture inference URL, never the saved production host',()=>{
 const oldURL=process.env.PLATFORM_OLLAMA_URL,oldProfile=process.env.PLATFORM_INFERENCE_PROFILE;
 try{process.env.PLATFORM_OLLAMA_URL='http://127.0.0.1:12345';process.env.PLATFORM_INFERENCE_PROFILE='windows_safe';assert.equal(inferenceHost().url,'http://127.0.0.1:12345');assert.equal(inferenceHost().profile,'windows_safe');}
 finally{for(const [key,value]of [['PLATFORM_OLLAMA_URL',oldURL],['PLATFORM_INFERENCE_PROFILE',oldProfile]])if(value===undefined)delete process.env[key];else process.env[key]=value;}
});
test('local Windows quality mode is supported without allowing a tenant-defined profile',()=>{
 assert.equal(validateInferenceHost({url:'http://127.0.0.1:11434',profile:'windows_quality'}).profile,'windows_quality');
 assert.throws(()=>validateInferenceHost({url:'http://127.0.0.1:11434',profile:'unbounded'}),/profile/);
});
test('a loopback SSH tunnel can be marked remote while non-loopback origins are always remote',()=>{
 const tunnel=validateInferenceHost({url:'http://127.0.0.1:11435',profile:'ubuntu_amd8gb',remote:true});
 assert.equal(tunnel.remote,true);assert.equal(tunnel.url,'http://127.0.0.1:11435');
 assert.equal(validateInferenceHost({url:'http://192.168.1.50:11434',profile:'larger_host'}).remote,true);
 if(process.platform==='win32')assert.throws(()=>validateInferenceHost({url:'http://127.0.0.1:11434',profile:'ubuntu_amd8gb'}),/Windows safe mode/);
});
test('a primary host may carry a different fallback origin and model',()=>{
 const host=validateInferenceHost({url:'http://192.168.102.191:11434',profile:'windows_amd8gb',fallback:{url:'http://127.0.0.1:11434',profile:'windows_quality',model:'echotent:qwen3-4b'}});
 assert.equal(host.remote,true);assert.equal(host.fallback.url,'http://127.0.0.1:11434');assert.equal(host.fallback.profile,'windows_quality');assert.equal(host.fallback.model,'echotent:qwen3-4b');
 assert.throws(()=>validateInferenceHost({url:'http://127.0.0.1:11434',profile:'windows_quality',fallback:{url:'http://127.0.0.1:11434',profile:'windows_safe'}}),/different origin/);
 assert.throws(()=>validateInferenceHost({url:'http://127.0.0.1:11434',profile:'windows_quality',fallback:{url:'not a url',profile:'windows_safe'}}),/fallback inference/);
});
test('environment fallback is ordered after the primary and keeps its own model',()=>{
 const keys=['PLATFORM_OLLAMA_URL','PLATFORM_INFERENCE_PROFILE','PLATFORM_OLLAMA_FALLBACK_URL','PLATFORM_INFERENCE_FALLBACK_PROFILE','PLATFORM_OLLAMA_FALLBACK_MODEL'],saved=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
 try{
  process.env.PLATFORM_OLLAMA_URL='http://192.168.102.191:11434';process.env.PLATFORM_INFERENCE_PROFILE='windows_amd8gb';
  process.env.PLATFORM_OLLAMA_FALLBACK_URL='http://127.0.0.1:11434';process.env.PLATFORM_INFERENCE_FALLBACK_PROFILE='windows_quality';process.env.PLATFORM_OLLAMA_FALLBACK_MODEL='echotent:qwen3-4b';
  const hosts=inferenceHosts();
  assert.equal(hosts.length,2);assert.equal(hosts[0].url,'http://192.168.102.191:11434');assert.equal(hosts[0].profile,'windows_amd8gb');
  assert.equal(hosts[1].url,'http://127.0.0.1:11434');assert.equal(hosts[1].profile,'windows_quality');assert.equal(hosts[1].fallbackModel,'echotent:qwen3-4b');
 }finally{for(const key of keys)if(saved[key]===undefined)delete process.env[key];else process.env[key]=saved[key];}
});
