# Timer refactor plan and implementation

1. Move scheduling from the route into TimerRuntime, mounted once in MainLayout. Derive remaining time from an absolute deadline, flush on visibility/focus, preserve milliseconds through pauses, and stop at completion. A suspended browser catches up on its next tick.
2. Keep the module's state machine and dashboard aggregates in useTimerStore. Credit only naturally completed focus sessions, atomically with the transition to an idle break. Skips and resets earn no credit. Four completions unlock a long break.
3. Persist preferences, the task draft, and daily aggregates under the existing anordesk-timer key. Restore durations safely via persist's merge instead of referencing the store during synchronous initialization. Persist active session state and its absolute deadline. On hydration, calculate elapsed time and complete expired sessions exactly once; paused sessions retain their exact remaining milliseconds.
4. Require a trimmed intention to start focus. Lock it, mode selection, and settings after starting, including during pauses. Reset unlocks editing. Breaks need no task.
5. Build the focus room with a restrained theme-driven radial background, layered SVG ring, animated individual digits, clear controls, cycle indicators, and today's totals. Tailwind owns every new animation and transition; animated components respect reduced motion. Reuse the application's live --accent-hex / --accent-muted tokens because its --accent token is not updated by the theme store.
6. Mount MiniTimer outside the active module. Show it only for running sessions in other modules, with pause and return-to-timer actions. Hide it when paused or viewing Timer. Integrate with the existing activeModule navigation; the application does not currently use URL routes.

## Dashboard integration

```tsx
import { useTimerStore, selectTodayFocus } from '@/store/useTimerStore';
const { focusSeconds, completedSessions } = useTimerStore(selectTodayFocus);
const hours = Math.floor(focusSeconds / 3600);
const minutes = Math.floor((focusSeconds % 3600) / 60);
```

Totals are assigned to the local calendar date of the session's completion deadline, even if a throttled browser observes completion later. Midnight rollover is refreshed by TimerRuntime. Only completed focus sessions contribute their configured duration; partial sessions do not contribute. Storage is browser-local; this does not implement backend or simultaneous-tab synchronization.

## Files

- src/store/useTimerStore.ts: state machine, validation, persistence, dashboard selector.
- src/modules/timer/Timer.tsx: focus room and intention input.
- src/modules/timer/ProgressRing.tsx: responsive layered ring with per-instance SVG filter IDs.
- src/modules/timer/TimerDigits.tsx and formatTime.ts: digit presentation and shared formatting.
- src/modules/timer/TimerRuntime.tsx: shell-owned clock and accessible completion announcement.
- src/modules/timer/MiniTimer.tsx: floating session controls.
- Controls.tsx, ModeSelector.tsx, MainLayout.tsx, tailwind.config.ts: integration and motion configuration.

## Validation

Run `npm run build`, `npm run lint`, and `node tests/timer-store.mjs`.
The store checks cover blank tasks, duplicate starts, delayed ticks, fractional pauses, task/settings locking, completion idempotence, skipping, break exclusion, four-session cycles, local midnight attribution, persistence, and duration validation.

Manual browser review remains: verify violet/lime/white themes, small screens, keyboard focus, reduced motion, navigation to NorPad during a session, and background-tab return. No browser visual review was performed during implementation.

