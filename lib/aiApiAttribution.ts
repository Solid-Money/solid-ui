import { Platform } from 'react-native';

const SOURCE = 'solid.ai.googleAds';
const WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
const id = (value: unknown) =>
  typeof value === 'string' && /^[1-9]\d{0,19}$/.test(value) ? value : undefined;

export type AiApiAdSource = {
  googleAdsCampaignId: string;
  googleAdsAdGroupId?: string;
  googleAdsCreativeId?: string;
};

// Keep only the three ValueTrack IDs. The general attribution sanitizer treats
// long numbers as potential phone numbers and must still protect arbitrary URLs.
export function aiApiAdSource(url: string | null): AiApiAdSource | undefined {
  if (!url) return;
  try {
    const { pathname, searchParams: params } = new URL(url);
    if (!/^\/(ai|ai2|ai3|ai4|ai-api-2|ai-api-3|ai-key|rewards\/ai-api)\/?$/.test(pathname)) return;
    const googleAdsCampaignId = id(params.get('solid_ai_campaign'));
    if (!googleAdsCampaignId) return;
    return {
      googleAdsCampaignId,
      googleAdsAdGroupId: id(params.get('solid_ai_adgroup')),
      googleAdsCreativeId: id(params.get('solid_ai_ad')),
    };
  } catch {
    return;
  }
}

type Visit = { source: AiApiAdSource; at: number; owner?: string };
let memory: Visit | undefined;
let unsaved = false;

// An anonymous arrival survives signup. Bind it to the first selected account,
// and never attach that ad to a second account on a shared device.
export function campaignForAiKey(
  owner?: string,
  arrival?: AiApiAdSource,
): AiApiAdSource | undefined {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  let visit = memory;
  // A failed write can leave an older, anonymous visit readable on disk.
  if (!unsaved) {
    try {
      visit = JSON.parse(window.localStorage.getItem(SOURCE) || 'null');
    } catch {
      // Private browsing can block storage. Keep the current page flow working.
    }
  }
  if (arrival) visit = { source: arrival, at: Date.now(), owner };
  if (!visit && !unsaved) return;
  if (visit) {
    const age = Date.now() - visit.at;
    if (
      !(age >= 0 && age < WINDOW_MS) ||
      (visit.owner && visit.owner !== owner) ||
      !id(visit.source?.googleAdsCampaignId)
    ) {
      visit = undefined;
    } else if (owner && !visit.owner) {
      visit = { ...visit, owner };
    }
  }
  memory = visit;
  try {
    if (visit) window.localStorage.setItem(SOURCE, JSON.stringify(visit));
    else window.localStorage.removeItem(SOURCE);
    unsaved = false;
  } catch {
    unsaved = true;
  }
  if (!owner || !visit) return;
  return {
    googleAdsCampaignId: visit.source.googleAdsCampaignId,
    googleAdsAdGroupId: id(visit.source.googleAdsAdGroupId),
    googleAdsCreativeId: id(visit.source.googleAdsCreativeId),
  };
}
