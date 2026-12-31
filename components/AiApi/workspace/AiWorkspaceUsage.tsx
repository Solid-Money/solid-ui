import { type ReactNode } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, View } from 'react-native';
import { Image } from 'expo-image';
import { ArrowUpRight, CreditCard, Gift } from 'lucide-react-native';

import {
  aiApiKeepsMinimum,
  formatAiApiLongDate,
  formatAiApiMonth,
  formatAiApiShortDate,
  formatAiApiUsd,
} from '@/components/AiApi/aiApiFormat';
import AiApiModelLogo from '@/components/AiApi/AiApiModelLogo';
import { Problem, useAction } from '@/components/AiApi/AiKeySheets';
import { DailyBars } from '@/components/Insights/SpendingBars';
import { Text } from '@/components/ui/text';
import { type AiKeyPayment, fetchAiKeyReceipt } from '@/lib/api/ai-key';
import { type AssetPath, getAsset } from '@/lib/assets';

import {
  webLink,
  WorkspaceHeading,
  WorkspaceLine,
  WorkspaceNote,
  WorkspaceRows,
} from './AiWorkspaceParts';
import { useAiKeyPayments } from './useAiKeyLists';

import type { AiWorkspaceContext } from './AiWorkspace';

const PAYMENT_LABELS: Record<string, string> = {
  top_up: 'Top up by card',
  bonus: 'First top-up bonus',
  refund: 'Refund',
  refund_failed: 'Refund returned to your balance',
  dispute: 'Payment disputed with your bank',
  dispute_won: 'Dispute settled, returned to your balance',
};

/** The server lists the last 50: at that many, there may be more. */
const PAYMENTS_LISTED = 50;

const paymentLabel = ({ type, description, amountUsd }: AiKeyPayment): string => {
  if (type === 'top_up' && description) return `Top up · ${description}`;
  // Goes with a payment that was refunded or disputed.
  if (type === 'bonus' && amountUsd < 0) return 'First top-up bonus taken back';
  return PAYMENT_LABELS[type] ?? 'Balance change';
};

const COINS: [RegExp, AssetPath][] = [
  [/\bUSDC\b/, 'images/ai-api/pay/usdc.svg'],
  [/\bUSDT\b/, 'images/ai-api/pay/usdt.svg'],
  [/\bETH\b/, 'images/ai-api/pay/eth.svg'],
  [/\bBTC\b/, 'images/ai-api/pay/btc.svg'],
];

const signed = (amountUsd: number) =>
  `${amountUsd < 0 ? '−' : '+'}${formatAiApiUsd(Math.abs(amountUsd))}`;

const daysInMonth = (monthKey: string): number => {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
};

const Stat = ({ label, value, note }: { label: string; value: string; note: string }) => (
  <View className="min-w-[200px] flex-1 gap-1 rounded-twice bg-card px-6 py-5">
    <Text className="text-[14px] text-white/60">{label}</Text>
    <Text className="text-[32px] font-semibold leading-[40px] text-white">{value}</Text>
    <Text className="text-[14px] leading-5 text-white/60">{note}</Text>
  </View>
);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <View className="gap-3">
    <Text accessibilityRole="header" className="text-[17px] font-semibold text-white">
      {title}
    </Text>
    {children}
  </View>
);

