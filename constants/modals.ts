export const DEPOSIT_MODAL = {
  CLOSE: {
    name: 'close',
    number: 0,
  },
  OPEN_EMAIL_GATE: {
    name: 'open_email_gate',
    number: 1,
  },
  OPEN_DEPOSIT_TYPE: {
    name: 'open_deposit_type',
    number: 1.5,
  },
  /**
   * "Receive crypto" — the crypto branch of the "Deposit with" chooser: show the
   * deposit address, or connect an external wallet.
   */
  OPEN_DEPOSIT_CRYPTO: {
    name: 'open_deposit_crypto',
    number: 1.7,
  },
  /**
   * "Deposit with cash" — the cash branch of the "Deposit with" chooser: USD via
   * the virtual account, or a local currency via the onramp.
   */
  OPEN_DEPOSIT_CASH: {
    name: 'open_deposit_cash',
    number: 1.8,
  },
  /**
   * "Deposit US Dollars" — how to fund in USD: the bank rail (the virtual
   * account's own wire/ACH details), Apple Pay through Onramper's widget, or
   * Cash App where it is available. Always reached from the cash list's USD
   * row, since the first two are offered everywhere.
   */
  OPEN_DEPOSIT_USD_METHOD: {
    name: 'open_deposit_usd_method',
    number: 1.85,
  },
  /**
   * "Select token" — which currency the deposit address is for: the first step
   * after "Show deposit address", and revisited from the address screen.
   */
  OPEN_DEPOSIT_TOKEN: {
    name: 'open_deposit_token',
    number: 1.95,
  },
  /**
   * A coin's tokens ("Bitcoin": BTC, WBTC, cbBTC) — which of them the deposit
   * address is for, reached from the coin's row in "Select token" and from the
   * address screen's currency pill.
   */
  OPEN_DEPOSIT_COIN: {
    name: 'open_deposit_coin',
    number: 1.96,
  },
  OPEN_OPTIONS: {
    name: 'open_options',
    number: 2,
  },
  OPEN_CONNECT_WALLET: {
    name: 'open_connect_wallet',
    number: 2.5,
  },
  OPEN_NETWORKS: {
    name: 'open_networks',
    number: 3,
  },
  OPEN_BUY_CRYPTO: {
    name: 'open_buy_crypto',
    number: 3,
  },
  OPEN_FORM: {
    name: 'open_form',
    number: 4,
  },
  OPEN_TRANSACTION_STATUS: {
    name: 'open_transaction_status',
    number: 5,
  },
  OPEN_BANK_TRANSFER_AMOUNT: {
    name: 'open_bank_transfer_amount',
    number: 6,
  },
  OPEN_BANK_TRANSFER_PAYMENT: {
    name: 'open_bank_transfer_payment',
    number: 7,
  },
  OPEN_BANK_TRANSFER_PREVIEW: {
    name: 'open_bank_transfer_preview',
    number: 8,
  },
  OPEN_BANK_TRANSFER_KYC_INFO: {
    name: 'open_bank_transfer_kyc_info',
    number: 9,
  },
  OPEN_BANK_TRANSFER_KYC_FRAME: {
    name: 'open_bank_transfer_kyc_frame',
    number: 10,
  },
  OPEN_EXTERNAL_WALLET_OPTIONS: {
    name: 'open_external_wallet_options',
    number: 11,
  },
  OPEN_BUY_CRYPTO_OPTIONS: {
    name: 'open_buy_crypto_options',
    number: 12,
  },
  OPEN_PUBLIC_ADDRESS: {
    name: 'open_public_address',
    number: 13,
  },
  OPEN_DEPOSIT_DIRECTLY: {
    name: 'open_deposit_directly',
    number: 14,
  },
  OPEN_DEPOSIT_DIRECTLY_TOKENS: {
    name: 'open_deposit_directly_tokens',
    number: 15,
  },
  OPEN_DEPOSIT_DIRECTLY_ADDRESS: {
    name: 'open_deposit_directly_address',
    number: 16,
  },
  OPEN_TOKEN_SELECTOR: {
    name: 'open_token_selector',
    number: 17,
  },
  OPEN_VIRTUAL_ACCOUNT_DETAILS: {
    name: 'open_virtual_account_details',
    number: 18,
  },
  OPEN_VIRTUAL_ACCOUNT_TOS: {
    name: 'open_virtual_account_tos',
    number: 19,
  },
  OPEN_VIRTUAL_ACCOUNT_APPLY: {
    name: 'open_virtual_account_apply',
    number: 20,
  },
  /**
   * Savings direct deposit ("Deposit to savings"): pick a token, then the network
   * it is sent from, then show the address that funds it. Mirrors the card's
   * funding flow — deposits are detected automatically and tracked as activities.
   */
  OPEN_SAVINGS_FUND: {
    name: 'open_savings_fund',
    number: 1.6,
  },
  OPEN_SAVINGS_FUND_NETWORKS: {
    name: 'open_savings_fund_networks',
    number: 21,
  },
  OPEN_SAVINGS_FUND_ADDRESS: {
    name: 'open_savings_fund_address',
    number: 22,
  },
  // TransFi buy-crypto onramp steps
  OPEN_BUY_CRYPTO_KYC_CONSENT: {
    name: 'open_buy_crypto_kyc_consent',
    number: 21,
  },
  OPEN_BUY_CRYPTO_KYC_PENDING: {
    name: 'open_buy_crypto_kyc_pending',
    number: 22,
  },
  OPEN_BUY_CRYPTO_AMOUNT: {
    name: 'open_buy_crypto_amount',
    number: 23,
  },
  OPEN_BUY_CRYPTO_CURRENCY: {
    name: 'open_buy_crypto_currency',
    number: 23.3,
  },
  OPEN_BUY_CRYPTO_PAYMENT_METHOD: {
    name: 'open_buy_crypto_payment_method',
    number: 23.6,
  },
  OPEN_BUY_CRYPTO_PAYMENT: {
    name: 'open_buy_crypto_payment',
    number: 24,
  },
  OPEN_BUY_CRYPTO_STATUS: {
    name: 'open_buy_crypto_status',
    number: 25,
  },
  /**
   * Failure screen for the buy-crypto flow. Numbered past every other step so
   * arriving at it always animates forward, whichever step failed.
   */
  OPEN_BUY_CRYPTO_ERROR: {
    name: 'open_buy_crypto_error',
    number: 26,
  },
  /**
   * Fill in the address/phone TransFi needs when the verified identity didn't
   * carry them. Only ever reached from the error step, so it is numbered after
   * it.
   */
  OPEN_BUY_CRYPTO_PROFILE: {
    name: 'open_buy_crypto_profile',
    number: 27,
  },
  /** Onramper's hosted widget — iframe on web, WebView on native. */
  OPEN_ONRAMPER_WIDGET: {
    name: 'open_onramper_widget',
    number: 28,
  },
  // Flashnet Orchestra Lightning onramp: enter an amount, pay the invoice, watch
  // it settle. Numbered after every other deposit step so moving
  // between the onramps from the cash screen always animates forward.
  OPEN_ORCHESTRA_AMOUNT: {
    name: 'open_orchestra_amount',
    number: 29,
  },
  OPEN_ORCHESTRA_INVOICE: {
    name: 'open_orchestra_invoice',
    number: 30,
  },
  OPEN_ORCHESTRA_STATUS: {
    name: 'open_orchestra_status',
    number: 31,
  },
  /**
   * Failure screen for the onramp. Numbered past every other step so arriving
   * at it always animates forward, whichever step failed.
   */
  OPEN_ORCHESTRA_ERROR: {
    name: 'open_orchestra_error',
    number: 32,
  },
  /**
   * Apple Pay / Google Pay top-up through Wirex's hosted checkout: how much, the
   * summary with Wirex's Pay button under it, then where the top-up is. Entered
   * from the first "Deposit with" row, and run embedded by the Wirex card's
   * funding options. Numbered after every other step so entering it always
   * animates forward.
   */
  OPEN_WALLET_TOPUP_AMOUNT: {
    name: 'open_wallet_topup_amount',
    number: 33,
  },
  OPEN_WALLET_TOPUP_REVIEW: {
    name: 'open_wallet_topup_review',
    number: 34,
  },
  OPEN_WALLET_TOPUP_STATUS: {
    name: 'open_wallet_topup_status',
    number: 35,
  },
  /**
   * "No Apple Pay top-ups in your region yet", for a user the backend refuses
   * because Wirex does not serve the country it verified them in. The row's
   * tap opens it instead of the amount step.
   */
  OPEN_WALLET_TOPUP_REGION: {
    name: 'open_wallet_topup_region',
    number: 36,
  },
};

