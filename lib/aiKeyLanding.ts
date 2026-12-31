import { path } from '@/constants/path';

/** The landing page is not in the app's bundle, so the browser has to load it. */
export const leaveForAiLanding = (): void => window.location.replace(path.AI_KEY_LANDING);
