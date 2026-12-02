import "server-only";
import { cache } from "react";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * Safe reuse of class-wide calculations (leaderboards, accolade board, cards).
 *
 * The database keeps a version number that changes whenever any input to these results
 * changes (performance-1.sql). A result is reused only while that number is the same, so it
 * can never be out of date, and every page still checks the visitor first. Only data that is
 * the same for every verified member lives here: nothing belonging to one visitor's session.
 * Results that also depend on the clock (deadlines, semester end) expire after a short time.
 */

type State = { v: number; initialized_at: string | null; last_run_at: string | null; due: boolean };
const FRESH_MS = 45_000; // after this, unchanged results are recalculated in the background
const MAX_AGE_MS = 10 * 60_000; // and never shown beyond this age

type Entry = { v: number; at: number; value: Promise<unknown>; renewing?: boolean };
const store: Map<string, Entry> = ((globalThis as { __hsClassData?: Map<string, Entry> }).__hsClassData ??= new Map());

/** The portal's current state, read once per request (null before performance-1.sql). */
export const portalState = cache(async (): Promise<State | null> => {
  const db = createAdminClient();
  const { data, error } = await db.rpc("portal_state");
  if (error || !data) return null;
  let state = data as State;
  if (state.due) {
    // A semester's start date has arrived: the database switches it, once and safely.
    await db.rpc("apply_due_semesters");
    const again = await db.rpc("portal_state");
    if (again.data) state = again.data as State;
  }
  const ageMs = state.last_run_at ? Date.now() - Date.parse(state.last_run_at) : Infinity;
  if (state.initialized_at && ageMs > 10 * 60_000) {
    // Safety net: re-check accolades after the page is sent; live updates show any change.
    after(async () => {
      const { runAccoladeEngine } = await import("@/lib/accolades/engine");
      await runAccoladeEngine();
    });
  }
  return state;
});

/** Runs `compute`, or reuses its last result when nothing in the database has changed since. */
export async function versioned<T>(key: string, compute: () => Promise<T>, usable: (value: T) => boolean = () => true): Promise<T> {
  // The version is read BEFORE the data, so a result can be newer than its label, never older.
  const state = await portalState();
  if (!state) return compute();
  const hit = store.get(key);
  if (hit && hit.v === state.v) {
    const age = Date.now() - hit.at;
    if (age < FRESH_MS) return hit.value as Promise<T>;
    if (age < MAX_AGE_MS) {
      // Same data; only clock-based details (a deadline just passing) could differ. Show it
      // now, and bring it up to date for the next view.
      if (!hit.renewing) {
        hit.renewing = true;
        after(async () => {
          try {
            const value = await compute();
            if (usable(value) && store.get(key) === hit) store.set(key, { v: hit.v, at: Date.now(), value: Promise.resolve(value) });
          } finally {
            hit.renewing = false;
          }
        });
      }
      return hit.value as Promise<T>;
    }
  }
  // Simultaneous visitors share one calculation instead of each starting their own.
  const value = compute();
  const entry: Entry = { v: state.v, at: Date.now(), value };
  store.set(key, entry);
  const drop = () => {
    if (store.get(key) === entry) store.delete(key);
  };
  value.then((r) => usable(r) || drop(), drop);
  return value;
}
