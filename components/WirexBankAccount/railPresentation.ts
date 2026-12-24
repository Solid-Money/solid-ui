/**
 * Rail presentation and selection for the Wirex bank-account screen.
 *
 * Free of React and UI imports so it can be unit-tested directly — importing
 * the component would drag in the `@/lib/utils` barrel and, through it, wagmi's
 * ESM build, which Jest cannot parse. Same split as transferFormState.ts.
 */
import {
  WirexBankAccountStatus,
  WirexBankAccountType,
  WirexBankOverviewDto,
  WirexBankRailStatusDto,
} from '@/lib/types/wirex-bank';

/** One label-above-value row on the details card. */
export interface BankAccountDetailRow {
  label: string;
  value: string;
}

export interface RailPresentation {
  /** Short currency label for the switcher. */
  label: string;
  title: string;
  blurb: string;
  flag: 'images/eu.png' | 'images/us.png';
}

/** Per-rail copy. Everything else about the two rails is identical. */
export const RAIL_PRESENTATION: Record<WirexBankAccountType, RailPresentation> = {
  [WirexBankAccountType.SEPA]: {
    label: 'EUR',
    title: 'Virtual EUR account',
    // Wirex accepts only first-party deposits in euros: a transfer from someone
    // else's account, or in another currency, is sent back. Deposits stay in
    // euros end to end — they are paid into the Solid account as EURC.
    blurb:
      'Send euros by SEPA from a bank account in your own name. They arrive in your Solid account as EURC',
    flag: 'images/eu.png',
  },
  [WirexBankAccountType.ACH]: {
    label: 'USD',
    title: 'Virtual USD account',
    blurb: 'Receive dollar transfers straight into your Solid account over ACH',
    flag: 'images/us.png',
  },
};

/**
 * The requisites for one rail, in the order a payer reads them off.
 *
 * SEPA is IBAN + BIC; ACH is account + routing. The account holder leads when
 * Wirex has told us one — a payer's bank asks for the name before the number.
 */
export function detailRows(rail: WirexBankRailStatusDto): BankAccountDetailRow[] {
  const account = rail.account;
  if (!account) return [];

  const holder: BankAccountDetailRow[] = account.accountHolder
    ? [{ label: 'Account holder', value: account.accountHolder }]
    : [];

  return rail.accountType === WirexBankAccountType.SEPA
    ? [
        ...holder,
        { label: 'IBAN', value: account.iban ?? '' },
        { label: 'BIC', value: account.bic ?? '' },
      ]
    : [
        ...holder,
        { label: 'Account number', value: account.accountNumber ?? '' },
        { label: 'Routing number', value: account.routingNumber ?? '' },
      ];
}

/**
 * Why a rail is closed to this user.
 *
 * `NotFulfilled` is the one that is actionable — Wirex wants a higher
 * verification level — so it must not be flattened into the generic message.
 * The app has no screen for Wirex's extra levels yet, so it points at support
 * rather than at a verification the user cannot start from here.
 */
export function unavailableReason(capabilityStatus: string, label: string): string {
  switch (capabilityStatus) {
    case 'NotFulfilled':
      return "Wirex needs more identity verification before it can open this account. Contact support and we'll help you finish it.";
    case 'NotAvailable':
      return `${label} accounts aren't offered in your country of residence.`;
    default:
      return 'Check back later, or contact support if you were expecting access.';
  }
}

/** What to tell a user whose account Wirex has ended. */
export interface EndedAccountNotice {
  title: string;
  body: string;
  /** Prefilled for the support chat, so the user need not describe it. */
  supportMessage: string;
  /**
   * Whether a new account may take this one's place. Only a closed account:
   * Wirex froze a blocked one, and asks that a failed activation is raised
   * with them rather than tried again, so neither is offered the button even
   * if an older server still does.
   */
  replaceable: boolean;
}

/**
 * What to say about an account Wirex has ended: closed, failed or blocked.
 *
 * Such an account will never receive its details, so it must not sit on the
 * "Setting up" spinner, and the rail's capability status ("not offered in your
 * country") would misexplain it. Null for any account still live or pending.
 */
