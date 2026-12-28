import Toast from 'react-native-toast-message';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Address, type Chain, encodeFunctionData } from 'viem';
import { base } from 'viem/chains';

import { fundingShortfall, paysByCard } from '@/components/AiApi/aiApiPage';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import useUser from '@/hooks/useUser';
import { Safe_ABI } from '@/lib/abis/Safe';
import { SolidUsageBillingModule_ABI } from '@/lib/abis/SolidUsageBillingModule';
import { campaignForAiKey } from '@/lib/aiApiAttribution';
import { openCreditsCheckout, type PendingCreditsPurchase } from '@/lib/aiApiCredits';
import { track } from '@/lib/analytics';
import {
  confirmAiApiBilling,
  createAiApiCreditsCheckout,
  createAiApiKey,
  deleteAiApiKey,
  fetchAiApiFirstRequest,
  fetchAiApiOverview,
  retryAiApiBilling,
  setAiApiPaymentMethod,
  updateAiApiKey,
} from '@/lib/api/ai-api';
import { showErrorToast } from '@/lib/errors';
import { executeTransactions, USER_CANCELLED_TRANSACTION } from '@/lib/execute';
import { pushApiKeyCreated, pushApiKeyFirstRequest } from '@/lib/gtm';
import { withRefreshToken } from '@/lib/utils';
import { publicClient } from '@/lib/wagmi';
import { useUserStore } from '@/store/useUserStore';

import type {
  AiApiBilling,
  AiApiCreditsRequired,
  AiApiMandateRequired,
  AiApiOverview,
  AiApiPaymentMethod,
  CreateAiApiKeyResponse,
} from '@/lib/types/ai-api';

/** The mandate is in micro-USD: dollars with 6 decimals, whichever token pays. */
const BILLING_DECIMALS = 6n;

/**
 * The chains the AI API's billing module can be on, by id. Base today. A chain
 * the app does not know is refused rather than defaulted: signing a mandate on
 * the wrong chain would enable a module nobody bills through.
 */
const BILLING_CHAINS: Record<number, Chain> = { [base.id]: base };

export const aiApiQueryKey = (userId?: string) => ['ai-api', userId] as const;

/** The account the app is signed in as right now. */
const selectedUser = () => useUserStore.getState().users.find(user => user.selected);
const selectedUserId = () => selectedUser()?.userId;

/**
 * `send`, for the account selected now and only while it stays selected:
 * `withRefreshToken` can wait on a token refresh or retry after a 401, and
 * each send carries whoever is signed in by the time it goes.
 */
const asSelectedAccount = <T>(send: () => Promise<T>) => {
  const owner = selectedUserId();
  return (): Promise<T> =>
    owner && selectedUserId() === owner
      ? send()
      : Promise.reject(new Error('Your account changed. Please try again.'));
};

/**
 * How often the dashboard asks again while its agents wait for money, so the
 * banner moves on by itself once a deposit or a swap lands. The backend holds a
 * Wallet's balance for about as long, so asking more often reads the same one.
 */
const AI_API_FUNDS_POLL_MS = 30 * 1000;

/** While a card payment made moments ago has not reached the credit balance yet. */
const AI_API_CREDITS_POLL_MS = 3 * 1000;

/** Whether the agents are stopped for want of money in the Wallet, or of credits. */
export const isAiApiWaitingForFunds = (overview: AiApiOverview | undefined): boolean => {
  if (!overview) return false;
  const { account, billing } = overview;
  if (paysByCard(billing)) return (billing.credits?.shortfallUsd ?? 0) > 0;
  return billing.walletShort || (!!account?.paused && account.pausedReason === 'wallet_empty');
};

