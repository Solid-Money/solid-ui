import { useMemo } from 'react';
import { ImageSourcePropType, View } from 'react-native';
import { Image } from 'expo-image';
import { useShallow } from 'zustand/react/shallow';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { DEPOSIT_MODAL } from '@/constants/modals';
import { getStockVault } from '@/constants/stockVaults';
import { useNewSwapFlow } from '@/hooks/swap/useNewSwapFlow';
import { getAsset } from '@/lib/assets';
import { openBuyStock } from '@/lib/buyStock';
import { Vault } from '@/lib/types';
import { getVaultDepositToken } from '@/lib/vaults';
import { useDepositStore } from '@/store/useDepositStore';

/** Lets the deposit sheet close before the swap sheet opens over where it was. */
const SWAP_HANDOFF_DELAY_MS = 260;

type SupportedToken = {
  symbol: string;
  icon: ImageSourcePropType;
};

const FALLBACK_ICON_BY_SYMBOL: Record<string, ImageSourcePropType> = {
  USDC: getAsset('images/usdc-4x.png'),
};

/**
 * Collect unique icons for the vault's supported tokens across any chain that supports them.
 * Prefers an explicit `icon` from the deposit token table (BRIDGE_TOKENS, or EURC_TOKENS
 * for soEURC); falls back to the known per-symbol asset.
 */
const getSupportedTokens = (vault: Vault): SupportedToken[] => {
  const config = vault.depositConfig;
  if (!config) return [];

  const seen = new Map<string, SupportedToken>();

  for (const symbol of config.supportedTokens) {
    if (seen.has(symbol)) continue;
    let icon: ImageSourcePropType | undefined;

    for (const chainId of config.supportedChains) {
      const tokenData = getVaultDepositToken(chainId, symbol);
      if (tokenData?.icon) {
        icon = tokenData.icon;
        break;
      }
    }

    if (!icon) icon = FALLBACK_ICON_BY_SYMBOL[symbol] ?? getAsset('images/usdc.png');
    seen.set(symbol, { symbol, icon });
  }

  return Array.from(seen.values());
};

type EmptyDepositTokensProps = {
  vault: Vault;
};

const EmptyDepositTokens = ({ vault }: EmptyDepositTokensProps) => {
  const supportedTokens = useMemo(() => getSupportedTokens(vault), [vault]);
  // The headline stacks the symbols ("USDC/USDT"); the sentence below reads them
  // out ("USDC or USDT").
  const tokenPair = supportedTokens.map(t => t.symbol).join('/');
  const tokenList = supportedTokens.map(t => t.symbol).join(' or ');

  const stock = getStockVault(vault.type);
  // A stock token is bought with a swap, on the flow whose picker offers stocks.
  const canBuyStock = useNewSwapFlow();

  const { setModal, setDepositFromSolid } = useDepositStore(
    useShallow(state => ({
      setModal: state.setModal,
      setDepositFromSolid: state.setDepositFromSolid,
    })),
  );

  const handleDepositPress = () => {
    // There is nothing in the wallet to move into the vault, so this leaves the
    // deposit-from-Solid flow for the one that gets money into the wallet. The
    // flag has to go with it: left set, the steps behind "Fund your wallet"
    // would still resolve to the vault deposit form, without the wallet
    // provider an external deposit needs.
    setDepositFromSolid(false);
    setModal(DEPOSIT_MODAL.OPEN_DEPOSIT_TYPE);
  };

  const handleBuyStockPress = () => {
    if (!stock) return;
    setDepositFromSolid(false);
    setModal(DEPOSIT_MODAL.CLOSE);
    setTimeout(() => openBuyStock(stock), SWAP_HANDOFF_DELAY_MS);
  };

  return (
    <View className="items-center gap-4">
      <View className="mt-12 flex-row items-center">
        {supportedTokens.map((token, index) => (
          <View
            key={token.symbol}
            style={{
              marginLeft: index === 0 ? 0 : -40,
              borderRadius: 999,
              padding: 2,
              backgroundColor: '#1C1C1C',
              zIndex: index === 0 ? 1 : 0,
            }}
          >
            <Image
              source={token.icon}
              alt={token.symbol}
              style={{ width: 90, height: 90, borderRadius: 999 }}
              contentFit="contain"
            />
          </View>
        ))}
      </View>
      <View className="mt-3 items-center gap-1 rounded-2xl px-12">
        <Text className="text-center text-lg font-semibold text-white">
          You don’t have {tokenPair} balance
        </Text>
        {stock ? (
          <Text className="text-center text-sm text-muted-foreground">
            Buy {stock.stockToken.symbol} with a swap, then deposit it here to earn on it.
          </Text>
        ) : (
          tokenList && (
            <Text className="text-center text-sm text-muted-foreground">
              You need to deposit {tokenList} to your wallet in order to continue to deposit to
              savings.
            </Text>
          )
        )}
      </View>
      {stock ? (
        canBuyStock ? (
          <Button
            variant="brand"
            className="mt-8 h-12 w-full rounded-xl"
            onPress={handleBuyStockPress}
            accessibilityLabel={`Buy ${stock.stockToken.symbol}`}
          >
            <Text className="text-base font-bold">Buy stocks</Text>
          </Button>
        ) : null
      ) : (
        <Button
          variant="brand"
          className="mt-8 h-12 w-full rounded-xl"
          onPress={handleDepositPress}
        >
          <Text className="text-base font-bold">Add funds</Text>
        </Button>
      )}
    </View>
  );
};

export default EmptyDepositTokens;
