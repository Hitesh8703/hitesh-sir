"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal, useFormStatus } from "react-dom";
import type { ActionState } from "@/lib/types";

/**
 * A submit button that shows a "working…" label while the form is sending. With a
 * confirmMessage it first asks in a dialog; with confirmType as well, the person must type
 * that text exactly before the (irreversible) action can go ahead.
 */
export function SubmitButton({
  children,
  pendingText = "Please wait…",
  className = "btn btn-primary",
  confirmMessage,
  confirmType,
}: {
  children: React.ReactNode;
  pendingText?: string;
  className?: string;
  confirmMessage?: string;
  confirmType?: string;
}) {
  const { pending } = useFormStatus();
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={button}
        type="submit"
        disabled={pending}
        className={className}
        aria-haspopup={confirmMessage ? "dialog" : undefined}
        onClick={(e) => {
          if (!confirmMessage) return;
          // Let the browser point out missing fields before asking anything.
          if (button.current?.form && !button.current.form.checkValidity()) return;
          e.preventDefault();
          setAsking(true);
        }}
      >
        {pending ? (
          <>
            <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
            {pendingText}
          </>
        ) : (
          children
        )}
      </button>
      {asking && confirmMessage && (
        <ConfirmDialog
          message={confirmMessage}
          label={children}
          danger={/btn-danger/.test(className)}
          mustType={confirmType}
          onCancel={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            button.current?.form?.requestSubmit(button.current); // submits without another click event
          }}
        />
      )}
    </>
  );
}

/** Asks before something important happens. The safe choice is focused first. */
export function ConfirmDialog({
  message,
  label,
  danger = false,
  mustType,
  onCancel,
  onConfirm,
}: {
  message: string;
  label: React.ReactNode;
  danger?: boolean;
  mustType?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);
  const ready = !mustType || typed.trim() === mustType.trim();
  // Placed on the page body, so pressing Enter in it can never submit the form behind it.
  return createPortal(
    <dialog
      ref={ref}
      role="alertdialog"
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === ref.current) onCancel();
      }}
      className={`m-auto w-[min(92vw,26rem)] rounded-2xl border bg-white p-0 text-ink-900 shadow-2xl backdrop:bg-black/75 ${danger ? "border-red-200" : "border-ink-300"}`}
    >
      <div className="max-h-[85dvh] space-y-4 overflow-y-auto p-5 sm:p-6">
        <p id={id} className="text-base leading-relaxed wrap-anywhere">
          {message}
        </p>
        {mustType && (
          <label className="block text-sm text-ink-700">
            To confirm, type <strong className="text-ink-900 wrap-anywhere">{mustType}</strong>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="input mt-1.5" />
          </label>
        )}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <button type="button" autoFocus onClick={onCancel} className="btn btn-outline min-h-12">
            Cancel
          </button>
          <button
            type="button"
            disabled={!ready}
            onClick={onConfirm}
            className={`btn min-h-12 px-3 ${danger ? "bg-[#b3403f] text-[#fff] hover:bg-[#c34c4a]" : "btn-primary"}`}
          >
            {label}
          </button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

/** Shows the success / warning / error message returned by a form action. */
export function FormAlert({ state }: { state: ActionState }) {
  if (!state) return null;
  if (state.error)
    return (
      <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
        {state.error}
      </p>
    );
  if (state.warning)
    return (
      <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        {state.warning}
      </p>
    );
  if (state.success)
    return (
      <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        {state.success}
      </p>
    );
  return null;
}
