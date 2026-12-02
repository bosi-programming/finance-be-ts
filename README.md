# finance-be-ts

TypeScript and Nest.js back-end for the finance front-end at `../Finance`. Read `ARCHITECTURE.md` before you change code.

## Requirements

- Node 24
- pnpm 10.26.0 (pinned in `package.json` `packageManager`; `corepack enable` picks it up)
- Postgres 17, or Podman or Docker to run it

## Environment

| Variable | Required | Default | Use |
|---|---|---|---|
| `DATABASE_URL` | yes | none | Postgres connection string. The app does not start without it, or when Postgres does not answer. |
| `PORT` | no | `3000` | HTTP port, an integer from 1 to 65535. |
| `SENTRY_DSN` | no | none | Sentry DSN for errors and logs. Sentry stays off when it is unset or blank. |
| `SENTRY_ENVIRONMENT` | no | Sentry's default | Environment name on each Sentry event, such as `production`. |

Copy `.env.example` to `.env` for the app. The Prisma CLI does not read `.env`, so export `DATABASE_URL` in the shell before you run a `prisma` command. Sentry starts before the app reads `.env`, so export `SENTRY_DSN` and `SENTRY_ENVIRONMENT` in the shell to send events from your machine.

## Run locally

```sh
pnpm install
podman run -d --name finance-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=finance -p 5432:5432 postgres:17-alpine
cp .env.example .env
export DATABASE_URL=postgresql://postgres:postgres@localhost:5432/finance
pnpm prisma:deploy
pnpm start:dev
curl http://localhost:3000/health
```

`GET /health` answers `200` with `{ "status": "ok" }`.

## Errors and logs

The app sends errors and logs to Sentry when `SENTRY_DSN` is set. With it unset or blank, as in tests and CI, Sentry stays off and the app logs to the console only.

- `src/instrument.ts` starts Sentry. `src/main.ts` imports it on its first line, before any Nest import.
- `SentryLogger` in `src/common/` prints each Nest `Logger` call to the console, as before, and sends it to Sentry Logs at the same level (`verbose` goes as `trace`).
- `AllExceptionsFilter` in `src/common/` catches every error a route throws and answers with Nest's default status and body. It sends errors that are not an `HttpException` to Sentry as issues, with their stack. It does not send any `HttpException`, 4xx or 5xx, as an issue; it logs it once instead, as `warn` below 500 and as `error` from 500.
- Nest logs other errors itself, once, under the `ExceptionsHandler` context.

To try it from your machine, export the DSN in the shell and start the app:

```sh
export SENTRY_DSN=<DSN from the finance-be-ts Sentry project>
export SENTRY_ENVIRONMENT=local
pnpm start:dev
```

## Checks

| Command | What it checks |
|---|---|
| `pnpm lint` | ESLint, with the `ARCHITECTURE.md` rules AR-PAT-10, AR-DEP-02, AR-ERR-02, AR-DEP-04 and AR-PAT-03 |
| `pnpm typecheck` | TypeScript on `src/` and `test/`, no emit |
| `pnpm depcruise` | dependency-cruiser, with AR-BND-01, AR-DEP-01, AR-DEP-03 to AR-DEP-07 and AR-API-01 |
| `pnpm test` | Unit tests, `src/**/*.spec.ts` |
| `pnpm test:e2e` | E2E tests, `test/**/*.e2e-spec.ts`, on a Postgres container from `testcontainers` |

`pnpm lint:fix` fixes what ESLint can. CI runs all five checks on every push to `main`.

With Podman, point `testcontainers` at the Podman socket before `pnpm test:e2e`:

```sh
export DOCKER_HOST="unix://$(podman machine inspect --format '{{.ConnectionInfo.PodmanSocket.Path}}')"
export TESTCONTAINERS_RYUK_DISABLED=true
```
