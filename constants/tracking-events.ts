export const TRACKING_EVENTS = {
  // Transaction Flow Events - Deposit
  DEPOSIT_INITIATED: 'deposit_initiated',
  DEPOSIT_COMPLETED: 'deposit_completed',
  DEPOSIT_CANCELLED: 'deposit_cancelled',
  DEPOSIT_ERROR: 'deposit_error',
  DEPOSIT_FAILED: 'deposit_failed',
  DEPOSIT_VALIDATED: 'deposit_validated',
  DEPOSIT_PERMIT_REQUESTED: 'deposit_permit_requested',
  DEPOSIT_PERMIT_SIGNED: 'deposit_permit_signed',
  DEPOSIT_TRANSACTION_STARTED: 'deposit_transaction_started',
  DEPOSIT_BRIDGE_STARTED: 'deposit_bridge_started',

  // Transaction Flow Events - Send/Transfer
  SEND_TRANSACTION_INITIATED: 'send_transaction_initiated',
  SEND_TRANSACTION_COMPLETED: 'send_transaction_completed',
  SEND_TRANSACTION_ERROR: 'send_transaction_error',
  SEND_PAGE_TRANSACTION_INITIATED: 'send_page_transaction_initiated',
  SEND_PAGE_TRANSACTION_COMPLETED: 'send_page_transaction_completed',
  SEND_PAGE_TRANSACTION_FAILED: 'send_page_transaction_failed',
  // The review screen's address-poisoning check (thresholds set on the dashboard).
  SEND_LOOKALIKE_WARNING_SHOWN: 'send_lookalike_warning_shown',
  SEND_LOOKALIKE_WARNING_CONFIRMED: 'send_lookalike_warning_confirmed',

  // Transaction Flow Events - Withdraw
  WITHDRAW_TRANSACTION_INITIATED: 'withdraw_transaction_initiated',
  WITHDRAW_TRANSACTION_COMPLETED: 'withdraw_transaction_completed',
  WITHDRAW_TRANSACTION_ERROR: 'withdraw_transaction_error',

  // Transaction Flow Events - Swap
  /** With `entry_point`: where the swap was opened from (home, coin_page, ...). */
  SWAP_MODAL_VIEWED: 'swap_modal_viewed',
  /** A price came back for the pair and amount on screen. Once per distinct quote. */
  SWAP_PRICE_SHOWN: 'swap_price_shown',
  /** No price for the pair and amount on screen, with `error_code` from lib/swapErrors. */
  SWAP_PRICE_FAILED: 'swap_price_failed',
  SWAP_AMOUNT_ENTRY_STARTED: 'swap_amount_entry_started',
  SWAP_TOKEN_SELECTOR_OPENED: 'swap_token_selector_opened',
  SWAP_MODAL_ABANDONED: 'swap_modal_abandoned',
  SWAP_INITIATED: 'swap_initiated',
  SWAP_COMPLETED: 'swap_completed',
  SWAP_FAILED: 'swap_failed',
  PEG_SWAP_INITIATED: 'peg_swap_initiated',
  PEG_SWAP_COMPLETED: 'peg_swap_completed',
  PEG_SWAP_FAILED: 'peg_swap_failed',

  // Transaction Flow Events - Wrap
  WRAP_INITIATED: 'wrap_initiated',
  WRAP_COMPLETED: 'wrap_completed',
  WRAP_FAILED: 'wrap_failed',

  // Transaction Flow Events - Bridge
  BRIDGE_TO_MAINNET_INITIATED: 'bridge_to_mainnet_initiated',
  BRIDGE_TO_MAINNET_COMPLETED: 'bridge_to_mainnet_completed',
  BRIDGE_TO_MAINNET_CANCELLED: 'bridge_to_mainnet_cancelled',
  BRIDGE_TO_MAINNET_ERROR: 'bridge_to_mainnet_error',
  // Moving soFUSE shares between Fuse and Base (the user pays the LayerZero fee).
  SOFUSE_BRIDGE_OPENED: 'sofuse_bridge_opened',
  SOFUSE_BRIDGE_INITIATED: 'sofuse_bridge_initiated',
  SOFUSE_BRIDGE_COMPLETED: 'sofuse_bridge_completed',
  SOFUSE_BRIDGE_DELIVERED: 'sofuse_bridge_delivered',
  SOFUSE_BRIDGE_ERROR: 'sofuse_bridge_error',

  // Transaction Flow Events - Bridge to Arbitrum
  BRIDGE_TO_ARBITRUM_INITIATED: 'bridge_to_arbitrum_initiated',
  BRIDGE_TO_ARBITRUM_COMPLETED: 'bridge_to_arbitrum_completed',
  BRIDGE_TO_ARBITRUM_CANCELLED: 'bridge_to_arbitrum_cancelled',
  BRIDGE_TO_ARBITRUM_ERROR: 'bridge_to_arbitrum_error',

  // Transaction Flow Events - Approval
  APPROVE_INITIATED: 'approve_initiated',
  APPROVE_COMPLETED: 'approve_completed',
  APPROVE_ERROR: 'approve_error',

  // Transaction Flow Events - Cancel Withdraw
  CANCEL_WITHDRAW_INITIATED: 'cancel_withdraw_initiated',
  CANCEL_WITHDRAW_COMPLETED: 'cancel_withdraw_completed',
  CANCEL_WITHDRAW_CANCELLED: 'cancel_withdraw_cancelled',
  CANCEL_WITHDRAW_ERROR: 'cancel_withdraw_error',

  // User Interface & Navigation Events
  NAVBAR_LOGO_CLICKED: 'navbar_logo_clicked',
  NAVIGATION_BUTTON_CLICKED: 'navigation_button_clicked',
  SWAP_PAGE_BACK_BUTTON_PRESSED: 'swap_page_back_button_pressed',

  // Modal Events
  SEND_MODAL_OPENED: 'send_modal_opened',
  SEND_MODAL_CLOSED: 'send_modal_closed',
  WITHDRAW_MODAL_OPENED: 'withdraw_modal_opened',
  WITHDRAW_MODAL_CLOSED: 'withdraw_modal_closed',
  STAKE_MODAL_OPENED: 'stake_modal_opened',
  STAKE_MODAL_CLOSED: 'stake_modal_closed',

  // Token Selection Events
  SEND_PAGE_TOKEN_SELECTOR_OPENED: 'send_page_token_selector_opened',
  SEND_PAGE_TOKEN_SELECTED: 'send_page_token_selected',

  // Transaction Status Events
  SEND_TRANSACTION_STATUS_PRESSED: 'send_transaction_status_pressed',
  WITHDRAW_TRANSACTION_STATUS_PRESSED: 'withdraw_transaction_status_pressed',
  STAKE_TRANSACTION_STATUS_PRESSED: 'stake_transaction_status_pressed',

  // Wallet & Connection Events
  WALLET_DROPDOWN_OPENED: 'wallet_dropdown_opened',
  WALLET_DISCONNECTED: 'wallet_disconnected',
  DEPOSIT_WALLET_ALREADY_CONNECTED: 'deposit_wallet_already_connected',
  DEPOSIT_WALLET_CONNECTION_STARTED: 'deposit_wallet_connection_started',
  DEPOSIT_WALLET_CONNECTION_SUCCESS: 'deposit_wallet_connection_success',
  DEPOSIT_WALLET_CONNECTION_FAILED: 'deposit_wallet_connection_failed',

  // Payment & Deposit Method Events
  PAYMENT_METHOD_SELECTED: 'payment_method_selected',
  DEPOSIT_METHOD_SELECTED: 'deposit_method_selected',
  DEPOSIT_OPTIONS_VIEWED: 'deposit_options_viewed',
  DEPOSIT_OPTIONS_ABANDONED: 'deposit_options_abandoned',
  DEPOSIT_TRIGGER_CLICKED: 'deposit_trigger_clicked',
  DEPOSIT_AMOUNT_ENTRY_STARTED: 'deposit_amount_entry_started',
  DEPOSIT_VALIDATION_ERROR: 'deposit_validation_error',
  DEPOSIT_MAX_BUTTON_CLICKED: 'deposit_max_button_clicked',
  WALLET_CONNECT_MODAL_VIEWED: 'wallet_connect_modal_viewed',
  NETWORK_SELECTED: 'network_selected',
  BANK_TRANSFER_CREATED: 'bank_transfer_created',

  // Deposit Method: Crypto Wallet (Method 1)
  DEPOSIT_WALLET_NETWORK_VIEWED: 'deposit_wallet_network_viewed',
  DEPOSIT_WALLET_NETWORK_SELECTED: 'deposit_wallet_network_selected',
  DEPOSIT_WALLET_FORM_VIEWED: 'deposit_wallet_form_viewed',
  DEPOSIT_WALLET_FORM_SUBMITTED: 'deposit_wallet_form_submitted',
  DEPOSIT_WALLET_NETWORK_ABANDONED: 'deposit_wallet_network_abandoned',
  DEPOSIT_WALLET_FORM_ABANDONED: 'deposit_wallet_form_abandoned',

  // Deposit Method: Direct Deposit (Method 2)
  DEPOSIT_DIRECT_NETWORK_VIEWED: 'deposit_direct_network_viewed',
  DEPOSIT_DIRECT_NETWORK_SELECTED: 'deposit_direct_network_selected',
  DEPOSIT_DIRECT_TOKEN_VIEWED: 'deposit_direct_token_viewed',
  DEPOSIT_DIRECT_TOKEN_SELECTED: 'deposit_direct_token_selected',
  DEPOSIT_DIRECT_ADDRESS_VIEWED: 'deposit_direct_address_viewed',
  DEPOSIT_DIRECT_ADDRESS_COPIED: 'deposit_direct_address_copied',
  DEPOSIT_DIRECT_QR_VIEWED: 'deposit_direct_qr_viewed',
  DEPOSIT_DIRECT_ADDRESS_SHARED: 'deposit_direct_address_shared',
  DEPOSIT_DIRECT_SESSION_CREATED: 'deposit_direct_session_created',
  DEPOSIT_DIRECT_SESSION_CREATION_FAILED: 'deposit_direct_session_creation_failed',
  DEPOSIT_DIRECT_SESSION_DETECTED: 'deposit_direct_session_detected',
  DEPOSIT_DIRECT_SESSION_COMPLETED: 'deposit_direct_session_completed',
  DEPOSIT_DIRECT_SESSION_DELETED: 'deposit_direct_session_deleted',

  // Deposit Method: rhino.fi deposit address (every network row but Fuse)
  DEPOSIT_RHINO_NETWORK_SELECTED: 'deposit_rhino_network_selected',
  DEPOSIT_RHINO_ADDRESS_VIEWED: 'deposit_rhino_address_viewed',
  DEPOSIT_RHINO_ADDRESS_COPIED: 'deposit_rhino_address_copied',
  DEPOSIT_RHINO_ADDRESS_FAILED: 'deposit_rhino_address_failed',

  // Deposit Method: Credit Card (Method 3)
  DEPOSIT_CARD_WIDGET_LOADING: 'deposit_card_widget_loading',
  DEPOSIT_CARD_WIDGET_LOADED: 'deposit_card_widget_loaded',
  DEPOSIT_CARD_WIDGET_LOAD_FAILED: 'deposit_card_widget_load_failed',
  DEPOSIT_CARD_TRANSACTION_CREATED: 'deposit_card_transaction_created',
  DEPOSIT_CARD_TRANSACTION_CREATION_FAILED: 'deposit_card_transaction_creation_failed',

  // Deposit Method: Bank Deposit (Method 4)
  DEPOSIT_BANK_AMOUNT_VIEWED: 'deposit_bank_amount_viewed',
  DEPOSIT_BANK_AMOUNT_ENTERED: 'deposit_bank_amount_entered',
  DEPOSIT_BANK_PAYMENT_METHOD_VIEWED: 'deposit_bank_payment_method_viewed',
  DEPOSIT_BANK_KYC_VIEWED: 'deposit_bank_kyc_viewed',
  DEPOSIT_BANK_KYC_STARTED: 'deposit_bank_kyc_started',
  DEPOSIT_BANK_KYC_PARSED: 'deposit_bank_kyc_parsed',
  DEPOSIT_BANK_KYC_COMPLETED: 'deposit_bank_kyc_completed',
  DEPOSIT_BANK_KYC_CANCELLED: 'deposit_bank_kyc_cancelled',
  DEPOSIT_BANK_KYC_ERROR: 'deposit_bank_kyc_error',
  DEPOSIT_BANK_INSTRUCTIONS_VIEWED: 'deposit_bank_instructions_viewed',
  DEPOSIT_BANK_INSTRUCTIONS_COPIED: 'deposit_bank_instructions_copied',
  DEPOSIT_BANK_AMOUNT_ABANDONED: 'deposit_bank_amount_abandoned',
  DEPOSIT_BANK_INSTRUCTIONS_ABANDONED: 'deposit_bank_instructions_abandoned',

  // Deposit Method: Virtual Account (Rain USD bank account)
  VIRTUAL_ACCOUNT_PITCH_VIEWED: 'virtual_account_pitch_viewed',
  VIRTUAL_ACCOUNT_APPLY_PRESSED: 'virtual_account_apply_pressed',
  VIRTUAL_ACCOUNT_REGION_BLOCKED: 'virtual_account_region_blocked',
  VIRTUAL_ACCOUNT_DOCUMENT_COUNTRY_VIEWED: 'virtual_account_document_country_viewed',
  VIRTUAL_ACCOUNT_DOCUMENT_COUNTRY_CONFIRMED: 'virtual_account_document_country_confirmed',
  VIRTUAL_ACCOUNT_RESIDENCE_VIEWED: 'virtual_account_residence_viewed',
  VIRTUAL_ACCOUNT_RESIDENCE_CONFIRMED: 'virtual_account_residence_confirmed',
  VIRTUAL_ACCOUNT_KYC_REQUIRED: 'virtual_account_kyc_required',
  VIRTUAL_ACCOUNT_TOS_VIEWED: 'virtual_account_tos_viewed',
  VIRTUAL_ACCOUNT_TOS_ACCEPTED: 'virtual_account_tos_accepted',
  VIRTUAL_ACCOUNT_CREATED: 'virtual_account_created',
  VIRTUAL_ACCOUNT_CREATION_FAILED: 'virtual_account_creation_failed',
  VIRTUAL_ACCOUNT_DETAILS_VIEWED: 'virtual_account_details_viewed',
  VIRTUAL_ACCOUNT_DETAILS_LOAD_FAILED: 'virtual_account_details_load_failed',
  // A Wirex user whose bank account cannot be opened: carries Wirex's
  // capability status, which is the reason.
  VIRTUAL_ACCOUNT_UNAVAILABLE: 'virtual_account_unavailable',
  VIRTUAL_ACCOUNT_DETAIL_COPIED: 'virtual_account_detail_copied',
  // The one-time Rain setup fee. The drop-off between the sheet and the payment
  // is what tells us whether the fee is the thing stopping people, as distinct
  // from the verification that follows it.
  ONBOARDING_FEE_SHEET_VIEWED: 'onboarding_fee_sheet_viewed',
  ONBOARDING_FEE_PAY_PRESSED: 'onboarding_fee_pay_pressed',
  ONBOARDING_FEE_PAID: 'onboarding_fee_paid',
  ONBOARDING_FEE_DISMISSED: 'onboarding_fee_dismissed',

  // Solid Business pre-order
  BUSINESS_PREORDER_VIEWED: 'business_preorder_viewed',
  BUSINESS_PREORDER_STARTED: 'business_preorder_started',
  BUSINESS_PREORDER_PAY_PRESSED: 'business_preorder_pay_pressed',
  BUSINESS_PREORDER_PAID: 'business_preorder_paid',
  BUSINESS_PREORDER_PAY_FAILED: 'business_preorder_pay_failed',
  BUSINESS_PREORDER_ADD_FUNDS_PRESSED: 'business_preorder_add_funds_pressed',
  BUSINESS_PREORDER_DETAILS_SUBMITTED: 'business_preorder_details_submitted',
  BUSINESS_PREORDER_ENTRY_PRESSED: 'business_preorder_entry_pressed',

  // Deposit Method: Buy Crypto (Onramper widget) — upstream KYC. _VIEWED when
  // the consent step is shown, _ACCEPTED/_DECLINED on the user's answer, and
  // _RESULT with `shared` once the session says whether the share went through.
  ONRAMPER_KYC_SHARE_VIEWED: 'onramper_kyc_share_viewed',
  ONRAMPER_KYC_SHARE_ACCEPTED: 'onramper_kyc_share_accepted',
  ONRAMPER_KYC_SHARE_DECLINED: 'onramper_kyc_share_declined',
  ONRAMPER_KYC_SHARE_RESULT: 'onramper_kyc_share_result',

  // Deposit Method: Buy Crypto (TransFi onramp)
  // Cash-out to bank / mobile money (TransFi offramp), from the Send drawer.
  CASH_OUT_STARTED: 'cash_out_started',
  CASH_OUT_CURRENCY_SELECTED: 'cash_out_currency_selected',
  CASH_OUT_METHOD_SELECTED: 'cash_out_method_selected',
  CASH_OUT_DETAILS_SUBMITTED: 'cash_out_details_submitted',
  CASH_OUT_REVIEW_VIEWED: 'cash_out_review_viewed',
  CASH_OUT_ORDER_CREATED: 'cash_out_order_created',
  CASH_OUT_ORDER_FAILED: 'cash_out_order_failed',
  CASH_OUT_DEPOSIT_SENT: 'cash_out_deposit_sent',
  CASH_OUT_DEPOSIT_FAILED: 'cash_out_deposit_failed',
  CASH_OUT_BRIDGE_SENT: 'cash_out_bridge_sent',
  CASH_OUT_BRIDGE_DELIVERED: 'cash_out_bridge_delivered',
  CASH_OUT_BRIDGE_FAILED: 'cash_out_bridge_failed',
  // Scan to Pay (TransFi QR payouts), from the Send drawer. The backend sends
  // the server-side ones (qr_pay_decode_failed, _quote_failed,
  // _payment_created, _funded, _paid, _refunded, _expired…), so these names
  // stay clear of them and cover only what the server can't see.
  QR_PAY_STARTED: 'qr_pay_started',
  QR_PAY_CODE_SCANNED: 'qr_pay_code_scanned',
  /** A code turned away, on the phone or by decode; `reason` says which. */
  QR_PAY_CODE_REJECTED: 'qr_pay_code_rejected',
  QR_PAY_AMOUNT_SUBMITTED: 'qr_pay_amount_submitted',
  QR_PAY_REVIEW_VIEWED: 'qr_pay_review_viewed',
  QR_PAY_QUOTE_REFRESHED: 'qr_pay_quote_refreshed',
  QR_PAY_INSUFFICIENT_BALANCE: 'qr_pay_insufficient_balance',
  QR_PAY_CONFIRMED: 'qr_pay_confirmed',
  QR_PAY_PAYMENT_REFUSED: 'qr_pay_payment_refused',
  QR_PAY_FUNDING_SENT: 'qr_pay_funding_sent',
  QR_PAY_FUNDING_FAILED: 'qr_pay_funding_failed',
  QR_PAY_FUNDING_REPORT_FAILED: 'qr_pay_funding_report_failed',
  QR_PAY_TAKING_LONGER: 'qr_pay_taking_longer',
  QR_PAY_OUTCOME_VIEWED: 'qr_pay_outcome_viewed',
  BUY_CRYPTO_KYC_CONSENT_VIEWED: 'buy_crypto_kyc_consent_viewed',
  BUY_CRYPTO_KYC_CONSENT_ACCEPTED: 'buy_crypto_kyc_consent_accepted',
  BUY_CRYPTO_KYC_SHARE_RESULT: 'buy_crypto_kyc_share_result',
  BUY_CRYPTO_KYC_SHARE_FAILED: 'buy_crypto_kyc_share_failed',
  BUY_CRYPTO_KYC_PENDING_VIEWED: 'buy_crypto_kyc_pending_viewed',
  BUY_CRYPTO_KYC_REJECTED: 'buy_crypto_kyc_rejected',
  BUY_CRYPTO_KYC_RETRY_PRESSED: 'buy_crypto_kyc_retry_pressed',
  /**
   * Hosted-KYC retry, offered when TransFi couldn't read the documents we
   * shared: _PRESSED when the user asks for it, _PAGE_OPENED when the hosted
   * page is handed to them, _UNAVAILABLE when TransFi refuses a new attempt and
   * _FAILED when the request errors.
   */
  BUY_CRYPTO_KYC_HOSTED_RETRY_PRESSED: 'buy_crypto_kyc_hosted_retry_pressed',
  BUY_CRYPTO_KYC_HOSTED_RETRY_PAGE_OPENED: 'buy_crypto_kyc_hosted_retry_page_opened',
  BUY_CRYPTO_KYC_HOSTED_RETRY_UNAVAILABLE: 'buy_crypto_kyc_hosted_retry_unavailable',
  BUY_CRYPTO_KYC_HOSTED_RETRY_FAILED: 'buy_crypto_kyc_hosted_retry_failed',
  /**
   * KYC upgrade, offered when an order breaches the limits of the user's current
   * TransFi level (the press itself is BUY_CRYPTO_ERROR_ACTION_PRESSED):
   * _PAGE_OPENED when TransFi's page is handed to them, _IN_REVIEW when TransFi
   * is already reviewing a submission, _FAILED when the request errors.
   */
  BUY_CRYPTO_KYC_UPGRADE_PAGE_OPENED: 'buy_crypto_kyc_upgrade_page_opened',
  BUY_CRYPTO_KYC_UPGRADE_IN_REVIEW: 'buy_crypto_kyc_upgrade_in_review',
  BUY_CRYPTO_KYC_UPGRADE_FAILED: 'buy_crypto_kyc_upgrade_failed',
  BUY_CRYPTO_AMOUNT_VIEWED: 'buy_crypto_amount_viewed',
  BUY_CRYPTO_CURRENCY_SELECTED: 'buy_crypto_currency_selected',
  BUY_CRYPTO_PAYMENT_METHOD_SELECTED: 'buy_crypto_payment_method_selected',
  BUY_CRYPTO_ORDER_CREATED: 'buy_crypto_order_created',
  BUY_CRYPTO_ORDER_CREATION_FAILED: 'buy_crypto_order_creation_failed',
  BUY_CRYPTO_PAYMENT_PAGE_OPENED: 'buy_crypto_payment_page_opened',
  BUY_CRYPTO_PAYMENT_PAGE_BLOCKED: 'buy_crypto_payment_page_blocked',
  BUY_CRYPTO_PAYMENT_CONFIRMED_BY_USER: 'buy_crypto_payment_confirmed_by_user',
  BUY_CRYPTO_ORDER_COMPLETED: 'buy_crypto_order_completed',
  BUY_CRYPTO_ORDER_FAILED: 'buy_crypto_order_failed',
  /** The error screen was shown, with the code and action that produced it. */
  BUY_CRYPTO_ERROR_VIEWED: 'buy_crypto_error_viewed',
  /** Which way out of the error screen the user took. */
  BUY_CRYPTO_ERROR_ACTION_PRESSED: 'buy_crypto_error_action_pressed',
  /** The amount was rejected for being outside the payment method's limits. */
  BUY_CRYPTO_AMOUNT_OUT_OF_LIMITS: 'buy_crypto_amount_out_of_limits',
  BUY_CRYPTO_PROFILE_FORM_VIEWED: 'buy_crypto_profile_form_viewed',
  BUY_CRYPTO_PROFILE_FORM_SUBMITTED: 'buy_crypto_profile_form_submitted',
  BUY_CRYPTO_PROFILE_FORM_FAILED: 'buy_crypto_profile_form_failed',

  /**
   * The USD rail chooser was shown. Sits between picking USD on the cash screen
   * and picking a rail, so without it the two look like one step and the
   * drop-off between them is invisible.
   */
  DEPOSIT_USD_METHOD_VIEWED: 'deposit_usd_method_viewed',

  // Deposit Method: Lightning onramp (Flashnet Orchestra)
  ORCHESTRA_AMOUNT_VIEWED: 'orchestra_amount_viewed',
  ORCHESTRA_ORDER_CREATED: 'orchestra_order_created',
  ORCHESTRA_ORDER_CREATION_FAILED: 'orchestra_order_creation_failed',
  /** The invoice + QR step was shown; the order exists but is unpaid. */
  ORCHESTRA_INVOICE_VIEWED: 'orchestra_invoice_viewed',
  ORCHESTRA_INVOICE_COPIED: 'orchestra_invoice_copied',
  ORCHESTRA_CASH_APP_OPENED: 'orchestra_cash_app_opened',
  /**
   * The user said they paid. Only a claim — the order is still tracked from
   * Orchestra — but the gap between this and a detected payment is what tells
   * us the Lightning hand-off is failing.
   */
  ORCHESTRA_PAYMENT_CONFIRMED_BY_USER: 'orchestra_payment_confirmed_by_user',
  ORCHESTRA_ORDER_COMPLETED: 'orchestra_order_completed',
  /** Fired for failed, refunded and expired alike; `status` says which. */
  ORCHESTRA_ORDER_FAILED: 'orchestra_order_failed',
  ORCHESTRA_ERROR_VIEWED: 'orchestra_error_viewed',
  ORCHESTRA_ERROR_ACTION_PRESSED: 'orchestra_error_action_pressed',

  // Deposit Method: Apple Pay / Google Pay top-up through Wirex's hosted checkout.
  // `source` says which row it came from (`deposit` or `card_fund`); never the
  // checkout token.
  /** The row was offered: the backend and the device both said yes. */
  WALLET_TOPUP_ROW_VIEWED: 'wallet_topup_row_viewed',
  /**
   * What the device's wallet check answered on a screen that offers the row, for a
   * user the backend offers it to: `apple_pay`, `google_pay` (and on the web
   * `google_pay_handoff`, `google_pay_needs_card`), and `row_shown`. Once per
   * distinct answer per app session — the one place a hidden row says why.
   */
  WALLET_TOPUP_DEVICE_CHECKED: 'wallet_topup_device_checked',
  /**
   * The device's wallet check had not answered 15 s after the screen opened;
   * `check` is `not_started` (never ran), `checking` (no answer) or `failed`.
   */
  WALLET_TOPUP_DEVICE_CHECK_NO_ANSWER: 'wallet_topup_device_check_no_answer',
  WALLET_TOPUP_AMOUNT_SUBMITTED: 'wallet_topup_amount_submitted',
  /** `during`: `amount` (Continue) or `refresh` (re-arming an expired quote). */
  WALLET_TOPUP_QUOTE_FAILED: 'wallet_topup_quote_failed',
  /** A quote ran out on screen, or was refused at execute, and a fresh one armed the checkout. */
  WALLET_TOPUP_QUOTE_REFRESHED: 'wallet_topup_quote_refreshed',
  /** Wirex's checkout did not load; `kind` says how. */
  WALLET_TOPUP_CHECKOUT_FAILED: 'wallet_topup_checkout_failed',
  WALLET_TOPUP_SHEET_OPENED: 'wallet_topup_sheet_opened',
  WALLET_TOPUP_CANCELLED: 'wallet_topup_cancelled',
  /** The sheet opened but produced nothing; `reason` is Wirex's slug. */
  WALLET_TOPUP_ATTEMPT_FAILED: 'wallet_topup_attempt_failed',
  /** Desktop web: the QR handed the payment to a phone. */
  WALLET_TOPUP_HANDOFF_STARTED: 'wallet_topup_handoff_started',
  /** Android: the checkout opened in a Chrome Custom Tab, where Google Pay can run. */
  WALLET_TOPUP_LAUNCH_OPENED: 'wallet_topup_launch_opened',
  /**
   * Android: the Custom Tab is gone. `via`: `return_link` (Wirex's page sent the
   * user back; `outcome` is what it said) or `closed` (closed without it).
   */
  WALLET_TOPUP_LAUNCH_RETURNED: 'wallet_topup_launch_returned',
  WALLET_TOPUP_EXECUTED: 'wallet_topup_executed',
  /** `reason` is Wirex's slug; `action` is what the app did about it. */
  WALLET_TOPUP_EXECUTE_FAILED: 'wallet_topup_execute_failed',
  WALLET_TOPUP_COMPLETED: 'wallet_topup_completed',
  /** Fired for failed, expired and held-for-review alike; `status` says which. */
  WALLET_TOPUP_FAILED: 'wallet_topup_failed',
  /** A failed top-up's two ways on: the other ways to deposit, or the card again. */
  WALLET_TOPUP_DEPOSIT_ANOTHER_WAY: 'wallet_topup_deposit_another_way',
  WALLET_TOPUP_TRY_AGAIN: 'wallet_topup_try_again',

  // Deposit Bonus Banner Events
  DEPOSIT_BONUS_BANNER_VIEWED: 'deposit_bonus_banner_viewed',
  DEPOSIT_BONUS_BANNER_INFLUENCED: 'deposit_bonus_banner_influenced',

  // User Registration Events
  SIGNUP_STARTED: 'signup_started',
  SIGNUP_COMPLETED: 'signup_completed',
  SIGNUP_FAILED: 'signup_failed',
  LOGGED_IN: 'logged_in',
  LOGIN_FAILED: 'login_failed',
  LOGGED_OUT: 'logged_out',
  WELCOME_USER: 'welcome_user',
  FORGOT_ALL_USERS: 'forgot_all_users',
  DELETE_ACCOUNT: 'delete_account',

  // Email Events
  EMAIL_ENTRY_STARTED: 'email_entry_started',
  EMAIL_SUBMITTED: 'email_submitted',
  EMAIL_OTP_REQUESTED: 'email_otp_requested',
  EMAIL_OTP_VERIFIED: 'email_otp_verified',
  EMAIL_VERIFICATION_FAILED: 'email_verification_failed',
  EMAIL_SKIPPED: 'email_skipped',

  // Username Events
  USERNAME_STEP_VIEWED: 'username_step_viewed',
  USERNAME_SUBMITTED: 'username_submitted',
  USERNAME_UNAVAILABLE: 'username_unavailable',

  // Passkey Events
  PASSKEY_ADDED: 'passkey_added',
  PASSKEY_SKIPPED: 'passkey_skipped',
  PASSKEY_CREATION_FAILED: 'passkey_creation_failed',
  PASSKEY_REMOVED: 'passkey_removed',
  PASSKEY_RENAMED: 'passkey_renamed',
  /** The "open Solid in your browser" screen; `reason` says why the browser was turned away. */
  PASSKEY_NOT_SUPPORTED_VIEWED: 'passkey_not_supported_viewed',
  /** Setup tips under the passkey step, after a failure; `error_kind` says which. */
  PASSKEY_HELP_VIEWED: 'passkey_help_viewed',
  /** `context`: `not_supported` (the screen above) or `passkey_help`. */
  OPEN_IN_BROWSER_LINK_COPIED: 'open_in_browser_link_copied',
  GET_APP_PRESSED: 'get_app_pressed',

  // Quest Wallet Events
  QUEST_WALLET_PAGE_VIEWED: 'quest_wallet_page_viewed',
  QUEST_WALLET_ADDRESS_SUBMITTED: 'quest_wallet_address_submitted',
  QUEST_WALLET_ADDRESS_UPDATED: 'quest_wallet_address_updated',
  QUEST_WALLET_VALIDATION_ERROR: 'quest_wallet_validation_error',
  QUEST_WALLET_UPDATE_SUCCESS: 'quest_wallet_update_success',
  QUEST_WALLET_UPDATE_FAILED: 'quest_wallet_update_failed',

  // Feature Discovery Events
  TOOLTIP_OPENED: 'tooltip_opened',

  // Push notification events. The backend stamps every push with the campaign
  // that sent it (utm_source / utm_medium=push / utm_campaign) and the deep
  // link it points at; the tap handler records the open and writes that
  // campaign into the attribution store, so the deposit and card-payment events
  // that follow in the same session carry it too. Before this, `utm_medium` in
  // Amplitude had sixteen values and `push` was not one of them — no push had
  // ever been credited with a deposit.
  PUSH_NOTIFICATION_OPENED: 'push_notification_opened',

  // Home CTA banner events — the one next-step card under the wallet card,
  // whichever rung of the funnel the user is on (Figma 25141:6965).
  HOME_PROMPT_DISMISSED: 'home_prompt_dismissed',
  HOME_PROMPT_CTA_PRESSED: 'home_prompt_cta_pressed',
  // Home notice for a known incident (outage, delay)
  INCIDENT_NOTICE_OPENED: 'incident_notice_opened',
  INCIDENT_NOTICE_DISMISSED: 'incident_notice_dismissed',
  INCIDENT_NOTICE_CHAT_PRESSED: 'incident_notice_chat_pressed',

  // Card Waitlist Events
  CARD_WAITLIST_STARTED: 'card_waitlist_started',
  CARD_WAITLIST_COMPLETED: 'card_waitlist_completed',

  // Card & KYC Events
  CARD_GET_CARD_PRESSED: 'get_card_pressed',
  CARD_COUNTRY_SELECTED: 'card_country_selected',
  CARD_COUNTRY_AVAILABILITY_CHECKED: 'card_country_availability_checked',
  CARD_COUNTRY_CHANGE_PRESSED: 'card_country_change_pressed',
  CARD_KYC_FLOW_TRIGGERED: 'card_kyc_flow_triggered',
  CARD_KYC_COUNTRY_DETECTION_FAILED: 'card_kyc_country_detection_failed',
  CARD_KYC_COUNTRY_NOT_SUPPORTED: 'card_kyc_country_not_supported',
  CARD_COUNTRY_CHECK_STARTED: 'card_country_check_started',
  CARD_KYC_COUNTRY_SUPPORTED: 'card_kyc_country_supported',
  CARD_COUNTRY_CHECK_FAILED: 'card_country_check_failed',

  // Unsupported-region pop-ups (card / USD virtual account)
  REGION_UNAVAILABLE_SHOWN: 'region_unavailable_shown',
  REGION_UNAVAILABLE_CONTINUE_PRESSED: 'region_unavailable_continue_pressed',
  REGION_UNAVAILABLE_CHANGE_COUNTRY_PRESSED: 'region_unavailable_change_country_pressed',
  CARD_ACTIVATE_PAGE_VIEWED: 'card_activate_page_viewed',
  // Wirex card onboarding (Country → What you'll need → Sumsub → Checking → Approved →
  // Activating → Card is live). One "viewed" per screen, keyed by `step`, so the funnel between
  // opening the identity check and a live card — which no event covered — can be read end to end.
  CARD_ONBOARDING_STEP_VIEWED: 'card_onboarding_step_viewed',
  CARD_ONBOARDING_CTA_PRESSED: 'card_onboarding_cta_pressed',
  // The card currency picked on the Approved screen, and whether it was the suggested one.
  CARD_CURRENCY_SELECTED: 'card_currency_selected',
  // Both activation approvals signed with one passkey prompt, or not — and why.
  CARD_ACTIVATION_SIGNATURES: 'card_activation_signatures',
  CARD_LIVE_POPUP_SHOWN: 'card_live_popup_shown',
  CARD_LIVE_POPUP_ACTION: 'card_live_popup_action',
  // Wirex's KYC questionnaire for existing cardholders: the card-screen notice (`action`: open or
  // dismiss), the screen, and the send (`state`: submitted or processing; failures carry `code`).
  WIREX_QUESTIONNAIRE_NOTICE_SHOWN: 'wirex_questionnaire_notice_shown',
  WIREX_QUESTIONNAIRE_NOTICE_ACTION: 'wirex_questionnaire_notice_action',
  WIREX_QUESTIONNAIRE_VIEWED: 'wirex_questionnaire_viewed',
  WIREX_QUESTIONNAIRE_SUBMITTED: 'wirex_questionnaire_submitted',
  WIREX_QUESTIONNAIRE_SUBMIT_FAILED: 'wirex_questionnaire_submit_failed',
  // Fuse-to-Base migration: the one-time popup, the banner, the token sheet and the move itself.
  // `usd` on each is the movable Fuse balance at that moment.
  FUSE_MIGRATION_POPUP_SHOWN: 'fuse_migration_popup_shown',
  FUSE_MIGRATION_POPUP_ACTION: 'fuse_migration_popup_action',
  FUSE_MIGRATION_SHEET_OPENED: 'fuse_migration_sheet_opened',
  FUSE_MIGRATION_STARTED: 'fuse_migration_started',
  FUSE_MIGRATION_COMPLETED: 'fuse_migration_completed',
  FUSE_MIGRATION_FAILED: 'fuse_migration_failed',
  FUSE_MIGRATION_CANCELLED: 'fuse_migration_cancelled',
  // Pressed from the failure banner on /card/activate. Carries the failure
  // code, so a retry wave after an issuer outage is separable from a user
  // pressing again at a failure that will not clear.
  CARD_ACTIVATION_RETRIED: 'card_activation_retried',
  USER_KYC_INFO_PAGE_VIEWED: 'user_kyc_info_page_viewed',
  USER_KYC_INFO_FORM_STARTED: 'user_kyc_info_form_started',
  KYC_STEP_STARTED: 'kyc_step_started',
  KYC_STEP_COMPLETED: 'kyc_step_completed',

  // KYC Link Events (for debugging KYC flow issues)
  KYC_LINK_PAGE_LOADED: 'kyc_link_page_loaded',
  KYC_LINK_PARSED: 'kyc_link_parsed',
  KYC_LINK_SDK_READY: 'kyc_link_sdk_ready',
  KYC_LINK_COMPLETED: 'kyc_link_completed',
  KYC_LINK_CANCELLED: 'kyc_link_cancelled',
  KYC_LINK_ERROR: 'kyc_link_error',

  // NOTE: no 'started' here — the card/KYC funnel is entered via
  // CARD_GET_CARD_PRESSED / CARD_KYC_FLOW_TRIGGERED above. The backend emits the
  // mid-funnel 'card_kyc_approved' and the terminal events below.
  CARD_ACTIVATION_SUCCEEDED: 'card_activation_succeeded',
  CARD_ACTIVATION_FAILED: 'card_activation_failed',

  // Card details ("Show details"). `method` is `sdk` where Wirex's PCI SDK
  // draws the values (they never reach the app) and `direct` where the app
  // reads them itself (Rain, and Wirex users outside the SDK rollout). Failures
  // are `error_shown` with `error_action: card_reveal`. Never any card value.
  CARD_DETAILS_REVEALED: 'card_details_revealed',
  CARD_DETAILS_COPIED: 'card_details_copied',

  // Card Deposit Events
  CARD_DEPOSIT_STARTED: 'card_deposit_started',
  CARD_DEPOSIT_TRANSACTION_SENT: 'card_deposit_transaction_sent',
  CARD_DEPOSIT_COMPLETED: 'card_deposit_completed',
  CARD_DEPOSIT_FAILED: 'card_deposit_failed',

  // Card Deposit Funnel Events
  // Funnel Entry
  CARD_DEPOSIT_MODAL_OPENED: 'card_deposit_modal_opened',
  CARD_DEPOSIT_MODAL_CLOSED: 'card_deposit_modal_closed',
  CARD_DEPOSIT_OPTION_SELECTED: 'card_deposit_option_selected',

  // Internal Deposit Flow
  CARD_DEPOSIT_INTERNAL_FORM_VIEWED: 'card_deposit_internal_form_viewed',
  CARD_DEPOSIT_SOURCE_SELECTED: 'card_deposit_source_selected',
  CARD_DEPOSIT_AMOUNT_ENTRY_STARTED: 'card_deposit_amount_entry_started',
  CARD_DEPOSIT_MAX_BUTTON_CLICKED: 'card_deposit_max_button_clicked',
  CARD_DEPOSIT_BORROW_SLIDER_CHANGED: 'card_deposit_borrow_slider_changed',
  CARD_DEPOSIT_VALIDATION_ERROR: 'card_deposit_validation_error',
  CARD_DEPOSIT_INTERNAL_SUBMITTED: 'card_deposit_internal_submitted',

  // External Deposit Flow
  CARD_DEPOSIT_EXTERNAL_FORM_VIEWED: 'card_deposit_external_form_viewed',
  CARD_DEPOSIT_EXTERNAL_WALLET_CONNECTED: 'card_deposit_external_wallet_connected',
  CARD_DEPOSIT_EXTERNAL_WALLET_DISCONNECTED: 'card_deposit_external_wallet_disconnected',
  CARD_DEPOSIT_EXTERNAL_SUBMITTED: 'card_deposit_external_submitted',

  // Transaction Status
  CARD_DEPOSIT_TRANSACTION_STATUS_VIEWED: 'card_deposit_transaction_status_viewed',
  CARD_DEPOSIT_TRANSACTION_STATUS_PRESSED: 'card_deposit_transaction_status_pressed',

  // Wirex card spending: `SolidCashModule` registration. Wirex cardholders register
  // their Safe instead of depositing onto the card, so this is the Wirex counterpart
  // of the deposit funnel above — the same step in the journey, a different mechanism.
  //
  // A `card_spend_authorize_*` funnel sat alongside this for the ERC-20 allowance flow
  // that registration replaced. Those events are retired rather than merged into these:
  // blending two mechanisms into one funnel would make the switchover invisible in the
  // historical data.
  CARD_SPEND_REGISTER_PRESSED: 'card_spend_register_pressed',
  CARD_SPEND_REGISTER_COMPLETED: 'card_spend_register_completed',
  CARD_SPEND_REGISTER_FAILED: 'card_spend_register_failed',
  CARD_SPEND_REGISTER_CANCELLED: 'card_spend_register_cancelled',
  // Enabling the Base instance so the card can spend a EURC balance. Its own funnel
  // rather than properties on the register events above, because it is a SECOND
  // enablement on a second chain by users who already finished that one — folding them
  // together would make a completion rate that mixes first-time setup with an upsell.
  CARD_EURO_SPEND_ENABLE_STARTED: 'card_euro_spend_enable_started',
  CARD_EURO_SPEND_ENABLE_COMPLETED: 'card_euro_spend_enable_completed',
  CARD_EURO_SPEND_ENABLE_FAILED: 'card_euro_spend_enable_failed',
  CARD_EURO_SPEND_ENABLE_CANCELLED: 'card_euro_spend_enable_cancelled',
  // Turning on Stocks: the consent that moves a Base card from the capped v2 core to v3.
  // Prompted is the sheet opening on a first stock tap, or as a stock's page opens (source:
  // stock_yield_row | stock_row | see_all | stock_page); blocked carries the reason
  // (credit | pending | paused).
  STOCKS_TURN_ON_PROMPTED: 'stocks_turn_on_prompted',
  STOCKS_TURN_ON_DISMISSED: 'stocks_turn_on_dismissed',
  STOCKS_TURN_ON_BLOCKED: 'stocks_turn_on_blocked',
  STOCKS_TURN_ON_STARTED: 'stocks_turn_on_started',
  STOCKS_TURN_ON_COMPLETED: 'stocks_turn_on_completed',
  STOCKS_TURN_ON_FAILED: 'stocks_turn_on_failed',
  STOCKS_TURN_ON_CANCELLED: 'stocks_turn_on_cancelled',
  // The "Not enough to pay" card on a declined receipt. Viewed carries the fix it led with
  // (turn_on_euro | turn_on_base | swap | add_funds | view_spend_mode) and whether the balance already covers
  // the payment; pressed carries which button was tapped. Together with the decline push's open they make
  // "declined → fixed" a funnel instead of a guess.
  CARD_DECLINE_FIX_VIEWED: 'card_decline_fix_viewed',
  CARD_DECLINE_FIX_PRESSED: 'card_decline_fix_pressed',
  // Rain Real-Time Funding: granting the ERC-20 allowance that lets a card
  // authorization pull from the cardholder's own wallet at swipe time.
  //
  // Its own funnel, separate from the spend-module one above, because it is a
  // different mechanism entirely — an allowance on the cardholder's wallet
  // rather than a module on their Safe — and the drop-off that matters is the
  // one at the terms screen, which has no counterpart there. VIEWED fires when
  // the modal opens, so the terms-to-approve conversion is readable on its own.
  CARD_RTF_APPROVE_VIEWED: 'card_rtf_approve_viewed',
  CARD_RTF_APPROVE_STARTED: 'card_rtf_approve_started',
  CARD_RTF_APPROVE_COMPLETED: 'card_rtf_approve_completed',
  CARD_RTF_APPROVE_FAILED: 'card_rtf_approve_failed',
  CARD_RTF_APPROVE_CANCELLED: 'card_rtf_approve_cancelled',
  // Turning card spending back off: `Safe.disableModule`. Its own events rather than a
  // property on the register ones, because this is the funnel leaving — a user who
  // disables is a different signal from one who never set up.
  CARD_SPEND_DISABLE_PRESSED: 'card_spend_disable_pressed',
  CARD_SPEND_DISABLE_COMPLETED: 'card_spend_disable_completed',
  CARD_SPEND_DISABLE_FAILED: 'card_spend_disable_failed',
  CARD_SPEND_DISABLE_CANCELLED: 'card_spend_disable_cancelled',
  // Changing how the card is funded — cash, credit, or smart. The first change off cash
  // also migrates the Safe from the v1 module to v2, which `migrated` on the completed
  // event distinguishes: a first switch costs a four-call batch and every later one is a
  // single `setMode`, and they are worth telling apart in the funnel.
  CARD_SPEND_MODE_CHANGE_PRESSED: 'card_spend_mode_change_pressed',
  CARD_SPEND_MODE_CHANGE_COMPLETED: 'card_spend_mode_change_completed',
  CARD_SPEND_MODE_CHANGE_FAILED: 'card_spend_mode_change_failed',
  CARD_SPEND_MODE_CHANGE_CANCELLED: 'card_spend_mode_change_cancelled',
  // Repaying a v2 credit position, from the wallet or from escrowed collateral. `source`
  // and `is_full` on the completed event split the two paths and tell a pay-down from a
  // closed loan, which also returns the remaining collateral in the same signature.
  CARD_CREDIT_REPAY_PRESSED: 'card_credit_repay_pressed',
  CARD_CREDIT_REPAY_COMPLETED: 'card_credit_repay_completed',
  CARD_CREDIT_REPAY_FAILED: 'card_credit_repay_failed',
  CARD_CREDIT_REPAY_CANCELLED: 'card_credit_repay_cancelled',
  // Unlocking part of a locked asset while the credit loan stays open: one signature for the
  // repayment it needs plus the request, then a cancel or a finish once the wait is over.
  // `repay_source` is none, wallet or collateral; `asset` is the token being unlocked.
  CARD_CREDIT_UNLOCK_PRESSED: 'card_credit_unlock_pressed',
  CARD_CREDIT_UNLOCK_REQUESTED: 'card_credit_unlock_requested',
  CARD_CREDIT_UNLOCK_FAILED: 'card_credit_unlock_failed',
  CARD_CREDIT_UNLOCK_CANCELLED: 'card_credit_unlock_cancelled',
  CARD_CREDIT_UNLOCK_WITHDRAWN: 'card_credit_unlock_withdrawn',
  CARD_CREDIT_UNLOCK_FINISHED: 'card_credit_unlock_finished',
  // The Credit page and the steps it opens, so the funnel from a risk state to an action shows.
  CARD_CREDIT_DETAILS_VIEWED: 'card_credit_details_viewed',
  CARD_CREDIT_ASSET_OPENED: 'card_credit_asset_opened',
  // Changing the caps on an existing registration. Separate from the register funnel
  // because it is a returning user tuning a live card, not a new one being set up, and
  // the two directions are genuinely different products of the contract: a decrease
  // lands immediately, an increase is only *requested* and matures after
  // `limitRaiseDelay`. `is_increase` on the completed event is what tells those apart.
  CARD_SPEND_LIMIT_UPDATE_PRESSED: 'card_spend_limit_update_pressed',
  CARD_SPEND_LIMIT_UPDATE_COMPLETED: 'card_spend_limit_update_completed',
  CARD_SPEND_LIMIT_UPDATE_FAILED: 'card_spend_limit_update_failed',
  CARD_SPEND_LIMIT_UPDATE_CANCELLED: 'card_spend_limit_update_cancelled',
  // Disarming a requested increase before it matures. Its own events because it is the
  // signal that the delay window did its job — someone saw a raise they did not want.
  CARD_SPEND_PENDING_INCREASE_CANCEL_PRESSED: 'card_spend_pending_increase_cancel_pressed',
  CARD_SPEND_PENDING_INCREASE_CANCEL_COMPLETED: 'card_spend_pending_increase_cancel_completed',
  CARD_SPEND_PENDING_INCREASE_CANCEL_FAILED: 'card_spend_pending_increase_cancel_failed',

  // Fast Withdraw Events
  FAST_WITHDRAW_INITIATED: 'fast_withdraw_initiated',
  FAST_WITHDRAW_TRANSACTION_SENT: 'fast_withdraw_transaction_sent',
  FAST_WITHDRAW_COMPLETED: 'fast_withdraw_completed',
  FAST_WITHDRAW_FAILED: 'fast_withdraw_failed',
  FAST_WITHDRAW_CANCELLED: 'fast_withdraw_cancelled',

  // Global / Error Events
  ERROR_BOUNDARY: 'error_boundary',
  RETRY_ATTEMPTED: 'retry_attempted',
  // Every failure the user is shown (toast, failure sheet, inline), with its Ref.
  ERROR_SHOWN: 'error_shown',
  ERROR_RETRY_PRESSED: 'error_retry_pressed',
  ERROR_SUPPORT_PRESSED: 'error_support_pressed',
  ERROR_REF_COPIED: 'error_ref_copied',
  // Our paymaster refused a transaction on its cost cap and the user was asked
  // to pay the network fee themselves.
  NETWORK_FEE_PAYMENT_PROMPTED: 'network_fee_payment_prompted',
  NETWORK_FEE_PAYMENT_ACCEPTED: 'network_fee_payment_accepted',
  NETWORK_FEE_PAYMENT_DECLINED: 'network_fee_payment_declined',

  // QR Scanner Events
  QR_SCANNER_OPENED: 'qr_scanner_opened',
  QR_SCANNER_CLOSED: 'qr_scanner_closed',
  QR_CODE_SCANNED: 'qr_code_scanned',
  QR_CODE_SCAN_SUCCESS: 'qr_code_scan_success',
  QR_CODE_SCAN_FAILED: 'qr_code_scan_failed',
  QR_SCANNER_FLASH_TOGGLED: 'qr_scanner_flash_toggled',
  QR_SCANNER_PERMISSION_REQUESTED: 'qr_scanner_permission_requested',
  QR_SCANNER_PERMISSION_GRANTED: 'qr_scanner_permission_granted',
  QR_SCANNER_PERMISSION_DENIED: 'qr_scanner_permission_denied',

  // In-App Store Review Events
  STORE_REVIEW_REQUESTED: 'store_review_requested',
  STORE_REVIEW_SKIPPED: 'store_review_skipped',
  STORE_REVIEW_UNAVAILABLE: 'store_review_unavailable',
  STORE_REVIEW_ERROR: 'store_review_error',

  // OTA updates: a newer JS bundle was downloaded and the user was asked to
  // restart into it
  OTA_UPDATE_PROMPT_SHOWN: 'ota_update_prompt_shown',
  OTA_UPDATE_APPLIED: 'ota_update_applied',
  OTA_UPDATE_FAILED: 'ota_update_failed',

  // One per launch: how long until the home screen showed real balances, by phase
  APP_STARTUP_TIMING: 'app_startup_timing',
  // One per return to the app after 30s+ away (fast ones sampled): how long until
  // balances were on screen and refreshed, and what held them up (lib/homeLoadTiming)
  APP_RESUME_TIMING: 'app_resume_timing',
  // A balance query that took 5s+ to settle, by query family (lib/homeLoadTiming)
  SLOW_QUERY: 'slow_query',
  // A wallet balance read that took 8s+, with its chain/pricing breakdown (hooks/useBalances)
  TOKEN_BALANCES_SLOW: 'token_balances_slow',
  // Developer diagnostics, never shown to the user (lib/portfolioHealth): parts of the balance
  // that could not be read (`gaps`), when first seen (`phase: detected`) and when they outlast
  // the quiet retries (`phase: persisting`); and when they clear again.
  PORTFOLIO_INCOMPLETE: 'portfolio_incomplete',
  PORTFOLIO_RECOVERED: 'portfolio_recovered',
  // A pull-to-refresh where some source failed. Not shown to the user: the failed reads keep
  // retrying on their own (hooks/useActivityRefresh).
  ACCOUNT_REFRESH_FAILED: 'account_refresh_failed',

  // Trustpilot Review Collector (web/desktop; the native apps use the OS sheet)
  TRUSTPILOT_WIDGET_SHOWN: 'trustpilot_widget_shown',
  TRUSTPILOT_WIDGET_UNAVAILABLE: 'trustpilot_widget_unavailable',
  TRUSTPILOT_REVIEW_LINK_OPENED: 'trustpilot_review_link_opened',

  // Tier membership (rewards v3): buying a tier by locking FUSE or paying an
  // annual fee. Both routes carry `tier` so they can be compared directly, and
  // the funnel is deliberately split at the signature — a user who dismisses
  // the passkey prompt has made a decision, not hit an error.
  TIER_UPGRADE_OPENED: 'tier_upgrade_opened',
  TIER_UPGRADE_ROUTE_SELECTED: 'tier_upgrade_route_selected',
  TIER_UPGRADE_TIER_SELECTED: 'tier_upgrade_tier_selected',
  TIER_UPGRADE_REVIEWED: 'tier_upgrade_reviewed',
  TIER_LOCK_PRESSED: 'tier_lock_pressed',
  TIER_LOCK_CANCELLED: 'tier_lock_cancelled',
  TIER_LOCK_COMPLETED: 'tier_lock_completed',
  TIER_LOCK_FAILED: 'tier_lock_failed',
  // Sent, but not seen through: the receipt wait gave up (usually the app was
  // backgrounded) or the confirm failed. Not a failure — the lock is finished
  // by the reconciler, which reports what became of it.
  TIER_LOCK_PENDING: 'tier_lock_pending',
  TIER_LOCK_RECONCILED: 'tier_lock_reconciled',
  TIER_SUBSCRIBE_PRESSED: 'tier_subscribe_pressed',
  TIER_SUBSCRIBE_CANCELLED: 'tier_subscribe_cancelled',
  TIER_SUBSCRIBE_COMPLETED: 'tier_subscribe_completed',
  TIER_SUBSCRIBE_FAILED: 'tier_subscribe_failed',
  // An upgrade paid by transfer that was sent, but whose receipt wait gave up
  // (usually the app was backgrounded). Not a failure: the payment has most
  // likely landed, and the next press confirms it rather than paying again.
  TIER_SUBSCRIBE_PENDING: 'tier_subscribe_pending',
  // Paying the annual fee from another chain: the LI.FI swap into USDC on Fuse.
  TIER_FUNDING_SWAP_PRESSED: 'tier_funding_swap_pressed',
  TIER_FUNDING_SWAP_SENT: 'tier_funding_swap_sent',
  TIER_FUNDING_SWAP_FAILED: 'tier_funding_swap_failed',
  TIER_SUBSCRIPTION_CANCEL_COMPLETED: 'tier_subscription_cancel_completed',
  TIER_SUBSCRIPTION_RESUME_COMPLETED: 'tier_subscription_resume_completed',
  TIER_MEMBERSHIP_SHEET_OPENED: 'tier_membership_sheet_opened',
  // The "Hold in Earn" route: a tier for keeping a balance in Earn, with no
  // transaction of its own. Every event carries `route: 'balance'` and `tier`,
  // like TIER_UPGRADE_ROUTE_SELECTED. `surface`/`source` say where it was seen
  // (tier_benefits / earn); the outflow ones carry `flow` (withdraw / send /
  // swap / card_topup) and `kind` (lose / grace / reset).
  TIER_BALANCE_OPTION_VIEWED: 'tier_balance_option_viewed',
  TIER_BALANCE_ADD_TO_EARN_PRESSED: 'tier_balance_add_to_earn_pressed',
  TIER_BALANCE_OUTFLOW_WARNING_SHOWN: 'tier_balance_outflow_warning_shown',
  TIER_BALANCE_OUTFLOW_WARNING_PROCEEDED: 'tier_balance_outflow_warning_proceeded',
  TIER_BALANCE_OUTFLOW_WARNING_CANCELLED: 'tier_balance_outflow_warning_cancelled',

  // Cross-chain send ("Withdraw to another network"): USDC/USDT bridged from
  // Fuse to an exchange or the user's own wallet through the BridgePaymaster.
  CROSS_CHAIN_SEND_DESTINATION_SELECTED: 'cross_chain_send_destination_selected',
  CROSS_CHAIN_SEND_NETWORK_SELECTED: 'cross_chain_send_network_selected',
  CROSS_CHAIN_SEND_QUOTED: 'cross_chain_send_quoted',
  CROSS_CHAIN_SEND_AUTHORISED: 'cross_chain_send_authorised',
  CROSS_CHAIN_SEND_SUBMITTED: 'cross_chain_send_submitted',
  CROSS_CHAIN_SEND_FAILED: 'cross_chain_send_failed',
  CROSS_CHAIN_SEND_STATUS_VIEWED: 'cross_chain_send_status_viewed',

  // Statements
  STATEMENT_DOWNLOAD_TAPPED: 'statement_download_tapped',
  STATEMENT_DOWNLOAD_FAILED: 'statement_download_failed',

  // AI API: Solid keys for AI agents, paid from the Wallet with cashback. The
  // funnel splits at the mandate signature, like tier membership's, because a
  // dismissed passkey prompt is a decision rather than an error.
  // `ai_api_key_created` and `ai_api_key_deleted` are sent by the backend, not
  // from here, so each key counts once.
  AI_API_BENEFIT_PRESSED: 'ai_api_benefit_pressed',
  AI_API_GET_KEY_PRESSED: 'ai_api_get_key_pressed',
  AI_API_MANDATE_CANCELLED: 'ai_api_mandate_cancelled',
  AI_API_MANDATE_SIGNED: 'ai_api_mandate_signed',
  AI_API_KEY_CREATE_FAILED: 'ai_api_key_create_failed',
  AI_API_KEY_COPIED: 'ai_api_key_copied',
  AI_API_FIRST_CALL_COPIED: 'ai_api_first_call_copied',
  AI_API_SETUP_SNIPPET_COPIED: 'ai_api_setup_snippet_copied',
  AI_API_KEY_LIMIT_CHANGED: 'ai_api_key_limit_changed',
  AI_API_KEY_RENAMED: 'ai_api_key_renamed',
  AI_API_ADD_FUNDS_PRESSED: 'ai_api_add_funds_pressed',
  // The workspace behind the key (/ai-api-3). Its funnel is in docs/ai-api-page.md.
  AI_KEY_TOP_UP_PRESSED: 'ai_key_top_up_pressed',
  AI_KEY_EXTRA_CREATED: 'ai_key_extra_created',
  AI_KEY_EXTRA_DELETED: 'ai_key_extra_deleted',
  AI_KEY_GUIDE_OPENED: 'ai_key_guide_opened',
  AI_KEY_CHAT_SENT: 'ai_key_chat_sent',
  AI_KEY_CHAT_NEEDS_BALANCE: 'ai_key_chat_needs_balance',
  AI_KEY_CHECKOUT_OPENED: 'ai_key_checkout_opened',
  AI_KEY_CHECKOUT_CANCELLED: 'ai_key_checkout_cancelled',
  AI_KEY_READY: 'ai_key_ready',
  AI_KEY_LOGIN_LINK_SENT: 'ai_key_login_link_sent',
  AI_KEY_LOGIN_LINK_EXPIRED: 'ai_key_login_link_expired',
  AI_KEY_LOGGED_IN: 'ai_key_logged_in',
  AI_KEY_LOGGED_OUT: 'ai_key_logged_out',
  AI_KEY_ADDED_TO_ACCOUNT: 'ai_key_added_to_account',
  AI_KEY_PAY_METHOD_PICKED: 'ai_key_pay_method_picked',
  AI_KEY_CRYPTO_ADDRESS_SHOWN: 'ai_key_crypto_address_shown',
  AI_KEY_CRYPTO_SENT: 'ai_key_crypto_sent',
  AI_KEY_LINK_REQUESTED: 'ai_key_link_requested',
  AI_KEY_REPLACED: 'ai_key_replaced',
  // Setting up an agent: the /ai3 card's prompt (`agent`, `kind`), then the
  // sign-in it starts, approved or denied at /ai-api-3/connect (`agent`,
  // `limited`), or a ChatGPT / Claude connector at /ai-api-3/authorize (`app`,
  // `allowed`, `limited`). The backend counts keys claimed and connections.
  AI_KEY_AGENT_PROMPT_COPIED: 'ai_key_agent_prompt_copied',
  AI_KEY_AGENT_APPROVED: 'ai_key_agent_approved',
  AI_KEY_AGENT_DENIED: 'ai_key_agent_denied',
  AI_KEY_CONNECTOR_DECIDED: 'ai_key_connector_decided',

  // Cashback asset (T-505): the asset cashback and referral rewards are paid
  // in, picked from the Rewards tab or Settings. `asset` / `from` are the
  // asset keys; `entry_pressed` carries `entry`: `rewards_card` or `settings`.
  CASHBACK_ASSET_ENTRY_PRESSED: 'cashback_asset_entry_pressed',
  CASHBACK_ASSET_SCREEN_VIEWED: 'cashback_asset_screen_viewed',
  CASHBACK_ASSET_CHANGE_COMPLETED: 'cashback_asset_change_completed',
  CASHBACK_ASSET_CHANGE_FAILED: 'cashback_asset_change_failed',
  // T-506. A first pick (the user had never picked) is `picked`; any later one
  // is `change_completed`. `source` is `settings` or `onboarding`.
  CASHBACK_ASSET_PICKED: 'cashback_asset_picked',
  CASHBACK_ASSET_REWARDS_VIEWED: 'cashback_asset_rewards_viewed',
  CASHBACK_ASSET_PENDING_INFO_OPENED: 'cashback_asset_pending_info_opened',
  CASHBACK_ASSET_HISTORY_VIEWED: 'cashback_asset_history_viewed',
  // `scope` is `all` or `asset`; `assets` the keys claimed; `usd` the total.
  CASHBACK_ASSET_CLAIM_STARTED: 'cashback_asset_claim_started',
  CASHBACK_ASSET_CLAIM_COMPLETED: 'cashback_asset_claim_completed',
  CASHBACK_ASSET_CLAIM_FAILED: 'cashback_asset_claim_failed',

  // Referral program v4: invite bonuses paid as card credit, plus a share of what
  // friends spend. The referrer's side first, then card credit itself, then the
  // invited friend's side — the invite page and the code reaching signup, by
  // whichever route it came (`source`: link / install_referrer / clipboard / manual).
  REFERRAL_SCREEN_VIEWED: 'referral_screen_viewed',
  REFERRAL_LINK_COPIED: 'referral_link_copied',
  REFERRAL_LINK_SHARED: 'referral_link_shared',
  REFERRAL_QR_SHOWN: 'referral_qr_shown',
  REFERRAL_REWARD_SHEET_OPENED: 'referral_reward_sheet_opened',
  REFERRAL_INVITES_VIEWED: 'referral_invites_viewed',
  REFERRAL_FRIEND_VIEWED: 'referral_friend_viewed',
  CARD_CREDIT_PILL_TAPPED: 'card_credit_pill_tapped',
  CARD_CREDIT_SHEET_VIEWED: 'card_credit_sheet_viewed',
  INVITE_SCREEN_VIEWED: 'invite_screen_viewed',
  INVITE_CODE_APPLIED: 'invite_code_applied',
  INVITE_CODE_INVALID: 'invite_code_invalid',

  // What's New, for both formats (the step carousel and the single image or
  // video). `format` tells them apart; video events carry `watched_seconds`.
  WHATS_NEW_VIEWED: 'whats_new_viewed',
  WHATS_NEW_CLICKED: 'whats_new_clicked',
  WHATS_NEW_DISMISSED: 'whats_new_dismissed',
  WHATS_NEW_SOUND_ON: 'whats_new_sound_on',

  // Christmas gift links. The link's secret is never a property.
  GIFT_BANNER_TAPPED: 'gift_banner_tapped',
  GIFT_BANNER_DISMISSED: 'gift_banner_dismissed',
  GIFT_TILE_TAPPED: 'gift_tile_tapped',
  GIFT_SCREEN_VIEWED: 'gift_screen_viewed',
  GIFT_CREATED: 'gift_created',
  GIFT_CREATE_FAILED: 'gift_create_failed',
  GIFT_LINK_SHARED: 'gift_link_shared',
  GIFT_PAGE_VIEWED: 'gift_page_viewed',
  GIFT_OPENED: 'gift_opened',
  GIFT_CLAIMED: 'gift_claimed',
  GIFT_CLAIM_FAILED: 'gift_claim_failed',
  GIFT_TAKEN_BACK: 'gift_taken_back',

  // "Follow us" in Settings (`network`: x / telegram)
  SOCIAL_LINK_OPENED: 'social_link_opened',
} as const;

export type TrackingEvent = (typeof TRACKING_EVENTS)[keyof typeof TRACKING_EVENTS];
