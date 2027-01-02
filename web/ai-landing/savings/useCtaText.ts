import { useEffect, useState } from 'react';

import { fetchAiCtaText } from '@/lib/aiFirebase';

export const DEFAULT_TEXT = 'Get API key';

interface Cta {
  text: string;
  /** Where the text came from, once it won't change any more. Firebase can answer with the default text too. */
  status?: 'remote' | 'default';
}

/** The main button's text. On /ai4 Firebase Remote Config can replace it. */
export function useCtaText(tested: boolean): Cta {
  const [cta, setCta] = useState<Cta>({ text: DEFAULT_TEXT });
  useEffect(() => {
    if (!tested) return;
    let gone = false;
    void fetchAiCtaText(window.location.href).then(found => {
      if (gone) return;
      setCta(found ? { text: found, status: 'remote' } : { text: DEFAULT_TEXT, status: 'default' });
    });
    return () => {
      gone = true;
    };
  }, [tested]);
  return cta;
}