/** The AI API dashboard: keys, this month's spend and cashback, billing state. */
export const useAiApiOverview = ({
  enabled = true,
  waitingForDeposit = false,
  waitingForCredits = false,
}: {
  enabled?: boolean;
  waitingForDeposit?: boolean;
  /** Just back from paying: ask often. `slow` once that has taken too long. */
  waitingForCredits?: boolean | 'slow';
} = {}) => {
  const userId = useUserStore(state => state.users.find(user => user.selected)?.userId);
  return useQuery<AiApiOverview>({
    queryKey: aiApiQueryKey(userId),
    queryFn: async () => {
      const overview = await withRefreshToken(asSelectedAccount(() => fetchAiApiOverview()));
      if (userId && userId === selectedUserId()) {
        // The owner may have closed the key dialog before using the API.
        for (const key of overview.keys) {
          if (key.firstUsedAt) pushApiKeyFirstRequest(key.id);
        }
      }
      return overview;
    },
    enabled: enabled && !!userId,
    staleTime: 30 * 1000,
    refetchInterval: query => {
      if (waitingForCredits === true) return AI_API_CREDITS_POLL_MS;
      return waitingForCredits === 'slow' ||
        isAiApiWaitingForFunds(query.state.data) ||
        (waitingForDeposit &&
          query.state.data &&
          (fundingShortfall(query.state.data.billing, query.state.data.walletMinimumUsd) ?? 1) > 0)
        ? AI_API_FUNDS_POLL_MS
        : false;
    },
  });
};

/** Only poll the newly issued key. A dashboard refresh would also read the chain. */
export const useAiApiFirstRequest = (keyId: string | null, owner: string | null) => {
  const userId = useUserStore(state => state.users.find(user => user.selected)?.userId);
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ['ai-api-first-request', userId, keyId],
    enabled: !!keyId && !!owner && owner === userId,
    queryFn: async () => {
      if (!keyId || owner !== selectedUserId()) throw new Error('Your account changed.');
      const result = await withRefreshToken(asSelectedAccount(() => fetchAiApiFirstRequest(keyId)));
      if (result.firstRequest && owner === selectedUserId()) {
        pushApiKeyFirstRequest(keyId);
        void queryClient.invalidateQueries({ queryKey: aiApiQueryKey(userId) });
      }
      return result;
    },
    refetchInterval: query =>
      query.state.data?.firstRequest ? false : query.state.status === 'error' ? 30000 : 5000,
    retry: false,
    gcTime: 0,
  });
};

const useInvalidateAiApi = () => {
  const queryClient = useQueryClient();
  const userId = useUserStore(state => state.users.find(user => user.selected)?.userId);
  return () => queryClient.invalidateQueries({ queryKey: aiApiQueryKey(userId) });
};

/** The body of a 409 from the API that carries `code`: something has to happen first. */
const readConflict = async <T extends { code: string }>(
  error: unknown,
  code: T['code'],
): Promise<T | null> => {
  if (!(error instanceof Response) || error.status !== 409) return null;
  try {
    const body = (await error.clone().json()) as Partial<T>;
    return body?.code === code ? (body as T) : null;
  } catch {
    return null;
  }
};

/** A 409 that says the Wallet mandate has to be signed first. */
const readMandateRequired = (error: unknown) =>
  readConflict<AiApiMandateRequired>(error, 'mandate_required');

/**
 * Let Solid charge the Wallet for AI API usage, up to a daily amount.
 *
 * One user operation, like a tier membership: enable the AI API's billing
 * module on the Safe, then write the mandate. Batching them means a Safe can
 * never end up with the module enabled and nothing bounding it.
 *
 * The mandate is exactly what the keys could spend in a day — every key's
 * monthly limit together, since one key can spend its whole limit at once. A
 * cap with headroom would survive a raise without asking, and asking is the
 * point: more spending power is a new agreement the user should sign.
 *
 * @returns false when the user dismissed the passkey prompt.
 */
