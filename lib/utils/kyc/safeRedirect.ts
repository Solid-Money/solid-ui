/**
 * Where the app may go after an identity check finishes.
 *
 * The target arrives in the page's address (inside the verification link, or
 * as its own parameter), so anyone can write one into a link and send it to a
 * signed-in user. Only an http(s) address on one of the app's own origins is
 * followed: a `javascript:` or `data:` address, another site, or anything that
 * doesn't parse gives `undefined`, and the caller stays where it is.
 */
export function safeKycRedirect(
  target: string | null | undefined,
  allowedOrigins: (string | null | undefined)[],
): string | undefined {
  if (!target) return undefined;

  const origins = new Set<string>();
  for (const candidate of allowedOrigins) {
    if (!candidate) continue;
    try {
      const { protocol, origin } = new URL(candidate);
      if (protocol === 'https:' || protocol === 'http:') origins.add(origin);
    } catch {
      // Not an address: allows nothing.
    }
  }
  const [base] = origins;
  if (!base) return undefined;

  try {
    // A path ("/card") is read against the app's own origin.
    const parsed = new URL(target.trim(), base);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return undefined;
    if (!origins.has(parsed.origin)) return undefined;
    if (parsed.username || parsed.password) return undefined;
    return parsed.href;
  } catch {
    return undefined;
  }
}
