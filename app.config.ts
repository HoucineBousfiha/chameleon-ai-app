import { existsSync } from "node:fs";

import type { ConfigContext, ExpoConfig } from "expo/config";

// app.json holds the config; this file only adds what depends on the build.
//
// iOS Data Protection: evidence files can't be opened while the phone is
// locked (NSFileProtectionCompleteUnlessOpen). The capability needs a paid
// Apple Developer account, so it's added for EAS builds (which sign with it)
// and, on request, for local builds: IOS_DATA_PROTECTION=1 npx expo prebuild.
// Local builds signed with a free Apple ID leave it out so they still sign.
const easBuild = process.env.EAS_BUILD === "true";
const dataProtection = easBuild || process.env.IOS_DATA_PROTECTION === "1";

// Push notifications on iOS (the aps-environment entitlement) need a paid
// Apple Developer account too: on for EAS builds, IOS_PUSH=1 for local ones.
const iosPush = easBuild || process.env.IOS_PUSH === "1";

// Android push goes through Firebase Cloud Messaging: the app needs the
// project's google-services.json (from the Firebase console, kept out of
// git). Without it the app builds, just without Android push.
const googleServices = "./google-services.json";

// The EAS project id the Expo push token is issued for (`eas init` writes
// it into app.json; EAS_PROJECT_ID sets it without touching the file).
const easProjectId = process.env.EAS_PROJECT_ID;

// Where a release build sends its `/api` requests (a development build
// uses the dev server it loaded from). Until the backend is deployed, a
// tunnel to the dev server on this Mac, e.g. the ngrok URL.
const apiOrigin = process.env.API_ORIGIN?.trim();

// The app's store pages, for Settings → Help → "Rate Chameleon AI" (hidden
// until set). iOS: the App Store ID Apple gives the app (digits). Android:
// PLAY_STORE_LISTED=1 once the Play Store listing is live.
const appStoreId = process.env.APP_STORE_ID?.trim();
const playStoreListed = process.env.PLAY_STORE_LISTED === "1";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  ios: {
    ...config.ios,
    ...(appStoreId &&
      /^\d+$/.test(appStoreId) && {
        appStoreUrl: `https://apps.apple.com/app/id${appStoreId}`,
      }),
    entitlements: {
      ...config.ios?.entitlements,
      ...(dataProtection && {
        "com.apple.developer.default-data-protection":
          "NSFileProtectionCompleteUnlessOpen",
      }),
    },
  },
  android: {
    ...config.android,
    ...(playStoreListed && {
      playStoreUrl: `https://play.google.com/store/apps/details?id=${config.android?.package}`,
    }),
    ...(existsSync(googleServices) && { googleServicesFile: googleServices }),
  },
  plugins: [
    ...(config.plugins ?? []),
    [
      "expo-notifications",
      {
        icon: "./assets/images/notification-icon.png",
        color: "#0246F1",
        defaultChannel: "reports",
        enableRemoteNotifications: iosPush,
      },
    ],
  ],
  extra: {
    ...config.extra,
    ...(easProjectId && {
      eas: { ...config.extra?.eas, projectId: easProjectId },
    }),
    ...(apiOrigin && {
      router: { ...config.extra?.router, origin: apiOrigin },
    }),
  },
});
