import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin-shell";
import { AccoladeToasts } from "@/components/accolade-toasts";
import { CardLive } from "@/components/card-live";
import { isAdmin, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StudentShell } from "@/components/student-shell";
import { countUnseenAccoladeEvents } from "@/lib/accolades/notify";

/** Accolade collections are visible to every approved account (students and Hitesh). */
export default async function AccoladesLayout({ children }: { children: React.ReactNode }) {
  const { user, profile, theme } = await requireUser();
  if (profile.must_change_password) redirect("/set-password");
  const admin = isAdmin(profile);

  if (!admin) {
    const unseen = await countUnseenAccoladeEvents(user.id);
    return (
      <StudentShell theme={theme} name={profile.full_name || profile.email}>
        {children}
        <AccoladeToasts unseen={unseen} />
        <CardLive />
      </StudentShell>
    );
  }

  const supabase = await createClient();
  const { count } = await supabase.from("applications").select("id", { count: "exact", head: true }).eq("status", "pending");
  return (
    <AdminShell theme={theme} name={profile.full_name || profile.email} pending={count ?? 0}>
      {children}
      <CardLive />
    </AdminShell>
  );
}
