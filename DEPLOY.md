# Deploy KaamMitra

Use Node 24 and a long-running Express service behind one trusted HTTPS reverse proxy. Keep the service port private. The proxy must overwrite incoming forwarded headers, including X-Forwarded-Proto. The app uses secure session cookies in production.

## Required configuration

Set secrets through your host. For the Docker commands below, put them in a restricted file outside the checkout at /secure/kaam.env.

- DATABASE_URL must be a PostgreSQL connection string reachable over TCP from the container. Require certificate verification for remote connections. Use a dedicated database. The default pool limit is 10 per service instance.
- SESSION_SECRET must be a stable random secret of at least 32 characters. Generate one with openssl rand -hex 32.
- EMAIL_USER and EMAIL_PASSWORD authenticate SMTP. Set EMAIL_HOST, EMAIL_PORT, EMAIL_SECURE and EMAIL_FROM for your provider. Defaults use Gmail on port 587 with STARTTLS. Check real delivery and resend with a test account before launch.
- The container uses PORT=5000. Keep UPLOAD_DIR=/data/uploads on a private volume writable by UID 1000. Encrypt and back up both the volume and database. Use a single instance until shared storage is configured.
- Keep SEED_ON_START off. Leave optional AI disabled unless configured with a server-side OPENAI_API_KEY and VITE_ENABLE_CHAT=true during the client build. Set provider spending limits and rate-limit chatbot requests at the proxy. Payment demo screens do not settle funds.

## First release

Build from the repository root. Back up existing data first. For a previously untracked schema, reconcile migration history before applying the baseline. Never force a schema push against production.

```sh
docker build -t kaammitra:release .
docker run --rm --env-file /secure/kaam.env kaammitra:release npm run db:migrate
docker run -d --name kaammitra --restart unless-stopped \
  --env-file /secure/kaam.env -p 127.0.0.1:5000:5000 \
  -v kaammitra-private:/data/uploads kaammitra:release
curl -fsS http://127.0.0.1:5000/readyz
```

For a Node host, install with npm ci --include=dev, then run npm run check, npm test and npm run build. Keep build dependencies installed because the bundled server imports Vite. Run npm run db:migrate once per release and start with npm start.

## Before opening traffic

Check /healthz for process health and /readyz for database access. Over HTTPS, register both roles, verify email, sign out and back in, post a job, search by city, apply, review as employer and exchange messages. Verify that anonymous users cannot see contact details or applications. Use a synthetic image to test document access and persistence after restart. Confirm support contact, terms, privacy notice and document retention before collecting real IDs.

Keep the previous image and a tested backup. If checks fail, stop traffic, restore the previous image and roll back incompatible schema changes from the backup before reopening.
