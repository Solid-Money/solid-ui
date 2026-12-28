// @lobehub/icons-static-png 2.13.0, dark variants. MIT license in assets/ai-brands.
const BRANDS = [
  [/^deepseek(?=$|[- .0-9])/, 'DeepSeek', () => require('@/assets/ai-brands/deepseek.png')],
  [
    /^(?:openai|gpt|o[134])(?=$|[- .0-9])/,
    'OpenAI',
    () => require('@/assets/ai-brands/openai.png'),
  ],
  [
    /^(?:claude|anthropic|opus|sonnet|haiku)(?=$|[- .0-9])/,
    'Anthropic',
    () => require('@/assets/ai-brands/claude.png'),
  ],
  [/^gemini(?=$|[- .0-9])/, 'Google', () => require('@/assets/ai-brands/gemini.png')],
  [/^(?:google|gemma)(?=$|[- .0-9])/, 'Google', () => require('@/assets/ai-brands/google.png')],
  [/^qwen(?=$|[- .0-9])/, 'Alibaba', () => require('@/assets/ai-brands/qwen.png')],
  [
    /^(?:alibaba|z[- ]image|wan)(?=$|[- .0-9])/,
    'Alibaba',
    () => require('@/assets/ai-brands/alibaba-color.png'),
  ],
  [
    /^(?:flux|bfl)(?=$|[- .0-9])/,
    'Black Forest Labs',
    () => require('@/assets/ai-brands/flux.png'),
  ],
  [/^ideogram(?=$|[- .0-9])/, 'Ideogram', () => require('@/assets/ai-brands/ideogram.png')],
  [/^krea(?=$|[- .0-9])/, 'Krea', () => require('@/assets/ai-brands/krea.png')],
  [/^luma(?=$|[- .0-9])/, 'Luma AI', () => require('@/assets/ai-brands/luma-color.png')],
  [/^recraft(?=$|[- .0-9])/, 'Recraft', () => require('@/assets/ai-brands/recraft.png')],
  [
    /^nano[- ]banana(?=$|[- .0-9])/,
    'Google',
    () => require('@/assets/ai-brands/nanobanana-color.png'),
  ],
  // ImagineArt's icon from imagine.art. Community models use their creators' profile images
  // from huggingface.co/lodestones and civitai.com/models/827184 and /models/573152.
  [/^imagineart(?=$|[- .0-9])/, 'ImagineArt', () => require('@/assets/ai-brands/imagineart.png')],
  [/^chroma(?=$|[- .0-9])/, 'Lodestones', () => require('@/assets/ai-brands/chroma.png')],
  [/^wai[- ]illustrious(?=$|[- .0-9])/, 'WAI0731', () => require('@/assets/ai-brands/wai.png')],
  [/^lustify(?=$|[- .0-9])/, 'coyotte', () => require('@/assets/ai-brands/lustify.png')],
  [/^(?:glm|z-ai)(?=$|[- .0-9])/, 'Zhipu AI (Z.ai)', () => require('@/assets/ai-brands/zai.png')],
  [/^minimax(?=$|[- .0-9])/, 'MiniMax', () => require('@/assets/ai-brands/minimax.png')],
  [/^(?:grok|xai)(?=$|[- .0-9])/, 'xAI', () => require('@/assets/ai-brands/grok.png')],
  [/^(?:kimi|moonshot)(?=$|[- .0-9])/, 'Moonshot AI', () => require('@/assets/ai-brands/kimi.png')],
  [/^(?:llama|meta|muse)(?=$|[- .0-9])/, 'Meta', () => require('@/assets/ai-brands/meta.png')],
  [
    /^(?:mistral|mixtral)(?=$|[- .0-9])/,
    'Mistral AI',
    () => require('@/assets/ai-brands/mistral.png'),
  ],
  [/^(?:nvidia|nemotron)(?=$|[- .0-9])/, 'NVIDIA', () => require('@/assets/ai-brands/nvidia.png')],
  [/^(?:xiaomi|mimo)(?=$|[- .0-9])/, 'Xiaomi', () => require('@/assets/ai-brands/xiaomimimo.png')],
  [/^(?:paddleocr|baidu)(?=$|[- .0-9])/, 'Baidu', () => require('@/assets/ai-brands/baidu.png')],
  [/^(?:hy4|hunyuan)(?=$|[- .0-9])/, 'Tencent', () => require('@/assets/ai-brands/hunyuan.png')],
  [/^(?:amazon|ergo)(?=$|[- .0-9])/, 'Amazon', () => require('@/assets/ai-brands/aws.png')],
  [
    /^(?:seed|seedream|bytedance)(?=$|[- .0-9])/,
    'ByteDance',
    () => require('@/assets/ai-brands/bytedance.png'),
  ],
  [/^venice(?=$|[- .0-9])/, 'Venice', () => require('@/assets/ai-brands/venice.png')],
  [/^aion[- ]/, 'Aion Labs', () => require('@/assets/ai-brands/aionlabs.png')],
  // Brand icons from abliteration.ai/favicon-16x16.png and thinkingmachines.ai/images/apple-touch-icon.png.
  [/^abliterat(ed|ion)-/, 'Abliteration', () => require('@/assets/ai-brands/abliteration.png')],
  [/^inkling-/, 'Thinking Machines Lab', () => require('@/assets/ai-brands/thinkingmachines.png')],
  // Mark from the publisher's model card at huggingface.co/ATH-MaaS/OvisOCR3.
  [/^ovis(?:ocr)?(?=$|[- .0-9])/, 'ATH-MaaS', () => require('@/assets/ai-brands/ovis.png')],
] as const;

function findBrand(id: string) {
  // Match the family after the publisher path, including versioned and dated IDs.
  const family = id
    .toLowerCase()
    .split('/')
    .pop()!
    .replace(/^obliteratus-/, '');
  return BRANDS.find(([pattern]) => pattern.test(family));
}

export function modelBrand(id: string): number | undefined {
  return findBrand(id)?.[2]();
}

export function modelMaker(model: { id: string; name: string; provider?: string | null }) {
  return model.provider?.trim() || findBrand(model.id)?.[1] || findBrand(model.name)?.[1] || '';
}
