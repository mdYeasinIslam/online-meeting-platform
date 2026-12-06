/** Exploratory grouped development only. Never overwrites or promotes the model. */
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { features } from "../../src/@modules/phrase-recognition/experimental/features.ts";
import { decide, predictTemplates, sequenceDistance, validateTemplateModel } from "../../src/@modules/phrase-recognition/experimental/templates.ts";
import { PhraseSegmenter, frameMotion } from "../../src/@modules/phrase-recognition/experimental/segmenter.ts";
import { sequenceQuality } from "../../src/@modules/phrase-recognition/experimental/continuous.ts";
import type { PhraseFrame } from "../../src/@modules/phrase-recognition/preprocess.ts";
import type { Prepared } from "../phrase/data.ts";
const output = "dataset/exports/phrase-v6.2/stabilization-v1";
await mkdir("dataset/exports/phrase-v6.2", { recursive: true, mode: 0o700 });
await mkdir(output, { mode: 0o700 });
const read = async (p: string) => JSON.parse(await readFile(p, "utf8"));
const sha = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");
const save = async (name: string, value: unknown) => writeFile(`${output}/${name}.private.json`, JSON.stringify(value, null, 2), { flag: "wx", mode: 0o600 });
async function inventory(dir: string): Promise<Record<string, string>> {
 const values: Record<string, string> = {};
 for (const e of await readdir(dir, { withFileTypes: true })) { const p = dir+"/"+e.name; if(e.isDirectory())Object.assign(values, await inventory(p));else if(e.isFile())values[p]=sha(await readFile(p)); }
 return values;
}
const before = {...await inventory("dataset/exports/phrase-v3/prepared-v1"),...await inventory("dataset/exports/phrase-v3/run-v1"),...await inventory("dataset/phrase-training")};
const bytes = await readFile("dataset/exports/phrase-v4/experiment-v1/application-model.private.json");
if(sha(bytes)!=="32582717f1b59e26632a6aa4f45a348a1691b54a0100ca56882813824c0b15f3")throw new Error("Source model integrity changed");
const model = validateTemplateModel(JSON.parse(bytes.toString()));
const prepared = await read("dataset/exports/phrase-v3/prepared-v1/prepared.json") as Prepared;
const rows = await Promise.all(Object.values(prepared.groups).flat().map(async r => ({...r, frames:(await read("dataset/phrase-training/"+r.source.file)).samples[r.source.index].frames as PhraseFrame[]})));
const candidates = ["nearest-template-baseline-v1","top2-mean-dtw-candidate-v1"] as const;
await save("predeclared", {scope:"EXPLORATORY grouped development; P003 was previously observed, not a new independent test; no unknown safety certification",candidates,calibration:"Per fold: training-only same-class leave-one-recording-out aggregation, 95th percentile * 1.25, floor .005; unchanged margin .06",protocols:["participant","participant/session"],promotion:"Do not change live default in this investigation; comparison informs a separate decision. Require no materially worse wrong-caption or unknown acceptance and improved coverage across grouping protocols.",sourceSha256:sha(bytes),preserved:before});
const values = rows.map(r=>features(r.frames,model.representation));
const matrix = rows.map(()=>rows.map(()=>0));
console.info("Computing same-input pairwise DTW diagnostics",rows.length);
for(let i=0;i<rows.length;i++)for(let j=0;j<i;j++)matrix[i][j]=matrix[j][i]=sequenceDistance(values[i],values[j],model.representation,"dtw");
const quantiles = (xs:number[]) => { const a=xs.filter(Number.isFinite).sort((a,b)=>a-b);return {n:a.length,min:a[0]??null,median:a[Math.floor(a.length*.5)]??null,p95:a[Math.max(0,Math.ceil(a.length*.95)-1)]??null,max:a.at(-1)??null}; };
const aggregate = (distances:number[], candidate:typeof candidates[number]) => {const a=distances.sort((a,b)=>a-b);return !a.length?Infinity:candidate===candidates[0]?a[0]:(a[0]+(a[1]??a[0]))/2;};
function metrics(predictions:{truth:number;label:number;accepted:boolean}[]) {
 const perClass=Array.from({length:7},(_,truth)=>{const a=predictions.filter(p=>p.truth===truth);const correct=a.filter(p=>p.accepted&&p.label===truth&&truth!==6).length,wrong=a.filter(p=>p.accepted&&p.label!==truth).length,rejected=a.filter(p=>!p.accepted).length;return {label:truth,support:a.length,nearestCorrect:a.filter(p=>p.label===truth).length,correctCaptions:correct,wrongCaptions:wrong,rejected,correctCoverage:a.length?correct/a.length:null,wrongCaptionRate:a.length?wrong/a.length:null,rejectionRate:a.length?rejected/a.length:null};});
 const supported=predictions.filter(p=>p.truth<6),unknown=predictions.filter(p=>p.truth===6);
 const confusion=Array.from({length:7},()=>Array(8).fill(0));for(const p of predictions)confusion[p.truth][p.accepted?p.label:7]++;
 return {samples:predictions.length,supported:supported.length,correctCaptions:supported.filter(p=>p.accepted&&p.label===p.truth).length,wrongCaptions:supported.filter(p=>p.accepted&&p.label!==p.truth).length,rejected:supported.filter(p=>!p.accepted).length,unknown:unknown.length,unknownAccepted:unknown.filter(p=>p.accepted).length,howToFineAccepted:predictions.filter(p=>p.truth===3&&p.label===4&&p.accepted).length,fineToHowAccepted:predictions.filter(p=>p.truth===4&&p.label===3&&p.accepted).length,perClass,confusionColumns:"0..6 accepted labels; column7 rejection",confusion};
}
const protocols=[];
for(const protocol of ["participant","participant/session"]){
 const key=(r:typeof rows[number])=>protocol==="participant"?r.participantId:`${r.participantId}/${r.sessionId}`;
 for(const candidate of candidates){
  const folds=[];
  for(const group of [...new Set(rows.map(key))].sort()){
   const train=rows.flatMap((r,i)=>key(r)!==group?[i]:[]),query=rows.flatMap((r,i)=>key(r)===group?[i]:[]);
   const radii=Array.from({length:7},(_,label)=>{const members=train.filter(i=>rows[i].label===label);const d=members.map(i=>aggregate(members.filter(j=>j!==i).map(j=>matrix[i][j]),candidate)).filter(Number.isFinite).sort((a,b)=>a-b);return Math.max(.005,(d[Math.max(0,Math.ceil(d.length*.95)-1)]??0)*1.25);});
   const predictions=query.map(i=>{const distances=Array.from({length:7},(_,label)=>aggregate(train.filter(j=>rows[j].label===label).map(j=>matrix[i][j]),candidate));const m=decide(distances,{...model,radii});return {id:rows[i].id,truth:rows[i].label,label:m.label,accepted:m.accepted,distance:m.distance,margin:m.margin,reason:m.reason};});
   folds.push({group,training:train.length,unknownTraining:train.filter(i=>rows[i].label===6).length,radii,predictions,metrics:metrics(predictions)});
  }
  protocols.push({protocol,candidate,metrics:metrics(folds.flatMap(f=>f.predictions)),folds});
 }
}
const pairDistributions=Array.from({length:7},(_,label)=>{
 const members=rows.flatMap((r,i)=>r.label===label?[i]:[]);
 return {label,templates:members.length,participants:[...new Set(members.map(i=>rows[i].participantId))],sessions:[...new Set(members.map(i=>`${rows[i].participantId}/${rows[i].sessionId}`))],radius:model.radii[label],within:quantiles(members.flatMap(i=>members.filter(j=>j<i).map(j=>matrix[i][j]))),nearestWithin:quantiles(members.map(i=>Math.min(...members.filter(j=>j!==i).map(j=>matrix[i][j])))),betweenByClass:Array.from({length:7},(_,other)=>({label:other,distances:other===label?null:quantiles(members.flatMap(i=>rows.flatMap((r,j)=>r.label===other?[matrix[i][j]]:[])))}))};
});
console.info("Grouped comparison",JSON.stringify(protocols.map(p=>({protocol:p.protocol,candidate:p.candidate,metrics:p.metrics}))));
const rawStatistics=rows.map(r=>({id:r.id,label:r.label,participant:r.participantId,session:r.sessionId,...sequenceQuality(r.frames),presenceChanges:r.frames.reduce((n,f,i)=>n+(i&&f.hands.map(Boolean).join()!==r.frames[i-1].hands.map(Boolean).join()?1:0),0),bothHands:r.frames.filter(f=>f.hands.every(Boolean)).length,leadingIdle:r.frames.findIndex((f,i)=>frameMotion(r.frames[i-1],f)>.65),motion:quantiles(r.frames.map((f,i)=>frameMotion(r.frames[i-1],f)))}));
interface DiagnosticEvent { label?: number; accepted?: boolean; reason?: string; distance?: number; margin?: number; frames?: number; spanMs?: number; error?: string; }
interface DiagnosticRecording { id: string; truth: number; original: { label: number; accepted: boolean; reason: string; distance: number; margin: number }; modes: { timing: string; events: DiagnosticEvent[]; finalState: string; reason: string }[]; }
const continuous: DiagnosticRecording[]=[];
for(let i=0;i<rows.length;i++){
 const raw=rows[i].frames;
 const modes=[];
 for(const timing of ["recorded-time","15fps-frame-replay"]){
  const segmenter=new PhraseSegmenter(550);
  const shifted=raw.map((f,j)=>({...f,timestamp:400+(timing==="recorded-time"?f.timestamp-raw[0].timestamp:j*1000/15)}));
  const stream=[...Array.from({length:6},(_,j)=>({...raw[0],timestamp:j*1000/15})),...shifted,...Array.from({length:20},(_,j)=>({...raw.at(-1)!,timestamp:shifted.at(-1)!.timestamp+(j+1)*1000/15}))];
  const events=[];
  for(const f of stream){const segment=segmenter.push(f);if(segment){try{const m=predictTemplates(features(segment.frames,model.representation),model,rows[i].id);events.push({label:m.label,accepted:m.accepted,reason:m.reason,distance:m.distance,margin:m.margin,frames:segment.frames.length,spanMs:segment.frames.at(-1)!.timestamp-segment.frames[0].timestamp});}catch(e){events.push({error:String(e)});}}}
  modes.push({timing,events,finalState:segmenter.state,reason:segmenter.reason});
 }
 const original=predictTemplates(values[i],model,rows[i].id);
 continuous.push({id:rows[i].id,truth:rows[i].label,original:{label:original.label,accepted:original.accepted,reason:original.reason,distance:original.distance,margin:original.margin},modes});
}
const continuousSummary=["recorded-time","15fps-frame-replay"].map(timing=>({timing,perClass:Array.from({length:7},(_,label)=>{const rr=continuous.filter(r=>r.truth===label);return {label,support:rr.length,noEvent:rr.filter(r=>!r.modes.find(m=>m.timing===timing)!.events.length).length,correctCaptions:rr.filter(r=>r.modes.find(m=>m.timing===timing)!.events.some(e=>"accepted"in e&&e.accepted&&e.label===label&&label<6)).length,wrongCaptions:rr.filter(r=>r.modes.find(m=>m.timing===timing)!.events.some(e=>"accepted"in e&&e.accepted&&e.label!==label)).length};})}));
const latency=[];for(const candidate of candidates){const samples=[];for(let i=0;i<10;i++){const start=performance.now();const distances=Array.from({length:7},(_,label)=>aggregate(model.templates.filter(t=>t.label===label).map(t=>sequenceDistance(values[i],t.values,model.representation,"dtw")),candidate));decide(distances,model);samples.push(performance.now()-start);}latency.push({candidate,milliseconds:quantiles(samples)});}
for(const [p,expected]of Object.entries(before))if(sha(await readFile(p))!==expected)throw new Error("Frozen artifact changed: "+p);
await save("diagnostics",{scope:"Exploratory development only. Full-data LOO/replay is not independent accuracy. Limited signers, sparse unknown data; no physical signing performed.",modelSha256:sha(bytes),candidateDefault:"unchanged baseline; no candidate deployed",protocols,pairDistributions,rawStatistics,continuous,continuousSummary,latency,preservedFiles:Object.keys(before).length});
console.info("Continuous summary",JSON.stringify(continuousSummary));console.info("Latency",JSON.stringify(latency));console.info("Private report",output);
