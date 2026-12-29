import React, { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useCardDetailsReveal } from '@/hooks/useCardDetailsReveal';
import { revealCardDetailsComplete } from '@/lib/api';
import { CardProvider } from '@/lib/types';

import type { CardDetailsReveal, WirexSdkRevealGrant } from '@/lib/wirexRevealSdk.types';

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
  let complete!: (reveal: CardDetailsReveal) => void;
  const response = new Promise<CardDetailsReveal>(resolve => {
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
    complete({ kind: 'values', details: sampleDetails });
    await pending;
  });

  expect(result.cardDetails).toBeNull();
  expect(
    client
      .getMutationCache()
      .getAll()
      .every(mutation => mutation.state.data === undefined),
  ).toBe(true);

  jest
    .mocked(revealCardDetailsComplete)
    .mockResolvedValueOnce({ kind: 'values', details: sampleDetails });
  await act(async () => result.revealDetails());
  expect(result.cardDetails).toEqual(sampleDetails);
  expect(result.sdkGrant).toBeNull();

  await act(async () => renderer.unmount());
  client.clear();
});

it('holds an SDK grant instead of values, and drops it when the card is hidden', async () => {
  const client = new QueryClient({ defaultOptions: { mutations: { gcTime: 0 } } });
  let result!: ReturnType<typeof useCardDetailsReveal>;
  const grant = { actionToken: 'action-token' } as unknown as WirexSdkRevealGrant;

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

  jest
    .mocked(revealCardDetailsComplete)
    .mockResolvedValueOnce({ kind: 'values', details: sampleDetails });
  await act(async () => result.revealDetails());
  jest.mocked(revealCardDetailsComplete).mockResolvedValueOnce({ kind: 'sdk', grant });
  await act(async () => result.revealDetails());

  // The SDK draws the values: none are left in the app from the earlier reveal.
  expect(result.sdkGrant).toBe(grant);
  expect(result.cardDetails).toBeNull();

  await act(async () => result.clearCardDetails());
  expect(result.sdkGrant).toBeNull();

  await act(async () => renderer.unmount());
  client.clear();
});

it('drops an SDK grant that arrives after the card is hidden, even where late values are kept', async () => {
  const client = new QueryClient({ defaultOptions: { mutations: { gcTime: 0 } } });
  let result!: ReturnType<typeof useCardDetailsReveal>;
  const grant = { actionToken: 'action-token' } as unknown as WirexSdkRevealGrant;
  let complete!: (reveal: CardDetailsReveal) => void;
  jest.mocked(revealCardDetailsComplete).mockReturnValueOnce(
    new Promise<CardDetailsReveal>(resolve => {
      complete = resolve;
    }),
  );

  const Harness = () => {
    // Without `discardStaleReveal`, as the older card pane runs it.
    const details = useCardDetailsReveal(CardProvider.WIREX);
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
    complete({ kind: 'sdk', grant });
    await pending;
  });

  // The SDK would otherwise start drawing on the hidden card.
  expect(result.sdkGrant).toBeNull();
  expect(result.cardDetails).toBeNull();

  await act(async () => renderer.unmount());
  client.clear();
});
