import { useUser } from "@clerk/expo";
import { Image } from "expo-image";
import { View } from "react-native";

import { AppText } from "@/components/ui/app-text";

/** Initials from the name, else from the email; at most two letters. */
function initialsOf(name: string | null, email: string | null) {
  const source = name?.trim() || email?.split("@")[0] || "";
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  const letters =
    parts.length > 1 ? parts[0][0] + parts[1][0] : source.slice(0, 2);
  return letters.toUpperCase();
}

/**
 * The signed-in person's photo (from Clerk, e.g. their Google or Apple
 * account), or their initials on the brand colour.
 */
export function Avatar({ size }: { size: number }) {
  const { user } = useUser();
  if (!user) return null;

  if (user.hasImage) {
    return (
      <Image
        source={{ uri: user.imageUrl }}
        style={{ width: size, height: size, borderRadius: size / 2 }}
        contentFit="cover"
        transition={150}
        accessible={false}
      />
    );
  }

  return (
    <View
      className="items-center justify-center bg-electric dark:bg-electric-dark"
      style={{ width: size, height: size, borderRadius: size / 2 }}
    >
      <AppText
        weight="bold"
        script="latin"
        className="text-on-electric dark:text-on-electric-dark"
        style={{ fontSize: size * 0.4 }}
      >
        {initialsOf(
          user.fullName,
          user.primaryEmailAddress?.emailAddress ?? null,
        )}
      </AppText>
    </View>
  );
}
