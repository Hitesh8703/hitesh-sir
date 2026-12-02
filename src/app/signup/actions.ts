"use server";

import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSupabaseConfigured } from "@/lib/env";
import { checkRegistration, readRegistration, type RegistrationErrors } from "@/lib/registration";

export type SignUpState = { done?: true; error?: string; fields?: RegistrationErrors } | null;

const TRY_AGAIN = "Something went wrong while creating your account. Please try again.";
const EMAIL_USED = "This email is already registered. Please log in instead.";
const EMAIL_WAITING = "This email has already been registered and is awaiting approval from Hitesh.";
const USERNAME_USED = "This User ID is already taken. Please choose another.";

type Db = ReturnType<typeof createAdminClient>;

/**
 * Creates a login (Supabase Auth keeps the password, hashed) and a PENDING application.
 * A login alone gives no access at all: every page and database rule needs a profile, and only
 * approve_registration() in the database, run by Hitesh, creates one.
 *
 * The application row is written first: its unique indexes settle any race over the same
 * email or User ID, and it is removed again if the login cannot be created.
 */
export async function signUp(_prev: SignUpState, formData: FormData): Promise<SignUpState> {
  // Hidden "honeypot" field: real people leave it empty, spam bots fill it in.
  if (String(formData.get("website") ?? "").trim() !== "") return { done: true };

  const r = readRegistration(formData);
  const problems = checkRegistration(r);
  if (Object.keys(problems).length) return { fields: problems };
  if (!isSupabaseConfigured() || !process.env.SUPABASE_SECRET_KEY)
    return { error: "Sign up is not open yet. The portal is still being set up." };

  const db = createAdminClient();
  const taken = await findTaken(db, r.email, r.username);
  if (!taken) return { error: TRY_AGAIN };
  if (Object.keys(taken).length) return { fields: taken };

  const accountId = randomUUID();
  const { data: app, error } = await db
    .from("applications")
    .insert({ full_name: r.full_name, email: r.email, username: r.username, account_id: accountId })
    .select("id")
    .single<{ id: string }>();
  if (error || !app) {
    if (error?.code === "23505") return { fields: /username/.test(error.message) ? { username: USERNAME_USED } : { email: EMAIL_WAITING } };
    console.error("Registration could not be saved:", error?.code);
    return { error: TRY_AGAIN };
  }
  const undo = () => db.from("applications").delete().eq("id", app.id).eq("status", "pending");

  // Approved students hold their User ID in their profile: check again now that this one is reserved.
  const { data: owner, error: ownerError } = await db.from("profiles").select("id").ilike("username", exact(r.username)).limit(1);
  if (ownerError || owner?.length) {
    await undo();
    return ownerError ? { error: TRY_AGAIN } : { fields: { username: USERNAME_USED } };
  }

  // email_confirm: this portal sends no verification email; Hitesh's approval is the gate.
  const { error: createError } = await db.auth.admin.createUser({
    id: accountId,
    email: r.email,
    password: r.password,
    email_confirm: true,
    user_metadata: { full_name: r.full_name },
  });
  if (createError) {
    // After a lost reply the login may exist all the same: remove it, then the record.
    await db.auth.admin.deleteUser(accountId).catch(() => {});
    await undo();
    if (createError.code === "email_exists" || /already/i.test(createError.message)) return { fields: { email: EMAIL_USED } };
    if (createError.code === "weak_password") return { fields: { password: "That password is too weak. Please choose a stronger one." } };
    if (createError.code === "validation_failed" || createError.code === "email_address_invalid") return { fields: { email: "Please enter a valid email address." } };
    console.error("Registration login could not be created:", createError.code ?? createError.status);
    return { error: TRY_AGAIN };
  }
  return { done: true };
}

/** For a case-insensitive exact match: "_" and "%" must not act as wildcards. */
const exact = (text: string) => text.replace(/[\\%_]/g, "\\$&");

type Row = { id: string; email: string; username: string | null; status: string; account_id: string | null; created_at: string };

/** What is already in use, field by field (null: could not be checked). */
async function findTaken(db: Db, email: string, username: string): Promise<RegistrationErrors | null> {
  const waiting = () => db.from("applications").select("id, email, username, status, account_id, created_at").in("status", ["pending", "rejected"]);
  const [emails, names, appEmails, appNames] = await Promise.all([
    db.from("profiles").select("id").eq("email", email).limit(1),
    db.from("profiles").select("id").ilike("username", exact(username)).limit(1),
    waiting().ilike("email", exact(email)),
    waiting().ilike("username", exact(username)),
  ]);
  if (emails.error || names.error || appEmails.error || appNames.error) {
    console.error("Registration check failed:", (emails.error ?? names.error ?? appEmails.error ?? appNames.error)?.code);
    return null;
  }
  const out: RegistrationErrors = {};
  if (emails.data.length) out.email = EMAIL_USED;
  if (names.data.length) out.username = USERNAME_USED;
  const abandoned = new Set<string>();
  for (const a of new Map([...(appEmails.data as Row[]), ...(appNames.data as Row[])].map((x) => [x.id, x])).values())
    if (await clearedAbandoned(db, a)) abandoned.add(a.id);
  for (const a of appEmails.data as Row[]) {
    if (abandoned.has(a.id)) continue;
    // An earlier (before Sign Up) application that was declined does not stop a new registration.
    if (a.status === "rejected" && !a.account_id) continue;
    out.email = a.status === "pending" ? EMAIL_WAITING : "This email is already registered. Log in to see its status.";
  }
  if ((appNames.data as Row[]).some((a) => !abandoned.has(a.id))) out.username = USERNAME_USED;
  return out;
}

/** A registration interrupted before its login was made is cleared, so the person can try again. */
async function clearedAbandoned(db: Db, a: Row) {
  if (a.status !== "pending" || !a.account_id || Date.now() - Date.parse(a.created_at) < 120_000) return false;
  const { data, error } = await db.auth.admin.getUserById(a.account_id);
  if (data?.user || error?.code !== "user_not_found") return false;
  await db.from("applications").delete().eq("id", a.id).eq("status", "pending");
  return true;
}
