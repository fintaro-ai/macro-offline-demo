import { mkdir, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { VoiceParticipantStatus } from '@service-storage/generated/schemas/voiceParticipantStatus';

const GENERATION = '00000000-0000-4000-8000-00000000b070';
const VCD_IDENTITY = `vcd-${'a'.repeat(64)}-${GENERATION}`;
const CALL_ID = '00000000-0000-7000-8000-0000000ca110';

test('initial voice loading and a failed status request remain recoverable', async ({
  page,
}) => {
  const release = Promise.withResolvers<void>();
  let failed = false;
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith(`/call/record/${CALL_ID}/voice`)) {
      if (!failed) {
        await release.promise;
        failed = true;
        return route.fulfill({
          status: 503,
          json: { message: 'Synthetic failure' },
        });
      }
      return route.fulfill({
        json: {
          generation: null,
          controlVersion: 0,
          status: 'absent',
          paused: false,
          muted: false,
          botIdentity: null,
          expiresAt: null,
          failure: null,
          providerAvailable: true,
        },
      });
    }
    if (
      url.hostname === 'localhost' &&
      !url.pathname.startsWith('/__macro_dev/')
    )
      return route.continue();
    return route.fulfill({ status: 404, json: {} });
  });
  await page.routeWebSocket('**/*', (socket) => socket.close());
  await page.goto(
    '/src/features/channel/Call/discussion/browser-test/call-overlay.html?voice=absent&chat=off&work=off',
    { waitUntil: 'domcontentloaded' }
  );
  await page.getByRole('main').waitFor({ timeout: 240_000 });
  await page
    .getByRole('button', { name: 'AI participant', exact: true })
    .click();
  const status = page.locator('[data-call-voice-controls]').getByRole('status');
  await expect(status).toHaveText('Loading AI status');
  await expect(
    page.getByRole('button', { name: 'Add AI participant', exact: true })
  ).toBeDisabled();
  release.resolve();
  await expect(page.getByRole('alert')).toContainText(
    'Unable to update AI participant'
  );
  await page.getByRole('button', { name: 'Refresh AI status' }).click();
  await expect(status).toHaveText('Stopped');
  await expect(
    page.getByRole('button', { name: 'Add AI participant', exact: true })
  ).toBeEnabled();
});

