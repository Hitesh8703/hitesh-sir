import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { AccoladeToasts } from "@/components/accolade-toasts";
import { CardLive } from "@/components/card-live";
import { isAdmin, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { StudentShell } from "@/components/student-shell";
import { adminLinks } from "@/lib/nav";
import { countUnseenAccoladeEvents } from "@/lib/accolades/notify";

/** Accolade collections are visible to every approved account (students and Hitesh). */
export default async function AccoladesLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requireUser();
  if (profile.must_change_password) redirect("/set-password");
  const admin = isAdmin(profile);

  if (!admin) {
    const unseen = await countUnseenAccoladeEvents(user.id);
    return (
      <StudentShell name={profile.full_name || profile.email}>
        {children}
        <AccoladeToasts unseen={unseen} />
        <CardLive />
      </StudentShell>
    );
  }

  const supabase = await createClient();
  const { count } = await supabase.from("applications").select("id", { count: "exact", head: true }).eq("status", "pending");
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader home="/admin" name={profile.full_name || profile.email} badge="Administrator" links={adminLinks(count ?? 0)} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <CardLive />
    </div>
  );
}
