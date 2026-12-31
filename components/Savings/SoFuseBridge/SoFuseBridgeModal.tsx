import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownUp, ArrowLeftRight, ChevronRight } from 'lucide-react-native';
import { type Address, formatUnits, parseEther, parseUnits } from 'viem';
import { base, fuse } from 'viem/chains';
import { useBalance } from 'wagmi';

import Max from '@/components/Max';
import ResponsiveModal, { ModalState } from '@/components/ResponsiveModal';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { BRIDGE_TOKENS } from '@/constants/bridge';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import useBridgeSoFuse from '@/hooks/useBridgeSoFuse';
import useUser from '@/hooks/useUser';
import { useSoFuseBaseVaultBalance, useSoFuseVaultBalance } from '@/hooks/useVault';
import { track } from '@/lib/analytics';
import { EXPO_PUBLIC_FUSE_GAS_RESERVE } from '@/lib/config';
import { showFailureSheet } from '@/lib/errors';
import {
  coversBridgeFee,
  getSoFuseBridgeRoute,
  isSoFuseBaseConfigured,
  pickSoFuseBridgeSource,
  readSoFuseBridgeFee,
  SOFUSE_DECIMALS,
  type SoFuseChainId,
} from '@/lib/soFuseBase';
import { Status } from '@/lib/types';
import { cn } from '@/lib/utils';
import { formatTokenUnits } from '@/lib/utils/tokenUnits';

const OPEN_STATE: ModalState = { name: 'sofuse-bridge', number: 1 };
const CLOSE_STATE: ModalState = { name: 'close', number: 0 };

/** One share, for the fee shown before an amount is entered: the LayerZero fee does not vary with it. */
const ONE_SHARE = 10n ** BigInt(SOFUSE_DECIMALS);

const parseShares = (value: string): bigint | undefined => {
  const trimmed = value.trim();
  if (!/^\d*\.?\d*$/.test(trimmed) || !/\d/.test(trimmed)) return undefined;
  if ((trimmed.split('.')[1] ?? '').length > SOFUSE_DECIMALS) return undefined;
  try {
    return parseUnits(trimmed, SOFUSE_DECIMALS);
  } catch {
    return undefined;
  }
};

/**
 * An 18-decimal amount rounded to `digits` places, in bigint (never through a float). A positive
 * amount too small to show reads as "<0.0…1" rather than 0.
 */
const formatWei = (wei: bigint, digits: number, minimumFractionDigits = 0) => {
  const text = formatTokenUnits({ raw: wei, decimals: 18 }, digits, minimumFractionDigits);
  return wei > 0n && /^[0.,]+$/.test(text) ? `<0.${'0'.repeat(digits - 1)}1` : text;
};

/** soFUSE for display: four places, as the rest of the sheet shows it. */
const formatShares = (wei: bigint, digits = 4) => formatWei(wei, digits, 2);

/** A short native amount for the fee line: enough digits that a small ETH fee never reads 0. */
const formatFee = (fee: bigint, symbol: string) => {
  const digits = fee >= 10n ** 18n ? 2 : fee >= 10n ** 15n ? 5 : 8;
  return `${formatWei(fee, digits)} ${symbol}`;
};

const fuseReserve = (() => {
  try {
    return parseEther(EXPO_PUBLIC_FUSE_GAS_RESERVE);
  } catch {
    return 0n;
  }
})();

const ChainCard = ({
  label,
  chainId,
  detail,
}: {
  label: string;
  chainId: SoFuseChainId;
  detail?: string;
}) => (
  <View className="flex-row items-center justify-between rounded-2xl bg-card p-4">
    <View className="flex-row items-center gap-3">
      <Image
        source={BRIDGE_TOKENS[chainId]?.icon}
        style={{ width: 28, height: 28, borderRadius: 14 }}
        contentFit="contain"
      />
      <View>
        <Text className="text-sm text-muted-foreground">{label}</Text>
        <Text className="text-base font-semibold">{BRIDGE_TOKENS[chainId]?.name}</Text>
      </View>
    </View>
    {detail ? <Text className="text-sm text-muted-foreground">{detail}</Text> : null}
  </View>
);

const DetailRow = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <View className="flex-row items-center justify-between gap-2 py-2">
    <Text className="text-base text-muted-foreground">{label}</Text>
    {typeof value === 'string' ? <Text className="text-base font-semibold">{value}</Text> : value}
  </View>
);

/**
 * The form: pick the direction, enter soFUSE, see the network fee in the source chain's coin, and
 * move. Once the source transaction lands the form turns into an "on its way" note; the delivery
 * is followed in the background (see useBridgeSoFuse), so the sheet can be closed.
 */
