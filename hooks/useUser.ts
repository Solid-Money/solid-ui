import { useCallback, useEffect } from 'react';
import { Platform } from 'react-native';
import { useRouter } from 'expo-router';
import * as Sentry from '@sentry/react-native';
import { useQueryClient } from '@tanstack/react-query';
import { StamperType, useTurnkey } from '@turnkey/react-native-wallet-kit';
import { createAccount } from '@turnkey/viem';
import { createSmartAccountClient, SmartAccountClient } from 'permissionless';
import { toSafeSmartAccount } from 'permissionless/accounts';
import { Chain, hashTypedData, Hex, http } from 'viem';
import { entryPoint07Address } from 'viem/account-abstraction';
import { mainnet } from 'viem/chains';
import { useShallow } from 'zustand/react/shallow';

import { isUnlinkedPasskeyError, loginErrorMessage } from '@/constants/errors';
import { path } from '@/constants/path';
import { TRACKING_EVENTS } from '@/constants/tracking-events';
import { getAmplitudeDeviceId, track, trackIdentity } from '@/lib/analytics';
import {
  deleteAccount,
  login,
  logout as apiLogout,
  removePushToken,
  updateSafeAddress,
  updateUserCredentialId,
} from '@/lib/api';
import { getAttributionChannel } from '@/lib/attribution';
import {
  EXPO_PUBLIC_PIMLICO_SPONSORSHIP_POLICY_ID,
  EXPO_PUBLIC_TURNKEY_ORGANIZATION_ID,
  USER,
} from '@/lib/config';
import { showAccountSuspendedToast } from '@/lib/errors/accountSuspendedToast';
import { useIntercom } from '@/lib/intercom';
import {
  createPasskeySignatureBatch,
  PasskeyBatchParticipant,
  PasskeySignatureBatch,
  serializeTurnkeySignature,
} from '@/lib/passkeySignatureBatch';
import { pimlicoClient } from '@/lib/pimlico';
import { resetPostHog } from '@/lib/posthog';
import { Status, User } from '@/lib/types';
import {
  getNonce,
  isPasskeyPromptError,
  mergeCredentialIds,
  parseStampHeaderValueCredentialId,
  setGlobalLogoutHandler,
  setGlobalSuspendedHandler,
  setIsLoggingOut,
  withRefreshToken,
} from '@/lib/utils';
import { getPasskeyErrorDetails } from '@/lib/utils/passkeyErrors';
import { linkSafeAddress } from '@/lib/utils/safeAddressSync';
import { isNetworkError } from '@/lib/utils/userFacingError';
import { publicClient } from '@/lib/wagmi';
import { useActivityStore } from '@/store/useActivityStore';
import { useAttributionStore } from '@/store/useAttributionStore';
import { useBalanceStore } from '@/store/useBalanceStore';
import { useKycStore } from '@/store/useKycStore';
import { usePointsStore } from '@/store/usePointsStore';
import { useStoreReviewStore } from '@/store/useStoreReviewStore';
import { useUserStore } from '@/store/useUserStore';

import { fetchIsDeposited } from './useAnalytics';

export interface SafeAAOptions {
  /**
   * A place in a signature batch: the Safe owner's signature joins the batch's other hashes and
   * is approved in the same passkey prompt. See `createSignatureBatch`.
   */
  signer?: PasskeyBatchParticipant;
}

/**
 * A signing prompt that fails may be pinned to credentials this device does not hold — the state a
 * passkey recovery leaves behind on a client that has not logged in since. Dropping the filter
 * costs nothing (the authenticator still only offers passkeys for this relying party, and the next
 * login re-pins from the credential that signs), and turns a dead end into a prompt that works on
 * the retry.
 */
const unpinOnPasskeyFailure = <T extends (...args: any[]) => Promise<any>>(sign: T): T =>
  (async (...args: any[]) => {
    try {
      return await sign(...args);
    } catch (error) {
      const pinnedUserId = useUserStore.getState().users.find(u => u.selected)?.userId;
      if (pinnedUserId && isPasskeyPromptError(error)) {
        useUserStore.getState().clearUserCredentialId(pinnedUserId);
      }
      throw error;
    }
  }) as unknown as T;

