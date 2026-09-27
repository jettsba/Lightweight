# Lightweight

Workout log for the Batumi Block. iPhone-first PWA, desktop for analysis.
React + Vite on the client, plain Node on the server, SQLite in one file.
No runtime dependencies: the production image is Node plus one bundled script.

```bash
fnm use        # Node 24
npm install
npm run dev    # API on :8080, app on http://localhost:5173
```

Migrations run on start, so the first `npm run dev` creates the database and loads
the program.

| Where | What |
|---|---|
| [PRODUCT.md](PRODUCT.md) | who it is for, what is in v1, brand commitments |
| [docs/SPEC.md](docs/SPEC.md) | screens, progression rules, data model, open questions |
| [docs/PLAN.md](docs/PLAN.md) | phases and what is done |
| [docs/DEPLOY.md](docs/DEPLOY.md) | VDS setup, Docker, backups, and what a self-hosted box costs you |
| [DESIGN.md](DESIGN.md) | the visual system |
| `design/directions/` | the three mockup rounds that chose the style |

## Layout

- `shared/` — types and the rules the client and the server both run: progression, achievements, formatting. Unit-tested.
- `server/` — the HTTP server, the SQLite driver, migrations and backups.
- `api/` — the routes and every SQL query. One `handle(request, env)` function.
- `src/` — the app: `screens/`, `components/`, `lib/`, `styles/app.css`.
- `data/batumi.program.json` — the program, the source for the seed migration.
- `scripts/dither/` — the 1-bit imagery pipeline (masks and app icons).

```bash
npm test          # progression, achievements, program structure
npm run typecheck # client, server and tooling
npm run build
npm run smoke -- http://localhost:5173   # a whole workout through the API, end to end
```

`npm run shoot -- <out-dir> 390x844 name.png=<url>` captures review screenshots with real
device emulation; plain headless Chrome lays a phone page out at its minimum window width
and crops it.

## Deploying

`git push` to `main`. GitHub Actions builds the image, drives a whole workout through it
to prove it works, pushes it to GHCR, and the server pulls and restarts — it compiles
nothing. A bad image rolls itself back. The whole procedure, the secrets it needs and the
backup routine are in [docs/DEPLOY.md](docs/DEPLOY.md).
