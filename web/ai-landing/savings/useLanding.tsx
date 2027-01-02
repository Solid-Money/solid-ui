import { useEffect, useState } from 'react';

import { useAiKeyFirstPage } from '@/components/AiApi/keyFirst/useAiKeyFirstPage';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { aiApiAdSource, campaignForAiKey } from '@/lib/aiApiAttribution';
import { logAiFirebaseEvent } from '@/lib/aiFirebase';
import { useBrowserAiKey } from '@/lib/aiKeyBrowser';
import { pushGetApiKeyClick } from '@/lib/gtm';
import { leave, track } from '@/web/ai-landing/leave';

import { art } from './art';
import { dollars, openFamilies } from './prices';
import { DEFAULT_TEXT, useCtaText } from './useCtaText';
import { useSavingsOffers } from './useSavingsOffers';

export function Brand() {
  return (
    <a className="brand" href="#top">
      <img alt="" src={art.symbol} />
      <img alt="Solid" src={art.solid} />
    </a>
  );
}

export function useLanding(source: 'ai3' | 'ai4') {
  const page = useAiKeyFirstPage();
  const secret = useBrowserAiKey();
  const { text: ctaText, status: ctaStatus } = useCtaText(source === 'ai4');
  useEffect(() => {
    campaignForAiKey(undefined, aiApiAdSource(window.location.href));
  }, []);
  useEffect(() => {
    // Which text they saw, to compare with who goes on to get a key.
    if (!ctaStatus) return;
    track(TRACKING_EVENTS.AI_API_CTA_SHOWN, { source, button_text: ctaText, status: ctaStatus });
  }, [source, ctaText, ctaStatus]);
  // Both buttons open the existing email flow unless this browser already holds a key.
  const enter = (counted?: Promise<void>) =>
    void leave(String(secret ? path.AI_KEY_DASHBOARD : path.AI_KEY_ACCOUNT), !!secret, counted);
  const getKey = () => {
    if (!secret) {
      track(TRACKING_EVENTS.AI_API_GET_KEY_PRESSED, {
        source,
        key_count: 0,
        button_text: ctaText,
      });
      pushGetApiKeyClick();
    }
    enter(source === 'ai4' ? logAiFirebaseEvent('ai_cta_click') : undefined);
  };
  const { featured, ranked, updatedAt } = useSavingsOffers(page.data);
  const [spend, setSpend] = useState(1000);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const openModels = () => setCatalogOpen(true);
  useEffect(() => {
    // Keep links to the former inline catalog working.
    const sync = () => setCatalogOpen(location.hash === '#models');
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  function closeModels() {
    if (location.hash === '#models')
      history.replaceState(history.state, '', location.pathname + location.search);
    setCatalogOpen(false);
  }
  const openQuotes = featured.filter(q => openFamilies.some(family => family === q.family));
  const best = openQuotes.filter(q => q.percent >= 0.5).sort((a, b) => b.percent - a.percent)[0];
  const minimum = Math.min(
    ...page.optionsUsd.filter(amount => Number.isFinite(amount) && amount > 0),
  );
  const amount = Number.isFinite(minimum)
    ? dollars(minimum, Number.isInteger(minimum) ? 0 : 2)
    : null;
  const topUp = amount
    ? `Top up from ${amount}. No monthly fee.`
    : 'Pay as you go. No monthly fee.';
  const closed =
    !page.isLoading && (!page.canBuy || !page.data?.available || !page.data.models.length);
  const signIn = (
    <button type="button" onClick={() => enter()}>
      {secret ? 'My key' : 'Sign in'}
    </button>
  );
  const action =
    closed && !secret ? (
      <button type="button" className="cta" onClick={page.retry}>
        Try again
      </button>
    ) : (
      <button
        type="button"
        className={ctaText === DEFAULT_TEXT ? 'cta' : 'cta replaced'}
        onClick={getKey}
      >
        {ctaText}
        <img src={art.arrow} alt="" />
      </button>
    );

  const alert = closed && !secret && (
    <div role="alert">
      {page.failed ? 'We couldn’t load the offer.' : 'New keys are unavailable right now.'}
      <button type="button" className="green" onClick={page.retry}>
        Try again
      </button>
    </div>
  );
  return {
    page,
    signIn,
    action,
    alert,
    featured,
    ranked,
    updatedAt,
    spend,
    setSpend,
    catalogOpen,
    openModels,
    closeModels,
    openQuotes,
    best,
    amount,
    topUp,
  };
}
