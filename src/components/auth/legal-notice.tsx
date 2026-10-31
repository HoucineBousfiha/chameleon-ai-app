import * as WebBrowser from "expo-web-browser";
import type { ReactNode } from "react";
import { Trans, useTranslation } from "react-i18next";

import { AppText } from "@/components/ui/app-text";
import { useLanguage } from "@/i18n";
import { legalUrls } from "@/lib/legal";

/**
 * "By continuing, you agree to our / Terms of Service and Privacy Policy."
 * Two lines, the line break is part of the translation. The two
 * names are underlined links opening in an in-app browser; without a
 * configured URL they stay plain text.
 */
export function LegalNotice() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const urls = legalUrls(language);

  return (
    <AppText className="text-center text-[13px] leading-[21px] text-muted dark:text-muted-dark">
      <Trans
        i18nKey="auth.legal"
        t={t}
        components={{
          terms: <LegalLink url={urls.terms} />,
          privacy: <LegalLink url={urls.privacy} />,
        }}
      />
    </AppText>
  );
}

function LegalLink({
  url,
  children,
}: {
  url: string | null;
  children?: ReactNode;
}) {
  if (!url) return <AppText weight="semibold">{children}</AppText>;
  return (
    <AppText
      weight="semibold"
      accessibilityRole="link"
      onPress={() => void WebBrowser.openBrowserAsync(url)}
      className="text-ink underline dark:text-ink-dark"
      suppressHighlighting
    >
      {children}
    </AppText>
  );
}
