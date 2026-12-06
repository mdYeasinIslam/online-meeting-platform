import test from 'node:test';import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {ConnectionState,DataPacket_Kind} from 'livekit-client';
import {MeetingPhraseRuntime} from '../src/@modules/phrase-recognition/experimental/meeting-runtime.ts';
import {LiveKitCaptionTransport} from '../src/@modules/captions/livekit-transport.ts';
const modelPath='dataset/exports/phrase-v4/experiment-v1/application-model.private.json';
test('actual DTW and caption protocol preserve intentional repeats, suppress a held pose and reject overlong/idle/incomplete movement',{skip:!existsSync(modelPath)},async()=>{
 const model=JSON.parse(readFileSync(modelPath));const prepared=JSON.parse(readFileSync('dataset/exports/phrase-v3/prepared-v1/prepared.json'));
 const recording=label=>{const r=Object.values(prepared.groups).flat().find(r=>r.label===label);return JSON.parse(readFileSync('dataset/phrase-training/'+r.source.file)).samples[r.source.index].frames;};
 const alice={identity:'alice',name:'Alice'},bob={identity:'bob',name:'Bob'},listeners=new Set();
 const roomB={state:ConnectionState.Connected,remoteParticipants:new Map([['alice',alice]]),localParticipant:{...bob,publishData:async()=>{}},on(_,fn){listeners.add(fn);},off(_,fn){listeners.delete(fn);}};
 const roomA={state:ConnectionState.Connected,remoteParticipants:new Map([['bob',bob]]),localParticipant:{...alice,publishData:async(bytes,options)=>{assert.equal(options.reliable,true);for(const fn of listeners)fn(bytes,alice,DataPacket_Kind.RELIABLE,options.topic);}},on(){},off(){}};
 const a=new LiveKitCaptionTransport(roomA),b=new LiveKitCaptionTransport(roomB),local=[],remote=[];a.subscribe(c=>local.push(c));b.subscribe(c=>remote.push(c));
 const runtime=new MeetingPhraseRuntime(model,c=>a.publish(c),()=>{});let timestamp=1000;
 const feed=async frames=>{for(const frame of frames){await runtime.frame({...frame,timestamp});timestamp+=67;}};
 const take=frames=>[...Array(6).fill(frames[0]),...frames,...Array(20).fill(frames.at(-1))];
 const hello=recording(0),fine=recording(4);
 try{
  await feed(take(hello));assert.equal(remote.length,1);
  await feed(Array(80).fill(hello.at(-1)));assert.equal(remote.length,1,'Holding one completed sign must not repeat it');
  await feed(take(hello));assert.equal(remote.length,2);assert.notEqual(remote[0].id,remote[1].id);
  await feed(take(fine));assert.equal(remote.length,3);
  await feed(Array(30).fill(fine.at(-1)));await feed(take(recording(6)));await feed(take(hello.slice(0,3)));
  await feed(Array.from({length:150},(_,i)=>({...hello[0],hands:hello[0].hands.map(h=>h?.map(p=>({...p,x:p.x+Math.sin(i*.6)*.15}))??null)})));
  await feed(Array(15).fill({hands:[null,null]}));
  assert.deepEqual(remote.map(c=>c.text),['হ্যালো','হ্যালো','আমি ভালো আছি']);assert.deepEqual(local.map(c=>c.text),remote.map(c=>c.text));
  console.info('Training recording replay: held sign once, intentional Hello/Hello twice, different phrase; real caption serialization/dedup with in-memory delivery, not a physical accuracy or network benchmark.');
 }finally{runtime.stop();a.dispose();b.dispose();}
});
