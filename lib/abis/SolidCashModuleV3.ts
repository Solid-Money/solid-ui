/**
 * `SolidCashModuleV3` — the uncapped Base cash core that Turn on Stocks moves a card to.
 *
 * **Generated, not hand-written.** It is `forge inspect ISolidCashModuleV3 abi` for
 * boring-vault's `src/spend-module/v3/interfaces/ISolidCashModuleV3.sol` (boring-vault
 * #33, commit 4dd736de): the full external surface of the v3 proxy, the core plus the
 * setters and accounts halves its fallback reaches. Regenerate rather than edit.
 *
 * Every v2 function keeps its v2 signature, so a v3 call has the same selector as its v2
 * counterpart; this ABI is what the v3 calls are checked against.
 */
export const SolidCashModuleV3_ABI = [
  {
    type: 'function',
    name: 'UPGRADE_INTERFACE_VERSION',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'string',
        internalType: 'string',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'acceptOwnership',
    inputs: [],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'acceptTerms',
    inputs: [
      {
        name: 'termsHash',
        type: 'bytes32',
        internalType: 'bytes32',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'acceptedTerms',
    inputs: [
      {
        name: 'account',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'bytes32',
        internalType: 'bytes32',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'accounts',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'address',
        internalType: 'address',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'adjustBookedSpend',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'txId',
        type: 'bytes32',
        internalType: 'bytes32',
      },
      {
        name: 'newAmountUsd',
        type: 'uint256',
        internalType: 'uint256',
      },
      {
        name: 'collateralPreference',
        type: 'address[]',
        internalType: 'address[]',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'allowToken',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'config',
        type: 'tuple',
        internalType: 'struct TokenConfig',
        components: [
          {
            name: 'spendable',
            type: 'bool',
            internalType: 'bool',
          },
          {
            name: 'collateral',
            type: 'bool',
            internalType: 'bool',
          },
          {
            name: 'tokenDecimals',
            type: 'uint8',
            internalType: 'uint8',
          },
          {
            name: 'haircutBps',
            type: 'uint16',
            internalType: 'uint16',
          },
          {
            name: 'liquidationBonusBps',
            type: 'uint16',
            internalType: 'uint16',
          },
          {
            name: 'ltv',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'liquidationThreshold',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'maxStalenessSeconds',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'minPriceUsd',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'maxPriceUsd',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'ceilingGrowthPerSec',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'ceilingAnchor',
            type: 'uint64',
            internalType: 'uint64',
          },
        ],
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'allowedTokens',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'address[]',
        internalType: 'address[]',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'allowedTokensLength',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'allowedTokensPage',
    inputs: [
      {
        name: 'offset',
        type: 'uint256',
        internalType: 'uint256',
      },
      {
        name: 'limit',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    outputs: [
      {
        name: 'page',
        type: 'address[]',
        internalType: 'address[]',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'applicableSpendingLimit',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'tuple',
        internalType: 'struct SpendingLimit',
        components: [
          {
            name: 'dailyLimit',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'monthlyLimit',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'spentToday',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'spentThisMonth',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'pendingDailyLimit',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'pendingMonthlyLimit',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'dailyRenewalTimestamp',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'monthlyRenewalTimestamp',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'dailyLimitActivationTime',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'monthlyLimitActivationTime',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'timezoneOffset',
            type: 'int256',
            internalType: 'int256',
          },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'authority',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'address',
        internalType: 'contract Authority',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'bookForcedSpend',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'txId',
        type: 'bytes32',
        internalType: 'bytes32',
      },
      {
        name: 'amountUsd',
        type: 'uint256',
        internalType: 'uint256',
      },
      {
        name: 'collateralPreference',
        type: 'address[]',
        internalType: 'address[]',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'booked',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'txId',
        type: 'bytes32',
        internalType: 'bytes32',
      },
    ],
    outputs: [
      {
        name: 'originalUsd',
        type: 'uint72',
        internalType: 'uint72',
      },
      {
        name: 'bookedUsd',
        type: 'uint72',
        internalType: 'uint72',
      },
      {
        name: 'reversedUsd',
        type: 'uint72',
        internalType: 'uint72',
      },
      {
        name: 'isCredit',
        type: 'bool',
        internalType: 'bool',
      },
      {
        name: 'isForced',
        type: 'bool',
        internalType: 'bool',
      },
      {
        name: 'exists',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'borrowApyPerSecond',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'uint64',
        internalType: 'uint64',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'cancelCollateralWithdrawal',
    inputs: [],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'cancelParamChangeDelayReduction',
    inputs: [],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'cancelPendingSpendingLimitIncrease',
    inputs: [],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'cancelTokenConfig',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'cashHalfId',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'bytes32',
        internalType: 'bytes32',
      },
    ],
    stateMutability: 'pure',
  },
  {
    type: 'function',
    name: 'collateralOf',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'collateralRepayFeeBps',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'uint16',
        internalType: 'uint16',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'commitParamChangeDelayReduction',
    inputs: [],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'commitTokenConfig',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'currentIndex',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'debtUsd',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'decreaseSpendingLimit',
    inputs: [
      {
        name: 'dailyLimitUsd',
        type: 'uint256',
        internalType: 'uint256',
      },
      {
        name: 'monthlyLimitUsd',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'deregisterSafe',
    inputs: [],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'disallowToken',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'effectiveTargetLtv',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'escrowedTokensOf',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'address[]',
        internalType: 'address[]',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'forcedDebtUsd',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'getIncomingMode',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'uint8',
        internalType: 'enum Mode',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'getMode',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'uint8',
        internalType: 'enum Mode',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'getParams',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'tuple',
        internalType: 'struct Params',
        components: [
          {
            name: 'maxPerTxUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'maxDailyLimitUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'maxMonthlyLimitUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'defaultDailyLimitUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'defaultMonthlyLimitUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'maxDebtPerSafeUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'maxGlobalDebtUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'maxForcedSpendUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'dustFloorUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'minPositionUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'targetLtvBps',
            type: 'uint16',
            internalType: 'uint16',
          },
          {
            name: 'closeFactorBps',
            type: 'uint16',
            internalType: 'uint16',
          },
          {
            name: 'maxAdjustmentBps',
            type: 'uint16',
            internalType: 'uint16',
          },
          {
            name: 'modeDelay',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'limitRaiseDelay',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'collateralWithdrawDelay',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'liquidationGracePeriod',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'graceFloorHf',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'paramChangeDelay',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'limitWaiveDelay',
            type: 'uint64',
            internalType: 'uint64',
          },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'getPendingTokenConfig',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'tuple',
        internalType: 'struct PendingTokenConfig',
        components: [
          {
            name: 'activationTime',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'cfg',
            type: 'tuple',
            internalType: 'struct TokenConfig',
            components: [
              {
                name: 'spendable',
                type: 'bool',
                internalType: 'bool',
              },
              {
                name: 'collateral',
                type: 'bool',
                internalType: 'bool',
              },
              {
                name: 'tokenDecimals',
                type: 'uint8',
                internalType: 'uint8',
              },
              {
                name: 'haircutBps',
                type: 'uint16',
                internalType: 'uint16',
              },
              {
                name: 'liquidationBonusBps',
                type: 'uint16',
                internalType: 'uint16',
              },
              {
                name: 'ltv',
                type: 'uint64',
                internalType: 'uint64',
              },
              {
                name: 'liquidationThreshold',
                type: 'uint64',
                internalType: 'uint64',
              },
              {
                name: 'maxStalenessSeconds',
                type: 'uint64',
                internalType: 'uint64',
              },
              {
                name: 'minPriceUsd',
                type: 'uint64',
                internalType: 'uint64',
              },
              {
                name: 'maxPriceUsd',
                type: 'uint64',
                internalType: 'uint64',
              },
              {
                name: 'ceilingGrowthPerSec',
                type: 'uint64',
                internalType: 'uint64',
              },
              {
                name: 'ceilingAnchor',
                type: 'uint64',
                internalType: 'uint64',
              },
            ],
          },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'getPendingWithdrawal',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'tuple',
        internalType: 'struct PendingWithdrawal',
        components: [
          {
            name: 'token',
            type: 'address',
            internalType: 'address',
          },
          {
            name: 'readyAt',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'amount',
            type: 'uint256',
            internalType: 'uint256',
          },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'getPriceUsd',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: 'price',
        type: 'uint256',
        internalType: 'uint256',
      },
      {
        name: 'usable',
        type: 'bool',
        internalType: 'bool',
      },
      {
        name: 'inBand',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'getTokenConfig',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'tuple',
        internalType: 'struct TokenConfig',
        components: [
          {
            name: 'spendable',
            type: 'bool',
            internalType: 'bool',
          },
          {
            name: 'collateral',
            type: 'bool',
            internalType: 'bool',
          },
          {
            name: 'tokenDecimals',
            type: 'uint8',
            internalType: 'uint8',
          },
          {
            name: 'haircutBps',
            type: 'uint16',
            internalType: 'uint16',
          },
          {
            name: 'liquidationBonusBps',
            type: 'uint16',
            internalType: 'uint16',
          },
          {
            name: 'ltv',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'liquidationThreshold',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'maxStalenessSeconds',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'minPriceUsd',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'maxPriceUsd',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'ceilingGrowthPerSec',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'ceilingAnchor',
            type: 'uint64',
            internalType: 'uint64',
          },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'healthFactor',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'incomingModeStartTime',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'uint64',
        internalType: 'uint64',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'initialize',
    inputs: [
      {
        name: 'owner_',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'authority_',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'priceProvider_',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'interestIndex',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'isAuthorized',
    inputs: [
      {
        name: 'user',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'functionSig',
        type: 'bytes4',
        internalType: 'bytes4',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'isLegacyEnabledOn',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'isModuleEnabledOn',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'isPaused',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'isRegistered',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'lastAccrualTimestamp',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'uint64',
        internalType: 'uint64',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'limitsWaiveAt',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'uint64',
        internalType: 'uint64',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'limitsWaived',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'liquidate',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'repayToken',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'repayAmountUsd',
        type: 'uint256',
        internalType: 'uint256',
      },
      {
        name: 'collateralToken',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'liquidationsPaused',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'maxCanSpendUsd',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'maxEscrowedTokens',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'uint8',
        internalType: 'uint8',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'owner',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'address',
        internalType: 'address',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'paramChangeDelayReadyAt',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'uint64',
        internalType: 'uint64',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'pause',
    inputs: [],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'pendingOwner',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'address',
        internalType: 'address',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'pendingParamChangeDelay',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'uint64',
        internalType: 'uint64',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'pokeHealth',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'positionValue',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: 'powerUsd',
        type: 'uint256',
        internalType: 'uint256',
      },
      {
        name: 'capacityUsd',
        type: 'uint256',
        internalType: 'uint256',
      },
      {
        name: 'fullyPriced',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'predecessor',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'address',
        internalType: 'address',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'priceProvider',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'address',
        internalType: 'contract ISolidPriceProviderV2',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'processCollateralWithdrawal',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'proxiableUUID',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'bytes32',
        internalType: 'bytes32',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'registerSafe',
    inputs: [
      {
        name: 'dailyLimitUsd',
        type: 'uint256',
        internalType: 'uint256',
      },
      {
        name: 'monthlyLimitUsd',
        type: 'uint256',
        internalType: 'uint256',
      },
      {
        name: 'timezoneOffset',
        type: 'int256',
        internalType: 'int256',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'repay',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'amount',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'repayFromCollateral',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'amountUsd',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'repayFromSafe',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'amount',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'repayTender',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'requestCollateralWithdrawal',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'amount',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'requestParamChangeDelayReduction',
    inputs: [
      {
        name: 'newDelay',
        type: 'uint64',
        internalType: 'uint64',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'requestSpendingLimitIncrease',
    inputs: [
      {
        name: 'dailyLimitUsd',
        type: 'uint256',
        internalType: 'uint256',
      },
      {
        name: 'monthlyLimitUsd',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'requestWaiveLimits',
    inputs: [],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'requestWaiveSafeLimits',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'rescueUnaccounted',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'restoreLimits',
    inputs: [],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'restoreSafeLimits',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'reversalConsumed',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'reversalId',
        type: 'bytes32',
        internalType: 'bytes32',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'reverseSpend',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'txId',
        type: 'bytes32',
        internalType: 'bytes32',
      },
      {
        name: 'reversalId',
        type: 'bytes32',
        internalType: 'bytes32',
      },
      {
        name: 'amountUsd',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'safeLimitsWaiveAt',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'uint64',
        internalType: 'uint64',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'safePaused',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'setAuthority',
    inputs: [
      {
        name: 'newAuthority',
        type: 'address',
        internalType: 'contract Authority',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'setBorrowApyPerSecond',
    inputs: [
      {
        name: 'apyPerSecond',
        type: 'uint64',
        internalType: 'uint64',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'setCollateralRepayFee',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'feeBps',
        type: 'uint16',
        internalType: 'uint16',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'setLiquidationsPaused',
    inputs: [
      {
        name: 'paused',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'setMaxEscrowedTokens',
    inputs: [
      {
        name: 'maxEscrowedTokens_',
        type: 'uint8',
        internalType: 'uint8',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'setMode',
    inputs: [
      {
        name: 'mode',
        type: 'uint8',
        internalType: 'enum Mode',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'setParams',
    inputs: [
      {
        name: 'p',
        type: 'tuple',
        internalType: 'struct Params',
        components: [
          {
            name: 'maxPerTxUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'maxDailyLimitUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'maxMonthlyLimitUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'defaultDailyLimitUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'defaultMonthlyLimitUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'maxDebtPerSafeUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'maxGlobalDebtUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'maxForcedSpendUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'dustFloorUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'minPositionUsd',
            type: 'uint256',
            internalType: 'uint256',
          },
          {
            name: 'targetLtvBps',
            type: 'uint16',
            internalType: 'uint16',
          },
          {
            name: 'closeFactorBps',
            type: 'uint16',
            internalType: 'uint16',
          },
          {
            name: 'maxAdjustmentBps',
            type: 'uint16',
            internalType: 'uint16',
          },
          {
            name: 'modeDelay',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'limitRaiseDelay',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'collateralWithdrawDelay',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'liquidationGracePeriod',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'graceFloorHf',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'paramChangeDelay',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'limitWaiveDelay',
            type: 'uint64',
            internalType: 'uint64',
          },
        ],
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'setPriceProvider',
    inputs: [
      {
        name: '_priceProvider',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'setRepayTender',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'allowed',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'setSafePaused',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'paused',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'setTokenPaused',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'paused',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'setters',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'address',
        internalType: 'address',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'settlementTreasury',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'address',
        internalType: 'address',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'spend',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'txId',
        type: 'bytes32',
        internalType: 'bytes32',
      },
      {
        name: 'tokens',
        type: 'address[]',
        internalType: 'address[]',
      },
      {
        name: 'amountsUsd',
        type: 'uint256[]',
        internalType: 'uint256[]',
      },
    ],
    outputs: [
      {
        name: 'tokenAmounts',
        type: 'uint256[]',
        internalType: 'uint256[]',
      },
    ],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'spendCredit',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'txId',
        type: 'bytes32',
        internalType: 'bytes32',
      },
      {
        name: 'amountUsd',
        type: 'uint256',
        internalType: 'uint256',
      },
      {
        name: 'collateralPreference',
        type: 'address[]',
        internalType: 'address[]',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'tokenPaused',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'bool',
        internalType: 'bool',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'totalCollateral',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'totalDebtUsd',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'totalNormalizedDebt',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'transferOwnership',
    inputs: [
      {
        name: 'newOwner',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'unhealthySince',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [
      {
        name: '',
        type: 'uint64',
        internalType: 'uint64',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'unpause',
    inputs: [],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'updateToken',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'config',
        type: 'tuple',
        internalType: 'struct TokenConfig',
        components: [
          {
            name: 'spendable',
            type: 'bool',
            internalType: 'bool',
          },
          {
            name: 'collateral',
            type: 'bool',
            internalType: 'bool',
          },
          {
            name: 'tokenDecimals',
            type: 'uint8',
            internalType: 'uint8',
          },
          {
            name: 'haircutBps',
            type: 'uint16',
            internalType: 'uint16',
          },
          {
            name: 'liquidationBonusBps',
            type: 'uint16',
            internalType: 'uint16',
          },
          {
            name: 'ltv',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'liquidationThreshold',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'maxStalenessSeconds',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'minPriceUsd',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'maxPriceUsd',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'ceilingGrowthPerSec',
            type: 'uint64',
            internalType: 'uint64',
          },
          {
            name: 'ceilingAnchor',
            type: 'uint64',
            internalType: 'uint64',
          },
        ],
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'upgradeToAndCall',
    inputs: [
      {
        name: 'newImplementation',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'data',
        type: 'bytes',
        internalType: 'bytes',
      },
    ],
    outputs: [],
    stateMutability: 'payable',
  },
  {
    type: 'function',
    name: 'v1Module',
    inputs: [],
    outputs: [
      {
        name: '',
        type: 'address',
        internalType: 'address',
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'withdrawCollateral',
    inputs: [
      {
        name: 'token',
        type: 'address',
        internalType: 'address',
      },
      {
        name: 'amount',
        type: 'uint256',
        internalType: 'uint256',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'writeOffBadDebt',
    inputs: [
      {
        name: 'safe',
        type: 'address',
        internalType: 'address',
      },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
] as const;
