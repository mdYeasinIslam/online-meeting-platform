import test from 'node:test';import assert from 'node:assert/strict';
import { trainingFrames } from './helpers/phrase-training-fixture.mjs';
import { geometryFeatures, GEOMETRY_VERSION, validateGeometry } from '../src/@modules/phrase-recognition/experimental/features.ts';
import { sequenceDistance, decide, validateTemplateModel } from '../src/@modules/phrase-recognition/experimental/templates.ts';
import { PhraseSegmenter } from '../src/@modules/phrase-recognition/experimental/segmenter.ts';
test('geometry contract keeps masks and hand direction; stable under shared translation and scale',()=>{
 const frames=trainingFrames(),a=geometryFeatures(frames),b=geometryFeatures(frames.map(f=>({...f,hands:f.hands.map(h=>h?.map(p=>({x:p.x*1.3+.1,y:p.y*1.3+.2,z:p.z*1.3-.1}))??null)})));
 validateGeometry(a);assert.equal(a[0].length,143);
 assert.ok(Math.max(...a.flatMap((r,i)=>r.map((n,j)=>Math.abs(n-b[i][j]))))<1e-5);
 const swapped=geometryFeatures(frames.map(f=>({...f,hands:[f.hands[1],f.hands[0]]})));
 assert.ok(sequenceDistance(a,swapped,GEOMETRY_VERSION,'dtw')>.01);
 assert.equal(sequenceDistance(a,a,GEOMETRY_VERSION,'dtw'),0);
 assert.throws(()=>geometryFeatures(frames.map(f=>({...f,hands:[null,null]}))),/valid|hand|frames/i);
});
test('negative, ambiguous and distant matches never emit captions; scores are not labels from expectations',()=>{
 const gate={radii:Array(7).fill(.2),margin:.06,labels:['a','b','c','d','e','f','unknown']};
 assert.equal(decide([.1,.11,1,1,1,1,1],gate).accepted,true);
 assert.equal(decide([.1,.101,1,1,1,1,1],gate).accepted,false);
 assert.equal(decide([.3,1,1,1,1,1,1],gate).accepted,false);
 assert.equal(decide([.1,1,1,1,1,1,.01],gate).accepted,false);
 assert.throws(()=>validateTemplateModel({kind:'unknown'}),/contract/);
});
function frame(t,shift=0,hands=true){return {timestamp:t,hands:[hands?Array.from({length:21},(_,i)=>({x:.2+i*.006+shift,y:.3+i*.004,z:-i*.001})):null,null]};}
test('continuous segmenter rejects idle/no hand, emits once per movement and recognizes intentional repetitions',()=>{
 const s=new PhraseSegmenter(),events=[];let time=1000;
 for(let i=0;i<30;i++){const event=s.push(frame(time,0,i>=10));if(event)events.push(event);time+=67;}
 assert.equal(events.length,0);
 for(let repeat=0;repeat<2;repeat++){
   for(let i=0;i<22;i++){const event=s.push(frame(time,Math.sin(i/21*Math.PI)*.12));if(event)events.push(event);time+=67;}
   for(let i=0;i<20;i++){const event=s.push(frame(time));if(event)events.push(event);time+=67;}
 }
 assert.equal(events.length,2);assert.notEqual(events[0].id,events[1].id);
 assert.ok(events.every(e=>e.frames.length>=8));
 const before=s.state;s.push(frame(time-500));assert.equal(s.state,before);
 s.reset();assert.equal(s.frameCount,0);assert.equal(s.state,'waiting');
});
test('camera gap discards mixed captures and long movements never become arbitrary windows',()=>{
 const s=new PhraseSegmenter();for(let i=0;i<30;i++)s.push(frame(1000+i*67,Math.sin(i)*.03));
 s.push(frame(6000));assert.equal(s.frameCount,0);
 let emitted=0;for(let i=0;i<160;i++){if(s.push(frame(7000+i*67,Math.sin(i)*.1)))emitted++;}
 assert.equal(emitted,0);assert.ok(['rearming','capturing'].includes(s.state));
});
