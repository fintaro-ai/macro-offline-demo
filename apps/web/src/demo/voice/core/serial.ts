/**
 * Runs pieces of work one after another, in the order they were added, even
 * when they are asynchronous. A piece that throws is reported and the queue
 * carries on.
 */
export function createSerialQueue(
  onError: (error: unknown) => void
): (work: () => Promise<void> | void) => void {
  let tail: Promise<void> = Promise.resolve();
  return (work) => {
    const previous = tail;
    tail = (async () => {
      await previous;
      try {
        await work();
      } catch (error) {
        onError(error);
      }
    })();
  };
}
