import { useQuery } from '@tanstack/react-query';
import { secondsToMilliseconds } from 'date-fns';

import { getInfoClientStocks } from '@/graphql/clients';
import {
  GET_STOCK_VAULT_DEPOSITS_QUERY,
  GET_STOCK_VAULT_WITHDRAWS_QUERY,
  STOCK_VAULT_TRANSACTIONS_PAGE_SIZE,
  type StockVaultTransactions,
} from '@/graphql/queries/stockVaults';

type StocksClient = NonNullable<ReturnType<typeof getInfoClientStocks>>;

/** Every row of one collection, a page at a time until a page comes back short. */
const fetchAllPages = async <T extends { id: string }>(
  fetchPage: (after: string) => Promise<T[]>,
): Promise<T[]> => {
  const rows: T[] = [];
  let after = '';
  for (;;) {
    const page = await fetchPage(after);
    rows.push(...page);
    if (page.length < STOCK_VAULT_TRANSACTIONS_PAGE_SIZE) return rows;
    after = page[page.length - 1].id;
  }
};

const pageVariables = (address: string, after: string) => ({
  address,
  first: STOCK_VAULT_TRANSACTIONS_PAGE_SIZE,
  after,
});

/**
 * Every stock vault deposit and withdraw request of `safeAddress`, from the stocks
 * subgraph, each collection read to its end (The Graph answers 100 rows a request
 * otherwise). Undefined when this build has no stocks subgraph.
 */
export const fetchStockVaultTransactions = async (
  safeAddress: string,
): Promise<StockVaultTransactions | undefined> => {
  const client: StocksClient | null = getInfoClientStocks();
  if (!client) return undefined;
  const address = safeAddress.toLowerCase();
  // React Query owns the freshness window, as for the other vaults' subgraphs.
  const [deposits, withdraws] = await Promise.all([
    fetchAllPages(async after => {
      const { data } = await client.query({
        query: GET_STOCK_VAULT_DEPOSITS_QUERY,
        variables: pageVariables(address, after),
        fetchPolicy: 'network-only',
      });
      return data?.deposits ?? [];
    }),
    fetchAllPages(async after => {
      const { data } = await client.query({
        query: GET_STOCK_VAULT_WITHDRAWS_QUERY,
        variables: pageVariables(address, after),
        fetchPolicy: 'network-only',
      });
      return data?.withdraws ?? [];
    }),
  ]);
  return { deposits, withdraws };
};

/**
 * {@link fetchStockVaultTransactions} as a query: under `user-transactions`, so it is
 * refreshed and kept with the other vaults' subgraph reads. Disabled without a
 * stocks subgraph, and without an address to ask about.
 */
export const useStockVaultTransactions = (safeAddress: string | undefined) =>
  useQuery({
    queryKey: ['user-transactions', safeAddress?.toLowerCase(), 'stocks'],
    queryFn: () => fetchStockVaultTransactions(safeAddress!),
    enabled: !!safeAddress && !!getInfoClientStocks(),
    staleTime: secondsToMilliseconds(30),
    gcTime: secondsToMilliseconds(300),
    refetchInterval: secondsToMilliseconds(30),
  });
