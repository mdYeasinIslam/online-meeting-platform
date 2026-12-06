import { test, expect, type Browser, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { PhraseFrame } from '../src/@modules/phrase-recognition/preprocess';

type State = Window & { fixtureFrames: PhraseFrame[]; fixtureRead: number; cameraRequests: number; peers: RTCPeerConnection[]; captionLatencies: number[]; sockets: WebSocket[] };
async function participant(browser:Browser,name:string,invite?:string,realHands=false){
 const context=await browser.newContext({permissions:['camera','microphone']});
 await context.addInitScript(()=>{
  const w=window as unknown as State;w.sockets=[];const Socket=window.WebSocket;window.WebSocket=class extends Socket{constructor(url:string|URL,protocols?:string|string[]){super(url,protocols);w.sockets.push(this);}};w.captionLatencies=[];const seen=new Set<string>();new MutationObserver(()=>{document.querySelectorAll("[data-caption-id]").forEach(element=>{const id=element.getAttribute("data-caption-id")!;if(seen.has(id))return;seen.add(id);const timestamp=element.querySelector("time")?.getAttribute("datetime");if(timestamp)w.captionLatencies.push(Date.now()-Date.parse(timestamp));});}).observe(document,{subtree:true,childList:true});w.fixtureFrames=[];w.fixtureRead=0;w.cameraRequests=0;w.peers=[];
  const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia=async options=>{if(options?.video)w.cameraRequests++;return original(options);};
  const Peer=window.RTCPeerConnection;window.RTCPeerConnection=class extends Peer{constructor(config?:RTCConfiguration){super(config);w.peers.push(this);}};
 });
 const page=await context.newPage();page.setDefaultTimeout(15000);
 // Test-only detector replacement inside the served third-party JS. The application
 // has no test injection API. Real segmentation, geometry, DTW and LiveKit remain.
 if(!realHands)await page.route('**/_next/static/chunks/*mediapipe*',async route=>{
  const response=await route.fetch();let body=await response.text();
  if(body.includes('za("Hands",od)')||body.includes('za("Hands", od)'))body=body.replace(/za\("Hands",\s*od\)/g,`za("Hands", class {
   setOptions(){} initialize(){if(window.fixtureDelayInitialize){window.fixtureInitializeWaiting=true;return new Promise(resolve=>{window.fixtureReleaseInitialize=resolve;});}return Promise.resolve()} close(){return Promise.resolve()} onResults(fn){this.callback=fn}
   send({image}){if(window.checkOrientation){const canvas=document.createElement("canvas");canvas.width=4;canvas.height=2;const c=canvas.getContext("2d");c.drawImage(image,0,0,4,2);window.detectorPixels=Array.from(c.getImageData(0,0,4,1).data);}const f=window.fixtureFrames.shift(); if(f)window.fixtureRead++; const hands=f?f.hands:[];const landmarks=[],labels=[];
    hands.forEach((h,i)=>{if(h){landmarks.push(h);labels.push({label:i===0?"Right":"Left",score:.99})}});
    this.callback({multiHandLandmarks:landmarks,multiHandedness:labels});return Promise.resolve();}
  })`);
  await route.fulfill({response,body});
 });
 await page.goto('/auth');
 await page.getByRole('button',{name:'Create an account',exact:true}).click();
 await page.getByLabel('Display name').fill(name);await page.getByLabel('Email',{exact:true}).fill(`${randomUUID()}@example.com`);await page.getByLabel('Password',{exact:true}).fill('meeting phrase test password 123');
 await page.getByRole('button',{name:'Create account',exact:true}).click();await expect(page).toHaveURL('http://localhost:3000/');await page.goto(invite||'/dashboard');
 return{page,context};
}
async function join(page:Page,host?:Page){await page.getByLabel('Microphone on when joining').check();await page.getByRole('button',{name:'Join Meeting',exact:true}).click();await expect.poll(async()=>{if(host){const accept=host.getByRole('button',{name:'Accept',exact:true});if(await accept.isVisible())await accept.click();}return page.getByRole('button',{name:'Turn camera off',exact:true}).isEnabled().catch(()=>false);},{timeout:45000}).toBe(true).catch(async error=>{console.info('Join failure UI:',(await page.locator('body').innerText()).slice(-3500));throw error;});}
async function openSign(page:Page){if(await page.getByRole('button',{name:'Open chat',exact:true}).isVisible())await page.getByRole('button',{name:'Open chat',exact:true}).click();await page.getByRole('tab',{name:'Sign Message',exact:true}).click();}
async function replay(page:Page,raw:PhraseFrame[]){const first=raw[0],last=raw.at(-1)!;await page.evaluate(frames=>{(window as unknown as State).fixtureFrames=frames;},[...Array(6).fill(first),...raw,...Array(20).fill(last)]);}
async function media(page:Page){return page.evaluate(async()=>{let frames=0,audio=0;for(const peer of (window as unknown as State).peers){if(peer.connectionState==='closed')continue;for(const r of(await peer.getStats()).values())if(r.type==='inbound-rtp'){frames+=r.framesDecoded??0;audio+=r.kind==='audio'?r.bytesReceived??0:0;}}return{frames,audio};});}

async function research(page:Page){const details=page.getByTestId('meeting-research-controls');if(!(await details.getAttribute('open'))&&await details.getAttribute('open')===null)await details.locator('summary').first().click();}
async function drained(page:Page,timeout=15000){await expect.poll(()=>page.evaluate(()=>(window as unknown as State).fixtureFrames.length),{timeout}).toBe(0);}
async function fixture(label:number){const data=JSON.parse(await readFile('dataset/exports/phrase-v3/prepared-v1/prepared.json','utf8'));const row=Object.values(data.groups).flat().find(r=>(r as {label:number}).label===label) as {source:{file:string;index:number}};return (JSON.parse(await readFile('dataset/phrase-training/'+row.source.file,'utf8')).samples[row.source.index].frames) as PhraseFrame[];}

test('automatic model loading, retry, repeated signs and actual two-participant captions',async({browser})=>{
 test.setTimeout(240000);
 const a=await participant(browser,'Phrase Alice');let b:Awaited<ReturnType<typeof participant>>|undefined;
 let staticRequests=0,modelRequests=0,receiverModelRequests=0,failOnce=true;
 a.page.on('request',r=>{const path=new URL(r.url()).pathname;if(path.startsWith('/model/'))staticRequests++;if(path==='/api/local-recognition-model')modelRequests++;});
 await a.page.route('**/api/local-recognition-model?version=*',async route=>{if(failOnce){failOnce=false;await route.fulfill({status:503,body:'Transient local test failure'});}else await route.continue();});
 try{
  await a.page.getByRole('button',{name:'Create meeting',exact:true}).click();await expect(a.page.getByRole('heading',{name:'Ready to join?',exact:true})).toBeVisible();const invite=a.page.url();await join(a.page);
  b=await participant(browser,'Phrase Bob',invite);b.page.on('request',r=>{if(new URL(r.url()).pathname==='/api/local-recognition-model')receiverModelRequests++;});await join(b.page,a.page);
  await expect(a.page.locator('article[data-participant]')).toHaveCount(2);
  let before=await media(b.page);const captures=await a.page.evaluate(()=>(window as unknown as State).cameraRequests);
  expect(modelRequests).toBe(0);expect(receiverModelRequests).toBe(0);
  // Ordinary user starts with the existing hand button; no model file selection.
  await a.page.getByRole('button',{name:'Start sign recognition',exact:true}).click();
  await expect(a.page.getByText(/Sign Language Mode could not load:/)).toBeVisible();expect(staticRequests).toBe(0);
  await a.page.getByRole('button',{name:'Retry Sign Language Mode',exact:true}).click();
  await expect(a.page.getByText('Listening for complete phrases; captions send automatically')).toBeVisible({timeout:45000});
  const loads=modelRequests;expect(loads).toBe(4);
  await research(a.page);await expect(a.page.getByLabel('Recognition mode',{exact:true})).toHaveValue('phrase');await expect(a.page.getByLabel('End evidence',{exact:true})).toHaveValue('550');
  await expect(a.page.getByTestId('meeting-recognition-diagnostics')).toContainText('Static recognizer: stopped');
  await a.page.getByRole('button',{name:'Close sidebar',exact:true}).click();
  const raw=await fixture(0),fine=await fixture(4),negative=await fixture(6);
  await replay(a.page,raw);await openSign(b.page);await expect(b.page.locator('[data-caption-id]')).toHaveCount(1,{timeout:15000});
  await expect(b.page.locator('[data-caption-id]')).toContainText('হ্যালো');await expect(b.page.locator('[data-caption-id]')).toContainText('Phrase Alice');
  await replay(a.page,raw);await expect(b.page.locator('[data-caption-id]')).toHaveCount(2,{timeout:15000});
  await replay(a.page,fine);await expect(b.page.locator('[data-caption-id]')).toHaveCount(3,{timeout:15000});await expect(b.page.locator('[data-caption-id]').last()).toContainText('আমি ভালো আছি');
  await openSign(a.page);await expect(a.page.locator('[data-caption-id]')).toHaveCount(3);await research(a.page);
  await a.page.getByLabel('Recognition mode',{exact:true}).selectOption('static');await a.page.getByRole('button',{name:'Start sign recognition',exact:true}).click();
  await expect(a.page.locator('[data-recognition-phase]')).toHaveAttribute('data-recognition-phase','no-hand');expect(staticRequests).toBeGreaterThan(0);
  await a.page.getByLabel('Recognition mode',{exact:true}).selectOption('phrase');await a.page.evaluate(()=>{(window as unknown as State).fixtureFrames=[];});
  await a.page.getByRole('button',{name:'Start sign recognition',exact:true}).click();await expect(a.page.getByText('Listening for complete phrases; captions send automatically')).toBeVisible();expect(modelRequests).toBe(loads);
  await replay(a.page,negative);await drained(a.page);await expect(b.page.locator('[data-caption-id]')).toHaveCount(3);
  await replay(a.page,raw.slice(0,3));await drained(a.page);await expect(b.page.locator('[data-caption-id]')).toHaveCount(3);
  const long=Array.from({length:150},(_,i)=>({...raw[0],hands:raw[0].hands.map(h=>h?.map(p=>({...p,x:p.x+Math.sin(i*.6)*.15}))??null)}));
  await a.page.evaluate(frames=>{(window as unknown as State).fixtureFrames=frames as PhraseFrame[];},long);await drained(a.page,20000);await expect(b.page.locator('[data-caption-id]')).toHaveCount(3);
  await a.page.evaluate(frame=>{(window as unknown as State).fixtureFrames=Array(30).fill(frame);},raw[0]);await drained(a.page);await expect(b.page.locator('[data-caption-id]')).toHaveCount(3);
  expect(await a.page.evaluate(()=>(window as unknown as State).cameraRequests)).toBe(captures);
  await b.page.getByRole('tab',{name:'Message',exact:true}).click();await expect(b.page.locator('[data-caption-id]')).toHaveCount(0);await b.page.getByLabel('Message everyone in the meeting').fill('Typed messaging still works');await b.page.getByRole('button',{name:'Send message',exact:true}).click();
  await a.page.getByRole('tab',{name:'Message',exact:true}).click();await expect(a.page.getByText('Typed messaging still works',{exact:true})).toBeVisible();await openSign(a.page);await research(a.page);await expect(a.page.getByTestId('meeting-recognition-diagnostics')).toContainText('Segmentation: waiting');
  await replay(a.page,raw);await openSign(b.page);await expect(b.page.locator('[data-caption-id]')).toHaveCount(4,{timeout:15000}).catch(async error=>{console.info('Recovery diagnostic:',await a.page.getByTestId('meeting-recognition-diagnostics').textContent());throw error;});await openSign(a.page);
  await a.page.getByRole('button',{name:'Turn camera off',exact:true}).click();await expect(a.page.getByRole('button',{name:'Start sign recognition',exact:true})).toBeDisabled();await expect(a.page.getByRole('button',{name:'Start sign recognition',exact:true})).toHaveAttribute('aria-pressed','false');
  await a.page.getByRole('button',{name:'Turn camera on',exact:true}).click();await expect(a.page.getByRole('button',{name:'Start sign recognition',exact:true})).toBeEnabled();await expect(a.page.getByRole('button',{name:'Start sign recognition',exact:true})).toHaveAttribute('aria-pressed','false');await a.page.getByRole('button',{name:'Start sign recognition',exact:true}).click();await expect(a.page.getByText('Listening for complete phrases; captions send automatically')).toBeVisible();await replay(a.page,raw);await expect(b.page.locator('[data-caption-id]')).toHaveCount(5,{timeout:15000});
  console.info('Server-event timestamp to remote DOM samples (includes persistence acknowledgement and history fetch), deterministic recorded inputs:',await b.page.evaluate(()=>(window as unknown as State).captionLatencies));
  await b.page.reload();await join(b.page);before=await media(b.page);await openSign(b.page);await expect(b.page.locator('[data-caption-id]')).toHaveCount(5);await b.page.getByRole('tab',{name:'Message',exact:true}).click();await expect(b.page.getByText('Typed messaging still works',{exact:true})).toBeVisible();await expect(b.page.locator('[data-message-id]')).toHaveCount(1);await openSign(b.page);
  await replay(a.page,raw);await expect(b.page.locator('[data-caption-id]')).toHaveCount(6,{timeout:15000});
  const socketsBefore=await a.page.evaluate(()=>{const sockets=(window as unknown as State).sockets.filter(s=>new URL(s.url).hostname!==location.hostname);const open=sockets.find(s=>s.readyState===WebSocket.OPEN);if(!open)throw new Error('Signaling socket unavailable');open.close(4000,'isolated reconnect test');return sockets.length;});
  await expect.poll(()=>a.page.evaluate(()=>(window as unknown as State).sockets.filter(s=>new URL(s.url).hostname!==location.hostname&&s.readyState===WebSocket.OPEN).length),{timeout:30000}).toBeGreaterThan(0);
  await expect.poll(()=>a.page.evaluate(()=>(window as unknown as State).sockets.filter(s=>new URL(s.url).hostname!==location.hostname).length),{timeout:30000}).toBeGreaterThan(socketsBefore);
  await expect(a.page.getByRole('button',{name:'Start sign recognition',exact:true})).toBeEnabled();await a.page.getByRole('button',{name:'Start sign recognition',exact:true}).click();await expect(a.page.getByText('Listening for complete phrases; captions send automatically')).toBeVisible();
  await replay(a.page,raw);await expect(b.page.locator('[data-caption-id]')).toHaveCount(7,{timeout:15000});
  await a.page.getByRole('button',{name:'Stop sign recognition',exact:true}).click();await replay(a.page,raw);await a.page.waitForTimeout(1300);await expect(b.page.locator('[data-caption-id]')).toHaveCount(7);
  expect(modelRequests).toBe(loads);expect(receiverModelRequests).toBe(0);
  await expect.poll(async()=>(await media(b!.page)).frames).toBeGreaterThan(before.frames);await expect.poll(async()=>(await media(b!.page)).audio).toBeGreaterThan(before.audio);
  console.info('7 actual DTW captions; Hello/Hello, different phrases, idle/prolonged/unknown/incomplete rejection; model retry/cache; receiver model requests=0. Not physical recognition accuracy.');
 }finally{await b?.page.unrouteAll({behavior:'ignoreErrors'});await a.page.unrouteAll({behavior:'ignoreErrors'});await b?.context.close();await a.context.close();}
});

test('actual meeting tracker startup timings with pinned local MediaPipe, cold and warm browser cache',async({browser})=>{
 test.setTimeout(150000);const a=await participant(browser,'Tracker Timing',undefined,true);let loads=0;
 a.page.on('request',r=>{if(new URL(r.url()).pathname==='/api/local-recognition-model')loads++;});
 try{
  await a.page.getByRole('button',{name:'Create meeting',exact:true}).click();await expect(a.page.getByRole('heading',{name:'Ready to join?',exact:true})).toBeVisible();await join(a.page);
  const observations=[];let lastStart=0;
  for(const label of ['cold','warm']){
   await a.page.getByRole('button',{name:'Start sign recognition',exact:true}).click();await expect(a.page.getByText('Listening for complete phrases; captions send automatically')).toBeVisible({timeout:90000});
   await research(a.page);
   await expect.poll(async()=>{const v=JSON.parse((await a.page.getByTestId('recognition-startup-timings').textContent())!);return v.trackerStartedAt>lastStart&&v.tracker.some((t:{phase:string})=>t.phase==='first-frame');},{timeout:90000}).toBe(true);
   const metrics=JSON.parse((await a.page.getByTestId('recognition-startup-timings').textContent())!);lastStart=metrics.trackerStartedAt;
   const assets=await a.page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>e.name.includes('/api/local-recognition-assets/')).map(e=>({name:new URL(e.name).pathname.split('/').at(-1),durationMs:e.duration,transferSize:(e as PerformanceResourceTiming).transferSize})));
   observations.push({label,metrics,assets});
   await expect(a.page.locator('[data-caption-id]')).toHaveCount(0);await a.page.getByRole('button',{name:'Stop sign recognition',exact:true}).click();
  }
  expect(loads).toBe(2);console.info('Actual MediaPipe startup on synthetic no-hand webcam; two observations, not physical signing latency:',JSON.stringify(observations));
 }finally{await a.context.close();}
});


