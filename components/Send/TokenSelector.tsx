import React, { useCallback, useMemo } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { formatUnits } from 'viem';
import { fuse } from 'viem/chains';
import { useShallow } from 'zustand/react/shallow';

import SendTokenIcon from '@/components/Send/SendTokenIcon';
import { Text } from '@/components/ui/text';
import { getBridgeChain } from '@/constants/bridge';
import { SEND_MODAL } from '@/constants/modals';
import { isSameCoin } from '@/hooks/useCoinBreakdown';
import { useCrossChainSendConfig } from '@/hooks/useCrossChainSendConfig';
import { useWalletTokens } from '@/hooks/useWalletTokens';
import { TokenBalance } from '@/lib/types';
import { cn, formatNumber } from '@/lib/utils';
import { getCrossChainSendToken, isCrossChainSendToken } from '@/lib/utils/cross-chain-send';
import { sendNetworkName, sendTokenSubtitle, sendTokenSymbol } from '@/lib/utils/sendTokenDisplay';
import { useSendStore } from '@/store/useSendStore';

import ToInput from './ToInput';
import { formatTokenFiatValue, tokenFiatRank, useSoEurPricingFor } from './tokenFiatValue';

const TokenSelector: React.FC = () => {
  // Use useShallow for object selection to prevent unnecessary re-renders
  const {
    selectedToken,
    isCrossChain,
    destinationChainId,
    setSelectedToken,
    setModal,
    setIsCrossChain,
    setDestinationChainId,
    setCrossChainQuote,
    setCrossChainEntry,
    setRecipientChainId,
  } = useSendStore(
    useShallow(state => ({
      selectedToken: state.selectedToken,
      isCrossChain: state.isCrossChain,
      destinationChainId: state.destinationChainId,
      setSelectedToken: state.setSelectedToken,
      setModal: state.setModal,
      setIsCrossChain: state.setIsCrossChain,
      setDestinationChainId: state.setDestinationChainId,
      setCrossChainQuote: state.setCrossChainQuote,
      setCrossChainEntry: state.setCrossChainEntry,
      setRecipientChainId: state.setRecipientChainId,
    })),
  );
  // Opened from the cross-chain amount step, only the two bridgeable Fuse
  // stablecoins (and the same coin elsewhere) are listed. From the regular
  // form every token is, and the config decides whether picking a bridgeable
  // one enters the bridge flow.
  const { config, getRoute } = useCrossChainSendConfig();
  const {
    ethereumTokens,
    fuseTokens,
    polygonTokens,
    baseTokens,
    arbitrumTokens,
    bscTokens,
    optimismTokens,
    isLoading,
  } = useWalletTokens();

  // Every chain's tokens, narrowed to the bridge's in the cross-chain flow.
  const eligibleTokens = useMemo(() => {
    const combined = [
      ...ethereumTokens,
      ...fuseTokens,
      ...polygonTokens,
      ...baseTokens,
      ...arbitrumTokens,
      ...bscTokens,
      ...optimismTokens,
    ];
    // In the bridge flow: the bridgeable Fuse stablecoins, plus the coin being
    // sent on its other chains, which leave the bridge for the regular send.
    return isCrossChain
      ? combined.filter(
          t =>
            isCrossChainSendToken(t) ||
            (!!selectedToken && t.chainId !== fuse.id && isSameCoin(selectedToken, t)),
        )
      : combined;
  }, [
    ethereumTokens,
    fuseTokens,
    polygonTokens,
    baseTokens,
    arbitrumTokens,
    bscTokens,
    optimismTokens,
    isCrossChain,
    selectedToken,
  ]);

  // soEURC has no USD quote; its row is valued in the main currency (see tokenFiatValue).
  const soEurPricing = useSoEurPricingFor(eligibleTokens);

  // Largest holding first, in dollars, soEURC included (see tokenFiatRank). Only
  // orders the list.
  const allTokens = useMemo(() => {
    const value = (token: TokenBalance) =>
      tokenFiatRank(
        token,
        Number(formatUnits(BigInt(token.balance || '0'), token.contractDecimals)),
        soEurPricing,
      );
    return [...eligibleTokens].sort((a, b) => value(b) - value(a));
  }, [eligibleTokens, soEurPricing]);

  const handleTokenSelect = useCallback(
    (token: TokenBalance) => {
      setSelectedToken(token);
      if (!isCrossChain) {
        // From the regular form: a bridgeable Fuse stablecoin goes on to the
        // network step and the bridge; every other token back to the form.
        if (isCrossChainSendToken(token) && config?.enabled) {
          setIsCrossChain(true);
          setCrossChainEntry('token');
          setDestinationChainId(null);
          setCrossChainQuote(null);
          setModal(SEND_MODAL.OPEN_CROSS_CHAIN_NETWORK);
          return;
        }
        setModal(SEND_MODAL.OPEN_FORM);
        return;
      }
      if (!isCrossChainSendToken(token)) {
        // Not on Fuse, so no bridge: hand over to the regular send on the
        // token's own chain, keeping the recipient address already entered.
        // The network picked for that recipient is kept so Review can warn
        // that this send lands on the token's chain instead.
        if (destinationChainId) setRecipientChainId(destinationChainId);
        setIsCrossChain(false);
        setDestinationChainId(null);
        setCrossChainQuote(null);
        setModal(SEND_MODAL.OPEN_FORM);
        return;
      }
      // The chosen network may not carry this token (USDT has no Base route):
      // send the user back to pick one that does.
      const hasRoute = !!getRoute(getCrossChainSendToken(token), destinationChainId);
      setModal(hasRoute ? SEND_MODAL.OPEN_CROSS_CHAIN_FORM : SEND_MODAL.OPEN_CROSS_CHAIN_NETWORK);
    },
    [
      setSelectedToken,
      setModal,
      isCrossChain,
      getRoute,
      destinationChainId,
      setIsCrossChain,
      setDestinationChainId,
      setCrossChainQuote,
      setCrossChainEntry,
      setRecipientChainId,
      config?.enabled,
    ],
  );

  return (
    <View className="gap-8">
      {!isCrossChain ? <ToInput /> : null}

      <View className="gap-4">
        <Text className="text-base font-medium opacity-70">Select an asset</Text>
        <ScrollView className="md:h-[50vh]" showsVerticalScrollIndicator={false}>
          {/* An empty wallet is a normal state here — a cardholder who funds their
              card directly holds a balance with us and nothing in their wallet —
              and an unexplained blank list under "Select an asset" reads as a
              screen that failed to load. */}
          {!isLoading && allTokens.length === 0 ? (
            <View className="gap-1 rounded-2xl bg-card px-4 py-6">
              <Text className="text-base font-semibold">No assets in your wallet yet</Text>
              <Text className="text-sm opacity-50">
                Money held on your card or in savings has to reach your wallet before it can be
                sent. Use Add Funds to top your wallet up.
              </Text>
            </View>
          ) : null}
          <View className="gap-2">
            {allTokens.map(token => {
              const balance = Number(
                formatUnits(BigInt(token.balance) || 0n, token.contractDecimals),
              );

              const isSelected =
                selectedToken?.contractAddress === token.contractAddress &&
                selectedToken?.chainId === token.chainId;
              return (
                <Pressable
                  key={`${token.contractAddress}-${token.chainId}`}
                  className={cn(
                    'flex-row items-center justify-between rounded-2xl bg-card px-4 py-4 web:hover:bg-accent/50',
                    isSelected && 'border border-green-500',
                  )}
                  onPress={() => handleTokenSelect(token)}
                >
                  <View className="flex-1 flex-row items-center gap-3">
                    <SendTokenIcon token={token} size={40} />
                    <View className="flex-1">
                      <View className="flex-row flex-wrap items-center gap-2">
                        <Text className="text-lg font-semibold">{sendTokenSymbol(token)}</Text>
                        {/* The network as a chip, not grey small print: the same
                            coin on two networks is two different choices. */}
                        <View className="rounded-full bg-foreground/10 px-2 py-0.5">
                          <Text className="text-xs font-semibold">
                            {getBridgeChain(token.chainId)?.name ?? sendNetworkName(token.chainId)}
                          </Text>
                        </View>
                      </View>
                      <Text className="text-sm font-medium opacity-50" numberOfLines={1}>
                        {sendTokenSubtitle(token)}
                        {isCrossChain && !isCrossChainSendToken(token) ? ' · regular send' : ''}
                      </Text>
                    </View>
                  </View>

                  <View className="items-end">
                    <Text className="text-lg font-semibold">
                      {formatTokenFiatValue(token, balance, soEurPricing)}
                    </Text>
                    <Text className="text-sm font-medium opacity-50">
                      {formatNumber(balance, 2)}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>
    </View>
  );
};

export default TokenSelector;
