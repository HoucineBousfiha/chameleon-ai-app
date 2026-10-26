import { Text, type TextProps } from "react-native";

import { useLanguage } from "@/i18n";
import { fontFamily, type FontWeight, type Script } from "@/theme/typography";

type AppTextProps = TextProps & {
  weight?: FontWeight;
  /** Force a script, e.g. a language's own name. Defaults to the UI language's script. */
  script?: Script;
};

/**
 * All app text goes through this, so the right font is used for the current
 * language (Plus Jakarta Sans for Latin, IBM Plex Sans Arabic for Arabic).
 * Colour and size come from className, with a dark: variant for the colour.
 */
export function AppText({
  weight = "regular",
  script,
  style,
  ...props
}: AppTextProps) {
  const language = useLanguage();
  return (
    <Text
      {...props}
      style={[
        { fontFamily: fontFamily(script ?? language.script, weight) },
        style,
      ]}
    />
  );
}
