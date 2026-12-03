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
| `PUBLIC_URL` | yes | none | Address people reach the app at, such as `http://localhost:3000`. Confirm links in emails start with it. Trailing slashes are dropped. |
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

`GET /health` answers `200` with `{ "status": "ok" }`. It needs no login; every other route does (see Accounts and login).

Mailpit catches every email the app sends on port 1025, with no login and no TLS, which `.env.example` sets up. Read the emails at http://localhost:8025.

## Container image

CI publishes `ghcr.io/bosi-programming/finance-be-ts` for `linux/amd64` and `linux/arm64` after the `check` and `image` jobs pass on a push to `main`. It tags each image `latest` and `sha-<short commit>`.

Build it and run it against Postgres and Mailpit on a Podman network:

```sh
podman build -f Containerfile -t finance-be-ts:local .
podman network create finance-net
podman run -d --name finance-pg --network finance-net -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=finance postgres:17-alpine
podman run -d --name finance-mail --network finance-net axllent/mailpit
until podman exec finance-pg pg_isready -U postgres -d finance; do sleep 1; done
podman run -d --name finance-be-ts --network finance-net -p 3000:3000 \
  -e DATABASE_URL=postgresql://postgres:postgres@finance-pg:5432/finance \
  -e PUBLIC_URL=http://localhost:3000 \
  -e SMTP_HOST=finance-mail -e SMTP_PORT=1025 -e SMTP_SECURITY=none \
  -e SMTP_FROM=finance@localhost \
  finance-be-ts:local
podman logs finance-be-ts
podman run --rm --network finance-net docker.io/curlimages/curl -si http://finance-be-ts:3000/health
```

`podman build` builds for the host's platform. Add `--platform linux/amd64` or `--platform linux/arm64` to build for the other one.

Podman reads `.containerignore`, which keeps `.git`, `.github`, `node_modules`, `dist`, `coverage`, `recipes`, `test`, `.env` and the repo docs out of the build context.

The image runs `prisma migrate deploy` before it starts the app, so the logs list the migrations it applied. When a required variable is missing, Postgres does not answer, or a migration fails, the container exits non-zero and the app does not start. The app runs as the `node` user, on the port `PORT` sets (`3000` by default). Pass the optional variables from Environment with `-e` the same way.

`scripts/check-image.sh` builds the image, runs it against Postgres and fails unless the app runs as a user other than root, `node_modules/.bin/prisma` exists, `/health` answers 200 and every migration applied. The CI `image` job runs it, and `publish` waits for that job. Run it locally with `CONTAINER_ENGINE=podman scripts/check-image.sh`.

## Errors and logs

The app sends errors and logs to Sentry when `SENTRY_DSN` is set. With it unset or blank, as in tests and CI, Sentry stays off and the app logs to the console only.

- `src/instrument.ts` starts Sentry. `src/main.ts` imports it on its first line, before any Nest import.
- `SentryLogger` in `src/common/` prints each Nest `Logger` call to the console, as before, and sends it to Sentry Logs at the same level (`verbose` goes as `trace`).
- `AllExceptionsFilter` in `src/common/` catches every error a route throws and answers with Nest's default status and body. It first turns a `DomainError` into the `HttpException` of its kind: `bad-request` 400, `unauthorized` 401, `forbidden` 403, `conflict` 409, `not-found` 404. It sends errors that are not an `HttpException` to Sentry as issues, with their stack. It does not send any `HttpException`, 4xx or 5xx, as an issue; it logs it once instead, as `warn` below 500 and as `error` from 500.
- Nest logs other errors itself, once, under the `ExceptionsHandler` context.

To try it from your machine, export the DSN in the shell and start the app:

```sh
export SENTRY_DSN=<DSN from the finance-be-ts Sentry project>
export SENTRY_ENVIRONMENT=local
pnpm start:dev
```

## Allocation calculation

`allocateBudgets(salary, budgets)` in `src/budgets/allocation/allocate-budgets.ts` splits a salary across fixed and percentage budgets. It is a copy of the front's `../Finance/src/domain/budgets/allocateBudgets.ts`, kept as pure functions that import nothing outside the folder (AR-PAT-05, AR-DEP-06). `POST /allocations` and the `calculate_allocation` MCP tool call it (see Allocations and MCP server).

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

## Allocations

`src/allocations/` runs the allocation calculation for logged-in API clients and the `calculate_allocation` MCP tool. It saves nothing. The front keeps its own calculation and does not call this route (AR-BND-02).

