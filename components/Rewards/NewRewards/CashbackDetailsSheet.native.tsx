import React, { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomSheetBackdrop, BottomSheetModal, BottomSheetScrollView } from '@gorhom/bottom-sheet';

import CashbackDetailsContent from './CashbackDetailsContent';

import type { CashbackDetailsSheetProps } from './CashbackDetailsSheet.types';

const CashbackDetailsSheet = ({
  trigger,
  onGetMoreCashback,
  triggerContainerClassName = 'flex-1',
  ...cashbackData
}: CashbackDetailsSheetProps) => {
  const insets = useSafeAreaInsets();
  const hasBands = Boolean(cashbackData.bands);
  const sheetRef = useRef<BottomSheetModal>(null);
  const [animationSession, setAnimationSession] = useState(0);

  const present = useCallback(() => {
    setAnimationSession(session => session + 1);
    sheetRef.current?.present();
  }, []);
  const dismiss = useCallback(() => sheetRef.current?.dismiss(), []);
  const handleGetMoreCashback = useCallback(() => {
    dismiss();
    onGetMoreCashback();
  }, [dismiss, onGetMoreCashback]);

  const renderBackdrop = useCallback(
    (props: any) => (
      <BottomSheetBackdrop
        {...props}
        opacity={0.8}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
      />
    ),
    [],
  );

  return (
    <View className={triggerContainerClassName}>
      {React.cloneElement(trigger, { onPress: present })}
      <BottomSheetModal
        ref={sheetRef}
        enableDynamicSizing
        topInset={insets.top}
        enablePanDownToClose
        backdropComponent={renderBackdrop}
        backgroundStyle={[
          { backgroundColor: '#1c1c1c', borderTopLeftRadius: 40, borderTopRightRadius: 40 },
          hasBands && {
            borderBottomLeftRadius: 0,
            borderBottomRightRadius: 0,
          },
        ]}
        handleStyle={{ paddingBottom: 0, paddingTop: hasBands ? 19 : 16 }}
        handleIndicatorStyle={{
          backgroundColor: 'rgba(255,255,255,0.2)',
          width: 73,
          height: 5,
        }}
      >
        <BottomSheetScrollView
          contentContainerStyle={{ paddingBottom: Math.max(hasBands ? 40 : 0, insets.bottom + 7) }}
        >
          <CashbackDetailsContent
            {...cashbackData}
            animationSession={animationSession}
            onGetMoreCashback={handleGetMoreCashback}
            onClose={dismiss}
          />
        </BottomSheetScrollView>
      </BottomSheetModal>
    </View>
  );
};

export default CashbackDetailsSheet;
