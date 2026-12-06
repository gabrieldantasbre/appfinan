import { Platform } from "react-native";
import type { Reminder } from "./reminders";

export const supportsReminders = Platform.OS === "android" || Platform.OS === "ios";
const channelId = "finan-reminders";
const prefix = "finan:reminder:";
let modulePromise: Promise<typeof import("expo-notifications")> | undefined;
let syncQueue = Promise.resolve();

function loadNotifications() {
  modulePromise ??= import("expo-notifications").then((notifications) => {
    notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
      }),
    });
    return notifications;
  });
  return modulePromise;
}

export async function reminderPermission(request = false) {
  const n = await loadNotifications();
  let permission = await n.getPermissionsAsync();
  const allowed = () => permission.ios
    ? permission.ios.status === n.IosAuthorizationStatus.AUTHORIZED ||
      permission.ios.status === n.IosAuthorizationStatus.PROVISIONAL ||
      permission.ios.status === n.IosAuthorizationStatus.EPHEMERAL
    : permission.granted;
  if (request && !allowed() && permission.canAskAgain) {
    await createChannel(n);
    permission = await n.requestPermissionsAsync();
  }
  return allowed() ? "granted" : permission.canAskAgain ? "requestable" : "blocked";
}

async function createChannel(n: Awaited<ReturnType<typeof loadNotifications>>) {
  if (Platform.OS === "android") {
    await n.setNotificationChannelAsync(channelId, {
      name: "Lembretes da agenda", importance: n.AndroidImportance.HIGH,
    });
  }
}

export function syncReminders(reminders: Reminder[], isCurrent: () => boolean) {
  const task = syncQueue.then(async () => {
    if (!isCurrent()) return;
    const n = await loadNotifications();
    const pending = await n.getAllScheduledNotificationsAsync();
    const desired = new Map(reminders.map((item) => [`${prefix}${item.at}:${item.id}`, item]));
    for (const { identifier, content } of pending) {
      if (!isCurrent()) return;
      if (!identifier.startsWith(prefix)) continue;
      const reminder = desired.get(identifier);
      if (reminder && reminder.title === content.title && reminder.body === content.body) desired.delete(identifier);
      else await n.cancelScheduledNotificationAsync(identifier);
    }
    if (desired.size) await createChannel(n);
    for (const [identifier, { at, title, body }] of desired) {
      if (!isCurrent()) return;
      if (at <= Date.now()) continue;
      await n.scheduleNotificationAsync({
        identifier,
        content: { title, body, sound: "default" },
        trigger: { type: n.SchedulableTriggerInputTypes.DATE, date: at, channelId },
      });
    }
  });
  syncQueue = task.catch(() => undefined);
  return task;
}

export async function sendTestReminder() {
  const n = await loadNotifications();
  await createChannel(n);
  await n.scheduleNotificationAsync({
    content: { title: "Notificação de teste", body: "Os lembretes do Finan estão disponíveis neste aparelho.", sound: "default" },
    trigger: Platform.OS === "android" ? { channelId } : null,
  });
}
