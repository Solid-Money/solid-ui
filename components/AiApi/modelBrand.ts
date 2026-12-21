// @lobehub/icons-static-png 2.13.0, dark variants. MIT license in assets/ai-brands.
// Match the family after the publisher path, including versioned and dated IDs.
export function modelBrand(id: string): number | undefined {
  const family = id
    .toLowerCase()
    .split('/')
    .pop()!
    .replace(/^obliteratus-/, '');
  // Use the same Solid catalog artwork for discovered variants.
  if (/^(?:deepseek)(?=$|[- .0-9])/.test(family)) return require('@/assets/ai-brands/deepseek.png');
  if (/^(?:openai|gpt|o[134])(?=$|[- .0-9])/.test(family))
    return require('@/assets/ai-brands/openai.png');
  if (/^(?:claude|anthropic|opus|sonnet|haiku)(?=$|[- .0-9])/.test(family))
    return require('@/assets/ai-brands/claude.png');
  if (/^(?:gemini)(?=$|[- .0-9])/.test(family)) return require('@/assets/ai-brands/gemini.png');
  if (/^(?:google|gemma)(?=$|[- .0-9])/.test(family))
    return require('@/assets/ai-brands/google.png');
  if (/^(?:qwen)(?=$|[- .0-9])/.test(family)) return require('@/assets/ai-brands/qwen.png');
  if (/^(?:glm|z-ai)(?=$|[- .0-9])/.test(family)) return require('@/assets/ai-brands/zai.png');
  if (/^(?:minimax)(?=$|[- .0-9])/.test(family)) return require('@/assets/ai-brands/minimax.png');
  if (/^(?:grok|xai)(?=$|[- .0-9])/.test(family)) return require('@/assets/ai-brands/grok.png');
  if (/^(?:kimi|moonshot)(?=$|[- .0-9])/.test(family))
    return require('@/assets/ai-brands/kimi.png');
  if (/^(?:llama|meta|muse)(?=$|[- .0-9])/.test(family))
    return require('@/assets/ai-brands/meta.png');
  if (/^(?:mistral|mixtral)(?=$|[- .0-9])/.test(family))
    return require('@/assets/ai-brands/mistral.png');
  if (/^(?:nvidia|nemotron)(?=$|[- .0-9])/.test(family))
    return require('@/assets/ai-brands/nvidia.png');
  if (/^(?:xiaomi|mimo)(?=$|[- .0-9])/.test(family))
    return require('@/assets/ai-brands/xiaomimimo.png');
  if (/^(?:paddleocr|baidu)(?=$|[- .0-9])/.test(family))
    return require('@/assets/ai-brands/baidu.png');
  if (/^(?:hy4|hunyuan)(?=$|[- .0-9])/.test(family))
    return require('@/assets/ai-brands/hunyuan.png');
  if (/^(?:amazon|ergo)(?=$|[- .0-9])/.test(family)) return require('@/assets/ai-brands/aws.png');
  if (/^(?:seed|bytedance)(?=$|[- .0-9])/.test(family))
    return require('@/assets/ai-brands/bytedance.png');
  if (/^(?:venice)(?=$|[- .0-9])/.test(family)) return require('@/assets/ai-brands/venice.png');
  if (/^aion[- ]/.test(family)) return require('@/assets/ai-brands/aionlabs.png');
  // Brand icons from abliteration.ai/favicon-16x16.png and thinkingmachines.ai/images/apple-touch-icon.png.
  if (/^abliterat(ed|ion)-/.test(family)) return require('@/assets/ai-brands/abliteration.png');
  if (/^inkling-/.test(family)) return require('@/assets/ai-brands/thinkingmachines.png');
  // Mark from the publisher's model card at huggingface.co/ATH-MaaS/OvisOCR3.
  if (/^ovis(?:ocr)?(?=$|[- .0-9])/.test(family)) return require('@/assets/ai-brands/ovis.png');
  return undefined;
}
