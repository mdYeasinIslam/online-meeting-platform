import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ContinuousPhrasePipeline } from '../src/@modules/phrase-recognition/experimental/continuous.ts';
import { templateEngine } from '../src/@modules/phrase-recognition/experimental/template-engine.ts';
import { importLocalEngine } from '../src/@modules/phrase-recognition/experimental/local-engine.ts';
import { MeetingPhraseRuntime,isSupportedPhraseMatch,SUPPORTED_MEETING_PHRASES } from '../src/@modules/phrase-recognition/experimental/meeting-runtime.ts';
import { validateTemplateModel } from '../src/@modules/phrase-recognition/experimental/templates.ts';
import { features } from '../src/@modules/phrase-recognition/experimental/features.ts';
import { existsSync } from 'node:fs';
const file='dataset/exports/phrase-v4/experiment-v1/application-model.private.json';
test('only valid model-generated six-phrase outputs may cross the automatic caption boundary',()=>{
 const base={accepted:true,label:0,bangla:'হ্যালো',confidence:.9,margin:.1,distance:.01};
 assert.equal(isSupportedPhraseMatch(base),true);
 for(const bad of [{bangla:'উ'},{bangla:'থ'},{label:6},{accepted:false},{label:1},{confidence:NaN},{margin:Infinity},{bangla:'হ্যালো থ'}])assert.equal(isSupportedPhraseMatch({...base,...bad}),false);
});
test('real private training recordings have identical demo and actual meeting boundaries, features, predictions and rejection', {skip:!existsSync(file)}, async()=>{
 const bytes=await readFile(file);const model=validateTemplateModel(JSON.parse(bytes));
 const demoEngine=await importLocalEngine([new File([bytes],'application-model.private.json')]);
 assert.equal(demoEngine.name,model.version);
 const prepared=JSON.parse(await readFile('dataset/exports/phrase-v3/prepared-v1/prepared.json'));
 let compared=0,accepted=0,rejected=0;
 for(const quietMs of [550,450])for(const recording of Object.values(prepared.groups).flat()){
  const bundle=JSON.parse(await readFile('dataset/phrase-training/'+recording.source.file));const raw=bundle.samples[recording.source.index].frames;
  const first=raw[0],last=raw.at(-1),sequence=[...Array.from({length:6},(_,i)=>({...first,timestamp:1000+i*67})),...raw.map(f=>({...f,timestamp:1500+f.timestamp})),...Array.from({length:18},(_,i)=>({...last,timestamp:1500+last.timestamp+67*(i+1)}))];
  const demo=new ContinuousPhrasePipeline(demoEngine,quietMs),sent=[],actual=[];
  const meeting=new MeetingPhraseRuntime(model,async caption=>{sent.push(caption);},()=>{},quietMs);
  const push=meeting.pipeline.push.bind(meeting.pipeline);
  meeting.pipeline.push=frame=>{const result=push(frame);if(result)actual.push(result);return result;};
  const expected=[];for(const frame of sequence){const result=demo.push(frame);if(result)expected.push(result);await meeting.frame(frame);}
  assert.equal(actual.length,expected.length);
  for(let i=0;i<actual.length;i++){
   const a=actual[i],b=expected[i];assert.deepEqual(a.segment,b.segment);assert.equal(a.error,b.error);
   if(!a.prediction)continue;
   assert.deepEqual(features(a.segment.frames,model.representation),features(b.segment.frames,model.representation));
   const strip=p=>({...p,match:{...p.match,latencyMs:0}});assert.deepEqual(strip(a.prediction),strip(b.prediction));
   compared++;if(a.prediction.match.accepted)accepted++;else rejected++;
  }
  assert.deepEqual(sent.map(c=>c.text),expected.filter(r=>r.prediction&&isSupportedPhraseMatch(r.prediction.match)).map(r=>r.prediction.match.bangla));
  assert.ok(sent.every(c=>SUPPORTED_MEETING_PHRASES.includes(c.text)));meeting.stop();
 }
 demoEngine.dispose();console.info({scope:'109 full-model TRAINING recordings, artificial holds, two boundary policies; not independent accuracy',compared,accepted,rejected});
 assert.ok(compared>=200);
});