| Route | Login | Body | Answer |
|---|---|---|---|
| `POST /allocations` | yes | `{ salary, budgets }` | `200` with what `allocateBudgets` returns: `{ salary, fixedTotal, percentageTotal, remainder, remaining, allocations, categoryTotals, error, warning }`. `400` invalid body; `401` no valid token; `413` body over 100 kB. |

- The body takes the rules of `PUT /app-state` without `version`: `salary` a number at least 0, `budgets` an array, may be empty, of objects with non-empty `id`, `name` and `category` free of `\u0000`, `type` `fixed` or `percentage`, and `value` a number at least 0. Any other key, `version` included, answers `400`.
- Percentages over 100% and fixed budgets above the salary answer `200`, with the message in `error` or `warning`, as the front shows them.
- `AllocateDto` in `src/allocations/dto/` copies the rules of `BudgetDto` in `src/app-state/dto/`, since a module may not import another module's DTO (AR-API-01). Change both together.
- `AllocationsService.allocate` returns `allocateBudgets(salary, budgets)` unchanged. `AllocationsService.allocateStored(userId)` does the same on the caller's stored `AppState`, loaded through the `AppStateService` that `AppStateModule` exports, and throws `AppStateNotFoundError` when there is none. `AllocationsModule` exports the service.
- A `category` named after an `Object` member, such as `__proto__` or `constructor`, gives a wrong `categoryTotals` entry.

To try it on a local run, after logging in:

```sh
curl -X POST localhost:3000/allocations -H 'Authorization: Bearer <token>' -H 'Content-Type: application/json' -d '{"salary":5000,"budgets":[{"id":"1","name":"Rent","type":"fixed","value":1500,"category":"Home"},{"id":"2","name":"Savings","type":"percentage","value":20,"category":"Future"}]}'
```

`src/allocations/allocations.service.spec.ts` runs every case in `test/fixtures/allocation/` through the service, and `test/allocations.e2e-spec.ts` posts each one to the whole app and checks the body rules (see Checks).

## Email

`src/email/` sends plain-text email over SMTP. `EmailModule` exports `EmailSender`, an abstract class with one method, `send(to, subject, text)`; it binds it to `SmtpEmailSender`, which uses `nodemailer` and the `SMTP_*` variables. Sign-up uses it to send the confirm link.

- Every email goes from `SMTP_FROM`.
- `send` rejects with the `nodemailer` error when the server does not answer or refuses the login. It does not retry or log; the caller decides.
- `send` passes `to` to `nodemailer` as given, and `nodemailer` reads a comma list as several recipients. The caller checks that `to` is one address.
- With `SMTP_SECURITY=none` and a login, the password travels in clear text. Use `none` only with a local server such as Mailpit.
- `EmailModule` needs a global `ConfigModule` from the module that imports it, as `AppModule` sets up.

`test/email.e2e-spec.ts` sends through a Mailpit container from `testcontainers` and reads the email back through Mailpit's API. The e2e Jest config sets default `SMTP_*` values in `test/support/smtp-env.ts`, so the other e2e tests start `AppModule` without a `.env`.

## Accounts and login

`src/auth/` lets a person sign up with email and password, confirm the email, log in and log out. A global guard refuses every route that does not carry `@Public()` unless the call has a valid session token.

| Route | Login | Body or query | Answer |
|---|---|---|---|
| `POST /auth/sign-up` | no | `{ email, password }` | `201`, empty. `409` taken email; `400` invalid email or password under 8 characters. |
| `GET /auth/confirm?token=` | no | `token` from the email | `200`, an HTML page saying the email is confirmed. `400` unknown, used or expired token. |
| `POST /auth/login` | no | `{ email, password }` | `200` `{ token }`. `401` wrong email or password; `403` email not confirmed. |
| `POST /auth/logout` | yes | none | `204`. Ends the session of the token sent. |
| `GET /auth/me` | yes | none | `200` `{ userId }`, a number. |

Send the token as `Authorization: Bearer <token>`. Errors use Nest's body, `{ statusCode, message, error }`.

