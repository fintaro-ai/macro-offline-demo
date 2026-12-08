// Lazy entry for the house AI's call answering. It mounts in every demo build,
// with or without the demo's tools, so a call to the house AI is answered
// there too. The shell no longer mounts it (see `mount.tsx`).
export { HouseAiCalls as default } from '../agent/call/house-ai-call';
