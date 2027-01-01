/** Firebase on the AI pages is web only: see aiFirebase.web.ts. */
export type AiFirebaseEvent = 'ai_cta_click' | 'ai_key_created' | 'ai_topup';

export const logAiFirebaseEvent = async (_event: AiFirebaseEvent): Promise<void> => undefined;

export const fetchAiCtaText = async (_url: string): Promise<string> => '';