test('voice controls reconcile generations, suppress duplicate writes and play only the trusted bot', async ({
  page,
}, testInfo) => {
  let state: VoiceParticipantStatus = {
    generation: null,
    controlVersion: 0,
    status: 'absent',
    paused: false,
    muted: false,
    botIdentity: null,
    expiresAt: null,
    failure: null,
    providerAvailable: true,
  };
  const writes: { method: string; body: unknown }[] = [];
  let acceptAdd: (() => void) | undefined;
  let failNextUpdate = false;
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith(`/call/record/${CALL_ID}/voice`)) {
      if (request.method() === 'GET') return route.fulfill({ json: state });
      const body = request.postDataJSON();
      writes.push({ method: request.method(), body });
      if (request.method() === 'PUT') {
        await new Promise<void>((resolve) => {
          acceptAdd = resolve;
        });
        state = {
          ...state,
          generation: GENERATION,
          botIdentity: VCD_IDENTITY,
          controlVersion: 1,
          status: 'connecting',
        };
      } else if (failNextUpdate) {
        failNextUpdate = false;
        return route.fulfill({ status: 503, json: { message: 'Unavailable' } });
      } else if (request.method() === 'PATCH') {
        expect(body.expectedControlVersion).toBe(state.controlVersion);
        state = {
          ...state,
          ...body,
          controlVersion: state.controlVersion + 1,
          status: body.paused || body.muted ? 'paused' : 'listening',
        };
      } else {
        state = {
          ...state,
          controlVersion: state.controlVersion + 1,
          status: 'stopped',
          paused: false,
          muted: false,
        };
      }
      return route.fulfill({ json: state });
    }
    if (
      url.hostname === 'localhost' &&
      !url.pathname.startsWith('/__macro_dev/')
    )
      return route.continue();
    return route.fulfill({ status: 404, json: {} });
  });
  await page.routeWebSocket('**/*', (socket) => socket.close());
  await page.goto(
    '/src/features/channel/Call/discussion/browser-test/call-overlay.html?voice=absent&chat=off&work=off',
    { waitUntil: 'domcontentloaded' }
  );
  await page.getByRole('main').waitFor({ timeout: 240_000 });
  const trigger = page.getByRole('button', {
    name: 'AI participant',
    exact: true,
  });
  await trigger.focus();
  await trigger.press('Enter');
  const add = page.getByRole('button', {
    name: 'Add AI participant',
    exact: true,
  });
  await expect(add).toBeEnabled();
  await add.click();
  await expect(add).toBeDisabled();
  await add.dispatchEvent('click');
  expect(writes).toEqual([{ method: 'PUT', body: { generation: null } }]);
  acceptAdd?.();
  await expect(
    page.locator('[data-call-voice-controls]').getByRole('status')
  ).toHaveText('Connecting');
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent('fixture-voice', { detail: true }))
  );
  state = { ...state, status: 'listening' };
  await page.getByRole('button', { name: 'Pause AI participant' }).click();
  await expect(
    page.locator('[data-call-voice-controls]').getByRole('status')
  ).toHaveText('Paused');
  failNextUpdate = true;
  await page.getByRole('button', { name: 'Resume AI participant' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Unable to update AI participant'
  );
  await page.getByRole('button', { name: 'Resume AI participant' }).click();
  await expect(
    page.locator('[data-call-voice-controls]').getByRole('status')
  ).toHaveText('Listening');
  await page
    .getByRole('button', { name: 'Mute AI output for everyone' })
    .click();
  await expect(
    page.locator('[data-call-voice-controls]').getByRole('status')
  ).toHaveText('Output muted for everyone; listening stopped');
  await page
    .getByRole('button', { name: 'Unmute AI output for everyone' })
    .click();
  await expect(
    page.locator('[data-call-voice-controls]').getByRole('status')
  ).toHaveText('Listening');
  await expect(
    page.getByText(
      'AI processes microphone audio externally while listening. No speaker attribution.'
    )
  ).toBeVisible();
  await expect(
    page.getByText(
      'Pause and global mute stop listening and reset context. Resume or unmute starts fresh.'
    )
  ).toBeVisible();
  await expect(
    page.getByText('Hidden transcriber', { exact: true })
  ).toHaveCount(0);
  state = { ...state, status: 'speaking' };
  await expect(
    page.locator('[data-call-voice-controls]').getByRole('status')
  ).toHaveText('Speaking');
  state = { ...state, status: 'listening' };
  await expect(
    page.locator('[data-call-voice-controls]').getByRole('status')
  ).toHaveText('Listening');
  await expect(
    page.getByText('Stale AI participant', { exact: true })
  ).toHaveCount(0);
  const audio = page.locator('audio[data-fixture-voice-audio]');
  await expect(audio).toHaveCount(1);
  const signal = await audio.evaluate(async (element) => {
    if (!(element instanceof HTMLAudioElement))
      throw new Error('Expected audio');
    await element.play();
    const context = new AudioContext();
    if (
      !('captureStream' in element) ||
      typeof element.captureStream !== 'function'
    )
      throw new Error('Media element playback capture unavailable');
    const captured: unknown = element.captureStream();
    if (!(captured instanceof MediaStream))
      throw new Error('Invalid playback capture');
    const source = context.createMediaStreamSource(captured);
    const processor = context.createScriptProcessor(4096, 1, 1);
    source.connect(processor).connect(context.destination);
    await context.resume();
    const result = await new Promise<{ rms: number; correlation: number }>(
      (resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error('No captured media element playback audio')),
          5_000
        );
        processor.onaudioprocess = (event) => {
          const samples = event.inputBuffer.getChannelData(0);
          let energy = 0,
            sine = 0,
            cosine = 0;
          for (let i = 0; i < samples.length; i++) {
            const sample = samples[i];
            energy += sample * sample;
            const angle = (2 * Math.PI * 880 * i) / context.sampleRate;
            sine += sample * Math.sin(angle);
            cosine += sample * Math.cos(angle);
          }
          if (energy < 0.001) return;
          const correlation = Math.min(
            1,
            Math.sqrt(
              ((sine * sine + cosine * cosine) * 2) / (energy * samples.length)
            )
          );
          // The first playback block can contain startup silence; measure a complete tone block.
          if (correlation < 0.9) return;
          clearTimeout(timer);
          resolve({ rms: Math.sqrt(energy / samples.length), correlation });
        };
      }
    );
    source.disconnect();
    processor.disconnect();
    await context.close();
    return result;
  });
  expect(signal.rms).toBeGreaterThan(0.01);
  expect(signal.correlation).toBeGreaterThan(0.9);
  if (testInfo.project.name === 'desktop') {
    await page.keyboard.press('Escape');
    await page
      .locator('[data-call-voice-controls]')
      .waitFor({ state: 'detached' });
    await page.getByRole('button', { name: 'More', exact: true }).click();
    await page.getByRole('menuitem', { name: /^Full screen/ }).click();
    await expect(page.locator(':fullscreen')).toHaveCount(1);
    await trigger.click();
    const controls = page.locator('[data-call-voice-controls]');
    await expect(controls).toBeVisible();
    expect(
      await controls.evaluate((element) =>
        document.fullscreenElement?.contains(element)
      )
    ).toBe(true);
    await page.evaluate(() => document.exitFullscreen());
  }
  // Rollout evaluation may turn off after admission. Existing human controls
  // and the authoritative bot remain available; only admission is disabled.
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent('fixture-voice-flag', { detail: false })
    )
  );
  await expect(
    page.getByRole('button', { name: 'Remove AI participant' })
  ).toBeEnabled();
  await expect(
    page.getByRole('button', { name: 'Pause AI participant' })
  ).toBeEnabled();
  await expect(audio).toHaveCount(1);
  const directory = process.env.CALL_VOICE_PROOF_DIR;
  if (directory) {
    await mkdir(directory, { recursive: true });
    await page.screenshot({
      path: `${directory}/voice-live-${testInfo.project.name}.png`,
    });
    await page.keyboard.press('Escape');
    await page
      .locator('[data-call-voice-controls]')
      .waitFor({ state: 'detached' });
    await expect(page.locator('[data-call-voice-disclosure]')).toBeVisible();
    const tile = page.locator(`[data-call-participant="${VCD_IDENTITY}"]`);
    await expect(tile.getByText('Voice-Bot', { exact: true })).toBeVisible();
    await expect(tile.getByText('KI', { exact: true })).toBeVisible();
    await page.mouse.move(1, 1);
    await expect(page.getByRole('tooltip')).toBeHidden();
    await page.screenshot({
      path: `${directory}/voice-participant-${testInfo.project.name}.png`,
    });
    await trigger.click();
  }
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent('fixture-voice-flag', { detail: true })
    )
  );
  state = { ...state, status: 'error', failure: 'provider_error' };
  await expect(page.getByRole('alert')).toHaveText('AI provider failed');
  await expect(
    page.getByRole('button', { name: 'Restart AI participant' })
  ).toBeEnabled();
  await expect(
    page.getByRole('button', { name: 'Pause AI participant' })
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Remove AI participant' }).click();
  await expect(
    page.locator('[data-call-voice-controls]').getByRole('status')
  ).toHaveText('Stopped');
  expect(writes.at(-1)).toEqual({
    method: 'DELETE',
    body: { generation: GENERATION },
  });
  await page.evaluate(() =>
    window.dispatchEvent(new CustomEvent('fixture-voice', { detail: false }))
  );
  await expect(audio).toHaveCount(0);
  state = { ...state, status: 'unavailable', providerAvailable: false };
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Refresh discussion' }).click();
  await trigger.click();
  await expect(
    page.locator('[data-call-voice-controls]').getByRole('status')
  ).toHaveText('AI provider unavailable');
  await expect(add).toBeDisabled();
  if (directory) {
    await mkdir(directory, { recursive: true });
    await page.screenshot({
      path: `${directory}/voice-${testInfo.project.name}.png`,
    });
    await writeFile(
      `${directory}/voice-${testInfo.project.name}.json`,
      JSON.stringify(
        {
          scope:
            'Local production CallOverlay and CallAudioSink captured synthetic media element playback; no RTC/provider acceptance',
          project: testInfo.project.name,
          signal,
          writes: writes.length,
          externalNetwork: 'blocked by local routes and network namespace',
        },
        null,
        2
      )
    );
  }
});
