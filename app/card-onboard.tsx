import { Redirect } from 'expo-router';

/**
 * Old card waitlist links still resume the appropriate flow. `/card` can read
 * the card status after authentication and choose the destination.
 */
export default function CardOnboard() {
  return <Redirect href={{ pathname: '/card', params: { legacyEntry: '1' } }} />;
}
