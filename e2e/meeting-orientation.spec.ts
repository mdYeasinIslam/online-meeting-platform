import { test, expect, type Browser, type Locator, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const baseline = process.env.ORIENTATION_BASELINE === '1';
const directory = `/tmp/phase63-mirrored/${baseline ? 'before' : 'after'}`;
type Observation = { stage: string; rawError: number; mirroredError: number; styles: { tag: string; transform: string; scale: string; rotate: string }[] };
const observations: Observation[] = [];

async function participant(browser: Browser, name: string) {
  const context = await browser.newContext({ permissions: ['camera', 'microphone'], viewport: { width: 1440, height: 1000 } });
  // A person facing the camera has physical LEFT at raw image RIGHT.
  // Only this synthetic test source is substituted; real LiveKit and MediaPipe run.
  await context.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async options => {
      if (!options?.video) return original(options);
      const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480;
      const c = canvas.getContext('2d')!;
      const draw = () => {
        c.fillStyle = '#185dde'; c.fillRect(0, 0, 320, 480); // physical right
        c.fillStyle = '#dc2424'; c.fillRect(320, 0, 320, 480); // physical left
        c.fillStyle = 'white'; c.font = 'bold 25px sans-serif';
        c.fillText('PHYSICAL RIGHT', 20, 120); c.fillText('PHYSICAL LEFT', 350, 120);
        c.fillStyle = '#111'; c.beginPath(); c.arc(320, 195, 35, 0, Math.PI * 2); c.fill();
        c.lineWidth = 14; c.strokeStyle = '#111'; c.beginPath();
        c.moveTo(320, 230); c.lineTo(320, 380); c.moveTo(320, 265);
        c.lineTo(190, 310); c.moveTo(320, 265); c.lineTo(450, 165); c.stroke();
        c.fillStyle = '#ffe500'; c.beginPath(); c.arc(450, 165, 20, 0, Math.PI * 2); c.fill();
      };
      draw(); setInterval(draw, 66);
      const stream = canvas.captureStream(15);
      if (options.audio) {
        const audio = await original({ audio: options.audio });
        audio.getAudioTracks().forEach(track => stream.addTrack(track));
      }
      (window as unknown as { orientationReference: string }).orientationReference = canvas.toDataURL('image/png');
      return stream;
    };
  });
  const page = await context.newPage();
  await page.goto('/auth'); await page.getByRole('button', { name: 'Create an account', exact: true }).click();
  await page.getByLabel('Display name').fill(name);
  await page.getByLabel('Email', { exact: true }).fill(`${randomUUID()}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill('orientation test password 123');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page).toHaveURL('http://localhost:3000/');
  return { context, page };
}

async function join(page: Page, host?: Page) {
  await page.getByLabel('Microphone on when joining').check();
  await page.getByRole('button', { name: 'Join Meeting', exact: true }).click();
  await expect.poll(async () => {
    if (host) {
      const accept = host.getByRole('button', { name: 'Accept', exact: true });
      if (await accept.isVisible()) await accept.click();
    }
    const camera = page.getByRole('button', { name: 'Turn camera off', exact: true });
    return await camera.count() > 0 && await camera.isEnabled();
  }, { timeout: 45000 }).toBe(true).catch(async error => {
    console.info('Join failure:', (await page.locator('body').innerText()).slice(-3000)); throw error;
  });
}

async function orientation(page: Page, video: Locator, stage: string) {
  await expect(video).toBeVisible();
  await expect.poll(() => video.evaluate(v => (v as HTMLVideoElement).videoWidth)).toBeGreaterThan(0);
  const styles = await video.evaluate(v => {
    const rows = [];
    for (let e: Element | null = v; e; e = e.parentElement) {
      const css = getComputedStyle(e);
      rows.push({ tag: e.tagName, transform: css.transform, scale: css.scale, rotate: css.rotate });
    }
    return rows;
  });
  const reference = await page.evaluate(() => (window as unknown as { orientationReference: string }).orientationReference);
  const image = Buffer.from(reference.split(',')[1], 'base64');
  let rawError = Infinity, mirroredError = Infinity;
  // Screenshot pixels include CSS composition; drawImage(video) would bypass it.
  await expect.poll(async () => {
    const screenshot = await video.screenshot(); const meta = await sharp(screenshot).metadata();
    const width = meta.width!, height = meta.height!;
    const region = { left: 0, top: Math.floor(height * .15), width, height: Math.floor(height * .5) };
    const actual = await sharp(screenshot).extract(region).removeAlpha().raw().toBuffer();
    const source = sharp(image).resize(width, height, { fit: 'cover' });
    const raw = await source.clone().extract(region).removeAlpha().raw().toBuffer();
    const mirrored = await source.clone().flop().extract(region).removeAlpha().raw().toBuffer();
    const error = (target: Buffer) => actual.reduce((sum, value, i) => sum + Math.abs(value - target[i]), 0) / actual.length;
    rawError = error(raw); mirroredError = error(mirrored);
    return baseline ? rawError < 20 && mirroredError > rawError + 25 : mirroredError < 20 && rawError > mirroredError + 25;
  }, { timeout: 30000, message: `${stage}: physical left/red/raised hand must appear on displayed left` }).toBe(true);
  expect(styles[0].transform).toBe(baseline ? 'none' : 'matrix(-1, 0, 0, 1, 0, 0)');
  for (const [index, row] of styles.entries()) {
    if (index > 0) expect(row.transform).toBe('none');
    expect(['none', '1', '1 1']).toContain(row.scale); expect(['none', '0deg']).toContain(row.rotate);
  }
  // Reading the actual video pixels bypasses presentation mirroring. Verify that
  // the source/outgoing/recognition-facing image remains blue-left, red-right.
  const pixels = await video.evaluate(v => {
    const canvas = document.createElement('canvas'); canvas.width = 4; canvas.height = 2;
    const c = canvas.getContext('2d')!; c.drawImage(v as HTMLVideoElement, 0, 0, 4, 2);
    return Array.from(c.getImageData(0, 0, 4, 1).data);
  });
  expect(pixels[2]).toBeGreaterThan(pixels[0] + 100);
  expect(pixels[12]).toBeGreaterThan(pixels[14] + 100);
  await video.screenshot({ path: `${directory}/${stage}.png` });
  observations.push({ stage, rawError, mirroredError, styles }); console.info('Orientation:', stage, { rawError, mirroredError });
}

test('physical left/right camera presentation survives meeting lifecycle without changing source pixels', async ({ browser }, testInfo) => {
  test.skip(testInfo.config.metadata.cameraOrientation !== true, 'Run with playwright.orientation.config.ts and its isolated LiveKit service.');
  await mkdir(directory, { recursive: true });
  const a = await participant(browser, 'Orientation A'); let b: Awaited<ReturnType<typeof participant>> | undefined;
  try {
    await a.page.goto('/dashboard'); await a.page.getByRole('button', { name: 'Create meeting', exact: true }).click();
    await expect(a.page.getByRole('heading', { name: 'Ready to join?', exact: true })).toBeVisible();
    const invite = a.page.url(); await orientation(a.page, a.page.locator('video').first(), 'prejoin');
    await join(a.page); const local = a.page.locator('article[data-local="true"] video');
    await orientation(a.page, local, 'initial-local');
    b = await participant(browser, 'Orientation B'); await b.page.goto(invite); await join(b.page, a.page);
    const remote = b.page.locator('article[data-local="false"] video');
    await orientation(b.page, remote, 'initial-remote');
    await orientation(b.page, b.page.locator('article[data-local="true"] video'), 'second-local');
    await orientation(a.page, a.page.locator('article[data-local="false"] video'), 'second-remote');
    if (baseline) return;
    await a.page.getByRole('button', { name: 'Turn camera off', exact: true }).click();
    await expect(local).toHaveCount(0); await expect(remote).toHaveCount(0);
    await a.page.getByRole('button', { name: 'Turn camera on', exact: true }).click();
    await orientation(a.page, local, 'camera-on-local'); await orientation(b.page, remote, 'camera-on-remote');
    for (const [width, height] of [[780, 1000], [390, 844], [1440, 1000]]) {
      await a.page.setViewportSize({ width, height }); await b.page.setViewportSize({ width, height });
      await orientation(a.page, local, `layout-${width}-local`); await orientation(b.page, remote, `layout-${width}-remote`);
    }
    await local.evaluate(async v => { await v.parentElement!.requestFullscreen(); });
    await orientation(a.page, local, 'fullscreen-local'); await orientation(b.page, remote, 'fullscreen-remote');
    await a.page.evaluate(async () => { await document.exitFullscreen(); }); await a.page.bringToFront();
    await a.page.getByRole('button', { name: 'Start sign recognition', exact: true }).click();
    await expect(a.page.getByText('Listening for complete phrases; captions send automatically')).toBeVisible({ timeout: 45000 });
    await orientation(a.page, local, 'sign-active-local'); await orientation(b.page, remote, 'sign-active-remote');
    await a.page.reload(); await orientation(a.page, a.page.locator('video').first(), 'refresh-prejoin'); await join(a.page);
    await orientation(a.page, local, 'refresh-local'); await orientation(b.page, remote, 'refresh-remote');
    await a.page.getByRole('button', { name: 'Leave meeting', exact: true }).click(); await a.page.goto(invite);
    await orientation(a.page, a.page.locator('video').first(), 'rejoin-prejoin'); await join(a.page);
    await orientation(a.page, local, 'rejoin-local'); await orientation(b.page, remote, 'rejoin-remote');
  } finally {
    await writeFile(`${directory}/observations.json`, JSON.stringify(observations, null, 2));
    await b?.context.close(); await a.context.close();
  }
});
