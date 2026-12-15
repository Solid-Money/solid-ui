import { SolidCashModuleV2_ABI } from '@/lib/abis/SolidCashModuleV2';

/**
 * `SolidCashModuleV3`, the uncapped Base core that stocks need.
 *
 * v3 is v2 with the 24-token cap removed, so every function the app calls on v2 keeps its
 * signature there. The one addition is `acceptTerms`, which only emits an event: putting it
 * in the move's batch means the passkey signature covers the exact terms version, as an
 * on-chain record of the Stocks consent.
 *
 * Replace this with the generated ABI once the contract is in boring-vault
 * (`src/spend-module/v3/`).
 */
export const SolidCashModuleV3_ABI = [
  ...SolidCashModuleV2_ABI,
  {
    type: 'function',
    name: 'acceptTerms',
    inputs: [{ name: 'termsHash', type: 'bytes32', internalType: 'bytes32' }],
    outputs: [],
    stateMutability: 'nonpayable',
  },
] as const;
