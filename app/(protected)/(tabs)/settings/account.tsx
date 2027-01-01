import { useState } from 'react';
import { View } from 'react-native';
import { Href, router } from 'expo-router';
import {
  CircleCheck,
  FileDown,
  Mail,
  ShieldX,
  Trash2,
  UserRound,
  Wallet,
} from 'lucide-react-native';
import { Address } from 'viem';

import CopyToClipboard from '@/components/CopyToClipboard';
import Navbar from '@/components/Navbar';
import PageLayout from '@/components/PageLayout';
import { DELETE_ACCOUNT_FOOTNOTE } from '@/components/Profile/deleteAccount';
import DeleteAccountSheet from '@/components/Profile/DeleteAccountSheet';
import {
  CLOSE_IS_NOT_ERASE_NOTE,
  MARKETING_STOP_RETRY_FAILED,
  openPrivacyRequest,
  PRIVACY_REQUEST_COPY,
  privacyRequestFailureReason,
  privacyRowSubtitle,
} from '@/components/Profile/privacyRequests';
import PrivacyRequestSheet from '@/components/Profile/PrivacyRequestSheet';
import { ProfileRow, ProfileRowGroup, ProfileSectionLabel } from '@/components/Profile/ProfileRow';
import { BackButton } from '@/components/ui/back-button';
import { Text } from '@/components/ui/text';
import { useCardStatus } from '@/hooks/useCardStatus';
import { useDimension } from '@/hooks/useDimension';
import { usePrivacyRequests } from '@/hooks/usePrivacyRequests';
import useUser from '@/hooks/useUser';
import { KycStatus, PrivacyRequestType } from '@/lib/types';
import { cn, eclipseAddress } from '@/lib/utils';
import { isKycAwaitingDecision } from '@/lib/utils/kyc/verificationProgress';

const ICON_SIZE = 18;
const ICON_COLOR = '#FFFFFF';

/**
 * Settings → Account details (Figma "Account details").
 *
 * Who the account is — username, email, whether identity is verified — the
 * wallet it holds, the customer's data rights (a copy, or erasure), and at
 * the bottom the way to close it.
 */