export const SEND_MODAL = {
  CLOSE: {
    name: 'close',
    number: 0,
  },
  OPEN_SEND_OPTIONS: {
    name: 'open_send_options',
    number: 0.5,
  },
  OPEN_SEND_SEARCH: {
    name: 'open_send_search',
    number: 1,
  },
  OPEN_BANK_TRANSFER: {
    name: 'open_send_bank_transfer',
    number: 1,
  },
  /**
   * Cross-chain send ("Withdraw to another network"): after the recipient is
   * picked on the search, a bridgeable Fuse stablecoin goes through these
   * steps instead of the form. Numbered in flow order so each step animates
   * forward from the last.
   */
  OPEN_CROSS_CHAIN_NETWORK: {
    name: 'open_cross_chain_network',
    number: 3,
  },
  OPEN_CROSS_CHAIN_FORM: {
    name: 'open_cross_chain_form',
    number: 4,
  },
  OPEN_FORM: {
    name: 'open_form',
    number: 4,
  },
  OPEN_TOKEN_SELECTOR: {
    name: 'open_token_selector',
    number: 5,
  },
  OPEN_CROSS_CHAIN_REVIEW: {
    name: 'open_cross_chain_review',
    number: 6,
  },
  OPEN_REVIEW: {
    name: 'open_review',
    number: 6,
  },
  OPEN_CROSS_CHAIN_STATUS: {
    name: 'open_cross_chain_status',
    number: 7,
  },
  OPEN_TRANSACTION_STATUS: {
    name: 'open_transaction_status',
    number: 7,
  },
  OPEN_ADDRESS_BOOK: {
    name: 'open_address_book',
    number: 8,
  },
  OPEN_QR_SCANNER: {
    name: 'open_qr_scanner',
    number: 9,
  },
  // Cash-out to a bank account or mobile wallet (TransFi offramp). Numbered
  // between search (1) and the crypto form (2): they branch off search, and
  // the numbers only decide which way the drawer animates.
  /** TransFi's KYC screens, embedded — see useCashoutKycGate. */
  OPEN_CASHOUT_KYC: {
    name: 'open_cashout_kyc',
    number: 1.1,
  },
  OPEN_CASHOUT_CURRENCY: {
    name: 'open_cashout_currency',
    number: 1.2,
  },
  OPEN_CASHOUT_METHOD: {
    name: 'open_cashout_method',
    number: 1.3,
  },
  OPEN_CASHOUT_DETAILS: {
    name: 'open_cashout_details',
    number: 1.4,
  },
  OPEN_CASHOUT_AMOUNT: {
    name: 'open_cashout_amount',
    number: 1.5,
  },
  OPEN_CASHOUT_REVIEW: {
    name: 'open_cashout_review',
    number: 1.6,
  },
  /** Moving USDC from Fuse to Base before the order is opened. */
  OPEN_CASHOUT_BRIDGE: {
    name: 'open_cashout_bridge',
    number: 1.65,
  },
  OPEN_CASHOUT_STATUS: {
    name: 'open_cashout_status',
    number: 1.7,
  },
  // Scan to Pay (TransFi QR payouts): numbered after cash-out's steps, in flow
  // order, so each slides forward from the last. Its KYC screens are cash-out's
  // (OPEN_CASHOUT_KYC), which return here when Scan to Pay opened them.
  OPEN_QR_PAY_SCAN: {
    name: 'open_qr_pay_scan',
    number: 1.8,
  },
  /** Static codes only: a dynamic code fixes its own amount. */
  OPEN_QR_PAY_AMOUNT: {
    name: 'open_qr_pay_amount',
    number: 1.82,
  },
  OPEN_QR_PAY_REVIEW: {
    name: 'open_qr_pay_review',
    number: 1.84,
  },
  /** Paying, then the receipt or the refund. */
  OPEN_QR_PAY_STATUS: {
    name: 'open_qr_pay_status',
    number: 1.86,
  },
};

