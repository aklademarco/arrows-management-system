# VPS deployment with Docker and NGINX

ACMS runs on one Ubuntu VPS with this topology:

```text
Internet -> NGINX :80/:443 -> 127.0.0.1:3000 (Next.js)
                           -> 127.0.0.1:4000 (NestJS /api/v1)
Docker                         api -> postgres:5432
```

Only NGINX is public. PostgreSQL, the API, and the web server are not exposed
to the internet. Certbot obtains and renews the TLS certificate.

## Requirements

- Ubuntu 24.04 VPS with at least 2 GB RAM
- A domain with an `A` record pointing to the VPS
- Verified Resend sending domain and API key
- Optional Hubtel Programmable SMS credentials if SMS is enabled

## 1. Prepare the server

Run as root:

```bash
apt update && apt upgrade -y
apt install -y ca-certificates curl nginx certbot python3-certbot-nginx \
  ufw fail2ban unattended-upgrades
curl -fsSL https://get.docker.com | sh

adduser --disabled-password --gecos "" deploy
usermod -aG docker deploy
install -d -o deploy -g deploy -m 750 /opt/arrows

ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

systemctl enable --now docker nginx fail2ban unattended-upgrades
```

Install the deployment public key in `/home/deploy/.ssh/authorized_keys`.
Confirm key-based login in another terminal before disabling SSH password and
root login.

For a 2 GB VPS, add swap:

```bash
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

## 2. Production environment

Copy `.env.production.example` to `/opt/arrows/.env`, replace every
placeholder, then protect it:

```bash
chown deploy:deploy /opt/arrows/.env
chmod 600 /opt/arrows/.env
```

Generate strong secrets on the server:

```bash
openssl rand -base64 36  # POSTGRES_PASSWORD
openssl rand -base64 48  # JWT_ACCESS_SECRET
```

Important values:

```dotenv
# EMAIL_FROM must use a domain shown as verified in the Resend dashboard.
EMAIL_FROM=Arrows Church <no-reply@your-verified-domain.com>
APP_DOMAIN=church.example.com
WEB_URL=https://church.example.com
CORS_ORIGIN=https://church.example.com
API_URL=http://api:4000/api/v1
POSTGRES_PORT=5432
```

`APP_DOMAIN` has no protocol. The API URL is intentionally private because
Next.js server actions call NestJS over the Docker network.

## 3. Configure NGINX and HTTPS

Copy `deploy/nginx/arrows.conf` to the VPS and replace `YOUR_DOMAIN`:

```bash
sed 's/YOUR_DOMAIN/church.example.com/g' deploy/nginx/arrows.conf \
  > /etc/nginx/sites-available/arrows
ln -s /etc/nginx/sites-available/arrows /etc/nginx/sites-enabled/arrows
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx
```

After DNS points to the VPS, obtain TLS:

```bash
certbot --nginx -d church.example.com --redirect
certbot renew --dry-run
```

The NGINX configuration preserves `/api/v1/...` when proxying to NestJS and
routes all other requests to Next.js. Uploads are limited to 15 MB.
It also serves uploaded images from `/opt/arrows/media` at `/media/` (see 8a).

## 4. First application deployment

Copy `docker-compose.yml` to `/opt/arrows/docker-compose.yml`. If the GHCR
packages are private, log in once as `deploy` using a read-only package token:

```bash
docker login ghcr.io
```

Start the application:

```bash
cd /opt/arrows
docker compose --env-file .env --profile production pull
docker compose --env-file .env --profile production up -d
docker compose --env-file .env --profile production ps
```

The API image runs pending SQL migrations before NestJS starts. Migration
execution uses a PostgreSQL advisory lock and is safe to retry.

Verify locally and publicly:

```bash
curl --fail http://127.0.0.1:4000/api/v1/health
curl --fail https://church.example.com/api/v1/health
docker compose --env-file .env --profile production logs --tail=100 api web
```

## 5. Initial administrator

Temporarily add `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` to the
server `.env`, then run:

```bash
cd /opt/arrows
docker compose --env-file .env --profile production run --rm \
  api node scripts/seed-admin.cjs
```

Remove `INITIAL_ADMIN_PASSWORD` immediately afterward.

## 6. GitHub Actions deployment

The repository contains CI and tag-based deployment workflows. Configure:

| GitHub secret | Value |
| --- | --- |
| `VPS_HOST` | VPS IP or SSH hostname |
| `VPS_USER` | `deploy` |
| `VPS_SSH_KEY` | Private deployment key |
| `VPS_KNOWN_HOSTS` | Verified SSH host-key entry |
| `APP_URL` | `https://church.example.com` |

Ensure `/opt/arrows` belongs to `deploy`. A version tag builds and publishes
both images, uploads the Compose file, activates the exact tag, and checks the
public health endpoint:

```bash
git tag v0.1.0
git push origin v0.1.0
```

## 7. Rollback

Redeploy the preceding image tag:

```bash
cd /opt/arrows
IMAGE_TAG=v0.0.9 docker compose --env-file .env --profile production pull
IMAGE_TAG=v0.0.9 docker compose --env-file .env --profile production up -d
```

Database migrations are forward-only; repair a faulty migration with a new
migration unless a verified database restore is required.

## 8. Backups

Create a daily PostgreSQL dump and copy an encrypted version off the VPS:

```bash
install -d -m 700 /var/backups/arrows
docker exec arrows-postgres pg_dump -U arrows -d arrows_cms -Fc \
  > "/var/backups/arrows/arrows_$(date +%F).dump"
```

Use the actual database user/name from `.env`. Production backups need
encryption, off-server storage, retention rules, monitoring, and a quarterly
test restore.

