# Timer study history

The Timer's existing disclosure stays closed initially. Opening it shows only the
three most recent completed focus sessions, then a Full history action with the
saved record count. It no longer expands the main page into a list of 50 cards.

Full history opens the shared right-hand panel on desktop and a full-screen panel
on phones. Its header, period filters and search stay visible while the session
list scrolls independently. Records are grouped by local calendar day; Today and
Yesterday have explicit labels. Search matches task names locally, ignoring case.
The All, Today and Last 7 days controls combine with search. The seven-day period
includes today and the preceding six calendar days, from local midnight, rather
than using a fixed UTC or 168-hour boundary. Summary totals cover all matching
records and use hours/minutes. The list starts with 20 rows; Show more reveals
another 20. Changing a filter or query resets this display limit.

This is a read-only view of the complete existing `history` array. Sorting copies
the array; preview limits, paging and search never truncate saved data or modify
focus totals, timer deadlines or session credit. Older records beyond the former
50-row display limit are accessible. No new endpoint, storage schema or migration
is needed. Filters work with the device's already loaded history while offline.
An authentication transition into offline mode can close open overlays; history
can be reopened against the retained local records.

The preview keeps its existing restriction while a timer runs. The shared modal
provides Escape, mobile Back, focus containment and focus restoration. The main
disclosure retains reduced-motion handling and its lower-priority Back layer.

Validation: build/lint, existing Timer store/alarm, localization and Back tests;
production-build Chromium checks with 65 synthetic records at 1440, 390 and 320px.
Checks cover a bounded preview, grouped/paged records, midnight and seven-day
boundaries, searching an oldest record beyond row 50, empty results, offline
reopening/filtering, closing/focus restoration, and retained history after reads.
Browser fixtures do not read or change production accounts.
