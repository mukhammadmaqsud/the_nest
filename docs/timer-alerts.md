# Timer completion alerts

Natural completion of focus, short-break and long-break sessions produces one transient completion event. Pause, reset and skip do not create alarms. The event is excluded from persistence and workspace sync; timing, history and focus totals keep using the existing absolute deadline.

The private application shell handles the event independently of the Timer page:

- A persistent, accessible in-app notice stays until dismissed or the learner starts another session. It also appears while using NorPad or another application section.
- Start/resume prepares Web Audio from the user's gesture. Completion plays a finite six-tone chime, without a remote audio file. A restored running session prepares sound again on the first real interaction.
- System notifications are sent even when the application is focused, after the learner explicitly grants permission using **Bildirishnomani yoqish**. No permission prompt appears during page load or completion. A denied permission is explained instead of repeatedly requested.
- Sound, system-notification and optional screen-wake-lock preferences belong to this browser. **Timer → Sozlamalar → Ovozni tekshirish** previews the chime. Wake lock is released on pause, completion and unmount.

The notification uses `ServiceWorkerRegistration.showNotification` where available, including Android; a desktop `Notification` fallback handles browsers without an active worker. It contains generic completion text, never the private study task. Clicking opens the real `/app/timer` route through the existing application window where possible, preserving notes and drafts. Dismissing the in-app notice also closes its matching system notification.

Account-scoped receipts and Web Locks suppress duplicate delivery between tabs. Restricted browsers retain a local-storage/in-memory fallback, which cannot guarantee atomic delivery between tabs without Web Locks. Silent tabs without either audio or notification capability do not consume a receipt. Events older than two minutes remain visible in the app but do not unexpectedly sound an old alarm on reopening.

## Browser and OS limits

The app can alert while its runtime remains active, including other application sections and background tabs that the browser continues to execute. System permission, device volume, browser sound settings and Do Not Disturb still apply. Mobile browsers can suspend background timers; fully closed or OS-terminated applications cannot execute this client-side alarm. Reopening reconciles the original deadline. Optional screen wake lock helps only while the app is visible and the OS permits it.

This change does not install a server push scheduler or promise exact-time delivery while the app is closed. Such delivery needs separate push subscriptions and a reliable, always-running scheduler; the current Render Free process cannot provide that guarantee.

## Verification

- `node tests/timer-store.mjs`: natural expiry, all break types, pause-at-expiry, skip, reload, transient events, history and totals.
- `node tests/timer-alerts.mjs`: sound generation, focused/background native transport, permissions, mute, duplicate claims, account races, stale events, acknowledgement and safe notification routing.
- Chromium production-preview QA with synthetic API data: real Start gesture and Web Audio graph, 15-minute focus, short/long breaks, other-section delivery, pause/reset safety, restoring and re-arming a running timer after reload, and layouts at 1440, 1024, 768 and 390 pixels. Native OS notifications and wake lock were instrumented; this is not a physical Android/iOS notification-delivery test.
