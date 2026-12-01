# Accolades 48 — audit and implementation plan

Status (1 Dec 2026): rules, semesters, admin pages and backfill built and tested (160 unit tests).
The 16 new accolades are added SWITCHED OFF until their artwork is in public/accolades/<id>.png;
switching one on runs its historical backfill automatically.
Decisions taken (1 Dec 2026): The Last Piece = portal-wide · empty subjects are skipped in
"every subject" checks · the user generates a 2nd sheet for the 6 extra icons.

## 1. Audit (live data, 1 Dec 2026)

| Area | What exists today |
|---|---|
| Subjects | `subjects(id, name, description, created_at)`. No archive flag, no term, no cohort. 5 subjects: Accounts 16 QP + 1 SM, Statistics 4 + 1, Macro 9 + 3, OB 0 + 0, Marketing 1 + 0. |
| Resources | `papers.kind` = `question_paper` / `study_material`. 35 PDFs, none deleted yet. |
| Views | `paper_progress` one row per student+PDF; `first_viewed_at` is reliable from portal launch (16 Nov 2026). Only the *first* view is stored. Deleting a PDF cascades its progress rows away. |
| Completions | Server stamps `completed_at` (Vercel clock, never the device). `paper_completion_events` is append-only with `completed`/`uncompleted`, no FK to papers. 14 backfill rows (time taken from `completed_at`) + 40 live rows since 28 Nov. |
| Publications | `paper_publications` (survives deletion); `published_at` equals real upload time for every PDF. |
| Accolades | 33 rows (32 + secret Enigma). `student_accolades` (current state, `times_earned`), `accolade_events` (award/revoke history), engine lock, deadlines + audit. 12 active students, 51 award rows. |
| Subject link | The 5 mastery accolades are hard-coded in `SUBJECT_ACCOLADES` (evaluate.ts) and linked via `accolades.subject_id`. Every "all subjects" rule uses those 5 links. |
| Artwork | 32 hand-built SVG medals from `scripts/accolade-art.mjs` in `public/accolades/`. |
| RLS | Members read; only the server (secret key) writes accolades, cards, deadlines. |

**Limitations found**
- Nothing models semesters/cohorts; "term" is free text on deadlines only.
- OB has no PDFs, so today nobody can earn All-Rounder, Explorer, Scholar, Big Brain Energy, Jack of All Trades (fixed by the "skip empty subjects" decision).
- Only the first view is stored, so view-based rules use the first view time.
- Deleted PDFs lose their view/progress rows (cascade).

## 2. Architecture

### 2.1 Terms and subjects (additive SQL, `supabase/accolades-4.sql`)
- `academic_terms(id, name, starts_on, closed_at)`. Seeded: "Semester 3" (current).
- `term_subjects(term_id, subject_id)`. Seeded: Semester 3 = the 5 current subjects.
- `profiles.term_id` (nullable → falls back to the current term). All 12 students → Semester 3.
- `subjects.archived_at` (null = active).
- Closing a term stores `closed_at`; its subject set is frozen in `term_subjects` (never edited after close).
- **A student's eligible subjects** = subjects of their term that are not archived before the term closed **and** have at least one resource of the kind the rule needs.

### 2.2 Configurable mastery accolades
- Replace the hard-coded list with "every accolade where `category = 'Subject mastery'` and `subject_id` is set". The 5 existing ids/names/records stay untouched.
- New column `accolades.term_id`; admin form "Add mastery accolade" (subject, name, description, deadline, artwork upload to a public Supabase storage bucket `accolade-art`).
- Five-Star Student = all mastery accolades of the student's term.

### 2.3 Rules engine
- All 16 new rules are added to `evaluate.ts` (pure, unit-tested). The input gains terms, `first_viewed_at` and publications (already loaded).
- Shared **resource accounting**: unique PDF ids that currently exist. Deleted PDFs leave numerator and denominator together. Archived subjects stay counted for percentage rules (their PDFs still exist).
- Permanent awards store `context` jsonb (term + subject ids used) on `student_accolades`.
- First-N rules (Fresh Off the Press, Early Adopter) use the completion-event id order (database sequence), which is deterministic for simultaneous clicks.
- The Last Piece: replays the event log in id order and finds the event after which every eligible QP had at least one completer. One event per "coverage reached" moment; it can fire again if new uploads are later covered.

### 2.4 Backfill
Runs through the normal engine (idempotent upsert, `via = 'backfill'`, `retroactive = true`).
- Reliable: all counts, rolling windows, weekends, the 60-min and 24-h publication rules, first-N (events since 16 Nov, ordered by recorded time).
- Partly reliable: the 14 completions recorded before the log existed carry their real `completed_at`, but undo/redo before 28 Nov is unknown. First-N ordering among those 14 uses time, not id.
- Comeback Reader: only views from 16 Nov onward, which qualify after 7 full days.
- Not reconstructable: leaderboard transitions before 21 Nov (already handled by the existing engine).
- Admin-only audit report page `/admin/accolades/audit`: per student, the before/after awards, new permanent and new dynamic awards, and what could not be verified. The secret accolade is excluded.

### 2.5 Artwork
- 10 icons cut from sheet 1 and 6 from sheet 2 → `public/accolades/<id>.png`, 512×512, transparent, centred for a circular crop. Text plaques removed.

### 2.6 Security
- New tables: read for members, write only by the server; admin actions are logged in `accolade_admin_audit`.
- Enigma: unchanged. Limitation stays as before: the database owner (Supabase project) can technically see encrypted paths and the encryption key in Vercel, so secrecy is from the app, not from the infrastructure owner.

## 3. Testing
Extend `scratchpad/acc/test.mjs` with all 25 checks from the spec (thresholds 89.99/90/100, zero views, non-five subject counts, archived subjects, late joiners, concurrent first-N, rolling 24 h, IST weekends, Last Piece single winner, re-run idempotency), then live checks with temporary students.

## 4. Phases
1. SQL + engine + tests (can start before artwork).
2. Admin: terms & subjects, mastery accolade builder, audit report.
3. Artwork extraction (needs both sheets).
4. Backfill, live verification, deploy.
