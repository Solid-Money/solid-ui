import { useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';

import CardAssetAddButton from '@/components/Card/CardAssetAddButton';
import {
  CARD_ETH_ON_BASE,
  type CardAssetIdentity,
  type CardAssetRow,
  type CardAssetsMode,
} from '@/components/Card/CardAssets/cardAssetLists';
import CardAssetLogo from '@/components/Card/CardAssets/CardAssetLogo';
import { useCardAssetLists } from '@/components/Card/CardAssets/useCardAssetLists';
import { useWalletDepositViewer } from '@/components/DepositOption/WalletDepositAddress/useWalletDepositViewer';
import { BackButton } from '@/components/ui/back-button';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { useCardDisplayCurrency } from '@/hooks/useMainCurrency';
import { cn } from '@/lib/utils';
import { useSwapState } from '@/store/swapStore';

import type { ReactNode } from 'react';
import type { TextStyle } from 'react-native';

const MODES = { cash: 'Cash', credit: 'Credit' } as const;
const TABS = ['cash', 'credit'] as const;
const SUGGESTION_PREVIEW_COUNT = 3;
const TABULAR: TextStyle = { fontVariant: ['tabular-nums'] };
const CONTENT_FRAME = 'mx-auto w-full max-w-[480px] px-[17px]';

const AssetAction = ({
  label,
  accessibilityLabel,
  onPress,
  emphasized = false,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  emphasized?: boolean;
}) => (
  <Pressable
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    onPress={onPress}
    hitSlop={6}
    className={cn(
      'shrink-0 items-center justify-center rounded-full px-3 py-1.5 active:opacity-70',
      emphasized ? 'min-h-9 border border-white/10 bg-white/20' : 'min-h-8 bg-white/[0.12]',
    )}
  >
    <Text className="text-center text-[14px] font-semibold leading-5 text-white">{label}</Text>
  </Pressable>
);

const AssetRow = ({
  asset,
  balance,
  action,
}: {
  asset: CardAssetIdentity;
  balance?: Pick<CardAssetRow, 'value' | 'detail'>;
  action?: ReactNode;
}) => (
  <View className="min-h-[64px] flex-row items-center gap-3 px-4 py-2">
    <CardAssetLogo asset={asset} />
    <View className="min-w-0 flex-1 gap-0.5">
      <Text className="text-[16px] font-medium leading-5 text-white">{asset.name}</Text>
      {asset.subtitle ? (
        <Text className="text-[14px] leading-[18px] text-white/60">{asset.subtitle}</Text>
      ) : null}
    </View>
    {balance ? (
      <View className="max-w-[52%] shrink flex-row flex-wrap items-center justify-end gap-x-3 gap-y-1">
        <View className="max-w-full shrink items-end gap-0.5">
          <Text className="text-right text-[16px] font-medium leading-5 text-white" style={TABULAR}>
            {balance.value}
          </Text>
          {balance.detail ? (
            <Text className="text-right text-[14px] leading-[18px] text-white/60" style={TABULAR}>
              {balance.detail}
            </Text>
          ) : null}
        </View>
        {action}
      </View>
    ) : (
      action
    )}
  </View>
);

const AssetSection = ({
  title,
  emptyText,
  children,
}: {
  title: string;
  emptyText?: string;
  children?: ReactNode;
}) => (
  <View className="gap-3">
    <Text
      accessibilityRole="header"
      className="px-1.5 text-[18px] font-medium leading-[22px] text-white"
    >
      {title}
    </Text>
    <View className="overflow-hidden rounded-twice bg-[#2B2B2B] py-1.5">
      {emptyText ? (
        <Text className="px-4 py-2 text-[14px] leading-[18px] text-white/65">{emptyText}</Text>
      ) : (
        children
      )}
    </View>
  </View>
);

export default function CardAssetsScreen() {
  const router = useRouter();
  const { mode: initialMode } = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<CardAssetsMode>(initialMode === 'credit' ? 'credit' : 'cash');
  const [expanded, setExpanded] = useState({ cash: false, credit: false });
  const scrollRef = useRef<ScrollView>(null);
  const credit = mode === 'credit';
  const modeLabel = MODES[mode];
  const figures = useCardAssetLists(true);
  const { formatUsdAmount, toDisplayAmount, symbol } = useCardDisplayCurrency();
  const openSwap = useSwapState(state => state.actions.openSwap);
  const viewer = useWalletDepositViewer();
  const { usable, unavailable, suggestions, heldCount } = figures.lists[mode];
  const rulesFailed = credit ? figures.creditRulesFailed : figures.spendRulesFailed;
  const hasError = figures.walletUnread || rulesFailed;
  const isLoading = figures.isLoading || (credit && figures.isCreditLoading);
  const canShowAssets = !rulesFailed && !isLoading;
  const visibleSuggestions = expanded[mode]
    ? suggestions
    : suggestions.slice(0, SUGGESTION_PREVIEW_COUNT);

  const formatValue = (usd: number) =>
    usd > 0 && toDisplayAmount(usd) < 0.01 ? `<${symbol}0.01` : formatUsdAmount(usd);
  const rowBalance = ({ valueUsd, value, detail }: CardAssetRow) => ({
    value: valueUsd === undefined ? value : formatValue(valueUsd),
    detail,
  });

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      className="min-h-0 flex-1 bg-[#111111]"
    >
      <View className={cn(CONTENT_FRAME, 'gap-4 pb-3 pt-3')}>
        <View className="min-h-11 flex-row items-center gap-2">
          <View className="flex-1 items-start">
            <BackButton
              accessibilityLabel="Back"
              fallbackHref={path.CARD_INFO}
              variant="header"
              className="my-0 !h-11 !w-11"
            />
          </View>
          <Text
            accessibilityRole="header"
            className="shrink text-center text-[20px] font-semibold leading-6 text-white"
          >
            Card assets
          </Text>
          <View className="flex-1 items-end">
            {!credit && figures.canEditSpendOrder ? (
              <AssetAction
                label="Edit order"
                accessibilityLabel="Edit spend order"
                onPress={() => router.push(path.CARD_SPEND_ORDER)}
                emphasized
              />
            ) : null}
          </View>
        </View>

        <View accessibilityRole="tablist" className="flex-row rounded-full bg-[#2B2B2B] p-1">
          {TABS.map(tab => {
            const selected = mode === tab;
            return (
              <Pressable
                key={tab}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => {
                  if (selected) return;
                  scrollRef.current?.scrollTo({ y: 0, animated: false });
                  setMode(tab);
                }}
                className={cn(
                  'min-h-11 flex-1 items-center justify-center rounded-full px-2 py-2',
                  selected && 'bg-white',
                )}
              >
                <Text
                  className={cn(
                    'text-[16px] font-semibold leading-5',
                    selected ? 'text-black' : 'text-white',
                  )}
                >
                  {MODES[tab]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView ref={scrollRef} className="min-h-0 flex-1" showsVerticalScrollIndicator={false}>
        <View className={cn(CONTENT_FRAME, 'gap-6 pb-8 pt-4')}>
          {hasError || isLoading ? (
            <View className="flex-row items-center gap-3 rounded-2xl bg-[#202022] p-3.5">
              <Text
                accessibilityLiveRegion="polite"
                className="flex-1 text-[14px] leading-[18px] text-white/70"
              >
                {isLoading ? 'Loading card assets…' : 'Some card asset information is unavailable.'}
              </Text>
              {hasError && !isLoading ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={figures.retry}
                  hitSlop={6}
                  className="py-2 active:opacity-70"
                >
                  <Text className="text-[14px] font-semibold text-white">Try again</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {canShowAssets ? (
            <>
              <AssetSection
                title={`Works with ${modeLabel}`}
                emptyText={
                  usable.length === 0
                    ? hasError
                      ? 'No eligible assets in the balances we could load.'
                      : `You don’t hold any assets that work with ${modeLabel} yet.`
                    : undefined
                }
              >
                {usable.map(asset => (
                  <AssetRow key={asset.key} asset={asset} balance={rowBalance(asset)} />
                ))}
              </AssetSection>

              <AssetSection
                title={`Unavailable for ${modeLabel}`}
                emptyText={
                  unavailable.length === 0
                    ? hasError
                      ? 'No unavailable assets in the balances we could load.'
                      : heldCount > 0
                        ? `All your assets work with ${modeLabel}.`
                        : 'Your wallet is empty.'
                    : undefined
                }
              >
                {unavailable.map(asset => {
                  const input = asset.moveFrom;
                  return (
                    <AssetRow
                      key={asset.key}
                      asset={asset}
                      balance={rowBalance(asset)}
                      action={
                        input ? (
                          <AssetAction
                            label="Move"
                            accessibilityLabel={`Move ${asset.name} to Base`}
                            onPress={() =>
                              openSwap({
                                entryPoint: 'card_assets',
                                input,
                                output: CARD_ETH_ON_BASE,
                              })
                            }
                          />
                        ) : undefined
                      }
                    />
                  );
                })}
              </AssetSection>

              <AssetSection
                title="More assets to add"
                emptyText={
                  figures.walletUnread
                    ? 'Load all balances to see which eligible assets you don’t hold yet.'
                    : suggestions.length === 0
                      ? `No other assets are available for ${modeLabel}.`
                      : undefined
                }
              >
                {visibleSuggestions.map(asset => (
                  <AssetRow
                    key={asset.key}
                    asset={asset}
                    action={
                      asset.deposit ? (
                        <CardAssetAddButton
                          asset={asset.deposit}
                          name={asset.name}
                          source={credit ? 'credit_collateral' : 'card_assets_cash'}
                          viewer={viewer}
                        />
                      ) : undefined
                    }
                  />
                ))}
                {suggestions.length > SUGGESTION_PREVIEW_COUNT ? (
                  <>
                    <View className="mx-4 h-px bg-white/10" />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: expanded[mode] }}
                      onPress={() =>
                        setExpanded(current => ({ ...current, [mode]: !current[mode] }))
                      }
                      className="min-h-11 flex-row items-center justify-center gap-1 py-2 active:opacity-70"
                    >
                      <Text className="text-[14px] font-medium text-white/70">
                        {expanded[mode] ? 'See fewer' : `See all ${suggestions.length} assets`}
                      </Text>
                      {!expanded[mode] ? (
                        <ChevronRight size={14} color="#A3A3A3" accessible={false} />
                      ) : null}
                    </Pressable>
                  </>
                ) : null}
              </AssetSection>
            </>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
