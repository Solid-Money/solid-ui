import type { AiApiModel } from '@/lib/types/ai-api';

// fal's public text-to-video prices, checked on 2026-12-24. Each model ID
// maps directly to its pricing page at https://fal.ai/models/{id}.
// Seedance 2.0 uses 864 × 496 at 16:9, or 10,044 tokens per second.
const falPrices = new Map([
  ['fal-ai/kling-video/v3/pro/text-to-video', { usd: 0.112, settings: 'Audio off' }],
  ['alibaba/wan-3.0/text-to-video', { usd: 0.05, resolution: '480p', settings: '480p' }],
  [
    'bytedance/seedance-2.0/fast/text-to-video',
    { usd: 10.044 * 0.0112, resolution: '480p', settings: '480p · 16:9' },
  ],
  [
    'bytedance/seedance-2.0/text-to-video',
    { usd: 10.044 * 0.014, resolution: '480p', settings: '480p · 16:9' },
  ],
  [
    'bytedance/seedance-2.5/flash/text-to-video',
    { usd: 0.1345, resolution: '480p', settings: '480p · 16:9' },
  ],
  [
    'bytedance/seedance-2.5/text-to-video',
    { usd: 0.2205, resolution: '480p', settings: '480p · 16:9' },
  ],
  ['kling/v4/text-to-video', { usd: 0.157, settings: '720p · SDR' }],
  [
    'pixverse/v6/max/text-to-video',
    { usd: 0.054, resolution: '360p', settings: '360p · audio off' },
  ],
]);

/** Compare the lowest advertised wallet rate with fal for the same settings. */
export function videoComparison(model: AiApiModel) {
  const reference = falPrices.get(model.id);
  if (!reference || model.serviceKind !== 'video' || !model.unitPrices?.length) return;

  let base = 0;
  const variants = new Map<string, number>();
  for (const price of model.unitPrices) {
    if (price.unit !== 'video_seconds' || price.priceUsd <= 0) return;
    const match = price.match ?? {};
    if (Object.keys(match).some(key => key !== 'resolution' && key !== 'model')) return;
    if (match.resolution) {
      variants.set(match.resolution, (variants.get(match.resolution) ?? 0) + price.priceUsd);
    } else {
      base += price.priceUsd;
    }
  }
  // A flat rate is the cheapest when other resolutions add a surcharge.
  const walletPrice = reference.resolution ? variants.get(reference.resolution) : base;
  if (!walletPrice || (reference.resolution && base > 0)) return;
  if (Array.from(variants.values()).some(value => base + value < walletPrice)) return;

  const savings = 100 * (1 - walletPrice / reference.usd);
  return {
    price:
      (reference.settings.includes('16:9') ? '≈' : '') +
      '$' +
      Number(reference.usd.toFixed(4)) +
      ' / second',
    settings: reference.settings,
    url: 'https://fal.ai/models/' + model.id,
    savings: savings >= 0.001 ? Math.min(99.999, savings).toFixed(3) + '%' : null,
  };
}
