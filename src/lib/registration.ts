import { EMAIL_PATTERN } from "@/lib/format";

/* The rules for a new registration, shared by the form (instant messages) and the server (the
   real check). */

export type RegistrationField = "full_name" | "email" | "username" | "password" | "confirm";
export type RegistrationErrors = Partial<Record<RegistrationField, string>>;
export type Registration = Record<RegistrationField, string>;

/** Same rules everywhere a password is chosen. */
export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "Your password must be at least 8 characters long.";
  if (new TextEncoder().encode(password).length > 72) return "Your password must be 72 characters or fewer.";
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return "Use at least one letter and one number.";
  return null;
}

export function checkRegistration(r: Registration): RegistrationErrors {
  const e: RegistrationErrors = {};
  if (!r.full_name) e.full_name = "Please enter your full name.";
  else if (r.full_name.length < 2 || r.full_name.length > 120) e.full_name = "Your name must be 2 to 120 characters.";
  if (!r.email) e.email = "Please enter your email address.";
  else if (!EMAIL_PATTERN.test(r.email) || r.email.length > 254) e.email = "Please enter a valid email address.";
  if (!r.username) e.username = "Please choose a User ID.";
  else if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,29}$/.test(r.username))
    e.username = "Use 3 to 30 letters, numbers, dots, dashes or underscores, starting with a letter or number.";
  if (!r.password) e.password = "Please create a password.";
  else {
    const p = passwordProblem(r.password);
    if (p) e.password = p;
  }
  if (!r.confirm) e.confirm = "Please type your password again.";
  else if (r.confirm !== r.password) e.confirm = "The two passwords do not match.";
  return e;
}

/** Tidies what was typed. Passwords are never changed. */
export function readRegistration(form: FormData): Registration {
  const text = (k: string) => String(form.get(k) ?? "");
  return {
    full_name: text("full_name").trim().replace(/\s+/g, " "),
    email: text("email").trim().toLowerCase(),
    username: text("username").trim(),
    password: text("password"),
    confirm: text("confirm"),
  };
}
