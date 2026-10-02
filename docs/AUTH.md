# Accounts — implementation plan

Working spec, written to be executed end to end. Direction is settled and not up for
rediscussion while building:

- **Sign up = an email address.** Nothing else is asked for.
- **Password = a six-digit code sent to that address.** There is no password, ever.
- **Sign in = the same flow.** First code for an unknown address creates the account.
- **Sending is outsourced.** One HTTPS call to a provider. No SMTP on the box.

Everything below is decided. Where a choice was made against an alternative, the reason is
written down so it is not relitigated mid-build.

---

## 0. Ground rules

**Sessions, not bearer tokens.** Opaque random token in an `HttpOnly; Secure; SameSite=Lax`
cookie. The database stores only its SHA-256. 90-day expiry, slid forward on use. Nothing
authenticating lives in `localStorage` — an XSS then cannot walk off with a login.

**Six digits is only safe with three locks.** Single use, 15-minute expiry, five attempts
before the code dies. Plus rate limits on issuing. Without all four, a million-space code is
brute-forceable in minutes. This is not optional and there is no partial version of it.

**No account enumeration.** `POST /api/auth/code` always answers `204`, whether or not the
address is known and whether or not it is allowed to sign up.

**Signups are open.** Anyone with an email address can create an account. Decided
deliberately: this is a public product, not a private server with guests. The consequence is
that **the rate limits and the daily send cap are load-bearing, not hygiene** — they are the
only thing standing between an open endpoint and someone spending the owner's mail quota and
his domain reputation. `SIGNUPS=closed` exists as an emergency valve, nothing more.

**Plans stay shared and read-only.** There is no plan editor, so every user trains on the
seeded programme. `plans` / `plan_days` / `plan_exercises` keep no `user_id`. Per-user plans
are a separate project and are explicitly out of scope here — note it in `PRODUCT.md` when
this ships.

---

## 1. Schema — `migrations/0004_accounts.sql`

`migrate.ts` wraps each file in a transaction, so **`PRAGMA` statements cannot be used here**
(they are no-ops or errors inside a transaction). That rules out the `foreign_keys=OFF` table
rebuild dance. Consequence: `user_id` columns are added **nullable and backfilled**, with
non-null enforced in code. A rebuild to `NOT NULL` can happen later in its own migration that
runs outside the runner if it is ever worth it.

```sql
CREATE TABLE users (
  id          TEXT PRIMARY KEY,
  email       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name        TEXT,
  age         INTEGER,
  height      REAL,
  created_at  TEXT NOT NULL,
  last_seen_at TEXT
);

-- One live code per address: issuing a new one deletes the old.
CREATE TABLE login_codes (
  email      TEXT PRIMARY KEY COLLATE NOCASE,
  code_hash  TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE sessions (
  token_hash   TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  user_agent   TEXT
);
CREATE INDEX sessions_user ON sessions(user_id);

ALTER TABLE workouts     ADD COLUMN user_id TEXT REFERENCES users(id);
ALTER TABLE body_metrics ADD COLUMN user_id TEXT REFERENCES users(id);
CREATE INDEX workouts_user ON workouts(user_id, status);
CREATE INDEX body_user     ON body_metrics(user_id, measured_at);

-- The existing single user becomes user #1 and keeps everything.
INSERT INTO users (id, email, name, age, height, created_at)
SELECT 'u1', 'owner@localhost', name, age, height, strftime('%Y-%m-%dT%H:%M:%fZ','now')
FROM profile WHERE id = 1;
UPDATE workouts     SET user_id = 'u1' WHERE user_id IS NULL;
UPDATE body_metrics SET user_id = 'u1' WHERE user_id IS NULL;
```

`profile` is **not** dropped in this migration — the app stops reading it, and a later
migration removes it once the new path has run in production for a while. Dropping a table
that holds the only copy of the owner's name in the same release that starts writing elsewhere
is how data gets lost.

### Claiming the existing account

The placeholder address is not a thing the owner has to remember to fix by hand — a required
manual SQL step after a deploy is a step that eventually gets forgotten, and forgetting this one
locks him out of his own training history.

