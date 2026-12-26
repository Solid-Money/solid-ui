import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { RecipientSafetyState, useRecipientSafety } from '@/hooks/useRecipientSafety';
import { fetchAddressBook, fetchKnownAddresses, fetchPaidRecipients } from '@/lib/api';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

jest.mock('@/lib/api', () => ({
  fetchAddressBook: jest.fn(),
  fetchKnownAddresses: jest.fn(),
  fetchPaidRecipients: jest.fn(),
}));
jest.mock('@/lib/utils', () => ({
  withRefreshToken: (call: () => Promise<unknown>) => call(),
}));
let mockConfig: Record<string, unknown> | undefined;
jest.mock('@/hooks/useAddressPoisoningConfig', () => {
  const { parseAddressPoisoningConfig } = jest.requireActual('@/lib/addressPoisoning');
  let lastInput: unknown = Symbol('none');
  let lastConfig: unknown;
  return {
    useAddressPoisoningConfig: () => {
      if (mockConfig !== lastInput) {
        lastInput = mockConfig;
        lastConfig = parseAddressPoisoningConfig(mockConfig);
      }
      return lastConfig;
    },
  };
});

/**
 * The review screens hold Send on this hook. Until the user's contacts and own
 * wallets have loaded, a lookalike of a contact is not recognised as one, so a
 * new recipient waits for them; when they cannot load, the user confirms the
 * full address instead of the check passing silently.
 */

const CONTACT = `0x123${'a'.repeat(33)}5678`;
const LOOKALIKE = `0x123${'b'.repeat(33)}5678`;
const STRANGER = `0x${'9'.repeat(40)}`;

const mockAddressBook = fetchAddressBook as jest.MockedFunction<typeof fetchAddressBook>;
const mockKnown = fetchKnownAddresses as jest.MockedFunction<typeof fetchKnownAddresses>;
const mockPaid = fetchPaidRecipients as jest.MockedFunction<typeof fetchPaidRecipients>;

/** Resolvable from the test, to hold a query pending. `unmount` resolves any left. */
const held: ((value: any) => void)[] = [];
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(r => {
    resolve = r;
  });
  held.push(resolve);
  return { promise, resolve };
}
const pending = () => deferred<any>().promise;

/** React Query hands results to observers on a timer tick, not a microtask. */
const settle = () =>
  act(async () => {
    await new Promise(resolve => setTimeout(resolve, 0));
  });

const mount = async (address: string) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const answers: RecipientSafetyState[] = [];
  const Probe = () => {
    answers.push(useRecipientSafety(address, []));
    return null;
  };
  let root: any;
  await act(async () => {
    root = create(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>,
    );
  });
  await settle();
  return {
    latest: () => answers[answers.length - 1],
    unmount: async () => {
      // A fetch that ends after the client is cleared starts a garbage-collection timer
      // (the hook's own gcTime) that keeps Jest from exiting: end them all first.
      held.splice(0).forEach(resolve => resolve([]));
      await settle();
      await act(async () => root.unmount());
      client.clear();
    },
  };
};

beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  jest.clearAllMocks();
  mockConfig = undefined;
  mockKnown.mockResolvedValue([]);
  mockPaid.mockResolvedValue([]);
});

