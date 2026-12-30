import type { CardSplitAcrossNetworks } from '@/lib/types';

/**
 * What the card screen and the declined receipt say about a balance split across networks.
 *
 * One card payment is paid from one network (Fuse or Base), never both, so Available to spend is
 * the most one network can pay. A cardholder with $110.56 on Fuse and $9.17 on Base sees $110.56,
 * and used to see $119.73 and then a declined $111 payment (T-496). This says where the rest is,
 * so the figure doesn't read as money gone missing.
 *
 * Whether it shows, and from what amount, is the backend's call (the admin dashboard's split notice
 * settings): it sends `split_across_networks` only when it applies. Null when there is nothing to
 * say or the amount can't be read.
 *
 * @param formatUsd Formats a USD amount in the cardholder's display currency.
 */
export function cardSplitNoticeText(
  split: CardSplitAcrossNetworks | undefined | null,
  formatUsd: (usd: number) => string,
): string | null {
  if (!split) return null;
  const stranded = Number(split.stranded?.amount);
  if (!Number.isFinite(stranded) || stranded <= 0) return null;
  const networks = (split.other_networks ?? [])
    .map(entry => entry.network)
    .filter(network => !!network);
  if (networks.length === 0) return null;
  const where =
    networks.length === 1
      ? networks[0]
      : `${networks.slice(0, -1).join(', ')} and ${networks[networks.length - 1]}`;
  return `${formatUsd(stranded)} more is on ${where}. A card payment is paid from one network, so it isn't included in Available to spend.`;
}