const Payment = ({ payment, secret }: { payment: AiKeyPayment; secret: string }) => {
  const { description, url, receiptId } = payment;
  const coin = COINS.find(([name]) => name.test(description ?? ''))?.[1];
  const receipt = useAction(async () => {
    // Opened first: a browser blocks a tab that comes after waiting.
    const tab = window.open('', '_blank');
    try {
      const { url } = await fetchAiKeyReceipt(secret, receiptId!);
      if (!tab) return void (await Linking.openURL(url));
      tab.opener = null;
      tab.location.href = url;
    } catch (error) {
      tab?.close();
      throw error;
    }
  });
  return (
    <View className="gap-2 px-[18px] py-3.5 md:px-6">
      <View className="flex-row items-center gap-3">
        {coin ? (
          <Image source={getAsset(coin)} style={{ width: 32, height: 32 }} contentFit="contain" />
        ) : payment.type === 'bonus' ? (
          <View className="h-8 w-8 items-center justify-center rounded-full bg-brand/15">
            <Gift size={16} color="#94F27F" />
          </View>
        ) : (
          <View className="h-8 w-8 items-center justify-center rounded-full bg-white/[0.08]">
            <CreditCard size={16} color="white" />
          </View>
        )}
        <View className="flex-1 gap-0.5">
          <Text className="text-[15px] font-medium text-white">{paymentLabel(payment)}</Text>
          <Text className="text-[13px] text-white/55">
            {payment.type === 'bonus' ? 'API credit · ' : ''}
            {formatAiApiLongDate(payment.createdAt)}
          </Text>
        </View>
        <Text
          className="text-[15px] font-semibold"
          style={{ color: payment.amountUsd < 0 ? '#FFFFFF' : '#94F27F' }}
        >
          {signed(payment.amountUsd)}
        </Text>
        <View className="w-[76px] items-end">
          {url ? (
            <Pressable
              {...webLink(url)}
              accessibilityLabel={`Receipt for ${formatAiApiUsd(payment.amountUsd)}`}
              className="h-10 flex-row items-center gap-1.5 active:opacity-70"
            >
              <Text className="text-[14px] font-semibold text-white">Receipt</Text>
              <ArrowUpRight size={14} color="white" />
            </Pressable>
          ) : receiptId ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Receipt for ${formatAiApiUsd(payment.amountUsd)}`}
              disabled={receipt.isPending}
              onPress={() => receipt.mutate(undefined)}
              className="h-10 flex-row items-center gap-1.5 active:opacity-70"
            >
              {receipt.isPending ? (
                <ActivityIndicator size="small" color="white" />
              ) : (
                <>
                  <Text className="text-[14px] font-semibold text-white">Receipt</Text>
                  <ArrowUpRight size={14} color="white" />
                </>
              )}
            </Pressable>
          ) : null}
        </View>
      </View>
      <Problem>{receipt.message}</Problem>
    </View>
  );
};

/** What is left, where it went and what was paid. */
const AiWorkspaceUsage = ({
  context: { secret, overview, models },
  notices,
}: {
  context: AiWorkspaceContext;
  notices: ReactNode;
}) => {
  const { month, daily, topModels, balanceUsd, minimumUsd, purchasedUsd } = overview;
  const payments = useAiKeyPayments(secret, purchasedUsd);
  const rows = payments.data ?? [];
  // What it all came to, for someone who was given more than they paid.
  const totalAdded =
    rows.length < PAYMENTS_LISTED && rows.some(({ type }) => type === 'bonus')
      ? rows.reduce((sum, { amountUsd }) => sum + amountUsd, 0)
      : null;
  const totalDays = daysInMonth(month.key);
  const monthStart = `${month.key}-01T00:00:00Z`;
  const shortMonth = formatAiApiShortDate(monthStart).split(' ')[0];

  return (
    <ScrollView className="flex-1" contentContainerClassName="px-4 pb-14 pt-5 md:px-10 md:pt-11">
      <View className="mx-auto w-full max-w-[960px] gap-6">
        <WorkspaceHeading title="Usage and payments" body="Chat and API spending in one place." />
        {notices}
        <View className="flex-row flex-wrap gap-4">
          <Stat
            label="Balance"
            value={formatAiApiUsd(balanceUsd)}
            note={
              aiApiKeepsMinimum(minimumUsd)
                ? `Requests stop under ${formatAiApiUsd(minimumUsd)}`
                : 'Requests stop at $0.00'
            }
          />
          <Stat
            label={`Spent in ${formatAiApiMonth(monthStart)}`}
            value={formatAiApiUsd(month.spentUsd)}
            note={`${month.requests.toLocaleString('en-US')} ${month.requests === 1 ? 'request' : 'requests'}`}
          />
        </View>
        {month.requests > 0 ? (
          <Section title="Daily spend">
            <View className="rounded-twice bg-card p-5">
              <DailyBars
                values={Array.from({ length: totalDays }, (_, day) => daily[day]?.spentUsd ?? 0)}
                lastDayIndex={Math.max(0, daily.length - 1)}
                startLabel={`${shortMonth} 1`}
                midLabel={`${shortMonth} 15`}
                endLabel={`${shortMonth} ${totalDays}`}
              />
            </View>
          </Section>
        ) : null}
        <Section title="Models">
          <WorkspaceRows>
            {topModels.length ? (
              topModels.map((used, index) => (
                <View key={used.model}>
                  {index > 0 ? <WorkspaceLine /> : null}
                  <View className="flex-row items-center gap-3 px-[18px] py-3.5 md:px-6">
                    <AiApiModelLogo
                      size={28}
                      model={
                        models.find(({ id }) => id === used.model) ?? {
                          id: used.model,
                          name: used.name,
                          provider: null,
                          logoUrl: null,
                        }
                      }
                    />
                    <Text className="flex-1 text-[15px] font-medium text-white" numberOfLines={1}>
                      {used.name}
                    </Text>
                    <Text className="text-[14px] text-white/70">
                      {used.requests.toLocaleString('en-US')}{' '}
                      {used.requests === 1 ? 'request' : 'requests'}
                    </Text>
                    <Text className="w-[72px] text-right text-[15px] font-semibold text-white">
                      {formatAiApiUsd(used.spentUsd)}
                    </Text>
                  </View>
                </View>
              ))
            ) : (
              <WorkspaceNote>Your usage shows up here after the first request.</WorkspaceNote>
            )}
          </WorkspaceRows>
        </Section>
        <Section title="Payments">
          <WorkspaceRows>
            {rows.length ? (
              rows.map((payment, index) => (
                <View key={payment.id}>
                  {index > 0 ? <WorkspaceLine /> : null}
                  <Payment payment={payment} secret={secret} />
                </View>
              ))
            ) : (
              <WorkspaceNote onRetry={payments.error ? () => void payments.refetch() : undefined}>
                {payments.error
                  ? 'We couldn’t load your payments.'
                  : payments.data
                    ? 'No payments yet.'
                    : 'Loading your payments…'}
              </WorkspaceNote>
            )}
            {totalAdded === null ? null : (
              <View className="flex-row items-center justify-between gap-3 bg-brand/10 px-[18px] py-3.5 md:px-6">
                <Text className="text-[15px] font-medium text-white">Total added</Text>
                <Text className="text-[15px] font-semibold" style={{ color: '#94F27F' }}>
                  {formatAiApiUsd(totalAdded)}
                </Text>
              </View>
            )}
          </WorkspaceRows>
        </Section>
      </View>
    </ScrollView>
  );
};

export default AiWorkspaceUsage;
