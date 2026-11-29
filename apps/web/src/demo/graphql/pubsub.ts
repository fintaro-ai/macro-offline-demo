/**
 * In-page pub/sub for GraphQL subscriptions. The topic is the Subscription
 * field name; `publish('workFeedUpdates', patches)` reaches every open
 * `workFeedUpdates` subscription whose arguments `matches` accepts.
 */

type Subscriber = {
  args: Record<string, unknown>;
  push(event: Record<string, unknown>): void;
};

const TOPICS = new Map<string, Set<Subscriber>>();

export function publish(
  field: string,
  payload: unknown,
  matches?: (args: Record<string, unknown>) => boolean
): number {
  let delivered = 0;
  for (const subscriber of TOPICS.get(field) ?? []) {
    if (matches && !matches(subscriber.args)) continue;
    subscriber.push({ [field]: payload });
    delivered += 1;
  }
  return delivered;
}

/** The number of open subscriptions on a field (for tests and debugging). */
export function subscriberCount(field: string): number {
  return TOPICS.get(field)?.size ?? 0;
}

/**
 * The event stream graphql-js `subscribe` executes: each event is
 * `{ [field]: payload }`, which the default field resolver reads.
 */
export function subscribeTopic(
  field: string,
  args: Record<string, unknown>
): AsyncIterableIterator<Record<string, unknown>> {
  const queue: Record<string, unknown>[] = [];
  const waiting: ((result: IteratorResult<Record<string, unknown>>) => void)[] =
    [];
  let done = false;

  const subscriber: Subscriber = {
    args,
    push(event) {
      const next = waiting.shift();
      if (next) next({ value: event, done: false });
      else queue.push(event);
    },
  };

  const subscribers = TOPICS.get(field) ?? new Set<Subscriber>();
  subscribers.add(subscriber);
  TOPICS.set(field, subscribers);

  const finish = (): IteratorResult<Record<string, unknown>> => {
    done = true;
    subscribers.delete(subscriber);
    for (const resolve of waiting.splice(0)) {
      resolve({ value: undefined, done: true });
    }
    return { value: undefined, done: true };
  };

  return {
    [Symbol.asyncIterator]() {
      return this;
    },
    next() {
      if (done) return Promise.resolve({ value: undefined, done: true });
      const event = queue.shift();
      if (event) return Promise.resolve({ value: event, done: false });
      return new Promise((resolve) => waiting.push(resolve));
    },
    return() {
      return Promise.resolve(finish());
    },
    throw(error?: unknown) {
      finish();
      return Promise.reject(error);
    },
  };
}
