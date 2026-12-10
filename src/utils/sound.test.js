import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

it('keeps a browser audio constructor failure from interrupting the search', async () => {
  vi.resetModules();
  class BlockedAudioContext {
    constructor() {
      throw new Error('Audio unavailable');
    }
  }
  vi.stubGlobal('window', { AudioContext: BlockedAudioContext });
  const { playSimulationStartSound } = await import('./sound.js');
  expect(() => playSimulationStartSound()).not.toThrow();
});
