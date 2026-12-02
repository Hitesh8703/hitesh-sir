import { createClient } from "@/lib/supabase/server";
import { parseTheme } from "@/lib/theme";

/** Remembers the signed-in person's own light/dark choice with their own account. */
export async function POST(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response(null, { status: 403 });
  const pref = parseTheme(await request.json().catch(() => null));
  if (!pref) return new Response(null, { status: 400 });
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return new Response(null, { status: 401 });
  // A wrong clock must not make a choice win forever.
  const { error } = await supabase.auth.updateUser({ data: { theme: { theme: pref.theme, at: Math.min(pref.at, Date.now() + 60_000) } } });
  return new Response(null, { status: error ? 502 : 204 });
}
