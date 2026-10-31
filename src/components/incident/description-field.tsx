import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, TextInput, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { useRevealInput } from "@/components/ui/keyboard-aware";
import { useLanguage } from "@/i18n";
import { DESCRIPTION_MAX_LENGTH } from "@/lib/incidents/model";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";

// Saves while typing (after a short pause), and immediately when the field
// loses focus, the screen goes away or the app goes to the background: what
// was typed is never lost.
const AUTOSAVE_MS = 800;

export function DescriptionField({
  value,
  onCommit,
}: {
  value: string | null;
  /** Persists the text; resolves once it is stored. */
  onCommit: (text: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  // Typing here keeps this field in view (above the keyboard and the bar).
  const reveal = useRevealInput();
  const { palette } = usePalette();
  const { script, rtl } = useLanguage();
  const [text, setText] = useState(value ?? "");

  const saved = useRef(value ?? "");
  const latest = useRef(text);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const next = latest.current;
    if (next.trim() === saved.current.trim()) return;
    saved.current = next;
    void onCommit(next);
  }, [onCommit]);

  const onChange = (next: string) => {
    setText(next);
    latest.current = next;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, AUTOSAVE_MS);
  };

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") flush();
    });
    return () => {
      sub.remove();
      flush();
    };
  }, [flush]);

  return (
    <View>
      <TextInput
        accessibilityLabel={t("details.description.label")}
        value={text}
        onFocus={reveal}
        onChangeText={(next) => {
          onChange(next);
          reveal();
        }}
        onBlur={flush}
        placeholder={t("details.description.placeholder")}
        placeholderTextColor={palette.muted}
        maxLength={DESCRIPTION_MAX_LENGTH}
        multiline
        textAlignVertical="top"
        className="min-h-[110px] rounded-[16px] border border-line bg-sheet p-3.5 text-[16px] leading-[23px] text-ink dark:border-line-dark dark:bg-sheet-dark dark:text-ink-dark"
        style={{
          fontFamily: fontFamily(script, "regular"),
          textAlign: rtl ? "right" : "left",
          writingDirection: rtl ? "rtl" : "ltr",
        }}
      />
      <AppText
        script="latin"
        className="mt-1.5 text-[12px] text-muted dark:text-muted-dark"
        style={{ textAlign: "right" }}
      >
        {t("details.description.counter", {
          count: text.length,
          max: DESCRIPTION_MAX_LENGTH,
        })}
      </AppText>
    </View>
  );
}
