import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { SECRET_ART } from "@/lib/accolades/secret-art.generated";

/**
 * Artwork of a secret accolade. Only for signed-in members, and only once at least one
 * student has earned it (Hitesh can always see it). Never cached publicly.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const art = SECRET_ART[name];
  const current = await getCurrentUser();
  if (!art || !current || current.profile.status !== "active" || current.profile.must_change_password) {
    return new NextResponse("Not found", { status: 404 });
  }
  if (!isAdmin(current.profile)) {
    const { count } = await createAdminClient()
      .from("student_accolades")
      .select("student_id", { count: "exact", head: true })
      .eq("accolade_id", name);
    if (!count) return new NextResponse("Not found", { status: 404 });
  }
  return new NextResponse(art, {
    headers: { "content-type": "image/svg+xml", "cache-control": "private, max-age=3600" },
  });
}
