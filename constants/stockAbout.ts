import { type StockTicker } from '@/constants/stockVaults';

/**
 * "About" on each stock's page: what the company does, in a sentence or two. The
 * Coinbase token (AAPLc) tracks the company's share price; it is not the share itself.
 */
export const STOCK_ABOUT: Record<StockTicker, string> = {
  AAPL: 'Apple designs and sells iPhone, Mac, iPad and wearables, and runs services like the App Store, iCloud and Apple Pay.',
  NVDA: 'NVIDIA designs the graphics processors and AI chips that power gaming PCs, data centers and most of today’s AI models, along with the software that runs on them.',
  AMZN: 'Amazon runs one of the world’s largest online stores and Amazon Web Services, the biggest cloud computing platform, along with Prime Video, Alexa and its logistics network.',
  MSFT: 'Microsoft makes Windows, Office and Teams, runs the Azure cloud and LinkedIn, and builds Xbox consoles and games.',
  META: 'Meta runs Facebook, Instagram, WhatsApp and Messenger, earns most of its revenue from advertising, and builds Quest headsets and AI models.',
  TSLA: 'Tesla makes electric cars, batteries and solar products, and develops self-driving software and robots.',
  GOOGL:
    'Alphabet is Google’s parent company: Search, YouTube, Android, Chrome and Google Cloud, plus bets like Waymo’s self-driving cars.',
  SPCX: 'SpaceX builds and launches rockets and spacecraft, flies cargo and crew to orbit, and runs Starlink, its satellite internet service.',
  ANT: 'Anthropic is an AI safety and research company that builds Claude, a family of AI models used by people and businesses through its apps and API.',
};
