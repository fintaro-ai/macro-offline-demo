/**
 * `livekit-client` in demo builds (vite.base.ts aliases it here). A call
 * needs no media server: the Room "connects" in the page, the viewer's own
 * camera and microphone come from `getUserMedia` (a drawn stand-in when the
 * browser has none or says no), and the colleagues in the call are drawn on
 * canvases. They take turns speaking (participant `isSpeaking`, silent: the
 * demo plays no fake voices) and now and then send a reaction. A colleague
 * with a `program` (the live agent called from its conversation) joins as a
 * program participant: no camera, no turns, its speaking set by whatever
 * speaks for it through `program-bus.ts` (local speech synthesis).
 *
 * Who is in the call comes from the RTC token the demo backend issues
 * (`demoCallToken` in `../calls.ts`). Only the API surface the app uses is
 * implemented; the values match livekit-client 2.21.
 */
import { announceProgramParticipant } from './program-bus';

/* ------------------------------------------------------------------ enums */

export enum RoomEvent {
  Connected = 'connected',
  Reconnecting = 'reconnecting',
  SignalReconnecting = 'signalReconnecting',
  Reconnected = 'reconnected',
  Disconnected = 'disconnected',
  ConnectionStateChanged = 'connectionStateChanged',
  MediaDevicesChanged = 'mediaDevicesChanged',
  ParticipantConnected = 'participantConnected',
  ParticipantDisconnected = 'participantDisconnected',
  TrackPublished = 'trackPublished',
  TrackSubscribed = 'trackSubscribed',
  TrackSubscriptionFailed = 'trackSubscriptionFailed',
  TrackUnpublished = 'trackUnpublished',
  TrackUnsubscribed = 'trackUnsubscribed',
  TrackMuted = 'trackMuted',
  TrackUnmuted = 'trackUnmuted',
  LocalTrackPublished = 'localTrackPublished',
  LocalTrackUnpublished = 'localTrackUnpublished',
  LocalAudioSilenceDetected = 'localAudioSilenceDetected',
  ActiveSpeakersChanged = 'activeSpeakersChanged',
  ParticipantMetadataChanged = 'participantMetadataChanged',
  ParticipantNameChanged = 'participantNameChanged',
  ParticipantAttributesChanged = 'participantAttributesChanged',
  ParticipantActive = 'participantActive',
  RoomMetadataChanged = 'roomMetadataChanged',
  DataReceived = 'dataReceived',
  ConnectionQualityChanged = 'connectionQualityChanged',
  TrackStreamStateChanged = 'trackStreamStateChanged',
  AudioPlaybackStatusChanged = 'audioPlaybackChanged',
  VideoPlaybackStatusChanged = 'videoPlaybackChanged',
  MediaDevicesError = 'mediaDevicesError',
  ParticipantPermissionsChanged = 'participantPermissionsChanged',
  SignalConnected = 'signalConnected',
  RecordingStatusChanged = 'recordingStatusChanged',
  ActiveDeviceChanged = 'activeDeviceChanged',
}

export enum ParticipantEvent {
  TrackPublished = 'trackPublished',
  TrackSubscribed = 'trackSubscribed',
  TrackUnpublished = 'trackUnpublished',
  TrackUnsubscribed = 'trackUnsubscribed',
  TrackMuted = 'trackMuted',
  TrackUnmuted = 'trackUnmuted',
  LocalTrackPublished = 'localTrackPublished',
  LocalTrackUnpublished = 'localTrackUnpublished',
  ParticipantMetadataChanged = 'participantMetadataChanged',
  ParticipantNameChanged = 'participantNameChanged',
  DataReceived = 'dataReceived',
  IsSpeakingChanged = 'isSpeakingChanged',
  ConnectionQualityChanged = 'connectionQualityChanged',
  AttributesChanged = 'attributesChanged',
  Active = 'active',
}

export enum TrackEvent {
  Message = 'message',
  Muted = 'muted',
  Unmuted = 'unmuted',
  Restarted = 'restarted',
  Ended = 'ended',
  Subscribed = 'subscribed',
  Unsubscribed = 'unsubscribed',
  ElementAttached = 'elementAttached',
  ElementDetached = 'elementDetached',
  TrackProcessorUpdate = 'trackProcessorUpdate',
}

export enum ConnectionState {
  Disconnected = 'disconnected',
  Connecting = 'connecting',
  Connected = 'connected',
  Reconnecting = 'reconnecting',
  SignalReconnecting = 'signalReconnecting',
}

export enum ConnectionQuality {
  Excellent = 'excellent',
  Good = 'good',
  Poor = 'poor',
  Lost = 'lost',
  Unknown = 'unknown',
}

export enum DisconnectReason {
  UNKNOWN_REASON = 0,
  CLIENT_INITIATED = 1,
  DUPLICATE_IDENTITY = 2,
  SERVER_SHUTDOWN = 3,
  PARTICIPANT_REMOVED = 4,
  ROOM_DELETED = 5,
  STATE_MISMATCH = 6,
  JOIN_FAILURE = 7,
  MIGRATION = 8,
  SIGNAL_CLOSE = 9,
  ROOM_CLOSED = 10,
}

