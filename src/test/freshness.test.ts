import { describe, expect, it } from 'vitest';
import { builtFile } from '../lib/freshness';

describe('keeping an open copy current', () => {
  it('reads the built file name from a front page, and nothing from a dev page', () => {
    expect(builtFile('<script type="module" crossorigin src="./assets/index-Bx3_k9Qa.js"></script>')).toBe('assets/index-Bx3_k9Qa.js');
    expect(builtFile('<script type="module" src="/src/main.tsx"></script>')).toBeNull();
  });
});
