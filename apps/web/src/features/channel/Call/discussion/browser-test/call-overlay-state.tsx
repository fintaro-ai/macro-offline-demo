import type { BackgroundEffect } from '@core/media/background-effect';
import { fireAndForget } from '@core/util/fireAndForget';
import { useVoiceParticipant } from '@queries/call/voice';
import { createClient, fetchExchange } from '@urql/core';
import { createSignal, type ParentProps } from 'solid-js';
import { createViewQualityController } from '../../call-video-quality';
import { createCallMediaPermissions } from '../../primitives/call-media-permissions';
import { createCallPin } from '../../primitives/create-call-pin';

const params = new URLSearchParams(location.search);
if (params.has('layout'))
  localStorage.setItem('call.layout', JSON.stringify(params.get('layout')));
const callId = '00000000-0000-7000-8000-0000000ca110';
const channelId = '00000000-0000-7000-8000-00000000c0c0';
let permissions: ReturnType<typeof createCallMediaPermissions> | undefined;
let pin:
  | ReturnType<typeof createCallPin<(typeof participants)[number]>>
  | undefined;
const [backgroundEffect, setBackgroundEffect] = createSignal<BackgroundEffect>({
  type: 'none',
});
const [audioMuted, setAudioMuted] = createSignal(true);
const [connecting, setConnecting] = createSignal(
  params.get('connecting') === 'true'
);
window.addEventListener('fixture-connecting', () => setConnecting(true));
const [videoMuted, setVideoMuted] = createSignal(params.get('media') !== 'on');
const [screenSharing, setScreenSharing] = createSignal(
  ['local', 'both'].includes(params.get('share') ?? '')
);
const [shareAudio, setShareAudio] = createSignal(false);
const [noiseSuppressed, setNoiseSuppressed] = createSignal(false);
const viewQualityController = createViewQualityController(() => 'low');

function videoTrack(name: string, portrait = false) {
  const width = portrait ? 720 : 1280;
  const height = portrait ? 1280 : 720;
  const attached: HTMLCanvasElement[] = [];
  let quality = 0;
  return {
    dimensions: { width, height },
    mediaStreamTrack: { getSettings: () => ({ width, height }) },
    setVideoQuality(value: number) {
      quality = value;
      for (const canvas of attached) {
        canvas.dataset.fixtureVideoQuality = String(quality);
      }
    },
    attach() {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.dataset.fixtureTrack = name;
      canvas.dataset.fixtureVideoQuality = String(quality);
      const context = canvas.getContext('2d');
      if (context) {
        context.fillStyle = '#303942';
        context.fillRect(0, 0, width, height);
        context.fillStyle = '#e4e6e8';
        context.font = '36px sans-serif';
        context.fillText(name, 40, 70);
      }
      attached.push(canvas);
      return canvas;
    },
    detach(element?: HTMLCanvasElement) {
      if (!element) return attached.splice(0);
      const index = attached.indexOf(element);
      return index < 0 ? [] : attached.splice(index, 1);
    },
  };
}
const [speakingIdentity, setSpeakingIdentity] = createSignal<string>();
window.addEventListener('fixture-speaker', (event) => {
  if (event instanceof CustomEvent)
    setSpeakingIdentity(event.detail || undefined);
});
const total = Number(params.get('count') ?? 2);
const participants = Array.from(
  { length: Math.max(0, total - 1) },
  (_, index) => {
    const identity =
      index === 0
        ? 'macro|member@example.com'
        : `macro|member${index + 1}@example.com`;
    const name = params.has('count')
      ? `Participant ${index + 1}`
      : 'Call participant';
    const camera = videoTrack(
      name,
      params.get('portrait') === 'true' && index === 0
    );
    const screen = videoTrack(
      `Shared screen ${index + 1}`,
      params.get('portraitShare') === String(index + 1)
    );
    const screenPublication = {
      track: screen,
      isMuted: false,
      isSubscribed: true,
      setVideoQuality: screen.setVideoQuality,
    };
    let volume = params.get('sdkVolume') === 'zero' ? 0 : 1;
    return {
      identity,
      name,
      isAgent: false,
      getTrackPublication(source: string) {
        if (source === 'microphone')
          return { isMuted: params.get('mic') !== 'on', isSubscribed: true };
        if (source === 'camera' && params.get('media') === 'on')
          return { track: camera, isMuted: false, isSubscribed: true };
        if (
          source === 'screen_share' &&
          ((['remote', 'both'].includes(params.get('share') ?? '') &&
            index === 0) ||
            (params.get('share') === 'remote-pair' && index < 2))
        )
          return screenPublication;
        return undefined;
      },
      getVolume: () => volume,
      setVolume: (value: number) => {
        volume = value;
      },
    };
  }
);
// Synthetic voice media stays inside this fixture; no microphone or provider is used.
const [voicePresent, setVoicePresent] = createSignal(
  params.get('voice') === 'present'
);
const [voiceVersion, setVoiceVersion] = createSignal(0);
const voiceGeneration = '00000000-0000-4000-8000-00000000b070';
let voiceContext: AudioContext | undefined;
let voiceDestination: MediaStreamAudioDestinationNode | undefined;
const voiceElements = new Set<HTMLAudioElement>();
function voiceTrack() {
  voiceContext ??= new AudioContext();
  if (!voiceDestination) {
    voiceDestination = voiceContext.createMediaStreamDestination();
    const oscillator = voiceContext.createOscillator();
    oscillator.frequency.value = 880;
    const gain = voiceContext.createGain();
    gain.gain.value = 0.15;
    oscillator.connect(gain).connect(voiceDestination);
    oscillator.start();
  }
  return {
    kind: 'audio',
    attach() {
      const element = document.createElement('audio');
      element.srcObject = voiceDestination?.stream ?? null;
      element.autoplay = true;
      element.dataset.fixtureVoiceAudio = 'true';
      voiceElements.add(element);
      return element;
    },
    detach(element: HTMLAudioElement) {
      element.pause();
      element.srcObject = null;
      voiceElements.delete(element);
      return [element];
    },
  };
}
let syntheticVoiceTrack: ReturnType<typeof voiceTrack> | undefined;
const voiceParticipant = {
  identity: `vcd-${'a'.repeat(64)}-${voiceGeneration}`,
  name: 'Voice-Bot',
  isAgent: false,
  attributes: {
    'macro.program': 'bot',
    'macro.voice.role': 'speaking',
    'macro.voice.generation': voiceGeneration,
  },
  getTrackPublication(source: string) {
    if (source !== 'microphone') return undefined;
    syntheticVoiceTrack ??= voiceTrack();
    return { track: syntheticVoiceTrack, isSubscribed: true, isMuted: false };
  },
  getVolume: () => 1,
  setVolume: () => {},
};
window.addEventListener('fixture-voice', (event) => {
  if (!(event instanceof CustomEvent)) return;
  setVoicePresent(Boolean(event.detail));
  setVoiceVersion((value) => value + 1);
});
window.addEventListener(
  'pointerdown',
  () => {
    if (voiceContext) fireAndForget(voiceContext.resume(), 'voice-fixture');
    for (const element of voiceElements)
      fireAndForget(element.play(), 'voice-fixture');
  },
  { capture: true }
);

