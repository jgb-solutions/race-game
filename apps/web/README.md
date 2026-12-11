# Website: Cloudflare Workers + D1

TanStack Start on **Cloudflare Workers**, with **D1** (SQLite) through Drizzle.

## Local development

`bun run dev` applies the migrations to a local D1 database (`.wrangler/state/`) and starts Vite with the Workers runtime (workerd), so local behaves like production. Bindings are declared in `wrangler.jsonc`; after changing it, run `bun run cf-typegen` to refresh `worker-configuration.d.ts`.

## Database

- Schema: `src/db/schema.ts`. After a change: `bun run db:generate`, then `bun run db:migrate:local` (local) or `bun run db:migrate` (production D1).
- Get the database in code with `getDb()` from `src/db`.

### D1 limits to design around

- **10 GB per database**, and that can't be raised. Big data has to be split across several D1 databases (one binding each), and the app joins across them in code.
- **One query at a time per database** (SQLite has a single writer). Reads are fast; writes queue. Don't write a row per page view or click: send events to Workers Analytics Engine and save hourly totals instead.
- Use `db.batch([...])` for several writes in one round trip.

If the data outgrows D1 (10 GB per database), plan the move to another database: the starter has only SQLite.

## Deploy

Before the first deploy, read `docs/CLOUDFLARE.md`: plan limits, custom domains and DNS, backups.

1. `bunx --bun wrangler login`
2. `bunx --bun wrangler d1 create race` and paste the printed `database_id` into `wrangler.jsonc`.
3. `bun run db:migrate` (applies migrations to the production D1).
4. Deploy from GitHub with **Workers Builds** (the Worker → Settings → Builds → Connect): root directory `/`, build command `bun run build --filter=./apps/web`, deploy command `cd apps/web && bunx --bun wrangler deploy`, non-production branches `cd apps/web && bunx --bun wrangler versions upload`. From then on, merging to `main` deploys; `bun run deploy` is only for the very first deploy or an emergency.
5. Optional: error reports (`SENTRY_DSN` and the `ERRORS_ACCESS_*` Worker secrets, see `docs/ERRORS.md`), and at build time `VITE_SENTRY_DSN` and `VITE_CF_ANALYTICS_TOKEN` (see `.env.example`).

## Server rendering

Every page is server-rendered (SSR) or prerendered, which search engines and link previews need. SPA mode left the starter (2026-11-22): keep pages rendered on the server.

## Costs

Workers Paid is $5/month per account and includes D1 usage up to 5 GB of storage, 25 billion rows read and 50 million rows written a month. Above that, D1 storage is $0.75 per GB-month. Check Cloudflare's pricing pages before launch.
