# Meeting session ownership

`MeetingSessionProvider` owns the shared cleanup lifecycle and disposable Solid roots for standalone sessions. A route attaches to a session by share token. On dismissal, an in-flight join is cancelled and late credentials are released; a connected session stays in the provider and can be reattached by opening the same link. The provider disposes all session roots on unmount, and an external call disconnection disposes a detached session. Explicit Leave still releases the participant, disconnects the call, and navigates to the call exit destination. Back navigates to `/app` without leaving the call.

Session ownership emits `meeting.session.acquire`, `meeting.session.detach`, and `meeting.session.dispose` spans. These record creation, reuse, retention, and disposal outcomes with the call ID when available, never the share token.

# Recording notice

The service reports `recordingEnabled` on the meeting lookup (`GET /call/join/{token}`) and on every call token. `RecordingNotice` in `channel/Call/views/CallRecordingNotice.tsx` shows "Recording and transcription are running" with a privacy link unless the service explicitly reports `false` (a missing value, an older server, or a load error keeps it visible): in the pre-join page before microphone and camera setup, and in the call through `useCallContext().recordingEnabled()`, which the token sets on the browser, reconnect, and native CallKit/Telecom paths (`undefined` = unknown). The link is `PRIVACY_URL` from `@core/constant/legalLinks`, the operator's privacy page (`VITE_PRIVACY_URL`).