interface UseUserReturn {
  user: User | undefined;
  handleLogin: () => Promise<void>;
  handleDummyLogin: () => Promise<void>;
  handleSelectUserById: (userId: string) => Promise<void>;
  handleLogout: () => void;
  handleRemoveUsers: () => void;
  handleDeleteAccount: () => Promise<void>;
  safeAA: (
    chain: Chain,
    subOrganization: string,
    signWith: string,
    options?: SafeAAOptions,
  ) => Promise<SmartAccountClient>;
  createSignatureBatch: () => PasskeySignatureBatch;
  checkBalance: (user: User) => Promise<boolean>;
}

const useUser = (): UseUserReturn => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const intercom = useIntercom();
  const { httpClient, createHttpClient } = useTurnkey();

  const {
    user,
    users,
    storeUser,
    updateUser,
    selectUserById,
    unselectUser,
    removeUsers,
    setLoginInfo,
    markSafeAddressSynced,
  } = useUserStore(
    useShallow(state => ({
      users: state.users,
      storeUser: state.storeUser,
      updateUser: state.updateUser,
      selectUserById: state.selectUserById,
      unselectUser: state.unselectUser,
      removeUsers: state.removeUsers,
      setSignupInfo: state.setSignupInfo,
      setLoginInfo: state.setLoginInfo,
      setSignupUser: state.setSignupUser,
      markSafeAddressSynced: state.markSafeAddressSynced,
      user: state.users.find((u: User) => u.selected),
    })),
  );

  const clearKycLinkId = useKycStore(state => state.clearKycLinkId);
  const removeEvents = useActivityStore(state => state.removeEvents);
  const clearBalance = useBalanceStore(state => state.clearBalance);

  const safeAA = useCallback(
    async (chain: Chain, subOrganization: string, signWith: string, options?: SafeAAOptions) => {
      // Create a passkey-specific HTTP client that always requires passkey signing
      // This ensures every transaction requires explicit user confirmation via passkey
      const passkeyClient = createHttpClient({
        defaultStamperType: StamperType.Passkey,
      });

      const turnkeyAccount = await createAccount({
        client: passkeyClient,
        organizationId: subOrganization,
        signWith: signWith,
      });

      // A Safe owner signature is a raw hash signature. In a signature batch the hash joins the
      // others and is signed with them in one passkey prompt; otherwise it is its own prompt.
      if (turnkeyAccount.sign && options?.signer) {
        const { signer } = options;
        turnkeyAccount.sign = async ({ hash }) => signer.sign(hash);
      }

      // WORKAROUND: Fix @turnkey/viem signTypedData bug
      // The SDK's signTypedData sends the hash to Turnkey with PAYLOAD_ENCODING_EIP712,
      // but Turnkey expects JSON typed data. This causes Turnkey to sign wrong data.
      // Fix: Compute hash locally, use the account's `sign` method for raw hash signing.
      // TODO: Remove this workaround when @turnkey/viem fixes the bug
      if (turnkeyAccount.sign) {
        const originalSign = turnkeyAccount.sign.bind(turnkeyAccount);
        turnkeyAccount.signTypedData = async (typedData: any) => {
          const hash = hashTypedData(typedData);
          return originalSign({ hash });
        };
      }

      // Every entry point the Safe owner can be asked to sign through. Applied
      // after the signTypedData workaround above so the guard wraps the
      // replacement, not the SDK's broken original.
      if (turnkeyAccount.sign) {
        turnkeyAccount.sign = unpinOnPasskeyFailure(turnkeyAccount.sign.bind(turnkeyAccount));
      }
      turnkeyAccount.signMessage = unpinOnPasskeyFailure(
        turnkeyAccount.signMessage.bind(turnkeyAccount),
      );
      turnkeyAccount.signTypedData = unpinOnPasskeyFailure(
        turnkeyAccount.signTypedData.bind(turnkeyAccount),
      );
      turnkeyAccount.signTransaction = unpinOnPasskeyFailure(
        turnkeyAccount.signTransaction.bind(turnkeyAccount),
      );

      // Create a wallet client from the turnkeyAccount
      // const smartAccountOwner = createWalletClient({
      //   account: turnkeyAccount,
      //   transport: http(rpcUrls[chain.id]),
      //   chain: chain,
      // });

      const safeAccount = await toSafeSmartAccount({
        saltNonce: await getNonce({
          appId: 'solid',
        }),
        client: publicClient(chain.id),
        owners: [turnkeyAccount],
        version: '1.4.1',
        entryPoint: {
          address: entryPoint07Address,
          version: '0.7',
        },
      });

      const bundlerClient = pimlicoClient(chain.id);

      return createSmartAccountClient({
        account: safeAccount,
        chain: chain,
        paymaster: bundlerClient,
        paymasterContext: EXPO_PUBLIC_PIMLICO_SPONSORSHIP_POLICY_ID
          ? { sponsorshipPolicyId: EXPO_PUBLIC_PIMLICO_SPONSORSHIP_POLICY_ID }
          : undefined,
        userOperation: {
          estimateFeesPerGas: async () => {
            try {
              const gasPrice = await bundlerClient.getUserOperationGasPrice();
              return gasPrice.fast;
            } catch (error) {
              console.error('Failed to get gas price:', error);
              Sentry.captureException(error, {
                tags: {
                  type: 'gas_price_estimation_error',
                  chainId: chain.id,
                },
                user: {
                  id: user?.userId,
                  address: user?.safeAddress,
                },
              });
              throw error;
            }
          },
        },
        bundlerTransport: http(USER.pimlicoUrl(chain.id)),
      });
    },
    [createHttpClient, user?.userId, user?.safeAddress],
  );

  /**
   * A batch the next few Safe signatures can share, so they cost one passkey prompt.
   *
   * Each signer takes a `participant()` and passes it to {@link safeAA}; their hashes are signed
   * together by one Turnkey `signRawPayloads` request, stamped by the passkey like any other.
   * Nothing is delegated and no session key is minted: the passkey approves exactly these hashes.
   */
  const createSignatureBatch = useCallback((): PasskeySignatureBatch => {
    const subOrganization = user?.suborgId;
    const signWith = user?.signWith;
    if (!subOrganization || !signWith) {
      throw new Error('Your wallet is still setting up. Please try again shortly.');
    }

    return createPasskeySignatureBatch({
      signAll: unpinOnPasskeyFailure(async (hashes: Hex[]) => {
        const passkeyClient = createHttpClient({ defaultStamperType: StamperType.Passkey });
        const { signatures } = await passkeyClient.signRawPayloads({
          organizationId: subOrganization,
          signWith,
          payloads: hashes,
          encoding: 'PAYLOAD_ENCODING_HEXADECIMAL',
          hashFunction: 'HASH_FUNCTION_NO_OP',
        });
        return (signatures ?? []).map(serializeTurnkeySignature);
      }),
    });
  }, [createHttpClient, user?.suborgId, user?.signWith]);

  const checkBalance = useCallback(
    async (user: User): Promise<boolean> => {
      try {
        const depositCount = await fetchIsDeposited(queryClient, user.safeAddress);
        const isDeposited = depositCount > 0;
        if (isDeposited) {
          // Onto the stored row, not `user`: a session refresh since the caller
          // took its copy rotates the tokens in the store, and writing the copy
          // back would restore the retired refresh token, which the next
          // refresh then presents and the server answers by revoking the
          // session.
          const stored = useUserStore.getState().users.find(u => u.userId === user.userId);
          updateUser({
            ...(stored ?? user),
            isDeposited: true,
          });
        }
        return isDeposited;
      } catch (error) {
        console.error('Error fetching tokens:', error);
        Sentry.captureException(new Error('Error fetching tokens'), {
          tags: {
            type: 'token_fetch_error',
          },
          extra: {
            error,
          },
          user: {
            id: user?.userId,
            address: user?.safeAddress,
          },
        });
        return false;
      }
    },
    [queryClient, updateUser],
  );

  const handleLogin = useCallback(async () => {
    // Reset logout flag so future session expiries show the toast
    setIsLoggingOut(false);
    // Start every new session from a clean query cache so this login can never
    // read data cached under user-agnostic keys (e.g. Rewards) by a prior one.
    queryClient.clear();
    usePointsStore.getState().reset();
    useStoreReviewStore.getState().reset();

    // Get attribution context for login tracking
    const attributionStore = useAttributionStore.getState();
    const attributionData = attributionStore.getAttributionForEvent();
    const deviceId = getAmplitudeDeviceId();

    try {
      setLoginInfo({ status: Status.PENDING });

      // Ensure httpClient is initialized
      if (!httpClient) {
        console.error('[handleLogin] Turnkey client not initialized');
        throw new Error('Turnkey client is not initialized. Please wait and try again.');
      }

      // Get a signed whoami request to identify the user's sub-organization
      // Uses passkey stamping - prompts user for passkey confirmation
      const stamp = await httpClient.stampGetWhoami(
        { organizationId: EXPO_PUBLIC_TURNKEY_ORGANIZATION_ID },
        StamperType.Passkey,
      );

      // The credential the authenticator actually used. This is the only
      // trustworthy source for the user's live credentialId: after a passkey
      // recovery the account row still points at the passkey the user lost,
      // and that stored value is what pins `allowCredentials` for every
      // in-app passkey prompt.
      const stampedCredentialId = stamp?.stamp?.stampHeaderValue
        ? parseStampHeaderValueCredentialId(stamp.stamp.stampHeaderValue)
        : undefined;

      // Step 3: Authenticate with our backend using the signed request
      const user = await login(stamp);

      const smartAccountClient = await safeAA(mainnet, user.subOrganizationId, user.walletAddress);

      const selectedUser: User = {
        safeAddress: smartAccountClient.account.address,
        walletAddress: user.walletAddress,
        username: user.username,
        userId: user._id,
        createdAt: user.createdAt,
        signWith: user.walletAddress,
        suborgId: user.subOrganizationId,
        selected: true,
        tokens: user.tokens || null,
        email: user.email,
        referralCode: user.referralCode,
        turnkeyUserId: user.turnkeyUserId,
        credentialId: stampedCredentialId ?? user.credentialId,
        // The backend heals this list from Turnkey, so it is the better source;
        // union with the stamp so an older backend still yields a usable pin.
        credentialIds: mergeCredentialIds(
          user.credentialIds,
          user.credentialId,
          stampedCredentialId,
        ),
        hasPasskey: user.hasPasskey ?? true,
      };
      storeUser(selectedUser);

      // An account whose signup failed after the server created it (the Safe
      // address is worked out on the device, over our RPC) reaches login without
      // one. Linked after `storeUser`: on native the request's JWT is read from
      // the selected user in the store. Before it, there was none, so the link
      // was refused with a 401. Or there was another account's, whose "already
      // set" then marked this account synced with nothing saved for it.
      //
      // No retries here so login isn't held up; usePostSignupInit retries an
      // unsynced Safe on a later launch. So a refresh that fails here must not
      // end the session this login has just opened.
      if (!user.safeAddress) {
        try {
          await linkSafeAddress(selectedUser.safeAddress, {
            retryDelaysMs: [],
            link: address =>
              withRefreshToken(() => updateSafeAddress(address), { onError: () => {} }),
          });
          markSafeAddressSynced(user._id);
        } catch (error) {
          Sentry.captureException(error, {
            tags: {
              type: 'safe_address_update_error',
            },
            user: {
              id: user._id,
              address: selectedUser.safeAddress,
            },
          });
        }
      }

      // Persist the recovered credential server-side. Fired after `storeUser`
      // because on native the request's JWT is read from the selected user in
      // the store. The backend heals this on login too; this keeps older
      // backends in sync and is best-effort either way.
      if (stampedCredentialId && user.credentialId !== stampedCredentialId) {
        withRefreshToken(() => updateUserCredentialId(stampedCredentialId)).catch(error => {
          console.warn('[useUser] failed to persist recovered credentialId', error);
          Sentry.captureException(error, {
            tags: { type: 'credential_id_sync_error' },
          });
        });
      }

      await checkBalance(selectedUser);

      // Identify user in analytics with full attribution context
      trackIdentity(user.userId, {
        username: user.username,
        safe_address: smartAccountClient.account.address,
        email: user.email,
        has_referral_code: !!user.referralCode,
        login_method: 'passkey',
        platform: Platform.OS,
        device_id: deviceId,
        ...attributionData,
        attribution_channel: getAttributionChannel(attributionData),
      });

      // Fetch points after successful login
      try {
        const { fetchPoints } = usePointsStore.getState();
        await fetchPoints();
      } catch (error) {
        console.warn('Failed to fetch points:', error);
        Sentry.captureException(new Error('Error fetching points'), {
          extra: {
            error,
          },
        });
        // Don't fail login if points fetch fails
      }

      setLoginInfo({ status: Status.SUCCESS });
      track(TRACKING_EVENTS.LOGGED_IN, {
        user_id: user.userId,
        username: user.username,
        safe_address: smartAccountClient.account.address,
        has_email: !!user.email,
        is_deposited: !!user.isDeposited,
        device_id: deviceId,
        ...attributionData,
        attribution_channel: getAttributionChannel(attributionData),
      });

      // Update user properties on login with attribution
      trackIdentity(user.userId, {
        username: user.username,
        safe_address: smartAccountClient.account.address,
        has_email: !!user.email,
        is_deposited: !!user.isDeposited,
        last_login_date: new Date().toISOString(),
        platform: Platform.OS,
        device_id: deviceId,
        ...attributionData,
        attribution_channel: getAttributionChannel(attributionData),
      });

      const { redirectFrom, setRedirectFrom } = useUserStore.getState();
      if (redirectFrom) {
        setRedirectFrom(null);
        router.replace(redirectFrom as any);
      } else {
        router.replace(path.HOME);
      }
    } catch (error: any) {
      const errorMessage = loginErrorMessage(error);

      // Only a NotAllowedError on web used to be told apart from a real
      // failure: on the app a dismissed prompt is react-native-passkey's
      // `{ error: 'UserCancelled' }`, which was filed as an error. Report each
      // at its level, and grouped by why, so cancels stay out of real failures.
      const passkeyError = getPasskeyErrorDetails(error);
      const reason = isUnlinkedPasskeyError(error)
        ? 'unlinked_passkey'
        : isNetworkError(error)
          ? 'network'
          : passkeyError.kind;
      Sentry.captureException(new Error('Error logging in'), {
        // A passkey without an account and a dropped connection are handled
        // on screen and are not the app's to fix.
        level:
          reason === 'unlinked_passkey' || reason === 'network' ? 'warning' : passkeyError.severity,
        fingerprint: ['{{ default }}', reason],
        tags: { login_error_reason: reason },
        extra: {
          error,
          errorMessage,
        },
      });

      track(TRACKING_EVENTS.LOGIN_FAILED, {
        username: user?.username,
        error: error.message,
        // The message alone cannot separate "the prompt was cancelled" from
        // "this passkey reaches no account", and the two need very different
        // answers. Older backends send no code, hence the explicit fallback.
        error_code: error?.code ?? (isUnlinkedPasskeyError(error) ? 'HTTP_404' : undefined),
        device_id: deviceId,
        ...attributionData,
        attribution_channel: getAttributionChannel(attributionData),
      });

      console.error(error);
      setLoginInfo({ status: Status.ERROR, message: errorMessage });

      // Reset to IDLE after showing error for 3 seconds
      setTimeout(() => {
        setLoginInfo({ status: Status.IDLE, message: '' });
      }, 3000);

      // Re-throw so callers can handle (e.g., redirect to signup)
      throw error;
    }
  }, [
    checkBalance,
    setLoginInfo,
    storeUser,
    router,
    safeAA,
    markSafeAddressSynced,
    httpClient,
    user?.username,
    queryClient,
  ]);

  const handleDummyLogin = useCallback(async () => {
    if (!__DEV__) return;
    try {
      await storeUser({
        username: 'dummy',
        signWith: 'dummy',
        suborgId: 'dummy',
        userId: 'dummy',
        safeAddress: '0x0000000000000000000000000000000000000000',
        hasPasskey: true,
        selected: true,
        email: 'dummy@dummy.com',
      });
      router.replace(path.HOME);
    } catch (error) {
      Sentry.captureException(error, {
        tags: {
          type: 'dummy_login_error',
        },
        level: 'warning',
      });
    }
  }, [router, storeUser]);

  const handleLogout = useCallback(() => {
    // Suppress session-expired toast during intentional logout
    setIsLoggingOut(true);

    track(TRACKING_EVENTS.LOGGED_OUT, {
      user_id: user?.userId,
      username: user?.username,
    });

    // Invalidate refresh tokens server-side (fire-and-forget)
    apiLogout().catch(() => {});

    // Clean up FCM push token
    if (Platform.OS !== 'web') {
      (async () => {
        const { default: messaging } = await import('@react-native-firebase/messaging');
        try {
          const fcmToken = await messaging().getToken();
          await removePushToken(fcmToken).catch(() => {});
        } finally {
          // Always delete local FCM token regardless of backend response
          await messaging()
            .deleteToken()
            .catch(() => {});
        }
      })();
    }

    clearBalance();
    // Clear tokens for the selected user before unselecting
    if (user) {
      updateUser({ ...user, tokens: undefined, selected: false });
    }
    unselectUser();
    resetPostHog();
    clearKycLinkId(); // Clear KYC data on logout
    // Purge every cached query so the next account can't read this session's
    // data. Rewards (and a few other endpoints) are cached under user-agnostic
    // keys, so without this the previous wallet's details would be served to
    // the next wallet on web until gcTime expires or the page is hard-refreshed.
    queryClient.clear();
    // Points live in a persisted zustand store, outside the query cache.
    usePointsStore.getState().reset();
    useStoreReviewStore.getState().reset();
    intercom?.shutdown();
    intercom?.boot();
    const hasPasskeyUsers = users.some(existingUser => existingUser.hasPasskey !== false);

    // Go to onboarding on native, welcome on web
    if (Platform.OS === 'web' && hasPasskeyUsers) {
      router.replace(path.WELCOME);
    } else {
      router.replace(path.ONBOARDING);
    }
  }, [
    clearBalance,
    users,
    unselectUser,
    updateUser,
    clearKycLinkId,
    router,
    user,
    intercom,
    queryClient,
  ]);

  // Authenticate the user identified by `userId` via passkey.
  //
  // Callers (the welcome page) must pre-select the user in the store before
  // invoking this — TurnkeyProvider reads the selected user's credentialId
  // and uses it as the passkey stamper's `allowCredentials`, so the user must
  // already be selected by the time the SDK builds its client.
  //
  // Errors (including auth failures) are re-thrown so the caller can revert
  // the pre-selection and surface the failure in the UI.
  const handleSelectUserById = useCallback(
    async (userId: string) => {
      clearKycLinkId();
      // Switching accounts: drop any queries cached by a previously active
      // session before authenticating, so the incoming user never sees stale
      // data cached under user-agnostic keys (e.g. Rewards), and reset the
      // persisted points store which would otherwise carry the previous
      // user's totals (and skip refetching for 5 minutes).
      queryClient.clear();
      usePointsStore.getState().reset();
      useStoreReviewStore.getState().reset();

      // Find the selected user
      const selectedUser = users.find(u => u.userId === userId);
      if (selectedUser) {
        // Re-identify with the selected user
        trackIdentity(selectedUser.userId, {
          username: selectedUser.username,
          safe_address: selectedUser.safeAddress,
          email: selectedUser.email,
          platform: Platform.OS,
        });
      }

      track(TRACKING_EVENTS.WELCOME_USER, {
        user_id: userId,
        username: selectedUser?.username,
        email: selectedUser?.email,
      });

      if (selectedUser?.hasPasskey === false) {
        router.replace(path.ONBOARDING);
        return;
      }

      if (!httpClient) {
        throw new Error('Turnkey client is not initialized. Please wait and try again.');
      }

      const result = await httpClient.stampGetWhoami(
        { organizationId: EXPO_PUBLIC_TURNKEY_ORGANIZATION_ID },
        StamperType.Passkey,
      );

      // The credential the authenticator actually used. After a passkey
      // recovery this differs from the one stored on the user row, and the
      // stored value is what pins `allowCredentials` for every subsequent
      // in-app passkey prompt — so carrying the old one forward here lets the
      // user log in and then fail on the next action that needs a passkey.
      const stampedCredentialId = result?.stamp?.stampHeaderValue
        ? parseStampHeaderValueCredentialId(result.stamp.stampHeaderValue)
        : undefined;

      const authedUser = await login(result);

      // Update the stored user with fresh tokens and keep them selected
      if (selectedUser && authedUser) {
        storeUser({
          ...selectedUser,
          selected: true,
          createdAt: authedUser.createdAt ?? selectedUser.createdAt,
          tokens: authedUser.tokens || undefined,
          credentialId: stampedCredentialId ?? authedUser.credentialId ?? selectedUser.credentialId,
          // Prefer the backend's list (healed from Turnkey) over the local one,
          // which is exactly what goes stale when a passkey is recovered.
          credentialIds: mergeCredentialIds(
            authedUser.credentialIds ?? selectedUser.credentialIds,
            authedUser.credentialId ?? selectedUser.credentialId,
            stampedCredentialId,
          ),
        });
      } else {
        selectUserById(authedUser?._id ?? userId);
      }

      // Persist the recovered credential server-side. Fired after the store
      // update because on native the request's JWT is read from the selected
      // user in the store. The backend heals this on login too; this keeps
      // older backends in sync and is best-effort either way.
      if (stampedCredentialId && authedUser?.credentialId !== stampedCredentialId) {
        withRefreshToken(() => updateUserCredentialId(stampedCredentialId)).catch(error => {
          console.warn('[useUser] failed to persist recovered credentialId', error);
          Sentry.captureException(error, {
            tags: { type: 'credential_id_sync_error' },
          });
        });
      }

      // Reset logout flag so future session expiries show the toast
      setIsLoggingOut(false);

      const { redirectFrom, setRedirectFrom } = useUserStore.getState();
      if (redirectFrom) {
        setRedirectFrom(null);
        router.replace(redirectFrom as any);
      } else {
        router.replace(path.HOME);
      }
    },
    [selectUserById, storeUser, clearKycLinkId, router, users, httpClient, queryClient],
  );

  const handleRemoveUsers = useCallback(() => {
    track(TRACKING_EVENTS.FORGOT_ALL_USERS, {
      usernames: users.map((user: User) => user.username),
    });
    removeUsers();
    resetPostHog();
    clearKycLinkId(); // Clear KYC data when removing all users
    removeEvents();
    queryClient.clear(); // Drop all cached queries belonging to the forgotten users
    usePointsStore.getState().reset();
    useStoreReviewStore.getState().reset();
    router.replace(path.ONBOARDING);
  }, [users, removeUsers, clearKycLinkId, removeEvents, router, queryClient]);

  /**
   * End the session the server refused. `reason` decides only what the welcome
   * screen says: an expired session can be signed back into, a suspended
   * account cannot until support lifts it.
   */
  const handleSessionEnded = useCallback(
    (reason: 'expired' | 'suspended') => {
      // Nobody signed in, so there is no session to have expired. Requests made
      // without one still come back 401 and land here, and the redirect below
      // used to pull a signed-out visitor off whatever page they were on, about
      // a second after it loaded: the "open Solid in your browser" screen (so
      // in-app browsers went on to sign up and failed at the passkey step),
      // account recovery, or a signup link.
      if (!useUserStore.getState().users.some(existingUser => existingUser.selected)) return;

      // Suppress re-entrant logout handling: clearing the cache below can make
      // still-mounted screens refetch, and those requests would 401 on the now
      // dead session and call this handler again. The flag is reset on next login.
      setIsLoggingOut(true);

      clearBalance();
      // Clear tokens for the selected user before unselecting
      if (user) {
        updateUser({ ...user, tokens: undefined, selected: false });
      }
      unselectUser();
      resetPostHog();
      clearKycLinkId();
      // Purge cached queries so a re-login (possibly as a different user) starts
      // from a clean cache instead of the expired session's data.
      queryClient.clear();
      usePointsStore.getState().reset();
      useStoreReviewStore.getState().reset();
      intercom?.shutdown();
      intercom?.boot();
      const hasPasskeyUsers = users.some(existingUser => existingUser.hasPasskey !== false);

      if (hasPasskeyUsers) {
        router.replace({ pathname: '/welcome', params: { session: reason } });
      } else {
        router.replace(path.ONBOARDING);
        // Onboarding has no session notice of its own, and a suspended account
        // signed out without one would just look logged out: say why here.
        if (reason === 'suspended') showAccountSuspendedToast();
      }
    },
    [
      clearBalance,
      unselectUser,
      updateUser,
      clearKycLinkId,
      intercom,
      user,
      users,
      router,
      queryClient,
    ],
  );

  const handleDeleteAccount = useCallback(async () => {
    try {
      await withRefreshToken(deleteAccount);

      track(TRACKING_EVENTS.DELETE_ACCOUNT, {
        usernames: users.map((user: User) => user.username),
      });

      // Clear all user data
      removeUsers();
      resetPostHog();
      clearKycLinkId();
      queryClient.clear();
      usePointsStore.getState().reset();
      useStoreReviewStore.getState().reset();

      // Navigate to onboarding (no users left after deletion)
      router.replace(path.ONBOARDING);
    } catch (error) {
      console.error('Error deleting account:', error);
      throw error;
    }
  }, [users, removeUsers, clearKycLinkId, queryClient, router]);

  useEffect(() => {
    setGlobalLogoutHandler(() => handleSessionEnded('expired'));
    setGlobalSuspendedHandler(() => handleSessionEnded('suspended'));
  }, [handleSessionEnded]);

  return {
    user,
    handleLogin,
    handleDummyLogin,
    handleSelectUserById,
    handleLogout,
    handleRemoveUsers,
    handleDeleteAccount,
    safeAA,
    createSignatureBatch,
    checkBalance,
  };
};

export default useUser;