Instead, `main.ts` reconciles it on every start, right after `migrate()`:

```ts
// The one account that existed before sign-in did. Claiming it by email is what turns the
// old single-user database into this person's account, with every workout still attached.
const owner = process.env.OWNER_EMAIL?.trim().toLowerCase();
if (owner) {
  const r = db.prepare("UPDATE users SET email = ? WHERE id = 'u1' AND email = 'owner@localhost'").bind(owner).run();
  if (r.changes) console.log(`owner account claimed by ${owner}`);
}
```

Idempotent: it only ever touches the row while it still holds the placeholder, so restarts and
redeploys are no-ops. Setting `OWNER_EMAIL` wrong is recoverable — fix the env, restart; the
address is only claimed once but a later correction is one more `UPDATE` away.

Nothing is exported and nothing is re-imported. The rows stay exactly where they are and gain a
`user_id`; ids, timestamps and `prev_weight` all survive, which a round-trip through the export
format would not guarantee.

---

## 2. Server files

### `server/mail.ts` (new)

```ts
export interface Mailer { send(to: string, subject: string, html: string, text: string): Promise<void> }
export function makeMailer(env): Mailer
```

Two transports, chosen by `MAIL_TRANSPORT`:

- `console` — writes the subject and the plain-text body to stdout. Dev and CI. **Default when
  `MAIL_TRANSPORT` is unset and `NODE_ENV !== 'production'`.**
- `resend` — `POST https://api.resend.com/emails`, `Authorization: Bearer ${MAIL_API_KEY}`,
  body `{ from, to, subject, html, text }`. Non-2xx throws.

The provider is behind this one interface on purpose: swapping Resend for Postmark or SES is
one file. Do not let provider details leak into route handlers.

`main.ts` **must refuse to start** when `NODE_ENV=production` and `MAIL_TRANSPORT` is not
`resend`, or when `MAIL_API_KEY` / `MAIL_FROM` are missing. A production server that silently
prints login codes to its log is a broken lock.

### `server/mail-templates.ts` (new)

`loginCodeEmail(code: string, minutes: number): { subject, html, text }`.

Hard constraints — email is not the web:

- Tables and inline styles only. No CSS variables, no `mask-image`, no flexbox reliance.
- Tektur will not load in most clients (Gmail strips `@font-face`). The display face survives
  **only as a baked PNG** in the header; body text falls back to a system stack.
- Dark backgrounds get inverted unpredictably by Gmail/Outlook dark mode. Keep the ink ground
  but do not rely on it for legibility — the code must read on white too.
- A plain-text alternative is mandatory; HTML-only mail is scored as spam.

**The code itself goes in the text as selectable characters, never as an image** — people copy
it. The subject line carries it too (`123456 is your Lightweight code`) so it is visible in the
notification without opening anything.

Build the header PNG with the existing `scripts/dither/` pipeline and commit it under
`public/email/`. Serve it from the app's own origin; do not inline a 40 KB data URI.

### `server/auth.ts` (new)

Pure, testable, no HTTP:

```ts
generateCode(): string                     // crypto.randomInt, 6 digits, zero-padded
hashToken(raw: string): string             // sha256 hex — used for both codes and sessions
newSessionToken(): string                  // crypto.randomBytes(32).toString('base64url')
sessionCookie(token, maxAgeSec): string    // Set-Cookie value
clearedCookie(): string
readCookie(header: string|null, name: string): string | null
```

Cookie: `lw_session=<token>; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=7776000`.
`Secure` is unconditional — the app is HTTPS-only behind Caddy, and localhost is exempt from
the Secure rule in every current browser, so dev is unaffected.

### `server/ratelimit.ts` (new)

In-memory sliding window, `Map<string, number[]>`, swept lazily. One process, so this is
enough; it resets on deploy, which is acceptable and should be written in a comment.

| Key | Limit | What it stops |
|---|---|---|
| `code:<email>` | 3 per 15 min | pestering one person |
| `code:<ip>` | 10 per hour | one machine farming addresses |
| `verify:<email>` | 10 per 15 min | guessing at the code endpoint rather than the code |
| **global daily** | **200 per rolling 24 h** | the whole point: a stranger cannot spend the month's quota in an afternoon |

