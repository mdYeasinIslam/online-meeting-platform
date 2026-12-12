import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { AUTH_DOMAIN_PREFIX, canonicalize, codeIdentity, consumeApprovalNonce, deriveKeyIdFromSpkiDer } from '../research/phrase/authorization.ts';
import { DEFAULT_CONFIG, TRAINING_IMPLEMENTATION_FILES, trainAuthorizedView } from '../research/phrase/train.ts';
import { EVALUATION_IMPLEMENTATION_FILES, evaluateSelectedModel, verifyFreezeRecordedArtifacts } from '../research/phrase/evaluate-selected.mts';
import { hash, sha256 } from '../research/phrase/data.ts';
import { APPROVED_HISTORICAL_TRAIN_SOURCE_SHA256, APPROVED_PREPARED_V2_CANONICAL_SHA256, APPROVED_PREPARED_V2_FREEZE_SHA256, PREPARED_V2_FREEZE_PATH, PREPARED_V2_PATH, APPROVED_PREPROCESSING_SOURCE_SHA256, APPROVED_RESOLUTION_MANIFEST_PATH, APPROVED_RESOLUTION_MANIFEST_SHA256, APPROVED_SOURCE_MANIFEST_SHA256, APPROVED_SPLIT_MANIFEST_PATH, APPROVED_SPLIT_MANIFEST_SHA256, APPROVED_TRAINING_CONFIG_SHA256, VIEW_KIND } from '../research/phrase/view.ts';
import { PHRASE_VOCABULARY } from '../src/@modules/research/phrase-training/vocabulary.ts';
import { trainingSample } from './helpers/phrase-training-fixture.mjs';