export enum ParticipantKind {
  STANDARD = 0,
  INGRESS = 1,
  EGRESS = 2,
  SIP = 3,
  AGENT = 4,
}

export enum DataPacket_Kind {
  RELIABLE = 0,
  LOSSY = 1,
}

type TrackSource = 'camera' | 'microphone' | 'screen_share' | 'screen_share_audio' | 'unknown';
type TrackKind = 'audio' | 'video' | 'unknown';

/* ----------------------------------------------------------- event emitter */

type Listener = (...args: never[]) => unknown;

class Emitter {
  #listeners = new Map<string, Set<Listener>>();

  on(event: string, listener: Listener): this {
    const set = this.#listeners.get(event) ?? new Set();
    set.add(listener);
    this.#listeners.set(event, set);
    return this;
  }

  once(event: string, listener: Listener): this {
    const wrapped = ((...args: never[]) => {
      this.off(event, wrapped);
      return listener(...args);
    }) as Listener;
    return this.on(event, wrapped);
  }

  off(event: string, listener: Listener): this {
    this.#listeners.get(event)?.delete(listener);
    return this;
  }

  removeListener(event: string, listener: Listener): this {
    return this.off(event, listener);
  }

  removeAllListeners(event?: string): this {
    if (event) this.#listeners.delete(event);
    else this.#listeners.clear();
    return this;
  }

  listenerCount(event: string): number {
    return this.#listeners.get(event)?.size ?? 0;
  }

  emit(event: string, ...args: unknown[]): boolean {
    const set = this.#listeners.get(event);
    if (!set?.size) return false;
    for (const listener of [...set]) {
      try {
        (listener as (...values: unknown[]) => unknown)(...args);
      } catch (error) {
        console.error(`[demo] call listener for ${event} failed`, error);
      }
    }
    return true;
  }
}

/* ------------------------------------------------------------------ tracks */

let sequence = 0;
const sid = (prefix: string) => `${prefix}_demo${(++sequence).toString(36)}`;

export class Track extends Emitter {
  static readonly Kind = { Audio: 'audio', Video: 'video', Unknown: 'unknown' } as const;
  static readonly Source = {
    Camera: 'camera',
    Microphone: 'microphone',
    ScreenShare: 'screen_share',
    ScreenShareAudio: 'screen_share_audio',
    Unknown: 'unknown',
  } as const;
  static readonly StreamState = { Active: 'active', Paused: 'paused', Unknown: 'unknown' } as const;

  sid: string | undefined = sid('TR');
  source: TrackSource = 'unknown';
  isMuted = false;
  streamState = 'active';
  attachedElements: HTMLMediaElement[] = [];

  constructor(
    public mediaStreamTrack: MediaStreamTrack,
    public readonly kind: TrackKind
  ) {
    super();
  }

  get mediaStream(): MediaStream {
    return new MediaStream([this.mediaStreamTrack]);
  }

  get mediaStreamID(): string {
    return this.mediaStreamTrack.id;
  }

  get dimensions() {
    const settings = this.mediaStreamTrack.getSettings();
    return settings.width && settings.height
      ? { width: settings.width, height: settings.height }
      : undefined;
  }

  attach(element?: HTMLMediaElement): HTMLMediaElement {
    const target =
      element ??
      (document.createElement(this.kind === 'audio' ? 'audio' : 'video') as HTMLMediaElement);
    target.autoplay = true;
    if (target instanceof HTMLVideoElement) {
      target.playsInline = true;
      target.muted = true;
    }
    target.srcObject = new MediaStream([this.mediaStreamTrack]);
    target.play().catch(() => undefined);
    if (!this.attachedElements.includes(target)) this.attachedElements.push(target);
    this.emit(TrackEvent.ElementAttached, target);
    return target;
  }

  detach(element?: HTMLMediaElement): HTMLMediaElement | HTMLMediaElement[] {
    const targets = element ? [element] : [...this.attachedElements];
    for (const target of targets) {
      if (target.srcObject) target.srcObject = null;
      this.attachedElements = this.attachedElements.filter((item) => item !== target);
      this.emit(TrackEvent.ElementDetached, target);
    }
    return element ?? targets;
  }

  stop(): void {
    this.mediaStreamTrack.stop();
    this.emit(TrackEvent.Ended, this);
  }

  startMonitor(): void {}
}

class LocalTrack extends Track {
  readonly isLocal = true;
  #processor: unknown;
  constraints: MediaTrackConstraints;

  constructor(
    mediaStreamTrack: MediaStreamTrack,
    kind: TrackKind,
    constraints?: MediaTrackConstraints,
    public userProvided = false
  ) {
    super(mediaStreamTrack, kind);
    this.constraints = constraints ?? {};
  }

  get isUpstreamPaused(): boolean {
    return false;
  }

  async mute(): Promise<this> {
    this.isMuted = true;
    this.mediaStreamTrack.enabled = false;
    this.emit(TrackEvent.Muted, this);
    return this;
  }

  async unmute(): Promise<this> {
    this.isMuted = false;
    this.mediaStreamTrack.enabled = true;
    this.emit(TrackEvent.Unmuted, this);
    return this;
  }