const SoFuseBridgeForm = ({ onClose }: { onClose: () => void }) => {
  const { user } = useUser();
  const safe = user?.safeAddress as Address | undefined;
  const { data: fuseShares, isError: isFuseSharesError } = useSoFuseVaultBalance(safe as Address);
  const { data: baseShares, isError: isBaseSharesError } = useSoFuseBaseVaultBalance(
    safe as Address,
  );
  const [from, setFrom] = useState<SoFuseChainId | undefined>();
  const [amount, setAmount] = useState('');
  const { bridgeSoFuse, status, delivery, reset } = useBridgeSoFuse();

  // Open on the chain that holds the shares, once both balances are read (one that cannot be
  // read counts as none, so the form never waits forever). Set once: after that only the user's
  // switch changes it, so a balance that loads late (or refreshes mid-move) can never turn the
  // direction of a move already submitted.
  useEffect(() => {
    if (from !== undefined) return;
    const fuseRead = fuseShares ?? (isFuseSharesError ? 0n : undefined);
    const baseRead = baseShares ?? (isBaseSharesError ? 0n : undefined);
    if (fuseRead === undefined || baseRead === undefined) return;
    setFrom(pickSoFuseBridgeSource(fuseRead, baseRead));
  }, [from, fuseShares, baseShares, isFuseSharesError, isBaseSharesError]);

  const source = from ?? fuse.id;
  const route = getSoFuseBridgeRoute(source);
  const sourceShares = (source === fuse.id ? fuseShares : baseShares) ?? 0n;
  const reserve = source === fuse.id ? fuseReserve : 0n;

  const { data: nativeBalance } = useBalance({
    address: safe,
    chainId: source,
    query: { enabled: !!safe },
  });
  const fee = useQuery({
    queryKey: ['soFuseBridgeFee', source, safe],
    queryFn: () => readSoFuseBridgeFee(route, ONE_SHARE, safe as Address),
    enabled: !!safe && isSoFuseBaseConfigured,
    refetchInterval: 30_000,
    retry: 1,
  });

  const shares = parseShares(amount);
  const amountError =
    amount.trim() === ''
      ? undefined
      : shares === undefined
        ? 'Enter a valid amount'
        : shares <= 0n
          ? 'Amount must be greater than 0'
          : shares > sourceShares
            ? `You have ${formatShares(sourceShares)} soFUSE on ${route.fromChain.name}`
            : undefined;
  const feeShort =
    fee.data !== undefined &&
    nativeBalance !== undefined &&
    !coversBridgeFee(nativeBalance.value, fee.data, reserve);
  const isPending = status === Status.PENDING;
  // Not before the direction is set: until then the form only shows Fuse as a placeholder.
  const canSubmit =
    from !== undefined &&
    !!shares &&
    shares > 0n &&
    !amountError &&
    !feeShort &&
    fee.data !== undefined &&
    !isPending;

  const buttonText = isPending
    ? 'Moving…'
    : amountError
      ? amountError
      : !shares
        ? 'Enter an amount'
        : fee.isError
          ? 'Moving is not available yet'
          : feeShort
            ? `Not enough ${route.feeSymbol} for the fee`
            : `Move to ${route.toChain.name}`;

  const onSwap = () => {
    setFrom(source === fuse.id ? base.id : fuse.id);
    setAmount('');
    reset();
  };

  const onSubmit = async () => {
    if (!canSubmit || from === undefined) return;
    try {
      await bridgeSoFuse(from, amount.trim());
    } catch (error) {
      if (String(error).includes('cancelled')) return;
      void showFailureSheet(error, {
        action: 'bridge',
        details: { amount, token: 'soFUSE' },
      });
    }
  };

  if (status === Status.SUCCESS) {
    return (
      <View className="gap-6">
        <View className="items-center gap-3 rounded-2xl bg-card p-6">
          {delivery === 'delivered' ? null : <ActivityIndicator color="white" />}
          <Text className="text-center text-lg font-semibold">
            {delivery === 'delivered'
              ? `Your soFUSE is on ${route.toChain.name}`
              : `Moving ${amount} soFUSE to ${route.toChain.name}`}
          </Text>
          <Text className="text-center text-sm text-muted-foreground">
            {delivery === 'delivered'
              ? 'It keeps earning there, and you can withdraw it on either network.'
              : delivery === 'unconfirmed'
                ? 'This is taking longer than usual. It will arrive: follow it in Activity.'
                : 'It usually arrives within a few minutes. You can close this; it keeps earning on the way.'}
          </Text>
        </View>
        <Button variant="brand" className="h-12 rounded-2xl" onPress={onClose}>
          <Text className="text-base font-bold">Done</Text>
        </Button>
      </View>
    );
  }

  return (
    <View className="gap-4">
      <View className="gap-2">
        <ChainCard
          label="From"
          chainId={source}
          detail={from === undefined ? undefined : `${formatShares(sourceShares)} soFUSE`}
        />
        <View className="items-center">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Switch direction"
            onPress={onSwap}
            disabled={isPending || from === undefined}
            className="h-10 w-10 items-center justify-center rounded-full bg-[#303030] active:opacity-80"
          >
            <ArrowDownUp size={18} color="white" />
          </Pressable>
        </View>
        <ChainCard label="To" chainId={route.to} />
      </View>

      <View className="gap-2">
        <View className="flex-row items-center justify-between">
          <Text className="text-base font-medium opacity-70">Amount</Text>
          {sourceShares > 0n ? (
            <Max
              disabled={isPending}
              onPress={() => setAmount(formatUnits(sourceShares, SOFUSE_DECIMALS))}
            />
          ) : null}
        </View>
        <View className="flex-row items-center gap-2 rounded-2xl bg-card p-4">
          <TextInput
            className="flex-1 text-3xl font-semibold text-white web:focus:outline-none"
            placeholder="0.0"
            placeholderTextColor="#ffffff80"
            value={amount}
            onChangeText={setAmount}
            editable={!isPending}
            keyboardType="decimal-pad"
            returnKeyType="done"
          />
          <Text className="text-lg font-semibold">soFUSE</Text>
        </View>
      </View>

      <View className="rounded-2xl bg-card px-4 py-2">
        <DetailRow
          label="Network fee"
          value={
            fee.data !== undefined
              ? formatFee(fee.data, route.feeSymbol)
              : fee.isError
                ? '—'
                : 'Loading…'
          }
        />
        <DetailRow label="You receive" value={`${shares ? amount : '0'} soFUSE`} />
        <DetailRow label="Arrives" value="Usually within minutes" />
      </View>

      <Text className="text-sm text-muted-foreground">
        {feeShort && fee.data !== undefined
          ? `The fee is paid in ${route.feeSymbol} from your Solid wallet on ${route.fromChain.name}. You need ${formatFee(fee.data + reserve, route.feeSymbol)} there.`
          : `The fee is paid in ${route.feeSymbol} from your Solid wallet on ${route.fromChain.name}. Your soFUSE keeps earning on both networks.`}
      </Text>

      <Button variant="brand" className="h-12 rounded-2xl" onPress={onSubmit} disabled={!canSubmit}>
        <Text className="text-base font-bold">{buttonText.slice(0, 40)}</Text>
        {isPending ? <ActivityIndicator color="gray" /> : null}
      </Button>
    </View>
  );
};