export function endedAccountNotice(rail: WirexBankRailStatusDto): EndedAccountNotice | null {
  const { label } = RAIL_PRESENTATION[rail.accountType];
  const followUp = "Contact support and we'll look into it with them.";
  switch (rail.account?.status) {
    case WirexBankAccountStatus.CLOSED:
      return {
        title: `Your ${label} account was closed`,
        body: `Our banking partner closed this account. ${followUp}`,
        supportMessage: `My ${label} bank account shows as closed. Can you help?`,
        replaceable: true,
      };
    case WirexBankAccountStatus.FAILED:
      return {
        title: `Your ${label} account couldn't be opened`,
        body: `Our banking partner couldn't finish setting up this account. ${followUp}`,
        supportMessage: `My ${label} bank account couldn't be opened. Can you help?`,
        replaceable: false,
      };
    case WirexBankAccountStatus.BLOCKED:
      return {
        title: `Your ${label} account is on hold`,
        body: `Our banking partner has paused this account. ${followUp}`,
        supportMessage: `My ${label} bank account is on hold. Can you help?`,
        replaceable: false,
      };
    default:
      return null;
  }
}

/**
 * Rails worth putting on screen.
 *
 * A rail the user can neither use nor open is noise — a UK resident should not
 * see an empty "USD account" tab they can do nothing with.
 */
export function visibleRails(overview: WirexBankOverviewDto | undefined): WirexBankRailStatusDto[] {
  return (overview?.rails ?? []).filter(rail => rail.account || rail.canActivate || rail.isPending);
}

/**
 * The rail to explain when none is worth showing: the first one the server
 * lists (the rails it offers come first), so its capability status can say why
 * it cannot be opened. Null while some rail is visible, or when there is none.
 */
export function unavailableRail(
  overview: WirexBankOverviewDto | undefined,
): WirexBankRailStatusDto | null {
  if (visibleRails(overview).length > 0) return null;
  return overview?.rails[0] ?? null;
}

/**
 * The rail to show: the user's choice, else the first that can actually
 * receive, else the first visible one.
 *
 * Preferring a receivable rail means a user with one live account and one still
 * provisioning opens on the live one rather than on a spinner.
 */
export function selectActiveRail(
  rails: WirexBankRailStatusDto[],
  selected: WirexBankAccountType | null,
): WirexBankRailStatusDto | null {
  if (selected) {
    const chosen = rails.find(rail => rail.accountType === selected);
    if (chosen) return chosen;
  }
  return rails.find(rail => rail.account?.canReceive) ?? rails[0] ?? null;
}

/** Whether an outbound transfer is possible on this rail at all. */
export function canSendFrom(rail: WirexBankRailStatusDto): boolean {
  return !!rail.account?.canReceive && (rail.canSendToOwnAccount || rail.canSendToThirdParty);
}

/**
 * Swap one rail into a cached overview, leaving the other untouched.
 *
 * Activation returns the rail's full new state, so patching beats invalidating:
 * a refetch would flash the pre-activation state first.
 */
export function replaceRail(
  overview: WirexBankOverviewDto | undefined,
  rail: WirexBankRailStatusDto,
): WirexBankOverviewDto {
  // No cached overview to patch. Activation only ever succeeds for a Wirex user
  // who has passed KYC, so those two are known; balances are left empty, which
  // the DTO defines as "unknown" — the next fetch fills them in, and inventing a
  // zero here would flash "€0.00" over a balance the user actually holds.
  if (!overview) {
    return {
      rails: [rail],
      isWirexUser: true,
      provider: 'wirex',
      kycRequired: false,
      balances: [],
    };
  }
  const rails = overview.rails.some(item => item.accountType === rail.accountType)
    ? overview.rails.map(item => (item.accountType === rail.accountType ? rail : item))
    : [...overview.rails, rail];
  return { ...overview, rails };
}
