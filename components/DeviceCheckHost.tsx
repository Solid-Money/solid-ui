/**
 * Web: nothing to host. The web app runs Turnstile itself
 * (lib/botProtection.web.ts); the device-check sheet is for the iOS and Android
 * apps (DeviceCheckHost.native.tsx).
 */
export function DeviceCheckHost() {
  return null;
}
