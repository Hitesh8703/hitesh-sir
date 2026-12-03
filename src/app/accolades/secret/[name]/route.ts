import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { SECRET_ART } from "@/lib/accolades/secret-art.generated";

/**
 * Artwork of a secret accolade. A private one only for the student who earned it. Otherwise only for signed-in members, and only once at least one
 * student has earned it (Hitesh can always see it). Never cached publicly.
 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const current = await getCurrentUser();
  if (!current || current.profile.status !== "active" || current.profile.must_change_password) {
    return new NextResponse("Not found", { status: 404 });
  }
  const db = createAdminClient();
  const admin = isAdmin(current.profile);
  const art = Object.hasOwn(SECRET_ART, name) ? SECRET_ART[name] : undefined;
  if (!art) {
    if (!admin) {
      const { data: own } = await db.from("student_accolades").select("student_id").eq("student_id", current.user.id).eq("accolade_id", name).maybeSingle();
      if (!own) return new NextResponse("Not found", { status: 404 });
    }
    const { data } = await db.from("accolade_veiled").select("art").eq("accolade_id", name).maybeSingle<{ art: string }>();
    if (!data) return new NextResponse("Not found", { status: 404 });
    return new NextResponse(Buffer.from(data.art, "base64"), {
      headers: { "content-type": "image/webp", "cache-control": "private, max-age=3600" },
    });
  }
  if (!admin) {
    const { count } = await db
      .from("student_accolades")
      .select("student_id", { count: "exact", head: true })
      .eq("accolade_id", name);
    if (!count) return new NextResponse("Not found", { status: 404 });
  }
  return new NextResponse(art, {
    headers: { "content-type": "image/svg+xml", "cache-control": "private, max-age=3600" },
  });
}
