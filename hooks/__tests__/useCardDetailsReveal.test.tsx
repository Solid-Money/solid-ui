import React, { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useCardDetailsReveal } from '@/hooks/useCardDetailsReveal';
import { revealCardDetailsComplete } from '@/lib/api';
import { CardProvider } from '@/lib/types';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/hooks/useWalletMessageSigner', () => ({
  useWalletMessageSigner: () => ({ signMessage: jest.fn() }),
}));
jest.mock('@/lib/api', () => ({ revealCardDetailsComplete: jest.fn() }));
jest.mock('@/lib/errors', () => ({ getUserErrorMessage: () => '' }));
jest.mock('@/store/useUserStore', () => ({
  useUserStore: (select: (state: unknown) => unknown) =>
    select({ users: [{ selected: true, userId: 'test-user' }] }),
}));

const sampleDetails = {
  card_number: '4242424242424242',
  card_security_code: '123',
  expiry_date: '12/34',
};

it('discards a reveal that completes after the user leaves the card', async () => {
  const client = new QueryClient({ defaultOptions: { mutations: { gcTime: 0 } } });
  let result!: ReturnType<typeof useCardDetailsReveal>;
  let complete!: (details: typeof sampleDetails) => void;
  const response = new Promise<typeof sampleDetails>(resolve => {
    complete = resolve;
  });
  jest.mocked(revealCardDetailsComplete).mockReturnValueOnce(response);

  const Harness = () => {
    const details = useCardDetailsReveal(CardProvider.WIREX, true);
    useEffect(() => {
      result = details;
    }, [details]);
    return null;
  };

  let renderer: ReturnType<typeof create>;
  await act(async () => {
    renderer = create(
      <QueryClientProvider client={client}>
        <Harness />
      </QueryClientProvider>,
    );
  });

  let pending!: Promise<void>;
  await act(async () => {
    pending = result.revealDetails();
  });
  await act(async () => result.clearCardDetails());
  await act(async () => {
    complete(sampleDetails);
    await pending;
  });

  expect(result.cardDetails).toBeNull();
  expect(
    client
      .getMutationCache()
      .getAll()
      .every(mutation => mutation.state.data === undefined),
  ).toBe(true);

  jest.mocked(revealCardDetailsComplete).mockResolvedValueOnce(sampleDetails);
  await act(async () => result.revealDetails());
  expect(result.cardDetails).toEqual(sampleDetails);

  await act(async () => renderer.unmount());
  client.clear();
});
