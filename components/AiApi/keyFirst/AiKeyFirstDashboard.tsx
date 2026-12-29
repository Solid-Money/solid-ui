import { type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { CirclePause, Cpu, Info, KeyRound, Plus, ReceiptText, Terminal } from 'lucide-react-native';

import {
  formatAiApiLastUsed,
  formatAiApiMonth,
  formatAiApiShortDate,
  formatAiApiTokens,
  formatAiApiUsd,
} from '@/components/AiApi/aiApiFormat';
import {
  AI_API_AMBER,
  AI_API_BRAND,
  AI_API_ICON_STROKE,
  AiApiBanner,
  AiApiChip,
  AiApiDivider,
  AiApiGroup,
  AiApiIconTile,
  AiApiRow,
} from '@/components/AiApi/AiApiPrimitives';
import { DailyBars } from '@/components/Insights/SpendingBars';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

import type { AiKeyOverview } from '@/lib/api/ai-key';

const ICON = { size: 20, color: 'white', strokeWidth: AI_API_ICON_STROKE } as const;

const daysInMonth = (monthKey: string): number => {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
};

const WhiteButton = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Pressable
    accessibilityRole="button"
    onPress={onPress}
    className="mt-1.5 self-start rounded-full bg-white px-4 py-[9px] active:opacity-80"
  >
    <Text className="text-[14px] font-bold text-black">{label}</Text>
  </Pressable>
);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <View className="gap-3">
    <Text className="text-[16px] font-semibold text-white">{title}</Text>
    {children}
  </View>
);

/** The one thing to do next, if there is one. */
const Banner = ({ overview, onTopUp }: { overview: AiKeyOverview; onTopUp: () => void }) => {
  const { balanceUsd, minimumUsd, purchasedUsd, paused } = overview;
  if (paused) {
    return (
      <AiApiBanner
        icon={<CirclePause {...ICON} color={AI_API_AMBER} />}
        title="Your key is paused"
        body="Our team paused this key. Contact support to find out more."
      />
    );
  }
  if (purchasedUsd === 0) {
    return (
      <View className="w-full flex-row items-start gap-3 rounded-twice border border-brand/30 bg-brand/[0.08] p-4">
        <AiApiIconTile size={40} tone="brand">
          <KeyRound {...ICON} color={AI_API_BRAND} />
        </AiApiIconTile>
        <View className="flex-1 gap-1">
          <Text className="text-[16px] font-semibold text-white">
            Your key is ready. Top up to start.
          </Text>
          <Text className="text-[14px] leading-[19px] text-white/70">
            No account needed: this browser remembers your key. After you pay, the email you used on
            Stripe is how you get back in.
          </Text>
          <WhiteButton label="Top up" onPress={onTopUp} />
        </View>
      </View>
    );
  }
  if (balanceUsd < minimumUsd) {
    return (
      <AiApiBanner
        icon={<CirclePause {...ICON} color={AI_API_AMBER} />}
        title="Your agents are paused"
        body={`Your balance is under ${formatAiApiUsd(minimumUsd)}. Top up and they start again right away.`}
        actionLabel="Top up"
        onAction={onTopUp}
      />
    );
  }
  return null;
};