  async restartTrack(options?: MediaTrackConstraints): Promise<this> {
    const next = await captureTrack(this.kind === 'audio' ? 'audio' : 'video', options);
    this.mediaStreamTrack.stop();
    this.mediaStreamTrack = next;
    for (const element of this.attachedElements) this.attach(element);
    this.emit(TrackEvent.Restarted, this);
    return this;
  }

  async setDeviceId(deviceId: string): Promise<boolean> {
    await this.restartTrack({ deviceId: { exact: deviceId } });
    return true;
  }

  async getDeviceId(): Promise<string | undefined> {
    return this.mediaStreamTrack.getSettings().deviceId;
  }

  async setProcessor(processor: unknown): Promise<void> {
    this.#processor = processor;
  }

  getProcessor(): unknown {
    return this.#processor;
  }

  async stopProcessor(): Promise<void> {
    this.#processor = undefined;
  }

  async getSenderStats(): Promise<unknown[]> {
    return [];
  }
}

export class LocalAudioTrack extends LocalTrack {
  constructor(mediaStreamTrack: MediaStreamTrack, constraints?: MediaTrackConstraints, userProvided = true) {
    super(mediaStreamTrack, 'audio', constraints, userProvided);
    this.source = 'microphone';
  }

  async setAudioContext(): Promise<void> {}
}

export class LocalVideoTrack extends LocalTrack {
  constructor(mediaStreamTrack: MediaStreamTrack, constraints?: MediaTrackConstraints, userProvided = true) {
    super(mediaStreamTrack, 'video', constraints, userProvided);
    this.source = 'camera';
  }

  setPublishingQuality(): void {}
  setPublishingLayers(): void {}
}

class RemoteTrack extends Track {
  readonly isLocal = false;
  #volume = 1;

  setVolume(volume: number): void {
    this.#volume = volume;
  }

  getVolume(): number {
    return this.#volume;
  }

  async getReceiverStats() {
    return {
      type: 'audio',
      streamId: this.sid,
      timestamp: Date.now(),
      jitter: 0.002,
      packetsLost: 0,
      packetsReceived: 1500,
      concealedSamples: 0,
      concealmentEvents: 0,
      silentConcealedSamples: 0,
      totalSamplesDuration: 30,
      totalSamplesReceived: 1_440_000,
    };
  }

  setPlayoutDelay(): void {}
  setAudioOutput(): Promise<void> {
    return Promise.resolve();
  }
}

export class RemoteVideoTrack extends RemoteTrack {
  constructor(mediaStreamTrack: MediaStreamTrack) {
    super(mediaStreamTrack, 'video');
    this.source = 'camera';
  }
}

export class RemoteAudioTrack extends RemoteTrack {
  constructor(mediaStreamTrack: MediaStreamTrack) {
    super(mediaStreamTrack, 'audio');
    this.source = 'microphone';
  }
}

class TrackPublication extends Emitter {
  trackSid: string;
  trackName: string;
  kind: TrackKind;
  source: TrackSource;
  track: Track | undefined;
  isMuted = false;
  isEnabled = true;
  isSubscribed = true;
  readonly isDesired = true;
  mimeType = '';

  constructor(kind: TrackKind, source: TrackSource, track?: Track) {
    super();
    this.kind = kind;
    this.source = source;
    this.track = track;
    this.trackSid = track?.sid ?? sid('TR');
    this.trackName = source;
  }

  get audioTrack(): Track | undefined {
    return this.kind === 'audio' ? this.track : undefined;
  }

  get videoTrack(): Track | undefined {
    return this.kind === 'video' ? this.track : undefined;
  }

  get isLocal(): boolean {
    return this.track instanceof LocalTrack;
  }

  get dimensions() {
    return this.track?.dimensions;
  }

  setEnabled(enabled: boolean): void {
    this.isEnabled = enabled;
  }

  setSubscribed(subscribed: boolean): void {
    this.isSubscribed = subscribed;
  }

  setVideoQuality(): void {}
  setVideoDimensions(): void {}
  setVideoFPS(): void {}

  async mute(): Promise<void> {
    this.isMuted = true;
    if (this.track instanceof LocalTrack) await this.track.mute();
  }

  async unmute(): Promise<void> {
    this.isMuted = false;
    if (this.track instanceof LocalTrack) await this.track.unmute();
  }
}

export type LocalTrackPublication = TrackPublication;
export type RemoteTrackPublication = TrackPublication;

/* ------------------------------------------------------------ participants */

class Participant extends Emitter {
  sid = sid('PA');
  metadata: string | undefined = undefined;
  attributes: Record<string, string> = {};
  kind = ParticipantKind.STANDARD;
  isSpeaking = false;
  audioLevel = 0;
  lastSpokeAt: Date | undefined;
  connectionQuality = ConnectionQuality.Excellent;
  joinedAt = new Date();
  permissions = {
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
    hidden: false,
    recorder: false,
    canPublishSources: [],
    canUpdateMetadata: true,
    canSubscribeMetrics: false,
  };
  readonly trackPublications = new Map<string, TrackPublication>();

  constructor(
    public identity: string,
    public name: string
  ) {
    super();
  }

  get isAgent(): boolean {
    return this.kind === ParticipantKind.AGENT;
  }

  get isLocal(): boolean {
    return false;
  }

