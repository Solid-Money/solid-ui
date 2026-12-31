import { Stack } from 'expo-router';

import PasskeySupportGate from '@/components/PasskeySupportGate';
import { usePrefetchBotProtection } from '@/hooks/usePrefetchBotProtection';

export default function SignupLayout() {
  // The email step checks the address and sends a code, both protected.
  usePrefetchBotProtection();

  return (
    <PasskeySupportGate>
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'none',
          contentStyle: {
            backgroundColor: '#0F0F10',
          },
        }}
      >
        <Stack.Screen name="email" />
        <Stack.Screen name="otp" />
        <Stack.Screen name="username" />
        <Stack.Screen name="creating" />
        <Stack.Screen name="passkey" />
      </Stack>
    </PasskeySupportGate>
  );
}
