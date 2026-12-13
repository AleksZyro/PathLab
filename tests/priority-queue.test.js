import { describe, expect, it } from 'vitest';
import { MinPriorityQueue } from '../src/algorithms/PriorityQueue.js';

describe('MinPriorityQueue', () => {
  it('pops values in priority order and preserves the configured tie order', () => {
    const queue = new MinPriorityQueue((left, right) => left.priority - right.priority || left.sequence - right.sequence);
    queue.push({ priority: 4, sequence: 0 });
    queue.push({ priority: 2, sequence: 2 });
    queue.push({ priority: 2, sequence: 1 });
    queue.push({ priority: 1, sequence: 3 });

    expect([queue.pop(), queue.pop(), queue.pop(), queue.pop()]).toEqual([
      { priority: 1, sequence: 3 },
      { priority: 2, sequence: 1 },
      { priority: 2, sequence: 2 },
      { priority: 4, sequence: 0 }
    ]);
    expect(queue.size).toBe(0);
  });

  it('returns undefined when empty and correctly drains a single entry', () => {
    const queue = new MinPriorityQueue();
    expect(queue.pop()).toBeUndefined();
    queue.push({ priority: 7 });
    expect(queue.pop()).toEqual({ priority: 7 });
    expect(queue.pop()).toBeUndefined();
    expect(queue.size).toBe(0);
  });
});