The global cap is a plain counter in the same module, keyed `global`. When it trips, `/api/auth/code`
answers 204 and sends nothing, and the server logs a warning — that log line is the signal that
either the app got popular or someone is hammering it. 200/day is ~6× a realistic day for a
few dozen users and still an order of magnitude below any free tier.

**Reputation matters more than quota.** Repeated sends to addresses that bounce are what gets
a sending domain scored down, and that is the damage that outlasts the attack. Second pass,
once the provider's webhook is wired: remember hard-bounced addresses and refuse to send to
them again.

Client IP comes from `x-forwarded-for` (first hop) — Caddy sets it. Fall back to the socket
address. `main.ts` currently drops the socket address; pass it into `handle()` via `Env`.

### `server/main.ts` (edit)

**Bug to fix first, it will silently break cookies.** `sendResponse` flattens headers with
`out.headers.forEach` into a plain object, which joins repeated headers with `", "`. `Set-Cookie`
must never be joined. Replace with:

```ts
const cookies = out.headers.getSetCookie();
const headers: Record<string, string | string[]> = {};
out.headers.forEach((v, k) => { if (k !== 'set-cookie') headers[k] = v; });
if (cookies.length) headers['set-cookie'] = cookies;
```

Also: new env (`MAIL_*`, `SIGNUPS`, `AUTH_DEV_CODE`), the production guards above, and
passing the socket address through.

### `api/auth.ts` (new) and `api/index.ts` (edit)

`Env` becomes:

```ts
export interface Env {
  DB: Db;
  mail: Mailer;
  signups: 'open' | 'closed';   // 'closed' is an emergency valve, not a product mode
  devCode?: string;      // dev/CI only; main.ts refuses to start with it in production
  clientIp?: string;
}
```

`API_TOKEN` is **removed entirely** — sessions replace it. Touches `compose.yaml`,
`.env.example`, `deploy/update.sh`'s guard, `docs/DEPLOY.md`, `scripts/smoke.mjs`,
`.github/workflows/deploy.yml` (the probe step asserts a 401 on `/api/bootstrap`, which still
holds — just without a key).

Handlers take `userId` rather than reading it themselves. Change the `Handler` type:

```ts
type Handler = (ctx: { req; env; params; url; userId: string }) => Promise<Response>;
```

and resolve the session once in `handle()` before dispatch. Routes that must work signed out
are listed explicitly:

```ts
const PUBLIC = new Set(['/api/health', '/api/auth/code', '/api/auth/session']);
```

Everything else `401`s without a session. That is a **default-deny allowlist** — adding a route
later without thinking about it leaves it protected rather than open.

#### Endpoints

**`POST /api/auth/code` → `204` always**
Body `{ email }`. Normalise: trim, lowercase. Validate shape loosely (`/^[^@\s]+@[^@\s]+\.[^@\s]+$/`).
Rate-limit, then check the global daily cap. Anyone may sign up, so the only gate is the
limits; when any of them is hit, **return 204 and send nothing** — the answer must never differ
by address or by whether a limit was hit.

If a live, unexpired code already exists for the address, **resend that same code** instead of
minting a new one. A second tap on "resend" then costs one email and does not reset the clock,
and the code the person may already be reading stays valid.

Otherwise insert `{ email, code_hash, expires_at: now+15m, attempts: 0 }` and send. A provider
failure logs and still returns 204.

**`POST /api/auth/session` → `200 { user }` + `Set-Cookie`**
Body `{ email, code }`. Rate-limit. Load the row; missing / expired / `attempts >= 5` →
`401 invalid_code` (and delete the row when it is spent). Compare `hashToken(code)` with
`crypto.timingSafeEqual`. Wrong → `attempts + 1`, `401`. Right → delete the code row, find or
create the user (first code for an unknown address **is** the signup), create the session, set
the cookie.

`devCode`: when set and the submitted code equals it, skip verification. Only reachable in dev
and CI because `main.ts` will not start with it in production.

**`DELETE /api/auth/session` → `204`** Delete the row, clear the cookie.

