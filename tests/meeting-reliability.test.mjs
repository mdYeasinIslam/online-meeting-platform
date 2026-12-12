import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { RoomEvent, Track, TrackEvent } from 'livekit-client';
import { bindCameraSignLifecycleCopy } from '../src/@modules/meeting/components/updated/camera-sign-lifecycleCopy.ts';
import { mergeConversationCopy, mergeLiveCaptions, projectConversationCopy } from '../src/@modules/captions/updated/conversationCopy.ts';
import { RecognitionSessionOwner } from '../src/@modules/sign-recognition/session-owner.ts';
import { MeetingPhraseRuntime } from '../src/@modules/phrase-recognition/experimental/meeting-runtime.ts';
const event=(n,kind='message',sender='member')=>({id:`event${n}`,sequence:String(n),kind,participantId:sender,participantName:sender,text:`text ${n}`,timestamp:n});
test('canonical history merges restored/live/local echo in server order, separates tabs and bounds memory',()=>{
 const restored=[event(1),event(2,'sign')],live=[event(3),event(2,'sign')];
 const a=mergeConversationCopy(mergeConversationCopy([],live),restored);
 const b=mergeConversationCopy(mergeConversationCopy([],restored),live);
 assert.deepEqual(a,b);assert.equal(a.length,3);
 assert.equal(mergeConversationCopy(a,[event(2,'sign')]).length,3);
 const view=projectConversationCopy(a);assert.equal(view.messages.length,2);assert.equal(view.captions.length,1);assert.equal(view.captions[0].id,'member:event2');
 assert.equal(mergeConversationCopy(a,[event(2,'sign','other')]).length,4);
 assert.equal(mergeConversationCopy([],Array.from({length:800},(_,i)=>event(i+1))).length,500);
 assert.deepEqual(mergeConversationCopy([],[]),[]);
 const skewed=mergeConversationCopy([],[{...event(1),timestamp:200},{...event(2),timestamp:100}]);assert.deepEqual(projectConversationCopy(skewed).messages.map(e=>e.id),['event1','event2']);
});
test('optimistic LiveKit captions display before persistence and deduplicate when history arrives',()=>{
 const live={id:'member:caption-uuid',participantId:'member',participantName:'Member',source:'sign',text:'শুভ অপরাহ্ণ',timestamp:10};
 const persisted={...live,id:'member:caption-uuid'};
 assert.deepEqual(mergeLiveCaptions([], [live]), [live]);
 assert.deepEqual(mergeLiveCaptions([persisted], [live]), [persisted]);
});
test('camera SDK events synchronously cancel pending sessions and never resume them or acquire/stop media',async()=>{
 const room=new EventEmitter(),track=new EventEmitter(),media=new EventTarget();
 track.mediaStreamTrack=media;
 const owner=new RecognitionSessionOwner();let enabled=false,stops=0,starts=0;
 const disable=()=>{enabled=false;owner.cancel();};
 const cleanup=bindCameraSignLifecycleCopy(room,track,disable);
 for(const [target,eventName,args]of [[track,TrackEvent.Muted,[]],[track,TrackEvent.Ended,[]],[track,TrackEvent.Restarted,[]],[room,RoomEvent.Reconnecting,[]],[room,RoomEvent.Disconnected,[]],[room,RoomEvent.LocalTrackUnpublished,[{source:Track.Source.Camera}]],[room,RoomEvent.LocalTrackPublished,[{source:Track.Source.Camera}]],[room,RoomEvent.MediaDevicesError,[new Error('permission')]]]){
  enabled=true;owner.activate('phrase',{start(){starts++},stop(){stops++},async release(){}});
  target.emit(eventName,...args);assert.equal(enabled,false);assert.equal(owner.owns('phrase'),false);await owner.settled();
 }
 enabled=true;media.dispatchEvent(new Event('ended'));assert.equal(enabled,false);
 track.emit(TrackEvent.Unmuted);assert.equal(enabled,false);
 enabled=true;room.emit(RoomEvent.LocalTrackUnpublished,{source:Track.Source.Microphone});assert.equal(enabled,true);
 cleanup();track.emit(TrackEvent.Muted);assert.equal(enabled,true);assert.equal(stops,8);assert.equal(starts,0);
});
test('normal rejection status is friendly, diagnostics retain exact reason, next motion returns Listening',{skip:!existsSync('dataset/exports/phrase-v4/experiment-v1/application-model.private.json')},async()=>{
 const model=JSON.parse(readFileSync('dataset/exports/phrase-v4/experiment-v1/application-model.private.json','utf8'));
 const statuses=[],published=[];const runtime=new MeetingPhraseRuntime(model,async c=>published.push(c),s=>statuses.push(s));
 runtime.pipeline.push=()=>({segment:{frames:[],endedAt:0,lastMotionAt:0},error:'Outside training-derived match radius'});
 await runtime.frame({timestamp:1,hands:[null,null]});assert.equal(statuses.at(-1),'Sign not recognized. Please try again.');assert.equal(runtime.snapshot().reason,'Outside training-derived match radius');assert.equal(published.length,0);
 runtime.pipeline.push=()=>null;runtime.pipeline.segmenter.state='waiting';await runtime.frame({timestamp:2,hands:[null,null]});assert.match(statuses.at(-1),/^Listening/);assert.equal(runtime.snapshot().reason,'Outside training-derived match radius');
 runtime.stop();await runtime.frame({timestamp:3,hands:[null,null]});assert.equal(published.length,0);
});
