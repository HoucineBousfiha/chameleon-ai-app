import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { formatDateTime } from "@/lib/incidents/presentation";
import type { InboxNotification } from "@/lib/notifications/model";
import type { PushKind } from "@/lib/push/model";
import { usePalette } from "@/theme/use-palette";

type Icon = SymbolViewProps["name"];

const REPORT: Icon = { ios: "doc.text.fill", android: "description" };
const PLAN: Icon = { ios: "list.bullet.clipboard.fill", android: "checklist" };
const DRAFT: Icon = { ios: "doc.richtext.fill", android: "edit_document" };
const FAILED: Icon = { ios: "exclamationmark.triangle.fill", android: "error" };

const ICONS: Record<PushKind, Icon> = {
  report_ready: REPORT,
  report_updated: REPORT,
  report_failed: FAILED,
  plan_ready: PLAN,
  plan_failed: FAILED,
  document_ready: DRAFT,
  document_failed: FAILED,
  recovery_changed: { ios: "lock.shield.fill", android: "shield_lock" },
};

/**
 * One notification in the inbox: the same words as the push, in the app
 * language. Tapping it opens what it's about; its own buttons mark it read
 * (while unread) or delete it.
 */
export function NotificationRow({
  notification,
  onOpen,
  onMarkRead,
  onDelete,
}: {
  notification: InboxNotification;
  onOpen: () => void;
  onMarkRead: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { locale } = useLanguage();

  const { kind } = notification;
  const unread = !notification.readAt;
  const failed = kind.endsWith("_failed");
  const title = t(`push.${kind}.title`);
  const body = t(`push.${kind}.body`);
  const date = formatDateTime(notification.createdAt, locale);

  return (
    <View className="overflow-hidden rounded-[16px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          unread ? t("notifications.inbox.unread") : null,
          title,
          body,
          date,
        ]
          .filter(Boolean)
          .join(", ")}
        onPress={onOpen}
        className="flex-row gap-3 px-3.5 pb-1 pt-3.5 active:bg-select dark:active:bg-select-dark"
      >
        <View
          className={`h-10 w-10 items-center justify-center rounded-[12px] ${
            failed
              ? "bg-canvas dark:bg-canvas-dark"
              : "bg-select dark:bg-select-dark"
          }`}
        >
          <SymbolView
            name={ICONS[kind]}
            size={19}
            tintColor={failed ? palette.danger : palette.electric}
          />
        </View>
        <View className="flex-1">
          <View className="flex-row items-center gap-2">
            <AppText
              weight={unread ? "bold" : "semibold"}
              numberOfLines={2}
              className="flex-1 text-[15px] leading-[20px] text-ink dark:text-ink-dark"
              style={{ textAlign: "left" }}
            >
              {title}
            </AppText>
            {unread ? (
              <View className="h-2.5 w-2.5 rounded-full bg-electric dark:bg-electric-dark" />
            ) : null}
          </View>
          <AppText
            className="mt-0.5 text-[14px] leading-[19px] text-muted dark:text-muted-dark"
            style={{ textAlign: "left" }}
          >
            {body}
          </AppText>
        </View>
      </Pressable>

      <View className="flex-row items-center pb-1.5 pe-1.5 ps-[66px]">
        <AppText
          numberOfLines={1}
          className="flex-1 text-[12px] text-muted dark:text-muted-dark"
          style={{ textAlign: "left" }}
        >
          {date}
        </AppText>
        {unread ? (
          <RowAction
            icon={{ ios: "envelope.open", android: "mark_email_read" }}
            label={t("notifications.inbox.markRead")}
            color={palette.electric}
            onPress={onMarkRead}
          />
        ) : null}
        <RowAction
          icon={{ ios: "trash", android: "delete" }}
          label={t("notifications.inbox.delete")}
          color={palette.danger}
          onPress={onDelete}
        />
      </View>
    </View>
  );
}

function RowAction({
  icon,
  label,
  color,
  onPress,
}: {
  icon: Icon;
  label: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={onPress}
      className="h-10 w-10 items-center justify-center rounded-full active:bg-select dark:active:bg-select-dark"
    >
      <SymbolView name={icon} size={18} tintColor={color} />
    </Pressable>
  );
}

/** NotificationRow's shape while the inbox loads. */
export function NotificationRowSkeleton() {
  return (
    <View className="rounded-[16px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark">
      <View className="flex-row gap-3 px-3.5 pb-1 pt-3.5">
        <Skeleton width={40} height={40} radius={12} />
        <View className="flex-1 gap-2 pt-0.5">
          <Skeleton width="60%" height={15} radius={7} />
          <Skeleton width="90%" height={12} radius={6} />
          <Skeleton width="70%" height={12} radius={6} />
        </View>
      </View>
      <View className="flex-row items-center pb-1.5 pe-1.5 ps-[66px]">
        <View className="flex-1">
          <Skeleton width={90} height={10} radius={5} />
        </View>
        <View className="h-10 w-10 items-center justify-center">
          <Skeleton width={20} height={20} radius={10} />
        </View>
      </View>
    </View>
  );
}
