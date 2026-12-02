"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { signUp } from "./actions";
import { FormAlert } from "@/components/form-bits";
import { checkRegistration, readRegistration, type RegistrationErrors, type RegistrationField } from "@/lib/registration";

const FIELDS: { name: RegistrationField; label: string; hint?: string; autoComplete: string; type: string; placeholder?: string; max: number }[] = [
  { name: "full_name", label: "Full name", autoComplete: "name", type: "text", placeholder: "e.g. Priya Sharma", max: 120 },
  { name: "email", label: "Email address", autoComplete: "email", type: "email", placeholder: "you@example.com", max: 254, hint: "You will log in with this email." },
  { name: "username", label: "User ID", autoComplete: "off", type: "text", placeholder: "e.g. priya.s", max: 30, hint: "3 to 30 letters, numbers, dots, dashes or underscores. Must be unique." },
  { name: "password", label: "Password", autoComplete: "new-password", type: "password", max: 72, hint: "At least 8 characters, with at least one letter and one number." },
  { name: "confirm", label: "Confirm password", autoComplete: "new-password", type: "password", max: 72 },
];

const never = () => () => {};

export function SignUpForm() {
  // Until the page is ready, the form must not send itself the plain browser way.
  const ready = useSyncExternalStore(never, () => true, () => false);
  const [state, send, pending] = useActionState(signUp, null);
  const form = useRef<HTMLFormElement>(null);
  const sending = useRef(false); // two very quick presses arrive before "pending" is drawn
  const [errors, setErrors] = useState<RegistrationErrors>({});
  const [show, setShow] = useState(false);
  const [seen, setSeen] = useState(state);
  const done = useRef<HTMLHeadingElement>(null);

  if (seen !== state) {
    setSeen(state);
    setErrors(state?.fields ?? {});
  }
  useEffect(() => {
    sending.current = false;
    if (state?.done) {
      done.current?.focus();
      window.scrollTo({ top: 0 });
    } else if (state?.fields) focusFirst(form.current, state.fields);
  }, [state]);

  /** Checks a field when it is left, so messages appear next to it and not too early. */
  function checkOne(name: RegistrationField) {
    if (!form.current) return;
    const r = readRegistration(new FormData(form.current));
    if (!r[name]) return;
    const all = checkRegistration(r);
    setErrors((e) => {
      const next = { ...e };
      // Keep what the server said about a value that has not been changed since.
      if (all[name]) next[name] = all[name];
      if (name === "password" && r.confirm) next.confirm = all.confirm;
      return next;
    });
  }

  if (state?.done) {
    return (
      <div className="card p-6 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12.5 10 17.5 19 7" />
          </svg>
        </span>
        <h2 ref={done} tabIndex={-1} className="mt-4 font-display text-2xl font-semibold outline-none">
          Registration Successful
        </h2>
        <p className="mt-3 leading-relaxed text-ink-600">
          Your account has been created and is awaiting approval from Hitesh. You will be able to log in once your registration is approved.
        </p>
        <Link href="/login" className="btn btn-primary btn-lg mt-6 w-full">
          Return to Login
        </Link>
      </div>
    );
  }

  return (
    <>
      <form
        ref={form}
        method="post" // never puts what was typed in the address
        noValidate
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (pending || sending.current) return;
          const data = new FormData(e.currentTarget);
          const problems = checkRegistration(readRegistration(data));
          setErrors(problems);
          if (Object.keys(problems).length) return focusFirst(e.currentTarget, problems);
          sending.current = true;
          startTransition(() => send(data));
        }}
      >
        <FormAlert state={state?.error ? { error: state.error } : null} />
        {FIELDS.map((f) => {
          const error = errors[f.name];
          const about = [error && `${f.name}-error`, f.hint && `${f.name}-hint`].filter(Boolean).join(" ");
          return (
            <div key={f.name}>
              <div className="flex items-center justify-between">
                <label htmlFor={f.name} className="label">
                  {f.label}
                </label>
                {f.name === "password" && (
                  <button type="button" aria-pressed={show} onClick={() => setShow((s) => !s)} className="-my-2 mb-0 px-1 py-2 text-xs font-medium text-ink-600 hover:text-ink-900">
                    {show ? "Hide passwords" : "Show passwords"}
                  </button>
                )}
              </div>
              <input
                id={f.name}
                name={f.name}
                type={f.type === "password" && show ? "text" : f.type}
                autoComplete={f.autoComplete}
                autoCapitalize={f.name === "full_name" ? "words" : "none"}
                spellCheck={false}
                required
                maxLength={f.max}
                placeholder={f.placeholder}
                className={`input ${error ? "border-red-700!" : ""}`}
                aria-invalid={!!error}
                aria-describedby={about || undefined}
                onBlur={() => checkOne(f.name)}
                onChange={() => errors[f.name] && setErrors((e) => ({ ...e, [f.name]: undefined }))}
              />
              {error && (
                <p id={`${f.name}-error`} role="alert" className="mt-1.5 text-sm text-red-700">
                  {error}
                </p>
              )}
              {f.hint && (
                <p id={`${f.name}-hint`} className="mt-1.5 text-xs text-ink-500">
                  {f.hint}
                </p>
              )}
            </div>
          );
        })}

        {/* Honeypot: hidden from people, catches spam bots. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label htmlFor="website">Website</label>
          <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
        </div>

        <button type="submit" disabled={pending || !ready} className="btn btn-gold btn-lg w-full">
          {pending ? (
            <>
              <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
              Creating your account
            </>
          ) : (
            "Sign Up"
          )}
        </button>
      </form>
      <p className="mt-8 text-sm text-ink-600">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-ink-900 underline decoration-gold-500 underline-offset-4">
          Log in
        </Link>
      </p>
    </>
  );
}

function focusFirst(form: HTMLFormElement | null, errors: RegistrationErrors) {
  const first = FIELDS.find((f) => errors[f.name]);
  if (first) form?.querySelector<HTMLInputElement>(`[name=${first.name}]`)?.focus();
}
