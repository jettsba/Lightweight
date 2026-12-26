<div align="center">

<h1>
  <a href="https://lightweight.lol/en/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/media/lockup-dark.png">
      <source media="(prefers-color-scheme: light)" srcset="docs/media/lockup-light.png">
      <img src="docs/media/lockup-light.png" width="400" alt="Lightweight!">
    </picture>
  </a>
</h1>

<p>A strength training log with no fluff.<br>The plan, the weights, a log with history — and guts.</p>

<p>
  <a href="https://lightweight.lol/en/"><img src="https://img.shields.io/badge/%20-lightweight.lol-dd3e30?style=flat-square&amp;labelColor=0b0a09&amp;logo=data:image/svg%2Bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjZTllMWNkIiBzdHJva2Utd2lkdGg9IjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI+PGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iMTAiLz48cGF0aCBkPSJNMiAxMmgyMCIvPjxwYXRoIGQ9Ik0xMiAyYTE1LjMgMTUuMyAwIDAgMSA0IDEwIDE1LjMgMTUuMyAwIDAgMS00IDEwIDE1LjMgMTUuMyAwIDAgMS00LTEwIDE1LjMgMTUuMyAwIDAgMSA0LTEweiIvPjwvc3ZnPg==" alt="lightweight.lol"></a>
</p>

</div>

<br>

<p align="center">
  <img src="docs/media/phones_en.webp" width="100%" alt="three phones: the start screen with the day to train, a bench press card with weights and reps, body measurements on a figure">
</p>

Lightweight is for logging a workout while you do it. Pick the day, start, and every
card already holds the weight you lifted last time. Tap in the reps, move on. When all
your sets hit the top of the range, the card tells you it is time to add weight, and the
log keeps the jump (`60 → 65`).

## Highlights

- **The plan runs the app.** Days, exercises and prescriptions come from your program. Build your own in the editor or open one someone shared with a link.
- **Progression is counted, not remembered.** Reverse pyramids, double progression, supersets, deload weeks, weighted pull-ups and per-side machine loads all work as written.
- **Made for the gym floor.** Full-screen cards, big tap targets, one hand, a set in one tap.
- **History you can use.** Logs with charts and tables, body weight with a trend, measurements on a figure, CSV export. Desktop is a first-class screen for the analysis.
- **Small and owned.** Plain Node with no runtime dependencies, SQLite in one file, a Docker image on your own box. Sign-in is a code sent by email, no passwords.
- **English and Russian**, with a 1-bit dithered look in ink and bone.

## Layout

| Path | What |
|---|---|
| `src/` | the app: `screens/`, `components/`, `lib/`, `i18n/`, `styles/` |
| `shared/` | rules the client and the server both run: progression, achievements, plans, formatting |
| `api/` | the routes and every SQL query, behind one `handle(request, env)` |
| `server/` | the HTTP server, the SQLite driver, migrations, backups, mail and link previews |
| `landing/` | the site at lightweight.lol, in both languages |
| `migrations/` | SQL migrations, the seed program included |
| `data/` | the Batumi Block program, the source for the seed |
| `deploy/` | Caddy and the update script the server runs |

## Deploying

`git push` to `main`. GitHub Actions type-checks and tests, builds the image, drives a
whole workout through it, pushes it to GHCR, and the server pulls and restarts. A bad
image rolls itself back. The server reads its settings from `.env` (see `.env.example`);
the workflow needs `SSH_KEY`, `SSH_HOST`, `SSH_USER` and `SSH_KNOWN_HOSTS` as repo secrets.

<br>

<p align="center">
  <a href="https://jettsba.dev"><img src="docs/media/pill-crafted.png" width="260" alt="crafted by jettsba"></a>
</p>
