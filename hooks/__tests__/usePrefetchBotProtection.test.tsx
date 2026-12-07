/**
 * Screens that make protected requests get bot protection ready as they open,
 * and the email form holds off until the user starts typing an address.
 */
import React from 'react';

import { usePrefetchBotProtection } from '@/hooks/usePrefetchBotProtection';
import { prefetchBotProtection } from '@/lib/botProtection';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/lib/botProtection', () => ({ prefetchBotProtection: jest.fn() }));

const mockPrefetch = prefetchBotProtection as jest.MockedFunction<typeof prefetchBotProtection>;

const Probe = ({ enabled }: { enabled?: boolean }) => {
  usePrefetchBotProtection(enabled);
  return null;
};

describe('usePrefetchBotProtection', () => {
  beforeEach(() => mockPrefetch.mockReset());

  it('prefetches when the screen opens', async () => {
    await act(async () => {
      create(<Probe />);
    });
    expect(mockPrefetch).toHaveBeenCalledTimes(1);
  });

  it('waits until enabled, and prefetches once per change to enabled', async () => {
    let renderer: { update: (element: React.ReactElement) => void };
    await act(async () => {
      renderer = create(<Probe enabled={false} />);
    });
    expect(mockPrefetch).not.toHaveBeenCalled();

    await act(async () => renderer.update(<Probe enabled />));
    // Re-rendering while enabled (each keystroke) fetches nothing more.
    await act(async () => renderer.update(<Probe enabled />));
    expect(mockPrefetch).toHaveBeenCalledTimes(1);
  });
});
