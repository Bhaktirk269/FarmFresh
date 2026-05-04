import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";

type NotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  metadata: unknown;
  read_at: string | null;
  created_at: string;
};

function parseFarmerIdFromMetadata(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const fid = (metadata as { farmer_id?: unknown }).farmer_id;
  return typeof fid === "string" && fid.length > 0 ? fid : null;
}

/** Farmer order alerts must match this seller profile (public.farmers.id). */
function notificationBelongsToFarmerProfiles(n: NotificationRow, profileIds: string[]): boolean {
  if (profileIds.length === 0) return false;
  const fid = parseFarmerIdFromMetadata(n.metadata);
  if (!fid) return false;
  return profileIds.includes(fid);
}

/** DB notification types from migrations (buyer vs farmer). Same user can be both — filter per screen. */
const BUYER_NOTIFICATION_TYPES = [
  "order_created_buyer",
  "order_advance_paid_buyer",
  "order_confirmed_buyer",
  "order_delivered_buyer",
] as const;
const FARMER_NOTIFICATION_TYPES = ["order_created_farmer", "order_confirmed_farmer", "order_delivered_farmer"] as const;

export default function NotificationsPanel({
  userId,
  compact = false,
  onMarkAllRead,
  audience,
  farmerProfileIds,
}: {
  userId: string;
  compact?: boolean;
  onMarkAllRead?: () => Promise<void>;
  /** When set, only notifications for this role are shown (avoids buyer copy on farmer dashboard). */
  audience?: "buyer" | "farmer";
  /** `public.farmers` row id(s) for this login — scope seller alerts to this stall only. */
  farmerProfileIds?: string[] | null;
}) {
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [marking, setMarking] = useState(false);

  const fetchRows = async () => {
    if (audience === "farmer" && farmerProfileIds === null) {
      setRows([]);
      setLoading(true);
      return;
    }
    setLoading(true);
    let q = supabase
      .from("notifications")
      .select("id, type, title, body, link, metadata, read_at, created_at")
      .eq("recipient_user_id", userId);
    if (audience === "buyer") {
      q = q.in("type", [...BUYER_NOTIFICATION_TYPES]);
    } else if (audience === "farmer") {
      q = q.in("type", [...FARMER_NOTIFICATION_TYPES]);
    }
    const { data, error } = await q.order("created_at", { ascending: false }).limit(compact ? 30 : 50);
    let list = (data as NotificationRow[]) ?? [];
    if (audience === "farmer" && farmerProfileIds != null) {
      if (farmerProfileIds.length === 0) list = [];
      else list = list.filter((n) => notificationBelongsToFarmerProfiles(n, farmerProfileIds));
    }
    if (!error) setRows(list);
    setLoading(false);
  };

  const farmerScopeKey =
    audience === "farmer" ? (farmerProfileIds === null ? "__pending__" : farmerProfileIds.join("|")) : "";

  useEffect(() => {
    void fetchRows();
    const ch = supabase
      .channel(`notifications-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, (payload) => {
        const rec = (payload.new as { recipient_user_id?: string } | undefined)?.recipient_user_id;
        if (rec === userId) void fetchRows();
        if (payload.eventType === "DELETE") void fetchRows();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, compact, audience, farmerScopeKey]);

  const unreadCount = rows.filter((r) => !r.read_at).length;

  const markAllRead = async () => {
    setMarking(true);
    let q = supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("recipient_user_id", userId)
      .is("read_at", null);
    if (audience === "buyer") {
      q = q.in("type", [...BUYER_NOTIFICATION_TYPES]);
    } else if (audience === "farmer") {
      q = q.in("type", [...FARMER_NOTIFICATION_TYPES]);
    }
    await q;
    if (onMarkAllRead) {
      await onMarkAllRead();
    }
    setMarking(false);
    void fetchRows();
  };

  return (
    <Card className="border-border">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="font-serif text-lg">Notifications</CardTitle>
        <div className="flex items-center gap-2">
          {unreadCount > 0 && <Badge variant="secondary">{unreadCount} unread</Badge>}
          <Button variant="outline" size="sm" disabled={marking || unreadCount === 0} onClick={markAllRead}>
            {marking ? <Loader2 className="w-4 h-4 animate-spin" /> : onMarkAllRead ? "Confirm all pending orders" : "Mark all read"}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="py-10 flex justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : rows.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">No notifications yet.</div>
        ) : (
          <div className="space-y-3">
            {rows.map((n) => (
              <div key={n.id} className="rounded-lg border border-border p-3 bg-card">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">{n.title}</p>
                    <p className="text-sm text-muted-foreground mt-0.5">{n.body}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {new Date(n.created_at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                  {!n.read_at ? <Badge variant="outline">New</Badge> : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

