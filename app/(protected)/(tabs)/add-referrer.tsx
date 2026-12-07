import React, { useEffect, useState } from 'react';
import { ActivityIndicator, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import InfoError from '@/assets/images/info-error';
import PageLayout from '@/components/PageLayout';
import { BackButton } from '@/components/ui/back-button';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';
import { addReferrer, fetchPoints } from '@/lib/api';
import { isSafeServerMessage, normalizeErrorAsync } from '@/lib/errors';
import { usePointsStore } from '@/store/usePointsStore';

export default function AddReferrer() {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasReferrer, setHasReferrer] = useState(false);
  const [checkingReferrer, setCheckingReferrer] = useState(true);

  useEffect(() => {
    const checkReferrer = async () => {
      try {
        const points = await fetchPoints();
        if (points.userRefferer) {
          setHasReferrer(true);
        }
      } catch (error) {
        console.error('Failed to check referrer:', error);
      } finally {
        setCheckingReferrer(false);
      }
    };

    checkReferrer();
  }, []);

  const onSubmit = async () => {
    setLoading(true);
    setError('');
    try {
      // Taken before the request, so an answer that arrives after a logout or
      // an account switch is not recorded on the account that is active then.
      const recordReferrerAdded = usePointsStore.getState().startReferrerAdd();
      await addReferrer(code);
      // So the "Add a referrer" entry on Invite friends goes away at once, and
      // stays away even if the points refresh below fails.
      if (!recordReferrerAdded()) return;
      void usePointsStore.getState().fetchPoints({ force: true });
      router.push(path.REWARDS);
    } catch (error: any) {
      console.error(error);
      // The backend's own reason when it reads like copy ("Referral code not
      // found"); otherwise the likely causes, never a raw message.
      const { serverMessage } = await normalizeErrorAsync(error);
      setError(
        isSafeServerMessage(serverMessage)
          ? serverMessage
          : 'Check the code is right and that you haven’t added one already.',
      );
    } finally {
      setLoading(false);
    }
  };

  const onChangeCode = (text: string) => {
    setCode(text);
  };

  return (
    <PageLayout desktopOnly>
      <View className="mx-auto w-full max-w-lg flex-1 justify-center gap-10 px-4 py-8">
        <View className="mx-auto w-full gap-5 md:gap-5">
          <View className="flex-row items-center justify-between">
            <BackButton />
            <Text className="text-center text-lg font-semibold text-white md:text-xl">
              Enter your friend&apos;s referral code
            </Text>
            <View className="w-[50px]" />
          </View>
          <View className=" w-full">
            {checkingReferrer ? (
              <View className="flex items-center justify-center py-8">
                <ActivityIndicator color="#cccccc" />
              </View>
            ) : hasReferrer ? (
              <View className="rounded-xl bg-[#1A1A1A] p-4">
                <Text className="mb-2 text-sm text-white/70">
                  You have already added a referrer
                </Text>
                <Text className="text-base text-white">Referrers cannot be changed once set.</Text>
              </View>
            ) : (
              <>
                <View className="w-full flex-col justify-center">
                  <Text className="mt-8 text-left text-white/70">Referral code</Text>
                </View>
                <TextInput
                  className="mt-6 h-14 rounded-xl bg-[#1A1A1A] px-4 text-white"
                  placeholder="Enter your friend's referral code"
                  placeholderTextColor="#666"
                  value={code}
                  onChangeText={onChangeCode}
                  autoFocus
                />
                {error && (
                  <View className="my-2 flex-row items-center gap-2">
                    <InfoError />
                    <Text className="text-sm text-red-400">{error}</Text>
                  </View>
                )}
                <Button
                  variant="brand"
                  className="mt-6 w-full"
                  onPress={onSubmit}
                  disabled={!code || loading}
                >
                  {loading ? (
                    <ActivityIndicator color="gray" />
                  ) : (
                    <Text className="text-base font-bold text-black">Submit</Text>
                  )}
                </Button>
              </>
            )}
          </View>
        </View>
      </View>
    </PageLayout>
  );
}
