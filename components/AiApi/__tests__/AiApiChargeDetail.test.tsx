import React from 'react';

import AiApiChargeDetail from '@/components/AiApi/AiApiChargeDetail';
import { type ActivityEvent, TransactionStatus, TransactionType } from '@/lib/types';

import type { AiApiChargeMetadata } from '@/lib/types/ai-api';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { act, create } = require('react-test-renderer');

/**
 * Where a day's AI API cashback went: into USD Yield the old way, or to Your
 * rewards, to claim in the asset the user picked.
 */

jest.mock('@/lib/assets', () => ({ getAsset: (path: string) => ({ uri: path }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => String(name) }));
jest.mock('@/components/ui/text', () => ({ Text: 'Text' }));
// Its barrel reaches wagmi's ESM build, which does not load under jest-expo.
jest.mock('@/lib/utils', () => ({
  cn: (...classes: unknown[]) => classes.filter(Boolean).join(' '),
}));

const charge = (meta: Partial<AiApiChargeMetadata>): ActivityEvent =>
  ({
    clientTxId: 'ai_api-u1-2026-12-01',
    title: 'AI API',
    timestamp: String(Date.UTC(2026, 11, 1) / 1000),
    type: TransactionType.AI_API_CHARGE,
    status: TransactionStatus.SUCCESS,
    amount: '2',
    symbol: 'USDC',
    metadata: {
      fromDay: '2026-12-01',
      toDay: '2026-12-01',
      requests: 10,
      keys: [],
      cashbackRate: 0.5,
      cashbackUsd: '1',
      cashbackStatus: 'paid',
      cashbackPaidAt: '2026-12-08T00:00:00Z',
      ...meta,
    },
  }) as unknown as ActivityEvent;

const texts = (activity: ActivityEvent): string[] => {
  let tree: { root: { findAll: (match: (node: any) => boolean) => any[] } } | undefined;
  act(() => {
    tree = create(<AiApiChargeDetail activity={activity} />);
  });
  return tree!.root
    .findAll(node => node.type === 'Text')
    .map(node => [node.props.children].flat().join(''));
};

describe('AiApiChargeDetail cashback', () => {
  it('says the cashback went to USD Yield the old way', () => {
    const lines = texts(charge({}));
    expect(lines.some(line => line.endsWith(', into USD Yield'))).toBe(true);
    expect(lines.some(line => line.includes('to your rewards'))).toBe(false);
  });

  it('says the cashback went to Your rewards when it did', () => {
    const lines = texts(charge({ cashbackToRewards: true }));
    expect(lines.some(line => line.endsWith(', to your rewards'))).toBe(true);
    expect(lines.some(line => line.includes('USD Yield'))).toBe(false);
  });

  it('says so with no credit date too', () => {
    const lines = texts(charge({ cashbackToRewards: true, cashbackPaidAt: null }));
    expect(lines).toContain('To your rewards');
  });
});

describe('AiApiChargeDetail paid from', () => {
  const paid = (...paidWith: ('wallet' | 'credits' | undefined)[]) =>
    texts(
      charge({
        cashbackStatus: 'none',
        charges: paidWith.map((value, index) => ({
          chargeId: String(index),
          amountUsd: '1',
          chargedAt: null,
          transactionHash: null,
          paidWith: value,
        })),
      }),
    );

  it.each([
    [['wallet'], 'Wallet', 'from your Wallet a few'],
    [['credits', 'credits'], 'Credits', 'from your credits a few'],
    [['wallet', 'credits'], 'Wallet and credits', 'from your Wallet and your credits a few'],
    // An earlier charge of the day, written before `paidWith` was sent.
    [[undefined, 'credits'], 'Wallet and credits', 'from your Wallet and your credits a few'],
    [[undefined], 'Wallet', 'from your Wallet a few'],
  ] as const)('%j is %s', (paidWith, label, footer) => {
    const lines = paid(...paidWith);
    expect(lines).toContain(label);
    expect(lines.some(line => line.includes(footer))).toBe(true);
  });

  it('is the Wallet on a row that lists no charges', () => {
    expect(texts(charge({}))).toContain('Wallet');
  });
});
