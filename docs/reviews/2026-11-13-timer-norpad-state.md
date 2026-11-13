# Timer and NorPad state recovery — 13 November 2026

Opening Timer the next day could complete an expired focus timer and leave its
five-minute break selected. NorPad's folder expansion lived only in NotesList
component state and disappeared on route changes. View-only note selection was
also restored from an older server snapshot, rather than the account's local view.

## Resulting behavior

- Timer keeps a cycle date. A previous-day idle/paused cycle opens as a full focus
  session with zero cycle dots. An expired completed focus is credited to its
  original deadline day exactly once; its old break and completion alert do not
  carry into today. An actively running session may cross midnight uninterrupted.
- Changing the study topic or daily hours starts a fresh focus cycle and clears
  the current completion. Unchanged/invalid goals do not discard progress.
  Changing hours during a paused session requires confirmation. New study session
  also allows starting a different topic from a break; interrupting a started
  session is confirmed. Completed history/totals remain intact; unfinished time
  does not earn credit.
- The shared runtime merge includes the cycle date and daily hours with the rest
  of the timer's state, so conflicts cannot combine a goal from one cycle with a
  running clock from another. Partial legacy settings receive duration defaults. A synced stale runtime
  cannot credit a history record that has already been saved.
- Notebook expansion persists locally under the current account's existing pad
  key. Selecting a page reveals its parent, including deep links and moved pages.
  Other explicitly collapsed notebooks remain collapsed. Deleted IDs are removed.
  These UI preferences are not uploaded as document content or copied across users.
- A valid local view-only selection is restored on reopening. A pending workspace
  conflict/recovered copy keeps its merged selection instead. A remote document
  update does not replace the local view with another device's selection.

## Compatible rollout

The backend accepts an optional ISO calendar date `timer.sessionDay` and advertises
`timerSessionDay: true` on workspace responses. The frontend sends the date only
when that capability is present, so an older backend's strict workspace validator
continues accepting saves during deployment. Cached bases retain the capability
for offline use. The first supported read queues a missing cycle date even without
a document edit; subsequent date-only changes also sync. Older clients may omit the optional date. There is no database
migration or history truncation.

Legacy snapshots without a cycle date infer it from an actual deadline or prior
focus history when a break/cycle is selected. With no evidence of a past cycle,
the app does not guess that an undated paused focus belongs to yesterday.

## Verification and scope

The real Timer store tests cover new-day running/paused/idle restoration, midnight
crossing, per-day credit, no duplicate history, task/hour reset, unchanged goals,
legacy snapshots and reloads. Workspace tests cover old/new capability responses,
offline reconstruction, account-specific folders/selection and concurrent edits.
Backend tests validate real ISO dates, optional legacy payloads and rejected data
leaving saved work intact.

Browser checks use actual local Django/PostgreSQL/Redis and five owned synthetic
accounts at 1440 and 390 px. They cover route return, reload, offline navigation,
identical notebook IDs across accounts, paused-goal cancel/confirm, new-topic
confirmation and a running timer crossing midnight. The browser clock is set to
Asia/Tashkent for date-boundary cases. No production accounts are changed.

Screenshots, setup and browser harness are in
`/workspace/design-review/state-recovery-nov13/`. The related review covers Timer,
NorPad, workspace sync, history/account boundaries and offline navigation, not
an exhaustive audit of every Messenger/course/provider flow. Existing frontend
regression suites and the full Django suite remain required for release.

Local release checks passed: all 384 Django tests, all 34 frontend regression
scripts, production build and lint. Lint retains the existing unrelated
`ruby/Answer.tsx` warning; the production bundle-size warning is unchanged.
The final real-backend browser run passed all recorded scenarios, including focus
return to the daily-goal opener after confirmation.
