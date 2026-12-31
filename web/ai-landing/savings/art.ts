// The web landing build resolves the artwork to content-hashed URLs.
import GPT from '@/assets/ai-brands/openai.png?url';
import claudeCode from '@/assets/images/ai-api/agent-claude-code.svg?url';
import cline from '@/assets/images/ai-api/agent-cline.svg?url';
import codex from '@/assets/images/ai-api/agent-codex.svg?url';
import hermes from '@/assets/images/ai-api/agent-hermes.svg?url';
import kiloCode from '@/assets/images/ai-api/agent-kilo-code.svg?url';
import openclaw from '@/assets/images/ai-api/agent-openclaw.svg?url';
import opencode from '@/assets/images/ai-api/agent-opencode.svg?url';
import Claude from '@/assets/images/ai-api/model-claude.svg?url';
import claudeApp from '@/assets/images/subscription-cashback/claude.svg?url';
import chatgpt from '@/assets/images/subscription-cashback/openai.svg?url';

import antseed from './art/antseed.svg?url';
import arrow from './art/arrow-up-right.svg?url';
import back from './art/back.svg?url';
import code from './art/code.svg?url';
import DeepSeek from './art/deepseek.svg?url';
import down from './art/down.svg?url';
import flight from './art/flight.webp?url';
import GLM from './art/glm.svg?url';
import Kimi from './art/kimi.svg?url';
import leafcutters from './art/leafcutters.webp?url';
import MiniMax from './art/minimax.svg?url';
import minus from './art/minus.svg?url';
import more from './art/more.svg?url';
import plus from './art/plus.svg?url';
import Qwen from './art/qwen.svg?url';
import right from './art/right.svg?url';
import solid from './art/solid.svg?url';
import symbol from './art/solid-symbol.svg?url';
import valley from './art/valley.webp?url';

export const art = {
  antseed,
  arrow,
  back,
  code,
  down,
  flight,
  leafcutters,
  minus,
  more,
  plus,
  right,
  symbol,
  solid,
  valley,
};
export const logos = { GLM, DeepSeek, Kimi, MiniMax, Qwen, Claude, GPT };
/** The setup card's agents, by the backend's IDs. Their discs' colours are in page.css. */
export const agentLogos: Record<string, string> = {
  'claude-code': claudeCode,
  codex,
  opencode,
  openclaw,
  hermes,
  cline,
  'kilo-code': kiloCode,
  chatgpt,
  claude: claudeApp,
};
