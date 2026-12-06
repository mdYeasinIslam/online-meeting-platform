import test from 'node:test';import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {AutomaticPhraseModelLoader} from '../src/@modules/phrase-recognition/experimental/automatic-model.ts';
import {APPROVED_PHRASE_MODEL as A} from '../src/@modules/phrase-recognition/experimental/approved-model-contract.ts';
import {localDistributionAllowed,minimizeInferenceModel,localInferencePayload} from '../src/@modules/phrase-recognition/server/local-distribution.ts';
import {validateTemplateModel,predictTemplates} from '../src/@modules/phrase-recognition/experimental/templates.ts';
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const privateAvailable=existsSync('dataset/exports/phrase-v4/experiment-v1/application-model.private.json');
const model=privateAvailable?validateTemplateModel(await read('dataset/exports/phrase-v4/experiment-v1/application-model.private.json')):null;
const minimal=model?minimizeInferenceModel(model):null,body=JSON.stringify(minimal);
const manifest={schemaVersion:1,version:A.version,sha256:A.payloadSha256,representation:A.representation,vocabularyVersion:A.vocabularyVersion,shape:A.shape,distribution:'local-development-only'};
test('source and minimized inference payload are pinned; metadata removed without changing numeric templates or decisions',{skip:!privateAvailable},async()=>{
 assert.equal(createHash('sha256').update(body).digest('hex'),A.payloadSha256);
 assert.deepEqual(model.templates.map(t=>[t.label,t.values]),minimal.templates.map(t=>[t.label,t.values]));
 assert.ok(model.templates.every(t=>!body.includes(t.id)));
 assert.equal(body.includes('P001'),false);assert.equal(body.includes('dataset/'),false);
 for(const t of model.templates){const a=predictTemplates(t.values,model),b=predictTemplates(t.values,minimal);assert.deepEqual({...a,latencyMs:0},{...b,latencyMs:0});}
 assert.equal((await localInferencePayload()).sha256,A.payloadSha256);
});
test('automatic loading deduplicates concurrent requests and caches across meeting sessions; timings recorded',{skip:!privateAvailable},async()=>{
 let requests=0;const loader=new AutomaticPhraseModelLoader(async url=>{requests++;return new Response(url.includes('manifest')?JSON.stringify(manifest):body);});
 await Promise.all([loader.prepare(),loader.prepare(),loader.prepare()]);assert.equal(requests,2);assert.equal(loader.getSnapshot().phase,'ready');
 await loader.prepare();assert.equal(requests,2);assert.ok(loader.getSnapshot().timings.totalMs>=0);
});
test('unavailable, network failure, altered payload and incompatible manifest fail closed; retry succeeds',{skip:!privateAvailable},async()=>{
 for(const scenario of ['404','network','integrity','manifest','503']){
 let fail=true;
 const loader=new AutomaticPhraseModelLoader(async url=>{
  if(fail&&scenario==='network')throw new Error('offline');
  if(fail&&scenario==='404')return new Response('',{status:404});
  if(fail&&scenario==='503')return new Response('',{status:503});
  if(url.includes('manifest'))return Response.json(fail&&scenario==='manifest'?{...manifest,version:'wrong'}:manifest);
  return new Response(fail&&scenario==='integrity'?body+' ':body);
 });
 await loader.prepare();assert.ok(['error','unavailable'].includes(loader.getSnapshot().phase),scenario);
 fail=false;await loader.prepare();assert.equal(loader.getSnapshot().phase,'ready',scenario);
 }
});
test('manual private import fallback validates integrity; unrelated same-version model is rejected',{skip:!privateAvailable},async()=>{
 const loader=new AutomaticPhraseModelLoader(async()=>assert.fail('Manual fallback must not download'));
 await loader.importFile(new File([await readFile('dataset/exports/phrase-v4/experiment-v1/application-model.private.json')],'private.json'));
 assert.equal(loader.getSnapshot().phase,'ready');
 await loader.importFile(new File([body+' '],'changed.json'));assert.equal(loader.getSnapshot().phase,'error');
});
test('distribution is development-only, explicitly enabled, loopback-bound and same-origin; production cannot unlock',()=>{
 const env={NODE_ENV:'development',PHRASE_LOCAL_MODEL_LOADING:'1',PHRASE_LOOPBACK_BOUND:'1'};
 const request=(url='http://localhost:3000/api/local-recognition-model',headers={host:'localhost:3000'})=>new Request(url,{headers});
 assert.equal(localDistributionAllowed(request(),env),true);
 for(const change of [{NODE_ENV:'production'},{PHRASE_LOCAL_MODEL_LOADING:'0'},{PHRASE_LOOPBACK_BOUND:'0'}])assert.equal(localDistributionAllowed(request(),{...env,...change}),false);
 for(const req of [request('http://example.com:3000/api/local-recognition-model',{host:'example.com:3000'}),request(undefined,{host:'other'}),request(undefined,{host:'localhost:3000',origin:'https://example.com'}),request(undefined,{host:'localhost:3000','sec-fetch-site':'cross-site'})])assert.equal(localDistributionAllowed(req,env),false);
});
