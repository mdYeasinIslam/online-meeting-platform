import test from 'node:test';
import assert from 'node:assert/strict';
import { trainingFrames } from './helpers/phrase-training-fixture.mjs';
import { features } from '../src/@modules/phrase-recognition/experimental/features.ts';
import { MeetingPhraseRuntime, cacheMeetingModel, localMeetingExperiment } from '../src/@modules/phrase-recognition/experimental/meeting-runtime.ts';
import { PhraseSegmenter } from '../src/@modules/phrase-recognition/experimental/segmenter.ts';
const frames=trainingFrames(2000).map((f,i)=>({...f,hands:f.hands.map(h=>h?.map(p=>({...p,x:p.x+Math.sin(i/24*Math.PI)*.18}))??null)}));
function movement(){ const first=frames[0],last=frames.at(-1);return [...Array.from({length:10},(_,i)=>({...first,timestamp:1000+i*80})),...frames.map((f,i)=>({...f,timestamp:1800+i*80})),...Array.from({length:20},(_,i)=>({...last,timestamp:3800+i*80}))]; }
const sequence=movement();
const s=new PhraseSegmenter(450);let segment;for(const f of sequence)segment=s.push(f)??segment;
assert.ok(segment);
const values=features(segment.frames,'phrase-geometry-motion-v1');
function model(label=0){return {representation:'phrase-geometry-motion-v1',method:'dtw',templates:[{id:'synthetic',label,values},{id:'competitor',label:label===1?2:1,values:values.map(row=>row.map((v,i)=>i===69||i===139?v:v+2))}],radii:Array(7).fill(1),margin:.06,labels:['হ্যালো','সকাল','রাত','কেমন','ভালো','অপরাহ্ণ','unknown']};}
test('complete accepted events publish once, repeats have different UUIDs; stop prevents later sends',async()=>{
 const sent=[];const r=new MeetingPhraseRuntime(model(),async c=>{sent.push(c);},()=>{});
 for(const f of sequence)await r.frame(f);
 for(const f of sequence)await r.frame({...f,timestamp:f.timestamp+6000});
 assert.equal(sent.length,2);assert.equal(sent[0].text,'হ্যালো');assert.notEqual(sent[0].id,sent[1].id);
 r.stop();for(const f of sequence)await r.frame({...f,timestamp:f.timestamp+12000});assert.equal(sent.length,2);
});
test('idle, missing hands, incomplete and negative matches never publish',async()=>{
 for(const mode of ['idle','missing','incomplete','unknown','distant']){
 const m=model(mode==='unknown'?6:0);if(mode==='distant')m.radii=Array(7).fill(-1);
 const sent=[];const r=new MeetingPhraseRuntime(m,async c=>{sent.push(c);},()=>{});
 const input=mode==='idle'?sequence.map(f=>({...f,hands:sequence[0].hands})):mode==='missing'?sequence.map(f=>({...f,hands:[null,null]})):mode==='incomplete'?sequence.slice(0,18):sequence;
 for(const f of input)await r.frame(f);assert.equal(sent.length,0,mode);
 }
});
test('runtime limits rapid intentional repeats; no unbounded queue',async()=>{
 const sent=[];const r=new MeetingPhraseRuntime(model(),async c=>{sent.push(c);},()=>{});
 for(let n=0;n<8;n++)for(const f of sequence)await r.frame({...f,timestamp:f.timestamp+n*6000});assert.equal(sent.length,5);
});
test('300ms boundary is the default and 450ms remains selectable',()=>{
 function ended(ms){const seg=new PhraseSegmenter(ms);const events=sequence.flatMap(f=>{const e=seg.push(f);return e?[e]:[];});return events[0].endedAt;}
 assert.ok(ended(300)<ended(450));assert.throws(()=>new PhraseSegmenter(100));
 assert.equal(localMeetingExperiment(),false);assert.throws(()=>cacheMeetingModel(model()),/approved/);
});
test('feature gate requires development, explicit flag, and localhost; production is disabled even with flag',()=>{
 const previous={node:process.env.NODE_ENV,flag:process.env.NEXT_PUBLIC_EXPERIMENTAL_MEETING_SIGNS,window:globalThis.window};
 try{
 globalThis.window={location:{hostname:'localhost'}};process.env.NEXT_PUBLIC_EXPERIMENTAL_MEETING_SIGNS='1';process.env.NODE_ENV='production';assert.equal(localMeetingExperiment(),false);
 process.env.NODE_ENV='development';assert.equal(localMeetingExperiment(),true);
 process.env.NEXT_PUBLIC_EXPERIMENTAL_MEETING_SIGNS='0';assert.equal(localMeetingExperiment(),false);
 process.env.NEXT_PUBLIC_EXPERIMENTAL_MEETING_SIGNS='1';window.location.hostname='example.com';assert.equal(localMeetingExperiment(),false);
 }finally{for(const [key,value]of [['NODE_ENV',previous.node],['NEXT_PUBLIC_EXPERIMENTAL_MEETING_SIGNS',previous.flag]]){if(value===undefined)delete process.env[key];else process.env[key]=value;}if(previous.window===undefined)delete globalThis.window;else globalThis.window=previous.window;}
});
test('slow publication is serialized without blocking later phrase capture',async()=>{
 let resolveFirst,resolveSecond;const sent=[];const secondDelivered=new Promise(done=>{resolveSecond=done;});
 const r=new MeetingPhraseRuntime(model(),c=>{sent.push(c);if(sent.length===1)return new Promise(done=>{resolveFirst=done;});resolveSecond();return Promise.resolve();},()=>{});
 for(const f of sequence)await r.frame(f);assert.equal(sent.length,1);
 for(const f of sequence)await r.frame({...f,timestamp:f.timestamp+6000});assert.equal(sent.length,1);
 resolveFirst();await secondDelivered;assert.equal(sent.length,2);assert.notEqual(sent[0].id,sent[1].id);
 r.stop();
});
test('rejected predictions expose exact top confidence and margin',async()=>{
 const statuses=[];const candidate={predict:()=>({label:5,bangla:'শুভ অপরাহ্ণ',accepted:false,reason:'Below live threshold',confidence:.54,margin:.11,distance:.46,scores:[],latencyMs:1})};
 const r=new MeetingPhraseRuntime(candidate,async()=>{},value=>statuses.push(value));
 for(const f of sequence)await r.frame(f);
 assert.ok(statuses.some(value=>/Top: শুভ অপরাহ্ণ \(54%, margin 0\.11\) — Below live threshold/.test(value)));
});
