import { AdminShell } from "@/components/admin-shell";
import { CredentialsProvider } from "@/components/credentials";
import { CardLive } from "@/components/card-live";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { profile, theme } = await requireAdmin();
  const supabase = await createClient();
  const { count: pending } = await supabase
    .from("applications")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");

  return (
    <AdminShell theme={theme} name={profile.full_name || "Hitesh"} pending={pending ?? 0}>
      <CredentialsProvider>{children}</CredentialsProvider>
      <CardLive />
    </AdminShell>
  );
}