  get audioTrackPublications(): Map<string, TrackPublication> {
    return new Map([...this.trackPublications].filter(([, pub]) => pub.kind === 'audio'));
  }

  get videoTrackPublications(): Map<string, TrackPublication> {
    return new Map([...this.trackPublications].filter(([, pub]) => pub.kind === 'video'));
  }

  getTrackPublication(source: string): TrackPublication | undefined {
    return [...this.trackPublications.values()].find((pub) => pub.source === source);
  }

  getTrackPublications(): TrackPublication[] {
    return [...this.trackPublications.values()];
  }

  getTrackPublicationByName(name: string): TrackPublication | undefined {
    return [...this.trackPublications.values()].find((pub) => pub.trackName === name);
  }

  get isCameraEnabled(): boolean {
    const pub = this.getTrackPublication('camera');
    return Boolean(pub && !pub.isMuted);
  }

  get isMicrophoneEnabled(): boolean {
    const pub = this.getTrackPublication('microphone');
    return Boolean(pub && !pub.isMuted);
  }

  get isScreenShareEnabled(): boolean {
    return Boolean(this.getTrackPublication('screen_share'));
  }

  setSpeaking(speaking: boolean): void {
    if (this.isSpeaking === speaking) return;
    this.isSpeaking = speaking;
    this.audioLevel = speaking ? 0.4 : 0;
    if (speaking) this.lastSpokeAt = new Date();
    this.emit(ParticipantEvent.IsSpeakingChanged, speaking);
  }
}

export class RemoteParticipant extends Participant {
  #volume = 1;

  setVolume(volume: number): void {
    this.#volume = volume;
  }

  getVolume(): number {
    return this.#volume;
  }

  setAudioOutput(): Promise<void> {
    return Promise.resolve();
  }
}

export class LocalParticipant extends Participant {
  constructor(
    identity: string,
    name: string,
    private readonly room: Room
  ) {
    super(identity, name);
  }

  override get isLocal(): boolean {
    return true;
  }

  async publishTrack(track: LocalTrack | MediaStreamTrack, options?: { source?: TrackSource }) {
    const local =
      track instanceof LocalTrack
        ? track
        : track.kind === 'audio'
          ? new LocalAudioTrack(track)
          : new LocalVideoTrack(track);
    if (options?.source) local.source = options.source;
    const existing = this.getTrackPublication(local.source);
    if (existing) this.#unpublish(existing, false);
    const publication = new TrackPublication(local.kind, local.source, local);
    this.trackPublications.set(publication.trackSid, publication);
    this.emit(ParticipantEvent.LocalTrackPublished, publication);
    this.room.emit(RoomEvent.LocalTrackPublished, publication, this);
    return publication;
  }

  async unpublishTrack(track: LocalTrack | MediaStreamTrack, stopOnUnpublish = true) {
    const publication = [...this.trackPublications.values()].find(
      (pub) => pub.track === track || pub.track?.mediaStreamTrack === track
    );
    if (publication) this.#unpublish(publication, stopOnUnpublish);
    return publication;
  }

  async unpublishTracks(tracks: LocalTrack[]) {
    for (const track of tracks) await this.unpublishTrack(track);
  }

  #unpublish(publication: TrackPublication, stop: boolean) {
    this.trackPublications.delete(publication.trackSid);
    if (stop) publication.track?.stop();
    this.emit(ParticipantEvent.LocalTrackUnpublished, publication);
    this.room.emit(RoomEvent.LocalTrackUnpublished, publication, this);
  }

  async #setSource(
    source: 'camera' | 'microphone' | 'screen_share',
    enabled: boolean,
    options?: MediaTrackConstraints | DisplayMediaStreamOptions
  ) {
    const existing = this.getTrackPublication(source);
    if (!enabled) {
      if (!existing) return undefined;
      if (source === 'screen_share') {
        this.#unpublish(existing, true);
        return existing;
      }
      await existing.mute();
      this.emit(ParticipantEvent.TrackMuted, existing);
      this.room.emit(RoomEvent.TrackMuted, existing, this);
      return existing;
    }
    if (existing?.track && existing.track.mediaStreamTrack.readyState === 'live') {
      await existing.unmute();
      this.emit(ParticipantEvent.TrackUnmuted, existing);
      this.room.emit(RoomEvent.TrackUnmuted, existing, this);
      return existing;
    }
    if (existing) this.#unpublish(existing, true);
    let mediaTrack: MediaStreamTrack;
    if (source === 'screen_share') {
      const stream = await navigator.mediaDevices.getDisplayMedia(
        (options as DisplayMediaStreamOptions | undefined) ?? { video: true }
      );
      mediaTrack = stream.getVideoTracks()[0]!;
      mediaTrack.addEventListener('ended', () => {
        const pub = this.getTrackPublication('screen_share');
        if (pub) this.#unpublish(pub, false);
      });
    } else {
      const defaults =
        source === 'microphone' ? this.room.options.audioCaptureDefaults : this.room.options.videoCaptureDefaults;
      mediaTrack = await captureTrack(source === 'microphone' ? 'audio' : 'video', {
        ...(defaults ?? {}),
        ...((options as MediaTrackConstraints | undefined) ?? {}),
      }, this.name);
    }
    const track =
      source === 'microphone' ? new LocalAudioTrack(mediaTrack) : new LocalVideoTrack(mediaTrack);
    track.source = source;
    return this.publishTrack(track, { source });
  }

  setMicrophoneEnabled(enabled: boolean, options?: MediaTrackConstraints) {
    return this.#setSource('microphone', enabled, options);
  }

  setCameraEnabled(enabled: boolean, options?: MediaTrackConstraints) {
    return this.#setSource('camera', enabled, options);
  }

  setScreenShareEnabled(enabled: boolean, options?: DisplayMediaStreamOptions) {
    return this.#setSource('screen_share', enabled, options);
  }

  async enableCameraAndMicrophone(): Promise<void> {
    await this.setMicrophoneEnabled(true);
    await this.setCameraEnabled(true);
  }

  async publishData(data: Uint8Array, options?: { topic?: string; reliable?: boolean }): Promise<void> {
    // Nobody else is really listening; the demo room only echoes reactions
    // back as a cheer from a colleague now and then.
    this.room.onLocalData(data, options?.topic);
  }

  async setAttributes(attributes: Record<string, string>): Promise<void> {
    this.attributes = { ...this.attributes, ...attributes };
  }

  async setMetadata(metadata: string): Promise<void> {
    this.metadata = metadata;
  }

  async setName(name: string): Promise<void> {
    this.name = name;
  }
}

