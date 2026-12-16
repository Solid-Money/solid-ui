import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

import { formatAiApiDiscount, formatAiApiRate } from './aiApiFormat';
import { AiApiModelTabs } from './AiApiIntroModels';
import AiApiModelLogo from './AiApiModelLogo';
import {
  catalogForPage,
  chargedPair,
  savingsPercent,
  tokenPair,
  tokenPrice as price,
} from './aiApiPage';
import { AiApiCopyPill } from './AiApiPrimitives';
import AiApiSellerOffers from './AiApiSellerOffers';

import type { AiApiModelTab } from './aiApiModelList';
import type { AiApiModel } from '@/lib/types/ai-api';

export function ModelLabel({
  model,
  caption,
  large,
}: {
  model: AiApiModel;
  caption?: string;
  large?: boolean;
}) {
  return (
    <View className="flex-1 flex-row items-center gap-3">
      <AiApiModelLogo model={model} size={large ? 38 : 32} />
      <View className="flex-1 gap-0.5">
        <Text className="text-[16px] font-semibold leading-[21px] text-[#faf6f0]">
          {model.name}
        </Text>
        <Text className="text-[13px] leading-[18px] text-white/55">
          {caption ?? (model.provider ? 'by ' + model.provider : model.id)}
        </Text>
      </View>
    </View>
  );
}

export function Saving({ model }: { model: AiApiModel }) {
  const percent = savingsPercent(model);
  if (!percent) return <Text className="text-white/50">—</Text>;
  return (
    <View
      accessibilityLabel={percent + '% input savings before cashback'}
      className="rounded-full bg-brand/[0.12] px-2.5 py-1"
    >
      <Text className="text-[13px] font-semibold leading-4 text-brand">
        {formatAiApiDiscount(percent)}
      </Text>
    </View>
  );
}

const PREVIEW_ROWS = 8;

/** Sort by combined charge, compare input rates before cashback. */
export default function AiApiPriceTable({
  models,
  rate,
  freeRequestsPerDay,
  capReached,
}: {
  models: AiApiModel[];
  rate: number;
  freeRequestsPerDay?: number;
  capReached?: boolean;
}) {
  const { paid, free } = catalogForPage(models);
  const [selected, setSelected] = useState<AiApiModelTab>('paid');
  const [all, setAll] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const isFree = !paid.length || (selected === 'free' && free.length > 0);
  const rows = isFree ? free : all ? paid : paid.slice(0, PREVIEW_ROWS);
  const percent = formatAiApiRate(rate);
  if (!models.length) return null;
  return (
    <View nativeID="ai-models" className="gap-8">
      <View className="flex-row flex-wrap items-center justify-between gap-5">
        <View className="gap-2.5">
          <Text
            accessibilityRole="header"
            className="text-[36px] font-semibold leading-[48px] tracking-[-0.8px] text-[#faf6f0] xl:text-[40px]"
          >
            {isFree ? `${free.length} models, free` : 'Compare model prices'}
          </Text>
          <Text className="text-[16px] leading-[23px] text-white/60">
            {isFree
              ? freeRequestsPerDay
                ? `No charge. Each account gets ${freeRequestsPerDay} free requests per day.`
                : 'No charge for input or output on the same API key.'
              : capReached
                ? 'You reached this month’s cashback cap. Prices per 1M tokens reflect what you pay now.'
                : rate
                  ? 'Per 1M tokens · Savings exclude cashback. Monthly caps apply.'
                  : 'Per 1M tokens · Savings compare input rates.'}
          </Text>
        </View>
        {paid.length && free.length ? (
          <View className="w-[332px] rounded-full bg-card">
            <AiApiModelTabs
              showFreeDot={false}
              tab={isFree ? 'free' : 'paid'}
              counts={{ paid: paid.length, free: free.length }}
              onSelect={tab => {
                setSelected(tab);
                setExpanded(null);
              }}
            />
          </View>
        ) : null}
      </View>
      <View className="overflow-hidden rounded-3xl bg-card">
        <View className="h-[54px] flex-row items-center bg-white/[0.03] px-5 xl:px-7">
          {[
            'Model',
            isFree ? 'Input' : 'OpenRouter in',
            isFree ? 'Output' : 'OpenRouter out',
            isFree ? 'Cost' : rate ? `Solid after ${percent} back` : 'You pay',
            isFree ? '' : 'Input savings',
          ].map((name, i) => (
            <Text
              key={i}
              className={cn(
                'text-[13px] text-white/55',
                [
                  'flex-[3]',
                  'flex-1 text-center',
                  'flex-1 text-center',
                  'flex-[2] text-center',
                  'flex-1 text-right',
                ][i],
              )}
            >
              {name}
            </Text>
          ))}
        </View>
        {rows.map(model => (
          <View key={model.id} className="border-b border-white/[0.06]">
            <Pressable
              accessibilityRole="button"
              aria-expanded={expanded === model.id}
              onPress={() => setExpanded(expanded === model.id ? null : model.id)}
              className="min-h-[68px] flex-row items-center px-5 py-3 web:hover:bg-white/[0.04] xl:px-7"
            >
              <View className="flex-[3] flex-row">
                <ModelLabel model={model} />
              </View>
              <Text className="flex-1 text-center text-[15px] text-white">
                {isFree ? 'Free' : price(model.openRouterInputUsdPerMTok)}
              </Text>
              <Text className="flex-1 text-center text-[15px] text-white">
                {isFree ? 'Free' : price(model.openRouterOutputUsdPerMTok)}
              </Text>
              <View className="flex-[2] items-center">
                <Text className="text-center text-[15px] font-semibold text-brand">
                  {isFree ? '$0.00' : tokenPair(model, rate)}
                </Text>
                {!isFree && rate > 0 ? (
                  <Text className="text-[12px] text-white/60">Charged {chargedPair(model)}</Text>
                ) : null}
              </View>
              <View className="flex-1 items-end">
                {isFree ? (
                  <Text className="rounded-full bg-brand/[0.12] px-3 py-1 text-[13px] font-semibold text-brand">
                    Free
                  </Text>
                ) : (
                  <Saving model={model} />
                )}
              </View>
            </Pressable>
            {expanded === model.id ? (
              <View className="flex-row items-center gap-3 px-7 pb-4">
                <Text selectable className="font-mono text-white/80">
                  {model.id}
                </Text>
                <AiApiCopyPill
                  compact
                  text={model.id}
                  accessibilityLabel={`Copy ${model.name} model ID`}
                />
                {!isFree && model.cachedInputUsdPerMTok != null ? (
                  <Text className="ml-auto text-white/60">
                    Cached input · {price(model.cachedInputUsdPerMTok)} per 1M
                  </Text>
                ) : null}
              </View>
            ) : null}
            {expanded === model.id ? (
              <View className="px-7">
                <AiApiSellerOffers model={model} />
              </View>
            ) : null}
          </View>
        ))}
        {!isFree && paid.length > PREVIEW_ROWS ? (
          <View className="items-center py-5">
            <Pressable
              accessibilityRole="button"
              aria-expanded={all}
              onPress={() => {
                setAll(!all);
                setExpanded(null);
              }}
              className="rounded-full bg-white/[0.08] px-6 py-3 web:hover:bg-white/15"
            >
              <Text className="text-[15px] font-medium text-white">
                {all ? 'Show fewer models' : `Show all ${paid.length} paid models`}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}