export const useAllowAiApiCharges = () => {
  const { user, safeAA } = useUser();
  const invalidate = useInvalidateAiApi();

  const mutation = useMutation({
    mutationFn: async ({
      requiredMandateUsd,
      moduleAddress,
      periodSeconds,
      chainId,
    }: {
      requiredMandateUsd: number;
      moduleAddress: string;
      periodSeconds: number;
      chainId: number;
    }) => {
      if (!user?.suborgId || !user?.signWith || !user?.safeAddress) {
        throw new Error('Your wallet is still setting up. Please try again shortly.');
      }
      const chain = BILLING_CHAINS[chainId];
      if (!chain) throw new Error('This app version can’t set up AI API billing. Please update.');

      const mandate = BigInt(Math.ceil(requiredMandateUsd)) * 10n ** BILLING_DECIMALS;
      if (mandate <= 0n) throw new Error('Nothing to allow yet.');

      // Asked of the Safe itself, never the API, whose answer can be behind
      // the chain either way. Enabling a module twice reverts the whole batch
      // (GS102), and skipping it signs a mandate no charge can use, so an
      // unread Safe stops here rather than guess.
      //
      // A Wallet used only on other chains so far has no Safe on this one yet,
      // and asking it anything fails. The batch below deploys it (the smart
      // account adds the factory call), and a Safe that doesn't exist has no
      // modules, so the answer is "not enabled".
      const client = publicClient(chain.id);
      const alreadyEnabled = await client
        .getCode({ address: user.safeAddress as Address })
        .then(code =>
          !code || code === '0x'
            ? false
            : client.readContract({
                address: user.safeAddress as Address,
                abi: Safe_ABI,
                functionName: 'isModuleEnabled',
                args: [moduleAddress as Address],
              }),
        )
        .catch(() => {
          throw new Error('Couldn’t check your wallet. Please try again.');
        });

      // Only for the account it started as: the app can sign out or change
      // account while the Safe is read, and its signer is this account's.
      if (selectedUserId() !== user.userId) {
        throw new Error('Your account changed. Please try again.');
      }

      const smartAccountClient = await safeAA(chain, user.suborgId, user.signWith);
      const result = await executeTransactions(
        smartAccountClient,
        [
          ...(alreadyEnabled
            ? []
            : [
                {
                  to: user.safeAddress as Address,
                  data: encodeFunctionData({
                    abi: Safe_ABI,
                    functionName: 'enableModule',
                    args: [moduleAddress as Address],
                  }),
                  value: 0n,
                },
              ]),
          {
            to: moduleAddress as Address,
            data: encodeFunctionData({
              abi: SolidUsageBillingModule_ABI,
              functionName: 'subscribe',
              args: [mandate, BigInt(periodSeconds)],
            }),
            value: 0n,
          },
        ],
        'Failed to allow AI API charges',
        chain,
      );

      if (result === USER_CANCELLED_TRANSACTION) {
        track(TRACKING_EVENTS.AI_API_MANDATE_CANCELLED, {
          required_mandate_usd: requiredMandateUsd,
        });
        return false;
      }

      // Told afterwards, not before: the backend reads the mandate back from
      // the chain, and a paused account has its waiting charge tried at once.
      // Never under another account's session, checked as each send goes (a
      // token refresh can come first): the mandate is on this account's Safe
      // either way, and its next visit reads it from the chain.
      const confirmed = await withRefreshToken(() =>
        selectedUserId() === user.userId
          ? confirmAiApiBilling({ transactionHash: result.transactionHash })
          : Promise.resolve(null),
      );
      if (!confirmed) return false;
      track(TRACKING_EVENTS.AI_API_MANDATE_SIGNED, {
        required_mandate_usd: requiredMandateUsd,
        transaction_hash: result.transactionHash,
      });
      return true;
    },
    // No error UI of its own: it runs inside key creation and limit changes,
    // whose own error handling reports it, and a second toast for the same
    // failure would only be noise. Direct callers show theirs. Refreshed
    // either way: a signed mandate whose confirmation failed is still signed.
    onSettled: () => invalidate(),
  });

  return { allow: mutation.mutateAsync, isAllowing: mutation.isPending };
};

/**
 * Create a key. When the Wallet mandate does not cover it yet, the API says so
 * and the user is asked to sign first; the key is created once they have.
 *
 * @returns the new key with its secret, or null when the user dismissed the
 * passkey prompt.
 */
