import type { OnboardingFeePayment } from '@/hooks/useOnboardingFee';
import type { OnboardingFeeProduct } from '@/lib/types';

/**
 * Where the setup fee and the business pre-order are paid: the user's balance
 * on Base. The reads, the transfer and the confirmation must all name Base,
 * and soUSD must be priced at the Base accountant's rate, which is the rate the
 * server values a Base share at. A Fuse read here is the bug Base fixes: it
 * shows "$0 · not enough" to a user whose whole balance is on Base.
 */

const BASE = 8453;
const FUSE = 122;
const SAFE = '0x2222222222222222222222222222222222222222';
const TREASURY = '0x1111111111111111111111111111111111111111';
const BASE_SOUSD = '0x3c0c8f95D7f4265B2dc5575eBc37a6945c7a7A31';
const BASE_ACCOUNTANT = '0x88a2cB28C1219388dE9f0647067C3Fa97EAe38d1';
const BASE_USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const PRODUCT = 'business_preorder' as OnboardingFeeProduct;
const HASH = `0x${'e'.repeat(64)}`;

interface Read {
  address?: string;
  functionName: string;
  chainId: number;
  query: { enabled: boolean };
}

let mockBaseAddresses: Record<string, string> = {};
const mockReads: Read[] = [];
/** What each balance read returns: 100 soUSD shares, or 100 USDC, unless a case says. */
let mockBalance = 100_000_000n;
/** Each read's `refetch`, one per address so it is stable across renders like wagmi's. */
const mockRefetches: Record<string, jest.Mock> = {};
const refetchOf = (address: string | undefined) => (mockRefetches[String(address)] ??= jest.fn());
const mockConfirm = jest.fn();
const mockSafeAA = jest.fn();
const mockExecute = jest.fn();

jest.mock('@tanstack/react-query', () => ({
  useQuery: () => ({
    data: { feeUsd: 50, satisfied: false, treasuryAddress: TREASURY },
    isLoading: false,
  }),
  useMutation: () => ({ mutateAsync: mockConfirm }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock('wagmi', () => ({
  useReadContract: (read: Read) => {
    mockReads.push(read);
    const refetch = refetchOf(read.address);
    if (!read.query.enabled) return { data: undefined, isLoading: false, refetch };
    if (read.functionName === 'getRate') return { data: 1_094_348n, isLoading: false, refetch };
    return { data: mockBalance, isLoading: false, refetch };
  },
}));
jest.mock('@/hooks/useUser', () => ({
  __esModule: true,
  default: () => ({
    user: { safeAddress: SAFE, suborgId: 'suborg', signWith: 'passkey' },
    safeAA: mockSafeAA,
  }),
}));
jest.mock('@/lib/config', () => ({ ADDRESSES: { base: mockBaseAddresses } }));
jest.mock('@/lib/api', () => ({
  confirmOnboardingFee: jest.fn(),
  fetchOnboardingFeeQuote: jest.fn(),
}));
jest.mock('@/lib/execute', () => ({
  USER_CANCELLED_TRANSACTION: 'cancelled',
  executeTransactions: (...args: unknown[]) => mockExecute(...args),
}));
jest.mock('@/lib/utils', () => ({ withRefreshToken: (fn: () => unknown) => fn() }));
jest.mock('@/lib/abis/Accountant', () => ({ __esModule: true, default: [] }));
jest.mock('@/store/useUserStore', () => ({
  useUserStore: (select: (state: unknown) => unknown) =>
    select({ users: [{ userId: 'user', selected: true }] }),
}));

/** Each case's tree, taken down after it so no timer of its outlives it. */
const unmounts: (() => void)[] = [];
afterEach(() => {
  for (const unmount of unmounts.splice(0)) unmount();
});

/**
 * The hook decides its rail when the module loads, from the build's addresses,
 * so each case loads it afresh against the addresses it is about.
 */
const mount = (base: Record<string, string>) => {
  mockBaseAddresses = base;
  mockReads.length = 0;
  for (const address of Object.keys(mockRefetches)) delete mockRefetches[address];

  let result: OnboardingFeePayment | undefined;
  let retry!: typeof import('@/lib/utils/onboardingFeeRetry');
  let act!: (fn: () => unknown) => Promise<void>;

  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require('react') as typeof import('react');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const renderer = require('react-test-renderer');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { useOnboardingFeePayment } = require('@/hooks/useOnboardingFee');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    retry = require('@/lib/utils/onboardingFeeRetry');
    act = renderer.act;

    const Probe = () => {
      const payment = useOnboardingFeePayment(PRODUCT);
      React.useEffect(() => {
        result = payment;
      });
      return null;
    };
    renderer.act(() => {
      const tree = renderer.create(React.createElement(Probe));
      unmounts.push(() => renderer.act(() => tree.unmount()));
    });
  });

  return { result: () => result!, retry, act };
};

const withSoUsd = {
  vault: BASE_SOUSD,
  accountant: BASE_ACCOUNTANT,
  usdc: BASE_USDC,
};
const withoutSoUsd = {
  vault: '0x0000000000000000000000000000000000000000',
  accountant: '0x0000000000000000000000000000000000000000',
  usdc: BASE_USDC,
};

beforeEach(() => {
  mockBalance = 100_000_000n;
  mockConfirm.mockReset().mockResolvedValue({ satisfied: true });
  mockSafeAA.mockReset().mockResolvedValue({ client: true });
  mockExecute.mockReset().mockResolvedValue({ transactionHash: HASH });
});

it('reads soUSD, its rate and USDC on Base', () => {
  mount(withSoUsd);

  const enabled = mockReads.filter(read => read.query.enabled);
  expect(enabled).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ address: BASE_SOUSD, functionName: 'balanceOf', chainId: BASE }),
      expect.objectContaining({ address: BASE_USDC, functionName: 'balanceOf', chainId: BASE }),
      expect.objectContaining({ address: BASE_ACCOUNTANT, functionName: 'getRate', chainId: BASE }),
    ]),
  );
  expect(enabled.every(read => read.chainId === BASE)).toBe(true);
});

