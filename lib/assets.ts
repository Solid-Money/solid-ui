/* eslint-disable @typescript-eslint/no-require-imports */
import { Platform } from 'react-native';

import { EXPO_PUBLIC_BASE_URL } from './config';

/**
 * Registry of all local assets.
 */
export const ASSETS = {
  // @assets-registry-start
  'ai-brands/abliteration.png': {
    module: require('@/assets/ai-brands/abliteration.png'),
    hash: '819b7130',
  },
  'ai-brands/aionlabs.png': {
    module: require('@/assets/ai-brands/aionlabs.png'),
    hash: '3fff75ae',
  },
  'ai-brands/alibaba-color.png': {
    module: require('@/assets/ai-brands/alibaba-color.png'),
    hash: '76a84c56',
  },
  'ai-brands/aws.png': { module: require('@/assets/ai-brands/aws.png'), hash: 'b52bbeec' },
  'ai-brands/baidu.png': { module: require('@/assets/ai-brands/baidu.png'), hash: '614bfb32' },
  'ai-brands/bytedance.png': {
    module: require('@/assets/ai-brands/bytedance.png'),
    hash: 'ab75ae35',
  },
  'ai-brands/chroma.png': { module: require('@/assets/ai-brands/chroma.png'), hash: 'db0fa988' },
  'ai-brands/claude.png': { module: require('@/assets/ai-brands/claude.png'), hash: '97b53fb8' },
  'ai-brands/deepseek.png': {
    module: require('@/assets/ai-brands/deepseek.png'),
    hash: 'f358eae7',
  },
  'ai-brands/flux.png': { module: require('@/assets/ai-brands/flux.png'), hash: 'b3cbf083' },
  'ai-brands/gemini.png': { module: require('@/assets/ai-brands/gemini.png'), hash: '10c628f5' },
  'ai-brands/google.png': { module: require('@/assets/ai-brands/google.png'), hash: 'e7139f81' },
  'ai-brands/grok.png': { module: require('@/assets/ai-brands/grok.png'), hash: 'dbd7bf84' },
  'ai-brands/hunyuan.png': { module: require('@/assets/ai-brands/hunyuan.png'), hash: '0f2f9af0' },
  'ai-brands/ideogram.png': {
    module: require('@/assets/ai-brands/ideogram.png'),
    hash: '49c8cfdc',
  },
  'ai-brands/imagineart.png': {
    module: require('@/assets/ai-brands/imagineart.png'),
    hash: 'd660cc9e',
  },
  'ai-brands/kimi.png': { module: require('@/assets/ai-brands/kimi.png'), hash: 'fb460178' },
  'ai-brands/krea.png': { module: require('@/assets/ai-brands/krea.png'), hash: '713fc35f' },
  'ai-brands/luma-color.png': {
    module: require('@/assets/ai-brands/luma-color.png'),
    hash: 'd43902fd',
  },
  'ai-brands/lustify.png': { module: require('@/assets/ai-brands/lustify.png'), hash: 'db8b27e2' },
  'ai-brands/meta.png': { module: require('@/assets/ai-brands/meta.png'), hash: '144fab9b' },
  'ai-brands/minimax.png': { module: require('@/assets/ai-brands/minimax.png'), hash: '9e596627' },
  'ai-brands/mistral.png': { module: require('@/assets/ai-brands/mistral.png'), hash: 'f3b97d58' },
  'ai-brands/nanobanana-color.png': {
    module: require('@/assets/ai-brands/nanobanana-color.png'),
    hash: '696b6e1e',
  },
  'ai-brands/nvidia.png': { module: require('@/assets/ai-brands/nvidia.png'), hash: '5a059cec' },
  'ai-brands/openai.png': { module: require('@/assets/ai-brands/openai.png'), hash: '37501654' },
  'ai-brands/ovis.png': { module: require('@/assets/ai-brands/ovis.png'), hash: '7bda9a52' },
  'ai-brands/qwen.png': { module: require('@/assets/ai-brands/qwen.png'), hash: '50f7672c' },
  'ai-brands/recraft.png': { module: require('@/assets/ai-brands/recraft.png'), hash: '4e82a820' },
  'ai-brands/thinkingmachines.png': {
    module: require('@/assets/ai-brands/thinkingmachines.png'),
    hash: 'ef907e01',
  },
  'ai-brands/venice.png': { module: require('@/assets/ai-brands/venice.png'), hash: '6af3e5ec' },
  'ai-brands/wai.png': { module: require('@/assets/ai-brands/wai.png'), hash: '06824f2a' },
  'ai-brands/xiaomimimo.png': {
    module: require('@/assets/ai-brands/xiaomimimo.png'),
    hash: '060e7cb5',
  },
  'ai-brands/zai.png': { module: require('@/assets/ai-brands/zai.png'), hash: '3c66d198' },
  'animations/card.json': {
    get module() {
      return process.env.EXPO_OS === 'web' && !__DEV__
        ? { uri: '/assets/animations/card.json?v=ea9c0b6b' }
        : require('@/assets/animations/card.json');
    },
    hash: 'ea9c0b6b',
  },
  'animations/credit-help-keep-earning-poster.png': {
    module: require('@/assets/animations/credit-help-keep-earning-poster.png'),
    hash: 'cf64f886',
  },
  'animations/credit-help-keep-earning.mp4': {
    module: require('@/assets/animations/credit-help-keep-earning.mp4'),
    hash: 'f08d33e8',
  },
  'animations/credit-help-repay-anytime-poster.png': {
    module: require('@/assets/animations/credit-help-repay-anytime-poster.png'),
    hash: '56755ec3',
  },
  'animations/credit-help-repay-anytime.mp4': {
    module: require('@/assets/animations/credit-help-repay-anytime.mp4'),
    hash: '5bd9386e',
  },
  'animations/credit-help-two-ways-poster.png': {
    module: require('@/assets/animations/credit-help-two-ways-poster.png'),
    hash: '488ac17c',
  },
  'animations/credit-help-two-ways.mp4': {
    module: require('@/assets/animations/credit-help-two-ways.mp4'),
    hash: 'e50cea14',
  },
  'animations/figma-credit-help-source/figma-credit-help-keep-earning.mp4': {
    module: require('@/assets/animations/figma-credit-help-source/figma-credit-help-keep-earning.mp4'),
    hash: 'cb162e9c',
  },
  'animations/figma-credit-help-source/figma-credit-help-repay-anytime.mp4': {
    module: require('@/assets/animations/figma-credit-help-source/figma-credit-help-repay-anytime.mp4'),
    hash: '7d223f5e',
  },
  'animations/figma-credit-help-source/figma-credit-help-two-ways.mp4': {
    module: require('@/assets/animations/figma-credit-help-source/figma-credit-help-two-ways.mp4'),
    hash: 'a5d30505',
  },
  'animations/figma-credit-help-source/repay-label.png': {
    module: require('@/assets/animations/figma-credit-help-source/repay-label.png'),
    hash: '52ce6b16',
  },
  'animations/glow.json': {
    get module() {
      return require('@/assets/animations/glow.json');
    },
    hash: '8e169067',
  },
  'animations/lightning.json': {
    get module() {
      return process.env.EXPO_OS === 'web' && !__DEV__
        ? { uri: '/assets/animations/lightning.json?v=234b6520' }
        : require('@/assets/animations/lightning.json');
    },
    hash: '234b6520',
  },
  'animations/rewards-help-perks.mp4': {
    module: require('@/assets/animations/rewards-help-perks.mp4'),
    hash: 'ed6ca182',
  },
  'animations/rewards-help-rewards.mp4': {
    module: require('@/assets/animations/rewards-help-rewards.mp4'),
    hash: '7b5e1cf7',
  },
  'animations/rewards-help-tiers-shader-loop.mp4': {
    module: require('@/assets/animations/rewards-help-tiers-shader-loop.mp4'),
    hash: '8b8c224a',
  },
  'animations/rewards-help-tiers.mp4': {
    module: require('@/assets/animations/rewards-help-tiers.mp4'),
    hash: '6a39b2c7',
  },
  'animations/rocket.json': {
    get module() {
      return process.env.EXPO_OS === 'web' && !__DEV__
        ? { uri: '/assets/animations/rocket.json?v=48d71bbc' }
        : require('@/assets/animations/rocket.json');
    },
    hash: '48d71bbc',
  },
  'animations/savings-help-deposit.mp4': {
    module: require('@/assets/animations/savings-help-deposit.mp4'),
    hash: '32cbc76a',
  },
  'animations/savings-help-grow.mp4': {
    module: require('@/assets/animations/savings-help-grow.mp4'),
    hash: '26eb6d3c',
  },
  'animations/savings-help-withdraw.mp4': {
    module: require('@/assets/animations/savings-help-withdraw.mp4'),
    hash: 'e5cd6ce0',
  },
  'animations/spin-wheel.json': {
    get module() {
      return process.env.EXPO_OS === 'web' && !__DEV__
        ? { uri: '/assets/animations/spin-wheel.json?v=180926fd' }
        : require('@/assets/animations/spin-wheel.json');
    },
    hash: '180926fd',
  },
  'animations/spin.json': {
    get module() {
      return process.env.EXPO_OS === 'web' && !__DEV__
        ? { uri: '/assets/animations/spin.json?v=9f636075' }
        : require('@/assets/animations/spin.json');
    },
    hash: '9f636075',
  },
  'animations/spin_with_animation.json': {
    get module() {
      return process.env.EXPO_OS === 'web' && !__DEV__
        ? { uri: '/assets/animations/spin_with_animation.json?v=318699b9' }
        : require('@/assets/animations/spin_with_animation.json');
    },
    hash: '318699b9',
  },
  'animations/star-1.webp': {
    module: require('@/assets/animations/star-1.webp'),
    hash: '5a4e4be0',
  },
  'animations/star-2.webp': {
    module: require('@/assets/animations/star-2.webp'),
    hash: '2e775a96',
  },
  'animations/star-3.webp': {
    module: require('@/assets/animations/star-3.webp'),
    hash: 'e4ab5e37',
  },
  'animations/vault.json': {
    get module() {
      return process.env.EXPO_OS === 'web' && !__DEV__
        ? { uri: '/assets/animations/vault.json?v=85dffdd4' }
        : require('@/assets/animations/vault.json');
    },
    hash: '85dffdd4',
  },
  'animations/win_screen_2.json': {
    get module() {
      return require('@/assets/animations/win_screen_2.json');
    },
    hash: '4d9cc420',
  },
  'fonts/SolidLink-Bold.ttf': {
    module: require('@/assets/fonts/SolidLink-Bold.ttf'),
    hash: 'efcd5402',
  },
  'fonts/SpaceMono-Regular.ttf': {
    module: require('@/assets/fonts/SpaceMono-Regular.ttf'),
    hash: '4c322514',
  },
  'images/Plus.tsx': { module: require('@/assets/images/Plus.tsx'), hash: '733906a0' },
  'images/aave.png': { module: require('@/assets/images/aave.png'), hash: 'a6675512' },
  'images/activate_card.png': {
    module: require('@/assets/images/activate_card.png'),
    hash: '5dfaebb9',
  },
  'images/activate_card_desktop.png': {
    module: require('@/assets/images/activate_card_desktop.png'),
    hash: '9cba90d1',
  },
  'images/activate_card_steps.png': {
    module: require('@/assets/images/activate_card_steps.png'),
    hash: 'f37e1218',
  },
  'images/activity-nav-bar-icon.tsx': {
    module: require('@/assets/images/activity-nav-bar-icon.tsx'),
    hash: '53f2f412',
  },
  'images/adaptive-icon-before-resize.png': {
    module: require('@/assets/images/adaptive-icon-before-resize.png'),
    hash: '13aeb9b5',
  },
  'images/adaptive-icon.png': {
    module: require('@/assets/images/adaptive-icon.png'),
    hash: 'd2020cd7',
  },
  'images/agent-wallet.png': {
    module: require('@/assets/images/agent-wallet.png'),
    hash: '297f7f78',
  },
  'images/ai-api/agent-claude-code.svg': {
    module: require('@/assets/images/ai-api/agent-claude-code.svg'),
    hash: '0b202cc5',
  },
  'images/ai-api/agent-cline.svg': {
    module: require('@/assets/images/ai-api/agent-cline.svg'),
    hash: '3bc6a4e1',
  },
  'images/ai-api/agent-codex.svg': {
    module: require('@/assets/images/ai-api/agent-codex.svg'),
    hash: '0e255260',
  },
  'images/ai-api/agent-hermes.svg': {
    module: require('@/assets/images/ai-api/agent-hermes.svg'),
    hash: '98531892',
  },
  'images/ai-api/agent-kilo-code.svg': {
    module: require('@/assets/images/ai-api/agent-kilo-code.svg'),
    hash: '5851d090',
  },
  'images/ai-api/agent-open-webui.svg': {
    module: require('@/assets/images/ai-api/agent-open-webui.svg'),
    hash: 'f875a58a',
  },
  'images/ai-api/agent-openclaw.svg': {
    module: require('@/assets/images/ai-api/agent-openclaw.svg'),
    hash: 'cc6f424d',
  },
  'images/ai-api/agent-opencode.svg': {
    module: require('@/assets/images/ai-api/agent-opencode.svg'),
    hash: 'a5e54299',
  },
  'images/ai-api/antseed-ant.svg': {
    module: require('@/assets/images/ai-api/antseed-ant.svg'),
    hash: 'c907f826',
  },
  'images/ai-api/model-claude.svg': {
    module: require('@/assets/images/ai-api/model-claude.svg'),
    hash: '7f66e6f6',
  },
  'images/ai-api/model-deepseek.svg': {
    module: require('@/assets/images/ai-api/model-deepseek.svg'),
    hash: '1af469b1',
  },
  'images/ai-api/model-glm.svg': {
    module: require('@/assets/images/ai-api/model-glm.svg'),
    hash: '13762a5f',
  },
  'images/ai-api/model-kimi.svg': {
    module: require('@/assets/images/ai-api/model-kimi.svg'),
    hash: '20aecd43',
  },
  'images/ai-api/model-openai.svg': {
    module: require('@/assets/images/ai-api/model-openai.svg'),
    hash: '05098715',
  },
  'images/ai-api/page/account.svg': {
    module: require('@/assets/images/ai-api/page/account.svg'),
    hash: 'c4cd48d8',
  },
  'images/ai-api/page/arrow-down.svg': {
    module: require('@/assets/images/ai-api/page/arrow-down.svg'),
    hash: '610ab737',
  },
  'images/ai-api/page/arrow-right.svg': {
    module: require('@/assets/images/ai-api/page/arrow-right.svg'),
    hash: '30bc386b',
  },
  'images/ai-api/page/check.svg': {
    module: require('@/assets/images/ai-api/page/check.svg'),
    hash: '23c3a657',
  },
  'images/ai-api/page/key.svg': {
    module: require('@/assets/images/ai-api/page/key.svg'),
    hash: 'e1c286a7',
  },
  'images/ai-api/page/lightning.svg': {
    module: require('@/assets/images/ai-api/page/lightning.svg'),
    hash: 'd317cb97',
  },
  'images/ai-api/page/price-copy.svg': {
    module: require('@/assets/images/ai-api/page/price-copy.svg'),
    hash: '7cf139fc',
  },
  'images/ai-api/page/price-down.svg': {
    module: require('@/assets/images/ai-api/page/price-down.svg'),
    hash: '19b6eeb0',
  },
  'images/ai-api/page/price-external.svg': {
    module: require('@/assets/images/ai-api/page/price-external.svg'),
    hash: 'e7ff6c2c',
  },
  'images/ai-api/page/price-up.svg': {
    module: require('@/assets/images/ai-api/page/price-up.svg'),
    hash: '442478f5',
  },
  'images/ai-api/page/solid-mark.svg': {
    module: require('@/assets/images/ai-api/page/solid-mark.svg'),
    hash: '5673ef65',
  },
  'images/ai-api/page/solid-word.svg': {
    module: require('@/assets/images/ai-api/page/solid-word.svg'),
    hash: 'b9eeffe2',
  },
  'images/ai-api/page/support.svg': {
    module: require('@/assets/images/ai-api/page/support.svg'),
    hash: 'ebc11f04',
  },
  'images/ai-api/page/terminal.svg': {
    module: require('@/assets/images/ai-api/page/terminal.svg'),
    hash: '3196cc96',
  },
  'images/ai-api/page/wallet.svg': {
    module: require('@/assets/images/ai-api/page/wallet.svg'),
    hash: '9fcba583',
  },
  'images/ai-api/pay/base.svg': {
    module: require('@/assets/images/ai-api/pay/base.svg'),
    hash: '52cea64f',
  },
  'images/ai-api/pay/bnb.svg': {
    module: require('@/assets/images/ai-api/pay/bnb.svg'),
    hash: 'da8897e4',
  },
  'images/ai-api/pay/btc.svg': {
    module: require('@/assets/images/ai-api/pay/btc.svg'),
    hash: 'ff78880b',
  },
  'images/ai-api/pay/credit-card.svg': {
    module: require('@/assets/images/ai-api/pay/credit-card.svg'),
    hash: '5e995595',
  },
  'images/ai-api/pay/dot.svg': {
    module: require('@/assets/images/ai-api/pay/dot.svg'),
    hash: 'd0c61837',
  },
  'images/ai-api/pay/eth-tile.svg': {
    module: require('@/assets/images/ai-api/pay/eth-tile.svg'),
    hash: '44f8a95b',
  },
  'images/ai-api/pay/eth.svg': {
    module: require('@/assets/images/ai-api/pay/eth.svg'),
    hash: '4f041d8c',
  },
  'images/ai-api/pay/ethereum.svg': {
    module: require('@/assets/images/ai-api/pay/ethereum.svg'),
    hash: '729f3901',
  },
  'images/ai-api/pay/mail.svg': {
    module: require('@/assets/images/ai-api/pay/mail.svg'),
    hash: '7181896a',
  },
  'images/ai-api/pay/polygon.svg': {
    module: require('@/assets/images/ai-api/pay/polygon.svg'),
    hash: 'afd2e09e',
  },
  'images/ai-api/pay/radio-on.svg': {
    module: require('@/assets/images/ai-api/pay/radio-on.svg'),
    hash: '6aa0d54a',
  },
  'images/ai-api/pay/sol.svg': {
    module: require('@/assets/images/ai-api/pay/sol.svg'),
    hash: '7027721a',
  },
  'images/ai-api/pay/solid-mark.svg': {
    module: require('@/assets/images/ai-api/pay/solid-mark.svg'),
    hash: 'b9d8b7af',
  },
  'images/ai-api/pay/step-done.svg': {
    module: require('@/assets/images/ai-api/pay/step-done.svg'),
    hash: '2f632f9a',
  },
  'images/ai-api/pay/step-next.svg': {
    module: require('@/assets/images/ai-api/pay/step-next.svg'),
    hash: '459c013e',
  },
  'images/ai-api/pay/step-now.svg': {
    module: require('@/assets/images/ai-api/pay/step-now.svg'),
    hash: '7f0fe594',
  },
  'images/ai-api/pay/usdc-tile.svg': {
    module: require('@/assets/images/ai-api/pay/usdc-tile.svg'),
    hash: 'b3ddc0a9',
  },
  'images/ai-api/pay/usdc.svg': {
    module: require('@/assets/images/ai-api/pay/usdc.svg'),
    hash: '3c17a2e9',
  },
  'images/ai-api/pay/usdt.svg': {
    module: require('@/assets/images/ai-api/pay/usdt.svg'),
    hash: '7fee9dd4',
  },
  'images/ai-api/saving-help.svg': {
    module: require('@/assets/images/ai-api/saving-help.svg'),
    hash: 'd1f86286',
  },
  'images/app-update-hero.png': {
    module: require('@/assets/images/app-update-hero.png'),
    hash: '4ac925b5',
  },
  'images/apple-google-pay.png': {
    module: require('@/assets/images/apple-google-pay.png'),
    hash: '5a4d6b29',
  },
  'images/apple-pay-circle.tsx': {
    module: require('@/assets/images/apple-pay-circle.tsx'),
    hash: '7d96415a',
  },
  'images/apple_pay.png': { module: require('@/assets/images/apple_pay.png'), hash: 'c12b79b1' },
  'images/arb.png': { module: require('@/assets/images/arb.png'), hash: 'a0f75ab1' },
  'images/arbitrum.png': { module: require('@/assets/images/arbitrum.png'), hash: 'f6ebb536' },
  'images/arc.png': { module: require('@/assets/images/arc.png'), hash: 'b8443fe5' },
  'images/assets-nav-bar-icon.tsx': {
    module: require('@/assets/images/assets-nav-bar-icon.tsx'),
    hash: '7f80b140',
  },
  'images/auto-finance.jpg': {
    module: require('@/assets/images/auto-finance.jpg'),
    hash: '9e569f44',
  },
  'images/avalanche.png': { module: require('@/assets/images/avalanche.png'), hash: '66b55f3e' },
  'images/avantis.png': { module: require('@/assets/images/avantis.png'), hash: '1aad6bc0' },
  'images/backspace.png': { module: require('@/assets/images/backspace.png'), hash: '46dc5885' },
  'images/badge-apple-google-pay.png': {
    module: require('@/assets/images/badge-apple-google-pay.png'),
    hash: 'afacb38c',
  },
  'images/badge-apple-pay.svg': {
    module: require('@/assets/images/badge-apple-pay.svg'),
    hash: '99352f93',
  },
  'images/badge-globe-icon.svg': {
    module: require('@/assets/images/badge-globe-icon.svg'),
    hash: '117696be',
  },
  'images/badge-google-pay.svg': {
    module: require('@/assets/images/badge-google-pay.svg'),
    hash: '7e7419f4',
  },
  'images/badge-star-icon.svg': {
    module: require('@/assets/images/badge-star-icon.svg'),
    hash: '2d5142f9',
  },
  'images/badge-usd-icon.svg': {
    module: require('@/assets/images/badge-usd-icon.svg'),
    hash: '916e3c37',
  },
  'images/badge-visa-logo.svg': {
    module: require('@/assets/images/badge-visa-logo.svg'),
    hash: '51781d1c',
  },
  'images/bank_deposit.png': {
    module: require('@/assets/images/bank_deposit.png'),
    hash: '96c19d92',
  },
  'images/banner.tsx': { module: require('@/assets/images/banner.tsx'), hash: 'f9b0f6b4' },
  'images/base.png': { module: require('@/assets/images/base.png'), hash: '7a2c8627' },
  'images/bitcoin-usdc-4x.png': {
    module: require('@/assets/images/bitcoin-usdc-4x.png'),
    hash: '746b1f64',
  },
  'images/black-friday/banner-fill.png': {
    module: require('@/assets/images/black-friday/banner-fill.png'),
    hash: 'ef5e8991',
  },
  'images/black-friday/banner.webp': {
    module: require('@/assets/images/black-friday/banner.webp'),
    hash: '42455c68',
  },
  'images/black-friday/dismiss.svg': {
    module: require('@/assets/images/black-friday/dismiss.svg'),
    hash: '1d7fec52',
  },
  'images/black-friday/drawer/hero.webp': {
    module: require('@/assets/images/black-friday/drawer/hero.webp'),
    hash: 'a92c2442',
  },
  'images/brl-fiat-currency.tsx': {
    module: require('@/assets/images/brl-fiat-currency.tsx'),
    hash: '75a2ebe8',
  },
  'images/bsc.png': { module: require('@/assets/images/bsc.png'), hash: '4135f6a8' },
  'images/btc.png': { module: require('@/assets/images/btc.png'), hash: 'b5a68f18' },
  'images/buy_crypto.png': { module: require('@/assets/images/buy_crypto.png'), hash: 'a072a946' },
  'images/card-action-add-funds.png': {
    module: require('@/assets/images/card-action-add-funds.png'),
    hash: 'c480422f',
  },
  'images/card-action-freeze.png': {
    module: require('@/assets/images/card-action-freeze.png'),
    hash: '6668da7b',
  },
  'images/card-action-more.png': {
    module: require('@/assets/images/card-action-more.png'),
    hash: '61d34013',
  },
  'images/card-action-withdraw.png': {
    module: require('@/assets/images/card-action-withdraw.png'),
    hash: 'c8909ba5',
  },
  'images/card-apple-wallet.svg': {
    module: require('@/assets/images/card-apple-wallet.svg'),
    hash: '1e7e1963',
  },
  'images/card-closing-art.svg': {
    module: require('@/assets/images/card-closing-art.svg'),
    hash: 'e2646519',
  },
  'images/card-closing-wallet.svg': {
    module: require('@/assets/images/card-closing-wallet.svg'),
    hash: '8ca8f050',
  },
  'images/card-declined.tsx': {
    module: require('@/assets/images/card-declined.tsx'),
    hash: 'aca61dfe',
  },
  'images/card-earn.png': { module: require('@/assets/images/card-earn.png'), hash: '3e55e4d1' },
  'images/card-edit-limit.svg': {
    module: require('@/assets/images/card-edit-limit.svg'),
    hash: 'd12798aa',
  },
  'images/card-effortless.png': {
    module: require('@/assets/images/card-effortless.png'),
    hash: '532402c1',
  },
  'images/card-fade.png': { module: require('@/assets/images/card-fade.png'), hash: '95c9dba2' },
  'images/card-flipped.png': {
    module: require('@/assets/images/card-flipped.png'),
    hash: 'f3020fff',
  },
  'images/card-global.png': {
    module: require('@/assets/images/card-global.png'),
    hash: '80bbf480',
  },
  'images/card-manage.svg': {
    module: require('@/assets/images/card-manage.svg'),
    hash: '22e7e015',
  },
  'images/card-nav-bar-icon.tsx': {
    module: require('@/assets/images/card-nav-bar-icon.tsx'),
    hash: '2bbae9c2',
  },
  'images/card-new-card-art.svg': {
    module: require('@/assets/images/card-new-card-art.svg'),
    hash: 'dad09aed',
  },
  'images/card-new-card-euro.svg': {
    module: require('@/assets/images/card-new-card-euro.svg'),
    hash: 'f4840cbe',
  },
  'images/card-new-card-phone.svg': {
    module: require('@/assets/images/card-new-card-phone.svg'),
    hash: '7ba9b34d',
  },
  'images/card-new-card-wallet.svg': {
    module: require('@/assets/images/card-new-card-wallet.svg'),
    hash: '7188f842',
  },
  'images/card-onboarding.png': {
    module: require('@/assets/images/card-onboarding.png'),
    hash: '57d7012d',
  },
  'images/card-oval-space.png': {
    module: require('@/assets/images/card-oval-space.png'),
    hash: '1d9d5c25',
  },
  'images/card-oval.png': { module: require('@/assets/images/card-oval.png'), hash: '07e162f1' },
  'images/card-reveal-copied.png': {
    module: require('@/assets/images/card-reveal-copied.png'),
    hash: '0d8528fe',
  },
  'images/card-reveal-copy.png': {
    module: require('@/assets/images/card-reveal-copy.png'),
    hash: 'cc9fae7f',
  },
  'images/card-safe.png': { module: require('@/assets/images/card-safe.png'), hash: '530d8970' },
  'images/card-tab/card.svg': {
    module: require('@/assets/images/card-tab/card.svg'),
    hash: '918b640b',
  },
  'images/card-tab/manage.svg': {
    module: require('@/assets/images/card-tab/manage.svg'),
    hash: 'bc260211',
  },
  'images/card-tab/support.svg': {
    module: require('@/assets/images/card-tab/support.svg'),
    hash: '140ad10e',
  },
  'images/card-waiting-hero.png': {
    module: require('@/assets/images/card-waiting-hero.png'),
    hash: '1f459086',
  },
  'images/card-withdraw-mobile.png': {
    module: require('@/assets/images/card-withdraw-mobile.png'),
    hash: '3e7c4ee6',
  },
  'images/card-withdraw-success.svg': {
    module: require('@/assets/images/card-withdraw-success.svg'),
    hash: '527532ca',
  },
  'images/card-withdraw.png': {
    module: require('@/assets/images/card-withdraw.png'),
    hash: 'd076a41d',
  },
  'images/card-yellow-background.png': {
    module: require('@/assets/images/card-yellow-background.png'),
    hash: '72e0b615',
  },
  'images/card.png': { module: require('@/assets/images/card.png'), hash: '0fc3742c' },
  'images/card.tsx': { module: require('@/assets/images/card.tsx'), hash: '896e9355' },
  'images/card_actions_details.png': {
    module: require('@/assets/images/card_actions_details.png'),
    hash: 'fb7a688b',
  },
  'images/card_actions_freeze.png': {
    module: require('@/assets/images/card_actions_freeze.png'),
    hash: '9ebcb925',
  },
  'images/card_actions_fund.png': {
    module: require('@/assets/images/card_actions_fund.png'),
    hash: 'c5ddf5d0',
  },
  'images/card_benefits_one.png': {
    module: require('@/assets/images/card_benefits_one.png'),
    hash: '5f7e7dc7',
  },
  'images/card_benefits_three.png': {
    module: require('@/assets/images/card_benefits_three.png'),
    hash: '5b399913',
  },
  'images/card_benefits_two.png': {
    module: require('@/assets/images/card_benefits_two.png'),
    hash: '6d6277b2',
  },
  'images/card_details.png': {
    module: require('@/assets/images/card_details.png'),
    hash: '9c3da4f2',
  },
  'images/card_frozen.png': {
    module: require('@/assets/images/card_frozen.png'),
    hash: '92cfd6f7',
  },
  'images/cards-banner.png': {
    module: require('@/assets/images/cards-banner.png'),
    hash: 'd06e9e0f',
  },
  'images/cards-desktop.png': {
    module: require('@/assets/images/cards-desktop.png'),
    hash: 'b0fc2da8',
  },
  'images/cards-mobile.png': {
    module: require('@/assets/images/cards-mobile.png'),
    hash: '25299184',
  },
  'images/cards.png': { module: require('@/assets/images/cards.png'), hash: '6c671c63' },
  'images/cashback-picker/back.svg': {
    module: require('@/assets/images/cashback-picker/back.svg'),
    hash: '4103418b',
  },
  'images/cashback-picker/bitcoin.svg': {
    module: require('@/assets/images/cashback-picker/bitcoin.svg'),
    hash: '6ff380cd',
  },
  'images/cashback-picker/check.svg': {
    module: require('@/assets/images/cashback-picker/check.svg'),
    hash: '6685d689',
  },
  'images/cashback-picker/dollar.svg': {
    module: require('@/assets/images/cashback-picker/dollar.svg'),
    hash: 'b4de8f1b',
  },
  'images/cashback-picker/euro.svg': {
    module: require('@/assets/images/cashback-picker/euro.svg'),
    hash: 'bc49acc6',
  },
  'images/cashback-picker/fuse-disc.svg': {
    module: require('@/assets/images/cashback-picker/fuse-disc.svg'),
    hash: '64dad55c',
  },
  'images/cashback-picker/glow.png': {
    module: require('@/assets/images/cashback-picker/glow.png'),
    hash: 'a2ea9f34',
  },
  'images/cashback-picker/sheen.png': {
    module: require('@/assets/images/cashback-picker/sheen.png'),
    hash: 'cc04d5d1',
  },
  'images/cashback-sheet/spend-marker.svg': {
    module: require('@/assets/images/cashback-sheet/spend-marker.svg'),
    hash: 'a8a08af3',
  },
  'images/cbbtc.png': { module: require('@/assets/images/cbbtc.png'), hash: '7524ef4e' },
  'images/celo.png': { module: require('@/assets/images/celo.png'), hash: '2a6d4d98' },
  'images/checkmark.tsx': { module: require('@/assets/images/checkmark.tsx'), hash: '66caebb4' },
  'images/coin-earn/chevron-right-slim.svg': {
    module: require('@/assets/images/coin-earn/chevron-right-slim.svg'),
    hash: '70815d2a',
  },
  'images/coin-earn/chevron-right.svg': {
    module: require('@/assets/images/coin-earn/chevron-right.svg'),
    hash: '4e3c7b28',
  },
  'images/coin-earn/trending-up-slim.svg': {
    module: require('@/assets/images/coin-earn/trending-up-slim.svg'),
    hash: 'e5599538',
  },
  'images/coin-earn/trending-up.svg': {
    module: require('@/assets/images/coin-earn/trending-up.svg'),
    hash: '9b6c78eb',
  },
  'images/collateral-help-locked.svg': {
    module: require('@/assets/images/collateral-help-locked.svg'),
    hash: '084f6d5d',
  },
  'images/collateral-help-ltv.svg': {
    module: require('@/assets/images/collateral-help-ltv.svg'),
    hash: '4fe5fb16',
  },
  'images/collateral-help-sell-point.svg': {
    module: require('@/assets/images/collateral-help-sell-point.svg'),
    hash: '629e77f5',
  },
  'images/copy.tsx': { module: require('@/assets/images/copy.tsx'), hash: '25734d53' },
  'images/credit-safety/back.svg': {
    module: require('@/assets/images/credit-safety/back.svg'),
    hash: '067944e6',
  },
  'images/credit-safety/btc.svg': {
    module: require('@/assets/images/credit-safety/btc.svg'),
    hash: '9c7c107f',
  },
  'images/credit-safety/danger.svg': {
    module: require('@/assets/images/credit-safety/danger.svg'),
    hash: '2121f5f4',
  },
  'images/credit-safety/eur.svg': {
    module: require('@/assets/images/credit-safety/eur.svg'),
    hash: '2572cdcf',
  },
  'images/credit-safety/interest.svg': {
    module: require('@/assets/images/credit-safety/interest.svg'),
    hash: '4fe5fb16',
  },
  'images/credit-safety/next.svg': {
    module: require('@/assets/images/credit-safety/next.svg'),
    hash: '25963eb2',
  },
  'images/credit-safety/safe.svg': {
    module: require('@/assets/images/credit-safety/safe.svg'),
    hash: 'da82b8e2',
  },
  'images/credit-safety/usd.svg': {
    module: require('@/assets/images/credit-safety/usd.svg'),
    hash: 'a9ef09f2',
  },
  'images/credit-safety/warning.svg': {
    module: require('@/assets/images/credit-safety/warning.svg'),
    hash: 'b6732074',
  },
  'images/delete-account.tsx': {
    module: require('@/assets/images/delete-account.tsx'),
    hash: 'cda6dcfa',
  },
  'images/deposit-cash-us.png': {
    module: require('@/assets/images/deposit-cash-us.png'),
    hash: '3126d064',
  },
  'images/deposit-cash-usd.png': {
    module: require('@/assets/images/deposit-cash-usd.png'),
    hash: '7b7b6e3d',
  },
  'images/deposit-confirmed-check.svg': {
    module: require('@/assets/images/deposit-confirmed-check.svg'),
    hash: 'd2d204b2',
  },
  'images/deposit-crypto-usdc.png': {
    module: require('@/assets/images/deposit-crypto-usdc.png'),
    hash: 'c09eeace',
  },
  'images/deposit-crypto-usdt.png': {
    module: require('@/assets/images/deposit-crypto-usdt.png'),
    hash: 'a51266f1',
  },
  'images/deposit-green.png': {
    module: require('@/assets/images/deposit-green.png'),
    hash: '9d913b52',
  },
  'images/deposit-indigo.png': {
    module: require('@/assets/images/deposit-indigo.png'),
    hash: '724d5f13',
  },
  'images/deposit-purple.png': {
    module: require('@/assets/images/deposit-purple.png'),
    hash: '5d2c441b',
  },
  'images/deposit-scanner-indicator.png': {
    module: require('@/assets/images/deposit-scanner-indicator.png'),
    hash: 'f63bf78f',
  },
  'images/deposit.png': { module: require('@/assets/images/deposit.png'), hash: '69b1f817' },
  'images/deposit.tsx': { module: require('@/assets/images/deposit.tsx'), hash: '69c67c52' },
  'images/deposit_banner.png': {
    module: require('@/assets/images/deposit_banner.png'),
    hash: 'c307b0be',
  },
  'images/deposit_from_external_wallet.png': {
    module: require('@/assets/images/deposit_from_external_wallet.png'),
    hash: '59bd1480',
  },
  'images/deposit_image.png': {
    module: require('@/assets/images/deposit_image.png'),
    hash: '13f39c01',
  },
  'images/diamond.png': { module: require('@/assets/images/diamond.png'), hash: '9875c4f5' },
  'images/diamond.tsx': { module: require('@/assets/images/diamond.tsx'), hash: '6654209f' },
  'images/docs.tsx': { module: require('@/assets/images/docs.tsx'), hash: '458b69fc' },
  'images/dollar-bill-texture.jpg': {
    module: require('@/assets/images/dollar-bill-texture.jpg'),
    hash: '00bd80e3',
  },
  'images/dollar-green.png': {
    module: require('@/assets/images/dollar-green.png'),
    hash: '97437332',
  },
  'images/dollar-lavender.png': {
    module: require('@/assets/images/dollar-lavender.png'),
    hash: '23534784',
  },
  'images/dollar-yellow.png': {
    module: require('@/assets/images/dollar-yellow.png'),
    hash: '59cf014d',
  },
  'images/earn-apy-glass.png': {
    module: require('@/assets/images/earn-apy-glass.png'),
    hash: '34bce17e',
  },
  'images/earn-card-background.png': {
    module: require('@/assets/images/earn-card-background.png'),
    hash: 'e55b3ef1',
  },
  'images/earn-eth-card-background.png': {
    module: require('@/assets/images/earn-eth-card-background.png'),
    hash: '3b18e608',
  },
  'images/earn-eth-icon.png': {
    module: require('@/assets/images/earn-eth-icon.png'),
    hash: 'be536400',
  },
  'images/earn-eth-tile-background.png': {
    module: require('@/assets/images/earn-eth-tile-background.png'),
    hash: 'f3c96725',
  },
  'images/earn-fuse-card-background.png': {
    module: require('@/assets/images/earn-fuse-card-background.png'),
    hash: '6f7c35a6',
  },
  'images/earn-fuse-icon.png': {
    module: require('@/assets/images/earn-fuse-icon.png'),
    hash: '3d4bd355',
  },
  'images/earn-fuse-tile-background.png': {
    module: require('@/assets/images/earn-fuse-tile-background.png'),
    hash: '8694f432',
  },
  'images/earn-green.png': { module: require('@/assets/images/earn-green.png'), hash: 'a1f2db4d' },
  'images/earn-indigo.png': {
    module: require('@/assets/images/earn-indigo.png'),
    hash: 'd62196f9',
  },
  'images/earn-purple.png': {
    module: require('@/assets/images/earn-purple.png'),
    hash: 'b07c0123',
  },
  'images/earn-tab.svg': { module: require('@/assets/images/earn-tab.svg'), hash: 'f059591a' },
  'images/earn-usd-card-background.png': {
    module: require('@/assets/images/earn-usd-card-background.png'),
    hash: 'b1031ead',
  },
  'images/earn-usd-icon.png': {
    module: require('@/assets/images/earn-usd-icon.png'),
    hash: 'adb82bcf',
  },
  'images/earn-usd-tile-background.png': {
    module: require('@/assets/images/earn-usd-tile-background.png'),
    hash: '28580f20',
  },
  'images/earn.png': { module: require('@/assets/images/earn.png'), hash: 'c1d01a5d' },
  'images/email.png': { module: require('@/assets/images/email.png'), hash: '7154e7ce' },
  'images/email.tsx': { module: require('@/assets/images/email.tsx'), hash: '1882cb4f' },
  'images/ena.png': { module: require('@/assets/images/ena.png'), hash: 'e3147a64' },
  'images/eth-bitcoin-usdc-4x.png': {
    module: require('@/assets/images/eth-bitcoin-usdc-4x.png'),
    hash: '01661ca4',
  },
  'images/eth-fuse-usdc-4x.png': {
    module: require('@/assets/images/eth-fuse-usdc-4x.png'),
    hash: '395f58b5',
  },
  'images/eth-yield-4x.png': {
    module: require('@/assets/images/eth-yield-4x.png'),
    hash: '108203e3',
  },
  'images/eth.png': { module: require('@/assets/images/eth.png'), hash: '546f916e' },
  'images/ethereum-square-4x.png': {
    module: require('@/assets/images/ethereum-square-4x.png'),
    hash: '5c6331c8',
  },
  'images/eu.png': { module: require('@/assets/images/eu.png'), hash: '6b0a119f' },
  'images/eur-fiat-currency.tsx': {
    module: require('@/assets/images/eur-fiat-currency.tsx'),
    hash: 'db4e5f78',
  },
  'images/eur-yield-4x.png': {
    module: require('@/assets/images/eur-yield-4x.png'),
    hash: 'fdc3f265',
  },
  'images/eurc.png': { module: require('@/assets/images/eurc.png'), hash: '8e00e6b6' },
  'images/euro-circle.tsx': {
    module: require('@/assets/images/euro-circle.tsx'),
    hash: '7517fe19',
  },
  'images/euro-launch/coin-rim.svg': {
    module: require('@/assets/images/euro-launch/coin-rim.svg'),
    hash: '52bde45d',
  },
  'images/euro-launch/eu-blue.svg': {
    module: require('@/assets/images/euro-launch/eu-blue.svg'),
    hash: '242062c2',
  },
  'images/euro-launch/glow.svg': {
    module: require('@/assets/images/euro-launch/glow.svg'),
    hash: '7a9cf24b',
  },
  'images/euro-launch/rings-stars.svg': {
    module: require('@/assets/images/euro-launch/rings-stars.svg'),
    hash: 'ccd53b5a',
  },
  'images/exclamation-mark.tsx': {
    module: require('@/assets/images/exclamation-mark.tsx'),
    hash: '0c62ca51',
  },
  'images/exclamation-warning.png': {
    module: require('@/assets/images/exclamation-warning.png'),
    hash: '0e016e69',
  },
  'images/exclamation_mark.png': {
    module: require('@/assets/images/exclamation_mark.png'),
    hash: '962c5177',
  },
  'images/face-scan.tsx': { module: require('@/assets/images/face-scan.tsx'), hash: '40f9cccf' },
  'images/face-verification.png': {
    module: require('@/assets/images/face-verification.png'),
    hash: 'd630cb67',
  },
  'images/favicon.png': { module: require('@/assets/images/favicon.png'), hash: '904fae4a' },
  'images/fingetprint copy.tsx': {
    module: require('@/assets/images/fingetprint copy.tsx'),
    hash: '0b09bf2a',
  },
  'images/fingetprint.tsx': {
    module: require('@/assets/images/fingetprint.tsx'),
    hash: '0b09bf2a',
  },
  'images/flag-aed.png': { module: require('@/assets/images/flag-aed.png'), hash: 'dc479794' },
  'images/flag-ars.png': { module: require('@/assets/images/flag-ars.png'), hash: '0f56f6c6' },
  'images/flag-bdt.png': { module: require('@/assets/images/flag-bdt.png'), hash: '4adb7493' },
  'images/flag-brl.png': { module: require('@/assets/images/flag-brl.png'), hash: '86c844b7' },
  'images/flag-cop.png': { module: require('@/assets/images/flag-cop.png'), hash: 'e1049736' },
  'images/flag-eur.png': { module: require('@/assets/images/flag-eur.png'), hash: '19f244fc' },
  'images/flag-ghs.png': { module: require('@/assets/images/flag-ghs.png'), hash: 'a139f536' },
  'images/flag-idr.png': { module: require('@/assets/images/flag-idr.png'), hash: '6a35879a' },
  'images/flag-kes.png': { module: require('@/assets/images/flag-kes.png'), hash: '1c0b2b49' },
  'images/flag-mxn.png': { module: require('@/assets/images/flag-mxn.png'), hash: '31200a9c' },
  'images/flag-myr.png': { module: require('@/assets/images/flag-myr.png'), hash: '566992f2' },
  'images/flag-ngn.png': { module: require('@/assets/images/flag-ngn.png'), hash: '544a0523' },
  'images/flag-pen.png': { module: require('@/assets/images/flag-pen.png'), hash: '64079174' },
  'images/flag-php.png': { module: require('@/assets/images/flag-php.png'), hash: '3ef02e29' },
  'images/flag-ugx.png': { module: require('@/assets/images/flag-ugx.png'), hash: '56ff19c1' },
  'images/flag-zmw.png': { module: require('@/assets/images/flag-zmw.png'), hash: 'ce8e3fee' },
  'images/flash-lavender-background.png': {
    module: require('@/assets/images/flash-lavender-background.png'),
    hash: '343e70d3',
  },
  'images/flash-lavender.png': {
    module: require('@/assets/images/flash-lavender.png'),
    hash: '12ae990c',
  },
  'images/freeze_button_icon.png': {
    module: require('@/assets/images/freeze_button_icon.png'),
    hash: 'e4b22d73',
  },
  'images/fund-dollar.tsx': {
    module: require('@/assets/images/fund-dollar.tsx'),
    hash: '7f4fcddb',
  },
  'images/fund-external-wallet.tsx': {
    module: require('@/assets/images/fund-external-wallet.tsx'),
    hash: '2c12db7f',
  },
  'images/fund-move-savings.tsx': {
    module: require('@/assets/images/fund-move-savings.tsx'),
    hash: 'cea5f9b9',
  },
  'images/fund-wallet-tokens.png': {
    module: require('@/assets/images/fund-wallet-tokens.png'),
    hash: 'd7de7d8e',
  },
  'images/fund-your-wallet.tsx': {
    module: require('@/assets/images/fund-your-wallet.tsx'),
    hash: 'aa901680',
  },
  'images/fund_image.png': { module: require('@/assets/images/fund_image.png'), hash: 'dc8b5410' },
  'images/fund_your_wallet_large.png': {
    module: require('@/assets/images/fund_your_wallet_large.png'),
    hash: 'b9c67a49',
  },
  'images/fuse-4x.png': { module: require('@/assets/images/fuse-4x.png'), hash: '280845e7' },
  'images/fuse-logo-skeleton.tsx': {
    module: require('@/assets/images/fuse-logo-skeleton.tsx'),
    hash: '256f9f5c',
  },
  'images/fuse-yield-4x.png': {
    module: require('@/assets/images/fuse-yield-4x.png'),
    hash: '6ba0af48',
  },
  'images/fuse.png': { module: require('@/assets/images/fuse.png'), hash: '573a1a32' },
  'images/gbp-fiat-currency.tsx': {
    module: require('@/assets/images/gbp-fiat-currency.tsx'),
    hash: '9315a113',
  },
  'images/get-your-card-chevron.svg': {
    module: require('@/assets/images/get-your-card-chevron.svg'),
    hash: '57eb8af0',
  },
  'images/gifts/added-glow.svg': {
    module: require('@/assets/images/gifts/added-glow.svg'),
    hash: 'b6dc4b31',
  },
  'images/gifts/banner-glow.svg': {
    module: require('@/assets/images/gifts/banner-glow.svg'),
    hash: '4d9e3dcb',
  },
  'images/gifts/card-background.webp': {
    module: require('@/assets/images/gifts/card-background.webp'),
    hash: 'a201e1aa',
  },
  'images/gifts/card-glow-christmas.svg': {
    module: require('@/assets/images/gifts/card-glow-christmas.svg'),
    hash: '2a2b40f5',
  },
  'images/gifts/card-glow-plain.svg': {
    module: require('@/assets/images/gifts/card-glow-plain.svg'),
    hash: '9e5a7b38',
  },
  'images/gifts/card-glow-snow.svg': {
    module: require('@/assets/images/gifts/card-glow-snow.svg'),
    hash: '83bc4e4a',
  },
  'images/gifts/card-glow-solid.svg': {
    module: require('@/assets/images/gifts/card-glow-solid.svg'),
    hash: '5bc0fea9',
  },
  'images/gifts/dot-halo.webp': {
    module: require('@/assets/images/gifts/dot-halo.webp'),
    hash: '4293f72b',
  },
  'images/gifts/gift-christmas-ajar.webp': {
    module: require('@/assets/images/gifts/gift-christmas-ajar.webp'),
    hash: 'b285efec',
  },
  'images/gifts/gift-christmas-lid.webp': {
    module: require('@/assets/images/gifts/gift-christmas-lid.webp'),
    hash: '5eda6914',
  },
  'images/gifts/gift-christmas-open.webp': {
    module: require('@/assets/images/gifts/gift-christmas-open.webp'),
    hash: '11453371',
  },
  'images/gifts/gift-christmas.webp': {
    module: require('@/assets/images/gifts/gift-christmas.webp'),
    hash: 'cd3aa0f6',
  },
  'images/gifts/gift-empty.webp': {
    module: require('@/assets/images/gifts/gift-empty.webp'),
    hash: '7ab95fa3',
  },
  'images/gifts/gift-plain-ajar.webp': {
    module: require('@/assets/images/gifts/gift-plain-ajar.webp'),
    hash: '8af35902',
  },
  'images/gifts/gift-plain-lid.webp': {
    module: require('@/assets/images/gifts/gift-plain-lid.webp'),
    hash: 'f925732c',
  },
  'images/gifts/gift-plain-open.webp': {
    module: require('@/assets/images/gifts/gift-plain-open.webp'),
    hash: '39dccb58',
  },
  'images/gifts/gift-plain.webp': {
    module: require('@/assets/images/gifts/gift-plain.webp'),
    hash: 'cd30bfe0',
  },
  'images/gifts/gift-snow-ajar.webp': {
    module: require('@/assets/images/gifts/gift-snow-ajar.webp'),
    hash: 'f2538874',
  },
  'images/gifts/gift-snow-lid.webp': {
    module: require('@/assets/images/gifts/gift-snow-lid.webp'),
    hash: 'eb6e56e5',
  },
  'images/gifts/gift-snow-open.webp': {
    module: require('@/assets/images/gifts/gift-snow-open.webp'),
    hash: 'd8a4913a',
  },
  'images/gifts/gift-snow.webp': {
    module: require('@/assets/images/gifts/gift-snow.webp'),
    hash: '6169b4e9',
  },
  'images/gifts/gift-solid-ajar.webp': {
    module: require('@/assets/images/gifts/gift-solid-ajar.webp'),
    hash: '887bf414',
  },
  'images/gifts/gift-solid-lid.webp': {
    module: require('@/assets/images/gifts/gift-solid-lid.webp'),
    hash: '543e56a4',
  },
  'images/gifts/gift-solid-open.webp': {
    module: require('@/assets/images/gifts/gift-solid-open.webp'),
    hash: '44d4494f',
  },
  'images/gifts/gift-solid.webp': {
    module: require('@/assets/images/gifts/gift-solid.webp'),
    hash: '8146f675',
  },
  'images/gifts/icon-check-black.svg': {
    module: require('@/assets/images/gifts/icon-check-black.svg'),
    hash: '9fc6077c',
  },
  'images/gifts/icon-check-green.svg': {
    module: require('@/assets/images/gifts/icon-check-green.svg'),
    hash: 'ac4bd5ef',
  },
  'images/gifts/icon-copy.svg': {
    module: require('@/assets/images/gifts/icon-copy.svg'),
    hash: '8bae7ebd',
  },
  'images/gifts/icon-key.svg': {
    module: require('@/assets/images/gifts/icon-key.svg'),
    hash: 'e21e9f1c',
  },
  'images/gifts/icon-link-warning.svg': {
    module: require('@/assets/images/gifts/icon-link-warning.svg'),
    hash: '0d583ad3',
  },
  'images/gifts/icon-link.svg': {
    module: require('@/assets/images/gifts/icon-link.svg'),
    hash: '0aab15c7',
  },
  'images/gifts/icon-msg.svg': {
    module: require('@/assets/images/gifts/icon-msg.svg'),
    hash: 'a11b0c56',
  },
  'images/gifts/icon-plus.svg': {
    module: require('@/assets/images/gifts/icon-plus.svg'),
    hash: '7a717ca8',
  },
  'images/gifts/icon-share.svg': {
    module: require('@/assets/images/gifts/icon-share.svg'),
    hash: '4bac295d',
  },
  'images/gifts/icon-x-small.svg': {
    module: require('@/assets/images/gifts/icon-x-small.svg'),
    hash: 'a4a0244c',
  },
  'images/gifts/icon-x.svg': {
    module: require('@/assets/images/gifts/icon-x.svg'),
    hash: 'd5adb2dc',
  },
  'images/gifts/opened-card-glow.svg': {
    module: require('@/assets/images/gifts/opened-card-glow.svg'),
    hash: '36cb1b37',
  },
  'images/gifts/opened-glow-inner.svg': {
    module: require('@/assets/images/gifts/opened-glow-inner.svg'),
    hash: '3a9e3084',
  },
  'images/gifts/opened-glow-outer.svg': {
    module: require('@/assets/images/gifts/opened-glow-outer.svg'),
    hash: '5b79655d',
  },
  'images/gifts/opened-snow.svg': {
    module: require('@/assets/images/gifts/opened-snow.svg'),
    hash: 'bd0439d0',
  },
  'images/gifts/opening-glow-burst.svg': {
    module: require('@/assets/images/gifts/opening-glow-burst.svg'),
    hash: 'af2ba2bb',
  },
  'images/gifts/opening-glow-inner.svg': {
    module: require('@/assets/images/gifts/opening-glow-inner.svg'),
    hash: '2ae52d0b',
  },
  'images/gifts/opening-glow-outer.svg': {
    module: require('@/assets/images/gifts/opening-glow-outer.svg'),
    hash: '74cdcfc2',
  },
  'images/gifts/opening-snow.svg': {
    module: require('@/assets/images/gifts/opening-snow.svg'),
    hash: '75d98d52',
  },
  'images/gifts/page-glow.svg': {
    module: require('@/assets/images/gifts/page-glow.svg'),
    hash: '5d7b102c',
  },
  'images/gifts/page-snow.svg': {
    module: require('@/assets/images/gifts/page-snow.svg'),
    hash: 'b3476a14',
  },
  'images/gifts/ready-glow.svg': {
    module: require('@/assets/images/gifts/ready-glow.svg'),
    hash: '0dd389d4',
  },
  'images/gifts/ready-snow.svg': {
    module: require('@/assets/images/gifts/ready-snow.svg'),
    hash: '5f91005e',
  },
  'images/gifts/send-glow-christmas.svg': {
    module: require('@/assets/images/gifts/send-glow-christmas.svg'),
    hash: 'afa510e4',
  },
  'images/gifts/send-glow-plain.svg': {
    module: require('@/assets/images/gifts/send-glow-plain.svg'),
    hash: '73c7419b',
  },
  'images/gifts/send-glow-snow.svg': {
    module: require('@/assets/images/gifts/send-glow-snow.svg'),
    hash: '1e86c298',
  },
  'images/gifts/send-glow-solid.svg': {
    module: require('@/assets/images/gifts/send-glow-solid.svg'),
    hash: '0eff05fc',
  },
  'images/gifts/solid-logo.png': {
    module: require('@/assets/images/gifts/solid-logo.png'),
    hash: '853a5341',
  },
  'images/gifts/takeback-glow.svg': {
    module: require('@/assets/images/gifts/takeback-glow.svg'),
    hash: 'a74ba19e',
  },
  'images/gifts/tap-glow.svg': {
    module: require('@/assets/images/gifts/tap-glow.svg'),
    hash: 'f13dfd89',
  },
  'images/gifts/tap-snow.svg': {
    module: require('@/assets/images/gifts/tap-snow.svg'),
    hash: '88914476',
  },
  'images/gifts/tile-glow.svg': {
    module: require('@/assets/images/gifts/tile-glow.svg'),
    hash: '4f654d2a',
  },
  'images/gifts/token-usdc.svg': {
    module: require('@/assets/images/gifts/token-usdc.svg'),
    hash: '907dba9e',
  },
  'images/gifts/unavailable-glow.svg': {
    module: require('@/assets/images/gifts/unavailable-glow.svg'),
    hash: '7d082a59',
  },
  'images/globe-green.png': {
    module: require('@/assets/images/globe-green.png'),
    hash: 'ba254b95',
  },
  'images/gnosis.png': { module: require('@/assets/images/gnosis.png'), hash: '45d981b5' },
  'images/google-pay-circle.tsx': {
    module: require('@/assets/images/google-pay-circle.tsx'),
    hash: '315b524b',
  },
  'images/google_pay.png': { module: require('@/assets/images/google_pay.png'), hash: '78c91f8f' },
  'images/gray_onboarding_bg.png': {
    module: require('@/assets/images/gray_onboarding_bg.png'),
    hash: 'b4c20e0b',
  },
  'images/green-diamond-background.png': {
    module: require('@/assets/images/green-diamond-background.png'),
    hash: '77e8c90d',
  },
  'images/green-diamond.png': {
    module: require('@/assets/images/green-diamond.png'),
    hash: '1132ebfd',
  },
  'images/green_onboarding_bg.png': {
    module: require('@/assets/images/green_onboarding_bg.png'),
    hash: 'c358e28f',
  },
  'images/header-help.tsx': {
    module: require('@/assets/images/header-help.tsx'),
    hash: '2e866867',
  },
  'images/header-support.tsx': {
    module: require('@/assets/images/header-support.tsx'),
    hash: 'fd52b27e',
  },
  'images/home-card.tsx': { module: require('@/assets/images/home-card.tsx'), hash: '08bd1dde' },
  'images/home-cashback-promo-10.png': {
    module: require('@/assets/images/home-cashback-promo-10.png'),
    hash: '40f7c0c9',
  },
  'images/home-cashback-promo-glow.svg': {
    module: require('@/assets/images/home-cashback-promo-glow.svg'),
    hash: 'fdb0d87c',
  },
  'images/home-fund.tsx': { module: require('@/assets/images/home-fund.tsx'), hash: 'b5101922' },
  'images/home-qr.tsx': { module: require('@/assets/images/home-qr.tsx'), hash: '0c89afeb' },
  'images/home-send.tsx': { module: require('@/assets/images/home-send.tsx'), hash: '7a61497d' },
  'images/home-spend-tiles/cashback-glow.svg': {
    module: require('@/assets/images/home-spend-tiles/cashback-glow.svg'),
    hash: '983bb273',
  },
  'images/home-spend-tiles/down.svg': {
    module: require('@/assets/images/home-spend-tiles/down.svg'),
    hash: 'f6b1176e',
  },
  'images/home-spend-tiles/spend-glow.svg': {
    module: require('@/assets/images/home-spend-tiles/spend-glow.svg'),
    hash: '28bc2ca1',
  },
  'images/home-swap.tsx': { module: require('@/assets/images/home-swap.tsx'), hash: 'ba220974' },
  'images/identity-review.png': {
    module: require('@/assets/images/identity-review.png'),
    hash: '6fe74800',
  },
  'images/info-error.tsx': { module: require('@/assets/images/info-error.tsx'), hash: '75c1c092' },
  'images/invite/card-glass-desktop.png': {
    module: require('@/assets/images/invite/card-glass-desktop.png'),
    hash: '983b39bd',
  },
  'images/invite/card-glass-mobile.png': {
    module: require('@/assets/images/invite/card-glass-mobile.png'),
    hash: 'aaf51c63',
  },
  'images/invite/hero-light.jpg': {
    module: require('@/assets/images/invite/hero-light.jpg'),
    hash: 'dd5a0829',
  },
  'images/invite-open-graph.png': {
    module: require('@/assets/images/invite-open-graph.png'),
    hash: 'a3f9d535',
  },
  'images/invite-yellow.png': {
    module: require('@/assets/images/invite-yellow.png'),
    hash: '0175f2e5',
  },
  'images/ios-icon.png': { module: require('@/assets/images/ios-icon.png'), hash: '0ac16275' },
  'images/ipor-fusion.png': {
    module: require('@/assets/images/ipor-fusion.png'),
    hash: '5605920f',
  },
  'images/kaia.png': { module: require('@/assets/images/kaia.png'), hash: 'bfdb145e' },
  'images/key-muted.png': { module: require('@/assets/images/key-muted.png'), hash: '041c4fd4' },
  'images/key.png': { module: require('@/assets/images/key.png'), hash: '2a016399' },
  'images/key.tsx': { module: require('@/assets/images/key.tsx'), hash: 'de44f15d' },
  'images/kyc_under_review.png': {
    module: require('@/assets/images/kyc_under_review.png'),
    hash: '9f6bccd4',
  },
  'images/left-chevron.png': {
    module: require('@/assets/images/left-chevron.png'),
    hash: 'd14a9270',
  },
  'images/legal.tsx': { module: require('@/assets/images/legal.tsx'), hash: 'c5189cad' },
  'images/lifebuoy.tsx': { module: require('@/assets/images/lifebuoy.tsx'), hash: 'bd7fd8cc' },
  'images/login_key_icon.tsx': {
    module: require('@/assets/images/login_key_icon.tsx'),
    hash: 'e5bb391a',
  },
  'images/logout.tsx': { module: require('@/assets/images/logout.tsx'), hash: 'd540e375' },
  'images/mantle.png': { module: require('@/assets/images/mantle.png'), hash: '0946f772' },
  'images/merkl.png': { module: require('@/assets/images/merkl.png'), hash: 'c4c14095' },
  'images/messages.tsx': { module: require('@/assets/images/messages.tsx'), hash: '37cbc1f8' },
  'images/metamask.tsx': { module: require('@/assets/images/metamask.tsx'), hash: '32683a7e' },
  'images/morpho.png': { module: require('@/assets/images/morpho.png'), hash: 'c159616d' },
  'images/mxn-fiat-currency.tsx': {
    module: require('@/assets/images/mxn-fiat-currency.tsx'),
    hash: 'aa8e75e4',
  },
  'images/near.png': { module: require('@/assets/images/near.png'), hash: 'ae5ecb7c' },
  'images/no_funds_deposit_icon.png': {
    module: require('@/assets/images/no_funds_deposit_icon.png'),
    hash: '69b1f817',
  },
  'images/no_funds_earn_icon.png': {
    module: require('@/assets/images/no_funds_earn_icon.png'),
    hash: 'c1d01a5d',
  },
  'images/no_funds_withdraw_icon.png': {
    module: require('@/assets/images/no_funds_withdraw_icon.png'),
    hash: '972fd805',
  },
  'images/notification-drawer-badge.svg': {
    module: require('@/assets/images/notification-drawer-badge.svg'),
    hash: '97cfa38a',
  },
  'images/notification-drawer-bell.svg': {
    module: require('@/assets/images/notification-drawer-bell.svg'),
    hash: 'f633cc12',
  },
  'images/notification-drawer-ring-large.svg': {
    module: require('@/assets/images/notification-drawer-ring-large.svg'),
    hash: 'f5a1cdd1',
  },
  'images/notification-drawer-ring-small.svg': {
    module: require('@/assets/images/notification-drawer-ring-small.svg'),
    hash: '65c5b444',
  },
  'images/notification.tsx': {
    module: require('@/assets/images/notification.tsx'),
    hash: '4ee89298',
  },
  'images/onboarding-landing-mark.svg': {
    module: require('@/assets/images/onboarding-landing-mark.svg'),
    hash: '14373c77',
  },
  'images/onboarding-landing-solid.svg': {
    module: require('@/assets/images/onboarding-landing-solid.svg'),
    hash: '9373294b',
  },
  'images/onboarding-welcome-key.svg': {
    module: require('@/assets/images/onboarding-welcome-key.svg'),
    hash: '4abaf0dc',
  },
  'images/onboarding-welcome-logo.svg': {
    module: require('@/assets/images/onboarding-welcome-logo.svg'),
    hash: '278d6481',
  },
  'images/onboarding_hero_bg.png': {
    module: require('@/assets/images/onboarding_hero_bg.png'),
    hash: 'f652000f',
  },
  'images/onboarding_solid.png': {
    module: require('@/assets/images/onboarding_solid.png'),
    hash: '31c6f95b',
  },
  'images/one-percent-cashback.png': {
    module: require('@/assets/images/one-percent-cashback.png'),
    hash: 'e3f22ad7',
  },
  'images/op.png': { module: require('@/assets/images/op.png'), hash: 'a183571d' },
  'images/overview-reallocation.png': {
    module: require('@/assets/images/overview-reallocation.png'),
    hash: '1fe69541',
  },
  'images/overview-risk-adjusted.png': {
    module: require('@/assets/images/overview-risk-adjusted.png'),
    hash: '659fdb7d',
  },
  'images/overview-withdraw.png': {
    module: require('@/assets/images/overview-withdraw.png'),
    hash: '1f8ed8ac',
  },
  'images/passkey-fingerprint-glow.png': {
    module: require('@/assets/images/passkey-fingerprint-glow.png'),
    hash: 'c4be05ab',
  },
  'images/passkey-outline-glow.png': {
    module: require('@/assets/images/passkey-outline-glow.png'),
    hash: '96ff3015',
  },
  'images/passkey-svg.tsx': {
    module: require('@/assets/images/passkey-svg.tsx'),
    hash: '63ee97b3',
  },
  'images/paxg.png': { module: require('@/assets/images/paxg.png'), hash: 'b2a62a01' },
  'images/pendle.png': { module: require('@/assets/images/pendle.png'), hash: 'aceaea5e' },
  'images/percentage_circles.png': {
    module: require('@/assets/images/percentage_circles.png'),
    hash: '07cadb92',
  },
  'images/person-key.tsx': { module: require('@/assets/images/person-key.tsx'), hash: '832d595f' },
  'images/plasma.png': { module: require('@/assets/images/plasma.png'), hash: 'af69e3fd' },
  'images/points-star.png': {
    module: require('@/assets/images/points-star.png'),
    hash: '89db8759',
  },
  'images/points_large.png': {
    module: require('@/assets/images/points_large.png'),
    hash: 'ffc02ca9',
  },
  'images/polygon.png': { module: require('@/assets/images/polygon.png'), hash: 'ba45be44' },
  'images/portfolio/back.svg': {
    module: require('@/assets/images/portfolio/back.svg'),
    hash: 'cdb8b9d9',
  },
  'images/portfolio/card.svg': {
    module: require('@/assets/images/portfolio/card.svg'),
    hash: '9a4b95e5',
  },
  'images/portfolio/down.svg': {
    module: require('@/assets/images/portfolio/down.svg'),
    hash: '8a42dd6f',
  },
  'images/portfolio/eth.svg': {
    module: require('@/assets/images/portfolio/eth.svg'),
    hash: '39342e23',
  },
  'images/portfolio/euro.svg': {
    module: require('@/assets/images/portfolio/euro.svg'),
    hash: '8b001621',
  },
  'images/portfolio/eye.svg': {
    module: require('@/assets/images/portfolio/eye.svg'),
    hash: '4ea6be2c',
  },
  'images/portfolio/fuse.svg': {
    module: require('@/assets/images/portfolio/fuse.svg'),
    hash: 'fb03b872',
  },
  'images/portfolio/home-assets-borrowed.svg': {
    module: require('@/assets/images/portfolio/home-assets-borrowed.svg'),
    hash: 'fd65c365',
  },
  'images/portfolio/home-assets-chevron.svg': {
    module: require('@/assets/images/portfolio/home-assets-chevron.svg'),
    hash: 'a2bd85bf',
  },
  'images/portfolio/home-assets-lock.svg': {
    module: require('@/assets/images/portfolio/home-assets-lock.svg'),
    hash: '1c48d942',
  },
  'images/portfolio/lock.svg': {
    module: require('@/assets/images/portfolio/lock.svg'),
    hash: '5eaf10de',
  },
  'images/portfolio/usd.svg': {
    module: require('@/assets/images/portfolio/usd.svg'),
    hash: 'b76a1a4a',
  },
  'images/portfolio/usdc.svg': {
    module: require('@/assets/images/portfolio/usdc.svg'),
    hash: '0b73bbc5',
  },
  'images/process.tsx': { module: require('@/assets/images/process.tsx'), hash: '64facfee' },
  'images/profile-hub/arrow-left.svg': {
    module: require('@/assets/images/profile-hub/arrow-left.svg'),
    hash: 'f08cad06',
  },
  'images/profile-hub/badge-check.svg': {
    module: require('@/assets/images/profile-hub/badge-check.svg'),
    hash: '645c822e',
  },
  'images/profile-hub/bell.svg': {
    module: require('@/assets/images/profile-hub/bell.svg'),
    hash: '53cae15c',
  },
  'images/profile-hub/chevron-right.svg': {
    module: require('@/assets/images/profile-hub/chevron-right.svg'),
    hash: 'fb534a38',
  },
  'images/profile-hub/credit-card.svg': {
    module: require('@/assets/images/profile-hub/credit-card.svg'),
    hash: '7d583e02',
  },
  'images/profile-hub/file-down.svg': {
    module: require('@/assets/images/profile-hub/file-down.svg'),
    hash: '55cc6d0a',
  },
  'images/profile-hub/file-text.svg': {
    module: require('@/assets/images/profile-hub/file-text.svg'),
    hash: '2bd1842b',
  },
  'images/profile-hub/key-round.svg': {
    module: require('@/assets/images/profile-hub/key-round.svg'),
    hash: 'bc2548ef',
  },
  'images/profile-hub/life-buoy.svg': {
    module: require('@/assets/images/profile-hub/life-buoy.svg'),
    hash: 'e1caaadc',
  },
  'images/profile-hub/lock.svg': {
    module: require('@/assets/images/profile-hub/lock.svg'),
    hash: 'ec2b982a',
  },
  'images/profile-hub/log-out.svg': {
    module: require('@/assets/images/profile-hub/log-out.svg'),
    hash: '54d43cb4',
  },
  'images/profile-hub/mail.svg': {
    module: require('@/assets/images/profile-hub/mail.svg'),
    hash: '323ddc80',
  },
  'images/profile-hub/pencil.svg': {
    module: require('@/assets/images/profile-hub/pencil.svg'),
    hash: '1f758ba3',
  },
  'images/profile-hub/shield-check.svg': {
    module: require('@/assets/images/profile-hub/shield-check.svg'),
    hash: 'c444a1c8',
  },
  'images/profile-hub/sparkle.svg': {
    module: require('@/assets/images/profile-hub/sparkle.svg'),
    hash: '25b2fc7b',
  },
  'images/profile-hub/telegram.svg': {
    module: require('@/assets/images/profile-hub/telegram.svg'),
    hash: 'ac2cab48',
  },
  'images/profile-hub/user-round.svg': {
    module: require('@/assets/images/profile-hub/user-round.svg'),
    hash: '00e2f8a5',
  },
  'images/profile-hub/users-round.svg': {
    module: require('@/assets/images/profile-hub/users-round.svg'),
    hash: '4f114b27',
  },
  'images/profile-hub/x.svg': {
    module: require('@/assets/images/profile-hub/x.svg'),
    hash: 'd9c49bd9',
  },
  'images/profile.tsx': { module: require('@/assets/images/profile.tsx'), hash: 'd9b450e5' },
  'images/public_address.png': {
    module: require('@/assets/images/public_address.png'),
    hash: '039e2815',
  },
  'images/purple_onboarding_bg.png': {
    module: require('@/assets/images/purple_onboarding_bg.png'),
    hash: 'd1e4a1fb',
  },
  'images/question-mark-gray.png': {
    module: require('@/assets/images/question-mark-gray.png'),
    hash: '327f0025',
  },
  'images/question-mark.png': {
    module: require('@/assets/images/question-mark.png'),
    hash: '958654b9',
  },
  'images/question.tsx': { module: require('@/assets/images/question.tsx'), hash: '8b7173f8' },
  'images/refer_friend.png': {
    module: require('@/assets/images/refer_friend.png'),
    hash: 'b23496a3',
  },
  'images/referral-3d.png': {
    module: require('@/assets/images/referral-3d.png'),
    hash: '5d0bdece',
  },
  'images/referral-hero-avatar-back.svg': {
    module: require('@/assets/images/referral-hero-avatar-back.svg'),
    hash: '6d13f992',
  },
  'images/referral-hero-avatar-front.svg': {
    module: require('@/assets/images/referral-hero-avatar-front.svg'),
    hash: '3b3ee855',
  },
  'images/referral-hero-avatar-middle.svg': {
    module: require('@/assets/images/referral-hero-avatar-middle.svg'),
    hash: '4236d5e8',
  },
  'images/referral-new-copy-link.png': {
    module: require('@/assets/images/referral-new-copy-link.png'),
    hash: '3a5a9627',
  },
  'images/referral-new-glow.png': {
    module: require('@/assets/images/referral-new-glow.png'),
    hash: 'a35ca07e',
  },
  'images/referral-new-icon-account.png': {
    module: require('@/assets/images/referral-new-icon-account.png'),
    hash: '5e2f8742',
  },
  'images/referral-new-icon-deposit.png': {
    module: require('@/assets/images/referral-new-icon-deposit.png'),
    hash: 'b05e9c87',
  },
  'images/referral-new-icon-wallet.png': {
    module: require('@/assets/images/referral-new-icon-wallet.png'),
    hash: '3d569d78',
  },
  'images/referral-new-more.png': {
    module: require('@/assets/images/referral-new-more.png'),
    hash: 'e7a1d7bd',
  },
  'images/referral-new-telegram.png': {
    module: require('@/assets/images/referral-new-telegram.png'),
    hash: 'daf0ca72',
  },
  'images/referral-new-whatsapp.png': {
    module: require('@/assets/images/referral-new-whatsapp.png'),
    hash: '6a535fd2',
  },
  'images/referral-v4/card-16.svg': {
    module: require('@/assets/images/referral-v4/card-16.svg'),
    hash: '83913ba2',
  },
  'images/referral-v4/card-40.svg': {
    module: require('@/assets/images/referral-v4/card-40.svg'),
    hash: '795f910d',
  },
  'images/referral-v4/card-bonus-16.svg': {
    module: require('@/assets/images/referral-v4/card-bonus-16.svg'),
    hash: 'bfb16c04',
  },
  'images/referral-v4/chevron-16.svg': {
    module: require('@/assets/images/referral-v4/chevron-16.svg'),
    hash: '572b98da',
  },
  'images/referral-v4/chevron.svg': {
    module: require('@/assets/images/referral-v4/chevron.svg'),
    hash: '014a80ed',
  },
  'images/referral-v4/clock.svg': {
    module: require('@/assets/images/referral-v4/clock.svg'),
    hash: 'dc941dfa',
  },
  'images/referral-v4/close.svg': {
    module: require('@/assets/images/referral-v4/close.svg'),
    hash: '4a70ca15',
  },
  'images/referral-v4/copy.svg': {
    module: require('@/assets/images/referral-v4/copy.svg'),
    hash: '6e0b861b',
  },
  'images/referral-v4/friends.svg': {
    module: require('@/assets/images/referral-v4/friends.svg'),
    hash: '6fe33363',
  },
  'images/referral-v4/gift-16.svg': {
    module: require('@/assets/images/referral-v4/gift-16.svg'),
    hash: '8f86b063',
  },
  'images/referral-v4/gift-72.svg': {
    module: require('@/assets/images/referral-v4/gift-72.svg'),
    hash: '772c169d',
  },
  'images/referral-v4/reward-big-spender-32.svg': {
    module: require('@/assets/images/referral-v4/reward-big-spender-32.svg'),
    hash: '4428bb87',
  },
  'images/referral-v4/reward-big-spender-36.svg': {
    module: require('@/assets/images/referral-v4/reward-big-spender-36.svg'),
    hash: '73424f81',
  },
  'images/referral-v4/reward-big-spender-40.svg': {
    module: require('@/assets/images/referral-v4/reward-big-spender-40.svg'),
    hash: 'a0bf9440',
  },
  'images/referral-v4/reward-big-spender-56.svg': {
    module: require('@/assets/images/referral-v4/reward-big-spender-56.svg'),
    hash: 'e47546dc',
  },
  'images/referral-v4/reward-share-32.svg': {
    module: require('@/assets/images/referral-v4/reward-share-32.svg'),
    hash: '3a539017',
  },
  'images/referral-v4/reward-share-36.svg': {
    module: require('@/assets/images/referral-v4/reward-share-36.svg'),
    hash: '330b3890',
  },
  'images/referral-v4/reward-share-40.svg': {
    module: require('@/assets/images/referral-v4/reward-share-40.svg'),
    hash: '1295ea0f',
  },
  'images/referral-v4/reward-share-56.svg': {
    module: require('@/assets/images/referral-v4/reward-share-56.svg'),
    hash: 'a33ebe2a',
  },
  'images/referral-v4/reward-upgrade-32.svg': {
    module: require('@/assets/images/referral-v4/reward-upgrade-32.svg'),
    hash: 'd2f763ef',
  },
  'images/referral-v4/reward-upgrade-36.svg': {
    module: require('@/assets/images/referral-v4/reward-upgrade-36.svg'),
    hash: 'bfe5fade',
  },
  'images/referral-v4/reward-upgrade-40.svg': {
    module: require('@/assets/images/referral-v4/reward-upgrade-40.svg'),
    hash: '5c0b75fb',
  },
  'images/referral-v4/reward-upgrade-56.svg': {
    module: require('@/assets/images/referral-v4/reward-upgrade-56.svg'),
    hash: 'b3f40140',
  },
  'images/referral-v4/reward-welcome-32.svg': {
    module: require('@/assets/images/referral-v4/reward-welcome-32.svg'),
    hash: 'dd8b090f',
  },
  'images/referral-v4/reward-welcome-36.svg': {
    module: require('@/assets/images/referral-v4/reward-welcome-36.svg'),
    hash: 'd122fd1d',
  },
  'images/referral-v4/reward-welcome-40.svg': {
    module: require('@/assets/images/referral-v4/reward-welcome-40.svg'),
    hash: '96221a33',
  },
  'images/referral-v4/reward-welcome-56.svg': {
    module: require('@/assets/images/referral-v4/reward-welcome-56.svg'),
    hash: '9467c688',
  },
  'images/referral_large.png': {
    module: require('@/assets/images/referral_large.png'),
    hash: '79bcfd00',
  },
  'images/region-benefit-deposits.svg': {
    module: require('@/assets/images/region-benefit-deposits.svg'),
    hash: 'a946c20c',
  },
  'images/region-benefit-gas.svg': {
    module: require('@/assets/images/region-benefit-gas.svg'),
    hash: '2c5d5e93',
  },
  'images/region-benefit-points.svg': {
    module: require('@/assets/images/region-benefit-points.svg'),
    hash: '16cf94d2',
  },
  'images/region-benefit-referral.svg': {
    module: require('@/assets/images/region-benefit-referral.svg'),
    hash: '0e0ec3b8',
  },
  'images/region-benefit-send.svg': {
    module: require('@/assets/images/region-benefit-send.svg'),
    hash: 'e4fac307',
  },
  'images/region-benefit-yield.svg': {
    module: require('@/assets/images/region-benefit-yield.svg'),
    hash: 'd5e9d9f3',
  },
  'images/region-unavailable-glow.svg': {
    module: require('@/assets/images/region-unavailable-glow.svg'),
    hash: '6f8a0a4f',
  },
  'images/region-unavailable-va-flag.png': {
    module: require('@/assets/images/region-unavailable-va-flag.png'),
    hash: '3a1c6651',
  },
  'images/repay.png': { module: require('@/assets/images/repay.png'), hash: 'a6aa5cd8' },
  'images/reveal_card_details_icon.png': {
    module: require('@/assets/images/reveal_card_details_icon.png'),
    hash: 'd1c558ce',
  },
  'images/reward-popup-background.png': {
    module: require('@/assets/images/reward-popup-background.png'),
    hash: '1c87fc08',
  },
  'images/reward-star.png': {
    module: require('@/assets/images/reward-star.png'),
    hash: '5a43a288',
  },
  'images/reward-tier-star.png': {
    module: require('@/assets/images/reward-tier-star.png'),
    hash: 'e3b44279',
  },
  'images/rewards-points-star.svg': {
    module: require('@/assets/images/rewards-points-star.svg'),
    hash: '26997a2e',
  },
  'images/rewards-summary/green-highlight.svg': {
    module: require('@/assets/images/rewards-summary/green-highlight.svg'),
    hash: '17011071',
  },
  'images/rewards-summary/green-wash.svg': {
    module: require('@/assets/images/rewards-summary/green-wash.svg'),
    hash: '8a2ffa09',
  },
  'images/rewards-tiers/cashback-cap.png': {
    module: require('@/assets/images/rewards-tiers/cashback-cap.png'),
    hash: '47879d46',
  },
  'images/rewards-tiers/core-summary.png': {
    module: require('@/assets/images/rewards-tiers/core-summary.png'),
    hash: 'a92cddf6',
  },
  'images/rewards-tiers/core-tier-icons.tsx': {
    module: require('@/assets/images/rewards-tiers/core-tier-icons.tsx'),
    hash: '1c62358f',
  },
  'images/rewards-tiers/earn-chevron-right.svg': {
    module: require('@/assets/images/rewards-tiers/earn-chevron-right.svg'),
    hash: 'e9d6abe7',
  },
  'images/rewards-tiers/glow.svg': {
    module: require('@/assets/images/rewards-tiers/glow.svg'),
    hash: 'a0404d08',
  },
  'images/rewards-tiers/hero-core.png': {
    module: require('@/assets/images/rewards-tiers/hero-core.png'),
    hash: 'b662592d',
  },
  'images/rewards-tiers/hero-prime.png': {
    module: require('@/assets/images/rewards-tiers/hero-prime.png'),
    hash: 'b0c1ebda',
  },
  'images/rewards-tiers/hero-ultra.png': {
    module: require('@/assets/images/rewards-tiers/hero-ultra.png'),
    hash: 'd0c16a8d',
  },
  'images/rewards-tiers/logo-claude.svg': {
    module: require('@/assets/images/rewards-tiers/logo-claude.svg'),
    hash: '2908b46e',
  },
  'images/rewards-tiers/logo-disney-1.svg': {
    module: require('@/assets/images/rewards-tiers/logo-disney-1.svg'),
    hash: 'ffaf62df',
  },
  'images/rewards-tiers/logo-disney-2.svg': {
    module: require('@/assets/images/rewards-tiers/logo-disney-2.svg'),
    hash: 'b58efd43',
  },
  'images/rewards-tiers/logo-gemini.svg': {
    module: require('@/assets/images/rewards-tiers/logo-gemini.svg'),
    hash: '682cce28',
  },
  'images/rewards-tiers/logo-generic-1.svg': {
    module: require('@/assets/images/rewards-tiers/logo-generic-1.svg'),
    hash: '79d2b5ef',
  },
  'images/rewards-tiers/logo-generic-2.svg': {
    module: require('@/assets/images/rewards-tiers/logo-generic-2.svg'),
    hash: '3d74f2dc',
  },
  'images/rewards-tiers/logo-generic-3.svg': {
    module: require('@/assets/images/rewards-tiers/logo-generic-3.svg'),
    hash: '6d8db104',
  },
  'images/rewards-tiers/logo-generic-4.svg': {
    module: require('@/assets/images/rewards-tiers/logo-generic-4.svg'),
    hash: '879d8886',
  },
  'images/rewards-tiers/logo-generic-5.svg': {
    module: require('@/assets/images/rewards-tiers/logo-generic-5.svg'),
    hash: 'c5a25a6a',
  },
  'images/rewards-tiers/logo-netflix.svg': {
    module: require('@/assets/images/rewards-tiers/logo-netflix.svg'),
    hash: 'b0abcc46',
  },
  'images/rewards-tiers/logo-openai.svg': {
    module: require('@/assets/images/rewards-tiers/logo-openai.svg'),
    hash: '7d9ea5cf',
  },
  'images/rewards-tiers/points-invite-left.svg': {
    module: require('@/assets/images/rewards-tiers/points-invite-left.svg'),
    hash: '0a9f461a',
  },
  'images/rewards-tiers/points-invite-middle.svg': {
    module: require('@/assets/images/rewards-tiers/points-invite-middle.svg'),
    hash: 'f6f335c4',
  },
  'images/rewards-tiers/points-invite-right.svg': {
    module: require('@/assets/images/rewards-tiers/points-invite-right.svg'),
    hash: '0704fc1a',
  },
  'images/rewards-tiers/points-save.svg': {
    module: require('@/assets/images/rewards-tiers/points-save.svg'),
    hash: 'd97dd337',
  },
  'images/rewards-tiers/points-spend.svg': {
    module: require('@/assets/images/rewards-tiers/points-spend.svg'),
    hash: '47b4744c',
  },
  'images/rewards-tiers/points-swap.svg': {
    module: require('@/assets/images/rewards-tiers/points-swap.svg'),
    hash: '6c2e7510',
  },
  'images/rewards-tiers/prime-summary.png': {
    module: require('@/assets/images/rewards-tiers/prime-summary.png'),
    hash: 'd1e282a2',
  },
  'images/rewards-tiers/prime-tier-sparkle.png': {
    module: require('@/assets/images/rewards-tiers/prime-tier-sparkle.png'),
    hash: 'de1cd0c4',
  },
  'images/rewards-tiers/tier-headline-chevron.svg': {
    module: require('@/assets/images/rewards-tiers/tier-headline-chevron.svg'),
    hash: '49bdfdd1',
  },
  'images/rewards-tiers/tier-info.png': {
    module: require('@/assets/images/rewards-tiers/tier-info.png'),
    hash: 'a241ad7e',
  },
  'images/rewards-tiers/ultra-summary.png': {
    module: require('@/assets/images/rewards-tiers/ultra-summary.png'),
    hash: '6fc62d90',
  },
  'images/rewards-tiers/ultra-tier-sparkle.png': {
    module: require('@/assets/images/rewards-tiers/ultra-tier-sparkle.png'),
    hash: 'a06bb5c5',
  },
  'images/rewards-tiers/upgrade-card-cap.svg': {
    module: require('@/assets/images/rewards-tiers/upgrade-card-cap.svg'),
    hash: 'e469f639',
  },
  'images/rewards-tiers/upgrade-card-star.svg': {
    module: require('@/assets/images/rewards-tiers/upgrade-card-star.svg'),
    hash: '741a79ad',
  },
  'images/rewards-tiers/upgrade-card-subscription.svg': {
    module: require('@/assets/images/rewards-tiers/upgrade-card-subscription.svg'),
    hash: '2cd5b3b6',
  },
  'images/rewards-tiers/upgrade-card-yield.svg': {
    module: require('@/assets/images/rewards-tiers/upgrade-card-yield.svg'),
    hash: '0bbf9dce',
  },
  'images/rewards-tiers/v4/airline.svg': {
    module: require('@/assets/images/rewards-tiers/v4/airline.svg'),
    hash: '7670516b',
  },
  'images/rewards-tiers/v4/airlines.png': {
    module: require('@/assets/images/rewards-tiers/v4/airlines.png'),
    hash: '6543b921',
  },
  'images/rewards-tiers/v4/background.png': {
    module: require('@/assets/images/rewards-tiers/v4/background.png'),
    hash: 'cb166b3d',
  },
  'images/rewards-tiers/v4/cap.svg': {
    module: require('@/assets/images/rewards-tiers/v4/cap.svg'),
    hash: '15984fce',
  },
  'images/rewards-tiers/v4/card-core-still.png': {
    module: require('@/assets/images/rewards-tiers/v4/card-core-still.png'),
    hash: '794e4276',
  },
  'images/rewards-tiers/v4/card-core.png': {
    module: require('@/assets/images/rewards-tiers/v4/card-core.png'),
    hash: 'c9b7a214',
  },
  'images/rewards-tiers/v4/card-prime-still.png': {
    module: require('@/assets/images/rewards-tiers/v4/card-prime-still.png'),
    hash: '6480bb41',
  },
  'images/rewards-tiers/v4/card-prime.png': {
    module: require('@/assets/images/rewards-tiers/v4/card-prime.png'),
    hash: 'a81aa408',
  },
  'images/rewards-tiers/v4/card-ultra-still.png': {
    module: require('@/assets/images/rewards-tiers/v4/card-ultra-still.png'),
    hash: '7d0da229',
  },
  'images/rewards-tiers/v4/card-ultra.png': {
    module: require('@/assets/images/rewards-tiers/v4/card-ultra.png'),
    hash: '5f66a8bb',
  },
  'images/rewards-tiers/v4/fx.svg': {
    module: require('@/assets/images/rewards-tiers/v4/fx.svg'),
    hash: 'ca76736d',
  },
  'images/rewards-tiers/v4/lock.svg': {
    module: require('@/assets/images/rewards-tiers/v4/lock.svg'),
    hash: '2e7d27d9',
  },
  'images/rewards-tiers/v4/rides.png': {
    module: require('@/assets/images/rewards-tiers/v4/rides.png'),
    hash: '73c652d6',
  },
  'images/rewards-tiers/v4/stats-core-glass.png': {
    module: require('@/assets/images/rewards-tiers/v4/stats-core-glass.png'),
    hash: '748974c8',
  },
  'images/rewards-tiers/v4/stats-prime-glass.png': {
    module: require('@/assets/images/rewards-tiers/v4/stats-prime-glass.png'),
    hash: 'bb2a9503',
  },
  'images/rewards-tiers/v4/stats-ultra-glass.png': {
    module: require('@/assets/images/rewards-tiers/v4/stats-ultra-glass.png'),
    hash: 'fb6e4d2c',
  },
  'images/rewards-tiers/v4/yield.svg': {
    module: require('@/assets/images/rewards-tiers/v4/yield.svg'),
    hash: 'f4b0ad37',
  },
  'images/rewards-tiers/yield-boost.png': {
    module: require('@/assets/images/rewards-tiers/yield-boost.png'),
    hash: '0403ec32',
  },
  'images/rewards-upgrade-buy.png': {
    module: require('@/assets/images/rewards-upgrade-buy.png'),
    hash: '772373e8',
  },
  'images/rewards-upgrade-deposit.png': {
    module: require('@/assets/images/rewards-upgrade-deposit.png'),
    hash: '246b5c3b',
  },
  'images/rewards-welcome-texture.png': {
    module: require('@/assets/images/rewards-welcome-texture.png'),
    hash: '8dfadf4b',
  },
  'images/right-chevron.png': {
    module: require('@/assets/images/right-chevron.png'),
    hash: 'e996469a',
  },
  'images/rocket-lavender.png': {
    module: require('@/assets/images/rocket-lavender.png'),
    hash: 'fbcfcb9b',
  },
  'images/rocket-yellow.png': {
    module: require('@/assets/images/rocket-yellow.png'),
    hash: 'eff1d47a',
  },
  'images/save-yellow.png': {
    module: require('@/assets/images/save-yellow.png'),
    hash: '6b97a369',
  },
  'images/savings-eth-hero-background.jpg': {
    module: require('@/assets/images/savings-eth-hero-background.jpg'),
    hash: 'ed87af99',
  },
  'images/savings-fuse-hero-background.jpg': {
    module: require('@/assets/images/savings-fuse-hero-background.jpg'),
    hash: '65c0de22',
  },
  'images/savings-grow.png': {
    module: require('@/assets/images/savings-grow.png'),
    hash: 'e9cde107',
  },
  'images/savings-help-earn-chart.svg': {
    module: require('@/assets/images/savings-help-earn-chart.svg'),
    hash: '2f895e69',
  },
  'images/savings-help-earn-phone.png': {
    module: require('@/assets/images/savings-help-earn-phone.png'),
    hash: 'e04466b8',
  },
  'images/savings-help-withdraw-check.svg': {
    module: require('@/assets/images/savings-help-withdraw-check.svg'),
    hash: '0353c731',
  },
  'images/savings-nav-bar-icon.tsx': {
    module: require('@/assets/images/savings-nav-bar-icon.tsx'),
    hash: 'd9241a35',
  },
  'images/savings-usd-hero-background.jpg': {
    module: require('@/assets/images/savings-usd-hero-background.jpg'),
    hash: 'eaf91472',
  },
  'images/savings-vault-hero.png': {
    module: require('@/assets/images/savings-vault-hero.png'),
    hash: '5111639b',
  },
  'images/savings.tsx': { module: require('@/assets/images/savings.tsx'), hash: '860feed3' },
  'images/scan-address.tsx': {
    module: require('@/assets/images/scan-address.tsx'),
    hash: '91c9ca50',
  },
  'images/security_email.png': {
    module: require('@/assets/images/security_email.png'),
    hash: '7e1661ef',
  },
  'images/security_key.png': {
    module: require('@/assets/images/security_key.png'),
    hash: 'fe2dba08',
  },
  'images/security_totp.png': {
    module: require('@/assets/images/security_totp.png'),
    hash: '175e33f0',
  },
  'images/security_unlock.png': {
    module: require('@/assets/images/security_unlock.png'),
    hash: '3c010e52',
  },
  'images/send/br.svg': { module: require('@/assets/images/send/br.svg'), hash: 'b7ceb427' },
  'images/send/eth.svg': { module: require('@/assets/images/send/eth.svg'), hash: '498d0512' },
  'images/send/eu.svg': { module: require('@/assets/images/send/eu.svg'), hash: '485eab60' },
  'images/send/link.svg': { module: require('@/assets/images/send/link.svg'), hash: 'da41d937' },
  'images/send/ng.svg': { module: require('@/assets/images/send/ng.svg'), hash: 'a0c6bc6b' },
  'images/send/qr.svg': { module: require('@/assets/images/send/qr.svg'), hash: 'd3b1e2c8' },
  'images/send/solid.svg': { module: require('@/assets/images/send/solid.svg'), hash: '9ca2d9eb' },
  'images/send/us.svg': { module: require('@/assets/images/send/us.svg'), hash: '92708194' },
  'images/send/usdc.svg': { module: require('@/assets/images/send/usdc.svg'), hash: 'afa5d035' },
  'images/send/usdt.svg': { module: require('@/assets/images/send/usdt.svg'), hash: 'ca99f36f' },
  'images/send/wallet.svg': {
    module: require('@/assets/images/send/wallet.svg'),
    hash: 'e4f604bd',
  },
  'images/settings.tsx': { module: require('@/assets/images/settings.tsx'), hash: '52cb1947' },
  'images/settings_account_details.png': {
    module: require('@/assets/images/settings_account_details.png'),
    hash: 'a779bd0d',
  },
  'images/settings_help_and_support.png': {
    module: require('@/assets/images/settings_help_and_support.png'),
    hash: '8f981cfa',
  },
  'images/settings_logout.png': {
    module: require('@/assets/images/settings_logout.png'),
    hash: '58679d21',
  },
  'images/settings_security.png': {
    module: require('@/assets/images/settings_security.png'),
    hash: '80d7dfdf',
  },
  'images/settings_wallet_address.png': {
    module: require('@/assets/images/settings_wallet_address.png'),
    hash: '64a9622e',
  },
  'images/share-yellow-background.png': {
    module: require('@/assets/images/share-yellow-background.png'),
    hash: 'd25eb3c2',
  },
  'images/sign-out.tsx': { module: require('@/assets/images/sign-out.tsx'), hash: 'deb2a605' },
  'images/slvx.png': { module: require('@/assets/images/slvx.png'), hash: '220db66a' },
  'images/soeth-4x.png': { module: require('@/assets/images/soeth-4x.png'), hash: 'cbcdc20f' },
  'images/soeur-4x.png': { module: require('@/assets/images/soeur-4x.png'), hash: '925097e8' },
  'images/sofuse-4x.png': { module: require('@/assets/images/sofuse-4x.png'), hash: '1f01974a' },
  'images/sol.png': { module: require('@/assets/images/sol.png'), hash: 'c167375b' },
  'images/solid-4x.png': { module: require('@/assets/images/solid-4x.png'), hash: 'f6579942' },
  'images/solid-black-large.png': {
    module: require('@/assets/images/solid-black-large.png'),
    hash: '392a9c93',
  },
  'images/solid-dark-purple.png': {
    module: require('@/assets/images/solid-dark-purple.png'),
    hash: 'e599ecfa',
  },
  'images/solid-email-logo.png': {
    module: require('@/assets/images/solid-email-logo.png'),
    hash: 'bc075f1b',
  },
  'images/solid-favicon-180.png': {
    module: require('@/assets/images/solid-favicon-180.png'),
    hash: '0b2fb9ee',
  },
  'images/solid-favicon.svg': {
    module: require('@/assets/images/solid-favicon.svg'),
    hash: '092b0961',
  },
  'images/solid-green.png': {
    module: require('@/assets/images/solid-green.png'),
    hash: 'f7ce6371',
  },
  'images/solid-indigo.png': {
    module: require('@/assets/images/solid-indigo.png'),
    hash: '07538627',
  },
  'images/solid-logo-4x.png': {
    module: require('@/assets/images/solid-logo-4x.png'),
    hash: '593b3eae',
  },
  'images/solid-logo.png': { module: require('@/assets/images/solid-logo.png'), hash: '99ad52f2' },
  'images/solid-open-graph-v2.jpg': {
    module: require('@/assets/images/solid-open-graph-v2.jpg'),
    hash: 'c004df3f',
  },
  'images/solid-open-graph.png': {
    module: require('@/assets/images/solid-open-graph.png'),
    hash: 'a6009c39',
  },
  'images/solid-purple-large.png': {
    module: require('@/assets/images/solid-purple-large.png'),
    hash: 'ff520374',
  },
  'images/solid-status-bar.png': {
    module: require('@/assets/images/solid-status-bar.png'),
    hash: '6467d3dd',
  },
  'images/solid-tokens.png': {
    module: require('@/assets/images/solid-tokens.png'),
    hash: 'ea2832f8',
  },
  'images/solid-white.png': {
    module: require('@/assets/images/solid-white.png'),
    hash: '0d9729bf',
  },
  'images/solid-wordmark.png': {
    module: require('@/assets/images/solid-wordmark.png'),
    hash: '805abddf',
  },
  'images/solid.png': { module: require('@/assets/images/solid.png'), hash: '333f11d4' },
  'images/solid_logo_with_glare.png': {
    module: require('@/assets/images/solid_logo_with_glare.png'),
    hash: '13207041',
  },
  'images/sousd-4x.png': { module: require('@/assets/images/sousd-4x.png'), hash: '7b63e869' },
  'images/spend-mode-badge-dot.svg': {
    module: require('@/assets/images/spend-mode-badge-dot.svg'),
    hash: 'ca18418a',
  },
  'images/spend-mode-collateral-btc.svg': {
    module: require('@/assets/images/spend-mode-collateral-btc.svg'),
    hash: 'cb9fac79',
  },
  'images/spend-mode-collateral-eur.svg': {
    module: require('@/assets/images/spend-mode-collateral-eur.svg'),
    hash: '8b001621',
  },
  'images/spend-mode-collateral-usd.svg': {
    module: require('@/assets/images/spend-mode-collateral-usd.svg'),
    hash: '7a6755dc',
  },
  'images/spend-mode-credit-details-chevron.svg': {
    module: require('@/assets/images/spend-mode-credit-details-chevron.svg'),
    hash: '39b56859',
  },
  'images/spend-mode-credit-notice-badge.svg': {
    module: require('@/assets/images/spend-mode-credit-notice-badge.svg'),
    hash: '04ab236e',
  },
  'images/spend-mode-credit-notice-bg.png': {
    module: require('@/assets/images/spend-mode-credit-notice-bg.png'),
    hash: '37d02537',
  },
  'images/spend-mode-token-usdc.svg': {
    module: require('@/assets/images/spend-mode-token-usdc.svg'),
    hash: '313dd787',
  },
  'images/spend-mode-token-usdt.svg': {
    module: require('@/assets/images/spend-mode-token-usdt.svg'),
    hash: 'fd012dce',
  },
  'images/spend-mode-yield-usd.svg': {
    module: require('@/assets/images/spend-mode-yield-usd.svg'),
    hash: '115d5000',
  },
  'images/spend-yellow.png': {
    module: require('@/assets/images/spend-yellow.png'),
    hash: '98629c6c',
  },
  'images/spin-win/button-on.tsx': {
    module: require('@/assets/images/spin-win/button-on.tsx'),
    hash: 'a8367e6e',
  },
  'images/spin-win/left-flash.tsx': {
    module: require('@/assets/images/spin-win/left-flash.tsx'),
    hash: 'a6166724',
  },
  'images/spin-win/outline-fill.tsx': {
    module: require('@/assets/images/spin-win/outline-fill.tsx'),
    hash: '29abac04',
  },
  'images/spin-win/outline.tsx': {
    module: require('@/assets/images/spin-win/outline.tsx'),
    hash: 'b9c9ac57',
  },
  'images/spin-win/piggy-bank-3d.png': {
    module: require('@/assets/images/spin-win/piggy-bank-3d.png'),
    hash: '71fe52cb',
  },
  'images/spin-win/result-glow-circle.svg': {
    module: require('@/assets/images/spin-win/result-glow-circle.svg'),
    hash: 'c6bde890',
  },
  'images/spin-win/right-flash.tsx': {
    module: require('@/assets/images/spin-win/right-flash.tsx'),
    hash: '9e0156f5',
  },
  'images/spin-win/stop-wheel.png': {
    module: require('@/assets/images/spin-win/stop-wheel.png'),
    hash: '6fcfd02b',
  },
  'images/spin-win/top-triangle.tsx': {
    module: require('@/assets/images/spin-win/top-triangle.tsx'),
    hash: '6eca9aa4',
  },
  'images/splash-icon.png': {
    module: require('@/assets/images/splash-icon.png'),
    hash: 'efd642e5',
  },
  'images/spotify-openai-netflix.png': {
    module: require('@/assets/images/spotify-openai-netflix.png'),
    hash: '838a0f8c',
  },
  'images/star-bronze.png': {
    module: require('@/assets/images/star-bronze.png'),
    hash: '14067288',
  },
  'images/star-gold.png': { module: require('@/assets/images/star-gold.png'), hash: 'e96ddea2' },
  'images/star-green.png': { module: require('@/assets/images/star-green.png'), hash: 'c21e4f3c' },
  'images/star-silver.png': {
    module: require('@/assets/images/star-silver.png'),
    hash: '3c3d13e1',
  },
  'images/star-yellow-core.png': {
    module: require('@/assets/images/star-yellow-core.png'),
    hash: '16e1660e',
  },
  'images/star-yellow-prime.png': {
    module: require('@/assets/images/star-yellow-prime.png'),
    hash: '93079d16',
  },
  'images/star-yellow-ultra.png': {
    module: require('@/assets/images/star-yellow-ultra.png'),
    hash: '7663ac41',
  },
  'images/star.png': { module: require('@/assets/images/star.png'), hash: 'ed4389a9' },
  'images/stock-detail/help-chevron.svg': {
    module: require('@/assets/images/stock-detail/help-chevron.svg'),
    hash: '012bf1eb',
  },
  'images/stock-detail/live-dot.svg': {
    module: require('@/assets/images/stock-detail/live-dot.svg'),
    hash: 'f4974f47',
  },
  'images/stock-detail/stock-chevron.svg': {
    module: require('@/assets/images/stock-detail/stock-chevron.svg'),
    hash: '7b2ac6eb',
  },
  'images/stock-detail/yield-chevron.svg': {
    module: require('@/assets/images/stock-detail/yield-chevron.svg'),
    hash: 'a254d1b0',
  },
  'images/stock-earning-dot.svg': {
    module: require('@/assets/images/stock-earning-dot.svg'),
    hash: '061656d7',
  },
  'images/stock-yield.svg': {
    module: require('@/assets/images/stock-yield.svg'),
    hash: 'df363b56',
  },
  'images/stocks/aaplc.png': {
    module: require('@/assets/images/stocks/aaplc.png'),
    hash: 'd1c7fe08',
  },
  'images/stocks/amznc.png': {
    module: require('@/assets/images/stocks/amznc.png'),
    hash: '83fe7d01',
  },
  'images/stocks/antc.png': {
    module: require('@/assets/images/stocks/antc.png'),
    hash: '05fdd185',
  },
  'images/stocks/googlc.png': {
    module: require('@/assets/images/stocks/googlc.png'),
    hash: '20c31f0b',
  },
  'images/stocks/metac.png': {
    module: require('@/assets/images/stocks/metac.png'),
    hash: '25df61dd',
  },
  'images/stocks/msftc.png': {
    module: require('@/assets/images/stocks/msftc.png'),
    hash: '3f8ef56e',
  },
  'images/stocks/nvdac.png': {
    module: require('@/assets/images/stocks/nvdac.png'),
    hash: '42684c20',
  },
  'images/stocks/spcxc.png': {
    module: require('@/assets/images/stocks/spcxc.png'),
    hash: 'e70cfd83',
  },
  'images/stocks/tslac.png': {
    module: require('@/assets/images/stocks/tslac.png'),
    hash: 'fa321214',
  },
  'images/subscription-cashback/airfrance.svg': {
    module: require('@/assets/images/subscription-cashback/airfrance.svg'),
    hash: '6e83325c',
  },
  'images/subscription-cashback/airline-ring.svg': {
    module: require('@/assets/images/subscription-cashback/airline-ring.svg'),
    hash: 'f26cafdd',
  },
  'images/subscription-cashback/amazon.svg': {
    module: require('@/assets/images/subscription-cashback/amazon.svg'),
    hash: 'cd312643',
  },
  'images/subscription-cashback/americanairlines.svg': {
    module: require('@/assets/images/subscription-cashback/americanairlines.svg'),
    hash: 'fc557dbd',
  },
  'images/subscription-cashback/apple-music.svg': {
    module: require('@/assets/images/subscription-cashback/apple-music.svg'),
    hash: 'a68b3567',
  },
  'images/subscription-cashback/apple-tv.svg': {
    module: require('@/assets/images/subscription-cashback/apple-tv.svg'),
    hash: '4188e562',
  },
  'images/subscription-cashback/bolt.svg': {
    module: require('@/assets/images/subscription-cashback/bolt.svg'),
    hash: '4ae96eb2',
  },
  'images/subscription-cashback/britishairways.svg': {
    module: require('@/assets/images/subscription-cashback/britishairways.svg'),
    hash: '78195449',
  },
  'images/subscription-cashback/cabify.png': {
    module: require('@/assets/images/subscription-cashback/cabify.png'),
    hash: '119c7d11',
  },
  'images/subscription-cashback/claude.svg': {
    module: require('@/assets/images/subscription-cashback/claude.svg'),
    hash: '50ca975c',
  },
  'images/subscription-cashback/cursor.svg': {
    module: require('@/assets/images/subscription-cashback/cursor.svg'),
    hash: '7d1c9f38',
  },
  'images/subscription-cashback/deezer.svg': {
    module: require('@/assets/images/subscription-cashback/deezer.svg'),
    hash: 'cf2fb269',
  },
  'images/subscription-cashback/delta.svg': {
    module: require('@/assets/images/subscription-cashback/delta.svg'),
    hash: 'b8540980',
  },
  'images/subscription-cashback/disney-plus.svg': {
    module: require('@/assets/images/subscription-cashback/disney-plus.svg'),
    hash: 'eaaf36af',
  },
  'images/subscription-cashback/disney.svg': {
    module: require('@/assets/images/subscription-cashback/disney.svg'),
    hash: 'e09188ee',
  },
  'images/subscription-cashback/easyjet.svg': {
    module: require('@/assets/images/subscription-cashback/easyjet.svg'),
    hash: '984c4999',
  },
  'images/subscription-cashback/emirates.svg': {
    module: require('@/assets/images/subscription-cashback/emirates.svg'),
    hash: 'f40d4e16',
  },
  'images/subscription-cashback/freenow.svg': {
    module: require('@/assets/images/subscription-cashback/freenow.svg'),
    hash: 'c464f632',
  },
  'images/subscription-cashback/gemini.svg': {
    module: require('@/assets/images/subscription-cashback/gemini.svg'),
    hash: '17dfed0a',
  },
  'images/subscription-cashback/gojek.svg': {
    module: require('@/assets/images/subscription-cashback/gojek.svg'),
    hash: 'ff185fc3',
  },
  'images/subscription-cashback/grab.svg': {
    module: require('@/assets/images/subscription-cashback/grab.svg'),
    hash: 'b7408ec5',
  },
  'images/subscription-cashback/hbo.svg': {
    module: require('@/assets/images/subscription-cashback/hbo.svg'),
    hash: '1ff80b04',
  },
  'images/subscription-cashback/klm.svg': {
    module: require('@/assets/images/subscription-cashback/klm.svg'),
    hash: '401debad',
  },
  'images/subscription-cashback/lock.svg': {
    module: require('@/assets/images/subscription-cashback/lock.svg'),
    hash: '2e7d27d9',
  },
  'images/subscription-cashback/lufthansa.svg': {
    module: require('@/assets/images/subscription-cashback/lufthansa.svg'),
    hash: '31106feb',
  },
  'images/subscription-cashback/lyft.svg': {
    module: require('@/assets/images/subscription-cashback/lyft.svg'),
    hash: 'f7f4d076',
  },
  'images/subscription-cashback/netflix.svg': {
    module: require('@/assets/images/subscription-cashback/netflix.svg'),
    hash: '75bcbc7a',
  },
  'images/subscription-cashback/nintendo.png': {
    module: require('@/assets/images/subscription-cashback/nintendo.png'),
    hash: '06b09788',
  },
  'images/subscription-cashback/ola.svg': {
    module: require('@/assets/images/subscription-cashback/ola.svg'),
    hash: 'dda22530',
  },
  'images/subscription-cashback/openai.svg': {
    module: require('@/assets/images/subscription-cashback/openai.svg'),
    hash: '8504f420',
  },
  'images/subscription-cashback/playstation.svg': {
    module: require('@/assets/images/subscription-cashback/playstation.svg'),
    hash: 'fe8de99f',
  },
  'images/subscription-cashback/qatar.svg': {
    module: require('@/assets/images/subscription-cashback/qatar.svg'),
    hash: 'a51ceee0',
  },
  'images/subscription-cashback/ride-ring.svg': {
    module: require('@/assets/images/subscription-cashback/ride-ring.svg'),
    hash: 'f26cafdd',
  },
  'images/subscription-cashback/ryanair.svg': {
    module: require('@/assets/images/subscription-cashback/ryanair.svg'),
    hash: '99242380',
  },
  'images/subscription-cashback/singapore.svg': {
    module: require('@/assets/images/subscription-cashback/singapore.svg'),
    hash: 'd4cd22af',
  },
  'images/subscription-cashback/spotify.svg': {
    module: require('@/assets/images/subscription-cashback/spotify.svg'),
    hash: 'f95da99b',
  },
  'images/subscription-cashback/turkish.svg': {
    module: require('@/assets/images/subscription-cashback/turkish.svg'),
    hash: 'eb45b6a1',
  },
  'images/subscription-cashback/uber.svg': {
    module: require('@/assets/images/subscription-cashback/uber.svg'),
    hash: '0791f58b',
  },
  'images/subscription-cashback/unitedairlines.svg': {
    module: require('@/assets/images/subscription-cashback/unitedairlines.svg'),
    hash: '40c3b2d3',
  },
  'images/subscription-cashback/wizzair.svg': {
    module: require('@/assets/images/subscription-cashback/wizzair.svg'),
    hash: '019d651e',
  },
  'images/subscription-cashback/xbox.png': {
    module: require('@/assets/images/subscription-cashback/xbox.png'),
    hash: 'eaa4f917',
  },
  'images/subscription-cashback/youtube.svg': {
    module: require('@/assets/images/subscription-cashback/youtube.svg'),
    hash: 'f587f87b',
  },
  'images/support/avatar-glass.svg': {
    module: require('@/assets/images/support/avatar-glass.svg'),
    hash: 'd9261c42',
  },
  'images/support/avatar-spark.svg': {
    module: require('@/assets/images/support/avatar-spark.svg'),
    hash: '7eddf11c',
  },
  'images/support/shield.svg': {
    module: require('@/assets/images/support/shield.svg'),
    hash: '29cde848',
  },
  'images/support/sparkles.svg': {
    module: require('@/assets/images/support/sparkles.svg'),
    hash: 'd6d87396',
  },
  'images/support/users.svg': {
    module: require('@/assets/images/support/users.svg'),
    hash: '4f114b27',
  },
  'images/support-svg.tsx': {
    module: require('@/assets/images/support-svg.tsx'),
    hash: 'ecd74b24',
  },
  'images/support.tsx': { module: require('@/assets/images/support.tsx'), hash: '1462bd11' },
  'images/swap-yellow.png': {
    module: require('@/assets/images/swap-yellow.png'),
    hash: '7776c134',
  },
  'images/swap_circle.png': {
    module: require('@/assets/images/swap_circle.png'),
    hash: '5d84c53c',
  },
  'images/tempo.png': { module: require('@/assets/images/tempo.png'), hash: '4e2ddb51' },
  'images/three-percent.png': {
    module: require('@/assets/images/three-percent.png'),
    hash: 'f1e94427',
  },
  'images/trash.tsx': { module: require('@/assets/images/trash.tsx'), hash: 'feb342aa' },
  'images/tron.png': { module: require('@/assets/images/tron.png'), hash: 'ae0c615b' },
  'images/two-percent-yellow.png': {
    module: require('@/assets/images/two-percent-yellow.png'),
    hash: '71c88645',
  },
  'images/uni.png': { module: require('@/assets/images/uni.png'), hash: '1eafca7e' },
  'images/us.png': { module: require('@/assets/images/us.png'), hash: '5e8aa0bc' },
  'images/usd-fiat-currency.tsx': {
    module: require('@/assets/images/usd-fiat-currency.tsx'),
    hash: '1f4c9b1b',
  },
  'images/usd-yield-4x.png': {
    module: require('@/assets/images/usd-yield-4x.png'),
    hash: 'b2b237e7',
  },
  'images/usdc-4x.png': { module: require('@/assets/images/usdc-4x.png'), hash: '9fdc47e1' },
  'images/usdc-cryptocurrency.tsx': {
    module: require('@/assets/images/usdc-cryptocurrency.tsx'),
    hash: 'e44f82e6',
  },
  'images/usdc.png': { module: require('@/assets/images/usdc.png'), hash: '46823699' },
  'images/usds.png': { module: require('@/assets/images/usds.png'), hash: 'dbf8e06b' },
  'images/usdt.png': { module: require('@/assets/images/usdt.png'), hash: '1d1a08f2' },
  'images/user.tsx': { module: require('@/assets/images/user.tsx'), hash: 'f4988f53' },
  'images/username.tsx': { module: require('@/assets/images/username.tsx'), hash: 'fa07b216' },
  'images/veda.png': { module: require('@/assets/images/veda.png'), hash: 'e41bfe57' },
  'images/virtual-account-ach-wire.svg': {
    module: require('@/assets/images/virtual-account-ach-wire.svg'),
    hash: '15984fce',
  },
  'images/virtual-account-bank.svg': {
    module: require('@/assets/images/virtual-account-bank.svg'),
    hash: '85e23a97',
  },
  'images/virtual-account-hero-v2.png': {
    module: require('@/assets/images/virtual-account-hero-v2.png'),
    hash: '6c513641',
  },
  'images/virtual-account-settlement.svg': {
    module: require('@/assets/images/virtual-account-settlement.svg'),
    hash: '39517475',
  },
  'images/visa-platinum/core-back.webp': {
    module: require('@/assets/images/visa-platinum/core-back.webp'),
    hash: '7bd5e97e',
  },
  'images/visa-platinum/core.webp': {
    module: require('@/assets/images/visa-platinum/core.webp'),
    hash: 'bcc6fc07',
  },
  'images/visa-platinum/mask-dots.svg': {
    module: require('@/assets/images/visa-platinum/mask-dots.svg'),
    hash: '0bbcb668',
  },
  'images/visa-platinum/prime-back.webp': {
    module: require('@/assets/images/visa-platinum/prime-back.webp'),
    hash: 'b0c15f3e',
  },
  'images/visa-platinum/prime.webp': {
    module: require('@/assets/images/visa-platinum/prime.webp'),
    hash: '7012d172',
  },
  'images/visa-platinum/ultra-back.webp': {
    module: require('@/assets/images/visa-platinum/ultra-back.webp'),
    hash: '0c7e8155',
  },
  'images/visa-platinum/ultra.webp': {
    module: require('@/assets/images/visa-platinum/ultra.webp'),
    hash: '57dda9cc',
  },
  'images/visa-platinum-card.png': {
    module: require('@/assets/images/visa-platinum-card.png'),
    hash: 'ef91cb7a',
  },
  'images/wallet-guide/apple-card-details.png': {
    module: require('@/assets/images/wallet-guide/apple-card-details.png'),
    hash: '73760efc',
  },
  'images/wallet-guide/apple-find-wallet.png': {
    module: require('@/assets/images/wallet-guide/apple-find-wallet.png'),
    hash: '38af3e99',
  },
  'images/wallet-guide/apple-start-card.png': {
    module: require('@/assets/images/wallet-guide/apple-start-card.png'),
    hash: '52b802ec',
  },
  'images/wallet-guide/apple-verify.png': {
    module: require('@/assets/images/wallet-guide/apple-verify.png'),
    hash: '2b6a353f',
  },
  'images/wallet-guide/google-card-details.png': {
    module: require('@/assets/images/wallet-guide/google-card-details.png'),
    hash: 'bd1665d1',
  },
  'images/wallet-guide/google-find-wallet.png': {
    module: require('@/assets/images/wallet-guide/google-find-wallet.png'),
    hash: 'd392d91c',
  },
  'images/wallet-guide/google-start-card.png': {
    module: require('@/assets/images/wallet-guide/google-start-card.png'),
    hash: 'e2761ac6',
  },
  'images/wallet-guide/google-verify.png': {
    module: require('@/assets/images/wallet-guide/google-verify.png'),
    hash: 'caf70e95',
  },
  'images/wallet-yellow-background.png': {
    module: require('@/assets/images/wallet-yellow-background.png'),
    hash: '86120c72',
  },
  'images/wallet.tsx': { module: require('@/assets/images/wallet.tsx'), hash: '64b9ce19' },
  'images/wallet_connect.png': {
    module: require('@/assets/images/wallet_connect.png'),
    hash: '7816178c',
  },
  'images/warning.png': { module: require('@/assets/images/warning.png'), hash: '81dd623d' },
  'images/wave-texture.png': {
    module: require('@/assets/images/wave-texture.png'),
    hash: 'cf0cffad',
  },
  'images/wbtc.png': { module: require('@/assets/images/wbtc.png'), hash: 'ccf4845e' },
  'images/welcome-card.png': {
    module: require('@/assets/images/welcome-card.png'),
    hash: '01502018',
  },
  'images/weth.png': { module: require('@/assets/images/weth.png'), hash: '6d2ae2d7' },
  'images/wfuse.png': { module: require('@/assets/images/wfuse.png'), hash: 'af627457' },
  'images/withdraw-green.png': {
    module: require('@/assets/images/withdraw-green.png'),
    hash: 'a034a503',
  },
  'images/withdraw-icon.tsx': {
    module: require('@/assets/images/withdraw-icon.tsx'),
    hash: 'ff956f75',
  },
  'images/withdraw-indigo.png': {
    module: require('@/assets/images/withdraw-indigo.png'),
    hash: '6553a3ca',
  },
  'images/withdraw-purple.png': {
    module: require('@/assets/images/withdraw-purple.png'),
    hash: 'a387764e',
  },
  'images/withdraw.png': { module: require('@/assets/images/withdraw.png'), hash: '972fd805' },
  'images/withdraw.tsx': { module: require('@/assets/images/withdraw.tsx'), hash: '2d99cf78' },
  'images/withdraw_card_funds_with_shadow.png': {
    module: require('@/assets/images/withdraw_card_funds_with_shadow.png'),
    hash: '0930b6c1',
  },
  'images/wld.png': { module: require('@/assets/images/wld.png'), hash: '60f9d16a' },
  'images/yellow_onboarding_bg.png': {
    module: require('@/assets/images/yellow_onboarding_bg.png'),
    hash: '6ed53629',
  },
  'images/zec.png': { module: require('@/assets/images/zec.png'), hash: '659eb5c4' },
  'splash/splash-icon.png': {
    module: require('@/assets/splash/splash-icon.png'),
    hash: '15315f99',
  },
  'tabs-icons/bell.json': {
    get module() {
      return require('@/assets/tabs-icons/bell.json');
    },
    hash: 'c04fca2a',
  },
  'tabs-icons/card.json': {
    get module() {
      return require('@/assets/tabs-icons/card.json');
    },
    hash: '50468e69',
  },
  'tabs-icons/home.json': {
    get module() {
      return require('@/assets/tabs-icons/home.json');
    },
    hash: '95521f4f',
  },
  'tabs-icons/lightning.json': {
    get module() {
      return require('@/assets/tabs-icons/lightning.json');
    },
    hash: '5f0a954e',
  },
  'tabs-icons/rewards-star-filled.svg': {
    module: require('@/assets/tabs-icons/rewards-star-filled.svg'),
    hash: '767a979f',
  },
  'tabs-icons/rewards-star-outline.svg': {
    module: require('@/assets/tabs-icons/rewards-star-outline.svg'),
    hash: 'f1bee723',
  },
  // @assets-registry-end
} as const;

