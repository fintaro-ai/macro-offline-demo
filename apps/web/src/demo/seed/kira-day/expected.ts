/** Which answer the viewer's next question gets; none before or after a try. */
import type { DemoText } from '../world';

/** Whom the viewer asks in the channel, and what comes back. */
export type Asked = {
  who: 'colleague' | 'assistant';
  answer: DemoText;
};

let expected: Asked | undefined;

export function expectQuestion(asked: Asked | undefined): void {
  expected = asked;
}

export function expectedQuestion(): Asked | undefined {
  return expected;
}
