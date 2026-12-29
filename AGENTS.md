# Project agent memory

This file is the project's committed home for project-intrinsic agent knowledge: build, test, release, architecture, and sharp-edge notes that should travel with the code.

- Add durable project-specific notes here as they are discovered through real work.
- Flat static GitHub Pages site; side projects live as path folders (e.g. `/picket/`, `/family-fit/`, `/fitpath/`) and are linked from the homepage easter-egg side-projects list in `index.html`.
- Family Fit (`family-fit/`): email/password Supabase auth + shared `inviteCode` gate on Create account (Sign-in unchanged) + self-serve Forgot password? + Postgres mini-app. Setup / Auth URL allow-list for recovery: `family-fit/README.md`. Schema/RLS: `family-fit/schema.sql`. Live `avatar_path` missing → captain one-shot `family-fit/migrate-avatar-path.sql`. Public anon config only in `family-fit/config.js` — never commit `service_role`.
- FitPath (`fitpath/`): personal exercise mileage journey Omaha → Yosemite (22 stops, multi-photo galleries); route in `fitpath/route.js`; logs in `localStorage` only; image attributions in `fitpath/CREDITS.md`.
- Vegan guide (`vegan/`): public Omaha and Lincoln restaurant finder at `/vegan/`; data in `vegan/spots.json` with geocoded `locations` and last verified date in metadata; homepage links to it; the header links to `/calendar/` and `/recipes/`; do not render `excludedOrUnverified`; bump the `?v=` asset versions in `vegan/index.html` and `vegan/app.js` when CSS, JS, or data changes.
- Vegan community calendar (`calendar/`): public page at `/calendar/` for vegan events in Omaha and Lincoln; embeds the Google Calendar; anyone submits via the Google Form; administrators approve on the private review sheet; the header links to `/vegan/` and `/recipes/`. Setup and admin notes: `calendar/README.md`. Script source: `calendar/apps-script.gs`. Do not share the review sheet publicly.
- Vegan community recipes (`recipes/`): public page at `/recipes/` for approved vegan recipes; anyone submits via the Google Form; administrators approve on the private review sheet; approved rows are copied to the public recipe sheet; a submitter name is optional and email stays private. Setup and admin notes: `recipes/README.md`. Script source: `recipes/apps-script.gs`. Do not share the review sheet publicly.

## Maintaining this file

Keep this file for knowledge useful to almost every future agent session in this project.
Do not repeat what the codebase already shows; point to the authoritative file or command instead.
Prefer rewriting or pruning existing entries over appending new ones.
When updating this file, preserve this bar for all agents and keep entries concise.
