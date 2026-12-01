import { readFile,writeFile } from 'node:fs/promises';
import { features } from '../../src/@modules/phrase-recognition/experimental/features.ts';
import { predictTemplates,validateTemplateModel } from '../../src/@modules/phrase-recognition/experimental/templates.ts';
const read=async p=>JSON.parse(await readFile(p,'utf8'));
const model=validateTemplateModel(await read('dataset/exports/phrase-v4/experiment-v1/application-model.private.json'));
const prepared=await read('dataset/exports/phrase-v3/prepared-v1/prepared.json');const outcomes=[];
for(const r of Object.values(prepared.groups).flat().filter(r=>r.label===5)){
 const raw=(await read('dataset/phrase-training/'+r.source.file)).samples[r.source.index].frames;
 const variants={original:raw,halfSpeed:raw.map(f=>({...f,timestamp:f.timestamp*2})),doubleSpeed:raw.map(f=>({...f,timestamp:f.timestamp*.5})),trimStart10:raw.slice(Math.floor(raw.length*.1)),trimEnd10:raw.slice(0,Math.ceil(raw.length*.9))};
 const matches={};for(const[name,frames]of Object.entries(variants))try{const m=predictTemplates(features(frames,model.representation),model,r.id);matches[name]={label:m.label,accepted:m.accepted,distance:m.distance,margin:m.margin,reason:m.reason};}catch(e){matches[name]={error:String(e)};}
 outcomes.push({id:r.id,participant:r.participantId,session:r.sessionId,matches});
}
const summary=Object.fromEntries(['original','halfSpeed','doubleSpeed','trimStart10','trimEnd10'].map(name=>[name,{n:outcomes.length,correct:outcomes.filter(o=>o.matches[name].label===5).length,acceptedCorrect:outcomes.filter(o=>o.matches[name].label===5&&o.matches[name].accepted).length,wrongAccepted:outcomes.filter(o=>o.matches[name].label!==5&&o.matches[name].accepted).length}]));
await writeFile('dataset/exports/phrase-v5/local-integration-v1/afternoon.private.json',JSON.stringify({scope:'Training LOO sensitivity diagnostic; no model changes and not independent accuracy',summary,outcomes},null,2),{mode:0o600});console.info(summary);
