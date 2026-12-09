import type { SupabaseClient } from "@supabase/supabase-js";
import type { NotificationData } from "./catalogue";

export type NotificationRow = {
  id: string;
  kind: string;
  data: NotificationData;
  created_at: string;
  read_at: string | null;
};

export async function listNotifications(
  supabase: SupabaseClient,
  limit = 20,
): Promise<NotificationRow[]> {
  const { data, error } = await supabase
    .from("notifications")
    .select("id, kind, data, created_at, read_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as NotificationRow[];
}

export async function countUnread(supabase: SupabaseClient): Promise<number> {
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);
  if (error) throw error;
  return count ?? 0;
}

export async function markNotificationRead(
  supabase: SupabaseClient,
  id: string,
) {
  const { error } = await supabase.rpc("mark_notification_read", { _id: id });
  if (error) throw error;
}

export async function markAllNotificationsRead(supabase: SupabaseClient) {
  const { error } = await supabase.rpc("mark_all_notifications_read");
  if (error) throw error;
}

// Calls onNew for each notification as it arrives. Returns a function that stops listening.
export function subscribeToNotifications(
  supabase: SupabaseClient,
  recipientId: string,
  onNew: (row: NotificationRow) => void,
): () => void {
  const channel = supabase
    .channel(`notifications-${recipientId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: `recipient_id=eq.${recipientId}`,
      },
      (payload) => onNew(payload.new as NotificationRow),
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