test('guest session rejoin restores both histories; camera cancellation and asymmetric preview preserve input',async({browser})=>{
 test.setTimeout(180000);
 const a=await participant(browser,'History Host');const guest=await browser.newContext({permissions:['camera','microphone']});let second:Awaited<ReturnType<typeof browser.newContext>>|undefined;
 const g=await guest.newPage();let releaseModel:(()=>void)|undefined;let modelWaiting=false;let releaseHistory:(()=>void)|undefined;let historyWaiting=false;
 try {
  // An asymmetric generated camera reference uses no extra physical camera stream.
  await a.page.evaluate(()=>{
   const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
   navigator.mediaDevices.getUserMedia=async options=>{
    if(!options?.video)return original(options);
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;const c=canvas.getContext('2d')!;c.fillStyle='red';c.fillRect(0,0,320,480);c.fillStyle='blue';c.fillRect(320,0,320,480);
    setInterval(()=>{c.fillStyle='red';c.fillRect(0,0,320,480);c.fillStyle='blue';c.fillRect(320,0,320,480);},66);const stream=canvas.captureStream(15);if(options.audio){const audio=await original({audio:options.audio});audio.getAudioTracks().forEach(t=>stream.addTrack(t));}
    (window as unknown as {orientationCanvas:HTMLCanvasElement}).orientationCanvas=canvas;return stream;
   };
   (window as unknown as {checkOrientation:boolean}).checkOrientation=true;
  });
  await a.page.getByRole('button',{name:'Create meeting',exact:true}).click();await expect(a.page.getByRole('heading',{name:'Ready to join?',exact:true})).toBeVisible();const invite=a.page.url();
  const preview=a.page.locator('video').first();await expect.poll(()=>preview.evaluate(v=>(v as HTMLVideoElement).videoWidth)).toBeGreaterThan(0);expect(await preview.evaluate(v=>getComputedStyle(v).transform)).toBe('matrix(-1, 0, 0, 1, 0, 0)');await preview.screenshot({path:'/tmp/phase62-prejoin-reference.png'});
  await g.route('**/conversation*',async route=>{if(route.request().method()==='GET'&&!historyWaiting){const response=await route.fetch();historyWaiting=true;await new Promise<void>(resolve=>{releaseHistory=resolve;});await route.fulfill({response});}else await route.continue();});
  await join(a.page);await g.goto(invite);await g.getByRole('button',{name:'No, continue as guest',exact:true}).click();await g.getByLabel('Display name',{exact:true}).fill('Guest History');await g.getByRole('button',{name:'Request to join',exact:true}).click();
  await a.page.getByRole('button',{name:'Accept',exact:true}).click();await expect(g.getByRole('button',{name:'Turn camera off',exact:true})).toBeEnabled({timeout:45000});
  const local=a.page.locator('article[data-local="true"] video');const remote=g.locator('article[data-local="false"] video');
  for(const video of [local,remote]){await expect.poll(()=>video.evaluate(v=>(v as HTMLVideoElement).videoWidth)).toBeGreaterThan(0);expect(await video.evaluate(v=>getComputedStyle(v).transform)).toBe('matrix(-1, 0, 0, 1, 0, 0)');}
  await local.screenshot({path:'/tmp/phase62-local-reference.png'});await remote.screenshot({path:'/tmp/phase62-remote-reference.png'});
  // Disable during model loading. Its eventual completion must not start tracking.
  await a.page.route('**/api/local-recognition-model?version=*',async route=>{modelWaiting=true;await new Promise<void>(resolve=>{releaseModel=resolve;});await route.continue();});
  await a.page.getByRole('button',{name:'Start sign recognition',exact:true}).click();await expect.poll(()=>modelWaiting).toBe(true);
  await a.page.getByRole('button',{name:'Turn camera off',exact:true}).click();await expect(a.page.getByRole('button',{name:'Start sign recognition',exact:true})).toBeDisabled();releaseModel!();
  await a.page.getByRole('button',{name:'Turn camera on',exact:true}).click();await expect(a.page.getByRole('button',{name:'Start sign recognition',exact:true})).toHaveAttribute('aria-pressed','false');
  await a.page.evaluate(()=>{(window as unknown as {fixtureDelayInitialize:boolean}).fixtureDelayInitialize=true;});
  await a.page.getByRole('button',{name:'Start sign recognition',exact:true}).click();await expect.poll(()=>a.page.evaluate(()=>(window as unknown as {fixtureInitializeWaiting:boolean}).fixtureInitializeWaiting)).toBe(true);
  await a.page.getByRole('button',{name:'Turn camera off',exact:true}).click();await expect(a.page.getByRole('button',{name:'Start sign recognition',exact:true})).toHaveAttribute('aria-pressed','false');
  await a.page.evaluate(()=>{const w=window as unknown as {fixtureDelayInitialize:boolean;fixtureReleaseInitialize:()=>void};w.fixtureDelayInitialize=false;w.fixtureReleaseInitialize();});
  await a.page.getByRole('button',{name:'Turn camera on',exact:true}).click();await expect(a.page.getByRole('button',{name:'Start sign recognition',exact:true})).toHaveAttribute('aria-pressed','false');
  await a.page.getByRole('button',{name:'Start sign recognition',exact:true}).click();await expect(a.page.getByText('Listening for complete phrases; captions send automatically')).toBeVisible({timeout:45000});
  const pixels=await a.page.evaluate(()=>(window as unknown as {detectorPixels:number[]}).detectorPixels);expect(pixels[0]).toBeGreaterThan(240);expect(pixels[2]).toBeLessThan(15);expect(pixels[14]).toBeGreaterThan(240);expect(pixels[12]).toBeLessThan(15);
  await expect.poll(()=>historyWaiting).toBe(true);await replay(a.page,await fixture(0));await expect(a.page.locator('[data-caption-id]')).toHaveCount(1);releaseHistory!();await openSign(g);await expect(g.locator('[data-caption-id]')).toHaveCount(1);
  await g.getByRole('tab',{name:'Message',exact:true}).click();await g.getByLabel('Message everyone in the meeting').fill('Guest durable message');await g.getByRole('button',{name:'Send message',exact:true}).click();await expect(g.locator('[data-message-id]')).toHaveCount(1);
  // A new page in the same cookie session has no copied sessionStorage or client admission claims.
  const again=await guest.newPage();again.on('response',response=>{if(response.url().includes('/api/meetings/')&&response.status()>=400)console.info('Rejoin API status',response.status(),new URL(response.url()).pathname);});await g.getByRole('button',{name:'Leave meeting',exact:true}).click();await again.goto(invite);await join(again);
  await openSign(again);await expect(again.locator('[data-caption-id]')).toHaveCount(1);await again.getByRole('tab',{name:'Message',exact:true}).click();await expect(again.locator('[data-message-id]')).toHaveCount(1);await expect(again.getByText('Guest durable message',{exact:true})).toBeVisible();
  await again.reload();await join(again);await openSign(again);await expect(again.locator('[data-caption-id]')).toHaveCount(1);await again.getByRole('tab',{name:'Message',exact:true}).click();await expect(again.locator('[data-message-id]')).toHaveCount(1);await expect(again.getByText('Guest durable message',{exact:true})).toBeVisible();await openSign(again);
  await replay(a.page,await fixture(4));await expect(again.locator('[data-caption-id]')).toHaveCount(2);await expect(a.page.getByRole('button',{name:'Accept',exact:true})).toHaveCount(0);
  second=await browser.newContext({permissions:['camera','microphone']});const other=await second.newPage();await other.goto(invite);await other.getByRole('button',{name:'No, continue as guest',exact:true}).click();await other.getByLabel('Display name',{exact:true}).fill('Guest History');await other.getByRole('button',{name:'Request to join',exact:true}).click();await expect(other.getByRole('heading',{name:'Waiting for the host',exact:true})).toBeVisible();await expect(a.page.getByRole('button',{name:'Accept',exact:true})).toBeVisible();
  console.info('Guest new-tab/refresh rejoin without approval; both histories restored without duplicates; same-name separate guest waits; local/remote mirrored blue-left red-right; detector unchanged red-left blue-right. Synthetic visual reference, not physical webcam.');
 }finally{releaseHistory?.();releaseModel?.();await a.page.unrouteAll({behavior:'ignoreErrors'});await second?.close();await guest.close();await a.context.close();}
});
