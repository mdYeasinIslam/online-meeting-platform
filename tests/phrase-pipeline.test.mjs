import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm, mkdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as tf from '@tensorflow/tfjs';
import { trainingSample } from './helpers/phrase-training-fixture.mjs';
import { encodePhraseBundle } from '../src/@modules/research/phrase-training/dataset.ts';
import { validatePhraseFeatures } from '../src/@modules/phrase-recognition/preprocess.ts';
import { auditDataset } from '../scripts/phrase-audit.mts';
import { prepareData, splitRecordings, hash, validatePrepared } from '../research/phrase/data.ts';
import { buildModel, DEFAULT_CONFIG, fit, augment, probabilities, trainPrepared } from '../research/phrase/train.ts';
import { calibrate, metrics } from '../research/phrase/metrics.ts';
import { saveModel, loadModel } from '../research/temporal/model.ts';
import { PHRASE_VOCABULARY } from '../src/@modules/research/phrase-training/vocabulary.ts';

const row = (index, label, participantId='P001', sessionId='S001') => {
  const s = trainingSample(index, label);
  return { id:s.id, participantId, sessionId, label, values:s.values, source:{file:'test-only',index} };
};
test('split gates enforce signer boundaries and complete training class coverage', () => {
  const rows = [0,1,2,3,4,5,6].flatMap(label => [row(label+1,label),row(label+11,label,'P002'),row(label+21,label,'P003')]);
  const plan={sourceManifestSha256:'test',validationUnit:'participant',splits:{train:[{participantId:'P001'}],validation:[{participantId:'P002'}],test:[{participantId:'P003'}]}};
  assert.equal(splitRecordings(rows,plan).train.length,7);
  assert.throws(()=>splitRecordings(rows.filter(r=>!(r.participantId==='P001'&&r.label===6)),plan),/every class/);
  assert.throws(()=>splitRecordings(rows,{...plan,splits:{...plan.splits,test:[{participantId:'P001'}]}}),/exactly one split/);
});
test('unknown metrics remain null without coverage and rejection excludes unknown captions',()=>{
  const p=label=>Array.from({length:7},(_,i)=>i===label?1:0);
  const m=metrics([0,6,6],[p(6),p(0),p(6)],.8);
  assert.equal(m.rejection.unknownFalseAcceptRate,.5);
  assert.equal(m.rejection.supportedFalseRejectRate,1);
  assert.equal(metrics([0],[p(0)],.8).rejection.unknownFalseAcceptRate,null);
  assert.equal(metrics([0],[p(0)],.8).perClass[6].recall,null);
  assert.equal(calibrate([0],[p(0)]).calibrated,false);
  assert.equal(calibrate([0,6],[p(0),p(6)]).calibrated,true);
});
test('source-bound resolution is required; features stay byte-for-byte unchanged', async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'phrase-source-'));
  try {
    const a=trainingSample(1,0),b={...a,participantId:'P002'};
    await writeFile(path.join(root,'a.json'),encodePhraseBundle([a]));
    await writeFile(path.join(root,'b.json'),encodePhraseBundle([b]));
    const audit=await auditDataset(root);
    const plan={sourceManifestSha256:audit.sourceManifestSha256,validationUnit:'participant',splits:{train:[],validation:[],test:[]}};
    await assert.rejects(prepareData(root,plan,null),/identity conflicts/);
    await assert.rejects(prepareData(root,{...plan,sourceManifestSha256:'stale'},null),/stale/);
    // Complete synthetic test-only sources exercise approved resolution and split freezing.
    const all=[];for(let label=0;label<7;label++)for(let p=1;p<=3;p++)all.push({...trainingSample(20+label*3+p,label),participantId:`P00${p}`});
    await writeFile(path.join(root,'all.json'),encodePhraseBundle(all));
    const audit2=await auditDataset(root);
    const plan2={...plan,sourceManifestSha256:audit2.sourceManifestSha256,splits:{train:[{participantId:'P001'}],validation:[{participantId:'P002'}],test:[{participantId:'P003'}]}};
    const resolution={sourceManifestSha256:audit2.sourceManifestSha256,confirmedBy:'test fixture only',choices:[{id:a.id,keepFile:'a.json'}]};
    const prepared=await prepareData(root,plan2,resolution);
    assert.equal(hash(prepared.groups.train.find(r=>r.id===a.id).values),hash(a.values));
    assert.equal(validatePrepared(prepared),prepared);
    prepared.groups.test[0].participantId='P001';
    assert.throws(()=>validatePrepared(prepared),/exactly one split|leakage|assignment/);
  }finally{await rm(root,{recursive:true,force:true});}
});
test('augmentation preserves shape, masks and source features',()=>{
  const values=trainingSample(1).values,original=hash(values),result=augment(values,()=>.9);
  validatePhraseFeatures(result);assert.equal(hash(values),original);
  assert.notEqual(hash(values),hash(result));
});
test('GRU, LSTM and baseline fit/export/reload smoke uses synthetic fixtures only',async()=>{
  await tf.setBackend('cpu');await tf.ready();
  const root=await mkdtemp(path.join(tmpdir(),'phrase-model-'));
  try{
    const train=Array.from({length:7},(_,i)=>row(i+1,i));
    const validation=Array.from({length:7},(_,i)=>row(i+20,i,'P002'));
    const config={...DEFAULT_CONFIG,epochs:1,units:2,batchSize:7};
    for(const architecture of ['baseline','gru','lstm']){
      const directory=path.join(root,architecture);await mkdir(directory);
      const model=buildModel(architecture,config);
      try{
        const result=await fit(model,train,validation,config);assert.equal(result.history.length,1);
        assert.equal(result.originalTrainCount,7);
        const expected=probabilities(model,validation);await saveModel(model,directory);
        const reloaded=await loadModel(directory);
        try{const actual=probabilities(reloaded,validation);assert.ok(Math.max(...actual.flatMap((r,i)=>r.map((n,j)=>Math.abs(n-expected[i][j]))))<1e-6);}
        finally{reloaded.dispose();}
        // Optional real Chromium parity, enabled explicitly for local verification.
        if(process.env.PHRASE_PIPELINE_BROWSER==='1'){
          await writeFile(path.join(directory,'comparison.private.json'),JSON.stringify({input:validation.map(r=>r.values),expected,tolerance:1e-6}));
          const {compareBrowser}=await import('../research/phrase/browser.ts');assert.equal((await compareBrowser(directory)).passed,true);
        }
      }finally{model.optimizer.dispose();model.dispose();}
    }
    const {DEFAULT_CONFIG:defaults}=await import('../research/phrase/train.ts');
    assert.equal(defaults.augmentation,false);
  }finally{await rm(root,{recursive:true,force:true});}
});
test('training refuses unapproved prepared hash before writing a run',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'phrase-approval-'));
  const output=path.resolve('dataset/exports/phrase-v3',`synthetic-smoke-${randomUUID()}`);
  try{
    const plan={sourceManifestSha256:'test',validationUnit:'participant',splits:{train:[{participantId:'P001'}],validation:[{participantId:'P002'}],test:[{participantId:'P003'}]}};
    const groups=Object.fromEntries(['train','validation','test'].map((split,p)=>[split,Array.from({length:7},(_,label)=>row(1+p*7+label,label,`P00${p+1}`))]));
    const prepared={schemaVersion:1,kind:'bdsl-phrase-prepared-v1',purpose:'synthetic-smoke',preprocessingVersion:'phrase-frame-index-v1',inputShape:[32,128],vocabulary:PHRASE_VOCABULARY,sourceManifestSha256:'test',resolution:null,plan,groups,coverage:{train:Array(7).fill(1),validation:Array(7).fill(1),test:Array(7).fill(1)},warnings:[]};
    await writeFile(path.join(root,'prepared.json'),JSON.stringify(prepared));
    await assert.rejects(trainPrepared(path.join(root,'prepared.json'),'public/never',DEFAULT_CONFIG,'not-approved'),/explicitly approved/);
    await trainPrepared(path.join(root,'prepared.json'),output,{...DEFAULT_CONFIG,architectures:['baseline'],epochs:1},hash(prepared));
    const complete=JSON.parse(await readFile(path.join(output,'completed.json'),'utf8'));
    assert.equal(complete.finalTraining,false);
    assert.equal(complete.purpose,'synthetic-smoke');
    assert.equal(JSON.parse(await readFile(path.join(output,'parity.json'),'utf8')).trainedToExport.passed,true);
    assert.equal(JSON.parse(await readFile(path.join(output,'selection.json'),'utf8')).architecture,'baseline');
    assert.equal(JSON.parse(await readFile(path.join(output,'evaluation.json'),'utf8')).test.samples,7);
  }finally{await rm(root,{recursive:true,force:true});await rm(output,{recursive:true,force:true});}
});