/* ------------------------------------------------------------- media helpers */

const PALETTE = ['#4f6d8f', '#6b5b95', '#88664d', '#3f7f6e', '#9a5b62', '#5d7a3a', '#7a6a3f', '#4d6f7a'];

function hash(value: string): number {
  let result = 0x811c9dc5;
  for (let index = 0; index < value.length; index++) {
    result ^= value.charCodeAt(index);
    result = Math.imul(result, 0x01000193);
  }
  return result >>> 0;
}

function initials(name: string): string {
  const words = name.split(/\s+/u).filter(Boolean);
  return `${words[0]?.[0] ?? '?'}${words.length > 1 ? (words.at(-1)?.[0] ?? '') : ''}`.toUpperCase();
}

type DrawnFeed = { track: MediaStreamTrack; setSpeaking(on: boolean): void };

/** A camera feed drawn on a canvas: a softly lit room and a person. */
function drawnCameraFeed(name: string): DrawnFeed {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const context = canvas.getContext('2d');
  const color = PALETTE[hash(name) % PALETTE.length]!;
  const wall = ['#d9d2c5', '#cfd6d8', '#d8cfd2', '#d3d8cc'][hash(`${name}:wall`) % 4]!;
  let speaking = false;
  let frame = 0;
  const started = performance.now();
  const draw = () => {
    if (!context) return;
    const t = (performance.now() - started) / 1000;
    const sway = Math.sin(t * 0.7 + (hash(name) % 7)) * 6;
    const nod = speaking ? Math.sin(t * 6) * 2.5 : Math.sin(t * 0.9) * 1;
    const gradient = context.createLinearGradient(0, 0, 640, 360);
    gradient.addColorStop(0, wall);
    gradient.addColorStop(1, '#a9a39a');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 640, 360);
    // A window and a shelf behind the person.
    context.fillStyle = 'rgba(255,255,255,0.35)';
    context.fillRect(420, 40, 160, 120);
    context.fillStyle = 'rgba(0,0,0,0.12)';
    context.fillRect(40, 150, 140, 8);
    context.fillRect(60, 110, 18, 40);
    context.fillRect(84, 120, 14, 30);
    // Shoulders and head.
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(320 + sway, 380, 170, 120, 0, Math.PI, 0);
    context.fill();
    context.fillStyle = '#e8c9a8';
    context.beginPath();
    context.ellipse(320 + sway, 190 + nod, 62, 74, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(60,45,35,0.85)';
    context.beginPath();
    context.ellipse(320 + sway, 140 + nod, 66, 36, 0, Math.PI, 0);
    context.fill();
    // Initials badge, as a name tag.
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.fillRect(16, 316, 86, 30);
    context.fillStyle = '#ffffff';
    context.font = '600 16px Inter, system-ui, sans-serif';
    context.fillText(initials(name), 26, 337);
    frame = requestAnimationFrame(draw);
  };
  draw();
  // Background tabs pause animation frames; keep a slow timer as a floor.
  const timer = setInterval(() => {
    cancelAnimationFrame(frame);
    draw();
  }, 250);
  const stream = canvas.captureStream(15);
  const track = stream.getVideoTracks()[0]!;
  track.addEventListener('ended', () => {
    cancelAnimationFrame(frame);
    clearInterval(timer);
  });
  const stop = track.stop.bind(track);
  track.stop = () => {
    cancelAnimationFrame(frame);
    clearInterval(timer);
    stop();
  };
  return { track, setSpeaking: (on) => (speaking = on) };
}

/** A silent microphone, for a browser without one (or without permission). */
function silentMicrophone(): MediaStreamTrack {
  const context = new AudioContext();
  const destination = context.createMediaStreamDestination();
  const gain = context.createGain();
  gain.gain.value = 0;
  const oscillator = context.createOscillator();
  oscillator.connect(gain).connect(destination);
  oscillator.start();
  const track = destination.stream.getAudioTracks()[0]!;
  const stop = track.stop.bind(track);
  track.stop = () => {
    stop();
    oscillator.stop();
    context.close().catch(() => undefined);
  };
  return track;
}

