# Deploy — a plain VDS, in Docker, built by CI

Nothing is compiled on the server. GitHub Actions builds the image, proves it works
by driving a whole workout through it, pushes it to GHCR; the box pulls the image and
restarts one container. A deploy is `git push`.

```
git push main
   └─ check    types + unit tests
   └─ image    docker build → run it → smoke test → push ghcr.io/jettsba/lightweight:sha-abc1234
        └─ deploy   scp compose.yaml + update.sh → docker compose pull → up -d → wait healthy
                    (not healthy? the previous tag goes back automatically)
```

One container for the app, one shared Caddy container for TLS and routing. The app
publishes no host port, so every future project on the same box uses the same proxy
without a collision.

The app has **no runtime dependencies**: the image is Node plus one bundled JS file.
The database is a single SQLite file on a Docker volume.

## Once per box

Assumes a fresh Debian 12 or Ubuntu 24.04 VDS and a user with sudo.

**1. A non-root user with Docker.** Skip the first line if you already have one.

```bash
sudo adduser --disabled-password --gecos "" deploy && sudo usermod -aG sudo deploy
```

```bash
curl -fsSL https://get.docker.com | sudo sh && sudo usermod -aG docker deploy
```

Log out and back in so the group takes effect.

**2. Firewall.** Only SSH and the web ports.

```bash
sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw --force enable
```

**3. Swap.** Not needed for running the app — CI does the building. Add it anyway:
1 GB with no swap has no margin at all, and a `git pull`-and-build fallback needs it.

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
```

```bash
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

**4. Unattended security updates.**

```bash
sudo apt install -y unattended-upgrades && sudo dpkg-reconfigure -plow unattended-upgrades
```

**5. The shared proxy.** Copy `deploy/Caddyfile` and `deploy/caddy-compose.yaml` to the
server (say `~/proxy/`) and put your real domain in the Caddyfile. Then, on the server:

```bash
docker network create edge && cd ~/proxy && docker compose -f caddy-compose.yaml up -d
```

Caddy gets and renews the certificate on its own once the domain's `A` record points at
the box. Nothing else to do for HTTPS.

## The app directory

The server holds no source code, no git checkout, no Node and no npm — three files and a
volume. From your Mac, in the repo:

```bash
ssh deploy@YOUR_SERVER 'mkdir -p ~/lightweight'
```

```bash
scp compose.yaml .env.example deploy/update.sh deploy@YOUR_SERVER:lightweight/
```

Then on the server, write the settings:

```bash
cd ~/lightweight && cp .env.example .env && chmod 600 .env && nano .env
```

Sign-in is a six-digit code sent by email, so the mail settings are the lock: `MAIL_API_KEY`
and `MAIL_FROM` from the sending provider. Without them the container refuses to start — a
server nobody can sign in to is worse than one that did not boot.

Set `OWNER_EMAIL` to your own address too. On the first start after the accounts migration
that is what attaches the training history which existed before accounts did to your account;
get it wrong and the old data sits behind a placeholder address until you fix the variable and
restart.

`.env` is the only thing on the box that is not reproducible from the repo — it never goes
into git and CI never touches it.

## CI/CD