export default function Account() {
  const { user } = useUser();
  const { isDesktop } = useDimension();
  const { data: cardStatus, isLoading: isCardStatusLoading } = useCardStatus();
  const [isDeleteSheetOpen, setIsDeleteSheetOpen] = useState(false);
  const [privacyType, setPrivacyType] = useState<PrivacyRequestType | null>(null);
  const privacy = usePrivacyRequests();
  // Shown while requests from the app are on, or while one is still open.
  const showYourData =
    Boolean(privacy.data?.enabled) ||
    Boolean(openPrivacyRequest(privacy.data, 'access')) ||
    Boolean(openPrivacyRequest(privacy.data, 'erasure'));
  // Why the last try to stop marketing emails didn't work, for the row it was on.
  const [retryError, setRetryError] = useState<{
    type: PrivacyRequestType;
    message: string;
  } | null>(null);
  const retryMarketingStop = async (type: PrivacyRequestType) => {
    setRetryError(null);
    try {
      const saved = await privacy.send(type);
      // Answered, but the stop still hasn't finished.
      if (openPrivacyRequest(saved, type)?.marketingStopPending) {
        setRetryError({ type, message: MARKETING_STOP_RETRY_FAILED });
      }
    } catch (error) {
      setRetryError({
        type,
        message: await privacyRequestFailureReason(error, MARKETING_STOP_RETRY_FAILED),
      });
    }
  };
  // Shown only while that row still has a stop to retry.
  const shownRetryError =
    retryError && openPrivacyRequest(privacy.data, retryError.type)?.marketingStopPending
      ? retryError.message
      : null;

  // Email-first signups get a generated `user_…` handle nobody chose or uses.
  const username = user?.username && !user.username.startsWith('user_') ? user.username : undefined;

  const verification =
    cardStatus?.kycStatus === KycStatus.APPROVED
      ? { badge: 'Verified' }
      : isKycAwaitingDecision(cardStatus)
        ? { value: 'In review' }
        : { value: 'Not verified' };

  const mobileHeader = (
    <View className="flex-row items-center justify-between px-4 py-3">
      <BackButton />
      <Text className="mr-[50px] flex-1 text-center text-xl font-bold text-white">
        Account details
      </Text>
    </View>
  );

  const desktopHeader = (
    <>
      <Navbar />
      <View className="mx-auto w-full max-w-[512px] px-4 pb-8 pt-8">
        <View className="mb-8 flex-row items-center justify-between">
          <BackButton />
          <Text className="text-3xl font-semibold text-white">Account details</Text>
          <View className="w-[50px]" />
        </View>
      </View>
    </>
  );

  return (
    <PageLayout
      customMobileHeader={mobileHeader}
      customDesktopHeader={desktopHeader}
      useDesktopBreakpoint
      additionalContent={
        <>
          <DeleteAccountSheet isOpen={isDeleteSheetOpen} onOpenChange={setIsDeleteSheetOpen} />
          <PrivacyRequestSheet type={privacyType} onClose={() => setPrivacyType(null)} />
        </>
      }
      scrollable={false}
    >
      <View
        className={cn('mx-auto w-full flex-1 px-4 pb-4', {
          'max-w-[512px]': isDesktop,
          'max-w-7xl': !isDesktop,
        })}
      >
        <View>
          <Text className="mb-2 mt-2 text-sm text-[#8E8E8E]">Profile</Text>
          <ProfileRowGroup>
            {username ? (
              <ProfileRow
                icon={<UserRound size={ICON_SIZE} color={ICON_COLOR} />}
                title="Username"
                subtitle={`@${username}`}
                accessory={
                  <CopyToClipboard text={username} size={18} iconClassName="text-white/70" />
                }
              />
            ) : null}
            <ProfileRow
              icon={<Mail size={ICON_SIZE} color={ICON_COLOR} />}
              title="Email"
              subtitle={user?.email || 'Not set'}
              onPress={() => router.push('/settings/email' as Href)}
              accessibilityLabel={user?.email ? 'Change email' : 'Add an email'}
            />
            <ProfileRow
              icon={<CircleCheck size={ICON_SIZE} color={ICON_COLOR} />}
              title="Identity verification"
              isLoading={isCardStatusLoading}
              {...verification}
            />
          </ProfileRowGroup>

          <ProfileSectionLabel>Wallet</ProfileSectionLabel>
          <ProfileRowGroup>
            <ProfileRow
              icon={<Wallet size={ICON_SIZE} color={ICON_COLOR} />}
              title="Wallet address"
              subtitle={user?.safeAddress ? eclipseAddress(user.safeAddress as Address) : '—'}
              accessory={
                user?.safeAddress ? (
                  <CopyToClipboard
                    text={user.safeAddress}
                    size={18}
                    iconClassName="text-white/70"
                  />
                ) : null
              }
            />
          </ProfileRowGroup>
          <Text className="mt-2 px-1 text-sm leading-5 text-[#8E8E8E]">
            This is your self-custodial wallet. Only you can move funds out of it.
          </Text>

          {showYourData ? (
            <>
              <ProfileSectionLabel>Your data</ProfileSectionLabel>
              <ProfileRowGroup>
                {(['access', 'erasure'] as const).map(type => {
                  const open = openPrivacyRequest(privacy.data, type);
                  return (
                    <ProfileRow
                      key={type}
                      icon={
                        type === 'access' ? (
                          <FileDown size={ICON_SIZE} color={ICON_COLOR} />
                        ) : (
                          <ShieldX size={ICON_SIZE} color={ICON_COLOR} />
                        )
                      }
                      title={PRIVACY_REQUEST_COPY[type].title}
                      subtitle={privacyRowSubtitle(privacy.data, type)}
                      subtitleNumberOfLines={2}
                      // One open request per kind: nothing more to ask until it is
                      // answered, except trying again to stop marketing emails.
                      onPress={
                        !privacy.data?.enabled || privacy.isSending
                          ? undefined
                          : open
                            ? open.marketingStopPending
                              ? () => void retryMarketingStop(type)
                              : undefined
                            : () => setPrivacyType(type)
                      }
                    />
                  );
                })}
              </ProfileRowGroup>
              {shownRetryError ? (
                <Text className="mt-2 px-1 text-sm leading-5 text-[#FF6B6B]">
                  {shownRetryError}
                </Text>
              ) : null}
            </>
          ) : null}
        </View>

        <View className="flex-1" />

        <View className={cn('pt-6', { 'pb-24': !isDesktop })}>
          <ProfileRowGroup>
            <ProfileRow
              icon={<Trash2 size={ICON_SIZE} color="#FF7D7D" />}
              title="Delete account"
              tone="danger"
              onPress={() => setIsDeleteSheetOpen(true)}
            />
          </ProfileRowGroup>
          <Text className="mt-2 px-1 text-sm leading-5 text-[#8E8E8E]">
            {DELETE_ACCOUNT_FOOTNOTE}
            {showYourData ? ` ${CLOSE_IS_NOT_ERASE_NOTE}` : ''}
          </Text>
        </View>
      </View>
    </PageLayout>
  );
}
