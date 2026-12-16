import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';

import { Text } from '@/components/ui/text';

import { getAntseedModelUrl } from './aiApiLinks';
import { tokenPrice } from './aiApiPage';

import type { AiApiModel } from '@/lib/types/ai-api';

type Listing = {
  seller_name: string;
  model: string;
  advertised_as: string;
  live: boolean;
  input_usd_per_m: number;
  cached_input_usd_per_m?: number;
  output_usd_per_m: number;
  list_source?: string;
  save_pct?: number;
  free: boolean;
};

async function offersFor(slug: string, signal: AbortSignal) {
  const res = await fetch(
    'https://antseedstats.com/api/v1/prices?limit=1000&model=' + encodeURIComponent(slug),
    { credentials: 'omit', referrerPolicy: 'no-referrer', signal },
  );
  if (!res.ok) throw Error('Seller quotes unavailable');
  const rows: Listing[] = (await res.json()).data.listings;
  return rows
    .filter(
      r =>
        r?.live &&
        (r.model === slug || r.advertised_as === slug) &&
        [r.input_usd_per_m, r.output_usd_per_m].every(v => Number.isFinite(v) && v >= 0),
    )
    .sort(
      (a, b) => a.input_usd_per_m - b.input_usd_per_m || a.output_usd_per_m - b.output_usd_per_m,
    );
}

export default function AiApiSellerOffers({ model }: { model: AiApiModel }) {
  const [open, setOpen] = useState(false);
  const slug = getAntseedModelUrl(model).split('/models/')[1] ?? model.id;
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: ['antseed-offers', slug],
    queryFn: ({ signal }) => offersFor(slug, signal),
    enabled: open,
    staleTime: 30000,
    refetchInterval: 60000,
    retry: 1,
  });
  const cell = 'flex-1 text-right text-[12px] text-white/85';
  return (
    <View className="gap-2 pb-4">
      {model.networkPricing ? (
        <Text className="text-[13px] text-white/75">
          {model.sellerName ? 'Selected seller · ' + model.sellerName + '\n' : ''}Lowest eligible
          total for 1M input and 1M output tokens. A higher rate pauses this model on your key.
        </Text>
      ) : null}
      <Pressable accessibilityRole="button" aria-expanded={open} onPress={() => setOpen(!open)}>
        <Text className="text-[14px] font-medium text-brand">
          {open ? 'Hide seller prices' : 'Compare live AntSeed sellers'}
        </Text>
      </Pressable>
      {open ? (
        <>
          <Text className="text-[13px] text-white/70">
            Seller offers per 1M tokens. Solid bills the amount marked “Charged” for paid models.
            You can’t choose a seller. Savings compare input prices with OpenRouter.
          </Text>
          {isError ? (
            <Pressable accessibilityRole="button" onPress={() => refetch()}>
              <Text className="text-brand">Prices unavailable · Retry</Text>
            </Pressable>
          ) : !data?.length ? (
            <Text className="text-white/65">
              {isFetching ? 'Loading prices…' : 'No matching live offers.'}
            </Text>
          ) : (
            <ScrollView style={{ maxHeight: 290 }} nestedScrollEnabled>
              <View className="flex-row gap-1 py-2">
                <Text className="hidden w-[29%] text-[12px] text-white/60 md:flex">Seller</Text>
                {['Input', 'Cached', 'Output', 'Save'].map(s => (
                  <Text key={s} className={cell}>
                    {s}
                  </Text>
                ))}
              </View>
              {data.map((r, i) => {
                const free = r.free && !r.input_usd_per_m && !r.output_usd_per_m;
                const save = r.list_source === 'openrouter' ? (free ? 100 : r.save_pct) : undefined;
                return (
                  <View
                    key={i}
                    className="flex-col gap-1 border-t border-white/10 py-2 md:flex-row md:items-center"
                  >
                    <Text className="text-[12px] font-medium text-white md:w-[29%]">
                      {r.seller_name || 'Unnamed'}
                    </Text>
                    <View className="flex-row gap-1 md:flex-1">
                      {[r.input_usd_per_m, r.cached_input_usd_per_m, r.output_usd_per_m].map(
                        (v, j) => (
                          <Text key={j} className={cell}>
                            {free && !v ? 'Free' : tokenPrice(v)}
                          </Text>
                        ),
                      )}
                      <Text className={cell}>
                        {typeof save === 'number' && save > 0 && save <= 100 ? save + '%' : '—'}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </>
      ) : null}
    </View>
  );
}
