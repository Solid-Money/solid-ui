import fs from 'node:fs';
import path from 'node:path';

import { type ConfigContext, type ExpoConfig } from 'expo/config';

const IS_PROD = ['production', 'qa'].includes(process.env.EXPO_PUBLIC_ENVIRONMENT!);
const IOS_PROJECT_PATH = path.join(process.cwd(), 'ios', 'Solid.xcodeproj', 'project.pbxproj');

const IOS_WALLET_APP_EXTENSIONS = [
  {
    targetName: 'IssuerNonUIExtension',
    bundleIdentifier: 'app.solid.xyz.IssuerNonUIExtension',
  },
  {
    targetName: 'IssuerUIExtension',
    bundleIdentifier: 'app.solid.xyz.IssuerUIExtension',
  },
];

// Notification Service Extension (rich push images). Created on every prebuild
// by ./plugins/withIosNotificationServiceExtension, so it is always registered
// for EAS signing (unlike the wallet extensions, which are conditional).
const IOS_NOTIFICATION_SERVICE_EXTENSION = {
  targetName: 'SolidNotificationService',
  bundleIdentifier: 'app.solid.xyz.SolidNotificationService',
};

const hasIosWalletExtensionTargets = () => {
  try {
    const project = fs.readFileSync(IOS_PROJECT_PATH, 'utf8');

    return IOS_WALLET_APP_EXTENSIONS.every(({ targetName }) => project.includes(`"${targetName}"`));
  } catch {
    return false;
  }
};

const SHOULD_ENABLE_IOS_WALLET_EXTENSIONS = process.env.ENABLE_IOS_WALLET_EXTENSIONS === 'true';
const HAS_IOS_WALLET_EXTENSION_TARGETS = hasIosWalletExtensionTargets();

if (SHOULD_ENABLE_IOS_WALLET_EXTENSIONS && !HAS_IOS_WALLET_EXTENSION_TARGETS) {
  console.warn(
    'ENABLE_IOS_WALLET_EXTENSIONS=true, but ios/Solid.xcodeproj does not contain Issuer wallet extension targets. Skipping EAS appExtensions config.',
  );
}

