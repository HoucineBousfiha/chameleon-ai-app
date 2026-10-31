// Settings → Notifications: every notification the person was sent, newest
// first, from the server (src/lib/notifications/inbox.ts). Tapping one opens
// what it's about and marks it read; each can be marked read or deleted, or
// all at once.
import { useAuth } from "@clerk/expo";
import { router, useFocusEffect } from "expo-router";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Pressable, ScrollView, View } from "react-native";

import { ScreenHeader } from "@/components/navigation/screen-header";
import {
  NotificationRow,
  NotificationRowSkeleton,
} from "@/components/notifications/notification-row";
import { AppText } from "@/components/ui/app-text";
import { Skeleton, SkeletonScreen } from "@/components/ui/skeleton";
import { useGetToken } from "@/lib/auth/use-get-token";
import {
  markRead,
  refreshInbox,
  removeNotifications,
  useInbox,
} from "@/lib/notifications/inbox";
import { inboxUrl, type InboxNotification } from "@/lib/notifications/model";
import { isAllowedPushUrl } from "@/lib/push/model";
import { showToast } from "@/lib/toast";
import { usePalette } from "@/theme/use-palette";

export default function NotificationsScreen() {
  const { t } = useTranslation();
  const { isSignedIn } = useAuth();
  const getToken = useGetToken();
  const inbox = useInbox();

  useFocusEffect(
    useCallback(() => {
      if (isSignedIn) void refreshInbox(getToken);
    }, [getToken, isSignedIn]),
  );

  const failed = () => showToast(t("toast.notificationsFailed"), "error");

  const open = (n: InboxNotification) => {
    if (!n.readAt) void markRead(getToken, [n.id]);
    const url = inboxUrl(n);
    if (isAllowedPushUrl(url)) router.push(url as never);
  };

  const readOne = (n: InboxNotification) =>
    void markRead(getToken, [n.id]).then((ok) => ok || failed());

  const deleteOne = (n: InboxNotification) =>
    void removeNotifications(getToken, [n.id]).then((ok) =>
      showToast(
        ok ? t("toast.notificationDeleted") : t("toast.notificationsFailed"),
        ok ? "success" : "error",
      ),
    );

  const readAll = () => void markRead(getToken).then((ok) => ok || failed());

  const deleteAll = () =>
    Alert.alert(
      t("notifications.inbox.deleteAllTitle"),
      t("notifications.inbox.deleteAllBody"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("notifications.inbox.deleteAll"),
          style: "destructive",
          onPress: () =>
            void removeNotifications(getToken).then((ok) =>
              showToast(
                ok
                  ? t("toast.notificationsDeleted")
                  : t("toast.notificationsFailed"),
                ok ? "success" : "error",
              ),
            ),
        },
      ],
    );

  const loading =
    isSignedIn && (inbox.kind === "idle" || inbox.kind === "loading");
  const items = inbox.kind === "loaded" ? inbox.items : [];
  const hasUnread = items.some((n) => !n.readAt);

  return (
    <View className="flex-1 bg-canvas dark:bg-canvas-dark">
      <ScreenHeader
        title={t("notifications.title")}
        onBack={() => router.back()}
      />
      <ScrollView
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentInsetAdjustmentBehavior="automatic"
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 16,
          paddingTop: 4,
          paddingBottom: 32,
        }}
      >
        {loading ? (
          <SkeletonScreen>
            <View className="mb-3 flex-row justify-end gap-2">
              <Skeleton width={104} height={36} radius={18} />
              <Skeleton width={112} height={36} radius={18} />
            </View>
            <View className="gap-2">
              {Array.from({ length: 5 }, (_, i) => (
                <NotificationRowSkeleton key={i} />
              ))}
            </View>
          </SkeletonScreen>
        ) : inbox.kind === "failed" ? (
          <Message
            icon={{ ios: "wifi.exclamationmark", android: "wifi_off" }}
            title={t("notifications.inbox.failedTitle")}
            body={t("notifications.inbox.failedBody")}
            action={{
              label: t("notifications.inbox.retry"),
              onPress: () => void refreshInbox(getToken),
            }}
          />
        ) : items.length === 0 ? (
          <Message
            icon={{ ios: "bell.slash", android: "notifications_off" }}
            title={t("notifications.inbox.emptyTitle")}
            body={t("notifications.inbox.emptyBody")}
          />
        ) : (
          <>
            <View className="mb-3 flex-row justify-end gap-2">
              <BarButton
                icon={{ ios: "checkmark.circle", android: "done_all" }}
                label={t("notifications.inbox.readAll")}
                disabled={!hasUnread}
                onPress={readAll}
              />
              <BarButton
                icon={{ ios: "trash", android: "delete_sweep" }}
                label={t("notifications.inbox.deleteAll")}
                destructive
                onPress={deleteAll}
              />
            </View>
            <View className="gap-2">
              {items.map((n) => (
                <NotificationRow
                  key={n.id}
                  notification={n}
                  onOpen={() => open(n)}
                  onMarkRead={() => readOne(n)}
                  onDelete={() => deleteOne(n)}
                />
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** "Read all" / "Delete all", above the list. */
function BarButton({
  icon,
  label,
  destructive,
  disabled,
  onPress,
}: {
  icon: SymbolViewProps["name"];
  label: string;
  destructive?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { palette } = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`h-9 flex-row items-center gap-1.5 rounded-full border border-line bg-sheet px-3.5 active:bg-select dark:border-line-dark dark:bg-sheet-dark dark:active:bg-select-dark ${
        disabled ? "opacity-40" : ""
      }`}
    >
      <SymbolView
        name={icon}
        size={15}
        tintColor={destructive ? palette.danger : palette.electric}
      />
      <AppText
        weight="semibold"
        className={`text-[14px] ${
          destructive
            ? "text-danger dark:text-danger-dark"
            : "text-electric dark:text-electric-dark"
        }`}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

/** Empty inbox, or it couldn't be loaded. */
function Message({
  icon,
  title,
  body,
  action,
}: {
  icon: SymbolViewProps["name"];
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
}) {
  const { palette } = usePalette();
  return (
    <View className="flex-1 items-center justify-center pb-16">
      <View className="h-16 w-16 items-center justify-center rounded-full bg-select dark:bg-select-dark">
        <SymbolView name={icon} size={28} tintColor={palette.electric} />
      </View>
      <AppText
        weight="bold"
        className="mt-4 text-center text-[19px] text-ink dark:text-ink-dark"
      >
        {title}
      </AppText>
      <AppText className="mt-2 max-w-[280px] text-center text-[15px] leading-[21px] text-muted dark:text-muted-dark">
        {body}
      </AppText>
      {action ? (
        <Pressable
          accessibilityRole="button"
          onPress={action.onPress}
          className="mt-4 h-11 items-center justify-center rounded-full bg-select px-5 active:opacity-70 dark:bg-select-dark"
        >
          <AppText
            weight="semibold"
            className="text-[15px] text-electric dark:text-electric-dark"
          >
            {action.label}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