- Sign-up trims and lower-cases the email, stores the password as an `argon2` hash, and mails `<PUBLIC_URL>/auth/confirm?token=<token>`. The link lasts 24 hours and works once. If the email does not go out, sign-up deletes the new account and answers the error, so the person can try again.
- Sign-up takes one plain address. `a@x.test, b@x.test` and `Name <a@x.test>` answer `400` and send nothing.
- Login checks the password before the confirmation. Unknown email and wrong password give the same `401`; only a caller with the right password sees `403`.
- A session lasts 30 days. Logout deletes it; an expired or deleted token answers `401`.
- Tokens are 32 random bytes in base64url. The database keeps only their SHA-256 hex.
- `AuthGuard` in `src/common/` checks the token through the abstract `SessionVerifier`, also in `src/common/`. `AuthModule` binds it to `AuthService` and registers the guard as `APP_GUARD`, so `src/common/` imports nothing from `src/auth/`. The guard puts the caller's id and token on the request; `@CurrentUserId()` and `@SessionToken()` read them in a controller.
- `AuthService` throws the errors in `auth.errors.ts`, which extend `DomainError`; `AllExceptionsFilter` maps them to status codes (see Errors and logs).
- No route limits how often a caller can try to log in or sign up yet.

To try it on a local run, after the Run locally steps:

```sh
curl -i -X POST localhost:3000/auth/sign-up -H 'Content-Type: application/json' -d '{"email":"a@x.test","password":"password1"}'
# open the link in the email at http://localhost:8025
curl -X POST localhost:3000/auth/login -H 'Content-Type: application/json' -d '{"email":"a@x.test","password":"password1"}'
curl localhost:3000/auth/me -H 'Authorization: Bearer <token>'
```

### Accounts data

| Table | Columns | Repository |
|---|---|---|
| `users` | `id`, `email` (unique), `password_hash`, `confirmed_at` | `UsersRepository` |
| `sessions` | `token_hash` (key), `user_id`, `expires_at` | `SessionsRepository` |
| `email_tokens` | `token_hash` (key), `user_id`, `expires_at` | `EmailTokensRepository` |
| `app_states` | `id`, `user_id` (unique), `state` (`jsonb`), `updated_at` | `AppStateRepository`, in `src/app-state/` (see App state) |

Deleting a user deletes its sessions, email tokens and app state. Times are `timestamptz`.

- `UsersRepository.create(email, passwordHash)` returns the new user, or `null` when the email is taken. `findByEmail(email)` matches the email exactly. `markConfirmed(userId, at)` sets `confirmed_at`, and does nothing for an unknown id. `delete(userId)` removes the user.
- `SessionsRepository` and `EmailTokensRepository` share three methods: `create(tokenHash, userId, expiresAt)`, `findValid(tokenHash, now)` and `delete(tokenHash)`. `findValid` returns the row only while `expiresAt` is after `now`; at `now` it counts as expired. `delete` of an unknown hash does nothing.
- The repositories store what they get. `AuthService` hashes passwords and tokens and lower-cases the email before each call (AR-PAT-07). The `email` column is case-sensitive, so code that skips the service and does not lower-case the email can open a second account.
- Nothing deletes expired sessions or email tokens yet. `findValid` ignores them.

Unit specs for the service, controller and guard sit beside the code. `test/auth.e2e-spec.ts` runs the whole flow, with the email read back from Mailpit, and `test/auth-repositories.e2e-spec.ts` runs the repositories against Postgres (see Checks).

## App state

`src/app-state/` saves and loads the whole `AppState` of the logged-in person, as `../Finance/docs/data-schema.md` describes it, so the front can load it on another device. Each person has one row in `app_states`; a save replaces it whole, and the last write wins (AR-DAT-02).

| Route | Login | Body | Answer |
|---|---|---|---|
| `GET /app-state` | yes | none | `200` `{ state, updatedAt }`. `404` when the person has saved nothing yet. |
| `PUT /app-state` | yes | the `AppState` | `200` `{ state, updatedAt }`, as stored. `400` invalid state or two budgets with one `id`; `413` body over 100 kB. |

`updatedAt` is an ISO 8601 string, the time of the last save. Without a token both routes answer `401`.

- `PUT` takes `version` `v0`, a `salary` of at least 0 (not `null`) and a `budgets` array, which may be empty. Each budget needs a non-empty `id`, `name` and `category`, a `type` of `fixed` or `percentage`, and a `value` of at least 0. Each item of `budgets` must be an object, and `id`, `name` and `category` may not hold the null character `\u0000`, which Postgres `jsonb` refuses. Any other key, at the top or inside a budget, answers `400`.
- A body nested too deeply for the global `ValidationPipe` answers `400` `Request body is nested too deeply`, not `500`.
- Percentages that add up to more than 100% and fixed budgets above the salary save as sent; the calculation reports them, not the save.
- `AppStateService` checks that budget ids are unique, stamps the save time and throws `AppStateNotFoundError` (`not-found`) or `DuplicateBudgetIdError` (`bad-request`). `AppStateModule` exports it for other modules.
- `AppStateRepository.find(userId)` returns `{ state, updatedAt }` or `null`; `save(userId, state, updatedAt)` creates or replaces the row and returns what it stored. Both filter by `userId` (AR-DAT-01).
- Express' default JSON limit of 100 kB stays; a larger body answers `413` and changes nothing.

