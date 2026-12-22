import { Pressable, View } from 'react-native';
import { Image } from 'expo-image';

import { ExternalLink } from '@/components/ExternalLink';
import { Text } from '@/components/ui/text';
import { getAsset } from '@/lib/assets';

import { aiApiModelIsFree, formatAiApiRate } from './aiApiFormat';
import { getAntseedModelUrl } from './aiApiLinks';
import { chargedPair, tokenPrice, unitPriceLabel } from './aiApiPage';
import { AiApiCopyPill } from './AiApiPrimitives';

import type { AiApiModel } from '@/lib/types/ai-api';

export function PriceChevron({ open }: { open: boolean }) {
  return (
    <Image
      source={getAsset(
        open ? 'images/ai-api/page/price-up.svg' : 'images/ai-api/page/price-down.svg',
      )}
      style={{ width: 18, height: 18 }}
    />
  );
}

export const benchmarkPair = (model: AiApiModel) =>
  !model.unitPrices &&
  model.openRouterInputUsdPerMTok != null &&
  model.openRouterOutputUsdPerMTok != null
    ? tokenPrice(model.openRouterInputUsdPerMTok) +
      ' / ' +
      tokenPrice(model.openRouterOutputUsdPerMTok)
    : '—';

function Field({
  label,
  value,
  desktop = false,
  highlight = false,
}: {
  label: string;
  value: string;
  desktop?: boolean;
  highlight?: boolean;
}) {
  return (
    <View
      className={
        desktop ? 'flex-1 gap-2' : 'flex-row flex-wrap items-center justify-between gap-x-2 gap-y-1'
      }
    >
      <Text className={desktop ? 'text-[13px] text-white/65' : 'text-[14px] text-white/65'}>
        {label}
      </Text>
      <Text
        className={
          desktop
            ? 'text-[17px] font-semibold text-white'
            : highlight
              ? 'text-[14px] font-semibold text-brand'
              : 'text-[14px] font-semibold text-white'
        }
      >
        {value}
      </Text>
    </View>
  );
}
export default function AiApiModelDetails({
  model,
  rate,
  desktop = false,
}: {
  model: AiApiModel;
  rate: number;
  desktop?: boolean;
}) {
  const copy = (
    <AiApiCopyPill modelId text={model.id} accessibilityLabel={`Copy ${model.name} model ID`} />
  );
  const seller = model.sellerName ? (
    <Field label="Selected seller" value={model.sellerName} desktop={desktop} />
  ) : null;
  const prices = model.unitPrices?.length ? (
    <View className="flex-1 gap-2">
      {model.unitPrices.map((price, index) => (
        <Field
          key={index}
          desktop={desktop}
          label={
            Object.entries(price.match ?? {})
              .filter(([key]) => key !== 'model')
              .map(([key, value]) => `${key} ${value}`)
              .join(' · ') || 'Unit rate'
          }
          value={unitPriceLabel(price)}
        />
      ))}
    </View>
  ) : (
    <>
      <Field desktop={desktop} label="Input" value={tokenPrice(model.inputUsdPerMTok)} />
      {model.cachedInputUsdPerMTok != null ? (
        <Field
          desktop={desktop}
          label="Cached input"
          value={tokenPrice(model.cachedInputUsdPerMTok)}
        />
      ) : null}
      <Field desktop={desktop} label="Output" value={tokenPrice(model.outputUsdPerMTok)} />
    </>
  );
  const endpoint =
    model.serviceKind === 'image'
      ? '/v1/images/generations'
      : model.serviceKind === 'speech'
        ? '/v1/audio/speech'
        : model.serviceKind === 'decision'
          ? '/v1/systemone'
          : model.serviceKind === 'video'
            ? '/v1/video/queue'
            : undefined;
  const apiDetails = endpoint ? (
    <View className="gap-2">
      <Field desktop={desktop} label="API endpoint" value={endpoint} />
      {model.serviceKind === 'video' ? (
        <>
          <Field desktop={desktop} label="Retrieve video" value="/v1/video/retrieve" />
          <Field desktop={desktop} label="Queue header" value="Idempotency-Key" />
        </>
      ) : null}
      {model.voices?.length ? (
        <Field desktop={desktop} label="Voices" value={model.voices.join(', ')} />
      ) : null}
    </View>
  ) : null;
  const link = (
    <ExternalLink href={getAntseedModelUrl(model)} asChild>
      <Pressable className="flex-row items-center gap-1 self-start">
        <Text className="text-[14px] font-medium text-brand">View all sellers on AntSeed</Text>
        <Image
          source={getAsset('images/ai-api/page/price-external.svg')}
          style={{ width: 18, height: 18 }}
        />
      </Pressable>
    </ExternalLink>
  );
  if (desktop)
    return (
      <View className="mx-5 border-t border-white/10 xl:mx-7">
        <View className="flex-row gap-5 py-5">
          <View className="flex-[1.25] items-start gap-1">
            <Text className="text-[13px] text-white/65">Model ID</Text>
            {copy}
          </View>
          {seller}
          {prices}
          {apiDetails}
        </View>
        <View className="flex-row flex-wrap items-center justify-between gap-3 border-t border-white/10 py-5">
          <Text className="text-[14px] text-white/65">
            {aiApiModelIsFree(model)
              ? 'Free requests count toward your daily limit.'
              : model.unitPrices
                ? 'Your Wallet pays these unit rates for delivered media.'
                : 'Your Wallet pays these rates per 1M tokens.'}
            {rate > 0
              ? ` You get ${formatAiApiRate(rate)} back later, up to your monthly cap.`
              : ''}
          </Text>
          {link}
        </View>
      </View>
    );
  return (
    <View className="gap-5 pb-5">
      {!aiApiModelIsFree(model) ? (
        <View className="gap-2">
          {!model.unitPrices ? <Field label="OpenRouter" value={benchmarkPair(model)} /> : null}
          <Field
            label={rate ? `Solid after ${formatAiApiRate(rate)} back` : 'Solid'}
            value={chargedPair(model, rate)}
            highlight
          />
        </View>
      ) : null}
      <View className="gap-4 border-t border-white/10 pt-4">
        {copy}
        {seller}
        {apiDetails}
      </View>
      {!aiApiModelIsFree(model) ? (
        <View className="gap-2">
          <Text className="mb-1 text-[15px] font-semibold text-white">
            {model.unitPrices ? 'Wallet unit rates' : 'Wallet rates per 1M tokens'}
          </Text>
          {prices}
        </View>
      ) : null}
      <View className="border-t border-white/10 pt-4">{link}</View>
    </View>
  );
}
