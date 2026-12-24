import { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';

import PageLayout from '@/components/PageLayout';
import { BackButton } from '@/components/ui/back-button';
import { CIRCULAR_CONTROL_SIZE } from '@/components/ui/circular-control';
import { Text } from '@/components/ui/text';
import { path } from '@/constants/path';

interface BusinessPreorderLayoutProps {
  title: string;
  children: ReactNode;
  /** Pinned under the content: the screen's call to action and its footnote. */
  footer?: ReactNode;
  /** Back handler. The default goes back, or to Profile with nowhere to go back to. */
  onBack?: () => void;
  /** The last screen has no way back: the pre-order is done. */
  hideBack?: boolean;
  /** Keep focused fields above the keyboard (the company form). */
  avoidKeyboard?: boolean;
}

/**
 * The frame every Solid Business pre-order screen shares (Figma "Solid
 * Business · pre-order"): a back button and the screen's title, the content,
 * and its call to action pinned to the bottom. Built like the Wirex
 * onboarding screens, the other multi-step flow in the app.
 */
export function BusinessPreorderLayout({
  title,
  children,
  footer,
  onBack,
  hideBack = false,
  avoidKeyboard = false,
}: BusinessPreorderLayoutProps) {
  return (
    <PageLayout desktopOnly scrollable={false} className="bg-[#111111]">
      <KeyboardAvoidingView
        className="mx-auto w-full max-w-[451px] flex-1 px-4 pt-6"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        enabled={avoidKeyboard && Platform.OS !== 'web'}
      >
        <View className="flex-row items-center justify-between">
          {hideBack ? (
            <View style={{ width: CIRCULAR_CONTROL_SIZE }} />
          ) : (
            <BackButton variant="header" onPress={onBack} fallbackHref={path.SETTINGS} />
          )}
          <Text className="flex-1 px-2 text-center text-[17px] font-semibold text-white">
            {title}
          </Text>
          <View style={{ width: CIRCULAR_CONTROL_SIZE }} />
        </View>

        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingTop: 24, paddingBottom: 24, gap: 20, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>

        {footer ? <View className="gap-3 pb-[30px] pt-3">{footer}</View> : null}
      </KeyboardAvoidingView>
    </PageLayout>
  );
}
