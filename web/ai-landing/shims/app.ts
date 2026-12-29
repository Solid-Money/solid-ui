/** The parts of the app the landing page leaves behind, or asks the app itself for. */
import { useEffect } from 'react';
import { type ClassValue, clsx } from 'clsx';
// Made by scripts/ai-landing.mjs.
// eslint-disable-next-line import/no-unresolved
import { assetHashes } from 'landing:asset-hashes';
import { twMerge } from 'tailwind-merge';

import { openApp } from '@/web/ai-landing/openApp';

// @/lib/utils
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

// nativewind: classes are plain CSS classes here
export const cssInterop = () => undefined;

// What lib/config sets up for the app, and nothing here reads
export const mainnet = { id: 1 };
export const parseRetiredCashModulesV2 = () => [];

// @/lib/assets
export const getAsset = (path: string) => ({ uri: `/assets/${path}?v=${assetHashes[path] ?? ''}` });

// @/lib/api
export const getJWTToken = () => null;
export const getPlatformHeaders = () => ({});

// @/lib/analytics: loaded once the page is up, see ../tracking
type Track = (event: string, params?: Record<string, unknown>) => void;
let send: Track | null = null;
let waiting: Parameters<Track>[] = [];
export const track: Track = (...event) => (send ? send(...event) : void waiting.push(event));
export const startTracking = (tracker: Track) => {
  send = tracker;
  waiting.forEach(event => tracker(...event));
  waiting = [];
};

/** The sheet that finds a key by pasting it or by email is the app's. */
export const AiKeyFirstSheet = ({ view }: { view: string | null }) => {
  useEffect(() => {
    if (view) openApp(view);
  }, [view]);
  return null;
};
/** An emailed link opens the app before the landing page starts. */
export const AiKeyReplaced = () => null;
export default AiKeyFirstSheet;
