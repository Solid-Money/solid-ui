import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

import { EMPTY_AI_API_FILTERS, filterAiApiModels } from './aiApiFilters';
import { aiApiModelIsFree, formatAiApiDiscount, formatAiApiRate } from './aiApiFormat';
import { AiApiModelTabs } from './AiApiIntroModels';
import AiApiModelDetails, { PriceChevron } from './AiApiModelDetails';
import AiApiModelLogo from './AiApiModelLogo';
import AiApiModelSearch from './AiApiModelSearch';
import {
  benchmarkPair,
  catalogForPage,
  chargedPair,
  priceReference,
  savingsPercent,
  searchModels,
} from './aiApiPage';
import { videoComparison } from './aiApiVideoComparison';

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

export function Saving({
  model,
  rate = 0,
  video,
}: {
  model: AiApiModel;
  rate?: number;
  video?: ReturnType<typeof videoComparison>;
}) {
  if (video?.savings) {
    return (
      <View className="items-end gap-1">
        <Text className="rounded-full bg-brand/[0.12] px-2.5 py-1 text-[13px] font-semibold text-brand">
          {video.savings} less
        </Text>
        <Text className="text-[12px] text-white/60">vs fal</Text>
      </View>
    );
  }
  if (video) return <Text className="text-white/50">—</Text>;
  const cashback = model.unitPrices?.length && rate > 0 ? formatAiApiRate(rate) + ' back' : null;
  const percent = savingsPercent(model);
  const label = cashback ?? (percent ? formatAiApiDiscount(percent) : null);
  if (!label) return <Text className="text-white/50">—</Text>;
  return (
    <View
      accessibilityLabel={cashback ?? percent + '% input savings before cashback'}
      className="rounded-full bg-brand/[0.12] px-2.5 py-1"
    >
      <Text className="text-[13px] font-semibold leading-4 text-brand">{label}</Text>
    </View>
  );
}

const PREVIEW_ROWS = 8;

