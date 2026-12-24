import { useCallback, useEffect, useState } from 'react';
import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { minutesToMilliseconds, secondsToMilliseconds } from 'date-fns';
import { type Address, isAddressEqual } from 'viem';

import { EURC_TOKENS } from '@/constants/bridge';
import useUser from '@/hooks/useUser';
import { ADDRESSES } from '@/lib/config';
import { fetchGiftConfig, fetchPublicGift, fetchSentGifts } from '@/lib/gifts/api';
import {
  forgetCapturedGift,
  getCapturedGift,
  subscribeCapturedGift,
} from '@/lib/gifts/incomingLink';
import { GIFT_CHAIN, GIFT_ESCROW, giftKeyOf, giftLookupProof } from '@/lib/gifts/link';
import { deleteGiftSecret, readGiftSecret, saveGiftSecret } from '@/lib/gifts/secretStorage';
import { syncGifts } from '@/lib/gifts/sync';
import { isAnyHTTPError, withRefreshToken } from '@/lib/utils';
import { isClaimUnresolved, useGiftStore, waitingGift } from '@/store/useGiftStore';

import type { GiftConfig, GiftCurrency, GiftSymbol, GiftToken } from '@/lib/gifts/types';

const GIFTS = 'gifts';

/** The tokens a gift can hold, where this build knows them to be, and what each is counted in. */
const GIFT_TOKENS: Record<GiftSymbol, { address: string; currency: GiftCurrency }> = {
  USDC: { address: ADDRESSES.base.usdc, currency: 'USD' },
  soUSD: { address: ADDRESSES.base.vault, currency: 'USD' },
  EURC: { address: EURC_TOKENS[GIFT_CHAIN.id].address, currency: 'EUR' },
  soEUR: { address: ADDRESSES.base.soEurcVault, currency: 'EUR' },
};

/** The settings, with only what this build can send. */
const knownTokens = (config: GiftConfig): GiftConfig => ({
  ...config,
  // Never deposit anywhere but the escrow this build was written against.
  enabled:
    config.enabled &&
    config.chainId === GIFT_CHAIN.id &&
    isAddressEqual(config.contract, GIFT_ESCROW),
  tokens: config.tokens.flatMap(token => {
    const known = GIFT_TOKENS[token.symbol];
    if (!known || !isAddressEqual(token.address, known.address as Address)) return [];
    // A backend older than euro gifts sends dollar tokens only, priced in dollars.
    const { currency = 'USD', price = token.usdPrice } = token as Partial<GiftToken>;
    return currency === known.currency && price > 0 ? [{ ...token, currency, price }] : [];
  }),
});

/** Whether gifts are on, with today's limits. Off while loading, and when it can't be read. */
export const useGiftConfig = () => {
  const { user } = useUser();
  return useQuery({
    queryKey: [GIFTS, 'config', user?.userId],
    queryFn: () => withRefreshToken(() => fetchGiftConfig()),
    select: knownTokens,
    enabled: !!user?.userId,
    staleTime: minutesToMilliseconds(1),
    retry: (count, error) => !isAnyHTTPError(error, [400, 401, 403, 404]) && count < 1,
    meta: { errorToast: false },
  });
};

/** The gifts the user sent, newest first, and what they earned. */
export const useSentGifts = ({ enabled = true }: { enabled?: boolean } = {}) => {
  const { user } = useUser();
  const queryClient = useQueryClient();
  const userId = user?.userId;
  const safeAddress = user?.safeAddress;

  // Gifts an earlier visit couldn't finish recording show up here once it's done.
  useEffect(() => {
    if (!enabled || !userId || !safeAddress) return;
    void syncGifts(userId, safeAddress).then(changed => {
      if (changed) void queryClient.invalidateQueries({ queryKey: [GIFTS] });
    });
  }, [enabled, userId, safeAddress, queryClient]);

  return useQuery({
    queryKey: [GIFTS, 'sent', userId],
    queryFn: async () => {
      const sent = await withRefreshToken(() => fetchSentGifts());
      // A link that no longer holds anything needs no secret kept.
      const { sentKeys, forgetSentKey } = useGiftStore.getState();
      for (const gift of sent.gifts) {
        const key = sentKeys[gift.depositIndex];
        if (!key || gift.status === 'active') continue;
        void deleteGiftSecret('sent', key).catch(() => undefined);
        forgetSentKey(gift.depositIndex);
      }
      return sent;
    },
    enabled: enabled && !!userId,
    staleTime: secondsToMilliseconds(15),
    meta: { errorToast: false },
  });
};

