import axios from 'axios';

export interface LayerzeroTransactionResponse {
  data: {
    status: {
      name: string;
      message: string;
    };
    destination?: {
      tx?: {
        txHash: string;
      };
    };
  }[];
}

export const getLayerZeroTransaction = async (
  txHash: string,
): Promise<LayerzeroTransactionResponse> => {
  const response = await axios.get<LayerzeroTransactionResponse>(
    `https://scan.layerzero-api.com/v1/messages/tx/${txHash}`,
  );
  return response.data;
};

export const waitForLayerzeroTransaction = async (
  txHash: string,
  maxRetries = 3,
  maxPolls = 30,
): Promise<LayerzeroTransactionResponse> => {
  return new Promise((resolve, reject) => {
    const pollInterval = 20000; // 20 seconds in milliseconds
    let totalPolls = 0;

    const poll = async (retryCount = 0): Promise<void> => {
      totalPolls++;
      if (totalPolls > maxPolls) {
        reject(new Error('Bridge timeout: transaction took too long to confirm'));
        return;
      }

      try {
        const data = await getLayerZeroTransaction(txHash);

        // Check if any transaction has DELIVERED status
        const isDelivered = data.data?.some(
          transaction => transaction.status?.name === 'DELIVERED',
        );

        const inFlight = data.data?.some(
          transaction =>
            transaction.status?.name === 'INFLIGHT' || transaction.status?.name === 'CONFIRMING',
        );

        // Treat empty data (not yet indexed) as in-flight
        const notYetIndexed = !data.data || data.data.length === 0;

        if (inFlight || notYetIndexed) {
          setTimeout(() => {
            void poll(retryCount);
          }, pollInterval);
        } else if (isDelivered) {
          resolve(data);
        } else {
          reject(new Error('Transaction Error'));
        }
      } catch (error) {
        if (retryCount < maxRetries) {
          setTimeout(() => {
            void poll(retryCount + 1);
          }, pollInterval);
        } else {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      }
    };

    // Start polling
    setTimeout(() => {
      void poll();
    }, pollInterval);
  });
};

/**
 * Where a source transaction's LayerZero messages stand, from LayerZero Scan's answer for it:
 * `delivered` once every message is, `failed` when one failed or is blocked, and `pending` while
 * any is in flight or the transaction isn't indexed yet. Every message, not any: one transaction
 * can carry several (a Fuse-to-Base migration bridges each vault), so a row is never called done
 * while one of them is still on its way.
 */
export const layerzeroDeliveryStatus = (
  response: Pick<LayerzeroTransactionResponse, 'data'> | null | undefined,
): 'delivered' | 'failed' | 'pending' => {
  const messages = response?.data ?? [];
  if (messages.some(message => ['FAILED', 'BLOCKED'].includes(message.status?.name))) {
    return 'failed';
  }
  if (messages.length > 0 && messages.every(message => message.status?.name === 'DELIVERED')) {
    return 'delivered';
  }
  return 'pending';
};