/**
 * Moving soFUSE between Fuse and Base, from the FUSE Yield page. Controlled, and rendered by the
 * page outside its funded view: moving every share empties both balances for a moment (the source
 * refreshes before the destination), and the sheet showing that move must stay open through it.
 * Opened from {@link SoFuseBridgeRow}.
 */
export const SoFuseBridgeModal = ({
  isOpen,
  onOpenChange,
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}) => {
  if (!isSoFuseBaseConfigured) return null;
  return (
    <ResponsiveModal
      currentModal={OPEN_STATE}
      previousModal={CLOSE_STATE}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      trigger={null}
      title="Move soFUSE"
      contentKey="sofuse-bridge"
      contentClassName="md:max-w-md"
      shouldAnimate={false}
    >
      {/* Mounted only while open: a finished move never shows on the next open. */}
      {isOpen ? <SoFuseBridgeForm onClose={() => onOpenChange(false)} /> : null}
    </ResponsiveModal>
  );
};

/**
 * The FUSE Yield page's row into {@link SoFuseBridgeModal}: shown only in a build with Base
 * soFUSE, to someone holding soFUSE on either chain. Only this trigger hides when both balances
 * are zero; the sheet itself is the page's, so an open one stays.
 */
export const SoFuseBridgeRow = ({
  onPress,
  className,
}: {
  onPress: () => void;
  className?: string;
}) => {
  const { user } = useUser();
  const safe = user?.safeAddress as Address;
  const { data: fuseShares } = useSoFuseVaultBalance(safe);
  const { data: baseShares } = useSoFuseBaseVaultBalance(safe);
  const summary = useMemo(() => {
    const parts = [
      fuseShares ? `${formatShares(fuseShares, 2)} on Fuse` : undefined,
      baseShares ? `${formatShares(baseShares, 2)} on Base` : undefined,
    ].filter(Boolean);
    return parts.length ? `soFUSE ${parts.join(' · ')}` : undefined;
  }, [fuseShares, baseShares]);

  if (!isSoFuseBaseConfigured || (!fuseShares && !baseShares)) return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Move soFUSE between Fuse and Base"
      onPress={() => {
        track(TRACKING_EVENTS.SOFUSE_BRIDGE_OPENED, { source: 'yield_product' });
        onPress();
      }}
      className={cn(
        'mx-4 flex-row items-center gap-[14px] rounded-[20px] bg-[#1C1C1C] p-4 active:opacity-80',
        className,
      )}
    >
      <View className="h-10 w-10 items-center justify-center rounded-full bg-white/10">
        <ArrowLeftRight size={20} strokeWidth={1.75} color="#ffffff" />
      </View>
      <View className="min-w-0 flex-1 gap-[2px]">
        <Text className="text-[16px] font-semibold leading-[23px] text-white">
          Move between Fuse and Base
        </Text>
        {summary ? <Text className="text-[14px] leading-5 text-white/60">{summary}</Text> : null}
      </View>
      <ChevronRight size={16} strokeWidth={1.6} color="rgba(255,255,255,0.35)" />
    </Pressable>
  );
};

export default SoFuseBridgeModal;
