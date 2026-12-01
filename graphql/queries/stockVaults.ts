import { gql, type TypedDocumentNode } from '@apollo/client';

import type { GetUserTransactionsQuery } from '@/graphql/generated/user-info';

/**
 * The stock vaults' subgraph (`EXPO_PUBLIC_INFO_GRAPH_STOCKS`) indexes all eight
 * vaults in one, with the soEUR subgraph's entities and fields plus `vault` on every
 * row: a relation to the `Vault` entity, whose id is the BoringVault's address
 * (`Bytes`, lowercase hex). It has no `bridges`, so GET_USER_TRANSACTIONS_QUERY
 * cannot be sent to it as it is. A query that filters by vault does it like the
 * user filter, `vault_: { id: $vault }` with `$vault: Bytes!`.
 *
 * Typed by hand rather than by codegen, which reads the USD subgraph's schema: the
 * fields are the generated ones, plus `vault`.
 */

type UserTransactions = Omit<GetUserTransactionsQuery, '__typename' | 'bridges'>;

/** A row's vault: its id is the BoringVault's address, lowercase. */
type StockVaultRef = { vault: { id: string } };

export type StockVaultDeposit = UserTransactions['deposits'][number] & StockVaultRef;

export type StockVaultWithdraw = UserTransactions['withdraws'][number] & StockVaultRef;

/** Whether a stocks subgraph row belongs to the vault at `vaultAddress`. */
export const isStockVaultRow = (row: Partial<StockVaultRef>, vaultAddress: string) =>
  row.vault?.id?.toLowerCase() === vaultAddress.toLowerCase();

export type StockVaultTransactions = {
  deposits: StockVaultDeposit[];
  withdraws: StockVaultWithdraw[];
};

/** Rows per page: The Graph's most per collection, which answers 100 when `first` is unset. */
export const STOCK_VAULT_TRANSACTIONS_PAGE_SIZE = 1000;

/** A page's rows carry their entity id, the cursor for the next page. */
type Paged<T> = T & { id: string };

/**
 * One page of `address`'s deposits across the eight stock vaults, in id order after
 * `after` (`""` for the first page). Paged on `id_gt`, as `skip` stops at 5000.
 */
export const GET_STOCK_VAULT_DEPOSITS_QUERY: TypedDocumentNode<
  { deposits: Paged<StockVaultDeposit>[] },
  { address: string; first: number; after: string }
> = gql`
  query GetStockVaultDeposits($address: Bytes!, $first: Int!, $after: String!) {
    deposits(
      where: { receiver: $address, id_gt: $after }
      orderBy: id
      orderDirection: asc
      first: $first
    ) {
      id
      vault {
        id
      }
      depositor
      receiver
      depositAmount
      depositTimestamp
      isBridged
      shareAmount
      transactionHash
    }
  }
`;

/** One page of `address`'s withdraw requests across the eight stock vaults; as above. */
export const GET_STOCK_VAULT_WITHDRAWS_QUERY: TypedDocumentNode<
  { withdraws: Paged<StockVaultWithdraw>[] },
  { address: string; first: number; after: string }
> = gql`
  query GetStockVaultWithdraws($address: Bytes!, $first: Int!, $after: String!) {
    withdraws(
      where: { user_: { id: $address }, id_gt: $after }
      orderBy: id
      orderDirection: asc
      first: $first
    ) {
      id
      vault {
        id
      }
      requestId
      amountOfAssets
      amountOfShares
      creationTime
      requestTimestamp
      requestStatus
      requestTxHash
      solveTxHash
    }
  }
`;
