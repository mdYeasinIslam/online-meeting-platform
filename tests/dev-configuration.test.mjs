import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

test('normal dev defaults to protected loopback and rejects public binding',()=>{
 const result=spawnSync(process.execPath,['scripts/dev.mjs','--hostname','0.0.0.0'],{encoding:'utf8',env:{...process.env,PHRASE_LOCAL_MODEL_LOADING:''}});
 assert.notEqual(result.status,0);assert.match(result.stderr,/Private model mode requires a loopback hostname/);
});
test('explicit development opt-out preserves normal Next CLI behavior',()=>{
 const result=spawnSync(process.execPath,['scripts/dev.mjs','--help'],{encoding:'utf8',env:{...process.env,PHRASE_LOCAL_MODEL_LOADING:'0'},timeout:15000});
 assert.equal(result.status,0,result.stderr);assert.match(result.stdout,/next dev|Start|development/i);
});

test('production process vetoes a forged development policy object',()=>{
 const code=`import { localDistributionAllowed } from './src/@modules/phrase-recognition/server/local-distribution.ts';console.info(localDistributionAllowed(new Request('http://localhost:3000/api/local-recognition-model',{headers:{host:'localhost:3000'}}),{NODE_ENV:'development',PHRASE_LOCAL_MODEL_LOADING:'1',PHRASE_LOOPBACK_BOUND:'1'}));`;
 const result=spawnSync(process.execPath,['--experimental-strip-types','--input-type=module','-e',code],{encoding:'utf8',env:{...process.env,NODE_ENV:'production'}});
 assert.equal(result.status,0,result.stderr);assert.equal(result.stdout.trim(),'false');
});
