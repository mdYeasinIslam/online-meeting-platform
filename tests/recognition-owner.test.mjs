import test from 'node:test';
import assert from 'node:assert/strict';
import { RecognitionSessionOwner } from '../src/@modules/sign-recognition/session-owner.ts';
test('switch invalidates old callbacks immediately and drains the old engine before starting another',async()=>{
 const owner=new RecognitionSessionOwner(),events=[];let finish;
 const old={start(){events.push('static start');},stop(){events.push('static stop');},release(){return new Promise(resolve=>{finish=()=>{events.push('static drained');resolve();};});}};
 owner.activate('static',old);await owner.settled();assert.equal(owner.owns('static'),true);
 const cancel=owner.activate('phrase',{start(){events.push('phrase start');},stop(){events.push('phrase stop');},async release(){events.push('phrase drained');}});
 assert.equal(owner.owns('static'),false);assert.equal(owner.owns('phrase'),true);
 await new Promise(resolve=>setImmediate(resolve));assert.equal(events.includes('phrase start'),false);
 finish();await owner.settled();assert.deepEqual(events.slice(0,4),['static start','static stop','static drained','phrase start']);
 cancel();await owner.settled();assert.equal(owner.getSnapshot(),'stopped');
});
test('rapid switches cancel queued starts; stale cleanup cannot stop a newer session',async()=>{
 const owner=new RecognitionSessionOwner(),started=[];let release;
 const first=owner.activate('static',{start(){started.push('static');},stop(){},release:()=>new Promise(resolve=>{release=resolve;})});
 await owner.settled();owner.activate('phrase',{start(){started.push('old phrase');},stop(){},async release(){}});
 owner.activate('static',{start(){started.push('new static');},stop(){},async release(){}});first();
 await new Promise(resolve=>setImmediate(resolve));release();await owner.settled();assert.deepEqual(started,['static','new static']);
 owner.cancel();await owner.settled();assert.equal(owner.owns('static'),false);
});