```sh
curl -X PUT localhost:3000/app-state -H 'Authorization: Bearer <token>' -H 'Content-Type: application/json' -d '{"version":"v0","salary":5000,"budgets":[]}'
curl localhost:3000/app-state -H 'Authorization: Bearer <token>'
```

`src/app-state/app-state.service.spec.ts` tests the service with an in-memory repository. `test/app-state-repository.e2e-spec.ts` runs the repository against Postgres, and `test/app-state.e2e-spec.ts` runs both routes on the whole app (see Checks).

## MCP server

The app serves an MCP server at `POST /mcp`, in the same process and port as the REST API (AR-PAT-08). An LLM client uses it to read and change the logged-in person's salary and budgets. It is stateless streamable HTTP from `@rekog/mcp-nest`: each request stands alone, answers with JSON, and `GET` and `DELETE /mcp` answer `405`.

The client sends the session token from `POST /auth/login` as `Authorization: Bearer <token>`, as the REST routes do. There is no OAuth. The global `AuthGuard` checks the token before any tool runs: no token, a bad one or an expired one answers `401`. The token lasts 30 days (see Accounts and login); log in again for a new one and update the client.

To add it to a client, log in, copy `token` from the `{ token }` answer, then give the client the URL and the header. With Claude Code:

```sh
curl -X POST localhost:3000/auth/login -H 'Content-Type: application/json' -d '{"email":"a@x.test","password":"password1"}'
claude mcp add --transport http finance http://localhost:3000/mcp --header 'Authorization: Bearer <token>'
```

A client that reads a JSON config takes the same two values:

```json
{
  "mcpServers": {
    "finance": {
      "type": "http",
      "url": "http://localhost:3000/mcp",
      "headers": { "Authorization": "Bearer <token>" }
    }
  }
}
```

| Tool | Input | Returns, as JSON text |
|---|---|---|
| `get_app_state` | none | `{ state, updatedAt }`, as `GET /app-state` |
| `set_salary` | `{ salary }` | `{ state, updatedAt }` after the change |
| `create_budget` | `{ name, type, value, category }` | the new budget, with the `id` the server made |
| `update_budget` | `{ id }` plus any of `name`, `type`, `value`, `category` | the changed budget |
| `delete_budget` | `{ id }` | the removed budget |
| `calculate_allocation` | none | what `POST /allocations` returns, for the stored salary and budgets |

- Each tool works on the caller's own `AppState` only. A change loads the whole state, changes it and saves it whole, so the last write wins and the front sees it on its next sync (AR-DAT-02).
- `set_salary` and `create_budget` start an empty `v0` state when the person has saved nothing yet. The other four answer `App state not found` then.
- Input follows the `PUT /app-state` rules: non-empty strings with no `\u0000`, numbers at least 0, `type` `fixed` or `percentage`, no other key. `create_budget` takes no `id`; the server makes one with `randomUUID()`.
- A tool error comes back as a result with `isError: true` and the message as text, and saves nothing: `Invalid parameters: ...` for bad input, `App state not found`, or `Budget <id> not found` for an unknown `id`. Any other error answers `Internal server error` and the app logs it.
- `src/mcp/mcp.server.ts` holds the transport and the `McpStrategy`; `startMcpServer(app)` connects it before `listen`. `McpHttpController` in `src/mcp/` mounts the route through `McpHttpControllerFor`, so the global `AuthGuard` runs on it (AR-PAT-12). The tools live beside the services they call: `AppStateTools` in `src/app-state/app-state.tools.ts` and `AllocationsTools` in `src/allocations/allocations.tools.ts`. `runTool` in `src/common/tool-result.ts` turns a `DomainError` into a tool error.

To try it on a local run, after logging in:

```sh
curl -X POST localhost:3000/mcp -H 'Authorization: Bearer <token>' -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"get_app_state","arguments":{}}}'
```

`test/mcp.e2e-spec.ts` calls the tools on the whole app with two users and checks the `401` cases (see Checks).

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
