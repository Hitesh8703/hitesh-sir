import { AppHeader } from "@/components/app-header";
import { CredentialsProvider } from "@/components/credentials";
import { CardLive } from "@/components/card-live";
import { requireAdmin } from "@/lib/auth";
import { adminLinks } from "@/lib/nav";
import { createClient } from "@/lib/supabase/server";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await requireAdmin();
  const supabase = await createClient();
  const { count: pending } = await supabase
    .from("applications")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader
        home="/admin"
        name={profile.full_name || "Hitesh"}
        badge="Administrator"
        links={adminLinks(pending ?? 0)}
      />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <CredentialsProvider>{children}</CredentialsProvider>
        <CardLive />
      </main>
    </div>
  );
}