/** C1, C2 and D1: one key, its balance and what it has used. */
const AiKeyFirstDashboard = ({
  overview,
  desktop,
  onTopUp,
  onSetup,
  onHowItWorks,
}: {
  overview: AiKeyOverview;
  desktop: boolean;
  onTopUp: () => void;
  onSetup: () => void;
  onHowItWorks: () => void;
}) => {
  const { balanceUsd, minimumUsd, email, key, month, daily, topModels, paused } = overview;
  const totalDays = daysInMonth(month.key);
  const monthStart = `${month.key}-01T00:00:00Z`;
  const monthName = formatAiApiMonth(monthStart);
  const shortMonth = formatAiApiShortDate(monthStart).split(' ')[0];
  const column = cn('gap-5', desktop && 'lg:flex-1');

  return (
    <View className={cn('w-full gap-5', !desktop && 'px-4')}>
      {desktop ? (
        <View className="mb-2 flex-row items-center justify-between">
          <View className="gap-2">
            <Text
              accessibilityRole="header"
              className="text-[40px] font-semibold leading-[48px] tracking-[-0.8px] text-[#faf6f0]"
            >
              AI agents
            </Text>
            <Text className="text-[16px] text-white/60">
              {monthName} {month.key.slice(0, 4)}
            </Text>
          </View>
          <View className="flex-row gap-3">
            <Pressable
              accessibilityRole="button"
              onPress={onSetup}
              className="h-[52px] justify-center rounded-full bg-white/[0.08] px-6 active:opacity-70"
            >
              <Text className="text-[16px] font-medium text-white">Set up an agent</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onTopUp}
              className="h-[52px] flex-row items-center gap-2 rounded-full bg-brand px-6 active:opacity-70"
            >
              <Plus size={18} color="black" />
              <Text className="text-[16px] font-semibold text-black">Top up</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      <Banner overview={overview} onTopUp={onTopUp} />

      <View className={cn('gap-5', desktop && 'lg:flex-row lg:items-start')}>
        <View className={column}>
          <View className="items-center gap-1.5 rounded-twice bg-card px-5 py-7">
            <Text className="text-[15px] text-white/60">Balance</Text>
            <Text className="text-[44px] font-semibold text-white">
              {formatAiApiUsd(balanceUsd)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Top up your balance"
              onPress={onTopUp}
              className="rounded-full bg-white px-4 py-[9px] active:opacity-80"
            >
              <Text className="text-[14px] font-bold text-black">Top up</Text>
            </Pressable>
          </View>
          <View className="gap-3 rounded-twice bg-card p-4">
            <View className="flex-row items-center justify-between">
              <Text className="text-[14px] text-white/60">Daily spend</Text>
              <Text className="text-[14px] text-white/60">{monthName}</Text>
            </View>
            <DailyBars
              values={Array.from({ length: totalDays }, (_, day) => daily[day]?.spentUsd ?? 0)}
              lastDayIndex={Math.max(0, daily.length - 1)}
              startLabel={`${shortMonth} 1`}
              midLabel={`${shortMonth} 15`}
              endLabel={`${shortMonth} ${totalDays}`}
            />
          </View>
        </View>

        <View className={column}>
          <View className="gap-3 rounded-twice bg-card p-5">
            <Text className="text-[16px] font-semibold text-white">Spent this month</Text>
            <View className="flex-row items-baseline gap-2">
              <Text className="text-[30px] font-semibold text-[#faf6f0]">
                {formatAiApiUsd(month.spentUsd)}
              </Text>
              <Text className="text-[15px] text-white/60">
                {month.requests.toLocaleString('en-US')}{' '}
                {month.requests === 1 ? 'request' : 'requests'}
              </Text>
            </View>
            <Text className="text-[14px] leading-5 text-white/65">
              Prepaid, with no subscription. Requests stop when your balance is under{' '}
              {formatAiApiUsd(minimumUsd)}.
            </Text>
          </View>
          <Section title="API key">
            <AiApiGroup>
              <AiApiRow
                icon={<KeyRound {...ICON} />}
                title={`…${key.last4}`}
                subtitle={
                  key.lastUsedAt ? `Used ${formatAiApiLastUsed(key.lastUsedAt)}` : 'Not used yet'
                }
                trailing={
                  paused ? (
                    <AiApiChip label="Paused" tone="warning" />
                  ) : balanceUsd < minimumUsd ? (
                    <AiApiChip label="Needs balance" tone="warning" />
                  ) : null
                }
                onPress={onSetup}
              />
              <AiApiDivider />
              <AiApiRow
                icon={<ReceiptText {...ICON} />}
                title="Email"
                subtitle={email ?? 'Added when you first pay on Stripe'}
              />
            </AiApiGroup>
          </Section>
        </View>

        <View className={column}>
          <Section title="Top models this month">
            <AiApiGroup>
              {topModels.length ? (
                topModels.map((model, index) => (
                  <View key={model.model}>
                    {index > 0 ? <AiApiDivider /> : null}
                    <AiApiRow
                      icon={<Cpu {...ICON} />}
                      title={model.name}
                      subtitle={formatAiApiTokens(model.tokens)}
                      value={formatAiApiUsd(model.spentUsd)}
                    />
                  </View>
                ))
              ) : (
                <Text className="p-5 text-[14px] leading-5 text-white/60">
                  Your usage shows up here after the first request.
                </Text>
              )}
            </AiApiGroup>
          </Section>
          <AiApiGroup>
            <AiApiRow icon={<Terminal {...ICON} />} title="Set up an agent" onPress={onSetup} />
            <AiApiDivider />
            <AiApiRow icon={<Info {...ICON} />} title="How it works" onPress={onHowItWorks} />
          </AiApiGroup>
        </View>
      </View>
    </View>
  );
};

export default AiKeyFirstDashboard;
