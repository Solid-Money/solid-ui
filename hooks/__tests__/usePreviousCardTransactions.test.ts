import {
  previousCardTransactionsQueryKey,
  usePreviousCardTransactions,
} from '@/hooks/usePreviousCardTransactions';
import { getPreviousCardTransactions } from '@/lib/api';

/**
 * tc02 (Nov 2026) lost sight of their whole USD history the moment they moved
 * from a Rain card to Wirex: the card feed follows the current card. The
 * replaced card's history is paged from its own endpoint.
 */
let options: any;
jest.mock('@tanstack/react-query', () => ({
  useInfiniteQuery: (value: unknown) => {
    options = value;
    return { data: undefined };
  },
}));
jest.mock('@/lib/api', () => ({
  getPreviousCardTransactions: jest.fn().mockResolvedValue({ data: [] }),
}));

const page = (n: number, totalPages: number) => ({
  page: n,
  total_pages: totalPages,
  count: 0,
  total_count: 0,
  page_size: 100,
  data: [],
  card: null,
});

it('pages through the replaced card, 100 at a time, from the first page', async () => {
  usePreviousCardTransactions();

  expect(options.queryKey).toEqual(previousCardTransactionsQueryKey);
  expect(options.initialPageParam).toBe(1);
  expect(options.getNextPageParam(page(1, 3))).toBe(2);
  expect(options.getNextPageParam(page(3, 3))).toBeUndefined();
  expect(options.getNextPageParam(page(1, 0))).toBeUndefined();

  await options.queryFn({ pageParam: 2 });
  expect(getPreviousCardTransactions).toHaveBeenCalledWith(2);
});

it('can stay off for someone who never replaced a card', () => {
  usePreviousCardTransactions({ enabled: false });

  expect(options.enabled).toBe(false);
});