describe('the recipient check the review screens wait on', () => {
  it('holds a new recipient until the contacts load, then asks to confirm a lookalike', async () => {
    const book = deferred<any>();
    mockAddressBook.mockReturnValue(book.promise);
    const hook = await mount(LOOKALIKE);

    expect(hook.latest()).toMatchObject({ isChecking: true, requiresConfirmation: false });
    expect(hook.latest().canSaveContact).toBe(false);

    await act(async () => {
      book.resolve([{ walletAddress: CONTACT, name: 'Dana' }]);
    });
    await settle();

    expect(hook.latest()).toMatchObject({
      isChecking: false,
      isUnchecked: false,
      imitates: CONTACT.toLowerCase(),
      imitatesName: 'Dana',
      requiresConfirmation: true,
      canSaveContact: false,
    });
    await hook.unmount();
  });

  it('waits for the own-wallet list too', async () => {
    mockAddressBook.mockResolvedValue([]);
    const known = deferred<any>();
    mockKnown.mockReturnValue(known.promise);
    const hook = await mount(STRANGER);

    expect(hook.latest().isChecking).toBe(true);
    await act(async () => {
      known.resolve([]);
    });
    await settle();
    expect(hook.latest()).toMatchObject({
      isChecking: false,
      requiresConfirmation: false,
      showNewRecipientNote: true,
      canSaveContact: true,
    });
    await hook.unmount();
  });

  it('does not hold a recipient the user already pays', async () => {
    mockAddressBook.mockResolvedValue([{ walletAddress: CONTACT, name: 'Dana' }] as any);
    mockKnown.mockReturnValue(pending());
    const hook = await mount(CONTACT);

    expect(hook.latest()).toMatchObject({ isKnown: true, isChecking: false });
    await hook.unmount();
  });

  it('catches a lookalike of someone paid on a page the app has not loaded', async () => {
    // The screen's activity rows hold only the first page; the server lists
    // every recipient its own check counts.
    mockAddressBook.mockResolvedValue([]);
    mockPaid.mockResolvedValue([CONTACT.toLowerCase()]);
    const hook = await mount(LOOKALIKE);

    expect(hook.latest()).toMatchObject({
      isChecking: false,
      isUnchecked: false,
      imitates: CONTACT.toLowerCase(),
      requiresConfirmation: true,
      canSaveContact: false,
    });
    await hook.unmount();
  });

  it('waits for the paid recipients, and asks to confirm the full address when they cannot load', async () => {
    mockAddressBook.mockResolvedValue([]);
    const paid = deferred<any>();
    mockPaid.mockReturnValueOnce(paid.promise);
    const hook = await mount(STRANGER);

    expect(hook.latest()).toMatchObject({ isChecking: true, canSaveContact: false });
    await act(async () => {
      paid.resolve(Promise.reject(new Error('offline')));
    });
    await settle();
    expect(hook.latest()).toMatchObject({
      isChecking: false,
      isUnchecked: true,
      requiresConfirmation: true,
      showNewRecipientNote: false,
      canSaveContact: false,
    });

    mockPaid.mockResolvedValue([]);
    await act(async () => {
      hook.latest().retry();
    });
    await settle();
    expect(mockPaid).toHaveBeenCalledTimes(2);
    expect(hook.latest()).toMatchObject({
      isUnchecked: false,
      requiresConfirmation: false,
      showNewRecipientNote: true,
      canSaveContact: true,
    });
    await hook.unmount();
  });

  it('does not hold anyone when the dashboard turns the warning off', async () => {
    mockConfig = { appLookalikeWarning: false };
    mockAddressBook.mockReturnValue(pending());
    const hook = await mount(LOOKALIKE);

    expect(hook.latest()).toMatchObject({ isChecking: false, requiresConfirmation: false });
    await hook.unmount();
  });

  it('asks to confirm the full address when the contacts cannot load, and checks again on retry', async () => {
    mockAddressBook.mockRejectedValueOnce(new Error('offline'));
    const hook = await mount(LOOKALIKE);

    expect(hook.latest()).toMatchObject({
      isChecking: false,
      isUnchecked: true,
      requiresConfirmation: true,
      showNewRecipientNote: false,
      canSaveContact: false,
    });

    mockAddressBook.mockResolvedValue([{ walletAddress: CONTACT, name: 'Dana' }] as any);
    await act(async () => {
      hook.latest().retry();
    });
    await settle();

    expect(mockAddressBook).toHaveBeenCalledTimes(2);
    expect(hook.latest()).toMatchObject({
      isUnchecked: false,
      imitates: CONTACT.toLowerCase(),
      requiresConfirmation: true,
    });
    await hook.unmount();
  });

  it('shows the failure without a box when the dashboard does not require confirming', async () => {
    mockConfig = { appLookalikeRequiresConfirmation: false };
    mockAddressBook.mockRejectedValueOnce(new Error('offline'));
    const hook = await mount(STRANGER);

    expect(hook.latest()).toMatchObject({ isUnchecked: true, requiresConfirmation: false });
    await hook.unmount();
  });
});
