import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";

import { ScreenHeader } from "@/components/navigation/screen-header";
import { SettingsRow } from "@/components/settings/settings-row";
import { SettingsSection } from "@/components/settings/settings-section";
import { AppText } from "@/components/ui/app-text";
import { useLanguage } from "@/i18n";
import { pickContact, type PickedNumber } from "@/lib/contact-picker";
import {
  EMERGENCY_LABELS,
  MAX_CONTACT_NAME,
  MAX_ENTRIES,
  normalizePhoneNumber,
  type EmergencyEntry,
  type EmergencyLabel,
} from "@/lib/emergency";
import {
  addEntry,
  deleteEntry,
  updateEntry,
  type NewEntry,
} from "@/lib/emergency-custom";
import {
  EMERGENCY_ICONS,
  EMERGENCY_LABEL_KEYS,
  entryTitle,
} from "@/lib/emergency-presentation";
import { useEmergencyInfo } from "@/lib/region/detect";
import { showToast } from "@/lib/toast";
import { fontFamily } from "@/theme/typography";
import { usePalette } from "@/theme/use-palette";

type Kind = EmergencyEntry["kind"];

// Add a number (no id) or edit one (?id=…) of the current country's list.
// A service gets a translated label; a personal contact gets its own name.
export default function EmergencyNumberScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { country, entries } = useEmergencyInfo();
  const existing = id ? entries.find((e) => e.id === id) : undefined;

  const [kind, setKind] = useState<Kind>(existing?.kind ?? "service");
  const [label, setLabel] = useState<EmergencyLabel>(
    existing?.kind === "service" ? existing.label : "police",
  );
  const [name, setName] = useState(
    existing?.kind === "contact" ? existing.name : "",
  );
  const [number, setNumber] = useState(existing?.number ?? "");
  // Errors show once the person tries to save, not while they type.
  const [submitted, setSubmitted] = useState(false);
  const leaving = useRef(false);

  // The number went away meanwhile (defaults restored, country changed):
  // nothing left to edit.
  const missing = Boolean(id) && !existing;
  useEffect(() => {
    if (missing && !leaving.current) {
      leaving.current = true;
      router.back();
    }
  }, [missing]);

  const normalized = normalizePhoneNumber(number);
  const trimmedName = name.trim();
  const nameError = kind === "contact" && trimmedName.length === 0;
  const numberError = normalized === null;

  const leave = (message: string) => {
    leaving.current = true;
    showToast(message);
    router.back();
  };

  const save = () => {
    setSubmitted(true);
    if (nameError || normalized === null) return;
    const entry: NewEntry =
      kind === "service"
        ? { kind, label, number: normalized }
        : { kind, name: trimmedName, number: normalized };
    if (existing) {
      updateEntry(country, entries, existing.id, entry);
      leave(t("emergencyNumbers.toast.updated"));
    } else if (addEntry(country, entries, entry)) {
      leave(t("emergencyNumbers.toast.added"));
    } else {
      showToast(t("emergencyNumbers.limit", { count: MAX_ENTRIES }), "info");
    }
  };

  // Fills the name and number from one contact the person picks. Nothing
  // is saved until they tap Save.
  const chooseContact = async () => {
    const result = await pickContact();
    if (!result.ok) {
      if (result.reason === "blocked") {
        Alert.alert(
          t("emergencyNumbers.contactsBlockedTitle"),
          t("emergencyNumbers.contactsBlockedBody"),
          [
            { text: t("common.cancel"), style: "cancel" },
            {
              text: t("common.openSettings"),
              onPress: () => void Linking.openSettings(),
            },
          ],
        );
      } else if (result.reason === "unavailable") {
        showToast(t("emergencyNumbers.contactsUnavailable"), "error");
      }
      // Cancelled, or permission just declined: nothing to say.
      return;
    }

    const { contact } = result;
    const apply = (picked: PickedNumber) => {
      if (contact.name) setName(contact.name);
      setNumber(picked.number);
    };
    if (contact.numbers.length === 0) {
      showToast(t("emergencyNumbers.contactNoNumber"), "info");
    } else if (contact.numbers.length === 1) {
      apply(contact.numbers[0]);
    } else {
      // Several numbers: the person decides which one.
      Alert.alert(
        t("emergencyNumbers.chooseNumberTitle", {
          name: contact.name || t("emergencyNumbers.typeContact"),
        }),
        undefined,
        [
          ...contact.numbers.slice(0, 6).map((picked) => ({
            text: picked.label
              ? `${picked.label}: ${picked.number}`
              : picked.number,
            onPress: () => apply(picked),
          })),
          { text: t("common.cancel"), style: "cancel" as const },
        ],
      );
    }
  };

  const confirmDelete = () => {
    if (!existing) return;
    if (entries.length <= 1) {
      showToast(t("emergencyNumbers.keepOne"), "info");
      return;
    }
    Alert.alert(
      t("emergencyNumbers.deleteTitle"),
      t("emergencyNumbers.deleteBody", {
        name: entryTitle(t, existing),
        number: existing.number,
      }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: () => {
            deleteEntry(country, entries, existing.id);
            leave(t("emergencyNumbers.toast.deleted"));
          },
        },
      ],
    );
  };

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader
        title={t(
          existing ? "emergencyNumbers.editTitle" : "emergencyNumbers.addTitle",
        )}
        onBack={() => router.back()}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        className="flex-1"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 4,
          paddingBottom: 32,
        }}
      >
        <FieldTitle>{t("emergencyNumbers.type")}</FieldTitle>
        <KindPicker value={kind} onChange={setKind} />

        {kind === "service" ? (
          <>
            <FieldTitle>{t("emergencyNumbers.service")}</FieldTitle>
            <ServiceChips value={label} onChange={setLabel} />
          </>
        ) : (
          <>
            <ChooseContactButton onPress={chooseContact} />
            <FieldTitle>{t("emergencyNumbers.name")}</FieldTitle>
            <Field
              label={t("emergencyNumbers.name")}
              value={name}
              onChangeText={setName}
              placeholder={t("emergencyNumbers.namePlaceholder")}
              maxLength={MAX_CONTACT_NAME}
              autoCapitalize="words"
              textContentType="name"
              error={
                submitted && nameError
                  ? t("emergencyNumbers.nameRequired")
                  : null
              }
            />
          </>
        )}

        <FieldTitle>{t("emergencyNumbers.number")}</FieldTitle>
        <Field
          label={t("emergencyNumbers.number")}
          value={number}
          onChangeText={setNumber}
          placeholder={t("emergencyNumbers.numberPlaceholder")}
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          maxLength={24}
          digits
          error={
            submitted && numberError
              ? t("emergencyNumbers.numberInvalid")
              : null
          }
        />

        <Pressable
          accessibilityRole="button"
          onPress={save}
          className="mb-7 mt-6 h-[54px] items-center justify-center rounded-full bg-electric active:opacity-80 dark:bg-electric-dark"
        >
          <AppText
            weight="semibold"
            className="text-[17px] text-on-electric dark:text-on-electric-dark"
          >
            {t("emergencyNumbers.save")}
          </AppText>
        </Pressable>

        {existing ? (
          <SettingsSection>
            <SettingsRow
              icon={{ ios: "trash", android: "delete" }}
              label={t("emergencyNumbers.delete")}
              destructive
              onPress={confirmDelete}
            />
          </SettingsSection>
        ) : null}
      </ScrollView>
    </View>
  );
}

function ChooseContactButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  const { palette } = usePalette();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={t("emergencyNumbers.chooseContactHint")}
      onPress={onPress}
      className="mt-5 h-[52px] flex-row items-center justify-center gap-2 rounded-[16px] border border-line bg-sheet active:bg-select dark:border-line-dark dark:bg-sheet-dark dark:active:bg-select-dark"
    >
      <SymbolView
        name={{ ios: "person.crop.circle.badge.plus", android: "contacts" }}
        size={20}
        tintColor={palette.electric}
      />
      <AppText
        weight="semibold"
        className="text-[16px] text-electric dark:text-electric-dark"
      >
        {t("emergencyNumbers.chooseContact")}
      </AppText>
    </Pressable>
  );
}

function FieldTitle({ children }: { children: string }) {
  return (
    <AppText
      weight="semibold"
      accessibilityRole="header"
      className="mb-2 mt-5 px-1 text-[13px] text-muted dark:text-muted-dark"
      style={{ textAlign: "left" }}
    >
      {children}
    </AppText>
  );
}

function KindPicker({
  value,
  onChange,
}: {
  value: Kind;
  onChange: (kind: Kind) => void;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const options: { kind: Kind; label: string }[] = [
    { kind: "service", label: t("emergencyNumbers.typeService") },
    { kind: "contact", label: t("emergencyNumbers.typeContact") },
  ];

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t("emergencyNumbers.type")}
      className="flex-row gap-1 rounded-[14px] border border-line bg-sheet p-1 dark:border-line-dark dark:bg-sheet-dark"
    >
      {options.map((option) => {
        const selected = option.kind === value;
        return (
          <Pressable
            key={option.kind}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(option.kind)}
            className={`h-[48px] flex-1 flex-row items-center justify-center gap-2 rounded-[11px] ${
              selected
                ? "bg-electric dark:bg-electric-dark"
                : "active:bg-select dark:active:bg-select-dark"
            }`}
          >
            <SymbolView
              name={
                option.kind === "service"
                  ? EMERGENCY_ICONS.general
                  : EMERGENCY_ICONS.contact
              }
              size={17}
              tintColor={selected ? palette.onElectric : palette.muted}
            />
            <AppText
              weight="semibold"
              numberOfLines={1}
              className={`text-[14px] ${
                selected
                  ? "text-on-electric dark:text-on-electric-dark"
                  : "text-ink dark:text-ink-dark"
              }`}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function ServiceChips({
  value,
  onChange,
}: {
  value: EmergencyLabel;
  onChange: (label: EmergencyLabel) => void;
}) {
  const { t } = useTranslation();

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t("emergencyNumbers.service")}
      className="flex-row flex-wrap gap-2"
    >
      {EMERGENCY_LABELS.map((label) => {
        const selected = label === value;
        return (
          <Pressable
            key={label}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(label)}
            className={`rounded-full border px-4 py-2.5 active:opacity-80 ${
              selected
                ? "border-electric bg-electric dark:border-electric-dark dark:bg-electric-dark"
                : "border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark"
            }`}
          >
            <AppText
              weight="semibold"
              className={`text-[14px] ${
                selected
                  ? "text-on-electric dark:text-on-electric-dark"
                  : "text-ink dark:text-ink-dark"
              }`}
            >
              {t(EMERGENCY_LABEL_KEYS[label])}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

function Field({
  label,
  error,
  digits,
  ...props
}: ComponentProps<typeof TextInput> & {
  label: string;
  error: string | null;
  /** Phone numbers: Latin digits, left to right in every language. */
  digits?: boolean;
}) {
  const { script, rtl } = useLanguage();
  const { palette } = usePalette();

  return (
    <View>
      <TextInput
        {...props}
        accessibilityLabel={label}
        placeholderTextColor={palette.muted}
        className={`h-[52px] rounded-[16px] border bg-sheet px-3.5 text-[16px] text-ink dark:bg-sheet-dark dark:text-ink-dark ${
          error
            ? "border-danger dark:border-danger-dark"
            : "border-line dark:border-line-dark"
        }`}
        style={{
          fontFamily: fontFamily(digits ? "latin" : script, "regular"),
          textAlign: rtl ? "right" : "left",
          writingDirection: digits ? "ltr" : rtl ? "rtl" : "ltr",
        }}
      />
      {error ? (
        <AppText
          accessibilityLiveRegion="polite"
          className="mt-1.5 px-1 text-[13px] text-danger dark:text-danger-dark"
          style={{ textAlign: "left" }}
        >
          {error}
        </AppText>
      ) : null}
    </View>
  );
}