export const WITHDRAW_MODAL = {
  CLOSE: {
    name: 'close',
    number: 0,
  },
  OPEN_FORM: {
    name: 'open_form',
    number: 1,
  },
  OPEN_TRANSACTION_STATUS: {
    name: 'open_transaction_status',
    number: 2,
  },
};

export const STAKE_MODAL = {
  CLOSE: {
    name: 'close',
    number: 0,
  },
  OPEN_FORM: {
    name: 'open_form',
    number: 1,
  },
  OPEN_TRANSACTION_STATUS: {
    name: 'open_transaction_status',
    number: 2,
  },
};

export const DEPOSIT_FROM_SAFE_ACCOUNT_MODAL = {
  CLOSE: {
    name: 'close',
    number: 0,
  },
  OPEN_FORM: {
    name: 'open_form',
    number: 1,
  },
  OPEN_TRANSACTION_STATUS: {
    name: 'open_transaction_status',
    number: 2,
  },
};

export const UNSTAKE_MODAL = {
  CLOSE: {
    name: 'close',
    number: 0,
  },
  OPEN_OPTIONS: {
    name: 'open_options',
    number: 1,
  },
  OPEN_FORM: {
    name: 'open_form',
    number: 2,
  },
  OPEN_NETWORKS: {
    name: 'open_networks',
    number: 3,
  },
  OPEN_FAST_WITHDRAW_FORM: {
    name: 'open_fast_withdraw_form',
    number: 4,
  },
  OPEN_TRANSACTION_STATUS: {
    name: 'open_transaction_status',
    number: 5,
  },
  OPEN_TOKEN_SELECTOR: {
    name: 'open_token_selector',
    number: 6,
  },
  OPEN_VAULT_SELECTOR: {
    name: 'open_vault_selector',
    number: 0.5,
  },
};

