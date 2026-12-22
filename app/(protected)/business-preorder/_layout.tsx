import { Stack } from 'expo-router';

/** The Solid Business pre-order: the offer or the pre-order, paying, company details. */
export default function BusinessPreorderLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#111111' } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="pay" />
      <Stack.Screen name="company" />
    </Stack>
  );
}