Uploaded images are **not** in the database. Back up `/opt/arrows/media` with
the database dump, for example:

```bash
tar -czf "/var/backups/arrows/media_$(date +%F).tar.gz" -C /opt/arrows media
```

## 8a. Image storage

Profile photos, feed flyers, publicity flyers and preacher images are stored on
the VPS in `/opt/arrows/media`. The API container writes them (mounted at
`/data/media`) and the host's nginx serves them at `https://YOUR_DOMAIN/media/`.
Each deployment creates the folder and gives it to uid 1000 (the container's
`node` user).

**If the web app is hosted elsewhere** (for example on Vercel, with only the
API on the VPS at `api.YOUR_DOMAIN`), `YOUR_DOMAIN/media/` never reaches the
VPS. Put the `location ^~ /media/` block in the API's HTTPS `server` block and
set `MEDIA_PUBLIC_URL=https://api.YOUR_DOMAIN/media` in `.env`, then recreate the
API container (`docker compose --env-file .env --profile production up -d api`).
Images already saved with the old address can be repointed with:

```bash
docker exec -i arrows-postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
UPDATE member_profiles SET profile_photo_url = regexp_replace(profile_photo_url, '^https://[^/]+/media/', 'https://api.YOUR_DOMAIN/media/') WHERE profile_photo_url ~ '^https://[^/]+/media/';
UPDATE announcements SET flyer_url = regexp_replace(flyer_url, '^https://[^/]+/media/', 'https://api.YOUR_DOMAIN/media/') WHERE flyer_url ~ '^https://[^/]+/media/';
UPDATE ministry_attachments SET cloudinary_url = regexp_replace(cloudinary_url, '^https://[^/]+/media/', 'https://api.YOUR_DOMAIN/media/') WHERE cloudinary_url ~ '^https://[^/]+/media/';
UPDATE event_liturgies SET preacher_image_url = regexp_replace(preacher_image_url, '^https://[^/]+/media/', 'https://api.YOUR_DOMAIN/media/') WHERE preacher_image_url ~ '^https://[^/]+/media/';
SQL
``` Images are re-encoded to WebP, so a typical photo is 50–300 KB.

**One-time setup when moving from Cloudinary**

1. Deploy this release. Then update nginx with the new `location ^~ /media/`
   block from `deploy/nginx/arrows.conf`, and run `nginx -t && systemctl reload nginx`.
2. Old Cloudinary links keep working until they are copied. The copy reads
   the public image links, so it needs no Cloudinary keys.
3. Preview, then copy the existing images onto the server:

   ```bash
   docker exec arrows-api node dist/media/import-cloudinary.js --dry-run
   docker exec arrows-api node dist/media/import-cloudinary.js
   ```

   It is safe to run again: each image is downloaded once, and anything that
   failed is retried. Rows whose image cannot be fetched keep their Cloudinary
   link. Each run is recorded in the audit log.
4. Upload a profile photo and confirm it loads from `/media/`.
5. The `CLOUDINARY_*` lines in `.env` are no longer used and can be removed.
   Keep the Cloudinary account until the import reports no failures.

To check disk use: `du -sh /opt/arrows/media`.

## 9. Useful commands

```bash
docker compose --env-file .env --profile production ps
docker compose --env-file .env --profile production logs -f api
docker compose --env-file .env --profile production restart web api
docker compose --env-file .env --profile production pull
docker compose --env-file .env --profile production up -d --remove-orphans
nginx -t && systemctl reload nginx
```

Local development continues to start only PostgreSQL because web and API use
the `production` profile:

```bash
docker compose up -d
pnpm dev
```

## 10. Go-live checklist

- DNS points to the VPS and Certbot serves a valid certificate.
- Only ports 22, 80, and 443 are publicly reachable.
- PostgreSQL listens only on `127.0.0.1` and the Docker network.
- `/opt/arrows/.env` is mode `600` with no placeholder secrets.
- Migrations and initial admin creation complete successfully.
- Member and administrator login work through the public domain.
- Phone geolocation and attendance check-in work over HTTPS.
- Resend, image uploads, and optional Hubtel integrations are tested.
- A database backup has been restored successfully.
- External monitoring checks `/api/v1/health` every five minutes.

## Troubleshooting: container storage is full

`failed to copy ... /var/lib/containerd/.../data: no space left on device`
means the host receiving container layers has exhausted disk space or inodes.
Check the failed Actions step: image builds use GitHub runners; **Activate
release** pulls images onto the VPS. Each image now builds on a separate runner
in both CI and deployment to avoid retaining both builds on one disk. Deployment
waits for both image jobs to succeed.

For a VPS pull failure, SSH into the VPS and inspect storage before retrying:

```bash
df -h / /var/lib/containerd /var/lib/docker
df -i / /var/lib/containerd /var/lib/docker
docker system df -v
docker image ls
```

Paths may differ with the Docker installation. The workflow also prints disk
and inode usage before pulling images and after each runner build.

If unused images are consuming the space, remove only old release images you
no longer need with `docker image rm IMAGE_ID`, keeping the running release and
any release needed for rollback. Unused build cache can be reclaimed with
`docker builder prune --filter 'until=168h'` (review the interactive prompt).
Recheck free space, then rerun the failed deployment job. If there is no
reclaimable storage, expand the VPS disk before retrying; downloading and
unpacking new layers requires space alongside the current release.

Do not delete containerd files manually or prune volumes: PostgreSQL data lives
in the `arrows_cms_postgres_data` volume. The workflow does not automatically
remove production images, volumes, or rollback releases.
