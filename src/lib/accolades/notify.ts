import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * Accolade notifications: each award/revocation event is shown to its student once.
 * Always scoped to the verified student's own id.
 */

export type AccoladeNotice = {
  id: number;
  event: "awarded" | "revoked";
  via: "automatic" | "backfill" | "admin";
  reason: string | null;
  accoladeId: string;
  name: string;
  artwork: string;
  kind: "permanent" | "dynamic";
  secret: boolean;
};

export async function countUnseenAccoladeEvents(studentId: string): Promise<number> {
  try {
    const { count, error } = await createAdminClient()
      .from("accolade_events")
      .select("id", { count: "exact", head: true })
      .eq("student_id", studentId)
      .is("seen_at", null);
    return error ? 0 : (count ?? 0);
  } catch {
    return 0;
  }
}

/** Unseen events for this student, oldest first (only for accolades that are switched on). */
export async function takeUnseenAccoladeEvents(studentId: string): Promise<AccoladeNotice[]> {
  const db = createAdminClient();
  const { data } = await db
    .from("accolade_events")
    .select("id, event, via, reason, accolade_id, accolades!inner(name, artwork, kind, is_enabled, secret)")
    .eq("student_id", studentId)
    .is("seen_at", null)
    .order("id")
    .limit(50);
  const rows = (data ?? []) as unknown as {
    id: number;
    event: "awarded" | "revoked";
    via: AccoladeNotice["via"];
    reason: string | null;
    accolade_id: string;
    accolades: { name: string; artwork: string; kind: "permanent" | "dynamic"; is_enabled: boolean; secret: boolean };
  }[];
  if (rows.length) {
    await db
      .from("accolade_events")
      .update({ seen_at: new Date().toISOString() })
      .eq("student_id", studentId)
      .in("id", rows.map((r) => r.id));
  }
  return rows
    .filter((r) => r.accolades.is_enabled)
    .map((r) => ({
      id: r.id,
      event: r.event,
      via: r.via,
      reason: r.reason,
      accoladeId: r.accolade_id,
      name: r.accolades.name,
      artwork: r.accolades.artwork,
      kind: r.accolades.kind,
      secret: r.accolades.secret,
    }));
}
