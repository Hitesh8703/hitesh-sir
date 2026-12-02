import { StudentShell } from "@/components/student-shell";
import { AccoladeToasts } from "@/components/accolade-toasts";
import { CardLive } from "@/components/card-live";
import { requireStudent } from "@/lib/auth";
import { countUnseenAccoladeEvents } from "@/lib/accolades/notify";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const { user, profile, theme } = await requireStudent();
  const unseen = await countUnseenAccoladeEvents(user.id);

  return (
    <StudentShell theme={theme} name={profile.full_name || profile.email}>
      {children}
      <AccoladeToasts unseen={unseen} />
      <CardLive />
    </StudentShell>
  );
}