/**
 * What gift `index` holds, asked as the holder of its link. The secret is the
 * one just opened, or the one stored for a gift received earlier; it is kept
 * out of the query key.
 */
export const publicGiftQuery = (index: number | null, key: string | null, secret?: string) =>
  queryOptions({
    queryKey: [GIFTS, 'public', index, key],
    queryFn: async () => {
      const held = secret ?? (await readGiftSecret('received', key!));
      if (!held) throw new Error('This gift’s link is no longer on this device.');
      return fetchPublicGift(index!, await giftLookupProof(index!, held));
    },
    enabled: index !== null && !!key,
    staleTime: secondsToMilliseconds(20),
    retry: (count, error) => !isAnyHTTPError(error, [400, 404]) && count < 2,
    meta: { errorToast: false },
  });

type ReceivedLink =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'ready'; index: number; key: string; secret: string };

/** What the link opened here holds; idle until there is one. */
export const usePublicGift = (link: ReceivedLink) =>
  useQuery(
    link.status === 'ready'
      ? publicGiftQuery(link.index, link.key, link.secret)
      : publicGiftQuery(null, null),
  );

/**
 * The link that opened gift `index` on this device: just now, or on an earlier
 * visit and not collected yet. Stored as soon as it is seen, since the address
 * bar no longer has it.
 */
export const useReceivedLink = (index: number | null): ReceivedLink => {
  const [link, setLink] = useState<ReceivedLink>({ status: 'loading' });

  useEffect(() => {
    if (index === null) {
      setLink({ status: 'missing' });
      return;
    }
    let live = true;

    const load = async () => {
      const captured = getCapturedGift(index);
      if (captured) {
        const { secret } = captured;
        const key = giftKeyOf(secret);
        if (live) setLink({ status: 'ready', index, key, secret });
        await saveGiftSecret('received', key, secret);
        useGiftStore.getState().addWaiting({ index, key });
        forgetCapturedGift(index);
        return;
      }
      const waiting = waitingGift(index);
      const secret = waiting ? await readGiftSecret('received', waiting.key) : null;
      if (!live) return;
      setLink(
        secret && waiting
          ? { status: 'ready', index, key: waiting.key, secret }
          : { status: 'missing' },
      );
    };
    const run = () => {
      load().catch(error => {
        console.warn('Could not read the gift link:', error?.message);
        // With the link still in memory the gift can be opened now, just not later.
        if (live) setLink(now => (now.status === 'ready' ? now : { status: 'missing' }));
      });
    };

    run();
    const unsubscribe = subscribeCapturedGift(run);
    return () => {
      live = false;
      unsubscribe();
    };
  }, [index]);

  return link;
};

/** Forget a gift opened here: collected, or no longer there to collect. */
export const forgetReceivedGift = async (index: number, key: string) => {
  useGiftStore.getState().clearWaiting(index);
  await deleteGiftSecret('received', key).catch(() => undefined);
};

/** The same for one the chain says is gone, unless it may be us who collected it. */
export const forgetSpentGift = async (index: number, key: string) => {
  if (isClaimUnresolved(waitingGift(index))) return;
  await forgetReceivedGift(index, key);
};

export const useRefreshGifts = () => {
  const queryClient = useQueryClient();
  return useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: [GIFTS] });
    void queryClient.invalidateQueries({ queryKey: ['tokenBalances'] });
  }, [queryClient]);
};