**1. Make a key just for deploys.** On your Mac:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/lightweight-deploy -N "" -C "github-actions"
```

Put the public half on the server. The `restrict` prefix turns off port forwarding,
agent forwarding and X11 for this key — it can run commands and copy files, nothing else:

```bash
printf 'restrict %s\n' "$(cat ~/.ssh/lightweight-deploy.pub)" | ssh deploy@YOUR_SERVER 'mkdir -p ~/.ssh && chmod 700 ~/.ssh && cat >> ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys'
```

**2. Pin the server's host key** so the workflow cannot be fooled into deploying
somewhere else:

```bash
ssh-keyscan -H YOUR_SERVER 2>/dev/null
```

**3. Add the secrets.** Repo → Settings → Secrets and variables → Actions:

| Secret | What |
|---|---|
| `SSH_HOST` | the server's IP or hostname |
| `SSH_USER` | `deploy` |
| `SSH_KEY` | the whole private key, `cat ~/.ssh/lightweight-deploy` — including the BEGIN/END lines |
| `SSH_KNOWN_HOSTS` | the output of step 2 |

Two optional **variables** (not secrets) on the same page: `SSH_PORT` if SSH is not on
22, and `APP_DIR` if the directory is not `lightweight`.

```bash
gh secret set SSH_KEY < ~/.ssh/lightweight-deploy
```

**4. Push.**

```bash
git push
```

Watch it with `gh run watch`. The first run builds the image, publishes it to GHCR as a
private package, and deploys it.

**No registry password lives on the server.** The workflow logs the box into GHCR with
its own job-scoped token, pulls, and logs out again. The trade-off: a manual
`docker compose pull` on the server needs a login of its own. Either log in once with a
classic PAT that has `read:packages`, or make the package public (repo → Packages →
package settings → change visibility) and drop the two login lines from the workflow.

**The image is `linux/amd64`**, which is what a Selectel VDS runs. For an ARM box add
`--platform linux/arm64` to the build step.

## Day to day

**Deploy:** `git push`. That is the whole procedure.

**Roll back.** Every deploy records its exact tag in `.env`, and the previous image is
still on the box, so a rollback is local and instant — it does not need GitHub:

```bash
cd ~/lightweight && sh update.sh sha-abc1234
```

Tags look like `sha-abc1234`; the workflow summary of each run prints the one it pushed,
and `grep IMAGE_TAG .env` tells you what is running now. An automatic rollback already
happens if a new image does not report healthy within 90 seconds.

**Logs:**

```bash
cd ~/lightweight && docker compose logs -f app
```

**A backup right now** (the app also takes one nightly at 04:00, keeping 14):

```bash
cd ~/lightweight && docker compose exec app node backup-cli.js
```

**Copy backups off the box** — a backup on the same disk is not a backup:

```bash
docker run --rm -v lightweight_data:/data -v "$PWD:/out" alpine tar czf /out/lightweight-backup.tgz -C /data .
```

Then `scp` that file somewhere else. Do this on a schedule you actually keep.

**Restore:**

```bash
cd ~/lightweight && docker compose down
```

```bash
docker run --rm -v lightweight_data:/data -v "$PWD:/in" alpine sh -c "cp /in/lightweight-2026-01-01T04-00-00.db /data/lightweight.db && rm -f /data/lightweight.db-wal /data/lightweight.db-shm"
```

```bash
cd ~/lightweight && docker compose up -d
```

**Clear the log but keep the program** — use this before your first real session, to
drop whatever the smoke test left behind:

```bash
docker compose exec app node -e "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync('/data/lightweight.db');d.exec('DELETE FROM workouts; DELETE FROM body_metrics; UPDATE profile SET name=NULL;');d.close();console.log('cleared')"
```

**Check the live deployment** end to end, from your Mac:

```bash
npm run smoke -- http://localhost:5173
```

It signs in and runs a whole workout through the API, so it needs the server to be running
with `AUTH_DEV_CODE` — which `npm run dev` sets for you, and which production refuses to
start with. **Point it at a local server, never at the live one.**

**Disk.** `update.sh` prunes dangling layers after every deploy. When it still gets
tight, old tagged builds are the bulk of it:

```bash
docker images ghcr.io/jettsba/lightweight --format '{{.Tag}}\t{{.Size}}\t{{.CreatedSince}}'
```

```bash
docker system prune -af --volumes=false
```

Never add `--volumes`: that is where your training log lives.

## Building on the server instead

The fallback if GitHub is unavailable or you want a deploy from a dirty working copy.
It needs the source on the box and the swap from step 3:

```bash
git clone git@github.com:jettsba/lightweight.git ~/lightweight-src && cd ~/lightweight-src
```

```bash
cp ~/lightweight/.env . && IMAGE_TAG=local docker compose -f compose.yaml -f compose.build.yaml up -d --build
```

`compose.build.yaml` exists only for this. Note that it writes to the same
`lightweight_data` volume, because the compose project name is pinned in `compose.yaml`.

## Local development

```bash
fnm use && npm install && npm run dev
```

One command starts both processes: the API on `:8080` with a SQLite file in
`./data-store/`, and Vite on `:5173` proxying `/api` to it. Migrations run
automatically. Open `http://localhost:5173`.