export const useCreateAiApiKey = () => {
  const invalidate = useInvalidateAiApi();
  const { allow, isAllowing } = useAllowAiApiCharges();

  const mutation = useMutation({
    gcTime: 0,
    mutationFn: async (input: {
      name: string;
      monthlyLimitUsd: number;
    }): Promise<CreateAiApiKeyResponse | null> => {
      const source = campaignForAiKey(selectedUserId());
      const create = asSelectedAccount(() => createAiApiKey({ ...input, ...source }));

      try {
        return await withRefreshToken(create);
      } catch (error) {
        const required = await readMandateRequired(error);
        if (!required?.moduleAddress) throw error;

        const signed = await allow({
          requiredMandateUsd: required.requiredMandateUsd,
          moduleAddress: required.moduleAddress,
          periodSeconds: required.periodSeconds,
          chainId: required.chainId,
        });
        if (!signed) return null;

        return withRefreshToken(create);
      }
    },
    // The email of the account the key is made for, read as the request
    // starts: by the time it resolves, another account may be selected.
    onMutate: () => ({ email: selectedUser()?.email }),
    onSuccess: (result, _input, started) => {
      if (!result) return;
      invalidate();
      // No `ai_api_key_created` from here: the backend sends it once the key
      // exists, with the key's id, limit and the user's key count. This is the
      // Google Ads conversion, which needs the browser's ad click.
      pushApiKeyCreated(result.key.id, started?.email);
    },
    onError: error => {
      track(TRACKING_EVENTS.AI_API_KEY_CREATE_FAILED, {
        status: error instanceof Response ? error.status : undefined,
      });
      void showErrorToast(error, { action: 'ai_api', title: 'Couldn’t create your key' });
    },
  });

  return {
    createKey: mutation.mutateAsync,
    isCreating: mutation.isPending || isAllowing,
  };
};

/** Rename a key or change its monthly limit, signing a bigger mandate first if a raise needs one. */
export const useUpdateAiApiKey = () => {
  const invalidate = useInvalidateAiApi();
  const { allow, isAllowing } = useAllowAiApiCharges();

  const mutation = useMutation({
    mutationFn: async ({
      id,
      ...input
    }: {
      id: string;
      name?: string;
      monthlyLimitUsd?: number;
    }) => {
      const update = asSelectedAccount(() => updateAiApiKey(id, input));

      try {
        return await withRefreshToken(update);
      } catch (error) {
        const required = await readMandateRequired(error);
        if (!required?.moduleAddress) throw error;

        const signed = await allow({
          requiredMandateUsd: required.requiredMandateUsd,
          moduleAddress: required.moduleAddress,
          periodSeconds: required.periodSeconds,
          chainId: required.chainId,
        });
        if (!signed) return null;

        return withRefreshToken(update);
      }
    },
    onSuccess: (key, input) => {
      if (!key) return;
      invalidate();
      if (input.monthlyLimitUsd !== undefined) {
        track(TRACKING_EVENTS.AI_API_KEY_LIMIT_CHANGED, {
          monthly_limit_usd: input.monthlyLimitUsd,
        });
      }
      if (input.name !== undefined) track(TRACKING_EVENTS.AI_API_KEY_RENAMED);
    },
    onError: error => {
      void showErrorToast(error, { action: 'ai_api', title: 'Couldn’t update your key' });
    },
  });

  return {
    updateKey: mutation.mutateAsync,
    isUpdating: mutation.isPending || isAllowing,
  };
};

export const useDeleteAiApiKey = () => {
  const invalidate = useInvalidateAiApi();
  return useMutation({
    mutationFn: (id: string) => withRefreshToken(asSelectedAccount(() => deleteAiApiKey(id))),
    onSuccess: () => {
      invalidate();
      // No `ai_api_key_deleted` from here: the backend sends it, with the key's id.
      Toast.show({ type: 'success', text1: 'Key deleted' });
    },
    onError: error => {
      void showErrorToast(error, { action: 'ai_api', title: 'Couldn’t delete your key' });
    },
  });
};

