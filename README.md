<div align="center">

<h1>
  <a href="https://lightweight.lol/en/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/media/lockup-dark.png">
      <source media="(prefers-color-scheme: light)" srcset="docs/media/lockup-light.png">
      <img src="docs/media/lockup-light.png" width="420" alt="Lightweight!">
    </picture>
  </a>
</h1>

<p>A strength training log with no fluff.<br>The plan, the weights, a log with history — and guts.</p>

<p>
  <a href="https://lightweight.lol/en/"><b>lightweight.lol</b></a> ·
  <a href="https://lightweight.lol/">по-русски</a> ·
  <a href="#run-it">run it</a> ·
  <a href="#deploying">deploy</a>
</p>

<p>
  <img src="https://img.shields.io/badge/PWA-iPhone--first-dd3e30?style=flat-square&labelColor=0b0a09" alt="iPhone-first PWA">
  <img src="https://img.shields.io/badge/node-24-e9e1cd?style=flat-square&labelColor=0b0a09" alt="node 24">
  <img src="https://img.shields.io/badge/runtime%20deps-0-e9e1cd?style=flat-square&labelColor=0b0a09" alt="zero runtime dependencies">
  <img src="https://img.shields.io/badge/SQLite-one%20file-e9e1cd?style=flat-square&labelColor=0b0a09" alt="SQLite in one file">
</p>

<a href="https://lightweight.lol/en/"><img src="docs/media/banner.png" width="100%" alt="Lightweight, baby! Your strength training log"></a>

</div>

<br>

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

## Run it

```bash
fnm use        # Node 24
npm install
npm run dev    # API on :8080, app on http://localhost:5173
```

Migrations run on start, so the first `npm run dev` creates the database and loads
the program.

```bash
npm test          # progression, achievements, program structure
npm run typecheck # client, server and tooling
npm run build
npm run smoke -- http://localhost:5173   # a whole workout through the API, end to end
```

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

<div align="center">
  <sub>Light weight, baby. Made by <a href="https://github.com/jettsba">jettsba</a>.</sub>
</div>