export type AssetPath = keyof typeof ASSETS;

/**
 * New simplified helper that uses the registry for type-safe asset loading.
 * Usage: getAsset('images/usdc.png')
 */
export const getAsset = (path: AssetPath) => {
  const asset = ASSETS[path] as any;

  if (!asset) {
    console.error(`Asset not found in registry: ${path}`);
    return null;
  }

  // Only use CDN on Web. Mobile should always use local bundled assets.
  const isWeb = Platform.OS === 'web';
  const shouldUseCDN = isWeb && EXPO_PUBLIC_BASE_URL && !__DEV__;

  if (shouldUseCDN) {
    return { uri: `${EXPO_PUBLIC_BASE_URL}/assets/${path}?v=${asset.hash}` };
  }

  return asset.module;
};

/**
 * Helper to get a direct CDN URL string.
 * Useful for components that require a string URL instead of an asset object.
 */
export const getImageUrl = (path: AssetPath) => {
  const asset = ASSETS[path] as any;
  if (!asset) {
    console.error(`Asset not found in registry: ${path}`);
    return '';
  }

  // Only use CDN on Web.
  const isWeb = Platform.OS === 'web';
  const shouldUseCDN = isWeb && EXPO_PUBLIC_BASE_URL && !__DEV__;

  if (shouldUseCDN) {
    return `${EXPO_PUBLIC_BASE_URL}/assets/${path}?v=${asset.hash}`;
  }

  // If we're on web dev, return the local path from the public folder
  if (isWeb && __DEV__) {
    return `/assets/${path}`;
  }

  return '';
};