const tempRoots = [];
async function tempRoot(prefix) { const value = await mkdtemp(path.join(os.tmpdir(), prefix)); tempRoots.push(value); return value; }
const digest = value => createHash('sha256').update(value).digest('hex');
const keypair = () => generateKeyPairSync('ed25519');
function signed(payload, privateKey) { return canonicalize({ payload, signature: sign(null, Buffer.concat([Buffer.from(AUTH_DOMAIN_PREFIX), Buffer.from(canonicalize(payload))]), privateKey).toString('base64') }); }
function approval(domain, keyId, nonce, extra = {}) {
  const now=Date.now(), issuedAt=extra.valid?new Date(now-60_000).toISOString():'2020-01-01T00:00:00Z', expiresAt=extra.valid?new Date(now+24*60*60*1000).toISOString():'2020-01-02T00:00:00Z';
  const common = { schema:'bdsl-phrase-approval/v1', domain, approvalId:`approval-${keyId}`, keyId, issuedAt, expiresAt, nonce, freeze:{path:PREPARED_V2_FREEZE_PATH,sha256:APPROVED_PREPARED_V2_FREEZE_SHA256} };
  return domain.endsWith('TRAINING') ? { ...common, operation:'train', trainValidationView:extra.view, trainingConfigSha256:hash(DEFAULT_CONFIG), trainingImplementationSha256:extra.trainingHash, outputRunId:'run-test' } : { ...common, operation:'evaluate-selected-model', run:extra.run, selectedModel:extra.model, evaluationImplementationSha256:extra.evaluationHash, outputEvaluationId:'eval-test' };
}
function makeView() {
  const row=(i,label,signer)=>{const sample=trainingSample(i,label);return {id:sample.id,participantId:signer,sessionId:`session-${signer}`,label,values:sample.values,source:{file:'fixture-only',index:i}}};
  const view={schemaVersion:1,kind:VIEW_KIND,purpose:'real-recordings',preprocessingVersion:'phrase-frame-index-v1',inputShape:[32,128],vocabulary:PHRASE_VOCABULARY,sourceManifestSha256:APPROVED_SOURCE_MANIFEST_SHA256,preparedSha256:APPROVED_PREPARED_V2_CANONICAL_SHA256,freezeSha256:APPROVED_PREPARED_V2_FREEZE_SHA256,trainingConfigSha256:APPROVED_TRAINING_CONFIG_SHA256,plan:{sourceManifestSha256:APPROVED_SOURCE_MANIFEST_SHA256,validationUnit:'participant',splits:{train:[{participantId:'fixture-train'}],validation:[{participantId:'fixture-validation'}]}},groups:{train:Array.from({length:7},(_,i)=>row(i+1,i,'fixture-train')),validation:Array.from({length:7},(_,i)=>row(i+21,i,'fixture-validation'))},coverage:{train:Array(7).fill(1),validation:Array(7).fill(1)},warnings:[]};
  return view;
}
async function writeView(dir) {
  await mkdir(dir,{recursive:true,mode:0o700}); const v=makeView(), vb=`${JSON.stringify(v,null,2)}\n`;
  const manifest={schemaVersion:1,kind:'bdsl-phrase-train-validation-view-manifest-v1',viewPath:'view.json',viewByteSha256:sha256(vb),viewCanonicalSha256:hash(v),partitions:{train:{count:7,canonicalSha256:hash(v.groups.train)},validation:{count:7,canonicalSha256:hash(v.groups.validation)}},sourceFreeze:{path:PREPARED_V2_FREEZE_PATH,byteSha256:v.freezeSha256},preparedSource:{path:PREPARED_V2_PATH,byteSha256:'6f390bbc0cce358098ca18d0094f518d9a3430e607637735fb3025290a43786d',canonicalSha256:v.preparedSha256},sourceManifestSha256:v.sourceManifestSha256,resolutionManifest:{path:APPROVED_RESOLUTION_MANIFEST_PATH,sha256:APPROVED_RESOLUTION_MANIFEST_SHA256},splitManifest:{path:APPROVED_SPLIT_MANIFEST_PATH,sha256:APPROVED_SPLIT_MANIFEST_SHA256},vocabularyCanonicalSha256:hash(v.vocabulary),preprocessing:{version:v.preprocessingVersion,inputShape:v.inputShape,featureOrder:['right.xyz[63]','left.xyz[63]','right.present','left.present'],sourceSha256:APPROVED_PREPROCESSING_SOURCE_SHA256},trainingConfiguration:{identity:'research/phrase/train.ts DEFAULT_CONFIG',canonicalSha256:APPROVED_TRAINING_CONFIG_SHA256,historicalSourcePath:'research/phrase/train.ts',historicalSourceSha256:APPROVED_HISTORICAL_TRAIN_SOURCE_SHA256,historicalSourceVerification:'preserved-from-freeze'},testPartitionIncluded:false,testBytesAccessedDuringGeneration:true,generatedAt:'2026-12-12T00:00:00.000Z'};
  const mb=`${JSON.stringify(manifest,null,2)}\n`; await writeFile(path.join(dir,'view.json'),vb,{mode:0o600}); await writeFile(path.join(dir,'manifest.json'),mb,{mode:0o600}); return {view:v,viewBytes:vb,manifest,manifestBytes:mb};
}
async function copyIdentityFiles(root, files) { for(const relative of files){const target=path.join(root,relative);await mkdir(path.dirname(target),{recursive:true});await cp(new URL(`../${relative}`,import.meta.url),target);} }
function registryBytes(entries) { return canonicalize({schema:'bdsl-phrase-trusted-keys/v1',keys:entries.map(({keyId,publicKey,domains})=>({keyId,publicKeySpkiBase64:publicKey.export({format:'der',type:'spki'}).toString('base64'),domains,notBefore:'2019-01-01T00:00:00Z',notAfter:'2030-01-01T00:00:00Z'})),revoked:[]}); }

