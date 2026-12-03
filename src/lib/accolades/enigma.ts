import "server-only";
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  canonical,
  completesCondition,
  generateCondition,
  isAchievable,
  signature,
  type Condition,
  type EnigmaEvent,
  type World,
} from "./enigma-core";

/*
 * The Enigma — secure server side.
 *
 * - Each student's path is stored ONLY encrypted (AES-256-GCM). The key is derived on the
 *   server from the secret server key and is never stored in the database, so database
 *   rows (visible to the project owner in Supabase) contain only ciphertext.
 * - path_hash is a keyed HMAC of the path, used only to guarantee uniqueness.
 * - Nothing here ever logs, returns or throws a path or its parameters.
 * - Browser-side interactions arrive as server-signed, expiring, single-use tokens, so they
 *   cannot be forged, replayed or counted twice.
 */

export const ENIGMA_ID = "enigma";
const TOKEN_TTL_MS = 2 * 60 * 60 * 1000;
const RECENT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const RECENT_MAX = 30;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 25; // must stay below RECENT_MAX so the limit can actually trigger

function keys() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Server key missing");
  const derive = (info: string) => Buffer.from(hkdfSync("sha256", secret, "hitesh-sir-enigma-v1", info, 32));
  return { enc: derive("encrypt"), mac: derive("hash"), tok: derive("token") };
}