/** Keep popularity order and compare input rates before cashback. */
export default function AiApiPriceTable({
  models,
  rate,
  freeRequestsPerDay,
  capReached,
  capped,
}: {
  models: AiApiModel[];
  rate: number;
  freeRequestsPerDay?: number;
  capReached?: boolean;
  capped: boolean;
}) {
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState(EMPTY_AI_API_FILTERS);
  const searched = searchModels(models, query);
  const { paid, free } = catalogForPage(filterAiApiModels(searched, filters));
  const [selected, setSelected] = useState<AiApiModelTab>('paid');
  const [all, setAll] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const isFree = (!paid.length && !!free.length) || (selected === 'free' && free.length > 0);
  const list = isFree ? free : paid;
  const hasUnits = list.some(model => model.unitPrices?.length);
  const unitsOnly = hasUnits && list.every(model => model.unitPrices?.length);
  const hasVideoPrices = list.some(model => videoComparison(model));
  const showReference = !unitsOnly || rate > 0 || hasVideoPrices;
  const rows = all ? list : list.slice(0, PREVIEW_ROWS);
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
          {!unitsOnly && (
            <Text className="text-[16px] leading-[23px] text-white/60">
              {isFree
                ? freeRequestsPerDay
                  ? `No charge. Each account gets ${freeRequestsPerDay} free requests per day.`
                  : 'No charge for input or output on the same API key.'
                : capReached
                  ? 'You reached this month’s cashback cap. Prices per 1M tokens reflect what you pay now.'
                  : rate
                    ? 'Input / output per 1M tokens. Savings compare input prices before cashback.'
                    : 'Input / output per 1M tokens. Savings compare input prices.'}
            </Text>
          )}
          {hasVideoPrices && (
            <Text className="text-[16px] leading-[23px] text-white/60">
              Video savings compare the lowest wallet price before cashback with fal’s list price.
            </Text>
          )}
          {hasUnits && (
            <Text className="text-[16px] leading-[23px] text-white/60">
              {unitsOnly && capReached ? 'You reached this month’s cashback cap. ' : ''}
              {rate ? 'Cashback applies to the wallet price. ' : ''}
              Expand a model to see its rates by size, quality or resolution.
            </Text>
          )}
        </View>
        {query.length ||
        filters.maker ||
        filters.capabilities.length ||
        (paid.length && free.length) ? (
          <View className="w-[332px] rounded-full bg-card">
            <AiApiModelTabs
              showFreeDot={false}
              tab={isFree ? 'free' : 'paid'}
              counts={{ paid: paid.length, free: free.length }}
              onSelect={tab => {
                setSelected(tab);
                setAll(false);
                setExpanded(null);
              }}
            />
          </View>
        ) : null}
      </View>
      <AiApiModelSearch
        models={models}
        labScope={searched.filter(model => aiApiModelIsFree(model) === isFree)}
        filters={filters}
        onFiltersChange={next => {
          setFilters(next);
          setExpanded(null);
          setAll(false);
        }}
        value={query}
        empty={!paid.length && !free.length}
        onChange={text => {
          setQuery(text);
          setExpanded(null);
          setAll(false);
        }}
      />
      {rows.length ? (
        <View className="overflow-hidden rounded-3xl bg-card">
          <View className="h-[54px] flex-row items-center bg-white/[0.03] px-5 xl:px-7">
            <Text className="flex-[3] text-[14px] text-white/65">Model</Text>
            {showReference && (
              <Text className="flex-[2] text-right text-[14px] text-white/65">
                {isFree
                  ? 'Input'
                  : unitsOnly && !hasVideoPrices
                    ? 'Wallet price'
                    : 'Reference price'}
              </Text>
            )}
            <Text className="flex-[2.4] text-right text-[14px] text-white/65">
              {isFree ? 'Output' : rate ? `Solid after ${percent} back` : 'You pay'}
            </Text>
            <Text className="flex-[1.5] text-right text-[14px] text-white/65">
              {isFree ? 'Cost' : hasUnits ? 'Savings' : 'Input savings'}
            </Text>
            <View className="w-12" />
          </View>
          {rows.map(model => {
            const open = expanded === model.id;
            const video = videoComparison(model);
            const source = video ? 'fal · ' + video.settings : priceReference(model)?.source;
            const showWalletPrice = !!model.unitPrices?.length && rate > 0 && !video;
            const reference =
              video?.price ?? (showWalletPrice ? chargedPair(model) : benchmarkPair(model));
            return (
              <View
                key={model.id}
                className={cn('border-b border-white/[0.06]', open && 'bg-[#232323]')}
              >
                <Pressable
                  accessibilityRole="button"
                  aria-expanded={open}
                  onPress={() => setExpanded(open ? null : model.id)}
                  className="min-h-[76px] flex-row items-center px-5 py-3 web:hover:bg-white/[0.04] xl:px-7"
                >
                  <View className="flex-[3] flex-row">
                    <ModelLabel model={model} caption={model.provider || model.id} />
                  </View>
                  {showReference && (
                    <View className="flex-[2] items-end gap-0.5">
                      <Text className="text-right text-[15px] font-medium text-white xl:text-[16px]">
                        {isFree ? '$0' : reference}
                      </Text>
                      {!isFree &&
                      (source || ((!unitsOnly || hasVideoPrices) && showWalletPrice)) ? (
                        <Text className="text-[13px] text-white/60">
                          {source ?? 'Wallet price'}
                        </Text>
                      ) : null}
                    </View>
                  )}
                  <Text className="flex-[2.4] pl-3 text-right text-[15px] font-semibold text-brand xl:text-[16px]">
                    {isFree ? '$0' : chargedPair(model, rate)}
                  </Text>
                  <View className="flex-[1.5] items-end">
                    {isFree ? (
                      <Text className="rounded-full bg-brand/[0.12] px-3 py-1 text-[13px] font-semibold text-brand">
                        Free
                      </Text>
                    ) : (
                      <Saving model={model} rate={rate} video={video} />
                    )}
                  </View>
                  <View className="w-12 items-end">
                    <PriceChevron open={open} />
                  </View>
                </Pressable>
                {open ? (
                  <AiApiModelDetails
                    desktop
                    capped={capped}
                    dailyLimit={freeRequestsPerDay}
                    model={model}
                    rate={isFree ? 0 : rate}
                  />
                ) : null}
              </View>
            );
          })}
          {list.length > PREVIEW_ROWS ? (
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
                  {all
                    ? 'Show fewer models'
                    : `Show all ${list.length} ${isFree ? 'free' : 'paid'} models`}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