**`GET /api/auth/me` → `200 { user, email }`** For the account screen.

**`DELETE /api/auth/sessions` → `204`** Sign out everywhere except the current session.

**`DELETE /api/auth/account` → `204`** Delete the user; cascades take the rest. Require the
body to repeat the email as confirmation.

#### Scoping every query

Concrete inventory — all of these take `user_id`:

| File:line | Query |
|---|---|
| `api/index.ts:88` | profile read → becomes `SELECT name, age, height FROM users WHERE id = ?` |
| `api/index.ts:90` | active workout |
| `api/index.ts:91` | last done workout |
| `api/index.ts:93` | done count |
| `api/index.ts:118` | active-workout check before starting |
| `api/index.ts:123` | `INSERT INTO workouts` — add `user_id` |
| `api/index.ts:190` | delete workout |
| `api/index.ts:198` | history list |
| `api/index.ts:205` | body weights for history |
| `api/index.ts:241–242` | profile write/read → `users` |
| `api/index.ts:247` | body entries list |
| `api/index.ts:257` | `INSERT INTO body_metrics` — add `user_id` |
| `api/db.ts:130` | `getWorkout` — add `AND user_id = ?` |
| `api/db.ts:169` | `bodySummary` — every subquery gets `AND user_id = ?` |

`api/db.ts:64,84,94,143,144` reach `exercise_logs` / `set_logs` **through a workout id**, so they
inherit scoping from whoever resolved the workout. The rule to hold: **any handler that takes an
`:id` from the URL must load that row with `AND user_id = ?` and 404 otherwise** — never load
first and compare after, or existence leaks through timing and error codes.

`api/db.ts:36,52` are plans — shared, left alone.

---

## 3. Client

- `src/lib/api.ts` — drop `getToken`/`setToken` and the `Authorization` header. Add
  `credentials: 'same-origin'` explicitly. Add `auth.requestCode`, `auth.verify`, `auth.signOut`,
  `auth.me`.
- `src/screens/SignIn.tsx` (new) — two steps in one component. Step 1: email, big field, one
  button. Step 2: six-digit field (`inputMode="numeric"`, `autoComplete="one-time-code"` so iOS
  offers the code from the notification), a resend link on a 30-second cooldown, and a way back
  to step 1. Existing `.big-in` styling fits; reuse it.
- `src/App.tsx` — `AccessGate` is replaced by `SignIn`. Same trigger: `bootError.status === 401`.
- `src/screens/Profile.tsx` — Settings drops the access-key form and gains "Signed in as …" and
  Sign out. The `AccountScreen` stub becomes real: email, sign out everywhere, delete account.
- `shared/types.ts` — `Profile` gains `email`; `Bootstrap` unchanged otherwise.

**Ordering rule:** the sign-in screen must not flash before `load()` has answered, or every cold
start blinks a login form at someone who is signed in. Keep the existing `!boot` branch ahead of
the 401 branch.

---

## 4. Tests

`tests/auth.test.ts` (new), pure functions only:

- `generateCode` — six characters, digits only, zero-padded (assert over many draws that a
  leading zero appears and length is always 6).
- Code lifecycle against an in-memory `DatabaseSync(':memory:')`: correct code passes once and
  is then gone; wrong code increments attempts; the sixth attempt fails even with the right
  code; an expired code fails.
- `readCookie` — several cookies, quoted values, missing header.
- Rate limiter — allows to the limit, denies past it, allows again after the window.

`scripts/smoke.mjs` — the whole run now starts with the auth flow. With `AUTH_DEV_CODE` set:
`POST /api/auth/code` → `POST /api/auth/session` with the dev code → keep the cookie jar (plain
`fetch` does not persist cookies; capture `set-cookie` from the response and send it back by
hand). Add explicit assertions that `/api/bootstrap` is `401` before signing in, and that a
second user cannot read the first user's workout by id.

CI probe step in `.github/workflows/deploy.yml` gets `-e AUTH_DEV_CODE=000000` and the same flow.

---

## 5. Order of work

Each step ends green — typecheck, tests, smoke — before the next starts.