it('offers Base soUSD first, at the Base rate, then Base USDC', () => {
  const { result } = mount(withSoUsd);

  expect(result().assets).toEqual([
    expect.objectContaining({ tokenAddress: BASE_SOUSD, symbol: 'soUSD', usdPerToken: 1.094348 }),
    expect.objectContaining({ tokenAddress: BASE_USDC, symbol: 'USDC', usdPerToken: 1 }),
  ]);
  expect(result().payment?.asset.tokenAddress).toBe(BASE_SOUSD);
  expect(result().insufficientFunds).toBe(false);
});

it('pays and confirms on Base', async () => {
  const { result, retry, act } = mount(withSoUsd);

  let paid = false;
  await act(async () => {
    paid = await result().pay();
  });

  expect(paid).toBe(true);
  expect(mockSafeAA).toHaveBeenCalledWith(
    expect.objectContaining({ id: BASE }),
    'suborg',
    'passkey',
  );
  expect(mockExecute).toHaveBeenCalledWith(
    { client: true },
    [expect.objectContaining({ to: BASE_SOUSD, value: 0n })],
    expect.any(String),
    expect.objectContaining({ id: BASE }),
  );
  expect(mockConfirm).toHaveBeenCalledWith({
    product: PRODUCT,
    transactionHash: HASH,
    chainId: BASE,
  });
  // Settled, so nothing is left to re-confirm.
  expect(retry.getPendingPayment(SAFE, PRODUCT)).toBeUndefined();
});

it('pays in Base USDC where the build has no Base soUSD', () => {
  const { result } = mount(withoutSoUsd);

  expect(mockReads.filter(read => read.query.enabled).map(read => read.address)).toEqual([
    BASE_USDC,
  ]);
  expect(result().assets).toEqual([
    expect.objectContaining({ tokenAddress: BASE_USDC, symbol: 'USDC' }),
  ]);
  expect(result().payment?.asset.tokenAddress).toBe(BASE_USDC);
});

it('confirms a payment sent on Fuse before the move on Fuse, without paying again', async () => {
  const { result, retry, act } = mount(withSoUsd);
  retry.setPendingPayment(SAFE, PRODUCT, { transactionHash: HASH, chainId: FUSE });

  await act(async () => {
    await result().pay();
  });

  expect(mockExecute).not.toHaveBeenCalled();
  expect(mockConfirm).toHaveBeenCalledWith({
    product: PRODUCT,
    transactionHash: HASH,
    chainId: FUSE,
  });
});

/**
 * Short of the fee, the Pay screen sends the user to add funds and waits on the
 * same screen, so the balances have to be read again for what arrives to count.
 */
describe('while no balance covers the fee', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('reads the Base balances again every 15 seconds', async () => {
    mockBalance = 10_000_000n; // 10 soUSD ($10.94) and 10 USDC: neither pays $50.
    const { result, act } = mount(withSoUsd);
    expect(result().insufficientFunds).toBe(true);
    expect(refetchOf(BASE_USDC)).not.toHaveBeenCalled();

    await act(() => jest.advanceTimersByTime(15_000));
    expect(refetchOf(BASE_USDC)).toHaveBeenCalledTimes(1);
    expect(refetchOf(BASE_SOUSD)).toHaveBeenCalledTimes(1);

    await act(() => jest.advanceTimersByTime(15_000));
    expect(refetchOf(BASE_USDC)).toHaveBeenCalledTimes(2);
    // The rate is not a balance: nothing the user adds changes it.
    expect(refetchOf(BASE_ACCOUNTANT)).not.toHaveBeenCalled();
  });

  it('never refetches the soUSD read a build without Base soUSD leaves disabled', async () => {
    mockBalance = 10_000_000n;
    const { act } = mount(withoutSoUsd);

    await act(() => jest.advanceTimersByTime(15_000));
    expect(refetchOf(BASE_USDC)).toHaveBeenCalledTimes(1);
    // A refetch ignores `enabled`, so calling it would read a vault that is not there.
    expect(refetchOf(undefined)).not.toHaveBeenCalled();
  });

  it('does not poll a balance that already covers the fee', async () => {
    const { result, act } = mount(withSoUsd);
    expect(result().insufficientFunds).toBe(false);

    await act(() => jest.advanceTimersByTime(60_000));
    expect(refetchOf(BASE_USDC)).not.toHaveBeenCalled();
    expect(refetchOf(BASE_SOUSD)).not.toHaveBeenCalled();
  });
});
