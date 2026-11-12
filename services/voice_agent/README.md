# Speaking call participant

One named `macro-voice` LiveKit Agents worker serves one current call generation.
It subscribes with `SUBSCRIBE_NONE`, then admits only server-authorized STANDARD
microphone AUDIO publications. Subscription callbacks and each decoded frame
recheck the same predicate. The SDK `rtc.AudioMixer` combines authorized streams
into one realtime session, including late joins, replacements and reconnects.
The mixed stream does not provide named speaker attribution.

The worker claims the durable generation before joining or opening a provider.
An independent authenticated poll runs while RTC connect, provider start or resume
is blocked. Controls are refreshed after RTC connect and directly before opening
provider resources; a terminal removal/failure latch prevents late activation.
Only applied controls are acknowledged with `controlVersion`. Polls normally start
250 ms after the preceding response; the HTTP timeout is three seconds, so this
is not an instantaneous control-delivery guarantee. A separate monotonic watchdog
retains the old lease while HTTP is pending and rejects late renewal responses.
It reserves three seconds before each lease/hard deadline. Heartbeat TTL and remaining
hard lifetime come from the backend database clock and start when the HTTP request
starts on the worker monotonic clock. Absolute `expiresAt` is informational; local
wall-clock skew cannot extend a generation.

Shutdown synchronously fences custom input, disables output and clears playout
before waiting for application cancellation. Public provider realtime-session handles and connector/HTTP close stages are
independently attempted with a combined 0.5-second wait budget. Interrupt, model,
session and microphone closes are independently attempted with a combined
one-second wait budget. Provider session handles are retained via the plugin's
public session factory and explicitly closed; the plugin model close alone does
not close those sessions when HTTP is supplied by the caller. With no transcription configured, the SDK final-transcript
close timeout is explicitly zero. Interrupt is skipped before successful startup,
where the SDK documents that it raises; session close still runs. Joins use `asyncio.wait`, which does not wait for a
cancellation-resistant coroutine to acknowledge cancellation. Application joins
then receive 0.2 seconds, release 0.4 seconds and control HTTP close 0.2 seconds.
The outer close join reserves 1.6 seconds for the 1.5-second stage budgets:
shutdown waits at most 2.4 seconds, subject to event-loop scheduling and synchronous
SDK calls returning. Concurrent shutdown callers join one shielded cleanup task.
The job shutdown callback is invoked unconditionally; the human room is never
deleted. The server explicitly uses isolated PROCESS executors. If resource
closure or application settlement remains uncertain, cleanup calls job shutdown
then exits only its own dedicated child process, closing its OS transports. The
exit guard requires the public job process PID to equal the current PID, a
PROCESS executor and a multiprocessing parent; it never signals another PID or
exits a shared/thread executor. A real synthetic child-process regression verifies
this boundary. A blocking synchronous SDK function or a non-running event loop cannot
be bounded by an asyncio timeout.

Successful release requires all close stages and application settlement to be
confirmed. Errors are retained as sanitized stage labels; handles and pending
close tasks remain owned until resolved. Uncertain closure sends no release and
forces owned job termination, retaining the existing backend lease until expiry.
The current API frees capacity on both stopped and error release, so it cannot
report an uncertain terminal failure without also freeing capacity. A future
backend distinction would be needed for that status; no protocol change is made
here. Confirmed provider failure releases `error`; no retry provider or automatic
room join exists. Expiry is independent of SDK connection recycling. Backend
admission owns capacity and rate limits across processes.