const ENABLE_IOS_WALLET_EXTENSIONS =
  SHOULD_ENABLE_IOS_WALLET_EXTENSIONS && HAS_IOS_WALLET_EXTENSION_TARGETS;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Solid',
  slug: 'flash-frontend',
  version: '2.2.1',
  orientation: 'portrait',
  icon: './assets/images/adaptive-icon.png',
  scheme: 'solid',
  userInterfaceStyle: 'automatic',
  androidStatusBar: {
    barStyle: 'light-content',
    backgroundColor: '#00000000',
    translucent: true,
  },
  owner: 'fuseio',
  ios: {
    icon: './assets/images/ios-icon.png',
    googleServicesFile: process.env.GOOGLE_SERVICES_PLIST ?? './GoogleService-Info.plist',
    supportsTablet: false,
    bundleIdentifier: 'app.solid.xyz',
    // Used by expo-store-review (StoreReview.storeUrl / hasAction) as the App Store listing.
    appStoreUrl: 'https://apps.apple.com/app/id6758618401',
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      NSCameraUsageDescription:
        'Solid needs camera access to scan QR codes and to capture your ID and selfie during identity verification',
      NSUserTrackingUsageDescription:
        'Solid uses this identifier to deliver personalized content and measure campaign effectiveness. You can change this anytime in Settings.',
      NSMicrophoneUsageDescription:
        'Access your microphone to transcribe voice messages and to record video during identity verification',
      NSPhotoLibraryUsageDescription:
        'Solid needs photo library access to upload identity documents during verification',
      // Required by Sumsub's IdensicMobileSDK, which links CoreLocation for the
      // geolocation step of identity verification. Apple's static scanner flags
      // the reference whether or not the step runs (ITMS-90683), and iOS crashes
      // the app if the SDK asks for location without this key.
      NSLocationWhenInUseUsageDescription:
        'Solid uses your location during identity verification to confirm the country you are applying from. It is only requested while you complete verification and is never used to track you.',
      // App Check starts with auto-refresh off. Without this, the first launch
      // after install creates App Check with it on, and its immediate refresh
      // runs through the debug provider before the App Attest one is installed
      // (see lib/botProtection.ts).
      FirebaseAppCheckTokenAutoRefreshEnabled: false,
    },
    privacyManifests: {
      NSPrivacyTracking: true,
      NSPrivacyTrackingDomains: ['api2.amplitude.com'],
      NSPrivacyCollectedDataTypes: [
        {
          // Device ID (IDFA) - collected by Amplitude, gated by ATT
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeDeviceID',
          NSPrivacyCollectedDataTypeLinked: false,
          NSPrivacyCollectedDataTypeTracking: true,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAnalytics'],
        },
        {
          // Crash Data - collected by the error tracker (GlitchTip)
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeCrashData',
          NSPrivacyCollectedDataTypeLinked: false,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          // Performance Data - collected by Amplitude. The error tracker's
          // tracing and profiling are disabled (GlitchTip is errors only).
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypePerformanceData',
          NSPrivacyCollectedDataTypeLinked: false,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          // User ID - used for account functionality
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeUserID',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
      ],
    },
    associatedDomains: [
      'webcredentials:solid.xyz',
      'applinks:solid.xyz',
      // Rewards (and future) deep links are sent on the app host. Universal
      // Links require the host to be declared here AND an apple-app-site-association
      // served at https://app.solid.xyz/.well-known/.
      'applinks:app.solid.xyz',
    ],
    entitlements: {
      // Firebase App Check's App Attest provider (falls back to DeviceCheck on
      // devices without it): proves recovery and signup requests come from this
      // app on a real device. See lib/botProtection.ts.
      'com.apple.developer.devicecheck.appattest-environment': 'production',
    },
    appleTeamId: '67UG7X46Z8',
    splash: {
      image: './assets/splash/splash-icon.png',
      resizeMode: 'contain',
      backgroundColor: '#94F27F',
    },
  },
  android: {
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
    adaptiveIcon: {
      foregroundImage: './assets/images/adaptive-icon.png',
      backgroundColor: '#94F27F',
    },
    package: 'xyz.solid.android',
    // Used by expo-store-review (StoreReview.storeUrl / hasAction) as the Play Store listing.
    playStoreUrl: 'https://play.google.com/store/apps/details?id=xyz.solid.android',
    splash: {
      image: './assets/splash/splash-icon.png',
      resizeMode: 'contain',
      backgroundColor: '#94F27F',
    },
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [
          {
            scheme: 'https',
            host: 'solid.xyz',
          },
          // App Links on the app host (e.g. rewards email CTA). autoVerify
          // requires assetlinks.json served at https://app.solid.xyz/.well-known/.
          {
            scheme: 'https',
            host: 'app.solid.xyz',
          },
        ],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  web: {
    bundler: 'metro',
    output: IS_PROD ? 'static' : 'single',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    [
      'expo-router',
      {
        headOrigin: process.env.HEAD_ORIGIN || 'https://solid.xyz',
      },
    ],
    [
      'expo-splash-screen',
      {
        image: './assets/splash/splash-icon.png',
        imageWidth: 200,
        resizeMode: 'contain',
        backgroundColor: '#94F27F',
      },
    ],
    [
      'expo-font',
      {
        fonts: [
          'node_modules/@expo-google-fonts/mona-sans/200ExtraLight/MonaSans_200ExtraLight.ttf',
          'node_modules/@expo-google-fonts/mona-sans/300Light/MonaSans_300Light.ttf',
          'node_modules/@expo-google-fonts/mona-sans/400Regular/MonaSans_400Regular.ttf',
          'node_modules/@expo-google-fonts/mona-sans/500Medium/MonaSans_500Medium.ttf',
          'node_modules/@expo-google-fonts/mona-sans/600SemiBold/MonaSans_600SemiBold.ttf',
          'node_modules/@expo-google-fonts/mona-sans/700Bold/MonaSans_700Bold.ttf',
          'node_modules/@expo-google-fonts/mona-sans/800ExtraBold/MonaSans_800ExtraBold.ttf',
          'node_modules/@expo-google-fonts/mona-sans/900Black/MonaSans_900Black.ttf',
        ],
      },
    ],
    [
      'expo-build-properties',
      {
        ios: {
          // Was raised to 16.0 for OnramperReactNative's podspec floor. That
          // package is gone, but the target is left where it is: lowering it is
          // a product decision about which iOS versions we support, not a
          // consequence of dropping a dependency.
          deploymentTarget: '16.0',
          useFrameworks: 'static',
          // Static frameworks with precompiled RN core have been flaky in EAS iOS builds.
          // Build RN from source to avoid missing React-use-frameworks.modulemap artifacts.
          buildReactNativeFromSource: true,
          forceStaticLinking: ['RNFBApp', 'RNFBMessaging', 'RNFBAnalytics'],
        },
        android: {
          minSdkVersion: 26,
          compileSdkVersion: 36,
          enableProguardInReleaseBuilds: true,
          enableShrinkResourcesInReleaseBuilds: true,
          // Sumsub Android SDK (@sumsub/react-native-mobilesdk-module) is hosted
          // on Sumsub's Maven, not Maven Central — register the repo so the
          // native module resolves during the Android build.
          extraMavenRepos: ['https://maven.sumsub.com/repository/maven-public/'],
          extraProguardRules: `
              # JNA (Java Native Access) - WalletConnect dependency
              # JNA includes desktop-specific code paths that reference java.awt classes
              # These are not available on Android but also not used at runtime
              -dontwarn java.awt.**
              -dontwarn com.sun.jna.platform.win32.**
              -dontwarn com.sun.jna.platform.mac.**
              -dontwarn com.sun.jna.platform.unix.**

            `,
        },
      },
    ],
    [
      'expo-notifications',
      {
        // Android small (status-bar) notification icon. Android renders this as
        // a white alpha-mask silhouette, so a transparent-background logo is
        // required; `color` tints the icon/accent. The large image shown in the
        // notification body comes from the FCM payload (backend imageUrl).
        icon: './assets/images/solid-status-bar.png',
        color: '#94F27F',
      },
    ],
    '@react-native-firebase/app',
    '@react-native-firebase/messaging',
    // Activates App Check in AppDelegate before Firebase configures. See
    // lib/botProtection.ts. EAS always prebuilds from scratch (ios/ is
    // ignored), which is the order this plugin expects. A local ios/ generated
    // before this plugin was added needs one `npx expo prebuild --clean`:
    // incrementally, the plugin appends a second FirebaseApp.configure() after
    // the existing one instead of going ahead of it.
    '@react-native-firebase/app-check',
    // Adds the iOS Notification Service Extension so rich-push images render.
    './plugins/withIosNotificationServiceExtension',
    [
      '@sentry/react-native/expo',
      {
        // Self-hosted GlitchTip, not sentry.io. The SDK stays @sentry/react-native;
        // only the ingest/upload host and the org/project slugs change. This block
        // is what wires source map + debug symbol upload into the native builds,
        // so the slugs must match the GlitchTip project exactly.
        url: 'https://glitchtip.fuse.io/',
        project: 'solid-ui',
        organization: 'solid-money',
      },
    ],
    'expo-image',
    'expo-video',
    'expo-web-browser',
    // Camera for QR code scanning
    [
      'expo-camera',
      {
        cameraPermission: 'Allow Solid to access your camera to scan QR codes',
      },
    ],
    [
      'expo-tracking-transparency',
      {
        userTrackingPermission:
          'Solid uses this identifier to deliver personalized content and measure campaign effectiveness. You can change this anytime in Settings.',
      },
    ],
    [
      '@intercom/intercom-react-native',
      {
        appId: process.env.EXPO_PUBLIC_INTERCOM_APP_ID,
        iosApiKey: process.env.EXPO_PUBLIC_INTERCOM_IOS_API_KEY,
        androidApiKey: process.env.EXPO_PUBLIC_INTERCOM_ANDROID_API_KEY,
      },
    ],
    ['@didit-protocol/sdk-react-native'],
    // Wirex's Apple Pay / Google Pay checkout (wallet top-up). Adds the Android
    // `<queries>` Google Pay needs on Android 11+, and raises the iOS deployment
    // target and Android minSdk only where they are below the SDK's — ours (iOS
    // 16, minSdk 26, from expo-build-properties above) are already higher. A
    // native module: shipping it takes a store build, not an update.
    //
    // Pinned to 0.3.15 in package.json: the iOS binding needs the
    // `WirexMobileSDK` pod at `~> <its own version>` from CocoaPods trunk, and
    // Wirex published 0.3.16 to npm and Maven but not to trunk (which stops at
    // 0.3.15), so `pod install` cannot resolve it. 0.3.16 changes only the
    // Android card reveal/collect modules, which this app does not use. Bump
    // only once `pod trunk info WirexMobileSDK` lists the new version.
    //
    // The iOS framework is built with Swift 6.3.2, and its module interface can
    // be read only by that compiler or a later one, so Wirex requires Xcode
    // 26.5+. Expo SDK 55's default EAS image is Xcode 26.2, so every build
    // profile in eas.json pins `ios.image` to an Xcode 26.6 image. Keep that
    // pin at or above the Xcode the SDK's release notes name when bumping it.
    '@wirexapp/mobile-sdk',
    // MeaWallet MPP: bundle mea_config (add meawallet/mea_config from MeaWallet for MPP)
    ['./meawallet/configAndroid.js', { meaConfig: 'meawallet/mea_config' }],
    ['./meawallet/configIos.js', { meaConfig: 'meawallet/mea_config' }],
    './plugins/withJitpackContentFilter.js',
    // Force FMT_USE_CONSTEVAL=0 so fmt 11.0.2 (pinned by RN 0.83) compiles under
    // Xcode 26+ clang. See plugins/withFmtConstevalFix.js.
    './plugins/withFmtConstevalFix.js',
    // IdensicMobileSDK (Sumsub's native iOS SDK) lives in Sumsub's own
    // CocoaPods spec repo, not trunk. See plugins/withSumsubPodSource.js.
    './plugins/withSumsubPodSource.js',
    // Sumsub ("face") and expo-camera ("barcode_ui") both declare the ML Kit
    // vision DEPENDENCIES meta-data; merge them so the Android manifest merger
    // does not fail. See plugins/withMlkitVisionDependencies.js.
    './plugins/withMlkitVisionDependencies.js',
    // Declares screen.portrait (inferred from `orientation: 'portrait'`) and
    // wifi (inferred from netinfo's ACCESS_WIFI_STATE) as not required, so
    // Google Play neither blocks review nor hides the app from devices without
    // them. See plugins/withOptionalHardwareFeatures.js.
    './plugins/withOptionalHardwareFeatures.js',
    // Sets SWIFT_ENABLE_EXPLICIT_MODULES=NO so the Swift pods (NitroModules,
    // RCTSwiftUI) don't fail the app target's "Emit Swift module" phase on
    // Xcode 16+. Vendored from @onramper/onramper-react-native's own plugin
    // when that package was removed — the fix was never Onramper-specific, and
    // NitroModules is still here via react-native-mmkv.
    './plugins/withSwiftExplicitModulesDisabled.js',
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    router: {},
    // When an update must not wait for the next cold launch, set
    // OTA_CRITICAL_SINCE to the time it is published (ISO 8601, e.g.
    // 2026-10-13T12:00:00Z) and keep it set, as an EAS environment variable, for
    // the updates published after it. A device running a bundle older than that
    // time shows the full-screen "Update now" prompt (components/OtaUpdateGate)
    // once it has downloaded any of them, so a routine update published later
    // can't hide the critical one. Every other update applies on the next cold
    // launch without interrupting anyone. Left out of the native fingerprint
    // (fingerprint.config.js), so setting it ships an update, not a store build.
    otaCriticalSince: process.env.OTA_CRITICAL_SINCE || null,
    eas: {
      projectId: 'a788e592-4267-44da-8afc-a667075c20d4',
      build: {
        experimental: {
          ios: {
            // The NSE is always created at prebuild; wallet extensions are only
            // signed when their native Xcode targets exist.
            appExtensions: [
              IOS_NOTIFICATION_SERVICE_EXTENSION,
              ...(ENABLE_IOS_WALLET_EXTENSIONS ? IOS_WALLET_APP_EXTENSIONS : []),
            ],
          },
        },
      },
    },
  },
  runtimeVersion: {
    policy: 'appVersion',
  },
  updates: {
    url: 'https://u.expo.dev/a788e592-4267-44da-8afc-a667075c20d4',
  },
});
