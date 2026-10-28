import type { ConfigContext, ExpoConfig } from "expo/config";

// app.json holds the config; this file only adds what depends on the build.
//
// iOS Data Protection: evidence files can't be opened while the phone is
// locked (NSFileProtectionCompleteUnlessOpen). The capability needs a paid
// Apple Developer account, so it's added for EAS builds (which sign with it)
// and, on request, for local builds: IOS_DATA_PROTECTION=1 npx expo prebuild.
// Local builds signed with a free Apple ID leave it out so they still sign.
const dataProtection =
  process.env.EAS_BUILD === "true" || process.env.IOS_DATA_PROTECTION === "1";

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  ios: {
    ...config.ios,
    entitlements: {
      ...config.ios?.entitlements,
      ...(dataProtection && {
        "com.apple.developer.default-data-protection":
          "NSFileProtectionCompleteUnlessOpen",
      }),
    },
  },
});
