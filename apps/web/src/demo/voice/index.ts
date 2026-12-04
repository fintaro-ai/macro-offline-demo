/** Local speech input for the offline demo; see `README.md`. */
export {
  DEFAULT_VOICE_CHOICE,
  VOICE_MODELS,
  VOICE_PREFIX,
  voiceModelFor,
} from './core/catalog';
export type {
  SpokenLanguage,
  VoiceEngineInfo,
  VoiceError,
  VoiceErrorKind,
  VoiceFinal,
  VoiceInput,
  VoiceInputOptions,
  VoiceLanguage,
  VoiceLevel,
  VoiceModelChoice,
  VoicePartial,
  VoicePass,
  VoiceProgress,
  VoiceState,
} from './core/types';
export {
  createVoiceInputState,
  type VoiceInputState,
  type VoiceInputStateOptions,
} from './create-voice-input';
export {
  isVoiceModelCached,
  openVoiceFolder,
  pickVoiceDirectory,
  removeCachedVoiceModel,
  voiceFolderFromFiles,
} from './engine/files';
export { createNarration, type Narration } from './narration';
export { VoiceButton, VoiceWaveform } from './voice-button';
export { createVoiceInput } from './voice-input';
