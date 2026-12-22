import {
  decodeFunctionData,
  encodeAbiParameters,
  encodeEventTopics,
  erc20Abi,
  type Log,
  recoverMessageAddress,
} from 'viem';

import { parseGiftUrl } from '@/lib/gifts/incomingLink';
import {
  buildGiftLink,
  claimCall,
  createGiftSecret,
  depositCalls,
  GIFT_ESCROW,
  GIFT_ESCROW_ABI,
  giftClaimHash,
  giftKeyOf,
  giftLinkLabel,
  giftLookupProof,
  readDepositIndex,
} from '@/lib/gifts/link';

const USDC = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const SENDER = '0x1111111111111111111111111111111111111111';
const FRIEND = '0x2222222222222222222222222222222222222222';

const depositLog = (index: bigint, sender: `0x${string}`, address: `0x${string}` = GIFT_ESCROW) =>
  ({
    address,
    topics: encodeEventTopics({
      abi: GIFT_ESCROW_ABI,
      eventName: 'DepositEvent',
      args: { _index: index, _contractType: 1, _senderAddress: sender },
    }),
    data: encodeAbiParameters([{ type: 'uint256' }], [25_000_000n]),
  }) as unknown as Log;

it('makes a link that reads back as the same gift', () => {
  const secret = createGiftSecret();
  expect(parseGiftUrl(buildGiftLink(285, secret))).toEqual({ index: 285, secret });
  expect(giftLinkLabel(285)).not.toContain(secret);
});

describe('depositCalls', () => {
  const key = giftKeyOf('01'.repeat(32));

  it('approves exactly the gift and locks it to the link key, sending no ETH', () => {
    const [approve, deposit] = depositCalls({ token: USDC, amount: 25_000_000n, key });

    expect(approve.to).toBe(USDC);
    expect(decodeFunctionData({ abi: erc20Abi, data: approve.data }).args).toEqual([
      GIFT_ESCROW,
      25_000_000n,
    ]);
    expect(deposit.to).toBe(GIFT_ESCROW);
    const { functionName, args } = decodeFunctionData({ abi: GIFT_ESCROW_ABI, data: deposit.data });
    expect(functionName).toBe('makeDeposit');
    expect(String(args?.[4]).toLowerCase()).toBe(key);
    expect([approve.value, deposit.value]).toEqual([0n, 0n]);
  });

  it('refuses a deposit anyone could take', () => {
    const zero = '0x0000000000000000000000000000000000000000';
    expect(() => depositCalls({ token: USDC, amount: 1n, key: zero })).toThrow();
    expect(() => depositCalls({ token: USDC, amount: 0n, key })).toThrow();
  });
});

describe('readDepositIndex', () => {
  it('reads our own deposit out of a bundle with someone else’s', () => {
    expect(readDepositIndex([depositLog(7n, FRIEND), depositLog(8n, SENDER)], SENDER)).toBe(8);
  });

  it('takes no other contract’s word for it', () => {
    expect(readDepositIndex([depositLog(8n, SENDER, USDC)], SENDER)).toBeNull();
  });
});

it('signs a claim that pays one recipient and no one else', async () => {
  const secret = createGiftSecret();
  const { data } = await claimCall(285, FRIEND, secret);
  const { args } = decodeFunctionData({ abi: GIFT_ESCROW_ABI, data });
  const signature = args![2] as `0x${string}`;
  const signerFor = async (recipient: `0x${string}`) =>
    (
      await recoverMessageAddress({
        message: { raw: giftClaimHash(285, recipient) },
        signature,
      })
    ).toLowerCase();

  expect(await signerFor(FRIEND)).toBe(giftKeyOf(secret));
  expect(await signerFor(SENDER)).not.toBe(giftKeyOf(secret));
});

it('proves it holds a link in the words the backend checks', async () => {
  const secret = createGiftSecret();
  const signature = await giftLookupProof(285, secret);
  const signer = await recoverMessageAddress({ message: 'Show me Solid gift 285', signature });
  expect(signer.toLowerCase()).toBe(giftKeyOf(secret));
  expect(signature).not.toContain(secret);
});