test('actual Phase 6 trainer rejects a valid-shaped frozen view before training when approval is expired', async t => {
  const project=await tempRoot('phrase-p6-entry-'), keyRoot=await tempRoot('phrase-p6-keyring-'), oldCwd=process.cwd(), oldKey=process.env.PHRASE_APPROVAL_KEYRING, oldPin=process.env.PHRASE_APPROVAL_KEYRING_SHA256;
  try {
    await copyIdentityFiles(project,TRAINING_IMPLEMENTATION_FILES); process.chdir(project);
    const phraseRoot=path.join(project,'dataset/exports/phrase-v3'), viewDir=path.join(phraseRoot,'views/view-test'), approvals=path.join(phraseRoot,'approvals');
    await mkdir(approvals,{recursive:true,mode:0o700}); const f=await writeView(viewDir);
    const pair=keypair(), keyId=deriveKeyIdFromSpkiDer(pair.publicKey.export({format:'der',type:'spki'})); const impl=await codeIdentity([...TRAINING_IMPLEMENTATION_FILES]);
    const viewPath=path.relative(project,viewDir).split(path.sep).join('/');
    const p=approval('BDSL-PHRASE-PHASE6-TRAINING',keyId,Buffer.alloc(32,6).toString('base64url'),{view:{path:viewPath,manifestSha256:sha256(f.manifestBytes),contentSha256:sha256(f.viewBytes)},trainingHash:impl});
    const approvalPath=path.join(approvals,'expired.json'); await writeFile(approvalPath,signed(p,pair.privateKey),{mode:0o600});
    const registry=registryBytes([{keyId,publicKey:pair.publicKey,domains:[p.domain]}]), registryPath=path.join(keyRoot,'registry.json'); await writeFile(registryPath,registry,{mode:0o600});
    process.env.PHRASE_APPROVAL_KEYRING=registryPath; process.env.PHRASE_APPROVAL_KEYRING_SHA256=digest(registry);
    await assert.rejects(trainAuthorizedView(viewDir,path.join(phraseRoot,'runs/run-test'),approvalPath),/validity window/);
    await assert.rejects(readFile(path.join(phraseRoot,'prepared-v2/prepared.json')),{code:'ENOENT'});
    await assert.rejects(readFile(path.join(phraseRoot,'runs/run-test')),{code:'ENOENT'});
    const altered=structuredClone(f.view); altered.trainingConfigSha256='0'.repeat(64);
    await writeFile(path.join(viewDir,'view.json'),`${JSON.stringify(altered,null,2)}\n`,{mode:0o600});
    await assert.rejects(trainAuthorizedView(viewDir,path.join(phraseRoot,'runs/run-test'),approvalPath),/Incompatible train\/validation view contract/);
  } finally { process.chdir(oldCwd); if(oldKey===undefined)delete process.env.PHRASE_APPROVAL_KEYRING;else process.env.PHRASE_APPROVAL_KEYRING=oldKey; if(oldPin===undefined)delete process.env.PHRASE_APPROVAL_KEYRING_SHA256;else process.env.PHRASE_APPROVAL_KEYRING_SHA256=oldPin; }
});