async function captureTrack(
  kind: 'audio' | 'video',
  constraints?: MediaTrackConstraints,
  fallbackName = 'Lena Hofer'
): Promise<MediaStreamTrack> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia(
      kind === 'audio' ? { audio: constraints ?? true } : { video: constraints ?? true }
    );
    const track = kind === 'audio' ? stream.getAudioTracks()[0] : stream.getVideoTracks()[0];
    if (track) return track;
  } catch (error) {
    console.info(`[demo] no ${kind} device; using a drawn stand-in`, error);
  }
  return kind === 'audio' ? silentMicrophone() : drawnCameraFeed(fallbackName).track;
}

export async function createLocalVideoTrack(options?: MediaTrackConstraints): Promise<LocalVideoTrack> {
  return new LocalVideoTrack(await captureTrack('video', options), options, false);
}

export async function createLocalAudioTrack(options?: MediaTrackConstraints): Promise<LocalAudioTrack> {
  return new LocalAudioTrack(await captureTrack('audio', options), options, false);
}

export async function createLocalTracks(options?: {
  audio?: boolean | MediaTrackConstraints;
  video?: boolean | MediaTrackConstraints;
}): Promise<LocalTrack[]> {
  const tracks: LocalTrack[] = [];
  if (options?.audio !== false) {
    tracks.push(await createLocalAudioTrack(typeof options?.audio === 'object' ? options.audio : undefined));
  }
  if (options?.video) {
    tracks.push(await createLocalVideoTrack(typeof options.video === 'object' ? options.video : undefined));
  }
  return tracks;
}

export async function createLocalScreenTracks(options?: DisplayMediaStreamOptions): Promise<LocalTrack[]> {
  const stream = await navigator.mediaDevices.getDisplayMedia(options ?? { video: true });
  return stream.getTracks().map((track) => {
    const local = track.kind === 'audio' ? new LocalAudioTrack(track) : new LocalVideoTrack(track);
    local.source = track.kind === 'audio' ? 'screen_share_audio' : 'screen_share';
    return local;
  });
}

export const VideoPresets = {
  h90: { width: 160, height: 90 },
  h180: { width: 320, height: 180 },
  h360: { width: 640, height: 360 },
  h540: { width: 960, height: 540 },
  h720: { width: 1280, height: 720 },
  h1080: { width: 1920, height: 1080 },
};
export const VideoPresets43 = VideoPresets;
export const ScreenSharePresets = {
  h360fps3: { width: 640, height: 360 },
  h720fps5: { width: 1280, height: 720 },
  h1080fps15: { width: 1920, height: 1080 },
  h1080fps30: { width: 1920, height: 1080 },
  original: { width: 0, height: 0 },
};

export const supportsAdaptiveStream = () => true;
export const supportsDynacast = () => true;
export const isBrowserSupported = () => true;
export const setLogLevel = () => undefined;
export const LogLevel = { trace: 0, debug: 1, info: 2, warn: 3, error: 4, silent: 5 } as const;

/* -------------------------------------------------------------------- room */

/** What the demo backend packs into the RTC token (`calls.ts`). */
export type DemoCallTicket = {
  callId: string;
  identity: string;
  name: string;
  colleagues: {
    identity: string;
    name: string;
    camera?: boolean;
    /** Joins as a program participant (`macro.program`), e.g. the agent. */
    program?: string;
  }[];
};

function decodeTicket(token: string): DemoCallTicket | undefined {
  if (!token.startsWith('demo.')) return undefined;
  try {
    const binary = atob(token.slice(5));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes)) as DemoCallTicket;
  } catch {
    return undefined;
  }
}

const REACTIONS = ['👍', '👏', '🎉', '❤️'];

export type RoomOptions = {
  audioCaptureDefaults?: MediaTrackConstraints;
  videoCaptureDefaults?: MediaTrackConstraints;
  audioOutput?: { deviceId?: string };
  publishDefaults?: Record<string, unknown>;
  adaptiveStream?: boolean;
  dynacast?: boolean;
};

export class Room extends Emitter {
  state: ConnectionState = ConnectionState.Disconnected;
  readonly remoteParticipants = new Map<string, RemoteParticipant>();
  localParticipant: LocalParticipant;
  readonly activeSpeakers: Participant[] = [];
  name = '';
  sid = sid('RM');
  metadata: string | undefined;
  isRecording = false;
  readonly canPlaybackAudio = true;
  readonly canPlaybackVideo = true;
  readonly options: RoomOptions;
  readonly engine = { client: { sendLeave: () => Promise.resolve() } };
  #timers: ReturnType<typeof setTimeout>[] = [];
  #feeds = new Map<string, DrawnFeed>();
  #activeDevices = new Map<MediaDeviceKind, string>();

  constructor(options: RoomOptions = {}) {
    super();
    this.options = options;
    this.localParticipant = new LocalParticipant('', '', this);
  }

