"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateTempPassword } from "@/lib/password";
import type { ActionState, Application } from "@/lib/types";

export async function approveApplication(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");

  const supabase = await createClient();
  const { data: app } = await supabase
    .from("applications")
    .select("id, full_name, email, status, account_id")
    .eq("id", id)
    .single<Pick<Application, "id" | "full_name" | "email" | "status" | "account_id">>();

  if (!app) return { error: "Application not found." };
  if (app.status !== "pending") return { error: "This application has already been reviewed." };

  if (app.account_id) return approveRegistration(app);

  // An earlier application (before Sign Up): no password was chosen, so one is made.
  // Mark it as approved FIRST so a double-click can't create two accounts.
  const { data: claimed } = await supabase
    .from("applications")
    .update({ status: "approved", reviewed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("id");
  if (!claimed?.length) return { error: "This application has already been reviewed." };

  const admin = createAdminClient();
  const tempPassword = generateTempPassword();

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: app.email,
    password: tempPassword,
    email_confirm: true,
    user_metadata: { full_name: app.full_name },
  });

  if (createError || !created.user) {
    // Put it back to pending so it can be retried.
    await supabase.from("applications").update({ status: "pending", reviewed_at: null }).eq("id", id);
    const exists = createError?.code === "email_exists" || /already/i.test(createError?.message ?? "");
    return {
      error: exists
        ? "An account with this email already exists. Check the Students page."
        : `Could not create the account: ${createError?.message ?? "unknown error"}`,
    };
  }

  // New students join the current semester, and must change the temporary password.
  await admin.rpc("apply_due_semesters"); // a semester whose start date has arrived
  const { data: term } = await admin.from("academic_terms").select("id").eq("is_current", true).maybeSingle<{ id: string }>();
  const { error: profileError } = await admin.from("profiles").upsert({
    id: created.user.id,
    email: app.email.toLowerCase(),
    full_name: app.full_name,
    must_change_password: true,
    status: "active",
    ...(term ? { term_id: term.id } : {}),
  });
  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id);
    await supabase.from("applications").update({ status: "pending", reviewed_at: null }).eq("id", id);
    return { error: "Could not create the account. Please try again." };
  }
  await supabase.from("applications").update({ student_id: created.user.id }).eq("id", id);

  revalidatePath("/admin", "layout");

  // The temporary password is returned to the admin's screen ONCE and is never stored.
  // Hitesh sends it to the student privately; they must change it at first login.
  return {
    success: `Approved. ${app.full_name}'s account is ready.`,
    credentials: { name: app.full_name, email: app.email, password: tempPassword },
  };
}

const APPROVE_PROBLEMS: Record<string, string> = {
  not_found: "Application not found.",
  already_reviewed: "This application has already been reviewed.",
  login_missing: "This registration was interrupted before it finished. Reject it, and ask the student to sign up again.",
  email_changed: "The login's email no longer matches this registration, so it was not approved.",
  email_taken: "An account with this email already exists. Check the Students page.",
  username_taken: "Another student already has this User ID.",
};

/** The student keeps the email, User ID and password they signed up with. One locked step in the database. */
async function approveRegistration(app: Pick<Application, "id" | "full_name">): Promise<ActionState> {
  await createAdminClient().rpc("apply_due_semesters"); // a semester whose start date has arrived
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("approve_registration", { p_id: app.id });
  if (error) {
    console.error("Approval failed:", error.code, error.message);
    return { error: "Could not approve this registration. Please try again." };
  }
  if (data !== "approved") return { error: APPROVE_PROBLEMS[data as string] ?? "Could not approve this registration." };
  revalidatePath("/admin", "layout");
  return { success: `Approved. ${app.full_name} can now log in with the email and password they signed up with.` };
}

export async function rejectApplication(
  _prev: ActionState,
  formData: FormData,
): Promise<ActionState> {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("applications")
    .update({ status: "rejected", reviewed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "This application has already been reviewed." };
  revalidatePath("/admin", "layout");
  return { success: "Application rejected." };
}

export async function deleteApplication(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const supabase = await createClient();
  const { data: app } = await supabase.from("applications").select("status, account_id").eq("id", id).maybeSingle<Pick<Application, "status" | "account_id">>();
  if (!app || app.status === "pending") return;
  if (app.status === "rejected" && app.account_id) {
    // Its login never had access. Removed too, so the email can be registered again.
    const admin = createAdminClient();
    const { data: profile, error: readError } = await admin.from("profiles").select("id").eq("id", app.account_id).maybeSingle();
    if (readError) return;
    if (!profile) {
      const { error } = await admin.auth.admin.deleteUser(app.account_id);
      if (error && error.code !== "user_not_found") return;
    }
  }
  await supabase.from("applications").delete().eq("id", id).neq("status", "pending");
  revalidatePath("/admin", "layout");
}
