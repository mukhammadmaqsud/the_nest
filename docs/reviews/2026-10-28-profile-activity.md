# Profile study summary

The owner's three-column statistics mixed lifetime totals with a daily target. Decimal hours and units on separate lines made the figures harder to scan on mobile.

The existing profile now uses two compact lifetime summaries (hours/minutes and completed sessions), with today's actual Timer progress toward the daily goal underneath. All values come from the existing timer store: lifetime history for totals and today's daily totals for goal progress. Goal progress caps at 100% while preserving the actual time text above the target. Empty history shows zero without placeholder claims. The theme accent is used only for the thin progress indicator, which has an accessible name, numeric range and time description and respects reduced motion.

The change is confined to the owner's student profile summary. Profile actions, settings, public-profile visibility, teacher profiles, Timer accounting and stored data remain unchanged. No new dependency, backend change or schema migration is required.

Verification: build, lint, 28 frontend test files; browser checks at 320/390/768/1440px, explicit today/lifetime separation, zero/completed goal states, saved blue appearance, no overflow, compact 147px mobile / 155px desktop height, and teacher-profile exclusion. Browser API requests are isolated fixtures. Before/after captures and scripts are in `/workspace/design-review/profile-study-oct28/`.