  static async getLocalDevices(kind?: MediaDeviceKind): Promise<MediaDeviceInfo[]> {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return kind ? devices.filter((device) => device.kind === kind) : devices;
    } catch {
      return [];
    }
  }

  get numParticipants(): number {
    return this.remoteParticipants.size + 1;
  }

  get serverInfo() {
    return { edition: 0, version: 'demo', protocol: 16, region: 'eu-central' };
  }

  async prepareConnection(): Promise<void> {}

  async connect(_url: string, token: string): Promise<void> {
    const ticket = decodeTicket(token);
    this.localParticipant.identity = ticket?.identity ?? 'macro|demo';
    this.localParticipant.name = ticket?.name ?? '';
    this.name = ticket?.callId ?? 'demo-room';
    this.#setState(ConnectionState.Connecting);
    await new Promise((resolve) => setTimeout(resolve, 350));
    if (this.state !== ConnectionState.Connecting) {
      throw new Error('Client initiated disconnect');
    }
    this.#setState(ConnectionState.Connected);
    this.emit(RoomEvent.SignalConnected);
    this.emit(RoomEvent.Connected);
    setCurrentRoom(this);
    const colleagues = ticket?.colleagues ?? [];
    colleagues.forEach((colleague, index) => {
      // The first is already there; the others drop in over a few seconds.
      if (index === 0) this.#join(colleague);
      else this.#later(1500 + index * 2200, () => this.#join(colleague));
    });
    this.#scheduleSpeaking();
  }

  #setState(state: ConnectionState) {
    if (this.state === state) return;
    this.state = state;
    this.emit(RoomEvent.ConnectionStateChanged, state);
  }

  #later(ms: number, run: () => void) {
    this.#timers.push(
      setTimeout(() => {
        if (this.state === ConnectionState.Connected) run();
      }, ms)
    );
  }

  #join(
    colleague: DemoCallTicket['colleagues'][number],
    kind: ParticipantKind = ParticipantKind.STANDARD
  ) {
    if (this.remoteParticipants.has(colleague.identity)) return;
    const participant = new RemoteParticipant(colleague.identity, colleague.name);
    participant.kind = kind;
    if (colleague.program) {
      participant.attributes = { 'macro.program': colleague.program };
    }
    const microphone = new TrackPublication('audio', 'microphone');
    participant.trackPublications.set(microphone.trackSid, microphone);
    let camera: TrackPublication | undefined;
    if (colleague.camera !== false) {
      const feed = drawnCameraFeed(colleague.name);
      this.#feeds.set(colleague.identity, feed);
      const track = new RemoteVideoTrack(feed.track);
      camera = new TrackPublication('video', 'camera', track);
      participant.trackPublications.set(camera.trackSid, camera);
    }
    this.remoteParticipants.set(participant.identity, participant);
    this.emit(RoomEvent.ParticipantConnected, participant);
    this.emit(RoomEvent.TrackPublished, microphone, participant);
    if (camera?.track) {
      this.emit(RoomEvent.TrackPublished, camera, participant);
      this.emit(RoomEvent.TrackSubscribed, camera.track, camera, participant);
    }
    // The presence announcement the app's join sound waits for.
    this.#data(
      participant,
      { version: 1, event: 'join', senderSid: participant.sid, visitId: crypto.randomUUID() },
      'macro.call-presence.v1'
    );
    if (colleague.program) this.#announceProgram(participant, colleague.program);
  }

  /** Hands the program participant to what speaks for it (`program-bus.ts`). */
  #announceProgram(participant: RemoteParticipant, program: string) {
    announceProgramParticipant({
      callId: this.name,
      identity: participant.identity,
      program,
      setSpeaking: (speaking) => {
        if (this.state !== ConnectionState.Connected) return;
        participant.setSpeaking(speaking);
        this.#publishSpeakers();
      },
      volume: () => participant.getVolume(),
      onLeft: (listener) => {
        const left = (gone?: RemoteParticipant) => {
          if (gone && gone !== participant) return;
          this.off(RoomEvent.ParticipantDisconnected, left);
          this.off(RoomEvent.Disconnected, onDisconnected);
          listener();
        };
        const onDisconnected = () => left();
        this.on(RoomEvent.ParticipantDisconnected, left);
        this.on(RoomEvent.Disconnected, onDisconnected);
        return () => {
          this.off(RoomEvent.ParticipantDisconnected, left);
          this.off(RoomEvent.Disconnected, onDisconnected);
        };
      },
    });
  }

  #publishSpeakers() {
    const speaking = [...this.remoteParticipants.values()].filter((p) => p.isSpeaking);
    this.activeSpeakers.splice(0, this.activeSpeakers.length, ...speaking);
    this.emit(RoomEvent.ActiveSpeakersChanged, [...this.activeSpeakers]);
  }

  #data(participant: RemoteParticipant, payload: unknown, topic: string) {
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    this.emit(RoomEvent.DataReceived, bytes, participant, DataPacket_Kind.RELIABLE, topic);
  }

  #scheduleSpeaking() {
    // One colleague talks at a time, for a few seconds, with pauses.
    const step = () => {
      // A program participant speaks only when what speaks for it says so.
      const people = [...this.remoteParticipants.values()].filter(
        (person) => !person.attributes['macro.program']
      );
      for (const person of people) {
        person.setSpeaking(false);
        this.#feeds.get(person.identity)?.setSpeaking(false);
      }
      const pick = people[Math.floor(Math.random() * Math.max(people.length, 1))];
      if (pick && Math.random() > 0.25) {
        pick.setSpeaking(true);
        this.#feeds.get(pick.identity)?.setSpeaking(true);
      }
      this.#publishSpeakers();
      this.#later(2500 + Math.random() * 3500, step);
    };
    this.#later(1200, step);
  }

  /**
   * Demo telephony (`src/demo/telephony`): someone joins this call by phone,
   * a SIP participant without a camera. False when the room is not live or
   * the caller is already in it.
   */
  joinByPhone(identity: string, name: string): boolean {
    if (this.state !== ConnectionState.Connected) return false;
    if (this.remoteParticipants.has(identity)) return false;
    this.#join({ identity, name, camera: false }, ParticipantKind.SIP);
    notifyRoomChange();
    return true;
  }

  /** Demo telephony: the phone participant hangs up. */
  hangUpPhone(identity: string): boolean {
    const participant = this.remoteParticipants.get(identity);
    if (!participant || participant.kind !== ParticipantKind.SIP) return false;
    for (const publication of participant.trackPublications.values()) {
      this.emit(RoomEvent.TrackUnpublished, publication, participant);
    }
    this.remoteParticipants.delete(identity);
    participant.setSpeaking(false);
    this.emit(RoomEvent.ParticipantDisconnected, participant);
    notifyRoomChange();
    return true;
  }

  /** Demo telephony: the phone participants in the call. */
  phoneParticipants(): RemoteParticipant[] {
    return [...this.remoteParticipants.values()].filter(
      (participant) => participant.kind === ParticipantKind.SIP
    );
  }

  /** A reaction the viewer sent; sometimes a colleague answers with one. */
  onLocalData(data: Uint8Array, topic?: string) {
    if (topic !== 'macro.call.reaction.v1') return;
    const people = [...this.remoteParticipants.values()];
    const answer = people[Math.floor(Math.random() * people.length)];
    if (!answer || Math.random() < 0.4) return;
    void data;
    this.#later(900, () =>
      this.#data(answer, { version: 1, emoji: REACTIONS[Math.floor(Math.random() * REACTIONS.length)] }, topic)
    );
  }

  async disconnect(): Promise<void> {
    if (this.state === ConnectionState.Disconnected) return;
    for (const timer of this.#timers) clearTimeout(timer);
    this.#timers = [];
    for (const feed of this.#feeds.values()) feed.track.stop();
    this.#feeds.clear();
    for (const publication of this.localParticipant.trackPublications.values()) {
      publication.track?.stop();
    }
    this.localParticipant.trackPublications.clear();
    const people = [...this.remoteParticipants.values()];
    this.remoteParticipants.clear();
    for (const person of people) this.emit(RoomEvent.ParticipantDisconnected, person);
    this.#setState(ConnectionState.Disconnected);
    this.emit(RoomEvent.Disconnected, DisconnectReason.CLIENT_INITIATED);
    if (currentRoom === this) setCurrentRoom(undefined);
  }

  async switchActiveDevice(kind: MediaDeviceKind, deviceId: string): Promise<boolean> {
    this.#activeDevices.set(kind, deviceId);
    const source = kind === 'audioinput' ? 'microphone' : kind === 'videoinput' ? 'camera' : undefined;
    const publication = source ? this.localParticipant.getTrackPublication(source) : undefined;
    if (publication?.track instanceof LocalTrack) await publication.track.setDeviceId(deviceId);
    this.emit(RoomEvent.ActiveDeviceChanged, kind, deviceId);
    return true;
  }

  getActiveDevice(kind: MediaDeviceKind): string | undefined {
    return this.#activeDevices.get(kind) ?? 'default';
  }

  async startAudio(): Promise<void> {}
  async startVideo(): Promise<void> {}

  getParticipantByIdentity(identity: string): Participant | undefined {
    if (identity === this.localParticipant.identity) return this.localParticipant;
    return this.remoteParticipants.get(identity);
  }

  registerTextStreamHandler(): void {}
  unregisterTextStreamHandler(): void {}
  registerByteStreamHandler(): void {}
  unregisterByteStreamHandler(): void {}
  registerRpcMethod(): void {}
  unregisterRpcMethod(): void {}
}

export type { Participant };

/* ------------------------------------------------------ demo telephony */

let currentRoom: Room | undefined;
const roomListeners = new Set<() => void>();

function notifyRoomChange(): void {
  for (const listener of roomListeners) listener();
}

function setCurrentRoom(room: Room | undefined): void {
  currentRoom = room;
  notifyRoomChange();
}

/** The call connected in this page, for the demo's phone simulation. */
export function currentDemoRoom(): Room | undefined {
  return currentRoom?.state === ConnectionState.Connected
    ? currentRoom
    : undefined;
}

/** Runs `listener` when a call connects, ends, or a phone joins or leaves. */
export function onDemoRoomChange(listener: () => void): () => void {
  roomListeners.add(listener);
  return () => roomListeners.delete(listener);
}