/** Try the waiting charge now — the "added funds, start my agents" path. */
export const useRetryAiApiBilling = () => {
  const invalidate = useInvalidateAiApi();
  return useMutation({
    mutationFn: () => withRefreshToken(asSelectedAccount(() => retryAiApiBilling())),
    onSuccess: () => invalidate(),
  });
};

/** What came of asking to change the payment method. */
export type AiApiMethodChange =
  | { status: 'changed'; billing: AiApiBilling }
  /** The user dismissed the passkey prompt. */
  | { status: 'cancelled' }
  /** Credits must be bought first; `message` says why. */
  | { status: 'credits_required'; message: string };

/**
 * Change what usage is paid from. Going back to the Wallet with keys that its
 * mandate does not cover asks for the passkey signature first, as a new key does.
 */
export const useSetAiApiPaymentMethod = () => {
  const queryClient = useQueryClient();
  const { allow, isAllowing } = useAllowAiApiCharges();

  const mutation = useMutation({
    mutationFn: async (method: AiApiPaymentMethod): Promise<AiApiMethodChange> => {
      const change = asSelectedAccount(() => setAiApiPaymentMethod(method));
      const send = async (): Promise<AiApiMethodChange> => {
        try {
          return { status: 'changed', billing: await withRefreshToken(change) };
        } catch (error) {
          const credits = await readConflict<AiApiCreditsRequired>(error, 'credits_required');
          if (!credits) throw error;
          return { status: 'credits_required', message: credits.message };
        }
      };

      try {
        return await send();
      } catch (error) {
        const required = await readMandateRequired(error);
        if (!required?.moduleAddress) throw error;

        const signed = await allow({
          requiredMandateUsd: required.requiredMandateUsd,
          moduleAddress: required.moduleAddress,
          periodSeconds: required.periodSeconds,
          chainId: required.chainId,
        });
        return signed ? send() : { status: 'cancelled' };
      }
    },
    onMutate: () => ({ queryKey: aiApiQueryKey(selectedUserId()) }),
    onSuccess: async (result, method, { queryKey }) => {
      if (result.status !== 'changed') return;
      track(TRACKING_EVENTS.AI_API_PAYMENT_METHOD_CHANGED, { method });
      // A read already on its way would put the old method back.
      await queryClient.cancelQueries({ queryKey });
      queryClient.setQueryData<AiApiOverview>(
        queryKey,
        overview => overview && { ...overview, billing: result.billing },
      );
      // The cashback terms and any pause change with the method too.
      void queryClient.invalidateQueries({ queryKey });
    },
    onError: error => {
      void showErrorToast(error, {
        action: 'ai_api_billing',
        title: 'Couldn’t change how you pay',
      });
    },
  });

  return {
    setMethod: mutation.mutateAsync,
    isChanging: mutation.isPending || isAllowing,
    /** The method being changed to, for the spinner on its row. */
    changingTo: mutation.isPending ? mutation.variables : undefined,
  };
};

/** Send the user to Stripe's page to buy credits. */
export const useBuyAiApiCredits = () => {
  const mutation = useMutation({
    mutationFn: async ({
      amountUsd,
      ...pending
    }: { amountUsd: number } & Omit<PendingCreditsPurchase, 'userId'>) => {
      const userId = selectedUserId();
      const { url } = await withRefreshToken(
        asSelectedAccount(() => createAiApiCreditsCheckout({ amountUsd })),
      );
      if (!userId || selectedUserId() !== userId) {
        throw new Error('Your account changed. Please try again.');
      }
      track(TRACKING_EVENTS.AI_API_CREDITS_CHECKOUT_OPENED, { amount_usd: amountUsd });
      await openCreditsCheckout(url, { ...pending, userId });
    },
    onError: error => {
      void showErrorToast(error, {
        action: 'ai_api_billing',
        title: 'Couldn’t open the payment page',
      });
    },
  });
  return { buyCredits: mutation.mutate, isOpening: mutation.isPending };
};
