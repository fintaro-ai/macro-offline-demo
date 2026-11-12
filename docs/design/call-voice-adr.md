# Call voice participant

Current media integration: [vccli/vcd contract](../design/call-voice-vcd-contract.md).
The product worker now uses vccli pipes and requires signed source/lease policy
acknowledgement. Previous direct-RTC mixing, output and SFU receipts below are
historical; they do not prove this adapter or authorize real-provider use.


Status: accepted architecture; source implemented, isolated validation recorded;
provider and production acceptance remain gated. See the
[source proof](call-voice-source-proof.md) for evidence and limits.

## Decision

Reuse the call's LiveKit SFU and add a Python LiveKit Agents worker with an
explicit agent name. A call has one speaking voice session. The SDK
`rtc.AudioMixer` combines server-authorized human microphone streams for the
Realtime plugin. Default RoomIO participant linking does not provide this
multi-human input. Mixed audio carries no named speaker attribution.

The call domain owns authorization and lifecycle policy. A shared call-scoped
state fences each generation before the worker connects or opens a provider.
Worker admission and short leases use an internal authenticated API. Mandatory
DB-relative duration and remaining lease are anchored to the worker's monotonic
request start; responses and pause/resume cannot extend the original generation
deadline. Independent control polling continues during blocked startup. Rollout
flags gate new admission; an eligible current human can still inspect and remove
an existing generation when flags are disabled or fail evaluation. Removal
invalidates the generation before dispatch and participant cleanup; existing RTC
tokens cannot be revoked by removing a participant. Acknowledged worker shutdown
or lease expiry determines whether provider work has stopped.

The existing call UI renders an agent only when its server-assigned speaking
role, bot identity and generation match the authoritative lifecycle for the
active call. Unknown or stale lifecycle state suppresses agent media.
Transcription agents remain hidden and inaudible. Every control
requires an authenticated human session, current join eligibility, and actual
human RTC presence. Ordinary room data packets carry no control authority.

## Provider and privacy boundary

Only an explicitly configured NewAPI endpoint, credential and model can enable
real inference, with explicit gateway quota approval and technical limits. There
is no default provider or fallback. Authenticated read-only catalog access does
not establish Realtime API availability or permission. Real inference remains
blocked until dedicated service credentials, approved funded hard quota and
pricing, data-processing terms and region are approved separately.

A loopback mock is restricted to isolated tests. Synthetic duplex audio through
the real RTC and plugin stack demonstrates transport, not language intelligence
or acceptance with real human participants. No real audio or paid inference is
needed for this gate.

Pause and global output mute close provider work and discard ephemeral context;
resume creates a fresh provider session. Hard deadlines, startup bounds, shared
capacity and rate limits constrain technical usage; they do not prove a currency
budget. The ten-minute application deadline does not change the SFU's one-hour,
room-scoped job JWT or revoke it; see the
[credential lifetime](../runbooks/call-voice.md#rtc-credential-lifetime).
Do not export recordings, transcripts, histories, evaluations, session
reports or raw provider diagnostics from the worker.

## Reuse and operational limits

Use the existing call domain, LiveKit adapter, shared storage and authenticated
web client. Do not add separate STT, LLM or TTS services. Discord CLI tooling is
not a runtime dependency. Existing recording storage and playback remain intact;
recording and legacy transcription must be explicitly enabled independently of
voice participation.

This change does not deploy infrastructure, alter production configuration, or
publish the unpublished production lineage. Review must use the exact production
base; publishing that snapshot as a new base ref is a separate coordination step
before opening a feature draft PR. Existing remote refs remain unchanged.
