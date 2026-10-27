// Where the Terms of Service and Privacy Policy live. Set in .env
// (EXPO_PUBLIC_TERMS_URL, EXPO_PUBLIC_PRIVACY_URL). Only https URLs count;
// without them the app shows the legal sentence without links, never a
// link that goes nowhere.

function httpsUrl(value: string | undefined): string | null {
  const url = value?.trim();
  return url && /^https:\/\/\S+$/.test(url) ? url : null;
}

export function legalUrls() {
  return {
    terms: httpsUrl(process.env.EXPO_PUBLIC_TERMS_URL),
    privacy: httpsUrl(process.env.EXPO_PUBLIC_PRIVACY_URL),
  };
}