const staleGeneration = '00000000-0000-4000-8000-00000000b071';
const staleVoiceParticipant = {
  ...voiceParticipant,
  identity: `vcd-${'a'.repeat(64)}-${staleGeneration}`,
  name: 'Stale AI participant',
  attributes: {
    ...voiceParticipant.attributes,
    'macro.voice.generation': staleGeneration,
  },
};
const hiddenTranscriber = {
  ...voiceParticipant,
  identity: 'fixture-transcriber',
  isAgent: true,
  name: 'Hidden transcriber',
  attributes: {
    'macro.program': 'bot',
    'macro.voice.role': 'transcribing',
    'macro.voice.generation': voiceGeneration,
  },
};
const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
const localCamera = videoTrack('You');
const [previewCapture, setPreviewCapture] = createSignal<MediaStream>();
if (params.get('cameraPreview') === 'true') {
  fireAndForget(
    (async () =>
      setPreviewCapture(
        await navigator.mediaDevices.getUserMedia({ video: true })
      ))(),
    'camera-preview-fixture'
  );
}
const localParticipant = {
  identity: 'macro|me@example.com',
  getTrackPublication(source: string) {
    if (source === 'camera' && !videoMuted())
      return {
        track: {
          ...localCamera,
          mediaStream: params.has('processedPreview')
            ? undefined
            : previewCapture(),
          mediaStreamTrack: params.has('processedPreview')
            ? { readyState: 'ended' }
            : (previewCapture()?.getVideoTracks()[0] ??
              localCamera.mediaStreamTrack),
          getProcessor: params.has('processedPreview')
            ? () => ({ source: previewCapture()?.getVideoTracks()[0] })
            : undefined,
        },
        isMuted: false,
        isSubscribed: true,
      };
    return undefined;
  },
  publishData: async () => {},
};
const room = {
  on(name: string, listener: (...args: unknown[]) => void) {
    const group = listeners.get(name) ?? new Set();
    group.add(listener);
    listeners.set(name, group);
    return room;
  },
  off(name: string, listener: (...args: unknown[]) => void) {
    listeners.get(name)?.delete(listener);
    return room;
  },
  localParticipant,
};
window.addEventListener('fixture-reaction', () => {
  const payload = new TextEncoder().encode(
    JSON.stringify({ version: 1, emoji: '👍' })
  );
  for (const listener of listeners.get('dataReceived') ?? [])
    listener(
      payload,
      participants[0] ?? { identity: 'macro|member@example.com' },
      undefined,
      'macro.call.reaction.v1'
    );
});
async function captureMedia(
  device: 'microphone' | 'camera',
  enabled: boolean
): Promise<void> {
  await permissions?.capture(
    device,
    async () => {
      if (params.get('capture') === 'permissions' && enabled) {
        const permission = await navigator.permissions.query({
          name: device as PermissionName,
        });
        if (permission.state !== 'granted')
          throw new DOMException('Device blocked', 'NotAllowedError');
      } else if (params.get('capture') === 'true' && enabled) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: device === 'microphone',
          video: device === 'camera',
        });
        stream.getTracks().forEach((track) => track.stop());
      } else if (
        (device === 'microphone'
          ? permissions?.microphone()
          : permissions?.camera()) === 'denied'
      ) {
        throw new DOMException('Device blocked', 'NotAllowedError');
      }
      if (device === 'microphone') setAudioMuted(!enabled);
      else setVideoMuted(!enabled);
    },
    () => true,
    async () => {
      if (device === 'microphone') setAudioMuted(true);
      else setVideoMuted(true);
    }
  );
}
let fixtureVoice: ReturnType<typeof useVoiceParticipant>;
const call = {
  get voice() {
    return fixtureVoice;
  },
  activeCallId: () => callId,
  get pin() {
    pin ??= createCallPin({
      callId: () => callId,
      participants: () => participants,
      screens: () =>
        participants.filter(
          (participant) =>
            !!participant.getTrackPublication('screen_share')?.track
        ),
      screenSharing,
    });
    return pin;
  },
  callLifecycle: {
    getState: () => ({ t: 'active', call: { channelId, callId } }),
    onLeave: () => () => {},
  },
  leaveCall: async () => {},
  joinError: () => null,
  activeChannelId: () => channelId,
  isInCall: () => true,
  trackVersion: voiceVersion,
  connectionState: () => 'connected',
  room: () => room,
  remoteParticipants: () =>
    new Map(
      [
        ...participants,
        ...(voicePresent() ? [voiceParticipant] : []),
        ...(params.has('voice')
          ? [hiddenTranscriber, staleVoiceParticipant]
          : []),
      ].map((participant) => [participant.identity, participant])
    ),
  isLocalSpeaking: () => false,
  isParticipantSpeaking: (participant: { identity: string }) =>
    speakingIdentity()
      ? participant.identity === speakingIdentity()
      : params.get('speaking') === 'true',
  isConnecting: connecting,
  isAudioMuted: audioMuted,
  microphonePermission: () => permissions?.microphone() ?? 'prompt',
  cameraPermission: () => permissions?.camera() ?? 'prompt',
  cancelMediaPermissionRecovery: (device: 'microphone' | 'camera') =>
    permissions?.cancelRecovery(device),
  isVideoMuted: videoMuted,
  isScreenSharing: screenSharing,
  toggleAudio: async (enabled?: boolean) =>
    captureMedia('microphone', enabled ?? audioMuted()),
  toggleVideo: async (enabled?: boolean) =>
    captureMedia('camera', enabled ?? videoMuted()),
  toggleScreenShare: async () => {
    setScreenSharing(!screenSharing());
  },
  shareScreenAudio: shareAudio,
  setScreenShareZoomed: viewQualityController.setScreenShareZoomed,
  setShareScreenAudio: setShareAudio,
  audioInputDevices: () => [],
  audioOutputDevices: () =>
    params.has('output')
      ? [{ deviceId: 'default', label: 'Default output', kind: 'audiooutput' }]
      : [],
  videoInputDevices: () => [],
  activeAudioInputDeviceId: () => '',
  activeAudioOutputDeviceId: () => '',
  activeVideoInputDeviceId: () => '',
  switchAudioInput: async () => {},
  switchAudioOutput: async () => {},
  switchVideoInput: async () => {},
  isNoiseSuppressed: noiseSuppressed,
  toggleNoiseSuppression: async () => {
    setNoiseSuppressed(!noiseSuppressed());
  },
  backgroundEffect,
  setBackgroundEffect: async (effect: BackgroundEffect) => {
    setBackgroundEffect(effect);
  },
  isSharedWithTeam: () => false,
  recordingEnabled: () => false,
};
export const CallProvider = (props: ParentProps) => {
  fixtureVoice = useVoiceParticipant(call.activeCallId, call.isInCall);
  return props.children;
};
export const useCallContext = () => {
  permissions ??= createCallMediaPermissions({
    onGranted: (device) => captureMedia(device, true),
  });
  return call;
};
export const useCallContextOptional = () => call;

// Only transport and feature flags are substituted; product controllers stay real.
const [voiceFlag, setVoiceFlag] = createSignal(
  params.get('voiceFlag') !== 'off'
);
window.addEventListener('fixture-voice-flag', (event) => {
  if (event instanceof CustomEvent) setVoiceFlag(Boolean(event.detail));
});
export const useFeatureFlag = (flag?: { key: string }) => () => ({
  enabled:
    flag?.key === 'enable-speaking-call-participant'
      ? voiceFlag()
      : params.get('work') !== 'off',
  loading: false,
});
const client = createClient({
  url: '/fixture/work',
  exchanges: [fetchExchange],
});
export const getGraphqlSoupClient = () => client;
export const subscribeGraphqlSoupReconnected = () => () => undefined;
