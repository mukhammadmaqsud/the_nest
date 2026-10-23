# AnorDesk interface

## Current direction: preserve the familiar AnorDesk style

The user prefers the original dashboard, profiles and timer. The full platform should follow that established presentation: dark neutral surfaces, rounded controls, selected-accent highlights and restrained ambient color. Do not replace it with a flat slate palette or square controls in a future redesign without a new request.

## Palette and typography

- Canvas: `#0a0a0a`.
- Profile surface: `#131318`.
- Menus and dialogs: `#1b1b20`.
- Primary text: `#f4f4f5`.
- Supporting text: `#a1a1aa`.
- Default accent: `#be123c`; retain all seven saved personal themes.

Use the original Inter/system interface stack and Tailwind zinc neutrals. Theme choices continue to control accent colors, gradients and glow. Notebook paper choices and Messenger appearance preferences remain independent. There is no separate dashboard/profile palette override now: all modules share the original foundation again.

## Controls and layout

Primary and secondary buttons use a 12px radius, centered labels, consistent padding and at least 44px touch targets. Icons do not shrink beside long labels. Icon buttons use 44px targets and rounded corners. Secondary controls use a subtle neutral surface; selected controls use the user's accent. Disabled buttons remain legible and do not show a busy cursor unless they are actually busy.

Keep the original dashboard cards, profile cover and overlapping avatar, and the timer's gradient progress ring. Preserve the same-row profile actions on phones. Keep the anchored mobile overflow menu, scoped full-height Messenger menu, centered Messenger settings, and one-step Back/Escape behavior. Warmth comes from existing accent treatments, not from making every empty state larger.

## RuddyAI

Keep simple readable replies, varied suggestions and saved conversation history. Do not restore the gem orb, arbitrary section numbering or large answer frames.

The four modes are **Umumiy, Mentor, Reja, Mashq**. The server owns their distinct roles. Legacy `explain` and `summary` conversations map to Mentor.

The composer starts as a single-line field with a short placeholder. A compact mode picker sits inside the lower left, opposite the send button. Its menu opens upward, anchored to the left, with an icon, brief explanation and selected checkmark for each mode. Use the existing menu palette, a rounded 18px panel and 12px rows, with subtle opening motion. Do not add model versions or thinking levels to this role selector.

Keep the empty composer under 100px tall on phones. Text expands only when needed, up to 96px on phones and 120px on larger layouts, with internal scrolling after that. The popup must fit the visual viewport, scroll on short screens, support keyboard navigation and close one step at a time with Back/Escape. Keep the send button reachable and shrink the field again after deleting text. Show the character counter near the limit; retain the provider and privacy information below the composer.

## Preserve behavior

Never lose drafts, change account boundaries, bypass conversation requests or reset saved preferences for a visual change. Retain RuddyAI history and cross-mode context, smooth answer reveal and reduced motion, NorPad notebook colors and trash restore, optional profile completion, real session durations, and keyboard-aware mobile layout.

## Source and maintenance

The public frontend-design guidance and its license are in `.agents/skills/frontend-design/`. User preferences take precedence over its aesthetic suggestions.

Shared theme utilities live in `src/styles/globals.css`, common controls in `src/styles/mobile.css`, and module-specific layouts beside their components. Extend existing controls and colors instead of inventing another visual system.
