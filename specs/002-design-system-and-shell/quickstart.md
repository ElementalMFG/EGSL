# Quickstart: check the design system and shell

## Prerequisites

```bash
npm ci
npm run e2e:install       # Chromium, Firefox and WebKit
npx supabase start        # only for the real-settings check
```

WebKit on Linux also needs `libgtk-4-1`, `libgstreamer-plugins-bad1.0-0` and `libavif16`.

## Automatic checks

| Command            | Proves                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `npm run check`    | types, lint (including hand-typed colours), contrast, settings rules, build                                         |
| `npm run test:e2e` | journeys in three engines, accessibility, widths, keyboard, reduced motion, faults, links, speed, sparkle, pictures |

## By hand

1. `ENABLE_REFERENCE_PAGE=1 npm run dev`, then open `/design`, `/design/frame`, `/design/frame/filled`, `/design/sparkle`, `/design/admin` and `/design/sign-in` ([contracts/shell.md](./contracts/shell.md)).
2. Real settings: against the local stack, `/` shows the seeded name and tagline in the hero, and `TODO(owner)` for the phone number. In Studio, set `contact.phone` to a value with status `set` and `is_public` true. Within 5 minutes a reload shows it as a call link. Put the row back afterwards.
3. Without the switch, `npm run build && npm run start`: `/design` is "not found".
4. On `/`: the sparkle starts after the text, the pause button stops everything, and with reduced motion switched on in the system nothing moves.
5. Compare with the old app: fill the "Result" column of [legacy-parity.md](./legacy-parity.md) at 1440, 768 and 390 pixels wide.
