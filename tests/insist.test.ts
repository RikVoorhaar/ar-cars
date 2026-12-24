import { describe, expect, it } from 'vitest';
import { insist } from '../src/client/api.ts';

const never = () => new Promise<string>(() => {});

describe('sending over a bad connection', () => {
  it('tries again when there is no answer', async () => {
    let tries = 0;
    const signals: AbortSignal[] = [];
    const answer = await insist(
      (signal) => {
        signals.push(signal);
        return ++tries === 1 ? never() : Promise.resolve('sent');
      },
      undefined,
      [20, 20],
    );
    expect(answer).toBe('sent');
    expect(signals[0]!.aborted).toBe(true);
  });

  it('gives up in the end, so that the buttons work again', async () => {
    await expect(insist(never, undefined, [10, 10])).rejects.toThrow('No answer');
  });

  it('does not repeat what the server refused', async () => {
    let tries = 0;
    const refuse = () => (tries++, Promise.reject(new Error('400')));
    await expect(insist(refuse, undefined, [50, 50])).rejects.toThrow('400');
    expect(tries).toBe(1);
  });

  it('can be cancelled at any moment', async () => {
    const cancel = new AbortController();
    const sent = insist(never, cancel.signal, [5000, 5000]);
    cancel.abort();
    await expect(sent).rejects.toThrow('Cancelled');
    await expect(insist(never, cancel.signal, [5000])).rejects.toThrow();
  });
});