export function encrypt(data: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keys().enc, iv);
  const ct = Buffer.concat([cipher.update(JSON.stringify(data), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
}

export function decrypt<T>(box: string | null): T | null {
  if (!box) return null;
  try {
    const [v, iv, tag, ct] = box.split(".");
    if (v !== "v1") return null;
    const d = createDecipheriv("aes-256-gcm", keys().enc, Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return JSON.parse(Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8")) as T;
  } catch {
    return null; // wrong key or tampered: treated as "no path" and safely replaced
  }
}

const pathHash = (c: Condition) => createHmac("sha256", keys().mac).update(canonical(c)).digest("hex");
const secureRng = () => randomInt(0, 2 ** 31) / 2 ** 31;

type PathRow = { student_id: string; path_cipher: string; path_hash: string; recent_cipher: string | null; version: number; earned_at: string | null };

async function loadWorlds() {
  const db = createAdminClient();
  const [{ data: students }, { data: papers }, { data: accolades }] = await Promise.all([
    db.from("profiles").select("id").eq("role", "student").eq("status", "active").eq("must_change_password", false),
    db.from("papers").select("id, subject_id"),
    db.from("accolades").select("id").eq("is_enabled", true).eq("secret", false),
  ]);
  const ids = (students ?? []).map((s) => s.id as string);
  const base = { papers: (papers ?? []) as World["papers"], accolades: (accolades ?? []).map((a) => a.id as string) };
  return { ids, worldFor: (self: string): World => ({ self, ...base, others: ids.filter((i) => i !== self) }) };
}

/**
 * Makes sure every eligible student (active, password set) has a valid, unique path.
 * Missing, unreadable or no-longer-possible paths (e.g. a PDF was deleted) are replaced
 * quietly. Students who already found theirs keep it. Idempotent.
 */
export async function ensureEnigmaPaths(): Promise<{ assigned: number }> {
  const db = createAdminClient();
  const { ids, worldFor } = await loadWorlds();
  const { data } = await db.from("enigma_paths").select("student_id, path_cipher, path_hash, recent_cipher, version, earned_at");
  const rows = new Map(((data ?? []) as PathRow[]).map((r) => [r.student_id, r]));
  const usedCanonical = new Set<string>();
  const usedSignatures = new Set<string>();
  const needs: string[] = [];
  for (const id of ids) {
    const row = rows.get(id);
    if (row?.earned_at) continue;
    const c = row ? decrypt<Condition>(row.path_cipher) : null;
    if (c && isAchievable(c, worldFor(id))) {
      usedCanonical.add(canonical(c));
      usedSignatures.add(signature(c));
    } else needs.push(id);
  }
  let assigned = 0;
  for (const id of needs) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const c = generateCondition(secureRng, worldFor(id), usedCanonical, usedSignatures);
      if (!c) break; // nothing achievable right now (e.g. no PDFs yet); retried on the next run
      const { error } = await db.from("enigma_paths").upsert(
        { student_id: id, path_cipher: encrypt(c), path_hash: pathHash(c), recent_cipher: null, version: 0, assigned_at: new Date().toISOString(), earned_at: null },
        { onConflict: "student_id" },
      );
      if (!error) {
        usedCanonical.add(canonical(c));
        usedSignatures.add(signature(c));
        assigned++;
        break;
      }
      // a hash collision (path already used) -> try another one
    }
  }
  // Housekeeping: used tokens only matter while tokens can still be valid.
  await db.from("enigma_used_tokens").delete().lt("used_at", new Date(Date.now() - 2 * TOKEN_TTL_MS).toISOString());
  return { assigned };
}

async function award(studentId: string) {
  const db = createAdminClient();
  const now = new Date().toISOString();
  const { error } = await db.from("student_accolades").insert({
    student_id: studentId, accolade_id: ENIGMA_ID, is_active: true, first_earned_at: now, last_earned_at: now, times_earned: 1, updated_at: now,
  });
  if (error) return false; // already earned (primary key) -> never twice
  await db.from("accolade_events").insert({ student_id: studentId, accolade_id: ENIGMA_ID, event: "awarded", via: "automatic", reason: "A secret path was discovered." });
  await db.from("enigma_paths").update({ earned_at: now, recent_cipher: null }).eq("student_id", studentId);
  // Other accolades (e.g. The Collector) may now apply.
  const { runAccoladeEngine } = await import("./engine");
  await runAccoladeEngine({ wait: true });
  return true;
}

/** Records one genuine action for a student and awards The Enigma if it completes their path. */
export async function recordEnigmaEvent(studentId: string, event: EnigmaEvent): Promise<{ unlocked: boolean }> {
  try {
    const db = createAdminClient();
    const { data: def } = await db.from("accolades").select("is_enabled").eq("id", ENIGMA_ID).maybeSingle();
    if (!def?.is_enabled) return { unlocked: false };

    for (let attempt = 0; attempt < 4; attempt++) {
      let { data: row } = await db
        .from("enigma_paths")
        .select("student_id, path_cipher, path_hash, recent_cipher, version, earned_at")
        .eq("student_id", studentId)
        .maybeSingle<PathRow>();
      if (!row) {
        await ensureEnigmaPaths(); // new student: give them their path now
        ({ data: row } = await db.from("enigma_paths").select("student_id, path_cipher, path_hash, recent_cipher, version, earned_at").eq("student_id", studentId).maybeSingle<PathRow>());
        if (!row) return { unlocked: false };
      }
      if (row.earned_at) return { unlocked: false };
      const condition = decrypt<Condition>(row.path_cipher);
      if (!condition) return { unlocked: false };

      const now = event.t;
      const recent = (decrypt<EnigmaEvent[]>(row.recent_cipher) ?? []).filter((e) => now - e.t < RECENT_MAX_AGE_MS);
      if (recent.filter((e) => now - e.t < RATE_WINDOW_MS).length >= RATE_MAX) return { unlocked: false }; // flooding: ignored
      const next = [...recent, event].slice(-RECENT_MAX);

      // Optimistic update: if two actions arrive together, one retries with the fresh list.
      const { data: saved } = await db
        .from("enigma_paths")
        .update({ recent_cipher: encrypt(next), version: row.version + 1 })
        .eq("student_id", studentId)
        .eq("version", row.version)
        .select("student_id");
      if (!saved?.length) continue;

      if (completesCondition(condition, next, studentId)) return { unlocked: await award(studentId) };
      return { unlocked: false };
    }
    return { unlocked: false };
  } catch {
    return { unlocked: false }; // never reveal anything about paths through errors
  }
}

// ------------------------------------------------------------------ signed interaction tokens

type TokenPayload = { u: string; k: "badge" | "visit" | "mark" | "page"; o: string; a?: string; x: number; n: string };

function sign(body: string) {
  return createHmac("sha256", keys().tok).update(body).digest("base64url");
}

/** Token proving the server showed `viewer` this accolade (or collection). Embedded in the page. */
export function interactionToken(viewer: string, kind: TokenPayload["k"], owner: string, accolade?: string): string {
  const payload: TokenPayload = { u: viewer, k: kind, o: owner, ...(accolade ? { a: accolade } : {}), x: Date.now() + TOKEN_TTL_MS, n: randomBytes(12).toString("base64url") };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body)}`;
}

/** Badge tokens for one viewer: tokens[ownerId][accoladeId]. */
export function badgeTokens(viewer: string, cards: Record<string, { id: string }[]>): Record<string, Record<string, string>> {
  return Object.fromEntries(
    Object.entries(cards).map(([owner, list]) => [owner, Object.fromEntries(list.map((c) => [c.id, interactionToken(viewer, "badge", owner, c.id)]))]),
  );
}

/**
 * Accepts a token sent back by the browser when the student actually opens an accolade
 * or a collection. Rejects forged, expired, someone-else's and already-used tokens.
 */
export async function acceptInteraction(viewer: string, token: string): Promise<{ unlocked: boolean }> {
  try {
    const [body, mac] = String(token).split(".");
    if (!body || !mac) return { unlocked: false };
    const expected = Buffer.from(sign(body));
    const given = Buffer.from(mac);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { unlocked: false };
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TokenPayload;
    if (p.u !== viewer || Date.now() > p.x) return { unlocked: false };
    if (p.k === "mark") return await (await import("./veiled")).recordMark(viewer, p.o); // may be used again
    if (p.k === "page") {
      if (p.o === "r" || p.o === "p") await (await import("./tracking")).saveVisit(viewer, p.o);
      return { unlocked: false };
    }
    const { error } = await createAdminClient().from("enigma_used_tokens").insert({ nonce: p.n, student_id: viewer });
    if (error) return { unlocked: false }; // replay / double click / refresh: counted once only
    const t = Date.now();
    const event: EnigmaEvent = p.k === "badge" ? { k: "badge", a: p.a ?? "", o: p.o, t } : { k: "visit", o: p.o, t };
    return await recordEnigmaEvent(viewer, event);
  } catch {
    return { unlocked: false };
  }
}
