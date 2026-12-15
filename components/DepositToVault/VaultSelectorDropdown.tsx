import { useState } from 'react';
import { Platform, Pressable, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { Check, ChevronDown } from 'lucide-react-native';
import { useShallow } from 'zustand/react/shallow';

import YieldIcon from '@/components/Earn/YieldIcon';
import { Text } from '@/components/ui/text';
import { byStockVaultType, isStockVaultType } from '@/constants/stockVaults';
import { VAULTS } from '@/constants/vaults';
import { isVaultOffered, useStockVaultsAccess } from '@/hooks/useStockVaultsAccess';
import useVaultDepositConfig from '@/hooks/useVaultDepositConfig';
import { AssetPath, getAsset } from '@/lib/assets';
import { Vault, VaultType } from '@/lib/types';
import { getDefaultDepositSelection } from '@/lib/vaults';
import { useDepositStore } from '@/store/useDepositStore';
import { useSavingStore } from '@/store/useSavingStore';

// The product, not its token: USD / ETH / FUSE Yield's mark without the share's live dot,
// as on Home.
const PRODUCT_ICONS: Partial<Record<VaultType, AssetPath>> = {
  [VaultType.USDC]: 'images/usd-yield-4x.png',
  [VaultType.ETH]: 'images/eth-yield-4x.png',
  [VaultType.FUSE]: 'images/fuse-yield-4x.png',
  [VaultType.EUR]: 'images/eur-yield-4x.png',
  ...byStockVaultType<AssetPath>(() => 'images/stock-yield.svg'),
};

// BTC Yield has no PNG mark: it draws the same icon as on Earn.
const VaultIcon = ({ vault, size }: { vault: Vault; size: number }) =>
  vault.type === VaultType.BTC ? (
    <YieldIcon vaultType={VaultType.BTC} size={size} />
  ) : (
    <Image
      source={getAsset(PRODUCT_ICONS[vault.type] ?? vault.icon)}
      style={{ width: size, height: size }}
      contentFit="contain"
    />
  );

const VaultSelectorDropdown = () => {
  const { vault: selectedVault } = useVaultDepositConfig();
  const { isEnabled: isStockVaultsEnabled } = useStockVaultsAccess();
  const depositFromSolid = useDepositStore(state => state.depositFromSolid);
  const { selectVaultForDeposit } = useSavingStore(
    useShallow(state => ({
      selectVaultForDeposit: state.selectVaultForDeposit,
    })),
  );
  const { setSrcChainId, setPrincipalToken, setDepositSourceChosen } = useDepositStore(
    useShallow(state => ({
      setSrcChainId: state.setSrcChainId,
      setPrincipalToken: state.setPrincipalToken,
      setDepositSourceChosen: state.setDepositSourceChosen,
    })),
  );

  const [isOpen, setIsOpen] = useState(false);

  const rotation = useSharedValue(0);
  const dropdownOpacity = useSharedValue(0);

  const animatedChevronStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  const dropdownAnimatedStyle = useAnimatedStyle(() => ({
    opacity: dropdownOpacity.value,
    transform: [{ translateY: withTiming(isOpen ? 0 : -8, { duration: 200 }) }],
  }));

  const closeDropdown = () => {
    setIsOpen(false);
    rotation.value = withTiming(0, { duration: 200 });
    dropdownOpacity.value = withTiming(0, { duration: 150 });
  };

  const toggleDropdown = () => {
    const next = !isOpen;
    setIsOpen(next);
    rotation.value = withTiming(next ? 180 : 0, { duration: 200 });
    dropdownOpacity.value = withTiming(next ? 1 : 0, { duration: next ? 200 : 150 });
  };

  const handleSelect = (index: number) => {
    const vault = VAULTS[index];
    const isComingSoon = !!vault?.isComingSoon;
    if (isComingSoon || !vault) return;

    selectVaultForDeposit(index);

    // Reset chain + token to the first available token for the newly selected
    // vault, and let the form move them to where the wallet holds the most of
    // what this vault takes. The default stands when it holds none.
    const { chainId, principalToken } = getDefaultDepositSelection(vault);
    if (chainId) setSrcChainId(chainId);
    setPrincipalToken(principalToken);
    setDepositSourceChosen(false);

    closeDropdown();
  };

  return (
    <View style={{ position: 'relative', zIndex: 50 }}>
      <View className="rounded-2xl bg-card">
        <Pressable
          className="flex-row items-center justify-between gap-2 px-5 py-4 web:hover:opacity-70"
          onPress={toggleDropdown}
        >
          <View className="flex-row items-center gap-3">
            <VaultIcon vault={selectedVault} size={28} />
            <Text className="text-base">{selectedVault.vaultName}</Text>
          </View>
          <Animated.View style={animatedChevronStyle}>
            <ChevronDown color="white" size={20} />
          </Animated.View>
        </Pressable>
      </View>

      {isOpen && (
        <>
          {/* Backdrop to close on outside tap */}
          <Pressable
            onPress={closeDropdown}
            // `fixed` is web-only CSS, so React Native's ViewStyle doesn't know it
            style={
              {
                position: Platform.OS === 'web' ? 'fixed' : 'absolute',
                top: Platform.OS === 'web' ? 0 : -1000,
                left: Platform.OS === 'web' ? 0 : -1000,
                right: Platform.OS === 'web' ? 0 : -1000,
                bottom: Platform.OS === 'web' ? 0 : -1000,
                zIndex: 40,
              } as ViewStyle
            }
          />
          <Animated.View
            style={[
              {
                position: 'absolute',
                top: '100%',
                left: 0,
                right: 0,
                marginTop: 8,
                zIndex: 50,
                ...(Platform.OS === 'web'
                  ? ({
                      boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
                    } as object)
                  : {
                      shadowColor: '#000',
                      shadowOffset: { width: 0, height: 10 },
                      shadowOpacity: 0.35,
                      shadowRadius: 20,
                      elevation: 10,
                    }),
              },
              dropdownAnimatedStyle,
            ]}
          >
            <View className="overflow-hidden rounded-2xl bg-card">
              {VAULTS.map((vault, index) => {
                // Mapped over VAULTS rather than a filtered copy: the index is what
                // selectVaultForDeposit stores, so it must stay the VAULTS index. A stock
                // vault takes its stock token from the Solid wallet only, so it is not
                // offered while depositing from a connected wallet.
                if (!isVaultOffered(vault.type, isStockVaultsEnabled)) return null;
                if (isStockVaultType(vault.type) && !depositFromSolid) return null;
                const isSelected = vault.name === selectedVault.name;
                const isComingSoon = !!vault.isComingSoon;
                return (
                  <Pressable
                    key={vault.name}
                    onPress={() => handleSelect(index)}
                    disabled={isComingSoon}
                    className="flex-row items-center justify-between gap-3 border-t border-border/40 px-5 py-4 web:hover:opacity-70"
                    style={{ opacity: isComingSoon ? 0.5 : 1 }}
                  >
                    <View className="flex-row items-center gap-3">
                      <VaultIcon vault={vault} size={24} />
                      <Text className="text-base">{vault.vaultName}</Text>
                      {isComingSoon && (
                        <Text className="text-xs text-muted-foreground">(Coming soon)</Text>
                      )}
                    </View>
                    {isSelected && <Check color="white" size={18} />}
                  </Pressable>
                );
              })}
            </View>
          </Animated.View>
        </>
      )}
    </View>
  );
};

export default VaultSelectorDropdown;
