import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownUp, ArrowLeftRight, ChevronRight } from 'lucide-react-native';
import { type Address, formatEther, formatUnits, parseEther, parseUnits } from 'viem';
import { base, fuse } from 'viem/chains';
import { useBalance } from 'wagmi';

import Max from '@/components/Max';
import ResponsiveModal, { ModalState } from '@/components/ResponsiveModal';
import SlotTrigger from '@/components/SlotTrigger';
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
import { cn, formatNumber } from '@/lib/utils';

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

/** A short native amount for the fee line: enough digits that a small ETH fee never reads 0. */
const formatFee = (fee: bigint, symbol: string) => {
  const value = Number(formatEther(fee));
  const digits = value >= 1 ? 2 : value >= 0.001 ? 5 : 8;
  return `${value.toFixed(digits).replace(/\.?0+$/, '')} ${symbol}`;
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
  const { data: fuseShares } = useSoFuseVaultBalance(safe as Address);
  const { data: baseShares } = useSoFuseBaseVaultBalance(safe as Address);
  const [from, setFrom] = useState<SoFuseChainId | undefined>();
  const [amount, setAmount] = useState('');
  const { bridgeSoFuse, status, delivery, reset } = useBridgeSoFuse();

  // Open on the chain that holds the shares, once both balances are read.
  useEffect(() => {
    if (from !== undefined || fuseShares === undefined || baseShares === undefined) return;
    setFrom(pickSoFuseBridgeSource(fuseShares, baseShares));
  }, [from, fuseShares, baseShares]);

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
            ? `You have ${formatNumber(Number(formatUnits(sourceShares, SOFUSE_DECIMALS)), 4)} soFUSE on ${route.fromChain.name}`
            : undefined;
  const feeShort =
    fee.data !== undefined &&
    nativeBalance !== undefined &&
    !coversBridgeFee(nativeBalance.value, fee.data, reserve);
  const isPending = status === Status.PENDING;
  const canSubmit =
    !!shares && shares > 0n && !amountError && !feeShort && fee.data !== undefined && !isPending;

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
    if (!canSubmit) return;
    try {
      await bridgeSoFuse(source, amount.trim());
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
          detail={`${formatNumber(Number(formatUnits(sourceShares, SOFUSE_DECIMALS)), 4)} soFUSE`}
        />
        <View className="items-center">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Switch direction"
            onPress={onSwap}
            disabled={isPending}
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
 * Moving soFUSE between Fuse and Base, from the FUSE Yield page. Opened from {@link
 * SoFuseBridgeRow}, or any trigger passed in.
 */
export const SoFuseBridgeModal = ({ trigger }: { trigger: React.ReactNode }) => {
  const [isOpen, setIsOpen] = useState(false);
  // A fresh form each time it opens: a finished move never shows on the next open.
  const [session, setSession] = useState(0);

  return (
    <>
      <SlotTrigger
        onPress={() => {
          track(TRACKING_EVENTS.SOFUSE_BRIDGE_OPENED, { source: 'yield_product' });
          setSession(value => value + 1);
          setIsOpen(true);
        }}
      >
        {trigger}
      </SlotTrigger>
      <ResponsiveModal
        currentModal={OPEN_STATE}
        previousModal={CLOSE_STATE}
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        trigger={null}
        title="Move soFUSE"
        contentKey="sofuse-bridge"
        contentClassName="md:max-w-md"
        shouldAnimate={false}
      >
        {isOpen ? <SoFuseBridgeForm key={session} onClose={() => setIsOpen(false)} /> : null}
      </ResponsiveModal>
    </>
  );
};

/**
 * The FUSE Yield page's row into {@link SoFuseBridgeModal}: shown only in a build with Base
 * soFUSE, to someone holding soFUSE on either chain.
 */
export const SoFuseBridgeRow = ({ className }: { className?: string }) => {
  const { user } = useUser();
  const safe = user?.safeAddress as Address;
  const { data: fuseShares } = useSoFuseVaultBalance(safe);
  const { data: baseShares } = useSoFuseBaseVaultBalance(safe);
  const summary = useMemo(() => {
    const parts = [
      fuseShares ? `${formatNumber(Number(formatUnits(fuseShares, 18)), 2)} on Fuse` : undefined,
      baseShares ? `${formatNumber(Number(formatUnits(baseShares, 18)), 2)} on Base` : undefined,
    ].filter(Boolean);
    return parts.length ? `soFUSE ${parts.join(' · ')}` : undefined;
  }, [fuseShares, baseShares]);

  if (!isSoFuseBaseConfigured || (!fuseShares && !baseShares)) return null;

  return (
    <SoFuseBridgeModal
      trigger={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Move soFUSE between Fuse and Base"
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
            {summary ? (
              <Text className="text-[14px] leading-5 text-white/60">{summary}</Text>
            ) : null}
          </View>
          <ChevronRight size={16} strokeWidth={1.6} color="rgba(255,255,255,0.35)" />
        </Pressable>
      }
    />
  );
};

export default SoFuseBridgeModal;
