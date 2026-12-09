# Deploying Family Check-In to AWS Lightsail

## The idea in one paragraph

Right now the app runs on your laptop with `docker compose up`. Deploying means
renting a computer from Amazon that stays on all the time (a **Lightsail server**) and
running the same setup there. Think of it like moving a food truck from your
driveway to a permanent spot. The truck (your containers) doesn't change; it just
needs an address (a **domain**) and an open front window (**Caddy**, which handles
HTTPS). Everything else stays locked inside.

```
phone ──https──▶ Caddy (ports 80/443, the only open door)
                   ├── /api/*  ──▶ Check-In API ──▶ Kafka ──▶ streak / leaderboard / notification
                   └── the rest ─▶ the React app        ▲             │
                                                        └── Postgres ◀┘
```

## Files involved

| File | What it does |
|---|---|
| `docker-compose.prod.yml` | The whole system for the server. Only Caddy is reachable from the internet. |
| `frontend/Dockerfile` | Builds the React app, then puts it inside a Caddy web server. |
| `frontend/Caddyfile` | Serves the site, forwards `/api/*` to the API, gets the HTTPS certificate. |
| `.env.prod.example` | The 3 settings you fill in on the server (domain + 2 secrets). |

## What you need first

- An **AWS account**.
- A **domain name**, for example `famcheckin.com` or a subdomain of one you own.
  You can buy one in AWS Route 53 or anywhere else (Namecheap, Cloudflare, ...).

## Step 1: Launch the server (Lightsail)

AWS Console → search **Lightsail** → **Create instance**:

| Setting | Value | Why |
|---|---|---|
| Region | The one closest to your family | Faster pages. |
| Platform / blueprint | **Linux/Unix** → **OS Only** → **Ubuntu 24.04 LTS** | |
| SSH key | **Create custom key** named `famtracker`, download the `.pem` file | This is how you log in from your Mac. Keep it safe. |
| Plan | **2 GB memory** (dual-stack, the one with a public IPv4) | Kafka + Postgres + 6 small services. 1 GB is too small. |
| Name | `famtracker` | |

Then, on the instance's page:

1. **Static IP** (Networking tab → **Attach static IP** → create one). Without it,
   the address changes when the server stops and starts. A static IP is free while
   it's attached to a server.
2. **Firewall** (Networking tab → IPv4 firewall). Lightsail starts with SSH (22)
   and HTTP (80) open. Make it exactly:
   - **SSH (22)**: edit it, tick *Restrict to IP address*, and enter your own IP
     (search "what is my IP"). Lightsail's in-browser SSH button keeps working.
   - **HTTP (80)**: anywhere.
   - **HTTPS (443)**: **add** this rule, anywhere.
   - Nothing else. Do NOT open 5432 or 9092.
   - Do the same in the **IPv6 firewall**, or delete its rules if you don't use IPv6.
3. **Automatic snapshots** (Snapshots tab → turn on). Lightsail copies the whole
   server once a day and keeps the last 7. That's your backup if the server dies.

Cost: the 2 GB plan is a flat monthly price (about $12), with the static IP
included. Snapshots add a little per GB. Check current pricing on the Lightsail
page, and set a **billing alert** (Billing → Budgets).

## Step 2: Point your domain at the server

In your domain's DNS settings, add an **A record**:

| Type | Name | Value |
|---|---|---|
| A | `@` (or a subdomain like `checkin`) | your static IP |

Check it worked (can take a few minutes):

```bash
dig +short your-domain.com    # should print your static IP
```

Do this before Step 5. Caddy needs the domain to already point at the server to get the HTTPS certificate.

## Step 3: Log in and install Docker

From your Mac:

```bash
chmod 400 ~/Downloads/famtracker.pem
ssh -i ~/Downloads/famtracker.pem ubuntu@YOUR_STATIC_IP
```

On the server:

```bash
# Docker + Compose
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu

# 2 GB of swap: extra breathing room so Kafka never runs the server out of memory
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab

exit   # log out and back in so the docker group applies
```

## Step 4: Get the code and fill in the secrets

Commit and push your latest work from your Mac first. Then on the server:

```bash
git clone https://github.com/jjnhwg/famtracker.git
cd famtracker
cp .env.prod.example .env.prod
openssl rand -hex 32    # run twice: one for POSTGRES_PASSWORD, one for SECRET_KEY
nano .env.prod          # set DOMAIN, POSTGRES_PASSWORD, SECRET_KEY
```

`.env.prod` stays on the server only. It is in `.gitignore`.

## Step 5: Start it

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

The first build takes several minutes. Then check:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod ps     # everything "Up"
curl https://YOUR_DOMAIN/api/health                                   # {"status":"ok"}
```

Open `https://YOUR_DOMAIN` on your phone, sign up, and check in.

Tip: save typing with an alias on the server:

```bash
echo "alias prod='docker compose -f ~/famtracker/docker-compose.prod.yml --env-file ~/famtracker/.env.prod'" >> ~/.bashrc
source ~/.bashrc
prod ps
prod logs -f streak-service
```

## Everyday tasks

**Deploy a new version** (after pushing to GitHub). From your Mac, in one step:

```bash
scripts/deploy.sh
```

It needs a `.env.deploy` file in the repo root once (it's gitignored):

```bash
DEPLOY_HOST=YOUR_STATIC_IP
DEPLOY_DOMAIN=YOUR_DOMAIN
DEPLOY_KEY=~/Downloads/famtracker.pem
```

It checks `main` is pushed, pulls and rebuilds on the server, then waits for the
health check. To do the same by hand on the server:

```bash
cd ~/famtracker && git pull
prod up -d --build
```

Kafka keeps its events and each consumer keeps its offset, so a service that
restarts picks up exactly where it left off.

**See logs:** `prod logs -f checkin-api` (or any service name).

**Back up the database** (do this before risky changes):

```bash
prod exec postgres pg_dump -U famtracker famtracker > backup-$(date +%F).sql
```

Copy it to your Mac with
`scp -i ~/Downloads/famtracker.pem ubuntu@YOUR_STATIC_IP:~/backup-*.sql .`

## If something goes wrong

| Symptom | Likely cause | Check |
|---|---|---|
| Site doesn't load at all | Firewall missing 80/443, or DNS not pointing at the server yet | `dig +short YOUR_DOMAIN`, Lightsail Networking tab (IPv4 and IPv6 firewall) |
| Certificate / HTTPS error | DNS wasn't ready when Caddy started | `prod logs web`, then `prod restart web` |
| Check-in works but streak doesn't update | A consumer is down or stuck | `prod ps`, `prod logs streak-service` |
| Server very slow / containers restarting | Out of memory | `free -h`, `docker stats` |
| Can't log in (cookie not kept) | Using `http://` instead of `https://` | Login cookies only work over HTTPS |

Every incident like this is worth writing in the incident log from SPEC.md.