export const SWAP_MODAL = {
  CLOSE: {
    name: 'close',
    number: 0,
  },
  OPEN_FORM: {
    name: 'open_form',
    number: 1,
  },
  OPEN_BUY_FUSE: {
    name: 'open_buy_fuse',
    number: 1,
  },
  OPEN_MOVE_TO_BASE: {
    name: 'open_move_to_base',
    number: 1,
  },
  OPEN_TRANSACTION_STATUS: {
    name: 'open_transaction_status',
    number: 2,
  },
  /** A cross-chain swap's progress, until the destination chain receives it. */
  OPEN_LIFI_STATUS: {
    name: 'open_lifi_status',
    number: 2,
  },
  // The new swap flow (behind useNewSwapFlow): form, pickers, review, outcome.
  OPEN_PAY_PICKER: {
    name: 'open_pay_picker',
    number: 2,
  },
  OPEN_GET_PICKER: {
    name: 'open_get_picker',
    number: 2,
  },
  OPEN_REVIEW: {
    name: 'open_review',
    number: 3,
  },
  /** Done on the same network: the coin is in the wallet. */
  OPEN_SWAPPED: {
    name: 'open_swapped',
    number: 4,
  },
  /** Sent, still crossing to another network. */
  OPEN_ON_ITS_WAY: {
    name: 'open_on_its_way',
    number: 4,
  },
};

