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
| `SMTP_HOST` | yes | none | SMTP server host for outgoing email. |
| `SMTP_PORT` | yes | none | SMTP server port, an integer from 1 to 65535. |
| `SMTP_SECURITY` | no | `tls` | `tls` for TLS from the start (port 465), `starttls` to require STARTTLS (port 587), `none` for plain SMTP, as with Mailpit. A blank value means `tls`. |
| `SMTP_USERNAME` | no | none | SMTP login. Set it with `SMTP_PASSWORD` or leave both blank. |
| `SMTP_PASSWORD` | no | none | SMTP password. Set it with `SMTP_USERNAME` or leave both blank. |
| `SMTP_FROM` | yes | none | Sender of every email, such as `Finance <finance@localhost>`. |

Copy `.env.example` to `.env` for the app. The Prisma CLI does not read `.env`, so export `DATABASE_URL` in the shell before you run a `prisma` command. Sentry starts before the app reads `.env`, so export `SENTRY_DSN` and `SENTRY_ENVIRONMENT` in the shell to send events from your machine.

## Run locally

```sh
pnpm install
podman run -d --name finance-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=finance -p 5432:5432 postgres:17-alpine
podman run -d --name finance-mail -p 1025:1025 -p 8025:8025 axllent/mailpit
cp .env.example .env
export DATABASE_URL=postgresql://postgres:postgres@localhost:5432/finance
pnpm prisma:deploy
pnpm start:dev
curl http://localhost:3000/health
```

`GET /health` answers `200` with `{ "status": "ok" }`.

Mailpit catches every email the app sends on port 1025, with no login and no TLS, which `.env.example` sets up. Read the emails at http://localhost:8025.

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

## Allocation calculation

`allocateBudgets(salary, budgets)` in `src/budgets/allocation/allocate-budgets.ts` splits a salary across fixed and percentage budgets. It is a copy of the front's `../Finance/src/domain/budgets/allocateBudgets.ts`, kept as pure functions that import nothing outside the folder (AR-PAT-05, AR-DEP-06). No route or MCP tool calls it yet.

- Fixed budgets take their value. Percentage budgets share what is left of the salary, rounded to cents.
- When the percentages sum to 100%, the rounding leftover goes to the largest percentage budget (the first one on a tie) and `remaining` is 0.
- Percentages over 100% set `error`; fixed budgets over the salary set `warning`. The amounts come back in both cases.
- The code keeps the front's order of float steps, so both sides give the same numbers to the last digit.

Both calculations must pass the same cases (AR-TST-03). Each file in `test/fixtures/allocation/` holds `{ source, input, expected }`: `source` names the sample in `../Finance/samples/` or the example in `../Finance/docs/budget-domain-model.md` it comes from, and `expected` is what the front's `allocateBudgets` returns for `input`. `allocate-budgets.spec.ts` runs every file.

`pnpm compare-fixtures` checks that each sample-sourced `input` still equals its sample in `../Finance`, and that each `app-state-*.json` sample has a case. It needs `../Finance` checked out beside this repo, so it runs in the pre-commit hook and not in CI. `pnpm install` sets up the hook through `simple-git-hooks`.

To add a case or update one after the front changes:

1. Write `input` from the sample or doc example and set `source`.
2. Run the front's `allocateBudgets` on it from a scratch script (for example with `pnpm exec tsx` in `../Finance`) and paste the result into `expected`.
3. Run `pnpm exec jest src/budgets/allocation/allocate-budgets.spec.ts` and `pnpm compare-fixtures`.

`pnpm compare-fixtures` compares inputs only. A change to the front's rule shows up here only once you regenerate `expected`.

## Email

`src/email/` sends plain-text email over SMTP. `EmailModule` exports `EmailSender`, an abstract class with one method, `send(to, subject, text)`; it binds it to `SmtpEmailSender`, which uses `nodemailer` and the `SMTP_*` variables. No route sends email yet; sign-up will use it for confirmation links.

- Every email goes from `SMTP_FROM`.
- `send` rejects with the `nodemailer` error when the server does not answer or refuses the login. It does not retry or log; the caller decides.
- `send` passes `to` to `nodemailer` as given, and `nodemailer` reads a comma list as several recipients. The caller checks that `to` is one address.
- With `SMTP_SECURITY=none` and a login, the password travels in clear text. Use `none` only with a local server such as Mailpit.
- `EmailModule` needs a global `ConfigModule` from the module that imports it, as `AppModule` sets up.

`test/email.e2e-spec.ts` sends through a Mailpit container from `testcontainers` and reads the email back through Mailpit's API. The e2e Jest config sets default `SMTP_*` values in `test/support/smtp-env.ts`, so the other e2e tests start `AppModule` without a `.env`.

## Accounts data

`src/auth/` holds the tables and repositories that sign-up, confirm, login and logout will use. No service or route uses them yet; `AuthModule` binds each repository to its Prisma version and exports nothing.

| Table | Columns | Repository |
|---|---|---|
| `users` | `id`, `email` (unique), `password_hash`, `confirmed_at` | `UsersRepository` |
| `sessions` | `token_hash` (key), `user_id`, `expires_at` | `SessionsRepository` |
| `email_tokens` | `token_hash` (key), `user_id`, `expires_at` | `EmailTokensRepository` |

Deleting a user deletes its sessions and email tokens. Times are `timestamptz`.

- `UsersRepository.create(email, passwordHash)` returns the new user, or `null` when the email is taken. `findByEmail(email)` matches the email exactly. `markConfirmed(userId, at)` sets `confirmed_at`, and does nothing for an unknown id.
- `SessionsRepository` and `EmailTokensRepository` share three methods: `create(tokenHash, userId, expiresAt)`, `findValid(tokenHash, now)` and `delete(tokenHash)`. `findValid` returns the row only while `expiresAt` is after `now`; at `now` it counts as expired. `delete` of an unknown hash does nothing.
- The repositories store what they get. The caller hashes passwords and tokens and lower-cases the email before each call (AR-PAT-07). The `email` column is case-sensitive, so an email that is not lower-cased can open a second account.
- Nothing deletes expired sessions or email tokens yet. `findValid` ignores them.

`test/auth-repositories.e2e-spec.ts` runs these repositories against Postgres (see Checks).

## Checks

| Command | What it checks |
|---|---|
| `pnpm lint` | ESLint, with the `ARCHITECTURE.md` rules AR-PAT-10, AR-DEP-02, AR-ERR-02, AR-DEP-04 and AR-PAT-03 |
| `pnpm typecheck` | TypeScript on `src/` and `test/`, no emit |
| `pnpm depcruise` | dependency-cruiser, with AR-BND-01, AR-DEP-01, AR-DEP-03 to AR-DEP-07 and AR-API-01 |
| `pnpm test` | Unit tests, `src/**/*.spec.ts` and `scripts/**/*.spec.ts` |
| `pnpm test:e2e` | E2E tests, `test/**/*.e2e-spec.ts`, on Postgres and Mailpit containers from `testcontainers` |

`pnpm lint:fix` fixes what ESLint can. CI runs all five checks on every push to `main`. The pre-commit hook runs `pnpm compare-fixtures` (see Allocation calculation).

With Podman, point `testcontainers` at the Podman socket before `pnpm test:e2e`:

```sh
export DOCKER_HOST="unix://$(podman machine inspect --format '{{.ConnectionInfo.PodmanSocket.Path}}')"
export TESTCONTAINERS_RYUK_DISABLED=true
```
