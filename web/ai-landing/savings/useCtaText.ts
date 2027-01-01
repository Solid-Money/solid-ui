import { useEffect, useState } from 'react';

import { fetchAiCtaText } from '@/lib/aiFirebase';

export const DEFAULT_TEXT = 'Get API key';

/** The main button's text. On /ai4 Firebase Remote Config can replace it. */
export function useCtaText(tested: boolean) {
  const [text, setText] = useState(DEFAULT_TEXT);
  useEffect(() => {
    if (!tested) return;
    let gone = false;
    void fetchAiCtaText(window.location.href).then(found => {
      if (found && !gone) setText(found);
    });
    return () => {
      gone = true;
    };
  }, [tested]);
  return text;
}