```bash
npm run db:backup           # a backup of the local database
npm run db:reset -- --yes   # clear local workouts, keep the program
```

To check the production build the way the server runs it:

```bash
npm run build && npm start
```

## Changing the program

`data/batumi.program.json` is the source. Edit it, then write a **new** migration
rather than editing one that already ran:

```bash
npm run seed:build -- data/batumi.program.json migrations/0003_seed_v2.sql
```

Applied migrations are tracked in the database; editing one in place leaves the
server and your laptop out of step. The next `git push` applies it on start.

## What is harder than Cloudflare Workers

Being honest about what you took on.

**Backups are now yours.** This is the real risk, not uptime. D1 was managed; a
SQLite file on one disk is not. The app takes a nightly backup and keeps 14, but they
sit on the same volume — if the disk or the VDS goes, they go with it. **Copy them off
the box.** Your training history is the one thing here that cannot be rebuilt.

**You own the box.** Security updates, SSH hardening, reboots after kernel updates.
Caddy handles TLS renewal; step 4 handles package updates; the rest is yours.

**10 GB fills up faster than you would think.** Docker images and layers are the bulk of
it. Every deploy adds a tagged image — they share the Node base layer, so each one is
tens of megabytes rather than hundreds, but they accumulate. Watch `df -h`.

**One machine, one location.** Workers ran at the edge; this is one server. From Batumi
to a Russian datacentre is roughly 40–80 ms, which you will not notice in this app. But
a reboot is downtime, and there is no failover. The app keeps unsaved reps in the
browser, so a blip mid-workout costs you nothing as long as you stay on the page.

**A deploy is no longer atomic.** `wrangler deploy` swapped a version; here the
container stops and a new one starts, so there is a second or two of 502. Nobody will
see it, but it is not zero.

**No free tier.** Workers cost nothing at this volume; the VDS is a monthly bill.

### What got better

Not everything is a downgrade.

**Builds moved off the box.** This was the one real argument against 1 GB of RAM, and
the pipeline removes it: the server runs `docker pull`, which needs almost nothing.

**Every deploy is tested as an image.** CI starts the exact artifact it is about to
ship, waits for its healthcheck, checks that the health probe is open and that
everything else is not, and drives a full workout — 43 exercises, progression, finish,
history — through it. `wrangler deploy` never did that.

**Rollback is a tag.** The previous image is still on the disk and `.env` records what
is running, so going back is one command that does not need GitHub to be up.

**SQLite on local NVMe is far faster than D1 over the network.** Every query the app
makes is now a local file read measured in microseconds, not a round trip. No cold
starts either.

**One file is the whole database.** Backups, restores, copying the log to your laptop
to poke at it in any SQLite browser — all trivial.

**No vendor API.** The server is Node's standard library and nothing else. It will run
unchanged on any box, in any container runtime, for as long as Node exists.

## Is 1 CPU / 1 GB / 10 GB enough?

**To run it: comfortably.** The container idles around 60–80 MB and one user generates a
handful of requests per workout. The 256 MB cap in `compose.yaml` is generous.

**To build on it: you no longer do.** That was the tight part; CI owns it now.

**For several projects: 1 GB is still the part I would upgrade.** Budget roughly:
Docker daemon and the OS ~250 MB, Caddy ~30 MB, each small Node app 80–150 MB. Two or
three tiny projects fit; four start swapping. If 2 GB is a small step up in price, take
it — the disk too.
