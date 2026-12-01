import { AppHeader } from "@/components/app-header";
import { AccoladeToasts } from "@/components/accolade-toasts";
import { CardLive } from "@/components/card-live";
import { requireStudent } from "@/lib/auth";
import { STUDENT_LINKS } from "@/lib/nav";
import { countUnseenAccoladeEvents } from "@/lib/accolades/notify";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requireStudent();
  const unseen = await countUnseenAccoladeEvents(user.id);

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader home="/dashboard" name={profile.full_name || profile.email} links={STUDENT_LINKS} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>
      <AccoladeToasts unseen={unseen} />
      <CardLive />
    </div>
  );
}