export const SPIN_WIN_MODAL = {
  CLOSE: {
    name: 'close',
    number: 0,
  },
  OPEN_HOME: {
    name: 'open_home',
    number: 1,
  },
  OPEN_WHEEL: {
    name: 'open_wheel',
    number: 2,
  },
  OPEN_RESULT: {
    name: 'open_result',
    number: 3,
  },
  OPEN_SUMMARY: {
    name: 'open_summary',
    number: 4,
  },
  OPEN_GIVEAWAY: {
    name: 'open_giveaway',
    number: 5,
  },
};

// Card manage PIN modal
export const CARD_PIN_MODAL = {
  CLOSE: {
    name: 'close',
    number: 0,
  },
  OPEN_FORM: {
    name: 'open_form',
    number: 1,
  },
};

// Card deposit modal (two-step flow)
export const CARD_DEPOSIT_MODAL = {
  CLOSE: {
    name: 'close',
    number: 0,
  },
  OPEN_OPTIONS: {
    // Step 1: choose source
    name: 'open_options',
    number: 1,
  },
  OPEN_INTERNAL_FORM: {
    // Step 2A: Wallet/Savings
    name: 'open_internal_form',
    number: 2,
  },
  OPEN_EXTERNAL_FORM: {
    // Step 2B: External wallet connect + form
    name: 'open_external_form',
    number: 2,
  },
  OPEN_TOKEN_SELECTOR: {
    // Step 2A.1: pick a USDC token from the Solid wallet (only from WALLET source)
    name: 'open_token_selector',
    number: 2.5,
  },
  OPEN_TRANSACTION_STATUS: {
    name: 'open_transaction_status',
    number: 3,
  },
};

// Card withdraw modal
export const CARD_WITHDRAW_MODAL = {
  CLOSE: {
    name: 'close',
    number: 0,
  },
  OPEN_FORM: {
    name: 'open_form',
    number: 1,
  },
  OPEN_TRANSACTION_STATUS: {
    name: 'open_transaction_status',
    number: 2,
  },
};

// Credit line (borrow against savings) modal
export const CREDIT_LINE_MODAL = {
  CLOSE: {
    name: 'close',
    number: 0,
  },
  OPEN_HOME: {
    // Entry: intro (no savings / has savings) or active-position overview
    name: 'open_home',
    number: 1,
  },
  OPEN_FORM: {
    // Borrow amount slider + details
    name: 'open_form',
    number: 2,
  },
  OPEN_CONFIRM: {
    // Review position, "Confirm & get dollars"
    name: 'open_confirm',
    number: 3,
  },
  OPEN_SUCCESS: {
    name: 'open_success',
    number: 4,
  },
};

// Card repay modal
export const CARD_REPAY_MODAL = {
  CLOSE: {
    name: 'close',
    number: 0,
  },
  OPEN_FORM: {
    name: 'open_form',
    number: 1,
  },
  OPEN_TOKEN_SELECTOR: {
    name: 'open_token_selector',
    number: 2,
  },
  OPEN_TRANSACTION_STATUS: {
    name: 'open_transaction_status',
    number: 3,
  },
};

/**
 * Buying a tier: the offer, then the confirmation.
 *
 * Two steps rather than two routes. The flow is opened from three places that
 * are themselves already somewhere — the rewards screen, the benefits pager,
 * the Earn screen — and pushing a route from each of them took the user off the
 * page they were reading to make a decision they might not make. A modal hands
 * them back where they were.
 */
export const TIER_UPGRADE_MODAL = {
  CLOSE: {
    name: 'close',
    number: 0,
  },
  OPEN_UPGRADE: {
    name: 'open_upgrade',
    number: 1,
  },
  OPEN_REVIEW: {
    name: 'open_review',
    number: 2,
  },
  // Half a step, not a third one: the picker is opened from the offer and
  // returns to it, so the slide animation reads as a detour rather than as
  // progress towards the signature.
  OPEN_TOKEN_SELECTOR: {
    name: 'open_token_selector',
    number: 1.5,
  },
  // After the review: a payment from another chain is on its way to Fuse, and
  // the membership is started from here once it lands.
  OPEN_FUNDING_STATUS: {
    name: 'open_funding_status',
    number: 3,
  },
};
