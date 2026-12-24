import {
  type Address,
  encodeFunctionData,
  encodePacked,
  erc20Abi,
  type Hex,
  isAddressEqual,
  keccak256,
  type Log,
  parseEventLogs,
  zeroHash,
} from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { base } from 'viem/chains';

/**
 * Gift links hold their money in Peanut's v4.4 escrow on Base, where a deposit
 * is locked to a key pair: the public half goes on chain, the private half is
 * the link. Opening a gift is a signature by that key naming who gets paid.
 *
 * Pinned here rather than taken from the backend, so no answer from a server
 * can point a deposit at another contract.
 */
export const GIFT_ESCROW: Address = '0x8f0c0E879B1bE72652DACfeE79dba54467B11967';
export const GIFT_CHAIN = base;

/** Constants of the escrow: `PEANUT_SALT` and `ANYONE_WITHDRAWAL_MODE`. */
const PEANUT_SALT: Hex = '0x70adbbeba9d4f0c82e28dd574f15466f75df0543b65f24460fc445813b5d94e0';
const ANYONE_WITHDRAWAL_MODE = zeroHash;
const ERC20_CONTRACT_TYPE = 1;

/** The part of the escrow the app calls, from its verified source. */
export const GIFT_ESCROW_ABI = [
  {
    type: 'function',
    name: 'makeDeposit',
    stateMutability: 'payable',
    inputs: [
      { name: '_tokenAddress', type: 'address' },
      { name: '_contractType', type: 'uint8' },
      { name: '_amount', type: 'uint256' },
      { name: '_tokenId', type: 'uint256' },
      { name: '_pubKey20', type: 'address' },
    ],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'withdrawDeposit',
    stateMutability: 'nonpayable',
    inputs: [
      { name: '_index', type: 'uint256' },
      { name: '_recipientAddress', type: 'address' },
      { name: '_signature', type: 'bytes' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'withdrawDepositSender',
    stateMutability: 'nonpayable',
    inputs: [{ name: '_index', type: 'uint256' }],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'getDeposit',
    stateMutability: 'view',
    inputs: [{ name: '_index', type: 'uint256' }],
    outputs: [
      {
        name: '',
        type: 'tuple',
        components: [
          { name: 'pubKey20', type: 'address' },
          { name: 'amount', type: 'uint256' },
          { name: 'tokenAddress', type: 'address' },
          { name: 'contractType', type: 'uint8' },
          { name: 'claimed', type: 'bool' },
          { name: 'requiresMFA', type: 'bool' },
          { name: 'timestamp', type: 'uint40' },
          { name: 'tokenId', type: 'uint256' },
          { name: 'senderAddress', type: 'address' },
          { name: 'recipient', type: 'address' },
          { name: 'reclaimableAfter', type: 'uint40' },
        ],
      },
    ],
  },
  {
    type: 'event',
    name: 'DepositEvent',
    inputs: [
      { name: '_index', type: 'uint256', indexed: true },
      { name: '_contractType', type: 'uint8', indexed: true },
      { name: '_amount', type: 'uint256', indexed: false },
      { name: '_senderAddress', type: 'address', indexed: true },
    ],
  },
] as const;

export type GiftCall = { to: Address; data: Hex; value: bigint };

/** A new gift's private half, as it goes in the link: 64 hex characters. */
export const createGiftSecret = (): string => generatePrivateKey().slice(2);

const accountOf = (secret: string) => {
  if (!/^[0-9a-f]{64}$/i.test(secret)) throw new Error('Not a gift secret');
  return privateKeyToAccount(`0x${secret.toLowerCase()}`);
};

/** The public half: names the gift on chain and to the backend. Lowercase. */
export const giftKeyOf = (secret: string): Address =>
  accountOf(secret).address.toLowerCase() as Address;

/**
 * Proof to our backend that we hold gift `index`'s link, without showing it the
 * secret. The words are the backend's `giftLookupMessage`; being plain text,
 * the signature can't be used to claim the gift.
 */
export const giftLookupProof = (index: number, secret: string): Promise<Hex> =>
  accountOf(secret).signMessage({ message: `Show me Solid gift ${index}` });

export const GIFT_LINK_HOST = 'app.solid.xyz';

export const buildGiftLink = (index: number, secret: string): string =>
  `https://${GIFT_LINK_HOST}/gift/${index}#${secret}`;

/** The link as shown on screen: without the secret, which only sharing hands over. */
export const giftLinkLabel = (index: number): string => `${GIFT_LINK_HOST}/gift/${index}#•••`;

/** Approve exactly the gift, then lock it to `key`. One user operation. */
export const depositCalls = ({
  token,
  amount,
  key,
}: {
  token: Address;
  amount: bigint;
  key: Address;
}): GiftCall[] => {
  // A deposit locked to no key can be taken by anyone.
  if (!/^0x[0-9a-f]{40}$/i.test(key) || /^0x0{40}$/.test(key)) {
    throw new Error('A gift needs a link key');
  }
  if (amount <= 0n) throw new Error('A gift needs an amount');
  return [
    {
      to: token,
      data: encodeFunctionData({
        abi: erc20Abi,
        functionName: 'approve',
        args: [GIFT_ESCROW, amount],
      }),
      value: 0n,
    },
    {
      to: GIFT_ESCROW,
      data: encodeFunctionData({
        abi: GIFT_ESCROW_ABI,
        functionName: 'makeDeposit',
        args: [token, ERC20_CONTRACT_TYPE, amount, 0n, key],
      }),
      // The escrow keeps any ETH sent with a token deposit.
      value: 0n,
    },
  ];
};

/**
 * The gift number a deposit was given. Read only from the escrow's own event
 * for our Safe: a bundle holds other people's operations too.
 */
export const readDepositIndex = (logs: Log[], sender: Address): number | null => {
  const event = parseEventLogs({ abi: GIFT_ESCROW_ABI, eventName: 'DepositEvent', logs }).find(
    log =>
      isAddressEqual(log.address, GIFT_ESCROW) && isAddressEqual(log.args._senderAddress, sender),
  );
  return event ? Number(event.args._index) : null;
};

/** What the link's key signs to release gift `index` to `recipient`, and to no one else. */
export const giftClaimHash = (index: number, recipient: Address): Hex =>
  keccak256(
    encodePacked(
      ['bytes32', 'uint256', 'address', 'uint256', 'address', 'bytes32'],
      [
        PEANUT_SALT,
        BigInt(GIFT_CHAIN.id),
        GIFT_ESCROW,
        BigInt(index),
        recipient,
        ANYONE_WITHDRAWAL_MODE,
      ],
    ),
  );

export const claimCall = async (
  index: number,
  recipient: Address,
  secret: string,
): Promise<GiftCall> => ({
  to: GIFT_ESCROW,
  data: encodeFunctionData({
    abi: GIFT_ESCROW_ABI,
    functionName: 'withdrawDeposit',
    args: [
      BigInt(index),
      recipient,
      await accountOf(secret).signMessage({ message: { raw: giftClaimHash(index, recipient) } }),
    ],
  }),
  value: 0n,
});

/** Only the address that made the deposit can call this one. */
export const takeBackCall = (index: number): GiftCall => ({
  to: GIFT_ESCROW,
  data: encodeFunctionData({
    abi: GIFT_ESCROW_ABI,
    functionName: 'withdrawDepositSender',
    args: [BigInt(index)],
  }),
  value: 0n,
});
