/**
 * Where an emailed log-in link was sent from this tab, for as long as it works,
 * so that a reload still says "Check your email" and not "Enter your email".
 */
const KEY = 'solid-ai-login';
const LINK_TTL_MS = 15 * 60_000;

export interface AiLoginWait {
  email: string;
  sentAt: number;
  /** When another can be asked for. */
  resendAt: number;
}

export const readAiLoginWait = (now = Date.now()): AiLoginWait | null => {
  try {
    const kept = JSON.parse(window.sessionStorage.getItem(KEY) ?? 'null') as AiLoginWait | null;
    return kept &&
      typeof kept.email === 'string' &&
      Number.isFinite(kept.resendAt) &&
      now - kept.sentAt < LINK_TTL_MS
      ? kept
      : null;
  } catch {
    return null;
  }
};

export const keepAiLoginWait = (wait: AiLoginWait | null): void => {
  try {
    if (wait) window.sessionStorage.setItem(KEY, JSON.stringify(wait));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // Blocked: the page itself remembers until it is reloaded.
  }
};

/** Of a provider with an address per country: `.com`, `.fr`, `.co.uk`, `.com.br`. */
const COUNTRY = '(com|[a-z]{2}|com?\\.[a-z]{2})';
const MAILBOXES: [domains: RegExp, name: string, url: string][] = [
  [/^(gmail|googlemail)\.com$/, 'Gmail', 'https://mail.google.com/mail/'],
  [
    new RegExp(`^(outlook|hotmail|live|msn)\\.${COUNTRY}$`),
    'Outlook',
    'https://outlook.live.com/mail/',
  ],
  [new RegExp(`^(yahoo|ymail|rocketmail)\\.${COUNTRY}$`), 'Yahoo Mail', 'https://mail.yahoo.com/'],
  [/^(icloud|me|mac)\.com$/, 'iCloud Mail', 'https://www.icloud.com/mail/'],
  [/^(proton|protonmail|pm)\.(me|com|ch)$/, 'Proton Mail', 'https://mail.proton.me/'],
];

/** Where an address reads its mail, when its domain says so. */
export const mailboxOf = (email: string): { name: string; url: string } | null => {
  const domain = email.trim().toLowerCase().split('@').pop() ?? '';
  const found = MAILBOXES.find(([domains]) => domains.test(domain));
  return found ? { name: found[1], url: found[2] } : null;
};
