# AI provider alerts

Runbook for the AI provider account monitors in
[`monitors/ai-providers.ts`](../../infra/stacks/monitoring/monitors/ai-providers.ts).
Every alert links the **AI providers** dashboard.

Macro calls each provider with one account key per provider. When a provider
suspends that account or it runs out of credit, every request on that provider
fails until someone fixes billing. Retrying the same provider does not help;
falling back to a model on another provider does.

| What | Search |
| --- | --- |
| Refused requests, Rust services | Logs: `"ai provider account unavailable"`, grouped by `@provider` and `@reason` |
| Refused requests, AI editing worker | Spans: `resource_name:ai.provider_account_unavailable`, grouped by `@ai.provider` and `@ai.account_unavailable` |
| Priced spend per call | Logs: `"ai usage priced" @provider:<provider>`, summing `@cost_usd` |

## Account suspended or out of credit

A provider answered a request made with Macro's key with a suspension
(`suspended`: e.g. OpenAI's `account_deactivated`) or a billing refusal (`out_of_credit`: HTTP 402,
Anthropic's low credit balance or usage limit, OpenAI's `insufficient_quota`).
Rate limits do not count. Requests made with an agent's own API key do not
count either: that is the agent owner's billing.

- Open the provider's billing console and read why: unpaid invoice, prepaid
  credit used up, or the monthly spending limit reached.
- Pay the invoice, add credit, or raise the limit.
- Until it is fixed, models on that provider fail. Users can pick another
  model; the AI editing worker falls back along its chain on its own.
- The alert recovers five minutes after the last refused request.
