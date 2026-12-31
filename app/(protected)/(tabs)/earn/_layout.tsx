import { Stack } from 'expo-router';

export default function EarnLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="stocks/index" />
      <Stack.Screen name="stocks/[ticker]" />
    </Stack>
  );
}
