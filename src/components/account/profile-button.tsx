import { useAuth } from "@clerk/expo";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { Pressable } from "react-native";

import { Avatar } from "@/components/account/avatar";

/** Home header, top right (every language): the signed-in person's avatar, opening Profile. */
export function ProfileButton() {
  const { t } = useTranslation();
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded || !isSignedIn) return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("profile.open")}
      hitSlop={8}
      onPress={() => router.push("/profile")}
      className="rounded-full border-2 border-sheet active:opacity-80 dark:border-sheet-dark"
    >
      <Avatar size={36} />
    </Pressable>
  );
}