0. **Back up first.** `docker compose exec app node backup-cli.js`, then copy the file off the
   box. Migration 0004 touches every workout row; it runs in a transaction and rolls back whole
   if it fails, but the backup is what makes that claim cheap to believe.
1. **Schema + scoping, no auth yet.** Migration 0004 and the `OWNER_EMAIL` reconcile. Every
   query takes a `userId` that is hardcoded to `'u1'` at the top of `handle()`. Nothing changes
   behaviourally; this is the big, boring, risky half done in isolation where the smoke test
   still proves the app works. Verify on the server afterwards: `SELECT count(*) FROM workouts
   WHERE user_id IS NULL` must be 0.
2. **Sessions.** `auth.ts`, the `sendResponse` cookie fix, `POST /api/auth/session` with
   `AUTH_DEV_CODE` only, no mail. Sign-in screen. `API_TOKEN` removed. Now sign-in genuinely
   gates the app and smoke drives the real flow.
3. **Codes.** `login_codes`, rate limits, `POST /api/auth/code`, console transport. Read the
   code out of the server log by hand and sign in with it.
4. **Mail.** Resend transport, production guards, env plumbing, `docs/DEPLOY.md`. Plain-text
   email only at this point.
5. **The email, properly.** PNG header through `scripts/dither/`, table layout, dark-mode
   check. Send to Gmail, Apple Mail and Outlook before calling it done.
6. **Account screen.** `GET /api/auth/me`, sign out everywhere, delete account.

Stop after 4 if it needs to ship early: steps 5 and 6 are polish, not function.

**Status: all seven steps are done** as of v1.5.0. Step 5 landed as `scripts/dither/build_email.py`
(the header band) plus the rewritten `server/mail-templates.ts`; the image URL comes from
`APP_ORIGIN`, which `compose.yaml` has to pass explicitly because it enumerates its environment
rather than reading `.env` wholesale. Step 6 is the account screen at `/profile/account`.

---

## 6. Traps, collected

- **`Set-Cookie` collapsing in `sendResponse`.** Fix before anything else touches cookies.
- **Codes are brute-forceable without the attempt counter.** Four locks, all of them.
- **`AUTH_DEV_CODE` in production is a master key.** The server must refuse to start.
- **`MAIL_TRANSPORT=console` in production silently disables login.** Same guard.
- **Account enumeration** through differing responses, timing, or rate-limit behaviour.
- **`OWNER_EMAIL` must be set before the first start after 0004**, or the owner's account keeps the placeholder address and he cannot sign in to his own history. Recoverable, but check it.
- **iOS home-screen container:** the code flow was chosen *because* it never leaves the app.
  Do not "improve" it later by making the emailed link the primary path — the link opens in
  Safari, the cookie lands in Safari's jar, and the app stays signed out.
- **`autoComplete="one-time-code"`** on the code field, or iOS will not offer the code it just
  parsed from the notification.
- **Deliverability is now a login dependency.** SPF, DKIM and DMARC on the domain are part of
  the feature, not an afterthought.
- **Open signup makes `/api/auth/code` a mail cannon pointed at the owner's quota and domain
  reputation.** The four limits above are the only thing aiming it at the floor.

---

## 7. What the owner has to do

| | Task | Cost |
|---|---|---|
| 1 | Resend account, verify the sending domain | free at this volume |
| 2 | SPF, DKIM, DMARC records on the domain (provider gives the exact strings) | ~20 min, mostly DNS propagation |
| 3 | Decide the From address, e.g. `lightweight@<domain>` | — |
| 4 | Put `MAIL_TRANSPORT=resend`, `MAIL_API_KEY`, `MAIL_FROM` in the server's `.env` — **the key goes there directly, it is never pasted into a chat or committed** | — |
| 5 | Add `OWNER_EMAIL=<his address>` to the server's `.env` **before** deploying the release with migration 0004 | one line |
| 6 | Privacy policy and terms pages — not needed for email login, needed later for Google/Apple | text |

Google and Apple sign-in are **not** part of this plan. If they are wanted later, the
`identities` table and the OAuth notes from the previous draft apply — and the home-screen
container has to be prototyped on a real phone first.
