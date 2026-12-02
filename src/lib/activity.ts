import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { CLASS_STYLE, isCardClass, type CardClass } from "@/lib/cards/art";

/* One student's own recent events, from the records the portal already keeps. Call only for
   the verified signed-in student. */

export type Activity = { key: string; at: string; kind: "viewed" | "completed" | "accolade" | "evolution"; text: string; detail: string };
export type Evolution = { cls: CardClass; at: string; count: number };
export type Announcement = { id: string; title: string; body: string; pinned: boolean; created_at: string };

export async function loadEvolutions(studentId: string): Promise<Evolution[]> {
  const { data } = await createAdminClient()
    .from("card_evolutions")
    .select("to_class, distinct_count, created_at")
    .eq("student_id", studentId)
    .order("id");
  return ((data ?? []) as { to_class: string; distinct_count: number; created_at: string }[])
    .filter((e) => isCardClass(e.to_class))
    .map((e) => ({ cls: e.to_class as CardClass, at: e.created_at, count: e.distinct_count }));
}

export async function loadActivity(studentId: string, limit = 8): Promise<Activity[]> {
  const db = createAdminClient();
  const [viewed, completed, awards, evolutions] = await Promise.all([
    db.from("paper_progress").select("paper_id, first_viewed_at, papers(title, subjects(name))").eq("student_id", studentId).order("first_viewed_at", { ascending: false }).limit(limit),
    db.from("paper_progress").select("paper_id, completed_at, papers(title, subjects(name))").eq("student_id", studentId).eq("status", "completed").not("completed_at", "is", null).order("completed_at", { ascending: false }).limit(limit),
    db.from("accolade_events").select("id, created_at, accolades(name, is_enabled)").eq("student_id", studentId).eq("event", "awarded").order("id", { ascending: false }).limit(limit),
    loadEvolutions(studentId),
  ]);
  type Paper = { title: string; subjects: { name: string } | null } | null;
  const out: Activity[] = [];
  for (const r of (viewed.data ?? []) as unknown as { paper_id: string; first_viewed_at: string; papers: Paper }[])
    if (r.papers) out.push({ key: `v${r.paper_id}`, at: r.first_viewed_at, kind: "viewed", text: r.papers.title, detail: `Viewed · ${r.papers.subjects?.name ?? ""}` });
  for (const r of (completed.data ?? []) as unknown as { paper_id: string; completed_at: string; papers: Paper }[])
    if (r.papers) out.push({ key: `c${r.paper_id}`, at: r.completed_at, kind: "completed", text: r.papers.title, detail: `Completed · ${r.papers.subjects?.name ?? ""}` });
  for (const r of (awards.data ?? []) as unknown as { id: number; created_at: string; accolades: { name: string; is_enabled: boolean } | null }[])
    if (r.accolades?.is_enabled) out.push({ key: `a${r.id}`, at: r.created_at, kind: "accolade", text: r.accolades.name, detail: "Accolade earned" });
  for (const e of evolutions) if (e.cls !== "bronze") out.push({ key: `e${e.cls}`, at: e.at, kind: "evolution", text: `${CLASS_STYLE[e.cls].name.charAt(0)}${CLASS_STYLE[e.cls].name.slice(1).toLowerCase()} card`, detail: "Card evolved" });
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

/** Announcements currently showing (empty before announcements.sql has been run). */
export async function loadAnnouncements(): Promise<Announcement[]> {
  const now = new Date().toISOString();
  const { data } = await createAdminClient()
    .from("announcements")
    .select("id, title, body, pinned, created_at")
    .or(`expires_at.is.null,expires_at.gt."${now}"`)
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(5);
  return (data ?? []) as Announcement[];
}