test('actual Phase 7 evaluator rejects expired independent approval before opening held-out data', async () => {
  const project=await tempRoot('phrase-p7-entry-'), keyRoot=await tempRoot('phrase-p7-keyring-'), oldCwd=process.cwd(), oldKey=process.env.PHRASE_APPROVAL_KEYRING, oldPin=process.env.PHRASE_APPROVAL_KEYRING_SHA256;
  try {
    await copyIdentityFiles(project,[...new Set([...TRAINING_IMPLEMENTATION_FILES,...EVALUATION_IMPLEMENTATION_FILES])]); process.chdir(project);
    const phraseRoot=path.join(project,'dataset/exports/phrase-v3'), runDir=path.join(phraseRoot,'runs/run-test'), approvals=path.join(phraseRoot,'approvals'), viewDir=path.join(phraseRoot,'views/view-test'), modelDir=path.join(runDir,'baseline');
    await mkdir(approvals,{recursive:true,mode:0o700}); await mkdir(modelDir,{recursive:true,mode:0o700}); const f=await writeView(viewDir);
    const p6pair=keypair(), p7pair=keypair(), p6id=deriveKeyIdFromSpkiDer(p6pair.publicKey.export({format:'der',type:'spki'})),p7id=deriveKeyIdFromSpkiDer(p7pair.publicKey.export({format:'der',type:'spki'}));
    const p6impl=await codeIdentity([...TRAINING_IMPLEMENTATION_FILES]), p7impl=await codeIdentity([...EVALUATION_IMPLEMENTATION_FILES]);
    const viewPath=path.relative(project,viewDir).split(path.sep).join('/'), p6=approval('BDSL-PHRASE-PHASE6-TRAINING',p6id,Buffer.alloc(32,7).toString('base64url'),{valid:true,view:{path:viewPath,manifestSha256:sha256(f.manifestBytes),contentSha256:sha256(f.viewBytes)},trainingHash:p6impl});
    const p6File=path.join(approvals,'phase6.json'); await writeFile(p6File,signed(p6,p6pair.privateKey),{mode:0o600});
    const p6NonceRoot=path.join(phraseRoot,'security'); await consumeApprovalNonce(p6,p6NonceRoot);
    const modelBytes=Buffer.from('{"fixture":"model"}'),weights=Buffer.from('fixture weights'),contract=Buffer.from(JSON.stringify({preparedHash:f.view.preparedSha256,inputShape:[32,128],featureOrder:['right.xyz[63]','left.xyz[63]','right.present','left.present']}));
    await writeFile(path.join(modelDir,'model.json'),modelBytes,{mode:0o600}); await writeFile(path.join(modelDir,'weights.bin'),weights,{mode:0o600}); await writeFile(path.join(modelDir,'inference-contract.json'),contract,{mode:0o600});
    const selection={architecture:'baseline',calibration:{threshold:0.5},criterion:'minimum best validation loss',candidates:[{architecture:'baseline',validationLoss:1}]};
    const run={kind:'bdsl-phrase-training-run-v1',runId:'run-test',status:'complete',purpose:'real-recordings',viewDirectory:viewPath,preparedHash:f.view.preparedSha256,trainValidationViewSha256:sha256(f.viewBytes),viewManifestSha256:sha256(f.manifestBytes),freezeSha256:f.view.freezeSha256,trainingConfigSha256:hash(DEFAULT_CONFIG),trainingImplementationSha256:p6impl,authorizationSha256:sha256(canonicalize(p6)),phase6ApprovalFile:path.relative(project,p6File).split(path.sep).join('/'),approvalId:p6.approvalId,keyId:p6id,config:DEFAULT_CONFIG};
    const runBytes=`${JSON.stringify(run,null,2)}\n`, selectionBytes=`${JSON.stringify(selection,null,2)}\n`;
    await writeFile(path.join(runDir,'run.json'),runBytes,{mode:0o600}); await writeFile(path.join(runDir,'selection.json'),selectionBytes,{mode:0o600});
    const completed={kind:'bdsl-phrase-training-complete-v1',runId:'run-test',trainingComplete:true,testEvaluated:false,architecture:'baseline',purpose:'real-recordings',preparedHash:f.view.preparedSha256,freezeSha256:f.view.freezeSha256,viewManifestSha256:sha256(f.manifestBytes),trainingConfigSha256:hash(DEFAULT_CONFIG),trainingImplementationSha256:p6impl,authorizationSha256:run.authorizationSha256,phase6ApprovalFile:run.phase6ApprovalFile,modelSha256:digest(modelBytes),weightsSha256:digest(weights),inferenceContractSha256:digest(contract)};
    await writeFile(path.join(runDir,'completed.json'),JSON.stringify(completed),{mode:0o600});
    const p7=approval('BDSL-PHRASE-PHASE7-HELDOUT-EVALUATION',p7id,Buffer.alloc(32,8).toString('base64url'),{run:{runId:'run-test',runManifestSha256:digest(runBytes),selectionManifestSha256:digest(selectionBytes)},model:{architecture:'baseline',modelJsonSha256:digest(modelBytes),weightsSha256:digest(weights),inferenceContractSha256:digest(contract)},evaluationHash:p7impl});
    const p7File=path.join(approvals,'phase7-expired.json'); await writeFile(p7File,signed(p7,p7pair.privateKey),{mode:0o600});
    const registry=registryBytes([{keyId:p6id,publicKey:p6pair.publicKey,domains:[p6.domain]},{keyId:p7id,publicKey:p7pair.publicKey,domains:[p7.domain]}]), registryPath=path.join(keyRoot,'registry.json'); await writeFile(registryPath,registry,{mode:0o600});
    process.env.PHRASE_APPROVAL_KEYRING=registryPath; process.env.PHRASE_APPROVAL_KEYRING_SHA256=digest(registry);
    await assert.rejects(evaluateSelectedModel(runDir,p7File),/validity window/);
    await assert.rejects(readFile(path.join(project,PREPARED_V2_PATH)),{code:'ENOENT'});
  } finally { process.chdir(oldCwd); if(oldKey===undefined)delete process.env.PHRASE_APPROVAL_KEYRING;else process.env.PHRASE_APPROVAL_KEYRING=oldKey; if(oldPin===undefined)delete process.env.PHRASE_APPROVAL_KEYRING_SHA256;else process.env.PHRASE_APPROVAL_KEYRING_SHA256=oldPin; }
});

test('Phase 7 freeze verification rejects modified freeze bytes before opening recorded artifacts', async () => {
  const original=process.cwd(), root=await tempRoot('phrase-freeze-gate-');
  try {
    process.chdir(root);
    await assert.rejects(verifyFreezeRecordedArtifacts(Buffer.from('{"recordedFiles":{"dataset/dataset.zip":"'+'0'.repeat(64)+'"}}'),APPROVED_PREPARED_V2_FREEZE_SHA256),/independently pinned freeze identity/);
    await assert.rejects(readFile(path.join(root,PREPARED_V2_PATH)),{code:'ENOENT'});
  } finally { process.chdir(original); }
});

test.after(async()=>{for(const root of tempRoots)await rm(root,{recursive:true,force:true});});
