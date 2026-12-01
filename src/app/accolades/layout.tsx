import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { AccoladeToasts } from "@/components/accolade-toasts";
import { CardLive } from "@/components/card-live";
import { isAdmin, requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { STUDENT_LINKS, adminLinks } from "@/lib/nav";
import { countUnseenAccoladeEvents } from "@/lib/accolades/notify";

/** Accolade collections are visible to every approved account (students and Hitesh). */
export default async function AccoladesLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requireUser();
  if (profile.must_change_password) redirect("/set-password");
  const admin = isAdmin(profile);

  let links = STUDENT_LINKS;
  let unseen = 0;
  if (admin) {
    const supabase = await createClient();
    const { count } = await supabase.from("applications").select("id", { count: "exact", head: true }).eq("status", "pending");
    links = adminLinks(count ?? 0);
  } else {
    unseen = await countUnseenAccoladeEvents(user.id);
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader
        home={admin ? "/admin" : "/dashboard"}
        name={profile.full_name || profile.email}
        badge={admin ? "Administrator" : undefined}
        links={links}
      />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      {!admin && <AccoladeToasts unseen={unseen} />}
      <CardLive />
    </div>
  );
}
