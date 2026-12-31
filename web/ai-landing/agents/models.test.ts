import { groupModels, hasFirstTopUpBonus, mediaRate } from './models';
import { guide, setupLine, skillMarkdown, skillPath } from './skill';

import type { AiApiModel } from '@/lib/types/ai-api';

const model: AiApiModel = {
  id: 'glm-5.3-flash',
  name: 'GLM',
  provider: null,
  logoUrl: null,
  inputUsdPerMTok: 0.5,
  outputUsdPerMTok: 1,
  openRouterInputUsdPerMTok: 1,
  openRouterOutputUsdPerMTok: 2,
  officialInputUsdPerMTok: null,
  officialOutputUsdPerMTok: null,
};
it('groups the live catalog by service, including free text and optional decisions', () => {
  const groups = groupModels([
    model,
    { ...model, free: true },
    { ...model, serviceKind: 'image' },
    { ...model, serviceKind: 'decision' },
  ]);
  expect(groups.text).toHaveLength(2);
  expect(groups.image).toHaveLength(1);
  expect(groups.audio).toHaveLength(0);
  expect(groups.decision).toHaveLength(1);
});
it('scales character rates and adds resolution surcharges to the base price', () => {
  expect(
    mediaRate('audio', {
      ...model,
      serviceKind: 'audio',
      unitPrices: [{ unit: 'input_characters', priceUsd: 0.00000191 }],
    })?.price,
  ).toBeCloseTo(1.91);
  expect(
    mediaRate('video', {
      ...model,
      serviceKind: 'video',
      unitPrices: [
        { unit: 'video_seconds', priceUsd: 0.000018 },
        { unit: 'video_seconds', priceUsd: 0.0000089, match: { resolution: '1080p' } },
      ],
    }),
  ).toEqual({ price: 0.000018, variable: true });
  expect(
    mediaRate('image', {
      ...model,
      serviceKind: 'image',
      unitPrices: [
        { unit: 'output_images', priceUsd: 0.01, match: { size: '1k' } },
        { unit: 'output_images', priceUsd: 0.02, match: { size: '2k' } },
      ],
    }),
  ).toEqual({ price: 0.01, variable: true });
  expect(
    mediaRate('video', {
      ...model,
      serviceKind: 'video',
      unitPrices: [{ unit: 'video_generations', priceUsd: 2 }],
    }),
  ).toBeUndefined();
});
it('only advertises the approved bonus for the matching live offer', () => {
  const offer = {
    available: true,
    optionsUsd: [10, 25],
    firstTopUpBonus: { bonusUsd: 5, minimumUsd: 25 },
  };
  expect(hasFirstTopUpBonus(offer)).toBe(true);
  expect(hasFirstTopUpBonus({ ...offer, firstTopUpBonus: null })).toBe(false);
  expect(hasFirstTopUpBonus({ ...offer, firstTopUpBonus: { bonusUsd: 5, minimumUsd: 50 } })).toBe(
    false,
  );
  expect(hasFirstTopUpBonus({ ...offer, available: false })).toBe(false);
  expect(hasFirstTopUpBonus({ ...offer, optionsUsd: [10] })).toBe(false);
});
it('links to the same public instructions the reader shows, without embedding a key', () => {
  const origin = 'https://app.solid.xyz';
  expect(setupLine(origin)).toBe('Set up Solid for me: ' + origin + skillPath);
  expect(setupLine(origin)).not.toMatch(/[\r\n]/);
  expect(skillMarkdown).not.toContain('sk_solid_ai_');
  for (const { heading, text } of guide)
    expect(skillMarkdown).toContain('## ' + heading + '\n\n' + text);
  for (const agent of ['Claude Code', 'Codex', 'OpenCode', 'OpenClaw', 'Other agents'])
    expect(skillMarkdown).toContain('## ' + agent + '\n');
  expect(skillMarkdown).toContain('Never ask for the key in chat');
  expect(skillMarkdown).toContain('Ask before restarting');
});
